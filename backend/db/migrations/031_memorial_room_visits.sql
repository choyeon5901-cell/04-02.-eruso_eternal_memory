-- 031_memorial_room_visits.sql
-- 외부(공개 추모관) 접속 방문 기록 — 방·방문자·일자 단위 중복 방지
CREATE TABLE IF NOT EXISTS memorial_room_visits (
  id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  room_id     INT          NOT NULL,
  visitor_key VARCHAR(64)  NOT NULL,
  visit_date  DATE         NOT NULL,
  ip_hash     VARCHAR(64)  NULL,
  user_agent  VARCHAR(255) NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_room_visitor_day (room_id, visitor_key, visit_date),
  KEY idx_mrv_room_id (room_id),
  KEY idx_mrv_visit_date (visit_date)
);
