# tests/pricing/test_subscription_notify_service.py
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

from app.services.pricing.subscription_notify_service import (
    should_notify_subscription,
    process_subscription_expiry_notifications,
)


def _make_sub(
    plan_code: str = "PRESERVE",
    remaining_days: int = 20,
    last_notified_days_ago: int | None = None,
    status: str = "active",
):
    now = datetime.now(timezone.utc)
    sub = MagicMock()
    sub.status = status
    sub.plan_code = plan_code
    sub.expires_at = now + timedelta(days=remaining_days)
    if last_notified_days_ago is None:
        sub.last_expiry_notified_at = None
    else:
        sub.last_expiry_notified_at = now - timedelta(days=last_notified_days_ago)
    sub.expiry_notify_count = 0
    sub.id = 1
    sub.user_id = 42
    return sub


class TestShouldNotifySubscription:
    def test_paid_plan_within_30_days(self):
        sub = _make_sub(remaining_days=25)
        assert should_notify_subscription(sub) is True

    def test_paid_plan_outside_30_days(self):
        sub = _make_sub(remaining_days=45)
        assert should_notify_subscription(sub) is False

    def test_free_plan_never(self):
        sub = _make_sub(plan_code="FREE", remaining_days=10)
        assert should_notify_subscription(sub) is False

    def test_weekly_interval_blocks_repeat(self):
        sub = _make_sub(remaining_days=20, last_notified_days_ago=3)
        assert should_notify_subscription(sub) is False

    def test_weekly_interval_allows_after_7_days(self):
        sub = _make_sub(remaining_days=20, last_notified_days_ago=8)
        assert should_notify_subscription(sub) is True

    def test_eternal_3year_same_policy(self):
        sub = _make_sub(plan_code="ETERNAL", remaining_days=15)
        assert should_notify_subscription(sub) is True

    def test_expired_not_notified(self):
        sub = _make_sub(remaining_days=0)
        assert should_notify_subscription(sub) is False


class TestProcessNotifications:
    @patch("app.services.pricing.subscription_notify_service.notify_subscription_expiry", return_value=True)
    @patch("app.services.pricing.subscription_notify_service.get_subscription_expiry_notify_targets")
    def test_dry_run_no_commit(self, mock_targets, mock_notify):
        mock_targets.return_value = [{
            "subscription_id": 1,
            "user_id": 42,
            "plan_code": "PRESERVE",
            "plan_name": "기억의 보존",
            "expires_at": "2027-01-01T00:00:00+00:00",
            "remaining_days": 20,
            "email": "test@example.com",
            "name": "테스트",
            "notify_count": 0,
        }]
        db = MagicMock()
        result = process_subscription_expiry_notifications(db, dry_run=True)
        assert result["dry_run"] is True
        assert result["target_count"] == 1
        mock_notify.assert_not_called()
        db.commit.assert_not_called()
