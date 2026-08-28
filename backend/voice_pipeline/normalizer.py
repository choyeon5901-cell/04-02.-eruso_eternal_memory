"""
voice_pipeline/normalizer.py
봉안당 키오스크 발화 정규화
- 기반: eruso_voice_pipeline_upgrade/normalizer.py
- 통합: dialect-map.json (phonetic_corrections 2,008개 + common_mishearings 83개)
- 강화: 오인식 교정을 dialect-map.json에서 직접 로드 (2026-05-27)
"""
from __future__ import annotations

import csv
import json
import re
from pathlib import Path
from typing import Dict, List, Tuple

from .models import NormalizedResult


# ── 외부 데이터 로더 ──────────────────────────────────────────────────────────

def load_csv_glossary(path: str | Path | None) -> Dict[str, str]:
    """voice_glossary.csv 로드 (잘못인식 → 올바른용어)."""
    if not path:
        return {}
    p = Path(path)
    if not p.exists():
        return {}
    corrections: Dict[str, str] = {}
    with p.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        for i, row in enumerate(reader):
            if i == 0:
                continue  # 헤더 skip
            if len(row) < 2:
                continue
            wrong, correct = row[0].strip(), row[1].strip()
            if wrong and correct:
                corrections[wrong] = correct
    return corrections


def load_dialect_map(path: str | Path | None) -> Dict[str, Dict[str, str]]:
    """
    dialect-map.json 로드.
    반환: { 'phonetic': {...2008개...}, 'mishearing': {...83개...} }
    """
    if not path:
        return {"phonetic": {}, "mishearing": {}}
    p = Path(path)
    if not p.exists():
        return {"phonetic": {}, "mishearing": {}}
    dm = json.loads(p.read_text(encoding="utf-8"))
    return {
        "phonetic":  dm.get("phonetic_corrections", {}),
        "mishearing": dm.get("common_mishearings", {}),
    }


# ── 정규화 함수 ───────────────────────────────────────────────────────────────

def normalize_spacing(text: str) -> str:
    text = text.replace("\u3000", " ")
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def normalize_punctuation(text: str) -> str:
    text = re.sub(r"\s+([,.!?])", r"\1", text)
    text = text.replace(" ,", ",").replace(" .", ".")
    return text


def apply_corrections(text: str, corrections: Dict[str, str]) -> Tuple[str, List[dict]]:
    """
    긴 패턴 우선으로 교정 적용.
    반환: (교정된 텍스트, 교정 목록)
    """
    result = text
    applied: List[dict] = []
    for wrong, correct in sorted(corrections.items(), key=lambda x: len(x[0]), reverse=True):
        if wrong in result:
            result = result.replace(wrong, correct)
            applied.append({"from": wrong, "to": correct})
    return result, applied


def remove_fillers(text: str, fillers: List[str]) -> str:
    """간투사 제거 (단어 경계 기반)."""
    result = text
    for filler in fillers:
        clean = filler.replace("~", "").strip()
        if not clean:
            continue
        pattern = re.compile(
            r"(?:(?<=\s)|(?<=^))" + re.escape(clean) + r"[~]?(?=\s|$|[,.!?])",
            re.MULTILINE,
        )
        result = pattern.sub("", result)
    result = re.sub(r"\s+", " ", result).strip()
    return result


# ── 메인 클래스 ───────────────────────────────────────────────────────────────

class UtteranceNormalizer:
    """
    봉안당 키오스크 발화 정규화기.
    적용 순서: 간격 정규화 → 오인식 교정(mishearing) → 방언 교정(phonetic) → CSV 용어집 → 간투사 제거
    """

    def __init__(
        self,
        glossary_path:    str | Path | None = None,
        dialect_map_path: str | Path | None = None,
        remove_filler:    bool = False,
    ) -> None:
        self.csv_corrections = load_csv_glossary(glossary_path)
        dialect = load_dialect_map(dialect_map_path)
        self.mishearing_corrections = dialect["mishearing"]   # 83개 — 경계 없이 적용
        self.phonetic_corrections   = dialect["phonetic"]     # 2,008개 — 경계 있는 단어 교정
        self.remove_filler = remove_filler

        # filler_words (dialect-map.json에서 로드)
        self._filler_words: List[str] = []
        if dialect_map_path:
            try:
                dm = json.loads(Path(dialect_map_path).read_text(encoding="utf-8"))
                self._filler_words = dm.get("filler_words", [])
            except Exception:
                pass

    def normalize(self, text: str) -> NormalizedResult:
        original = text or ""
        normalized = normalize_spacing(original)
        normalized = normalize_punctuation(normalized)

        all_applied: List[dict] = []

        # 1) 오인식 교정 (봉안/공안 등 도메인 특화, 경계 없이 적용)
        normalized, a1 = apply_corrections(normalized, self.mishearing_corrections)
        all_applied.extend([{**c, "type": "오인식교정"} for c in a1])

        # 2) 방언 교정 (2,008개 phonetic_corrections)
        normalized, a2 = apply_corrections(normalized, self.phonetic_corrections)
        all_applied.extend([{**c, "type": "방언교정"} for c in a2])

        # 3) CSV 용어집 교정 (IT 용어, 브랜드명 등)
        normalized, a3 = apply_corrections(normalized, self.csv_corrections)
        all_applied.extend([{**c, "type": "용어교정"} for c in a3])

        # 4) 간투사 제거 (옵션)
        if self.remove_filler and self._filler_words:
            normalized = remove_fillers(normalized, self._filler_words)

        normalized = normalize_spacing(normalized)

        # NormalizedResult에 맞게 합쳐진 corrections dict 전달
        all_corrections = {
            **self.mishearing_corrections,
            **self.phonetic_corrections,
            **self.csv_corrections,
        }

        return NormalizedResult(
            original_text=original,
            normalized_text=normalized,
            corrections=all_corrections,
            corrections_applied=all_applied,
        )
