-- 011_users_secondary_password.sql
-- 시스템 관리(PII/권한/정산) 진입용 2차 암호 (bcrypt 해시)
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS secondary_password VARCHAR(255) NULL
  COMMENT '시스템관리 2차 암호(bcrypt)';
