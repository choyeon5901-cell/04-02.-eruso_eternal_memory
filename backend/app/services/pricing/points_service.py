# =============================================================
# eruso eternal memory — 포인트 지갑 비즈니스 로직
# app/services/pricing/points_service.py
# 2026-07-04
#
# 설계 원칙:
#   - point_transactions: append-only (update/delete 금지)
#   - balance_after: 모든 트랜잭션에 기록 (감사 추적)
#   - 원자적 차감: SELECT FOR UPDATE + 잔액 검증 + UPDATE + INSERT 한 트랜잭션
#   - FIFO 만료: 가장 먼저 만료되는 배치부터 소진
#   - 잔액 음수 불가: 0 미만 시 PointsInsufficientError
# =============================================================
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.constants.pricing import (
    POINT_EXPIRY_DAYS, POINT_EXPIRY_NOTIFY_DAYS,
    POINT_KRW_RATIO, get_point_product,
)
from app.models.pricing import (
    PointChargeOrder, PointExpirySchedule, PointTransaction, PointWallet,
)

logger = logging.getLogger("eruso.points")


# ----------------------------------------------------------
# 커스텀 예외
# ----------------------------------------------------------
class PointsInsufficientError(Exception):
    """포인트 잔액 부족."""
    def __init__(self, balance: int, required: int):
        super().__init__(f"잔액 부족: 보유 {balance}P, 필요 {required}P")
        self.balance  = balance
        self.required = required


class PointsNegativeBalanceError(Exception):
    """잔액이 음수가 될 때 (데이터 무결성 오류)."""


# ----------------------------------------------------------
# 내부 헬퍼
# ----------------------------------------------------------
def _now() -> datetime:
    return datetime.now(timezone.utc)


def _get_or_create_wallet(db: Session, user_id: int, lock: bool = False) -> PointWallet:
    """
    지갑을 가져온다. 없으면 balance=0으로 생성.
    lock=True 시 SELECT FOR UPDATE (원자적 차감용).
    """
    if lock:
        # InnoDB row-level lock — 동시 차감 방지
        row = db.execute(
            text("SELECT user_id, balance, updated_at "
                 "FROM point_wallets WHERE user_id = :uid FOR UPDATE"),
            {"uid": user_id},
        ).fetchone()
        if row is None:
            wallet = PointWallet(user_id=user_id, balance=0)
            db.add(wallet)
            db.flush()
            return wallet
        # 행을 ORM 객체로 변환 (lock 유지)
        wallet = db.query(PointWallet).filter(PointWallet.user_id == user_id).one()
        return wallet
    else:
        wallet = db.query(PointWallet).filter(PointWallet.user_id == user_id).first()
        if wallet is None:
            wallet = PointWallet(user_id=user_id, balance=0)
            db.add(wallet)
            db.flush()
        return wallet


def _append_tx(
    db: Session,
    user_id: int,
    tx_type: str,
    amount: int,
    balance_after: int,
    related_type: Optional[str] = None,
    related_id: Optional[int] = None,
    memo: Optional[str] = None,
    wallet_kind: Optional[str] = None,
) -> PointTransaction:
    """PointTransaction append-only 기록."""
    tx = PointTransaction(
        user_id=user_id,
        type=tx_type,
        amount=amount,
        balance_after=balance_after,
        related_entity_type=related_type,
        related_entity_id=related_id,
        memo=memo,
        wallet_kind=wallet_kind,
    )
    db.add(tx)
    return tx


def _paid(wallet: PointWallet) -> int:
    return int(getattr(wallet, "paid_balance", None) or 0)


def _bonus(wallet: PointWallet) -> int:
    return int(getattr(wallet, "bonus_balance", None) or 0)


def _sync_total_balance(wallet: PointWallet) -> None:
    """paid + bonus → balance. 컬럼 미존재 환경에서는 balance만 유지."""
    if hasattr(wallet, "paid_balance") and hasattr(wallet, "bonus_balance"):
        wallet.balance = _paid(wallet) + _bonus(wallet)


# ----------------------------------------------------------
# 공개 서비스 — 조회
# ----------------------------------------------------------
def get_wallet(db: Session, user_id: int) -> PointWallet:
    """지갑 잔액 조회 (생성 없이 0 반환)."""
    wallet = db.query(PointWallet).filter(PointWallet.user_id == user_id).first()
    if wallet is None:
        return PointWallet(user_id=user_id, balance=0)
    return wallet


def get_expiring_points(db: Session, user_id: int, days: int = 30) -> int:
    """N일 이내 만료 예정 포인트 합산."""
    threshold = _now() + timedelta(days=days)
    rows = (
        db.query(PointExpirySchedule)
        .filter(
            PointExpirySchedule.user_id == user_id,
            PointExpirySchedule.consumed == False,
            PointExpirySchedule.expires_at <= threshold,
        )
        .all()
    )
    return sum(r.points for r in rows)


