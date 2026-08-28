# tests/test_jesa_sso_service.py
from __future__ import annotations

from unittest.mock import MagicMock

from app.services.jesa_sso_service import (
    create_jesa_sso_token,
    normalize_jesa_service_type,
)


def test_normalize_jesa_service_type():
    assert normalize_jesa_service_type("premium") == "premium"
    assert normalize_jesa_service_type("PREMIUM") == "premium"
    assert normalize_jesa_service_type("invalid", "general") == "general"


def test_create_jesa_sso_token_trial():
    user = MagicMock()
    user.id = 7
    user.login_id = "trialuser"
    user.name = "aes256gcm:v1:test"

    with __import__("unittest.mock").patch(
        "app.services.jesa_sso_service._safe_decrypt", return_value="체험"
    ):
        result = create_jesa_sso_token(user, "user", "general", trial=True)

    assert result["trial"] is True
    assert result["service_type"] == "general"
    assert isinstance(result["token"], str)
