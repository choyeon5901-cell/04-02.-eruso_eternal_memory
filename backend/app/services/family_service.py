"""
가족 구성원 서비스 (FREE 체험 / PRESERVE / SHARE / ETERNAL)

- 무료 체험(FREE): 1명 무료 · 무료체험기간 한정 · 유료 가족 추가 없음
- 기억의 보존(PRESERVE): 무료 좌석 없음 · 추가 시 15,000원/명
- 기억의 공유(SHARE) / 영속(ETERNAL): 기본 2명 무료 · 초과 시 요금제별 단가
"""
from __future__ import annotations

import hashlib
import logging
import secrets
from datetime import datetime, timedelta
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.constants.pricing import family_seat_extra_krw, get_plan_features
from app.models.family import UserFamilyMember
from app.models.ilchon import IlchonRelation
from app.models.memorial_room import MemorialRoom
from app.models.user import User
from app.services.pricing.subscription_service import get_effective_plan_code

logger = logging.getLogger("eruso.family")

STATUS_ACTIVE = "active"
STATUS_REMOVED = "removed"
SEAT_FREE = "free"
SEAT_PAID = "paid"

INVITE_INVITED = "invited"
INVITE_ACTIVE = "active"
INVITE_REVOKED = "revoked"

OTP_TTL_MIN = 5
ILCHON_MAX_PER_ROOM = 20

# 가족 구성 제공 요금제 (요금표·게이트와 동기)
FAMILY_PLAN_CODES = frozenset({"FREE", "PRESERVE", "SHARE", "ETERNAL"})


def owner_plan_allows_family(db: Session, owner_user_id: int) -> tuple[bool, str, int]:
    """
    반환: (허용여부, plan_code, 무료 좌석 수)
    FREE=1 / PRESERVE=0(유료만) / SHARE·ETERNAL=2
    """
    code = (get_effective_plan_code(db, owner_user_id) or "FREE").upper()
    if code not in FAMILY_PLAN_CODES:
        return False, code, 0
    feat = get_plan_features(code)
    free = int(getattr(feat, "family_free_seats", 0) or 0) if feat else 0
    return True, code, free


def _active_count(db: Session, owner_user_id: int) -> int:
    return (
        db.query(UserFamilyMember)
        .filter(
            UserFamilyMember.owner_user_id == int(owner_user_id),
            UserFamilyMember.status == STATUS_ACTIVE,
        )
        .count()
    )


def _paid_seats(db: Session, owner_user_id: int) -> int:
    user = db.query(User).filter(User.id == int(owner_user_id)).first()
    if not user:
        return 0
    return max(0, int(getattr(user, "family_seat_extra", 0) or 0))


def get_quota(db: Session, owner_user_id: int) -> dict[str, Any]:
    allowed, code, free = owner_plan_allows_family(db, owner_user_id)
    # 유료 가족 추가: 보존·공유·영속 (무료 체험은 무료 좌석만)
    paid_extra_allowed = code in ("PRESERVE", "SHARE", "ETERNAL")
    used = _active_count(db, owner_user_id) if allowed else 0
    paid = _paid_seats(db, owner_user_id) if paid_extra_allowed else 0
    total = (free + paid) if allowed else 0
    remaining = max(0, total - used) if allowed else 0
    extra = family_seat_extra_krw(code) if paid_extra_allowed else 0
    return {
        "allowed": allowed,
        "plan_code": code,
        "free_seats": free,
        "paid_seats": paid,
        "total_seats": total,
        "used": used,
        "remaining": remaining,
        "extra_price_krw": extra,
        "paid_extra_allowed": paid_extra_allowed,
        "needs_purchase": paid_extra_allowed and remaining <= 0,
        "trial_limited": code == "FREE",
    }


def _new_invite_code() -> str:
    return secrets.token_hex(10)


def _normalize_phone(phone: Optional[str]) -> str:
    digits = "".join(ch for ch in str(phone or "") if ch.isdigit())
    if digits.startswith("82") and len(digits) >= 11:
        digits = "0" + digits[2:]
    return digits


