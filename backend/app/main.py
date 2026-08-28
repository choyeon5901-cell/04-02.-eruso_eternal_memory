import os
import logging
import time

os.environ.setdefault("TZ", "Asia/Seoul")
if hasattr(time, "tzset"):
    time.tzset()

# jwt_service / 기타 모듈이 SECRET 을 읽기 전에 .env 를 먼저 로드
try:
    from dotenv import load_dotenv
    load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"), override=False)
except Exception:
    pass

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.assistive_features import router as assistive_router
from app.api.auth import router as auth_router
from app.api.social_auth import router as social_auth_router
from app.api.memorial_room import router as memorial_room_router
from app.api.memorial_schedule import router as memorial_schedule_router
from app.api.national_cemetery import router as national_cemetery_router
from app.api.security import router as security_router
from app.api.system import router as system_router
from app.api.ai_video_asset import router as ai_video_asset_router
from app.api.guestbook import router as guestbook_router
from app.api.content_permission import router as content_permission_router
from app.api.app_stats import router as app_stats_router
from app.api.public_stats import router as public_stats_router
from app.api.app_api import router as app_api_router
from app.api.funeral_facility import router as funeral_router
from app.api.funeral_notice import router as funeral_notice_router
from app.api.deceased_media import router as deceased_media_router
from app.api.consultation   import router as consultation_router, router_my as consultation_my_router
from app.api.apk_download   import router as apk_download_router
from app.api.status_page    import router as status_router
from app.api.community      import router as community_router
from app.api.background_video import router as bg_video_router
from app.api.photo_restore import router as photo_restore_router
from app.api.v1.plans import router as plans_v1_router
from app.api.v1.subscription import router as subscription_v1_router, internal_router as subscription_internal_router
from app.api.v1.points import router as points_v1_router
from app.api.v1.usage import router as usage_v1_router
from app.api.admin_pricing import router as admin_pricing_router
from app.api.admin_crypto import router as admin_crypto_router
from app.api.admin_secondary_auth import router as admin_secondary_auth_router
from app.api.admin_jesa_sessions import router as admin_jesa_sessions_router
from app.api.admin_anniversary_notify import router as admin_anniversary_notify_router
from app.api.admin_user_assignment import router as admin_user_assignment_router
from app.api.user_notices import router as user_notices_router
from app.api.ilchon import router as ilchon_router
from app.api.family import router as family_router
from app.api.v1.memorial_ai import router as memorial_ai_v1_router

from app.logging_config import configure_logging
from app.db import Base, engine
from app.core.timezone import apply_process_timezone

apply_process_timezone()

# models 패키지 import
# app/models/__init__.py 안에 AiVideoAsset import가 되어 있으면 create_all 대상에 포함됨
import app.models


# =========================
# Logging 설정
# =========================
configure_logging()
logger = logging.getLogger("eruso.api")


# =========================
# FastAPI App
# =========================
from contextlib import asynccontextmanager


@asynccontextmanager
async def _lifespan(app: FastAPI):
    try:
        from app.workers.photo_restore_worker import start_embedded_worker
        start_embedded_worker()
        logger.info("photo_restore embedded worker started")
    except Exception:
        logger.exception("photo_restore embedded worker failed to start")
    # BGM 플레이리스트 컬럼/테이블 — 미적용 시 SELECT에서 Unknown column 방지
    try:
        from app.db import SessionLocal
        from app.services.memorial_bgm import ensure_bgm_schema
        db = SessionLocal()
        try:
            ensure_bgm_schema(db)
            logger.info("memorial BGM schema ensured")
        finally:
            db.close()
    except Exception:
        logger.exception("memorial BGM schema ensure failed (login may work; BGM needs migration 025)")
    yield
    try:
        from app.workers.photo_restore_worker import stop_embedded_worker
        stop_embedded_worker()
    except Exception:
        pass


app = FastAPI(title="ERUSO Eternal Memory API", lifespan=_lifespan)

@app.get("/api/debug/env")
def debug_env():
    import os
    return {
        "TOSS_CLIENT_KEY": os.getenv("TOSS_CLIENT_KEY", "NOT_SET"),
        "TOSS_SECRET_KEY_PREFIX": os.getenv("TOSS_SECRET_KEY", "")[:6],
    }


