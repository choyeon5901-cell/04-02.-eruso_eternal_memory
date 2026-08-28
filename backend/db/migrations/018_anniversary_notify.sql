-- 018_anniversary_notify.sql
-- 기일·생신·명절 알림: 공지(in-app) + 발송 로그 + SMS/카톡 outbox

CREATE TABLE IF NOT EXISTS user_notices (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  user_id       INT NOT NULL,
  room_id       INT NULL,
  category      VARCHAR(40)  NOT NULL DEFAULT 'anniversary',
  event_type    VARCHAR(30)  NOT NULL,
  title         VARCHAR(200) NOT NULL,
  body          TEXT         NOT NULL,
  is_read       TINYINT(1)   NOT NULL DEFAULT 0,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_notices_user (user_id, is_read, created_at),
  INDEX idx_user_notices_room (room_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS anniversary_notify_log (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  room_id       INT NOT NULL,
  owner_user_id INT NOT NULL,
  plan_code     VARCHAR(20)  NOT NULL,
  event_type    VARCHAR(30)  NOT NULL,
  event_date    DATE         NOT NULL,
  event_year    INT          NOT NULL,
  channel       VARCHAR(20)  NOT NULL,
  status        VARCHAR(30)  NOT NULL DEFAULT 'sent',
  message       TEXT         NULL,
  error_message VARCHAR(500) NULL,
  actor_admin_id INT         NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_anniv_notify (room_id, event_type, event_year, channel),
  INDEX idx_anniv_notify_date (event_date, event_type),
  INDEX idx_anniv_notify_owner (owner_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS anniversary_channel_outbox (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  log_id        INT          NULL,
  room_id       INT          NOT NULL,
  recipient_user_id INT      NOT NULL,
  channel       VARCHAR(20)  NOT NULL,
  to_address    VARCHAR(255) NULL,
  payload_json  TEXT         NOT NULL,
  status        VARCHAR(30)  NOT NULL DEFAULT 'queued',
  attempts      INT          NOT NULL DEFAULT 0,
  last_error    VARCHAR(500) NULL,
  sent_at       DATETIME     NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_anniv_outbox_status (status, channel, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
