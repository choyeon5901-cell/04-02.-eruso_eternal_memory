# =============================================================
# eruso eternal memory — 사용량 게이트 & 자동 차감 서비스
# app/services/pricing/usage_gate_service.py
# 2026-07-04
#
# 핵심 원칙:
#   - 모든 카운터 조회/증가는 SELECT FOR UPDATE (InnoDB row lock)
#   - 프론트가 confirm=True로 재요청 시에만 포인트 차감 실행
#   - point_transactions 는 append-only (debit_points 위임)
#   - 동시성: 마지막 슬롯을 여러 요청이 다투면 row lock으로 1명만 성공
#
# 액션 코드 (UsageAction):
#   PHOTO_UPLOAD    → 사진 업로드 (포인트 차감 가능: 장당 50P)
#   GUESTBOOK_POST  → 방명록 등록 (포인트 차감 가능)
#   MEMORIAL_CREATE → 추모관 생성 (한도=요금제+추가구매슬롯, 초과 시 ROOM_1 구매 유도)
#
# 에러 응답 HTTP 코드:
#   402 PAYMENT_REQUIRED → 포인트 차감 필요 (confirm 모달 표시)
#   403 FORBIDDEN        → 한도 초과 + 차단 (플랜 업그레이드 안내)
#                        → 또는 구독 만료 (SUBSCRIPTION_EXPIRED, 유료 전환 유도)
#   422 UNPROCESSABLE    → 포인트 잔액 부족
# =============================================================
from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.constants.pricing import (
    PLANS,
    MEMORIAL_ROOM_EXTRA_PRICE_KRW,
    get_plan_features,
    is_unlimited_limit,
    memorial_room_extra_krw,
)
from app.models.pricing import UsageCounter, PointWallet, PointChargeOrder
from app.services.pricing.points_service import (
    debit_points,
    PointsInsufficientError,
)
from app.services.pricing.subscription_service import (
    get_active_subscription,
    get_effective_plan_code,
    get_latest_subscription,
)
logger = logging.getLogger("eruso.usage_gate")


# ----------------------------------------------------------
# 타입 정의
# ----------------------------------------------------------
UsageAction = Literal["PHOTO_UPLOAD", "GUESTBOOK_POST", "MEMORIAL_CREATE"]

# 각 액션의 포인트 단가 (1슬롯당)
POINT_COST: dict[UsageAction, int] = {
    "PHOTO_UPLOAD":   200,  # 사진 1장 = 200P (PRD 낱장 100~300 중위)
    "GUESTBOOK_POST": 20,   # 방명록 1건 = 20P
    "MEMORIAL_CREATE": 0,   # 추모관 생성 = 포인트 불가
}

# 포인트로 추가 구매 가능 여부
POINT_PURCHASABLE: dict[UsageAction, bool] = {
    "PHOTO_UPLOAD":    True,
    "GUESTBOOK_POST":  True,
    "MEMORIAL_CREATE": False,
}

# 엔티티 타입명 (point_transactions.related_entity_type)
ENTITY_TYPE: dict[UsageAction, str] = {
    "PHOTO_UPLOAD":    "photo",
    "GUESTBOOK_POST":  "guestbook",
    "MEMORIAL_CREATE": "memorial_room",
}

# 각 액션이 사용하는 PlanFeatures 필드명
FEATURE_FIELD: dict[UsageAction, str] = {
    "PHOTO_UPLOAD":    "photos",
    "GUESTBOOK_POST":  "guestbook",
    "MEMORIAL_CREATE": "memorial_rooms",
}

# 각 액션이 사용하는 UsageCounter 필드명
COUNTER_USED_FIELD: dict[UsageAction, str] = {
    "PHOTO_UPLOAD":    "photo_used",
    "GUESTBOOK_POST":  "guestbook_used",
    "MEMORIAL_CREATE": None,   # 추모관 수는 memorial_rooms 테이블에서 직접 카운트
}
COUNTER_FREE_LIMIT_FIELD: dict[UsageAction, str] = {
    "PHOTO_UPLOAD":    "photo_free_limit",
    "GUESTBOOK_POST":  "guestbook_free_limit",
    "MEMORIAL_CREATE": None,
}
COUNTER_POINT_EXTRA_FIELD: dict[UsageAction, str] = {
    "PHOTO_UPLOAD":    "photo_point_extra",
    "GUESTBOOK_POST":  "guestbook_point_extra",
    "MEMORIAL_CREATE": None,
}


