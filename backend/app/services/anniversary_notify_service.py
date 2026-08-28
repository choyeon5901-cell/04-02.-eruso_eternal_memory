"""
기일·생신·명절 알림 서비스

요금제별:
  FREE(기억의 시작)  — 기일
  SHARE(기억의 공유) — 기일, 생신
  ETERNAL(기억의 영속) — 기일, 생신, 추석, 설

채널:
  notice  — 공지알림(인앱) 즉시 발송
  email   — SMTP 설정 시
  sms/kakao — 키 등록 시 outbox + 게이트웨이 (미등록이면 queued_no_key)
"""
from __future__ import annotations

import logging
from datetime import date, datetime, timedelta
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.constants.pricing import (
    ANNIVERSARY_EVENT_LABELS,
    NOTICE_EVENT_LABELS,
    PLAN_DISPLAY_ALIAS,
    get_anniversary_channels_for_plan,
    get_anniversary_events_for_plan,
    get_plan,
)
from app.models.anniversary_notify import AnniversaryChannelOutbox, AnniversaryNotifyLog
from app.models.deceased import Deceased
from app.models.memorial_room import MemorialRoom
from app.models.user import User
from app.models.user_notice import UserNotice
from app.services.aes256_crypto import decrypt_text
from app.services.anniversary_channels import (
    dump_payload,
    get_all_channel_status,
    kakao_channel_status,
    send_kakao_alimtalk,
    send_sms,
    sms_channel_status,
)
from app.services.notify import notify_anniversary_alert
from app.services.pricing.subscription_service import get_effective_plan_code

logger = logging.getLogger("eruso.anniversary_notify")

# 한국 관공서 공휴일(양력) — 설·추석 당일
_HOLIDAY_SEOLLAL: dict[int, date] = {
    2025: date(2025, 1, 29),
    2026: date(2026, 2, 17),
    2027: date(2027, 2, 6),
    2028: date(2028, 1, 26),
    2029: date(2029, 2, 13),
    2030: date(2030, 2, 3),
    2031: date(2031, 1, 23),
    2032: date(2032, 2, 11),
    2033: date(2033, 1, 31),
    2034: date(2034, 2, 19),
    2035: date(2035, 2, 8),
}
_HOLIDAY_CHUSEOK: dict[int, date] = {
    2025: date(2025, 10, 6),
    2026: date(2026, 9, 25),
    2027: date(2027, 9, 15),
    2028: date(2028, 10, 3),
    2029: date(2029, 9, 22),
    2030: date(2030, 9, 12),
    2031: date(2031, 10, 1),
    2032: date(2032, 9, 19),
    2033: date(2033, 9, 8),
    2034: date(2034, 9, 27),
    2035: date(2035, 9, 16),
}

CHANNEL_NOTICE = "notice"
CHANNEL_EMAIL = "email"
CHANNEL_SMS = "sms"
CHANNEL_KAKAO = "kakao"


def _safe_decrypt(val: Optional[str]) -> str:
    if not val:
        return ""
    try:
        return decrypt_text(val)
    except Exception:
        return val or ""


def holiday_date(event_type: str, year: int) -> Optional[date]:
    if event_type == "seollal":
        return _HOLIDAY_SEOLLAL.get(year)
    if event_type == "chuseok":
        return _HOLIDAY_CHUSEOK.get(year)
    return None


def _md_matches(src: Optional[date], target: date) -> bool:
    if not src:
        return False
    try:
        return src.month == target.month and src.day == target.day
    except ValueError:
        # 2/29 등
        return False


