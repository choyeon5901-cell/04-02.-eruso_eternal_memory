# app/services/memorial_bgm.py
"""추모관 배경음악 플레이리스트 (유료 · 최대 10곡)."""
from __future__ import annotations

import logging
import os
import uuid
from typing import Any

from fastapi import HTTPException, UploadFile
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.constants.pricing import get_plan_features
from app.models.memorial_bgm_track import MemorialRoomBgmTrack
from app.models.memorial_room import MemorialRoom
from app.models.user import User
from app.services.pricing.subscription_service import get_effective_plan_code

logger = logging.getLogger(__name__)

BGM_MAX_TRACKS = 10
BGM_PLAYBACK_MODES = frozenset({"sequential", "random", "selected"})
BGM_ALLOWED_EXT = {".mp3", ".wav", ".ogg", ".m4a", ".aac", ".flac"}
_SCHEMA_READY = False


def ensure_bgm_schema(db: Session) -> None:
    """마이그레이션 누락 시 테이블/컬럼을 런타임에 보장."""
    global _SCHEMA_READY
    if _SCHEMA_READY:
        return
    try:
        bind = db.get_bind()
        insp = inspect(bind)
        tables = set(insp.get_table_names())
        if "memorial_room_bgm_tracks" not in tables:
            db.execute(
                text(
                    """
                    CREATE TABLE memorial_room_bgm_tracks (
                      id INT AUTO_INCREMENT PRIMARY KEY,
                      room_id INT NOT NULL,
                      title VARCHAR(200) NULL,
                      file_url VARCHAR(500) NOT NULL,
                      sort_order INT NOT NULL DEFAULT 0,
                      size_bytes INT NULL,
                      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                      INDEX idx_bgm_tracks_room (room_id)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                    """
                )
            )
            db.commit()
            logger.info("created memorial_room_bgm_tracks")

        cols = {c["name"] for c in inspect(bind).get_columns("memorial_rooms")}
        if "bgm_playback_mode" not in cols:
            db.execute(
                text(
                    "ALTER TABLE memorial_rooms "
                    "ADD COLUMN bgm_playback_mode VARCHAR(20) NOT NULL DEFAULT 'sequential'"
                )
            )
            db.commit()
            logger.info("added memorial_rooms.bgm_playback_mode")
        if "bgm_selected_track_id" not in cols:
            db.execute(
                text(
                    "ALTER TABLE memorial_rooms "
                    "ADD COLUMN bgm_selected_track_id INT NULL"
                )
            )
            db.commit()
            logger.info("added memorial_rooms.bgm_selected_track_id")

        # 레거시 1곡 이관
        db.execute(
            text(
                """
                INSERT INTO memorial_room_bgm_tracks (room_id, title, file_url, sort_order, created_at)
                SELECT r.id, COALESCE(NULLIF(r.bgm_title, ''), '배경음악'), r.bgm_url, 0, NOW()
                FROM memorial_rooms r
                WHERE r.bgm_url IS NOT NULL AND r.bgm_url <> ''
                  AND NOT EXISTS (
                    SELECT 1 FROM memorial_room_bgm_tracks t WHERE t.room_id = r.id
                  )
                """
            )
        )
        db.commit()
        _SCHEMA_READY = True
    except Exception:
        logger.exception("ensure_bgm_schema failed")
        try:
            db.rollback()
        except Exception:
            pass
        # 다음 요청에서 재시도
        _SCHEMA_READY = False
        raise HTTPException(
            status_code=503,
            detail="배경음악 DB 준비가 필요합니다. 관리자에게 025_memorial_bgm_tracks 마이그레이션을 요청하세요.",
        )