# ── file:// 접속 대응: Origin=null 허용 미들웨어 (개발용) ────────────
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request as _Req
from starlette.responses import Response as _Res

class NullOriginCORSMiddleware(BaseHTTPMiddleware):
    """
    file:// 프로토콜로 접속 시 브라우저가 보내는 Origin: null 헤더를 처리.
    개발 환경에서만 활성화.
    """
    async def dispatch(self, request: _Req, call_next):
        origin = request.headers.get("origin", "")
        if os.getenv("APP_ENV", "development") != "production" and origin == "null":
            if request.method == "OPTIONS":
                response = _Res(status_code=200)
            else:
                response = await call_next(request)
            response.headers["Access-Control-Allow-Origin"] = "*"
            response.headers["Access-Control-Allow-Methods"] = "*"
            response.headers["Access-Control-Allow-Headers"] = "*"
            return response
        return await call_next(request)

app.add_middleware(NullOriginCORSMiddleware)

# =========================
# CORS 설정
# =========================
_ENV = os.getenv("APP_ENV", "development")

_CORS_ORIGINS = [
    # 운영
    "https://erum2026.co.kr",
    "https://www.erum2026.co.kr",
    "https://api.erum2026.co.kr",
    "https://jesa-g.erum2026.co.kr",
    "https://jesa-p.erum2026.co.kr",
    "https://jesa-3p.erum2026.co.kr",
    "https://eruso.co.kr",
    "https://www.eruso.co.kr",
    # 로컬 개발
    "http://localhost:1200",
    "http://localhost:3201",
    "http://localhost:1500",
    "http://localhost:1600",
    "http://127.0.0.1:1200",
    "http://192.168.45.76:1200",
    "http://123.215.44.172:1200",
    "http://123.215.44.172:1500",
    "http://123.215.44.172:1600",
    "http://123.215.44.172:1700",
    # Capacitor 앱 / Android WebView
    "capacitor://localhost",
    "http://localhost",
    "ionic://localhost",
]
# file:// origin은 NullOriginCORSMiddleware에서 처리
_ALLOW_CREDENTIALS = True

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,  # allow_origins=* 일 때 credentials는 False 필수
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================
# Request Logging Middleware
# =========================
"""
@app.middleware("http")
async def request_logging_middleware(request: Request, call_next):
    start_time = time.perf_counter()
    status_code = 500

    try:
        response = await call_next(request)
        status_code = response.status_code
        return response

    except Exception:
        logger.exception(
            "request error: method=%s path=%s",
            request.method,
            request.url.path,
        )
        raise

    finally:
        elapsed_ms = (time.perf_counter() - start_time) * 1000
        logger.info(
            "request completed: method=%s path=%s status=%s duration_ms=%.2f client=%s",
            request.method,
            request.url.path,
            status_code,
            elapsed_ms,
            request.client.host if request.client else "-",
        )
"""
@app.middleware("http")
async def request_logging_middleware(request: Request, call_next):
    start_time = time.perf_counter()
    auth_header = request.headers.get("Authorization", "MISSING")
    origin = request.headers.get("Origin", "UNKNOWN")
    status_code = 500  # 기본값 설정

    try:
        response = await call_next(request)
        status_code = response.status_code
        return response
    except Exception as e:
        logger.exception(f"Request failed: {request.method} {request.url.path} | Error: {str(e)}")
        raise e
    finally:
        elapsed_ms = (time.perf_counter() - start_time) * 1000
        logger.info(
            f"REQ: {request.method} {request.url.path} | STATUS: {status_code} | "
            f"ORIGIN: {origin} | AUTH: {auth_header[:15]}... | DURATION: {elapsed_ms:.2f}ms"
        )

# =========================
# Upload Directory 설정
# =========================
APP_DIR = os.path.dirname(os.path.abspath(__file__))
BASE_DIR = os.path.dirname(APP_DIR)

UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(os.path.join(UPLOAD_DIR, "deceased-media"), exist_ok=True)
# legacy upload dir (app/api 기준 BASE_DIR 불일치로 여기에 저장된 파일 포함)
APP_UPLOAD_DIR = os.path.join(APP_DIR, "uploads")
os.makedirs(APP_UPLOAD_DIR, exist_ok=True)


