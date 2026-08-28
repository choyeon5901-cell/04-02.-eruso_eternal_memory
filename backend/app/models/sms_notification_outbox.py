from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, String, Text

from app.db import Base


class SmsNotificationOutbox(Base):
    __tablename__ = "sms_notification_outbox"

    id = Column(Integer, primary_key=True, index=True)
    memorial_room_id = Column(Integer, nullable=False, index=True)
    actor_user_id = Column(Integer, nullable=False, index=True)
    recipient_user_id = Column(Integer, nullable=False, index=True)
    change_count = Column(Integer, nullable=False, default=0)
    message = Column(Text, nullable=False)
    status = Column(String(30), nullable=False, default="scheduled")
    scheduled_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
