"""
일촌(1촌) API — 기억의 공유(SHARE) 이상

  POST /api/app/ilchon                  게스트 등록 (방 주인)
  GET  /api/app/ilchon                  내 추모관 일촌 목록 (방 주인)
  GET  /api/app/ilchon/mine             내가 속한 일촌
  GET  /api/app/ilchon/invite/{code}    초대 코드 조회 (공개)
  POST /api/app/ilchon/claim            게스트 신청 (로그인)
  POST /api/app/ilchon/{id}/approve     승인
  POST /api/app/ilchon/{id}/reject      거절
  POST /api/app/ilchon/{id}/revoke      관계 해제
  PATCH /api/app/ilchon/{id}/notify     알림 공유 플래그
"""
from __future__ import annotations

import os
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.user import User
from app.services import ilchon_service as svc
from app.services.jwt_service import verify_token

router = APIRouter(prefix="/api/app/ilchon", tags=["app-ilchon"])
_bearer = HTTPBearer(auto_error=False)
_INTERNAL_SECRET = os.getenv("INTERNAL_API_SECRET", "eruso-internal-secret-CHANGE-IN-PROD")


def _require_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if not credentials:
        raise HTTPException(401, "인증이 필요합니다.")
    payload = verify_token(credentials.credentials, "access")
    uid = int(payload["sub"])
    user = db.query(User).filter(User.id == uid).first()
    if not user:
        raise HTTPException(401, "사용자를 찾을 수 없습니다.")
    return user


def _http_err(exc: Exception) -> HTTPException:
    if isinstance(exc, PermissionError):
        return HTTPException(403, str(exc))
    if isinstance(exc, ValueError):
        return HTTPException(400, str(exc))
    return HTTPException(500, str(exc) or "오류가 발생했습니다.")


class RegisterBody(BaseModel):
    room_id: int
    guest_name: str = Field(..., min_length=1, max_length=100)
    guest_phone: Optional[str] = Field(None, max_length=50)
    guest_email: Optional[str] = Field(None, max_length=255)
    relation_label: Optional[str] = Field(None, max_length=50)
    note: Optional[str] = Field(None, max_length=500)
    notify_service: bool = True
    notify_jesa: bool = True


class ClaimBody(BaseModel):
    invite_code: str = Field(..., min_length=4, max_length=64)

    def normalized_code(self) -> str:
        return (self.invite_code or "").strip()


class NotifyBody(BaseModel):
    notify_service: Optional[bool] = None
    notify_jesa: Optional[bool] = None


class JesaNotifyBody(BaseModel):
    room_id: Optional[int] = None
    jesa_room_code: Optional[str] = Field(None, max_length=16)
    jesa_service_type: Optional[str] = Field(None, max_length=20)


class JesaRoomOpenedBody(BaseModel):
    """제사당 AutoLogin 후 방번호 확정 → 일촌 알림 보강/발송"""
    jesa_room_code: str = Field(..., min_length=4, max_length=16)
    jesa_service_type: Optional[str] = Field(None, max_length=20)
    room_id: Optional[int] = None
    is_trial: Optional[bool] = False
    participant_count: Optional[int] = Field(None, ge=0, le=500)
    current_step: Optional[str] = Field(None, max_length=64)


class JesaRoomOpenedInternalBody(BaseModel):
    """Nest 서버→추모관 내부 호출 (JWT 시크릿 불일치 우회)."""
    owner_user_id: int
    jesa_room_code: str = Field(..., min_length=4, max_length=16)
    jesa_service_type: Optional[str] = Field(None, max_length=20)
    room_id: Optional[int] = None
    is_trial: Optional[bool] = False
    participant_count: Optional[int] = Field(None, ge=0, le=500)
    current_step: Optional[str] = Field(None, max_length=64)


class JesaRoomHeartbeatBody(BaseModel):
    jesa_room_code: Optional[str] = Field(None, min_length=4, max_length=16)
    session_id: Optional[int] = None
    participant_count: Optional[int] = Field(None, ge=0, le=500)
    current_step: Optional[str] = Field(None, max_length=64)
    jesa_service_type: Optional[str] = Field(None, max_length=20)
    room_id: Optional[int] = None
    is_trial: Optional[bool] = False


class JesaRoomClosedBody(BaseModel):
    jesa_room_code: Optional[str] = Field(None, min_length=4, max_length=16)
    session_id: Optional[int] = None
    end_reason: Optional[str] = Field("nest_close", max_length=40)


