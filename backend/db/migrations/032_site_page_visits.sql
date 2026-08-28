-- 032_site_page_visits.sql
-- URL(페이지)별 외부 접속 기록 — 홈페이지 / 사용자 페이지 / 공개 추모관
-- 접속마다 1행 INSERT (UNIQUE 없음)
CREATE TABLE IF NOT EXISTS site_page_visits (
  id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  path        VARCHAR(500) NOT NULL,
  page_kind   VARCHAR(32)  NOT NULL DEFAULT 'user',
  -- homepage | user | memorial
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
);

-- 기존 UNIQUE 가 있으면 제거 (재배포 호환)
-- ALTER TABLE site_page_visits DROP INDEX uq_path_visitor_day;
