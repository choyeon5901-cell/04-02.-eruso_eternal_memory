# =============================================================
# eruso eternal memory — Phase 1 Memorial RAG Chat ORM
# app/models/memorial_rag.py
# 2026-07-31
# 대응 SQL: backend/db/migrations/004_memorial_rag_chat.sql
# =============================================================
from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.mysql import JSON as MySQLJSON

from app.db import Base

DEFAULT_SOURCE_FLAGS = {
    "profile": True,
    "guestbook": True,
    "messages": True,
    "fact_cards": True,
}


class MemorialAiSettings(Base):
    __tablename__ = "memorial_ai_settings"

    room_id = Column(Integer, primary_key=True, comment="memorial_rooms.id")
    chat_enabled = Column(Boolean, nullable=False, default=False)
    visitor_chat_enabled = Column(Boolean, nullable=False, default=False)
    mode = Column(String(20), nullable=False, default="guide")
    consent_version = Column(String(20), nullable=True)
    consent_accepted_at = Column(DateTime, nullable=True)
    consent_accepted_by = Column(Integer, nullable=True)
    auto_index_on_write = Column(Boolean, nullable=False, default=True)
    source_flags_json = Column(MySQLJSON, nullable=False, default=DEFAULT_SOURCE_FLAGS)
    index_status = Column(String(20), nullable=False, default="idle")
    indexed_at = Column(DateTime, nullable=True)
    chunk_count = Column(Integer, nullable=False, default=0)
    evidence_threshold = Column(Numeric(4, 3), nullable=False, default=0.400)
    daily_quota_override = Column(Integer, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class MemorialFactCard(Base):
    __tablename__ = "memorial_fact_cards"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    public_id = Column(String(32), nullable=False, unique=True)
    room_id = Column(Integer, nullable=False, index=True)
    label = Column(String(40), nullable=False)
    value = Column(String(500), nullable=False)
    weight = Column(Numeric(4, 3), nullable=False, default=1.000)
    created_by = Column(Integer, nullable=True)
    updated_by = Column(Integer, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
    deleted_at = Column(DateTime, nullable=True)


class MemorialMemoryChunk(Base):
    __tablename__ = "memorial_memory_chunks"
    __table_args__ = (
        UniqueConstraint(
            "room_id", "source_type", "source_id", "chunk_index",
            name="uq_chunk_source",
        ),
    )

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    public_id = Column(String(32), nullable=False, unique=True)
    room_id = Column(Integer, nullable=False, index=True)
    source_type = Column(String(30), nullable=False)
    source_id = Column(String(64), nullable=False)
    chunk_index = Column(Integer, nullable=False, default=0)
    content = Column(Text, nullable=False)
    content_hash = Column(String(64), nullable=False)
    token_estimate = Column(Integer, nullable=False, default=0)
    metadata_json = Column(MySQLJSON, nullable=True)
    embedding_model = Column(String(64), nullable=True)
    embedding_dim = Column(Integer, nullable=True)
    embedding_json = Column(MySQLJSON, nullable=True)
    boost = Column(Numeric(4, 3), nullable=False, default=0.000)
    is_active = Column(Boolean, nullable=False, default=True)
    indexed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class MemorialChatSession(Base):
    __tablename__ = "memorial_chat_sessions"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    public_id = Column(String(32), nullable=False, unique=True)
    room_id = Column(Integer, nullable=False, index=True)
    user_id = Column(Integer, nullable=True)
    guest_id = Column(String(64), nullable=True)
    mode = Column(String(20), nullable=False, default="guide")
    consent_version = Column(String(20), nullable=True)
    title = Column(String(200), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
    deleted_at = Column(DateTime, nullable=True)


class MemorialChatMessage(Base):
    __tablename__ = "memorial_chat_messages"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    public_id = Column(String(32), nullable=False, unique=True)
    session_id = Column(
        BigInteger,
        ForeignKey("memorial_chat_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    room_id = Column(Integer, nullable=False, index=True)
    role = Column(String(20), nullable=False)
    content = Column(Text, nullable=False)
    refusal = Column(Boolean, nullable=False, default=False)
    citations_json = Column(MySQLJSON, nullable=True)
    evidence_json = Column(MySQLJSON, nullable=True)
    model_name = Column(String(64), nullable=True)
    latency_ms = Column(Integer, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    deleted_at = Column(DateTime, nullable=True)


class MemorialAiJob(Base):
    __tablename__ = "memorial_ai_jobs"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    public_id = Column(String(32), nullable=False, unique=True)
    room_id = Column(Integer, nullable=False, index=True)
    job_type = Column(String(40), nullable=False)
    status = Column(String(20), nullable=False, default="queued")
    request_json = Column(MySQLJSON, nullable=True)
    progress_json = Column(MySQLJSON, nullable=True)
    result_json = Column(MySQLJSON, nullable=True)
    error_message = Column(String(1000), nullable=True)
    created_by = Column(Integer, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    started_at = Column(DateTime, nullable=True)
    finished_at = Column(DateTime, nullable=True)


class MemorialChatUsage(Base):
    __tablename__ = "memorial_chat_usage"
    __table_args__ = (
        UniqueConstraint("room_id", "usage_date", "actor_key", name="uq_usage_room_day_actor"),
    )

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    room_id = Column(Integer, nullable=False)
    usage_date = Column(Date, nullable=False)
    actor_key = Column(String(80), nullable=False)
    user_id = Column(Integer, nullable=True)
    guest_id = Column(String(64), nullable=True)
    request_count = Column(Integer, nullable=False, default=0)
    refusal_count = Column(Integer, nullable=False, default=0)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class MemorialChatAudit(Base):
    __tablename__ = "memorial_chat_audit"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    room_id = Column(Integer, nullable=False, index=True)
    session_public_id = Column(String(32), nullable=True)
    message_public_id = Column(String(32), nullable=True)
    actor_user_id = Column(Integer, nullable=True)
    actor_guest_id = Column(String(64), nullable=True)
    event_type = Column(String(40), nullable=False)
    top_score = Column(Numeric(6, 4), nullable=True)
    threshold = Column(Numeric(6, 4), nullable=True)
    retrieved_count = Column(Integer, nullable=True)
    citation_count = Column(Integer, nullable=True)
    meta_json = Column(MySQLJSON, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
