# app/models/consultation.py
from sqlalchemy import Column, Integer, String, Text, DateTime
from app.db import Base
from app.core.timezone import now_kst


class Consultation(Base):
    __tablename__ = "consultations"

    id                 = Column(Integer,     primary_key=True, index=True)
    user_id            = Column(Integer,     nullable=True)
    user_login_id      = Column(String(100), nullable=True)
    name               = Column(String(100), nullable=False)
    phone              = Column(String(50),  nullable=True)    # 선택사항
    email              = Column(String(255), nullable=True)
    service_type       = Column(String(100), nullable=False)
    package_type       = Column(String(100), nullable=True)
    memorial_name      = Column(String(100), nullable=True)
    description        = Column(Text,        nullable=True)
    middle_description = Column(Text,        nullable=True)
    photo_url          = Column(String(500), nullable=True)
    video_url          = Column(String(500), nullable=True)
    message            = Column(Text,        nullable=True)
    status             = Column(String(20),  default="pending")
    admin_note         = Column(Text,        nullable=True)
    created_at         = Column(DateTime,    default=now_kst)
    updated_at         = Column(DateTime,    default=now_kst, onupdate=now_kst)

    @property
    def is_member(self) -> bool:
        if not self.user_id or not str(self.user_login_id or "").strip():
            return False
        from app.services.consultation_flow import is_operator_login_id
        if is_operator_login_id(self.user_login_id):
            return False
        return True
