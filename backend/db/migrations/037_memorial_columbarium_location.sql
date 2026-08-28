-- 추모관 ↔ 봉안당 안치 위치 (홈페이지 봉안당 배치도용)
-- 봉안당명 / 구분 / 동 / 층

ALTER TABLE memorial_rooms
  ADD COLUMN columbarium_name  VARCHAR(100) NULL COMMENT '봉안당명' AFTER is_public,
  ADD COLUMN columbarium_kind  VARCHAR(50)  NULL COMMENT '구분(봉안당/납골당/추모공원 등)' AFTER columbarium_name,
  ADD COLUMN columbarium_zone  VARCHAR(8)   NULL COMMENT '동(A/B/C)' AFTER columbarium_kind,
  ADD COLUMN columbarium_floor VARCHAR(8)   NULL COMMENT '층(1/2/3)' AFTER columbarium_zone;

CREATE INDEX idx_memorial_columbarium_loc
  ON memorial_rooms (columbarium_name, columbarium_zone, columbarium_floor);
