-- 030_memorial_visit_count.sql
-- 공개 추모관 방문 누적 (홈페이지 방문기록 통계용)
ALTER TABLE memorial_rooms
  ADD COLUMN visit_count INT NOT NULL DEFAULT 0;
