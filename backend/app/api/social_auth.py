"""
social_auth.py — 소셜 로그인 통합 엔드포인트
지원 프로바이더: kakao | naver | google | apple
흐름:
  1. 앱/웹이 각 SDK로 access_token(또는 id_token) 획득
  2. POST /api/auth/social 로 토큰 전달
  3. 각 프로바이더 API로 사용자 정보 검증·획득
  4. 동일 email 계정 병합 또는 신규 가입
  5. 자체 JWT 발급해 반환 → 이후 일반 로그인과 동일
"""
import hashlib
import logging
import os
import uuid
from datetime import datetime
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.user import User
from app.services.aes256_crypto import encrypt_text, decrypt_text
from app.services.jwt_service import create_access_token, create_refresh_token
from app.api.auth import serialize_user, get_role_by_user_id, find_user_by_email

router = APIRouter(prefix="/api/auth", tags=["auth-social"])
logger = logging.getLogger("eruso.social_auth")

# ── 환경변수 (각 프로바이더 키) ─────────────────────────────────────────
KAKAO_REST_API_KEY   = os.getenv("KAKAO_REST_API_KEY", "")
NAVER_CLIENT_ID      = os.getenv("NAVER_CLIENT_ID", "")
NAVER_CLIENT_SECRET  = os.getenv("NAVER_CLIENT_SECRET", "")
GOOGLE_CLIENT_ID     = os.getenv("GOOGLE_CLIENT_ID", "")     # Web OAuth Client ID
APPLE_CLIENT_ID      = os.getenv("APPLE_CLIENT_ID", "")      # Services ID (웹용)

TIMEOUT = 10.0  # HTTP 요청 타임아웃 (초)


# ── 요청 스키마 ──────────────────────────────────────────────────────────
class SocialLoginRequest(BaseModel):
    provider: str                       # "kakao" | "naver" | "google" | "apple"
    access_token: Optional[str] = None  # Kakao / Naver / Google access token
    id_token: Optional[str]    = None  # Google / Apple id_token (JWT)
    # Authorization Code Flow (Kakao / Naver 앱에서 code 방식 사용 시)
    code: Optional[str]         = None  # OAuth authorization code
    redirect_uri: Optional[str] = None  # code 교환 시 사용한 redirect_uri
    state: Optional[str]        = None  # Naver CSRF 방지 state
    # Apple 전용: 최초 로그인 시에만 제공되는 사용자 이름
    apple_name: Optional[str]  = None


# ── 프로바이더별 사용자 정보 조회 ────────────────────────────────────────
async def _exchange_kakao_code(code: str, redirect_uri: str) -> str:
    """Kakao authorization code → access_token 서버측 교환"""
    url = "https://kauth.kakao.com/oauth/token"
    async with httpx.AsyncClient(timeout=TIMEOUT) as client:
        r = await client.post(url, data={
            "grant_type":   "authorization_code",
            "client_id":    KAKAO_REST_API_KEY,
            "redirect_uri": redirect_uri,
            "code":         code,
        })
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail=f"Kakao code 교환 실패 ({r.status_code}): {r.text[:200]}")
    return r.json()["access_token"]


async def _exchange_naver_code(code: str, state: str, redirect_uri: str) -> str:
    """Naver authorization code → access_token 서버측 교환"""
    url = "https://nid.naver.com/oauth2.0/token"
    async with httpx.AsyncClient(timeout=TIMEOUT) as client:
        r = await client.post(url, params={
            "grant_type":    "authorization_code",
            "client_id":     NAVER_CLIENT_ID,
            "client_secret": NAVER_CLIENT_SECRET,
            "redirect_uri":  redirect_uri,
            "code":          code,
            "state":         state or "",
        })
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail=f"Naver code 교환 실패 ({r.status_code})")
    return r.json()["access_token"]


async def _fetch_kakao_user(access_token: str) -> dict:
    """Kakao User Info API → {provider_id, email, name, avatar_url}"""
    url = "https://kapi.kakao.com/v2/user/me"
    async with httpx.AsyncClient(timeout=TIMEOUT) as client:
        r = await client.get(url, headers={"Authorization": f"Bearer {access_token}"})
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail=f"Kakao 토큰 검증 실패 ({r.status_code})")
    data = r.json()
    kakao_acct = data.get("kakao_account", {})
    profile    = kakao_acct.get("profile", {})
    return {
        "provider_id": str(data["id"]),
        "email":       kakao_acct.get("email"),           # 비즈 앱 검수 후 제공
        "name":        profile.get("nickname") or "",
        "avatar_url":  profile.get("profile_image_url"),
    }


async def _fetch_naver_user(access_token: str) -> dict:
    """Naver Profile API → {provider_id, email, name, avatar_url}"""
    url = "https://openapi.naver.com/v1/nid/me"
    async with httpx.AsyncClient(timeout=TIMEOUT) as client:
        r = await client.get(url, headers={"Authorization": f"Bearer {access_token}"})
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail=f"Naver 토큰 검증 실패 ({r.status_code})")
    resp = r.json().get("response", {})
    return {
        "provider_id": resp.get("id", ""),
        "email":       resp.get("email"),
        "name":        resp.get("name") or resp.get("nickname") or "",
        "avatar_url":  resp.get("profile_image"),
    }