def build_message(event_type: str, deceased_name: str, room_title: str, event_date: date) -> tuple[str, str]:
    label = ANNIVERSARY_EVENT_LABELS.get(event_type, event_type)
    name = deceased_name or room_title or "고인"
    d = event_date.isoformat()
    if event_type == "death":
        title = f"{name}님 기일 안내"
        body = f"오늘은 故 {name}님의 기일({d})입니다. 잠시 추모관을 찾아 마음을 전해 주세요."
    elif event_type == "birth":
        title = f"{name}님 생신 안내"
        body = f"오늘은 故 {name}님의 생신({d})입니다. 따뜻한 추억을 나눠 보세요."
    elif event_type == "chuseok":
        title = f"추석 명절 추모 안내 — {name}"
        body = f"추석({d})을 맞아 故 {name}님 추모관을 방문해 보세요."
    elif event_type == "seollal":
        title = f"설 명절 추모 안내 — {name}"
        body = f"설 명절({d})을 맞아 故 {name}님 추모관을 방문해 보세요."
    else:
        title = f"{label} 안내 — {name}"
        body = f"{label}({d}) 알림입니다."
    return title, body


def _each_day(start: date, end: date) -> list[date]:
    if end < start:
        start, end = end, start
    if (end - start).days > 366:
        end = start + timedelta(days=366)
    out: list[date] = []
    cur = start
    while cur <= end:
        out.append(cur)
        cur += timedelta(days=1)
    return out


def get_targets_for_date(db: Session, target_date: Optional[date] = None) -> list[dict[str, Any]]:
    """해당 날짜에 발송 대상이 되는 추모관·이벤트 목록."""
    d = target_date or date.today()
    return get_targets_for_range(db, d, d)


def get_targets_for_range(
    db: Session,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
) -> list[dict[str, Any]]:
    """기간 안 기일·생신·명절 대상."""
    start = date_from or date.today()
    end = date_to or start
    days = _each_day(start, end)
    md_dates: dict[tuple[int, int], list[date]] = {}
    for d in days:
        md_dates.setdefault((d.month, d.day), []).append(d)
    holiday_dates: dict[tuple[str, int], date] = {}
    for d in days:
        for et in ("seollal", "chuseok"):
            hol = holiday_date(et, d.year)
            if hol == d:
                holiday_dates[(et, d.year)] = d

    rooms = (
        db.query(MemorialRoom)
        .filter(
            MemorialRoom.is_active.is_(True),
            MemorialRoom.deleted_at.is_(None),
            MemorialRoom.owner_user_id.isnot(None),
        )
        .all()
    )

    targets: list[dict[str, Any]] = []
    for room in rooms:
        owner_id = int(room.owner_user_id)
        plan_code = (get_effective_plan_code(db, owner_id) or "FREE").upper()
        allowed = get_anniversary_events_for_plan(plan_code)
        if not allowed:
            continue

        dec: Optional[Deceased] = room.deceased
        if room.deceased_id and not dec:
            dec = db.query(Deceased).filter(Deceased.id == room.deceased_id).first()

        deceased_name = (dec.name if dec else None) or room.title or f"추모관 #{room.id}"
        birth = dec.birth_date if dec else None
        death = dec.death_date if dec else None

        owner = db.query(User).filter(User.id == owner_id).first()
        email = _safe_decrypt(owner.email) if owner else ""
        phone = _safe_decrypt(owner.phone) if owner else ""
        owner_name = _safe_decrypt(owner.name) if owner else ""
        plan = get_plan(plan_code)

        for event_type in allowed:
            event_days: list[date] = []
            if event_type == "death" and death:
                event_days = md_dates.get((death.month, death.day), [])
            elif event_type == "birth" and birth:
                event_days = md_dates.get((birth.month, birth.day), [])
            elif event_type in ("chuseok", "seollal"):
                for (et, _year), hol in holiday_dates.items():
                    if et == event_type:
                        event_days.append(hol)

            for event_date in event_days:
                title, body = build_message(event_type, deceased_name, room.title or "", event_date)
                allowed_channels = list(get_anniversary_channels_for_plan(plan_code))
                year = event_date.year
                targets.append({
                    "room_id": room.id,
                    "room_title": room.title,
                    "owner_user_id": owner_id,
                    "owner_name": owner_name or "회원",
                    "owner_email": email,
                    "owner_phone": phone,
                    "plan_code": plan_code,
                    "plan_name": PLAN_DISPLAY_ALIAS.get(plan_code) or (plan.name if plan else plan_code),
                    "event_type": event_type,
                    "event_label": ANNIVERSARY_EVENT_LABELS.get(event_type, event_type),
                    "event_date": event_date.isoformat(),
                    "event_year": year,
                    "deceased_name": deceased_name,
                    "title": title,
                    "body": body,
                    "allowed_channels": allowed_channels,
                    "already_sent": {
                        ch: _already_sent(db, room.id, event_type, year, ch)
                        for ch in (CHANNEL_NOTICE, CHANNEL_EMAIL, CHANNEL_SMS, CHANNEL_KAKAO)
                    },
                })
    targets.sort(key=lambda t: (t["event_date"], t["room_id"], t["event_type"]))
    return targets


