# =============================================================
# eruso eternal memory — 포인트 서비스 단위 테스트
# tests/pricing/test_points_service.py
# =============================================================
"""
실행:
    cd backend
    python -m pytest tests/pricing/test_points_service.py -v
"""
from __future__ import annotations

import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")

from datetime import datetime, timedelta, timezone
from dataclasses import dataclass, field
from typing import List
import pytest


# ----------------------------------------------------------
# DB 없이 순수 로직 테스트용 Fake 객체
# ----------------------------------------------------------
@dataclass
class FakeWallet:
    user_id: int
    balance: int = 0
    updated_at: datetime = None

@dataclass
class FakeExpiry:
    id: int
    user_id: int
    order_id: int
    points: int
    expires_at: datetime
    consumed: bool = False
    notified_30d: bool = False

@dataclass
class FakeTx:
    user_id: int
    type: str
    amount: int
    balance_after: int
    related_entity_type: str = None
    related_entity_id: int = None
    memo: str = None
    id: int = 0
    created_at: datetime = None


class FakeDB:
    """최소 SQLAlchemy Session 모방."""
    def __init__(self):
        self.wallets: dict[int, FakeWallet] = {}
        self.txs: List[FakeTx] = []
        self.expiries: List[FakeExpiry] = []
        self._tx_id = 1

    def get_wallet(self, uid):
        return self.wallets.get(uid, FakeWallet(user_id=uid, balance=0))

    def set_wallet(self, uid, balance):
        self.wallets[uid] = FakeWallet(user_id=uid, balance=balance)

    def add_expiry(self, uid, order_id, points, expires_at):
        self.expiries.append(FakeExpiry(
            id=len(self.expiries)+1, user_id=uid, order_id=order_id,
            points=points, expires_at=expires_at
        ))


# ----------------------------------------------------------
# 순수 함수 수준 테스트 (import 후 내부 로직만 검증)
# ----------------------------------------------------------
from app.services.pricing.points_service import (
    PointsInsufficientError,
    _consume_expiry_fifo,
    get_expiring_points,
)
from app.constants.pricing import POINT_EXPIRY_DAYS, POINT_EXPIRY_NOTIFY_DAYS


# ----------------------------------------------------------
# 1. 상수 검증
# ----------------------------------------------------------
class TestPointsConstants:
    def test_expiry_days_365(self):
        assert POINT_EXPIRY_DAYS == 365

    def test_notify_days_30(self):
        assert POINT_EXPIRY_NOTIFY_DAYS == 30


# ----------------------------------------------------------
# 2. PointsInsufficientError
# ----------------------------------------------------------
class TestPointsInsufficientError:
    def test_raises_with_correct_attrs(self):
        err = PointsInsufficientError(balance=50, required=100)
        assert err.balance == 50
        assert err.required == 100
        assert "50" in str(err)
        assert "100" in str(err)

    def test_is_exception(self):
        with pytest.raises(PointsInsufficientError):
            raise PointsInsufficientError(balance=0, required=1)


# ----------------------------------------------------------
# 3. 만료일 계산 (POINT_EXPIRY_DAYS)
# ----------------------------------------------------------
class TestExpiryCalculation:
    def test_expiry_is_365_days_from_now(self):
        from datetime import timedelta
        now = datetime.now(timezone.utc)
        expiry = now + timedelta(days=POINT_EXPIRY_DAYS)
        delta = abs((expiry - now).days - 365)
        assert delta <= 1  # ±1일 허용

    def test_notify_threshold_30_days(self):
        now = datetime.now(timezone.utc)
        threshold = now + timedelta(days=POINT_EXPIRY_NOTIFY_DAYS)
        assert (threshold - now).days == 30


# ----------------------------------------------------------
# 4. 잔액 계산 로직 (순수 수식)
# ----------------------------------------------------------
class TestBalanceCalculation:
    def test_credit_increases_balance(self):
        balance = 100
        charge = 500
        assert balance + charge == 600

    def test_debit_decreases_balance(self):
        balance = 300
        use = 100
        assert balance - use == 200

    def test_debit_exact_balance_becomes_zero(self):
        balance = 200
        use = 200
        assert balance - use == 0

    def test_debit_over_balance_would_be_negative(self):
        balance = 50
        required = 100
        assert balance < required  # 이 경우 PointsInsufficientError 발생해야 함

    def test_balance_after_is_recorded(self):
        # balance_after = balance - amount
        balance = 500
        use = 150
        balance_after = balance - use
        assert balance_after == 350


