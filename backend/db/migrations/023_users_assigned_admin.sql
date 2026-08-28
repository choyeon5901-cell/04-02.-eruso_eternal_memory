-- 023_users_assigned_admin.sql
-- 관리자별 사용자 배분(소유) — 미배분 회원 선택 등록

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS assigned_admin_id INT NULL COMMENT '담당 관리자 user.id' AFTER role;

CREATE INDEX IF NOT EXISTS idx_users_assigned_admin ON users (assigned_admin_id);