def require_memorial_music(db: Session, room: MemorialRoom, *, as_admin: bool = False) -> str:
    """요금제 memorial_music 플래그 확인 (FREE 체험 포함 개방). 관리자는 우회."""
    if as_admin:
        return "ADMIN"
    owner_id = int(room.owner_user_id or 0)
    if not owner_id:
        raise HTTPException(status_code=400, detail="추모관 소유자가 없습니다.")

    plan = (get_effective_plan_code(db, owner_id) or "FREE").upper()
    try:
        user = db.query(User).filter(User.id == owner_id).first()
        cached = (getattr(user, "plan_code", None) or "").upper()
        if plan in ("", "FREE") and cached in ("SHARE", "ETERNAL"):
            plan = cached
    except Exception:
        pass

    # FREE 체험(3개월): 기능 전부 개방 — 수량 한도만 usage gate에서 제한
    if plan == "FREE":
        return plan

    feat = get_plan_features(plan) or get_plan_features("FREE")
    if not getattr(feat, "memorial_music", False):
        raise HTTPException(
            status_code=403,
            detail={
                "code": "MEMORIAL_MUSIC_LOCKED",
                "message": "현재 요금제에서는 배경음악을 사용할 수 없습니다. (무료 체험·공유·영속에서 이용 가능)",
                "plan_code": plan,
                "feature": "memorial_music",
            },
        )
    return plan


def serialize_track(t: MemorialRoomBgmTrack) -> dict[str, Any]:
    return {
        "id": t.id,
        "room_id": t.room_id,
        "title": t.title,
        "file_url": t.file_url,
        "sort_order": int(t.sort_order or 0),
        "size_bytes": t.size_bytes,
        "created_at": t.created_at.isoformat() if t.created_at else None,
    }


def list_tracks(db: Session, room_id: int) -> list[MemorialRoomBgmTrack]:
    return (
        db.query(MemorialRoomBgmTrack)
        .filter(MemorialRoomBgmTrack.room_id == room_id)
        .order_by(MemorialRoomBgmTrack.sort_order.asc(), MemorialRoomBgmTrack.id.asc())
        .all()
    )


def ensure_legacy_migrated(db: Session, room: MemorialRoom) -> list[MemorialRoomBgmTrack]:
    tracks = list_tracks(db, room.id)
    if tracks:
        return tracks
    url = (getattr(room, "bgm_url", None) or "").strip()
    if not url:
        return []
    track = MemorialRoomBgmTrack(
        room_id=room.id,
        title=(getattr(room, "bgm_title", None) or "배경음악"),
        file_url=url,
        sort_order=0,
    )
    db.add(track)
    db.flush()
    return list_tracks(db, room.id)


def _playback_mode(room: MemorialRoom) -> str:
    try:
        return (getattr(room, "bgm_playback_mode", None) or "sequential").lower()
    except Exception:
        return "sequential"


def sync_room_legacy_fields(room: MemorialRoom, tracks: list[MemorialRoomBgmTrack]) -> None:
    if not tracks:
        room.bgm_url = None
        room.bgm_title = None
        try:
            room.bgm_selected_track_id = None
        except Exception:
            pass
        return
    mode = _playback_mode(room)
    selected = None
    try:
        sel_id = getattr(room, "bgm_selected_track_id", None)
    except Exception:
        sel_id = None
    if mode == "selected" and sel_id:
        selected = next((t for t in tracks if t.id == sel_id), None)
    pick = selected or tracks[0]
    room.bgm_url = pick.file_url
    room.bgm_title = pick.title
    if mode == "selected":
        try:
            room.bgm_selected_track_id = pick.id
        except Exception:
            pass


def bgm_payload(db: Session, room: MemorialRoom) -> dict[str, Any]:
    try:
        ensure_bgm_schema(db)
        tracks = ensure_legacy_migrated(db, room)
        sync_room_legacy_fields(room, tracks)
    except HTTPException:
        tracks = []
    except Exception:
        logger.exception("bgm_payload failed room=%s", getattr(room, "id", None))
        tracks = []
    return {
        "bgm_url": getattr(room, "bgm_url", None),
        "bgm_title": getattr(room, "bgm_title", None),
        "bgm_autoplay": bool(getattr(room, "bgm_autoplay", True)),
        "bgm_volume": max(0, min(100, int(getattr(room, "bgm_volume", 40) if getattr(room, "bgm_volume", None) is not None else 40))),
        "bgm_playback_mode": _playback_mode(room),
        "bgm_selected_track_id": getattr(room, "bgm_selected_track_id", None),
        "bgm_tracks": [serialize_track(t) for t in tracks],
        "bgm_max_tracks": BGM_MAX_TRACKS,
        "bgm_track_count": len(tracks),
    }


