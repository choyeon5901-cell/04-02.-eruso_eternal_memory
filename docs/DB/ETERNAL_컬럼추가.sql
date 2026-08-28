ALTER TABLE users
ADD COLUMN phone VARCHAR(20),
ADD COLUMN provider VARCHAR(50),
ADD COLUMN provider_id VARCHAR(255);



ALTER TABLE memorial_rooms
ADD COLUMN template VARCHAR(50) DEFAULT 'classic';

DESC memorial_rooms;


ALTER TABLE users
ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user';

INSERT INTO users (name, password, role)
VALUES ('admin', '1234', 'admin')
ON DUPLICATE KEY UPDATE
  password = '1234',
  role = 'admin';
  
  
UPDATE users
SET password = '1234',
    role = 'admin'
WHERE name = 'admin'; 

INSERT INTO users (name, password, role)
VALUES ('admin', '1234', 'admin'); 



ALTER TABLE memorial_rooms
ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1,
ADD COLUMN deleted_at DATETIME NULL,
ADD COLUMN deleted_by_user_id INT NULL;

DESC memorial_rooms;