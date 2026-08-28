"""고인 영상·음성 자동 심사 + 교체 백업.

흐름:
1) 사용자 확인(user_confirmed)
2) 파일 유효성(헤더/확장자)
3) SHARE/ETERNAL 요금제(호출측에서 선확인)
4) OpenAI로 추모 적합 여부 판단 → 통과 시 자동 승인
   (키/모델 없으면 휴리스틱 통과 — 운영 로그에 source 기록)

백업 경로(로컬, 추후 NAS):
  {BACKUP_ROOT}/{파일명stem}/{사용자}/{YYYYMMDD_HHMMSS}/{원본파일명}
"""
from __future__ import annotations

import json
import logging
import os
import re
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

logger = logging.getLogger(__name__)

_BACKEND_DIR = Path(__file__).resolve().parents[2]


def backup_root() -> Path:
    env = (os.getenv("DECEASED_MEDIA_BACKUP_ROOT") or "").strip()
    if env:
        return Path(env)
    return _BACKEND_DIR / "uploads" / "deceased-media-backup"


def _safe_segment(value: str, fallback: str = "unknown") -> str:
    text = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", (value or "").strip())
    text = re.sub(r"\s+", "_", text).strip("._")
    return (text[:80] or fallback)


def resolve_abs_from_url(file_url: str) -> Optional[Path]:
    """ /uploads/deceased-media/... → 절대경로 (DECEASED_MEDIA_ROOT 반영). """
    if not file_url:
        return None
    raw = str(file_url).replace("\\", "/").strip()
    marker = "/uploads/deceased-media/"
    idx = raw.find(marker)
    if idx < 0 and raw.startswith("uploads/deceased-media/"):
        rel = raw[len("uploads/deceased-media/") :]
    elif idx >= 0:
        rel = raw[idx + len(marker) :]
    else:
        return None
    root = (os.getenv("DECEASED_MEDIA_ROOT") or "").strip()
    base = Path(root) if root else (_BACKEND_DIR / "uploads" / "deceased-media")
    path = (base / rel).resolve()
    return path if path.exists() else None


