-- 035_user_family_members.sql
-- 가족 추가 구성 (SHARE 5명 / ETERNAL 10명 무료, 이후 1인 1,000원)

CREATE TABLE IF NOT EXISTS user_family_members (
  id INT AUTO_INCREMENT PRIMARY KEY,
  owner_user_id INT NOT NULL COMMENT '요금제 소유자(users.id)',
  member_user_id INT NULL COMMENT '연동된 회원(users.id), 미가입 시 NULL',
  member_name VARCHAR(100) NOT NULL,
  member_phone VARCHAR(50) NULL,
  member_email VARCHAR(255) NULL,
  relation_label VARCHAR(50) NULL COMMENT '관계(배우자/자녀 등)',
  status VARCHAR(20) NOT NULL DEFAULT 'active' COMMENT 'active|removed',
  seat_type VARCHAR(20) NOT NULL DEFAULT 'free' COMMENT 'free|paid',
  note VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ufm_owner (owner_user_id),
  INDEX idx_ufm_member (member_user_id),
  INDEX idx_ufm_owner_status (owner_user_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 유료로 구매한 추가 가족 좌석 수 (무료 한도 초과분)
-- MariaDB: 컬럼 없으면 추가 (중복 실행 시 수동 스킵)
ALTER TABLE users
  ADD COLUMN family_seat_extra INT NOT NULL DEFAULT 0
  COMMENT '유료 구매 가족 좌석(1인=1석, 1,000원)'
  AFTER plan_code;
