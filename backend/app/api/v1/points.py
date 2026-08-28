# =============================================================
# eruso eternal memory — 포인트 지갑 & 충전 & 사용 API
# app/api/v1/points.py
# 2026-07-04
#
# 엔드포인트:
#   GET  /api/v1/points/products           — 포인트 상품 목록
#   GET  /api/v1/me/points                 — 잔액 + 이번 달 요약
#   GET  /api/v1/me/points/history         — 거래 내역 (커서 페이지네이션)
#   POST /api/v1/me/points/charge          — 충전 결제 시작
#   POST /api/v1/me/points/charge/confirm  — PG 결제 승인 후 포인트 지급
#   POST /api/v1/me/points/use             — 내부용 포인트 차감
#   POST /api/v1/internal/points/expire    — 만료 스케줄러 (cron 호출용)
# =============================================================
from __future__ import annotations
import os

import logging
import os
import uuid
from datetime import datetime, timezone
from dataclasses import replace
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Response, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.constants.pricing import (
    POINT_PRODUCTS,
    POINT_PRODUCT_CODES,
    POINT_MIN_CHARGE_KRW,
    PG_PROVIDERS,
    BANK_TRANSFER_ACCOUNT,
    family_seat_extra_krw,
    get_point_product,
    is_phone_payment_enabled,
    memorial_room_extra_krw,
)
from app.db import get_db
from app.models.pricing import PointChargeOrder
from app.services.jwt_service import get_current_user_id
from app.services.pricing.points_service import (
    PointsInsufficientError,
    admin_refund_points,
    credit_points,
    debit_points,
    expire_overdue_points,
    get_expiry_notify_targets,
    get_expiring_points,
    get_monthly_summary,
    get_transaction_history,
    get_wallet,
    serialize_transaction,
    serialize_wallet,
)
from app.services.pricing.usage_gate_service import fulfill_point_product
from app.services.pricing.toss_payments import (
    TossPaymentError,
    confirm_payment,
    create_payment_session,
    get_payment_sync,
)
from app.services.pricing.order_fulfillment import apply_toss_payment_result, fulfill_paid_order
from app.services.pricing.stripe_payments import (
    StripePaymentError,
    create_checkout_session as create_stripe_checkout,
    confirm_checkout_session as confirm_stripe_checkout,
)

router = APIRouter(tags=["points"])
logger = logging.getLogger("eruso.points_api")

_FRONTEND_BASE = os.getenv("FRONTEND_BASE_URL", "https://erum2026.co.kr")
_INTERNAL_SECRET = os.getenv("INTERNAL_API_SECRET", "eruso-internal-secret-CHANGE-IN-PROD")


# ----------------------------------------------------------
# 스키마
# ----------------------------------------------------------
class ChargeRequest(BaseModel):
    product_code:   str = Field(
        ...,
        description="CHARGE_* | PHOTO_* | GUEST_* | SEONGSIM_GENERAL | SEONGSIM_PREMIUM",
    )
    payment_method: Optional[str] = Field(
        None,
        description="card | easy_pay | bank_transfer | virtual_account | phone | points",
    )
    quantity: int = Field(
        1,
        ge=1,
        le=99,
        description="구매 수량(증감). 결제액·지급량 = 상품 단가 × quantity",
    )
    customer_name:  Optional[str] = None
    customer_email: Optional[str] = None


def _unit_price_for_user(db: Session, user_id: int, product) -> int:
    """FAMILY_1 / ROOM_1 은 요금제별 단가. 그 외는 카탈로그 단가."""
    unit = (getattr(product, "unit", "") or "").lower()
    if unit in ("family", "memorial"):
        from app.services.pricing.subscription_service import get_effective_plan_code

        plan = (get_effective_plan_code(db, user_id) or "FREE").upper()
        if unit == "family":
            return max(0, int(family_seat_extra_krw(plan) or product.price_krw))
        return max(0, int(memorial_room_extra_krw(plan) or product.price_krw))
    return int(product.price_krw)


def _scale_product(product, qty: int, *, unit_price: Optional[int] = None):
    """상품 단가·지급량을 수량만큼 곱한 사본."""
    q = max(1, min(99, int(qty or 1)))
    unit = int(unit_price if unit_price is not None else product.price_krw)
    return replace(
        product,
        quantity=int(product.quantity) * q,
        price_krw=unit * q,
    ), q


