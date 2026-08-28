-- 고인 영상·음성 접수 (유가족 업로드 → 관리자 승인 → 추모관 재생)
-- 기억의 공유(SHARE)·영속(ETERNAL) 전용. 서버 재인코딩 최소화(원본 저장).

CREATE TABLE IF NOT EXISTS memorial_deceased_media (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  room_id       INT NOT NULL,
  media_type    VARCHAR(16) NOT NULL COMMENT 'video | audio',
  title         VARCHAR(200) NULL,
  file_url      VARCHAR(500) NOT NULL,
  file_name     VARCHAR(255) NULL,
  mime_type     VARCHAR(100) NULL,
  size_bytes    INT NULL,
  duration_sec  INT NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT 'pending | approved | rejected',
  reject_reason VARCHAR(500) NULL,
  uploaded_by   INT NULL,
  reviewed_by   INT NULL,
  reviewed_at   DATETIME NULL,
  sort_order    INT NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_mdm_room (room_id),
  INDEX idx_mdm_status (status),
  INDEX idx_mdm_room_status (room_id, status),
  CONSTRAINT fk_mdm_room FOREIGN KEY (room_id) REFERENCES memorial_rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