async def _fetch_google_user(id_token: str) -> dict:
    """Google tokeninfo endpoint → {provider_id, email, name, avatar_url}"""
    url = "https://oauth2.googleapis.com/tokeninfo"
    async with httpx.AsyncClient(timeout=TIMEOUT) as client:
        r = await client.get(url, params={"id_token": id_token})
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail=f"Google 토큰 검증 실패 ({r.status_code})")
    data = r.json()
    # audience 검증 (설정된 Client ID가 있으면 확인)
    if GOOGLE_CLIENT_ID and data.get("aud") != GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=401, detail="Google 토큰 audience 불일치")
    return {
        "provider_id": data.get("sub", ""),
        "email":       data.get("email"),
        "name":        data.get("name") or data.get("given_name") or "",
        "avatar_url":  data.get("picture"),
    }


async def _fetch_apple_user(id_token: str, apple_name: Optional[str]) -> dict:
    """
    Apple id_token 검증 — Apple의 공개 키로 JWT 서명 검증 후 payload 추출.
    name은 최초 로그인 시에만 앱에서 받아 전달.
    """
    try:
        import jwt as pyjwt
        from jwt.algorithms import RSAAlgorithm
    except ImportError:
        raise HTTPException(status_code=500, detail="PyJWT 라이브러리가 필요합니다: pip install PyJWT cryptography")

    # Apple 공개 키 가져오기
    async with httpx.AsyncClient(timeout=TIMEOUT) as client:
        keys_resp = await client.get("https://appleid.apple.com/auth/keys")
    if keys_resp.status_code != 200:
        raise HTTPException(status_code=503, detail="Apple 공개 키 조회 실패")

    jwks = keys_resp.json()
    # id_token 헤더에서 kid 추출
    header = pyjwt.get_unverified_header(id_token)
    kid = header.get("kid")
    matching_key = next((k for k in jwks["keys"] if k["kid"] == kid), None)
    if not matching_key:
        raise HTTPException(status_code=401, detail="Apple 공개 키를 찾을 수 없습니다")

    public_key = RSAAlgorithm.from_jwk(matching_key)
    try:
        payload = pyjwt.decode(
            id_token,
            public_key,
            algorithms=["RS256"],
            audience=APPLE_CLIENT_ID or None,  # 앱 번들 ID
            options={"verify_aud": bool(APPLE_CLIENT_ID)},
        )
    except pyjwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Apple 토큰이 만료되었습니다")
    except pyjwt.InvalidTokenError as e:
        raise HTTPException(status_code=401, detail=f"Apple 토큰 검증 실패: {e}")

    sub   = payload.get("sub", "")
    email = payload.get("email")
    # Apple private relay email 처리 (anonymized)
    if email and "privaterelay.appleid.com" in email:
        # 익명 이메일은 그대로 사용 (고유 식별자 역할)
        pass

    return {
        "provider_id": sub,
        "email":       email,
        "name":        apple_name or "",
        "avatar_url":  None,
    }


# ── 통합 소셜 로그인 로직 ────────────────────────────────────────────────
async def _get_social_user_info(payload: SocialLoginRequest) -> dict:
    provider = payload.provider.lower().strip()
    if provider == "kakao":
        token = payload.access_token
        if not token:
            # code → access_token 서버측 교환
            if not payload.code:
                raise HTTPException(400, "Kakao 로그인에는 access_token 또는 code가 필요합니다")
            if not KAKAO_REST_API_KEY:
                raise HTTPException(503, "KAKAO_REST_API_KEY 환경변수가 설정되지 않았습니다")
            token = await _exchange_kakao_code(payload.code, payload.redirect_uri or "")
        return await _fetch_kakao_user(token)
    elif provider == "naver":
        token = payload.access_token
        if not token:
            if not payload.code:
                raise HTTPException(400, "Naver 로그인에는 access_token 또는 code가 필요합니다")
            if not NAVER_CLIENT_ID:
                raise HTTPException(503, "NAVER_CLIENT_ID 환경변수가 설정되지 않았습니다")
            token = await _exchange_naver_code(payload.code, payload.state or "", payload.redirect_uri or "")
        return await _fetch_naver_user(token)
    elif provider == "google":
        token = payload.id_token or payload.access_token
        if not token:
            raise HTTPException(400, "Google 로그인에는 id_token 또는 access_token이 필요합니다")
        return await _fetch_google_user(token)
    elif provider == "apple":
        if not payload.id_token:
            raise HTTPException(400, "Apple 로그인에는 id_token이 필요합니다")
        return await _fetch_apple_user(payload.id_token, payload.apple_name)
    else:
        raise HTTPException(400, f"지원하지 않는 프로바이더: {provider}")


