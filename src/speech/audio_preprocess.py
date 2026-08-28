from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import List

from pydub import AudioSegment
from pydub.effects import normalize


@dataclass
class AudioChunk:
    index: int
    path: Path
    start_ms: int
    end_ms: int


def load_audio(audio_path: str | Path) -> AudioSegment:
    path = Path(audio_path)
    if not path.exists():
        raise FileNotFoundError(f"Audio file not found: {path}")

    audio = AudioSegment.from_file(path)
    audio = audio.set_channels(1)
    audio = audio.set_frame_rate(16000)
    audio = normalize(audio)
    return audio


def split_audio_fixed(
    audio_path: str | Path,
    output_dir: str | Path,
    chunk_seconds: int = 60,
    overlap_seconds: int = 2,
) -> List[AudioChunk]:
    """Split long audio into fixed-size WAV chunks.

    overlap_seconds helps reduce context loss at chunk boundaries.
    """
    if chunk_seconds <= 0:
        raise ValueError("chunk_seconds must be greater than 0")
    if overlap_seconds < 0:
        raise ValueError("overlap_seconds must be 0 or greater")
    if overlap_seconds >= chunk_seconds:
        raise ValueError("overlap_seconds must be smaller than chunk_seconds")

    audio = load_audio(audio_path)
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    chunk_ms = chunk_seconds * 1000
    overlap_ms = overlap_seconds * 1000
    step_ms = chunk_ms - overlap_ms

    chunks: List[AudioChunk] = []
    start = 0
    idx = 0

    while start < len(audio):
        end = min(start + chunk_ms, len(audio))
        chunk = audio[start:end]

        chunk_path = out / f"chunk_{idx:05d}_{start}_{end}.wav"
        chunk.export(chunk_path, format="wav")

        chunks.append(AudioChunk(index=idx, path=chunk_path, start_ms=start, end_ms=end))

        if end >= len(audio):
            break
        start += step_ms
        idx += 1

    return chunks
