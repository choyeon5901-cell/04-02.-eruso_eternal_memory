# =============================================================
# eruso eternal memory — 구독 관리 API
# app/api/v1/subscription.py
# 2026-07-04
#
# 엔드포인트:
#   GET    /api/v1/me/subscription          — 현재 구독 조회
#   POST   /api/v1/me/subscription          — 요금제 결제 시작
#   POST   /api/v1/me/subscription/confirm  — 결제 승인 (PG 콜백 후)
#   PATCH  /api/v1/me/subscription          — 요금제 변경
#   DELETE /api/v1/me/subscription          — 자동 갱신 해제
# =============================================================
from __future__ import annotations

import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status, Header
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_db
from app.constants.pricing import PLANS, PG_PROVIDERS, BANK_TRANSFER_ACCOUNT, get_plan
from app.models.pricing import PointChargeOrder
from app.services.jwt_service import get_current_user_id
from app.core.account_permissions import require_owner_account, is_family_member_user
from app.services.pricing.subscription_service import (
    activate_free_plan,
    activate_paid_subscription,
    cancel_auto_renew,
    downgrade_at_expiry,
    get_active_subscription,
    get_effective_plan_code,
    get_latest_subscription,
    serialize_subscription,
    FreeTrialAlreadyUsedError,
)
from app.services.pricing.points_service import (
    PointsInsufficientError,
    debit_points,
    get_wallet,
)
from app.services.pricing.toss_payments import (
    TossPaymentError,
    confirm_payment,
    create_payment_session,
    verify_webhook_signature,
)

from app.services.pricing.subscription_notify_service import (
    get_subscription_expiry_notify_targets,
    process_subscription_expiry_notifications,
)

router = APIRouter(prefix="/api/v1/me", tags=["subscription"])
internal_router = APIRouter(prefix="/api/v1/internal", tags=["subscription-internal"])
logger = logging.getLogger("eruso.subscription_api")

_INTERNAL_SECRET = os.getenv("INTERNAL_API_SECRET", "change-me-in-production")

# ----------------------------------------------------------
# 환경변수
# ----------------------------------------------------------
_FRONTEND_BASE = os.getenv("FRONTEND_BASE_URL", "https://erum2026.co.kr")


# ----------------------------------------------------------
# 스키마
# ----------------------------------------------------------
class StartSubscriptionRequest(BaseModel):
    plan_code: str = Field(..., description="FREE | PRESERVE | SHARE | ETERNAL")
    payment_method: Optional[str] = Field(
        None, description="card | easy_pay | bank_transfer | virtual_account | phone | points"
    )
    customer_name:  Optional[str] = None
    customer_email: Optional[str] = None


class ConfirmSubscriptionRequest(BaseModel):
    order_id:    str = Field(..., description="자체 주문 ID")
    payment_key: str = Field(..., description="Toss paymentKey")
    amount:      int = Field(..., description="결제 금액 (원화, 위변조 방지 재검증)")


class ChangePlanRequest(BaseModel):
    new_plan_code: str = Field(..., description="변경할 플랜 코드")


# ----------------------------------------------------------
# 1. GET /api/v1/me/subscription — 현재 구독 조회
# ----------------------------------------------------------
# ----------------------------------------------------------
# DEBUG: 환경변수 확인 (개발용)
# ----------------------------------------------------------
@router.get("/debug/toss-env", summary="Toss 환경변수 디버그")
def debug_toss_env():
    import os
    return {
        "TOSS_CLIENT_KEY": os.getenv("TOSS_CLIENT_KEY", "NOT_SET"),
        "TOSS_SECRET_KEY": os.getenv("TOSS_SECRET_KEY", "NOT_SET")[:10] + "...",
        "INTERNAL": os.getenv("INTERNAL_API_SECRET", "NOT_SET")[:5] + "...",
    }

