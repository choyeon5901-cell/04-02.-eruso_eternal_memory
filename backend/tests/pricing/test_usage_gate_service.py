# =============================================================
# eruso eternal memory — usage_gate_service 단위 테스트
# backend/tests/pricing/test_usage_gate_service.py
# 2026-07-04
#
# 실행:
#   cd backend
#   python -m pytest tests/pricing/test_usage_gate_service.py -v
# =============================================================
from __future__ import annotations

import pytest
from unittest.mock import MagicMock, patch, call
from datetime import datetime, timezone


# ── fixtures ────────────────────────────────────────────────

@pytest.fixture(autouse=True)
def _active_subscription_ok(monkeypatch):
    """기본: 활성 구독 있음. 만료 시나리오는 개별 테스트에서 덮어씀."""
    active = MagicMock()
    active.plan_code = "SHARE"
    monkeypatch.setattr(
        "app.services.pricing.usage_gate_service.get_active_subscription",
        lambda db, user_id: active,
    )


def make_counter(
    memorial_id=1,
    photo_used=0,
    photo_free_limit=10,
    photo_point_extra=0,
    guestbook_used=0,
    guestbook_free_limit=5,
    guestbook_point_extra=0,
):
    """UsageCounter mock 객체."""
    c = MagicMock()
    c.memorial_id            = memorial_id
    c.photo_used             = photo_used
    c.photo_free_limit       = photo_free_limit
    c.photo_point_extra      = photo_point_extra
    c.guestbook_used         = guestbook_used
    c.guestbook_free_limit   = guestbook_free_limit
    c.guestbook_point_extra  = guestbook_point_extra
    c.updated_at             = datetime.now(timezone.utc)
    return c


def make_db(
    plan_code="FREE",
    counter=None,
    active_memorials=0,
    wallet_balance=0,
):
    """DB Session mock — check_and_consume 테스트용."""
    db = MagicMock()

    # execute (SELECT FOR UPDATE 결과)
    lock_row = MagicMock()
    lock_row.cnt = active_memorials
    db.execute.return_value.fetchone.return_value = lock_row

    # query(UsageCounter) → counter
    if counter is None:
        counter = make_counter()
    db.query.return_value.filter.return_value.one.return_value = counter
    db.query.return_value.filter.return_value.first.return_value = counter

    # PointWallet
    wallet = MagicMock()
    wallet.balance = wallet_balance
    db.query.return_value.filter.return_value.first.return_value = wallet

    return db, counter


# ── 사진 업로드 게이트 테스트 ────────────────────────────────

