# app/models/photo_restore_job.py
from sqlalchemy import Column, Integer, String, DateTime, Boolean, SmallInteger
from sqlalchemy.sql import func
from app.db import Base


class PhotoRestoreJob(Base):
    __tablename__ = "photo_restore_jobs"

    id             = Column(Integer, primary_key=True, index=True)
    public_id      = Column(String(32), unique=True, nullable=False, index=True)
    room_id        = Column(Integer, nullable=False, index=True)
    photo_id       = Column(Integer, nullable=True, index=True)
    user_id        = Column(Integer, nullable=False, index=True)
    mode           = Column(String(32), nullable=False, default="enhance")
    face_enhance   = Column(Boolean, nullable=False, default=True)
    scale_factor   = Column(SmallInteger, nullable=False, default=2)
    status         = Column(String(20), nullable=False, default="queued", index=True)
    points_cost    = Column(Integer, nullable=False, default=0)
    points_charged = Column(Integer, nullable=True)
    balance_after  = Column(Integer, nullable=True)
    original_url   = Column(String(512), nullable=True)
    restored_url   = Column(String(512), nullable=True)
    error_message  = Column(String(1000), nullable=True)
    progress_pct   = Column(SmallInteger, nullable=False, default=0)
    save_to_album  = Column(Boolean, nullable=False, default=False)
    created_at     = Column(DateTime, server_default=func.now(), nullable=False)
    started_at     = Column(DateTime, nullable=True)
    finished_at    = Column(DateTime, nullable=True)