def _mask_phone(phone: Optional[str]) -> Optional[str]:
    d = _normalize_phone(phone)
    if len(d) < 7:
        return None
    return f"{d[:3]}****{d[-4:]}"


def _requires_sms(row: UserFamilyMember) -> bool:
    return bool(_normalize_phone(row.member_phone))


def _hash_otp(code: str) -> str:
    return hashlib.sha256(str(code).strip().encode("utf-8")).hexdigest()


def _ensure_invite_code(db: Session, row: UserFamilyMember) -> UserFamilyMember:
    if row.invite_code and row.invite_status != INVITE_REVOKED:
        return row
    for _ in range(8):
        code = _new_invite_code()
        exists = (
            db.query(UserFamilyMember.id)
            .filter(UserFamilyMember.invite_code == code)
            .first()
        )
        if not exists:
            row.invite_code = code
            if row.invite_status != INVITE_ACTIVE:
                row.invite_status = INVITE_INVITED
            db.flush()
            return row
    raise ValueError("초대 코드를 발급하지 못했습니다.")


def _serialize(row: UserFamilyMember, *, public: bool = False) -> dict[str, Any]:
    base = {
        "id": row.id,
        "owner_user_id": row.owner_user_id,
        "member_user_id": row.member_user_id,
        "member_name": row.member_name,
        "relation_label": row.relation_label,
        "status": row.status,
        "seat_type": row.seat_type,
        "invite_code": row.invite_code,
        "invite_status": row.invite_status or INVITE_INVITED,
        "requires_sms": _requires_sms(row),
        "phone_masked": _mask_phone(row.member_phone),
        "claimed_at": row.claimed_at.isoformat() + "Z" if row.claimed_at else None,
        "created_at": row.created_at.isoformat() + "Z" if row.created_at else None,
        "updated_at": row.updated_at.isoformat() + "Z" if row.updated_at else None,
    }
    if public:
        return base
    base.update({
        "member_phone": row.member_phone,
        "member_email": row.member_email,
        "note": row.note,
    })
    return base


def list_members(db: Session, owner_user_id: int, *, include_removed: bool = False) -> list[dict]:
    q = db.query(UserFamilyMember).filter(UserFamilyMember.owner_user_id == int(owner_user_id))
    if not include_removed:
        q = q.filter(UserFamilyMember.status == STATUS_ACTIVE)
    rows = q.order_by(UserFamilyMember.id.desc()).all()
    changed = False
    out = []
    for r in rows:
        if r.status == STATUS_ACTIVE and not r.invite_code:
            _ensure_invite_code(db, r)
            changed = True
        out.append(_serialize(r))
    if changed:
        db.commit()
    return out


def grant_paid_seats(db: Session, owner_user_id: int, quantity: int = 1) -> int:
    if quantity <= 0:
        raise ValueError("좌석 수량은 1 이상이어야 합니다.")
    allowed, code, _ = owner_plan_allows_family(db, owner_user_id)
    if not allowed:
        raise PermissionError(
            "기억의 보존 요금제에서는 가족 구성을 이용할 수 없습니다. (무료 체험·공유·영속만 가능)"
        )
    if code == "FREE":
        raise PermissionError(
            "무료 체험에서는 유료 가족 추가가 없습니다. "
            "체험기간 내 주인장 외 무료 2명까지 이용하거나, 기억의 공유·영속으로 업그레이드해 주세요."
        )
    if code not in ("PRESERVE", "SHARE", "ETERNAL"):
        raise PermissionError("유료 가족 추가는 기억의 보존·공유·영속 요금제에서만 가능합니다.")
    user = db.query(User).filter(User.id == int(owner_user_id)).with_for_update().first()
    if not user:
        raise ValueError("사용자를 찾을 수 없습니다.")
    cur = max(0, int(getattr(user, "family_seat_extra", 0) or 0))
    user.family_seat_extra = cur + int(quantity)
    db.flush()
    return int(user.family_seat_extra)


