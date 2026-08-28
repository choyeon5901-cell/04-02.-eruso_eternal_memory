"""
speech/glossary.py
용어 교정 로더 + 적용 함수
- 기반: speech.zip/speech/glossary.py
- 통합: dialect-map.json phonetic_corrections + common_mishearings 연동 (2026-05-27)
  → JSON/CSV 양식 지원 + dialect-map 자동 병합
"""
from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Dict, Optional


def load_glossary(path: str | Path | None) -> Dict[str, str]:
    """
    용어 교정 사전 로드.
    지원 형식:
    - JSON: {"wrong": "correct"} 또는 {"phonetic_corrections":{...}, "common_mishearings":{...}} (dialect-map)
    - CSV: wrong,correct (헤더 포함)
    """
    if not path:
        return {}

    p = Path(path)
    if not p.exists():
        return {}

    if p.suffix.lower() == ".json":
        data = json.loads(p.read_text(encoding="utf-8"))

        # dialect-map.json 구조 자동 감지 (phonetic_corrections + common_mishearings 병합)
        if "phonetic_corrections" in data or "common_mishearings" in data:
            merged: Dict[str, str] = {}
            # 오인식 교정을 먼저 (더 중요)
            merged.update({str(k): str(v) for k, v in data.get("common_mishearings", {}).items()})
            merged.update({str(k): str(v) for k, v in data.get("phonetic_corrections", {}).items()})
            return merged

        # 일반 JSON {"wrong": "correct"}
        return {str(k): str(v) for k, v in data.items()}

    if p.suffix.lower() == ".csv":
        mapping: Dict[str, str] = {}
        with p.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.reader(f)
            for i, row in enumerate(reader):
                if i == 0 and row and row[0].strip() in ("잘못인식", "wrong", "src", "from"):
                    continue  # 헤더 skip
                if len(row) >= 2:
                    wrong, correct = row[0].strip(), row[1].strip()
                    if wrong and correct:
                        mapping[wrong] = correct
        return mapping

    return {}


def load_combined_glossary(
    dialect_map_path: str | Path | None = None,
    csv_path: str | Path | None = None,
) -> Dict[str, str]:
    """
    dialect-map.json + voice_glossary.csv 를 합쳐 교정 사전 반환.
    우선순위: CSV(도메인 특화) > mishearing > phonetic

    안전 필터: 어떤 교정 결과(value)의 부분 문자열인 패턴(key)은 제거.
    예) '유골' → '유골함' 이 있을 때,
        '납골 함' → '유골함' 교정 후 '유골함' 내의 '유골'이 재교정되는 것을 방지.
    """
    combined: Dict[str, str] = {}

    # 1) dialect-map.json phonetic + mishearing
    if dialect_map_path:
        dm_glossary = load_glossary(dialect_map_path)
        combined.update(dm_glossary)

    # 2) CSV (우선순위 높음 — 덮어씀)
    if csv_path:
        csv_glossary = load_glossary(csv_path)
        combined.update(csv_glossary)

    # 3) 안전 필터: value 안에 포함된 key 제거 (이중 교정 방지)
    all_values = set(combined.values())
    safe: Dict[str, str] = {}
    for wrong, correct in combined.items():
        # 교정 결과(correct) 안에 이 패턴(wrong)이 포함되면 위험 → 스킵
        if any(wrong in v for v in all_values if v != correct):
            continue
        safe[wrong] = correct

    return safe


def apply_glossary(text: str, glossary: Dict[str, str]) -> str:
    """
    긴 패턴 우선으로 교정 적용 (부분 치환 방지).
    """
    if not glossary or not text:
        return text
    result = text
    for wrong, correct in sorted(glossary.items(), key=lambda x: len(x[0]), reverse=True):
        if wrong in result:
            result = result.replace(wrong, correct)
    return result
