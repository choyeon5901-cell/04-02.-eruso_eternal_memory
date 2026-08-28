"""
backend/app/services/jwt_service.py
JWT 액세스/리프레시 토큰 발급 및 검증 서비스

사용법:
  from app.services.jwt_service import create_access_token, verify_token, get_current_user_id

의존성:
  python-jose[cryptography] (이미 설치됨)
"""
import os
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

# main.py 가 db 보다 먼저 이 모듈을 import 해도 .env 가 반영되도록 선로드
try:
    from dotenv import load_dotenv
    _env = os.path.join(os.path.dirname(__file__), "..", "..", ".env")
    load_dotenv(dotenv_path=_env, override=False)
except Exception:
    pass

from jose import JWTError, jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

logger = logging.getLogger("eruso.jwt")

# ─── 설정값 (backend/.env 에서 로드) ─────────────────────────────
SECRET_KEY  = os.getenv("JWT_SECRET_KEY", "eruso-default-secret-CHANGE-IN-PROD")
ALGORITHM   = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_EXP  = int(os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "60"))
REFRESH_EXP = int(os.getenv("JWT_REFRESH_TOKEN_EXPIRE_DAYS",   "7"))
SECONDARY_EXP = int(os.getenv("JWT_SECONDARY_TOKEN_EXPIRE_MINUTES", "120"))

_bearer = HTTPBearer(auto_error=False)

# ─── 토큰 생성 ──────────────────────────────────────────────────

def create_access_token(user_id: int, role: str = "user") -> str:
    """액세스 토큰 (기본 60분) — aud claim으로 역할 격리"""
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_EXP)
    payload = {
        "sub":  str(user_id),
        "role": role,
        "aud":  role,          # "admin" 또는 "user" — 프론트에서 localStorage 키 분리에 활용
        "type": "access",
        "exp":  expire,
        "iat":  datetime.now(timezone.utc),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def create_refresh_token(user_id: int) -> str:
    """리프레시 토큰 (기본 7일)"""
    expire = datetime.now(timezone.utc) + timedelta(days=REFRESH_EXP)
    payload = {
        "sub": str(user_id),
        "type": "refresh",
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def create_secondary_token(user_id: int) -> str:
    """시스템 관리 2차 인증 토큰 (기본 120분)"""
    expire = datetime.now(timezone.utc) + timedelta(minutes=SECONDARY_EXP)
    payload = {
        "sub": str(user_id),
        "aud": "admin",
        "type": "secondary",
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


# ─── 토큰 검증 ──────────────────────────────────────────────────

def verify_token(token: str, token_type: str = "access", required_audience: Optional[str] = None) -> dict:
    """
    토큰 검증 및 payload dict 반환. 실패 시 HTTPException 401/403.

    required_audience: "admin" 또는 "user" 전달 시
      → 토큰 aud 클레임과 불일치하면 403 Forbidden (권한 상승 차단)
    """
    try:
        # aud 수동 검증 (python-jose는 aud 목록 필요하므로 옵션으로 비활성화 후 직접 검사)
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM], options={"verify_aud": False})
        if payload.get("type") != token_type:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="토큰 유형이 올바르지 않습니다.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        # aud 수동 검증 — 권한 상승 차단
        if required_audience and payload.get("aud") != required_audience:
            logger.warning("aud 불일치: 요청=%s 토큰=%s", required_audience, payload.get("aud"))
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="이 토큰은 해당 자원에 대한 권한이 없습니다.",
            )
        return payload
    except JWTError as exc:
        logger.warning("JWT 검증 실패: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="토큰이 유효하지 않거나 만료되었습니다.",
            headers={"WWW-Authenticate": "Bearer"},
        )

# ─── FastAPI Dependency ──────────────────────────────────────────

def get_current_user_id(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
) -> int:
    """
    Bearer 토큰에서 user_id 추출하는 FastAPI Dependency.

    사용 예:
        @router.get("/my-rooms")
        def my_rooms(user_id: int = Depends(get_current_user_id)):
            ...
    """
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="인증이 필요합니다.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = verify_token(credentials.credentials, "access")
    try:
        return int(payload["sub"])
    except (KeyError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="잘못된 토큰입니다.")


def get_current_admin_id(
    user_id: int = Depends(get_current_user_id),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
) -> int:
    """관리자 전용 Dependency — role=admin + aud=admin 이중 검증"""
    if credentials:
        payload = verify_token(credentials.credentials, "access", required_audience="admin")
        if payload.get("role") != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="관리자 권한이 필요합니다.",
            )
    return user_id