def get_monthly_summary(db: Session, user_id: int) -> dict:
    """이번 달 충전/사용/만료 합산."""
    now = _now()
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    rows = (
        db.query(PointTransaction)
        .filter(
            PointTransaction.user_id == user_id,
            PointTransaction.created_at >= month_start,
        )
        .all()
    )
    charged = sum(r.amount for r in rows if r.type == "charge")
    used    = sum(-r.amount for r in rows if r.type == "use")
    expired = sum(-r.amount for r in rows if r.type == "expire")
    return {"charged": charged, "used": used, "expired": expired}


def get_transaction_history(
    db: Session,
    user_id: int,
    tx_type: Optional[str] = None,
    since: Optional[datetime] = None,
    until: Optional[datetime] = None,
    cursor_id: Optional[int] = None,
    limit: int = 20,
) -> tuple[list[PointTransaction], Optional[int]]:
    """
    거래 내역 커서 페이지네이션.
    반환: (rows, next_cursor_id)  next_cursor_id=None 이면 마지막 페이지.
    """
    q = db.query(PointTransaction).filter(PointTransaction.user_id == user_id)
    if tx_type:
        q = q.filter(PointTransaction.type == tx_type)
    if since:
        q = q.filter(PointTransaction.created_at >= since)
    if until:
        q = q.filter(PointTransaction.created_at <= until)
    if cursor_id:
        q = q.filter(PointTransaction.id < cursor_id)

    rows = q.order_by(PointTransaction.id.desc()).limit(limit + 1).all()

    next_cursor = None
    if len(rows) > limit:
        next_cursor = rows[limit].id
        rows = rows[:limit]

    return rows, next_cursor


# ----------------------------------------------------------
# 공개 서비스 — 충전
# ----------------------------------------------------------
def credit_points(
    db: Session,
    user_id: int,
    amount: int,
    order_id: Optional[int] = None,
    memo: Optional[str] = None,
    wallet_kind: str = "paid",
) -> PointWallet:
    """
    포인트 충전 (결제 완료 후 호출).
    - wallet_kind=paid  → 유상(환불 가능)
    - wallet_kind=bonus → 무상/이벤트(환불 비대상)
    - point_wallets.balance += amount
    - point_transactions (charge) 기록
    - point_expiry_schedule 추가 (유효기간 POINT_EXPIRY_DAYS일) — 유상만
    트랜잭션은 호출자가 관리 (commit 하지 않음).
    """
    if amount <= 0:
        raise ValueError(f"충전 금액은 양수여야 합니다: {amount}")
    kind = (wallet_kind or "paid").lower()
    if kind not in ("paid", "bonus"):
        raise ValueError(f"wallet_kind는 paid|bonus 만 허용: {wallet_kind}")

    wallet = _get_or_create_wallet(db, user_id, lock=False)
    if hasattr(wallet, "paid_balance") and hasattr(wallet, "bonus_balance"):
        if kind == "paid":
            wallet.paid_balance = _paid(wallet) + amount
        else:
            wallet.bonus_balance = _bonus(wallet) + amount
        _sync_total_balance(wallet)
    else:
        wallet.balance += amount

    _append_tx(
        db, user_id,
        tx_type="charge" if kind == "paid" else "admin_grant",
        amount=amount,
        balance_after=wallet.balance,
        related_type="order" if order_id else None,
        related_id=order_id,
        memo=memo or (f"+{amount}P 충전" if kind == "paid" else f"+{amount}P 보너스"),
        wallet_kind=kind,
    )

    # 만료 스케줄 등록 (유상 충전만)
    if order_id is not None and kind == "paid":
        expiry = PointExpirySchedule(
            user_id=user_id,
            order_id=order_id,
            points=amount,
            expires_at=_now() + timedelta(days=POINT_EXPIRY_DAYS),
            consumed=False,
            notified_30d=False,
        )
        db.add(expiry)

    logger.info(
        "credit_points: user=%d +%dP (%s) → balance=%d",
        user_id, amount, kind, wallet.balance,
    )
    return wallet


