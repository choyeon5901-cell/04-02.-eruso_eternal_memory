-- 봉안당 안치실 기준 이력대장 (추모관 변경이력과 분리)

CREATE TABLE IF NOT EXISTS columbarium_slot_logs (
  id INT NOT NULL AUTO_INCREMENT,
  columbarium_slot_id INT NOT NULL COMMENT '안치실 번호',
  memorial_room_id INT NULL COMMENT '관련 추모관',
  actor_user_id INT NOT NULL,
  action VARCHAR(20) NOT NULL COMMENT 'occupy|vacate',
  kind_code VARCHAR(20) NOT NULL COMMENT '안치|동이전출발|동이전도착|타이전|폐기|해제',
  previous_room_id INT NULL,
  new_room_id INT NULL,
  previous_label VARCHAR(200) NULL COMMENT '변경 전 추모관명 또는 빈칸',
  new_label VARCHAR(200) NULL COMMENT '변경 후 추모관명 또는 빈칸',
  change_reason TEXT NULL,
  changed_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_csl_slot (columbarium_slot_id, id),
  KEY idx_csl_room (memorial_room_id),
  KEY idx_csl_changed (changed_at),
  CONSTRAINT fk_csl_slot FOREIGN KEY (columbarium_slot_id) REFERENCES columbarium_slots (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='봉안당 안치실 이력';
