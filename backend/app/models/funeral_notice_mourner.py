"""부고장 상주(계좌) — notice 1:N"""
from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, String

from app.db import Base


class FuneralNoticeMourner(Base):
    __tablename__ = "funeral_notice_mourners"

    id = Column(Integer, primary_key=True, autoincrement=True)
    notice_id = Column(Integer, nullable=False, index=True)
    room_id = Column(Integer, nullable=False, index=True)

    name = Column(String(80), nullable=False)
    relation = Column(String(80), nullable=True)  # 장남, 차녀 등
    bank_name = Column(String(80), nullable=True)
    account_number = Column(String(100), nullable=True)
    account_holder = Column(String(80), nullable=True)
    sort_order = Column(Integer, nullable=False, default=0)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
