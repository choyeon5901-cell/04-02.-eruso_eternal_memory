# app/models/jesa_session.py
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    DateTime,
    Integer,
    String,
    Text,
)

from app.db import Base


class JesaSession(Base):
    """온라인 제사당(제사방) 진행 세션 — 관리자 현황 모니터링."""

    __tablename__ = "jesa_sessions"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    jesa_room_code = Column(String(16), nullable=False, index=True)
    jesa_service_type = Column(String(20), nullable=True)
    status = Column(String(20), nullable=False, default="active", index=True)
    owner_user_id = Column(Integer, nullable=False, index=True)
    memorial_room_id = Column(Integer, nullable=True, index=True)
    is_trial = Column(Boolean, nullable=False, default=False)
    participant_count = Column(Integer, nullable=False, default=0)
    current_step = Column(String(64), nullable=True)
    opened_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    last_heartbeat_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    ended_at = Column(DateTime, nullable=True)
    end_reason = Column(String(40), nullable=True)
    pass_order_id = Column(String(64), nullable=True)
    meta_json = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow
    )
