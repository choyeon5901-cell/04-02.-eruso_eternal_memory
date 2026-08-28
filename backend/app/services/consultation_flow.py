"""온라인 추모관 이용신청 흐름 — 회원 매칭, 가입 안내, 개설 알림."""
from __future__ import annotations

import hashlib
import logging
import os
from typing import Optional

from sqlalchemy.orm import Session

from app.models.consultation import Consultation
from app.models.user import User
from app.services.aes256_crypto import decrypt_text
from app.core.timezone import now_kst

log = logging.getLogger(__name__)

OPEN_STATUSES = ("pending", "in_review", "approved")
MEMORIAL_OPEN_SERVICE = "온라인 추모관 개설"


def needs_membership(service_type: Optional[str]) -> bool:
    """회원가입이 필요한 상담은 온라인 추모관 개설만."""
    raw = "".join(str(service_type or "").split())
    return "추모관개설" in raw


def safe_decrypt(value: Optional[str]) -> str:
    if not value:
        return ""
    try:
        return str(decrypt_text(value) or "").strip()
    except Exception:
        return str(value).strip()


def normalize_phone(phone: Optional[str]) -> str:
    digits = "".join(ch for ch in str(phone or "") if ch.isdigit())
    if digits.startswith("82") and len(digits) >= 11:
        digits = "0" + digits[2:]
    return digits


def normalize_name(name: Optional[str]) -> str:
    import unicodedata
    return "".join(unicodedata.normalize("NFC", str(name or "")).split())


def phones_match(a: Optional[str], b: Optional[str]) -> bool:
    da, db = normalize_phone(a), normalize_phone(b)
    if len(da) < 10 or len(db) < 10:
        return False
    return da == db or da[-10:] == db[-10:]


def names_match(a: Optional[str], b: Optional[str]) -> bool:
    na, nb = normalize_name(a), normalize_name(b)
    return bool(na) and na == nb


def _email_hash(email: Optional[str]) -> str:
    raw = (email or "").strip().lower()
    if not raw or "@" not in raw:
        return ""
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def consultation_matches_user(
    obj: Consultation,
    user: User,
    *,
    allow_email_only: bool = False,
) -> bool:
    """이름+휴대폰이 같을 때만 동일인. 이메일은 실제 회원가입 시에만 보조 키."""
    if names_match(obj.name, safe_decrypt(user.name)) and phones_match(obj.phone, safe_decrypt(user.phone)):
        return True
    if allow_email_only:
        eh = _email_hash(obj.email)
        if eh and user.email_hash and eh == user.email_hash:
            return True
    return False


OPERATOR_LOGIN_IDS = {"admin", "dn5901eruso"}
OPERATOR_EMAILS = {"dn5901@eruso.co.kr", "dn5901@erum2026.co.kr"}


def is_operator_login_id(login_id: Optional[str]) -> bool:
    lid = str(login_id or "").strip().lower()
    if not lid:
        return False
    if lid in OPERATOR_LOGIN_IDS:
        return True
    return "dn5901" in lid


def is_real_applicant_member(user: Optional[User]) -> bool:
    """신청자 회원가입으로 인정할 계정만 True. 운영자·회사 계정은 False."""
    if not user:
        return False
    if is_operator_user(user):
        return False
    login_id = str(getattr(user, "login_id", None) or "").strip()
    return bool(login_id)


def is_operator_user(user: Optional[User]) -> bool:
    """관리자·스태프·회사 계정은 신청자 회원으로 자동 연결하지 않는다."""
    if not user:
        return False
    role = str(getattr(user, "role", None) or "").strip().lower()
    user_type = str(getattr(user, "user_type", None) or "").strip().lower()
    login_id = str(getattr(user, "login_id", None) or "").strip().lower()
    if role in {"admin", "staff", "superadmin", "administrator"} or user_type in {
        "admin",
        "staff",
        "superadmin",
        "administrator",
    }:
        return True
    if is_operator_login_id(login_id):
        return True
    email = safe_decrypt(getattr(user, "email", None)).strip().lower()
    return email in OPERATOR_EMAILS


def clear_invalid_member_link(db: Session, obj: Consultation) -> bool:
    """운영자 자동가입·이름불일치 연결을 해제한다. 바뀌면 True."""
    if not obj or not obj.user_id:
        return False
    linked = db.query(User).filter(User.id == obj.user_id).first()
    if (
        linked
        and not is_operator_user(linked)
        and consultation_matches_user(obj, linked, allow_email_only=False)
    ):
        return False
    obj.user_id = None
    obj.user_login_id = None
    return True


def find_user_for_consultation(
    db: Session,
    *,
    name: Optional[str] = None,
    phone: Optional[str] = None,
    email: Optional[str] = None,
) -> Optional[User]:
    """이름 + 휴대폰으로 회원을 찾는다. 이메일만으로는 연결하지 않는다."""
    want_name = normalize_name(name)
    digits = normalize_phone(phone)
    if not (want_name and len(digits) >= 10):
        return None
    for user in db.query(User).all():
        if is_operator_user(user):
            continue
        if names_match(safe_decrypt(user.name), name) and phones_match(safe_decrypt(user.phone), phone):
            return user
    return None


