"""
관리자 — 기일·생신·명절 알림 발송 API
  GET  /api/admin/anniversary-notify/channels
  GET  /api/admin/anniversary-notify/preview?date=YYYY-MM-DD
  POST /api/admin/anniversary-notify/send
  GET  /api/admin/anniversary-notify/logs
  GET  /api/admin/anniversary-notify/policy
"""
from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.constants.pricing import (
    ANNIVERSARY_CHANNELS_BY_PLAN,
    ANNIVERSARY_EVENT_LABELS,
    ANNIVERSARY_EVENTS_BY_PLAN,
    PLAN_DISPLAY_ALIAS,
)
from app.db import get_db
from app.models.user import User
from app.services.anniversary_channels import get_all_channel_status
from app.services.anniversary_notify_service import (
    list_recent_logs,
    process_anniversary_notifications,
)
from app.services.jwt_service import verify_token

router = APIRouter(prefix="/api/admin/anniversary-notify", tags=["admin-anniversary-notify"])
_bearer = HTTPBearer(auto_error=False)


def _require_admin(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if not credentials:
        raise HTTPException(401, "인증이 필요합니다.")
    payload = verify_token(credentials.credentials, "access")
    uid = int(payload["sub"])
    user = db.query(User).filter(User.id == uid).first()
    role = (getattr(user, "role", None) or "").strip().lower() if user else ""
    user_type = (getattr(user, "user_type", None) or "").strip().lower() if user else ""
    if not user or not (role in ("admin", "staff") or user_type in ("admin", "staff")):
        raise HTTPException(403, "관리자 권한이 필요합니다.")
    return user


def _parse_day(raw: Optional[str], label: str = "date") -> Optional[date]:
    if not raw:
        return None
    try:
        return date.fromisoformat(str(raw)[:10])
    except ValueError:
        raise HTTPException(400, f"{label} 형식이 올바르지 않습니다 (YYYY-MM-DD).")


class SendBody(BaseModel):
    date: Optional[str] = Field(None, description="YYYY-MM-DD, 기본 오늘")
    date_from: Optional[str] = None
    date_to: Optional[str] = None
    channels: list[str] = Field(default_factory=lambda: ["notice"])
    room_ids: Optional[list[int]] = None
    dry_run: bool = False


@router.get("/policy")
def get_policy(admin: User = Depends(_require_admin)):
    return {
        "plans": [
            {
                "plan_code": code,
                "plan_name": PLAN_DISPLAY_ALIAS.get(code, code),
                "events": [
                    {"type": e, "label": ANNIVERSARY_EVENT_LABELS.get(e, e)}
                    for e in events
                ],
                "channels": list(ANNIVERSARY_CHANNELS_BY_PLAN.get(code, ("notice",))),
            }
            for code, events in ANNIVERSARY_EVENTS_BY_PLAN.items()
        ],
        "channels": {
            "notice": "공지알림(인앱) — 전 요금제",
            "email": "이메일 — SMTP 설정 시 (유료 요금제)",
            "sms": "SMS — API 키 등록 시 (기억의 시작 이상)",
            "kakao": "카카오 알림톡 — API 키 등록 시 (기억의 시작 이상)",
        },
        "plan_source": {
            "table": "user_subscriptions",
            "column": "plan_code",
            "active_filter": "status='active' AND expires_at > NOW()",
            "fallback": "구독 없으면 FREE",
        },
    }


@router.get("/channels")
def get_channels(admin: User = Depends(_require_admin)):
    return {"channels": get_all_channel_status()}


@router.get("/preview")
def preview(
    date_str: Optional[str] = Query(None, alias="date"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    start = _parse_day(date_from) or _parse_day(date_str) or date.today()
    end = _parse_day(date_to) or start
    if end < start:
        raise HTTPException(400, "종료일이 시작일보다 빠를 수 없습니다.")
    result = process_anniversary_notifications(
        db,
        date_from=start,
        date_to=end,
        channels=["notice"],
        dry_run=True,
        admin_id=admin.id,
    )
    return result


@router.post("/send")
def send(
    body: SendBody,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    start = _parse_day(body.date_from) or _parse_day(body.date) or date.today()
    end = _parse_day(body.date_to) or start
    if end < start:
        raise HTTPException(400, "종료일이 시작일보다 빠를 수 없습니다.")

    allowed = {"notice", "email", "sms", "kakao"}
    channels = [c for c in (body.channels or ["notice"]) if c in allowed]
    if not channels:
        channels = ["notice"]

    return process_anniversary_notifications(
        db,
        date_from=start,
        date_to=end,
        channels=channels,
        room_ids=body.room_ids,
        dry_run=body.dry_run,
        admin_id=admin.id,
    )


@router.get("/logs")
def logs(
    limit: int = Query(50, ge=1, le=200),
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    return {"logs": list_recent_logs(db, limit=limit)}
