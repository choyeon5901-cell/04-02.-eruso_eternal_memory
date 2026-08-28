"""
일촌(1촌) 서비스

흐름:
  1) 방 주인(SHARE+) 등록 → status=guest + invite_code
  2) 게스트(로그인 회원) 신청 → status=pending
  3) 방 주인 승인 → status=active (일촌관계)
  4) active + notify_* → 제사당/서비스 알림 공유 수신자

정본 요금제: get_effective_plan_code / PlanFeatures.co_management
"""
from __future__ import annotations

import logging
import secrets
from datetime import datetime
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.constants.pricing import get_plan_features
from app.models.ilchon import IlchonRelation
from app.models.memorial_room import MemorialRoom
from app.models.user import User
from app.services.aes256_crypto import decrypt_text
from app.services.pricing.subscription_service import get_effective_plan_code

logger = logging.getLogger("eruso.ilchon")

STATUS_GUEST = "guest"
STATUS_PENDING = "pending"
STATUS_ACTIVE = "active"
STATUS_REJECTED = "rejected"
STATUS_REVOKED = "revoked"

OPEN_STATUSES = (STATUS_GUEST, STATUS_PENDING, STATUS_ACTIVE)
ILCHON_MAX_PER_ROOM = 20


def _safe_decrypt(val: Optional[str]) -> str:
    if not val:
        return ""
    try:
        return decrypt_text(val)
    except Exception:
        return val or ""


def _new_invite_code() -> str:
    # URL/경로에 안전한 영숫자만 (token_urlsafe의 - _ 제거)
    return secrets.token_hex(10)


def owner_plan_allows_ilchon(db: Session, owner_user_id: int) -> tuple[bool, str]:
    code = get_effective_plan_code(db, owner_user_id)
    feat = get_plan_features(code)
    if feat and feat.co_management:
        return True, code
    return False, code


def require_room_owner(db: Session, room_id: int, user_id: int) -> MemorialRoom:
    room = db.query(MemorialRoom).filter(MemorialRoom.id == int(room_id)).first()
    if not room:
        raise ValueError("추모관을 찾을 수 없습니다.")
    if int(room.owner_user_id or 0) != int(user_id):
        raise PermissionError("추모관 소유자만 일촌을 관리할 수 있습니다.")
    return room


def _serialize(row: IlchonRelation, *, member: Optional[User] = None) -> dict[str, Any]:
    return {
        "id": row.id,
        "room_id": row.room_id,
        "owner_user_id": row.owner_user_id,
        "member_user_id": row.member_user_id,
        "guest_name": row.guest_name,
        "guest_phone": row.guest_phone,
        "guest_email": row.guest_email,
        "relation_label": row.relation_label,
        "status": row.status,
        "invite_code": row.invite_code,
        "notify_service": bool(row.notify_service),
        "notify_jesa": bool(row.notify_jesa),
        "note": row.note,
        "invited_at": row.invited_at.isoformat() if row.invited_at else None,
        "claimed_at": row.claimed_at.isoformat() if row.claimed_at else None,
        "approved_at": row.approved_at.isoformat() if row.approved_at else None,
        "member_name": (member.name if member else None) or row.guest_name,
    }