# =========================
# DB Table 생성
# =========================
from app.models import consultation  # 상담 테이블
Base.metadata.create_all(bind=engine)

# users.family_seat_extra (기존 DB 호환)
try:
    from sqlalchemy import text as _sql_text
    with engine.begin() as _conn:
        row = _conn.execute(
            _sql_text(
                "SELECT COUNT(*) AS c FROM information_schema.COLUMNS "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' "
                "AND COLUMN_NAME = 'family_seat_extra'"
            )
        ).fetchone()
        if row and int(row[0] or 0) == 0:
            _conn.execute(
                _sql_text(
                    "ALTER TABLE users ADD COLUMN family_seat_extra INT NOT NULL DEFAULT 0 "
                    "COMMENT '유료 구매 가족 좌석(1인=1석)' AFTER plan_code"
                )
            )
except Exception as _e:
    import logging as _logging
    _logging.getLogger("eruso.startup").warning("family_seat_extra ensure skipped: %s", _e)

# users.memorial_room_extra (추모관 추가 구매 슬롯)
try:
    from sqlalchemy import text as _sql_text_room
    with engine.begin() as _conn:
        row = _conn.execute(
            _sql_text_room(
                "SELECT COUNT(*) AS c FROM information_schema.COLUMNS "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' "
                "AND COLUMN_NAME = 'memorial_room_extra'"
            )
        ).fetchone()
        if row and int(row[0] or 0) == 0:
            _conn.execute(
                _sql_text_room(
                    "ALTER TABLE users ADD COLUMN memorial_room_extra INT NOT NULL DEFAULT 0 "
                    "COMMENT '유료 구매 추모관 슬롯(1개=1슬롯)' AFTER family_seat_extra"
                )
            )
except Exception as _e:
    import logging as _logging
    _logging.getLogger("eruso.startup").warning("memorial_room_extra ensure skipped: %s", _e)

# user_family_members 초대 컬럼 (기존 DB 호환)
try:
    from sqlalchemy import text as _sql_text_fam
    with engine.begin() as _conn:
        for _col, _ddl in (
            ("invite_code", "VARCHAR(32) NULL"),
            ("invite_status", "VARCHAR(20) NOT NULL DEFAULT 'invited'"),
            ("otp_hash", "VARCHAR(64) NULL"),
            ("otp_expires_at", "DATETIME NULL"),
            ("claimed_at", "DATETIME NULL"),
        ):
            _exists = _conn.execute(
                _sql_text_fam(
                    "SELECT COUNT(*) AS c FROM information_schema.COLUMNS "
                    "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_family_members' "
                    f"AND COLUMN_NAME = '{_col}'"
                )
            ).fetchone()
            if _exists and int(_exists[0] or 0) == 0:
                _conn.execute(
                    _sql_text_fam(
                        f"ALTER TABLE user_family_members ADD COLUMN {_col} {_ddl}"
                    )
                )
        _idx = _conn.execute(
            _sql_text_fam(
                "SELECT COUNT(*) AS c FROM information_schema.STATISTICS "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_family_members' "
                "AND INDEX_NAME = 'uq_ufm_invite_code'"
            )
        ).fetchone()
        if _idx and int(_idx[0] or 0) == 0:
            _conn.execute(
                _sql_text_fam(
                    "CREATE UNIQUE INDEX uq_ufm_invite_code ON user_family_members (invite_code)"
                )
            )
except Exception as _e:
    _logging.getLogger("eruso.startup").warning("family invite columns ensure skipped: %s", _e)

