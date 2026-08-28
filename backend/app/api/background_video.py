# background_video.py — 추모관 배경영상 멀티 슬롯
# 요금제 videos 한도(FREE/PRESERVE=1, SHARE=2, ETERNAL=3)
# 활성 클립 → memorial_rooms.bg_video_* 동기화 (공개관 호환)

from __future__ import annotations

import os
import shutil
import threading
import uuid
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.constants.pricing import get_plan_features
from app.db import get_db
from app.models.memorial_bg_video import MemorialRoomBgVideo
from app.models.memorial_room import MemorialRoom
from app.models.user import User
from app.services.jwt_service import get_current_user_id
from app.services.pricing.subscription_service import get_effective_plan_code

router = APIRouter(prefix="/api/app/memorial", tags=["background-video"])

_API_DIR = Path(__file__).resolve().parent
_APP_DIR = _API_DIR.parent
_BACKEND_DIR = _APP_DIR.parent
UPLOAD_DIR = _BACKEND_DIR / "uploads"
VIDEO_DIR = UPLOAD_DIR / "bgvideos"
POSTER_DIR = UPLOAD_DIR / "bgposters"
TMP_DIR = UPLOAD_DIR / "_tmp_video"
ERROR_DIR = UPLOAD_DIR / "_bgvideo_errors"

for d in [VIDEO_DIR, POSTER_DIR, TMP_DIR, ERROR_DIR]:
    d.mkdir(parents=True, exist_ok=True)

MAX_OUTPUT_SIZE_BYTES = 20 * 1024 * 1024   # 공개 재생본 목표 상한
MAX_OUTPUT_DURATION_SEC = 15.0               # 공개 재생본 길이
# 원본 업로드 허용(서버가 자동 트리밍·압축)
MAX_UPLOAD_SIZE_BYTES = 100 * 1024 * 1024   # 100MB
MAX_UPLOAD_DURATION_SEC = 300.0             # 5분 (앞 15초만 사용)
TARGET_OUTPUT_SIZE_BYTES = 18 * 1024 * 1024  # 여유 두고 압축
ALLOWED_MIMETYPES = {
    "video/mp4", "video/quicktime", "video/x-m4v",
    "video/webm", "video/hevc", "video/avi",
    "video/x-msvideo", "video/x-matroska",
    "application/octet-stream",
    "",
}
ALLOWED_EXTS = {".mp4", ".mov", ".m4v", ".webm", ".avi", ".mkv", ".hevc", ".3gp"}

# 하위 호환 별칭
MAX_SIZE_BYTES = MAX_UPLOAD_SIZE_BYTES
MAX_DURATION_SEC = MAX_UPLOAD_DURATION_SEC


def _resolve_bin(binary_name: str, env_name: str) -> str | None:
    configured = (os.getenv(env_name) or "").strip()
    candidates = []
    if configured:
        candidates.append(configured)
    candidates.append(binary_name)

    winget_root = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages"
    if winget_root.is_dir():
        for p in winget_root.glob(f"Gyan.FFmpeg*/ffmpeg-*/bin/{binary_name}.exe"):
            candidates.append(str(p))
        for p in winget_root.glob(f"Gyan.FFmpeg*/ffmpeg-*/bin/{binary_name}"):
            candidates.append(str(p))

    for extra in (
        rf"C:\ffmpeg\bin\{binary_name}.exe",
        rf"C:\Program Files\ffmpeg\bin\{binary_name}.exe",
        f"/usr/bin/{binary_name}",
        f"/usr/local/bin/{binary_name}",
    ):
        candidates.append(extra)

    seen = set()
    for c in candidates:
        if not c or c in seen:
            continue
        seen.add(c)
        if os.path.isfile(c):
            return c
        found = shutil.which(c)
        if found:
            return found
    return None


def _ffmpeg() -> str:
    path = _resolve_bin("ffmpeg", "FFMPEG_BINARY")
    if not path:
        raise RuntimeError(
            "ffmpeg를 찾을 수 없습니다. FFMPEG_BINARY를 backend/.env에 설정하거나 PATH에 추가하세요."
        )
    return path


def _ffprobe() -> str:
    path = _resolve_bin("ffprobe", "FFPROBE_BINARY")
    if path:
        return path
    ff = _resolve_bin("ffmpeg", "FFMPEG_BINARY")
    if ff:
        sibling = str(Path(ff).with_name("ffprobe.exe" if os.name == "nt" else "ffprobe"))
        if os.path.isfile(sibling):
            return sibling
    raise RuntimeError("ffprobe를 찾을 수 없습니다.")


