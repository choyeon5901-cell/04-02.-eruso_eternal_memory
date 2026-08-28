-- 010_funeral_notice_mourners.sql
-- 상주별 계좌 (부고장 1 : N)
CREATE TABLE IF NOT EXISTS funeral_notice_mourners (
  id INT AUTO_INCREMENT PRIMARY KEY,
  notice_id INT NOT NULL,
  room_id INT NOT NULL,
  name VARCHAR(80) NOT NULL,
  relation VARCHAR(80) NULL,
  bank_name VARCHAR(80) NULL,
  account_number VARCHAR(100) NULL,
  account_holder VARCHAR(80) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  KEY ix_fn_mourners_notice_id (notice_id),
  KEY ix_fn_mourners_room_id (room_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
