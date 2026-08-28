from __future__ import annotations

from pathlib import Path
from typing import List

from pydub import AudioSegment
from pydub.silence import detect_nonsilent


def split_by_silence(
    audio_path: str | Path,
    output_dir: str | Path,
    min_silence_len: int = 700,
    silence_thresh: int = -40,
    keep_silence: int = 250,
    min_segment_ms: int = 1000,
) -> List[Path]:
    """Split audio into non-silent segments.

    This is a lightweight VAD-like method based on pydub silence detection.
    For production-grade VAD, replace this with silero-vad or webrtcvad.
    """
    src = Path(audio_path)
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    audio = AudioSegment.from_file(src).set_channels(1).set_frame_rate(16000)

    ranges = detect_nonsilent(
        audio,
        min_silence_len=min_silence_len,
        silence_thresh=silence_thresh,
        seek_step=10,
    )

    if not ranges:
        # No detected speech; keep the original chunk.
        fallback = out / f"{src.stem}_vad_000.wav"
        audio.export(fallback, format="wav")
        return [fallback]

    segment_paths: List[Path] = []

    for i, (start, end) in enumerate(ranges):
        start = max(0, start - keep_silence)
        end = min(len(audio), end + keep_silence)

        if end - start < min_segment_ms:
            continue

        segment = audio[start:end]
        segment_path = out / f"{src.stem}_vad_{i:03d}_{start}_{end}.wav"
        segment.export(segment_path, format="wav")
        segment_paths.append(segment_path)

    if not segment_paths:
        fallback = out / f"{src.stem}_vad_000.wav"
        audio.export(fallback, format="wav")
        return [fallback]

    return segment_paths
