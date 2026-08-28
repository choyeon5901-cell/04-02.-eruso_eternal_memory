# =============================================================
# eruso eternal memory — 관리자 요금제·포인트·정산 API
# app/api/admin_pricing.py
# 2026-07-04
#
# 엔드포인트:
#   GET  /api/admin/pricing/users/{user_id}           → 사용자 구독·포인트 요약
#   POST /api/admin/pricing/users/{user_id}/points     → 포인트 지급/차감
#   POST /api/admin/pricing/users/{user_id}/subscription → 구독 수동 부여
#   POST /api/admin/pricing/users/{user_id}/refund     → 환불 처리
#   GET  /api/admin/pricing/reports/settlement         → 월간 정산 리포트
#   GET  /api/admin/pricing/notifications/expiry       → 만료 알림 발송 현황
#
# 보안:
#   - _require_admin() Dependency: user_type=admin 전용
#   - 모든 쓰기 액션 → point_transactions (type=admin_grant|admin_deduct) append-only
#   - subscription_history 반드시 기록
#   - auditor 계정(user_type=auditor)은 읽기 전용 (Depends에서 write 차단)
#
# DO NOT:
#   - append-only 로그 없이 잔액 직접 수정 금지
#   - auditor에게 write 권한 부여 금지
# =============================================================
from __future__ import annotations

import csv
import io
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.core.date_range import apply_dt_range, day_bounds
from app.db import get_db
from app.models.pricing import (
    PointChargeOrder, PointExpirySchedule, PointTransaction, PointWallet,
    UserSubscription, SubscriptionHistory,
)
from app.models.user import User
from app.services.pricing.points_service import (
    PointsInsufficientError,
    admin_refund_points,
    credit_points,
    debit_points,
    get_expiring_points,
    get_monthly_summary,
    get_transaction_history,
    get_wallet,
    serialize_wallet,
    serialize_transaction,
)
from app.services.pricing.subscription_service import (
    activate_paid_subscription,
    get_active_subscription,
    get_effective_plan_code,
    serialize_subscription,
)
from app.constants.pricing import (
    PLANS,
    get_plan,
    get_plan_features,
    is_paid_plan,
    PAID_PLAN_CODES,
    get_point_product,
    BANK_TRANSFER_ACCOUNT,
)

router = APIRouter(prefix="/api/admin/pricing", tags=["admin-pricing"])
logger = logging.getLogger("eruso.admin_pricing")

# ----------------------------------------------------------
# Auth Dependency
# ----------------------------------------------------------
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

_bearer = HTTPBearer(auto_error=False)