# ----------------------------------------------------------
# 커스텀 예외
# ----------------------------------------------------------
class UsageLimitError(Exception):
    """포인트로도 해결 불가한 절대 한도 초과."""
    def __init__(
        self,
        action: UsageAction,
        limit: int,
        current: int,
        plan_code: str,
        message: Optional[str] = None,
    ):
        super().__init__(message or f"한도 초과: {action}, limit={limit}, current={current}")
        self.action = action
        self.limit = limit
        self.current = current
        self.plan_code = plan_code
        self.message = message


class PointConfirmRequired(Exception):
    """
    포인트 차감이 필요하지만 사전 확인이 없었음.
    이 예외를 잡아서 HTTP 402 로 변환해야 함.
    """
    def __init__(
        self,
        action: UsageAction,
        cost: int,
        balance: int,
        memo: str,
    ):
        super().__init__(memo)
        self.action = action
        self.cost = cost
        self.balance = balance
        self.memo = memo


class SubscriptionExpiredError(Exception):
    """이용권/무료 체험 만료 — 열람은 유지, 쓰기는 유료 전환 유도."""

    def __init__(self, user_id: int, last_plan_code: Optional[str] = None, action: Optional[str] = None):
        self.user_id = user_id
        self.last_plan_code = last_plan_code or "FREE"
        self.action = action
        super().__init__(
            f"구독 만료: user={user_id} last_plan={self.last_plan_code} action={action}"
        )

# ----------------------------------------------------------
# 내부 유틸
# ----------------------------------------------------------
def _get_or_create_counter(db: Session, memorial_id: int, lock: bool = False) -> UsageCounter:
    """
    usage_counters 행을 가져오거나 생성.
    lock=True 이면 SELECT FOR UPDATE.
    """
    if lock:
        row = db.execute(
            text(
                "SELECT memorial_id FROM usage_counters "
                "WHERE memorial_id = :mid FOR UPDATE"
            ),
            {"mid": memorial_id},
        ).fetchone()
        if row is None:
            counter = UsageCounter(memorial_id=memorial_id)
            db.add(counter)
            db.flush()
            return counter
        return (
            db.query(UsageCounter)
            .filter(UsageCounter.memorial_id == memorial_id)
            .one()
        )
    else:
        counter = (
            db.query(UsageCounter)
            .filter(UsageCounter.memorial_id == memorial_id)
            .first()
        )
        if counter is None:
            counter = UsageCounter(memorial_id=memorial_id)
            db.add(counter)
            db.flush()
        return counter


def _list_user_memorial_ids(db: Session, user_id: int) -> list[int]:
    rows = db.execute(
        text(
            "SELECT id FROM memorial_rooms "
            "WHERE owner_user_id = :uid AND is_active = 1"
        ),
        {"uid": user_id},
    ).fetchall()
    return [int(r[0]) for r in rows]


def _list_family_linked_memorial_ids(db: Session, member_user_id: int) -> list[int]:
    """가족이 연결된 소유자 추모관 — 사진팩 슬롯 지급 대상."""
    rows = db.execute(
        text(
            "SELECT DISTINCT r.id FROM memorial_rooms r "
            "INNER JOIN user_family_members f ON f.owner_user_id = r.owner_user_id "
            "WHERE f.member_user_id = :uid "
            "AND f.status = 'active' "
            "AND r.is_active = 1"
        ),
        {"uid": member_user_id},
    ).fetchall()
    return [int(r[0]) for r in rows]


def _list_pack_target_memorial_ids(db: Session, user_id: int) -> list[int]:
    owned = _list_user_memorial_ids(db, user_id)
    if owned:
        return owned
    return _list_family_linked_memorial_ids(db, user_id)


def _count_active_memorials(db: Session, user_id: int) -> int:
    """해당 사용자의 활성 추모관 수 조회 (memorial_rooms 테이블)."""
    return len(_list_user_memorial_ids(db, user_id))


def _memorial_room_extra(db: Session, user_id: int) -> int:
    """유료 구매 추모관 추가 슬롯 (users.memorial_room_extra)."""
    from app.models.user import User

    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user:
        return 0
    return max(0, int(getattr(user, "memorial_room_extra", 0) or 0))


def grant_memorial_room_extra(db: Session, user_id: int, quantity: int = 1) -> int:
    """추모관 추가 슬롯 지급. 반환: 지급 후 누적 extra."""
    from app.models.user import User

    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user:
        raise ValueError(f"user {user_id} not found")
    qty = max(0, int(quantity or 0))
    cur = max(0, int(getattr(user, "memorial_room_extra", 0) or 0))
    user.memorial_room_extra = cur + qty
    db.flush()
    return int(user.memorial_room_extra)


