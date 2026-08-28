-- users 약관 동의 이력 컬럼 (로그인/가입 시 ORM 조회에 필요)
-- 적용일: 2026-08-03

ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_agreed_at DATETIME NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_agreed_at DATETIME NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS marketing_agreed_at DATETIME NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version VARCHAR(20) NULL;
