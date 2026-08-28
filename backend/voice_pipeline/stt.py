"""
voice_pipeline/stt.py
봉안당 키오스크 STT 엔진
- 기반: eruso_voice_pipeline_upgrade/stt.py
- 통합: kiosk-pipeline.js의 로컬 whisper-server(3003) 우선 + gsk 클라우드 폴백 패턴
- 개선: beam_size/best_of/condition_on_previous_text/initial_prompt 활성화 (2026-05-27)
"""
from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import List, Optional

from .config import VoicePipelineConfig
from .models import SttResult, SttSegment

logger = logging.getLogger("eruso.stt")


# ── faster-whisper 직접 사용 (로컬 Python 환경) ────────────────────────────

class SttEngine:
    """
    faster-whisper 기반 STT 엔진.
    config.py에서 beam_size/best_of/VAD 파라미터를 읽어 dialect-map.json과 연동.
    """

    def __init__(self, config: VoicePipelineConfig) -> None:
        self.config = config
        self._model = None  # lazy load

    def _get_model(self):
        if self._model is None:
            try:
                from faster_whisper import WhisperModel
                logger.info(f"[STT] faster-whisper 모델 로드: {self.config.model_size} / {self.config.device} / {self.config.compute_type}")
                self._model = WhisperModel(
                    self.config.model_size,
                    device=self.config.device,
                    compute_type=self.config.compute_type,
                )
            except ImportError:
                logger.warning("[STT] faster-whisper 미설치. 로컬 STT 불가.")
                self._model = None
        return self._model

    def _prepare_audio_files(self, audio_path: Path) -> List[Path]:
        """오디오 전처리: chunk 분할 + VAD."""
        try:
            from speech.audio_preprocess import split_audio_fixed
            from speech.vad import split_by_silence

            work_dir  = Path(self.config.output_dir) / "_work" / audio_path.stem
            chunk_dir = work_dir / "chunks"
            vad_dir   = work_dir / "vad"

            chunks = split_audio_fixed(
                audio_path=audio_path,
                output_dir=chunk_dir,
                chunk_seconds=self.config.chunk_seconds,
                overlap_seconds=self.config.overlap_seconds,
            )

            if self.config.use_vad:
                files: List[Path] = []
                for chunk in chunks:
                    files.extend(
                        split_by_silence(
                            chunk.path, vad_dir,
                            min_silence_len=self.config.min_silence_len,
                            silence_thresh=self.config.silence_thresh,
                        )
                    )
                return files

            return [chunk.path for chunk in chunks]

        except (ImportError, Exception) as e:
            logger.debug(f"[STT] 오디오 전처리 스킵 (폴백): {e}")
            return [audio_path]

    def transcribe(self, audio_path: str | Path) -> SttResult:
        audio_path = Path(audio_path)
        model = self._get_model()

        if model is None:
            return SttResult(
                audio_path=str(audio_path),
                language=self.config.language,
                raw_text="",
                segments=[],
                model_used="none",
                confidence=0.0,
            )

        audio_files = self._prepare_audio_files(audio_path)
        all_segments: List[SttSegment] = []

        for path in audio_files:
            try:
                # zip의 beam_size/best_of/condition_on_previous_text 활성화
                segments_gen, info = model.transcribe(
                    str(path),
                    language=self.config.language,
                    beam_size=self.config.beam_size,
                    best_of=self.config.best_of,
                    temperature=self.config.temperature,
                    condition_on_previous_text=self.config.condition_on_previous_text,
                    initial_prompt=self.config.initial_prompt or None,
                    vad_filter=False,
                    word_timestamps=False,
                )
                for seg in segments_gen:
                    text = (seg.text or "").strip()
                    if not text:
                        continue
                    all_segments.append(SttSegment(
                        start=float(seg.start),
                        end=float(seg.end),
                        text=text,
                        avg_logprob=getattr(seg, "avg_logprob", None),
                        no_speech_prob=getattr(seg, "no_speech_prob", None),
                    ))
            except Exception as e:
                logger.error(f"[STT] 세그먼트 처리 오류: {e}")

        raw_text  = " ".join(s.text for s in all_segments).strip()
        confidence = _eval_confidence(raw_text)

        logger.info(f"[STT] 완료: \"{raw_text[:60]}\" (conf={confidence:.2f})")

        return SttResult(
            audio_path=str(audio_path),
            language=self.config.language,
            raw_text=raw_text,
            segments=all_segments,
            model_used=f"faster-whisper/{self.config.model_size}",
            confidence=confidence,
        )


# ── 신뢰도 평가 (kiosk-pipeline.js _evalConfidence 이식) ────────────────────

def _eval_confidence(text: str) -> float:
    """
    휴리스틱 신뢰도 평가.
    - 한국어 비율 / 길이 / 반복패턴 / 도메인 어휘 가중
    """
    if not text or len(text) < 2:
        return 0.0

    score = 1.0
    kor   = len([c for c in text if "\uAC00" <= c <= "\uD7AF"])
    total = len(text.replace(" ", "")) or 1

    if kor / total < 0.3:
        score -= 0.35
    if len(text) < 4:
        score -= 0.3
    if re.search(r"(.)\1{4,}", text):
        score -= 0.3

    domain_words = ["봉안", "추모", "위패", "기일", "참배", "고인", "유골", "납골", "안치", "어머니", "아버지"]
    if any(w in text for w in domain_words):
        score += 0.1

    return max(0.0, min(1.0, score))


import re
