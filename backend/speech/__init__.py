"""
speech — 봉안당 키오스크 음성 인식 지원 패키지
기반: speech.zip (2026-05-27 최적화)

기능:
- 긴 오디오 청킹 (split_audio_fixed, overlap 지원) — pydub 필요
- silence 기반 VAD (split_by_silence, pydub) — pydub 필요
- faster-whisper 트랜스크라이브 (beam=5, VAD, initial_prompt)
- 세그먼트 단락 병합 (merge_to_paragraphs)
- 용어 교정 (load_glossary — JSON/CSV/dialect-map 통합) — pydub 불필요

pydub 없는 환경에서는 glossary/postprocess만 사용 가능.
pip install pydub 후 오디오 전처리 기능 활성화.
"""

# pydub 의존 없는 모듈은 항상 노출
from .glossary import load_glossary, load_combined_glossary, apply_glossary
from .postprocess import merge_to_paragraphs, postprocess_transcript, clean_transcript

__all__ = [
    "load_glossary", "load_combined_glossary", "apply_glossary",
    "merge_to_paragraphs", "postprocess_transcript", "clean_transcript",
]

# pydub 의존 모듈은 조건부 노출
try:
    from .audio_preprocess import split_audio_fixed, load_audio, AudioChunk
    from .vad import split_by_silence
    __all__ += ["split_audio_fixed", "load_audio", "AudioChunk", "split_by_silence"]
except ImportError:
    pass

# faster-whisper 의존 모듈
try:
    from .whisper_transcriber import FasterWhisperTranscriber, TranscriptSegment
    __all__ += ["FasterWhisperTranscriber", "TranscriptSegment"]
except ImportError:
    pass