def grant_pack_entitlement(
    db: Session,
    user_id: int,
    *,
    unit: str,
    quantity: int,
) -> int:
    """
    사진/방명록 팩 구매 시 슬롯 지급.
    소유 추모관이 없으면 가족으로 연결된 추모관에 가산.
    반환: 적용된 추모관 수.
    """
    if unit not in ("photo", "guestbook") or quantity <= 0:
        return 0
    memorial_ids = _list_pack_target_memorial_ids(db, user_id)
    field = "photo_point_extra" if unit == "photo" else "guestbook_point_extra"
    for mid in memorial_ids:
        counter = _get_or_create_counter(db, mid, lock=True)
        cur = int(getattr(counter, field) or 0)
        setattr(counter, field, cur + quantity)
        counter.updated_at = datetime.now(timezone.utc)
    if memorial_ids:
        db.flush()
        logger.info(
            "grant_pack_entitlement: user=%d unit=%s +%d → memorials=%d",
            user_id, unit, quantity, len(memorial_ids),
        )
    return len(memorial_ids)


def fulfill_point_product(
    db: Session,
    user_id: int,
    product,
    *,
    order_id: Optional[int] = None,
) -> PointWallet:
    """
    상품 지급:
      - charge → 지갑 포인트 적립
      - photo/guestbook → 추모관 슬롯 가산 (추모관 없으면 포인트로 대체 적립)
      - jesa → 이용권 주문 완료만 (상차림 SSO는 프론트에서 진행)
    """
    from app.services.pricing.points_service import credit_points, get_wallet

    if product.unit == "charge":
        return credit_points(
            db,
            user_id=user_id,
            amount=product.price_krw,
            order_id=order_id,
            memo=f"{product.code} 포인트 충전",
        )

    if product.unit == "jesa":
        # 1회 이용권 — point_charge_orders(status=paid) 가 미사용 정본.
        # 제사 종료 시 status=used 로 소진한다.
        logger.info(
            "fulfill_point_product jesa: user=%d product=%s order=%s (1회 이용권 paid)",
            user_id, product.code, order_id,
        )
        return get_wallet(db, user_id)

    if product.unit == "family":
        from app.services.family_service import grant_paid_seats

        grant_paid_seats(db, user_id, quantity=int(product.quantity or 1))
        db.flush()
        logger.info(
            "fulfill_point_product family: user=%d +%d order=%s",
            user_id, product.quantity, order_id,
        )
        return get_wallet(db, user_id)

    if product.unit == "memorial":
        grant_memorial_room_extra(db, user_id, quantity=int(product.quantity or 1))
        logger.info(
            "fulfill_point_product memorial: user=%d +%d order=%s",
            user_id, product.quantity, order_id,
        )
        return get_wallet(db, user_id)

    applied = grant_pack_entitlement(
        db, user_id, unit=product.unit, quantity=product.quantity,
    )
    if applied == 0:
        # 추모관이 아직 없으면 포인트로 보관 (업로드·작성 시 사용)
        return credit_points(
            db,
            user_id=user_id,
            amount=product.price_krw,
            order_id=order_id,
            memo=f"{product.code} (추모관 없음 → 포인트 적립)",
        )
    return get_wallet(db, user_id)


# ── 제사당 1회 이용권 (point_charge_orders 정본) ─────────────
# paid = 미사용 / used = 제사 종료 시 소진
JESA_PRODUCT_CODES = ("SEONGSIM_GENERAL", "SEONGSIM_PREMIUM")


def _jesa_service_type(product_code: str) -> str:
    code = (product_code or "").upper()
    if code == "SEONGSIM_PREMIUM":
        return "premium"
    return "general"


def _is_valid_jesa_payment(order: PointChargeOrder) -> bool:
    """
    실결제·입금확인·포인트결제만 이용권으로 인정.
    mock_ 승인(PG 미연동 테스트) 건은 상차림 입장 대상에서 제외.
    """
    tx = str(getattr(order, "pg_tx_id", None) or "").strip().lower()
    if tx.startswith("mock_"):
        return False
    provider = str(getattr(order, "pg_provider", None) or "").strip().lower()
    if provider in ("mock", "test"):
        return False
    return True