# 봉안당 안치실 마스터 + 변경이력 FK (043)
try:
    from sqlalchemy import text as _sql_slot
    with engine.begin() as _conn:
        _col = _conn.execute(
            _sql_slot(
                "SELECT COUNT(*) AS c FROM information_schema.COLUMNS "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'memorial_room_change_logs' "
                "AND COLUMN_NAME = 'columbarium_slot_id'"
            )
        ).fetchone()
        if _col and int(_col[0] or 0) == 0:
            _conn.execute(
                _sql_slot(
                    "ALTER TABLE memorial_room_change_logs "
                    "ADD COLUMN columbarium_slot_id INT NULL COMMENT '봉안당 안치실 번호' "
                    "AFTER memorial_room_id"
                )
            )
        _idx = _conn.execute(
            _sql_slot(
                "SELECT COUNT(*) AS c FROM information_schema.STATISTICS "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'memorial_room_change_logs' "
                "AND INDEX_NAME = 'idx_mrc_columbarium_slot'"
            )
        ).fetchone()
        if _idx and int(_idx[0] or 0) == 0:
            _conn.execute(
                _sql_slot(
                    "ALTER TABLE memorial_room_change_logs "
                    "ADD INDEX idx_mrc_columbarium_slot (columbarium_slot_id)"
                )
            )
        _fk = _conn.execute(
            _sql_slot(
                "SELECT COUNT(*) AS c FROM information_schema.TABLE_CONSTRAINTS "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'memorial_room_change_logs' "
                "AND CONSTRAINT_NAME = 'fk_mrc_columbarium_slot'"
            )
        ).fetchone()
        if _fk and int(_fk[0] or 0) == 0:
            _conn.execute(
                _sql_slot(
                    "ALTER TABLE memorial_room_change_logs "
                    "ADD CONSTRAINT fk_mrc_columbarium_slot "
                    "FOREIGN KEY (columbarium_slot_id) REFERENCES columbarium_slots (id)"
                )
            )
        _cnt = _conn.execute(_sql_slot("SELECT COUNT(*) FROM columbarium_slots")).fetchone()
        if _cnt and int(_cnt[0] or 0) == 0:
            _conn.execute(
                _sql_slot(
                    "INSERT IGNORE INTO columbarium_slots "
                    "(facility_name, facility_key, zone, floor, slot_row, slot_col, cell_code) "
                    "SELECT '세종봉안당', 'sejong-columbarium', z.zone, f.floor, r.r, c.c, "
                    "CONCAT(z.zone, f.floor, '-', LPAD(r.r, 2, '0'), LPAD(c.c, 2, '0')) "
                    "FROM (SELECT 'A' AS zone UNION ALL SELECT 'B' UNION ALL SELECT 'C') z "
                    "CROSS JOIN (SELECT '1' AS floor UNION ALL SELECT '2' UNION ALL SELECT '3') f "
                    "CROSS JOIN (SELECT 1 AS r UNION ALL SELECT 2 UNION ALL SELECT 3 "
                    "UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6) r "
                    "CROSS JOIN (SELECT 1 AS c UNION ALL SELECT 2 UNION ALL SELECT 3 "
                    "UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 "
                    "UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10) c"
                )
            )
except Exception as _e:
    import logging as _logging_slot
    _logging_slot.getLogger("eruso.startup").warning("columbarium_slots ensure skipped: %s", _e)

try:
    from sqlalchemy import text as _sql_slot_log
    with engine.begin() as _conn:
        _tbl = _conn.execute(
            _sql_slot_log(
                "SELECT COUNT(*) AS c FROM information_schema.TABLES "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'columbarium_slot_logs'"
            )
        ).fetchone()
        if _tbl and int(_tbl[0] or 0) == 0:
            _conn.execute(
                _sql_slot_log(
                    "CREATE TABLE columbarium_slot_logs ("
                    "id INT NOT NULL AUTO_INCREMENT,"
                    "columbarium_slot_id INT NOT NULL,"
                    "memorial_room_id INT NULL,"
                    "actor_user_id INT NOT NULL,"
                    "action VARCHAR(20) NOT NULL,"
                    "kind_code VARCHAR(20) NOT NULL,"
                    "previous_room_id INT NULL,"
                    "new_room_id INT NULL,"
                    "previous_label VARCHAR(200) NULL,"
                    "new_label VARCHAR(200) NULL,"
                    "change_reason TEXT NULL,"
                    "changed_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,"
                    "PRIMARY KEY (id),"
                    "KEY idx_csl_slot (columbarium_slot_id, id),"
                    "CONSTRAINT fk_csl_slot FOREIGN KEY (columbarium_slot_id) "
                    "REFERENCES columbarium_slots (id)"
                    ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
                )
            )
