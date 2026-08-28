# app/models/media.py

from sqlalchemy import Column, Integer, String, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db import Base

class Media(Base):
    __tablename__ = "media"

    id = Column(Integer, primary_key=True, index=True)
    file_url = Column(String(255))
    file_type = Column(String(50))  # image / video / audio

    memorial_room_id = Column(Integer, ForeignKey("memorial_rooms.id"))

    uploaded_at = Column(DateTime, default=datetime.utcnow)

    memorial_room = relationship("MemorialRoom", back_populates="media_items")