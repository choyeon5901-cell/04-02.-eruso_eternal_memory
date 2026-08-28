# =============================================================
# eruso eternal memory — Phase 1 Memorial AI Chat API
# app/api/v1/memorial_ai.py
# Base: /api/ai/v1
# =============================================================
from __future__ import annotations

import logging
import os
from datetime import datetime
from typing import Any, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.memorial_rag import (
    DEFAULT_SOURCE_FLAGS,
    MemorialAiJob,
    MemorialAiSettings,
    MemorialChatMessage,
    MemorialChatSession,
    MemorialFactCard,
    MemorialMemoryChunk,
)
from app.models.memorial_room import MemorialRoom
from app.services import memorial_rag as rag
from app.services.jwt_service import get_current_user_id

logger = logging.getLogger("eruso.api.memorial_ai")
router = APIRouter(prefix="/api/ai/v1", tags=["memorial-ai"])

CONSENT_VERSION = os.getenv("MEMORIAL_CHAT_CONSENT_VERSION", "2026-07-31")


def _ai_error(status_code: int, code: str, message: str, details: Optional[dict] = None):
    raise HTTPException(
        status_code=status_code,
        detail={"error": {"code": code, "message": message, "details": details or {}}},
    )


def _get_room_or_404(db: Session, room_id: int) -> MemorialRoom:
    room = (
        db.query(MemorialRoom)
        .filter(MemorialRoom.id == room_id, MemorialRoom.is_active.is_(True))
        .first()
    )
    if not room or room.deleted_at is not None:
        _ai_error(404, "ROOM_NOT_FOUND", "추모관을 찾을 수 없습니다.")
    return room


def _require_owner(room: MemorialRoom, user_id: int) -> None:
    if room.owner_user_id != user_id:
        _ai_error(403, "FORBIDDEN", "추모관 관리 권한이 필요합니다.")