def purchase_seat_with_points(db: Session, owner_user_id: int, quantity: int = 1) -> dict[str, Any]:
    from app.services.pricing.points_service import debit_points

    _, code, _ = owner_plan_allows_family(db, owner_user_id)
    if code == "FREE":
        raise PermissionError(
            "무료 체험에서는 유료 가족 추가가 없습니다. 기억의 보존·공유·영속으로 업그레이드해 주세요."
        )
    if code not in ("PRESERVE", "SHARE", "ETERNAL"):
        raise PermissionError("유료 가족 추가는 기억의 보존·공유·영속 요금제에서만 가능합니다.")

    qty = max(1, int(quantity or 1))
    unit = family_seat_extra_krw(code)
    cost = unit * qty
    debit_points(
        db,
        user_id=owner_user_id,
        amount=cost,
        related_entity_type="family_seat",
        related_entity_id=None,
        memo=f"가족 좌석 {qty}석 구매",
    )
    total = grant_paid_seats(db, owner_user_id, qty)
    db.commit()
    return {**get_quota(db, owner_user_id), "purchased": qty, "paid_seats_total": total}


def add_member(
    db: Session,
    owner_user_id: int,
    *,
    member_name: str,
    member_phone: Optional[str] = None,
    member_email: Optional[str] = None,
    relation_label: Optional[str] = None,
    note: Optional[str] = None,
    member_user_id: Optional[int] = None,
    pay_with_points: bool = False,
) -> dict[str, Any]:
    allowed, plan_code, free = owner_plan_allows_family(db, owner_user_id)
    if not allowed:
        raise PermissionError(
            "가족 추가는 무료 체험·기억의 보존·공유·영속 요금제에서 이용할 수 있습니다."
        )
    name = (member_name or "").strip()
    if len(name) < 1:
        raise ValueError("이름을 입력해 주세요.")

    quota = get_quota(db, owner_user_id)
    unit_price = int(quota.get("extra_price_krw") or family_seat_extra_krw(plan_code))
    if quota["remaining"] <= 0:
        if quota.get("plan_code") == "FREE" or not quota.get("paid_extra_allowed"):
            raise ValueError(
                f"가족 등록 한도가 가득 찼습니다. "
                f"(무료 체험 {free}명 / 사용 {quota['used']}명) "
                f"유료 가족 추가는 없으며, 유료 요금제로 업그레이드해 주세요."
            )
        if not pay_with_points:
            raise ValueError(
                f"가족 등록 한도가 가득 찼습니다. "
                f"(무료 {free}명 + 추가 {quota['paid_seats']}석 / 사용 {quota['used']}명) "
                f"추가 1명당 {unit_price:,}원입니다."
            )
        from app.services.pricing.points_service import debit_points

        debit_points(
            db,
            user_id=owner_user_id,
            amount=unit_price,
            related_entity_type="family_seat",
            related_entity_id=None,
            memo="가족 좌석 1석 구매(등록 시)",
        )
        grant_paid_seats(db, owner_user_id, 1)
        quota = get_quota(db, owner_user_id)

    used_before = int(quota["used"])
    seat_type = SEAT_FREE if used_before < free else SEAT_PAID
    phone = _normalize_phone(member_phone) or None

    row = UserFamilyMember(
        owner_user_id=int(owner_user_id),
        member_user_id=int(member_user_id) if member_user_id else None,
        member_name=name[:100],
        member_phone=phone[:50] if phone else None,
        member_email=(member_email or "").strip()[:255] or None,
        relation_label=(relation_label or "").strip()[:50] or None,
        note=(note or "").strip()[:500] or None,
        status=STATUS_ACTIVE,
        seat_type=seat_type,
        invite_status=INVITE_ACTIVE if member_user_id else INVITE_INVITED,
        invite_code=_new_invite_code(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"member": _serialize(row), "quota": get_quota(db, owner_user_id)}


def remove_member(db: Session, owner_user_id: int, member_id: int) -> dict[str, Any]:
    row = (
        db.query(UserFamilyMember)
        .filter(
            UserFamilyMember.id == int(member_id),
            UserFamilyMember.owner_user_id == int(owner_user_id),
        )
        .first()
    )
    if not row:
        raise ValueError("가족 구성원을 찾을 수 없습니다.")
    if row.status == STATUS_REMOVED:
        return {"member": _serialize(row), "quota": get_quota(db, owner_user_id)}
    row.status = STATUS_REMOVED
    row.invite_status = INVITE_REVOKED
    row.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return {"member": _serialize(row), "quota": get_quota(db, owner_user_id)}


def reissue_invite(db: Session, owner_user_id: int, member_id: int) -> dict[str, Any]:
    row = (
        db.query(UserFamilyMember)
        .filter(
            UserFamilyMember.id == int(member_id),
            UserFamilyMember.owner_user_id == int(owner_user_id),
            UserFamilyMember.status == STATUS_ACTIVE,
        )
        .first()
    )
    if not row:
        raise ValueError("가족 구성원을 찾을 수 없습니다.")
    row.invite_code = _new_invite_code()
    row.invite_status = INVITE_ACTIVE if row.member_user_id else INVITE_INVITED
    row.otp_hash = None
    row.otp_expires_at = None
    row.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return {"member": _serialize(row)}


def get_invite_public(db: Session, invite_code: str) -> dict[str, Any]:
    code = (invite_code or "").strip()
    row = db.query(UserFamilyMember).filter(UserFamilyMember.invite_code == code).first()
    if not row or row.status != STATUS_ACTIVE or row.invite_status == INVITE_REVOKED:
        raise ValueError("유효하지 않은 초대 코드입니다.")
    owner = db.query(User).filter(User.id == row.owner_user_id).first()
    owner_name = ""
    if owner:
        try:
            from app.services.aes256_crypto import decrypt_text
            owner_name = decrypt_text(owner.name) if owner.name else (owner.login_id or "")
        except Exception:
            owner_name = owner.login_id or ""
    data = _serialize(row, public=True)
    data["owner_name"] = owner_name or "가족"
    data["already_linked"] = bool(row.member_user_id)

    # 추모관 이름(고인명) — UI 「○○ 추모관의 가족」용
    memorial_label = ""
    try:
        room = (
            db.query(MemorialRoom)
            .filter(MemorialRoom.owner_user_id == row.owner_user_id)
            .order_by(MemorialRoom.id.asc())
            .first()
        )
        if room is not None:
            deceased_name = ""
            if getattr(room, "deceased", None) is not None:
                deceased_name = (room.deceased.name or "").strip()
            memorial_label = (
                deceased_name
                or (room.memorial_name or "").strip()
                or (room.title or "").strip()
            )
            # "○○ 추모관" 형태면 이름만 남김
            if memorial_label.endswith(" 추모관"):
                memorial_label = memorial_label[: -len(" 추모관")].strip()
            data["room_id"] = room.id
            data["room_title"] = room.title
    except Exception:
        logger.exception("invite memorial label lookup failed owner=%s", row.owner_user_id)
    data["memorial_name"] = memorial_label
    data["deceased_name"] = memorial_label
    return data


def send_invite_otp(db: Session, invite_code: str) -> dict[str, Any]:
    from app.services.anniversary_channels import send_sms, sms_channel_status

    row = db.query(UserFamilyMember).filter(
        UserFamilyMember.invite_code == (invite_code or "").strip()
    ).first()
    if not row or row.status != STATUS_ACTIVE or row.invite_status == INVITE_REVOKED:
        raise ValueError("유효하지 않은 초대 코드입니다.")
    if not _requires_sms(row):
        raise ValueError("등록된 휴대폰이 없어 SMS 인증이 필요하지 않습니다. 바로 입장해 주세요.")

    otp = f"{secrets.randbelow(1_000_000):06d}"
    row.otp_hash = _hash_otp(otp)
    row.otp_expires_at = datetime.utcnow() + timedelta(minutes=OTP_TTL_MIN)
    db.commit()

    phone = _normalize_phone(row.member_phone)
    msg = f"[이루소] 가족 초대 인증번호 {otp} (유효 {OTP_TTL_MIN}분)"
    sms = send_sms(phone, msg, meta={"kind": "family_invite_otp", "family_id": row.id})
    configured = bool(sms_channel_status().get("configured"))
    out = {
        "ok": True,
        "requires_sms": True,
        "phone_masked": _mask_phone(phone),
        "expires_in_sec": OTP_TTL_MIN * 60,
        "sms_status": sms.get("status"),
    }
    # SMS 미연동/스텁이면 시범용으로 OTP 노출 (운영 키 준비 전)
    if not configured or sms.get("status") in ("queued_no_key", "sent_stub"):
        out["debug_otp"] = otp
        logger.info("family OTP debug family_id=%s otp=%s", row.id, otp)
    return out


def _create_family_user(db: Session, row: UserFamilyMember) -> User:
    from app.services.aes256_crypto import encrypt_text
    from app.services.password_hash import hash_password
    from app.services.pricing.subscription_service import activate_free_plan

    login_id = f"fm_{row.invite_code}"
    if db.query(User.id).filter(User.login_id == login_id).first():
        login_id = f"fm_{row.id}_{secrets.token_hex(3)}"

    email_norm = f"{login_id}@family.eruso.local"
    email_hash = hashlib.sha256(email_norm.encode("utf-8")).hexdigest()
    # email_hash 충돌 시 재시도
    if db.query(User.id).filter(User.email_hash == email_hash).first():
        email_norm = f"{login_id}_{secrets.token_hex(2)}@family.eruso.local"
        email_hash = hashlib.sha256(email_norm.encode("utf-8")).hexdigest()

    phone = _normalize_phone(row.member_phone) or ""
    user = User(
        login_id=login_id,
        password=hash_password(secrets.token_urlsafe(24)),
        name=encrypt_text(row.member_name),
        phone=encrypt_text(phone) if phone else None,
        email=encrypt_text(email_norm),
        email_hash=email_hash,
        provider="family_invite",
        provider_id=row.invite_code or str(row.id),
        user_type="visitor",
        role="user",
        verification_level="level1_view",
        relation_to_deceased=(row.relation_label or "")[:50],
        created_at=datetime.utcnow(),
        terms_agreed_at=datetime.utcnow(),
        privacy_agreed_at=datetime.utcnow(),
        terms_version="family_invite",
    )
    db.add(user)
    db.flush()
    try:
        activate_free_plan(db, user.id)
    except Exception as exc:
        logger.warning("family user free plan failed user=%s: %s", user.id, exc)
    return user


def _link_ilchon_for_owner_rooms(db: Session, row: UserFamilyMember, member: User) -> int:
    """소유자 추모관 전체에 일촌(active) 자동 연결. 반환: 연결된 방 수."""
    rooms = (
        db.query(MemorialRoom)
        .filter(MemorialRoom.owner_user_id == int(row.owner_user_id))
        .all()
    )
    linked = 0
    now = datetime.utcnow()
    for room in rooms:
        existing = (
            db.query(IlchonRelation)
            .filter(
                IlchonRelation.room_id == room.id,
                IlchonRelation.member_user_id == member.id,
                IlchonRelation.status.in_(("guest", "pending", "active")),
            )
            .first()
        )
        if existing:
            existing.status = "active"
            existing.member_user_id = member.id
            existing.approved_at = existing.approved_at or now
            existing.claimed_at = existing.claimed_at or now
            existing.notify_service = True
            existing.notify_jesa = True
            if not existing.guest_name:
                existing.guest_name = row.member_name
            linked += 1
            continue

        open_count = (
            db.query(IlchonRelation)
            .filter(
                IlchonRelation.room_id == room.id,
                IlchonRelation.status.in_(("guest", "pending", "active")),
            )
            .count()
        )
        if open_count >= ILCHON_MAX_PER_ROOM:
            logger.warning("family ilchon skip room=%s full", room.id)
            continue

        db.add(
            IlchonRelation(
                room_id=room.id,
                owner_user_id=row.owner_user_id,
                member_user_id=member.id,
                guest_name=row.member_name,
                guest_phone=row.member_phone,
                guest_email=row.member_email,
                relation_label=row.relation_label or "가족",
                status="active",
                invite_code=_new_invite_code(),
                notify_service=True,
                notify_jesa=True,
                note=f"family:{row.id}",
                invited_at=now,
                claimed_at=now,
                approved_at=now,
            )
        )
        linked += 1
    return linked


def claim_invite(
    db: Session,
    *,
    invite_code: str,
    otp: Optional[str] = None,
) -> dict[str, Any]:
    """
    초대코드(+SMS OTP if phone)로 자동 계정·로그인·일촌 연결.
    """
    from app.api.auth import get_role_by_user_id, serialize_user
    from app.services.jwt_service import create_access_token, create_refresh_token

    code = (invite_code or "").strip()
    row = db.query(UserFamilyMember).filter(UserFamilyMember.invite_code == code).first()
    if not row or row.status != STATUS_ACTIVE or row.invite_status == INVITE_REVOKED:
        raise ValueError("유효하지 않은 초대 코드입니다.")

    if _requires_sms(row):
        if not otp or not str(otp).strip():
            raise ValueError("휴대폰으로 받은 인증번호를 입력해 주세요.")
        if not row.otp_hash or not row.otp_expires_at:
            raise ValueError("먼저 인증번호 받기를 눌러 주세요.")
        if row.otp_expires_at < datetime.utcnow():
            raise ValueError("인증번호가 만료되었습니다. 다시 받아 주세요.")
        if _hash_otp(otp) != row.otp_hash:
            raise ValueError("인증번호가 일치하지 않습니다.")

    if row.member_user_id:
        user = db.query(User).filter(User.id == row.member_user_id).first()
        if not user:
            raise ValueError("연결된 계정을 찾을 수 없습니다. 초대 코드를 재발급해 주세요.")
        created = False
    else:
        user = _create_family_user(db, row)
        row.member_user_id = user.id
        created = True

    rooms_linked = _link_ilchon_for_owner_rooms(db, row, user)
    row.invite_status = INVITE_ACTIVE
    row.claimed_at = row.claimed_at or datetime.utcnow()
    row.otp_hash = None
    row.otp_expires_at = None
    row.updated_at = datetime.utcnow()

    # 소유자 추모관을 기본 진입점으로
    owner_rooms = (
        db.query(MemorialRoom)
        .filter(
            MemorialRoom.owner_user_id == int(row.owner_user_id),
            MemorialRoom.is_active == True,
        )
        .order_by(MemorialRoom.id.desc())
        .all()
    )
    redirect_room_id = owner_rooms[0].id if owner_rooms else None
    if redirect_room_id:
        user.default_room_id = int(redirect_room_id)

    db.commit()
    db.refresh(row)
    db.refresh(user)

    role = get_role_by_user_id(user.id, user)
    access_token = create_access_token(user.id, role)
    refresh_token = create_refresh_token(user.id)
    user_out = {
        **serialize_user(user),
        "default_room_id": getattr(user, "default_room_id", None) or redirect_room_id,
        "access_token": access_token,
        "refresh_token": refresh_token,
    }
    rooms_out = [
        {
            "id": r.id,
            "title": r.title,
            "template": getattr(r, "template", None),
            "viewer_role": "family",
        }
        for r in owner_rooms
    ]
    logger.info(
        "family claim: family_id=%s user=%s created=%s rooms=%s redirect=%s",
        row.id, user.id, created, rooms_linked, redirect_room_id,
    )
    return {
        "member": _serialize(row),
        "user": user_out,
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "account_created": created,
        "rooms_linked": rooms_linked,
        "rooms": rooms_out,
        "default_room_id": redirect_room_id,
        "redirect_room_id": redirect_room_id,
    }
