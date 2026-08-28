-- 봉안당 배치도 칸 좌표 (행·열) — 관리자 등록·관리용
-- 동·층 + row/col 로 칸을 고정 배치 (랜덤 보조 배치와 구분)

ALTER TABLE memorial_rooms
  ADD COLUMN columbarium_row INT NULL COMMENT '봉안당 행(1~N)' AFTER columbarium_floor,
  ADD COLUMN columbarium_col INT NULL COMMENT '봉안당 열(1~N)' AFTER columbarium_row;

CREATE INDEX idx_memorial_columbarium_slot
  ON memorial_rooms (columbarium_name, columbarium_zone, columbarium_floor, columbarium_row, columbarium_col);