def _get_or_create_settings(db: Session, room_id: int) -> MemorialAiSettings:
    row = db.query(MemorialAiSettings).filter(MemorialAiSettings.room_id == room_id).first()
    if row:
        return row
    row = MemorialAiSettings(
        room_id=room_id,
        source_flags_json=dict(DEFAULT_SOURCE_FLAGS),
        evidence_threshold=0.400,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def _settings_payload(s: MemorialAiSettings) -> dict[str, Any]:
    return {
        "room_id": s.room_id,
        "chat_enabled": bool(s.chat_enabled),
        "visitor_chat_enabled": bool(s.visitor_chat_enabled),
        "mode": s.mode,
        "consent_version": s.consent_version or CONSENT_VERSION,
        "consent_accepted_at": s.consent_accepted_at.isoformat() + "Z" if s.consent_accepted_at else None,
        "auto_index_on_write": bool(s.auto_index_on_write),
        "source_flags": s.source_flags_json or dict(DEFAULT_SOURCE_FLAGS),
        "index_status": s.index_status,
        "indexed_at": s.indexed_at.isoformat() + "Z" if s.indexed_at else None,
        "chunk_count": s.chunk_count,
        "evidence_threshold": float(s.evidence_threshold) if s.evidence_threshold is not None else 0.55,
    }


def _require_owner_chat_plan(db: Session, room: MemorialRoom) -> None:
    allowed, code, _ = rag.plan_allows_chat(db, room.owner_user_id)
    if not allowed:
        _ai_error(
            403,
            "PLAN_REQUIRED",
            "기억의 공유(SHARE) 이상 요금제에서 AI 추모 대화를 사용할 수 있습니다.",
            {"plan_code": code},
        )


# ── schemas ─────────────────────────────────────────────────────

class SourceFlags(BaseModel):
    profile: Optional[bool] = None
    guestbook: Optional[bool] = None
    messages: Optional[bool] = None
    fact_cards: Optional[bool] = None


class SettingsPatchRequest(BaseModel):
    chat_enabled: Optional[bool] = None
    visitor_chat_enabled: Optional[bool] = None
    consent_accepted: Optional[bool] = None
    auto_index_on_write: Optional[bool] = None
    source_flags: Optional[SourceFlags] = None


class FactCreateRequest(BaseModel):
    label: str = Field(..., min_length=1, max_length=40)
    value: str = Field(..., min_length=1, max_length=500)
    weight: float = Field(1.0, ge=0.0, le=2.0)


class FactPatchRequest(BaseModel):
    label: Optional[str] = Field(None, min_length=1, max_length=40)
    value: Optional[str] = Field(None, min_length=1, max_length=500)
    weight: Optional[float] = Field(None, ge=0.0, le=2.0)


class IndexRebuildRequest(BaseModel):
    sources: Optional[list[str]] = None


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    session_id: Optional[str] = None
    locale: str = "ko-KR"


# ── health ──────────────────────────────────────────────────────

@router.get("/health", tags=["AI Jobs"])
def ai_health():
    ollama_on = os.getenv(
        "OLLAMA_RAG_CHAT_ENABLED",
        os.getenv("OLLAMA_CONTENT_PACK_ENABLED", "false"),
    ).strip().lower() in {"1", "true", "yes"}
    return {
        "gateway": "ok",
        "ollama": "enabled" if ollama_on else "extractive_fallback",
        "embed_model": os.getenv("RAG_EMBED_MODEL", f"hash-{rag.HASH_EMBED_DIM}"),
        "chat_model": os.getenv("RAG_CHAT_MODEL", os.getenv("OLLAMA_MODEL", "gemma2:2b")),
        "db": "ok",
        "phase": "P1-implemented",
    }


# ── settings ────────────────────────────────────────────────────

@router.get("/rooms/{room_id}/settings", tags=["AI Settings"])
def get_settings(
    room_id: int,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_or_404(db, room_id)
    _require_owner(room, user_id)
    return _settings_payload(_get_or_create_settings(db, room_id))


@router.patch("/rooms/{room_id}/settings", tags=["AI Settings"])
def patch_settings(
    room_id: int,
    body: SettingsPatchRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_or_404(db, room_id)
    _require_owner(room, user_id)
    settings = _get_or_create_settings(db, room_id)

    enabling = body.chat_enabled is True or (
        body.chat_enabled is None and settings.chat_enabled and body.consent_accepted
    )
    if body.chat_enabled is True:
        _require_owner_chat_plan(db, room)
        if not body.consent_accepted and not settings.consent_accepted_at:
            _ai_error(
                422,
                "VALIDATION_ERROR",
                "대화를 켜려면 동의(consent_accepted=true)가 필요합니다.",
            )

    if body.consent_accepted is True:
        settings.consent_version = CONSENT_VERSION
        settings.consent_accepted_at = datetime.utcnow()
        settings.consent_accepted_by = user_id

    if body.chat_enabled is not None:
        if body.chat_enabled:
            _require_owner_chat_plan(db, room)
        settings.chat_enabled = body.chat_enabled
    if body.visitor_chat_enabled is not None:
        settings.visitor_chat_enabled = body.visitor_chat_enabled
    if body.auto_index_on_write is not None:
        settings.auto_index_on_write = body.auto_index_on_write
    if body.source_flags is not None:
        flags = dict(settings.source_flags_json or DEFAULT_SOURCE_FLAGS)
        flags.update({k: v for k, v in body.source_flags.model_dump(exclude_none=True).items()})
        settings.source_flags_json = flags

    db.commit()
    db.refresh(settings)
    _ = enabling
    return _settings_payload(settings)


# ── facts ───────────────────────────────────────────────────────

@router.get("/rooms/{room_id}/facts", tags=["AI Facts"])
def list_facts(
    room_id: int,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_or_404(db, room_id)
    _require_owner(room, user_id)
    rows = (
        db.query(MemorialFactCard)
        .filter(
            MemorialFactCard.room_id == room_id,
            MemorialFactCard.is_active.is_(True),
            MemorialFactCard.deleted_at.is_(None),
        )
        .order_by(MemorialFactCard.id.asc())
        .all()
    )
    return {
        "items": [
            {
                "id": r.public_id,
                "label": r.label,
                "value": r.value,
                "weight": float(r.weight),
                "created_by": r.created_by,
                "created_at": r.created_at.isoformat() + "Z" if r.created_at else None,
            }
            for r in rows
        ]
    }


@router.post("/rooms/{room_id}/facts", status_code=201, tags=["AI Facts"])
def create_fact(
    room_id: int,
    body: FactCreateRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_or_404(db, room_id)
    _require_owner(room, user_id)
    active_count = (
        db.query(MemorialFactCard)
        .filter(
            MemorialFactCard.room_id == room_id,
            MemorialFactCard.is_active.is_(True),
            MemorialFactCard.deleted_at.is_(None),
        )
        .count()
    )
    if active_count >= 100:
        _ai_error(422, "VALIDATION_ERROR", "Fact Card는 룸당 최대 100개입니다.")

    row = MemorialFactCard(
        public_id=rag.public_id("fc"),
        room_id=room_id,
        label=body.label.strip(),
        value=body.value.strip(),
        weight=body.weight,
        created_by=user_id,
        updated_by=user_id,
    )
    db.add(row)
    db.flush()
    settings = _get_or_create_settings(db, room_id)
    if settings.auto_index_on_write:
        rag.index_fact_card(db, row)
        settings.chunk_count = (
            db.query(MemorialMemoryChunk)
            .filter(
                MemorialMemoryChunk.room_id == room_id,
                MemorialMemoryChunk.is_active.is_(True),
            )
            .count()
        )
    db.commit()
    db.refresh(row)
    return {
        "id": row.public_id,
        "label": row.label,
        "value": row.value,
        "weight": float(row.weight),
        "created_by": row.created_by,
        "created_at": row.created_at.isoformat() + "Z",
    }


@router.patch("/rooms/{room_id}/facts/{fact_id}", tags=["AI Facts"])
def patch_fact(
    room_id: int,
    fact_id: str,
    body: FactPatchRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_or_404(db, room_id)
    _require_owner(room, user_id)
    row = (
        db.query(MemorialFactCard)
        .filter(
            MemorialFactCard.room_id == room_id,
            MemorialFactCard.public_id == fact_id,
            MemorialFactCard.deleted_at.is_(None),
        )
        .first()
    )
    if not row:
        _ai_error(404, "NOT_FOUND", "Fact Card를 찾을 수 없습니다.")
    if body.label is not None:
        row.label = body.label.strip()
    if body.value is not None:
        row.value = body.value.strip()
    if body.weight is not None:
        row.weight = body.weight
    row.updated_by = user_id
    settings = _get_or_create_settings(db, room_id)
    if settings.auto_index_on_write:
        rag.index_fact_card(db, row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.public_id,
        "label": row.label,
        "value": row.value,
        "weight": float(row.weight),
        "created_by": row.created_by,
        "created_at": row.created_at.isoformat() + "Z" if row.created_at else None,
    }


@router.delete("/rooms/{room_id}/facts/{fact_id}", status_code=204, tags=["AI Facts"])
def delete_fact(
    room_id: int,
    fact_id: str,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_or_404(db, room_id)
    _require_owner(room, user_id)
    row = (
        db.query(MemorialFactCard)
        .filter(
            MemorialFactCard.room_id == room_id,
            MemorialFactCard.public_id == fact_id,
            MemorialFactCard.deleted_at.is_(None),
        )
        .first()
    )
    if not row:
        _ai_error(404, "NOT_FOUND", "Fact Card를 찾을 수 없습니다.")
    row.is_active = False
    row.deleted_at = datetime.utcnow()
    row.updated_by = user_id
    rag.deactivate_source_chunks(db, room_id, "fact_card", row.public_id)
    db.commit()
    return None


# ── index / jobs ────────────────────────────────────────────────

@router.post("/rooms/{room_id}/index/rebuild", status_code=202, tags=["AI Index"])
def rebuild_index(
    room_id: int,
    body: IndexRebuildRequest = IndexRebuildRequest(),
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_or_404(db, room_id)
    _require_owner(room, user_id)
    _require_owner_chat_plan(db, room)
    settings = _get_or_create_settings(db, room_id)

    job = MemorialAiJob(
        public_id=rag.public_id("idx"),
        room_id=room_id,
        job_type="index_rebuild",
        status="queued",
        request_json={"sources": body.sources},
        created_by=user_id,
    )
    settings.index_status = "queued"
    db.add(job)
    db.commit()
    db.refresh(job)

    try:
        rag.rebuild_room_index(db, room_id=room_id, job=job, sources=body.sources)
    except Exception as exc:
        logger.exception("index rebuild failed room=%s", room_id)
        job.status = "failed"
        job.error_message = str(exc)[:1000]
        job.finished_at = datetime.utcnow()
        settings.index_status = "failed"
        db.commit()
        _ai_error(500, "INDEX_FAILED", "인덱싱에 실패했습니다.", {"job_id": job.public_id})

    db.refresh(job)
    return {"job_id": job.public_id, "status": job.status, "room_id": room_id, "result": job.result_json}


@router.get("/jobs/{job_id}", tags=["AI Jobs"])
def get_job(
    job_id: str,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    job = db.query(MemorialAiJob).filter(MemorialAiJob.public_id == job_id).first()
    if not job:
        _ai_error(404, "NOT_FOUND", "잡을 찾을 수 없습니다.")
    room = _get_room_or_404(db, job.room_id)
    _require_owner(room, user_id)
    return {
        "job_id": job.public_id,
        "type": job.job_type,
        "status": job.status,
        "progress": job.progress_json,
        "result": job.result_json,
        "error": job.error_message,
        "created_at": job.created_at.isoformat() + "Z" if job.created_at else None,
        "finished_at": job.finished_at.isoformat() + "Z" if job.finished_at else None,
    }


# ── chat ────────────────────────────────────────────────────────

@router.post("/rooms/{room_id}/chat", tags=["AI Chat"])
def chat(
    room_id: int,
    body: ChatRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
    x_guest_id: Optional[str] = Header(None, alias="X-Guest-Id"),
):
    room = _get_room_or_404(db, room_id)
    _require_owner(room, user_id)
    _require_owner_chat_plan(db, room)
    settings = _get_or_create_settings(db, room_id)

    if not settings.chat_enabled:
        _ai_error(403, "FORBIDDEN", "이 추모관에서 AI 대화가 비활성화되어 있습니다.")
    if not settings.consent_accepted_at:
        _ai_error(403, "FORBIDDEN", "대화 이용 동의가 필요합니다.")

    active_chunks = (
        db.query(MemorialMemoryChunk)
        .filter(
            MemorialMemoryChunk.room_id == room_id,
            MemorialMemoryChunk.is_active.is_(True),
        )
        .count()
    )
    if active_chunks == 0:
        _ai_error(
            422,
            "INDEX_EMPTY",
            "검색할 기억이 없습니다. Fact Card를 추가하거나 인덱스를 재구축해 주세요.",
        )

    try:
        return rag.run_chat(
            db,
            room=room,
            settings=settings,
            user_id=user_id,
            guest_id=x_guest_id,
            message=body.message,
            session_public_id=body.session_id,
        )
    except PermissionError as exc:
        _ai_error(
            403,
            "PLAN_REQUIRED",
            "기억의 공유(SHARE) 이상 요금제에서 AI 추모 대화를 사용할 수 있습니다.",
            {"plan_code": str(exc)},
        )
    except RuntimeError as exc:
        if str(exc) == "QUOTA_EXCEEDED":
            _ai_error(429, "QUOTA_EXCEEDED", "오늘 대화 한도를 모두 사용했습니다.")
        raise


@router.get("/rooms/{room_id}/chat/sessions", tags=["AI Chat"])
def list_sessions(
    room_id: int,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_or_404(db, room_id)
    _require_owner(room, user_id)
    rows = (
        db.query(MemorialChatSession)
        .filter(
            MemorialChatSession.room_id == room_id,
            MemorialChatSession.is_active.is_(True),
            MemorialChatSession.deleted_at.is_(None),
        )
        .order_by(MemorialChatSession.id.desc())
        .limit(50)
        .all()
    )
    return {
        "items": [
            {
                "session_id": r.public_id,
                "mode": r.mode,
                "user_id": r.user_id,
                "created_at": r.created_at.isoformat() + "Z" if r.created_at else None,
            }
            for r in rows
        ]
    }


@router.get("/rooms/{room_id}/chat/sessions/{session_id}/messages", tags=["AI Chat"])
def list_messages(
    room_id: int,
    session_id: str,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_or_404(db, room_id)
    _require_owner(room, user_id)
    session = (
        db.query(MemorialChatSession)
        .filter(
            MemorialChatSession.room_id == room_id,
            MemorialChatSession.public_id == session_id,
            MemorialChatSession.deleted_at.is_(None),
        )
        .first()
    )
    if not session:
        _ai_error(404, "NOT_FOUND", "세션을 찾을 수 없습니다.")

    rows = (
        db.query(MemorialChatMessage)
        .filter(
            MemorialChatMessage.session_id == session.id,
            MemorialChatMessage.deleted_at.is_(None),
        )
        .order_by(MemorialChatMessage.id.asc())
        .all()
    )
    return {
        "items": [
            {
                "id": r.public_id,
                "role": r.role,
                "content": r.content,
                "refusal": bool(r.refusal),
                "citations": r.citations_json or [],
                "created_at": r.created_at.isoformat() + "Z" if r.created_at else None,
            }
            for r in rows
        ],
        "next_cursor": None,
    }


@router.delete("/rooms/{room_id}/chat/sessions/{session_id}", status_code=204, tags=["AI Chat"])
def delete_session(
    room_id: int,
    session_id: str,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _get_room_or_404(db, room_id)
    _require_owner(room, user_id)
    session = (
        db.query(MemorialChatSession)
        .filter(
            MemorialChatSession.room_id == room_id,
            MemorialChatSession.public_id == session_id,
            MemorialChatSession.deleted_at.is_(None),
        )
        .first()
    )
    if not session:
        _ai_error(404, "NOT_FOUND", "세션을 찾을 수 없습니다.")
    now = datetime.utcnow()
    session.is_active = False
    session.deleted_at = now
    db.query(MemorialChatMessage).filter(
        MemorialChatMessage.session_id == session.id,
        MemorialChatMessage.deleted_at.is_(None),
    ).update({"deleted_at": now})
    db.commit()
    return None
