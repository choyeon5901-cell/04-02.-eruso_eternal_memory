# =============================================================
# eruso eternal memory — 구독 비즈니스 로직 서비스
# app/services/pricing/subscription_service.py
# 2026-07-04
# =============================================================
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.constants.pricing import (
    PLANS, PlanDef, get_plan, default_plan_code, POINT_KRW_RATIO,
    is_lifetime_period, FREE_PERIOD_DAYS,
    family_seat_extra_krw, memorial_room_extra_krw, storage_mb_for_plan,
)
from app.models.pricing import (
    UserSubscription, SubscriptionHistory, PointWallet, PointTransaction,
)
from app.models.user import User

logger = logging.getLogger("eruso.subscription")

# 무료 플랜의 expires_at 기준값 (사실상 무제한)
FREE_EXPIRES = datetime(9999, 12, 31, 0, 0, 0, tzinfo=timezone.utc)


# ----------------------------------------------------------
# 내부 헬퍼
# ----------------------------------------------------------

def _now() -> datetime:
    return datetime.now(timezone.utc)


def _expires_at_for(plan_code: str, started_at: Optional[datetime] = None) -> datetime:
    """플랜 코드 → 만료 datetime 계산."""
    plan = get_plan(plan_code)
    if plan is None:
        raise ValueError(f"알 수 없는 플랜: {plan_code}")
    base = started_at or _now()
    if plan.code == "FREE":
        return base + timedelta(days=FREE_PERIOD_DAYS)
    if is_lifetime_period(plan.period_days):
        return FREE_EXPIRES
    return base + timedelta(days=plan.period_days)


def _remaining_days(sub: UserSubscription) -> int:
    """현재 구독의 남은 일수 (최소 0)."""
    expires = sub.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    remaining = (expires - _now()).days
    return max(remaining, 0)


def _prorate_refund_points(sub: UserSubscription) -> int:
    """
    하위 플랜 변경 시 일할 정산 환급 포인트.
    = 현재 플랜 일할 가격 × 남은 일수
    단, FREE(평생) → 정산 없음 (0원 반환)
    """
    plan = get_plan(sub.plan_code)
    if plan is None or plan.price_krw == 0 or is_lifetime_period(plan.period_days):
        return 0
    daily_rate = plan.price_krw / plan.period_days  # 원/일
    remaining = _remaining_days(sub)
    return int(daily_rate * remaining)


def _prorate_charge_points(sub: UserSubscription, new_plan_code: str) -> int:
    """
    상위 플랜 즉시 변경 시 추가 청구 포인트.
    = (새 플랜 일할 가격 - 현재 플랜 일할 가격) × 남은 일수
    음수면 0 반환.
    """
    cur_plan = get_plan(sub.plan_code)
    new_plan = get_plan(new_plan_code)
    if cur_plan is None or new_plan is None:
        return 0
    if is_lifetime_period(new_plan.period_days) or is_lifetime_period(cur_plan.period_days):
        return 0
    cur_daily = cur_plan.price_krw / cur_plan.period_days
    new_daily = new_plan.price_krw / new_plan.period_days
    remaining = _remaining_days(sub)
    diff = int((new_daily - cur_daily) * remaining)
    return max(diff, 0)


def _credit_wallet(db: Session, user_id: int, amount: int, memo: str,
                   related_type: Optional[str] = None, related_id: Optional[int] = None) -> None:
    """포인트 환급 — PointWallet 잔액 증가 + PointTransaction 기록."""
    if amount <= 0:
        return
    wallet = db.query(PointWallet).filter(PointWallet.user_id == user_id).first()
    if wallet is None:
        wallet = PointWallet(user_id=user_id, balance=0)
        db.add(wallet)
        db.flush()
    wallet.balance += amount
    tx = PointTransaction(
        user_id=user_id,
        type="refund",
        amount=amount,
        balance_after=wallet.balance,
        related_entity_type=related_type,
        related_entity_id=related_id,
        memo=memo,
    )
    db.add(tx)


# ----------------------------------------------------------
# 공개 서비스 함수
# ----------------------------------------------------------

def get_active_subscription(db: Session, user_id: int) -> Optional[UserSubscription]:
    """현재 유효한(active + expires_at > now) 구독 반환. 없으면 None."""
    now = _now()
    return (
        db.query(UserSubscription)
        .filter(
            UserSubscription.user_id == user_id,
            UserSubscription.status == "active",
            UserSubscription.expires_at > now,
        )
        .order_by(UserSubscription.expires_at.desc())
        .first()
    )


