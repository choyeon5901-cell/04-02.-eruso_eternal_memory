"""고인 영상·음성 접수 API
유가족 업로드 → (사용자 확인 + AI/휴리스틱) 자동 승인 → 추모관 선택 재생
규칙:
- FREE 포함 전 요금제에서 이용 가능 (만료 구독은 usage writable 게이트)
- 추모관당 유형별 활성 1개 (영상 1 + 음성 1). 같은 유형 재업로드 시 기존은 백업 후 교체
- 재인코딩 없음. DECEASED_MEDIA_ROOT / DECEASED_MEDIA_BACKUP_ROOT
"""
from __future__ import annotations

import os
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.constants.pricing import PLAN_CODES
from app.core.date_range import apply_dt_range
from app.db import Base, engine, get_db
from app.models.memorial_deceased_media import MemorialDeceasedMedia
from app.models.memorial_room import MemorialRoom
from app.models.user import User
from app.services.deceased_media_review import (
    backup_existing_file,
    normalize_media_source_url,
    review_upload,
)
from app.services.jwt_service import verify_token
from app.services.pricing.subscription_service import get_effective_plan_code

try:
    Base.metadata.create_all(bind=engine, tables=[MemorialDeceasedMedia.__table__])
except Exception:
    pass

router = APIRouter(prefix="/api", tags=["deceased-media"])
_bearer = HTTPBearer(auto_error=False)

# FREE 체험 포함 — 전 요금제 개방 (만료 시 enforce_writable_subscription)
ALLOWED_PLANS = set(PLAN_CODES)
MAX_ACTIVE_PER_TYPE = 1  # 유형(video|audio)당 1개
MAX_ACTIVE = 2  # 추모관당 최대(영상+음성)
MAX_VIDEO_BYTES = 100 * 1024 * 1024  # 100MB
MAX_AUDIO_BYTES = 20 * 1024 * 1024   # 20MB
VIDEO_EXTS = {".mp4", ".webm", ".mov", ".m4v"}
AUDIO_EXTS = {".mp3", ".wav", ".ogg", ".m4a", ".aac"}
VIDEO_MIME = {"video/mp4", "video/webm", "video/quicktime", "video/x-m4v"}
AUDIO_MIME = {"audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/ogg", "audio/mp4", "audio/aac"}

_BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def _media_root() -> str:
    env = (os.getenv("DECEASED_MEDIA_ROOT") or "").strip()
    if env:
        return env
    return os.path.join(_BACKEND_DIR, "uploads", "deceased-media")


def _truthy(v: Any) -> bool:
    if isinstance(v, bool):
        return v
    return str(v or "").strip().lower() in {"1", "true", "yes", "y", "on"}


def _resolve_actor(
    db: Session,
    credentials: Optional[HTTPAuthorizationCredentials],
    actor_user_id: Optional[int],
) -> User:
    user = None
    if credentials and credentials.credentials:
        try:
            payload = verify_token(credentials.credentials)
            uid = payload.get("sub") or payload.get("user_id") or payload.get("id")
            if uid is not None:
                user = db.query(User).filter(User.id == int(uid)).first()
        except Exception:
            user = None
    if user is None and actor_user_id is not None:
        user = db.query(User).filter(User.id == int(actor_user_id)).first()
    if not user:
        raise HTTPException(status_code=401, detail="로그인이 필요합니다.")
    return user


def _is_admin(user: User) -> bool:
    role = (getattr(user, "role", None) or getattr(user, "user_role", None) or "").lower()
    return role in ("admin", "superadmin", "manager")


def _require_room_access(db: Session, room_id: int, user: User) -> MemorialRoom:
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    if _is_admin(user):
        return room
    if int(room.owner_user_id or 0) != int(user.id):
        raise HTTPException(status_code=403, detail="해당 추모관의 유가족만 업로드할 수 있습니다.")
    return room


