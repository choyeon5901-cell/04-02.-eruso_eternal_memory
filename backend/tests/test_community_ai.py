"""커뮤니티 AI 분석 — 형식적 템플릿이 아닌 원문 기준 보고서."""
from types import SimpleNamespace

from app.services.community_ai import _rule_analyze, build_report, BANNED_GENERIC


def test_photo_bug_report_cites_ask_and_module():
    result = _rule_analyze(
        "추모관 사진",
        "수목원 사진을 등록해도 추모관에 사진이 보이지 않아 개선 해 줘",
        "feature_request",
        0,
    )
    report = result["report"]
    assert result["category"] == "bug_report"
    assert "앨범" in " ".join(result["modules"]) or "추모관" in result["modules"]
    assert "보이지" in result["ask"] or "사진" in result["ask"]
    assert "【사용자가 원하는 것】" in report
    assert "【바로 할 일】" in report
    for banned in BANNED_GENERIC:
        assert banned not in report
    assert "로드맵" not in report
    assert "본문 앞 80자" not in report


def test_praise_stays_low_priority():
    result = _rule_analyze("감사합니다", "서비스가 만족스럽고 고마워요", "other", 0)
    assert result["intent"] == "praise"
    assert result["priority"] == "low"
    assert "실행 과제" in result["summary"] or "감사" in result["report"]


def test_build_report_keeps_sections():
    text = build_report(
        summary="한줄",
        ask="사진을 보이게 해 달라",
        modules=["앨범·사진"],
        category="bug_report",
        priority="high",
        sentiment="negative",
        score=70,
        tags=["앨범·사진"],
        steps=["재현한다", "이슈로 올린다"],
        risk="민원 반복",
        severity_why="사진 보기가 막힘",
        source="규칙 분석",
    )
    assert text.index("【한줄 결론】") < text.index("【바로 할 일】")
    ns = SimpleNamespace(title="t", content="c")
    assert ns.title == "t"
