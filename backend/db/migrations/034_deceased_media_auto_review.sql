-- 고인 미디어 자동 승인 메타 + 교체 백업 경로
ALTER TABLE memorial_deceased_media
  ADD COLUMN IF NOT EXISTS review_source VARCHAR(32) NULL COMMENT 'ai | heuristic | manual' AFTER status,
  ADD COLUMN IF NOT EXISTS ai_review_note VARCHAR(500) NULL AFTER review_source,
  ADD COLUMN IF NOT EXISTS backup_path VARCHAR(700) NULL AFTER ai_review_note;