def _already_sent(db: Session, room_id: int, event_type: str, event_year: int, channel: str) -> bool:
    try:
        row = (
            db.query(AnniversaryNotifyLog.id)
            .filter(
                AnniversaryNotifyLog.room_id == room_id,
                AnniversaryNotifyLog.event_type == event_type,
                AnniversaryNotifyLog.event_year == event_year,
                AnniversaryNotifyLog.channel == channel,
                AnniversaryNotifyLog.status.in_(("sent", "queued", "queued_no_key", "sent_stub")),
            )
            .first()
        )
        return row is not None
    except Exception as e:
        # 마이그레이션 전 등 테이블 미존재 시 미리보기/조회가 통째로 실패하지 않게
        logger.warning("anniversary already_sent check skipped: %s", e)
        try:
            db.rollback()
        except Exception:
            pass
        return False


def _create_log(
    db: Session,
    *,
    target: dict,
    channel: str,
    status: str,
    message: str,
    error: str | None,
    admin_id: int | None,
) -> AnniversaryNotifyLog:
    log = AnniversaryNotifyLog(
        room_id=target["room_id"],
        owner_user_id=target["owner_user_id"],
        plan_code=target["plan_code"],
        event_type=target["event_type"],
        event_date=date.fromisoformat(target["event_date"]),
        event_year=target["event_year"],
        channel=channel,
        status=status,
        message=message,
        error_message=error,
        actor_admin_id=admin_id,
    )
    db.add(log)
    db.flush()
    return log


def _fanout_ilchon_notices(db: Session, target: dict) -> int:
    """active 일촌(notify_service)에게 동일 공지 공유."""
    try:
        from app.services.ilchon_service import list_notify_recipients
        recipients = list_notify_recipients(db, target["room_id"], kind="service")
    except Exception:
        logger.debug("ilchon fanout skipped room=%s", target.get("room_id"), exc_info=True)
        return 0
    owner_id = int(target["owner_user_id"])
    n = 0
    for r in recipients:
        uid = int(r["user_id"])
        if uid == owner_id:
            continue
        db.add(UserNotice(
            user_id=uid,
            room_id=target["room_id"],
            category="anniversary",
            event_type=target["event_type"],
            title=target["title"],
            body=target["body"],
            is_read=False,
        ))
        n += 1
    return n


def send_notice_channel(db: Session, target: dict, admin_id: int | None = None) -> dict:
    if target["already_sent"].get(CHANNEL_NOTICE):
        return {"channel": CHANNEL_NOTICE, "ok": False, "status": "skipped_duplicate", "detail": "이미 공지 발송됨"}

    notice = UserNotice(
        user_id=target["owner_user_id"],
        room_id=target["room_id"],
        category="anniversary",
        event_type=target["event_type"],
        title=target["title"],
        body=target["body"],
        is_read=False,
    )
    db.add(notice)
    ilchon_count = _fanout_ilchon_notices(db, target)
    log = _create_log(
        db,
        target=target,
        channel=CHANNEL_NOTICE,
        status="sent",
        message=target["body"],
        error=None,
        admin_id=admin_id,
    )
    return {
        "channel": CHANNEL_NOTICE,
        "ok": True,
        "status": "sent",
        "log_id": log.id,
        "notice_id": notice.id,
        "ilchon_shared": ilchon_count,
    }