def register_guest(
    db: Session,
    *,
    owner_user_id: int,
    room_id: int,
    guest_name: str,
    guest_phone: Optional[str] = None,
    guest_email: Optional[str] = None,
    relation_label: Optional[str] = None,
    note: Optional[str] = None,
    notify_service: bool = True,
    notify_jesa: bool = True,
) -> dict:
    """1촌 등록 — 게스트 단계."""
    room = require_room_owner(db, room_id, owner_user_id)
    ok, plan = owner_plan_allows_ilchon(db, owner_user_id)
    if not ok:
        raise PermissionError(
            f"일촌은 기억의 공유(SHARE) 이상에서 이용할 수 있습니다. (현재: {plan})"
        )

    open_count = (
        db.query(IlchonRelation)
        .filter(
            IlchonRelation.room_id == room.id,
            IlchonRelation.status.in_(OPEN_STATUSES),
        )
        .count()
    )
    if open_count >= ILCHON_MAX_PER_ROOM:
        raise ValueError(f"일촌은 추모관당 최대 {ILCHON_MAX_PER_ROOM}명까지 등록할 수 있습니다.")

    name = (guest_name or "").strip()
    if not name:
        raise ValueError("게스트 이름을 입력해 주세요.")

    row = IlchonRelation(
        room_id=room.id,
        owner_user_id=owner_user_id,
        guest_name=name,
        guest_phone=(guest_phone or "").strip() or None,
        guest_email=(guest_email or "").strip() or None,
        relation_label=(relation_label or "").strip() or None,
        status=STATUS_GUEST,
        invite_code=_new_invite_code(),
        notify_service=bool(notify_service),
        notify_jesa=bool(notify_jesa),
        note=(note or "").strip() or None,
        invited_at=datetime.utcnow(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    logger.info("ilchon register: room=%s owner=%s id=%s", room.id, owner_user_id, row.id)
    return _serialize(row)


def claim_invite(db: Session, *, invite_code: str, member_user_id: int) -> dict:
    """게스트가 초대 코드로 일촌 신청 → pending."""
    code = (invite_code or "").strip()
    if not code:
        raise ValueError("초대 코드가 필요합니다.")

    row = db.query(IlchonRelation).filter(IlchonRelation.invite_code == code).first()
    if not row:
        raise ValueError("유효하지 않은 초대 코드입니다.")
    if row.status == STATUS_ACTIVE:
        raise ValueError("이미 승인된 일촌입니다.")
    if row.status in (STATUS_REJECTED, STATUS_REVOKED):
        raise ValueError("종료된 초대입니다. 방 주인에게 다시 초대해 달라고 요청하세요.")
    if int(row.owner_user_id) == int(member_user_id):
        raise ValueError("본인을 일촌으로 등록할 수 없습니다.")

    existing = (
        db.query(IlchonRelation)
        .filter(
            IlchonRelation.room_id == row.room_id,
            IlchonRelation.member_user_id == member_user_id,
            IlchonRelation.status.in_((STATUS_PENDING, STATUS_ACTIVE)),
        )
        .first()
    )
    if existing and existing.id != row.id:
        raise ValueError("이미 이 추모관에 일촌 신청/관계가 있습니다.")

    user = db.query(User).filter(User.id == int(member_user_id)).first()
    if not user:
        raise ValueError("사용자를 찾을 수 없습니다.")

    row.member_user_id = int(member_user_id)
    row.status = STATUS_PENDING
    row.claimed_at = datetime.utcnow()
    if not row.guest_name and user.name:
        row.guest_name = user.name
    db.commit()
    db.refresh(row)
    logger.info("ilchon claim: id=%s member=%s", row.id, member_user_id)
    return _serialize(row, member=user)


def approve(db: Session, *, owner_user_id: int, ilchon_id: int) -> dict:
    """일촌 등록 승인 → active."""
    row = db.query(IlchonRelation).filter(IlchonRelation.id == int(ilchon_id)).first()
    if not row:
        raise ValueError("일촌 신청을 찾을 수 없습니다.")
    require_room_owner(db, row.room_id, owner_user_id)
    ok, plan = owner_plan_allows_ilchon(db, owner_user_id)
    if not ok:
        raise PermissionError(f"일촌 승인은 SHARE 이상에서만 가능합니다. (현재: {plan})")
    if row.status != STATUS_PENDING:
        raise ValueError(f"승인 대기 상태가 아닙니다. (현재: {row.status})")
    if not row.member_user_id:
        raise ValueError("게스트가 아직 신청하지 않았습니다.")

    row.status = STATUS_ACTIVE
    row.approved_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    member = db.query(User).filter(User.id == row.member_user_id).first()
    logger.info("ilchon approve: id=%s member=%s", row.id, row.member_user_id)
    return _serialize(row, member=member)


def reject(db: Session, *, owner_user_id: int, ilchon_id: int) -> dict:
    row = db.query(IlchonRelation).filter(IlchonRelation.id == int(ilchon_id)).first()
    if not row:
        raise ValueError("일촌 신청을 찾을 수 없습니다.")
    require_room_owner(db, row.room_id, owner_user_id)
    if row.status not in (STATUS_PENDING, STATUS_GUEST):
        raise ValueError("거절할 수 있는 상태가 아닙니다.")
    row.status = STATUS_REJECTED
    row.revoked_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return _serialize(row)


def revoke(db: Session, *, owner_user_id: int, ilchon_id: int) -> dict:
    """일촌관계 해제."""
    row = db.query(IlchonRelation).filter(IlchonRelation.id == int(ilchon_id)).first()
    if not row:
        raise ValueError("일촌을 찾을 수 없습니다.")
    require_room_owner(db, row.room_id, owner_user_id)
    if row.status != STATUS_ACTIVE:
        raise ValueError("활성 일촌만 해제할 수 있습니다.")
    row.status = STATUS_REVOKED
    row.revoked_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return _serialize(row)


def update_notify_flags(
    db: Session,
    *,
    owner_user_id: int,
    ilchon_id: int,
    notify_service: Optional[bool] = None,
    notify_jesa: Optional[bool] = None,
) -> dict:
    row = db.query(IlchonRelation).filter(IlchonRelation.id == int(ilchon_id)).first()
    if not row:
        raise ValueError("일촌을 찾을 수 없습니다.")
    require_room_owner(db, row.room_id, owner_user_id)
    if notify_service is not None:
        row.notify_service = bool(notify_service)
    if notify_jesa is not None:
        row.notify_jesa = bool(notify_jesa)
    db.commit()
    db.refresh(row)
    return _serialize(row)


def list_for_owner(db: Session, *, owner_user_id: int, room_id: Optional[int] = None) -> list[dict]:
    q = db.query(IlchonRelation).filter(IlchonRelation.owner_user_id == int(owner_user_id))
    if room_id is not None:
        q = q.filter(IlchonRelation.room_id == int(room_id))
    rows = q.order_by(IlchonRelation.id.desc()).all()
    member_ids = [r.member_user_id for r in rows if r.member_user_id]
    members = {}
    if member_ids:
        for u in db.query(User).filter(User.id.in_(member_ids)).all():
            members[u.id] = u
    return [_serialize(r, member=members.get(r.member_user_id)) for r in rows]


def list_for_member(db: Session, *, member_user_id: int) -> list[dict]:
    rows = (
        db.query(IlchonRelation)
        .filter(
            IlchonRelation.member_user_id == int(member_user_id),
            IlchonRelation.status.in_((STATUS_PENDING, STATUS_ACTIVE)),
        )
        .order_by(IlchonRelation.id.desc())
        .all()
    )
    return [_serialize(r) for r in rows]


def get_by_invite_code(db: Session, invite_code: str) -> Optional[dict]:
    row = db.query(IlchonRelation).filter(IlchonRelation.invite_code == (invite_code or "").strip()).first()
    if not row:
        return None
    room = db.query(MemorialRoom).filter(MemorialRoom.id == row.room_id).first()
    data = _serialize(row)
    data["room_title"] = room.title if room else None
    return data


def list_notify_recipients(
    db: Session,
    room_id: int,
    *,
    kind: str = "service",
) -> list[dict]:
    """
    알림 공유 수신자 (active 일촌).
    kind: service | jesa
    """
    flag = IlchonRelation.notify_service if kind == "service" else IlchonRelation.notify_jesa
    rows = (
        db.query(IlchonRelation)
        .filter(
            IlchonRelation.room_id == int(room_id),
            IlchonRelation.status == STATUS_ACTIVE,
            IlchonRelation.member_user_id.isnot(None),
            flag.is_(True),
        )
        .all()
    )
    if not rows:
        return []

    users = {
        u.id: u
        for u in db.query(User)
        .filter(User.id.in_([r.member_user_id for r in rows]))
        .all()
    }
    out = []
    for r in rows:
        u = users.get(r.member_user_id)
        if not u:
            continue
        out.append({
            "ilchon_id": r.id,
            "user_id": u.id,
            "name": u.name or r.guest_name or "일촌",
            "email": _safe_decrypt(u.email) if u.email else (r.guest_email or ""),
            "phone": _safe_decrypt(u.phone) if u.phone else (r.guest_phone or ""),
            "relation_label": r.relation_label,
        })
    return out
