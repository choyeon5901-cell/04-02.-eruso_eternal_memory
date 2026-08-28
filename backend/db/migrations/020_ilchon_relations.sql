-- 020_ilchon_relations.sql
-- Ilchon (1chon) relations for SHARE+ plans
-- Flow: guest register -> pending claim -> active approve -> notify share

CREATE TABLE IF NOT EXISTS ilchon_relations (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  room_id           INT          NOT NULL,
  owner_user_id     INT          NOT NULL,
  member_user_id    INT          NULL,
  guest_name        VARCHAR(100) NULL,
  guest_phone       VARCHAR(50)  NULL,
  guest_email       VARCHAR(255) NULL,
  relation_label    VARCHAR(50)  NULL,
  status            VARCHAR(20)  NOT NULL DEFAULT 'guest',
  invite_code       VARCHAR(32)  NOT NULL,
  notify_service    TINYINT(1)   NOT NULL DEFAULT 1,
  notify_jesa       TINYINT(1)   NOT NULL DEFAULT 1,
  note              VARCHAR(500) NULL,
  invited_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  claimed_at        DATETIME     NULL,
  approved_at       DATETIME     NULL,
  revoked_at        DATETIME     NULL,
  created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ilchon_invite (invite_code),
  INDEX idx_ilchon_room_member (room_id, member_user_id),
  INDEX idx_ilchon_room_status (room_id, status),
  INDEX idx_ilchon_owner (owner_user_id, status),
  INDEX idx_ilchon_member (member_user_id, status),
  INDEX idx_ilchon_phone (guest_phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
