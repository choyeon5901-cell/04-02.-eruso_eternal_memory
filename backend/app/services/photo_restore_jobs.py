# app/services/photo_restore_jobs.py
"""
사진 복원 잡 큐 — enqueue / claim / process.
워커(임베디드 또는 별도 프로세스)가 process_next_job() 을 호출한다.
"""
from __future__ import annotations

import logging
import os
import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy.orm import Session

from app.constants.pricing import PHOTO_RESTORE_COST, PHOTO_RESTORE_LABELS
from app.models.memorial_photo import MemorialPhoto
from app.models.photo_restore_job import PhotoRestoreJob
from app.services.photo_restore import RestoreMode, restore_photo
logger = logging.getLogger("eruso.photo_restore_jobs")

_HERE = os.path.dirname(os.path.abspath(__file__))
_BACKEND_DIR = os.path.dirname(os.path.dirname(_HERE))
RESTORED_DIR = os.path.join(_BACKEND_DIR, "uploads", "restored")
os.makedirs(RESTORED_DIR, exist_ok=True)


def new_public_id() -> str:
    return f"prj_{uuid.uuid4().hex[:16]}"


def cost_for_mode(mode: str) -> int:
    return int(PHOTO_RESTORE_COST.get(mode, 100))


def serialize_job(job: PhotoRestoreJob) -> dict:
    pct = int(job.progress_pct or 0)
    status = job.status or "queued"
    if status in ("failed", "cancelled"):
        stage = "failed"
    elif status == "succeeded" or pct >= 100:
        stage = "done"
    elif status == "queued" or pct < 8:
        stage = "queued"
    elif pct < 48:
        stage = "preparing"
    elif pct < 85:
        stage = "restoring"
    else:
        stage = "saving"

    return {
        "success": True,
        "async": True,
        "job_id": job.public_id,
        "status": status,
        "stage": stage,
        "photo_id": job.photo_id,
        "room_id": job.room_id,
        "mode": job.mode,
        "progress_pct": pct,
        "points_estimated": job.points_cost,
        "points_charged": job.points_charged,
        "points_pending": (
            int(job.points_cost or 0)
            if (job.status == "succeeded" and int(job.points_charged or 0) == 0)
            else 0
        ),
        "balance_after": job.balance_after,
        "original_url": job.original_url,
        "restored_url": job.restored_url,
        "error_message": job.error_message,
        "created_at": job.created_at.isoformat() if job.created_at else None,
        "started_at": job.started_at.isoformat() if job.started_at else None,
        "finished_at": job.finished_at.isoformat() if job.finished_at else None,
        "poll_url": f"/api/photo-restore/jobs/{job.public_id}",
    }


