-- =============================================================
-- eruso eternal memory — 사용량 게이트 DB 마이그레이션
-- backend/db/migrations/002_usage_counters.sql
-- 2026-07-04
--
-- 목적:
--   usage_counters 테이블 생성 또는 보완
--   기존 memorial_rooms 행에 대한 초기 usage_counters 행 삽입
--
-- 실행:
--   docker exec backend-db-1 mysql -u user -ppassword eruso_eternal_memory < 002_usage_counters.sql
-- =============================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ----------------------------------------------------------
-- 1. usage_counters 테이블 생성 (없을 때만)
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS `usage_counters` (
    `memorial_id`            INT          NOT NULL COMMENT 'memorial_rooms.id (1:1)',
    `photo_used`             INT          NOT NULL DEFAULT 0,
    `photo_free_limit`       INT          NOT NULL DEFAULT 1  COMMENT '요금제 기본 한도 (캐시)',
    `photo_point_extra`      INT          NOT NULL DEFAULT 0  COMMENT '포인트로 추가한 슬롯',
    `guestbook_used`         INT          NOT NULL DEFAULT 0,
    `guestbook_free_limit`   INT          NOT NULL DEFAULT 5  COMMENT '요금제 기본 한도 (캐시)',
    `guestbook_point_extra`  INT          NOT NULL DEFAULT 0  COMMENT '포인트로 추가한 슬롯',
    `video_used`             INT          NOT NULL DEFAULT 0,
    `video_free_limit`       INT          NOT NULL DEFAULT 1,
    `updated_at`             DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
                                          ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`memorial_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='추모관별 사용량 카운터 (InnoDB row-lock 동시성 제어)';

-- ----------------------------------------------------------
-- 2. 기존 활성 추모관에 대해 usage_counters 행 초기 삽입
--    (이미 존재하는 행은 INSERT IGNORE로 건너뜀)
-- ----------------------------------------------------------
INSERT IGNORE INTO `usage_counters` (memorial_id)
SELECT id FROM memorial_rooms WHERE is_active = 1;

-- ----------------------------------------------------------
-- 3. usage_counters 행의 photo_used를 실제 사진 수로 동기화
--    (memorial_photos 테이블이 존재하는 경우에만)
--    주의: 테이블 없으면 ERROR 발생 → 없는 경우 아래 블록 주석 처리
-- ----------------------------------------------------------
UPDATE usage_counters uc
INNER JOIN (
    SELECT room_id, COUNT(*) AS cnt
    FROM memorial_photos
    GROUP BY room_id
) mp ON mp.room_id = uc.memorial_id
SET uc.photo_used = mp.cnt;

-- ----------------------------------------------------------
-- 4. usage_counters 행의 guestbook_used를 실제 방명록 수로 동기화
--    (guestbook_messages 테이블이 존재하는 경우에만)
-- ----------------------------------------------------------
UPDATE usage_counters uc
INNER JOIN (
    SELECT room_id, COUNT(*) AS cnt
    FROM guestbook_messages
    WHERE deleted_at IS NULL
    GROUP BY room_id
) gm ON gm.room_id = uc.memorial_id
SET uc.guestbook_used = gm.cnt;

-- ----------------------------------------------------------
-- 5. photo_free_limit을 현재 PLANS 정책(FREE=1)으로 초기화
--    (구독 테이블이 없는 추모관은 FREE 기본값 유지)
-- ----------------------------------------------------------
-- FREE 기본값(1)은 테이블 생성 시 DEFAULT로 적용됨
-- 유료 구독 사용자의 free_limit 업데이트는 check_and_consume() 첫 호출 시 동적 갱신

-- ----------------------------------------------------------
-- 확인
-- ----------------------------------------------------------
SELECT
    uc.memorial_id,
    mr.title,
    uc.photo_used,
    uc.photo_free_limit,
    uc.photo_point_extra,
    uc.guestbook_used,
    uc.guestbook_free_limit,
    uc.guestbook_point_extra
FROM usage_counters uc
INNER JOIN memorial_rooms mr ON mr.id = uc.memorial_id
ORDER BY uc.memorial_id
LIMIT 20;
