"""가족 구성원 — 요금제 소유자(users) 단위 관계 + 초대 자동로그인"""
from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, String

from app.db import Base


class UserFamilyMember(Base):
    __tablename__ = "user_family_members"

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, nullable=False, index=True)
    member_user_id = Column(Integer, nullable=True, index=True)

    member_name = Column(String(100), nullable=False)
    member_phone = Column(String(50), nullable=True)
    member_email = Column(String(255), nullable=True)
    relation_label = Column(String(50), nullable=True)

    # active | removed
    status = Column(String(20), nullable=False, default="active")
    # free | paid
    seat_type = Column(String(20), nullable=False, default="free")
    note = Column(String(500), nullable=True)

    # 초대 자동로그인
    invite_code = Column(String(32), nullable=True, unique=True, index=True)
    # invited | active | revoked
    invite_status = Column(String(20), nullable=False, default="invited")
    otp_hash = Column(String(64), nullable=True)
    otp_expires_at = Column(DateTime, nullable=True)
    claimed_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