def send_email_channel(db: Session, target: dict, admin_id: int | None = None) -> dict:
    if target["already_sent"].get(CHANNEL_EMAIL):
        return {"channel": CHANNEL_EMAIL, "ok": False, "status": "skipped_duplicate"}

    ok = notify_anniversary_alert(
        email=target.get("owner_email") or "",
        name=target.get("owner_name") or "회원",
        title=target["title"],
        body=target["body"],
        room_id=target["room_id"],
    )
    # 일촌 이메일 공유
    ilchon_ok = 0
    try:
        from app.services.ilchon_service import list_notify_recipients
        for r in list_notify_recipients(db, target["room_id"], kind="service"):
            if int(r["user_id"]) == int(target["owner_user_id"]):
                continue
            email = (r.get("email") or "").strip()
            if not email:
                continue
            if notify_anniversary_alert(
                email=email,
                name=r.get("name") or "일촌",
                title=target["title"],
                body=target["body"],
                room_id=target["room_id"],
            ):
                ilchon_ok += 1
    except Exception:
        logger.debug("ilchon email fanout skipped", exc_info=True)

    status = "sent" if ok else "failed_or_no_smtp"
    log = _create_log(
        db,
        target=target,
        channel=CHANNEL_EMAIL,
        status=status,
        message=target["body"],
        error=None if ok else "SMTP 미설정 또는 발송 실패",
        admin_id=admin_id,
    )
    return {
        "channel": CHANNEL_EMAIL,
        "ok": ok,
        "status": status,
        "log_id": log.id,
        "ilchon_shared": ilchon_ok,
    }


def send_sms_or_kakao(
    db: Session,
    target: dict,
    channel: str,
    admin_id: int | None = None,
) -> dict:
    if channel not in (CHANNEL_SMS, CHANNEL_KAKAO):
        return {"channel": channel, "ok": False, "status": "invalid_channel"}

    if target["already_sent"].get(channel):
        return {"channel": channel, "ok": False, "status": "skipped_duplicate"}

    phone = (target.get("owner_phone") or "").strip()
    payload = {
        "title": target["title"],
        "body": target["body"],
        "event_type": target["event_type"],
        "room_id": target["room_id"],
        "deceased_name": target["deceased_name"],
    }

    if channel == CHANNEL_SMS:
        conf = sms_channel_status()
        result = send_sms(phone, f"[이루소] {target['title']}\n{target['body']}", meta=payload) if phone else {
            "ok": False, "status": "no_phone", "detail": "수신 휴대폰 없음",
        }
    else:
        conf = kakao_channel_status()
        result = send_kakao_alimtalk(phone, {
            "title": target["title"],
            "body": target["body"],
            "deceased_name": target["deceased_name"],
        }, meta=payload) if phone else {
            "ok": False, "status": "no_phone", "detail": "수신 휴대폰 없음",
        }

    status = result.get("status") or ("sent" if result.get("ok") else "failed")
    if not conf.get("configured") and status == "queued_no_key":
        status = "queued_no_key"

    log = _create_log(
        db,
        target=target,
        channel=channel,
        status=status,
        message=target["body"],
        error=result.get("detail") if not result.get("ok") else None,
        admin_id=admin_id,
    )
    outbox = AnniversaryChannelOutbox(
        log_id=log.id,
        room_id=target["room_id"],
        recipient_user_id=target["owner_user_id"],
        channel=channel,
        to_address=phone or None,
        payload_json=dump_payload(payload),
        status=status,
        attempts=1 if conf.get("configured") else 0,
        last_error=result.get("detail") if not result.get("ok") else None,
        sent_at=datetime.utcnow() if result.get("ok") else None,
    )
    db.add(outbox)

    # 일촌 SMS/카톡 공유 (outbox 추가)
    ilchon_shared = 0
    try:
        from app.services.ilchon_service import list_notify_recipients
        for r in list_notify_recipients(db, target["room_id"], kind="service"):
            if int(r["user_id"]) == int(target["owner_user_id"]):
                continue
            mphone = (r.get("phone") or "").strip()
            if not mphone:
                continue
            if channel == CHANNEL_SMS:
                mr = send_sms(mphone, f"[이루소] {target['title']}\n{target['body']}", meta=payload)
            else:
                mr = send_kakao_alimtalk(mphone, {
                    "title": target["title"],
                    "body": target["body"],
                    "deceased_name": target["deceased_name"],
                }, meta=payload)
            mstatus = mr.get("status") or ("sent" if mr.get("ok") else "failed")
            db.add(AnniversaryChannelOutbox(
                log_id=log.id,
                room_id=target["room_id"],
                recipient_user_id=int(r["user_id"]),
                channel=channel,
                to_address=mphone,
                payload_json=dump_payload(payload),
                status=mstatus,
                attempts=1 if conf.get("configured") else 0,
                last_error=mr.get("detail") if not mr.get("ok") else None,
                sent_at=datetime.utcnow() if mr.get("ok") else None,
            ))
            ilchon_shared += 1
    except Exception:
        logger.debug("ilchon %s fanout skipped", channel, exc_info=True)

    return {
        "channel": channel,
        "ok": bool(result.get("ok")),
        "status": status,
        "log_id": log.id,
        "detail": result.get("detail"),
        "configured": conf.get("configured"),
        "ilchon_shared": ilchon_shared,
    }


