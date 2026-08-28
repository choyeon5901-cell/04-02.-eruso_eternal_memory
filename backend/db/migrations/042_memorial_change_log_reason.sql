-- 추모관 변경이력 변경사유 (봉안당 안치실 변경 등)

ALTER TABLE memorial_room_change_logs
  ADD COLUMN change_reason TEXT NULL COMMENT '변경사유' AFTER new_description;
