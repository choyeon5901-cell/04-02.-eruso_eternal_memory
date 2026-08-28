-- users.address 컬럼 추가
-- 원인: SQLAlchemy User 모델에 address가 있으나 DB에 없어 /api/auth/login 이 500 발생
-- 적용일: 2026-07-30

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS address VARCHAR(512) NULL
  COMMENT 'encrypted address shared with jesa signup';
