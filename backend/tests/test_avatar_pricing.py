from app.services.avatar_pricing import estimate_avatar_generation_pricing


def test_open_source_avatar_is_free_under_five_seconds(monkeypatch):
    monkeypatch.delenv("AVATAR_OPEN_SOURCE_FREE_SECONDS", raising=False)
    monkeypatch.delenv("AVATAR_API_REFERENCE_USD_PER_MINUTE", raising=False)

    estimate = estimate_avatar_generation_pricing("liveportrait", 4.9)

    assert estimate["category"] == "local_open_source_module"
    assert estimate["is_free"] is True
    assert estimate["billing_required"] is False
    assert estimate["estimated_cost_usd"] == 0


def test_open_source_avatar_uses_api_reference_rate_from_five_seconds(monkeypatch):
    monkeypatch.setenv("AVATAR_API_REFERENCE_USD_PER_MINUTE", "3.0")

    estimate = estimate_avatar_generation_pricing("musetalk", 5)

    assert estimate["is_free"] is False
    assert estimate["billing_required"] is True
    assert estimate["billable_seconds"] == 5
    assert estimate["estimated_cost_usd"] == 0.25


def test_heygen_avatar_is_always_paid(monkeypatch):
    monkeypatch.setenv("HEYGEN_AVATAR_ENGINE", "avatar_iv")
    monkeypatch.setenv("HEYGEN_AVATAR_TYPE", "photo_avatar")
    monkeypatch.setenv("HEYGEN_AVATAR_IV_PHOTO_USD_PER_MINUTE", "3.0")

    estimate = estimate_avatar_generation_pricing("heygen_avatar_iv", 10)

    assert estimate["category"] == "commercial_avatar_api"
    assert estimate["billing_required"] is True
    assert estimate["free_seconds"] == 0
    assert estimate["estimated_cost_usd"] == 0.5


def test_local_ffmpeg_preview_stays_free():
    estimate = estimate_avatar_generation_pricing("local_ffmpeg", 120)

    assert estimate["category"] == "local_mvp_fallback"
    assert estimate["billing_required"] is False
    assert estimate["estimated_cost_usd"] == 0
