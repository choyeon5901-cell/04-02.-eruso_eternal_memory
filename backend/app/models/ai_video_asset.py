from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.sql import func
from app.db import Base


class AiVideoAsset(Base):
    __tablename__ = "ai_video_assets"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)

    memorial_room_id = Column(
        Integer,
        ForeignKey("memorial_rooms.id"),
        nullable=False,
        index=True
    )

    source_image_url = Column(String(500), nullable=True)
    source_voice_url = Column(String(500), nullable=True)

    generated_voice_url = Column(String(500), nullable=True)
    generated_video_url = Column(String(500), nullable=True)

    face_age_group = Column(String(50), nullable=True)
    face_gender_hint = Column(String(50), nullable=True)
    face_mood = Column(String(50), nullable=True)
    selected_voice_profile = Column(String(100), nullable=True)

    narration_text = Column(Text, nullable=True)
    subtitle_url = Column(String(500), nullable=True)
    bgm_url = Column(String(500), nullable=True)

    generation_status = Column(String(30), nullable=False, default="pending")
    consent_checked = Column(Integer, nullable=False, default=0)

    created_at = Column(DateTime, server_default=func.now())