def get_latest_subscription(db: Session, user_id: int) -> Optional[UserSubscription]:
    """만료 여부 무관, 가장 최근 구독 1건."""
    return (
        db.query(UserSubscription)
        .filter(UserSubscription.user_id == user_id)
        .order_by(UserSubscription.expires_at.desc(), UserSubscription.id.desc())
        .first()
    )


def has_active_subscription(db: Session, user_id: int) -> bool:
    return get_active_subscription(db, user_id) is not None


class FreeTrialAlreadyUsedError(Exception):
    """무료 체험(FREE)을 이미 사용한 회원에게 재발급을 거부할 때."""

    def __init__(self, user_id: int, last_plan_code: Optional[str] = None):
        self.user_id = user_id
        self.last_plan_code = last_plan_code
        super().__init__(
            f"무료 체험은 이미 사용되었습니다. user={user_id} last={last_plan_code}"
        )


def sync_user_plan_code(
    db: Session,
    user_id: int,
    plan_code: Optional[str] = None,
) -> str:
    """
    users.plan_code 캐시 동기화.
    plan_code 미지정 시 활성 구독 기준(없으면 FREE).
    commit 하지 않음 — 호출측 트랜잭션에 맡김.
    """
    code = (plan_code or "").strip().upper()
    if not code:
        sub = get_active_subscription(db, user_id)
        code = (sub.plan_code if sub else default_plan_code()).upper()
    user = db.query(User).filter(User.id == int(user_id)).first()
    if user is not None and (user.plan_code or "").upper() != code:
        user.plan_code = code
        db.flush()
    return code


def get_effective_plan_code(db: Session, user_id: int) -> str:
    """유효 구독이 없으면 FREE 반환. users.plan_code도 맞춰 둠."""
    sub = get_active_subscription(db, user_id)
    code = sub.plan_code if sub else default_plan_code()
    try:
        sync_user_plan_code(db, user_id, code)
    except Exception:
        logger.debug("sync_user_plan_code skipped user=%s", user_id, exc_info=True)
    return code


def activate_free_plan(db: Session, user_id: int) -> UserSubscription:
    """
    FREE 플랜 즉시 활성화 (가입 시 1회).
    - 이미 유효 구독이 있으면 그대로 반환.
    - 과거 구독(만료 FREE 포함)이 있으면 재발급하지 않음 → FreeTrialAlreadyUsedError.
    """
    existing = get_active_subscription(db, user_id)
    if existing:
        logger.info("activate_free_plan: user=%d 이미 활성 구독 있음(%s), skip", user_id, existing.plan_code)
        sync_user_plan_code(db, user_id, existing.plan_code)
        db.commit()
        return existing

    latest = get_latest_subscription(db, user_id)
    if latest is not None:
        logger.info(
            "activate_free_plan: user=%d 과거 구독 있음(%s) — FREE 재발급 거부",
            user_id,
            latest.plan_code,
        )
        raise FreeTrialAlreadyUsedError(user_id, latest.plan_code)

    now = _now()
    free_expires = _expires_at_for("FREE", now)
    sub = UserSubscription(
        user_id=user_id,
        plan_code="FREE",
        started_at=now,
        expires_at=free_expires,
        auto_renew=False,
        source="paid",   # FREE도 source 필드 필요로 paid 대입 (무료 = 0원)
        status="active",
    )
    db.add(sub)

    hist = SubscriptionHistory(
        user_id=user_id,
        before_plan_code=None,
        after_plan_code="FREE",
        before_expires_at=None,
        after_expires_at=free_expires,
        changed_at=now,
        reason="FREE 플랜 최초 활성화",
    )
    db.add(hist)
    db.flush()
    sub.id  # flush 후 id 확정
    hist.subscription_id = sub.id
    sync_user_plan_code(db, user_id, "FREE")

    db.commit()
    db.refresh(sub)
    logger.info("activate_free_plan: user=%d FREE 활성화 완료", user_id)
    return sub