def _as_aware_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _serialize_jesa_pass(order: PointChargeOrder) -> dict:
    paid_at = _as_aware_utc(order.paid_at)
    return {
        "order_id": order.order_id,
        "product_code": order.product_code,
        "service_type": _jesa_service_type(order.product_code),
        "paid_at": paid_at.isoformat() if paid_at else None,
        "amount_krw": order.amount_krw,
        "pg_provider": order.pg_provider,
        "status": order.status,
        "ticket_type": "single_use",
    }


def list_jesa_access(db: Session, user_id: int) -> dict:
    """
    미사용 1회 이용권(paid) + 입금 대기(pending bank) 조회.
    """
    paid_rows = (
        db.query(PointChargeOrder)
        .filter(
            PointChargeOrder.user_id == user_id,
            PointChargeOrder.product_code.in_(JESA_PRODUCT_CODES),
            PointChargeOrder.status == "paid",
            PointChargeOrder.paid_at.isnot(None),
        )
        .order_by(PointChargeOrder.paid_at.asc())
        .all()
    )

    passes = [
        _serialize_jesa_pass(o) for o in paid_rows if _is_valid_jesa_payment(o)
    ]

    pending_rows = (
        db.query(PointChargeOrder)
        .filter(
            PointChargeOrder.user_id == user_id,
            PointChargeOrder.product_code.in_(JESA_PRODUCT_CODES),
            PointChargeOrder.status == "pending",
            PointChargeOrder.pg_provider.in_(("bank_transfer", "virtual_account")),
        )
        .order_by(PointChargeOrder.created_at.desc())
        .all()
    )
    pending = [
        {
            "order_id": o.order_id,
            "product_code": o.product_code,
            "service_type": _jesa_service_type(o.product_code),
            "amount_krw": o.amount_krw,
            "created_at": _as_aware_utc(o.created_at).isoformat()
            if o.created_at else None,
            "status": "pending_deposit",
            "ticket_type": "single_use",
        }
        for o in pending_rows
    ]

    best = None
    for p in passes:
        if p["service_type"] == "premium":
            best = p
            break
        if best is None:
            best = p

    return {
        "has_active_pass": len(passes) > 0,
        "active_pass": best,
        "passes": passes,
        "unused_count": len(passes),
        "pending_deposits": pending,
        "ticket_type": "single_use",
    }


def user_has_jesa_pass(
    db: Session,
    user_id: int,
    service_type: str = "general",
) -> bool:
    """실이용(유료) SSO용 — 미사용 1회권. 일반/프리미엄은 교차 사용 불가."""
    access = list_jesa_access(db, user_id)
    if not access["passes"]:
        return False
    want = (service_type or "general").strip().lower()
    if want not in ("general", "premium"):
        want = "general"
    return any(p["service_type"] == want for p in access["passes"])


def consume_jesa_pass(
    db: Session,
    user_id: int,
    service_type: str = "general",
) -> Optional[dict]:
    """
    제사 종료 시 1회 이용권 1장 소진 (paid → used).
    입장한 서비스와 동일한 상품만 소진 (교차 사용 없음).
    """
    want = (service_type or "general").strip().lower()
    preferred_codes = (
        ("SEONGSIM_PREMIUM",)
        if want == "premium"
        else ("SEONGSIM_GENERAL",)
    )

    q = (
        db.query(PointChargeOrder)
        .filter(
            PointChargeOrder.user_id == user_id,
            PointChargeOrder.product_code.in_(preferred_codes),
            PointChargeOrder.status == "paid",
            PointChargeOrder.paid_at.isnot(None),
        )
        .order_by(PointChargeOrder.paid_at.asc())
    )
    try:
        rows = q.with_for_update().all()
    except Exception:
        rows = q.all()

    order = None
    for code in preferred_codes:
        for row in rows:
            if str(row.product_code or "").upper() != code:
                continue
            if not _is_valid_jesa_payment(row):
                continue
            order = row
            break
        if order is not None:
            break

    if order is None:
        return None

    order.status = "used"
    order.updated_at = datetime.utcnow()
    db.flush()
    logger.info(
        "consume_jesa_pass: user=%d order=%s product=%s svc=%s",
        user_id, order.order_id, order.product_code, want,
    )
    return _serialize_jesa_pass(order)


def _count_plan_photos(db: Session, memorial_id: int) -> int:
    """요금제 한도에 포함되는 사진 수 (포인트 등록분 제외)."""
    row = db.execute(
        text(
            "SELECT COUNT(*) AS cnt FROM memorial_photos "
            "WHERE room_id = :mid "
            "AND (quota_source IS NULL OR quota_source = '' OR quota_source = 'plan')"
        ),
        {"mid": memorial_id},
    ).fetchone()
    return int(row.cnt if row else 0)


