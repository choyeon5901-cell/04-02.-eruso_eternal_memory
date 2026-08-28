from sqlalchemy import Column, Integer, String, ForeignKey, DateTime
from sqlalchemy.sql import func
from app.db import Base

class MemorialPhoto(Base):
    __tablename__ = "memorial_photos"

    id           = Column(Integer, primary_key=True, index=True)
    room_id      = Column(Integer, ForeignKey("memorial_rooms.id", ondelete="CASCADE"))
    image_url    = Column(String(255))
    sort_order   = Column(Integer, nullable=False, default=0)
    caption      = Column(String(200), nullable=True)
    # plan = 요금제 한도 차감 / points = 포인트로 등록 → 한도 집계 제외
    quota_source = Column(String(16), nullable=False, default="plan")
    restored_url = Column(String(512), nullable=True)
    restore_mode = Column(String(32), nullable=True)
    restored_at  = Column(DateTime, nullable=True)
    created_at   = Column(DateTime, server_default=func.now(), nullable=True)
