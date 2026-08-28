"""
voice_pipeline/config.py
봉안당 키오스크 최적화 설정
- 기반: eruso_voice_pipeline_upgrade/config.py
- 통합: dialect-map.json whisper_config 파라미터 (2026-05-27)
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path


# dialect-map.json 위치 (kiosk 폴더)
_KIOSK_DIR   = Path(__file__).parent.parent / "kiosk"
_DIALECT_MAP = _KIOSK_DIR / "dialect-map.json"
_GLOSSARY    = _KIOSK_DIR / "voice_glossary.csv"
_INTENT_RULES = _KIOSK_DIR / "intent_rules_kiosk.json"


def _load_whisper_config() -> dict:
    """dialect-map.json의 whisper_config 섹션을 읽어 기본값으로 반환."""
    try:
        dm = json.loads(_DIALECT_MAP.read_text(encoding="utf-8"))
        return dm.get("whisper_config", {})
    except Exception:
        return {}


def _load_initial_prompt() -> str:
    """dialect-map.json의 initial_prompt_hint를 읽어 Whisper에 주입할 도메인 힌트 생성."""
    try:
        dm = json.loads(_DIALECT_MAP.read_text(encoding="utf-8"))
        hint = dm.get("initial_prompt_hint", "")
        if hint:
            return f"다음 용어를 정확히 인식하세요: {hint}"
        # fallback: domain_vocabulary에서 추출
        vocab = dm.get("domain_vocabulary", [])
        if vocab:
            terms = ", ".join(vocab[:30])
            return f"봉안당 키오스크 도메인 어휘: {terms}"
    except Exception:
        pass
    return (
        "봉안당 봉안함 위패 유골함 기일 제삿날 참배 예약 안치 추모관 납골당 "
        "고령층 방언 불명확 발음. 봉안당 키오스크 방문객 발화."
    )


@dataclass
class VoicePipelineConfig:
    # ── Whisper 모델 ──
    model_size:   str = "medium"        # base → medium (정확도 우선)
    language:     str | None = "ko"
    device:       str = "cpu"
    compute_type: str = "int8"

    # ── Whisper 디코딩 (zip config.py → beam_size=5, best_of=5 채택) ──
    beam_size:                   int   = 5
    best_of:                     int   = 5
    temperature:                 float = 0.0
    condition_on_previous_text:  bool  = True
    initial_prompt:              str   = field(default_factory=_load_initial_prompt)

    # ── 오디오 전처리 (zip config.py 파라미터 채택) ──
    chunk_seconds:   int  = 60
    overlap_seconds: int  = 2
    use_vad:         bool = True
    min_silence_len: int  = 700    # ms
    silence_thresh:  int  = -40    # dBFS

    # ── 데이터 파일 (봉안당 특화 경로) ──
    glossary_path:     str | None = str(_GLOSSARY)
    intent_rules_path: str | None = str(_INTENT_RULES)
    dialect_map_path:  str | None = str(_DIALECT_MAP)

    # ── 출력 ──
    output_dir: str = "outputs/voice_pipeline"

    # ── TTS: 키오스크는 TTS 제거 결정 → disabled ──
    enable_tts: bool = False
    tts_engine: str  = "pyttsx3"
    tts_rate:   int  = 150

    def __post_init__(self):
        """dialect-map.json의 whisper_config로 기본값 오버라이드."""
        wc = _load_whisper_config()
        if wc.get("model_size"):
            self.model_size = wc["model_size"]
        if wc.get("beam_size"):
            self.beam_size = int(wc["beam_size"])
        if wc.get("best_of"):
            self.best_of = int(wc["best_of"])
        if wc.get("compute_type"):
            self.compute_type = wc["compute_type"]
        if wc.get("chunk_seconds"):
            self.chunk_seconds = int(wc["chunk_seconds"])
        if wc.get("overlap_seconds"):
            self.overlap_seconds = int(wc["overlap_seconds"])
        if "use_vad" in wc:
            self.use_vad = bool(wc["use_vad"])
        if wc.get("min_silence_len"):
            self.min_silence_len = int(wc["min_silence_len"])
        if wc.get("silence_thresh"):
            self.silence_thresh = int(wc["silence_thresh"])
