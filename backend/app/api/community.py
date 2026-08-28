"""
app/api/community.py
커뮤니티 의견 수렴 API
- POST /api/community/feedback            : 의견 제출 (로그인/비로그인 모두)
- GET  /api/community/feedback            : 공개 의견 목록 (앱 피드)
- POST /api/community/feedback/{id}/upvote: 공감
- GET  /api/community/my-feedback         : 내 제출 목록 (로그인 필요)
"""
from datetime import datetime, date
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Header, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload, load_only

from app.core.date_range import apply_dt_range
from app.db import get_db
from app.models.community import CommunityFeedback, FeedbackCategory, FeedbackStatus
from app.services.aes256_crypto import decrypt_text, is_encrypted
from app.services.auth_service import InvalidPasswordHashError, verify_password
from app.services.jwt_service import verify_token
from app.services.password_hash import hash_password
from app.services.community_ai import analyze_feedback
from app.models.user import User

router = APIRouter(prefix="/api/community", tags=["community"])

BOARD_USER = "user"
BOARD_HOMEPAGE = "homepage"
# 신청(pending)부터 게시판 목록에 노출
PUBLIC_BOARD_STATUSES = {"pending", "reviewing", "accepted", "approved", "applied", "rejected", "deferred"}
_STATUS_ALIASES = {
    "pending": "pending",
    "신청": "pending",
    "reviewing": "reviewing",
    "검토중": "reviewing",
    "검토": "reviewing",
    "accepted": "accepted",
    "접수": "accepted",
    "approved": "approved",
    "승인": "approved",
    "applied": "applied",
    "완료": "applied",
    "rejected": "rejected",
    "반려": "rejected",
    "deferred": "deferred",
    "보류": "deferred",
}


def canonical_feedback_status(raw: Optional[str]) -> Optional[str]:
    """검색 상태값 → DB 코드. 전체/빈값은 None."""
    key = (raw or "").strip()
    if not key or key == "all":
        return None
    return _STATUS_ALIASES.get(key, key)
PUBLIC_LIST_LIMIT_DEFAULT = 12
PUBLIC_LIST_LIMIT_MAX = 50
ADMIN_LIST_LIMIT_DEFAULT = 12
ADMIN_LIST_LIMIT_MAX = 50


def _normalize_board(value: Optional[str], default: str = BOARD_HOMEPAGE) -> str:
    raw = (value or "").strip().lower()
    if raw in ("user", "app", "service"):
        return BOARD_USER
    if raw in ("homepage", "web", "home"):
        return BOARD_HOMEPAGE
    return default


def _board_filter_key(value: Optional[str]) -> Optional[str]:
    """목록 필터용. None이면 전체(추모서비스·홈페이지 동기화)."""
    raw = (value or "").strip().lower()
    if not raw or raw in ("all", "shared", "any", "*", "both"):
        return None
    return _normalize_board(raw)



