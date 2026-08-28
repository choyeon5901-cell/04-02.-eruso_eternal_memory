# app/models/memorial_deceased_media.py
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.db import Base


class MemorialDeceasedMedia(Base):
    """유가족 고인 영상·음성 — AI/휴리스틱 자동 승인 후 추모관에서 선택 재생(1개)."""

    __tablename__ = "memorial_deceased_media"

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("memorial_rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    media_type = Column(String(16), nullable=False)  # video | audio
    title = Column(String(200), nullable=True)
    file_url = Column(String(500), nullable=False)
    file_name = Column(String(255), nullable=True)
    mime_type = Column(String(100), nullable=True)
    size_bytes = Column(Integer, nullable=True)
    duration_sec = Column(Integer, nullable=True)
    status = Column(String(20), nullable=False, default="pending")  # pending|approved|rejected
    review_source = Column(String(32), nullable=True)  # ai|heuristic|manual
    ai_review_note = Column(String(500), nullable=True)
    backup_path = Column(String(700), nullable=True)
    reject_reason = Column(String(500), nullable=True)
    uploaded_by = Column(Integer, nullable=True)
    reviewed_by = Column(Integer, nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    room = relationship("MemorialRoom", backref="deceased_media_items")