def _require_plan(db: Session, room: MemorialRoom, *, as_admin: bool = False) -> str:
    if as_admin:
        return "ADMIN"
    owner_id = int(room.owner_user_id or 0)
    if not owner_id:
        raise HTTPException(status_code=400, detail="추모관 소유자가 없습니다.")
    plan = (get_effective_plan_code(db, owner_id) or "FREE").upper()
    try:
        owner = db.query(User).filter(User.id == owner_id).first()
        cached = (getattr(owner, "plan_code", None) or "").upper()
        if plan in ("", "FREE") and cached in ALLOWED_PLANS:
            plan = cached
    except Exception:
        pass
    if plan not in ALLOWED_PLANS:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "DECEASED_MEDIA_PLAN_LOCKED",
                "message": "고인 영상·음성을 이용할 수 없는 요금제입니다.",
                "plan_code": plan,
            },
        )
    return plan


# 하위 호환 별칭
_require_share_plan = _require_plan

def _user_label(user: User) -> str:
    return (
        getattr(user, "login_id", None)
        or getattr(user, "name", None)
        or f"user_{user.id}"
    )


def serialize_item(row: MemorialDeceasedMedia) -> dict[str, Any]:
    return {
        "id": row.id,
        "room_id": row.room_id,
        "media_type": row.media_type,
        "title": row.title or row.file_name or "미디어",
        "file_url": row.file_url,
        "file_name": row.file_name,
        "mime_type": row.mime_type,
        "size_bytes": row.size_bytes,
        "duration_sec": row.duration_sec,
        "status": row.status,
        "review_source": getattr(row, "review_source", None),
        "ai_review_note": getattr(row, "ai_review_note", None),
        "backup_path": getattr(row, "backup_path", None),
        "reject_reason": row.reject_reason,
        "uploaded_by": row.uploaded_by,
        "reviewed_by": row.reviewed_by,
        "reviewed_at": row.reviewed_at.isoformat() if row.reviewed_at else None,
        "sort_order": int(row.sort_order or 0),
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


def list_approved_for_room(db: Session, room_id: int) -> list[dict[str, Any]]:
    rows = (
        db.query(MemorialDeceasedMedia)
        .filter(
            MemorialDeceasedMedia.room_id == room_id,
            MemorialDeceasedMedia.status == "approved",
        )
        .order_by(MemorialDeceasedMedia.sort_order.asc(), MemorialDeceasedMedia.id.asc())
        .all()
    )
    return [serialize_item(r) for r in rows]


def attach_apply_deceased_video(
    db: Session,
    *,
    room_id: int,
    video_url: Optional[str],
    uploaded_by: Optional[int] = None,
    title: str = "추모 영상",
) -> Optional[MemorialDeceasedMedia]:
    """상담 신청 추모 영상(파일 경로·외부 URL)을 추모관 고인 미디어로 연결. 이미 있으면 유지."""
    raw = str(video_url or "").strip()
    if not raw or not room_id:
        return None
    existing = (
        db.query(MemorialDeceasedMedia)
        .filter(
            MemorialDeceasedMedia.room_id == int(room_id),
            MemorialDeceasedMedia.media_type == "video",
            MemorialDeceasedMedia.status.in_(("pending", "approved")),
        )
        .first()
    )
    if existing:
        return existing

    file_url = None
    file_name = None
    mime = None
    lower = raw.lower()
    if lower.startswith("http://") or lower.startswith("https://"):
        try:
            file_url = normalize_media_source_url(raw)
        except ValueError:
            return None
        file_name = (file_url or "")[:255]
        mime = "text/uri-list"
    else:
        path = raw.replace("\\", "/")
        if not path.startswith("/"):
            path = "/" + path
        if ".." in path or not path.startswith("/uploads/"):
            return None
        file_url = path[:500]
        file_name = Path(path).name[:255] or "video.mp4"
        mime = "video/mp4"

    now = datetime.utcnow()
    row = MemorialDeceasedMedia(
        room_id=int(room_id),
        media_type="video",
        title=(title or "추모 영상")[:200],
        file_url=file_url,
        file_name=file_name,
        mime_type=mime,
        status="approved",
        review_source="admin_apply",
        ai_review_note="상담 신청 추모 영상 자동 연결",
        uploaded_by=int(uploaded_by) if uploaded_by else None,
        reviewed_at=now,
        sort_order=0,
    )
    db.add(row)
    db.flush()
    return row


def _active_rows(
    db: Session,
    room_id: int,
    media_type: Optional[str] = None,
) -> list[MemorialDeceasedMedia]:
    q = db.query(MemorialDeceasedMedia).filter(
        MemorialDeceasedMedia.room_id == room_id,
        MemorialDeceasedMedia.status.in_(("pending", "approved")),
    )
    mtype = (media_type or "").strip().lower()
    if mtype in ("video", "audio"):
        q = q.filter(MemorialDeceasedMedia.media_type == mtype)
    return q.order_by(MemorialDeceasedMedia.id.asc()).all()


def _retire_active_same_type(
    db: Session,
    room_id: int,
    media_type: str,
    *,
    user_label: str,
    reason: str,
    exclude_id: Optional[int] = None,
) -> None:
    """같은 media_type 활성 건만 교체·비활성 (영상/음성 슬롯 분리)."""
    for old in _active_rows(db, room_id, media_type):
        if exclude_id is not None and int(old.id) == int(exclude_id):
            continue
        try:
            if not str(old.file_url or "").startswith(("http://", "https://")):
                backup = backup_existing_file(
                    file_url=old.file_url,
                    original_name=old.file_name or Path(old.file_url).name,
                    user_label=user_label,
                )
            else:
                backup = f"url:{old.file_url}"
        except Exception:
            backup = None
        old.status = "rejected"
        old.reject_reason = reason
        old.review_source = getattr(old, "review_source", None) or "manual"
        if hasattr(old, "backup_path") and backup:
            old.backup_path = str(backup)[:700]
        old.reviewed_at = datetime.utcnow()


@router.get("/memorial-rooms/{room_id}/deceased-media/public")
def public_list(room_id: int, db: Session = Depends(get_db)):
    """승인된 고인 영상·음성 (공개 추모관 재생용)."""
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    return {"items": list_approved_for_room(db, room_id)}


@router.get("/memorial-rooms/{room_id}/deceased-media")
def owner_list(
    room_id: int,
    actorUserId: Optional[int] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
):
    """유가족: 본인 추모관 접수 목록."""
    user = _resolve_actor(db, credentials, actorUserId)
    room = _require_room_access(db, room_id, user)
    rows = (
        db.query(MemorialDeceasedMedia)
        .filter(MemorialDeceasedMedia.room_id == room.id)
        .order_by(MemorialDeceasedMedia.id.desc())
        .all()
    )
    plan = "ADMIN" if _is_admin(user) else (get_effective_plan_code(db, int(room.owner_user_id or 0)) or "FREE")
    active = [r for r in rows if r.status in ("pending", "approved")]
    active_video = [r for r in active if str(r.media_type or "").lower() == "video"]
    active_audio = [r for r in active if str(r.media_type or "").lower() == "audio"]
    return {
        "items": [serialize_item(r) for r in rows],
        "plan_code": plan,
        "feature_enabled": _is_admin(user) or (str(plan).upper() in ALLOWED_PLANS),
        "auto_approve": True,
        "limits": {
            "max_active": MAX_ACTIVE,
            "max_active_per_type": MAX_ACTIVE_PER_TYPE,
            "video_max_mb": MAX_VIDEO_BYTES // (1024 * 1024),
            "audio_max_mb": MAX_AUDIO_BYTES // (1024 * 1024),
            "has_active": len(active) > 0,
            "has_active_video": len(active_video) > 0,
            "has_active_audio": len(active_audio) > 0,
        },
    }


@router.post("/memorial-rooms/{room_id}/deceased-media")
async def upload_media(
    room_id: int,
    media_type: str = Form(...),
    title: str = Form(""),
    user_confirmed: str = Form("false"),
    source_url: str = Form(""),
    actorUserId: Optional[int] = Form(None),
    file: Optional[UploadFile] = File(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
):
    """파일 또는 URL 등록 → 사용자확인+요금제+AI 심사 → 자동 승인(유형별 1개, 교체 시 백업)."""
    user = _resolve_actor(db, credentials, actorUserId)
    room = _require_room_access(db, room_id, user)
    if not _is_admin(user):
        from app.services.pricing.usage_gate_service import enforce_writable_subscription
        enforce_writable_subscription(db, int(user.id), action="DECEASED_MEDIA_UPLOAD")
    plan = _require_share_plan(db, room, as_admin=_is_admin(user))

    if not _truthy(user_confirmed):
        raise HTTPException(
            status_code=400,
            detail="고인 영상·음성임을 확인해야 업로드할 수 있습니다.",
        )

    mtype = (media_type or "").strip().lower()
    if mtype not in ("video", "audio"):
        raise HTTPException(status_code=400, detail="media_type은 video 또는 audio 여야 합니다.")

    url_raw = (source_url or "").strip()
    has_file = file is not None and bool(getattr(file, "filename", None))
    if not url_raw and not has_file:
        raise HTTPException(status_code=400, detail="파일 또는 동영상/음성 URL을 입력해 주세요.")
    if url_raw and has_file:
        raise HTTPException(status_code=400, detail="파일과 URL은 동시에 등록할 수 없습니다. 하나만 선택해 주세요.")

    # 같은 유형 활성 건만 백업 후 비활성 (영상↔음성은 공존)
    _retire_active_same_type(
        db,
        room.id,
        mtype,
        user_label=_user_label(user),
        reason="교체 업로드로 대체됨",
    )

    abs_path: Optional[Path] = None
    raw: Optional[bytes] = None
    ext = ""
    original = ""
    content_type = None
    rel_url = ""
    size_bytes = None

    if url_raw:
        try:
            rel_url = normalize_media_source_url(url_raw)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        original = rel_url
        ext = os.path.splitext(Path(rel_url.split("?")[0]).name)[1].lower()
        # URL은 확장자 강제하지 않음(유튜브 등). 재생은 프론트에서 처리.
        title_final = (title or "").strip() or ("URL 영상" if mtype == "video" else "URL 음성")
        review = review_upload(
            abs_path=None,
            raw=None,
            media_type=mtype,
            ext=ext,
            title=title_final,
            original_name=original[:200],
            room_title=getattr(room, "title", None) or "",
            memorial_name=getattr(room, "memorial_name", None) or "",
            deceased_name="",
            user_confirmed=True,
            uploader_label=_user_label(user),
            source_url=rel_url,
        )
    else:
        assert file is not None
        original = (file.filename or "media").strip()
        ext = os.path.splitext(original)[1].lower()
        content_type = (file.content_type or "").lower()

        if mtype == "video":
            if ext not in VIDEO_EXTS and content_type not in VIDEO_MIME:
                raise HTTPException(status_code=400, detail="지원 영상: mp4, webm, mov")
            max_bytes = MAX_VIDEO_BYTES
        else:
            if ext not in AUDIO_EXTS and content_type not in AUDIO_MIME:
                raise HTTPException(status_code=400, detail="지원 음성: mp3, wav, ogg, m4a, aac")
            max_bytes = MAX_AUDIO_BYTES

        raw = await file.read()
        if not raw:
            raise HTTPException(status_code=400, detail="빈 파일입니다.")
        if len(raw) > max_bytes:
            raise HTTPException(
                status_code=400,
                detail=f"파일 용량은 최대 {max_bytes // (1024 * 1024)}MB 까지입니다.",
            )
        if not ext:
            ext = ".mp4" if mtype == "video" else ".mp3"

        root = _media_root()
        room_dir = os.path.join(root, f"room_{room.id}")
        os.makedirs(room_dir, exist_ok=True)
        fname = f"{mtype}_{uuid.uuid4().hex[:12]}{ext}"
        abs_path = Path(os.path.join(room_dir, fname))
        abs_path.write_bytes(raw)
        rel_url = f"/uploads/deceased-media/room_{room.id}/{fname}"
        size_bytes = len(raw)
        title_final = (title or "").strip() or original

        review = review_upload(
            abs_path=abs_path,
            raw=raw,
            media_type=mtype,
            ext=ext,
            title=title_final,
            original_name=original,
            room_title=getattr(room, "title", None) or "",
            memorial_name=getattr(room, "memorial_name", None) or "",
            deceased_name="",
            user_confirmed=True,
            uploader_label=_user_label(user),
            source_url="",
        )

    now = datetime.utcnow()
    if review.approved:
        status = "approved"
        reject_reason = None
        reviewed_at = now
    else:
        status = "rejected"
        reject_reason = review.note
        reviewed_at = now

    row = MemorialDeceasedMedia(
        room_id=room.id,
        media_type=mtype,
        title=title_final,
        file_url=rel_url,
        file_name=(original[:255] if original else None),
        mime_type=content_type or ("text/uri-list" if url_raw else None),
        size_bytes=size_bytes,
        status=status,
        review_source=review.source,
        ai_review_note=review.note,
        backup_path=None,
        reject_reason=reject_reason,
        uploaded_by=int(user.id),
        reviewed_by=None,
        reviewed_at=reviewed_at,
        sort_order=0,
    )
    db.add(row)
    db.commit()
    db.refresh(row)

    return {
        "success": review.approved,
        "auto_approved": review.approved,
        "plan_code": plan,
        "review": {"source": review.source, "note": review.note},
        "replaced_backup": replaced_backup,
        "item": serialize_item(row),
        "source": "url" if url_raw else "file",
    }


@router.delete("/memorial-rooms/{room_id}/deceased-media/{media_id}")
def delete_own(
    room_id: int,
    media_id: int,
    actorUserId: Optional[int] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
):
    """유가족: 본인 미디어 삭제(승인본 포함). 삭제 전 백업."""
    user = _resolve_actor(db, credentials, actorUserId)
    room = _require_room_access(db, room_id, user)
    row = (
        db.query(MemorialDeceasedMedia)
        .filter(MemorialDeceasedMedia.id == media_id, MemorialDeceasedMedia.room_id == room.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="항목을 찾을 수 없습니다.")
    try:
        backup_existing_file(
            file_url=row.file_url,
            original_name=row.file_name or Path(row.file_url).name,
            user_label=_user_label(user),
        )
    except Exception:
        pass
    db.delete(row)
    db.commit()
    return {"success": True}


class ReviewBody(BaseModel):
    status: str = Field(..., description="approved | rejected")
    reject_reason: Optional[str] = None
    actorUserId: Optional[int] = None


@router.get("/admin/deceased-media")
def admin_list(
    status: Optional[str] = Query("all"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    actorUserId: Optional[int] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
):
    """관리자 모니터링(기본 자동 승인). 수동 재심사 가능."""
    user = _resolve_actor(db, credentials, actorUserId)
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="관리자만 접근할 수 있습니다.")
    q = db.query(MemorialDeceasedMedia)
    st = (status or "").strip().lower()
    if st and st != "all":
        q = q.filter(MemorialDeceasedMedia.status == st)
    q = apply_dt_range(q, MemorialDeceasedMedia.created_at, date_from, date_to)
    rows = q.order_by(MemorialDeceasedMedia.id.desc()).limit(200).all()
    room_ids = {r.room_id for r in rows}
    rooms = {
        r.id: r
        for r in db.query(MemorialRoom).filter(MemorialRoom.id.in_(room_ids)).all()
    } if room_ids else {}
    items = []
    for r in rows:
        item = serialize_item(r)
        room = rooms.get(r.room_id)
        item["room_title"] = getattr(room, "title", None) if room else None
        item["memorial_name"] = getattr(room, "memorial_name", None) if room else None
        items.append(item)
    return {"items": items, "auto_approve": True}


@router.post("/admin/deceased-media/{media_id}/review")
def admin_review(
    media_id: int,
    body: ReviewBody,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
):
    """예외 건 수동 재심사."""
    user = _resolve_actor(db, credentials, body.actorUserId)
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="관리자만 승인할 수 있습니다.")
    row = db.query(MemorialDeceasedMedia).filter(MemorialDeceasedMedia.id == media_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="항목을 찾을 수 없습니다.")
    st = (body.status or "").strip().lower()
    if st not in ("approved", "rejected"):
        raise HTTPException(status_code=400, detail="status는 approved 또는 rejected 여야 합니다.")

    if st == "approved":
        # 유형별 1개: 같은 media_type 승인본만 비활성
        _retire_active_same_type(
            db,
            int(row.room_id),
            str(row.media_type or "").strip().lower() or "video",
            user_label=_user_label(user),
            reason="다른 미디어 수동 승인으로 대체됨",
            exclude_id=int(row.id),
        )

    row.status = st
    row.reject_reason = (body.reject_reason or "").strip() or None if st == "rejected" else None
    row.review_source = "manual"
    row.reviewed_by = int(user.id)
    row.reviewed_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return {"success": True, "item": serialize_item(row)}