def _is_admin_user(user: User | None) -> bool:
    if not user:
        return False
    role = (getattr(user, "role", None) or "").strip().lower()
    user_type = (getattr(user, "user_type", None) or "").strip().lower()
    return role in ("admin", "staff") or user_type in ("admin", "staff")


def _get_room_for_owner_or_admin(db: Session, room_id: int, user_id: int) -> MemorialRoom:
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    user = db.query(User).filter(User.id == user_id).first()
    is_owner = room.owner_user_id is not None and int(room.owner_user_id) == int(user_id)
    if not is_owner and not _is_admin_user(user):
        raise HTTPException(status_code=403, detail="수정 권한이 없습니다.")
    return room


def _ext_ok(filename: str | None) -> bool:
    ext = Path(filename or "").suffix.lower()
    return ext in ALLOWED_EXTS or ext == ""


def _unlink_url(url: str | None) -> None:
    if not url:
        return
    fpath = _BACKEND_DIR / url.lstrip("/")
    Path(fpath).unlink(missing_ok=True)


def _video_limit_for_owner(db: Session, room: MemorialRoom) -> int:
    """요금제 videos 한도. FREE/PRESERVE=1, SHARE=2, ETERNAL=3."""
    # constants 기준 (단일 소스) — DB features_json 과 무관하게 강제
    PLAN_VIDEO_LIMITS = {
        "FREE": 1,
        "PRESERVE": 1,
        "SHARE": 2,
        "ETERNAL": 3,
    }
    owner_id = int(room.owner_user_id or 0)
    if owner_id <= 0:
        return 1
    plan_code = (get_effective_plan_code(db, owner_id) or "FREE").strip().upper()
    if plan_code in PLAN_VIDEO_LIMITS:
        return PLAN_VIDEO_LIMITS[plan_code]
    features = get_plan_features(plan_code)
    if features is not None:
        try:
            return max(1, int(getattr(features, "videos", 1) or 1))
        except (TypeError, ValueError):
            pass
    return 1


def _count_slots(db: Session, room_id: int) -> int:
    return (
        db.query(MemorialRoomBgVideo)
        .filter(
            MemorialRoomBgVideo.room_id == room_id,
            MemorialRoomBgVideo.status.in_(("ready", "processing")),
        )
        .count()
    )


def _serialize_track(t: MemorialRoomBgVideo) -> dict:
    return {
        "id": t.id,
        "title": t.title,
        "file_url": t.file_url,
        "poster_url": t.poster_url,
        "duration_sec": t.duration_sec,
        "size_bytes": t.size_bytes,
        "status": t.status,
        "is_active": bool(t.is_active),
        "sort_order": t.sort_order,
        "error_message": t.error_message,
        "created_at": t.created_at.isoformat() if t.created_at else None,
    }


def _apply_active_to_room(room: MemorialRoom, active: MemorialRoomBgVideo) -> None:
    """활성 트랙 → memorial_rooms.bg_video_* 미러 (공개관 재생용)."""
    room.bg_video_url = active.file_url
    room.bg_video_poster_url = active.poster_url
    # Column(String) — float 그대로 넣으면 일부 ORM/세션에서 flush 누락될 수 있어 문자열로 통일
    room.bg_video_duration = (
        str(active.duration_sec) if active.duration_sec is not None else None
    )
    room.bg_video_size_bytes = active.size_bytes
    room.bg_video_status = "ready" if active.status == "ready" and active.file_url else active.status
    room.bg_video_uploaded_at = active.created_at or datetime.utcnow()


