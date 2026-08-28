-- =============================================================
-- eruso eternal memory — Phase 1 Pricing & Points Migration
-- 001_pricing_and_points.sql
-- 2026-07-04
-- 대상 DB: MariaDB 10.11 (Docker backend-db-1)
-- 실행 방법:
--   docker exec backend-db-1 mysql -u user -ppassword eruso_eternal_memory
--   < 001_pricing_and_points.sql
-- =============================================================

SET NAMES utf8mb4;
SET time_zone = '+09:00';

-- ----------------------------------------------------------
-- 1. plans — 요금제 마스터
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS plans (
    id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code          VARCHAR(20)   NOT NULL UNIQUE  COMMENT 'FREE | PRESERVE | SHARE | ETERNAL',
    name          VARCHAR(100)  NOT NULL         COMMENT '표시 이름',
    price_krw     INT UNSIGNED  NOT NULL DEFAULT 0 COMMENT '연 요금(원). 무료=0',
    period_days   INT UNSIGNED  NOT NULL DEFAULT 36500 COMMENT '구독 유효 일수',
    features_json LONGTEXT      NOT NULL         COMMENT '한도/기능 JSON',
    sort_order    TINYINT       NOT NULL DEFAULT 0,
    active        TINYINT(1)    NOT NULL DEFAULT 1,
    created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CHECK (JSON_VALID(features_json))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='요금제 마스터 테이블';

-- 초기 데이터 (MariaDB 10.x 호환: JSON_OBJECT 리터럴로 직접 작성)
INSERT INTO plans (code, name, price_krw, period_days, features_json, sort_order) VALUES
(
    'FREE', '무료', 0, 36500,
    '{"memorial_rooms":1,"photos":1,"videos":1,"guestbook":5,"auto_backup":false,"co_management":false,"anniversary_alert":false,"digital_flower":false,"memorial_music":false,"data_export":false,"priority_support":false}',
    0
),
(
    'PRESERVE', '기억의 보존', 9900, 365,
    '{"memorial_rooms":5,"photos":20,"videos":1,"guestbook":1000,"auto_backup":true,"co_management":false,"anniversary_alert":false,"digital_flower":false,"memorial_music":false,"data_export":false,"priority_support":false}',
    1
),
(
    'SHARE', '기억의 공유', 29900, 365,
    '{"memorial_rooms":10,"photos":100,"videos":1,"guestbook":10000,"auto_backup":true,"co_management":true,"anniversary_alert":true,"digital_flower":true,"memorial_music":true,"data_export":false,"priority_support":false,"family_invite_bonus_days":30}',
    2
),
(
    'ETERNAL', '기억의 영속', 99000, 1460,
    '{"memorial_rooms":100,"photos":1000,"videos":1,"guestbook":50000,"auto_backup":true,"co_management":true,"anniversary_alert":true,"digital_flower":true,"memorial_music":true,"data_export":true,"priority_support":true}',
    3
)
ON DUPLICATE KEY UPDATE
    name          = VALUES(name),
    price_krw     = VALUES(price_krw),
    period_days   = VALUES(period_days),
    features_json = VALUES(features_json),
    sort_order    = VALUES(sort_order),
    updated_at    = CURRENT_TIMESTAMP;


-- ----------------------------------------------------------
-- 2. user_subscriptions — 사용자별 활성 구독
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_subscriptions (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id       INT UNSIGNED    NOT NULL               COMMENT 'users.id',
    plan_code     VARCHAR(20)     NOT NULL               COMMENT 'plans.code',
    started_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at    DATETIME        NOT NULL               COMMENT '무료=9999-12-31 00:00:00',
    auto_renew    TINYINT(1)      NOT NULL DEFAULT 0,
    source        VARCHAR(30)     NOT NULL DEFAULT 'paid' COMMENT 'paid|invite_bonus|admin_gift|promo',
    status        VARCHAR(20)     NOT NULL DEFAULT 'active' COMMENT 'active|expired|cancelled|pending',
    created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_user_status (user_id, status),
    INDEX idx_expires     (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='사용자별 활성 구독 현황';


-- ----------------------------------------------------------
-- 3. subscription_history — 구독 변경 이력
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS subscription_history (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id             INT UNSIGNED    NOT NULL,
    subscription_id     BIGINT UNSIGNED NULL,
    before_plan_code    VARCHAR(20)     NULL,
    after_plan_code     VARCHAR(20)     NOT NULL,
    before_expires_at   DATETIME        NULL,
    after_expires_at    DATETIME        NOT NULL,
    changed_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reason              VARCHAR(200)    NULL,
    changed_by          INT UNSIGNED    NULL     COMMENT '관리자 변경 시 admin user_id',

    INDEX idx_user    (user_id),
    INDEX idx_changed (changed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='구독 변경 이력 (감사 로그)';


-- ----------------------------------------------------------
-- 4. point_wallets — 사용자별 포인트 지갑
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS point_wallets (
    user_id    INT UNSIGNED    NOT NULL PRIMARY KEY   COMMENT 'users.id (1:1)',
    balance    INT UNSIGNED    NOT NULL DEFAULT 0     COMMENT '현재 잔액(원화=포인트)',
    updated_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='사용자 포인트 지갑';


-- ----------------------------------------------------------
-- 5. point_transactions — 포인트 거래 로그 (불변 감사)
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS point_transactions (
    id                    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id               INT UNSIGNED    NOT NULL,
    type                  VARCHAR(20)     NOT NULL    COMMENT 'charge|use|expire|refund|admin_grant|admin_deduct',
    amount                INT             NOT NULL    COMMENT '양수=증가, 음수=감소',
    balance_after         INT UNSIGNED    NOT NULL    COMMENT '거래 후 잔액',
    related_entity_type   VARCHAR(50)     NULL        COMMENT 'memorial_room|photo|guestbook|order 등',
    related_entity_id     BIGINT          NULL,
    memo                  VARCHAR(255)    NULL,
    created_at            DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_user_created (user_id, created_at),
    INDEX idx_type         (type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='포인트 전체 거래 내역';


-- ----------------------------------------------------------
-- 6. point_charge_orders — 결제 원장
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS point_charge_orders (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id      VARCHAR(64)     NOT NULL UNIQUE   COMMENT '자체 주문 ID (UUID)',
    user_id       INT UNSIGNED    NOT NULL,
    product_code  VARCHAR(50)     NOT NULL           COMMENT 'PHOTO_1|...|GUEST_10000',
    amount_krw    INT UNSIGNED    NOT NULL           COMMENT '결제 금액(원화)',
    points        INT UNSIGNED    NOT NULL           COMMENT '지급 포인트',
    pg_provider   VARCHAR(30)     NULL               COMMENT 'card|kakao_pay|naver_pay|phone',
    pg_tx_id      VARCHAR(255)    NULL,
    status        VARCHAR(20)     NOT NULL DEFAULT 'pending' COMMENT 'pending|paid|failed|refunded',
    paid_at       DATETIME        NULL,
    refunded_at   DATETIME        NULL,
    created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_user_status (user_id, status),
    INDEX idx_pg_tx       (pg_provider, pg_tx_id),
    INDEX idx_created     (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='포인트 충전 결제 원장';


-- ----------------------------------------------------------
-- 7. point_expiry_schedule — 만료 예정 포인트 추적
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS point_expiry_schedule (
    id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id        INT UNSIGNED    NOT NULL,
    order_id       BIGINT UNSIGNED NOT NULL           COMMENT 'point_charge_orders.id',
    points         INT UNSIGNED    NOT NULL           COMMENT '만료될 잔여 포인트',
    expires_at     DATETIME        NOT NULL           COMMENT '충전일 + 365일',
    consumed       TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '처리 완료 여부',
    notified_30d   TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '30일 전 알림 발송 여부',
    created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_user_expires (user_id, expires_at),
    INDEX idx_expires_scan (expires_at, consumed)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='포인트 만료 예정 스케줄 (FIFO 차감용)';


-- ----------------------------------------------------------
-- 8. usage_counters — 추모관별 사용량 카운터
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS usage_counters (
    memorial_id            INT UNSIGNED    NOT NULL PRIMARY KEY   COMMENT 'memorial_rooms.id (1:1)',
    photo_used             INT UNSIGNED    NOT NULL DEFAULT 0,
    photo_free_limit       INT UNSIGNED    NOT NULL DEFAULT 1     COMMENT '플랜 기본 한도 (캐시)',
    photo_point_extra      INT UNSIGNED    NOT NULL DEFAULT 0     COMMENT '포인트 추가 한도',
    guestbook_used         INT UNSIGNED    NOT NULL DEFAULT 0,
    guestbook_free_limit   INT UNSIGNED    NOT NULL DEFAULT 5     COMMENT '플랜 기본 한도 (캐시)',
    guestbook_point_extra  INT UNSIGNED    NOT NULL DEFAULT 0     COMMENT '포인트 추가 한도',
    video_used             INT UNSIGNED    NOT NULL DEFAULT 0,
    video_free_limit       INT UNSIGNED    NOT NULL DEFAULT 1,
    updated_at             DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='추모관별 사용량 카운터';
