"""
voice_pipeline/models.py
봉안당 키오스크 최적화 데이터 모델
- 기반: eruso_voice_pipeline_upgrade/models.py
- 확장: corrections_applied, intent action 필드 추가 (2026-05-27)
"""
from __future__ import annotations

from dataclasses import dataclass, asdict, field
from typing import Any, Dict, List, Optional


@dataclass
class SttSegment:
    start:         float
    end:           float
    text:          str
    avg_logprob:   Optional[float] = None
    no_speech_prob: Optional[float] = None


@dataclass
class SttResult:
    audio_path: str
    language:   str | None
    raw_text:   str
    segments:   List[SttSegment]
    model_used: str = ""
    confidence: float = 0.0


@dataclass
class NormalizedResult:
    original_text:     str
    normalized_text:   str
    corrections:       Dict[str, str]               # 전체 교정 사전
    corrections_applied: List[dict] = field(default_factory=list)  # 실제 적용된 교정


@dataclass
class IntentResult:
    intent:     str
    confidence: float
    reason:     str
    entities:   Dict[str, Any]
    method:     str = "keyword"
    matched_keywords: List[str] = field(default_factory=list)


@dataclass
class ActionResult:
    """
    키오스크 action 객체.
    TTS 제거 후 프론트엔드가 이 객체만 보고 화면 전환/표시 결정.
    """
    type:    str                        # navigate | show_card | ask_input | staff_call
    url:     Optional[str] = None
    params:  Dict[str, Any] = field(default_factory=dict)
    display: Dict[str, str] = field(default_factory=dict)  # title, content, icon
    speak:   str = ""                   # 브라우저 내장 speechSynthesis용 간단 안내


@dataclass
class TtsResult:
    text:       str
    audio_path: Optional[str]


@dataclass
class VoicePipelineResult:
    audio_path: str
    stt:        SttResult
    normalized: NormalizedResult
    intent:     IntentResult
    action:     Optional[ActionResult] = None
    tts:        Optional[TtsResult]    = None

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)
