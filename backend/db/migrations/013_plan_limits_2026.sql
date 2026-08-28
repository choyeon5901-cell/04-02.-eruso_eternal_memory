-- =============================================================
-- 013_plan_limits_2026.sql
-- 요금제 한도·기간 정책 변경 (2026-08)
-- FREE: 3개월 / PRESERVE·SHARE 한도 조정 / ETERNAL: 3년·무제한
-- =============================================================
SET NAMES utf8mb4;

UPDATE plans SET
    period_days = 90,
    features_json = '{"memorial_rooms":1,"photos":1,"videos":1,"guestbook":5,"auto_backup":false,"co_management":false,"anniversary_alert":false,"digital_flower":false,"memorial_music":false,"data_export":false,"priority_support":false}',
    updated_at = CURRENT_TIMESTAMP
WHERE code = 'FREE';

UPDATE plans SET
    period_days = 365,
    features_json = '{"memorial_rooms":1,"photos":5,"videos":1,"guestbook":100,"auto_backup":true,"co_management":false,"anniversary_alert":false,"digital_flower":false,"memorial_music":false,"data_export":false,"priority_support":false}',
    updated_at = CURRENT_TIMESTAMP
WHERE code = 'PRESERVE';

UPDATE plans SET
    period_days = 365,
    features_json = '{"memorial_rooms":2,"photos":100,"videos":1,"guestbook":1000,"auto_backup":true,"co_management":true,"anniversary_alert":true,"digital_flower":true,"memorial_music":true,"data_export":false,"priority_support":false,"family_invite_bonus_days":30,"memorial_chat":true,"memorial_chat_daily_quota":50}',
    updated_at = CURRENT_TIMESTAMP
WHERE code = 'SHARE';

UPDATE plans SET
    period_days = 1095,
    features_json = '{"memorial_rooms":9999999,"photos":9999999,"videos":1,"guestbook":9999999,"auto_backup":true,"co_management":true,"anniversary_alert":true,"digital_flower":true,"memorial_music":true,"data_export":true,"priority_support":true,"memorial_chat":true,"memorial_chat_daily_quota":200}',
    updated_at = CURRENT_TIMESTAMP
WHERE code = 'ETERNAL';
