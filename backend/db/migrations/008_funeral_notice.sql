-- 008_funeral_notice.sql
CREATE TABLE IF NOT EXISTS funeral_notices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  room_id INT NOT NULL,
  deceased_name VARCHAR(100) NULL,
  age_text VARCHAR(40) NULL,
  death_date VARCHAR(40) NULL,
  death_place VARCHAR(200) NULL,
  funeral_hall_name VARCHAR(200) NULL,
  funeral_hall_address VARCHAR(400) NULL,
  funeral_hall_phone VARCHAR(50) NULL,
  parlor_info VARCHAR(120) NULL,
  funeral_datetime VARCHAR(80) NULL,
  burial_info VARCHAR(400) NULL,
  chief_mourners TEXT NULL,
  notice_message TEXT NULL,
  contact_name VARCHAR(80) NULL,
  contact_phone VARCHAR(50) NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  UNIQUE KEY uq_funeral_notice_room (room_id),
  KEY ix_funeral_notices_room_id (room_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