def enqueue_photo_restore(
    db: Session,
    *,
    user_id: int,
    room_id: int,
    photo_id: Optional[int],
    mode: str,
    face_enhance: bool = True,
    scale: int = 2,
    original_url: Optional[str] = None,
    save_to_album: bool = False,
) -> PhotoRestoreJob:
    job = PhotoRestoreJob(
        public_id=new_public_id(),
        room_id=room_id,
        photo_id=photo_id,
        user_id=user_id,
        mode=mode,
        face_enhance=face_enhance,
        scale_factor=scale,
        status="queued",
        points_cost=cost_for_mode(mode),
        original_url=original_url,
        save_to_album=save_to_album,
        progress_pct=0,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    logger.info("[enqueue] %s photo=%s mode=%s", job.public_id, photo_id, mode)
    return job


def _save_bytes(data: bytes, ext: str = ".jpg") -> str:
    filename = f"restored_{uuid.uuid4().hex}{ext}"
    path = os.path.join(RESTORED_DIR, filename)
    with open(path, "wb") as f:
        f.write(data)
    return f"/uploads/restored/{filename}"


def _read_bytes(original_url: str) -> bytes:
    if not original_url:
        raise ValueError("원본 이미지 URL이 없습니다.")
    if original_url.startswith("/uploads/"):
        local_path = os.path.join(_BACKEND_DIR, original_url.lstrip("/"))
        if not os.path.exists(local_path):
            raise FileNotFoundError(f"원본 파일 없음: {local_path}")
        with open(local_path, "rb") as f:
            return f.read()
    import requests as req
    r = req.get(original_url, timeout=30)
    r.raise_for_status()
    return r.content


def claim_next_job(db: Session) -> Optional[PhotoRestoreJob]:
    """queued 잡을 running 으로 선점. MariaDB SKIP LOCKED / SQLite fallback."""
    q = (
        db.query(PhotoRestoreJob)
        .filter(PhotoRestoreJob.status == "queued")
        .order_by(PhotoRestoreJob.created_at.asc())
    )
    try:
        job = q.with_for_update(skip_locked=True).first()
    except Exception:
        job = q.first()
    if not job:
        return None
    job.status = "running"
    job.started_at = datetime.utcnow()
    job.progress_pct = 5
    db.commit()
    db.refresh(job)
    return job


def process_job(db: Session, job: PhotoRestoreJob) -> PhotoRestoreJob:
    """선점된 잡 1건 처리. 성공 시 포인트 차감 + memorial_photos 갱신."""
    try:
        def bump(pct: int):
            """워커 진행률을 DB에 즉시 반영 — 폴링 UI가 실시간으로 따라옴."""
            try:
                job.progress_pct = int(pct)
                db.commit()
            except Exception:
                logger.debug("[process] bump(%s) failed", pct, exc_info=True)

        bump(10)

        original_url = job.original_url
        photo = None
        if job.photo_id:
            photo = db.query(MemorialPhoto).filter(MemorialPhoto.id == job.photo_id).first()
            if not photo:
                raise ValueError(f"사진 없음: {job.photo_id}")
            original_url = photo.image_url
            job.original_url = original_url

        bump(16)
        file_bytes = _read_bytes(original_url)
        bump(22)

        mode = RestoreMode(job.mode)
        restored_bytes = restore_photo(
            file_bytes,
            mode=mode,
            face_enhance=bool(job.face_enhance),
            scale=int(job.scale_factor or 2),
            on_progress=bump,
        )
        bump(88)

        restored_url = _save_bytes(restored_bytes)
        job.restored_url = restored_url
        bump(92)

        # Option A: 기존 사진 복원은 채택(adopt) 시 차감.
        # upload-and-restore + save_to_album 은 즉시 적용이므로 여기서 차감.
        from app.services.pricing.points_service import (
            PointsInsufficientError,
            debit_points,
            get_wallet,
        )

        bal = int(getattr(get_wallet(db, job.user_id), "balance", 0) or 0)
        cost = int(job.points_cost or 0)
        if bal < cost:
            raise RuntimeError(
                f"포인트가 부족합니다. 필요 {cost}P / 잔액 {bal}P"
            )

        if photo is not None:
            photo.restored_url = restored_url
            photo.restore_mode = job.mode
            photo.restored_at = datetime.utcnow()
            job.points_charged = 0
            job.balance_after = bal
        elif job.save_to_album:
            try:
                wallet = debit_points(
                    db,
                    job.user_id,
                    cost,
                    related_entity_type="photo_restore",
                    related_entity_id=job.room_id,
                    memo=f"AI 사진 복원 ({job.mode})",
                )
            except PointsInsufficientError as e:
                raise RuntimeError(str(e)) from e
            job.points_charged = cost
            job.balance_after = int(wallet.balance)
            mode_label = PHOTO_RESTORE_LABELS.get(job.mode, job.mode)
            new_photo = MemorialPhoto(
                room_id=job.room_id,
                image_url=restored_url,
                caption=f"[AI복원:{mode_label}]",
                sort_order=999,
                restored_url=restored_url,
                restore_mode=job.mode,
                restored_at=datetime.utcnow(),
            )
            db.add(new_photo)
            db.flush()
            job.photo_id = new_photo.id
        else:
            job.points_charged = 0
            job.balance_after = bal

        job.status = "succeeded"
        job.progress_pct = 100
        job.finished_at = datetime.utcnow()
        db.commit()
        db.refresh(job)
        logger.info("[process] %s OK → %s", job.public_id, restored_url)
        return job

    except Exception as e:
        logger.exception("[process] %s FAIL", job.public_id)
        db.rollback()
        # re-load and mark failed
        failed = db.query(PhotoRestoreJob).filter(PhotoRestoreJob.id == job.id).first()
        if failed:
            failed.status = "failed"
            failed.error_message = str(e)[:1000]
            failed.finished_at = datetime.utcnow()
            failed.progress_pct = failed.progress_pct or 0
            db.commit()
            db.refresh(failed)
            return failed
        raise


def process_next_job(db: Session) -> Optional[PhotoRestoreJob]:
    job = claim_next_job(db)
    if not job:
        return None
    return process_job(db, job)