# ----------------------------------------------------------
# 공개 서비스 — 사용 (원자적 차감)
# ----------------------------------------------------------
def debit_points(
    db: Session,
    user_id: int,
    amount: int,
    related_entity_type: Optional[str] = None,
    related_entity_id: Optional[int] = None,
    memo: Optional[str] = None,
) -> PointWallet:
    """
    포인트 원자적 차감 (SELECT FOR UPDATE).
    잔액 부족 시 PointsInsufficientError 발생.
    보너스(무상) → 유상 순으로 소진 (환불 가능 잔액 보존).
    FIFO 순으로 point_expiry_schedule 소진.
    트랜잭션은 호출자가 관리.
    """
    if amount <= 0:
        raise ValueError(f"차감 금액은 양수여야 합니다: {amount}")

    # 행 잠금
    wallet = _get_or_create_wallet(db, user_id, lock=True)

    if wallet.balance < amount:
        raise PointsInsufficientError(balance=wallet.balance, required=amount)

    kind = "paid"
    if hasattr(wallet, "paid_balance") and hasattr(wallet, "bonus_balance"):
        # 마이그레이션 전 잔액만 있는 경우 보정
        if _paid(wallet) + _bonus(wallet) == 0 and wallet.balance > 0:
            wallet.paid_balance = wallet.balance
            wallet.bonus_balance = 0
        remaining = amount
        from_bonus = min(_bonus(wallet), remaining)
        wallet.bonus_balance = _bonus(wallet) - from_bonus
        remaining -= from_bonus
        from_paid = min(_paid(wallet), remaining)
        wallet.paid_balance = _paid(wallet) - from_paid
        remaining -= from_paid
        if remaining > 0:
            raise PointsInsufficientError(balance=wallet.balance, required=amount)
        _sync_total_balance(wallet)
        if from_bonus and from_paid:
            kind = "mixed"
        elif from_bonus:
            kind = "bonus"
        else:
            kind = "paid"
    else:
        wallet.balance -= amount

    if wallet.balance < 0:
        # 데이터 무결성 오류 — 절대 음수가 되어서는 안 됨
        logger.error(
            "debit_points: 잔액 음수! user=%d balance=%d",
            user_id, wallet.balance,
        )
        raise PointsNegativeBalanceError(
            f"잔액 음수 오류: user={user_id} balance={wallet.balance}"
        )

    _append_tx(
        db, user_id,
        tx_type="use",
        amount=-amount,           # 음수
        balance_after=wallet.balance,
        related_type=related_entity_type,
        related_id=related_entity_id,
        memo=memo or f"-{amount}P 사용",
        wallet_kind=kind,
    )

    # FIFO 만료 배치 소진
    _consume_expiry_fifo(db, user_id, amount)

    logger.info("debit_points: user=%d -%dP → balance=%d", user_id, amount, wallet.balance)
    return wallet


def _consume_expiry_fifo(db: Session, user_id: int, total_used: int) -> None:
    """
    사용한 포인트를 FIFO(만료 빠른 순) 배치에서 차감.
    point_expiry_schedule.points 감소 → 0이 되면 consumed=True.
    """
    remaining = total_used
    batches = (
        db.query(PointExpirySchedule)
        .filter(
            PointExpirySchedule.user_id == user_id,
            PointExpirySchedule.consumed == False,
            PointExpirySchedule.points > 0,
        )
        .order_by(PointExpirySchedule.expires_at.asc())
        .all()
    )
    for batch in batches:
        if remaining <= 0:
            break
        consume = min(batch.points, remaining)
        batch.points -= consume
        remaining -= consume
        if batch.points == 0:
            batch.consumed = True


# ----------------------------------------------------------
# 공개 서비스 — 만료 처리 스케줄러
# ----------------------------------------------------------
def expire_overdue_points(db: Session, dry_run: bool = False) -> dict:
    """
    만료 처리 스케줄러 (매일 새벽 호출).
    - expires_at < now && consumed=False 배치를 찾아
    - 배치의 잔여 포인트만큼 지갑에서 강제 차감
    - point_transactions type=expire 기록
    - consumed=True 마킹

    dry_run=True: 실제 변경 없이 만료 예정 목록만 반환.
    반환: { "expired_users": int, "expired_points": int, "details": [...] }
    """
    now = _now()
    overdue = (
        db.query(PointExpirySchedule)
        .filter(
            PointExpirySchedule.expires_at < now,
            PointExpirySchedule.consumed == False,
            PointExpirySchedule.points > 0,
        )
        .order_by(PointExpirySchedule.user_id, PointExpirySchedule.expires_at)
        .all()
    )

    if not overdue:
        return {"expired_users": 0, "expired_points": 0, "details": []}

    details = []
    total_expired = 0
    affected_users: set[int] = set()

    # 사용자별 그룹화
    user_batches: dict[int, list[PointExpirySchedule]] = {}
    for batch in overdue:
        user_batches.setdefault(batch.user_id, []).append(batch)

    for uid, batches in user_batches.items():
        user_expired = sum(b.points for b in batches)
        if user_expired <= 0:
            continue

        details.append({
            "user_id":       uid,
            "expired_points": user_expired,
            "batch_count":   len(batches),
        })
        total_expired += user_expired
        affected_users.add(uid)

        if dry_run:
            continue

        # 지갑 잠금 후 강제 차감 (만료 스케줄은 유상 충전분)
        wallet = _get_or_create_wallet(db, uid, lock=True)
        expire_amount = min(user_expired, wallet.balance)  # 이미 차감된 경우 방어

        if expire_amount > 0:
            if hasattr(wallet, "paid_balance") and hasattr(wallet, "bonus_balance"):
                from_paid = min(_paid(wallet), expire_amount)
                wallet.paid_balance = _paid(wallet) - from_paid
                leftover = expire_amount - from_paid
                if leftover > 0:
                    wallet.bonus_balance = max(0, _bonus(wallet) - leftover)
                _sync_total_balance(wallet)
            else:
                wallet.balance -= expire_amount
            _append_tx(
                db, uid,
                tx_type="expire",
                amount=-expire_amount,
                balance_after=wallet.balance,
                related_type="point_expiry_schedule",
                memo=f"-{expire_amount}P 유효기간 만료",
                wallet_kind="paid",
            )

        for batch in batches:
            batch.consumed = True

        logger.info(
            "expire_overdue: user=%d -%dP (만료 배치 %d개)",
            uid, expire_amount, len(batches),
        )

    if not dry_run:
        db.commit()

    return {
        "expired_users":  len(affected_users),
        "expired_points": total_expired,
        "details":        details,
        "dry_run":        dry_run,
    }


