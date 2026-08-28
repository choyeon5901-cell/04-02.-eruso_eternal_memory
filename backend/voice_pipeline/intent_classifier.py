"""
voice_pipeline/intent_classifier.py
봉안당 키오스크 특화 의도 분류기
- 기반: eruso_voice_pipeline_upgrade/intent_classifier.py
- 통합: nlp-intent.js의 봉안당 특화 7개 의도 + 핵심 키워드 가중치 패턴 (2026-05-27)
- 개선: 신뢰도 계산 공식 zip 방식 채택 (best_score / (total_possible * 4))
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Dict, List

from .models import IntentResult


# ── 봉안당 특화 기본 의도 (nlp-intent.js INTENTS 기반) ──────────────────────
KIOSK_INTENTS: Dict[str, Dict[str, Any]] = {
    "location_query": {
        "description": "봉안함·위패·유골함 위치 문의",
        "label": "위치 문의", "emoji": "📍",
        "keywords": [
            "어디", "어데", "워디", "위치", "찾", "어느", "몇 동", "몇 호", "호수",
            "봉안함", "봉안당", "위패", "유골함", "안치", "납골", "자리",
            "있는교", "있어요", "있나요", "알려줘", "알려주세요",
            "몇층", "몇 층", "보러왔어", "어따", "어딨",
            "봉안됐", "봉안돼", "안치됐", "모신", "계신 곳",
            "어머니", "아버지", "할머니", "할아버지", "어무이", "아바이", "할매", "할배",
            "뵈러", "보러", "왔어요", "찾고", "찾는데",
            "어디있", "어딨어요", "어디예요", "보고 싶어요",
        ],
        "core_keywords": ["봉안함", "위패", "유골함", "봉안당", "납골"],  # +2점
        "response": "봉안함 위치를 안내해 드리겠습니다. 이름을 말씀해 주세요.",
        "action_type": "navigate",
        "action_url":  "/kiosk/location",
    },
    "reservation": {
        "description": "참배·제사·행사 예약 및 일정 관련",
        "label": "예약", "emoji": "📅",
        "keywords": [
            "예약", "신청", "등록", "참배", "방문", "오고 싶", "언제 가",
            "날짜", "할게요", "하고 싶", "부탁", "해줘", "제사",
            "추모식", "행사", "취소", "변경", "바꾸",
        ],
        "core_keywords": ["예약", "신청", "참배"],
        "response": "예약을 도와드리겠습니다. 희망 날짜를 말씀해 주세요.",
        "action_type": "navigate",
        "action_url":  "/kiosk/reservation",
    },
    "anniversary": {
        "description": "기일·제삿날·49재 날짜 문의",
        "label": "기일 문의", "emoji": "🗓️",
        "keywords": [
            "기일", "제삿날", "제사", "49재", "사십구재", "천도재", "삼우제",
            "돌아가신 날", "언제", "날짜", "몇 월", "몇 일",
            "알고 싶", "알려줘", "기념일", "추기",
        ],
        "core_keywords": ["기일", "제삿날", "49재", "천도재"],
        "response": "기일을 확인해 드리겠습니다. 이름을 말씀해 주세요.",
        "action_type": "ask_input",
        "action_url":  "/kiosk/anniversary",
    },
    "facility_info": {
        "description": "주차·화장실·운영시간·편의시설 안내",
        "label": "시설 안내", "emoji": "🏛️",
        "keywords": [
            "화장실", "주차", "식당", "카페", "편의점", "엘리베이터",
            "운영시간", "몇 시까지", "몇 시", "열어", "닫아", "쉬는",
            "휴일", "입구", "출구", "어떻게", "가는 길", "교통",
            "화장실이", "화장실은", "화장실 어디", "주차장",
        ],
        "core_keywords": ["화장실", "주차", "운영시간", "엘리베이터", "식당", "카페", "화장실이", "화장실은"],
        "response": "시설 안내 페이지로 이동합니다.",
        "action_type": "navigate",
        "action_url":  "/kiosk/facility-info",
    },
    "staff_call": {
        "description": "직원·안내원 호출 요청",
        "label": "직원 호출", "emoji": "🙋",
        "keywords": [
            "직원", "사람", "안내원", "담당자", "관리자",
            "불러", "호출", "도움", "도와줘", "모르겠어",
            "여기요", "저기요", "잠깐", "급해", "긴급",
            "불러주세요", "도와주세요", "못하겠어",
        ],
        "core_keywords": ["직원", "호출", "불러"],
        "response": "직원을 호출하겠습니다. 잠시만 기다려 주세요.",
        "action_type": "staff_call",
        "action_url":  None,
    },
    "greeting": {
        "description": "인사 및 대화 시작",
        "label": "인사", "emoji": "👋",
        "keywords": [
            "안녕", "안녕하세요", "반갑", "처음", "왔어요", "왔습니다",
            "여기가", "네", "예", "응", "고마워", "감사", "수고",
            "안녕하세여", "처음이에요", "왔는데유",
        ],
        "core_keywords": ["안녕", "감사", "고마워"],
        "response": "안녕하세요. 무엇을 도와드릴까요?",
        "action_type": "show_card",
        "action_url":  None,
    },
    "unknown": {
        "description": "분류 불가",
        "label": "알 수 없음", "emoji": "❓",
        "keywords": [],
        "core_keywords": [],
        "response": "다시 한 번 말씀해 주시겠어요?",
        "action_type": "show_card",
        "action_url":  None,
    },
}

# 봉안당 방문 맥락 패턴 (점수 0이어도 location_query로 유추)
_CONTEXT_PATTERNS = [
    re.compile(p) for p in [
        r"뭐\s*하러", r"왜\s*왔", r"어디\s*가", r"어디\s*있지",
        r"여기\s*왔", r"찾아\s*왔", r"하러\s*왔", r"보러\s*왔",
        r"보러\s*왔", r"뵈러\s*왔", r"있는지", r"찾아야", r"가야\s*해",
    ]
]


def load_intent_rules(path: str | Path | None) -> Dict[str, Any]:
    """
    intent_rules_kiosk.json 로드.
    없으면 기본 KIOSK_INTENTS 사용.
    JSON에 키오스크 의도가 포함된 경우 키워드를 병합.
    """
    if not path:
        return KIOSK_INTENTS

    p = Path(path)
    if not p.exists():
        return KIOSK_INTENTS

    try:
        data: Dict[str, Any] = json.loads(p.read_text(encoding="utf-8"))
        if not isinstance(data, dict) or not data:
            return KIOSK_INTENTS

        # KIOSK_INTENTS를 기본으로 하되, JSON에서 keywords를 병합
        merged = {k: dict(v) for k, v in KIOSK_INTENTS.items()}
        for intent, rule in data.items():
            if intent in merged:
                extra_kws = [k for k in rule.get("keywords", []) if k not in merged[intent]["keywords"]]
                merged[intent]["keywords"].extend(extra_kws)
                if rule.get("response"):
                    merged[intent]["response"] = rule["response"]
            else:
                merged[intent] = rule  # 신규 의도 추가
        return merged
    except Exception:
        return KIOSK_INTENTS


def extract_entities(text: str) -> Dict[str, Any]:
    """간단한 개체 추출 (날짜/시간/이름)."""
    entities: Dict[str, Any] = {}

    # 날짜 표현
    date_terms = re.findall(
        r"(오늘|내일|모레|어제|다음\s*주|이번\s*주|\d{1,2}월\s*\d{1,2}일|\d{4}년)", text
    )
    time_terms = re.findall(r"(\d{1,2}시(?:\s*\d{1,2}분)?)", text)
    # 인명 패턴 (성 + 이름 2~3자)
    name_terms = re.findall(r"([김이박최정강윤장임한오서신권황안송류전홍고문양손배조백허유남심노정하곽성차주우구신임나전민유진지엄채원천방공강현함변염양변진석선설마길주방신표박나]\w{1,3})", text)

    if date_terms:
        entities["date_terms"] = date_terms
    if time_terms:
        entities["time_terms"] = time_terms
    if name_terms:
        entities["name_candidates"] = list(set(name_terms))

    return entities


class IntentClassifier:
    """
    봉안당 키오스크 의도 분류기.
    1차: 키워드 규칙 (빠름, 오프라인)
    2차: 신뢰도 낮을 때 외부 AI (nlp-intent.js와 동일한 임계값 0.4)
    """

    AI_FALLBACK_THRESHOLD = 0.4

    def __init__(self, rules_path: str | Path | None = None) -> None:
        self.rules = load_intent_rules(rules_path)

    def classify(self, text: str) -> IntentResult:
        text = text or ""
        normalized = re.sub(r"[~!?！？。，,]", " ", text).lower().strip()

        scores: Dict[str, int] = {}
        matched_kws: Dict[str, List[str]] = {}

        for intent_id, rule in self.rules.items():
            if intent_id == "unknown" or intent_id.startswith("_") or not isinstance(rule, dict):
                continue

            score = 0
            matched: List[str] = []

            for kw in rule.get("keywords", []):
                if kw and kw in normalized:
                    score += 1
                    matched.append(kw)

            # 핵심 키워드 가중치 (+2점)
            for ck in rule.get("core_keywords", []):
                if ck and ck in normalized:
                    score += 2

            scores[intent_id] = score
            matched_kws[intent_id] = matched

        # 최고 점수 선택
        if not scores:
            return self._unknown(text)

        best_intent = max(scores, key=scores.get)
        best_score  = scores[best_intent]
        total_score = sum(scores.values())

        # 맥락 유추 (점수 0이어도 봉안당 방문 패턴이면 location_query)
        if best_score == 0:
            if any(p.search(normalized) for p in _CONTEXT_PATTERNS):
                return IntentResult(
                    intent="location_query",
                    confidence=0.55,
                    reason="봉안당 방문 맥락 패턴으로 위치 문의로 유추",
                    entities=extract_entities(text),
                    method="context",
                    matched_keywords=["맥락유추"],
                )
            return self._unknown(text)

        # 신뢰도 계산 (zip 공식 채택 + nlp-intent.js 가중치 패턴 통합)
        total_possible = max(1, len(self.rules.get(best_intent, {}).get("keywords", [])))
        confidence = min(0.95, 0.45 + best_score / max(8, total_possible * 4))

        # 압도적 매칭이면 추가 가중
        if best_score >= 3:
            confidence = min(0.97, confidence * 1.2)

        return IntentResult(
            intent=best_intent,
            confidence=round(confidence, 3),
            reason=f"'{best_intent}' 관련 키워드 점수 {best_score}점 (전체 {total_score}점)",
            entities=extract_entities(text),
            method="keyword",
            matched_keywords=matched_kws[best_intent],
        )

    def _unknown(self, text: str) -> IntentResult:
        return IntentResult(
            intent="unknown",
            confidence=0.2,
            reason="일치하는 키워드 없음",
            entities=extract_entities(text),
            method="keyword",
            matched_keywords=[],
        )

    def response_for_intent(self, intent: str) -> str:
        rule = self.rules.get(intent) or self.rules.get("unknown", {})
        return rule.get("response", "다시 한 번 말씀해 주시겠어요?")

    def action_for_intent(self, intent: str) -> Dict[str, Any]:
        rule = self.rules.get(intent) or self.rules.get("unknown", {})
        return {
            "type": rule.get("action_type", "show_card"),
            "url":  rule.get("action_url"),
        }
