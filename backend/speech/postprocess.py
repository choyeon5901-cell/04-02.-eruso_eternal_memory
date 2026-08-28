"""
speech/postprocess.py
STT 결과 후처리
- 기반: speech.zip/speech/postprocess.py
- 통합: 봉안당 도메인 문장 끝 패턴 + 단문 발화 최적화 (2026-05-27)
"""
from __future__ import annotations

import re
from typing import Dict, Iterable, List, Optional

from .glossary import apply_glossary


# 봉안당 키오스크는 단문 발화가 대부분 → 기본 max_chars 낮춤
_DEFAULT_MAX_CHARS = 200

# 한국어 문장 끝 패턴 (봉안당 도메인 포함)
_SENTENCE_END = re.compile(
    r"([.!?。！？]|다\.|요\.|니다\.|까요\.|어요\.|나요\.|줘요\.|세요\.)$"
)


def merge_to_paragraphs(texts: Iterable[str], max_chars: int = _DEFAULT_MAX_CHARS) -> str:
    """
    STT 세그먼트들을 읽기 좋은 단락으로 병합.
    키오스크 단문 발화는 대부분 1~2 세그먼트 → max_chars=200 기본값.
    """
    paragraphs: List[str] = []
    current = ""

    for raw in texts:
        text = " ".join((raw or "").split())
        if not text:
            continue

        current = (current + " " + text).strip() if current else text

        should_break = (
            len(current) >= max_chars
            or bool(_SENTENCE_END.search(text))
        )
        if should_break:
            paragraphs.append(current.strip())
            current = ""

    if current.strip():
        paragraphs.append(current.strip())

    return "\n\n".join(paragraphs)


def postprocess_transcript(
    texts: Iterable[str],
    glossary: Optional[Dict[str, str]] = None,
    max_paragraph_chars: int = _DEFAULT_MAX_CHARS,
) -> str:
    """
    STT 후처리 메인 함수.
    1) 세그먼트 병합
    2) glossary 교정 적용 (dialect-map.json 포함)
    """
    merged = merge_to_paragraphs(texts, max_chars=max_paragraph_chars)

    if glossary:
        merged = apply_glossary(merged, glossary)

    return merged.strip()


def clean_transcript(text: str) -> str:
    """
    단순 후처리: 공백 정규화 + 반복 문자 제거.
    봉안당 도메인 짧은 발화 전용.
    """
    # 공백 정규화
    text = re.sub(r"\s+", " ", text).strip()
    # 4자 이상 연속 반복 문자 제거 (인식 노이즈)
    text = re.sub(r"(.)\1{3,}", r"\1\1", text)
    return text
