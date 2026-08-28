"""추모록 남녀노소(아동·성인 여/남·고령) 적응형 STT 서비스.

화자 프로필 분기·추모 도메인 사전: app.services.speaker_profile
실 STT 백엔드(OpenAI / whisper-server)는 운영 단계에서 연결.

우선순위:
1) OpenAI Whisper API
2) 로컬 whisper-server (:3003)
3) 키오스크 elderly-stt.js subprocess
4) transcript_hint + 도메인 사전 후처리 폴백
"""
from __future__ import annotations

import json
import logging
import os
import subprocess
import tempfile
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional

import requests

from app.services.speaker_profile import (
    SpeakerProfile,
    VALID_PROFILES,
    accessibility_notes_for,
    build_stt_prompt,
    detect_speaker_profile as _detect_speaker_profile,
    evaluate_confidence as _evaluate_confidence,
    load_lexicon,
    list_speaker_profiles,
    normalize_profile,
    postprocess_for_profile,
)

logger = logging.getLogger("eruso.guestbook_stt")

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_KIOSK_DIR = _BACKEND_DIR / "kiosk"
_ELDERLY_STT_JS = _KIOSK_DIR / "elderly-stt.js"
_UPLOAD_DIR = _BACKEND_DIR / "uploads" / "guestbook_voice"
_WHISPER_SERVER_URL = os.getenv("WHISPER_SERVER_URL", "http://127.0.0.1:3003/transcribe")

ALLOWED_AUDIO_EXT = {".webm", ".wav", ".mp3", ".m4a", ".ogg", ".aac", ".mp4", ".mpeg", ".mpga"}
MAX_AUDIO_BYTES = 25 * 1024 * 1024  # 25MB (OpenAI Whisper 한도)

# 하위 호환 re-export
detect_speaker_profile = _detect_speaker_profile
evaluate_confidence = _evaluate_confidence


def build_prompt(speaker_profile: SpeakerProfile, dialect_map: dict | None = None) -> str:
    """하위 호환. dialect_map 인자는 무시하고 lexicon 기반 프롬프트를 쓴다."""
    _ = dialect_map
    return build_stt_prompt(speaker_profile)


def postprocess_text(raw: str, speaker_profile: str, dialect_map: dict | None = None) -> tuple[str, list[dict]]:
    """하위 호환 래퍼."""
    _ = dialect_map
    return postprocess_for_profile(raw, speaker_profile, remove_filler=True)


def _speaker_prompts() -> dict[str, str]:
    lex = load_lexicon()
    return {k: (lex.prompt_templates.get(k) or "") for k in VALID_PROFILES}


# SPEAKER_PROMPTS: API/UI에서 참조 (lexicon 템플릿)
SPEAKER_PROMPTS = _speaker_prompts()


@dataclass
class GuestbookSttResult:
    transcript: str = ""
    normalized_text: str = ""
    confidence: float = 0.0
    speaker_profile: str = "auto"
    speaker_profile_source: str = "default"  # form | heuristic | default
    model_used: str = "none"
    audio_filename: Optional[str] = None
    audio_url: Optional[str] = None
    corrections: list[dict] = field(default_factory=list)
    accessibility_notes: list[str] = field(default_factory=list)
    backend: str = "fallback"
    lexicon_version: str = ""
    prompt_preview: str = ""


def _openai_client():
    try:
        from openai import OpenAI
    except ImportError:
        return None
    key = os.getenv("OPENAI_API_KEY", "").strip()
    if not key or key.startswith("sk-proj-REPLACE") or len(key) < 20:
        return None
    return OpenAI(api_key=key)


def save_guestbook_audio(data: bytes, filename: str | None = None) -> tuple[Path, str]:
    """오디오를 uploads/guestbook_voice 에 저장하고 (path, public_url) 반환."""
    _UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    ext = Path(filename or "audio.webm").suffix.lower()
    if ext not in ALLOWED_AUDIO_EXT:
        ext = ".webm"
    name = f"gbv_{uuid.uuid4().hex}{ext}"
    path = _UPLOAD_DIR / name
    path.write_bytes(data)
    return path, f"/uploads/guestbook_voice/{name}"


def _transcribe_openai(audio_path: Path, prompt: str) -> tuple[str, str]:
    client = _openai_client()
    if client is None:
        raise RuntimeError("OpenAI client unavailable (운영 단계에서 OPENAI_API_KEY 연결)")
    with audio_path.open("rb") as f:
        resp = client.audio.transcriptions.create(
            model="whisper-1",
            file=f,
            language="ko",
            prompt=prompt[:800],
        )
    text = (getattr(resp, "text", None) or "").strip()
    if not text:
        raise RuntimeError("OpenAI Whisper empty transcript")
    return text, "openai/whisper-1"


def _transcribe_whisper_server(audio_path: Path, prompt: str) -> tuple[str, str]:
    with audio_path.open("rb") as f:
        files = {"audio": (audio_path.name, f, "application/octet-stream")}
        data = {"prompt": prompt[:800]} if prompt else None
        r = requests.post(_WHISPER_SERVER_URL, files=files, data=data, timeout=120)
    r.raise_for_status()
    payload = r.json()
    if not payload.get("success", True) and payload.get("error"):
        raise RuntimeError(payload["error"])
    text = (payload.get("text") or payload.get("transcript") or "").strip()
    if not text:
        raise RuntimeError("whisper-server empty transcript")
    model = payload.get("model") or "faster-whisper"
    return text, f"whisper-server/{model}"


