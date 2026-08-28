-- 005_photo_restore.sql
-- memorial_photos: AI 사진 복원 결과 컬럼
-- 실행: mysql < backend/db/migrations/005_photo_restore.sql

ALTER TABLE memorial_photos
  ADD COLUMN restored_url  VARCHAR(512) NULL COMMENT 'AI 복원본 URL' AFTER caption,
  ADD COLUMN restore_mode  VARCHAR(32)  NULL COMMENT 'enhance|color|vintage|bw' AFTER restored_url,
  ADD COLUMN restored_at   DATETIME     NULL COMMENT '복원 완료 시각' AFTER restore_mode;