def _count_points_photos(db: Session, memorial_id: int) -> int:
    """포인트로 등록해 한도 집계에서 제외된 사진 수."""
    row = db.execute(
        text(
            "SELECT COUNT(*) AS cnt FROM memorial_photos "
            "WHERE room_id = :mid AND quota_source = 'points'"
        ),
        {"mid": memorial_id},
    ).fetchone()
    return int(row.cnt if row else 0)


def _photo_pack_slots_used(plan_used: int, free_limit: int, plan_limit: int) -> int:
    """요금제 무료 한도를 넘어 팩·포인트 슬롯으로 등록한 plan 사진 수."""
    if is_unlimited_limit(plan_limit):
        return 0
    return max(0, int(plan_used) - int(free_limit))


def _consume_photo_point_slot(counter: UsageCounter, amount: int = 1) -> None:
    """구매한 사진 등록 슬롯 소진 — 삭제해도 되돌리지 않음."""
    qty = max(0, int(amount or 0))
    if qty <= 0:
        return
    cur = int(getattr(counter, "photo_point_consumed", 0) or 0)
    counter.photo_point_consumed = cur + qty


def _sync_counter_from_actual(db: Session, counter: UsageCounter, memorial_id: int, action: UsageAction) -> None:
    """게이트 미적용으로 쌓인 실데이터와 카운터 불일치 보정."""
    if action == "PHOTO_UPLOAD":
        # 요금제 한도 카운터는 plan 사진만 반영 — 포인트 등록분은 예외
        cnt = _count_plan_photos(db, memorial_id)
        if cnt > (counter.photo_used or 0):
            counter.photo_used = cnt
        pts = _count_points_photos(db, memorial_id)
        if pts > (counter.photo_point_extra or 0):
            counter.photo_point_extra = pts
    elif action == "GUESTBOOK_POST":
        actual = db.execute(
            text("SELECT COUNT(*) AS cnt FROM guestbook_messages WHERE room_id = :mid"),
            {"mid": memorial_id},
        ).fetchone()
        cnt = int(actual.cnt if actual else 0)
        if cnt > (counter.guestbook_used or 0):
            counter.guestbook_used = cnt


def _get_wallet_balance(db: Session, user_id: int) -> int:
    """포인트 잔액 조회 (존재하지 않으면 0)."""
    w = db.query(PointWallet).filter(PointWallet.user_id == user_id).first()
    return w.balance if w else 0


