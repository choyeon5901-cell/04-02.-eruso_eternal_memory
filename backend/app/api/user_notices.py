"""
사용자 공지알림 조회 API
  GET  /api/app/notices
  POST /api/app/notices/read-all
  POST /api/app/notices/read-batch
  POST /api/app/notices/{id}/read
"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.user import User
from app.services.anniversary_notify_service import (
    count_unread_notices,
    list_user_notices,
    mark_all_notices_read,
    mark_notice_read,
    mark_notices_read_batch,
)
from app.services.jwt_service import verify_token

router = APIRouter(prefix="/api/app/notices", tags=["app-notices"])
_bearer = HTTPBearer(auto_error=False)


class ReadBatchBody(BaseModel):
    notice_ids: list[int] = Field(default_factory=list, description="읽음 처리할 알림 ID 목록")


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


@router.get("")
def get_my_notices(
    limit: int = 30,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    items = list_user_notices(db, user.id, limit=min(max(limit, 1), 100))
    unread = count_unread_notices(db, user.id)
    return {"notices": items, "unread_count": unread}


@router.post("/read-all")
def read_all_notices(
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    updated = mark_all_notices_read(db, user.id)
    return {"ok": True, "updated": updated, "unread_count": 0}


@router.post("/read-batch")
def read_batch_notices(
    body: ReadBatchBody,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    updated = mark_notices_read_batch(db, user.id, body.notice_ids)
    unread = count_unread_notices(db, user.id)
    return {"ok": True, "updated": updated, "unread_count": unread}


@router.post("/{notice_id}/read")
def read_notice(
    notice_id: int,
    user: User = Depends(_require_user),
    db: Session = Depends(get_db),
):
    ok = mark_notice_read(db, user.id, notice_id)
    if not ok:
        raise HTTPException(404, "공지를 찾을 수 없습니다.")
    return {"ok": True, "unread_count": count_unread_notices(db, user.id)}
