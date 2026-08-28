"""사용자 공지 알림 (기일·생신·명절 등)"""
from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, String, Text, Boolean

from app.db import Base


class UserNotice(Base):
    __tablename__ = "user_notices"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=False, index=True)
    room_id = Column(Integer, nullable=True, index=True)
    jesa_room_code = Column(String(16), nullable=True, index=True)
    jesa_service_type = Column(String(20), nullable=True)
    category = Column(String(40), nullable=False, default="anniversary")
    event_type = Column(String(30), nullable=False)
    title = Column(String(200), nullable=False)
    body = Column(Text, nullable=False)
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