# ── JWT optional ─────────────────────────────────────────────────
def _get_user_optional(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.split(" ", 1)[1]
    try:
        payload = verify_token(token)
        uid = payload.get("sub") or payload.get("user_id")
        if not uid:
            return None
        return db.query(User).filter(User.id == int(uid)).first()
    except Exception:
        return None


def _get_user_required(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    user = _get_user_optional(authorization, db)
    if not user:
        raise HTTPException(401, "로그인이 필요합니다.")
    return user


# ── Schemas ──────────────────────────────────────────────────────
class FeedbackCreate(BaseModel):
    category:    FeedbackCategory = FeedbackCategory.other
    title:       str = Field(..., min_length=2, max_length=200)
    content:     str = Field(..., min_length=5, max_length=2000)
    guest_name:  Optional[str] = None
    guest_email: Optional[str] = None
    guest_password: Optional[str] = Field(None, max_length=64)
    board:       Optional[str] = None


class FeedbackOut(BaseModel):
    id:            int
    category:      str
    title:         str
    content:       str
    status:        str
    board:         str
    upvotes:       int
    author_name:   Optional[str]
    author_label:  str = "익명"
    is_member:     bool = False
    has_password:  bool = False
    content_locked: bool = False
    ai_summary:    Optional[str]
    ai_tags:       Optional[list]
    ai_priority:   Optional[str]
    ai_sentiment:  Optional[str]
    reviewer_note: Optional[str]
    applied_note:  Optional[str]
    public_reply:  Optional[str] = None
    replied_at:    Optional[datetime] = None
    expected_at:   Optional[date]
    created_at:    datetime

    class Config:
        from_attributes = True


class UnlockBody(BaseModel):
    password: str = Field(..., min_length=1, max_length=64)


class FeedbackListResponse(BaseModel):
    items: List[FeedbackOut]
    total: int
    skip: int
    limit: int


def _clamp_page(skip: int, limit: int, default_limit: int, max_limit: int) -> tuple:
    safe_skip = max(0, int(skip or 0))
    safe_limit = min(max_limit, max(1, int(limit if limit is not None else default_limit)))
    return safe_skip, safe_limit


def _has_password(fb: CommunityFeedback) -> bool:
    return bool((getattr(fb, "guest_password", None) or "").strip())


def _is_member(fb: CommunityFeedback) -> bool:
    return bool(getattr(fb, "user_id", None))


def _resolve_public_reply(fb: CommunityFeedback) -> Optional[str]:
    """게시판에 보여줄 답변글. public_reply 우선, 없으면 운영 메모·검토 메모 보완."""
    text = (getattr(fb, "public_reply", None) or "").strip()
    if text:
        return text
    applied = (getattr(fb, "applied_note", None) or "").strip()
    if applied:
        return applied
    note = (getattr(fb, "reviewer_note", None) or "").strip()
    if note and not note.startswith("[AI 자동처리]"):
        status = fb.status.value if hasattr(fb.status, "value") else str(fb.status or "")
        if status in {"rejected", "approved", "applied", "accepted", "reviewing"}:
            return note
    return None


def _author_label(fb: CommunityFeedback, name: Optional[str], *, for_admin: bool = False) -> str:
    """회원은 작성자(회), 비회원은 작성자(익명). 관리자는 비회원 이름도 보여 준다."""
    is_member = _is_member(fb)
    text = (name or "").strip()
    if is_member:
        return f"{text}(회)" if text else "(회)"
    if for_admin and text:
        return f"{text}(익명)"
    return "익명"


def _to_out(
    fb: CommunityFeedback,
    name: Optional[str] = None,
    *,
    reveal_content: bool = False,
    for_admin: bool = False,
) -> FeedbackOut:
    locked = _has_password(fb) and not reveal_content and not for_admin
    # 비밀글: 비밀번호 확인 전에는 본문·답변 모두 비공개
    reply_text = None if locked else _resolve_public_reply(fb)
    reply_at = None
    if reply_text:
        reply_at = getattr(fb, "replied_at", None)
        if reply_at is None:
            reply_at = getattr(fb, "applied_at", None) or getattr(fb, "reviewed_at", None) or fb.created_at
    return FeedbackOut(
        id            = fb.id,
        category      = fb.category.value if hasattr(fb.category, "value") else str(fb.category),
        title         = fb.title,
        content       = "" if locked else (fb.content or ""),
        status        = fb.status.value  if hasattr(fb.status,   "value") else str(fb.status),
        board         = fb.board or BOARD_HOMEPAGE,
        upvotes       = fb.upvotes or 0,
        author_name   = name,
        author_label  = _author_label(fb, name, for_admin=for_admin),
        is_member     = _is_member(fb),
        has_password  = _has_password(fb),
        content_locked = locked,
        ai_summary    = None if locked else fb.ai_summary,
        ai_tags       = None if locked else fb.ai_tags,
        ai_priority   = fb.ai_priority,
        ai_sentiment  = fb.ai_sentiment,
        reviewer_note = None if locked else fb.reviewer_note,
        applied_note  = None if locked else fb.applied_note,
        public_reply  = reply_text,
        replied_at    = reply_at,
        expected_at   = fb.expected_at,
        created_at    = fb.created_at,
    )


# ── 의견 제출 ─────────────────────────────────────────────────────
@router.post("/feedback", status_code=201)
async def submit_feedback(
    body:    FeedbackCreate,
    db:      Session = Depends(get_db),
    current_user = Depends(_get_user_optional),
):
    display_name = (body.guest_name or "").strip()
    if not display_name:
        raise HTTPException(400, "이름을 입력해 주세요.")
    if len(display_name) > 100:
        raise HTTPException(400, "이름은 100자 이내로 입력해 주세요.")

    raw_pw = (body.guest_password or "").strip()
    pw_hash = hash_password(raw_pw) if raw_pw else None

    fb = CommunityFeedback(
        user_id     = current_user.id if current_user else None,
        guest_name  = display_name,
        guest_email = body.guest_email,
        guest_password = pw_hash,
        category    = body.category,
        title       = body.title,
        content     = body.content,
        board       = _normalize_board(body.board),
        status      = FeedbackStatus.pending.value,
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)

    # 제출 즉시 AI 분석만 수행 — 상태는 신청(pending) 유지, 관리자가 검토·접수
    try:
        result = await analyze_feedback(fb)
        _apply_ai_result(fb, result)
        fb.status = FeedbackStatus.pending.value
        db.commit()
    except Exception:
        pass  # AI 실패해도 제출 성공 (pending 유지)

    return {"id": fb.id, "board": fb.board, "message": "등록됐습니다. 게시판에서 확인할 수 있습니다."}


# ── 공개 의견 목록 ────────────────────────────────────────────────
@router.get("/feedback", response_model=FeedbackListResponse)
async def list_feedback(
    category: Optional[str] = None,
    title:    Optional[str] = None,
    author:   Optional[str] = None,
    status:   Optional[str] = Query(None),
    board_status: Optional[str] = Query(None),
    date_from: Optional[str] = None,
    date_to:   Optional[str] = None,
    board:    Optional[str] = None,
    skip:     int = 0,
    limit:    int = PUBLIC_LIST_LIMIT_DEFAULT,
    db:       Session = Depends(get_db),
):
    skip, limit = _clamp_page(skip, limit, PUBLIC_LIST_LIMIT_DEFAULT, PUBLIC_LIST_LIMIT_MAX)
    # 공개 게시판은 추모서비스·홈페이지 글을 한 목록으로 동기화
    # (board 파라미터는 작성 출처 기록용이며, 목록 필터에는 쓰지 않음)
    cat = (category or "").strip()
    title_q = (title or "").strip()
    author_q = (author or "").strip()
    status_q = canonical_feedback_status(board_status or status)

    def _apply_public_filters(query):
        query = (
            query.filter(CommunityFeedback.is_public == 1)
            .filter(CommunityFeedback.status.in_(PUBLIC_BOARD_STATUSES))
        )
        if cat and cat != "all":
            query = query.filter(CommunityFeedback.category == cat)
        if status_q:
            query = query.filter(CommunityFeedback.status == status_q)
        if title_q:
            query = query.filter(CommunityFeedback.title.ilike(f"%{title_q}%"))
        if author_q:
            like_a = f"%{author_q}%"
            query = query.outerjoin(User, CommunityFeedback.user_id == User.id).filter(
                or_(
                    CommunityFeedback.guest_name.ilike(like_a),
                    User.name.ilike(like_a),
                    User.login_id.ilike(like_a),
                )
            )
        query = apply_dt_range(query, CommunityFeedback.created_at, date_from, date_to)
        return query

    total = _apply_public_filters(db.query(func.count(CommunityFeedback.id))).scalar() or 0
    items = (
        _apply_public_filters(db.query(CommunityFeedback))
        .options(
            load_only(
                CommunityFeedback.id,
                CommunityFeedback.user_id,
                CommunityFeedback.guest_name,
                CommunityFeedback.guest_password,
                CommunityFeedback.category,
                CommunityFeedback.title,
                CommunityFeedback.content,
                CommunityFeedback.status,
                CommunityFeedback.board,
                CommunityFeedback.upvotes,
                CommunityFeedback.ai_summary,
                CommunityFeedback.ai_tags,
                CommunityFeedback.ai_priority,
                CommunityFeedback.ai_sentiment,
                CommunityFeedback.reviewer_note,
                CommunityFeedback.applied_note,
                CommunityFeedback.public_reply,
                CommunityFeedback.replied_at,
                CommunityFeedback.expected_at,
                CommunityFeedback.created_at,
            ),
            joinedload(CommunityFeedback.user).load_only(User.id, User.name, User.login_id),
        )
        .order_by(CommunityFeedback.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return FeedbackListResponse(
        items=[_to_out(fb, _display_author_name(fb), reveal_content=False) for fb in items],
        total=int(total),
        skip=skip,
        limit=limit,
    )


def _display_author_name(fb: CommunityFeedback) -> Optional[str]:
    """게시판·관리자 목록에 암호문이 노출되지 않도록 복호화한다."""
    login_id = fb.user.login_id if fb.user_id and fb.user else None
    raw = fb.guest_name or (fb.user.name if fb.user else None) or login_id
    if not raw:
        return None
    text = str(raw)
    if is_encrypted(text) or text.startswith("aes256gcm:"):
        try:
            plain = (decrypt_text(text) or "").strip()
            if plain:
                return plain
        except Exception:
            pass
        return login_id or None
    return text


# ── 공개 의견 상세 ────────────────────────────────────────────────
@router.get("/feedback/{feedback_id}", response_model=FeedbackOut)
async def get_feedback(
    feedback_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(_get_user_optional),
):
    fb = db.query(CommunityFeedback).filter(CommunityFeedback.id == feedback_id).first()
    if not fb:
        raise HTTPException(404, "의견을 찾을 수 없습니다.")
    reveal = (not _has_password(fb)) or (
        current_user is not None and fb.user_id and current_user.id == fb.user_id
    )
    return _to_out(fb, _display_author_name(fb), reveal_content=reveal)


@router.post("/feedback/{feedback_id}/unlock", response_model=FeedbackOut)
async def unlock_feedback(
    feedback_id: int,
    body: UnlockBody,
    db: Session = Depends(get_db),
):
    fb = db.query(CommunityFeedback).filter(CommunityFeedback.id == feedback_id).first()
    if not fb:
        raise HTTPException(404, "의견을 찾을 수 없습니다.")
    if not _has_password(fb):
        return _to_out(fb, _display_author_name(fb), reveal_content=True)
    try:
        ok = verify_password((body.password or "").strip(), fb.guest_password)
    except InvalidPasswordHashError:
        ok = False
    if not ok:
        raise HTTPException(403, "비밀번호가 일치하지 않습니다.")
    return _to_out(fb, _display_author_name(fb), reveal_content=True)


# ── 공감 ─────────────────────────────────────────────────────────
@router.post("/feedback/{feedback_id}/upvote")
async def upvote_feedback(
    feedback_id: int,
    db: Session = Depends(get_db),
):
    fb = db.query(CommunityFeedback).filter(CommunityFeedback.id == feedback_id).first()
    if not fb:
        raise HTTPException(404, "의견을 찾을 수 없습니다.")
    fb.upvotes = (fb.upvotes or 0) + 1
    db.commit()
    return {"upvotes": fb.upvotes}


# ── 내 제출 목록 ──────────────────────────────────────────────────
@router.get("/my-feedback", response_model=List[FeedbackOut])
async def my_feedback(
    db:           Session = Depends(get_db),
    current_user = Depends(_get_user_required),
):
    items = (
        db.query(CommunityFeedback)
        .filter(CommunityFeedback.user_id == current_user.id)
        .order_by(CommunityFeedback.created_at.desc())
        .all()
    )
    return [_to_out(fb, _display_author_name(fb), reveal_content=True) for fb in items]


# ══════════════════════════════════════════════════════════════════
# 관리자 전용 API
# ══════════════════════════════════════════════════════════════════

class ReviewBody(BaseModel):
    status: str          # pending / reviewing / accepted / approved / rejected / applied
    reviewer_note: Optional[str] = None
    applied_note:  Optional[str] = None
    public_reply:  Optional[str] = None   # 게시판 공개 답변글
    priority:      Optional[str] = None   # low / medium / high / urgent
    expected_at:   Optional[str] = None   # YYYY-MM-DD


class PublicReplyBody(BaseModel):
    public_reply: str = Field(..., max_length=4000)

@router.get("/admin/feedback")
async def admin_list_feedback(
    status:   Optional[str] = None,
    category: Optional[str] = None,
    priority: Optional[str] = None,
    board:    Optional[str] = None,
    title:    Optional[str] = None,
    q:        Optional[str] = None,
    author:   Optional[str] = None,
    date_from: Optional[str] = None,
    date_to:   Optional[str] = None,
    skip:  int = 0,
    limit: int = 50,
    db:    Session = Depends(get_db),
):
    """관리자 전체 의견 목록.
    - title/q: 제목·본문 키워드 포함 검색 (예: 수목원 → 수목원 포함 글)
    - author: 작성자명/로그인ID/게스트명 부분일치
    - date_from/date_to: YYYY-MM-DD 기간
    """
    from datetime import datetime, timedelta
    from sqlalchemy import or_
    from app.models.user import User

    q_fb = db.query(CommunityFeedback)
    board_key = _board_filter_key(board)
    if board_key:
        q_fb = q_fb.filter(CommunityFeedback.board == board_key)
    status_q = canonical_feedback_status(status)
    if status_q:
        q_fb = q_fb.filter(CommunityFeedback.status == status_q)
    if category and category.strip():
        q_fb = q_fb.filter(CommunityFeedback.category == category.strip())
    if priority and priority.strip():
        q_fb = q_fb.filter(CommunityFeedback.ai_priority == priority.strip())

    # 검색엔진형 키워드: 제목 또는 본문에 포함
    keyword = (title or q or "").strip()
    if keyword:
        # 공백으로 나뉜 다중 키워드는 AND (모두 포함)
        tokens = [t for t in keyword.split() if t]
        for tok in tokens:
            like = f"%{tok}%"
            q_fb = q_fb.filter(
                or_(
                    CommunityFeedback.title.ilike(like),
                    CommunityFeedback.content.ilike(like),
                )
            )

    author_q = (author or "").strip()
    if author_q:
        like_a = f"%{author_q}%"
        q_fb = (
            q_fb.outerjoin(User, CommunityFeedback.user_id == User.id)
            .filter(
                or_(
                    CommunityFeedback.guest_name.ilike(like_a),
                    User.name.ilike(like_a),
                    User.login_id.ilike(like_a),
                )
            )
        )

    def _parse_day(s: Optional[str]):
        raw = (s or "").strip()[:10]
        if not raw:
            return None
        try:
            return datetime.strptime(raw, "%Y-%m-%d")
        except Exception:
            return None

    start = _parse_day(date_from)
    end_day = _parse_day(date_to)
    if start:
        q_fb = q_fb.filter(CommunityFeedback.created_at >= start)
    if end_day:
        q_fb = q_fb.filter(CommunityFeedback.created_at < end_day + timedelta(days=1))

    skip, limit = _clamp_page(skip, limit, ADMIN_LIST_LIMIT_DEFAULT, ADMIN_LIST_LIMIT_MAX)
    total = int(q_fb.order_by(None).count() or 0)
    items = (
        q_fb.order_by(
            CommunityFeedback.id.desc(),
        )
        .offset(skip)
        .limit(limit)
        .all()
    )

    result = []
    for fb in items:
        reply_text = _resolve_public_reply(fb)
        reply_at = fb.replied_at or (
            (fb.applied_at or fb.reviewed_at or fb.created_at) if reply_text else None
        )
        result.append({
            "id":            fb.id,
            "board":         fb.board or BOARD_HOMEPAGE,
            "category":      fb.category.value if hasattr(fb.category, "value") else str(fb.category),
            "title":         fb.title,
            "content":       fb.content,
            "status":        fb.status.value if hasattr(fb.status, "value") else str(fb.status),
            "upvotes":       fb.upvotes or 0,
            "author_name":   _display_author_name(fb),
            "author_label":  _author_label(fb, _display_author_name(fb), for_admin=True),
            "is_member":     _is_member(fb),
            "has_password":  _has_password(fb),
            "ai_category":   fb.ai_category,
            "ai_priority":   fb.ai_priority,
            "ai_sentiment":  fb.ai_sentiment,
            "ai_summary":    fb.ai_summary,
            "ai_tags":       fb.ai_tags,
            "ai_score":      fb.ai_score,
            "ai_analyzed_at": fb.ai_analyzed_at.isoformat() if fb.ai_analyzed_at else None,
            "reviewer_note": fb.reviewer_note,
            "applied_note":  fb.applied_note,
            "public_reply":  reply_text,
            "replied_at":    reply_at.isoformat() if reply_at else None,
            "ai_report":     fb.ai_report,
            "reviewed_at":   fb.reviewed_at.isoformat() if fb.reviewed_at else None,
            "applied_at":    fb.applied_at.isoformat() if fb.applied_at else None,
            "expected_at":   fb.expected_at.isoformat() if fb.expected_at else None,
            "created_at":    fb.created_at.isoformat() if fb.created_at else None,
        })
    return {
        "items": result,
        "total": int(total),
        "skip": skip,
        "limit": limit,
    }


@router.get("/admin/feedback/stats")
async def admin_feedback_stats(
    board: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """의견 현황 통계"""
    from sqlalchemy import func
    filt = []
    board_key = _board_filter_key(board)
    if board_key:
        filt.append(CommunityFeedback.board == board_key)

    def _count(*extra):
        return db.query(func.count(CommunityFeedback.id)).filter(*filt, *extra).scalar()

    total     = _count()
    pending   = _count(CommunityFeedback.status == "pending")
    reviewing = _count(CommunityFeedback.status == "reviewing")
    approved  = _count(CommunityFeedback.status == "approved")
    applied   = _count(CommunityFeedback.status == "applied")
    rejected  = _count(CommunityFeedback.status == "rejected")
    deferred  = _count(CommunityFeedback.status == "deferred")
    accepted  = _count(CommunityFeedback.status == "accepted")
    by_cat = (
        db.query(CommunityFeedback.category, func.count(CommunityFeedback.id))
        .filter(*filt)
        .group_by(CommunityFeedback.category)
        .all()
    )
    return {
        "total": total, "pending": pending, "reviewing": reviewing,
        "accepted": accepted,
        "approved": approved, "applied": applied, "rejected": rejected,
        "deferred": deferred,
        "by_category": {str(c): n for c, n in by_cat},
    }


@router.patch("/admin/feedback/{feedback_id}/review")
async def admin_review_feedback(
    feedback_id: int,
    body: ReviewBody,
    db:   Session = Depends(get_db),
):
    """의견 상태 처리: 검토 → 접수 → 승인/반려 → 반영"""
    fb = db.query(CommunityFeedback).filter(CommunityFeedback.id == feedback_id).first()
    if not fb:
        raise HTTPException(404, "의견을 찾을 수 없습니다.")

    from datetime import datetime as dt
    allowed = {"pending", "reviewing", "accepted", "approved", "rejected", "deferred", "applied"}
    if body.status not in allowed:
        raise HTTPException(400, f"status는 {allowed} 중 하나여야 합니다.")

    if body.status == "approved":
        raw = (body.expected_at or "").strip()[:10]
        if not raw:
            raise HTTPException(400, "승인 시 적용예상일을 입력해 주세요.")
        try:
            fb.expected_at = dt.strptime(raw, "%Y-%m-%d").date()
        except Exception:
            raise HTTPException(400, "적용예상일은 YYYY-MM-DD 형식이어야 합니다.")
    if body.status == "rejected" and not (body.reviewer_note or "").strip():
        body.reviewer_note = "기존 기능유지"

    fb.status = body.status
    if body.reviewer_note is not None:
        fb.reviewer_note = body.reviewer_note
    if body.applied_note is not None:
        fb.applied_note = body.applied_note
    if body.public_reply is not None:
        reply = (body.public_reply or "").strip()
        fb.public_reply = reply or None
        fb.replied_at = dt.utcnow() if reply else None
    if body.priority is not None:
        fb.priority = body.priority
    fb.reviewed_at = dt.utcnow()
    if body.status == "applied":
        fb.applied_at = dt.utcnow()

    db.commit()
    return {"id": fb.id, "status": body.status, "message": "처리 완료"}


@router.patch("/admin/feedback/{feedback_id}/reply")
async def admin_save_public_reply(
    feedback_id: int,
    body: PublicReplyBody,
    db: Session = Depends(get_db),
):
    """게시판 공개 답변글 등록·수정 (상태 변경 없음)."""
    from datetime import datetime as dt

    fb = db.query(CommunityFeedback).filter(CommunityFeedback.id == feedback_id).first()
    if not fb:
        raise HTTPException(404, "의견을 찾을 수 없습니다.")

    reply = (body.public_reply or "").strip()
    if not reply:
        raise HTTPException(400, "답변글 내용을 입력해 주세요.")
    if len(reply) < 2:
        raise HTTPException(400, "답변글은 2자 이상 입력해 주세요.")

    fb.public_reply = reply
    fb.replied_at = dt.utcnow()
    db.commit()
    return {
        "id": feedback_id,
        "public_reply": fb.public_reply,
        "replied_at": fb.replied_at.isoformat() if fb.replied_at else None,
        "message": "답변글이 저장되었습니다.",
    }


@router.post("/admin/feedback/{feedback_id}/ai-analyze")
async def admin_trigger_ai(
    feedback_id: int,
    db: Session = Depends(get_db),
):
    """AI 분석 수동 트리거"""
    fb = db.query(CommunityFeedback).filter(CommunityFeedback.id == feedback_id).first()
    if not fb:
        raise HTTPException(404, "의견을 찾을 수 없습니다.")
    
    result = await analyze_feedback(fb)
    _apply_ai_result(fb, result)
    # 상태 변경 없음 — 관리자가 검토·접수
    db.commit()
    return {"id": fb.id, "ai_result": result}


def _apply_ai_result(fb: CommunityFeedback, result: dict) -> None:
    from datetime import datetime as _dt
    fb.ai_category = result.get('category')
    fb.ai_priority = result.get('priority')
    fb.ai_sentiment = result.get('sentiment')
    fb.ai_summary = result.get('summary')
    fb.ai_tags = result.get('tags') or []
    fb.ai_score = result.get('score')
    fb.ai_report = result.get('report')
    fb.ai_analyzed_at = _dt.utcnow()