def process_anniversary_notifications(
    db: Session,
    *,
    target_date: Optional[date] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    channels: Optional[list[str]] = None,
    room_ids: Optional[list[int]] = None,
    dry_run: bool = False,
    admin_id: Optional[int] = None,
) -> dict[str, Any]:
    """
    기본: 공지알림(notice)만 발송.
    channels에 sms/kakao/email 포함 시 해당 채널도 시도(키 없으면 outbox에 queued_no_key).
    """
    start = date_from or target_date or date.today()
    end = date_to or target_date or start
    channels = channels or [CHANNEL_NOTICE]
    targets = get_targets_for_range(db, start, end)
    if room_ids:
        want = set(int(x) for x in room_ids)
        targets = [t for t in targets if t["room_id"] in want]

    if dry_run:
        return {
            "dry_run": True,
            "target_date": end.isoformat(),
            "date_from": start.isoformat(),
            "date_to": end.isoformat(),
            "channels": channels,
            "channel_status": get_all_channel_status(),
            "target_count": len(targets),
            "targets": targets,
        }

    results = []
    sent = failed = skipped = 0
    for t in targets:
        # refresh already_sent inside loop after writes
        t["already_sent"] = {
            ch: _already_sent(db, t["room_id"], t["event_type"], t["event_year"], ch)
            for ch in (CHANNEL_NOTICE, CHANNEL_EMAIL, CHANNEL_SMS, CHANNEL_KAKAO)
        }
        item_result = {"room_id": t["room_id"], "event_type": t["event_type"], "channels": []}
        for ch in channels:
            # 요금제별 채널 제한 (무료=공지만)
            allowed = set(t.get("allowed_channels") or get_anniversary_channels_for_plan(t["plan_code"]))
            if ch not in allowed:
                item_result["channels"].append({
                    "channel": ch,
                    "ok": False,
                    "status": "skipped_plan",
                    "detail": f"{t['plan_name']} 요금제에서는 {ch} 발송 불가",
                })
                skipped += 1
                continue
            if ch == CHANNEL_NOTICE:
                r = send_notice_channel(db, t, admin_id)
            elif ch == CHANNEL_EMAIL:
                r = send_email_channel(db, t, admin_id)
            elif ch in (CHANNEL_SMS, CHANNEL_KAKAO):
                r = send_sms_or_kakao(db, t, ch, admin_id)
            else:
                r = {"channel": ch, "ok": False, "status": "unsupported"}
            item_result["channels"].append(r)
            st = r.get("status") or ""
            if r.get("ok"):
                sent += 1
            elif "skip" in st or st == "skipped_duplicate":
                skipped += 1
            elif st == "queued_no_key":
                skipped += 1  # 키 대기 — 실패로 치지 않음
            else:
                failed += 1
        results.append(item_result)

    db.commit()
    return {
        "dry_run": False,
        "target_date": end.isoformat(),
        "date_from": start.isoformat(),
        "date_to": end.isoformat(),
        "channels": channels,
        "channel_status": get_all_channel_status(),
        "target_count": len(targets),
        "sent": sent,
        "failed": failed,
        "skipped": skipped,
        "results": results,
    }


