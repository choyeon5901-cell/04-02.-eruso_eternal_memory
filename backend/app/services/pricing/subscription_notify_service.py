# =============================================================
# eruso eternal memory — 구독 만료 알림 서비스
# app/services/pricing/subscription_notify_service.py
# =============================================================
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.constants.pricing import (
    PAID_PLAN_CODES,
    SUBSCRIPTION_EXPIRY_NOTIFY_DAYS,
    SUBSCRIPTION_EXPIRY_NOTIFY_INTERVAL_DAYS,
    get_plan,
)
from app.models.pricing import UserSubscription
from app.models.user import User
from app.services.aes256_crypto import decrypt_text
from app.services.notify import notify_subscription_expiry

logger = logging.getLogger("eruso.subscription_notify")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _remaining_days(expires_at: datetime, now: datetime) -> int:
    return max((_as_utc(expires_at) - now).days, 0)


def _safe_decrypt(val: Optional[str]) -> str:
    if not val:
        return ""
    try:
        return decrypt_text(val)
    except Exception:
        return val


def should_notify_subscription(sub: UserSubscription, now: Optional[datetime] = None) -> bool:
    """
    만료 30일 전~당일, 유료 플랜, 마지막 알림 후 7일 경과 시 True.
    """
    if sub.status != "active":
        return False
    if (sub.plan_code or "").upper() not in PAID_PLAN_CODES:
        return False

    now = now or _now()
    expires = _as_utc(sub.expires_at)
    if expires.year >= 9999:
        return False

    remaining = _remaining_days(expires, now)
    if remaining <= 0 or remaining > SUBSCRIPTION_EXPIRY_NOTIFY_DAYS:
        return False

    last = sub.last_expiry_notified_at
    if last is None:
        return True
    last = _as_utc(last)
    return (now - last) >= timedelta(days=SUBSCRIPTION_EXPIRY_NOTIFY_INTERVAL_DAYS)


def get_subscription_expiry_notify_targets(db: Session) -> list[dict]:
    """알림 대상 목록 (dry-run용, DB 변경 없음)."""
    now = _now()
    subs = (
        db.query(UserSubscription)
        .filter(
            UserSubscription.status == "active",
            UserSubscription.plan_code.in_(PAID_PLAN_CODES),
        )
        .all()
    )
    targets = []
    for sub in subs:
        if not should_notify_subscription(sub, now):
            continue
        user = db.query(User).filter(User.id == sub.user_id).first()
        if not user:
            continue
        plan = get_plan(sub.plan_code)
        remaining = _remaining_days(sub.expires_at, now)
        targets.append({
            "user_id": sub.user_id,
            "subscription_id": sub.id,
            "plan_code": sub.plan_code,
            "plan_name": plan.name if plan else sub.plan_code,
            "expires_at": _as_utc(sub.expires_at).isoformat(),
            "remaining_days": remaining,
            "email": _safe_decrypt(user.email),
            "name": _safe_decrypt(user.name) or "회원",
            "notify_count": sub.expiry_notify_count or 0,
        })
    return targets


def process_subscription_expiry_notifications(
    db: Session,
    dry_run: bool = False,
) -> dict:
    """
    만료 30일 전부터 주 1회 구독 만료 알림 발송.
  PRESERVE(1년)·SHARE(1년)·ETERNAL(3년) 동일 정책.
    """
    now = _now()
    targets = get_subscription_expiry_notify_targets(db)

    if dry_run:
        return {
            "dry_run": True,
            "target_count": len(targets),
            "targets": targets,
        }

    sent = 0
    failed = 0
    details = []

    for item in targets:
        sub = db.query(UserSubscription).filter(UserSubscription.id == item["subscription_id"]).first()
        if sub is None or not should_notify_subscription(sub, now):
            continue

        ok = notify_subscription_expiry(
            email=item["email"],
            name=item["name"],
            plan_name=item["plan_name"],
            expires_at=item["expires_at"],
            remaining_days=item["remaining_days"],
        )

        if ok:
            sub.last_expiry_notified_at = now
            sub.expiry_notify_count = (sub.expiry_notify_count or 0) + 1
            sent += 1
            details.append({**item, "sent": True})
            logger.info(
                "subscription_notify: user=%d plan=%s remaining=%dd sent (#%d)",
                item["user_id"], item["plan_code"], item["remaining_days"], sub.expiry_notify_count,
            )
        else:
            failed += 1
            details.append({**item, "sent": False})
            logger.warning(
                "subscription_notify: user=%d plan=%s send failed",
                item["user_id"], item["plan_code"],
            )

    if sent or failed:
        db.commit()

    return {
        "dry_run": False,
        "target_count": len(targets),
        "sent": sent,
        "failed": failed,
        "details": details,
    }
