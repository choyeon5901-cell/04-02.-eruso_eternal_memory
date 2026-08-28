# 공통: 결제 완료(paid) 후 구독·포인트·제사당 지급
from __future__ import annotations

import logging
from dataclasses import replace
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.constants.pricing import get_plan, get_point_product
from app.models.pricing import PointChargeOrder
from app.services.pricing.points_service import credit_points
from app.services.pricing.subscription_service import activate_paid_subscription
from app.services.pricing.usage_gate_service import fulfill_point_product
from app.services.pricing.toss_payments import (
    TOSS_STATUS_DONE,
    TOSS_STATUS_WAITING_DEPOSIT,
)

logger = logging.getLogger("eruso.order_fulfillment")


def _order_buy_qty(db: Session, order: PointChargeOrder, product) -> int:
    unit = int(getattr(product, "price_krw", 0) or 0)
    unit_name = (getattr(product, "unit", "") or "").lower()
    if unit_name in ("family", "memorial"):
        from app.constants.pricing import family_seat_extra_krw, memorial_room_extra_krw
        from app.services.pricing.subscription_service import get_effective_plan_code

        plan = (get_effective_plan_code(db, int(order.user_id)) or "FREE").upper()
        if unit_name == "family":
            unit = int(family_seat_extra_krw(plan) or unit)
        else:
            unit = int(memorial_room_extra_krw(plan) or unit)
    if unit <= 0:
        return 1
    return max(1, int(order.amount_krw) // unit)


def fulfill_paid_order(db: Session, order: PointChargeOrder) -> dict:
    """
    order.status=paid · paid_at 설정 후 호출.
    PLAN_* → 구독, 그 외 → 포인트/슬롯/제사당.
    """
    user_id = int(order.user_id)
    product_code = str(order.product_code or "")
    result_kind = "points"
    activated = None
    charged = None
    balance = None

    if product_code.startswith("PLAN_"):
        plan_code = product_code.replace("PLAN_", "", 1)
        if get_plan(plan_code) is None:
            raise ValueError(f"알 수 없는 플랜 코드: {plan_code}")
        paid_at = order.paid_at or datetime.now(timezone.utc)
        sub = activate_paid_subscription(
            db=db,
            user_id=user_id,
            plan_code=plan_code,
            pg_tx_id=order.pg_tx_id or "",
            source="paid",
            started_at=paid_at,
        )
        result_kind = "subscription"
        activated = plan_code
        logger.info(
            "fulfill_paid_order subscription user=%d plan=%s order=%s",
            user_id, plan_code, order.order_id,
        )
        return {
            "kind": result_kind,
            "plan_code": plan_code,
            "subscription_id": getattr(sub, "id", None),
        }

    product = get_point_product(product_code)
    if product is None:
        wallet = credit_points(
            db=db,
            user_id=user_id,
            amount=order.points or order.amount_krw,
            order_id=order.id,
            memo=f"{product_code} 충전 (결제 완료)",
        )
        charged = order.points or order.amount_krw
        balance = wallet.balance
    else:
        buy_qty = _order_buy_qty(db, order, product)
        scaled = replace(
            product,
            quantity=int(product.quantity) * buy_qty,
            price_krw=int(product.price_krw) * buy_qty,
        )
        wallet = fulfill_point_product(db, user_id, scaled, order_id=order.id)
        charged = scaled.price_krw if product.unit == "charge" else scaled.quantity
        balance = wallet.balance
        if product.unit == "jesa":
            result_kind = "jesa"
            try:
                from app.models.user_notice import UserNotice

                label = (
                    "성심 프리미엄"
                    if str(product.code).startswith("SEONGSIM_PREMIUM")
                    else "성심 일반"
                )
                db.add(UserNotice(
                    user_id=user_id,
                    category="payment",
                    event_type="jesa_deposit_confirmed",
                    title="제사당 1회 이용권 활성화",
                    body=(
                        f"{label} 제사당 입금이 확인되었습니다. "
                        f"(주문 {order.order_id}) "
                        "홈 → 예약하기(또는 제사당 입장)에서 「상차림 입장」을 눌러 주세요."
                    ),
                    is_read=False,
                ))
            except Exception:
                logger.exception("fulfill jesa notice failed user=%d", user_id)

    logger.info(
        "fulfill_paid_order points user=%d product=%s order=%s charged=%s",
        user_id, product_code, order.order_id, charged,
    )
    return {
        "kind": result_kind,
        "charged": charged,
        "balance": balance,
        "product_code": product_code,
    }


def apply_toss_payment_result(
    db: Session,
    order: PointChargeOrder,
    toss_resp: dict,
    payment_key: str,
) -> dict:
    """
    Toss confirm/웹훅 공통.
    - WAITING_FOR_DEPOSIT: pending 유지, pg_tx_id 저장
    - DONE: paid + 지급
    """
    status = str(toss_resp.get("status") or "")
    key = str(payment_key or toss_resp.get("paymentKey") or "").strip()

    if status == TOSS_STATUS_WAITING_DEPOSIT or toss_resp.get("waiting_for_deposit"):
        order.pg_tx_id = key or order.pg_tx_id
        db.commit()
        return {
            "result": "waiting_deposit",
            "status": status,
            "order_id": order.order_id,
            "virtual_account": toss_resp.get("virtual_account"),
            "pg_provider": order.pg_provider,
        }

    if status == TOSS_STATUS_DONE or toss_resp.get("is_paid"):
        order.status = "paid"
        order.pg_tx_id = key or order.pg_tx_id
        order.paid_at = datetime.now(timezone.utc)
        db.flush()
        fulfilled = fulfill_paid_order(db, order)
        db.commit()
        return {
            "result": "paid",
            "status": status,
            "order_id": order.order_id,
            **fulfilled,
        }

    raise ValueError(f"지원하지 않는 결제 상태: {status or 'UNKNOWN'}")
