# app/models/deceased.py

from sqlalchemy import Column, Integer, String, Date, Text, ForeignKey
from sqlalchemy.orm import relationship
from app.db import Base

class Deceased(Base):
    __tablename__ = "deceased"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), nullable=False)
    birth_date = Column(Date)
    death_date = Column(Date)
    biography    = Column(Text)
    portrait_url = Column(String(500), nullable=True)   # 고인 대표 사진

    owner_id = Column(Integer, ForeignKey("users.id"))

    owner = relationship("User")
    memorial_rooms = relationship("MemorialRoom", back_populates="deceased")