except Exception as _e:
    import logging as _logging_slot_log
    _logging_slot_log.getLogger("eruso.startup").warning("columbarium_slot_logs ensure skipped: %s", _e)

try:
    from sqlalchemy import text as _sql_cf_board
    with engine.begin() as _conn:
        row = _conn.execute(
            _sql_cf_board(
                "SELECT COUNT(*) AS c FROM information_schema.COLUMNS "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'community_feedback' "
                "AND COLUMN_NAME = 'board'"
            )
        ).fetchone()
        if row and int(row[0] or 0) == 0:
            _conn.execute(
                _sql_cf_board(
                    "ALTER TABLE community_feedback "
                    "ADD COLUMN board VARCHAR(20) NOT NULL DEFAULT 'homepage' "
                    "COMMENT 'user=추모서비스사용자, homepage=홈페이지 접수'"
                )
            )
            _conn.execute(
                _sql_cf_board(
                    "CREATE INDEX idx_community_feedback_board ON community_feedback (board)"
                )
            )
except Exception as _e:
    import logging as _logging_cf_board
    _logging_cf_board.getLogger("eruso.startup").warning("community_feedback.board ensure skipped: %s", _e)

try:
    from sqlalchemy import text as _sql_cf_flow
    with engine.begin() as _conn:
        row = _conn.execute(
            _sql_cf_flow(
                "SELECT DATA_TYPE, COLUMN_TYPE FROM information_schema.COLUMNS "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'community_feedback' "
                "AND COLUMN_NAME = 'status'"
            )
        ).fetchone()
        if row and str(row[0] or "").lower() == "enum":
            _conn.execute(
                _sql_cf_flow(
                    "ALTER TABLE community_feedback "
                    "MODIFY COLUMN status VARCHAR(20) NOT NULL DEFAULT 'pending' "
                    "COMMENT 'pending=신청, reviewing=검토중, accepted=접수, approved=승인, applied=완료, rejected=반려'"
                )
            )
        row2 = _conn.execute(
            _sql_cf_flow(
                "SELECT COUNT(*) AS c FROM information_schema.COLUMNS "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'community_feedback' "
                "AND COLUMN_NAME = 'expected_at'"
            )
        ).fetchone()
        if row2 and int(row2[0] or 0) == 0:
            _conn.execute(
                _sql_cf_flow(
                    "ALTER TABLE community_feedback "
                    "ADD COLUMN expected_at DATE NULL COMMENT '승인 시 적용 예상일'"
                )
            )
except Exception as _e:
    import logging as _logging_cf_flow
    _logging_cf_flow.getLogger("eruso.startup").warning("community_feedback status flow ensure skipped: %s", _e)

try:
    from sqlalchemy import text as _sql_cf_pw
    with engine.begin() as _conn:
        row = _conn.execute(
            _sql_cf_pw(
                "SELECT COUNT(*) AS c FROM information_schema.COLUMNS "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'community_feedback' "
                "AND COLUMN_NAME = 'guest_password'"
            )
        ).fetchone()
        if row and int(row[0] or 0) == 0:
            _conn.execute(
                _sql_cf_pw(
                    "ALTER TABLE community_feedback "
                    "ADD COLUMN guest_password VARCHAR(255) NULL "
                    "COMMENT '글 수정용 비밀번호 해시(선택)'"
                )
            )
except Exception as _e:
    import logging as _logging_cf_pw
    _logging_cf_pw.getLogger("eruso.startup").warning("community_feedback.guest_password ensure skipped: %s", _e)

try:
    from sqlalchemy import text as _sql_cf_idx
    with engine.begin() as _conn:
        for _idx_name, _idx_sql in (
            (
                "idx_community_feedback_public_list",
                "CREATE INDEX idx_community_feedback_public_list "
                "ON community_feedback (board, is_public, id)",
            ),
            (
                "idx_community_feedback_public_cat",
                "CREATE INDEX idx_community_feedback_public_cat "
                "ON community_feedback (board, is_public, category, id)",
            ),
        ):
            _row = _conn.execute(
                _sql_cf_idx(
                    "SELECT COUNT(*) AS c FROM information_schema.STATISTICS "
                    "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'community_feedback' "
                    f"AND INDEX_NAME = '{_idx_name}'"
                )
            ).fetchone()
            if _row and int(_row[0] or 0) == 0:
                _conn.execute(_sql_cf_idx(_idx_sql))