def _set_active_track(db: Session, room: MemorialRoom, track: MemorialRoomBgVideo) -> None:
    """지정 트랙만 활성 + room 미러를 한 번에 맞춤 (is_active 가 단일 기준).

    ORM 객체 갱신만으로는 expire/identity 이슈로 room 미러가 안 남는 경우가 있어
    is_active + bg_video_* 는 bulk UPDATE 로 강제 반영한다.
    """
    tid = int(track.id)
    rid = int(room.id)
    file_url = track.file_url
    poster_url = track.poster_url
    duration_sec = (
        str(track.duration_sec) if track.duration_sec is not None else None
    )
    size_bytes = track.size_bytes
    status = track.status or "processing"
    uploaded_at = track.created_at or datetime.utcnow()

    # 1) 플래그 정리 (단일 활성)
    db.query(MemorialRoomBgVideo).filter(
        MemorialRoomBgVideo.room_id == rid,
    ).update({"is_active": False}, synchronize_session=False)
    db.query(MemorialRoomBgVideo).filter(
        MemorialRoomBgVideo.id == tid,
    ).update({"is_active": True}, synchronize_session=False)

    # 2) 공개 미러 = 활성 트랙 (SQL 직접 — 공개관이 읽는 memorial_rooms.bg_video_url)
    if status == "ready" and file_url:
        db.query(MemorialRoom).filter(MemorialRoom.id == rid).update(
            {
                "bg_video_url": file_url,
                "bg_video_poster_url": poster_url,
                "bg_video_duration": duration_sec,
                "bg_video_size_bytes": size_bytes,
                "bg_video_status": "ready",
                "bg_video_uploaded_at": uploaded_at,
            },
            synchronize_session=False,
        )
    else:
        db.query(MemorialRoom).filter(MemorialRoom.id == rid).update(
            {
                "bg_video_status": status,
                "bg_video_url": None,
                "bg_video_poster_url": None,
            },
            synchronize_session=False,
        )

    # 3) 호출측 room/track 객체에도 동일 값 반영 (응답·이후 로직용)
    db.expire_all()
    fresh_room = db.query(MemorialRoom).filter(MemorialRoom.id == rid).one()
    fresh_track = db.query(MemorialRoomBgVideo).filter(MemorialRoomBgVideo.id == tid).one()
    room.bg_video_url = fresh_room.bg_video_url
    room.bg_video_poster_url = fresh_room.bg_video_poster_url
    room.bg_video_duration = fresh_room.bg_video_duration
    room.bg_video_size_bytes = fresh_room.bg_video_size_bytes
    room.bg_video_status = fresh_room.bg_video_status
    room.bg_video_uploaded_at = fresh_room.bg_video_uploaded_at
    track.is_active = True
    track.file_url = fresh_track.file_url
    track.poster_url = fresh_track.poster_url
    track.status = fresh_track.status


def _heal_active_vs_room(db: Session, room: MemorialRoom) -> list[MemorialRoomBgVideo]:
    """
    불일치 복구. 단일 기준 = is_active.
    공개 URL(room.bg_video_*) 은 항상 활성 트랙에 맞춘다.
    """
    tracks = (
        db.query(MemorialRoomBgVideo)
        .filter(MemorialRoomBgVideo.room_id == room.id)
        .order_by(MemorialRoomBgVideo.sort_order, MemorialRoomBgVideo.id)
        .all()
    )
    if not tracks:
        return tracks

    ready = [t for t in tracks if t.status == "ready" and t.file_url]
    if not ready:
        return tracks

    flagged = [t for t in ready if bool(t.is_active)]
    # 복수 활성이면 가장 최근 id 하나만
    if len(flagged) > 1:
        keep = max(flagged, key=lambda t: int(t.id))
        _set_active_track(db, room, keep)
        db.commit()
        return (
            db.query(MemorialRoomBgVideo)
            .filter(MemorialRoomBgVideo.room_id == room.id)
            .order_by(MemorialRoomBgVideo.sort_order, MemorialRoomBgVideo.id)
            .all()
        )

    if len(flagged) == 1:
        active = flagged[0]
        # room 미러가 다르면 is_active 기준으로 room 수정 (반대 방향 금지)
        if (room.bg_video_url or "").strip() != (active.file_url or "").strip():
            _apply_active_to_room(room, active)
            db.commit()
        return tracks

    # 활성 없음 → room URL 트랙이 있으면 그걸 활성, 없으면 첫 ready
    url = (room.bg_video_url or "").strip()
    by_url = next((t for t in ready if (t.file_url or "").strip() == url), None) if url else None
    pick = by_url or ready[0]
    _set_active_track(db, room, pick)
    db.commit()
    return (
        db.query(MemorialRoomBgVideo)
        .filter(MemorialRoomBgVideo.room_id == room.id)
        .order_by(MemorialRoomBgVideo.sort_order, MemorialRoomBgVideo.id)
        .all()
    )