@router.get("/subscription", summary="현재 구독 조회")
def get_my_subscription(
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    현재 사용자의 구독 반환.
    - 활성 구독이 있으면 그대로 반환
    - 만료만 있으면 만료 상태(write_locked)로 반환 — FREE 재발급 없음
    - 구독 이력이 전혀 없으면 FREE 1회 활성화
    - 가족(초대) 계정은 FREE 자동 발급 없이 열람 전용 스텁 반환
    """
    from app.models.user import User

    user = db.query(User).filter(User.id == int(user_id)).first()
    if is_family_member_user(user):
        sub = get_active_subscription(db, user_id) or get_latest_subscription(db, user_id)
        if sub is not None:
            data = serialize_subscription(sub, sub.plan_code)
            data["account_kind"] = "family_member"
            data["family_readonly"] = True
            return data
        return {
            "plan_code": None,
            "status": "family_member",
            "write_locked": False,
            "account_kind": "family_member",
            "family_readonly": True,
            "message": "가족 계정은 요금제·결제가 없습니다. 소유자 추모관을 열람합니다.",
        }

    sub = get_active_subscription(db, user_id)
    if sub is not None:
        return serialize_subscription(sub, sub.plan_code)

    latest = get_latest_subscription(db, user_id)
    if latest is not None:
        return serialize_subscription(latest, latest.plan_code)

    try:
        sub = activate_free_plan(db, user_id)
    except FreeTrialAlreadyUsedError as exc:
        latest = get_latest_subscription(db, user_id)
        if latest is not None:
            return serialize_subscription(latest, latest.plan_code)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "SUBSCRIPTION_EXPIRED",
                "upgrade_required": True,
                "message": str(exc),
            },
        ) from exc
    return serialize_subscription(sub, "FREE")


# ----------------------------------------------------------
# 2. POST /api/v1/me/subscription — 결제 시작
# ----------------------------------------------------------
@router.post("/subscription", summary="요금제 결제 시작", status_code=status.HTTP_200_OK)
def start_subscription(
    payload: StartSubscriptionRequest,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    요금제 결제 세션 생성.

    - FREE → 최초 1회만 즉시 활성화 (이미 사용·만료 시 유료 전환 유도)
    - 유료 → Toss Payments 파라미터 반환 (클라이언트가 위젯 호출)

    반환:
    {
        "subscription": {...},          # FREE 즉시 활성화 시
        "payment_session": { ... },     # 유료 결제 시작 시
        "order_id": "eruso-SUB-xxxx",
    }
    """
    require_owner_account(db, user_id)
    plan = get_plan(payload.plan_code)
    if plan is None:
        raise HTTPException(status_code=400, detail=f"알 수 없는 플랜: {payload.plan_code}")

    # FREE 플랜 → 최초 1회만
    if plan.price_krw == 0:
        active = get_active_subscription(db, user_id)
        if active is not None:
            return {
                "result": "activated",
                "subscription": serialize_subscription(active, active.plan_code),
            }
        try:
            sub = activate_free_plan(db, user_id)
        except FreeTrialAlreadyUsedError:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "FREE_TRIAL_ALREADY_USED",
                    "upgrade_required": True,
                    "message": (
                        "무료 체험은 이미 사용되었습니다. "
                        "추모관 정보는 유지되며, 이용을 이어가려면 유료 요금제로 전환해 주세요."
                    ),
                },
            )
        return {
            "result": "activated",
            "subscription": serialize_subscription(sub, "FREE"),
        }

    # 유료 플랜 — 결제 세션 생성
    method = (payload.payment_method or "bank_transfer").strip().lower()
    if method in ("point", "포인트", "포인트결제", "pay_with_points", "wallet"):
        method = "points"
    if method in ("credit_card", "credit"):
        method = "card"
    if method in ("easypay", "간편결제", "kakao", "kakaopay", "naverpay", "tosspay"):
        method = "easy_pay"
    if method in ("va", "무통장", "무통장입금", "mobile", "mobile_phone"):
        method = "phone" if method in ("mobile", "mobile_phone") else "virtual_account"

    # 포인트 결제: PG 목록과 무관 — 잔액 차감 후 즉시 구독 활성화
    if method == "points":
        wallet = get_wallet(db, user_id)
        bal = int(getattr(wallet, "balance", 0) or 0)
        if bal < plan.price_krw:
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "POINTS_INSUFFICIENT",
                    "balance": bal,
                    "required": plan.price_krw,
                    "message": f"포인트가 부족합니다. 필요 {plan.price_krw:,}P / 잔액 {bal:,}P",
                },
            )
        order_id = f"eruso-SUB-{uuid.uuid4().hex[:16].upper()}"
        order = PointChargeOrder(
            order_id=order_id,
            user_id=user_id,
            product_code=f"PLAN_{payload.plan_code}",
            amount_krw=plan.price_krw,
            points=0,
            pg_provider="points",
            status="pending",
        )
        db.add(order)
        db.flush()
        try:
            debit_points(
                db,
                user_id,
                plan.price_krw,
                related_entity_type="subscription",
                related_entity_id=order.id,
                memo=f"요금제 포인트 결제 ({plan.name})",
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
        sub = activate_paid_subscription(
            db=db,
            user_id=user_id,
            plan_code=payload.plan_code,
            pg_tx_id=order.pg_tx_id,
            source="paid",
            started_at=paid_at,
        )
        db.commit()
        logger.info(
            "start_subscription points-pay: user=%d plan=%s -%dP",
            user_id, payload.plan_code, plan.price_krw,
        )
        return {
            "result": "activated",
            "paid_with": "points",
            "order_id": order_id,
            "points_charged": plan.price_krw,
            "balance": get_wallet(db, user_id).balance,
            "subscription": serialize_subscription(sub, payload.plan_code),
        }

    if method not in PG_PROVIDERS:
        allowed = [m for m in PG_PROVIDERS if m != "points"] + ["points"]
        raise HTTPException(
            status_code=400,
            detail=f"지원하지 않는 결제수단입니다. 허용: {', '.join(allowed)}",
        )

    order_id = f"eruso-SUB-{uuid.uuid4().hex[:16].upper()}"

    # point_charge_orders에 pending 레코드 선행 저장
    order = PointChargeOrder(
        order_id=order_id,
        user_id=user_id,
        product_code=f"PLAN_{payload.plan_code}",
        amount_krw=plan.price_krw,
        points=0,           # 구독은 포인트 지급 없음
        pg_provider=method,
        status="pending",
    )
    db.add(order)
    db.commit()

    session = create_payment_session(
        order_id=order_id,
        amount_krw=plan.price_krw,
        order_name=(
            f"{plan.name} 평생"
            if plan.period_days >= 36500
            else f"{plan.name} {max(1, round(plan.period_days / 365))}년 이용권"
            if plan.period_days > 365
            else f"{plan.name} 1년 구독"
        ),
        customer_name=payload.customer_name or "",
        customer_email=payload.customer_email or "",
        success_url=f"{_FRONTEND_BASE}/payment/success?order_id={order_id}&kind=subscription",
        fail_url=f"{_FRONTEND_BASE}/payment/fail?order_id={order_id}&kind=subscription",
        payment_method=method,
        kind="subscription",
    )
    # client_key 런타임 직접 주입 + JSONResponse로 직렬화 우회
    toss_client_key = os.getenv("TOSS_CLIENT_KEY", "")
    session["client_key"] = toss_client_key
    session["plan_code"] = payload.plan_code
    session["plan_name"] = plan.name
    if method in ("bank_transfer", "virtual_account"):
        session["bank_account"] = BANK_TRANSFER_ACCOUNT

    return JSONResponse(content={
        "result": "payment_required",
        "order_id": order_id,
        "payment_session": session,
    })


# ----------------------------------------------------------
# 3. POST /api/v1/me/subscription/confirm — 결제 승인
# ----------------------------------------------------------
@router.post("/subscription/confirm", summary="결제 승인 (PG 콜백 후 호출)")
async def confirm_subscription(
    payload: ConfirmSubscriptionRequest,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    클라이언트가 successUrl에서 paymentKey/orderId를 받아 이 엔드포인트 호출.
    서버가 Toss Payments confirm API로 최종 승인 후 구독 활성화.

    ⚠️ 결제 완료 처리는 반드시 이 엔드포인트에서만 — 프론트 단독 처리 금지.
    """
    require_owner_account(db, user_id)
    # 주문 레코드 검증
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

    # 금액 위변조 방지 재검증
    if order.amount_krw != payload.amount:
        logger.warning(
            "confirm_subscription: 금액 불일치 user=%d order=%s db=%d req=%d",
            user_id, payload.order_id, order.amount_krw, payload.amount,
        )
        raise HTTPException(status_code=400, detail="결제 금액이 일치하지 않습니다.")

    # Toss Payments 서버 승인
    try:
        toss_resp = await confirm_payment(
            payment_key=payload.payment_key,
            order_id=payload.order_id,
            amount=payload.amount,
        )
    except TossPaymentError as e:
        # 승인 실패 → 주문 실패 처리
        order.status = "failed"
        db.commit()
        raise HTTPException(status_code=e.status_code, detail=e.message)

    # 주문 레코드 업데이트
    order.status = "paid"
    order.pg_tx_id = toss_resp.get("paymentKey", payload.payment_key)
    order.paid_at = datetime.now(timezone.utc)
    db.commit()

    # 플랜 코드 추출 (product_code = "PLAN_PRESERVE" 등)
    plan_code = order.product_code.replace("PLAN_", "")
    if get_plan(plan_code) is None:
        raise HTTPException(status_code=500, detail=f"내부 오류: 알 수 없는 플랜 코드 {plan_code}")

    # 구독 활성화 (결제 승인 시각 = 이용 시작일)
    paid_at = order.paid_at or datetime.now(timezone.utc)
    sub = activate_paid_subscription(
        db=db,
        user_id=user_id,
        plan_code=plan_code,
        pg_tx_id=order.pg_tx_id,
        source="paid",
        started_at=paid_at,
    )

    logger.info(
        "confirm_subscription: user=%d plan=%s pg_tx=%s 완료",
        user_id, plan_code, order.pg_tx_id,
    )

    return {
        "result": "activated",
        "subscription": serialize_subscription(sub, plan_code),
    }


# ----------------------------------------------------------
# 4. PATCH /api/v1/me/subscription — 요금제 변경
# ----------------------------------------------------------
@router.patch("/subscription", summary="요금제 변경")
def change_plan(
    payload: ChangePlanRequest,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    요금제 변경 처리.

    - 상위 플랜 → 즉시 변경 (결제 필요, 이 엔드포인트에서는 결제 세션만 반환)
    - 하위 플랜 → 현재 기간 만료 후 반영 (일할 정산 포인트 환급)
    - FREE 다운그레이드 → 현재 만료 후 FREE 전환 예약
    """
    require_owner_account(db, user_id)
    new_plan = get_plan(payload.new_plan_code)
    if new_plan is None:
        raise HTTPException(status_code=400, detail=f"알 수 없는 플랜: {payload.new_plan_code}")

    sub = get_active_subscription(db, user_id)
    if sub is None:
        latest = get_latest_subscription(db, user_id)
        if latest is None:
            try:
                sub = activate_free_plan(db, user_id)
            except FreeTrialAlreadyUsedError:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={
                        "code": "SUBSCRIPTION_EXPIRED",
                        "upgrade_required": True,
                        "message": "이용권이 없습니다. 유료 요금제로 시작해 주세요.",
                    },
                )
        else:
            # 만료 상태에서는 상위 유료 결제만 허용 (하향/FREE 재발급 불가)
            if new_plan.price_krw <= 0:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={
                        "code": "SUBSCRIPTION_EXPIRED",
                        "upgrade_required": True,
                        "message": (
                            "무료 체험(또는 이용권)이 종료되었습니다. "
                            "유료 요금제로 전환해 주세요."
                        ),
                    },
                )
            return {
                "result": "payment_required",
                "message": "이용권이 만료되었습니다. 유료 요금제 결제가 필요합니다.",
                "redirect": "POST /api/v1/me/subscription",
                "plan_code": payload.new_plan_code,
            }

    cur_plan = get_plan(sub.plan_code)

    # 동일 플랜 변경 불가
    if sub.plan_code == payload.new_plan_code:
        raise HTTPException(status_code=400, detail="현재 사용 중인 요금제와 동일합니다.")

    # 상위 플랜 변경 → 결제 필요 (start_subscription으로 유도)
    if cur_plan and new_plan.price_krw > cur_plan.price_krw:
        return {
            "result": "payment_required",
            "message": "상위 요금제로 변경하려면 결제가 필요합니다.",
            "redirect": "POST /api/v1/me/subscription",
            "plan_code": payload.new_plan_code,
        }

    # 하위 플랜 변경 → 만료 후 전환 예약 + 일할 정산
    try:
        result = downgrade_at_expiry(db, user_id, payload.new_plan_code)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    return {
        "result": "scheduled",
        "message": f"현재 구독 만료 후 '{new_plan.name}'으로 전환됩니다.",
        "target_plan_code": payload.new_plan_code,
        "expires_at": result["expires_at"].isoformat() if result["expires_at"] else None,
        "refund_points": result["refund_points"],
    }