class TestPhotoUploadGate:

    def test_within_limit_increments_counter(self):
        """한도 이내: 카운터 증가 + charged=False."""
        from app.services.pricing.usage_gate_service import check_and_consume

        counter = make_counter(photo_used=3, photo_free_limit=10)
        db = MagicMock()

        # UsageCounter query
        db.query.return_value.filter.return_value.one.return_value = counter
        db.execute.return_value.fetchone.return_value = MagicMock(cnt=0)

        with (
            patch("app.services.pricing.usage_gate_service.get_effective_plan_code", return_value="SHARE"),
            patch("app.services.pricing.usage_gate_service.get_plan_features") as mock_feat,
            patch("app.services.pricing.usage_gate_service._get_or_create_counter", return_value=counter),
            patch("app.services.pricing.usage_gate_service._count_active_memorials", return_value=0),
        ):
            features = MagicMock()
            features.photos = 100
            features.guestbook = 10000
            features.memorial_rooms = 10
            mock_feat.return_value = features

            result = check_and_consume(
                db, user_id=1, memorial_id=1,
                action="PHOTO_UPLOAD", confirm=False,
            )

        assert result["ok"] is True
        assert result["charged"] is False
        assert counter.photo_used == 4

    def test_over_limit_no_confirm_raises_402(self):
        """한도 초과 + confirm=False → PointConfirmRequired."""
        from app.services.pricing.usage_gate_service import (
            check_and_consume, PointConfirmRequired,
        )

        counter = make_counter(photo_used=10, photo_free_limit=10, photo_point_extra=0)

        with (
            patch("app.services.pricing.usage_gate_service.get_effective_plan_code", return_value="SHARE"),
            patch("app.services.pricing.usage_gate_service.get_plan_features") as mock_feat,
            patch("app.services.pricing.usage_gate_service._get_or_create_counter", return_value=counter),
            patch("app.services.pricing.usage_gate_service._get_wallet_balance", return_value=500),
        ):
            features = MagicMock()
            features.photos = 10
            mock_feat.return_value = features

            with pytest.raises(PointConfirmRequired) as exc_info:
                check_and_consume(
                    MagicMock(), user_id=1, memorial_id=1,
                    action="PHOTO_UPLOAD", confirm=False,
                )

        exc = exc_info.value
        assert exc.cost == 50
        assert exc.balance == 500

    def test_over_limit_with_confirm_debits_points(self):
        """한도 초과 + confirm=True → debit_points 호출."""
        from app.services.pricing.usage_gate_service import check_and_consume

        counter = make_counter(photo_used=10, photo_free_limit=10, photo_point_extra=0)
        db = MagicMock()

        with (
            patch("app.services.pricing.usage_gate_service.get_effective_plan_code", return_value="SHARE"),
            patch("app.services.pricing.usage_gate_service.get_plan_features") as mock_feat,
            patch("app.services.pricing.usage_gate_service._get_or_create_counter", return_value=counter),
            patch("app.services.pricing.usage_gate_service.debit_points") as mock_debit,
        ):
            features = MagicMock()
            features.photos = 10
            mock_feat.return_value = features

            result = check_and_consume(
                db, user_id=1, memorial_id=1,
                action="PHOTO_UPLOAD", confirm=True,
            )

        assert result["ok"] is True
        assert result["charged"] is True
        assert result["cost"] == 50
        mock_debit.assert_called_once()
        # point_extra 증가
        assert counter.photo_point_extra == 1
        # used 증가
        assert counter.photo_used == 11

    def test_over_limit_confirm_insufficient_points_raises_422(self):
        """한도 초과 + confirm=True + 잔액 부족 → PointsInsufficientError."""
        from app.services.pricing.usage_gate_service import check_and_consume
        from app.services.pricing.points_service import PointsInsufficientError

        counter = make_counter(photo_used=10, photo_free_limit=10, photo_point_extra=0)

        with (
            patch("app.services.pricing.usage_gate_service.get_effective_plan_code", return_value="FREE"),
            patch("app.services.pricing.usage_gate_service.get_plan_features") as mock_feat,
            patch("app.services.pricing.usage_gate_service._get_or_create_counter", return_value=counter),
            patch("app.services.pricing.usage_gate_service.debit_points",
                  side_effect=PointsInsufficientError(balance=10, required=50)),
        ):
            features = MagicMock()
            features.photos = 10
            mock_feat.return_value = features

            with pytest.raises(PointsInsufficientError):
                check_and_consume(
                    MagicMock(), user_id=1, memorial_id=1,
                    action="PHOTO_UPLOAD", confirm=True,
                )

    def test_point_extra_slots_count_towards_limit(self):
        """포인트로 추가한 슬롯(point_extra=5)은 effective_limit에 합산."""
        from app.services.pricing.usage_gate_service import check_and_consume

        # used=14, free=10, extra=5 → effective=15 → 14 < 15 → 무료 소비
        counter = make_counter(photo_used=14, photo_free_limit=10, photo_point_extra=5)

        with (
            patch("app.services.pricing.usage_gate_service.get_effective_plan_code", return_value="SHARE"),
            patch("app.services.pricing.usage_gate_service.get_plan_features") as mock_feat,
            patch("app.services.pricing.usage_gate_service._get_or_create_counter", return_value=counter),
        ):
            features = MagicMock()
            features.photos = 10
            mock_feat.return_value = features

            result = check_and_consume(
                MagicMock(), user_id=1, memorial_id=1,
                action="PHOTO_UPLOAD", confirm=False,
            )

        assert result["ok"] is True
        assert result["charged"] is False
        assert counter.photo_used == 15


# ── 방명록 게이트 테스트 ─────────────────────────────────────

