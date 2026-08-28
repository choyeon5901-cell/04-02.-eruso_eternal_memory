# app/models/funeral_notice.py
"""추모관 부고장(장례 안내) — room 1:1"""
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, String, Text, UniqueConstraint

from app.db import Base


class FuneralNotice(Base):
    __tablename__ = "funeral_notices"
    __table_args__ = (UniqueConstraint("room_id", name="uq_funeral_notice_room"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    room_id = Column(Integer, nullable=False, index=True)

    # 고인
    deceased_name = Column(String(100), nullable=True)
    birth_date = Column(String(40), nullable=True)  # YYYY-MM-DD — 향년 계산용
    age_text = Column(String(40), nullable=True)  # 향년 00세 등
    death_date = Column(String(40), nullable=True)  # YYYY-MM-DD or display text
    death_place = Column(String(200), nullable=True)

    # 빈소·장례
    funeral_hall_name = Column(String(200), nullable=True)
    funeral_hall_address = Column(String(400), nullable=True)
    funeral_hall_phone = Column(String(50), nullable=True)
    parlor_info = Column(String(120), nullable=True)  # 빈소 호수
    funeral_datetime = Column(String(80), nullable=True)  # 발인 일시
    burial_info = Column(String(400), nullable=True)  # 장지/화장

    # 상주·안내
    chief_mourners = Column(Text, nullable=True)  # 줄바꿈 구분
    notice_message = Column(Text, nullable=True)
    contact_name = Column(String(80), nullable=True)
    contact_phone = Column(String(50), nullable=True)

    is_published = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
