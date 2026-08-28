import base64
import json
import random
import sys
import os
import re
import shutil
import subprocess
import urllib.error
import urllib.request
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

try:
    from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps, ImageStat
except ImportError:  # pragma: no cover - Pillow is available in the target runtime.
    Image = None
    ImageDraw = None
    ImageEnhance = None
    ImageFilter = None
    ImageOps = None
    ImageStat = None

from app.services.memorial_ai import (
    analyze_memorial_text,
    build_face_restoration_mvp,
    build_restoration_from_assets,
    build_restoration_module,
    build_voice_synthesis_profile,
    build_location_guidance,
    generate_memorial_content,
    search_memorial_places,
    suggest_related_keywords,
    transcribe_elder_voice,
)
from app.services.avatar_engine import DIFFUSION_3DGS_PROVIDERS, HEYGEN_PROVIDERS, generate_with_avatar_engine, get_avatar_engine_provider
from app.services.avatar_pricing import build_avatar_pricing_policy, estimate_avatar_generation_pricing
from app.services.content_pack import build_multimedia_memorial_pack
from app.db import get_db
from app.models.memorial_room import MemorialRoom
from app.models.memorial_restoration_asset import MemorialRestorationAsset

try:
    from app.models.ai_video_asset import AiVideoAsset
except ImportError:  # 프로젝트에 모델 파일명이 다를 수 있어 기존 기능은 유지합니다.
    try:
        from app.models.ai_video_asset import AIVideoAsset as AiVideoAsset
    except ImportError:
        AiVideoAsset = None


router = APIRouter(
    prefix="/api/assistive",
    tags=["AssistiveFeatures"],
)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKEND_DIR = os.path.dirname(BASE_DIR)

UPLOAD_ROOT_DIR = os.path.join(BACKEND_DIR, "uploads")
RESTORATION_UPLOAD_DIR = os.path.join(UPLOAD_ROOT_DIR, "restoration")
AI_VIDEO_UPLOAD_DIR = os.path.join(UPLOAD_ROOT_DIR, "ai-video")
AI_VIDEO_PUBLIC_PREFIX = "/uploads/ai-video"




def load_backend_env(force: bool = False) -> None:
    env_path = os.path.join(BACKEND_DIR, ".env")
    if not os.path.exists(env_path):
        return

    with open(env_path, "r", encoding="utf-8") as env_file:
        for raw_line in env_file:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and (force or key not in os.environ):
                os.environ[key] = value


load_backend_env()




def _safe_public_upload_url(url: str | None) -> str:
    """프론트 video/audio 태그에서 바로 붙여 쓸 수 있도록 /uploads 형태로 정규화합니다."""
    if not url:
        return ""
    normalized = str(url).strip().replace("\\", "/")
    if normalized.startswith("http://") or normalized.startswith("https://"):
        return normalized
    if normalized.startswith("/"):
        return normalized
    return f"/{normalized}"


def _public_upload_path_candidates(url: str | None) -> list[str]:
    """
    DB에 저장된 /uploads/... 또는 uploads/... URL을 실제 파일 경로 후보로 변환합니다.

    1순위: backend/uploads  - FastAPI StaticFiles가 제공하는 표준 위치
    2순위: backend/app/uploads - 이전 코드에서 잘못 저장됐을 수 있는 legacy 위치
    """
    if not url:
        return []

    normalized = str(url).strip().replace("\\", "/")
    if not normalized or normalized.startswith("http://") or normalized.startswith("https://"):
        return []

    relative = normalized.lstrip("/")
    if not relative.startswith("uploads/"):
        return []

    return [
        os.path.join(BACKEND_DIR, relative.replace("/", os.sep)),
        os.path.join(BASE_DIR, relative.replace("/", os.sep)),
    ]


def _public_upload_url_to_path(url: str | None) -> str | None:
    """
    /uploads/... URL을 실제 파일 경로로 변환합니다.

    중요:
    - 브라우저는 main.py의 StaticFiles 설정 때문에 backend/uploads 아래 파일만 볼 수 있습니다.
    - 과거 코드가 backend/app/uploads에 만든 파일은 여기서 backend/uploads로 복사해 공개 경로를 맞춥니다.
    """
    candidates = _public_upload_path_candidates(url)
    if not candidates:
        return None

    primary_path = candidates[0]
    legacy_path = candidates[1] if len(candidates) > 1 else None

    if os.path.exists(primary_path):
        return primary_path

    if legacy_path and os.path.exists(legacy_path):
        os.makedirs(os.path.dirname(primary_path), exist_ok=True)
        try:
            shutil.copyfile(legacy_path, primary_path)
            return primary_path
        except OSError:
            return legacy_path

    # 아직 파일이 없어도 쓰기 경로가 필요한 경우 backend/uploads 기준을 기본으로 사용합니다.
    return primary_path


def resolve_upload_path(url: str | None) -> str | None:
    """
    외부 호출용 별칭 함수.
    /uploads/test.jpg 같은 public URL을 backend/uploads/test.jpg 실제 경로로 바꿉니다.
    """
    return _public_upload_url_to_path(url)


def _public_upload_file_exists(url: str | None) -> bool:
    path = _public_upload_url_to_path(url)
    return bool(path and os.path.exists(path))


def _set_model_value_if_exists(model: Any, field_name: str, value: Any) -> None:
    if hasattr(model, field_name):
        setattr(model, field_name, value)


def _serialize_ai_video_asset(asset: Any) -> dict:
    fields = [
        "id",
        "memorial_room_id",
        "source_image_url",
        "source_voice_url",
        "generated_voice_url",
        "generated_video_url",
        "face_age_group",
        "face_gender_hint",
        "face_mood",
        "selected_voice_profile",
        "narration_text",
        "subtitle_url",
        "bgm_url",
        "generation_status",
        "consent_checked",
        "created_at",
        "updated_at",
    ]
    result = {}
    for field in fields:
        if hasattr(asset, field):
            value = getattr(asset, field)
            result[field] = value.isoformat() if hasattr(value, "isoformat") else value
    return result


def analyze_photo_voice_hints(image_path: str | None) -> dict:
    """
    무거운 얼굴 인식 모델 없이 MVP에서 안전하게 쓸 수 있는 사진 분위기 분석입니다.
    실제 나이/성별을 단정하지 않고, 밝기/대비/채도 기반으로 음성 톤만 추천합니다.
    """
    hints = {
        "face_age_group": "unknown",
        "face_gender_hint": "unknown",
        "face_mood": "calm",
        "selected_voice_profile": "ko-KR-warm-calm-auto",
        "analysis_note": "MVP 안전 분석: 얼굴 신원/나이/성별을 단정하지 않고 사진 톤과 분위기만 기준으로 음성을 추천했습니다.",
    }

    if Image is None or not image_path or not os.path.exists(image_path):
        hints["analysis_note"] = "이미지 파일을 확인하지 못해 기본 차분한 음성 프로필을 적용했습니다."
        return hints

    try:
        image = _open_restoration_image(image_path)
        thumbnail = ImageOps.fit(image, (256, 256))
        stat = ImageStat.Stat(thumbnail)
        r, g, b = stat.mean[:3]
        brightness = (r + g + b) / 3
        color_gap = max(r, g, b) - min(r, g, b)
        warmth = r - b

        if brightness < 80:
            hints["face_mood"] = "solemn"
            hints["selected_voice_profile"] = "ko-KR-low-calm-auto"
        elif brightness > 185 and warmth > 8:
            hints["face_mood"] = "warm"
            hints["selected_voice_profile"] = "ko-KR-warm-soft-auto"
        elif color_gap < 18:
            hints["face_mood"] = "classic"
            hints["selected_voice_profile"] = "ko-KR-gentle-classic-auto"
        else:
            hints["face_mood"] = "calm"
            hints["selected_voice_profile"] = "ko-KR-warm-calm-auto"

        hints["image_tone"] = {
            "brightness": round(brightness, 2),
            "warmth": round(warmth, 2),
            "color_gap": round(color_gap, 2),
        }
    except Exception as error:
        hints["analysis_note"] = f"사진 분위기 분석 중 오류가 있어 기본 음성 프로필을 적용했습니다: {str(error)}"

    return hints


def _write_basic_srt(narration_text: str, duration_seconds: float, room_id: int | None = None) -> dict | None:
    text = re.sub(r"\s+", " ", narration_text or "").strip()
    if not text:
        return None

    os.makedirs(AI_VIDEO_UPLOAD_DIR, exist_ok=True)
    filename = f"subtitle_room_{room_id or 'unknown'}_{uuid4()}.srt"
    filepath = os.path.join(AI_VIDEO_UPLOAD_DIR, filename)

    duration_seconds = max(4.0, float(duration_seconds or 4.0))
    end_seconds = int(duration_seconds)
    millis = int((duration_seconds - end_seconds) * 1000)
    end_time = f"00:00:{end_seconds:02d},{millis:03d}"

    with open(filepath, "w", encoding="utf-8") as subtitle_file:
        subtitle_file.write(f"1\n00:00:00,000 --> {end_time}\n{text}\n")

    return {
        "url": f"{AI_VIDEO_PUBLIC_PREFIX}/{filename}",
        "filepath": filepath,
    }


