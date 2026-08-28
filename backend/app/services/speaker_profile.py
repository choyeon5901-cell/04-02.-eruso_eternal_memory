"""추모록 화자 프로필 분기 + 도메인 사전 로더.

OpenAI / whisper-server 없이도 프롬프트·후처리·프로필 감지가 동작한다.
실 STT 백엔드는 운영 단계에서 연결한다.
"""
from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Iterable, Literal, Optional

logger = logging.getLogger("eruso.speaker_profile")

SpeakerProfile = Literal["auto", "child", "adult_f", "adult_m", "elderly"]
VALID_PROFILES: tuple[str, ...] = ("auto", "child", "adult_f", "adult_m", "elderly")

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_KIOSK_DIR = _BACKEND_DIR / "kiosk"
_LEXICON_PATH = _KIOSK_DIR / "memorial-domain-lexicon.json"
_DIALECT_MAP_PATH = _KIOSK_DIR / "dialect-map.json"
_VOICE_GLOSSARY_CSV = _KIOSK_DIR / "voice_glossary.csv"


@dataclass
class LexiconBundle:
    version: str = "0"
    path: Optional[str] = None
    raw: dict = field(default_factory=dict)
    prompt_vocab: list[str] = field(default_factory=list)
    initial_prompt_hint: str = ""
    confidence_domain_words: list[str] = field(default_factory=list)
    fillers: list[str] = field(default_factory=list)
    profiles: dict = field(default_factory=dict)
    prompt_templates: dict = field(default_factory=dict)
    corrections: dict = field(default_factory=dict)
    detection: dict = field(default_factory=dict)


@lru_cache(maxsize=1)
def load_lexicon() -> LexiconBundle:
    if not _LEXICON_PATH.exists():
        logger.warning("memorial-domain-lexicon.json missing: %s", _LEXICON_PATH)
        return LexiconBundle()
    try:
        raw = json.loads(_LEXICON_PATH.read_text(encoding="utf-8"))
    except Exception as exc:
        logger.warning("lexicon load failed: %s", exc)
        return LexiconBundle()
    return LexiconBundle(
        version=str(raw.get("version") or "0"),
        path=str(_LEXICON_PATH),
        raw=raw,
        prompt_vocab=list(raw.get("prompt_vocab") or []),
        initial_prompt_hint=str(raw.get("initial_prompt_hint") or ""),
        confidence_domain_words=list(raw.get("confidence_domain_words") or []),
        fillers=list(raw.get("fillers") or []),
        profiles=dict(raw.get("profiles") or {}),
        prompt_templates=dict(raw.get("prompt_templates") or {}),
        corrections=dict(raw.get("corrections") or {}),
        detection=dict(raw.get("detection") or {}),
    )


@lru_cache(maxsize=1)
def load_dialect_map() -> dict:
    if not _DIALECT_MAP_PATH.exists():
        return {}
    try:
        return json.loads(_DIALECT_MAP_PATH.read_text(encoding="utf-8"))
    except Exception as exc:
        logger.warning("dialect-map load failed: %s", exc)
        return {}


def reload_lexicon() -> LexiconBundle:
    load_lexicon.cache_clear()
    load_dialect_map.cache_clear()
    return load_lexicon()


def normalize_profile(value: str | None) -> SpeakerProfile:
    v = (value or "auto").strip().lower()
    if v in VALID_PROFILES:
        return v  # type: ignore[return-value]
    return "auto"


def list_speaker_profiles() -> list[dict]:
    lex = load_lexicon()
    out = []
    for key in VALID_PROFILES:
        meta = lex.profiles.get(key) or {}
        out.append({
            "id": key,
            "label": meta.get("label") or key,
            "description": meta.get("description") or "",
            "apply_layers": meta.get("apply_layers") or [],
        })
    return out


def build_stt_prompt(speaker_profile: str, extra_hint: str = "") -> str:
    """화자 프로필 + 추모 도메인 vocab 프롬프트."""
    lex = load_lexicon()
    profile = normalize_profile(speaker_profile)
    base = lex.prompt_templates.get(profile) or lex.prompt_templates.get("auto") or ""
    vocab = " ".join(lex.prompt_vocab[:40])
    domain = f"추모록·방명록 도메인 어휘: {vocab}." if vocab else ""
    hint = lex.initial_prompt_hint
    dialect = load_dialect_map()
    dialect_hint = (dialect.get("initial_prompt_hint") or "").strip()

    parts = [p for p in (base, domain) if p]
    must = " ".join(x for x in (hint, dialect_hint, extra_hint) if x).strip()
    if must:
        parts.append(f"다음 용어를 정확히 인식하세요: {must}")
    return " ".join(parts).strip()


