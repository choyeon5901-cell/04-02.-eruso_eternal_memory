# =============================================================
# eruso eternal memory — 구독 서비스 단위 테스트
# tests/pricing/test_subscription_service.py
# =============================================================
"""
실행:
    cd backend
    python -m pytest tests/pricing/test_subscription_service.py -v
"""
from __future__ import annotations

import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch, PropertyMock

import pytest

# DB 없이 순수 로직만 테스트 — 임포트 전 환경변수 설정
os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")

from app.services.pricing.subscription_service import (
    _expires_at_for,
    _remaining_days,
    _prorate_refund_points,
    _prorate_charge_points,
    _sub_is_writable,
    FREE_EXPIRES,
)
from dataclasses import dataclass


# ----------------------------------------------------------
# 헬퍼 — 모조 구독 (SQLAlchemy ORM 대신 dataclass 사용)
# ----------------------------------------------------------
@dataclass
class _FakeSub:
    """DB 없이 순수 로직 테스트용 구독 객체."""
    plan_code:  str
    started_at: datetime
    expires_at: datetime
    auto_renew: bool = True
    source:     str  = "paid"
    status:     str  = "active"
    id:         int  = 1
    user_id:    int  = 99


def _make_sub(
    plan_code: str,
    started_days_ago: int = 0,
    remaining_days: int = 180,
    status: str = "active",
) -> _FakeSub:
    now = datetime.now(timezone.utc)
    return _FakeSub(
        plan_code=plan_code,
        started_at=now - timedelta(days=started_days_ago),
        expires_at=now + timedelta(days=remaining_days),
        status=status,
    )


# ----------------------------------------------------------
# 1. 만료일 계산기
# ----------------------------------------------------------
class TestExpiresAtFor:
    def test_free_adds_90_days(self):
        base = datetime(2026, 1, 1, tzinfo=timezone.utc)
        result = _expires_at_for("FREE", started_at=base)
        assert result == base + timedelta(days=90)

    def test_preserve_adds_365_days(self):
        base = datetime(2026, 1, 1, tzinfo=timezone.utc)
        result = _expires_at_for("PRESERVE", started_at=base)
        assert result == base + timedelta(days=365)

    def test_share_adds_365_days(self):
        base = datetime(2026, 6, 1, tzinfo=timezone.utc)
        result = _expires_at_for("SHARE", started_at=base)
        assert result == base + timedelta(days=365)

    def test_eternal_adds_3_years(self):
        base = datetime(2026, 1, 1, tzinfo=timezone.utc)
        result = _expires_at_for("ETERNAL", started_at=base)
        assert result == base + timedelta(days=365 * 3)

    def test_unknown_plan_raises(self):
        with pytest.raises(ValueError, match="알 수 없는 플랜"):
            _expires_at_for("ULTRA")


# ----------------------------------------------------------
# 2. 남은 일수 계산기
# ----------------------------------------------------------
class TestRemainingDays:
    def test_180_remaining(self):
        sub = _make_sub("PRESERVE", remaining_days=180)
        r = _remaining_days(sub)
        # timedelta 기반이라 ±1 허용
        assert 179 <= r <= 180

    def test_already_expired_returns_0(self):
        sub = _make_sub("SHARE", remaining_days=-5)
        assert _remaining_days(sub) == 0

    def test_eternal_plan_remaining(self):
        sub = _make_sub("ETERNAL", remaining_days=1095)
        r = _remaining_days(sub)
        assert 1094 <= r <= 1095


# ----------------------------------------------------------
# 3. 일할 정산 환급 계산기 (하위 플랜 변경)
# ----------------------------------------------------------
class TestProrateRefund:
    def test_preserve_180_days_remaining(self):
        # PRESERVE: 9,900원/365일 = 27.12원/일 × 180일 ≈ 4,882P
        sub = _make_sub("PRESERVE", remaining_days=180)
        refund = _prorate_refund_points(sub)
        expected = int(9_900 / 365 * 180)
        assert refund == expected
        assert 4_800 <= refund <= 4_900

    def test_share_365_days_remaining(self):
        # SHARE 신규 → 전액 환급(≈29,900)
        sub = _make_sub("SHARE", remaining_days=365)
        refund = _prorate_refund_points(sub)
        assert 29_000 <= refund <= 29_900

    def test_free_plan_no_refund(self):
        sub = _make_sub("FREE", remaining_days=180)
        sub.expires_at = FREE_EXPIRES
        assert _prorate_refund_points(sub) == 0

    def test_eternal_plan_prorates_3_years(self):
        # ETERNAL 99,000원 / 1095일 × 365일 ≈ 33,000P
        sub = _make_sub("ETERNAL", remaining_days=365)
        refund = _prorate_refund_points(sub)
        expected = int(99_000 / (365 * 3) * 365)
        assert refund == expected
        assert 32_000 <= refund <= 34_000

    def test_zero_remaining_no_refund(self):
        sub = _make_sub("PRESERVE", remaining_days=0)
        assert _prorate_refund_points(sub) == 0