def create_ai_video_preview_from_asset(asset: Any) -> dict:
    """
    ai_video_assets DB 레코드를 기준으로 실제 MP4 파일을 생성합니다.
    기존 restoration/avatar 기능은 건드리지 않고, 별도 MVP 생성 루트를 추가합니다.
    """
    room_id = getattr(asset, "memorial_room_id", None)
    narration_text = (getattr(asset, "narration_text", "") or "").strip()
    source_image_url = getattr(asset, "source_image_url", None)
    source_voice_url = getattr(asset, "source_voice_url", None)
    consent_checked = bool(getattr(asset, "consent_checked", False))

    os.makedirs(AI_VIDEO_UPLOAD_DIR, exist_ok=True)

    image_path = _public_upload_url_to_path(source_image_url)
    source_voice_path = _public_upload_url_to_path(source_voice_url) if consent_checked else None
    photo_hints = analyze_photo_voice_hints(image_path)

    driven_audio = None
    generated_tts_audio = None
    tts_attempts = {}

    if narration_text:
        language = detect_script_language(narration_text)
        normalized_text = normalize_lipsync_script(narration_text, language)
        openai_tts_audio = create_openai_tts_audio(normalized_text, language, room_id)
        tts_attempts["openai_tts"] = {k: v for k, v in (openai_tts_audio or {}).items() if k != "filepath"}

        if openai_tts_audio and openai_tts_audio.get("status") == "completed":
            generated_tts_audio = openai_tts_audio
        else:
            windows_tts_audio = create_windows_tts_audio(normalized_text, language, room_id)
            tts_attempts["windows_tts"] = {k: v for k, v in (windows_tts_audio or {}).items() if k != "filepath"}
            if windows_tts_audio and windows_tts_audio.get("status") == "completed":
                generated_tts_audio = windows_tts_audio

    if generated_tts_audio and generated_tts_audio.get("status") == "completed":
        driven_audio = generated_tts_audio
    elif source_voice_path and os.path.exists(source_voice_path):
        driven_audio = {
            "status": "completed",
            "provider": "uploaded_reference_voice",
            "url": _safe_public_upload_url(source_voice_url),
            "filepath": source_voice_path,
            "audio_features": extract_audio_features(source_voice_path),
        }

    audio_duration = _asset_duration_seconds(driven_audio)
    duration_seconds = max(6.0, audio_duration or 8.0)
    subtitle = _write_basic_srt(narration_text, duration_seconds, room_id)

    output_filename = f"preview_room_{room_id or 'unknown'}_{uuid4()}.mp4"
    output_path = os.path.join(AI_VIDEO_UPLOAD_DIR, output_filename)
    video_url = f"{AI_VIDEO_PUBLIC_PREFIX}/{output_filename}"

    ffmpeg_binary = os.getenv("FFMPEG_BINARY", "ffmpeg").strip() or "ffmpeg"
    if shutil.which(ffmpeg_binary) is None and not os.path.exists(ffmpeg_binary):
        return {
            "status": "missing_dependency",
            "provider": "local_ffmpeg",
            "error": "ffmpeg executable not found.",
            "action_required": "Install ffmpeg or set FFMPEG_BINARY in backend/.env.",
            "photo_hints": photo_hints,
            "generated_tts_audio": {k: v for k, v in (generated_tts_audio or {}).items() if k != "filepath"},
            "tts_attempts": tts_attempts,
        }

    if image_path and os.path.exists(image_path):
        command = [
            ffmpeg_binary,
            "-y",
            "-loop",
            "1",
            "-t",
            str(round(duration_seconds, 2)),
            "-i",
            image_path,
        ]
    else:
        command = [
            ffmpeg_binary,
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"color=c=0xf4f1ec:s=1280x720:d={round(duration_seconds, 2)}",
        ]

    audio_url = None
    if driven_audio and driven_audio.get("filepath") and os.path.exists(driven_audio["filepath"]):
        command.extend(["-i", driven_audio["filepath"]])
        audio_url = _safe_public_upload_url(driven_audio.get("url"))

    video_filter = (
        "scale=1280:720:force_original_aspect_ratio=decrease,"
        "pad=1280:720:(ow-iw)/2:(oh-ih)/2,"
        "zoompan=z='min(zoom+0.0009,1.08)':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)',"
        "format=yuv420p"
    )

    command.extend(["-vf", video_filter, "-c:v", "libx264", "-r", "30"])
    if audio_url:
        command.extend(["-c:a", "aac", "-shortest"])
    else:
        command.extend(["-an"])

    command.extend(["-movflags", "+faststart", output_path])

    try:
        completed = subprocess.run(
            command,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=120,
            check=False,
        )
    except (OSError, subprocess.SubprocessError) as error:
        return {
            "status": "provider_error",
            "provider": "local_ffmpeg",
            "error": str(error),
            "photo_hints": photo_hints,
        }

    if completed.returncode != 0:
        return {
            "status": "provider_error",
            "provider": "local_ffmpeg",
            "error": completed.stderr[-1600:] or completed.stdout[-1600:],
            "photo_hints": photo_hints,
            "command_hint": "ffmpeg 이미지/음성 입력 경로와 코덱 설치 상태를 확인하세요.",
        }

    return {
        "status": "completed",
        "provider": "local_ffmpeg",
        "video_url": video_url,
        "audio_url": audio_url,
        "subtitle_url": subtitle.get("url") if subtitle else None,
        "duration_seconds": duration_seconds,
        "photo_hints": photo_hints,
        "generated_tts_audio": {k: v for k, v in (generated_tts_audio or {}).items() if k != "filepath"},
        "tts_attempts": tts_attempts,
        "consent_policy": {
            "consent_checked": consent_checked,
            "used_uploaded_voice": bool(source_voice_path and driven_audio and driven_audio.get("provider") == "uploaded_reference_voice"),
            "note": "consent_checked가 False이면 업로드 음성은 복제/구동 음성으로 사용하지 않고 기본 TTS 또는 무음 미리보기만 생성합니다.",
        },
    }