def _order_qty(order: PointChargeOrder, product) -> int:
    """주문 금액에서 구매 수량 복원 (confirm 시 스케일용)."""
    # FAMILY/ROOM 은 주문 생성 시점 단가가 요금제별로 달라질 수 있으므로
    # 카탈로그 단가 대신 수량 필드가 없으면 금액÷카탈로그로 복원.
    unit = int(getattr(product, "price_krw", 0) or 0)
    if unit <= 0:
        return 1
    return max(1, int(order.amount_krw) // unit)


class ChargeConfirmRequest(BaseModel):
    order_id:    str
    payment_key: str
    amount:      int


class UsePointsRequest(BaseModel):
    amount:               int   = Field(..., gt=0, description="사용할 포인트 (양수)")
    related_entity_type:  Optional[str] = Field(None, description="photo | guestbook | memorial_room 등")
    related_entity_id:    Optional[int] = None
    memo:                 Optional[str] = None


class AdminRefundRequest(BaseModel):
    target_user_id: int
    amount:         int = Field(..., gt=0)
    reason:         str


# ----------------------------------------------------------
# 1. GET /api/v1/points/products — 포인트 상품 목록 (인증 불필요)
# ----------------------------------------------------------
@router.get("/api/v1/points/products", summary="포인트 상품 목록")
def list_point_products():
    """포인트로 구매 가능한 상품 목록 (최소 충전 1,000원)."""
    products = []
    for code in POINT_PRODUCT_CODES:
        p = POINT_PRODUCTS[code]
        products.append({
            "code":      p.code,
            "unit":      p.unit,
            "quantity":  p.quantity,
            "price_krw": p.price_krw,
            "points":    p.price_krw,     # 1P = 1원
            "label":     _product_label(p.unit, p.quantity, p.price_krw),
        })
    return {
        "products": products,
        "min_charge_krw": POINT_MIN_CHARGE_KRW,
        "point_krw_ratio": 1,
    }


def _product_label(unit: str, quantity: int, price_krw: int) -> str:
    if unit == "charge":
        return f"포인트 {quantity:,}P 충전 — {price_krw:,}원"
    if unit == "guestbook":
        return f"방명록 {quantity:,}건 추가 — {price_krw:,}원"
    if unit == "jesa":
        return f"온라인 제사당 1회 이용권 ×{quantity} — {price_krw:,}원"
    if unit == "family":
        return f"가족 좌석 {quantity:,}명 추가 — {price_krw:,}원"
    if unit == "memorial":
        return f"추모관 {quantity:,}개 추가 — {price_krw:,}원"
    return f"사진 {quantity:,}장 추가 — {price_krw:,}원"


def _jesa_or_product_label(product) -> str:
    if product.code == "SEONGSIM_GENERAL":
        return "성심 일반 제사당 1회 이용권"
    if product.code == "SEONGSIM_PREMIUM":
        return "성심 프리미엄 제사당 1회 이용권"
    return _product_label(product.unit, product.quantity, product.price_krw)


# ----------------------------------------------------------
# 2. GET /api/v1/me/points — 잔액 + 이번 달 요약
# ----------------------------------------------------------
@router.get("/api/v1/me/points", summary="포인트 잔액 및 요약")
def get_my_points(
    response: Response,
    check_order_id: Optional[str] = None,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    """
    현재 잔액, 이번 달 충전/사용/만료, 30일 내 만료 예정 포인트 반환.
    check_order_id 가 있으면 해당 주문의 status 도 함께 반환
    (계좌이체 입금대기 화면 폴링용 — 기존 /me/points 경로 재사용).
    """
    wallet  = get_wallet(db, user_id)
    summary = get_monthly_summary(db, user_id)
    expiring_soon = get_expiring_points(db, user_id, days=30)

    payload = {
        **serialize_wallet(wallet, summary, expiring_soon),
        "user_id": user_id,
    }

    oid = (check_order_id or "").strip()
    if oid:
        order = (
            db.query(PointChargeOrder)
            .filter(
                PointChargeOrder.order_id == oid,
                PointChargeOrder.user_id == user_id,
            )
            .first()
        )
        if order is None:
            payload["check_order"] = {
                "order_id": oid,
                "found": False,
                "status": None,
            }
        else:
            product = get_point_product(str(order.product_code or ""))
            unit = product.unit if product else None
            is_jesa = (
                unit == "jesa"
                or str(order.product_code or "").startswith("SEONGSIM_")
            )
            payload["check_order"] = {
                "order_id": order.order_id,
                "found": True,
                "status": order.status,
                "product_code": order.product_code,
                "unit": unit,
                "is_jesa": is_jesa,
                "amount_krw": order.amount_krw,
                "paid_at": order.paid_at.isoformat() if order.paid_at else None,
            }
            # 제사당이면 미사용 이용권 요약도 첨부
            if is_jesa:
                try:
                    from app.services.pricing.usage_gate_service import list_jesa_access
                    payload["jesa_access"] = list_jesa_access(db, user_id)
                except Exception:
                    payload["jesa_access"] = None

    return payload


# ----------------------------------------------------------
# 2b. GET /api/v1/me/jesa-access — 제사당 이용권 상태
# ----------------------------------------------------------
@router.get("/api/v1/me/jesa-access", summary="온라인 제사당 이용권 상태")
def get_my_jesa_access(
    response: Response,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    입금 확인(또는 결제 완료)된 제사당 1회 이용권(미사용) + 입금 대기 주문.
    프론트는 미사용 이용권이 있으면 결제 대신 상차림 입장을 안내한다.
    """
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    from app.services.pricing.usage_gate_service import list_jesa_access

    return list_jesa_access(db, user_id)


# ----------------------------------------------------------
# 2b-2. POST /api/v1/me/jesa-pass/consume — 제사 종료 시 1회권 소진
# ----------------------------------------------------------
class JesaPassConsumeRequest(BaseModel):
    service_type: Optional[str] = Field(
        "general", description="general | premium"
    )


@router.post("/api/v1/me/jesa-pass/consume", summary="제사당 1회 이용권 소진(제사 종료)")
def consume_my_jesa_pass(
    payload: Optional[JesaPassConsumeRequest] = None,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    제사 종료 시 호출. paid → used.
    이미 소진됐거나 없으면 consumed=null (멱등).
    """
    from app.services.pricing.usage_gate_service import (
        consume_jesa_pass,
        list_jesa_access,
    )

    svc = ((payload.service_type if payload else None) or "general").strip().lower()
    consumed = consume_jesa_pass(db, user_id, svc)
    try:
        from app.services import jesa_session_service as jesa_svc

        jesa_svc.end_active_for_owner(
            db,
            user_id,
            jesa_service_type=svc,
            end_reason="ritual_end",
            pass_order_id=(consumed or {}).get("order_id"),
            commit=False,
        )
    except Exception:
        pass
    db.commit()
    access = list_jesa_access(db, user_id)
    return {
        "ok": True,
        "consumed": consumed,
        "has_active_pass": access.get("has_active_pass"),
        "unused_count": access.get("unused_count"),
        "ticket_type": "single_use",
    }


class InternalJesaPassConsumeRequest(BaseModel):
    user_id: int = Field(..., gt=0)
    service_type: Optional[str] = Field("premium", description="general | premium")


@router.post(
    "/api/v1/internal/jesa-pass/consume",
    summary="제사당 1회권 소진(내부·제사당 Nest)",
)
def internal_consume_jesa_pass(
    payload: InternalJesaPassConsumeRequest,
    x_internal_secret: Optional[str] = Header(None, alias="X-Internal-Secret"),
    db: Session = Depends(get_db),
):
    """제사당 Nest 종료 훅 — X-Internal-Secret 필수."""
    if not x_internal_secret or x_internal_secret != _INTERNAL_SECRET:
        raise HTTPException(status_code=403, detail="Forbidden")
    from app.services.pricing.usage_gate_service import (
        consume_jesa_pass,
        list_jesa_access,
    )

    svc = (payload.service_type or "premium").strip().lower()
    if svc not in ("general", "premium"):
        svc = "premium"
    consumed = consume_jesa_pass(db, int(payload.user_id), svc)
    try:
        from app.services import jesa_session_service as jesa_svc

        jesa_svc.end_active_for_owner(
            db,
            int(payload.user_id),
            jesa_service_type=svc,
            end_reason="ritual_end",
            pass_order_id=(consumed or {}).get("order_id"),
            commit=False,
        )
    except Exception:
        pass
    db.commit()
    access = list_jesa_access(db, int(payload.user_id))
    return {
        "ok": True,
        "consumed": consumed,
        "has_active_pass": access.get("has_active_pass"),
        "unused_count": access.get("unused_count"),
        "ticket_type": "single_use",
    }


# ----------------------------------------------------------
# 2c. GET /api/v1/me/points/orders/{order_id} — 내 주문 상태
# ----------------------------------------------------------
@router.get("/api/v1/me/points/orders/{order_id}", summary="내 포인트/이용권 주문 상태")
def get_my_point_order(
    order_id: str,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    계좌이체 입금 대기 화면이 관리자 승인 여부를 폴링할 때 사용.
    """
    order = (
        db.query(PointChargeOrder)
        .filter(
            PointChargeOrder.order_id == order_id,
            PointChargeOrder.user_id == user_id,
        )
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="주문을 찾을 수 없습니다.")

    product = get_point_product(str(order.product_code or ""))
    unit = product.unit if product else None
    is_jesa = unit == "jesa" or str(order.product_code or "").startswith("SEONGSIM_")

    virtual_account = None
    if (
        order.status == "pending"
        and order.pg_provider == "virtual_account"
        and order.pg_tx_id
    ):
        try:
            pay = get_payment_sync(order.pg_tx_id)
            virtual_account = pay.get("virtual_account")
        except Exception:
            logger.debug("get_my_point_order: VA lookup skip order=%s", order_id)

    return {
        "order_id": order.order_id,
        "status": order.status,
        "product_code": order.product_code,
        "unit": unit,
        "is_jesa": is_jesa,
        "amount_krw": order.amount_krw,
        "pg_provider": order.pg_provider,
        "paid_at": order.paid_at.isoformat() if order.paid_at else None,
        "created_at": order.created_at.isoformat() if order.created_at else None,
        "virtual_account": virtual_account,
        "bank_account": (
            BANK_TRANSFER_ACCOUNT
            if order.pg_provider == "bank_transfer"
            else None
        ),
    }


# ----------------------------------------------------------
# 3. GET /api/v1/me/points/history — 거래 내역
# ----------------------------------------------------------
@router.get("/api/v1/me/points/history", summary="포인트 거래 내역")
def get_points_history(
    tx_type: Optional[str] = None,
    since:   Optional[str] = None,
    until:   Optional[str] = None,
    cursor:  Optional[int] = None,
    limit:   int = 20,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    커서 페이지네이션 거래 내역.
    - tx_type: charge | use | expire | refund | admin_grant | admin_deduct
    - since/until: ISO 8601 datetime 문자열
    - cursor: 이전 응답의 next_cursor 값
    - limit: 최대 50
    """
    limit = min(limit, 50)

    since_dt = _parse_dt(since) if since else None
    until_dt = _parse_dt(until) if until else None

    rows, next_cursor = get_transaction_history(
        db, user_id, tx_type=tx_type,
        since=since_dt, until=until_dt,
        cursor_id=cursor, limit=limit,
    )
    return {
        "items":       [serialize_transaction(r) for r in rows],
        "next_cursor": next_cursor,
        "count":       len(rows),
    }


def _parse_dt(s: str) -> datetime:
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00"))
    except Exception:
        raise HTTPException(status_code=400, detail=f"날짜 형식 오류: {s}")


# ----------------------------------------------------------
# 4. POST /api/v1/me/points/charge — 충전 결제 시작
# ----------------------------------------------------------
@router.post("/api/v1/me/points/charge", summary="포인트 충전 결제 시작")
def start_charge(
    payload: ChargeRequest,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    포인트 충전 결제 세션 생성.
    반환된 payment_session 파라미터로 클라이언트가 Toss 위젯 호출.
    가족 계정도 포인트 충전·사진팩 구매 가능.
    """
    product = get_point_product(payload.product_code)
    if product is None:
        raise HTTPException(status_code=400, detail=f"알 수 없는 상품: {payload.product_code}")
    unit_price = _unit_price_for_user(db, user_id, product)
    if product.unit in ("family", "memorial") and unit_price <= 0:
        raise HTTPException(
            status_code=400,
            detail="현재 요금제에서는 해당 추가 구매를 이용할 수 없습니다.",
        )
    scaled, buy_qty = _scale_product(product, payload.quantity, unit_price=unit_price)
    if scaled.price_krw < POINT_MIN_CHARGE_KRW:
        raise HTTPException(
            status_code=400,
            detail=f"최소 충전 금액은 {POINT_MIN_CHARGE_KRW:,}원입니다.",
        )

    method = (payload.payment_method or "bank_transfer").strip().lower()
    # 프론트/앱 별칭 정규화
    if method in ("point", "포인트", "포인트결제", "pay_with_points", "wallet"):
        method = "points"
    if method in ("credit_card", "credit"):
        method = "card"
    if method in ("easypay", "간편결제", "kakao", "kakaopay", "naverpay", "tosspay"):
        method = "easy_pay"
    if method in ("mobile", "mobile_phone"):
        method = "phone"
    if method in ("va", "무통장", "무통장입금"):
        method = "virtual_account"
    if method in ("global", "overseas", "overseas_card", "global_card", "stripe_card"):
        method = "stripe"
    if method in ("paypal_stripe",):
        method = "paypal"

    if method == "phone" and not is_phone_payment_enabled():
        raise HTTPException(
            status_code=400,
            detail="휴대폰 소액결제는 현재 이용할 수 없습니다. 카드·간편결제 또는 계좌이체를 이용해 주세요.",
        )

    # 포인트 결제: PG 목록과 무관
    if method == "points":
        if product.unit == "charge":
            raise HTTPException(
                status_code=400,
                detail="포인트로는 포인트를 충전할 수 없습니다. 계좌이체로 충전하세요.",
            )
        wallet = get_wallet(db, user_id)
        bal = int(getattr(wallet, "balance", 0) or 0)
        if bal < scaled.price_krw:
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "POINTS_INSUFFICIENT",
                    "balance": bal,
                    "required": scaled.price_krw,
                    "message": (
                        f"포인트가 부족합니다. 필요 {scaled.price_krw:,}P / 잔액 {bal:,}P"
                    ),
                },
            )
        order_id = f"eruso-PT-{uuid.uuid4().hex[:16].upper()}"
        order = PointChargeOrder(
            order_id=order_id,
            user_id=user_id,
            product_code=product.code,
            amount_krw=scaled.price_krw,
            points=0,  # 슬롯 지급 — 지갑 적립 없음
            pg_provider="points",
            status="pending",
        )
        db.add(order)
        db.flush()
        try:
            debit_points(
                db,
                user_id,
                scaled.price_krw,
                related_entity_type="point_product",
                related_entity_id=order.id,
                memo=f"{product.code}×{buy_qty} 포인트 결제",
            )
        except PointsInsufficientError as e:
            db.rollback()
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "POINTS_INSUFFICIENT",
                    "balance": e.balance,
                    "required": e.required,
                    "message": str(e),
                },
            )
        paid_at = datetime.now(timezone.utc)
        order.status = "paid"
        order.pg_tx_id = f"points_{order_id}"
        order.paid_at = paid_at
        db.flush()
        wallet = fulfill_point_product(
            db, user_id, scaled, order_id=order.id,
        )
        db.commit()
        logger.info(
            "start_charge points-pay: user=%d product=%s qty=%d -%dP",
            user_id, product.code, buy_qty, scaled.price_krw,
        )
        return {
            "result": "purchased",
            "paid_with": "points",
            "order_id": order_id,
            "points_charged": scaled.price_krw,
            "balance": wallet.balance,
            "product": {
                "code": product.code,
                "unit": product.unit,
                "quantity": scaled.quantity,
                "buy_qty": buy_qty,
                "price_krw": scaled.price_krw,
            },
        }

    if method not in PG_PROVIDERS:
        allowed = [m for m in PG_PROVIDERS if m != "points"] + ["points"]
        raise HTTPException(
            status_code=400,
            detail=f"지원하지 않는 결제수단입니다. 허용: {', '.join(allowed)}",
        )

    order_id = f"eruso-PT-{uuid.uuid4().hex[:16].upper()}"

    # pending 주문 선행 저장
    order = PointChargeOrder(
        order_id=order_id,
        user_id=user_id,
        product_code=product.code,
        amount_krw=scaled.price_krw,
        points=scaled.price_krw if product.unit == "charge" else 0,
        pg_provider=method,
        status="pending",
    )
    db.add(order)
    db.commit()
    db.refresh(order)

    order_label = _jesa_or_product_label(product)
    if buy_qty > 1:
        order_label = f"{order_label} ×{buy_qty}"

    success_url = f"{_FRONTEND_BASE}/payment/points/success?order_id={order_id}&kind=points"
    fail_url = f"{_FRONTEND_BASE}/payment/points/fail?order_id={order_id}&kind=points"

    if method in ("stripe", "paypal"):
        try:
            session = create_stripe_checkout(
                order_id=order_id,
                amount_krw=scaled.price_krw,
                order_name=order_label,
                customer_email=payload.customer_email or "",
                success_url=success_url,
                fail_url=fail_url,
                kind="points",
                payment_method=method,
            )
        except StripePaymentError as e:
            order.status = "failed"
            db.commit()
            raise HTTPException(status_code=e.status_code, detail=e.message)
    else:
        session = create_payment_session(
            order_id=order_id,
            amount_krw=scaled.price_krw,
            order_name=order_label,
            customer_name=payload.customer_name or "",
            customer_email=payload.customer_email or "",
            success_url=success_url,
            fail_url=fail_url,
            payment_method=method,
            kind="points",
        )

    session["product_code"] = product.code
    if method == "bank_transfer":
        session["bank_account"] = BANK_TRANSFER_ACCOUNT

    return JSONResponse(content={
        "result":          "payment_required",
        "order_id":        order_id,
        "product":         {
            "code":     product.code,
            "unit":     product.unit,
            "quantity": scaled.quantity,
            "buy_qty":  buy_qty,
            "price_krw": scaled.price_krw,
        },
        "payment_session": session,
    })


# ----------------------------------------------------------
# 5. POST /api/v1/me/points/charge/confirm — 결제 승인 후 포인트 지급
# ----------------------------------------------------------
@router.post("/api/v1/me/points/charge/confirm", summary="포인트 충전 결제 승인")
async def confirm_charge(
    payload: ChargeConfirmRequest,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    클라이언트 successUrl 수신 후 서버로 paymentKey 전달 → 서버가 Toss confirm.
    성공 시 포인트 즉시 지급.
    """
    order = (
        db.query(PointChargeOrder)
        .filter(
            PointChargeOrder.order_id == payload.order_id,
            PointChargeOrder.user_id == user_id,
        )
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="주문을 찾을 수 없습니다.")
    if order.status != "pending":
        raise HTTPException(status_code=409, detail=f"이미 처리된 주문입니다. (status={order.status})")
    if order.amount_krw != payload.amount:
        raise HTTPException(status_code=400, detail="결제 금액이 일치하지 않습니다.")

    # PG 승인
    try:
        key = (payload.payment_key or "").strip()
        use_stripe = (
            order.pg_provider in ("stripe", "paypal")
            or key.startswith("cs_")
        )
        if use_stripe:
            if not key.startswith("cs_"):
                raise StripePaymentError(
                    "NEED_SESSION",
                    "Stripe Checkout session_id(cs_…)가 필요합니다.",
                    400,
                )
            toss_resp = confirm_stripe_checkout(
                session_id=key,
                order_id=payload.order_id,
                amount=payload.amount,
            )
        else:
            toss_resp = await confirm_payment(
                payment_key=payload.payment_key,
                order_id=payload.order_id,
                amount=payload.amount,
            )
    except (TossPaymentError, StripePaymentError) as e:
        order.status = "failed"
        db.commit()
        raise HTTPException(status_code=e.status_code, detail=e.message)

    if not use_stripe:
        try:
            applied = apply_toss_payment_result(
                db, order, toss_resp, payload.payment_key,
            )
        except ValueError as e:
            order.status = "failed"
            db.commit()
            raise HTTPException(status_code=402, detail=str(e))

        if applied.get("result") == "waiting_deposit":
            logger.info(
                "confirm_charge VA waiting: user=%d order=%s",
                user_id, order.order_id,
            )
            return {
                "result": "waiting_deposit",
                "order_id": order.order_id,
                "virtual_account": applied.get("virtual_account"),
                "amount_krw": order.amount_krw,
                "pg_provider": order.pg_provider,
            }

        logger.info(
            "confirm_charge: user=%d product=%s order=%s",
            user_id, order.product_code, order.order_id,
        )
        wallet = get_wallet(db, user_id)
        product = get_point_product(order.product_code)
        return {
            "result":  "charged",
            "charged": applied.get("charged"),
            "balance": applied.get("balance") if applied.get("balance") is not None else wallet.balance,
            "order_id": order.order_id,
            "unit": getattr(product, "unit", "charge") if product else "charge",
        }

    # Stripe: paid 후 지급
    order.status   = "paid"
    order.pg_tx_id = toss_resp.get("paymentKey", payload.payment_key)
    order.paid_at  = datetime.now(timezone.utc)
    db.flush()
    applied = fulfill_paid_order(db, order)
    db.commit()

    logger.info(
        "confirm_charge: user=%d product=%s order=%s",
        user_id, order.product_code, order.order_id,
    )
    wallet = get_wallet(db, user_id)
    return {
        "result":  "charged",
        "charged": applied.get("charged"),
        "balance": applied.get("balance") if applied.get("balance") is not None else wallet.balance,
        "order_id": order.order_id,
        "unit": getattr(get_point_product(order.product_code), "unit", "charge") if get_point_product(order.product_code) else "charge",
    }


# ----------------------------------------------------------
# 6. POST /api/v1/me/points/use — 내부용 포인트 차감
# ----------------------------------------------------------
@router.post("/api/v1/me/points/use", summary="포인트 사용 (내부 API)")
def use_points(
    payload: UsePointsRequest,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    사진 업로드, 방명록 확장 등 서비스 내부에서 포인트 차감 시 호출.
    잔액 부족 시 422 반환 (클라이언트는 포인트 충전 유도).
    원자적(atomic) 처리 — SELECT FOR UPDATE 사용.
    """
    try:
        wallet = debit_points(
            db=db,
            user_id=user_id,
            amount=payload.amount,
            related_entity_type=payload.related_entity_type,
            related_entity_id=payload.related_entity_id,
            memo=payload.memo,
        )
        db.commit()
    except PointsInsufficientError as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code":     "POINTS_INSUFFICIENT",
                "balance":  e.balance,
                "required": e.required,
                "message":  str(e),
            },
        )

    return {
        "result":  "deducted",
        "used":    payload.amount,
        "balance": wallet.balance,
    }


# ----------------------------------------------------------
# 7. POST /api/v1/internal/points/expire — 만료 스케줄러
# ----------------------------------------------------------
@router.post("/api/v1/internal/points/expire", summary="포인트 만료 처리 (cron)")
def run_expire_scheduler(
    dry_run: bool = False,
    x_internal_secret: Optional[str] = Header(None, alias="X-Internal-Secret"),
    db: Session = Depends(get_db),
):
    """
    cron 또는 내부 서버에서만 호출. X-Internal-Secret 헤더로 인증.
    dry_run=true: 변경 없이 만료 예정 목록만 반환.
    """
    if x_internal_secret != _INTERNAL_SECRET:
        raise HTTPException(status_code=403, detail="내부 API 접근 권한이 없습니다.")

    result = expire_overdue_points(db, dry_run=dry_run)
    return result


# ----------------------------------------------------------
# 8. POST /api/v1/internal/points/notify-expiry — 만료 알림 대상 조회
# ----------------------------------------------------------
@router.get("/api/v1/internal/points/notify-expiry", summary="만료 30일 전 알림 대상")
def get_notify_expiry(
    x_internal_secret: Optional[str] = Header(None, alias="X-Internal-Secret"),
    db: Session = Depends(get_db),
):
    if x_internal_secret != _INTERNAL_SECRET:
        raise HTTPException(status_code=403, detail="내부 API 접근 권한이 없습니다.")
    return {"targets": get_expiry_notify_targets(db)}


# ----------------------------------------------------------
# 9. POST /api/v1/admin/points/refund — 관리자 환불
# ----------------------------------------------------------
@router.post("/api/v1/admin/points/refund", summary="관리자 포인트 환불")
def admin_refund(
    payload: AdminRefundRequest,
    admin_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """관리자만 호출 가능 (role 검증은 추후 RBAC 미들웨어로 위임)."""
    try:
        wallet = admin_refund_points(
            db=db,
            admin_user_id=admin_id,
            target_user_id=payload.target_user_id,
            amount=payload.amount,
            reason=payload.reason,
        )
        db.commit()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    return {
        "result":        "refunded",
        "target_user_id": payload.target_user_id,
        "amount":        payload.amount,
        "balance":       wallet.balance,
    }
