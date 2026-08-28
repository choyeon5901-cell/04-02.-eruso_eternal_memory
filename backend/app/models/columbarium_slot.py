from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, String, UniqueConstraint

from app.db import Base


class ColumbariumSlot(Base):
    """봉안당 안치실. id 가 안치실 번호(이력 FK). 칸은 지우지 않는다."""

    __tablename__ = "columbarium_slots"
    __table_args__ = (
        UniqueConstraint(
            "facility_name", "zone", "floor", "slot_row", "slot_col",
            name="uk_columbarium_slot",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    facility_name = Column(String(100), nullable=False, index=True)
    facility_key = Column(String(64), nullable=True)
    zone = Column(String(8), nullable=False)
    floor = Column(String(8), nullable=False)
    slot_row = Column(Integer, nullable=False)
    slot_col = Column(Integer, nullable=False)
    cell_code = Column(String(24), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
