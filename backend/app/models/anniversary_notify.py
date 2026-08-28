"""기일 알림 발송 로그 · SMS/카톡 outbox"""
from datetime import datetime, date

from sqlalchemy import Column, Date, DateTime, Integer, String, Text

from app.db import Base


class AnniversaryNotifyLog(Base):
    __tablename__ = "anniversary_notify_log"

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, nullable=False, index=True)
    owner_user_id = Column(Integer, nullable=False, index=True)
    plan_code = Column(String(20), nullable=False)
    event_type = Column(String(30), nullable=False)
    event_date = Column(Date, nullable=False)
    event_year = Column(Integer, nullable=False)
    channel = Column(String(20), nullable=False)
    status = Column(String(30), nullable=False, default="sent")
    message = Column(Text, nullable=True)
    error_message = Column(String(500), nullable=True)
    actor_admin_id = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class AnniversaryChannelOutbox(Base):
    __tablename__ = "anniversary_channel_outbox"

    id = Column(Integer, primary_key=True, index=True)
    log_id = Column(Integer, nullable=True)
    room_id = Column(Integer, nullable=False)
    recipient_user_id = Column(Integer, nullable=False)
    channel = Column(String(20), nullable=False)
    to_address = Column(String(255), nullable=True)
    payload_json = Column(Text, nullable=False)
    status = Column(String(30), nullable=False, default="queued")
    attempts = Column(Integer, nullable=False, default=0)
    last_error = Column(String(500), nullable=True)
    sent_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