# ----------------------------------------------------------
# 핵심 함수: check_and_consume
# ----------------------------------------------------------
def check_and_consume(
    db: Session,
    user_id: int,
    memorial_id: Optional[int],   # MEMORIAL_CREATE 는 아직 생성 전이므로 None 가능
    action: UsageAction,
    *,
    confirm: bool = False,         # 프론트가 포인트 차감을 확인했는지 여부
    entity_id: Optional[int] = None,  # 감사로그용 엔티티 ID
    payer_user_id: Optional[int] = None,  # 포인트 차감 주체(가족 업로드 시 본인)
) -> dict:
    """
    사용량 게이트 & 자동 차감.

    흐름:
      1. 활성 요금제 조회 → 한도(plan_limit) 계산
      2. 현재 사용량 + 포인트 확장분 계산
      3. 한도 이내 → 카운터 증가 → {"ok": True, "charged": False}
      4. 한도 초과 + 포인트 가능:
           confirm=False → PointConfirmRequired 발생 (→ HTTP 402)
           confirm=True  → debit_points → 카운터.point_extra++ → {"ok": True, "charged": True}
      5. 한도 초과 + 포인트 불가 → UsageLimitError 발생 (→ HTTP 403)
      6. 포인트 부족 → PointsInsufficientError 발생 (→ HTTP 422)

    예외는 호출자(API 라우터)에서 HTTP 에러로 변환.
    """
    payer_id = int(payer_user_id) if payer_user_id is not None else int(user_id)

    # 0. 이용권/체험 만료 → 쓰기는 유료 전환 유도 (열람은 API 별도 유지)
    active = get_active_subscription(db, user_id)
    if active is None:
        latest = get_latest_subscription(db, user_id)
        raise SubscriptionExpiredError(
            user_id=user_id,
            last_plan_code=(latest.plan_code if latest else "FREE"),
            action=action,
        )

    # 1. 요금제 한도
    plan_code = get_effective_plan_code(db, user_id)
    features = get_plan_features(plan_code)
    if features is None:
        # 만일의 경우 FREE 폴백
        features = get_plan_features("FREE")

    # MEMORIAL_CREATE: 추모관 수 = 요금제 한도 + 추가 구매 슬롯
    if action == "MEMORIAL_CREATE":
        plan_limit: int = getattr(features, FEATURE_FIELD[action])
        current_count = _count_active_memorials(db, user_id)
        paid_extra = _memorial_room_extra(db, user_id)
        if is_unlimited_limit(plan_limit):
            effective_limit = plan_limit
        else:
            effective_limit = int(plan_limit) + paid_extra

        if not is_unlimited_limit(effective_limit) and current_count >= effective_limit:
            room_price = memorial_room_extra_krw(plan_code) or MEMORIAL_ROOM_EXTRA_PRICE_KRW
            raise UsageLimitError(
                action=action,
                limit=effective_limit,
                current=current_count,
                plan_code=plan_code,
                message=(
                    f"추모관 한도({effective_limit}개)를 초과했습니다. "
                    f"추가 추모관은 1개당 {room_price:,}원(ROOM_1)으로 구매할 수 있습니다."
                ),
            )
        logger.info(
            "check_and_consume: MEMORIAL_CREATE user=%d count=%d/%d (plan=%d+extra=%d) OK",
            user_id, current_count, effective_limit, plan_limit, paid_extra,
        )
        return {
            "ok": True,
            "charged": False,
            "plan_code": plan_code,
            "limit": effective_limit,
            "current": current_count,
            "paid_extra": paid_extra,
        }

    # PHOTO_UPLOAD / GUESTBOOK_POST: usage_counters 기반
    plan_limit = getattr(features, FEATURE_FIELD[action])
    cost = POINT_COST[action]

    # row lock으로 카운터 획득
    counter = _get_or_create_counter(db, memorial_id, lock=True)
    _sync_counter_from_actual(db, counter, memorial_id, action)

    used_field       = COUNTER_USED_FIELD[action]
    free_limit_field = COUNTER_FREE_LIMIT_FIELD[action]
    extra_field      = COUNTER_POINT_EXTRA_FIELD[action]

    free_limit    = max(getattr(counter, free_limit_field), plan_limit)
    point_extra   = getattr(counter, extra_field) or 0

    # 사진/방명록: 요금제 한도 + 구매 팩(point_extra) 합산
    # PHOTO_5 구매 → +5 슬롯. 그 이상은 confirm 없이 등록 불가.
    if action == "PHOTO_UPLOAD":
        current_used = _count_plan_photos(db, memorial_id)
        counter.photo_used = current_used
        effective_limit = free_limit + point_extra
        quota_on_free = "plan"
        quota_on_points = "points"
    else:
        current_used = getattr(counter, used_field) or 0
        effective_limit = free_limit + point_extra
        quota_on_free = "plan"
        quota_on_points = "points"

    logger.debug(
        "check_and_consume: action=%s user=%d memorial=%s "
        "used=%d free_lim=%d point_extra=%d effective=%d plan_limit=%d",
        action, user_id, memorial_id,
        current_used, free_limit, point_extra, effective_limit, plan_limit,
    )

    # 3. 한도 이내 (ETERNAL 등 무제한 플랜은 항상 허용)
    if is_unlimited_limit(plan_limit) or current_used < effective_limit:
        if action != "PHOTO_UPLOAD":
            setattr(counter, used_field, current_used + 1)
        else:
            # 업로드 직후 plan COUNT가 반영되므로 미리 +1 동기화
            counter.photo_used = current_used + 1
            if not is_unlimited_limit(plan_limit) and current_used >= free_limit:
                _consume_photo_point_slot(counter)
        counter.updated_at = datetime.now(timezone.utc)
        db.flush()
        logger.info(
            "check_and_consume: %s user=%d memorial=%s %d/%d OK (free/plan)",
            action, user_id, memorial_id, current_used + 1, effective_limit,
        )
        return {
            "ok": True,
            "charged": False,
            "plan_code": plan_code,
            "quota_source": quota_on_free,
        }

    # 4. 한도 초과
    if not POINT_PURCHASABLE[action]:
        raise UsageLimitError(
            action=action,
            limit=effective_limit,
            current=current_used,
            plan_code=plan_code,
        )

    # 포인트 차감 필요
    if not confirm:
        balance = _get_wallet_balance(db, payer_id)
        action_label = {"PHOTO_UPLOAD": "사진", "GUESTBOOK_POST": "방명록"}[action]
        if action == "PHOTO_UPLOAD":
            memo = (
                f"{action_label} 요금제 한도({effective_limit}장)를 모두 사용했습니다. "
                f"포인트로 등록하면 한도에 포함되지 않습니다. "
                f"1장 등록 시 {cost}P가 차감됩니다. (현재 잔액 {balance}P)"
            )
        else:
            memo = (
                f"{action_label} 무료 한도({effective_limit}개)를 모두 사용했습니다. "
                f"1개 추가 시 {cost}P가 차감됩니다. (현재 잔액 {balance}P)"
            )
        raise PointConfirmRequired(
            action=action,
            cost=cost,
            balance=balance,
            memo=memo,
        )

    # confirm=True → 포인트 차감 실행
    entity_type = ENTITY_TYPE[action]
    memo_label = {
        "PHOTO_UPLOAD": "사진 포인트 등록(한도 제외)",
        "GUESTBOOK_POST": "방명록 초과",
    }[action]

    debit_points(
        db,
        user_id=payer_id,
        amount=cost,
        related_entity_type=entity_type,
        related_entity_id=entity_id or memorial_id,
        memo=f"{memo_label} -{cost}P (memorial={memorial_id})",
    )

    if action == "PHOTO_UPLOAD":
        # 포인트 사진은 plan used에 넣지 않음 — 한도 예외
        setattr(counter, extra_field, point_extra + 1)
        _consume_photo_point_slot(counter)
    else:
        setattr(counter, extra_field, point_extra + 1)
        setattr(counter, used_field, current_used + 1)
    counter.updated_at = datetime.now(timezone.utc)
    db.flush()

    logger.info(
        "check_and_consume: %s user=%d memorial=%s CHARGED %dP quota=%s",
        action, user_id, memorial_id, cost, quota_on_points,
    )
    return {
        "ok": True,
        "charged": True,
        "cost": cost,
        "plan_code": plan_code,
        "quota_source": quota_on_points,
    }


