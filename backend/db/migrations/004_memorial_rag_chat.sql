-- =============================================================
-- eruso eternal memory — Phase 1 Memorial RAG Chat Migration
-- 004_memorial_rag_chat.sql
-- 2026-07-31
-- 대상 DB: MariaDB 10.11 (Docker backend-db-1)
-- 선행: 001_pricing_and_points.sql
-- 실행 방법:
--   docker exec -i backend-db-1 mysql -u user -ppassword eruso_eternal_memory
--   < backend/db/migrations/004_memorial_rag_chat.sql
-- =============================================================

SET NAMES utf8mb4;
SET time_zone = '+09:00';

-- ----------------------------------------------------------
-- 0. plans.features_json 에 memorial_chat 플래그 반영
--    (기존 JSON에 키 추가 — 애플리케이션에서도 동기화 필요)
-- ----------------------------------------------------------
UPDATE plans
SET features_json = JSON_SET(features_json, '$.memorial_chat', false),
    updated_at = CURRENT_TIMESTAMP
WHERE code IN ('FREE', 'PRESERVE');

UPDATE plans
SET features_json = JSON_SET(features_json, '$.memorial_chat', true),
    updated_at = CURRENT_TIMESTAMP
WHERE code IN ('SHARE', 'ETERNAL');


