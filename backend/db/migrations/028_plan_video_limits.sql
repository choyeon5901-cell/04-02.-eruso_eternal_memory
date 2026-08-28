-- =============================================================
-- 028_plan_video_limits.sql
-- 추모영상 컷 수 차별화 (2026-08-08)
-- FREE·PRESERVE=1 / SHARE=2 / ETERNAL=3
-- =============================================================
SET NAMES utf8mb4;

-- FREE·PRESERVE: videos 유지 1 (features_json 내 videos만 보정)
UPDATE plans
SET
  features_json = JSON_SET(COALESCE(features_json, JSON_OBJECT()), '$.videos', 1),
  updated_at = CURRENT_TIMESTAMP
WHERE code IN ('FREE', 'PRESERVE');

UPDATE plans
SET
  features_json = JSON_SET(COALESCE(features_json, JSON_OBJECT()), '$.videos', 2),
  updated_at = CURRENT_TIMESTAMP
WHERE code = 'SHARE';

UPDATE plans
SET
  features_json = JSON_SET(COALESCE(features_json, JSON_OBJECT()), '$.videos', 3),
  updated_at = CURRENT_TIMESTAMP
WHERE code = 'ETERNAL';
