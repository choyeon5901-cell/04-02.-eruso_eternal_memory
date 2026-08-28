"""
app/api/admin_secondary_auth.py
시스템 관리(PII/회원권한/요금정산) 진입용 2차 암호 API
"""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.user import User
from app.services.auth_service import InvalidPasswordHashError, verify_password
from app.services.password_hash import hash_password
from app.services.jwt_service import create_secondary_token, verify_token

router = APIRouter(prefix="/api/admin/secondary-auth", tags=["admin-secondary-auth"])
_bearer = HTTPBearer(auto_error=False)


def _require_admin(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if not credentials:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "인증이 필요합니다.")
    payload = verify_token(credentials.credentials, "access")
    uid = int(payload["sub"])
    user = db.query(User).filter(User.id == uid).first()
    role = (getattr(user, "role", None) or "").strip().lower() if user else ""
    utype = (getattr(user, "user_type", None) or "").strip().lower() if user else ""
    if not user or not (role in ("admin", "staff") or utype in ("admin", "staff")):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "관리자 권한이 필요합니다.")
    return user


class SetupBody(BaseModel):
    password: str = Field(..., min_length=4, max_length=64)
    password_confirm: str = Field(..., min_length=4, max_length=64)


class VerifyBody(BaseModel):
    password: str = Field(..., min_length=1, max_length=64)


class ChangeBody(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=64)
    new_password: str = Field(..., min_length=4, max_length=64)
    new_password_confirm: str = Field(..., min_length=4, max_length=64)


@router.get("/status")
def secondary_status(admin: User = Depends(_require_admin)):
    configured = bool(getattr(admin, "secondary_password", None))
    return {
        "configured": configured,
        "login_id": admin.login_id,
        "user_id": admin.id,
    }


@router.post("/setup")
def secondary_setup(body: SetupBody, db: Session = Depends(get_db), admin: User = Depends(_require_admin)):
    """최초 2차 암호 설정 (미설정 계정만)"""
    if getattr(admin, "secondary_password", None):
        raise HTTPException(400, "이미 2차 암호가 설정되어 있습니다. 변경 API를 이용하세요.")
    if body.password != body.password_confirm:
        raise HTTPException(400, "비밀번호 확인이 일치하지 않습니다.")
    if len(body.password.strip()) < 4:
        raise HTTPException(400, "2차 암호는 4자 이상이어야 합니다.")

    admin.secondary_password = hash_password(body.password.strip())
    db.commit()
    token = create_secondary_token(admin.id)
    return {
        "ok": True,
        "configured": True,
        "secondary_token": token,
        "message": "2차 암호가 설정되었습니다.",
    }


@router.post("/verify")
def secondary_verify(body: VerifyBody, db: Session = Depends(get_db), admin: User = Depends(_require_admin)):
    """2차 암호 검증 → secondary_token 발급"""
    stored = getattr(admin, "secondary_password", None)
    if not stored:
        raise HTTPException(400, "2차 암호가 아직 설정되지 않았습니다. 먼저 설정해 주세요.")
    try:
        ok = verify_password(body.password, stored)
    except InvalidPasswordHashError:
        raise HTTPException(500, "저장된 2차 암호 형식이 올바르지 않습니다. 재설정이 필요합니다.")
    if not ok:
        raise HTTPException(401, "2차 암호가 올바르지 않습니다.")

    token = create_secondary_token(admin.id)
    return {"ok": True, "secondary_token": token}


@router.post("/change")
def secondary_change(body: ChangeBody, db: Session = Depends(get_db), admin: User = Depends(_require_admin)):
    """2차 암호 변경"""
    stored = getattr(admin, "secondary_password", None)
    if not stored:
        raise HTTPException(400, "설정된 2차 암호가 없습니다. setup 을 먼저 호출하세요.")
    if body.new_password != body.new_password_confirm:
        raise HTTPException(400, "새 비밀번호 확인이 일치하지 않습니다.")
    try:
        ok = verify_password(body.current_password, stored)
    except InvalidPasswordHashError:
        raise HTTPException(500, "저장된 2차 암호 형식이 올바르지 않습니다.")
    if not ok:
        raise HTTPException(401, "현재 2차 암호가 올바르지 않습니다.")

    admin.secondary_password = hash_password(body.new_password.strip())
    db.commit()
    token = create_secondary_token(admin.id)
    return {"ok": True, "secondary_token": token, "message": "2차 암호가 변경되었습니다."}


class CheckBody(BaseModel):
    secondary_token: str


@router.post("/check")
def secondary_check_token(body: CheckBody, admin: User = Depends(_require_admin)):
    try:
        payload = verify_token(body.secondary_token, "secondary")
    except HTTPException:
        return {"ok": False, "valid": False}
    if str(payload.get("sub")) != str(admin.id):
        return {"ok": False, "valid": False}
    return {"ok": True, "valid": True}