-- ----------------------------------------------------------
-- 1. memorial_ai_settings — 추모관 AI 대화 설정
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS memorial_ai_settings (
    room_id                 INT UNSIGNED    NOT NULL PRIMARY KEY COMMENT 'memorial_rooms.id',
    chat_enabled            TINYINT(1)      NOT NULL DEFAULT 0,
    visitor_chat_enabled    TINYINT(1)      NOT NULL DEFAULT 0,
    mode                    VARCHAR(20)     NOT NULL DEFAULT 'guide' COMMENT 'guide|persona(후속)',
    consent_version         VARCHAR(20)     NULL,
    consent_accepted_at     DATETIME        NULL,
    consent_accepted_by     INT UNSIGNED    NULL COMMENT 'users.id',
    auto_index_on_write     TINYINT(1)      NOT NULL DEFAULT 1,
    source_flags_json       LONGTEXT        NOT NULL COMMENT '어떤 소스를 인덱스/검색에 쓸지',
    index_status            VARCHAR(20)     NOT NULL DEFAULT 'idle' COMMENT 'idle|queued|running|failed|ready',
    indexed_at              DATETIME        NULL,
    chunk_count             INT UNSIGNED    NOT NULL DEFAULT 0,
    evidence_threshold      DECIMAL(4,3)    NOT NULL DEFAULT 0.550,
    daily_quota_override    INT UNSIGNED    NULL COMMENT 'NULL이면 플랜 기본',
    created_at              DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CHECK (JSON_VALID(source_flags_json)),
    CHECK (mode IN ('guide', 'persona'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='추모관 AI 대화/인덱싱 설정';

-- 기본 source_flags 시드용 헬퍼는 앱에서 INSERT 시 넣음.
-- 예시:
-- {"profile":true,"guestbook":true,"messages":true,"fact_cards":true}


-- ----------------------------------------------------------
-- 2. memorial_fact_cards — 가족 확정 사실 (검색 최우선)
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS memorial_fact_cards (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    public_id       VARCHAR(32)     NOT NULL COMMENT 'API용 fc_... 또는 ULID',
    room_id         INT UNSIGNED    NOT NULL,
    label           VARCHAR(40)     NOT NULL,
    value           VARCHAR(500)    NOT NULL,
    weight          DECIMAL(4,3)    NOT NULL DEFAULT 1.000 COMMENT '검색 가산 가중',
    created_by      INT UNSIGNED    NULL,
    updated_by      INT UNSIGNED    NULL,
    is_active       TINYINT(1)      NOT NULL DEFAULT 1,
    created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at      DATETIME        NULL,

    UNIQUE KEY uq_fact_public (public_id),
    INDEX idx_fact_room_active (room_id, is_active),
    INDEX idx_fact_room_label (room_id, label)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='가족 확정 Fact Card';


-- ----------------------------------------------------------
-- 3. memorial_memory_chunks — RAG 청크 + 임베딩
--    MariaDB 10.11: native VECTOR 없음 → embedding_json 사용
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS memorial_memory_chunks (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    public_id       VARCHAR(32)     NOT NULL,
    room_id         INT UNSIGNED    NOT NULL,
    source_type     VARCHAR(30)     NOT NULL COMMENT 'profile|guestbook|message|fact_card',
    source_id       VARCHAR(64)     NOT NULL COMMENT '원본 PK 또는 logical key',
    chunk_index     INT UNSIGNED    NOT NULL DEFAULT 0,
    content         TEXT            NOT NULL,
    content_hash    CHAR(64)        NOT NULL COMMENT 'sha256 hex — 변경 감지',
    token_estimate  INT UNSIGNED    NOT NULL DEFAULT 0,
    metadata_json   LONGTEXT        NULL COMMENT '연도, 작성자명 등',
    embedding_model VARCHAR(64)     NULL,
    embedding_dim   INT UNSIGNED    NULL,
    embedding_json  LONGTEXT        NULL COMMENT 'float[] JSON. Phase1 앱단 cosine',
    boost           DECIMAL(4,3)    NOT NULL DEFAULT 0.000 COMMENT 'fact_card 등 가산',
    is_active       TINYINT(1)      NOT NULL DEFAULT 1,
    indexed_at      DATETIME        NULL,
    created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_chunk_public (public_id),
    UNIQUE KEY uq_chunk_source (room_id, source_type, source_id, chunk_index),
    INDEX idx_chunk_room_active (room_id, is_active),
    INDEX idx_chunk_source (room_id, source_type, source_id),
    CHECK (metadata_json IS NULL OR JSON_VALID(metadata_json)),
    CHECK (embedding_json IS NULL OR JSON_VALID(embedding_json))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='추모관 RAG 메모리 청크';


-- ----------------------------------------------------------
-- 4. memorial_chat_sessions
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS memorial_chat_sessions (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    public_id       VARCHAR(32)     NOT NULL,
    room_id         INT UNSIGNED    NOT NULL,
    user_id         INT UNSIGNED    NULL COMMENT '로그인 사용자. 게스트면 NULL',
    guest_id        VARCHAR(64)     NULL COMMENT '비로그인 X-Guest-Id',
    mode            VARCHAR(20)     NOT NULL DEFAULT 'guide',
    consent_version VARCHAR(20)     NULL,
    title           VARCHAR(200)    NULL,
    is_active       TINYINT(1)      NOT NULL DEFAULT 1,
    created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at      DATETIME        NULL,

    UNIQUE KEY uq_session_public (public_id),
    INDEX idx_session_room_user (room_id, user_id, is_active),
    INDEX idx_session_room_guest (room_id, guest_id, is_active),
    CHECK (mode IN ('guide', 'persona'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='추모 대화 세션';


-- ----------------------------------------------------------
-- 5. memorial_chat_messages
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS memorial_chat_messages (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    public_id       VARCHAR(32)     NOT NULL,
    session_id      BIGINT UNSIGNED NOT NULL,
    room_id         INT UNSIGNED    NOT NULL COMMENT '조회·격리 편의 디노말',
    role            VARCHAR(20)     NOT NULL COMMENT 'user|assistant|system',
    content         TEXT            NOT NULL,
    refusal         TINYINT(1)      NOT NULL DEFAULT 0,
    citations_json  LONGTEXT        NULL COMMENT '[{chunk_id,source_type,snippet,score}]',
    evidence_json   LONGTEXT        NULL COMMENT '{top_score,threshold,retrieved}',
    model_name      VARCHAR(64)     NULL,
    latency_ms      INT UNSIGNED    NULL,
    created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at      DATETIME        NULL,

    UNIQUE KEY uq_msg_public (public_id),
    INDEX idx_msg_session (session_id, created_at),
    INDEX idx_msg_room (room_id, created_at),
    CHECK (role IN ('user', 'assistant', 'system')),
    CHECK (citations_json IS NULL OR JSON_VALID(citations_json)),
    CHECK (evidence_json IS NULL OR JSON_VALID(evidence_json)),
    CONSTRAINT fk_msg_session
      FOREIGN KEY (session_id) REFERENCES memorial_chat_sessions (id)
      ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='추모 대화 메시지';


-- ----------------------------------------------------------
-- 6. memorial_ai_jobs — 인덱스/후속 잡
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS memorial_ai_jobs (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    public_id       VARCHAR(32)     NOT NULL,
    room_id         INT UNSIGNED    NOT NULL,
    job_type        VARCHAR(40)     NOT NULL COMMENT 'index_rebuild|index_upsert|embed_backfill',
    status          VARCHAR(20)     NOT NULL DEFAULT 'queued' COMMENT 'queued|running|succeeded|failed',
    request_json    LONGTEXT        NULL,
    progress_json   LONGTEXT        NULL,
    result_json     LONGTEXT        NULL,
    error_message   VARCHAR(1000)   NULL,
    created_by      INT UNSIGNED    NULL,
    created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    started_at      DATETIME        NULL,
    finished_at     DATETIME        NULL,

    UNIQUE KEY uq_job_public (public_id),
    INDEX idx_job_room_status (room_id, status),
    INDEX idx_job_status_created (status, created_at),
    CHECK (request_json IS NULL OR JSON_VALID(request_json)),
    CHECK (progress_json IS NULL OR JSON_VALID(progress_json)),
    CHECK (result_json IS NULL OR JSON_VALID(result_json))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='AI 인덱싱/임베딩 잡';


-- ----------------------------------------------------------
-- 7. memorial_chat_usage — 일일 쿼터 (Redis 없이 Phase1)
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS memorial_chat_usage (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    room_id         INT UNSIGNED    NOT NULL,
    usage_date      DATE            NOT NULL COMMENT 'Asia/Seoul 기준 날짜',
    actor_key       VARCHAR(80)     NOT NULL COMMENT 'u:{user_id} | g:{guest_id}',
    user_id         INT UNSIGNED    NULL,
    guest_id        VARCHAR(64)     NULL,
    request_count   INT UNSIGNED    NOT NULL DEFAULT 0,
    refusal_count   INT UNSIGNED    NOT NULL DEFAULT 0,
    updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_usage_room_day_actor (room_id, usage_date, actor_key),
    INDEX idx_usage_day (usage_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='추모 대화 일일 사용량';


-- ----------------------------------------------------------
-- 8. memorial_chat_audit — 최소 감사 로그 (분쟁·품질)
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS memorial_chat_audit (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    room_id         INT UNSIGNED    NOT NULL,
    session_public_id VARCHAR(32)   NULL,
    message_public_id VARCHAR(32)   NULL,
    actor_user_id   INT UNSIGNED    NULL,
    actor_guest_id  VARCHAR(64)     NULL,
    event_type      VARCHAR(40)     NOT NULL COMMENT 'chat_ok|chat_refusal|quota_block|settings_change|index_done',
    top_score       DECIMAL(6,4)    NULL,
    threshold       DECIMAL(6,4)    NULL,
    retrieved_count INT UNSIGNED    NULL,
    citation_count  INT UNSIGNED    NULL,
    meta_json       LONGTEXT        NULL,
    created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_audit_room_created (room_id, created_at),
    INDEX idx_audit_event (event_type, created_at),
    CHECK (meta_json IS NULL OR JSON_VALID(meta_json))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='추모 대화 감사 로그';


-- ----------------------------------------------------------
-- 9. (선택) 기존 룸에 settings 행 자동 생성은 앱 레이어에서
--     첫 GET/PATCH 시 upsert 권장. 대량 백필이 필요하면 아래 참고.
-- ----------------------------------------------------------
-- INSERT INTO memorial_ai_settings (room_id, source_flags_json)
-- SELECT id,
--   '{"profile":true,"guestbook":true,"messages":true,"fact_cards":true}'
-- FROM memorial_rooms
-- WHERE deleted_at IS NULL
-- ON DUPLICATE KEY UPDATE room_id = room_id;