class JesaRoomClosedInternalBody(BaseModel):
    owner_user_id: int
    jesa_room_code: Optional[str] = Field(None, min_length=4, max_length=16)
    session_id: Optional[int] = None
    end_reason: Optional[str] = Field("nest_close", max_length=40)
    participant_count: Optional[int] = Field(None, ge=0, le=500)


def _track_session_opened(
    db: Session,
    *,
    owner_user_id: int,
    jesa_room_code: Optional[str],
    jesa_service_type: Optional[str] = None,
    room_id: Optional[int] = None,
    is_trial: bool = False,
    participant_count: Optional[int] = None,
    current_step: Optional[str] = None,
) -> Optional[dict]:
    from app.services import jesa_session_service as jesa_svc

    code = (jesa_room_code or "").strip()
    if not code:
        return None
    try:
        row = jesa_svc.upsert_session_opened(
            db,
            owner_user_id=owner_user_id,
            jesa_room_code=code,
            jesa_service_type=jesa_service_type,
            memorial_room_id=room_id,
            is_trial=bool(is_trial),
            participant_count=participant_count,
            current_step=current_step,
            commit=True,
        )
        return jesa_svc.serialize_session(row)
    except Exception:
        return None


def _user_from_jesa_sso_token(token: str, db: Session) -> User:
    """
    제사당 JWT로 사용자 식별.
    - SSO 토큰(JESA_JWT_SECRET) 또는 Nest 로그인 JWT(JWT_SECRET) 모두 허용
    - 시크릿이 env마다 갈라진 운영 환경을 위해 후보 시크릿을 순서대로 시도
    """
    from jose import JWTError, jwt
    from app.services.jesa_sso_service import JESA_JWT_ALG, JESA_JWT_SECRET
    from app.services.jwt_service import SECRET_KEY as MEMORIAL_ACCESS_SECRET

    secrets: list[str] = []
    for s in (
        JESA_JWT_SECRET,
        os.getenv("JWT_SECRET") or "",
        MEMORIAL_ACCESS_SECRET,
        os.getenv("JWT_SECRET_KEY") or "",
    ):
        s = (s or "").strip()
        if s and s not in secrets:
            secrets.append(s)

    payload = None
    last_err: Exception | None = None
    for secret in secrets:
        try:
            payload = jwt.decode(token, secret, algorithms=[JESA_JWT_ALG])
            break
        except JWTError as e:
            last_err = e
            continue
    if payload is None:
        raise HTTPException(401, "제사당 토큰이 유효하지 않습니다.") from last_err

    uid = payload.get("userId") or payload.get("sub") or payload.get("user_id")
    user = None
    if uid is not None:
        try:
            user = db.query(User).filter(User.id == int(uid)).first()
        except (TypeError, ValueError):
            user = None

    if not user:
        login_id = (
            (payload.get("username") or payload.get("login_id") or payload.get("loginId") or "")
            .strip()
        )
        if login_id:
            user = db.query(User).filter(User.login_id == login_id).first()

    if not user:
        raise HTTPException(401, "제사당 토큰에 사용자 정보가 없습니다.")
    return user


def _require_owner_ops(user: User) -> None:
    provider = (getattr(user, "provider", None) or "").strip()
    if provider == "family_invite":
        raise PermissionError(
            "가족 계정은 열람만 가능합니다. 일촌 등록·관리는 추모관 소유자만 할 수 있습니다."
        )