def _sync_room_from_active(db: Session, room: MemorialRoom) -> None:
    db.flush()
    active = (
        db.query(MemorialRoomBgVideo)
        .filter(
            MemorialRoomBgVideo.room_id == room.id,
            MemorialRoomBgVideo.is_active == True,  # noqa: E712
            MemorialRoomBgVideo.status == "ready",
        )
        .first()
    )
    if not active:
        # ready 중 하나라도 있으면 첫 번째를 활성
        ready = (
            db.query(MemorialRoomBgVideo)
            .filter(
                MemorialRoomBgVideo.room_id == room.id,
                MemorialRoomBgVideo.status == "ready",
            )
            .order_by(MemorialRoomBgVideo.sort_order, MemorialRoomBgVideo.id)
            .first()
        )
        if ready:
            _set_active_track(db, room, ready)
            return

    if active:
        _apply_active_to_room(room, active)
    else:
        processing = (
            db.query(MemorialRoomBgVideo)
            .filter(
                MemorialRoomBgVideo.room_id == room.id,
                MemorialRoomBgVideo.status == "processing",
            )
            .first()
        )
        if processing:
            room.bg_video_status = "processing"
            room.bg_video_url = None
            room.bg_video_poster_url = None
        else:
            failed = (
                db.query(MemorialRoomBgVideo)
                .filter(
                    MemorialRoomBgVideo.room_id == room.id,
                    MemorialRoomBgVideo.status == "failed",
                )
                .first()
            )
            room.bg_video_url = None
            room.bg_video_poster_url = None
            room.bg_video_duration = None
            room.bg_video_size_bytes = None
            room.bg_video_status = "failed" if failed else "none"
            room.bg_video_uploaded_at = None
            if room.bg_hero_type == "video" and not failed:
                room.bg_hero_type = "image"


def _ensure_legacy_migrated(db: Session, room: MemorialRoom) -> None:
    existing = (
        db.query(MemorialRoomBgVideo)
        .filter(MemorialRoomBgVideo.room_id == room.id)
        .count()
    )
    if existing:
        return
    if not room.bg_video_url:
        return
    track = MemorialRoomBgVideo(
        room_id=room.id,
        title="배경영상",
        file_url=room.bg_video_url,
        poster_url=room.bg_video_poster_url,
        duration_sec=room.bg_video_duration,
        size_bytes=room.bg_video_size_bytes,
        status=room.bg_video_status or "ready",
        is_active=True,
        sort_order=0,
        created_at=room.bg_video_uploaded_at or datetime.utcnow(),
    )
    db.add(track)
    db.commit()


def _activate_track(db: Session, room: MemorialRoom, track_id: int) -> MemorialRoomBgVideo:
    track = (
        db.query(MemorialRoomBgVideo)
        .filter(
            MemorialRoomBgVideo.id == track_id,
            MemorialRoomBgVideo.room_id == room.id,
        )
        .first()
    )
    if not track:
        raise HTTPException(status_code=404, detail="영상을 찾을 수 없습니다.")
    if track.status != "ready":
        raise HTTPException(status_code=400, detail="준비 완료된 영상만 활성화할 수 있습니다.")
    rid = int(room.id)
    _set_active_track(db, room, track)
    db.commit()
    # expire_all 이후 호출측 room/track 재바인딩
    track = db.query(MemorialRoomBgVideo).filter(MemorialRoomBgVideo.id == track_id).one()
    room_fresh = db.query(MemorialRoom).filter(MemorialRoom.id == rid).one()
    # 호출측 room 객체에도 미러 복사 (응답용)
    room.bg_video_url = room_fresh.bg_video_url
    room.bg_video_poster_url = room_fresh.bg_video_poster_url
    room.bg_video_duration = room_fresh.bg_video_duration
    room.bg_video_size_bytes = room_fresh.bg_video_size_bytes
    room.bg_video_status = room_fresh.bg_video_status
    return track