def activate_paid_subscription(
    db: Session,
    user_id: int,
    plan_code: str,
    pg_tx_id: str,
    source: str = "paid",
    started_at: Optional[datetime] = None,
) -> UserSubscription:
    """
    결제 완료 후 구독 활성화.
    - 기존 구독이 있으면 상태를 'cancelled'로 변경
    - 새 구독 레코드 생성 (started_at/expires_at = 결제 승인 시각 기준)
    - SubscriptionHistory 기록
    """
    plan = get_plan(plan_code)
    if plan is None:
        raise ValueError(f"알 수 없는 플랜: {plan_code}")
    if plan.price_krw == 0:
        return activate_free_plan(db, user_id)

    now = started_at or _now()
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    old_sub = get_active_subscription(db, user_id)
    old_plan_code = old_sub.plan_code if old_sub else None
    old_expires = old_sub.expires_at if old_sub else None

    # 기존 구독 종료
    if old_sub:
        old_sub.status = "cancelled"
        old_sub.updated_at = now

    # 새 구독 (결제일 기준 이용기간)
    new_sub = UserSubscription(
        user_id=user_id,
        plan_code=plan_code,
        started_at=now,
        expires_at=_expires_at_for(plan_code, now),
        auto_renew=True,
        source=source,
        status="active",
        last_expiry_notified_at=None,
        expiry_notify_count=0,
    )
    db.add(new_sub)

    hist = SubscriptionHistory(
        user_id=user_id,
        before_plan_code=old_plan_code,
        after_plan_code=plan_code,
        before_expires_at=old_expires,
        after_expires_at=new_sub.expires_at,
        changed_at=now,
        reason=f"결제 완료 (pg_tx_id={pg_tx_id})",
    )
    db.add(hist)
    db.flush()
    new_sub.id
    hist.subscription_id = new_sub.id
    sync_user_plan_code(db, user_id, plan_code)

    db.commit()
    db.refresh(new_sub)
    logger.info("activate_paid_subscription: user=%d → %s 활성화", user_id, plan_code)
    return new_sub


def downgrade_at_expiry(db: Session, user_id: int, target_plan_code: str) -> dict:
    """
    하위 플랜 변경 예약.
    - 현재 기간 만료 후 반영 (expires_at 유지)
    - auto_renew = False로 설정
    - 일할 정산 포인트 환급
    반환: { "refund_points": int, "expires_at": datetime }
    """
    sub = get_active_subscription(db, user_id)
    if sub is None:
        raise ValueError("활성 구독이 없습니다.")

    cur_plan = get_plan(sub.plan_code)
    new_plan = get_plan(target_plan_code)
    if new_plan is None:
        raise ValueError(f"알 수 없는 플랜: {target_plan_code}")

    now = _now()

    # 이미 동일 플랜이면 no-op
    if sub.plan_code == target_plan_code:
        return {"refund_points": 0, "expires_at": sub.expires_at}

    # 일할 정산 환급 (상위→하위)
    refund = _prorate_refund_points(sub)
    _credit_wallet(
        db, user_id, refund,
        memo=f"플랜 하향 정산 ({sub.plan_code}→{target_plan_code})",
        related_type="user_subscription",
        related_id=sub.id,
    )

    old_plan_code = sub.plan_code
    old_expires = sub.expires_at

    # 현재 구독은 만료까지 유지, 갱신만 해제
    sub.auto_renew = False
    sub.status = "active"
    sub.updated_at = now

    hist = SubscriptionHistory(
        user_id=user_id,
        subscription_id=sub.id,
        before_plan_code=old_plan_code,
        after_plan_code=target_plan_code,
        before_expires_at=old_expires,
        after_expires_at=old_expires,   # 만료일 변경 없음
        changed_at=now,
        reason=f"플랜 하향 예약 (만료 후 {target_plan_code} 전환, 환급={refund}P)",
    )
    db.add(hist)
    db.commit()

    logger.info(
        "downgrade_at_expiry: user=%d %s→%s 예약, 환급=%dP",
        user_id, old_plan_code, target_plan_code, refund,
    )
    return {"refund_points": refund, "expires_at": old_expires}


def cancel_auto_renew(db: Session, user_id: int) -> UserSubscription:
    """자동 갱신 해제. expires_at은 유지."""
    sub = get_active_subscription(db, user_id)
    if sub is None:
        raise ValueError("활성 구독이 없습니다.")
    sub.auto_renew = False
    sub.updated_at = _now()
    db.commit()
    db.refresh(sub)
    logger.info("cancel_auto_renew: user=%d auto_renew=False", user_id)
    return sub


