from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import List

from .audio_preprocess import split_audio_fixed
from .glossary import load_glossary
from .postprocess import postprocess_transcript
from .vad import split_by_silence
from .whisper_transcriber import FasterWhisperTranscriber


def transcribe_long_audio(
    audio_path: str | Path,
    output_dir: str | Path = "outputs/transcripts",
    model_size: str = "medium",
    language: str | None = "ko",
    chunk_seconds: int = 60,
    overlap_seconds: int = 2,
    use_vad: bool = True,
    glossary_path: str | Path | None = None,
    device: str = "cpu",
    compute_type: str = "int8",
) -> dict:
    audio_path = Path(audio_path)
    output_dir = Path(output_dir)
    work_dir = output_dir / "_work" / audio_path.stem
    chunk_dir = work_dir / "chunks"
    vad_dir = work_dir / "vad"

    output_dir.mkdir(parents=True, exist_ok=True)

    chunks = split_audio_fixed(
        audio_path=audio_path,
        output_dir=chunk_dir,
        chunk_seconds=chunk_seconds,
        overlap_seconds=overlap_seconds,
    )

    recognition_files: List[Path] = []

    if use_vad:
        for chunk in chunks:
            recognition_files.extend(split_by_silence(chunk.path, vad_dir))
    else:
        recognition_files = [chunk.path for chunk in chunks]

    transcriber = FasterWhisperTranscriber(
        model_size=model_size,
        language=language,
        device=device,
        compute_type=compute_type,
    )

    segments = transcriber.transcribe_files(recognition_files)

    raw_texts = [s.text for s in segments]
    glossary = load_glossary(glossary_path)
    final_text = postprocess_transcript(raw_texts, glossary=glossary)

    txt_path = output_dir / f"{audio_path.stem}.transcript.txt"
    json_path = output_dir / f"{audio_path.stem}.segments.json"

    txt_path.write_text(final_text, encoding="utf-8")

    json_path.write_text(
        json.dumps(
            {
                "audio_path": str(audio_path),
                "model_size": model_size,
                "language": language,
                "use_vad": use_vad,
                "chunk_seconds": chunk_seconds,
                "overlap_seconds": overlap_seconds,
                "files_processed": [str(p) for p in recognition_files],
                "segments": [s.__dict__ for s in segments],
                "transcript_path": str(txt_path),
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    return {
        "transcript_path": str(txt_path),
        "segments_path": str(json_path),
        "text": final_text,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Long audio transcription with faster-whisper.")
    parser.add_argument("--audio-path", required=True, help="Input audio file path.")
    parser.add_argument("--output-dir", default="outputs/transcripts", help="Output directory.")
    parser.add_argument("--model-size", default="medium", help="tiny/base/small/medium/large-v3")
    parser.add_argument("--language", default="ko", help="Language code, e.g. ko, en. Use empty string for auto.")
    parser.add_argument("--device", default="cpu", help="cpu or cuda")
    parser.add_argument("--compute-type", default="int8", help="int8, int8_float16, float16, float32")
    parser.add_argument("--chunk-seconds", type=int, default=60)
    parser.add_argument("--overlap-seconds", type=int, default=2)
    parser.add_argument("--no-vad", action="store_true")
    parser.add_argument("--glossary-path", default=None)

    args = parser.parse_args()

    language = args.language if args.language else None

    result = transcribe_long_audio(
        audio_path=args.audio_path,
        output_dir=args.output_dir,
        model_size=args.model_size,
        language=language,
        chunk_seconds=args.chunk_seconds,
        overlap_seconds=args.overlap_seconds,
        use_vad=not args.no_vad,
        glossary_path=args.glossary_path,
        device=args.device,
        compute_type=args.compute_type,
    )

    print(f"Transcript saved: {result['transcript_path']}")
    print(f"Segments saved: {result['segments_path']}")


if __name__ == "__main__":
    main()