except Exception as _e:
    import logging as _logging_cf_idx
    _logging_cf_idx.getLogger("eruso.startup").warning("community_feedback list index ensure skipped: %s", _e)


# =========================
# Static Files
# =========================
# 고인 미디어 NAS 등: 하위 경로를 먼저 마운트해야 /uploads 에 가려지지 않음
_deceased_root = (os.getenv("DECEASED_MEDIA_ROOT") or "").strip()
_default_deceased = os.path.join(UPLOAD_DIR, "deceased-media")
if _deceased_root and os.path.abspath(_deceased_root) != os.path.abspath(_default_deceased):
    os.makedirs(_deceased_root, exist_ok=True)
    app.mount(
        "/uploads/deceased-media",
        StaticFiles(directory=_deceased_root),
        name="deceased_media_uploads",
    )
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")
# app/uploads 폴더도 /app-uploads 로 서빙 (레거시 경로 호환)
app.mount("/app-uploads", StaticFiles(directory=APP_UPLOAD_DIR), name="app_uploads")


# =========================
# Router 등록
# =========================
app.include_router(auth_router)
app.include_router(social_auth_router)
app.include_router(memorial_room_router)
app.include_router(memorial_schedule_router)
app.include_router(assistive_router)
app.include_router(security_router)
app.include_router(system_router)
app.include_router(national_cemetery_router)
app.include_router(ai_video_asset_router)
app.include_router(guestbook_router)
app.include_router(funeral_router, prefix="/api")
app.include_router(funeral_notice_router)
app.include_router(deceased_media_router)
app.include_router(consultation_router)
app.include_router(consultation_my_router)
app.include_router(apk_download_router)
app.include_router(content_permission_router)
app.include_router(app_stats_router)
app.include_router(public_stats_router)
app.include_router(admin_user_assignment_router)
app.include_router(app_api_router)
app.include_router(community_router)
app.include_router(bg_video_router)
app.include_router(status_router)
app.include_router(photo_restore_router)  # Replicate AI 사진 복원

# v1 — 요금제 & 구독 API (Phase 2)
app.include_router(plans_v1_router)
app.include_router(subscription_v1_router)
app.include_router(subscription_internal_router)
# v1 — 포인트 지갑 API (Phase 3)
app.include_router(points_v1_router)

# v1 - Phase 6 usage gate
app.include_router(usage_v1_router)

# Phase 1 Memorial RAG Chat (settings/facts/index/chat skeleton)
app.include_router(memorial_ai_v1_router)

# Phase 7 - 관리자 요금제·포인트·정산
app.include_router(admin_pricing_router)
# 제사방 현황 모니터링
app.include_router(admin_jesa_sessions_router)
logger.info(
    "admin_jesa_sessions routes: %s",
    [getattr(r, "path", None) for r in admin_jesa_sessions_router.routes],
)
# 기일·생신·명절 알림 발송
app.include_router(admin_anniversary_notify_router)
app.include_router(user_notices_router)
app.include_router(ilchon_router)
app.include_router(family_router)
# 관리자 AES 복호화 모듈
app.include_router(admin_crypto_router)
# 시스템 관리 2차 암호
app.include_router(admin_secondary_auth_router)

# Toss Payments 웹훅 (별도 prefix 없이 /api/v1/webhooks/toss)
from fastapi import APIRouter as _APIRouter
_webhook_router = _APIRouter(prefix="/api/v1/webhooks", tags=["webhooks"])
from app.api.v1.subscription import toss_webhook
_webhook_router.add_api_route("/toss", toss_webhook, methods=["POST"], include_in_schema=False)
app.include_router(_webhook_router)


# =========================
# Health Check
# =========================
@app.get("/")
def root():
    logger.info("root endpoint checked")
    return {"message": "Eternal Memory API Running"}


@app.get("/api")
def api_root():
    return {
        "message": "Eternal Memory API",
        "health": "/api/ai/v1/health",
        "docs": "/docs",
    }


@app.get("/test")
def test():
    return {"msg": "connected"}