def extend_subscription_days(db: Session, user_id: int, days: int, reason: str) -> UserSubscription:
    """
    구독 기간 연장 (가족 초대 보너스, 관리자 부여 등).
    - 활성 구독이 없으면 최근(만료 포함) 구독을 연장·재활성화.
    - 구독 이력이 전혀 없으면 FREE 1회 활성화 후 연장.
    """
    sub = get_active_subscription(db, user_id)
    if sub is None:
        sub = get_latest_subscription(db, user_id)
        if sub is None:
            sub = activate_free_plan(db, user_id)

    old_expires = sub.expires_at
    if old_expires.tzinfo is None:
        old_expires = old_expires.replace(tzinfo=timezone.utc)

    # ETERNAL(9999년)은 연장 불필요
    if old_expires.year >= 9999:
        return sub

    now = _now()
    base = old_expires if old_expires > now else now
    new_expires = base + timedelta(days=days)
    sub.expires_at = new_expires
    sub.status = "active"
    sub.updated_at = now

    hist = SubscriptionHistory(
        user_id=user_id,
        subscription_id=sub.id,
        before_plan_code=sub.plan_code,
        after_plan_code=sub.plan_code,
        before_expires_at=old_expires,
        after_expires_at=new_expires,
        changed_at=now,
        reason=reason,
    )
    db.add(hist)
    sync_user_plan_code(db, user_id, sub.plan_code)
    db.commit()
    db.refresh(sub)
    logger.info("extend_subscription_days: user=%d +%dd → %s", user_id, days, new_expires)
    return sub


def _sub_is_writable(sub: Optional[UserSubscription], now: Optional[datetime] = None) -> bool:
    """활성 + 미만료 구독만 쓰기(사진 등록 등) 허용."""
    if sub is None:
        return False
    if (sub.status or "").lower() != "active":
        return False
    now = now or _now()
    expires = sub.expires_at
    if expires is None:
        return False
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    return expires > now


def serialize_subscription(sub: Optional[UserSubscription], plan_code: str) -> dict:
    """API 응답용 직렬화.

    만료 후에도 추모관 정보(열람)는 유지하고,
    사진 등록 등 쓰기는 write_locked / upgrade_required 로 유료 전환을 유도한다.
    """
    plan = get_plan(plan_code)
    if plan is None:
        plan = get_plan("FREE")

    now = _now()
    is_active = _sub_is_writable(sub, now)
    if sub:
        expires = sub.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        remaining_days = max((expires - now).days, 0) if is_active else 0
        is_expiring_soon = is_active and 0 < remaining_days <= 30 and expires.year < 9999
        status = "active" if is_active else "expired"
    else:
        remaining_days = None
        is_expiring_soon = False
        status = "none"

    write_locked = not is_active
    return {
        "id": sub.id if sub else None,
        "plan_code": plan_code,
        "plan_name": plan.name if is_active else (
            f"{plan.name} (만료)" if sub else plan.name
        ),
        "price_krw": plan.price_krw,
        "period_days": plan.period_days,
        "started_at": sub.started_at.isoformat() if sub else None,
        "expires_at": (sub.expires_at.isoformat() if sub else None),
        "auto_renew": sub.auto_renew if sub else False,
        "source": sub.source if sub else None,
        "status": status,
        "remaining_days": remaining_days,
        "is_expiring_soon": is_expiring_soon,
        "is_active": is_active,
        "write_locked": write_locked,
        "upgrade_required": write_locked,
        "message": (
            "무료 체험(또는 이용권)이 종료되었습니다. "
            "추모관 정보는 유지되며, 사진 등록 등 이용은 유료 요금제로 전환해 주세요."
            if write_locked and sub
            else None
        ),
        "features": {
            "memorial_rooms":          plan.features.memorial_rooms,
            "photos":                  plan.features.photos,
            "videos":                  plan.features.videos,
            "guestbook":               plan.features.guestbook,
            "auto_backup":             plan.features.auto_backup,
            "co_management":           plan.features.co_management,
            "anniversary_alert":       plan.features.anniversary_alert,
            "digital_flower":          plan.features.digital_flower,
            "memorial_music":          plan.features.memorial_music,
            "data_export":             plan.features.data_export,
            "priority_support":        plan.features.priority_support,
            "family_invite_bonus_days": plan.features.family_invite_bonus_days,
            "family_free_seats":        plan.features.family_free_seats,
            "family_seat_extra_krw": family_seat_extra_krw(plan.code),
            "room_extra_krw": memorial_room_extra_krw(plan.code),
            "storage_mb": storage_mb_for_plan(plan.code),
        },
    }
