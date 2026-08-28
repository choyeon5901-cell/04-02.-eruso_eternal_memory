# app/models/message.py

from sqlalchemy import Column, Integer, Text, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db import Base

class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    content = Column(Text, nullable=False)

    user_id = Column(Integer, ForeignKey("users.id"))
    memorial_room_id = Column(Integer, ForeignKey("memorial_rooms.id"))

    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User")
    memorial_room = relationship("MemorialRoom", back_populates="messages")