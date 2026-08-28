"""P1: 화자 프로필 분기 + 추모 도메인 사전 스모크 테스트 (외부 STT 불필요)."""
from app.services.speaker_profile import (
    build_correction_table,
    build_stt_prompt,
    detect_speaker_profile,
    evaluate_confidence,
    list_speaker_profiles,
    load_lexicon,
    postprocess_for_profile,
)
from app.services.guestbook_stt import transcribe_guestbook_audio


def test_lexicon_loads():
    lex = load_lexicon()
    assert lex.version == "1.0.0"
    assert "추모록" in lex.prompt_vocab
    assert "child" in lex.prompt_templates
    assert lex.corrections.get("domain_mishearings", {}).get("추모 록") == "추모록"


def test_speaker_profiles_list():
    profiles = list_speaker_profiles()
    ids = {p["id"] for p in profiles}
    assert ids == {"auto", "child", "adult_f", "adult_m", "elderly"}


def test_detect_child_and_elderly():
    assert detect_speaker_profile("할머니 고마워여", hint_profile="auto")[0] == "child"
    assert detect_speaker_profile("어무이 보고싶습니다", hint_profile="auto")[0] == "elderly"
    assert detect_speaker_profile("사랑합니다", hint_profile="adult_f") == ("adult_f", "form")


def test_domain_postprocess_child():
    text, corr = postprocess_for_profile("할머니 고마워여 보고시퍼여", "child")
    assert "고마워요" in text
    assert "보고싶어요" in text
    assert any(c["from"] == "고마워여" for c in corr)


def test_domain_mishearing_guestbook_safe():
    # 키오스크처럼 '보고싶어'→'참배'로 바꾸면 안 됨
    text, _ = postprocess_for_profile("어머니 보고싶습니다", "adult_f")
    assert "참배" not in text
    assert "보고싶습니다" in text


def test_domain_terms_fixed():
    text, corr = postprocess_for_profile("추모 록에 방문록 남깁니다 위체 앞에서", "adult_m")
    assert "추모록" in text
    assert "방명록" in text
    assert "위패" in text


def test_phrase_normalize():
    text, _ = postprocess_for_profile("보고 싶습니다 감사 합니다", "auto")
    assert "보고싶습니다" in text
    assert "감사합니다" in text


def test_prompt_contains_domain():
    prompt = build_stt_prompt("elderly")
    assert "추모" in prompt or "방명록" in prompt or "기일" in prompt


def test_correction_table_layers():
    child_table = build_correction_table("child")
    elderly_table = build_correction_table("elderly")
    adult_table = build_correction_table("adult_f")
    assert "고마워여" in child_table
    assert "어무이" in elderly_table
    assert "추모 록" in adult_table or "방명 록" in adult_table


def test_hint_fallback_without_openai():
    """실 STT 없이도 lexicon-fallback 동작."""
    result = transcribe_guestbook_audio(
        transcript_hint="어무이 보고십습니다 추모 록에 남깁니다",
        speaker_profile="auto",
        speech_rate="",
    )
    assert result.backend == "fallback"
    assert result.model_used == "lexicon-fallback"
    assert result.speaker_profile == "elderly"
    assert "어머니" in result.normalized_text
    assert "보고싶습니다" in result.normalized_text
    assert "추모록" in result.normalized_text
    assert result.lexicon_version == "1.0.0"
    assert evaluate_confidence(result.normalized_text) >= 0.7
