from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text

from app.db import Base


class ColumbariumSlotLog(Base):
    """봉안당 안치실 기준 이력. 칸마다 누가 들어오고 나갔는지 남긴다."""

    __tablename__ = "columbarium_slot_logs"

    id = Column(Integer, primary_key=True, index=True)
    columbarium_slot_id = Column(Integer, ForeignKey("columbarium_slots.id"), nullable=False, index=True)
    memorial_room_id = Column(Integer, nullable=True, index=True)
    actor_user_id = Column(Integer, nullable=False, index=True)
    action = Column(String(20), nullable=False)  # occupy | vacate
    kind_code = Column(String(20), nullable=False)  # 안치 | 동이전출발 | 동이전도착 | 타이전 | 폐기 | 해제
    previous_room_id = Column(Integer, nullable=True)
    new_room_id = Column(Integer, nullable=True)
    previous_label = Column(String(200), nullable=True)
    new_label = Column(String(200), nullable=True)
    change_reason = Column(Text, nullable=True)
    changed_at = Column(DateTime, default=datetime.utcnow)
