# =============================================================
# memorial_rag — Phase 1 RAG helpers
# =============================================================
from __future__ import annotations

import hashlib
import json
import logging
import math
import os
import re
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from typing import Any, Optional
from uuid import uuid4

from sqlalchemy.orm import Session

from app.constants.pricing import get_plan
from app.models.deceased import Deceased
from app.models.memorial_rag import (
    DEFAULT_SOURCE_FLAGS,
    MemorialAiJob,
    MemorialAiSettings,
    MemorialChatAudit,
    MemorialChatMessage,
    MemorialChatSession,
    MemorialChatUsage,
    MemorialFactCard,
    MemorialMemoryChunk,
)
from app.models.memorial_room import MemorialRoom
from app.models.message import Message
from app.services.pricing.subscription_service import get_effective_plan_code

logger = logging.getLogger("eruso.memorial_rag")

REFUSAL_TEMPLATE = (
    "등록된 기억에서는 확인되지 않습니다. "
    "가족께서 사실 카드나 방명록으로 남겨 주시면 다음부터 안내할 수 있습니다."
)

SEOUL = timezone(timedelta(hours=9))
HASH_EMBED_DIM = int(os.getenv("RAG_HASH_EMBED_DIM", "384"))
DEFAULT_THRESHOLD = float(os.getenv("RAG_EVIDENCE_THRESHOLD", "0.40"))
DEFAULT_TOP_K = int(os.getenv("RAG_TOP_K", "6"))


def _chunk_text(text: str, size: int = 500, overlap: int = 80, min_len: int = 2) -> list[str]:
    text = re.sub(r"\s+", " ", (text or "").strip())
    if len(text) < min_len:
        return []
    if len(text) <= size:
        return [text]
    chunks = []
    start = 0
    while start < len(text):
        end = min(len(text), start + size)
        part = text[start:end].strip()
        if len(part) >= min_len:
            chunks.append(part)
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return chunks


def _normalize_query(query: str) -> str:
    """Strip punctuation / common Korean particles for matching."""
    q = (query or "").strip().lower()
    q = re.sub(r"[?？!！.。,~…]+", " ", q)
    q = re.sub(r"(이|가|은|는|을|를|의|에|에서|로|으로|도|만|인가요|입니까|예요|에요|야|니)\b", " ", q)
    # hangul particles often glued: 이름이 → 이름
    for suf in ("인가요", "입니까", "이에요", "예요", "에요", "이야", "인가", "이냐", "은가요", "는가요"):
        if q.endswith(suf) and len(q) > len(suf) + 1:
            q = q[: -len(suf)]
    for suf in ("이", "가", "은", "는", "을", "를", "의"):
        if len(q) >= 3 and q.endswith(suf):
            q = q[:-1]
            break
    return re.sub(r"\s+", " ", q).strip()


# short question → fact label hints
_QUERY_ALIASES = {
    "이름": ["이름", "성함", "성명", "호칭", "이름뭐", "이름이뭐"],
    "고향": ["고향", "출생지", "어디서태어", "어디출신"],
    "생일": ["생일", "생신", "출생", "태어난"],
    "기일": ["기일", "제사", "별세", "돌아가신"],
}


def _keyword_boost(query: str, content: str) -> float:
    """Substring / n-gram overlap boost for Korean short facts."""
    q_raw = (query or "").lower()
    q = re.sub(r"\s+", "", _normalize_query(query))
    c = re.sub(r"\s+", "", (content or "").lower())
    if not q or not c:
        return 0.0
    bonus = 0.0

    # alias / intent match (이름? → content starts with 이름:)
    for label, aliases in _QUERY_ALIASES.items():
        needles = [label, *aliases]
        if any(a in q or a in re.sub(r"\s+", "", q_raw) for a in needles):
            if label in c or c.startswith(label) or f"{label}:" in c.replace(" ", ""):
                bonus = max(bonus, 0.75)

    for n in (2, 3, 4):
        if len(q) < n:
            continue
        hits = 0
        total = max(1, len(q) - n + 1)
        for i in range(total):
            gram = q[i : i + n]
            if gram and gram in c:
                hits += 1
        if hits:
            bonus = max(bonus, min(0.55, (hits / total) * (0.2 * n)))
    for tok in re.findall(r"[가-힣A-Za-z0-9]{2,}", q):
        stem = tok[:2] if len(tok) > 2 else tok
        if stem in c:
            bonus = max(bonus, 0.35)
        if tok in c:
            bonus = max(bonus, 0.55)
    # value-only match: query contains fact value fragment
    if ":" in c:
        value = c.split(":", 1)[-1]
        if len(value) >= 2 and (value in q or q in value):
            bonus = max(bonus, 0.70)
    return min(bonus, 0.90)


