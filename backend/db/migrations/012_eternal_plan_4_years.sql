-- =============================================================
-- 012_eternal_plan_4_years.sql
-- 기억의 영속(ETERNAL): 무제한(36500일) → 4년(1460일)
-- =============================================================
SET NAMES utf8mb4;

UPDATE plans
SET
    period_days = 1460,
    updated_at  = CURRENT_TIMESTAMP
WHERE code = 'ETERNAL';

-- 시드 재동기화 (idempotent)
INSERT INTO plans (code, name, price_krw, period_days, features_json, sort_order) VALUES
(
    'ETERNAL', '기억의 영속', 99000, 1460,
    '{"memorial_rooms":100,"photos":1000,"videos":1,"guestbook":50000,"auto_backup":true,"co_management":true,"anniversary_alert":true,"digital_flower":true,"memorial_music":true,"data_export":true,"priority_support":true,"memorial_chat":true,"memorial_chat_daily_quota":200}',
    3
)
ON DUPLICATE KEY UPDATE
    name          = VALUES(name),
    price_krw     = VALUES(price_krw),
    period_days   = VALUES(period_days),
    features_json = VALUES(features_json),
    sort_order    = VALUES(sort_order),
    updated_at    = CURRENT_TIMESTAMP;