def detect_speaker_profile(
    text: str = "",
    speech_rate: str = "",
    hint_profile: str = "auto",
) -> tuple[str, str]:
    """화자 프로필 결정. returns (profile, source=form|heuristic|default)."""
    hinted = normalize_profile(hint_profile)
    if hint_profile and hint_profile != "auto" and hinted != "auto":
        return hinted, "form"

    lex = load_lexicon()
    det = lex.detection or {}
    rate_map = det.get("speech_rate_map") or {}
    rate = (speech_rate or "").strip().lower()
    if rate in rate_map and rate_map[rate] in VALID_PROFILES:
        return rate_map[rate], "heuristic"

    t = text or ""
    child_cues = det.get("child_cues") or []
    elderly_cues = det.get("elderly_cues") or []
    adult_f_cues = det.get("adult_f_cues") or []
    adult_m_cues = det.get("adult_m_cues") or []

    child_hits = sum(1 for c in child_cues if c and c in t)
    elder_hits = sum(1 for c in elderly_cues if c and c in t)
    if child_hits >= 1 or re.search(r"(여|여요|시퍼여|할머이|할버지)$", t):
        return "child", "heuristic"
    if elder_hits >= 1:
        return "elderly", "heuristic"

    f_hits = sum(1 for c in adult_f_cues if c and c in t)
    m_hits = sum(1 for c in adult_m_cues if c and c in t)
    if f_hits > m_hits and f_hits >= 1:
        return "adult_f", "heuristic"
    if m_hits > f_hits and m_hits >= 1:
        return "adult_m", "heuristic"

    return "auto", "default"


def _load_csv_glossary() -> dict[str, str]:
    if not _VOICE_GLOSSARY_CSV.exists():
        return {}
    mapping: dict[str, str] = {}
    try:
        lines = _VOICE_GLOSSARY_CSV.read_text(encoding="utf-8-sig").splitlines()
        for i, line in enumerate(lines):
            parts = [p.strip() for p in line.split(",")]
            if len(parts) < 2:
                continue
            if i == 0 and parts[0] in {"잘못인식", "wrong", "from", "src"}:
                continue
            wrong, correct = parts[0], parts[1]
            if wrong and correct and wrong != correct:
                # 키오스크 의도성 변환은 추모록에서 제외
                if wrong in {"보고싶어", "보러왔어", "뵈러왔어"}:
                    continue
                mapping[wrong] = correct
    except Exception as exc:
        logger.warning("voice_glossary.csv load failed: %s", exc)
    return mapping


def _layers_for_profile(profile: str) -> list[str]:
    lex = load_lexicon()
    meta = lex.profiles.get(profile) or {}
    layers = list(meta.get("apply_layers") or [])
    if not layers:
        if profile == "child":
            return ["domain", "child"]
        if profile == "elderly":
            return ["domain", "elderly", "dialect_phonetic"]
        if profile == "auto":
            return ["domain", "child_light", "elderly_light"]
        return ["domain"]
    return layers


def build_correction_table(speaker_profile: str) -> dict[str, str]:
    """프로필별 후처리 교정 테이블 (긴 키 우선 적용을 위해 dict 유지)."""
    lex = load_lexicon()
    corr = lex.corrections or {}
    profile = normalize_profile(speaker_profile)
    layers = _layers_for_profile(profile)
    table: dict[str, str] = {}

    def _merge(src: dict | None, *, skip_empty_value: bool = True):
        if not src:
            return
        for k, v in src.items():
            if not k or k.startswith("_"):
                continue
            if skip_empty_value and v == "":
                continue
            if k == v:
                continue
            # 너무 짧은 키(1글자)는 오교정 위험
            if len(str(k)) < 2:
                continue
            table.setdefault(str(k), str(v))

    if "domain" in layers:
        _merge(corr.get("domain_mishearings"))
        _merge(corr.get("phrase_normalize"))
        _merge(_load_csv_glossary())

    if "child" in layers or "child_light" in layers:
        child = dict(corr.get("child") or {})
        if "child_light" in layers and "child" not in layers:
            # auto: 상위 안전한 항목만
            keep = {
                "있어여", "해여", "주세여", "고마워여", "사랑해여",
                "보고시퍼여", "할머이", "할버지", "그립여", "미안해여",
                "편히쉬세여", "천국가세여",
            }
            child = {k: v for k, v in child.items() if k in keep}
        _merge(child)

    if "elderly" in layers or "elderly_light" in layers:
        elderly = dict(corr.get("elderly") or {})
        if "elderly_light" in layers and "elderly" not in layers:
            keep = {
                "어무이", "아바이", "할매", "할배", "할바이",
                "어데", "인자", "인제", "마이", "그래유",
            }
            elderly = {k: v for k, v in elderly.items() if k in keep}
        _merge(elderly)

    if "dialect_phonetic" in layers:
        dialect = load_dialect_map()
        phonetic = dialect.get("phonetic_corrections") or {}
        # 상위 N개만 (성능·오교정 균형)
        for src, dst in list(phonetic.items())[:150]:
            if len(str(src)) >= 2 and src != dst:
                table.setdefault(str(src), str(dst))
        # 키오스크 mishearing 중 추모록에 안전한 것만 (짧거나 의도변환 제외)
        unsafe = {"보고싶어", "보러왔어", "뵈러왔어", "뼈", "재", "찾아줘", "찾고싶어", "어느쪽"}
        for src, dst in (dialect.get("common_mishearings") or {}).items():
            if src in unsafe or len(str(src)) < 2:
                continue
            if src == dst:
                continue
            table.setdefault(str(src), str(dst))

    return table


