-- =============================================================
-- 014_subscription_expiry_notify.sql
-- 구독 만료 알림 추적 컬럼 (만료 30일 전부터 주 1회)
-- =============================================================
SET NAMES utf8mb4;

ALTER TABLE user_subscriptions
    ADD COLUMN last_expiry_notified_at DATETIME NULL
        COMMENT '마지막 구독 만료 알림 발송 시각' AFTER status,
    ADD COLUMN expiry_notify_count INT NOT NULL DEFAULT 0
        COMMENT '구독 만료 알림 발송 횟수' AFTER last_expiry_notified_at;