def _transcribe_elderly_stt_js(audio_path: Path, speaker_profile: str) -> tuple[str, str]:
    if not _ELDERLY_STT_JS.exists():
        raise RuntimeError("elderly-stt.js not found")
    out_path = Path(tempfile.gettempdir()) / f"gb_stt_{uuid.uuid4().hex}.json"
    cmd = [
        "node",
        str(_ELDERLY_STT_JS),
        str(audio_path),
        "--speaker",
        speaker_profile or "auto",
        "--no-filler",
        "--output",
        str(out_path),
    ]
    proc = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        timeout=180,
        cwd=str(_KIOSK_DIR),
        shell=False,
    )
    if proc.returncode != 0 and not out_path.exists():
        raise RuntimeError(proc.stderr[-400:] or "elderly-stt.js failed")

    raw = out_path.read_text(encoding="utf-8") if out_path.exists() else (proc.stdout or "")
    try:
        out_path.unlink(missing_ok=True)
    except Exception:
        pass

    start, end = raw.find("{"), raw.rfind("}")
    if start < 0 or end <= start:
        raise RuntimeError("elderly-stt.js JSON missing")
    data = json.loads(raw[start : end + 1])
    text = (data.get("corrected_text") or data.get("original_text") or "").strip()
    if not text:
        raise RuntimeError("elderly-stt.js empty transcript")
    model = data.get("model_used") or "elderly-stt.js"
    return text, f"kiosk/{model}"


def transcribe_guestbook_audio(
    *,
    audio_bytes: bytes | None = None,
    audio_filename: str | None = None,
    audio_path: Path | str | None = None,
    transcript_hint: str = "",
    speaker_profile: SpeakerProfile = "auto",
    speech_rate: str = "",
    persist_upload: bool = True,
) -> GuestbookSttResult:
    """추모록용 STT. 오디오/키가 없으면 hint + 도메인 사전 후처리 폴백."""
    lex = load_lexicon()
    profile, profile_source = _detect_speaker_profile(
        transcript_hint, speech_rate=speech_rate, hint_profile=speaker_profile
    )
    prompt = build_stt_prompt(profile)

    saved_path: Path | None = None
    audio_url: str | None = None
    work_path: Path | None = None
    temp_path: Path | None = None

    try:
        if audio_path:
            work_path = Path(audio_path)
            if not work_path.exists():
                raise FileNotFoundError(str(work_path))
        elif audio_bytes:
            if len(audio_bytes) > MAX_AUDIO_BYTES:
                raise ValueError(f"오디오는 {MAX_AUDIO_BYTES // (1024 * 1024)}MB 이하여야 합니다.")
            if persist_upload:
                saved_path, audio_url = save_guestbook_audio(audio_bytes, audio_filename)
                work_path = saved_path
            else:
                ext = Path(audio_filename or "audio.webm").suffix.lower() or ".webm"
                if ext not in ALLOWED_AUDIO_EXT:
                    ext = ".webm"
                temp_path = Path(tempfile.gettempdir()) / f"gb_stt_tmp_{uuid.uuid4().hex}{ext}"
                temp_path.write_bytes(audio_bytes)
                work_path = temp_path

        raw_text = ""
        model_used = "none"
        backend = "fallback"

        if work_path is not None:
            errors: list[str] = []
            for name, fn in (
                ("openai", lambda: _transcribe_openai(work_path, prompt)),
                ("whisper-server", lambda: _transcribe_whisper_server(work_path, prompt)),
                ("elderly-stt.js", lambda: _transcribe_elderly_stt_js(work_path, profile)),
            ):
                try:
                    raw_text, model_used = fn()
                    backend = name
                    break
                except Exception as exc:
                    errors.append(f"{name}: {exc}")
                    logger.info("STT backend %s skipped/failed: %s", name, exc)
            if not raw_text:
                logger.info(
                    "실 STT 백엔드 미연결 또는 실패 → 도메인 사전 폴백. (%s)",
                    " | ".join(errors) if errors else "no audio backends",
                )

        if not raw_text:
            raw_text = (transcript_hint or "").strip()
            model_used = "lexicon-fallback" if raw_text else "none"
            backend = "fallback"

        # 1차 인식 후 auto면 휴리스틱 재보정
        if normalize_profile(profile) == "auto" and raw_text:
            detected, src = _detect_speaker_profile(raw_text, speech_rate=speech_rate, hint_profile="auto")
            if detected != "auto":
                profile, profile_source = detected, src

        normalized, corrections = postprocess_for_profile(raw_text, profile, remove_filler=True)
        confidence = _evaluate_confidence(normalized or raw_text)

        return GuestbookSttResult(
            transcript=raw_text,
            normalized_text=normalized or raw_text,
            confidence=confidence,
            speaker_profile=profile,
            speaker_profile_source=profile_source,
            model_used=model_used,
            audio_filename=saved_path.name if saved_path else (audio_filename or (work_path.name if work_path else None)),
            audio_url=audio_url,
            corrections=corrections,
            accessibility_notes=accessibility_notes_for(profile),
            backend=backend,
            lexicon_version=lex.version,
            prompt_preview=prompt[:240],
        )
    finally:
        if temp_path and temp_path.exists():
            try:
                temp_path.unlink()
            except Exception:
                pass


__all__ = [
    "ALLOWED_AUDIO_EXT",
    "MAX_AUDIO_BYTES",
    "SPEAKER_PROMPTS",
    "GuestbookSttResult",
    "build_prompt",
    "detect_speaker_profile",
    "evaluate_confidence",
    "list_speaker_profiles",
    "postprocess_text",
    "save_guestbook_audio",
    "transcribe_guestbook_audio",
]
