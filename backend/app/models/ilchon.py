"""일촌(1촌) 관계 — 추모관 단위, SHARE 이상"""
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, String, Text

from app.db import Base


class IlchonRelation(Base):
    __tablename__ = "ilchon_relations"

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, nullable=False, index=True)
    owner_user_id = Column(Integer, nullable=False, index=True)
    member_user_id = Column(Integer, nullable=True, index=True)

    guest_name = Column(String(100), nullable=True)
    guest_phone = Column(String(50), nullable=True)
    guest_email = Column(String(255), nullable=True)
    relation_label = Column(String(50), nullable=True)

    # guest → pending → active | rejected | revoked
    status = Column(String(20), nullable=False, default="guest")
    invite_code = Column(String(32), nullable=False, unique=True, index=True)

    notify_service = Column(Boolean, nullable=False, default=True)
    notify_jesa = Column(Boolean, nullable=False, default=True)
    note = Column(String(500), nullable=True)

    invited_at = Column(DateTime, default=datetime.utcnow)
    claimed_at = Column(DateTime, nullable=True)
    approved_at = Column(DateTime, nullable=True)
    revoked_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