# ----------------------------------------------------------
# 5. DELETE /api/v1/me/subscription — 자동 갱신 해제
# ----------------------------------------------------------
@router.delete("/subscription", summary="자동 갱신 해제", status_code=status.HTTP_200_OK)
def cancel_subscription_auto_renew(
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    자동 갱신 해제. expires_at은 변경되지 않음.
    만료 후 FREE로 자동 전환됨.
    """
    require_owner_account(db, user_id)
    try:
        sub = cancel_auto_renew(db, user_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    return {
        "result": "cancelled",
        "message": "자동 갱신이 해제되었습니다. 현재 구독은 만료일까지 유지됩니다.",
        "subscription": serialize_subscription(sub, sub.plan_code),
    }


# ----------------------------------------------------------
# 6. POST /api/v1/webhooks/toss — Toss Payments 웹훅 (서버→서버)
# ----------------------------------------------------------
@router.post("/../../webhooks/toss", include_in_schema=False)
async def toss_webhook(request: Request, db: Session = Depends(get_db)):
    """
    Toss Payments 서버에서 직접 호출하는 결제 이벤트 웹훅.
    인증 없음 — 서명(HMAC-SHA256) 검증으로 신뢰성 확보.
    """
    raw_body = await request.body()
    signature = request.headers.get("Toss-Signature", "")

    if not verify_webhook_signature(raw_body, signature):
        logger.warning("toss_webhook: 서명 검증 실패")
        raise HTTPException(status_code=401, detail="Invalid webhook signature")

    import json
    try:
        event = json.loads(raw_body)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON body")

    event_type = event.get("eventType", "")
    data = event.get("data", {})
    order_id = data.get("orderId")
    pg_tx_id  = data.get("paymentKey")

    if not order_id:
        return {"ok": True}

    order = db.query(PointChargeOrder).filter(PointChargeOrder.order_id == order_id).first()
    if order is None:
        logger.warning("toss_webhook: 주문 미존재 order_id=%s", order_id)
        return {"ok": True}

    if event_type == "PAYMENT_STATUS_CHANGED":
        toss_status = data.get("status")
        logger.info("toss_webhook: order=%s status=%s", order_id, toss_status)

        if toss_status == "DONE" and order.status == "pending":
            order.status = "paid"
            order.pg_tx_id = pg_tx_id
            order.paid_at = datetime.now(timezone.utc)
            db.commit()

            plan_code = order.product_code.replace("PLAN_", "")
            if get_plan(plan_code):
                paid_at = order.paid_at or datetime.now(timezone.utc)
                activate_paid_subscription(
                    db=db,
                    user_id=order.user_id,
                    plan_code=plan_code,
                    pg_tx_id=pg_tx_id or "",
                    source="paid",
                    started_at=paid_at,
                )

        elif toss_status in ("CANCELED", "ABORTED") and order.status == "pending":
            order.status = "failed"
            db.commit()

    return {"ok": True}


# ----------------------------------------------------------
# Internal — 구독 만료 알림 (cron)
# ----------------------------------------------------------
@internal_router.get("/subscription/notify-expiry", summary="구독 만료 알림 대상 조회")
def get_subscription_notify_expiry(
    x_internal_secret: Optional[str] = Header(None, alias="X-Internal-Secret"),
    db: Session = Depends(get_db),
):
    if x_internal_secret != _INTERNAL_SECRET:
        raise HTTPException(status_code=403, detail="내부 API 접근 권한이 없습니다.")
    return {"targets": get_subscription_expiry_notify_targets(db)}


@internal_router.post("/subscription/notify-expiry", summary="구독 만료 알림 발송 (cron)")
def run_subscription_notify_expiry(
    dry_run: bool = False,
    x_internal_secret: Optional[str] = Header(None, alias="X-Internal-Secret"),
    db: Session = Depends(get_db),
):
    """
    만료 30일 전부터 주 1회 이메일 알림.
    PRESERVE(1년)·SHARE(1년)·ETERNAL(3년) 동일 정책.
    """
    if x_internal_secret != _INTERNAL_SECRET:
        raise HTTPException(status_code=403, detail="내부 API 접근 권한이 없습니다.")
    return process_subscription_expiry_notifications(db, dry_run=dry_run)