def _find_or_create_social_user(
    db: Session,
    provider: str,
    info: dict,
) -> User:
    """
    소셜 사용자 찾기/연동 로직:
    1. provider + provider_id로 기존 계정 찾기
    2. 없으면 email로 기존 계정 찾아 병합
    3. 둘 다 없으면 가입 필요 오류 (소셜 신규 가입 불가)
    """
    provider_id = info["provider_id"]
    email       = (info.get("email") or "").strip().lower()
    name        = (info.get("name") or "").strip()

    # 1. provider + provider_id 로 기존 계정 탐색
    existing = db.query(User).filter(
        User.provider == provider,
        User.provider_id == provider_id,
    ).first()
    if existing:
        logger.info(f"[social] 기존 계정 재로그인: provider={provider}, id={existing.id}")
        return existing

    # 2. 같은 이메일로 가입된 계정 병합
    if email:
        email_user = find_user_by_email(db, email)
        if email_user:
            # 기존 계정에 소셜 연결 정보 업데이트 (최초 연결 시만)
            if not email_user.provider or email_user.provider == "local":
                email_user.provider    = provider
                email_user.provider_id = provider_id
                db.commit()
                logger.info(f"[social] 기존 이메일 계정에 소셜 병합: uid={email_user.id}, provider={provider}")
            return email_user

    # 3. 미가입 사용자 — 소셜로 신규 가입 불가 (회원가입 후 연동)
    provider_label = {"kakao": "카카오", "naver": "네이버", "google": "구글", "apple": "Apple"}.get(
        provider, provider
    )
    raise HTTPException(
        status_code=403,
        detail=(
            f"NOT_REGISTERED: {provider_label} 로그인은 회원가입 후 이용할 수 있습니다. "
            "먼저 아이디로 회원가입을 완료해 주세요."
        ),
    )


# ── 엔드포인트 ──────────────────────────────────────────────────────────
@router.post("/social")
async def social_login(payload: SocialLoginRequest, db: Session = Depends(get_db)):
    """
    소셜 로그인 통합 엔드포인트.
    각 프로바이더 SDK에서 받은 토큰을 여기로 전달하면
    자체 JWT (access_token + refresh_token)를 발급합니다.
    """
    provider = payload.provider.lower().strip()

    # 프로바이더 사용자 정보 획득 (외부 API 검증)
    print(f"[SOCIAL DEBUG] provider={payload.provider} code={repr(payload.code)[:20] if payload.code else None} redirect={payload.redirect_uri}", flush=True)
    try:
        info = await _get_social_user_info(payload)
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        print(f"[SOCIAL DEBUG] EXCEPTION: {type(e).__name__}: {e}", flush=True)
        traceback.print_exc()
        logger.error(f"[social] 프로바이더 API 오류: {e}")
        raise HTTPException(status_code=502, detail=f"소셜 로그인 외부 API 오류: {str(e)}")

    if not info.get("provider_id"):
        raise HTTPException(status_code=401, detail="소셜 사용자 ID를 가져올 수 없습니다")

    # DB에서 찾거나 신규 생성
    user = _find_or_create_social_user(db, provider, info)

    # JWT 발급
    role          = get_role_by_user_id(user.id, user)
    access_token  = create_access_token(user.id, role)
    refresh_token = create_refresh_token(user.id)

    # 추모관 목록
    from app.models.memorial_room import MemorialRoom as _MRoom
    user_rooms = db.query(_MRoom).filter(
        _MRoom.owner_user_id == user.id,
        _MRoom.is_active == True,
        _MRoom.deleted_at.is_(None),
    ).order_by(_MRoom.id.desc()).all()
    rooms_list = [{"id": r.id, "title": r.title, "template": r.template} for r in user_rooms]
    default_room_id = getattr(user, "default_room_id", None) or (rooms_list[0]["id"] if len(rooms_list) == 1 else None)

    return {
        "user": {
            **serialize_user(user),
            "default_room_id": default_room_id,
            "role":            role,
            "provider":        provider,
            "access_token":    access_token,
            "refresh_token":   refresh_token,
        },
        "rooms":           rooms_list,
        "default_room_id": default_room_id,
        "access_token":    access_token,
        "refresh_token":   refresh_token,
        "token_type":      "bearer",
        "is_new_user":     not bool(getattr(user, "default_room_id", None)),
    }


@router.get("/social/providers")
def get_available_providers():
    """설정된 프로바이더 목록 반환 (키가 설정된 것만 활성화 표시)"""
    return {
        "providers": [
            {"id": "kakao",  "name": "카카오",  "enabled": bool(KAKAO_REST_API_KEY)},
            {"id": "naver",  "name": "네이버",  "enabled": bool(NAVER_CLIENT_ID)},
            {"id": "google", "name": "구글",    "enabled": True},   # id_token 방식, 키 불필요
            {"id": "apple",  "name": "Apple",   "enabled": True},   # id_token 방식
        ]
    }