class TestGuestbookGate:

    def test_within_limit(self):
        """방명록 한도 이내."""
        from app.services.pricing.usage_gate_service import check_and_consume

        counter = make_counter(guestbook_used=3, guestbook_free_limit=10)

        with (
            patch("app.services.pricing.usage_gate_service.get_effective_plan_code", return_value="FREE"),
            patch("app.services.pricing.usage_gate_service.get_plan_features") as mock_feat,
            patch("app.services.pricing.usage_gate_service._get_or_create_counter", return_value=counter),
        ):
            features = MagicMock()
            features.guestbook = 10
            mock_feat.return_value = features

            result = check_and_consume(
                MagicMock(), user_id=1, memorial_id=1,
                action="GUESTBOOK_POST", confirm=False,
            )

        assert result["ok"] is True
        assert counter.guestbook_used == 4

    def test_share_user_at_10001_triggers_402(self):
        """SHARE 사용자 방명록 10,001번째 → 402."""
        from app.services.pricing.usage_gate_service import (
            check_and_consume, PointConfirmRequired,
        )

        counter = make_counter(
            guestbook_used=10000, guestbook_free_limit=10000, guestbook_point_extra=0,
        )

        with (
            patch("app.services.pricing.usage_gate_service.get_effective_plan_code", return_value="SHARE"),
            patch("app.services.pricing.usage_gate_service.get_plan_features") as mock_feat,
            patch("app.services.pricing.usage_gate_service._get_or_create_counter", return_value=counter),
            patch("app.services.pricing.usage_gate_service._get_wallet_balance", return_value=1000),
        ):
            features = MagicMock()
            features.guestbook = 10000
            mock_feat.return_value = features

            with pytest.raises(PointConfirmRequired) as exc_info:
                check_and_consume(
                    MagicMock(), user_id=2, memorial_id=1,
                    action="GUESTBOOK_POST", confirm=False,
                )

        exc = exc_info.value
        assert exc.cost == 10
        assert exc.balance == 1000


# ── 추모관 생성 게이트 테스트 ────────────────────────────────

class TestMemorialCreateGate:

    def test_within_limit_free(self):
        """FREE 사용자 추모관 0개 → 생성 허용."""
        from app.services.pricing.usage_gate_service import check_and_consume

        with (
            patch("app.services.pricing.usage_gate_service.get_effective_plan_code", return_value="FREE"),
            patch("app.services.pricing.usage_gate_service.get_plan_features") as mock_feat,
            patch("app.services.pricing.usage_gate_service._count_active_memorials", return_value=0),
        ):
            features = MagicMock()
            features.memorial_rooms = 1
            mock_feat.return_value = features

            result = check_and_consume(
                MagicMock(), user_id=1, memorial_id=None,
                action="MEMORIAL_CREATE", confirm=False,
            )

        assert result["ok"] is True
        assert result["charged"] is False

    def test_over_limit_raises_403(self):
        """FREE 사용자 추모관 1개 이미 있음 → UsageLimitError."""
        from app.services.pricing.usage_gate_service import (
            check_and_consume, UsageLimitError,
        )

        with (
            patch("app.services.pricing.usage_gate_service.get_effective_plan_code", return_value="FREE"),
            patch("app.services.pricing.usage_gate_service.get_plan_features") as mock_feat,
            patch("app.services.pricing.usage_gate_service._count_active_memorials", return_value=1),
        ):
            features = MagicMock()
            features.memorial_rooms = 1
            mock_feat.return_value = features

            with pytest.raises(UsageLimitError) as exc_info:
                check_and_consume(
                    MagicMock(), user_id=1, memorial_id=None,
                    action="MEMORIAL_CREATE", confirm=False,
                )

        exc = exc_info.value
        assert exc.limit == 1
        assert exc.current == 1

    def test_eternal_unlimited_memorial_create(self):
        """ETERNAL 사용자 추모관 수 무제한 → 허용."""
        from app.constants.pricing import PLAN_UNLIMITED
        from app.services.pricing.usage_gate_service import check_and_consume

        with (
            patch("app.services.pricing.usage_gate_service.get_effective_plan_code", return_value="ETERNAL"),
            patch("app.services.pricing.usage_gate_service.get_plan_features") as mock_feat,
            patch("app.services.pricing.usage_gate_service._count_active_memorials", return_value=500),
        ):
            features = MagicMock()
            features.memorial_rooms = PLAN_UNLIMITED
            mock_feat.return_value = features

            result = check_and_consume(
                MagicMock(), user_id=99, memorial_id=None,
                action="MEMORIAL_CREATE", confirm=False,
            )

        assert result["ok"] is True


# ── HTTP 변환 헬퍼 테스트 ─────────────────────────────────────

