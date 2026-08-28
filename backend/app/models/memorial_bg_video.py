# app/models/memorial_bg_video.py
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.db import Base


class MemorialRoomBgVideo(Base):
    __tablename__ = "memorial_room_bg_videos"

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("memorial_rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=True)
    file_url = Column(String(500), nullable=True)
    poster_url = Column(String(500), nullable=True)
    duration_sec = Column(String(20), nullable=True)
    size_bytes = Column(Integer, nullable=True)
    status = Column(String(20), nullable=False, default="none")  # none|processing|ready|failed
    is_active = Column(Boolean, nullable=False, default=False)
    sort_order = Column(Integer, nullable=False, default=0)
    error_message = Column(String(500), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=True)

    room = relationship("MemorialRoom", back_populates="bg_videos")
