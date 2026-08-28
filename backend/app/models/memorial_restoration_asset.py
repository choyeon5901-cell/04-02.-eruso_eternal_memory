from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, String, Text

from app.db import Base


class MemorialRestorationAsset(Base):
    __tablename__ = "memorial_restoration_assets"

    id = Column(Integer, primary_key=True, index=True)
    memorial_room_id = Column(Integer, nullable=False, index=True)
    owner_user_id = Column(Integer, nullable=True, index=True)
    actor_user_id = Column(Integer, nullable=True, index=True)
    status = Column(String(80), nullable=False, default="created")
    render_type = Column(String(120), nullable=False, default="full_body_ai_render")
    concept_description = Column(Text, nullable=True)
    result_json = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