def list_recent_logs(db: Session, limit: int = 50) -> list[dict]:
    rows = (
        db.query(AnniversaryNotifyLog)
        .order_by(AnniversaryNotifyLog.id.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": r.id,
            "room_id": r.room_id,
            "owner_user_id": r.owner_user_id,
            "plan_code": r.plan_code,
            "event_type": r.event_type,
            "event_label": ANNIVERSARY_EVENT_LABELS.get(r.event_type, r.event_type),
            "event_date": r.event_date.isoformat() if r.event_date else None,
            "channel": r.channel,
            "status": r.status,
            "message": r.message,
            "error_message": r.error_message,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


def list_user_notices(db: Session, user_id: int, limit: int = 30) -> list[dict]:
    rows = (
        db.query(UserNotice)
        .filter(UserNotice.user_id == user_id)
        .order_by(UserNotice.id.desc())
        .limit(limit)
        .all()
    )
    room_ids = {int(n.room_id) for n in rows if n.room_id}
    room_map: dict[int, MemorialRoom] = {}
    if room_ids:
        for r in db.query(MemorialRoom).filter(MemorialRoom.id.in_(list(room_ids))).all():
            room_map[int(r.id)] = r

    out = []
    for n in rows:
        code = getattr(n, "jesa_room_code", None)
        svc = getattr(n, "jesa_service_type", None)
        if (n.event_type == "jesa" or n.category == "jesa") and n.room_id:
            room = room_map.get(int(n.room_id))
            if room:
                if not code and getattr(room, "last_jesa_room_code", None):
                    code = room.last_jesa_room_code
                if not svc and getattr(room, "last_jesa_service_type", None):
                    svc = room.last_jesa_service_type
        out.append({
            "id": n.id,
            "room_id": n.room_id,
            "jesa_room_code": code,
            "jesa_service_type": svc,
            "category": n.category,
            "event_type": n.event_type,
            "event_label": NOTICE_EVENT_LABELS.get(n.event_type, "알림"),
            "title": n.title,
            "body": n.body,
            "is_read": bool(n.is_read),
            "created_at": n.created_at.isoformat() if n.created_at else None,
        })
    return out


def mark_notice_read(db: Session, user_id: int, notice_id: int) -> bool:
    n = db.query(UserNotice).filter(UserNotice.id == notice_id, UserNotice.user_id == user_id).first()
    if not n:
        return False
    n.is_read = True
    db.commit()
    return True


def count_unread_notices(db: Session, user_id: int) -> int:
    return (
        db.query(UserNotice)
        .filter(UserNotice.user_id == user_id, UserNotice.is_read.is_(False))
        .count()
    )


def mark_all_notices_read(db: Session, user_id: int) -> int:
    updated = (
        db.query(UserNotice)
        .filter(UserNotice.user_id == user_id, UserNotice.is_read.is_(False))
        .update({UserNotice.is_read: True}, synchronize_session=False)
    )
    db.commit()
    return int(updated or 0)


def mark_notices_read_batch(db: Session, user_id: int, notice_ids: list[int]) -> int:
    ids = [int(i) for i in (notice_ids or []) if i is not None]
    if not ids:
        return 0
    updated = (
        db.query(UserNotice)
        .filter(
            UserNotice.user_id == user_id,
            UserNotice.id.in_(ids),
            UserNotice.is_read.is_(False),
        )
        .update({UserNotice.is_read: True}, synchronize_session=False)
    )
    db.commit()
    return int(updated or 0)