# ----------------------------------------------------------
# 공개 서비스 — 만료 30일 전 알림 대상 조회
# ----------------------------------------------------------
def get_expiry_notify_targets(db: Session) -> list[dict]:
    """
    만료 30일 전 알림 발송 대상 반환.
    notified_30d=False 이면서 expires_at <= now+30d.
    """
    threshold = _now() + timedelta(days=POINT_EXPIRY_NOTIFY_DAYS)
    batches = (
        db.query(PointExpirySchedule)
        .filter(
            PointExpirySchedule.consumed == False,
            PointExpirySchedule.notified_30d == False,
            PointExpirySchedule.expires_at <= threshold,
            PointExpirySchedule.points > 0,
        )
        .all()
    )

    # 사용자별 합산
    user_points: dict[int, int] = {}
    user_expires: dict[int, datetime] = {}
    for b in batches:
        user_points[b.user_id] = user_points.get(b.user_id, 0) + b.points
        prev = user_expires.get(b.user_id)
        if prev is None or b.expires_at < prev:
            user_expires[b.user_id] = b.expires_at

    results = [
        {
            "user_id":    uid,
            "points":     user_points[uid],
            "expires_at": user_expires[uid].isoformat(),
        }
        for uid in user_points
    ]

    # 알림 발송 완료 마킹
    for b in batches:
        b.notified_30d = True
    db.commit()

    return results


# ----------------------------------------------------------
# 공개 서비스 — 관리자 환불
# ----------------------------------------------------------
def admin_refund_points(
    db: Session,
    admin_user_id: int,
    target_user_id: int,
    amount: int,
    reason: str,
) -> PointWallet:
    """
    관리자 환불. amount 만큼 지갑에 추가, type=refund 기록.
    """
    if amount <= 0:
        raise ValueError("환불 금액은 양수여야 합니다.")

    wallet = _get_or_create_wallet(db, target_user_id, lock=False)
    wallet.balance += amount

    _append_tx(
        db, target_user_id,
        tx_type="refund",
        amount=amount,
        balance_after=wallet.balance,
        related_type="admin",
        related_id=admin_user_id,
        memo=f"관리자 환불 ({reason})",
    )
    logger.info(
        "admin_refund: admin=%d → user=%d +%dP (사유: %s)",
        admin_user_id, target_user_id, amount, reason,
    )
    return wallet


# ----------------------------------------------------------
# 직렬화 헬퍼
# ----------------------------------------------------------
def serialize_wallet(wallet: PointWallet, summary: Optional[dict] = None, expiring_soon: int = 0) -> dict:
    return {
        "balance":         wallet.balance,
        "paid_balance":    int(getattr(wallet, "paid_balance", 0) or 0),
        "bonus_balance":   int(getattr(wallet, "bonus_balance", 0) or 0),
        "expiring_soon":   expiring_soon,
        "this_month":      summary or {"charged": 0, "used": 0, "expired": 0},
        "updated_at":      wallet.updated_at.isoformat() if wallet.updated_at else None,
    }


def serialize_transaction(tx: PointTransaction) -> dict:
    return {
        "id":                  tx.id,
        "type":                tx.type,
        "amount":              tx.amount,
        "balance_after":       tx.balance_after,
        "related_entity_type": tx.related_entity_type,
        "related_entity_id":   tx.related_entity_id,
        "memo":                tx.memo,
        "created_at":          tx.created_at.isoformat(),
    }
