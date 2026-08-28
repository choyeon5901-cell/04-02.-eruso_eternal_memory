"""
speech/transcribe_long_audio.py
긴 오디오 파일 STT 통합 함수 + CLI
- 기반: speech.zip/speech/transcribe_long_audio.py
- 통합: dialect-map.json + voice_glossary.csv 자동 연동 (2026-05-27)
- 개선: device=auto, ENHANCED_PROMPT 자동 주입, clean_transcript 후처리
"""
from __future__ import annotations

import argparse
import json
import logging
import os
from pathlib import Path
from typing import List, Optional

from .audio_preprocess import split_audio_fixed
from .glossary import load_glossary, load_combined_glossary
from .postprocess import postprocess_transcript, clean_transcript
from .vad import split_by_silence
from .whisper_transcriber import FasterWhisperTranscriber

logger = logging.getLogger("eruso.transcribe_long")

# 기본 데이터 파일 경로 (backend/kiosk/ 기준)
_KIOSK_DIR      = Path(__file__).parent.parent / "kiosk"
_DIALECT_MAP    = _KIOSK_DIR / "dialect-map.json"
_VOICE_GLOSSARY = _KIOSK_DIR / "voice_glossary.csv"


def _build_prompt(dialect_map_path: Optional[Path] = None) -> str:
    """dialect-map.json의 initial_prompt_hint로 Whisper 도메인 프롬프트 강화."""
    base = (
        "봉안함 봉안당 위패 유골함 기일 제삿날 사십구재 천도재 참배 예약 안치실 추모관 납골당 "
        "어머니 아버지 할머니 할아버지 어무이 아바이 할매 할배 "
        "봉안함이 어디있어 기일이 언제예요 화장실이 어디에요 직원 불러주세요"
    )
    p = dialect_map_path or _DIALECT_MAP
    try:
        dm = json.loads(Path(p).read_text(encoding="utf-8"))
        hint = dm.get("initial_prompt_hint", "")
        if hint:
            return base + " 다음 용어를 반드시 정확히 인식하세요: " + hint
    except Exception:
        pass
    return base


def transcribe_long_audio(
    audio_path:        str | Path,
    output_dir:        str | Path = "outputs/transcripts",
    model_size:        str = "medium",
    language:          Optional[str] = "ko",
    chunk_seconds:     int = 60,
    overlap_seconds:   int = 2,
    use_vad:           bool = True,
    glossary_path:     Optional[str | Path] = None,
    device:            str = "auto",
    compute_type:      str = "auto",
    dialect_map_path:  Optional[str | Path] = None,
    csv_glossary_path: Optional[str | Path] = None,
) -> dict:
    """
    긴 오디오 파일 전체 STT 파이프라인.
    chunk → VAD → whisper → 단락 병합 → glossary 교정
    """
    audio_path = Path(audio_path)
    output_dir = Path(output_dir)
    work_dir   = output_dir / "_work" / audio_path.stem
    chunk_dir  = work_dir / "chunks"
    vad_dir    = work_dir / "vad"
    output_dir.mkdir(parents=True, exist_ok=True)

    # 1) 청킹
    chunks = split_audio_fixed(
        audio_path=audio_path,
        output_dir=chunk_dir,
        chunk_seconds=chunk_seconds,
        overlap_seconds=overlap_seconds,
    )

    # 2) VAD 분할
    recognition_files: List[Path] = []
    if use_vad:
        for chunk in chunks:
            recognition_files.extend(split_by_silence(chunk.path, vad_dir))
    else:
        recognition_files = [chunk.path for chunk in chunks]

    # 3) 도메인 프롬프트 빌드
    dm_path = dialect_map_path or (_DIALECT_MAP if _DIALECT_MAP.exists() else None)
    prompt  = _build_prompt(dm_path)

    # 4) 트랜스크라이브
    transcriber = FasterWhisperTranscriber(
        model_size=model_size,
        language=language,
        device=device,
        compute_type=compute_type,
        beam_size=5,
        best_of=5,
        temperature=0.0,
        condition_on_previous_text=True,
        initial_prompt=prompt,
        vad_filter=False,      # 이미 VAD 분할 완료
        no_speech_threshold=0.6,
    )
    segments = transcriber.transcribe_files(recognition_files)

    # 5) 용어 교정 사전 로드 (dialect-map + CSV 통합)
    if glossary_path:
        glossary = load_glossary(glossary_path)
    else:
        csv_p = csv_glossary_path or (_VOICE_GLOSSARY if _VOICE_GLOSSARY.exists() else None)
        glossary = load_combined_glossary(
            dialect_map_path=dm_path,
            csv_path=csv_p,
        )

    # 6) 후처리: 단락 병합 → glossary 교정 → clean
    raw_texts  = [s.text for s in segments]
    final_text = postprocess_transcript(raw_texts, glossary=glossary, max_paragraph_chars=700)
    final_text = clean_transcript(final_text)

    # 7) 결과 저장
    txt_path  = output_dir / f"{audio_path.stem}.transcript.txt"
    json_path = output_dir / f"{audio_path.stem}.segments.json"

    txt_path.write_text(final_text, encoding="utf-8")
    json_path.write_text(
        json.dumps({
            "audio_path":       str(audio_path),
            "model_size":       model_size,
            "language":         language,
            "use_vad":          use_vad,
            "chunk_seconds":    chunk_seconds,
            "overlap_seconds":  overlap_seconds,
            "files_processed":  [str(p) for p in recognition_files],
            "segments": [{
                "source_file": s.source_file,
                "start": s.start, "end": s.end,
                "text": s.text, "confidence": s.confidence,
            } for s in segments],
            "glossary_entries": len(glossary),
            "transcript_path":  str(txt_path),
        }, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    logger.info(f"전사 완료: {len(segments)}개 세그먼트 → {txt_path}")
    return {
        "transcript_path": str(txt_path),
        "segments_path":   str(json_path),
        "text":            final_text,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="긴 오디오 전사 (봉안당 키오스크 특화)")
    parser.add_argument("--audio-path",        required=True)
    parser.add_argument("--output-dir",        default="outputs/transcripts")
    parser.add_argument("--model-size",        default="medium")
    parser.add_argument("--language",          default="ko")
    parser.add_argument("--device",            default="auto")
    parser.add_argument("--compute-type",      default="auto")
    parser.add_argument("--chunk-seconds",     type=int, default=60)
    parser.add_argument("--overlap-seconds",   type=int, default=2)
    parser.add_argument("--no-vad",            action="store_true")
    parser.add_argument("--glossary-path",     default=None)
    parser.add_argument("--dialect-map-path",  default=None)

    args = parser.parse_args()

    result = transcribe_long_audio(
        audio_path=args.audio_path,
        output_dir=args.output_dir,
        model_size=args.model_size,
        language=args.language or None,
        chunk_seconds=args.chunk_seconds,
        overlap_seconds=args.overlap_seconds,
        use_vad=not args.no_vad,
        glossary_path=args.glossary_path,
        device=args.device,
        compute_type=args.compute_type,
        dialect_map_path=args.dialect_map_path,
    )

    print(f"전사 저장: {result['transcript_path']}")
    print(f"세그먼트: {result['segments_path']}")


if __name__ == "__main__":
    main()