# ══════════════════════════════════════════════════════════════════════════════
# GET list
# ══════════════════════════════════════════════════════════════════════════════
@router.get("/{room_id}/background-videos")
def list_bg_videos(
    room_id: int,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_for_owner_or_admin(db, room_id, user_id)
    _ensure_legacy_migrated(db, room)
    tracks = _heal_active_vs_room(db, room)
    limit = _video_limit_for_owner(db, room)
    used = sum(1 for t in tracks if t.status in ("ready", "processing"))
    return {
        "limit": limit,
        "used": used,
        "remaining": max(0, limit - used),
        "items": [_serialize_track(t) for t in tracks],
        "active_id": next((t.id for t in tracks if t.is_active and t.status == "ready"), None),
        "bg_hero_type": room.bg_hero_type,
        "bg_video_status": room.bg_video_status,
        "bg_video_url": room.bg_video_url,
    }


# ══════════════════════════════════════════════════════════════════════════════
# POST upload
# ══════════════════════════════════════════════════════════════════════════════
@router.post("/{room_id}/background-video")
async def upload_bg_video(
    room_id: int,
    video: UploadFile = File(...),
    duration: float | None = Form(None),
    title: str | None = Form(None),
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_for_owner_or_admin(db, room_id, user_id)
    user = db.query(User).filter(User.id == user_id).first()
    if not _is_admin_user(user):
        from app.services.pricing.usage_gate_service import enforce_writable_subscription
        owner_id = int(room.owner_user_id or user_id)
        enforce_writable_subscription(db, owner_id, action="BG_VIDEO_UPLOAD")
    _ensure_legacy_migrated(db, room)

    try:
        _ffmpeg()
        _ffprobe()
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    mime = (video.content_type or "").lower().split(";")[0].strip()
    if mime not in ALLOWED_MIMETYPES and not _ext_ok(video.filename):
        raise HTTPException(
            status_code=400,
            detail="지원하지 않는 파일 형식입니다. (허용: mp4, mov, webm 등)",
        )

    content = await video.read()
    if not content:
        raise HTTPException(status_code=400, detail="빈 파일입니다.")
    if len(content) > MAX_UPLOAD_SIZE_BYTES:
        mb = len(content) / (1024 * 1024)
        raise HTTPException(
            status_code=413,
            detail=f"원본 파일이 너무 큽니다. ({mb:.0f}MB) 최대 {MAX_UPLOAD_SIZE_BYTES // (1024 * 1024)}MB까지 업로드할 수 있습니다. (서버가 15초·20MB로 자동 압축합니다)",
        )

    # duration 힌트는 참고만 — 초과해도 앞 15초로 자동 자름 (거절하지 않음)
    if duration and duration > MAX_UPLOAD_DURATION_SEC:
        raise HTTPException(
            status_code=400,
            detail=f"영상이 너무 깁니다. ({duration:.0f}초) 최대 {int(MAX_UPLOAD_DURATION_SEC)}초(5분)까지 업로드할 수 있습니다. 앞 15초만 사용합니다.",
        )

    limit = _video_limit_for_owner(db, room)
    used = _count_slots(db, room_id)
    replace_track: MemorialRoomBgVideo | None = None

    if used >= limit:
        if limit == 1:
            # 단일 슬롯: 기존 ready/processing 교체
            replace_track = (
                db.query(MemorialRoomBgVideo)
                .filter(
                    MemorialRoomBgVideo.room_id == room_id,
                    MemorialRoomBgVideo.status.in_(("ready", "processing", "failed")),
                )
                .order_by(MemorialRoomBgVideo.is_active.desc(), MemorialRoomBgVideo.id)
                .first()
            )
            if replace_track:
                _unlink_url(replace_track.file_url)
                _unlink_url(replace_track.poster_url)
            else:
                raise HTTPException(
                    status_code=403,
                    detail="추모영상 한도(1컷)에 도달했습니다. 기존 영상을 삭제 후 다시 시도하세요.",
                )
        else:
            raise HTTPException(
                status_code=403,
                detail=f"추모영상 한도({limit}컷)에 도달했습니다. 기존 영상을 삭제하거나 요금제를 업그레이드하세요.",
            )

    suffix = Path(video.filename or "v.mp4").suffix.lower() or ".mp4"
    if suffix not in ALLOWED_EXTS:
        suffix = ".mp4"
    tmp_name = f"tmp_{room_id}_{uuid.uuid4().hex[:8]}{suffix}"
    tmp_path = TMP_DIR / tmp_name
    tmp_path.write_bytes(content)

    try:
        probe_dur = _ffprobe_duration(str(tmp_path))
        if probe_dur > MAX_UPLOAD_DURATION_SEC:
            tmp_path.unlink(missing_ok=True)
            raise HTTPException(
                status_code=422,
                detail=f"영상이 너무 깁니다. ({probe_dur:.0f}초) 최대 {int(MAX_UPLOAD_DURATION_SEC)}초까지 가능하며, 앞 15초만 사용합니다.",
            )
    except HTTPException:
        raise
    except Exception:
        pass

    max_order = (
        db.query(MemorialRoomBgVideo)
        .filter(MemorialRoomBgVideo.room_id == room_id)
        .count()
    )

    if replace_track:
        track = replace_track
        track.title = (title or "").strip() or track.title or "배경영상"
        track.file_url = None
        track.poster_url = None
        track.duration_sec = None
        track.size_bytes = None
        track.status = "processing"
        track.error_message = None
        track.updated_at = datetime.utcnow()
        # 교체 업로드 = 이 트랙을 공개 재생으로
        for t in db.query(MemorialRoomBgVideo).filter(MemorialRoomBgVideo.room_id == room_id):
            t.is_active = t.id == track.id
        track.is_active = True
    else:
        # 새 업로드는 항상 공개 재생 대상으로 (변경 의도)
        for t in db.query(MemorialRoomBgVideo).filter(MemorialRoomBgVideo.room_id == room_id):
            t.is_active = False
        track = MemorialRoomBgVideo(
            room_id=room_id,
            title=(title or "").strip() or f"배경영상 {used + 1}",
            status="processing",
            is_active=True,
            sort_order=max_order,
            created_at=datetime.utcnow(),
        )
        db.add(track)

    room.bg_video_status = "processing"
    room.bg_video_uploaded_at = datetime.utcnow()
    room.bg_video_url = None
    room.bg_video_poster_url = None
    db.commit()
    db.refresh(track)

    thread = threading.Thread(
        target=_normalize_worker,
        args=(room_id, track.id, str(tmp_path)),
        daemon=True,
    )
    thread.start()

    src_mb = len(content) / (1024 * 1024)
    return {
        "status": "processing",
        "track_id": track.id,
        "limit": limit,
        "estimated_ready_seconds": 90 if src_mb > 30 else 60,
        "auto_compress": True,
        "message": "업로드 완료. 앞 15초만 사용해 20MB 이하로 자동 압축합니다. 완료되면 반영됩니다.",
    }


@router.get("/{room_id}/background-video/status")
def get_bg_video_status(
    room_id: int,
    db: Session = Depends(get_db),
):
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")

    payload = {
        "status": room.bg_video_status,
        "bg_video_url": room.bg_video_url,
        "bg_video_poster_url": room.bg_video_poster_url,
        "bg_video_duration": room.bg_video_duration,
        "bg_video_size_bytes": room.bg_video_size_bytes,
    }
    if room.bg_video_status == "failed":
        failed = (
            db.query(MemorialRoomBgVideo)
            .filter(
                MemorialRoomBgVideo.room_id == room_id,
                MemorialRoomBgVideo.status == "failed",
            )
            .order_by(MemorialRoomBgVideo.id.desc())
            .first()
        )
        payload["error"] = (failed.error_message if failed else None) or "영상 처리에 실패했습니다."
    return payload


class ActivateRequest(BaseModel):
    track_id: int


@router.post("/{room_id}/background-videos/activate")
def activate_bg_video(
    room_id: int,
    body: ActivateRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_for_owner_or_admin(db, room_id, user_id)
    track = _activate_track(db, room, body.track_id)
    return {
        "ok": True,
        "item": _serialize_track(track),
        "bg_video_status": room.bg_video_status,
        "bg_video_url": room.bg_video_url,
        "bg_video_poster_url": room.bg_video_poster_url,
        "active_id": track.id,
    }


@router.delete("/{room_id}/background-videos/{track_id}")
def delete_bg_video_track(
    room_id: int,
    track_id: int,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_for_owner_or_admin(db, room_id, user_id)
    track = (
        db.query(MemorialRoomBgVideo)
        .filter(
            MemorialRoomBgVideo.id == track_id,
            MemorialRoomBgVideo.room_id == room_id,
        )
        .first()
    )
    if not track:
        raise HTTPException(status_code=404, detail="영상을 찾을 수 없습니다.")

    _unlink_url(track.file_url)
    _unlink_url(track.poster_url)
    was_active = bool(track.is_active)
    db.delete(track)
    db.flush()
    if was_active:
        _sync_room_from_active(db, room)
    else:
        _sync_room_from_active(db, room)
    db.commit()
    return {"ok": True, "bg_video_status": room.bg_video_status}


@router.delete("/{room_id}/background-video")
def delete_bg_video(
    room_id: int,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """레거시: 활성(또는 전체) 배경영상 삭제 — 멀티 UI에서는 track DELETE 권장."""
    room = _get_room_for_owner_or_admin(db, room_id, user_id)
    _ensure_legacy_migrated(db, room)
    tracks = (
        db.query(MemorialRoomBgVideo)
        .filter(MemorialRoomBgVideo.room_id == room_id)
        .all()
    )
    for t in tracks:
        _unlink_url(t.file_url)
        _unlink_url(t.poster_url)
        db.delete(t)

    room.bg_video_url = None
    room.bg_video_poster_url = None
    room.bg_video_duration = None
    room.bg_video_size_bytes = None
    room.bg_video_status = "none"
    room.bg_video_uploaded_at = None
    if room.bg_hero_type == "video":
        room.bg_hero_type = "image"
    db.commit()
    return {"status": "none", "message": "배경영상이 삭제되었습니다."}


def _ffprobe_json(path: str) -> dict:
    import json
    import subprocess

    cmd = [
        _ffprobe(), "-v", "quiet", "-print_format", "json",
        "-show_streams", "-show_format", path,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
    if result.returncode != 0:
        raise RuntimeError(result.stderr[-400:] or "ffprobe failed")
    return json.loads(result.stdout or "{}")


def _ffprobe_duration(path: str) -> float:
    try:
        data = _ffprobe_json(path)
        fmt = data.get("format") or {}
        if fmt.get("duration"):
            return float(fmt["duration"])
        for s in data.get("streams", []):
            dur = float(s.get("duration", 0) or 0)
            if dur > 0:
                return dur
    except Exception:
        pass
    return 0.0


def _has_audio_stream(path: str) -> bool:
    try:
        data = _ffprobe_json(path)
        return any(s.get("codec_type") == "audio" for s in data.get("streams", []))
    except Exception:
        return False


def _encode_to_bg_mp4(src: str, dst: str, *, scale_w: int, crf: int, video_kbps: int | None, has_audio: bool) -> None:
    """앞 MAX_OUTPUT_DURATION_SEC초만 H.264로 인코딩."""
    import subprocess

    ffmpeg_bin = _ffmpeg()
    vf = f"scale='min({scale_w},iw)':-2"
    cmd = [
        ffmpeg_bin, "-y", "-i", src,
        "-t", str(MAX_OUTPUT_DURATION_SEC),
        "-c:v", "libx264", "-profile:v", "main", "-level", "3.1",
        "-pix_fmt", "yuv420p",
        "-preset", "veryfast",
        "-vf", vf,
        "-movflags", "+faststart",
    ]
    if video_kbps and video_kbps > 0:
        cmd.extend([
            "-b:v", f"{video_kbps}k",
            "-maxrate", f"{video_kbps}k",
            "-bufsize", f"{video_kbps * 2}k",
        ])
    else:
        cmd.extend(["-crf", str(crf)])

    if has_audio:
        cmd.extend(["-c:a", "aac", "-b:a", "96k", "-ac", "2", "-ar", "44100"])
    else:
        cmd.append("-an")
    cmd.append(dst)

    result = subprocess.run(cmd, capture_output=True, text=True, timeout=420)
    if result.returncode != 0 or not Path(dst).is_file() or Path(dst).stat().st_size < 1024:
        err = (result.stderr or result.stdout or "ffmpeg failed")[-800:]
        Path(dst).unlink(missing_ok=True)
        raise RuntimeError(f"ffmpeg 오류: {err}")


def _compress_bg_video(src: str, dst: str) -> tuple[float, int]:
    """
    원본 → 15초·≤20MB mp4.
    1차 CRF, 초과 시 비트레이트/해상도 낮춰 재압축.
    """
    has_audio = _has_audio_stream(src)
    probe_dur = _ffprobe_duration(src)
    out_dur = min(MAX_OUTPUT_DURATION_SEC, probe_dur) if probe_dur > 0 else MAX_OUTPUT_DURATION_SEC
    out_dur = max(1.0, out_dur)

    # 목표 용량 기준 비디오 비트레이트 (kbps)
    audio_bps = 96_000 if has_audio else 0
    target_bits = TARGET_OUTPUT_SIZE_BYTES * 8
    video_kbps = max(350, int((target_bits / out_dur - audio_bps) / 1000))

    attempts = [
        {"scale_w": 1080, "crf": 28, "video_kbps": None},
        {"scale_w": 720, "crf": 30, "video_kbps": min(video_kbps, 4500)},
        {"scale_w": 540, "crf": 32, "video_kbps": min(video_kbps, 2500)},
        {"scale_w": 480, "crf": 34, "video_kbps": min(max(400, video_kbps // 2), 1500)},
    ]

    last_err: Exception | None = None
    for i, opts in enumerate(attempts):
        try:
            _encode_to_bg_mp4(
                src, dst,
                scale_w=opts["scale_w"],
                crf=opts["crf"],
                video_kbps=opts["video_kbps"],
                has_audio=has_audio,
            )
            size = Path(dst).stat().st_size
            if size <= MAX_OUTPUT_SIZE_BYTES:
                duration = _ffprobe_duration(dst) or out_dur
                return duration, size
            # 다음 시도 전 삭제
            Path(dst).unlink(missing_ok=True)
            print(
                f"[BG VIDEO] compress pass {i + 1} too large "
                f"({size / 1024 / 1024:.1f}MB), retry lower quality"
            )
        except Exception as e:
            last_err = e
            Path(dst).unlink(missing_ok=True)
            print(f"[BG VIDEO] compress pass {i + 1} failed: {e}")

    if last_err:
        raise last_err
    raise RuntimeError("자동 압축 후에도 20MB 이하로 줄이지 못했습니다. 다른 영상으로 시도해 주세요.")


def _normalize_worker(room_id: int, track_id: int, tmp_path: str):
    """ffmpeg 자동 트리밍(15초)+압축(≤20MB) + 포스터 → track/room 업데이트"""
    import subprocess

    from app.db import SessionLocal

    out_name = f"bgv_{room_id}_{uuid.uuid4().hex[:8]}.mp4"
    poster_name = f"bgp_{room_id}_{uuid.uuid4().hex[:8]}.jpg"
    out_path = str(VIDEO_DIR / out_name)
    poster_path = str(POSTER_DIR / poster_name)

    db = SessionLocal()
    try:
        duration, size_bytes = _compress_bg_video(tmp_path, out_path)

        poster_cmd = [
            _ffmpeg(), "-y", "-i", out_path,
            "-ss", "00:00:00.5", "-vframes", "1", "-q:v", "2",
            poster_path,
        ]
        subprocess.run(poster_cmd, capture_output=True, timeout=30)

        track = db.query(MemorialRoomBgVideo).filter(MemorialRoomBgVideo.id == track_id).first()
        room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
        if track:
            rel_video = str(VIDEO_DIR.relative_to(_BACKEND_DIR) / out_name)
            rel_poster = str(POSTER_DIR.relative_to(_BACKEND_DIR) / poster_name)
            track.file_url = "/" + rel_video.replace(os.sep, "/")
            if Path(poster_path).is_file():
                track.poster_url = "/" + rel_poster.replace(os.sep, "/")
            track.duration_sec = str(round(duration, 2))
            track.size_bytes = size_bytes
            track.status = "ready"
            track.error_message = None
            track.updated_at = datetime.utcnow()
            if room:
                # 이 트랙이 활성이거나 다른 ready 활성이 없으면 공개 미러로 반영
                if track.is_active:
                    _set_active_track(db, room, track)
                else:
                    has_active = (
                        db.query(MemorialRoomBgVideo)
                        .filter(
                            MemorialRoomBgVideo.room_id == room_id,
                            MemorialRoomBgVideo.is_active == True,  # noqa: E712
                            MemorialRoomBgVideo.status == "ready",
                            MemorialRoomBgVideo.id != track_id,
                        )
                        .count()
                    )
                    if not has_active:
                        _set_active_track(db, room, track)
                    else:
                        _sync_room_from_active(db, room)
            db.commit()

    except Exception as e:
        try:
            track = db.query(MemorialRoomBgVideo).filter(MemorialRoomBgVideo.id == track_id).first()
            room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
            if track:
                track.status = "failed"
                track.error_message = str(e)[:500]
                track.updated_at = datetime.utcnow()
            if room:
                _sync_room_from_active(db, room)
            db.commit()
        except Exception:
            pass
        print(f"[BG VIDEO] normalize failed room={room_id} track={track_id}: {e}")
        Path(out_path).unlink(missing_ok=True)
        Path(poster_path).unlink(missing_ok=True)
    finally:
        Path(tmp_path).unlink(missing_ok=True)
        db.close()


class HeroTypeRequest(BaseModel):
    bg_hero_type: str  # "image" | "video"


@router.patch("/{room_id}/hero-type")
def set_hero_type(
    room_id: int,
    body: HeroTypeRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    if body.bg_hero_type not in ("image", "video"):
        raise HTTPException(status_code=400, detail="bg_hero_type must be 'image' or 'video'")

    room = _get_room_for_owner_or_admin(db, room_id, user_id)
    _ensure_legacy_migrated(db, room)
    _sync_room_from_active(db, room)
    db.commit()

    if body.bg_hero_type == "video" and getattr(room, "bg_video_status", "none") != "ready":
        raise HTTPException(
            status_code=400,
            detail="배경영상이 준비되지 않았습니다. 먼저 영상을 업로드하세요.",
        )

    room.bg_hero_type = body.bg_hero_type
    db.commit()
    return {"bg_hero_type": room.bg_hero_type}
