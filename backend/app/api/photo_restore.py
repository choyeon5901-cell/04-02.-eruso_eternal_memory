# app/api/photo_restore.py
"""
추모 사진 복원 API (Phase 2 — 비동기 잡 기본)

POST /api/photo-restore/photos/{photo_id}/restore   ?async=true (기본)
POST /api/photo-restore/photos/{photo_id}/adopt
POST /api/photo-restore/rooms/{room_id}/upload-and-restore
POST /api/photo-restore/preview
GET  /api/photo-restore/pricing
GET  /api/photo-restore/jobs/{job_id}
"""
import base64
import logging
import os
import uuid
from datetime import datetime
from typing import Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.constants.pricing import PHOTO_RESTORE_COST, PHOTO_RESTORE_LABELS
from app.db import get_db
from app.models.memorial_photo import MemorialPhoto
from app.models.memorial_room import MemorialRoom
from app.models.photo_restore_job import PhotoRestoreJob
from app.services.jwt_service import get_current_user_id
from app.services.photo_restore import RestoreMode, restore_photo
from app.services.photo_restore_jobs import (
    cost_for_mode,
    enqueue_photo_restore,
    serialize_job,
)
from app.services.pricing.points_service import (
    PointsInsufficientError,
    debit_points,
    get_wallet,
)

logger = logging.getLogger("eruso.api.photo_restore")

router = APIRouter(prefix="/api/photo-restore", tags=["PhotoRestore"])

_HERE = os.path.dirname(os.path.abspath(__file__))
_BACKEND_DIR = os.path.dirname(os.path.dirname(_HERE))
UPLOAD_DIR = os.path.join(_BACKEND_DIR, "uploads")
RESTORED_DIR = os.path.join(UPLOAD_DIR, "restored")
os.makedirs(RESTORED_DIR, exist_ok=True)


def _save_bytes(data: bytes, ext: str = ".jpg") -> str:
    filename = f"restored_{uuid.uuid4().hex}{ext}"
    save_path = os.path.join(RESTORED_DIR, filename)
    with open(save_path, "wb") as f:
        f.write(data)
    return f"/uploads/restored/{filename}"


def _assert_room_owner(db: Session, room_id: int, user_id: int) -> MemorialRoom:
    room = (
        db.query(MemorialRoom)
        .filter(MemorialRoom.id == room_id, MemorialRoom.owner_user_id == user_id)
        .first()
    )
    if not room:
        raise HTTPException(status_code=403, detail="추모관 소유자만 복원할 수 있습니다.")
    return room


def _assert_photo_owner(db: Session, photo_id: int, user_id: int) -> MemorialPhoto:
    photo = db.query(MemorialPhoto).filter(MemorialPhoto.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=404, detail="사진을 찾을 수 없습니다.")
    _assert_room_owner(db, photo.room_id, user_id)
    return photo


def _read_photo_bytes(original_url: str) -> bytes:
    if not original_url:
        raise HTTPException(status_code=400, detail="원본 이미지 URL이 없습니다.")
    if original_url.startswith("/uploads/"):
        local_path = os.path.join(_BACKEND_DIR, original_url.lstrip("/"))
        if not os.path.exists(local_path):
            raise HTTPException(status_code=404, detail=f"원본 파일 없음: {local_path}")
        with open(local_path, "rb") as f:
            return f.read()
    import requests as req
    try:
        r = req.get(original_url, timeout=30)
        r.raise_for_status()
        return r.content
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"원본 이미지 다운로드 실패: {e}")


def _ensure_balance(db: Session, user_id: int, cost: int) -> int:
    wallet = get_wallet(db, user_id)
    balance = int(getattr(wallet, "balance", 0) or 0)
    if balance < cost:
        raise HTTPException(
            status_code=402,
            detail={
                "code": "POINTS_INSUFFICIENT",
                "message": f"포인트가 부족합니다. 필요 {cost}P / 잔액 {balance}P",
                "required": cost,
                "balance": balance,
            },
        )
    return balance


def _debit_restore(db: Session, user_id: int, cost: int, photo_id: int, mode: str) -> int:
    try:
        wallet = debit_points(
            db,
            user_id,
            cost,
            related_entity_type="photo_restore",
            related_entity_id=photo_id,
            memo=f"AI 사진 복원 ({mode})",
        )
        return int(wallet.balance)
    except PointsInsufficientError as e:
        raise HTTPException(
            status_code=402,
            detail={
                "code": "POINTS_INSUFFICIENT",
                "message": str(e) or "포인트가 부족합니다.",
                "required": cost,
                "balance": getattr(e, "balance", 0),
            },
        )


@router.get("/pricing")
def restore_pricing():
    return {
        "success": True,
        "currency": "P",
        "async_default": True,
        "modes": [
            {
                "mode": mode,
                "label": PHOTO_RESTORE_LABELS.get(mode, mode),
                "points": cost,
            }
            for mode, cost in PHOTO_RESTORE_COST.items()
        ],
    }


