-- 봉안당 안치실 마스터 + 추모관 변경이력 FK
-- columbarium_slots.id = 안치실 번호 (이후 안치실 단위 이력조회)

CREATE TABLE IF NOT EXISTS columbarium_slots (
  id INT NOT NULL AUTO_INCREMENT COMMENT '안치실 번호',
  facility_name VARCHAR(100) NOT NULL COMMENT '봉안당명',
  facility_key VARCHAR(64) NULL COMMENT '시설 키',
  zone VARCHAR(8) NOT NULL COMMENT '동',
  floor VARCHAR(8) NOT NULL COMMENT '층',
  slot_row INT NOT NULL COMMENT '행',
  slot_col INT NOT NULL COMMENT '열',
  cell_code VARCHAR(24) NOT NULL COMMENT '칸코드 (예: A1-0103)',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_columbarium_slot (facility_name, zone, floor, slot_row, slot_col),
  KEY idx_columbarium_slot_cell (facility_name, cell_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='봉안당 안치실';

INSERT IGNORE INTO columbarium_slots
  (facility_name, facility_key, zone, floor, slot_row, slot_col, cell_code)
SELECT
  '세종봉안당',
  'sejong-columbarium',
  z.zone,
  f.floor,
  r.r,
  c.c,
  CONCAT(z.zone, f.floor, '-', LPAD(r.r, 2, '0'), LPAD(c.c, 2, '0'))
FROM
  (SELECT 'A' AS zone UNION ALL SELECT 'B' UNION ALL SELECT 'C') z
CROSS JOIN
  (SELECT '1' AS floor UNION ALL SELECT '2' UNION ALL SELECT '3') f
CROSS JOIN
  (SELECT 1 AS r UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6) r
CROSS JOIN
  (SELECT 1 AS c UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5
   UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10) c;

ALTER TABLE memorial_room_change_logs
  ADD COLUMN columbarium_slot_id INT NULL COMMENT '봉안당 안치실 번호' AFTER memorial_room_id;

ALTER TABLE memorial_room_change_logs
  ADD INDEX idx_mrc_columbarium_slot (columbarium_slot_id);

ALTER TABLE memorial_room_change_logs
  ADD CONSTRAINT fk_mrc_columbarium_slot
    FOREIGN KEY (columbarium_slot_id) REFERENCES columbarium_slots (id);
