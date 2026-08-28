# app/models/user.py

from sqlalchemy import Column, Integer, String, DateTime, func
from datetime import datetime
from app.db import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    login_id = Column(String(100), unique=True, nullable=False)
    email = Column(String(255), unique=True, nullable=False)
    password = Column(String(255), nullable=False)
    name = Column(String(255))
    phone = Column(String(255))
    address = Column(String(512))  # 거주 주소 — 제사당 가입과 공유(AES)
    provider = Column(String(50))
    provider_id = Column(String(255))
    user_type = Column(String(50), default="visitor")
    # 제사당(18-02) 공유 컬럼 — role/user_type 동기화용
    role = Column(String(50), default="user")
    # 담당 관리자(배분) — NULL이면 미배분, 관리자별 사용자 관리 대상
    assigned_admin_id = Column(Integer, nullable=True, index=True)
    # 현재 요금제 캐시 (정본: user_subscriptions.plan_code)
    plan_code = Column(String(20), nullable=True, default="FREE", index=True)
    # 유료 구매 가족 좌석 (무료 한도 초과분, 1인=1석)
    family_seat_extra = Column(Integer, nullable=False, default=0)
    # 유료 구매 추모관 슬롯 (요금제 한도 초과분, 1개=1슬롯 · ROOM_1)
    memorial_room_extra = Column(Integer, nullable=False, default=0)
    verification_level = Column(String(50), default="level1_view")
    relation_to_deceased = Column(String(50))
    default_room_id = Column(Integer, nullable=True)
    email_hash = Column(String(64), nullable=True, index=True, unique=True)  # SHA-256(email) 빠른 검색용
    # 시스템 관리(PII/권한/정산) 진입용 2차 암호 (bcrypt 해시)
    secondary_password = Column(String(255), nullable=True)
    # 기본 추모관 ID (로그인 후 이동)
    terms_agreed_at = Column(DateTime, nullable=True)
    privacy_agreed_at = Column(DateTime, nullable=True)
    marketing_agreed_at = Column(DateTime, nullable=True)
    terms_version = Column(String(20), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, server_default=func.now())