# ----------------------------------------------------------
# HTTP 에러 변환 헬퍼 (API 라우터에서 호출)
# ----------------------------------------------------------
def gate_error_to_http(exc: Exception) -> HTTPException:
    """
    UsageLimitError / PointConfirmRequired / PointsInsufficientError /
    SubscriptionExpiredError 를 FastAPI HTTPException으로 변환.
    """
    if isinstance(exc, SubscriptionExpiredError):
        return HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "SUBSCRIPTION_EXPIRED",
                "action": exc.action,
                "plan_code": exc.last_plan_code,
                "upgrade_required": True,
                "message": (
                    "무료 체험(또는 이용권)이 종료되었습니다. "
                    "추모관 정보는 유지되며, 사진 등록 등 이용은 유료 요금제로 전환해 주세요."
                ),
            },
        )
    if isinstance(exc, PointConfirmRequired):
        return HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail={
                "code":    "POINT_CONFIRM_REQUIRED",
                "action":  exc.action,
                "cost":    exc.cost,
                "balance": exc.balance,
                "message": exc.memo,
            },
        )
    if isinstance(exc, UsageLimitError):
        plan = PLANS.get(exc.plan_code)
        plan_name = plan.name if plan else exc.plan_code
        return HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code":      "USAGE_LIMIT_EXCEEDED",
                "action":    exc.action,
                "limit":     exc.limit,
                "current":   exc.current,
                "plan_code": exc.plan_code,
                "product_code": "ROOM_1" if exc.action == "MEMORIAL_CREATE" else None,
                "extra_price_krw": (
                    memorial_room_extra_krw(exc.plan_code) or MEMORIAL_ROOM_EXTRA_PRICE_KRW
                    if exc.action == "MEMORIAL_CREATE"
                    else None
                ),
                "message": (
                    exc.message
                    or (
                        f"현재 요금제({plan_name})의 한도({exc.limit}개)를 초과했습니다. "
                        f"요금제를 업그레이드해 주세요."
                    )
                ),
            },
        )
    if isinstance(exc, PointsInsufficientError):
        return HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code":     "POINTS_INSUFFICIENT",
                "balance":  exc.balance,
                "required": exc.required,
                "message":  f"포인트가 부족합니다. 현재 {exc.balance}P, 필요 {exc.required}P",
            },
        )
    # 그 외 예상치 못한 예외
    return HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail={"code": "INTERNAL_ERROR", "message": str(exc)},
    )


