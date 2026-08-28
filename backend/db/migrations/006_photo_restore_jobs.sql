-- 006_photo_restore_jobs.sql
-- AI 사진 복원 비동기 잡 큐 (Phase 2)
-- 선행: 005_photo_restore.sql
-- 실행 예:
--   docker exec -i backend-db-1 mysql -u user -ppassword eruso_eternal_memory
--   < backend/db/migrations/006_photo_restore_jobs.sql

SET NAMES utf8mb4;
SET time_zone = '+09:00';

CREATE TABLE IF NOT EXISTS photo_restore_jobs (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    public_id       VARCHAR(32)     NOT NULL COMMENT 'API용 prj_...',
    room_id         INT UNSIGNED    NOT NULL,
    photo_id        INT UNSIGNED    NULL COMMENT 'memorial_photos.id (업로드만이면 NULL)',
    user_id         INT UNSIGNED    NOT NULL,
    mode            VARCHAR(32)     NOT NULL DEFAULT 'enhance',
    face_enhance    TINYINT(1)      NOT NULL DEFAULT 1,
    scale_factor    TINYINT UNSIGNED NOT NULL DEFAULT 2,
    status          VARCHAR(20)     NOT NULL DEFAULT 'queued'
        COMMENT 'queued|running|succeeded|failed|cancelled',
    points_cost     INT UNSIGNED    NOT NULL DEFAULT 0,
    points_charged  INT UNSIGNED    NULL,
    balance_after   INT             NULL,
    original_url    VARCHAR(512)    NULL,
    restored_url    VARCHAR(512)    NULL,
    error_message   VARCHAR(1000)   NULL,
    progress_pct    TINYINT UNSIGNED NOT NULL DEFAULT 0,
    save_to_album   TINYINT(1)      NOT NULL DEFAULT 0,
    created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    started_at      DATETIME        NULL,
    finished_at     DATETIME        NULL,

    UNIQUE KEY uq_prj_public (public_id),
    INDEX idx_prj_status_created (status, created_at),
    INDEX idx_prj_photo (photo_id),
    INDEX idx_prj_user (user_id, created_at),
    INDEX idx_prj_room (room_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='AI 사진 복원 비동기 잡';