class TestGateErrorToHttp:

    def test_point_confirm_required_returns_402(self):
        from app.services.pricing.usage_gate_service import (
            PointConfirmRequired, gate_error_to_http,
        )
        exc = PointConfirmRequired(
            action="PHOTO_UPLOAD", cost=50, balance=10, memo="테스트",
        )
        http_exc = gate_error_to_http(exc)
        assert http_exc.status_code == 402
        assert http_exc.detail["code"] == "POINT_CONFIRM_REQUIRED"
        assert http_exc.detail["cost"] == 50

    def test_usage_limit_error_returns_403(self):
        from app.services.pricing.usage_gate_service import (
            UsageLimitError, gate_error_to_http,
        )
        exc = UsageLimitError(
            action="MEMORIAL_CREATE", limit=1, current=1, plan_code="FREE",
        )
        http_exc = gate_error_to_http(exc)
        assert http_exc.status_code == 403
        assert http_exc.detail["code"] == "USAGE_LIMIT_EXCEEDED"

    def test_points_insufficient_returns_422(self):
        from app.services.pricing.usage_gate_service import gate_error_to_http
        from app.services.pricing.points_service import PointsInsufficientError
        exc = PointsInsufficientError(balance=10, required=50)
        http_exc = gate_error_to_http(exc)
        assert http_exc.status_code == 422
        assert http_exc.detail["code"] == "POINTS_INSUFFICIENT"


# ── 동시성 시나리오 (설명 문서 테스트) ───────────────────────

class TestConcurrency:

    def test_sequential_requests_after_limit_filled(self):
        """
        순차 요청 시 마지막 슬롯 소진 후 다음 요청은 402.

        실제 DB 동시성은 SELECT FOR UPDATE(InnoDB)로 보장됨.
        mock 환경에서는 같은 counter 객체 공유 → 순차 증가 시뮬레이션.
        """
        from app.services.pricing.usage_gate_service import (
            check_and_consume, PointConfirmRequired,
        )

        # shared counter: used=9 → 첫 번째 요청이 10으로 만들면 두 번째는 402
        counter = make_counter(photo_used=9, photo_free_limit=10)
        results = []

        features = MagicMock()
        features.photos = 10

        for _ in range(3):
            with (
                patch("app.services.pricing.usage_gate_service.get_effective_plan_code", return_value="SHARE"),
                patch("app.services.pricing.usage_gate_service.get_plan_features", return_value=features),
                patch("app.services.pricing.usage_gate_service._get_or_create_counter", return_value=counter),
                patch("app.services.pricing.usage_gate_service._get_wallet_balance", return_value=500),
            ):
                try:
                    result = check_and_consume(
                        MagicMock(), user_id=1, memorial_id=1,
                        action="PHOTO_UPLOAD", confirm=False,
                    )
                    results.append(("ok", result))
                    # check_and_consume 내부에서 counter.photo_used += 1 실행됨
                except PointConfirmRequired as e:
                    results.append(("402", e))

        # 첫 번째만 성공 (used=9 < 10), 두 번째부터는 402 (used=10 >= 10)
        assert results[0][0] == "ok"
        assert results[1][0] == "402"
        assert results[2][0] == "402"
        assert counter.photo_used == 10  # 첫 번째 요청에서만 증가


class TestSubscriptionExpiredGate:
    def test_expired_blocks_photo_upload(self, monkeypatch):
        from app.services.pricing.usage_gate_service import (
            check_and_consume,
            SubscriptionExpiredError,
            gate_error_to_http,
        )

        monkeypatch.setattr(
            "app.services.pricing.usage_gate_service.get_active_subscription",
            lambda db, user_id: None,
        )
        latest = MagicMock()
        latest.plan_code = "FREE"
        monkeypatch.setattr(
            "app.services.pricing.usage_gate_service.get_latest_subscription",
            lambda db, user_id: latest,
        )

        with pytest.raises(SubscriptionExpiredError) as exc_info:
            check_and_consume(
                MagicMock(), user_id=1, memorial_id=1,
                action="PHOTO_UPLOAD", confirm=False,
            )

        http = gate_error_to_http(exc_info.value)
        assert http.status_code == 403
        assert http.detail["code"] == "SUBSCRIPTION_EXPIRED"
        assert http.detail["upgrade_required"] is True