def public_id(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex[:20]}"


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _normalize_vec(vec: list[float]) -> list[float]:
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


def hash_embed(text: str, dim: int = HASH_EMBED_DIM) -> list[float]:
    """Offline deterministic embedding (char 2–3 gram hashing)."""
    vec = [0.0] * dim
    cleaned = re.sub(r"\s+", " ", (text or "").strip().lower())
    if not cleaned:
        return vec
    grams = []
    padded = f" {cleaned} "
    for n in (2, 3):
        for i in range(len(padded) - n + 1):
            grams.append(padded[i : i + n])
    for g in grams:
        h = int(hashlib.md5(g.encode("utf-8")).hexdigest(), 16)
        idx = h % dim
        sign = 1.0 if (h >> 8) & 1 else -1.0
        vec[idx] += sign
    return _normalize_vec(vec)


def _ollama_embed(text: str) -> Optional[list[float]]:
    if os.getenv("OLLAMA_EMBED_ENABLED", "false").strip().lower() not in {"1", "true", "yes"}:
        return None
    base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").strip().rstrip("/")
    model = os.getenv("RAG_EMBED_MODEL", "nomic-embed-text").strip() or "nomic-embed-text"
    payload = {"model": model, "prompt": text}
    req = urllib.request.Request(
        f"{base_url}/api/embeddings",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        emb = body.get("embedding")
        if isinstance(emb, list) and emb:
            return _normalize_vec([float(x) for x in emb])
    except Exception as exc:
        logger.warning("ollama embed failed: %s", exc)
    return None


def embed_text(text: str) -> tuple[list[float], str]:
    ollama = _ollama_embed(text)
    if ollama:
        return ollama, os.getenv("RAG_EMBED_MODEL", "nomic-embed-text")
    return hash_embed(text), f"hash-{HASH_EMBED_DIM}"


def cosine(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    return float(sum(x * y for x, y in zip(a, b)))


def today_seoul() -> date:
    return datetime.now(SEOUL).date()


def quota_resets_at_iso() -> str:
    tomorrow = datetime.now(SEOUL).replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)
    return tomorrow.isoformat()


def actor_key(user_id: Optional[int], guest_id: Optional[str]) -> str:
    if user_id is not None:
        return f"u:{user_id}"
    return f"g:{(guest_id or 'anonymous')[:64]}"


def plan_allows_chat(db: Session, owner_user_id: Optional[int]) -> tuple[bool, str, int]:
    """Returns (allowed, plan_code, daily_quota)."""
    if not owner_user_id:
        return False, "FREE", 0
    # Local/dev unlock: skip plan gate when explicitly enabled
    if os.getenv("RAG_CHAT_DEV_UNLOCK", "").strip().lower() in {"1", "true", "yes"}:
        return True, "DEV", 200
    code = get_effective_plan_code(db, owner_user_id)
    plan = get_plan(code)
    if not plan or not plan.features.memorial_chat:
        return False, code, 0
    return True, code, int(plan.features.memorial_chat_daily_quota or 0)


def require_chat_plan(db: Session, owner_user_id: Optional[int]) -> tuple[str, int]:
    allowed, code, quota = plan_allows_chat(db, owner_user_id)
    if not allowed:
        raise PermissionError(code)
    return code, quota


def get_usage_row(
    db: Session,
    room_id: int,
    user_id: Optional[int],
    guest_id: Optional[str],
) -> MemorialChatUsage:
    key = actor_key(user_id, guest_id)
    day = today_seoul()
    row = (
        db.query(MemorialChatUsage)
        .filter(
            MemorialChatUsage.room_id == room_id,
            MemorialChatUsage.usage_date == day,
            MemorialChatUsage.actor_key == key,
        )
        .first()
    )
    if row:
        return row
    row = MemorialChatUsage(
        room_id=room_id,
        usage_date=day,
        actor_key=key,
        user_id=user_id,
        guest_id=guest_id if user_id is None else None,
        request_count=0,
        refusal_count=0,
    )
    db.add(row)
    db.flush()
    return row


def check_and_bump_quota(
    db: Session,
    *,
    room_id: int,
    user_id: Optional[int],
    guest_id: Optional[str],
    limit: int,
    refused: bool,
) -> dict[str, Any]:
    if limit <= 0:
        raise RuntimeError("QUOTA_ZERO")
    row = get_usage_row(db, room_id, user_id, guest_id)
    if row.request_count >= limit:
        raise RuntimeError("QUOTA_EXCEEDED")
    row.request_count += 1
    if refused:
        row.refusal_count += 1
    db.flush()
    return {
        "used": row.request_count,
        "limit": limit,
        "resets_at": quota_resets_at_iso(),
    }


def write_audit(
    db: Session,
    *,
    room_id: int,
    event_type: str,
    session_public_id: Optional[str] = None,
    message_public_id: Optional[str] = None,
    actor_user_id: Optional[int] = None,
    actor_guest_id: Optional[str] = None,
    top_score: Optional[float] = None,
    threshold: Optional[float] = None,
    retrieved_count: Optional[int] = None,
    citation_count: Optional[int] = None,
    meta: Optional[dict] = None,
) -> None:
    db.add(
        MemorialChatAudit(
            room_id=room_id,
            session_public_id=session_public_id,
            message_public_id=message_public_id,
            actor_user_id=actor_user_id,
            actor_guest_id=actor_guest_id,
            event_type=event_type,
            top_score=top_score,
            threshold=threshold,
            retrieved_count=retrieved_count,
            citation_count=citation_count,
            meta_json=meta,
        )
    )


# ── chunking / indexing ─────────────────────────────────────────

def _upsert_chunks(
    db: Session,
    *,
    room_id: int,
    source_type: str,
    source_id: str,
    text: str,
    boost: float = 0.0,
    metadata: Optional[dict] = None,
) -> int:
    pieces = _chunk_text(text)
    # deactivate removed trailing chunks
    existing = (
        db.query(MemorialMemoryChunk)
        .filter(
            MemorialMemoryChunk.room_id == room_id,
            MemorialMemoryChunk.source_type == source_type,
            MemorialMemoryChunk.source_id == source_id,
        )
        .all()
    )
    by_idx = {c.chunk_index: c for c in existing}
    count = 0
    for idx, piece in enumerate(pieces):
        emb, model = embed_text(piece)
        digest = _sha256(piece)
        row = by_idx.get(idx)
        if row and row.content_hash == digest and row.embedding_json and row.is_active:
            count += 1
            continue
        if row is None:
            row = MemorialMemoryChunk(
                public_id=public_id("chk"),
                room_id=room_id,
                source_type=source_type,
                source_id=source_id,
                chunk_index=idx,
                content=piece,
                content_hash=digest,
            )
            db.add(row)
        row.content = piece
        row.content_hash = digest
        row.token_estimate = max(1, len(piece) // 2)
        row.metadata_json = metadata
        row.embedding_model = model
        row.embedding_dim = len(emb)
        row.embedding_json = emb
        row.boost = boost
        row.is_active = True
        row.indexed_at = datetime.utcnow()
        count += 1

    for idx, row in by_idx.items():
        if idx >= len(pieces):
            row.is_active = False
    return count


def deactivate_source_chunks(db: Session, room_id: int, source_type: str, source_id: str) -> None:
    db.query(MemorialMemoryChunk).filter(
        MemorialMemoryChunk.room_id == room_id,
        MemorialMemoryChunk.source_type == source_type,
        MemorialMemoryChunk.source_id == source_id,
        MemorialMemoryChunk.is_active.is_(True),
    ).update({"is_active": False})


def index_fact_card(db: Session, fact: MemorialFactCard) -> int:
    if not fact.is_active or fact.deleted_at is not None:
        deactivate_source_chunks(db, fact.room_id, "fact_card", fact.public_id)
        return 0
    text = f"{fact.label}: {fact.value}"
    return _upsert_chunks(
        db,
        room_id=fact.room_id,
        source_type="fact_card",
        source_id=fact.public_id,
        text=text,
        boost=float(fact.weight or 1.0) * 0.15,
        metadata={"label": fact.label},
    )


def _collect_profile_text(db: Session, room: MemorialRoom) -> str:
    parts = []
    if room.title:
        parts.append(f"추모관 이름: {room.title}")
    if room.memorial_name:
        parts.append(f"부제: {room.memorial_name}")
    if room.description:
        parts.append(f"소개: {room.description}")
    if room.middle_description:
        parts.append(f"안내: {room.middle_description}")
    deceased = None
    if room.deceased_id:
        deceased = db.query(Deceased).filter(Deceased.id == room.deceased_id).first()
    if deceased:
        parts.append(f"고인 성함: {deceased.name}")
        if deceased.birth_date:
            parts.append(f"출생: {deceased.birth_date.isoformat()}")
        if deceased.death_date:
            parts.append(f"별세: {deceased.death_date.isoformat()}")
        if deceased.biography:
            parts.append(f"생애: {deceased.biography}")
    return "\n".join(parts)


def rebuild_room_index(
    db: Session,
    *,
    room_id: int,
    job: MemorialAiJob,
    sources: Optional[list[str]] = None,
) -> dict[str, Any]:
    from app.api.guestbook import GuestbookMessage  # local model

    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise ValueError("ROOM_NOT_FOUND")

    settings = db.query(MemorialAiSettings).filter(MemorialAiSettings.room_id == room_id).first()
    flags = dict((settings.source_flags_json if settings else None) or DEFAULT_SOURCE_FLAGS)
    wanted = set(sources or [k for k, v in flags.items() if v])

    # map API names → source_type
    alias = {
        "profile": "profile",
        "guestbook": "guestbook",
        "messages": "message",
        "fact_cards": "fact_card",
    }
    active_types = {alias[k] for k in wanted if k in alias}

    job.status = "running"
    job.started_at = datetime.utcnow()
    if settings:
        settings.index_status = "running"
    db.flush()

    done = 0
    skipped = 0

    if "profile" in active_types:
        text = _collect_profile_text(db, room)
        if text.strip():
            done += _upsert_chunks(
                db,
                room_id=room_id,
                source_type="profile",
                source_id=str(room_id),
                text=text,
                boost=0.05,
            )
        else:
            skipped += 1

    if "guestbook" in active_types:
        rows = (
            db.query(GuestbookMessage)
            .filter(GuestbookMessage.room_id == room_id, GuestbookMessage.deleted_at.is_(None))
            .all()
        )
        for g in rows:
            text = f"{g.guest_name}"
            if g.relationship:
                text += f"({g.relationship})"
            text += f": {g.message}"
            n = _upsert_chunks(
                db,
                room_id=room_id,
                source_type="guestbook",
                source_id=str(g.id),
                text=text,
            )
            done += n
            if n == 0:
                skipped += 1

    if "message" in active_types:
        rows = db.query(Message).filter(Message.memorial_room_id == room_id).all()
        for m in rows:
            n = _upsert_chunks(
                db,
                room_id=room_id,
                source_type="message",
                source_id=str(m.id),
                text=m.content or "",
            )
            done += n
            if n == 0:
                skipped += 1

    if "fact_card" in active_types:
        facts = (
            db.query(MemorialFactCard)
            .filter(
                MemorialFactCard.room_id == room_id,
                MemorialFactCard.is_active.is_(True),
                MemorialFactCard.deleted_at.is_(None),
            )
            .all()
        )
        for f in facts:
            done += index_fact_card(db, f)

    chunk_count = (
        db.query(MemorialMemoryChunk)
        .filter(MemorialMemoryChunk.room_id == room_id, MemorialMemoryChunk.is_active.is_(True))
        .count()
    )
    result = {"chunk_count": chunk_count, "upserted": done, "skipped": skipped}
    job.status = "succeeded"
    job.finished_at = datetime.utcnow()
    job.progress_json = {"done": done, "total": done}
    job.result_json = result
    if settings:
        settings.index_status = "ready"
        settings.indexed_at = datetime.utcnow()
        settings.chunk_count = chunk_count
    write_audit(
        db,
        room_id=room_id,
        event_type="index_done",
        actor_user_id=job.created_by,
        meta=result,
    )
    db.commit()
    return result


# ── retrieval + generation ──────────────────────────────────────

def retrieve(
    db: Session,
    room_id: int,
    query: str,
    top_k: int = DEFAULT_TOP_K,
    source_flags: Optional[dict] = None,
) -> list[dict[str, Any]]:
    q_emb, _ = embed_text(query)
    flags = source_flags or DEFAULT_SOURCE_FLAGS
    allowed_types = set()
    if flags.get("profile", True):
        allowed_types.add("profile")
    if flags.get("guestbook", True):
        allowed_types.add("guestbook")
    if flags.get("messages", True):
        allowed_types.add("message")
    if flags.get("fact_cards", True):
        allowed_types.add("fact_card")

    rows = (
        db.query(MemorialMemoryChunk)
        .filter(
            MemorialMemoryChunk.room_id == room_id,
            MemorialMemoryChunk.is_active.is_(True),
            MemorialMemoryChunk.source_type.in_(list(allowed_types) or ["fact_card"]),
        )
        .all()
    )
    scored = []
    for row in rows:
        emb = row.embedding_json
        if not isinstance(emb, list):
            continue
        if len(emb) != len(q_emb):
            emb = hash_embed(row.content)
            q_use = hash_embed(query)
            score = cosine(q_use, emb) + float(row.boost or 0)
        else:
            score = cosine(q_emb, emb) + float(row.boost or 0)
        score += _keyword_boost(query, row.content)
        scored.append((score, row))
    scored.sort(key=lambda x: x[0], reverse=True)
    out = []
    for score, row in scored[:top_k]:
        out.append(
            {
                "chunk_id": row.public_id,
                "source_type": row.source_type,
                "source_id": row.source_id,
                "snippet": row.content[:240],
                "score": round(float(score), 4),
            }
        )
    return out


def _ollama_generate(prompt: str) -> tuple[Optional[str], str]:
    enabled = os.getenv("OLLAMA_RAG_CHAT_ENABLED", os.getenv("OLLAMA_CONTENT_PACK_ENABLED", "false"))
    if enabled.strip().lower() not in {"1", "true", "yes"}:
        return None, "disabled"
    base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").strip().rstrip("/")
    model = os.getenv("RAG_CHAT_MODEL", os.getenv("OLLAMA_MODEL", "gemma2:2b")).strip() or "gemma2:2b"
    payload = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "options": {"temperature": 0.2, "num_predict": 280},
    }
    req = urllib.request.Request(
        f"{base_url}/api/generate",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        text = (body.get("response") or "").strip()
        return (text or None), model
    except Exception as exc:
        logger.warning("ollama chat failed: %s", exc)
        return None, model


def _extractive_answer(hits: list[dict[str, Any]]) -> str:
    lines = [h["snippet"] for h in hits[:3] if h.get("snippet")]
    joined = " / ".join(lines)
    return f"등록된 기록에 따르면 다음과 같습니다. {joined}"


def grounded_answer(question: str, hits: list[dict[str, Any]]) -> tuple[str, str]:
    ctx_lines = []
    for i, h in enumerate(hits, 1):
        ctx_lines.append(f"{i}. ({h['source_type']}#{h['source_id']}, score={h['score']}) {h['snippet']}")
    prompt = (
        "[CONTEXT]\n"
        + "\n".join(ctx_lines)
        + "\n[/CONTEXT]\n\n"
        "[RULES]\n"
        "- CONTEXT에 있는 내용만 한국어로 차분히 안내한다.\n"
        "- CONTEXT에 없으면 추측하지 말고 거절한다.\n"
        "- 고인의 말투로 1인칭 답변하지 않는다.\n"
        "- 의료·법률·종교 단정 금지.\n"
        "[/RULES]\n\n"
        f"[QUESTION]\n{question}\n[/QUESTION]\n\n"
        "답변:"
    )
    text, model = _ollama_generate(prompt)
    if text:
        # light post-check: if model clearly refuses without evidence, keep it
        return text, model
    return _extractive_answer(hits), "extractive"


def run_chat(
    db: Session,
    *,
    room: MemorialRoom,
    settings: MemorialAiSettings,
    user_id: int,
    guest_id: Optional[str],
    message: str,
    session_public_id: Optional[str],
) -> dict[str, Any]:
    t0 = datetime.utcnow()
    threshold = float(settings.evidence_threshold or DEFAULT_THRESHOLD)

    # plan + quota limit
    try:
        _plan_code, plan_quota = require_chat_plan(db, room.owner_user_id)
    except PermissionError as exc:
        raise PermissionError(str(exc)) from exc

    limit = settings.daily_quota_override or plan_quota

    # quota pre-check (do not consume yet)
    usage = get_usage_row(db, room.id, user_id, guest_id)
    if usage.request_count >= limit:
        raise RuntimeError("QUOTA_EXCEEDED")

    # session
    session = None
    if session_public_id:
        session = (
            db.query(MemorialChatSession)
            .filter(
                MemorialChatSession.room_id == room.id,
                MemorialChatSession.public_id == session_public_id,
                MemorialChatSession.deleted_at.is_(None),
            )
            .first()
        )
    if session is None:
        session = MemorialChatSession(
            public_id=public_id("mcs"),
            room_id=room.id,
            user_id=user_id,
            guest_id=None,
            mode="guide",
            consent_version=settings.consent_version,
        )
        db.add(session)
        db.flush()

    user_msg = MemorialChatMessage(
        public_id=public_id("mcm"),
        session_id=session.id,
        room_id=room.id,
        role="user",
        content=message.strip(),
    )
    db.add(user_msg)
    db.flush()

    hits = retrieve(
        db,
        room.id,
        message,
        top_k=DEFAULT_TOP_K,
        source_flags=settings.source_flags_json or DEFAULT_SOURCE_FLAGS,
    )
    top_score = hits[0]["score"] if hits else 0.0
    refuse = (not hits) or top_score < threshold

    if refuse:
        answer = REFUSAL_TEMPLATE
        citations: list[dict] = []
        model_name = "refusal"
        event = "chat_refusal"
    else:
        answer, model_name = grounded_answer(message, hits)
        citations = hits
        if not answer.strip():
            answer = REFUSAL_TEMPLATE
            citations = []
            refuse = True
            event = "chat_refusal"
        else:
            event = "chat_ok"

    quota = check_and_bump_quota(
        db,
        room_id=room.id,
        user_id=user_id,
        guest_id=guest_id,
        limit=limit,
        refused=refuse,
    )

    evidence = {
        "top_score": round(top_score, 4),
        "threshold": threshold,
        "retrieved": len(hits),
    }
    latency = int((datetime.utcnow() - t0).total_seconds() * 1000)
    asst = MemorialChatMessage(
        public_id=public_id("mcm"),
        session_id=session.id,
        room_id=room.id,
        role="assistant",
        content=answer,
        refusal=refuse,
        citations_json=citations,
        evidence_json=evidence,
        model_name=model_name,
        latency_ms=latency,
    )
    db.add(asst)
    write_audit(
        db,
        room_id=room.id,
        event_type=event,
        session_public_id=session.public_id,
        message_public_id=asst.public_id,
        actor_user_id=user_id,
        actor_guest_id=guest_id,
        top_score=top_score,
        threshold=threshold,
        retrieved_count=len(hits),
        citation_count=len(citations),
        meta={"model": model_name},
    )
    db.commit()

    return {
        "session_id": session.public_id,
        "message_id": asst.public_id,
        "refusal": refuse,
        "answer": answer,
        "citations": citations,
        "evidence": evidence,
        "quota": quota,
    }