async def add_track(
    db: Session,
    room: MemorialRoom,
    *,
    file: UploadFile,
    title: str,
    upload_root: str,
    as_admin: bool = False,
) -> MemorialRoomBgmTrack:
    ensure_bgm_schema(db)
    require_memorial_music(db, room, as_admin=as_admin)
    tracks = ensure_legacy_migrated(db, room)
    if len(tracks) >= BGM_MAX_TRACKS:
        raise HTTPException(status_code=400, detail=f"배경음악은 최대 {BGM_MAX_TRACKS}곡까지 등록할 수 있습니다.")

    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in BGM_ALLOWED_EXT:
        raise HTTPException(status_code=400, detail=f"지원 형식: {', '.join(sorted(BGM_ALLOWED_EXT))}")

    save_dir = os.path.join(upload_root, "uploads", "bgm", f"room_{room.id}")
    os.makedirs(save_dir, exist_ok=True)
    filename = f"track_{uuid.uuid4().hex[:12]}{ext}"
    save_path = os.path.join(save_dir, filename)
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="빈 음악 파일입니다.")
    with open(save_path, "wb") as f_out:
        f_out.write(content)

    next_order = (max((t.sort_order or 0) for t in tracks) + 1) if tracks else 0
    track = MemorialRoomBgmTrack(
        room_id=room.id,
        title=(title or "").strip() or os.path.splitext(file.filename or "배경음악")[0],
        file_url=f"/uploads/bgm/room_{room.id}/{filename}",
        sort_order=next_order,
        size_bytes=len(content),
    )
    db.add(track)
    db.flush()
    tracks = list_tracks(db, room.id)
    sync_room_legacy_fields(room, tracks)
    db.commit()
    db.refresh(track)
    logger.info("bgm track added room=%s track=%s total=%s", room.id, track.id, len(tracks))
    return track


def delete_track(db: Session, room: MemorialRoom, track_id: int, *, as_admin: bool = False) -> None:
    ensure_bgm_schema(db)
    require_memorial_music(db, room, as_admin=as_admin)
    track = (
        db.query(MemorialRoomBgmTrack)
        .filter(MemorialRoomBgmTrack.id == track_id, MemorialRoomBgmTrack.room_id == room.id)
        .first()
    )
    if not track:
        raise HTTPException(status_code=404, detail="곡을 찾을 수 없습니다.")
    db.delete(track)
    db.flush()
    tracks = list_tracks(db, room.id)
    try:
        if getattr(room, "bgm_selected_track_id", None) == track_id:
            room.bgm_selected_track_id = tracks[0].id if tracks else None
    except Exception:
        pass
    sync_room_legacy_fields(room, tracks)
    db.commit()


def update_settings(
    db: Session,
    room: MemorialRoom,
    *,
    bgm_autoplay: bool | None = None,
    bgm_volume: int | None = None,
    bgm_playback_mode: str | None = None,
    bgm_selected_track_id: int | None = None,
    as_admin: bool = False,
) -> dict[str, Any]:
    ensure_bgm_schema(db)
    require_memorial_music(db, room, as_admin=as_admin)
    tracks = ensure_legacy_migrated(db, room)
    if bgm_autoplay is not None:
        room.bgm_autoplay = bgm_autoplay
    if bgm_volume is not None:
        room.bgm_volume = max(0, min(100, int(bgm_volume)))
    if bgm_playback_mode is not None:
        mode = str(bgm_playback_mode).strip().lower()
        if mode not in BGM_PLAYBACK_MODES:
            raise HTTPException(status_code=400, detail="재생 모드는 sequential|random|selected 입니다.")
        room.bgm_playback_mode = mode
    if bgm_selected_track_id is not None:
        tid = int(bgm_selected_track_id)
        if tid and not any(t.id == tid for t in tracks):
            raise HTTPException(status_code=400, detail="선택한 곡이 플레이리스트에 없습니다.")
        room.bgm_selected_track_id = tid or None
    sync_room_legacy_fields(room, tracks)
    db.commit()
    return bgm_payload(db, room)


def clear_all(db: Session, room: MemorialRoom, *, as_admin: bool = False) -> None:
    ensure_bgm_schema(db)
    require_memorial_music(db, room, as_admin=as_admin)
    db.query(MemorialRoomBgmTrack).filter(MemorialRoomBgmTrack.room_id == room.id).delete()
    room.bgm_url = None
    room.bgm_title = None
    try:
        room.bgm_selected_track_id = None
    except Exception:
        pass
    db.commit()
