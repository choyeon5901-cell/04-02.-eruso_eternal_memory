-- 009_funeral_notice_birth_date.sql
ALTER TABLE funeral_notices
  ADD COLUMN IF NOT EXISTS birth_date VARCHAR(40) NULL AFTER deceased_name;
