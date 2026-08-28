"""
제사당·서비스 알림을 일촌에게 공유 발송하는 헬퍼.

anniversary_notify_service 외(제사당 SSO 연계 등)에서 호출.
"""
from __future__ import annotations

import logging
import re
from datetime import datetime, timedelta
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.memorial_room import MemorialRoom
from app.models.user import User
from app.models.user_notice import UserNotice
from app.services.aes256_crypto import decrypt_text
from app.services.ilchon_service import list_notify_recipients

logger = logging.getLogger("eruso.ilchon_notify")

_ROOM_CODE_RE = re.compile(r"방번호\s*[A-Z0-9]{4,12}", re.IGNORECASE)


def _safe_name(user: Optional[User]) -> str:
    if not user:
        return "추모관 주인"
    raw = user.name
    if not raw:
        return user.login_id or "추모관 주인"
    try:
        return decrypt_text(raw) or user.login_id or "추모관 주인"
    except Exception:
        return raw or user.login_id or "추모관 주인"


def _normalize_room_code(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    code = re.sub(r"[^A-Za-z0-9]", "", str(raw)).upper()
    return code if len(code) >= 4 else None


def _body_with_room_code(body: str, jesa_room_code: Optional[str]) -> str:
    code = _normalize_room_code(jesa_room_code)
    if not code:
        return body
    if _ROOM_CODE_RE.search(body or ""):
        return body
    base = (body or "").rstrip()
    return f"{base}\n방번호 {code}" if base else f"방번호 {code}"


def share_notice_to_ilchon(
    db: Session,
    *,
    room_id: int,
    title: str,
    body: str,
    event_type: str = "service",
    kind: str = "service",
    category: str = "service",
    exclude_user_id: Optional[int] = None,
    jesa_room_code: Optional[str] = None,
    jesa_service_type: Optional[str] = None,
    commit: bool = False,
) -> int:
    """
    kind: service | jesa  (notify_service / notify_jesa 플래그)
    반환: 공유된 일촌 수
    """
    code = _normalize_room_code(jesa_room_code)
    svc = (jesa_service_type or "").strip().lower() or None
    final_body = _body_with_room_code(body, code)
    recipients = list_notify_recipients(db, room_id, kind=kind)
    n = 0
    for r in recipients:
        uid = int(r["user_id"])
        if exclude_user_id is not None and uid == int(exclude_user_id):
            continue
        db.add(UserNotice(
            user_id=uid,
            room_id=room_id,
            jesa_room_code=code,
            jesa_service_type=svc,
            category=category,
            event_type=event_type,
            title=title,
            body=final_body,
            is_read=False,
        ))
        n += 1
    if commit and n:
        db.commit()
    logger.info(
        "ilchon share notice room=%s kind=%s code=%s count=%s",
        room_id, kind, code, n,
    )
    return n


def resolve_owner_room(
    db: Session,
    owner_user_id: int,
    room_id: Optional[int] = None,
) -> Optional[MemorialRoom]:
    uid = int(owner_user_id)
    if room_id:
        room = (
            db.query(MemorialRoom)
            .filter(
                MemorialRoom.id == int(room_id),
                MemorialRoom.owner_user_id == uid,
            )
            .first()
        )
        if room:
            return room
    user = db.query(User).filter(User.id == uid).first()
    default_id = getattr(user, "default_room_id", None) if user else None
    if default_id:
        room = (
            db.query(MemorialRoom)
            .filter(
                MemorialRoom.id == int(default_id),
                MemorialRoom.owner_user_id == uid,
            )
            .first()
        )
        if room:
            return room
    return (
        db.query(MemorialRoom)
        .filter(MemorialRoom.owner_user_id == uid)
        .order_by(MemorialRoom.id.desc())
        .first()
    )


def enrich_jesa_notices_with_room_code(
    db: Session,
    *,
    room_id: int,
    jesa_room_code: str,
    jesa_service_type: Optional[str] = None,
    within_minutes: int = 60,
) -> int:
    """최근 제사당 알림에 방번호·서비스타입을 채운다. 반환: 갱신 건수."""
    code = _normalize_room_code(jesa_room_code)
    if not code:
        return 0
    svc = (jesa_service_type or "").strip().lower() or None
    since = datetime.utcnow() - timedelta(minutes=max(1, int(within_minutes)))
    rows = (
        db.query(UserNotice)
        .filter(
            UserNotice.room_id == int(room_id),
            UserNotice.event_type == "jesa",
            UserNotice.created_at >= since,
        )
        .all()
    )
    updated = 0
    for n in rows:
        changed = False
        if n.jesa_room_code != code:
            n.jesa_room_code = code
            changed = True
        if svc and n.jesa_service_type != svc:
            n.jesa_service_type = svc
            changed = True
        new_body = _body_with_room_code(n.body or "", code)
        if new_body != (n.body or ""):
            n.body = new_body
            changed = True
        if changed:
            updated += 1

    room = db.query(MemorialRoom).filter(MemorialRoom.id == int(room_id)).first()
    if room:
        room.last_jesa_room_code = code
        if svc:
            room.last_jesa_service_type = svc

    if updated or room:
        db.commit()
    return updated


def notify_ilchon_on_jesa_entry(
    db: Session,
    *,
    owner_user_id: int,
    room_id: Optional[int] = None,
    jesa_room_code: Optional[str] = None,
    jesa_service_type: Optional[str] = None,
    dedupe_minutes: int = 10,
) -> dict[str, Any]:
    """
    주인장 제사당 입장(SSO) / 방번호 확정 시 active+notify_jesa 일촌에게 인앱 공지.
    동일 추모관 기준 dedupe_minutes 내 이미 공지가 있으면 방번호만 보강.
    """
    room = resolve_owner_room(db, owner_user_id, room_id)
    if not room:
        return {"room_id": None, "notified": 0, "updated": 0, "skipped": "no_room"}

    code = _normalize_room_code(jesa_room_code)
    svc = (jesa_service_type or "").strip().lower() or None

    since = datetime.utcnow() - timedelta(minutes=max(1, int(dedupe_minutes)))
    recent = (
        db.query(UserNotice.id)
        .filter(
            UserNotice.room_id == room.id,
            UserNotice.event_type == "jesa",
            UserNotice.created_at >= since,
        )
        .first()
    )
    if recent:
        updated = 0
        if code:
            updated = enrich_jesa_notices_with_room_code(
                db,
                room_id=room.id,
                jesa_room_code=code,
                jesa_service_type=svc,
                within_minutes=max(dedupe_minutes, 60),
            )
        return {
            "room_id": room.id,
            "notified": 0,
            "updated": updated,
            "jesa_room_code": code,
            "skipped": "deduped",
        }

    owner = db.query(User).filter(User.id == int(owner_user_id)).first()
    owner_name = _safe_name(owner)
    room_title = room.title or getattr(room, "memorial_name", None) or f"추모관 #{room.id}"
    title = f"{room_title} 제사당 안내"
    body = f"{owner_name}님이 제사당에서 제사를 시작했습니다. 알림을 확인하고 함께해 주세요."
    if code:
        body = _body_with_room_code(body, code)

    notified = share_notice_to_ilchon(
        db,
        room_id=room.id,
        title=title,
        body=body,
        event_type="jesa",
        kind="jesa",
        category="jesa",
        exclude_user_id=int(owner_user_id),
        jesa_room_code=code,
        jesa_service_type=svc,
        commit=False,
    )
    if code:
        room.last_jesa_room_code = code
        if svc:
            room.last_jesa_service_type = svc
    if notified or code:
        db.commit()
    return {
        "room_id": room.id,
        "notified": notified,
        "updated": 0,
        "jesa_room_code": code,
        "skipped": None if notified else "no_recipients",
    }