# ----------------------------------------------------------
# 4. 일할 정산 추가 청구 계산기 (상위 플랜 변경)
# ----------------------------------------------------------
class TestProrateCharge:
    def test_preserve_to_share_180_days(self):
        # PRESERVE→SHARE 추가분: (29900/365 - 9900/365) × 180 ≈ 9863P
        sub = _make_sub("PRESERVE", remaining_days=180)
        charge = _prorate_charge_points(sub, "SHARE")
        expected = int((29_900 / 365 - 9_900 / 365) * 180)
        assert charge == expected
        assert 9_800 <= charge <= 10_000

    def test_share_to_preserve_returns_0(self):
        # 하위 변경 → 추가 청구 없음
        sub = _make_sub("SHARE", remaining_days=180)
        assert _prorate_charge_points(sub, "PRESERVE") == 0

    def test_free_to_preserve_0_base(self):
        sub = _make_sub("FREE", remaining_days=100)
        sub.expires_at = FREE_EXPIRES
        # FREE period_days=90 → 0 반환
        assert _prorate_charge_points(sub, "PRESERVE") == 0

    def test_share_to_eternal_charges(self):
        sub = _make_sub("SHARE", remaining_days=180)
        charge = _prorate_charge_points(sub, "ETERNAL")
        expected = int((99_000 / (365 * 3) - 29_900 / 365) * 180)
        assert charge == max(expected, 0)
        assert charge > 0


# ----------------------------------------------------------
# 5. 요금제 정책 수치 검증 (정책 문서 vs 상수 일치)
# ----------------------------------------------------------
class TestPlanConstants:
    def test_free_price_is_zero(self):
        from app.constants.pricing import PLANS
        assert PLANS["FREE"].price_krw == 0

    def test_preserve_9900(self):
        from app.constants.pricing import PLANS
        assert PLANS["PRESERVE"].price_krw == 9_900

    def test_share_29900_popular(self):
        from app.constants.pricing import PLANS
        assert PLANS["SHARE"].price_krw == 29_900
        assert PLANS["SHARE"].popular is True

    def test_eternal_99000_three_years(self):
        from app.constants.pricing import PLANS, ETERNAL_PERIOD_DAYS, is_paid_plan
        assert PLANS["ETERNAL"].price_krw == 99_000
        assert PLANS["ETERNAL"].period_days == ETERNAL_PERIOD_DAYS == 365 * 3
        assert is_paid_plan("ETERNAL") is True
        assert is_paid_plan("FREE") is False


class TestSubscriptionWritable:
    def test_active_sub_is_writable(self):
        now = datetime.now(timezone.utc)
        sub = _FakeSub(
            plan_code="FREE",
            started_at=now - timedelta(days=10),
            expires_at=now + timedelta(days=80),
            status="active",
        )
        assert _sub_is_writable(sub, now) is True

    def test_expired_sub_not_writable(self):
        now = datetime.now(timezone.utc)
        sub = _FakeSub(
            plan_code="FREE",
            started_at=now - timedelta(days=100),
            expires_at=now - timedelta(days=1),
            status="active",
        )
        assert _sub_is_writable(sub, now) is False

    def test_point_products_8_items(self):
        from app.constants.pricing import POINT_PRODUCTS
        assert len(POINT_PRODUCTS) == 8

    def test_photo_products_prices(self):
        from app.constants.pricing import POINT_PRODUCTS
        assert POINT_PRODUCTS["PHOTO_1"].price_krw   == 50
        assert POINT_PRODUCTS["PHOTO_10"].price_krw  == 500
        assert POINT_PRODUCTS["PHOTO_50"].price_krw  == 2_500
        assert POINT_PRODUCTS["PHOTO_100"].price_krw == 5_000

    def test_guest_products_prices(self):
        from app.constants.pricing import POINT_PRODUCTS
        assert POINT_PRODUCTS["GUEST_10"].price_krw    == 100
        assert POINT_PRODUCTS["GUEST_100"].price_krw   == 1_000
        assert POINT_PRODUCTS["GUEST_1000"].price_krw  == 2_000
        assert POINT_PRODUCTS["GUEST_10000"].price_krw == 5_000