def backup_existing_file(
    *,
    file_url: str,
    original_name: str,
    user_label: str,
) -> Optional[str]:
    """기존 파일을 로컬 백업 폴더로 복사. 성공 시 백업 경로 문자열."""
    src = resolve_abs_from_url(file_url)
    if not src or not src.is_file():
        logger.warning("backup skip — source missing: %s", file_url)
        return None

    stem = _safe_segment(Path(original_name or src.name).stem, "media")
    user_seg = _safe_segment(user_label, "user")
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    dest_dir = backup_root() / stem / user_seg / stamp
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_name = _safe_segment(Path(original_name or src.name).name, src.name)
    dest = dest_dir / dest_name
    if dest.exists():
        dest = dest_dir / f"{dest.stem}_{stamp}{dest.suffix}"
    shutil.copy2(src, dest)
    meta = {
        "original_name": original_name,
        "user": user_label,
        "saved_at": datetime.now().isoformat(timespec="seconds"),
        "source_url": file_url,
        "backup_file": str(dest),
    }
    (dest_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    logger.info("deceased media backed up → %s", dest)
    return str(dest)


def _ffmpeg_bin() -> str:
    return (os.getenv("FFMPEG_BINARY") or "ffmpeg").strip() or "ffmpeg"


def _extract_video_frame_jpeg(abs_path: Path) -> Optional[bytes]:
    """영상 초반 프레임 1장 JPEG. ffmpeg 없으면 None."""
    tmp = tempfile.NamedTemporaryFile(suffix=".jpg", delete=False)
    tmp_path = Path(tmp.name)
    tmp.close()
    try:
        cmd = [
            _ffmpeg_bin(),
            "-y",
            "-ss", "1",
            "-i", str(abs_path),
            "-frames:v", "1",
            "-q:v", "5",
            str(tmp_path),
        ]
        subprocess.run(cmd, check=True, capture_output=True, timeout=40)
        if tmp_path.exists() and tmp_path.stat().st_size > 0:
            return tmp_path.read_bytes()
    except Exception as exc:
        logger.info("frame extract skipped: %s", exc)
    finally:
        try:
            tmp_path.unlink(missing_ok=True)
        except Exception:
            pass
    return None


def _openai_client():
    key = (os.getenv("OPENAI_API_KEY") or "").strip()
    if not key:
        return None
    try:
        from openai import OpenAI
        return OpenAI(api_key=key)
    except Exception as exc:
        logger.warning("OpenAI init failed: %s", exc)
        return None


def _looks_like_media(raw: bytes, media_type: str, ext: str) -> bool:
    if not raw or len(raw) < 12:
        return False
    head = raw[:32]
    if media_type == "video":
        if head[4:8] == b"ftyp":  # mp4/mov
            return True
        if head[:4] == b"\x1aE\xdf\xa3":  # webm/mkv
            return True
        return ext in {".mp4", ".webm", ".mov", ".m4v"}
    # audio
    if head[:3] == b"ID3" or head[:2] == b"\xff\xfb" or head[:2] == b"\xff\xf3":
        return True
    if head[:4] == b"RIFF" and b"WAVE" in raw[:16]:
        return True
    if head[:4] == b"OggS":
        return True
    if head[4:8] == b"ftyp":  # m4a
        return True
    return ext in {".mp3", ".wav", ".ogg", ".m4a", ".aac"}


@dataclass
class ReviewResult:
    approved: bool
    source: str  # ai | heuristic | rejected
    note: str


def review_upload(
    *,
    abs_path: Optional[Path] = None,
    raw: Optional[bytes] = None,
    media_type: str,
    ext: str = "",
    title: str,
    original_name: str,
    room_title: str,
    memorial_name: str,
    deceased_name: str,
    user_confirmed: bool,
    uploader_label: str,
    source_url: str = "",
) -> ReviewResult:
    if not user_confirmed:
        return ReviewResult(False, "rejected", "사용자 확인(고인 미디어 동의)이 필요합니다.")

    is_url = bool((source_url or "").strip())
    if not is_url:
        if not raw or not _looks_like_media(raw, media_type, ext):
            return ReviewResult(False, "rejected", "유효한 영상/음성 파일이 아닙니다.")

    client = _openai_client()
    if client is None:
        return ReviewResult(
            True,
            "heuristic",
            "OpenAI 키 없음 — URL/파일·사용자확인·요금제 검증만으로 자동 승인"
            if is_url
            else "OpenAI 키 없음 — 파일·사용자확인·요금제 검증만으로 자동 승인",
        )

    context = (
        f"media_type={media_type}\n"
        f"filename={original_name}\n"
        f"title={title}\n"
        f"source_url={source_url or '(local upload)'}\n"
        f"room={room_title}\n"
        f"memorial_name={memorial_name}\n"
        f"deceased_name={deceased_name}\n"
        f"uploader={uploader_label}\n"
        f"user_confirmed={user_confirmed}\n"
        "이 파일/URL은 디지털 추모관에 올릴 고인의 영상/음성입니다. "
        "포르노/폭력/혐오/광고·스팸이 아니고 추모·가족 기록으로 적합한지 판단하세요. "
        'JSON만 답하세요: {"approved": true|false, "reason": "짧은 한글 사유"}'
    )

    try:
        messages: list[dict[str, Any]] = [
            {
                "role": "system",
                "content": "You are a memorial media safety reviewer. Reply with JSON only.",
            }
        ]
        frame = None
        if (not is_url) and media_type == "video" and abs_path:
            frame = _extract_video_frame_jpeg(abs_path)

        if frame:
            import base64
            b64 = base64.b64encode(frame).decode("ascii")
            messages.append({
                "role": "user",
                "content": [
                    {"type": "text", "text": context},
                    {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{b64}"}},
                ],
            })
        else:
            messages.append({"role": "user", "content": context})

        resp = client.chat.completions.create(
            model=os.getenv("DECEASED_MEDIA_AI_MODEL") or "gpt-4o-mini",
            messages=messages,
            temperature=0,
            max_tokens=200,
        )
        text = (resp.choices[0].message.content or "").strip()
        # strip code fences if any
        if text.startswith("```"):
            text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.I | re.M).strip()
        data = json.loads(text)
        ok = bool(data.get("approved"))
        reason = str(data.get("reason") or ("적합" if ok else "부적합")).strip()[:400]
        return ReviewResult(ok, "ai", reason)
    except Exception as exc:
        logger.warning("AI review failed, heuristic approve: %s", exc)
        return ReviewResult(
            True,
            "heuristic",
            f"AI 심사 실패로 휴리스틱 승인 ({exc})",
        )


def normalize_media_source_url(url: str) -> str:
    """외부 동영상/음성 URL 정규화. 실패 시 ValueError."""
    raw = (url or "").strip()
    if not raw:
        raise ValueError("URL을 입력해 주세요.")
    # 붙여넣기 시 앞뒤 따옴표·공백
    raw = raw.strip().strip('"').strip("'")
    if not re.match(r"^https?://", raw, re.I):
        raise ValueError("http:// 또는 https:// URL만 사용할 수 있습니다.")
    try:
        from urllib.parse import urlparse, urlunparse
        p = urlparse(raw)
        if not p.netloc:
            raise ValueError("올바른 URL이 아닙니다.")
        # 위험 스킴/로컬 차단
        host = (p.hostname or "").lower()
        if host in {"localhost", "127.0.0.1", "0.0.0.0"} or host.endswith(".local"):
            raise ValueError("로컬 주소는 사용할 수 없습니다.")
        return urlunparse((p.scheme.lower(), p.netloc, p.path or "", "", p.query, ""))
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"URL 형식이 올바르지 않습니다. ({exc})") from exc
