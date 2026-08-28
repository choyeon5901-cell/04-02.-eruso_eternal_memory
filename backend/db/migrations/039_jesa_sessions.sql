-- 039_jesa_sessions.sql
-- 제사방(온라인 제사당) 진행 세션 — 현황 모니터링용
-- Linux/Windows MariaDB 공통

CREATE TABLE IF NOT EXISTS jesa_sessions (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  jesa_room_code    VARCHAR(16)  NOT NULL COMMENT '입장코드(HOST_CODE)',
  jesa_service_type VARCHAR(20)  NULL     COMMENT 'general | premium | trial',
  status            VARCHAR(20)  NOT NULL DEFAULT 'active'
                    COMMENT 'active | ended | stale',
  owner_user_id     INT          NOT NULL,
  memorial_room_id  INT          NULL,
  is_trial          TINYINT(1)   NOT NULL DEFAULT 0,
  participant_count INT          NOT NULL DEFAULT 0,
  current_step      VARCHAR(64)  NULL     COMMENT '제사 단계(선택)',
  opened_at         DATETIME     NOT NULL,
  last_heartbeat_at DATETIME     NOT NULL,
  ended_at          DATETIME     NULL,
  end_reason        VARCHAR(40)  NULL     COMMENT 'ritual_end | nest_close | admin | stale',
  pass_order_id     VARCHAR(64)  NULL     COMMENT '소진된 이용권 order_id',
  meta_json         TEXT         NULL     COMMENT '확장 JSON',
  created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_jesa_sess_status_opened (status, opened_at),
  KEY idx_jesa_sess_code (jesa_room_code),
  KEY idx_jesa_sess_owner (owner_user_id),
  KEY idx_jesa_sess_memorial (memorial_room_id),
  KEY idx_jesa_sess_heartbeat (status, last_heartbeat_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='제사방 진행 세션(모니터링)';
