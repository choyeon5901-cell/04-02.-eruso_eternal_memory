from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, Text

from app.db import Base


class MemorialRoomChangeLog(Base):
    __tablename__ = "memorial_room_change_logs"

    id = Column(Integer, primary_key=True, index=True)
    memorial_room_id = Column(Integer, nullable=False, index=True)
    columbarium_slot_id = Column(Integer, ForeignKey("columbarium_slots.id"), nullable=True, index=True)
    actor_user_id = Column(Integer, nullable=False, index=True)
    section_name = Column(Text)
    column_name = Column(Text)
    previous_value = Column(Text)
    new_value = Column(Text)
    previous_title = Column(Text)
    new_title = Column(Text)
    previous_description = Column(Text)
    new_description = Column(Text)
    change_reason = Column(Text, nullable=True)
    changed_at = Column(DateTime, default=datetime.utcnow)