def _require_admin(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if not credentials:
        raise HTTPException(401, "인증이 필요합니다.")
    from app.services.jwt_service import verify_token
    payload = verify_token(credentials.credentials, "access")
    uid = int(payload["sub"])
    user = db.query(User).filter(User.id == uid).first()
    role = (getattr(user, "role", None) or "").strip().lower() if user else ""
    user_type = (getattr(user, "user_type", None) or "").strip().lower() if user else ""
    if not user or not (role in ("admin", "staff") or user_type in ("admin", "staff")):
        raise HTTPException(403, "관리자 권한이 필요합니다.")
    return user


def _require_admin_write(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    """auditor 계정은 읽기 전용 — 쓰기 액션 차단."""
    if not credentials:
        raise HTTPException(401, "인증이 필요합니다.")
    from app.services.jwt_service import verify_token
    payload = verify_token(credentials.credentials, "access")
    uid = int(payload["sub"])
    user = db.query(User).filter(User.id == uid).first()
    role = (getattr(user, "role", None) or "").strip().lower() if user else ""
    user_type = (getattr(user, "user_type", None) or "").strip().lower() if user else ""
    if not user or not (role in ("admin", "staff") or user_type in ("admin", "staff")):
        raise HTTPException(403, "관리자 권한이 필요합니다.")
    # auditor 계정(staff 중 auditor 역할) — 필드가 없으면 role='auditor' 체크
    if role == "auditor":
        raise HTTPException(403, "감사자(auditor) 계정은 쓰기 권한이 없습니다.")
    return user


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _resolve_user(db: Session, user_key: str) -> User:
    """회원 조회 — users.id(PK) 또는 login_id.

    숫자 키는 PK를 먼저 보고, 없으면 login_id(예: login_id='66')로 재시도.
    (숫자 login_id를 PK로만 보면 404가 나는 문제를 방지)
    """
    key = (user_key or "").strip()
    if not key:
        raise HTTPException(400, "사용자 ID 또는 login_id가 필요합니다.")

    user = None
    if key.isdigit():
        user = db.query(User).filter(User.id == int(key)).first()
        if not user:
            # login_id가 숫자인 계정 (예: id=14, login_id='66')
            user = db.query(User).filter(User.login_id == key).first()
    else:
        user = db.query(User).filter(User.login_id == key).first()
        if not user:
            user = db.query(User).filter(User.login_id.ilike(key)).first()

    if not user:
        raise HTTPException(
            404,
            f"사용자를 찾을 수 없습니다: {key}"
            + (" (숫자 PK와 login_id 모두 없음)" if key.isdigit() else ""),
        )
    if not (user.login_id or "").strip():
        raise HTTPException(400, "아이디(login_id)가 없는 계정은 조회할 수 없습니다.")
    return user


def _search_users(db: Session, q: str, limit: int = 20) -> list[User]:
    """관리자 검색용 — id / login_id 부분일치 후보 목록."""
    key = (q or "").strip()
    if not key:
        return []
    rows: list[User] = []
    seen: set[int] = set()

    def _add(u: User | None):
        if u and u.id not in seen and (u.login_id or "").strip():
            seen.add(u.id)
            rows.append(u)

    if key.isdigit():
        _add(db.query(User).filter(User.id == int(key)).first())
        _add(db.query(User).filter(User.login_id == key).first())

    like = f"%{key}%"
    for u in (
        db.query(User)
        .filter(User.login_id.ilike(like))
        .order_by(User.id.asc())
        .limit(limit)
        .all()
    ):
        _add(u)
        if len(rows) >= limit:
            break
    return rows[:limit]


# ----------------------------------------------------------
# 요청/응답 스키마
# ----------------------------------------------------------
class AdminPointsRequest(BaseModel):
    action: str = Field(..., description="grant(지급) | deduct(차감)")
    amount: int = Field(..., gt=0, description="포인트 수량 (양수)")
    reason: str = Field(..., min_length=1, description="사유 (필수, 감사 로그 저장)")


class AdminSubscriptionRequest(BaseModel):
    plan_code: str = Field(..., description="PRESERVE | SHARE | ETERNAL")
    source:    str = Field(default="admin_gift", description="admin_gift | promo | cs_compensation")
    reason:    str = Field(..., min_length=1)


class AdminRefundRequest(BaseModel):
    order_id:   str = Field(..., description="point_charge_orders.order_id")
    reason:     str = Field(..., min_length=1)
    reclaim_points: bool = Field(
        default=True,
        description="환불 시 지급된 포인트도 회수할지 여부",
    )


# ----------------------------------------------------------
# 1. GET /api/admin/pricing/users/search?q=
#    후보 목록 (id / login_id)
# ----------------------------------------------------------
@router.get("/users/search")
def search_user_pricing_candidates(
    q: str = Query(..., min_length=1, description="id 또는 login_id"),
    limit: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """요금제 정산용 사용자 후보 검색."""
    users = _search_users(db, q, limit=limit)
    items = []
    for u in users:
        plan_code = get_effective_plan_code(db, u.id)
        items.append({
            "id": u.id,
            "login_id": u.login_id,
            "plan_code": plan_code,
            "user_type": u.user_type,
            "label": f"#{u.id} · {u.login_id} · {plan_code}",
        })
    return {"q": q.strip(), "count": len(items), "items": items}


# ----------------------------------------------------------
# 1b. GET /api/admin/pricing/users/{user_id}
#    user_id: 숫자 PK 또는 login_id
# ----------------------------------------------------------
@router.get("/users/{user_id}")
def get_user_pricing_summary(
    user_id: str,
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """사용자의 구독·포인트·최근 거래 내역 요약. (PK 또는 login_id)"""
    user = _resolve_user(db, user_id)
    uid = user.id

    plan_code = get_effective_plan_code(db, uid)
    sub       = get_active_subscription(db, uid)
    wallet    = get_wallet(db, uid)
    summary   = get_monthly_summary(db, uid)
    expiring  = get_expiring_points(db, uid, days=30)
    txs, _    = get_transaction_history(db, uid, limit=10)

    # 포인트 충전 주문 최근 5건
    orders = (
        db.query(PointChargeOrder)
        .filter(PointChargeOrder.user_id == uid)
        .order_by(PointChargeOrder.created_at.desc())
        .limit(5)
        .all()
    )

    try:
        from app.services.aes256_crypto import decrypt_text
        name  = decrypt_text(user.name)  if user.name  else user.login_id
        email = decrypt_text(user.email) if user.email else ""
    except Exception:
        name  = user.login_id
        email = ""

    plan = PLANS.get(plan_code)
    is_paid = is_paid_plan(plan_code)
    from app.services.pricing.usage_gate_service import _count_active_memorials
    from app.constants.pricing import is_unlimited_limit
    memorial_current = _count_active_memorials(db, uid)
    memorial_limit = plan.features.memorial_rooms if plan else 1
    memorial_remaining = (
        None if is_unlimited_limit(memorial_limit)
        else max(0, memorial_limit - memorial_current)
    )

    return {
        "user": {
            "id":        user.id,
            "login_id":  user.login_id,
            "name":      name,
            "email":     email,
            "user_type": user.user_type,
            "created_at": user.created_at.isoformat() if user.created_at else None,
        },
        "subscription": serialize_subscription(sub, plan_code),
        "membership": {
            "plan_code": plan_code,
            "plan_name": plan.name if plan else plan_code,
            "is_paid": is_paid,
            "member_type": "유료" if is_paid else "무료",
        },
        "memorial_rooms": {
            "current": memorial_current,
            "limit": memorial_limit,
            "remaining": memorial_remaining,
        },
        "wallet":       serialize_wallet(wallet, summary, expiring),
        "recent_transactions": [serialize_transaction(t) for t in txs],
        "recent_orders": [
            {
                "order_id":    o.order_id,
                "product_code": o.product_code,
                "amount_krw":  o.amount_krw,
                "points":      o.points,
                "status":      o.status,
                "created_at":  o.created_at.isoformat(),
            }
            for o in orders
        ],
    }


# ----------------------------------------------------------
# 2. POST /api/admin/pricing/users/{user_id}/points
# ----------------------------------------------------------
@router.post("/users/{user_id}/points")
def admin_adjust_points(
    user_id: str,
    body: AdminPointsRequest,
    db: Session = Depends(get_db),
    admin=Depends(_require_admin_write),
):
    """
    관리자 포인트 지급(grant) / 차감(deduct).
    type=admin_grant | admin_deduct 로 point_transactions에 기록.
    """
    if body.action not in ("grant", "deduct"):
        raise HTTPException(400, "action은 grant 또는 deduct만 허용됩니다.")

    user = _resolve_user(db, user_id)
    uid = user.id

    memo = f"[관리자:{admin.login_id}] {body.reason}"

    try:
        if body.action == "grant":
            # 무상(보너스) 포인트로 지급 — 환불 비대상
            from app.services.pricing.points_service import credit_points
            wallet = credit_points(
                db,
                uid,
                body.amount,
                memo=memo,
                wallet_kind="bonus",
            )
            db.commit()
            new_balance = wallet.balance

        else:  # deduct — 보너스→유상 순 차감 후 admin_deduct 타입으로 기록
            from app.services.pricing.points_service import (
                _append_tx,
                _get_or_create_wallet,
                _paid,
                _bonus,
                _sync_total_balance,
            )
            wallet = _get_or_create_wallet(db, uid, lock=True)
            if wallet.balance < body.amount:
                raise PointsInsufficientError(balance=wallet.balance, required=body.amount)

            if hasattr(wallet, "paid_balance") and hasattr(wallet, "bonus_balance"):
                if _paid(wallet) + _bonus(wallet) == 0 and wallet.balance > 0:
                    wallet.paid_balance = wallet.balance
                    wallet.bonus_balance = 0
                remaining = body.amount
                from_bonus = min(_bonus(wallet), remaining)
                wallet.bonus_balance = _bonus(wallet) - from_bonus
                remaining -= from_bonus
                wallet.paid_balance = _paid(wallet) - remaining
                _sync_total_balance(wallet)
                kind = "mixed" if from_bonus and remaining else ("bonus" if from_bonus else "paid")
            else:
                wallet.balance -= body.amount
                kind = "paid"

            _append_tx(
                db, uid,
                tx_type="admin_deduct",
                amount=-body.amount,
                balance_after=wallet.balance,
                related_type="admin",
                related_id=admin.id,
                memo=memo,
                wallet_kind=kind,
            )
            db.commit()
            new_balance = wallet.balance

    except PointsInsufficientError as e:
        raise HTTPException(422, {
            "code": "POINTS_INSUFFICIENT",
            "balance": e.balance,
            "required": e.required,
            "message": str(e),
        })

    logger.info(
        "admin_adjust_points: admin=%s target_user=%d action=%s amount=%d",
        admin.login_id, uid, body.action, body.amount,
    )

    return {
        "result":      body.action,
        "user_id":     uid,
        "login_id":    user.login_id,
        "amount":      body.amount,
        "new_balance": new_balance,
        "memo":        memo,
    }


# ----------------------------------------------------------
# 3. POST /api/admin/pricing/users/{user_id}/subscription
# ----------------------------------------------------------
@router.post("/users/{user_id}/subscription")
def admin_grant_subscription(
    user_id: str,
    body: AdminSubscriptionRequest,
    db: Session = Depends(get_db),
    admin=Depends(_require_admin_write),
):
    """
    관리자가 구독을 수동 부여 (CS 보상, 프로모션 등).
    source=admin_gift | promo | cs_compensation.
    subscription_history에 반드시 기록.
    """
    if body.plan_code not in PLANS:
        raise HTTPException(400, f"지원하지 않는 요금제: {body.plan_code}")
    if body.source not in ("admin_gift", "promo", "cs_compensation", "paid"):
        raise HTTPException(400, "지원하지 않는 source 값입니다.")

    user = _resolve_user(db, user_id)
    uid = user.id

    pg_tx_id = f"admin-gift-{admin.login_id}-{_now().strftime('%Y%m%d%H%M%S')}"
    sub = activate_paid_subscription(
        db, user_id=uid,
        plan_code=body.plan_code,
        pg_tx_id=pg_tx_id,
        source=body.source,
    )

    # 관리자 사유 subscription_history에 기록
    hist = SubscriptionHistory(
        user_id=uid,
        subscription_id=sub.id,
        before_plan_code=None,
        after_plan_code=body.plan_code,
        before_expires_at=None,
        after_expires_at=sub.expires_at,
        changed_at=_now(),
        reason=f"[관리자:{admin.login_id}] {body.reason}",
        changed_by=admin.id,
    )
    db.add(hist)
    db.commit()

    logger.info(
        "admin_grant_subscription: admin=%s target_user=%d plan=%s source=%s",
        admin.login_id, uid, body.plan_code, body.source,
    )

    return {
        "result":     "granted",
        "user_id":    uid,
        "login_id":   user.login_id,
        "plan_code":  body.plan_code,
        "expires_at": sub.expires_at.isoformat(),
        "source":     body.source,
    }


# ----------------------------------------------------------
# 4. POST /api/admin/pricing/users/{user_id}/refund
# ----------------------------------------------------------
@router.post("/users/{user_id}/refund")
def admin_process_refund(
    user_id: str,
    body: AdminRefundRequest,
    db: Session = Depends(get_db),
    admin=Depends(_require_admin_write),
):
    """
    환불 처리:
    1. point_charge_orders 상태를 refunded로 변경
    2. reclaim_points=True 면 지급된 포인트 회수 (type=admin_deduct)
    3. 감사 로그 기록
    """
    user = _resolve_user(db, user_id)
    uid = user.id

    order = (
        db.query(PointChargeOrder)
        .filter(
            PointChargeOrder.order_id == body.order_id,
            PointChargeOrder.user_id == uid,
        )
        .first()
    )
    if not order:
        raise HTTPException(404, "주문을 찾을 수 없습니다.")
    if order.status == "refunded":
        raise HTTPException(409, "이미 환불된 주문입니다.")
    if order.status not in ("paid", "pending"):
        raise HTTPException(400, f"환불 불가 상태: {order.status}")

    # 주문 상태 변경
    order.status      = "refunded"
    order.refunded_at = _now()

    reclaimed = 0
    if body.reclaim_points and order.points > 0:
        # 포인트 회수 (잔액 부족 시 가능한 만큼만)
        wallet = get_wallet(db, uid)
        reclaim = min(order.points, wallet.balance)
        if reclaim > 0:
            try:
                debit_points(
                    db, user_id=uid, amount=reclaim,
                    related_entity_type="refund",
                    related_entity_id=order.id,
                    memo=f"[관리자:{admin.login_id}] 환불 포인트 회수 (order={body.order_id}) — {body.reason}",
                )
                # 타입 재지정
                last_tx = (
                    db.query(PointTransaction)
                    .filter(PointTransaction.user_id == uid)
                    .order_by(PointTransaction.id.desc())
                    .first()
                )
                if last_tx:
                    last_tx.type = "admin_deduct"
                reclaimed = reclaim
            except PointsInsufficientError:
                reclaimed = 0

    db.commit()

    logger.info(
        "admin_process_refund: admin=%s user=%d order=%s reclaimed=%d",
        admin.login_id, uid, body.order_id, reclaimed,
    )

    return {
        "result":          "refunded",
        "order_id":        body.order_id,
        "user_id":         uid,
        "login_id":        user.login_id,
        "original_points": order.points,
        "reclaimed_points": reclaimed,
        "reason":          body.reason,
    }


# ----------------------------------------------------------
# 5. GET /api/admin/pricing/reports/settlement
# ----------------------------------------------------------
@router.get("/reports/settlement")
def get_settlement_report(
    month: Optional[str] = Query(None, description="YYYY-MM 형식 (예: 2026-07)"),
    date_from: Optional[str] = Query(None, description="YYYY-MM-DD — 있으면 month 대신 기간 집계"),
    date_to: Optional[str] = Query(None, description="YYYY-MM-DD"),
    fmt: str   = Query(default="json", description="json | csv"),
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """
    월간 정산 리포트.
    - 요금제 / 포인트·부가 / 제사당 이용 / 환불 / 순매출 / PG 수수료(3%)
    - 제사당 1회권은 이용 후 status=used 여도 paid_at 기준으로 합산
    - fmt=csv → StreamingResponse (다운로드)
    """
    start_dt, end_excl = day_bounds(date_from, date_to)
    if start_dt and end_excl:
        period_start = start_dt.replace(tzinfo=timezone.utc)
        period_end = (end_excl - timedelta(seconds=1)).replace(tzinfo=timezone.utc)
        if not month:
            month = str(date_to)[:7] if date_to else f"{start_dt.year:04d}-{start_dt.month:02d}"
    else:
        if not month:
            now = datetime.now(timezone.utc)
            month = f"{now.year:04d}-{now.month:02d}"
        try:
            year, mon = int(month[:4]), int(month[5:7])
        except (ValueError, IndexError):
            raise HTTPException(400, "month 형식이 잘못됐습니다. YYYY-MM 형식으로 입력하세요.")

        from calendar import monthrange
        last_day = monthrange(year, mon)[1]
        period_start = datetime(year, mon, 1,  0,  0,  0, tzinfo=timezone.utc)
        period_end   = datetime(year, mon, last_day, 23, 59, 59, tzinfo=timezone.utc)

    # 구독 매출 (user_subscriptions 기준)
    sub_rows = db.execute(
        text("""
            SELECT us.plan_code, COUNT(*) as cnt, p.price_krw
            FROM user_subscriptions us
            JOIN plans p ON p.code = us.plan_code
            WHERE us.started_at BETWEEN :s AND :e
              AND us.source = 'paid'
              AND p.price_krw > 0
            GROUP BY us.plan_code, p.price_krw
        """),
        {"s": period_start, "e": period_end},
    ).fetchall()

    plan_revenue = sum(int(r[1]) * int(r[2]) for r in sub_rows)
    plan_rows_detail = [
        {"plan_code": r[0], "count": int(r[1]), "price_krw": int(r[2]), "subtotal": int(r[1]) * int(r[2])}
        for r in sub_rows
    ]

    # 포인트·제사당 등 결제 원장 매출
    # 제사당 1회권은 이용 후 status=used 로 바뀌므로 paid+used 모두 포함
    # (paid_at 기준 — 결제/입금 확인 시점)
    pt_rows = db.execute(
        text("""
            SELECT product_code, COUNT(*) as cnt, SUM(amount_krw) as total
            FROM point_charge_orders
            WHERE paid_at BETWEEN :s AND :e
              AND status IN ('paid', 'used')
            GROUP BY product_code
        """),
        {"s": period_start, "e": period_end},
    ).fetchall()

    point_rows_detail = [
        {"product_code": r[0], "count": int(r[1]), "subtotal": int(r[2] or 0)}
        for r in pt_rows
    ]

    def _is_jesa_code(code: str) -> bool:
        c = (code or "").upper()
        return c.startswith("SEONGSIM_")

    jesa_revenue = sum(
        int(r["subtotal"]) for r in point_rows_detail if _is_jesa_code(r["product_code"])
    )
    # 포인트 충전·사진/방명록 팩 등 (제사당 제외)
    point_revenue = sum(
        int(r["subtotal"]) for r in point_rows_detail if not _is_jesa_code(r["product_code"])
    )
    jesa_rows_detail = [r for r in point_rows_detail if _is_jesa_code(r["product_code"])]
    non_jesa_point_details = [r for r in point_rows_detail if not _is_jesa_code(r["product_code"])]

    # 환불
    refund_rows = db.execute(
        text("""
            SELECT SUM(amount_krw) as total
            FROM point_charge_orders
            WHERE refunded_at BETWEEN :s AND :e
              AND status = 'refunded'
        """),
        {"s": period_start, "e": period_end},
    ).fetchone()
    refund_total = int(refund_rows[0] or 0)

    # 정산 합계 (요금제 + 포인트 + 제사당)
    gross_revenue = int(plan_revenue) + int(point_revenue) + int(jesa_revenue)
    net_revenue   = gross_revenue - refund_total
    pg_fee        = round(gross_revenue * 0.03)   # PG 수수료 3%
    net_after_fee = net_revenue - pg_fee

    # 포인트 만료 차감 (수익 아님, 정보용)
    expire_rows = db.execute(
        text("""
            SELECT ABS(SUM(amount)) as total
            FROM point_transactions
            WHERE type = 'expire'
              AND created_at BETWEEN :s AND :e
        """),
        {"s": period_start, "e": period_end},
    ).fetchone()
    expired_points = int(expire_rows[0] or 0)

    # 관리자 지급 총액
    admin_grant_rows = db.execute(
        text("""
            SELECT SUM(amount) as total
            FROM point_transactions
            WHERE type = 'admin_grant'
              AND created_at BETWEEN :s AND :e
        """),
        {"s": period_start, "e": period_end},
    ).fetchone()
    admin_grants = int(admin_grant_rows[0] or 0)

    # 만료 알림 발송 현황
    notified_count = db.execute(
        text("""
            SELECT COUNT(DISTINCT user_id) as cnt
            FROM point_expiry_schedule
            WHERE notified_30d = 1
              AND expires_at BETWEEN :s AND :e
        """),
        {"s": period_start, "e": period_end},
    ).fetchone()
    notified_users = int(notified_count[0] or 0)

    report = {
        "period":    month,
        "generated_at": _now().isoformat(),
        "summary": {
            "plan_revenue":   plan_revenue,
            "point_revenue":  point_revenue,
            "jesa_revenue":   jesa_revenue,
            "gross_revenue":  gross_revenue,
            "refund_total":   refund_total,
            "net_revenue":    net_revenue,
            "pg_fee_3pct":    pg_fee,
            "net_after_fee":  net_after_fee,
        },
        "plan_details":  plan_rows_detail,
        "point_details": non_jesa_point_details,
        "jesa_details":  jesa_rows_detail,
        "misc": {
            "expired_points":  expired_points,
            "admin_grants":    admin_grants,
            "notified_users":  notified_users,
        },
    }

    if fmt == "csv":
        return _make_csv_response(report, month)

    return report


def _make_csv_response(report: dict, month: str) -> StreamingResponse:
    """정산 리포트 CSV StreamingResponse."""
    buf = io.StringIO()
    w   = csv.writer(buf)

    w.writerow(["ERUSO 월간 정산 리포트", month])
    w.writerow(["생성일시", report["generated_at"]])
    w.writerow([])

    w.writerow(["== 요약 =="])
    w.writerow(["항목", "금액(원)"])
    for k, v in report["summary"].items():
        labels = {
            "plan_revenue":  "요금제 매출",
            "point_revenue": "포인트·부가 매출",
            "jesa_revenue":  "제사당 이용 매출",
            "gross_revenue": "총 매출",
            "refund_total":  "환불 합계",
            "net_revenue":   "순매출",
            "pg_fee_3pct":   "PG 수수료(3%)",
            "net_after_fee": "수수료 차감 순매출",
        }
        w.writerow([labels.get(k, k), v])
    w.writerow([])

    w.writerow(["== 요금제별 매출 =="])
    w.writerow(["요금제", "건수", "단가(원)", "소계(원)"])
    for r in report["plan_details"]:
        w.writerow([r["plan_code"], r["count"], r["price_krw"], r["subtotal"]])
    w.writerow([])

    w.writerow(["== 제사당 이용 매출 =="])
    w.writerow(["상품코드", "건수", "소계(원)"])
    for r in report.get("jesa_details") or []:
        w.writerow([r["product_code"], r["count"], r["subtotal"]])
    w.writerow([])

    w.writerow(["== 포인트·부가 상품별 매출 =="])
    w.writerow(["상품코드", "건수", "소계(원)"])
    for r in report["point_details"]:
        w.writerow([r["product_code"], r["count"], r["subtotal"]])
    w.writerow([])

    w.writerow(["== 기타 =="])
    w.writerow(["만료 소진 포인트", report["misc"]["expired_points"]])
    w.writerow(["관리자 지급 포인트", report["misc"]["admin_grants"]])
    w.writerow(["만료 알림 발송 사용자 수", report["misc"]["notified_users"]])

    buf.seek(0)
    return StreamingResponse(
        io.BytesIO(("\ufeff" + buf.getvalue()).encode("utf-8")),  # BOM for Excel
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="settlement_{month}.csv"',
        },
    )


# ----------------------------------------------------------
# 6. GET /api/admin/pricing/notifications/expiry
# ----------------------------------------------------------
@router.get("/notifications/expiry")
def get_expiry_notification_status(
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """
    만료 D-30/7/1 알림 발송 현황.
    (현재: notified_30d 필드만 구현. D-7/D-1은 roadmap)
    """
    now = _now()

    # 30일 이내 만료 예정 + 알림 미발송
    pending_notify = db.execute(
        text("""
            SELECT COUNT(DISTINCT user_id) as cnt, SUM(points) as pts
            FROM point_expiry_schedule
            WHERE consumed = 0
              AND notified_30d = 0
              AND expires_at <= DATE_ADD(NOW(), INTERVAL 30 DAY)
              AND expires_at > NOW()
        """)
    ).fetchone()

    # 30일 이내 만료 예정 + 알림 발송 완료
    sent_notify = db.execute(
        text("""
            SELECT COUNT(DISTINCT user_id) as cnt, SUM(points) as pts
            FROM point_expiry_schedule
            WHERE consumed = 0
              AND notified_30d = 1
              AND expires_at <= DATE_ADD(NOW(), INTERVAL 30 DAY)
              AND expires_at > NOW()
        """)
    ).fetchone()

    # 이미 만료된 미처리 배치
    overdue = db.execute(
        text("""
            SELECT COUNT(*) as cnt, SUM(points) as pts
            FROM point_expiry_schedule
            WHERE consumed = 0
              AND expires_at <= NOW()
              AND points > 0
        """)
    ).fetchone()

    return {
        "as_of": now.isoformat(),
        "expiry_notify_d30": {
            "pending_users":  int(pending_notify[0] or 0),
            "pending_points": int(pending_notify[1] or 0),
            "sent_users":     int(sent_notify[0]   or 0),
            "sent_points":    int(sent_notify[1]   or 0),
        },
        "overdue_expiry": {
            "batches": int(overdue[0] or 0),
            "points":  int(overdue[1] or 0),
            "note":    "POST /api/v1/internal/points/expire 로 즉시 처리 가능",
        },
    }


# ----------------------------------------------------------
# 시범운영: 계좌이체 입금 대기 주문 목록 / 입금 확인 활성화
# ----------------------------------------------------------
class ConfirmDepositRequest(BaseModel):
    memo: Optional[str] = Field(None, max_length=200, description="입금 확인 메모")


def _serialize_deposit_order(db: Session, order: PointChargeOrder) -> dict:
    user = db.query(User).filter(User.id == order.user_id).first()
    login_id = user.login_id if user else str(order.user_id)
    name = login_id
    if user and user.name:
        try:
            from app.services.aes256_crypto import decrypt_text
            name = decrypt_text(user.name) or login_id
        except Exception:
            name = login_id
    kind = "subscription" if str(order.product_code or "").startswith("PLAN_") else "points"
    return {
        "order_id": order.order_id,
        "user_id": order.user_id,
        "login_id": login_id,
        "user_name": name,
        "product_code": order.product_code,
        "amount_krw": order.amount_krw,
        "points": order.points,
        "pg_provider": order.pg_provider,
        "status": order.status,
        "kind": kind,
        "created_at": order.created_at.isoformat() if order.created_at else None,
        "paid_at": order.paid_at.isoformat() if order.paid_at else None,
        "bank_account": BANK_TRANSFER_ACCOUNT if order.pg_provider in ("bank_transfer", "virtual_account") else None,
    }


@router.get("/orders/pending-deposits", summary="계좌이체 입금 대기 주문 목록")
def list_pending_deposits(
    response: Response,
    status_filter: str = Query("pending", alias="status"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """시범운영용 — bank_transfer(·virtual_account) pending 주문."""
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    q = (
        db.query(PointChargeOrder)
        .filter(PointChargeOrder.pg_provider.in_(("bank_transfer", "virtual_account")))
        .order_by(PointChargeOrder.created_at.desc())
    )
    if status_filter and status_filter != "all":
        q = q.filter(PointChargeOrder.status == status_filter)
    q = apply_dt_range(q, PointChargeOrder.created_at, date_from, date_to)
    rows = q.limit(limit).all()
    return {
        "count": len(rows),
        "bank_account": BANK_TRANSFER_ACCOUNT,
        "orders": [_serialize_deposit_order(db, o) for o in rows],
    }


@router.post("/orders/{order_id}/confirm-deposit", summary="계좌이체 입금 확인 → 활성화")
def confirm_bank_deposit(
    order_id: str,
    body: ConfirmDepositRequest,
    db: Session = Depends(get_db),
    admin=Depends(_require_admin_write),
):
    """
    관리자가 입금 확인 후 호출.
    - PLAN_* → 유료 구독 활성화
    - 포인트 상품 → 충전/슬롯 지급
    """
    order = (
        db.query(PointChargeOrder)
        .filter(PointChargeOrder.order_id == order_id)
        .first()
    )
    if not order:
        raise HTTPException(404, "주문을 찾을 수 없습니다.")
    if order.pg_provider not in ("bank_transfer", "virtual_account"):
        raise HTTPException(400, "계좌이체 주문이 아닙니다.")
    if order.status != "pending":
        raise HTTPException(409, f"이미 처리된 주문입니다. (status={order.status})")

    now = _now()
    order.status = "paid"
    order.paid_at = now
    order.pg_tx_id = f"bank_{admin.login_id}_{int(now.timestamp())}"
    db.flush()

    result_kind = "points"
    activated = None
    charged = None
    balance = None

    product_code = str(order.product_code or "")
    if product_code.startswith("PLAN_"):
        plan_code = product_code.replace("PLAN_", "", 1)
        if get_plan(plan_code) is None:
            raise HTTPException(500, f"알 수 없는 플랜 코드: {plan_code}")
        sub = activate_paid_subscription(
            db,
            user_id=order.user_id,
            plan_code=plan_code,
            pg_tx_id=order.pg_tx_id or f"bank_{order.order_id}",
            source="paid",
            started_at=now,
        )
        result_kind = "subscription"
        activated = serialize_subscription(sub, plan_code)
    else:
        from app.services.pricing.usage_gate_service import fulfill_point_product

        product = get_point_product(product_code)
        if product is None:
            wallet = credit_points(
                db=db,
                user_id=order.user_id,
                amount=order.points or order.amount_krw,
                order_id=order.id,
                memo=f"[입금확인:{admin.login_id}] {product_code}"
                + (f" — {body.memo}" if body.memo else ""),
            )
            charged = order.points or order.amount_krw
        else:
            from app.api.v1.points import _order_qty, _scale_product

            buy_qty = _order_qty(order, product)
            scaled, _ = _scale_product(product, buy_qty)
            wallet = fulfill_point_product(
                db, order.user_id, scaled, order_id=order.id,
            )
            charged = (
                scaled.price_krw if product.unit == "charge" else scaled.quantity
            )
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
                        user_id=order.user_id,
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
                    logger.exception(
                        "confirm_bank_deposit: jesa notice failed user=%d",
                        order.user_id,
                    )
        balance = wallet.balance

    db.commit()
    logger.info(
        "confirm_bank_deposit: admin=%s order=%s user=%d kind=%s amount=%d memo=%s",
        admin.login_id, order_id, order.user_id, result_kind, order.amount_krw, body.memo,
    )
    return {
        "result": "activated",
        "kind": result_kind,
        "order": _serialize_deposit_order(db, order),
        "subscription": activated,
        "charged": charged,
        "balance": balance,
        "memo": body.memo,
        "next_step": (
            "회원에게 알림이 전송되었습니다. 홈 → 예약하기 → 상차림 입장"
            if result_kind == "jesa"
            else None
        ),
    }
