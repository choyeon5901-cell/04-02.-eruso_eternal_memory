"""
가족 구성원 API — 기억의 공유(SHARE) 이상

  GET    /api/app/family                    목록 + 좌석 쿼터
  GET    /api/app/family/quota              좌석 쿼터만
  POST   /api/app/family                    구성원 등록(초대코드 자동발급)
  POST   /api/app/family/seats              좌석 구매(포인트)
  DELETE /api/app/family/{id}               구성원 해제
  POST   /api/app/family/{id}/reissue       초대코드 재발급

  GET    /api/app/family/invite/{code}           초대 미리보기(공개)
  POST   /api/app/family/invite/{code}/send-otp  SMS OTP 발송
  POST   /api/app/family/invite/{code}/claim     코드(+OTP) 자동 로그인
"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.user import User
from app.services import family_service as svc
from app.services.jwt_service import verify_token
from app.services.pricing.points_service import PointsInsufficientError

router = APIRouter(prefix="/api/app/family", tags=["app-family"])
_bearer = HTTPBearer(auto_error=False)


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
    if isinstance(exc, PointsInsufficientError):
        return HTTPException(402, str(exc) or "포인트가 부족합니다.")
    if isinstance(exc, ValueError):
        return HTTPException(400, str(exc))
    return HTTPException(500, str(exc) or "오류가 발생했습니다.")


class RegisterBody(BaseModel):
    member_name: str = Field(..., min_length=1, max_length=100)
    member_phone: Optional[str] = Field(None, max_length=50)
    member_email: Optional[str] = Field(None, max_length=255)
    relation_label: Optional[str] = Field(None, max_length=50)
    note: Optional[str] = Field(None, max_length=500)
    member_user_id: Optional[int] = None
    pay_with_points: bool = False


class SeatPurchaseBody(BaseModel):
    quantity: int = Field(1, ge=1, le=50)


class ClaimBody(BaseModel):
    otp: Optional[str] = Field(None, max_length=12)


def _require_family_owner(user: User) -> None:
    """가족 초대 계정은 가족 등록·좌석 관리 불가 (소유자만)."""
    provider = (getattr(user, "provider", None) or "").strip()
    if provider == "family_invite":
        raise PermissionError(
            "가족 계정은 열람만 가능합니다. 가족 등록·초대는 추모관 소유자만 할 수 있습니다."
        )


@router.get("")
def list_family(user: User = Depends(_require_user), db: Session = Depends(get_db)):
    try:
        _require_family_owner(user)
        return {
            "ok": True,
            "quota": svc.get_quota(db, user.id),
            "items": svc.list_members(db, user.id),
        }
    except Exception as e:
        raise _http_err(e)


@router.get("/quota")
def family_quota(user: User = Depends(_require_user), db: Session = Depends(get_db)):
    try:
        _require_family_owner(user)
        return {"ok": True, "quota": svc.get_quota(db, user.id)}
    except Exception as e:
        raise _http_err(e)


@router.get("/invite/{code}")
def family_invite_preview(code: str, db: Session = Depends(get_db)):
    try:
        return {"ok": True, "invite": svc.get_invite_public(db, code)}
    except Exception as e:
        raise _http_err(e)


@router.post("/invite/{code}/send-otp")
def family_invite_send_otp(code: str, db: Session = Depends(get_db)):
    try:
        return svc.send_invite_otp(db, code)
    except Exception as e:
        raise _http_err(e)


@router.post("/invite/{code}/claim")
def family_invite_claim(
    code: str,
    body: ClaimBody = ClaimBody(),
    db: Session = Depends(get_db),
):
    try:
        result = svc.claim_invite(db, invite_code=code, otp=body.otp)
        return {"ok": True, **result}
    except Exception as e:
        raise _http_err(e)


@router.post("")
def register_family(
    body: RegisterBody,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    try:
        _require_family_owner(user)
        result = svc.add_member(
            db,
            user.id,
            member_name=body.member_name,
            member_phone=body.member_phone,
            member_email=body.member_email,
            relation_label=body.relation_label,
            note=body.note,
            member_user_id=body.member_user_id,
            pay_with_points=body.pay_with_points,
        )
        return {"ok": True, **result}
    except Exception as e:
        raise _http_err(e)


@router.post("/seats")
def purchase_seats(
    body: SeatPurchaseBody,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    try:
        _require_family_owner(user)
        result = svc.purchase_seat_with_points(db, user.id, body.quantity)
        return {"ok": True, "quota": result}
    except Exception as e:
        raise _http_err(e)


@router.post("/{member_id}/reissue")
def reissue_family_invite(
    member_id: int,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    try:
        _require_family_owner(user)
        result = svc.reissue_invite(db, user.id, member_id)
        return {"ok": True, **result}
    except Exception as e:
        raise _http_err(e)


@router.delete("/{member_id}")
def delete_family(
    member_id: int,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    try:
        _require_family_owner(user)
        result = svc.remove_member(db, user.id, member_id)
        return {"ok": True, **result}
    except Exception as e:
        raise _http_err(e)
