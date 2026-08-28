-- 헌화(촛불·향·꽃) 1회 이벤트 — 기간별 대시보드 집계용
CREATE TABLE IF NOT EXISTS memorial_tribute_events (
  id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  room_id     INT          NOT NULL,
  kind        VARCHAR(16)  NOT NULL COMMENT 'candle | incense | flower',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_mte_created (created_at),
  KEY idx_mte_room (room_id),
  KEY idx_mte_kind_created (kind, created_at)
);
