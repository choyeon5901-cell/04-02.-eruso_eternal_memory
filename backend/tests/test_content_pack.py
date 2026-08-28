from app.services.content_pack import build_multimedia_memorial_pack


def test_build_multimedia_memorial_pack_creates_card_and_qr(tmp_path, monkeypatch):
    monkeypatch.delenv("OLLAMA_CONTENT_PACK_ENABLED", raising=False)

    result = build_multimedia_memorial_pack(
        room_title="임실호국원",
        memories="가족 여행 사진과 함께 나눈 따뜻한 식사 시간",
        mood="warm",
        share_url="http://localhost:3100/memorial/9",
        output_dir=str(tmp_path),
        public_url_prefix="uploads/restoration/room_9",
        photos=[],
        room_id=9,
    )

    assert result["status"] == "completed"
    assert result["package_type"] == "ai_multimedia_memorial_pack"
    assert len(result["poem_lines"]) == 3
    assert result["cardnews"]["image_url"].endswith("_card.png")
    assert result["share"]["qr_url"].endswith("_qr.png")
    assert result["playlist"]["tracks"]
    assert (tmp_path / result["cardnews"]["download_filename"]).exists()
    assert (tmp_path / result["share"]["qr_url"].split("/")[-1]).exists()
    assert (tmp_path / result["summary_url"].split("/")[-1]).exists()


def test_build_multimedia_memorial_pack_uses_fallback_share_url(tmp_path, monkeypatch):
    monkeypatch.setenv("FRONTEND_ORIGIN", "http://localhost:3100")

    result = build_multimedia_memorial_pack(
        room_title="고인",
        memories="",
        mood="calm",
        share_url="",
        output_dir=str(tmp_path),
        public_url_prefix="uploads/restoration/room_12",
        photos=[],
        room_id=12,
    )

    assert result["share"]["page_url"] == "http://localhost:3100/memorial/12"
    assert result["mood_label"] == "차분하게"
