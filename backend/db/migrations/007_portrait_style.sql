-- 007_portrait_style.sql
-- 고인 사진 스타일 프리셋 컬럼 추가
ALTER TABLE memorial_rooms
  ADD COLUMN IF NOT EXISTS portrait_style VARCHAR(50) NOT NULL DEFAULT 'morning-mist';
