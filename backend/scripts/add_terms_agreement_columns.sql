-- 회원 약관 동의 이력 컬럼 추가 (기존 DB 수동 적용용)
-- MySQL / MariaDB 예시

ALTER TABLE users ADD COLUMN terms_agreed_at DATETIME NULL;
ALTER TABLE users ADD COLUMN privacy_agreed_at DATETIME NULL;
ALTER TABLE users ADD COLUMN marketing_agreed_at DATETIME NULL;
ALTER TABLE users ADD COLUMN terms_version VARCHAR(20) NULL;
