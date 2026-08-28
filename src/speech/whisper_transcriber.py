from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Iterable, List, Optional

from faster_whisper import WhisperModel


@dataclass
class TranscriptSegment:
    source_file: str
    start: float
    end: float
    text: str


class FasterWhisperTranscriber:
    def __init__(
        self,
        model_size: str = "medium",
        device: str = "auto",
        compute_type: str = "auto",
        language: Optional[str] = "ko",
        beam_size: int = 5,
    ) -> None:
        self.model_size = model_size
        self.language = language
        self.beam_size = beam_size
        self.model = WhisperModel(
            model_size,
            device=device,
            compute_type=compute_type,
        )

    def transcribe_file(self, audio_path: str | Path) -> List[TranscriptSegment]:
        path = Path(audio_path)

        segments, info = self.model.transcribe(
            str(path),
            language=self.language,
            beam_size=self.beam_size,
            vad_filter=False,
            word_timestamps=False,
        )

        results: List[TranscriptSegment] = []
        for seg in segments:
            text = (seg.text or "").strip()
            if not text:
                continue
            results.append(
                TranscriptSegment(
                    source_file=str(path),
                    start=float(seg.start),
                    end=float(seg.end),
                    text=text,
                )
            )

        return results

    def transcribe_files(self, audio_paths: Iterable[str | Path]) -> List[TranscriptSegment]:
        all_segments: List[TranscriptSegment] = []
        for path in audio_paths:
            all_segments.extend(self.transcribe_file(path))
        return all_segments