@router.post("")
def register_ilchon(
    body: RegisterBody,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    try:
        _require_owner_ops(user)
        item = svc.register_guest(
            db,
            owner_user_id=user.id,
            room_id=body.room_id,
            guest_name=body.guest_name,
            guest_phone=body.guest_phone,
            guest_email=body.guest_email,
            relation_label=body.relation_label,
            note=body.note,
            notify_service=body.notify_service,
            notify_jesa=body.notify_jesa,
        )
        return {"ok": True, "ilchon": item}
    except Exception as e:
        raise _http_err(e) from e


@router.get("")
def list_owner_ilchon(
    room_id: Optional[int] = None,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    try:
        _require_owner_ops(user)
        items = svc.list_for_owner(db, owner_user_id=user.id, room_id=room_id)
        return {"items": items, "count": len(items)}
    except Exception as e:
        raise _http_err(e) from e


@router.get("/mine")
def list_my_ilchon(
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    items = svc.list_for_member(db, member_user_id=user.id)
    return {"items": items, "count": len(items)}


@router.get("/invite/{code}")
def get_invite(code: str, db: Session = Depends(get_db)):
    item = svc.get_by_invite_code(db, code)
    if not item:
        raise HTTPException(404, "초대를 찾을 수 없습니다.")
    # 공개 조회: invite_code는 응답에 유지 (신청용)
    return {"invite": item}


@router.post("/claim")
def claim_ilchon(
    body: ClaimBody,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    try:
        item = svc.claim_invite(db, invite_code=body.normalized_code(), member_user_id=user.id)
        return {"ok": True, "ilchon": item}
    except Exception as e:
        raise _http_err(e) from e


@router.post("/jesa-notify")
def jesa_notify_ilchon(
    body: JesaNotifyBody,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    """주인장이 제사 시작/입장을 일촌에게 알림 (제사당 '제사 시작' 연동 전 수동·SSO 보조)."""
    from app.services.ilchon_notify import notify_ilchon_on_jesa_entry
    try:
        result = notify_ilchon_on_jesa_entry(
            db,
            owner_user_id=user.id,
            room_id=body.room_id,
            jesa_room_code=body.jesa_room_code,
            jesa_service_type=body.jesa_service_type,
            dedupe_minutes=1,
        )
        session = None
        if body.jesa_room_code:
            session = _track_session_opened(
                db,
                owner_user_id=user.id,
                jesa_room_code=body.jesa_room_code,
                jesa_service_type=body.jesa_service_type,
                room_id=body.room_id or result.get("room_id"),
            )
        return {"ok": True, **result, "session": session}
    except Exception as e:
        raise _http_err(e) from e


@router.post("/jesa-room-opened")
def jesa_room_opened(
    body: JesaRoomOpenedBody,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
):
    """
    제사당에서 입장코드 발번(또는 재사용) 직후 호출.
    Authorization: 이루소 access JWT 또는 제사당 Nest/SSO JWT.
    """
    from app.services.ilchon_notify import notify_ilchon_on_jesa_entry

    if not credentials:
        raise HTTPException(401, "인증이 필요합니다.")
    token = credentials.credentials
    user = None
    try:
        payload = verify_token(token, "access")
        uid = int(payload["sub"])
        user = db.query(User).filter(User.id == uid).first()
    except Exception:
        user = None
    if not user:
        user = _user_from_jesa_sso_token(token, db)

    try:
        result = notify_ilchon_on_jesa_entry(
            db,
            owner_user_id=user.id,
            room_id=body.room_id,
            jesa_room_code=body.jesa_room_code,
            jesa_service_type=body.jesa_service_type,
            dedupe_minutes=30,
        )
        session = _track_session_opened(
            db,
            owner_user_id=user.id,
            jesa_room_code=body.jesa_room_code,
            jesa_service_type=body.jesa_service_type,
            room_id=body.room_id or result.get("room_id"),
            is_trial=bool(body.is_trial),
            participant_count=body.participant_count,
            current_step=body.current_step,
        )
        return {"ok": True, **result, "session": session}
    except Exception as e:
        raise _http_err(e) from e


@router.post("/jesa-room-opened-internal")
def jesa_room_opened_internal(
    body: JesaRoomOpenedInternalBody,
    db: Session = Depends(get_db),
    x_internal_secret: Optional[str] = Header(None, alias="X-Internal-Secret"),
):
    """
    제사당 Nest가 방 생성 직후 서버-서버로 호출.
    Header: X-Internal-Secret = INTERNAL_API_SECRET (양쪽 .env 동일)
    """
    from app.services.ilchon_notify import notify_ilchon_on_jesa_entry

    if not x_internal_secret or x_internal_secret != _INTERNAL_SECRET:
        raise HTTPException(401, "내부 인증이 필요합니다.")
    owner = db.query(User).filter(User.id == int(body.owner_user_id)).first()
    if not owner:
        raise HTTPException(404, "사용자를 찾을 수 없습니다.")
    try:
        result = notify_ilchon_on_jesa_entry(
            db,
            owner_user_id=owner.id,
            room_id=body.room_id,
            jesa_room_code=body.jesa_room_code,
            jesa_service_type=body.jesa_service_type,
            dedupe_minutes=30,
        )
        session = _track_session_opened(
            db,
            owner_user_id=owner.id,
            jesa_room_code=body.jesa_room_code,
            jesa_service_type=body.jesa_service_type,
            room_id=body.room_id or result.get("room_id"),
            is_trial=bool(body.is_trial),
            participant_count=body.participant_count,
            current_step=body.current_step,
        )
        return {"ok": True, **result, "session": session}
    except Exception as e:
        raise _http_err(e) from e


@router.post("/jesa-room-heartbeat")
def jesa_room_heartbeat(
    body: JesaRoomHeartbeatBody,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
):
    """제사당 진행 중 주기 호출(참례자 수·단계). 없으면 opened로 생성."""
    from app.services import jesa_session_service as jesa_svc

    if not credentials:
        raise HTTPException(401, "인증이 필요합니다.")
    token = credentials.credentials
    user = None
    try:
        payload = verify_token(token, "access")
        uid = int(payload["sub"])
        user = db.query(User).filter(User.id == uid).first()
    except Exception:
        user = None
    if not user:
        user = _user_from_jesa_sso_token(token, db)

    row = jesa_svc.heartbeat_session(
        db,
        owner_user_id=user.id,
        jesa_room_code=body.jesa_room_code,
        session_id=body.session_id,
        participant_count=body.participant_count,
        current_step=body.current_step,
        commit=True,
    )
    if not row and body.jesa_room_code:
        row = jesa_svc.upsert_session_opened(
            db,
            owner_user_id=user.id,
            jesa_room_code=body.jesa_room_code,
            jesa_service_type=body.jesa_service_type,
            memorial_room_id=body.room_id,
            is_trial=bool(body.is_trial),
            participant_count=body.participant_count,
            current_step=body.current_step,
            commit=True,
        )
    if not row:
        raise HTTPException(404, "활성 제사방 세션이 없습니다.")
    return {"ok": True, "session": jesa_svc.serialize_session(row)}


@router.post("/jesa-room-closed")
def jesa_room_closed(
    body: JesaRoomClosedBody,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
):
    """제사 종료·퇴장 시 세션 종료."""
    from app.services import jesa_session_service as jesa_svc

    if not credentials:
        raise HTTPException(401, "인증이 필요합니다.")
    token = credentials.credentials
    user = None
    try:
        payload = verify_token(token, "access")
        uid = int(payload["sub"])
        user = db.query(User).filter(User.id == uid).first()
    except Exception:
        user = None
    if not user:
        user = _user_from_jesa_sso_token(token, db)

    row = jesa_svc.end_session(
        db,
        owner_user_id=user.id,
        jesa_room_code=body.jesa_room_code,
        session_id=body.session_id,
        end_reason=body.end_reason or "nest_close",
        commit=True,
    )
    if not row:
        return {"ok": True, "session": None, "skipped": "not_found"}
    return {"ok": True, "session": jesa_svc.serialize_session(row)}


@router.post("/jesa-room-closed-internal")
def jesa_room_closed_internal(
    body: JesaRoomClosedInternalBody,
    db: Session = Depends(get_db),
    x_internal_secret: Optional[str] = Header(None, alias="X-Internal-Secret"),
):
    """Nest 서버→세션 종료."""
    from app.services import jesa_session_service as jesa_svc

    if not x_internal_secret or x_internal_secret != _INTERNAL_SECRET:
        raise HTTPException(401, "내부 인증이 필요합니다.")
    if body.participant_count is not None and body.session_id:
        jesa_svc.heartbeat_session(
            db,
            session_id=body.session_id,
            participant_count=body.participant_count,
            commit=False,
        )
    row = jesa_svc.end_session(
        db,
        owner_user_id=int(body.owner_user_id),
        jesa_room_code=body.jesa_room_code,
        session_id=body.session_id,
        end_reason=body.end_reason or "nest_close",
        commit=True,
    )
    if not row:
        return {"ok": True, "session": None, "skipped": "not_found"}
    return {"ok": True, "session": jesa_svc.serialize_session(row)}


@router.post("/{ilchon_id}/approve")
def approve_ilchon(
    ilchon_id: int,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    try:
        item = svc.approve(db, owner_user_id=user.id, ilchon_id=ilchon_id)
        return {"ok": True, "ilchon": item}
    except Exception as e:
        raise _http_err(e) from e


@router.post("/{ilchon_id}/reject")
def reject_ilchon(
    ilchon_id: int,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    try:
        item = svc.reject(db, owner_user_id=user.id, ilchon_id=ilchon_id)
        return {"ok": True, "ilchon": item}
    except Exception as e:
        raise _http_err(e) from e


@router.post("/{ilchon_id}/revoke")
def revoke_ilchon(
    ilchon_id: int,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    try:
        item = svc.revoke(db, owner_user_id=user.id, ilchon_id=ilchon_id)
        return {"ok": True, "ilchon": item}
    except Exception as e:
        raise _http_err(e) from e


@router.patch("/{ilchon_id}/notify")
def patch_notify(
    ilchon_id: int,
    body: NotifyBody,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    try:
        item = svc.update_notify_flags(
            db,
            owner_user_id=user.id,
            ilchon_id=ilchon_id,
            notify_service=body.notify_service,
            notify_jesa=body.notify_jesa,
        )
        return {"ok": True, "ilchon": item}
    except Exception as e:
        raise _http_err(e) from e
