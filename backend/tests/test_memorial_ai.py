from app.services.memorial_ai import (
    analyze_memorial_text,
    build_location_guidance,
    generate_memorial_content,
    search_memorial_places,
    suggest_related_keywords,
    transcribe_elder_voice,
)


def test_transcribe_elder_voice_normalizes_filler_words():
    result = transcribe_elder_voice("어... 아버지는 가족을 사랑하셨습니다.", "slow")

    assert "어..." not in result.normalized_text
    assert "가족" in result.normalized_text
    assert result.confidence >= 0.8


def test_analyze_memorial_text_extracts_emotion_keywords_and_places():
    result = analyze_memorial_text("집에서 함께한 따뜻한 웃음이 그립고 감사합니다.")

    assert result["emotion"] in {"감사", "그리움"}
    assert "집" in result["places"]
    assert "summary" in result


def test_build_location_guidance_returns_visit_steps():
    result = build_location_guidance("추모공원", "서울", "car")

    assert result["transport_mode"] == "자가용"
    assert result["map_query"] == "추모공원 서울"
    assert len(result["guidance_steps"]) == 3


def test_generate_memorial_content_returns_draft_and_assets():
    result = generate_memorial_content(
        room_title="김영수",
        memories="가족 여행과 따뜻한 식사",
        tone="warm",
        content_type="video",
    )

    assert result["content_type"] == "추모 영상 스크립트"
    assert "김영수" in result["draft"]
    assert "대표 사진" in result["recommended_assets"]
    assert len(result["cards"]) == 4
    assert result["headline"]


def test_suggest_related_keywords_uses_family_seed():
    result = suggest_related_keywords("아버지께 남기는 말", 8)

    assert len(result) == 8
    assert any(keyword in result for keyword in ["아버지", "가족", "감사합니다", "보고 싶습니다"])


def test_search_memorial_places_filters_hogukwon():
    result = search_memorial_places("호국원", "국가")

    assert result
    assert all("호국원" in item["name"] for item in result)
    assert all("image_search_url" in item for item in result)
