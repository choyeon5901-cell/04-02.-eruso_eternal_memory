"""
공개 홈페이지용 추모 통계 + URL 접속 기록 (인증 불필요)
GET  /api/public/homepage-stats
POST /api/public/page-visit
"""
from datetime import date, datetime, timedelta
from urllib.parse import urlparse
import hashlib
import re

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db

router = APIRouter(prefix="/api/public", tags=["public-stats"])

_ALLOWED_KINDS = frozenset({"homepage", "user", "memorial"})
_ALLOWED_CHANNELS = frozenset({"pc", "mobile", "app"})
_PATH_RE = re.compile(r"^/[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]*$")
_SEARCH_HOSTS = (
    "google.", "naver.", "daum.", "bing.", "yahoo.", "duckduckgo.", "baidu.", "yandex.",
)
_SHARE_HOSTS = (
    "kakao.", "kakaocdn.", "facebook.", "fb.com", "instagram.", "twitter.",
    "t.co", "x.com", "line.me", "band.us", "threads.",
)
_INTERNAL_HOSTS = (
    "erum2026.co.kr", "eruso.kr", "localhost", "127.0.0.1",
)

# channel 컬럼이 없거나 비어 있을 때 UA로 기기 추정
CHANNEL_SQL = """
CASE
  WHEN LOWER(TRIM(COALESCE(channel, ''))) IN ('pc', 'mobile', 'app')
    THEN LOWER(TRIM(channel))
  WHEN user_agent LIKE '%ErusoApp%' THEN 'app'
  WHEN user_agent LIKE '%Mobile%'
    OR user_agent LIKE '%Android%'
    OR user_agent LIKE '%iPhone%'
    OR user_agent LIKE '%iPad%'
    OR user_agent LIKE '%iPod%'
    THEN 'mobile'
  ELSE 'pc'
END
"""


def classify_referrer(raw: str | None) -> dict:
    """유입 경로: 직접 / 내부 / 검색 / 공유 / 로컬 / 기타."""
    s = (raw or "").strip()
    if not s:
        return {"source": "direct", "label": "직접", "host": "", "path": ""}
    if s.lower().startswith("file:"):
        return {"source": "local", "label": "로컬", "host": "file", "path": ""}
    try:
        parsed = urlparse(s if "://" in s else f"https://{s}")
        host = (parsed.hostname or "").lower()
        path = (parsed.path or "")[:200]
    except Exception:
        return {"source": "other", "label": "기타", "host": s[:80], "path": ""}
    host_bare = host[4:] if host.startswith("www.") else host
    if host_bare in _INTERNAL_HOSTS or any(
        host_bare.endswith(h) for h in _INTERNAL_HOSTS if "." in h
    ):
        return {"source": "internal", "label": "내부", "host": host_bare, "path": path}
    if any(tok.rstrip(".") in host_bare for tok in _SEARCH_HOSTS):
        return {"source": "search", "label": "검색", "host": host_bare, "path": ""}
    if any(tok.rstrip(".") in host_bare for tok in _SHARE_HOSTS):
        return {"source": "share", "label": "공유", "host": host_bare, "path": ""}
    if host_bare:
        return {"source": "other", "label": "기타", "host": host_bare, "path": path}
    return {"source": "other", "label": "기타", "host": s[:80], "path": ""}


def resolve_channel(ua: str | None, hint: str | None = None) -> str:
    h = (hint or "").strip().lower()
    if h in _ALLOWED_CHANNELS:
        return h
    u = (ua or "").lower()
    if "erusoapp" in u:
        return "app"
    if any(x in u for x in ("mobile", "android", "iphone", "ipad", "ipod")):
        return "mobile"
    return "pc"


def normalize_referrer(raw: str | None) -> str | None:
    s = (raw or "").strip()[:500]
    if not s:
        return None
    low = s.lower()
    if low.startswith("javascript:") or low.startswith("data:"):
        return None
    return s


def revisit_rate(visits: int, unique_visitors: int) -> float | None:
    if unique_visitors <= 0:
        return None
    return round(visits / unique_visitors, 2)


def _scalar(db: Session, sql: str, default: int = 0, params: dict | None = None) -> int:
    try:
        row = db.execute(text(sql), params or {}).first()
        if not row:
            return default
        return int(row[0] or 0)
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
        return default