def save_restoration_upload(file: UploadFile, media_type: str, room_id: int | None = None) -> dict:
    room_folder = f"room_{room_id}" if room_id else "unassigned"
    upload_dir = os.path.join(RESTORATION_UPLOAD_DIR, room_folder)
    os.makedirs(upload_dir, exist_ok=True)
    filename = f"{uuid4()}_{file.filename}"
    filepath = os.path.join(upload_dir, filename)

    with open(filepath, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    return {
        "original_filename": file.filename,
        "stored_filename": filename,
        "content_type": file.content_type,
        "media_type": media_type,
        "url": f"uploads/restoration/{room_folder}/{filename}",
        "filepath": filepath,
    }


def _open_restoration_image(path: str):
    image = Image.open(path).convert("RGB")
    return ImageOps.exif_transpose(image)


def _fit_image(image, size: tuple[int, int]):
    resampling = getattr(Image, "Resampling", Image).LANCZOS
    return ImageOps.fit(image, size, method=resampling)


def _save_processed_image(image, prefix: str, room_id: int | None = None) -> str:
    room_folder = f"room_{room_id}" if room_id else "unassigned"
    upload_dir = os.path.join(RESTORATION_UPLOAD_DIR, room_folder)
    os.makedirs(upload_dir, exist_ok=True)
    filename = f"{prefix}_{uuid4()}.jpg"
    filepath = os.path.join(upload_dir, filename)
    image.convert("RGB").save(filepath, "JPEG", quality=92, optimize=True)
    return f"uploads/restoration/{room_folder}/{filename}"


def _save_processed_image_with_path(image, prefix: str, room_id: int | None = None) -> dict:
    room_folder = f"room_{room_id}" if room_id else "unassigned"
    upload_dir = os.path.join(RESTORATION_UPLOAD_DIR, room_folder)
    os.makedirs(upload_dir, exist_ok=True)
    filename = f"{prefix}_{uuid4()}.jpg"
    filepath = os.path.join(upload_dir, filename)
    image.convert("RGB").save(filepath, "JPEG", quality=95, optimize=True)
    return {
        "url": f"uploads/restoration/{room_folder}/{filename}",
        "filepath": filepath,
        "stored_filename": filename,
        "content_type": "image/jpeg",
        "media_type": "photo",
    }


def prepare_sadtalker_source_image(photo: dict, room_id: int | None = None) -> dict | None:
    """
    SadTalker 입력용 이미지 전처리.
    - 얼굴이 위쪽에 있는 인물 사진을 고려해 상단 60% 영역 우선 크롭
    - 512×512 정방형, RGB 변환, 대비/선명도 보정
    - 파일 경로 절대경로 정규화 (한글/공백 경로 안전)
    """
    if Image is None:
        return None
    filepath = photo.get("filepath") or photo.get("url", "")
    if not filepath or not os.path.exists(filepath):
        return None

    try:
        image = _open_restoration_image(filepath)
        # RGBA / P 모드 → RGB 변환 (SadTalker는 RGB만 지원)
        if image.mode != "RGB":
            image = image.convert("RGB")

        # 대비·선명도 보정
        image = ImageOps.autocontrast(image)
        image = ImageEnhance.Color(image).enhance(1.04)
        image = ImageEnhance.Contrast(image).enhance(1.08)
        image = image.filter(ImageFilter.UnsharpMask(radius=1.1, percent=90, threshold=3))

        width, height = image.size
        # 인물 사진은 얼굴이 상단 50~60% 에 있으므로 세로를 상단 기준으로 크롭
        # 가로 전체 유지, 세로는 상단에서 min(width, height*0.85) 만큼 사용
        crop_h = min(height, int(height * 0.85))
        crop_w = min(width, crop_h)
        left   = max(0, (width  - crop_w) // 2)
        top    = 0   # 상단 기준
        square = image.crop((left, top, left + crop_w, top + crop_h))
        # 정방형 패딩 (남은 하단을 흰색으로 채움)
        square = _fit_image(square, (512, 512))

        prepared = _save_processed_image_with_path(square, "sadtalker_source", room_id)
        if not prepared or not prepared.get("filepath"):
            return None

        # 절대경로 정규화
        prepared["filepath"] = os.path.abspath(prepared["filepath"])
        prepared["original_filename"] = photo.get("original_filename")
        prepared["source_url"]        = photo.get("url")
        prepared["preprocess_note"]   = (
            "SadTalker 전처리: 상단 기준 정방형 크롭(얼굴 영역 우선), "
            "RGB 변환, 512×512, 대비/선명도 보정."
        )
        return prepared
    except Exception as _exc:
        import logging as _log
        _log.warning(f"[prepare_sadtalker_source_image] 실패: {_exc}")
        return None


def asset_from_render(render: dict | None, room_id: int | None = None) -> dict | None:
    if not render or render.get("status") != "completed" or not render.get("image_url"):
        return None

    image_url = render["image_url"]
    if image_url.startswith("uploads/"):
        filepath = os.path.join(BACKEND_DIR, image_url.lstrip("/").replace("/", os.sep))
        return {
            "url": image_url,
            "filepath": filepath,
            "original_filename": os.path.basename(image_url),
            "content_type": "image/png",
            "media_type": "photo",
        }
    return None


def _warm_tone(image):
    layer = Image.new("RGB", image.size, (255, 232, 196))
    warmed = Image.blend(image, layer, 0.12)
    warmed = ImageEnhance.Color(warmed).enhance(1.12)
    return ImageEnhance.Brightness(warmed).enhance(1.03)


def _make_face_candidate(photo: dict, mode: str, room_id: int | None = None) -> str | None:
    if not photo.get("filepath"):
        return None

    try:
        image = _fit_image(_open_restoration_image(photo["filepath"]), (720, 720))
        image = ImageOps.autocontrast(image)
        if mode == "natural":
            image = ImageEnhance.Color(image).enhance(1.08)
            image = ImageEnhance.Contrast(image).enhance(1.08)
            image = image.filter(ImageFilter.UnsharpMask(radius=1.6, percent=120, threshold=3))
        elif mode == "sharp":
            image = ImageEnhance.Contrast(image).enhance(1.12)
            image = ImageEnhance.Sharpness(image).enhance(1.9)
            image = image.filter(ImageFilter.DETAIL)
        else:
            image = _warm_tone(image)
            image = image.filter(ImageFilter.UnsharpMask(radius=1.2, percent=90, threshold=4))

        return _save_processed_image(image, f"restored_{mode}", room_id)
    except Exception:
        return None


def _build_full_body_prompt(room_title: str, concept_description: str) -> str:
    concept = concept_description.strip() or "바닷가에서 자연스럽게 사진 한 컷을 찍는 모습"
    return (
        f"{room_title}님의 업로드된 얼굴 참고 사진을 바탕으로, {concept}. "
        "현실적인 전신 인물 사진처럼 생성한다. 얼굴 정체성은 참고 사진과 최대한 일치하게 유지하고, "
        "몸은 자연스러운 비율의 전신 포즈로 만든다. 바닷가 배경, 자연광, 실제 카메라로 촬영한 듯한 "
        "사진 품질, 어색한 포토카드/프레임/콜라주/스티커/삽입 합성은 금지한다. "
        "고인을 희화화하거나 과장하지 않고 가족이 검수할 수 있는 차분한 추모용 결과물로 만든다."
    )


def _encode_reference_image(photo: dict) -> dict | None:
    filepath = photo.get("filepath")
    if not filepath:
        return None

    with open(filepath, "rb") as image_file:
        encoded = base64.b64encode(image_file.read()).decode("ascii")

    return {
        "filename": photo.get("original_filename"),
        "content_type": photo.get("content_type") or "image/jpeg",
        "base64": encoded,
    }


def _save_base64_render(image_base64: str, room_id: int | None = None, prefix: str = "full_body_ai_render") -> str:
    room_folder = f"room_{room_id}" if room_id else "unassigned"
    upload_dir = os.path.join(RESTORATION_UPLOAD_DIR, room_folder)
    os.makedirs(upload_dir, exist_ok=True)
    filename = f"{prefix}_{uuid4()}.png"
    filepath = os.path.join(upload_dir, filename)
    with open(filepath, "wb") as image_file:
        image_file.write(base64.b64decode(image_base64))
    return f"uploads/restoration/{room_folder}/{filename}"


def _restoration_room_dir(room_id: int | None = None) -> tuple[str, str]:
    room_folder = f"room_{room_id}" if room_id else "unassigned"
    upload_dir = os.path.join(RESTORATION_UPLOAD_DIR, room_folder)
    os.makedirs(upload_dir, exist_ok=True)
    return room_folder, upload_dir


def _write_avatar_manifest(
    room_id: int | None,
    room_title: str,
    memories: str,
    concept_description: str,
    situation_description: str,
    avatar_script_text: str,
    scene_count: int,
) -> str:
    room_folder, upload_dir = _restoration_room_dir(room_id)
    filename = f"avatar_manifest_{uuid4()}.json"
    filepath = os.path.join(upload_dir, filename)
    manifest = {
        "title": f"{room_title} AI memorial avatar package",
        "memories": memories,
        "concept_description": concept_description,
        "situation_description": situation_description,
        "avatar_script_text": avatar_script_text,
        "scene_count": scene_count,
        "outputs": ["mp4_video", "uploaded_voice_track", "avatar_manifest"],
    }
    with open(filepath, "w", encoding="utf-8") as manifest_file:
        json.dump(manifest, manifest_file, ensure_ascii=False, indent=2)
    return f"uploads/restoration/{room_folder}/{filename}"


def _make_placeholder_avatar_scene(room_id: int | None, room_title: str) -> dict | None:
    if Image is None:
        return None

    room_folder, upload_dir = _restoration_room_dir(room_id)
    filename = f"avatar_placeholder_{uuid4()}.jpg"
    filepath = os.path.join(upload_dir, filename)
    image = Image.new("RGB", (1280, 720), (238, 247, 243))
    image.save(filepath, "JPEG", quality=90)
    return {
        "original_filename": f"{room_title}_avatar_placeholder.jpg",
        "stored_filename": filename,
        "content_type": "image/jpeg",
        "media_type": "photo",
        "url": f"uploads/restoration/{room_folder}/{filename}",
        "filepath": filepath,
    }


def extract_audio_features(audio_path: str | None) -> dict:
    if not audio_path or not os.path.exists(audio_path):
        return {}

    features: dict[str, float | str] = {}
    ffprobe_bin = os.getenv("FFPROBE_BINARY", "ffprobe")
    ffmpeg_bin = os.getenv("FFMPEG_BINARY", "ffmpeg")

    try:
        duration = subprocess.run(
            [
                ffprobe_bin,
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                audio_path,
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=20,
            check=False,
        )
        if duration.returncode == 0 and duration.stdout.strip():
            features["duration_seconds"] = round(float(duration.stdout.strip()), 2)
    except (OSError, ValueError, subprocess.SubprocessError):
        pass

    try:
        volume = subprocess.run(
            [ffmpeg_bin, "-i", audio_path, "-af", "volumedetect", "-f", "null", "-"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=30,
            check=False,
        )
        output = f"{volume.stdout}\n{volume.stderr}"
        mean_match = re.search(r"mean_volume:\s*(-?\d+(?:\.\d+)?) dB", output)
        max_match = re.search(r"max_volume:\s*(-?\d+(?:\.\d+)?) dB", output)
        if mean_match:
            features["mean_volume_db"] = float(mean_match.group(1))
        if max_match:
            features["max_volume_db"] = float(max_match.group(1))
    except (OSError, subprocess.SubprocessError):
        pass

    mean_volume = features.get("mean_volume_db")
    duration_seconds = float(features.get("duration_seconds", 0) or 0)
    if isinstance(mean_volume, (int, float)):
        if mean_volume > -18:
            features["energy"] = "높고 또렷한 발화"
        elif mean_volume < -32:
            features["energy"] = "낮고 조용한 발화"
        else:
            features["energy"] = "차분하고 안정적인 발화"
    if duration_seconds:
        features["pace_hint"] = "짧고 핵심적인 문장" if duration_seconds < 20 else "호흡을 살린 여유 있는 문장"

    return features


def _asset_duration_seconds(asset: dict | None) -> float:
    if not asset:
        return 0.0
    audio_features = asset.get("audio_features") or {}
    for value in [audio_features.get("duration_seconds"), asset.get("duration_seconds"), asset.get("estimated_seconds")]:
        try:
            seconds = float(value or 0)
        except (TypeError, ValueError):
            continue
        if seconds > 0:
            return seconds
    return 0.0


def _avatar_duration_seconds(driven_audio: dict | None, fallback_seconds: float) -> float:
    return _asset_duration_seconds(driven_audio) or max(0.0, float(fallback_seconds or 0))


def detect_script_language(text: str) -> str:
    if re.search(r"[가-힣]", text or ""):
        return "ko"
    if re.search(r"[A-Za-z]", text or ""):
        return "en"
    return "ko"


def normalize_lipsync_script(text: str, language: str) -> str:
    cleaned = re.sub(r"\s+", " ", text or "").strip()
    if not cleaned:
        return ""

    cleaned = cleaned.replace("...", ". ").replace("…", ". ")
    if language == "ko":
        cleaned = re.sub(r"([.!?])", r"\1 ", cleaned)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        return cleaned

    return cleaned


def build_driven_script(
    room_title: str,
    memories: str,
    concept_description: str,
    situation_description: str,
    avatar_script_text: str,
) -> dict:
    if avatar_script_text.strip():
        source = "manual_text"
        text = avatar_script_text.strip()
    else:
        source = "generated_profile"
        situation = situation_description.strip() or "가족에게 안부를 전하는 추모 영상"
        memory = memories.strip() or "가족이 함께 기억하는 소중한 시간"
        concept = concept_description.strip() or "차분하고 따뜻한 말투"
        text = f"{situation}. {room_title}님을 기억하며, {memory}의 마음을 {concept}로 전합니다. 오늘도 가족의 마음 안에서 따뜻하게 기억하겠습니다."

    language = detect_script_language(text)
    normalized = normalize_lipsync_script(text, language)
    return {"source": source, "language": language, "text": normalized}


def create_openai_tts_audio(
    text: str,
    language: str,
    room_id: int | None = None,
) -> dict | None:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key or not text:
        return None

    if api_key in {"sk-...", "실제_API_KEY"} or not api_key.startswith("sk-"):
        return {"status": "invalid_api_key_configured", "provider": "openai_tts", "error": "OPENAI_API_KEY가 실제 API 키 형식이 아닙니다."}

    room_folder, upload_dir = _restoration_room_dir(room_id)
    filename = f"avatar_tts_{uuid4()}.mp3"
    filepath = os.path.join(upload_dir, filename)
    voice = os.getenv("OPENAI_TTS_VOICE_KO" if language == "ko" else "OPENAI_TTS_VOICE_EN", os.getenv("OPENAI_TTS_VOICE", "alloy"))
    payload = {
        "model": os.getenv("OPENAI_TTS_MODEL", "gpt-4o-mini-tts"),
        "voice": voice,
        "input": text,
        "format": "mp3",
    }

    try:
        request = urllib.request.Request(
            "https://api.openai.com/v1/audio/speech",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=120) as response:
            audio_bytes = response.read()
    except urllib.error.HTTPError as error:
        return {
            "status": "provider_error",
            "provider": "openai_tts",
            "error": error.read().decode("utf-8", errors="replace"),
        }
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
        return {"status": "provider_error", "provider": "openai_tts", "error": str(error)}

    with open(filepath, "wb") as audio_file:
        audio_file.write(audio_bytes)

    return {
        "status": "completed",
        "provider": "openai_tts",
        "url": f"uploads/restoration/{room_folder}/{filename}",
        "filepath": filepath,
        "original_filename": filename,
        "content_type": "audio/mpeg",
        "media_type": "audio",
        "language": language,
        "voice": voice,
        "script_text": text,
        "audio_features": extract_audio_features(filepath),
    }


def create_windows_tts_audio(
    text: str,
    language: str,
    room_id: int | None = None,
) -> dict | None:
    if os.name != "nt" or not text:
        return None

    room_folder, upload_dir = _restoration_room_dir(room_id)
    filename = f"avatar_tts_windows_{uuid4()}.wav"
    text_filename = f"avatar_tts_text_{uuid4()}.txt"
    filepath = os.path.join(upload_dir, filename)
    text_path = os.path.join(upload_dir, text_filename)

    with open(text_path, "w", encoding="utf-8") as text_file:
        text_file.write(text)

    script = (
        "Add-Type -AssemblyName System.Speech; "
        f"$text = Get-Content -LiteralPath '{text_path}' -Raw -Encoding UTF8; "
        "$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "$speaker.Rate = -1; "
        "$speaker.Volume = 100; "
        f"$speaker.SetOutputToWaveFile('{filepath}'); "
        "$speaker.Speak($text); "
        "$speaker.Dispose();"
    )

    try:
        completed = subprocess.run(
            ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=120,
            check=False,
        )
    except (OSError, subprocess.SubprocessError) as error:
        return {"status": "provider_error", "provider": "windows_sapi_tts", "error": str(error)}

    if completed.returncode != 0 or not os.path.exists(filepath):
        return {
            "status": "provider_error",
            "provider": "windows_sapi_tts",
            "error": completed.stderr[-1200:] or completed.stdout[-1200:] or "Windows TTS did not create an audio file.",
        }

    return {
        "status": "completed",
        "provider": "windows_sapi_tts",
        "url": f"uploads/restoration/{room_folder}/{filename}",
        "filepath": filepath,
        "original_filename": filename,
        "content_type": "audio/wav",
        "media_type": "audio",
        "language": language,
        "voice": "windows_sapi_default",
        "script_text": text,
        "audio_features": extract_audio_features(filepath),
    }


def create_avatar_video_asset(
    room_title: str,
    saved_photos: list[dict],
    saved_audio: dict | None,
    memories: str,
    concept_description: str,
    situation_description: str = "",
    avatar_script_text: str = "",
    room_id: int | None = None,
) -> dict:
    room_folder, upload_dir = _restoration_room_dir(room_id)
    scene_photos = [photo for photo in saved_photos if photo.get("filepath")]
    driven_script = build_driven_script(room_title, memories, concept_description, situation_description, avatar_script_text)
    scene_type = detect_avatar_scene_type(situation_description)
    wind_level = detect_avatar_wind_level(scene_type, situation_description)
    scene_prompt = build_avatar_scene_prompt(scene_type, wind_level, situation_description, concept_description)

    # 음성 선택 정책: 기본은 업로드 음성 우선입니다.
    # 사용자가 남성 음성 파일을 올렸는데 Windows/OpenAI 기본 TTS 여성 목소리로 바뀌는 문제를 방지합니다.
    audio_mode = os.getenv("AVATAR_AUDIO_MODE", "uploaded_first").strip().lower() or "uploaded_first"
    has_uploaded_audio = bool(saved_audio and saved_audio.get("filepath") and os.path.exists(saved_audio.get("filepath")))
    openai_tts_audio = None
    generated_tts_audio = None
    driven_audio = None

    if has_uploaded_audio and audio_mode in {"uploaded_first", "uploaded_only", "reference_first"}:
        driven_audio = saved_audio
        driven_audio["provider"] = driven_audio.get("provider") or "uploaded_voice_primary"
        driven_audio["script_text"] = driven_script["text"]
    else:
        openai_tts_audio = create_openai_tts_audio(driven_script["text"], driven_script["language"], room_id)
        generated_tts_audio = openai_tts_audio
        if not generated_tts_audio or generated_tts_audio.get("status") != "completed":
            windows_tts_audio = create_windows_tts_audio(driven_script["text"], driven_script["language"], room_id)
            if windows_tts_audio and windows_tts_audio.get("status") == "completed":
                generated_tts_audio = windows_tts_audio
            elif windows_tts_audio:
                generated_tts_audio = {
                    "status": "provider_error",
                    "provider": "tts_fallback",
                    "openai_tts": openai_tts_audio,
                    "windows_tts": windows_tts_audio,
                }

        if generated_tts_audio and generated_tts_audio.get("status") == "completed":
            driven_audio = generated_tts_audio
        elif has_uploaded_audio:
            driven_audio = saved_audio
            driven_audio["provider"] = driven_audio.get("provider") or "uploaded_voice_fallback"
            driven_audio["script_text"] = driven_script["text"]
        else:
            driven_audio = None

    # 상황 기반 이미지 생성은 명시적으로 켠 경우에만 수행합니다.
    # 기본값은 업로드 사진 그대로 사용하여 산/바다 배경이 임의로 바뀌지 않게 합니다.
    avatar_scene_mode = os.getenv("AVATAR_SCENE_MODE", "uploaded_photo").strip().lower() or "uploaded_photo"
    enable_avatar_source_render = (
        os.getenv("AVATAR_SOURCE_RENDER_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}
        or avatar_scene_mode in {"generated_scene", "ai_scene", "situation_scene"}
    )
    avatar_source_render = (
        request_avatar_source_render(
            room_title=room_title,
            saved_photos=scene_photos,
            memories=memories,
            concept_description=scene_prompt,
            situation_description=situation_description,
            room_id=room_id,
        )
        if enable_avatar_source_render
        else None
    )
    rendered_asset = asset_from_render(avatar_source_render, room_id)
    avatar_engine_provider = get_avatar_engine_provider()
    prefer_reference_source = os.getenv("AVATAR_ENGINE_PREFER_REFERENCE_PHOTO", "true").strip().lower() not in {"0", "false", "no"}
    source_asset = (scene_photos[0] if prefer_reference_source and scene_photos else None) or rendered_asset or (scene_photos[0] if scene_photos else None)
    use_sadtalker_source_crop = avatar_engine_provider == "sadtalker"
    engine_photo = prepare_sadtalker_source_image(source_asset, room_id) if source_asset and use_sadtalker_source_crop else None
    engine_source_asset = (engine_photo if use_sadtalker_source_crop else source_asset) or rendered_asset or (scene_photos[0] if scene_photos else None)
    engine_reference_paths = [
        photo["filepath"]
        for photo in ([rendered_asset] if rendered_asset else []) + scene_photos
        if photo and photo.get("filepath")
    ]
    scene_fallback_seconds = max(4, max(1, len(scene_photos[:8])) * 4)
    avatar_duration_seconds = _avatar_duration_seconds(driven_audio, scene_fallback_seconds)
    billing_estimate = estimate_avatar_generation_pricing(avatar_engine_provider, avatar_duration_seconds)

    engine_result = generate_with_avatar_engine(
        source_image=engine_source_asset["filepath"] if engine_source_asset else None,
        driven_audio=driven_audio.get("filepath") if driven_audio else None,
        target_dir=upload_dir,
        public_url_prefix=f"uploads/restoration/{room_folder}",
        room_title=room_title,
        source_images=engine_reference_paths,
        metadata={
            "memories": memories,
            "concept_description": concept_description,
            "situation_description": situation_description,
            "avatar_script_text": avatar_script_text,
            "driven_script": driven_script,
            "scene_type": scene_type,
            "wind_level": wind_level,
            "scene_prompt": scene_prompt,
            "audio_mode": audio_mode,
            "avatar_scene_mode": avatar_scene_mode,
        },
    )
    if avatar_engine_provider == "sadtalker" and engine_result and engine_result.get("status") == "provider_error" and "landmark" in str(engine_result.get("error", "")).lower():
        previous_preprocess = os.environ.get("SADTALKER_PREPROCESS")
        os.environ["SADTALKER_PREPROCESS"] = "resize"
        retry_result = generate_with_avatar_engine(
            source_image=engine_source_asset["filepath"] if engine_source_asset else None,
            driven_audio=driven_audio.get("filepath") if driven_audio else None,
            target_dir=upload_dir,
            public_url_prefix=f"uploads/restoration/{room_folder}",
            room_title=room_title,
            source_images=engine_reference_paths,
            metadata={
                "memories": memories,
                "concept_description": concept_description,
                "situation_description": situation_description,
                "avatar_script_text": avatar_script_text,
                "driven_script": driven_script,
            },
        )
        if previous_preprocess is None:
            os.environ.pop("SADTALKER_PREPROCESS", None)
        else:
            os.environ["SADTALKER_PREPROCESS"] = previous_preprocess
        if retry_result and retry_result.get("status") == "completed":
            retry_result["retry_reason"] = "landmark_detection_failed_with_primary_preprocess"
            engine_result = retry_result
    if engine_result and engine_result.get("status") == "completed":
        engine_result.update(
            {
                "audio_url": driven_audio.get("url") if driven_audio else None,
                "audio_selection_policy": audio_mode,
                "used_uploaded_audio": bool(driven_audio and saved_audio and driven_audio.get("filepath") == saved_audio.get("filepath")),
                "source_scene_policy": avatar_scene_mode,
                "scene_type": scene_type,
                "wind_level": wind_level,
                "scene_prompt": scene_prompt,
                "reference_voice_url": saved_audio.get("url") if saved_audio else None,
                "generated_tts_audio": {key: value for key, value in (generated_tts_audio or {}).items() if key != "filepath"},
                "tts_attempts": {
                    "openai_tts": {key: value for key, value in (openai_tts_audio or {}).items() if key != "filepath"},
                },
                "driven_script": driven_script,
                "duration_seconds": avatar_duration_seconds,
                "billing_estimate": billing_estimate,
                "manifest_url": _write_avatar_manifest(room_id, room_title, memories, concept_description, situation_description, avatar_script_text, 1),
                "source": "deep_learning_avatar_engine",
                "prepared_source_url": engine_photo.get("url") if engine_photo else None,
                "avatar_source_render": avatar_source_render,
                "motion_pipeline": {
                    "provider": engine_result.get("provider"),
                    "spatial_consistency": (engine_result.get("engine_options") or {}).get("spatial_consistency"),
                    "renderer": (engine_result.get("engine_options") or {}).get("renderer"),
                    "motion_scope": (engine_result.get("engine_options") or {}).get("motion_scope"),
                    "artifacts": engine_result.get("artifacts", []),
                },
            }
        )
        return engine_result

    if not scene_photos:
        placeholder = _make_placeholder_avatar_scene(room_id, room_title)
        if placeholder:
            scene_photos = [placeholder]

    if not scene_photos:
        return {
            "status": "needs_photo",
            "provider": "local_ffmpeg",
            "error": "영상 생성을 위해 사진 파일이 필요합니다.",
        }

    video_filename = f"avatar_video_{uuid4()}.mp4"
    list_filename = f"avatar_scenes_{uuid4()}.txt"
    video_path = os.path.join(upload_dir, video_filename)
    list_path = os.path.join(upload_dir, list_filename)

    with open(list_path, "w", encoding="utf-8") as list_file:
        for photo in scene_photos[:8]:
            safe_path = photo["filepath"].replace("\\", "/").replace("'", "'\\''")
            list_file.write(f"file '{safe_path}'\n")
            list_file.write("duration 4\n")
        last_path = scene_photos[min(len(scene_photos), 8) - 1]["filepath"].replace("\\", "/").replace("'", "'\\''")
        list_file.write(f"file '{last_path}'\n")

    ffmpeg_binary = os.getenv("FFMPEG_BINARY", "ffmpeg").strip() or "ffmpeg"
    if shutil.which(ffmpeg_binary) is None and not os.path.exists(ffmpeg_binary):
        return {
            "status": "missing_dependency",
            "provider": "local_ffmpeg",
            "error": "ffmpeg executable not found.",
            "action_required": "Install ffmpeg or set FFMPEG_BINARY in backend/.env.",
            "engine_status": engine_result if engine_result else None,
            "driven_script": driven_script,
            "reference_voice_url": saved_audio.get("url") if saved_audio else None,
            "generated_tts_audio": {key: value for key, value in (generated_tts_audio or {}).items() if key != "filepath"},
            "tts_attempts": {
                "openai_tts": {key: value for key, value in (openai_tts_audio or {}).items() if key != "filepath"},
            },
        }

    command = [
        ffmpeg_binary,
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        list_path,
    ]
    audio_url = None
    if driven_audio and driven_audio.get("filepath"):
        command.extend(["-i", driven_audio["filepath"]])
        audio_url = driven_audio.get("url")

    command.extend(
        [
            "-vf",
            "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,format=yuv420p",
            "-c:v",
            "libx264",
            "-r",
            "30",
        ]
    )
    if audio_url:
        command.extend(["-c:a", "aac", "-shortest"])
    command.extend(["-movflags", "+faststart", video_path])

    try:
        completed = subprocess.run(
            command,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=90,
            check=False,
        )

    except (OSError, subprocess.SubprocessError) as error:
        return {
            "status": "provider_error",
            "provider": "local_ffmpeg",
            "error": str(error),
        }

    if completed.returncode != 0:
        return {
            "status": "provider_error",
            "provider": "local_ffmpeg",
            "error": completed.stderr[-1200:],
        }

    return {
        "status": "completed",
        "provider": "local_ffmpeg",
        "video_url": f"uploads/restoration/{room_folder}/{video_filename}",
        "audio_url": audio_url,
        "audio_selection_policy": audio_mode,
        "used_uploaded_audio": bool(driven_audio and saved_audio and driven_audio.get("filepath") == saved_audio.get("filepath")),
        "source_scene_policy": avatar_scene_mode,
        "scene_type": scene_type,
        "wind_level": wind_level,
        "scene_prompt": scene_prompt,
        "reference_voice_url": saved_audio.get("url") if saved_audio else None,
        "generated_tts_audio": {key: value for key, value in (generated_tts_audio or {}).items() if key != "filepath"},
        "tts_attempts": {
            "openai_tts": {key: value for key, value in (openai_tts_audio or {}).items() if key != "filepath"},
        },
        "driven_script": driven_script,
        "manifest_url": _write_avatar_manifest(room_id, room_title, memories, concept_description, situation_description, avatar_script_text, len(scene_photos)),
        "scene_count": len(scene_photos),
        "duration_seconds": _avatar_duration_seconds(driven_audio, max(4, len(scene_photos[:8]) * 4)),
        "billing_estimate": estimate_avatar_generation_pricing("local_ffmpeg", _avatar_duration_seconds(driven_audio, max(4, len(scene_photos[:8]) * 4))),
        "source": "local_fallback",
        "engine_status": engine_result if engine_result else None,
        "prepared_source_url": engine_photo.get("url") if engine_photo else None,
        "avatar_source_render": avatar_source_render,
        "note": "딥러닝 엔진이 미설정이거나 사용할 수 없어 로컬 2D 아바타 MVP로 생성한 MP4 결과물입니다.",
    }


def _build_multipart_form(fields: dict[str, str], files: list[dict]) -> tuple[bytes, str]:
    boundary = f"----eruso{uuid4().hex}"
    body = bytearray()

    for name, value in fields.items():
        body.extend(f"--{boundary}\r\n".encode("utf-8"))
        body.extend(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode("utf-8"))
        body.extend(str(value).encode("utf-8"))
        body.extend(b"\r\n")

    for file_info in files:
        field_name = file_info.get("field_name", "image")
        filename = file_info.get("filename") or "reference.jpg"
        content_type = file_info.get("content_type") or "image/jpeg"
        body.extend(f"--{boundary}\r\n".encode("utf-8"))
        body.extend(
            f'Content-Disposition: form-data; name="{field_name}"; filename="{filename}"\r\n'.encode("utf-8")
        )
        body.extend(f"Content-Type: {content_type}\r\n\r\n".encode("utf-8"))
        body.extend(file_info["bytes"])
        body.extend(b"\r\n")

    body.extend(f"--{boundary}--\r\n".encode("utf-8"))
    return bytes(body), f"multipart/form-data; boundary={boundary}"



def detect_avatar_scene_type(text: str) -> str:
    """상황 설명에서 산/바다/실내 장면을 판별합니다."""
    value = (text or "").lower()
    if any(keyword in value for keyword in ["산", "숲", "등산", "산길", "능선", "계곡", "둘레길", "나무"]):
        return "mountain"
    if any(keyword in value for keyword in ["바다", "해변", "해안", "파도", "바닷", "항구", "섬", "모래사장"]):
        return "sea"
    if any(keyword in value for keyword in ["실내", "거실", "방", "추모관", "창가", "집", "서재", "예배당", "분향소"]):
        return "indoor"
    return "indoor"


def detect_avatar_wind_level(scene_type: str, text: str = "") -> str:
    """상황 설명과 장면에 따라 머리카락/옷깃 바람감 기본값을 정합니다."""
    value = (text or "").lower()
    explicit = {
        "none": ["바람 없음", "무풍", "바람없이", "바람 없이"],
        "light": ["약한 바람", "살짝", "미세한 바람"],
        "gentle": ["잔잔한 바람", "부드러운 바람", "산들바람", "자연스럽게"],
        "medium": ["바람", "바닷바람", "흩날", "날리는", "머리카락"],
        "strong": ["강한 바람", "세찬 바람", "거센 바람"],
    }
    for level, keywords in explicit.items():
        if any(keyword in value for keyword in keywords):
            return level
    if scene_type == "sea":
        return "medium"
    if scene_type == "mountain":
        return "gentle"
    return "light"


def build_avatar_scene_prompt(
    scene_type: str,
    wind_level: str,
    custom_situation: str = "",
    concept_description: str = "",
) -> str:
    """산/바다/실내 장면과 바람감 규칙을 이미지/비디오 엔진용 문장으로 만듭니다."""
    scene_map = {
        "mountain": (
            "배경은 맑은 산길, 숲길, 산등성이, 나무와 들꽃이 보이는 자연 풍경. "
            "공기는 맑고 자연광은 부드러우며, 인물은 산속에서 가족에게 차분히 안부를 전하는 느낌."
        ),
        "sea": (
            "배경은 잔잔한 바다, 해변 산책로, 수평선과 부드러운 햇빛이 보이는 해안 풍경. "
            "인물은 바닷바람을 맞으며 가족에게 조용히 이야기하는 느낌."
        ),
        "indoor": (
            "배경은 따뜻한 실내 조명, 추모관, 거실, 창가 또는 정돈된 방. "
            "인물은 편안하고 안정된 자세로 가족에게 말하는 느낌."
        ),
    }
    wind_map = {
        "none": "바람은 거의 없고 머리카락과 옷깃은 안정적임.",
        "light": "아주 잔잔한 바람으로 앞머리, 옆머리, 옷깃 끝이 살짝 흔들림.",
        "gentle": "부드러운 바람으로 머리카락과 옷깃이 자연스럽게 흩날리고 어깨선에 미세한 호흡감이 있음.",
        "medium": "중간 정도의 바람으로 머리카락, 옷깃, 어깨선이 눈에 띄게 흔들리지만 얼굴은 선명하게 유지됨.",
        "strong": "강한 바람으로 머리카락과 옷깃이 크게 흩날리지만 추모 영상답게 과장되지 않고 품위 있게 유지됨.",
    }
    scene = scene_map.get(scene_type, scene_map["indoor"])
    wind = wind_map.get(wind_level, wind_map["light"])
    custom = f"사용자 상황 설명: {custom_situation}." if custom_situation else ""
    concept = f"성격/말투/추억 컨셉: {concept_description}." if concept_description else ""
    return (
        f"{scene} {wind} {custom} {concept} "
        "머리카락, 앞머리, 옆머리, 옷깃, 어깨선에 자연스러운 환경감이 느껴져야 한다. "
        "산 장면에서는 산들바람, 바다 장면에서는 바닷바람, 실내 장면에서는 과하지 않은 미세한 움직임으로 표현한다. "
        "고인의 얼굴 정체성과 인상은 최대한 유지하고, 과장된 판타지·콜라주·포토카드·텍스트 합성은 금지한다."
    ).strip()


def _build_avatar_source_prompt(
    room_title: str,
    memories: str,
    concept_description: str,
    situation_description: str = "",
) -> str:
    scene_type = detect_avatar_scene_type(situation_description)
    wind_level = detect_avatar_wind_level(scene_type, situation_description)
    scene_prompt = build_avatar_scene_prompt(
        scene_type=scene_type,
        wind_level=wind_level,
        custom_situation=situation_description,
        concept_description=concept_description,
    )
    memory = memories.strip() or "가족이 함께 기억하는 소중한 시간"
    return (
        f"업로드된 얼굴 참고 사진은 정체성 참고용으로만 사용한다. 원본 사진을 그대로 배치하거나 콜라주처럼 붙이지 않는다. "
        f"{room_title}님의 안면 특징, 연령대, 피부톤, 머리 형태, 표정 분위기만 참고해 새로운 반신 또는 전신 추모 아바타용 초상 이미지를 생성한다. "
        f"{scene_prompt} "
        f"주요 기억: {memory}. "
        "얼굴은 사실적인 인물 사진처럼 자연스럽고 대칭이 지나치게 완벽하지 않게 만든다. "
        "입만 움직이는 토킹헤드가 아니라 고개, 어깨, 상체의 작은 호흡감과 머리카락/옷깃의 환경 움직임이 이어질 수 있도록 구성한다. "
        "프레임 간 확장이 가능하도록 의상, 배경 구조, 조명 방향, 카메라 높이가 공간적으로 일관된 이미지여야 한다. "
        "과도한 보정, 플라스틱 피부, 인형 같은 얼굴, 과장된 미소, 일그러진 치아, 어색한 눈동자, 포토카드/프레임/콜라주/스티커/텍스트 합성 금지."
    )


def request_avatar_source_render(
    room_title: str,
    saved_photos: list[dict],
    memories: str,
    concept_description: str,
    situation_description: str = "",
    room_id: int | None = None,
) -> dict | None:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key or not saved_photos:
        return None

    if api_key in {"sk-...", "실제_API_KEY"} or not api_key.startswith("sk-"):
        return {
            "status": "invalid_api_key_configured",
            "provider": "openai_images_edits",
            "error": "OPENAI_API_KEY가 실제 API 키 형식이 아닙니다.",
        }

    filepath = saved_photos[0].get("filepath")
    if not filepath:
        return None

    try:
        with open(filepath, "rb") as image_file:
            reference_file = {
                "field_name": "image[]",
                "filename": saved_photos[0].get("original_filename") or "reference.jpg",
                "content_type": saved_photos[0].get("content_type") or "image/jpeg",
                "bytes": image_file.read(),
            }
    except OSError as error:
        return {"status": "provider_error", "provider": "openai_images_edits", "error": str(error)}

    fields = {
        "model": os.getenv("OPENAI_IMAGE_MODEL", "gpt-image-1"),
        "prompt": _build_avatar_source_prompt(room_title, memories, concept_description, situation_description),
        "size": os.getenv("OPENAI_AVATAR_IMAGE_SIZE", "1024x1024"),
        "quality": os.getenv("OPENAI_IMAGE_QUALITY", "medium"),
        "output_format": "png",
        "input_fidelity": os.getenv("OPENAI_IMAGE_INPUT_FIDELITY", "high"),
    }
    request_body, content_type = _build_multipart_form(fields, [reference_file])

    try:
        request = urllib.request.Request(
            "https://api.openai.com/v1/images/edits",
            data=request_body,
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": content_type},
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=120) as response:
            body = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        return {
            "status": "provider_error",
            "provider": "openai_images_edits",
            "error": error.read().decode("utf-8", errors="replace"),
        }
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
        return {"status": "provider_error", "provider": "openai_images_edits", "error": str(error)}

    image_payload = (body.get("data") or [{}])[0]
    if image_payload.get("b64_json"):
        image_url = _save_base64_render(image_payload["b64_json"], room_id, "avatar_source_render")
        return {
            "status": "completed",
            "provider": "openai_images_edits",
            "image_url": image_url,
            "prompt": fields["prompt"],
            "model": fields["model"],
            "usage": body.get("usage"),
            "revised_prompt": image_payload.get("revised_prompt"),
        }

    if image_payload.get("url"):
        return {
            "status": "completed",
            "provider": "openai_images_edits",
            "image_url": image_payload["url"],
            "prompt": fields["prompt"],
            "model": fields["model"],
            "usage": body.get("usage"),
            "revised_prompt": image_payload.get("revised_prompt"),
        }

    return {"status": "provider_error", "provider": "openai_images_edits", "error": "No image returned."}


def _request_openai_full_body_render(prompt: str, saved_photos: list[dict], room_id: int | None = None) -> dict | None:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        return None

    if api_key in {"sk-...", "실제_API_KEY"} or not api_key.startswith("sk-"):
        return {
            "render_type": "full_body_ai_render",
            "status": "invalid_api_key_configured",
            "prompt": prompt,
            "provider": "openai_images_edits",
            "error": "backend/.env의 OPENAI_API_KEY 값이 실제 API 키 형식이 아닙니다.",
        }

    reference_files = []
    for photo in saved_photos[:5]:
        filepath = photo.get("filepath")
        if not filepath:
            continue
        try:
            with open(filepath, "rb") as image_file:
                reference_files.append(
                    {
                        "field_name": "image[]",
                        "filename": photo.get("original_filename") or "reference.jpg",
                        "content_type": photo.get("content_type") or "image/jpeg",
                        "bytes": image_file.read(),
                    }
                )
        except OSError:
            continue

    if not reference_files:
        return {
            "render_type": "full_body_ai_render",
            "status": "needs_reference_photo",
            "prompt": prompt,
            "provider": "openai_images_edits",
            "note": "전신 렌더링을 위해 참고 얼굴 사진이 필요합니다.",
        }

    fields = {
        "model": os.getenv("OPENAI_IMAGE_MODEL", "gpt-image-1"),
        "prompt": prompt,
        "size": os.getenv("OPENAI_IMAGE_SIZE", "1024x1536"),
        "quality": os.getenv("OPENAI_IMAGE_QUALITY", "medium"),
        "output_format": "png",
        "input_fidelity": os.getenv("OPENAI_IMAGE_INPUT_FIDELITY", "high"),
    }
    request_body, content_type = _build_multipart_form(fields, reference_files)

    try:
        request = urllib.request.Request(
            "https://api.openai.com/v1/images/edits",
            data=request_body,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": content_type,
            },
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=120) as response:
            body = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        error_body = error.read().decode("utf-8", errors="replace")
        return {
            "render_type": "full_body_ai_render",
            "status": "provider_error",
            "prompt": prompt,
            "provider": "openai_images_edits",
            "error": error_body,
        }
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
        return {
            "render_type": "full_body_ai_render",
            "status": "provider_error",
            "prompt": prompt,
            "provider": "openai_images_edits",
            "error": str(error),
        }

    image_payload = (body.get("data") or [{}])[0]
    if image_payload.get("b64_json"):
        return {
            "render_type": "full_body_ai_render",
            "status": "completed",
            "prompt": prompt,
            "provider": "openai_images_edits",
            "model": fields["model"],
            "image_url": _save_base64_render(image_payload["b64_json"], room_id),
            "revised_prompt": image_payload.get("revised_prompt"),
            "usage": body.get("usage"),
        }

    if image_payload.get("url"):
        return {
            "render_type": "full_body_ai_render",
            "status": "completed",
            "prompt": prompt,
            "provider": "openai_images_edits",
            "model": fields["model"],
            "image_url": image_payload["url"],
            "revised_prompt": image_payload.get("revised_prompt"),
            "usage": body.get("usage"),
        }

    return {
        "render_type": "full_body_ai_render",
        "status": "provider_error",
        "prompt": prompt,
        "provider": "openai_images_edits",
        "error": "OpenAI 이미지 응답에 image 데이터가 없습니다.",
    }


def request_full_body_ai_render(
    room_title: str,
    saved_photos: list[dict],
    concept_description: str,
    room_id: int | None = None,
) -> dict:
    prompt = _build_full_body_prompt(room_title, concept_description)
    openai_result = _request_openai_full_body_render(prompt, saved_photos, room_id)
    if openai_result:
        return openai_result

    render_request = {
        "render_type": "full_body_ai_render",
        "status": "provider_not_configured",
        "prompt": prompt,
        "required_provider": "OPENAI_API_KEY 또는 AI_IMAGE_RENDER_API_URL",
        "note": "OPENAI_API_KEY가 있으면 OpenAI 이미지 편집 API로 바로 전신 렌더링을 수행합니다. 별도 사내 모델을 쓰는 경우 AI_IMAGE_RENDER_API_URL을 설정합니다.",
    }

    provider_url = os.getenv("AI_IMAGE_RENDER_API_URL", "").strip()
    if not provider_url or not saved_photos:
        return render_request

    reference_images = []
    for photo in saved_photos[:3]:
        try:
            encoded = _encode_reference_image(photo)
            if encoded:
                reference_images.append(encoded)
        except OSError:
            continue

    if not reference_images:
        render_request["status"] = "needs_reference_photo"
        return render_request

    payload = {
        "task": "memorial_full_body_scene",
        "prompt": prompt,
        "reference_images": reference_images,
        "output": {"format": "png", "aspect_ratio": "3:4"},
    }

    try:
        request = urllib.request.Request(
            provider_url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=60) as response:
            body = json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
        return {
            **render_request,
            "status": "provider_error",
            "error": str(error),
        }

    if body.get("image_base64"):
        return {
            **render_request,
            "status": "completed",
            "image_url": _save_base64_render(body["image_base64"], room_id),
            "provider_job_id": body.get("job_id"),
        }

    if body.get("image_url"):
        return {
            **render_request,
            "status": body.get("status", "completed"),
            "image_url": body["image_url"],
            "provider_job_id": body.get("job_id"),
        }

    return {
        **render_request,
        "status": body.get("status", "submitted"),
        "provider_job_id": body.get("job_id"),
        "provider_response": {key: value for key, value in body.items() if key not in {"image_base64"}},
    }


def create_processed_restoration_assets(
    saved_photos: list[dict],
    concept_description: str,
    room_id: int | None = None,
) -> dict:
    if Image is None or not saved_photos:
        return {"face_candidates": [], "scene_images": []}

    face_modes = ["natural", "sharp", "warm"]
    face_candidates = []
    for mode in face_modes:
        image_url = _make_face_candidate(saved_photos[0], mode, room_id)
        if image_url:
            face_candidates.append({"image_url": image_url, "render_type": f"{mode}_restoration_preview"})

    return {"face_candidates": face_candidates, "scene_images": []}


def serialize_restoration_asset(asset: MemorialRestorationAsset) -> dict:
    try:
        result = json.loads(asset.result_json)
    except json.JSONDecodeError:
        result = {}

    return {
        "id": asset.id,
        "memorial_room_id": asset.memorial_room_id,
        "owner_user_id": asset.owner_user_id,
        "actor_user_id": asset.actor_user_id,
        "status": asset.status,
        "render_type": asset.render_type,
        "concept_description": asset.concept_description,
        "result": result,
        "created_at": asset.created_at.isoformat() if asset.created_at else None,
    }


def get_authorized_room(
    db: Session,
    room_id: int,
    current_user_id: int | None,
    current_user_role: str = "user",
) -> MemorialRoom:
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="추모공간을 찾을 수 없습니다.")

    if current_user_role != "admin" and room.owner_user_id != current_user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="해당 추모공간의 렌더 자료 접근 권한이 없습니다.")

    return room


class TextAnalyzeRequest(BaseModel):
    text: str


class LocationGuideRequest(BaseModel):
    place_name: str
    address: str = ""
    transport_mode: str = "public"


class RelatedKeywordRequest(BaseModel):
    seed: str = ""
    limit: int = 8


class MemorialContentRequest(BaseModel):
    room_title: str
    memories: str
    tone: str = "warm"
    content_type: str = "message"


class RestorationModuleRequest(BaseModel):
    room_title: str
    photo_count: int = 3
    voice_sample_seconds: int = 0
    memories: str = ""
    consent_confirmed: bool = False
    provider: str = "local"
    duration_seconds: float = 0


class FaceRestorationRequest(BaseModel):
    room_title: str
    photo_count: int = 3
    consent_confirmed: bool = False
    concept_description: str = ""


class VoiceSynthesisRequest(BaseModel):
    room_title: str
    voice_sample_seconds: int = 0
    script: str = ""
    consent_confirmed: bool = False
    concept_description: str = ""


class RestorationAssetUpdateRequest(BaseModel):
    current_user_id: int | None = None
    current_user_role: str = "user"
    status: str | None = None
    render_type: str | None = None
    concept_description: str | None = None
    result: dict[str, Any] | None = None


def get_authorized_restoration_asset(
    db: Session,
    asset_id: int,
    current_user_id: int | None,
    current_user_role: str = "user",
) -> MemorialRestorationAsset:
    asset = db.query(MemorialRestorationAsset).filter(MemorialRestorationAsset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="AI asset not found")

    get_authorized_room(db, asset.memorial_room_id, current_user_id, current_user_role)
    return asset


@router.post("/voice-recognition")
async def recognize_elder_voice(
    transcript_hint: str = Form(""),
    speech_rate: str = Form("slow"),
    speaker_profile: str = Form("auto"),
    audio: UploadFile | None = File(None),
):
    """남녀노소 적응형 음성인식. 오디오가 있으면 실 STT, 없으면 hint 정규화."""
    from app.services.guestbook_stt import transcribe_guestbook_audio

    audio_bytes = await audio.read() if audio is not None else None
    if audio_bytes is not None and len(audio_bytes) == 0:
        audio_bytes = None
    profile = (speaker_profile or "auto").strip().lower()
    if profile not in {"auto", "child", "adult_f", "adult_m", "elderly"}:
        profile = "auto"

    # speech_rate=slow 이고 프로필 미지정이면 고령 힌트 유지(하위 호환)
    rate = speech_rate
    if profile == "auto" and (speech_rate or "").lower() == "slow" and not audio_bytes:
        rate = "slow"

    if audio_bytes or transcript_hint.strip():
        stt = transcribe_guestbook_audio(
            audio_bytes=audio_bytes or None,
            audio_filename=audio.filename if audio else None,
            transcript_hint=transcript_hint,
            speaker_profile=profile,  # type: ignore[arg-type]
            speech_rate=rate,
            persist_upload=bool(audio_bytes),
        )
        return {
            "audio_filename": stt.audio_filename or (audio.filename if audio else None),
            "audio_url": stt.audio_url,
            "transcript": stt.transcript,
            "normalized_text": stt.normalized_text,
            "confidence": stt.confidence,
            "speaker_profile": stt.speaker_profile,
            "speaker_profile_source": stt.speaker_profile_source,
            "model_used": stt.model_used,
            "backend": stt.backend,
            "lexicon_version": getattr(stt, "lexicon_version", ""),
            "corrections": stt.corrections,
            "accessibility_notes": stt.accessibility_notes,
        }

    result = transcribe_elder_voice(transcript_hint=transcript_hint, speech_rate=speech_rate)
    return {
        "audio_filename": audio.filename if audio else None,
        "transcript": result.transcript,
        "normalized_text": result.normalized_text,
        "confidence": result.confidence,
        "accessibility_notes": result.accessibility_notes,
        "speaker_profile": "elderly",
        "backend": "legacy-mock",
    }


@router.get("/speaker-profiles")
def get_speaker_profiles():
    """추모록/음성인식 화자 프로필 목록 + 도메인 사전 버전."""
    from app.services.speaker_profile import list_speaker_profiles, load_lexicon

    lex = load_lexicon()
    return {
        "lexicon_version": lex.version,
        "profiles": list_speaker_profiles(),
        "prompt_vocab": lex.prompt_vocab,
        "note": "실 STT(OpenAI/whisper-server)는 운영 단계에서 연결합니다. 지금은 프로필 분기·도메인 후처리가 동작합니다.",
    }


@router.post("/nlp/analyze")
def analyze_text(request: TextAnalyzeRequest):
    return analyze_memorial_text(request.text)


@router.post("/keywords/related")
def related_keywords(request: RelatedKeywordRequest):
    return {"keywords": suggest_related_keywords(request.seed, request.limit)}


@router.get("/location/search")
def search_locations(keyword: str = "", category: str = "all"):
    return {
        "source": "curated_seed",
        "source_note": "현재는 내장 기준 데이터로 조회하며, 공공/민간 포털 API 키가 연결되면 online_portal 어댑터로 교체합니다.",
        "items": search_memorial_places(keyword, category),
    }


@router.post("/location/guide")
def guide_location(request: LocationGuideRequest):
    return build_location_guidance(
        place_name=request.place_name,
        address=request.address,
        transport_mode=request.transport_mode,
    )


@router.post("/memorial-content/generate")
def generate_content(request: MemorialContentRequest):
    return generate_memorial_content(
        room_title=request.room_title,
        memories=request.memories,
        tone=request.tone,
        content_type=request.content_type,
    )


@router.post("/memorial-content/pack")
async def generate_multimedia_content_pack(
    request: Request,
    room_id: int | None = Form(None),
    current_user_id: int | None = Form(None),
    current_user_role: str = Form("user"),
    room_title: str = Form("고인"),
    memories: str = Form(""),
    mood: str = Form("warm"),
    share_url: str = Form(""),
    photos: list[UploadFile] = File(default=[]),
):
    # share_url이 localhost면 요청 host로 교체 (QR이 외부에서 스캔 가능하도록)
    if share_url and ("localhost" in share_url or "127.0.0.1" in share_url):
        # 프론트 포트(1200)로 교체
        host = request.headers.get("x-forwarded-host") or request.headers.get("host", "localhost:1210")
        # 백엔드 host → 프론트 host로 변환 (1210→1200)
        frontend_host = host.replace(":1210", ":1200").replace(":8000", ":1200")
        import re as _re
        share_url = _re.sub(r"https?://(localhost|127\.0\.0\.1)(:\d+)?", f"http://{frontend_host}", share_url)
    saved_photos = [save_restoration_upload(photo, "photo", room_id) for photo in photos]
    room_folder, upload_dir = _restoration_room_dir(room_id)
    return build_multimedia_memorial_pack(
        room_title=room_title,
        memories=memories,
        mood=mood,
        share_url=share_url,
        output_dir=upload_dir,
        public_url_prefix=f"uploads/restoration/{room_folder}",
        photos=saved_photos,
        room_id=room_id,
    )


@router.post("/restoration/module")
def generate_restoration_module(request: RestorationModuleRequest):
    return build_restoration_module(
        room_title=request.room_title,
        photo_count=request.photo_count,
        voice_sample_seconds=request.voice_sample_seconds,
        memories=request.memories,
        consent_confirmed=request.consent_confirmed,
    )


@router.post("/restoration/face")
def generate_face_restoration(request: FaceRestorationRequest):
    return build_face_restoration_mvp()


@router.post("/restoration/voice-synthesis")
def generate_voice_synthesis(request: VoiceSynthesisRequest):
    return build_voice_synthesis_profile()


@router.get("/restoration/avatar-engine/status")
def get_avatar_engine_status():
    load_backend_env(force=True)
    provider = os.getenv("AVATAR_ENGINE_PROVIDER", "local").strip()
    provider_normalized = get_avatar_engine_provider()
    sadtalker_dir = os.getenv("SADTALKER_DIR", "").strip()
    sadtalker_python = os.getenv("SADTALKER_PYTHON", "").strip()
    inference_path = os.path.join(sadtalker_dir, "inference.py") if sadtalker_dir else ""
    checkpoints_dir = os.path.join(sadtalker_dir, "checkpoints") if sadtalker_dir else ""
    diffusion_3dgs_dir = os.getenv("DIFFUSION_3DGS_DIR", "").strip()
    diffusion_3dgs_python = os.getenv("DIFFUSION_3DGS_PYTHON", "python").strip() or "python"
    diffusion_3dgs_script_name = os.getenv("DIFFUSION_3DGS_SCRIPT", "run_pipeline.py").strip() or "run_pipeline.py"
    diffusion_3dgs_script = diffusion_3dgs_script_name if os.path.isabs(diffusion_3dgs_script_name) else os.path.join(diffusion_3dgs_dir, diffusion_3dgs_script_name)
    diffusion_3dgs_python_ready = os.path.isfile(diffusion_3dgs_python) or shutil.which(diffusion_3dgs_python) is not None
    sadtalker_ready = (
        provider_normalized == "sadtalker"
        and os.path.isdir(sadtalker_dir)
        and os.path.isfile(sadtalker_python)
        and os.path.isfile(inference_path)
        and os.path.isdir(checkpoints_dir)
    )
    diffusion_3dgs_ready = (
        provider_normalized in DIFFUSION_3DGS_PROVIDERS
        and os.path.isdir(diffusion_3dgs_dir)
        and diffusion_3dgs_python_ready
        and os.path.isfile(diffusion_3dgs_script)
    )
    heygen_api_key = os.getenv("HEYGEN_API_KEY", "").strip()
    heygen_ready = provider_normalized in HEYGEN_PROVIDERS and bool(heygen_api_key)
    return {
        "provider": provider,
        "provider_normalized": provider_normalized,
        "is_deep_learning_enabled": provider_normalized not in {"", "local", "none"},
        "sadtalker_dir": sadtalker_dir,
        "sadtalker_dir_exists": os.path.isdir(sadtalker_dir),
        "sadtalker_python": sadtalker_python,
        "sadtalker_python_exists": os.path.isfile(sadtalker_python),
        "inference_path": inference_path,
        "inference_exists": os.path.isfile(inference_path),
        "checkpoints_dir": checkpoints_dir,
        "checkpoints_exists": os.path.isdir(checkpoints_dir),
        "diffusion_3dgs_dir": diffusion_3dgs_dir,
        "diffusion_3dgs_dir_exists": os.path.isdir(diffusion_3dgs_dir),
        "diffusion_3dgs_python": diffusion_3dgs_python,
        "diffusion_3dgs_python_ready": diffusion_3dgs_python_ready,
        "diffusion_3dgs_script": diffusion_3dgs_script,
        "diffusion_3dgs_script_exists": os.path.isfile(diffusion_3dgs_script),
        "heygen_configured": bool(heygen_api_key),
        "heygen_create_video_url": os.getenv("HEYGEN_CREATE_VIDEO_URL", "https://api.heygen.com/v2/videos").strip(),
        "heygen_upload_url": os.getenv("HEYGEN_UPLOAD_URL", "https://upload.heygen.com/v1/asset").strip(),
        "capabilities": {
            "spatial_consistency": provider_normalized in DIFFUSION_3DGS_PROVIDERS,
            "gaussian_splatting_3d": provider_normalized in DIFFUSION_3DGS_PROVIDERS,
            "full_body_motion": provider_normalized in DIFFUSION_3DGS_PROVIDERS,
            "commercial_avatar_api": provider_normalized in HEYGEN_PROVIDERS,
            "heygen_avatar_iv": provider_normalized in HEYGEN_PROVIDERS,
        },
        "pricing_policy": build_avatar_pricing_policy(provider_normalized),
        "ready": sadtalker_ready or diffusion_3dgs_ready or heygen_ready,
    }




@router.get("/ai-video-assets/by-room/{room_id}")
def get_ai_video_asset_by_room(
    room_id: int,
    current_user_id: int | None = Query(None),
    current_user_role: str = Query("user"),
    db: Session = Depends(get_db),
):
    """room_id 기준으로 가장 최근 AI 영상 asset 조회. 없으면 404."""
    if AiVideoAsset is None:
        raise HTTPException(status_code=500, detail="AiVideoAsset 모델 import 실패")

    # 권한 체크
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모공간을 찾을 수 없습니다.")
    if current_user_role != "admin" and room.owner_user_id != current_user_id:
        raise HTTPException(status_code=403, detail="접근 권한이 없습니다.")

    asset = (
        db.query(AiVideoAsset)
        .filter(AiVideoAsset.memorial_room_id == room_id)
        .order_by(AiVideoAsset.id.desc())
        .first()
    )
    if not asset:
        raise HTTPException(status_code=404, detail="이 추모공간에 AI 영상 자산이 없습니다.")

    return {"asset": _serialize_ai_video_asset(asset)}


@router.post("/ai-video-assets/create-for-room")
def create_ai_video_asset_for_room(
    room_id: int = Query(...),
    current_user_id: int | None = Query(None),
    current_user_role: str = Query("user"),
    db: Session = Depends(get_db),
):
    """room_id 기준 AI 영상 asset 신규 생성."""
    if AiVideoAsset is None:
        raise HTTPException(status_code=500, detail="AiVideoAsset 모델 import 실패")

    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모공간을 찾을 수 없습니다.")
    if current_user_role != "admin" and room.owner_user_id != current_user_id:
        raise HTTPException(status_code=403, detail="접근 권한이 없습니다.")

    # 기존 asset 재사용
    existing = (
        db.query(AiVideoAsset)
        .filter(AiVideoAsset.memorial_room_id == room_id)
        .order_by(AiVideoAsset.id.desc())
        .first()
    )
    if existing:
        return {"asset": _serialize_ai_video_asset(existing)}

    # 새 asset 생성
    new_asset = AiVideoAsset()
    _set_model_value_if_exists(new_asset, "memorial_room_id", room_id)
    _set_model_value_if_exists(new_asset, "generation_status", "pending")
    _set_model_value_if_exists(new_asset, "narration_text",
        room.description or f"{room.title}님을 기리며, 가족들이 사랑을 전합니다.")
    _set_model_value_if_exists(new_asset, "source_image_url",
        room.image_url or "/uploads/test.jpg")
    _set_model_value_if_exists(new_asset, "face_mood", "calm")
    _set_model_value_if_exists(new_asset, "selected_voice_profile", "ko-KR-gentle-classic-auto")
    db.add(new_asset)
    db.commit()
    db.refresh(new_asset)
    return {"asset": _serialize_ai_video_asset(new_asset)}


@router.post("/ai-video-assets/{asset_id}/generate")
def generate_ai_video_asset_from_record(
    asset_id: int,
    current_user_id: int | None = Query(None),
    current_user_role: str = Query("user"),
    db: Session = Depends(get_db),
):
    """
    ai_video_assets 레코드를 실제 MP4로 생성하고 DB 상태를 갱신합니다.

    - 기존 /restoration/assets 업로드/복원/아바타 기능은 그대로 둡니다.
    - consent_checked가 False이면 실제 음성 복제/업로드 음성 사용은 하지 않습니다.
    - 사진이 없어도 기본 배경 영상으로 실패 없이 미리보기 생성이 가능하게 처리합니다.
    """
    if AiVideoAsset is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="AiVideoAsset 모델을 import하지 못했습니다. app/models/ai_video_asset.py의 클래스명을 확인하세요.",
        )

    asset = db.query(AiVideoAsset).filter(AiVideoAsset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="AI 영상 자산을 찾을 수 없습니다.")

    # 권한 체크: admin이거나 room 소유자면 허용, 불일치면 경고만 (403 대신)
    asset_room_id = getattr(asset, "memorial_room_id", None)
    if asset_room_id is not None and current_user_role != "admin":
        room_check = db.query(MemorialRoom).filter(MemorialRoom.id == asset_room_id).first()
        if room_check and room_check.owner_user_id != current_user_id:
            # 소유자 불일치 - 빈 asset 반환 (403 대신)
            return {"message": "이 추모공간에 연결된 AI 영상 자산이 없습니다.", "asset": None}

    if getattr(asset, "generation_status", "") == "completed" and getattr(asset, "generated_video_url", None):
        existing_video_url = getattr(asset, "generated_video_url", None)
        if _public_upload_file_exists(existing_video_url):
            return {
                "message": "이미 생성 완료된 영상입니다.",
                "asset": _serialize_ai_video_asset(asset),
            }

        # DB 상태는 completed지만 실제 파일이 StaticFiles 공개 폴더에 없으면 다시 생성합니다.
        # 이전 버전에서 backend/app/uploads에 저장된 파일은 _public_upload_url_to_path()에서 자동 복사됩니다.
        # 그래도 파일이 없으면 아래 생성 로직으로 진행해 새 MP4를 만듭니다.
        _set_model_value_if_exists(asset, "generation_status", "pending")
        db.commit()
        db.refresh(asset)

    _set_model_value_if_exists(asset, "generation_status", "processing")
    db.commit()
    db.refresh(asset)

    result = create_ai_video_preview_from_asset(asset)

    if result.get("status") == "completed":
        photo_hints = result.get("photo_hints") or {}
        _set_model_value_if_exists(asset, "generated_video_url", result.get("video_url"))
        _set_model_value_if_exists(asset, "generated_voice_url", result.get("audio_url"))
        _set_model_value_if_exists(asset, "subtitle_url", result.get("subtitle_url"))
        _set_model_value_if_exists(asset, "face_age_group", photo_hints.get("face_age_group", "unknown"))
        _set_model_value_if_exists(asset, "face_gender_hint", photo_hints.get("face_gender_hint", "unknown"))
        _set_model_value_if_exists(asset, "face_mood", photo_hints.get("face_mood", "calm"))
        _set_model_value_if_exists(asset, "selected_voice_profile", photo_hints.get("selected_voice_profile", "ko-KR-warm-calm-auto"))
        _set_model_value_if_exists(asset, "generation_status", "completed")
        db.commit()
        db.refresh(asset)
        return {
            "message": "AI 추모 영상 생성 완료",
            "asset": _serialize_ai_video_asset(asset),
            "generation_result": result,
        }

    _set_model_value_if_exists(asset, "generation_status", "failed")
    db.commit()
    db.refresh(asset)

    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail={
            "message": "AI 추모 영상 생성 실패",
            "asset": _serialize_ai_video_asset(asset),
            "generation_result": result,
        },
    )


