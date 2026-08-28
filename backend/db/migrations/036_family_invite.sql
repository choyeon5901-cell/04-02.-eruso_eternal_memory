-- 036_family_invite.sql
-- 가족 초대코드 + SMS OTP (휴대폰 등록 시)

ALTER TABLE user_family_members
  ADD COLUMN invite_code VARCHAR(32) NULL COMMENT '가족 자동로그인 초대코드' AFTER note,
  ADD COLUMN invite_status VARCHAR(20) NOT NULL DEFAULT 'invited'
    COMMENT 'invited|active|revoked' AFTER invite_code,
  ADD COLUMN otp_hash VARCHAR(64) NULL COMMENT 'SMS OTP sha256' AFTER invite_status,
  ADD COLUMN otp_expires_at DATETIME NULL AFTER otp_hash,
  ADD COLUMN claimed_at DATETIME NULL AFTER otp_expires_at;

CREATE UNIQUE INDEX uq_ufm_invite_code ON user_family_members (invite_code);
