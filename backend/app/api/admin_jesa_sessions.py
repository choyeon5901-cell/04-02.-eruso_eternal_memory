# app/api/admin_jesa_sessions.py
"""관리자 — 제사방 현황 (대기/진행중/종료) · 이용권 원복."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.user import User
from app.services import jesa_session_service as jesa_svc

router = APIRouter(prefix="/api/admin/jesa-sessions", tags=["admin-jesa-sessions"])
_bearer = HTTPBearer(auto_error=False)


def _require_admin(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if not credentials:
        raise HTTPException(401, "인증이 필요합니다.")
    from app.services.jwt_service import verify_token

    payload = verify_token(credentials.credentials, "access")
    uid = int(payload["sub"])
    user = db.query(User).filter(User.id == uid).first()
    role = (getattr(user, "role", None) or "").strip().lower() if user else ""
    user_type = (getattr(user, "user_type", None) or "").strip().lower() if user else ""
    if not user or not (role in ("admin", "staff") or user_type in ("admin", "staff")):
        raise HTTPException(403, "관리자 권한이 필요합니다.")
    return user


def _require_admin_write(admin: User = Depends(_require_admin)) -> User:
    role = (getattr(admin, "role", None) or "").strip().lower()
    user_type = (getattr(admin, "user_type", None) or "").strip().lower()
    if role == "auditor" or user_type == "auditor":
        raise HTTPException(403, "감사 계정은 읽기만 가능합니다.")
    return admin


class EndBody(BaseModel):
    reason: Optional[str] = Field("admin", max_length=40)


class RestorePassBody(BaseModel):
    reason: str = Field(
        ...,
        min_length=2,
        max_length=200,
        description="원복 사유 (고객 요청·오소진 등)",
    )


class EmergencyPassBody(BaseModel):
    login_id: Optional[str] = Field(None, max_length=80, description="고객 login_id")
    user_id: Optional[int] = Field(None, description="고객 user id")
    order_id: Optional[str] = Field(None, max_length=64, description="주문 ID (있으면 우선)")
    service_type: str = Field("general", description="general | premium")
    reason: str = Field(
        ...,
        min_length=2,
        max_length=200,
        description="긴급 조치 사유",
    )


@router.get("/")
def list_jesa_sessions(
    response: Response,
    status: str = Query(
        "all",
        description="all|waiting|active|ended|used",
    ),
    service_type: Optional[str] = Query(None, description="general|premium"),
    q: Optional[str] = Query(None, description="코드·login_id·이름·주문ID·추모관명"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    admin: User = Depends(_require_admin),
):
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    items, total, summary = jesa_svc.list_sessions(
        db,
        status=status,
        service_type=service_type,
        q=q,
        date_from=date_from,
        date_to=date_to,
        limit=limit,
        offset=offset,
    )
    return {
        "ok": True,
        "summary": summary,
        "total": total,
        "limit": limit,
        "offset": offset,
        "sessions": items,
    }


@router.get("/summary")
def jesa_sessions_summary(
    db: Session = Depends(get_db),
    admin: User = Depends(_require_admin),
):
    _, _, summary = jesa_svc.list_sessions(db, status="active", limit=1, offset=0)
    return {"ok": True, "summary": summary}


@router.post("/passes/emergency-enable")
def admin_emergency_enable_jesa_pass(
    body: EmergencyPassBody,
    db: Session = Depends(get_db),
    admin: User = Depends(_require_admin_write),
):
    """
    긴급 조치 — 소진 목록에 없어도 login_id(또는 order_id)로
    즉시 미사용 이용권 원복·활성화·신규 부여.
    """
    if not (body.order_id or "").strip() and not (body.login_id or "").strip() and body.user_id is None:
        raise HTTPException(400, "login_id 또는 order_id를 입력해 주세요.")
    try:
        result = jesa_svc.emergency_enable_jesa_pass(
            db,
            login_id=body.login_id,
            user_id=body.user_id,
            order_id=body.order_id,
            service_type=body.service_type,
            reason=body.reason,
            admin_login=getattr(admin, "login_id", None),
            commit=True,
        )
    except ValueError as e:
        raise HTTPException(400, str(e)) from e

    order = result["order"]
    owner = result["owner"] or db.query(User).filter(User.id == order.user_id).first()
    action_labels = {
        "restored": "소진 이용권 원복",
        "activated": "주문 활성화(paid)",
        "granted": "신규 이용권 긴급 발급",
        "already_active": "이미 미사용 이용권 보유",
        "noop": "변경 없음",
    }
    return {
        "ok": True,
        "action": result["action"],
        "action_label": action_labels.get(result["action"], result["action"]),
        "enabled_by": admin.login_id,
        "reason": result["reason"],
        "service_type": result["service_type"],
        "pass": jesa_svc.serialize_waiting_pass(order, owner=owner),
    }


@router.post("/passes/{order_id}/restore")
def admin_restore_jesa_pass(
    order_id: str,
    body: RestorePassBody,
    db: Session = Depends(get_db),
    admin: User = Depends(_require_admin_write),
):
    """소진(used) 제사당 1회 이용권 → 미사용(paid) 원복 (재사용 가능)."""
    try:
        order = jesa_svc.restore_jesa_pass(
            db,
            order_id=order_id,
            reason=body.reason,
            admin_login=getattr(admin, "login_id", None),
            commit=True,
        )
    except ValueError as e:
        raise HTTPException(400, str(e)) from e

    if not order:
        raise HTTPException(404, "제사당 이용권 주문을 찾을 수 없습니다.")

    owner = db.query(User).filter(User.id == order.user_id).first()
    return {
        "ok": True,
        "restored_by": admin.login_id,
        "reason": body.reason,
        "pass": jesa_svc.serialize_waiting_pass(order, owner=owner),
    }


@router.post("/{session_id}/end")
def admin_end_session(
    session_id: int,
    body: Optional[EndBody] = None,
    db: Session = Depends(get_db),
    admin: User = Depends(_require_admin_write),
):
    reason = (body.reason if body else None) or "admin"
    row = jesa_svc.end_session(
        db,
        session_id=session_id,
        end_reason=reason,
        commit=True,
    )
    if not row:
        raise HTTPException(404, "세션을 찾을 수 없습니다.")
    return {
        "ok": True,
        "session": jesa_svc.serialize_session(row),
        "ended_by": admin.login_id,
    }
