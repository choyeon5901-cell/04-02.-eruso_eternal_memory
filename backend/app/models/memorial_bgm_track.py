# app/models/memorial_bgm_track.py
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.db import Base


class MemorialRoomBgmTrack(Base):
    __tablename__ = "memorial_room_bgm_tracks"

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("memorial_rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=True)
    file_url = Column(String(500), nullable=False)
    sort_order = Column(Integer, nullable=False, default=0)
    size_bytes = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    room = relationship("MemorialRoom", back_populates="bgm_tracks")
