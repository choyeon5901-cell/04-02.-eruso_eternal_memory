-- 026_free_plan_all_features.sql
-- FREE(3개월 체험): 기능 플래그 전부 개방, 수량 한도(방·사진·영상·방명록)만 유지

UPDATE plans
SET
  name = '무료 체험',
  period_days = 90,
  features_json = JSON_OBJECT(
    'memorial_rooms', 1,
    'photos', 1,
    'videos', 1,
    'guestbook', 5,
    'auto_backup', true,
    'co_management', true,
    'anniversary_alert', true,
    'digital_flower', true,
    'memorial_music', true,
    'data_export', true,
    'priority_support', true,
    'memorial_chat', true,
    'memorial_chat_daily_quota', 20
  ),
  updated_at = NOW()
WHERE code = 'FREE';