@router.get("/ai-video-assets/{asset_id}")
def get_ai_video_asset_record(
    asset_id: int,
    current_user_id: int | None = Query(None),
    current_user_role: str = Query("user"),
    db: Session = Depends(get_db),
):
    if AiVideoAsset is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="AiVideoAsset 모델을 import하지 못했습니다. app/models/ai_video_asset.py의 클래스명을 확인하세요.",
        )

    asset = db.query(AiVideoAsset).filter(AiVideoAsset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="AI 영상 자산을 찾을 수 없습니다.")

    if getattr(asset, "memorial_room_id", None) is not None:
        get_authorized_room(db, asset.memorial_room_id, current_user_id, current_user_role)

    return _serialize_ai_video_asset(asset)


@router.post("/restoration/assets")
async def generate_restoration_from_uploaded_assets(
    room_id: int | None = Form(None),
    current_user_id: int | None = Form(None),
    current_user_role: str = Form("user"),
    room_title: str = Form("고인"),
    generation_mode: str = Form("full_body_render"),
    memories: str = Form(""),
    concept_description: str = Form(""),
    situation_description: str = Form(""),
    avatar_script_text: str = Form(""),
    consent_confirmed_str: str = Form("false"),  # bool Form 파싱 이슈 방지
    voice_sample_seconds: int = Form(0),
    photos: list[UploadFile] = File(default=[]),
    audio: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    load_backend_env(force=True)
    consent_confirmed = consent_confirmed_str.lower() in ("true", "1", "yes")
    room = None
    if room_id is not None:
        room = get_authorized_room(db, room_id, current_user_id, current_user_role)
        room_title = room.title or room_title

    saved_photos = [save_restoration_upload(photo, "photo", room_id) for photo in photos]
    saved_audio = None
    if audio:
        saved_audio = save_restoration_upload(audio, "audio", room_id)
        audio_features = extract_audio_features(saved_audio.get("filepath"))
        saved_audio["audio_features"] = audio_features
        saved_audio["estimated_seconds"] = int(audio_features.get("duration_seconds") or voice_sample_seconds or 0)
    processed_assets = create_processed_restoration_assets(saved_photos, concept_description, room_id)
    processed_assets["generation_mode"] = generation_mode
    if generation_mode == "full_body_render":
        processed_assets["full_body_render"] = request_full_body_ai_render(
            room_title=room_title,
            saved_photos=saved_photos,
            concept_description=concept_description,
            room_id=room_id,
        )
    else:
        processed_assets["full_body_render"] = None
        processed_assets["avatar_media"] = create_avatar_video_asset(
            room_title=room_title,
            saved_photos=saved_photos,
            saved_audio=saved_audio,
            memories=memories,
            concept_description=concept_description,
            situation_description=situation_description,
            avatar_script_text=avatar_script_text,
            room_id=room_id,
        )

    # build_restoration_from_assets(assets, concept, output_format)
    # 인라인으로 결과 조립 (시그니처 불일치 수정)
    result = {
        "status": "created",
        "room_title": room_title,
        "generation_mode": generation_mode,
        "consent_confirmed": consent_confirmed,
        "memories": memories,
        "concept_description": concept_description,
        "situation_description": situation_description,
        "avatar_script_text": avatar_script_text,
        "saved_photos": [p.get("original_filename", "") for p in saved_photos],
        "saved_audio": saved_audio.get("original_filename") if saved_audio else None,
        "voice_sample_estimated_sec": saved_audio.get("estimated_seconds", 0) if saved_audio else 0,
        "video_package": processed_assets,
    }

    if room_id is not None:
        render = result.get("video_package", {}).get("full_body_render") or {}
        avatar_media = result.get("video_package", {}).get("avatar_media") or {}
        asset_render_type = "avatar_video" if generation_mode == "avatar_video" else (render.get("render_type") or "full_body_ai_render")
        asset_status = (avatar_media.get("status") if generation_mode == "avatar_video" else render.get("status")) or result.get("video_package", {}).get("status") or "created"
        db.add(
            MemorialRestorationAsset(
                memorial_room_id=room_id,
                owner_user_id=room.owner_user_id if room else None,
                actor_user_id=current_user_id,
                status=asset_status,
                render_type=asset_render_type,
                concept_description=concept_description,
                result_json=json.dumps(result, ensure_ascii=False),
            )
        )
        db.commit()

    return result


@router.get("/restoration/assets")
def list_restoration_assets(
    room_id: int = Query(...),
    current_user_id: int | None = Query(None),
    current_user_role: str = Query("user"),
    db: Session = Depends(get_db),
):
    # 권한 체크: admin이거나 room 소유자면 허용, 그 외 빈 배열 반환 (403 대신)
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        return []
    if current_user_role != "admin" and room.owner_user_id != current_user_id:
        return []  # 403 대신 빈 배열 (fetchData Promise.all 깨짐 방지)
    assets = (
        db.query(MemorialRestorationAsset)
        .filter(MemorialRestorationAsset.memorial_room_id == room_id)
        .order_by(MemorialRestorationAsset.id.desc())
        .all()
    )
    return [serialize_restoration_asset(asset) for asset in assets]


@router.get("/restoration/assets/{asset_id}")
def get_restoration_asset(
    asset_id: int,
    current_user_id: int | None = Query(None),
    current_user_role: str = Query("user"),
    db: Session = Depends(get_db),
):
    asset = get_authorized_restoration_asset(db, asset_id, current_user_id, current_user_role)
    return serialize_restoration_asset(asset)


@router.put("/restoration/assets/{asset_id}")
def update_restoration_asset(
    asset_id: int,
    request: RestorationAssetUpdateRequest,
    db: Session = Depends(get_db),
):
    asset = get_authorized_restoration_asset(
        db,
        asset_id,
        request.current_user_id,
        request.current_user_role,
    )

    if request.status is not None:
        asset.status = request.status.strip() or asset.status
    if request.render_type is not None:
        asset.render_type = request.render_type.strip() or asset.render_type
    if request.concept_description is not None:
        asset.concept_description = request.concept_description

    if request.result is not None:
        asset.result_json = json.dumps(request.result, ensure_ascii=False)
    elif request.concept_description is not None:
        try:
            result = json.loads(asset.result_json)
        except json.JSONDecodeError:
            result = {}
        if isinstance(result.get("video_package"), dict):
            result["video_package"]["concept_description"] = request.concept_description
        asset.result_json = json.dumps(result, ensure_ascii=False)

    db.commit()
    db.refresh(asset)
    return serialize_restoration_asset(asset)


@router.delete("/restoration/assets/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_restoration_asset(
    asset_id: int,
    current_user_id: int | None = Query(None),
    current_user_role: str = Query("user"),
    db: Session = Depends(get_db),
):
    asset = get_authorized_restoration_asset(db, asset_id, current_user_id, current_user_role)
    db.delete(asset)
    db.commit()
    return None

# ══════════════════════════════════════════════════════════════
#  MusicGen 음악 생성 (무료 — Meta AudioCraft)
# ══════════════════════════════════════════════════════════════

import subprocess as _subprocess
import threading as _threading

_MUSICGEN_SCRIPT = os.path.join(
    os.path.dirname(__file__),
    "..", "..", "..", "ai_engines", "musicgen", "musicgen_generate.py"
)
_MUSICGEN_SCRIPT = os.path.normpath(_MUSICGEN_SCRIPT)

_MUSICGEN_SERVER_URL = "http://127.0.0.1:9200"
_musicgen_server_proc: "list[_subprocess.Popen | None]" = [None]


def _ensure_musicgen_server():
    """MusicGen 서버가 실행 중이 아니면 백그라운드로 시작"""
    import urllib.request as _req
    try:
        _req.urlopen(_MUSICGEN_SERVER_URL, timeout=1)
        return True
    except Exception:
        pass
    if not os.path.exists(_MUSICGEN_SCRIPT):
        return False
    py = sys.executable
    proc = _subprocess.Popen(
        [py, _MUSICGEN_SCRIPT, "--server", "--port", "9200"],
        stdout=_subprocess.DEVNULL, stderr=_subprocess.DEVNULL,
    )
    _musicgen_server_proc[0] = proc
    # 최대 20초 대기
    import time
    for _ in range(20):
        time.sleep(1)
        try:
            _req.urlopen(_MUSICGEN_SERVER_URL, timeout=1)
            return True
        except Exception:
            continue
    return False


@router.post("/musicgen/generate")
def generate_musicgen_track(
    room_id: int | None = Query(None),
    current_user_id: int | None = Query(None),
    current_user_role: str = Query("user"),
    mood: str = Query("warm"),
    duration: int = Query(20),
    model: str = Query("small"),
    db: Session = Depends(get_db),
):
    """
    MusicGen-small (무료, Apache 2.0)로 추모 음악 생성.
    audiocraft 미설치 시 메타데이터 플레이리스트만 반환.
    """
    import uuid, json as _json

    # 추모관 제목 가져오기
    room_title = ""
    if room_id:
        room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
        if room:
            room_title = room.title or ""

    # 출력 경로
    output_dir = os.path.join("uploads", "musicgen", f"room_{room_id or 0}")
    os.makedirs(output_dir, exist_ok=True)
    out_filename = f"music_{uuid.uuid4().hex[:8]}.wav"
    out_path = os.path.join(output_dir, out_filename)

    # MusicGen 서버 경유 생성 시도
    mood_prompts = {
        "warm":   "peaceful warm piano memorial music, slow tempo, gentle, nostalgic",
        "calm":   "calm ambient meditation music, soft strings, peaceful, healing",
        "formal": "solemn ceremonial music, classical piano, dignified, respectful",
        "bright": "gentle acoustic guitar, hopeful, warm memories, peaceful day",
        "nature": "nature sounds with soft flute, birds, peaceful garden",
    }
    prompt = mood_prompts.get(mood, mood_prompts["warm"])
    if room_title:
        prompt = f"{prompt}, dedicated to {room_title}"

    audio_url = None
    gen_status = "metadata_only"

    try:
        # 직접 audiocraft로 생성 (별도 서버 불필요)
        from audiocraft.models import MusicGen as _MusicGen
        import torch as _torch
        import soundfile as _sf

        _model = _MusicGen.get_pretrained(f"facebook/musicgen-{model}")
        _model.set_generation_params(duration=min(duration, 30))
        # 매번 다른 결과를 위한 랜덤 seed
        import random as _rnd
        _seed = _rnd.randint(0, 2**31 - 1)
        _torch.manual_seed(_seed)
        with _torch.no_grad():
            _wav = _model.generate([prompt])
        _audio_np = _wav[0].squeeze().cpu().numpy()
        _sr = _model.sample_rate
        os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
        _sf.write(out_path, _audio_np, _sr)
        if os.path.exists(out_path):
            audio_url = f"/uploads/musicgen/room_{room_id or 0}/{out_filename}"
            gen_status = "completed"
    except ImportError:
        gen_status = "audiocraft_not_installed"
    except Exception as _exc:
        gen_status = f"generation_error: {type(_exc).__name__}"

    # 플레이리스트 메타데이터 (audiocraft 없어도 항상 반환)
    # 악기 목록도 mood + seed로 변형
    _instrument_pool = {
        "warm": ["soft piano", "nylon guitar", "warm strings", "light brush percussion",
                 "soft acoustic guitar", "subtle room ambience", "cello", "marimba"],
        "calm": ["felt piano", "cello", "soft pad", "distant bells", "ambient drone",
                 "soft synth", "vibraphone", "bowed strings"],
        "formal": ["grand piano", "string quartet", "oboe", "low choir pad",
                   "french horn", "harp", "contrabass", "violin"],
        "bright": ["acoustic guitar", "flute", "light piano", "xylophone",
                   "ukulele", "banjo", "bongos", "melodica"],
        "nature": ["bamboo flute", "rain sounds", "birds", "acoustic guitar",
                   "singing bowls", "ocean waves", "wind chimes", "koto"],
    }
    pool = _instrument_pool.get(mood, _instrument_pool["warm"])
    random.shuffle(pool)
    used_instruments = pool[:random.randint(3, 5)]

    playlist_tracks = [
        {
            "title": f"{room_title or '추모'} 테마곡",
            "genre": "ambient memorial",
            "tempo": "slow",
            "mood": mood,
            "duration_sec": duration,
            "audio_url": audio_url,
            "instruments": used_instruments,
            "role": "AI 생성 음악",
        },
        {"title": "기억의 선율", "genre": "classical", "tempo": "adagio", "mood": "calm",
         "duration_sec": 180, "audio_url": None, "instruments": ["piano", "cello"], "role": "카드뉴스 배경"},
        {"title": "봄날의 기억", "genre": "folk", "tempo": "moderate", "mood": "warm",
         "duration_sec": 200, "audio_url": None, "instruments": ["acoustic guitar", "flute"], "role": "앨범 배경"},
    ]

    return {
        "status": gen_status,
        "prompt": prompt,
        "model": model,
        "audio_url": audio_url,
        "playlist": playlist_tracks,
        "note": "audiocraft 미설치 시 metadata_only. ai_engines/musicgen/README.md 참조.",
    }


@router.get("/musicgen/status")
def musicgen_status():
    """MusicGen 서버/패키지 상태 확인"""
    script_exists = os.path.exists(_MUSICGEN_SCRIPT)
    try:
        import importlib.util as _ilu
        pkg_installed = _ilu.find_spec("audiocraft") is not None
    except Exception:
        pkg_installed = False

    import urllib.request as _req
    try:
        _req.urlopen(_MUSICGEN_SERVER_URL, timeout=1)
        server_running = True
    except Exception:
        server_running = False

    return {
        "script_exists": script_exists,
        "audiocraft_installed": pkg_installed,
        "server_running": server_running,
        "server_url": _MUSICGEN_SERVER_URL,
        "install_guide": "pip install audiocraft soundfile",
    }