def apply_corrections(text: str, table: dict[str, str]) -> tuple[str, list[dict]]:
    if not text:
        return "", []
    result = text
    corrections: list[dict] = []
    for wrong, correct in sorted(table.items(), key=lambda x: len(x[0]), reverse=True):
        if wrong and wrong in result and wrong != correct:
            corrections.append({"type": "도메인교정", "from": wrong, "to": correct})
            result = result.replace(wrong, correct)
    return result, corrections


def remove_fillers(text: str, fillers: Iterable[str] | None = None) -> tuple[str, list[dict]]:
    lex = load_lexicon()
    items = list(fillers) if fillers is not None else list(lex.fillers or [])
    corrections: list[dict] = []
    result = text
    for filler in items:
        clean = str(filler).replace("~", "").strip()
        if not clean:
            continue
        pattern = rf"(^|[\s,，.。!?]){re.escape(clean)}[~]?(?=[\s,，.。!?]|$)"
        new_text = re.sub(pattern, r"\1", result).strip()
        if new_text != result:
            corrections.append({"type": "간투사제거", "from": clean, "to": ""})
            result = re.sub(r"\s+", " ", new_text).strip()
    return result, corrections


def normalize_repeats(text: str) -> tuple[str, list[dict]]:
    corrections: list[dict] = []
    cleaned = re.sub(r"(.{2,})\1+", r"\1", text or "")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if cleaned != (text or "").strip():
        corrections.append({"type": "정규화", "from": text, "to": cleaned})
    return cleaned, corrections


def postprocess_for_profile(
    raw: str,
    speaker_profile: str,
    *,
    remove_filler: bool = True,
) -> tuple[str, list[dict]]:
    text = (raw or "").strip()
    all_corr: list[dict] = []
    if not text:
        return "", all_corr

    text, c1 = normalize_repeats(text)
    all_corr.extend(c1)

    table = build_correction_table(speaker_profile)
    text, c2 = apply_corrections(text, table)
    all_corr.extend(c2)

    if remove_filler:
        text, c3 = remove_fillers(text)
        all_corr.extend(c3)

    return text, all_corr


def evaluate_confidence(text: str) -> float:
    if not text or len(text) < 2:
        return 0.1
    score = 1.0
    kor = len(re.findall(r"[\uAC00-\uD7AF]", text))
    total = len(text.replace(" ", "")) or 1
    if kor / total < 0.3:
        score -= 0.3
    if len(text) < 5:
        score -= 0.3
    if re.search(r"(.)\1{4,}", text):
        score -= 0.3
    lex = load_lexicon()
    domain = lex.confidence_domain_words or [
        "추모", "방명록", "고인", "기일", "그리", "감사", "사랑", "보고", "가족",
    ]
    if any(w in text for w in domain):
        score += 0.1
    return max(0.0, min(1.0, score))


def accessibility_notes_for(profile: str) -> list[str]:
    notes = [
        "아동·성인 남녀·고령 발화에 맞춘 도메인 사전과 후처리를 적용합니다.",
        "인식 문장을 확인한 뒤 추모록에 등록해 주세요.",
        "실 STT(OpenAI/whisper-server)는 운영 환경에서 연결합니다.",
    ]
    p = normalize_profile(profile)
    if p == "elderly":
        notes.append("천천히 말씀하셔도 인식되도록 방언·간투사를 보정했습니다.")
    elif p == "child":
        notes.append("어린이 발음 특성을 반영해 문장을 다듬었습니다.")
    elif p in {"adult_f", "adult_m"}:
        notes.append("성인 표준 발화 기준으로 추모 도메인 용어를 보정했습니다.")
    return notes