def bind_consultation_applicant(
    db: Session,
    obj: Consultation,
    claimed_user_id: Optional[int] = None,
) -> Optional[User]:
    """접수 시 로그인 user_id는 이름·연락처가 맞는 일반 회원일 때만 연결한다."""
    claimed = None
    if claimed_user_id:
        try:
            claimed = db.query(User).filter(User.id == int(claimed_user_id)).first()
        except (TypeError, ValueError):
            claimed = None
    if (
        claimed
        and not is_operator_user(claimed)
        and consultation_matches_user(obj, claimed, allow_email_only=False)
    ):
        link_consultation_user(obj, claimed)
        return claimed
    found = find_user_for_consultation(db, name=obj.name, phone=obj.phone, email=obj.email)
    if found:
        link_consultation_user(obj, found)
        return found
    obj.user_id = None
    obj.user_login_id = None
    return None


def link_consultation_user(obj: Consultation, user: User) -> bool:
    if not user:
        return False
    changed = obj.user_id != user.id or obj.user_login_id != user.login_id
    obj.user_id = user.id
    obj.user_login_id = user.login_id
    return changed


def apply_member_match(db: Session, obj: Consultation) -> Optional[User]:
    """신청자 회원가입 확인. 이름+휴대폰이 맞는 일반 회원만 연결한다."""
    clear_invalid_member_link(db, obj)
    user = match_and_link_consultation(db, obj)
    if not is_real_applicant_member(user):
        obj.user_id = None
        obj.user_login_id = None
        return None
    if is_operator_user(user) or is_operator_login_id(getattr(user, "login_id", None)):
        log.warning(
            "[consultation] operator excluded from applicant match cid=%s login=%s",
            getattr(obj, "id", None),
            getattr(user, "login_id", None),
        )
        obj.user_id = None
        obj.user_login_id = None
        return None
    return user


def process_step_for(obj: Consultation, user: Optional[User] = None) -> str:
    """추모관 개설 업무 단계: skip | invite | approve | open | done."""
    if not needs_membership(getattr(obj, "service_type", None)):
        return "skip"
    if user is not None:
        member_ok = is_real_applicant_member(user)
    else:
        member_ok = bool(
            getattr(obj, "user_id", None)
            and str(getattr(obj, "user_login_id", None) or "").strip()
            and not is_operator_login_id(getattr(obj, "user_login_id", None))
        )
    if not member_ok:
        return "invite"
    status = str(getattr(obj, "status", "") or "")
    if status == "done":
        return "done"
    if status == "approved":
        return "open"
    return "approve"


def match_and_link_consultation(db: Session, obj: Consultation) -> Optional[User]:
    """이름·연락처로 실제 회원만 연결. 운영자 자동배정·이메일만 같은 연결은 해제한다."""
    user = find_user_for_consultation(
        db, name=obj.name, phone=obj.phone, email=obj.email
    )
    if user:
        link_consultation_user(obj, user)
        return user
    if obj.user_id:
        existing = db.query(User).filter(User.id == obj.user_id).first()
        if (
            existing
            and not is_operator_user(existing)
            and consultation_matches_user(obj, existing, allow_email_only=False)
        ):
            link_consultation_user(obj, existing)
            return existing
        obj.user_id = None
        obj.user_login_id = None
    return None


def link_consultations_on_signup(db: Session, user: User) -> list[Consultation]:
    """가입 직후 이름+휴대폰이 같은 미연결 상담을 접수번호에 매핑한다."""
    name = safe_decrypt(user.name)
    phone = safe_decrypt(user.phone)
    has_contact = bool(normalize_name(name) and len(normalize_phone(phone)) >= 10)
    if not has_contact and not user.email_hash:
        log.warning("[consultation] signup match skipped — name/phone/email missing user=%s", user.id)
        return []

    qs = db.query(Consultation).filter(Consultation.user_id.is_(None))
    linked: list[Consultation] = []
    stamp = now_kst().strftime("%Y-%m-%d %H:%M")
    for obj in qs.all():
        if not needs_membership(obj.service_type):
            continue
        if is_operator_user(user):
            continue
        if not consultation_matches_user(obj, user, allow_email_only=True):
            continue
        link_consultation_user(obj, user)
        if obj.status == "pending":
            obj.status = "in_review"
        obj.updated_at = now_kst()
        append_admin_note(
            obj,
            f"[회원가입 완료 {stamp}] 접수#{obj.id} · {user.login_id} · 이름·연락처 매핑",
        )
        linked.append(obj)
        log.info(
            "[consultation] signup mapped cid=%s user=%s name=%s",
            obj.id, user.login_id, name,
        )
    return linked