def _ensure_page_visits_table(db: Session) -> None:
    try:
        db.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS site_page_visits (
                  id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
                  path        VARCHAR(500) NOT NULL,
                  page_kind   VARCHAR(32)  NOT NULL DEFAULT 'user',
                  room_id     INT          NULL,
                  visitor_key VARCHAR(64)  NOT NULL,
                  visit_date  DATE         NOT NULL,
                  ip_hash     VARCHAR(64)  NULL,
                  user_agent  VARCHAR(255) NULL,
                  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  KEY idx_spv_kind_date (page_kind, visit_date),
                  KEY idx_spv_path (path(191)),
                  KEY idx_spv_room (room_id),
                  KEY idx_spv_visitor_day (visitor_key, visit_date)
                )
                """
            )
        )
        db.commit()
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
    # 기존 UNIQUE(방문자·URL·일자) 제거 — 접속마다 카운트
    try:
        db.execute(text("ALTER TABLE site_page_visits DROP INDEX uq_path_visitor_day"))
        db.commit()
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
    for col_sql in (
        "ALTER TABLE site_page_visits ADD COLUMN referrer VARCHAR(500) NULL",
        "ALTER TABLE site_page_visits ADD COLUMN channel VARCHAR(16) NULL",
    ):
        try:
            db.execute(text(col_sql))
            db.commit()
        except Exception:
            try:
                db.rollback()
            except Exception:
                pass


def _normalize_path(raw: str) -> str:
    path = (raw or "").strip() or "/"
    if not path.startswith("/"):
        path = "/" + path
    # query/hash 제거, 길이 제한
    path = path.split("?", 1)[0].split("#", 1)[0]
    path = path[:500]
    if path != "/" and path.endswith("/"):
        path = path.rstrip("/") or "/"
    return path


@router.get("/homepage-stats")
def homepage_stats(db: Session = Depends(get_db)):
    """
    홈페이지 히어로 통계.
    visits = 홈페이지 + 사용자 페이지(+공개 추모관) URL 접속 기록 합계
    """
    _ensure_page_visits_table(db)

    candle = _scalar(
        db,
        "SELECT COALESCE(SUM(tribute_candle_count), 0) FROM memorial_rooms "
        "WHERE deleted_at IS NULL AND (is_active IS NULL OR is_active = 1)",
    )
    incense = _scalar(
        db,
        "SELECT COALESCE(SUM(tribute_incense_count), 0) FROM memorial_rooms "
        "WHERE deleted_at IS NULL AND (is_active IS NULL OR is_active = 1)",
    )
    flower = _scalar(
        db,
        "SELECT COALESCE(SUM(tribute_flower_count), 0) FROM memorial_rooms "
        "WHERE deleted_at IS NULL AND (is_active IS NULL OR is_active = 1)",
    )
    messages = _scalar(
        db,
        "SELECT COUNT(*) FROM guestbook_messages WHERE deleted_at IS NULL",
    )
    visits = _scalar(
        db,
        "SELECT COUNT(*) FROM site_page_visits "
        "WHERE page_kind IN ('homepage', 'user', 'memorial')",
    )
    homepage_visits = _scalar(
        db,
        "SELECT COUNT(*) FROM site_page_visits WHERE page_kind = 'homepage'",
    )
    user_visits = _scalar(
        db,
        "SELECT COUNT(*) FROM site_page_visits WHERE page_kind IN ('user', 'memorial')",
    )

    offering = candle + incense + flower
    return {
        "candle": candle,
        "incense": incense,
        "flower": flower,
        "offering": offering,
        "messages": messages,
        "visits": visits,
        "homepage_visits": homepage_visits,
        "user_visits": user_visits,
        "labels": {
            "candle": "촛불켜기",
            "incense": "향 올리기",
            "flower": "꽃 바치기",
            "offering": "헌화",
            "messages": "추모글",
            "visits": "방문기록",
        },
    }


class PageVisitRequest(BaseModel):
    path: str = Field(..., min_length=1, max_length=500)
    page_kind: str = Field("user", max_length=32)
    visitor_key: str = Field(..., min_length=8, max_length=64)
    room_id: int | None = None
    referrer: str | None = Field(None, max_length=500)
    channel: str | None = Field(None, max_length=16)


@router.post("/page-visit")
def record_page_visit(
    body: PageVisitRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """
    URL 접속 기록.
    - 동일 접속자(visitor_key) + 동일 URL 은 1시간 이내 재접속 시 미집계
    - 1시간 경과 후 재접속하면 다시 카운트
    - homepage / user / memorial
    """
    _ensure_page_visits_table(db)

    kind = (body.page_kind or "user").strip().lower()
    if kind not in _ALLOWED_KINDS:
        return {"ok": False, "counted": False, "detail": "invalid page_kind"}

    path = _normalize_path(body.path)
    if not _PATH_RE.match(path):
        return {"ok": False, "counted": False, "detail": "invalid path"}

    low = path.lower()
    if low.startswith("/admin") or low.startswith("/api/") or low.startswith("/consultations"):
        return {"ok": False, "counted": False, "detail": "admin path excluded"}

    visitor_key = (body.visitor_key or "").strip()[:64]
    if len(visitor_key) < 8:
        return {"ok": False, "counted": False, "detail": "invalid visitor_key"}

    room_id = body.room_id
    if kind == "memorial" and room_id is None:
        m = re.match(r"^/memorial/(\d+)(?:/view)?$", path)
        if m:
            room_id = int(m.group(1))

    client_ip = (
        (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
        or (request.client.host if request.client else "")
        or ""
    )
    ip_hash = hashlib.sha256(client_ip.encode("utf-8")).hexdigest()[:64] if client_ip else None
    ua = (request.headers.get("user-agent") or "")[:255] or None
    referrer = normalize_referrer(body.referrer)
    channel = resolve_channel(ua, body.channel)
    now = datetime.utcnow()
    today = now.date()
    window_start = now - timedelta(hours=1)

    try:
        # 동일 접속자 + 동일 URL 이 1시간 이내 이미 있으면 스킵
        recent = db.execute(
            text(
                """
                SELECT id FROM site_page_visits
                WHERE visitor_key = :visitor_key
                  AND path = :path
                  AND created_at >= :window_start
                ORDER BY id DESC
                LIMIT 1
                """
            ),
            {
                "visitor_key": visitor_key,
                "path": path,
                "window_start": window_start,
            },
        ).first()
        if recent:
            return {
                "ok": True,
                "counted": False,
                "deduped": True,
                "window_hours": 1,
                "path": path,
                "page_kind": kind,
                "visit_date": str(today),
            }

        insert_params = {
            "path": path,
            "page_kind": kind,
            "room_id": room_id,
            "visitor_key": visitor_key,
            "visit_date": today,
            "ip_hash": ip_hash,
            "user_agent": ua,
            "referrer": referrer,
            "channel": channel,
            "created_at": now,
        }
        try:
            db.execute(
                text(
                    """
                    INSERT INTO site_page_visits
                      (path, page_kind, room_id, visitor_key, visit_date, ip_hash,
                       user_agent, referrer, channel, created_at)
                    VALUES
                      (:path, :page_kind, :room_id, :visitor_key, :visit_date, :ip_hash,
                       :user_agent, :referrer, :channel, :created_at)
                    """
                ),
                insert_params,
            )
        except Exception:
            db.rollback()
            db.execute(
                text(
                    """
                    INSERT INTO site_page_visits
                      (path, page_kind, room_id, visitor_key, visit_date, ip_hash, user_agent, created_at)
                    VALUES
                      (:path, :page_kind, :room_id, :visitor_key, :visit_date, :ip_hash, :user_agent, :created_at)
                    """
                ),
                insert_params,
            )
        if room_id and kind == "memorial":
            try:
                db.execute(
                    text(
                        "UPDATE memorial_rooms "
                        "SET visit_count = COALESCE(visit_count, 0) + 1 "
                        "WHERE id = :rid"
                    ),
                    {"rid": int(room_id)},
                )
            except Exception:
                pass
        db.commit()
        return {
            "ok": True,
            "counted": True,
            "path": path,
            "page_kind": kind,
            "visit_date": str(today),
            "window_hours": 1,
        }
    except Exception as exc:
        try:
            db.rollback()
        except Exception:
            pass
        return {"ok": False, "counted": False, "detail": str(exc)[:200]}


# 하위 호환: 공개 추모관 방문 → page-visit(memorial)로 위임
class VisitRequest(BaseModel):
    visitor_key: str = Field(..., min_length=8, max_length=64)


@router.post("/memorial-rooms/{room_id}/visit")
def record_external_visit(
    room_id: int,
    body: VisitRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    return record_page_visit(
        PageVisitRequest(
            path=f"/memorial/{room_id}/view",
            page_kind="memorial",
            visitor_key=body.visitor_key,
            room_id=room_id,
        ),
        request,
        db,
    )