@router.get("/jobs/{job_id}")
def get_restore_job(
    job_id: str,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    job = db.query(PhotoRestoreJob).filter(PhotoRestoreJob.public_id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="잡을 찾을 수 없습니다.")
    if job.user_id != user_id:
        raise HTTPException(status_code=403, detail="본인 잡만 조회할 수 있습니다.")
    return serialize_job(job)


@router.post("/photos/{photo_id}/restore")
async def restore_existing_photo(
    photo_id: int,
    mode: RestoreMode = Query(RestoreMode.enhance),
    face_enhance: bool = Query(True),
    scale: int = Query(2, ge=1, le=4),
    confirm_points: bool = Query(True),
    async_mode: bool = Query(True, alias="async", description="true=잡 큐(기본), false=동기"),
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    photo = _assert_photo_owner(db, photo_id, user_id)
    cost = cost_for_mode(mode.value)
    if not confirm_points:
        raise HTTPException(status_code=400, detail="포인트 차감 동의가 필요합니다.")
    balance_before = _ensure_balance(db, user_id, cost)

    # ── 비동기 (기본) ──────────────────────────────────────────
    if async_mode:
        job = enqueue_photo_restore(
            db,
            user_id=user_id,
            room_id=photo.room_id,
            photo_id=photo.id,
            mode=mode.value,
            face_enhance=face_enhance,
            scale=scale,
            original_url=photo.image_url,
        )
        payload = serialize_job(job)
        payload["balance_before"] = balance_before
        return payload

    # ── 동기 폴백 ──────────────────────────────────────────────
    file_bytes = _read_photo_bytes(photo.image_url)
    try:
        restored_bytes = restore_photo(
            file_bytes, mode=mode, face_enhance=face_enhance, scale=scale
        )
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.exception("[photo_restore] 복원 실패")
        raise HTTPException(status_code=500, detail=f"복원 처리 실패: {e}")

    restored_url = _save_bytes(restored_bytes)
    # Option A: 채택 시 차감 — 동기 경로도 restored_url만 저장
    photo.restored_url = restored_url
    photo.restore_mode = mode.value
    photo.restored_at = datetime.utcnow()
    db.commit()

    return {
        "success": True,
        "async": False,
        "status": "succeeded",
        "photo_id": photo_id,
        "mode": mode.value,
        "original_url": photo.image_url,
        "restored_url": restored_url,
        "points_charged": 0,
        "points_pending": cost,
        "balance_before": balance_before,
        "balance_after": balance_before,
        "progress_pct": 100,
        "message": f"복원 미리보기가 준비되었습니다. 적용 시 {cost}P가 차감됩니다.",
    }


@router.post("/photos/{photo_id}/adopt")
async def adopt_restored_photo(
    photo_id: int,
    action: Literal["replace", "save_as_new"] = Query("replace"),
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """복원본 채택 — 이 시점에 포인트 차감 (PRD Option A).
    장이 늘어나지 않는다. save_as_new 요청도 replace로 처리한다.
    """
    photo = _assert_photo_owner(db, photo_id, user_id)
    if not photo.restored_url:
        raise HTTPException(status_code=400, detail="채택할 복원본이 없습니다. 먼저 복원하세요.")

    if action == "save_as_new":
        logger.info(
            "[adopt] save_as_new→replace (no album growth) photo_id=%s user=%s",
            photo_id,
            user_id,
        )

    mode = photo.restore_mode or "enhance"
    cost = cost_for_mode(mode)

    # 이미 차감된 잡이 있는지 — 동일 restored_url 기준 최근 job
    already = (
        db.query(PhotoRestoreJob)
        .filter(
            PhotoRestoreJob.photo_id == photo_id,
            PhotoRestoreJob.user_id == user_id,
            PhotoRestoreJob.restored_url == photo.restored_url,
            PhotoRestoreJob.points_charged > 0,
        )
        .order_by(PhotoRestoreJob.id.desc())
        .first()
    )

    balance_after = None
    points_charged = 0
    if not already and cost > 0:
        balance_after = _debit_restore(db, user_id, cost, photo_id, mode)
        points_charged = cost
        job = (
            db.query(PhotoRestoreJob)
            .filter(
                PhotoRestoreJob.photo_id == photo_id,
                PhotoRestoreJob.user_id == user_id,
                PhotoRestoreJob.restored_url == photo.restored_url,
            )
            .order_by(PhotoRestoreJob.id.desc())
            .first()
        )
        if job:
            job.points_charged = cost
            job.balance_after = balance_after

    photo.image_url = photo.restored_url
    db.commit()
    return {
        "success": True,
        "action": "replace",
        "photo_id": photo_id,
        "image_url": photo.image_url,
        "restored_url": photo.restored_url,
        "points_charged": points_charged,
        "balance_after": balance_after,
        "message": (
            f"복원본을 적용했습니다. {points_charged}P가 차감되었습니다."
            if points_charged
            else "복원본을 적용했습니다."
        ),
    }


@router.post("/rooms/{room_id}/upload-and-restore")
async def upload_and_restore(
    room_id: int,
    file: UploadFile = File(...),
    mode: RestoreMode = Form(RestoreMode.enhance),
    face_enhance: bool = Form(True),
    scale: int = Form(2),
    save_to_album: bool = Form(True),
    confirm_points: bool = Form(True),
    async_mode: bool = Form(True, alias="async"),
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    _assert_room_owner(db, room_id, user_id)
    from app.services.pricing.usage_gate_service import enforce_writable_subscription
    enforce_writable_subscription(db, user_id, action="PHOTO_RESTORE")

    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="이미지 파일만 업로드 가능합니다.")

    cost = cost_for_mode(mode.value)
    if not confirm_points:
        raise HTTPException(status_code=400, detail="포인트 차감 동의가 필요합니다.")
    balance_before = _ensure_balance(db, user_id, cost)

    file_bytes = await file.read()
    if len(file_bytes) > 8 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="파일 크기가 8MB를 초과합니다.")

    orig_ext = os.path.splitext(file.filename or "photo.jpg")[1] or ".jpg"
    orig_filename = f"orig_{uuid.uuid4().hex}{orig_ext}"
    orig_path = os.path.join(RESTORED_DIR, orig_filename)
    with open(orig_path, "wb") as f:
        f.write(file_bytes)
    original_url = f"/uploads/restored/{orig_filename}"

    if async_mode:
        job = enqueue_photo_restore(
            db,
            user_id=user_id,
            room_id=room_id,
            photo_id=None,
            mode=mode.value,
            face_enhance=face_enhance,
            scale=scale,
            original_url=original_url,
            save_to_album=save_to_album,
        )
        payload = serialize_job(job)
        payload["balance_before"] = balance_before
        return payload

    try:
        restored_bytes = restore_photo(
            file_bytes, mode=mode, face_enhance=face_enhance, scale=scale
        )
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.exception("[photo_restore] 복원 실패")
        raise HTTPException(status_code=500, detail=f"복원 처리 실패: {e}")

    restored_url = _save_bytes(restored_bytes, orig_ext)
    # save_to_album=True → 즉시 적용이므로 차감 / False → 미리보기만 (채택 대기)
    balance_after = balance_before
    points_charged = 0
    saved_photo_id = None
    if save_to_album:
        balance_after = _debit_restore(db, user_id, cost, room_id, mode.value)
        points_charged = cost
        mode_label = PHOTO_RESTORE_LABELS.get(mode.value, mode.value)
        new_photo = MemorialPhoto(
            room_id=room_id,
            image_url=restored_url,
            caption=f"[AI복원:{mode_label}]",
            sort_order=999,
            restored_url=restored_url,
            restore_mode=mode.value,
            restored_at=datetime.utcnow(),
        )
        db.add(new_photo)
        db.commit()
        db.refresh(new_photo)
        saved_photo_id = new_photo.id

    return {
        "success": True,
        "async": False,
        "status": "succeeded",
        "room_id": room_id,
        "mode": mode.value,
        "original_url": original_url,
        "restored_url": restored_url,
        "saved_photo_id": saved_photo_id,
        "points_charged": points_charged,
        "points_pending": 0 if points_charged else cost,
        "balance_before": balance_before,
        "balance_after": balance_after,
        "message": (
            f"복원본을 앨범에 저장했습니다. {points_charged}P가 차감되었습니다."
            if points_charged
            else f"복원 미리보기가 준비되었습니다. 적용 시 {cost}P가 차감됩니다."
        ),
    }


@router.post("/preview")
async def preview_restore(
    file: UploadFile = File(...),
    mode: RestoreMode = Form(RestoreMode.enhance),
    face_enhance: bool = Form(True),
    scale: int = Form(2),
    user_id: int = Depends(get_current_user_id),
):
    _ = user_id
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="이미지 파일만 업로드 가능합니다.")

    file_bytes = await file.read()
    if len(file_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="미리보기는 10MB 이하만 가능합니다.")

    try:
        restored_bytes = restore_photo(
            file_bytes, mode=mode, face_enhance=face_enhance, scale=scale
        )
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.exception("[photo_restore] 미리보기 복원 실패")
        raise HTTPException(status_code=500, detail=f"복원 처리 실패: {e}")

    b64 = base64.b64encode(restored_bytes).decode()
    return {
        "success": True,
        "mode": mode.value,
        "image_b64": f"data:image/jpeg;base64,{b64}",
        "size_bytes": len(restored_bytes),
        "points_hint": cost_for_mode(mode.value),
    }