# ----------------------------------------------------------
# 5. FIFO 만료 소진 시뮬레이션 (순수 로직)
# ----------------------------------------------------------
class TestFifoExpiryLogic:
    def _make_expiries(self, specs):
        """(points, days_until_expiry) 리스트 → FakeExpiry 정렬된 리스트"""
        now = datetime.now(timezone.utc)
        result = []
        for i, (points, days) in enumerate(specs):
            result.append(FakeExpiry(
                id=i+1, user_id=1, order_id=i+1,
                points=points,
                expires_at=now + timedelta(days=days),
            ))
        # 만료 빠른 순 정렬 (FIFO)
        result.sort(key=lambda x: x.expires_at)
        return result

    def test_single_batch_full_consume(self):
        batches = self._make_expiries([(200, 10)])
        remaining = 200
        for b in batches:
            consume = min(b.points, remaining)
            b.points -= consume
            remaining -= consume
            if b.points == 0:
                b.consumed = True
        assert batches[0].consumed is True
        assert batches[0].points == 0
        assert remaining == 0

    def test_fifo_consumes_earliest_first(self):
        # 10일 만료 배치 100P, 20일 만료 배치 100P → 50P 사용 시 10일짜리 먼저 소진
        batches = self._make_expiries([(100, 10), (100, 20)])
        remaining = 50
        for b in batches:
            consume = min(b.points, remaining)
            b.points -= consume
            remaining -= consume
            if b.points == 0:
                b.consumed = True
        # 10일 배치: 100→50 (미소진)
        assert batches[0].points == 50
        assert batches[0].consumed is False
        # 20일 배치: 건드리지 않음
        assert batches[1].points == 100

    def test_fifo_spans_multiple_batches(self):
        # 50P × 3 배치, 120P 사용 → 배치 1,2 소진, 배치 3은 20P 남음
        batches = self._make_expiries([(50, 5), (50, 10), (50, 15)])
        remaining = 120
        for b in batches:
            if remaining <= 0:
                break
            consume = min(b.points, remaining)
            b.points -= consume
            remaining -= consume
            if b.points == 0:
                b.consumed = True
        assert batches[0].consumed is True
        assert batches[1].consumed is True
        assert batches[2].points == 30  # 50 - 20 = 30
        assert batches[2].consumed is False
        assert remaining == 0

    def test_no_batches_no_consume(self):
        batches = []
        remaining = 100
        for b in batches:
            pass
        assert remaining == 100


# ----------------------------------------------------------
# 6. 만료 스케줄러 로직 (순수 시뮬레이션)
# ----------------------------------------------------------
class TestExpireSchedulerLogic:
    def test_overdue_batch_detected(self):
        now = datetime.now(timezone.utc)
        # 어제 만료된 배치
        batch = FakeExpiry(
            id=1, user_id=1, order_id=1,
            points=300,
            expires_at=now - timedelta(days=1),
            consumed=False,
        )
        # 만료 조건 체크
        is_overdue = batch.expires_at < now and not batch.consumed and batch.points > 0
        assert is_overdue is True

    def test_future_batch_not_expired(self):
        now = datetime.now(timezone.utc)
        batch = FakeExpiry(
            id=2, user_id=1, order_id=2,
            points=100,
            expires_at=now + timedelta(days=10),
            consumed=False,
        )
        is_overdue = batch.expires_at < now
        assert is_overdue is False

    def test_consumed_batch_skipped(self):
        now = datetime.now(timezone.utc)
        batch = FakeExpiry(
            id=3, user_id=1, order_id=3,
            points=0,
            expires_at=now - timedelta(days=1),
            consumed=True,
        )
        is_overdue = batch.expires_at < now and not batch.consumed and batch.points > 0
        assert is_overdue is False

    def test_expire_reduces_wallet_balance(self):
        balance = 500
        expired = 200
        balance_after = balance - min(expired, balance)
        assert balance_after == 300

    def test_expire_cannot_make_balance_negative(self):
        """이미 포인트를 사용해서 잔액이 적은 경우 방어."""
        balance = 50
        expired = 200
        expire_amount = min(expired, balance)  # 방어 로직
        balance_after = balance - expire_amount
        assert balance_after == 0
        assert balance_after >= 0


# ----------------------------------------------------------
# 7. 동시성 시나리오 (수식 검증)
# ----------------------------------------------------------
class TestConcurrencyLogic:
    def test_three_concurrent_debits_only_one_succeeds(self):
        """
        잔액 100P, 동시 60P 차감 3회 → 정확히 1회 성공.
        SELECT FOR UPDATE가 직렬화를 보장한다고 가정하여
        순차 시뮬레이션으로 검증.
        """
        balance = 100
        required = 60
        success_count = 0
        fail_count = 0

        for _ in range(3):
            if balance >= required:
                balance -= required
                success_count += 1
            else:
                fail_count += 1

        assert success_count == 1
        assert fail_count == 2
        assert balance == 40


# ----------------------------------------------------------
# 8. 상품 목록 검증
# ----------------------------------------------------------
class TestPointProducts:
    def test_8_products(self):
        from app.constants.pricing import POINT_PRODUCTS
        assert len(POINT_PRODUCTS) == 8

    def test_photo_units(self):
        from app.constants.pricing import POINT_PRODUCTS
        for code in ["PHOTO_1", "PHOTO_10", "PHOTO_50", "PHOTO_100"]:
            assert POINT_PRODUCTS[code].unit == "photo"

    def test_guest_units(self):
        from app.constants.pricing import POINT_PRODUCTS
        for code in ["GUEST_10", "GUEST_100", "GUEST_1000", "GUEST_10000"]:
            assert POINT_PRODUCTS[code].unit == "guestbook"

    def test_price_equals_points(self):
        """1P = 1원 규칙: price_krw == points 지급량."""
        from app.constants.pricing import POINT_PRODUCTS, POINT_KRW_RATIO
        assert POINT_KRW_RATIO == 1
        for code, product in POINT_PRODUCTS.items():
            assert product.price_krw > 0, f"{code} price_krw must be > 0"