def list_operator_users(db: Session) -> list[User]:
    from sqlalchemy import or_

    return (
        db.query(User)
        .filter(
            or_(
                User.user_type.in_(["admin", "staff"]),
                User.role.in_(["admin", "staff"]),
            )
        )
        .all()
    )


def add_admin_signup_notices(db: Session, obj: Consultation, login_id: str) -> int:
    """관리자 사이트 알림함에 가입완료 건을 남긴다."""
    from app.models.user_notice import UserNotice

    title = f"회원가입 완료 — 접수 #{obj.id}"
    body = (
        f"신청자 {obj.name or '-'} / {obj.phone or '-'} 님이 회원가입을 완료했습니다. "
        f"회원 아이디 {login_id}. 상담·이용신청에서 사용승인해 주세요."
    )
    n = 0
    for admin in list_operator_users(db):
        db.add(UserNotice(
            user_id=admin.id,
            room_id=None,
            category="consultation",
            event_type="consultation_signup",
            title=title,
            body=body,
            is_read=False,
        ))
        n += 1
    return n


def collect_admin_contacts(db: Session) -> tuple[list[str], list[str]]:
    emails: list[str] = []
    phones: list[str] = []
    for admin in list_operator_users(db):
        em = safe_decrypt(admin.email)
        ph = normalize_phone(safe_decrypt(admin.phone))
        if em and "@" in em:
            emails.append(em)
        if len(ph) >= 10:
            phones.append(ph)
    extra = (os.getenv("NOTIFY_ADMIN_PHONES") or "").strip()
    for part in extra.split(","):
        digits = normalize_phone(part)
        if len(digits) >= 10:
            phones.append(digits)
    # unique preserve order
    emails = list(dict.fromkeys(emails))
    phones = list(dict.fromkeys(phones))
    return emails, phones


def relink_unmatched_items(db: Session, items: list) -> int:
    """관리자 수동 일괄 확인용. 목록 GET에서 자동 호출하지 않는다."""
    unmatched = [obj for obj in (items or []) if obj and not obj.user_id]
    if not unmatched:
        return 0
    users = db.query(User).all()
    if not users:
        return 0
    n = 0
    stamp = now_kst().strftime("%Y-%m-%d %H:%M")
    for obj in unmatched:
        hit = None
        for user in users:
            if is_operator_user(user):
                continue
            if consultation_matches_user(obj, user, allow_email_only=False):
                hit = user
                break
        if not hit:
            continue
        link_consultation_user(obj, hit)
        append_admin_note(
            obj,
            f"[회원가입 확인 {stamp}] 접수#{obj.id} · {hit.login_id} · 이름·연락처 확인",
        )
        obj.updated_at = now_kst()
        n += 1
    if n:
        try:
            db.commit()
            for obj in unmatched:
                if obj.user_id:
                    db.refresh(obj)
        except Exception:
            db.rollback()
            log.exception("[consultation] relink commit failed")
            return 0
    return n


def append_admin_note(obj: Consultation, line: str) -> None:
    text = (line or "").strip()
    if not text:
        return
    prev = (obj.admin_note or "").rstrip()
    obj.admin_note = f"{prev}\n{text}" if prev else text


def send_signup_invite(obj: Consultation) -> dict:
    from app.services.notify import notify_signup_invite

    log.info(
        "[consultation] signup-invite id=%s email=%s phone=%s",
        getattr(obj, "id", None),
        "set" if (obj.email or "").strip() else "empty",
        "set" if (obj.phone or "").strip() else "empty",
    )
    result = notify_signup_invite(obj)
    stamp = now_kst().strftime("%Y-%m-%d %H:%M")
    sms_st = result.get("sms_status") or "없음"
    sms_detail = result.get("sms_detail") or ""
    extra = f" ({sms_detail})" if sms_detail and not result.get("sms") else ""
    append_admin_note(
        obj,
        f"[회원가입 안내 발송 {stamp}] "
        f"email={'발송' if result.get('email') else '없음'} "
        f"sms={sms_st}{extra}",
    )
    if obj.status == "pending":
        obj.status = "in_review"
    obj.updated_at = now_kst()
    return result


def send_room_opened_alerts(db: Session, obj: Consultation, room_id: int, room_title: str) -> dict:
    from app.models.user_notice import UserNotice
    from app.services.notify import notify_room_created

    result = notify_room_created(obj, room_id, room_title)
    if obj.user_id and room_id:
        try:
            db.add(UserNotice(
                user_id=obj.user_id,
                room_id=int(room_id),
                category="memorial",
                event_type="room_opened",
                title="추모관이 개설되었습니다",
                body=f"신청하신 추모관「{room_title}」이 개설되었습니다. 추모서비스를 이용해 주세요.",
                is_read=False,
            ))
        except Exception:
            log.exception("[consultation] user notice failed cid=%s", obj.id)
    return result