def enforce_writable_subscription(db: Session, user_id: int, *, action: Optional[str] = None) -> None:
    """사용량 게이트 밖 쓰기 API용 — 만료 시 HTTP 403."""
    if get_active_subscription(db, user_id) is not None:
        return
    latest = get_latest_subscription(db, user_id)
    raise gate_error_to_http(
        SubscriptionExpiredError(
            user_id=user_id,
            last_plan_code=(latest.plan_code if latest else "FREE"),
            action=action,
        )
    )


def enforce_usage_gate(
    db: Session,
    user_id: int,
    memorial_id: Optional[int],
    action: UsageAction,
    *,
    confirm: bool = False,
    entity_id: Optional[int] = None,
    payer_user_id: Optional[int] = None,
) -> dict:
    """
    실제 생성/업로드 API에서 호출하는 강제 게이트.
    실패 시 HTTPException을 raise (호출부에서 별도 try 불필요).
    payer_user_id: 포인트 차감 주체(미지정 시 user_id). 가족 업로드 시 가족 본인.
    """
    try:
        return check_and_consume(
            db,
            user_id=user_id,
            memorial_id=memorial_id,
            action=action,
            confirm=confirm,
            entity_id=entity_id,
            payer_user_id=payer_user_id,
        )
    except (
        UsageLimitError,
        PointConfirmRequired,
        PointsInsufficientError,
        SubscriptionExpiredError,
    ) as e:
        raise gate_error_to_http(e) from e


# ----------------------------------------------------------
# 사용량 조회 (읽기 전용)
# ----------------------------------------------------------
def get_usage_summary(db: Session, user_id: int, memorial_id: int) -> dict:
    """
    단일 추모관의 현재 사용량 + 요금제 한도 요약.
    프론트 진행 전 한도 미리 확인용.
    """
    plan_code = get_effective_plan_code(db, user_id)
    features = get_plan_features(plan_code)
    if features is None:
        features = get_plan_features("FREE")

    counter = _get_or_create_counter(db, memorial_id, lock=False)
    _sync_counter_from_actual(db, counter, memorial_id, "PHOTO_UPLOAD")
    _sync_counter_from_actual(db, counter, memorial_id, "GUESTBOOK_POST")

    photo_free_limit     = max(counter.photo_free_limit,     features.photos)
    guestbook_free_limit = max(counter.guestbook_free_limit, features.guestbook)
    plan_photo_used      = _count_plan_photos(db, memorial_id)
    points_photo_exempt  = _count_points_photos(db, memorial_id)
    photo_point_consumed = int(getattr(counter, "photo_point_consumed", 0) or 0)
    photo_point_extra    = int(counter.photo_point_extra or 0)
    photo_point_remaining = max(0, photo_point_extra - photo_point_consumed)
    registered_total     = plan_photo_used + points_photo_exempt

    return {
        "plan_code": plan_code,
        "photo": {
            "used":              plan_photo_used,
            "registered_total":  registered_total,
            "free_limit":        photo_free_limit,
            "point_extra":       photo_point_extra,
            "point_consumed":    photo_point_consumed,
            "point_remaining":   photo_point_remaining,
            "points_exempt":     points_photo_exempt,
            "effective_limit":   photo_free_limit,
            "point_cost":        POINT_COST["PHOTO_UPLOAD"],
            "unlimited":         is_unlimited_limit(features.photos),
            "note":              "포인트·팩으로 구매한 등록 슬롯은 삭제해도 복구되지 않습니다.",
        },
        "guestbook": {
            "used":          counter.guestbook_used,
            "free_limit":    guestbook_free_limit,
            "point_extra":   counter.guestbook_point_extra,
            "effective_limit": guestbook_free_limit + counter.guestbook_point_extra,
            "point_cost":    POINT_COST["GUESTBOOK_POST"],
        },
        "memorial_rooms": {
            "current": _count_active_memorials(db, user_id),
            "limit":   features.memorial_rooms,
            "paid_extra": _memorial_room_extra(db, user_id),
            "effective_limit": (
                features.memorial_rooms
                if is_unlimited_limit(features.memorial_rooms)
                else int(features.memorial_rooms) + _memorial_room_extra(db, user_id)
            ),
            "extra_price_krw": memorial_room_extra_krw(plan_code) or MEMORIAL_ROOM_EXTRA_PRICE_KRW,
        },
    }
