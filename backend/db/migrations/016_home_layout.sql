-- 016 (PostgreSQL 원본) — 운영은 MySQL 이므로 016_home_layout_mysql.sql 사용
-- monument edition: monument | gallery | cathedral

ALTER TABLE memorial_rooms
  ADD COLUMN IF NOT EXISTS home_layout VARCHAR(50) NOT NULL DEFAULT 'monument';
