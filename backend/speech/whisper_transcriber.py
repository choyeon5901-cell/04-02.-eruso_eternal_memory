"""
speech/whisper_transcriber.py
faster-whisper 트랜스크라이버
- 기반: speech.zip/speech/whisper_transcriber.py
- 통합: whisper-server.py의 beam_size=5/best_of=5/vad_filter/initial_prompt/no_speech_threshold (2026-05-27)
- 개선: device=auto (CUDA 자동 감지), initial_prompt 지원
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable, List, Optional

logger = logging.getLogger("eruso.whisper")


@dataclass
class TranscriptSegment:
    source_file: str
    start:       float
    end:         float
    text:        str
    avg_logprob: Optional[float] = None
    confidence:  float = 0.0


def _resolve_device_compute(device: str, compute_type: str):
    """
    device='auto' 일 때 CUDA 가용 시 자동 전환
    compute_type='auto' 일 때 device에 따라 int8(cpu) / float16(cuda)
    torch 없이 ctranslate2로 직접 CUDA 감지 (torch CPU 버전 오감지 방지)
    """
    if device == "auto":
        try:
            import ctranslate2
            n = ctranslate2.get_cuda_device_count()
            device = "cuda" if n > 0 else "cpu"
        except Exception:
            try:
                import torch
                device = "cuda" if torch.cuda.is_available() else "cpu"
            except ImportError:
                device = "cpu"
    if compute_type == "auto":
        compute_type = "int8" if device == "cpu" else "float16"
    return device, compute_type


class FasterWhisperTranscriber:
    """
    faster-whisper 기반 STT 트랜스크라이버.
    - beam_size=5, best_of=5 (whisper-server.py 검증값)
    - initial_prompt: 봉안당 도메인 핫워드 주입
    - vad_filter: faster-whisper 내장 VAD (기본 True)
    - no_speech_threshold=0.6
    """

    def __init__(
        self,
        model_size:                  str   = "medium",
        device:                      str   = "auto",
        compute_type:                str   = "auto",
        language:                    Optional[str] = "ko",
        beam_size:                   int   = 5,
        best_of:                     int   = 5,
        temperature:                 float = 0.0,
        condition_on_previous_text:  bool  = True,
        initial_prompt:              Optional[str] = None,
        vad_filter:                  bool  = True,
        no_speech_threshold:         float = 0.6,
        vad_parameters:              dict  = None,
        num_workers:                 int   = 2,
    ) -> None:
        self.language                   = language
        self.beam_size                  = beam_size
        self.best_of                    = best_of
        self.temperature                = temperature
        self.condition_on_previous_text = condition_on_previous_text
        self.initial_prompt             = initial_prompt
        self.vad_filter                 = vad_filter
        self.no_speech_threshold        = no_speech_threshold
        self.vad_parameters             = vad_parameters or {
            "min_silence_duration_ms": 800,
            "speech_pad_ms": 1200,
            "threshold": 0.3,
            "min_speech_duration_ms": 100,
        }

        resolved_device, resolved_compute = _resolve_device_compute(device, compute_type)
        logger.info(
            f"[Whisper] 모델 로드: {model_size} / {resolved_device} / {resolved_compute}"
        )

        from faster_whisper import WhisperModel
        self.model = WhisperModel(
            model_size,
            device=resolved_device,
            compute_type=resolved_compute,
            num_workers=num_workers,
        )

    def transcribe_file(self, audio_path: str | Path) -> List[TranscriptSegment]:
        path = Path(audio_path)

        segments_gen, info = self.model.transcribe(
            str(path),
            language=self.language,
            beam_size=self.beam_size,
            best_of=self.best_of,
            temperature=self.temperature,
            condition_on_previous_text=self.condition_on_previous_text,
            initial_prompt=self.initial_prompt or None,
            vad_filter=self.vad_filter,
            vad_parameters=self.vad_parameters if self.vad_filter else {},
            word_timestamps=False,
            no_speech_threshold=self.no_speech_threshold,
        )

        results: List[TranscriptSegment] = []
        for seg in segments_gen:
            text = (seg.text or "").strip()
            if not text:
                continue
            avg_lp = getattr(seg, "avg_logprob", None)
            conf   = max(0.0, min(1.0, 1.0 + avg_lp)) if avg_lp is not None else 0.0
            results.append(TranscriptSegment(
                source_file=str(path),
                start=float(seg.start),
                end=float(seg.end),
                text=text,
                avg_logprob=avg_lp,
                confidence=conf,
            ))

        return results

    def transcribe_files(self, audio_paths: Iterable[str | Path]) -> List[TranscriptSegment]:
        all_segments: List[TranscriptSegment] = []
        for p in audio_paths:
            all_segments.extend(self.transcribe_file(p))
        return all_segments
