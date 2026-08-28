USE eruso_eternal_memory;
USE eruso_health_monitoring;
USE eruso_eternal_memory_Hue;
USE memorial;
USE eruso_db;
USE eruso_care;
USE docker_db_eruso_eternal_memory;
USE local_eruso_eternal_memory;
USE eruso_v_table;

CREATE DATABASE docker_db_eruso_eternal_memory;

SELECT * FROM users;
UPDATE users 
SET password = '$2b$12$EaDVP8yJjBbuo6YpjASCdurFsM8aBxDB9Ic.68y5JmXcYdxitdZLW' 
WHERE login_id = 'user01';


UPDATE users SET USER_type = 'admin' WHERE login_id = 'eruso10';
commit;


SELECT * FROM memorial_rooms;

SHOW DATABASES;
SHOW TABLES;

-- 1. 기존 계정 및 데이터베이스 깔끔하게 삭제 후 재생성
DROP USER IF EXISTS 'eruso_emh_user'@'localhost';
CREATE USER 'eruso_emh_user'@'localhost' IDENTIFIED BY 'Strong_Password_2026!';

-- 2. 데이터베이스를 확실하게 생성
CREATE DATABASE IF NOT EXISTS `eruso_eternal_memory_Hue`;

-- 3. 이 계정에게 해당 데이터베이스에 대한 전권을 부여
GRANT ALL PRIVILEGES ON `eruso_eternal_memory_Hue`.* TO 'eruso_emh_user'@'localhost';
FLUSH PRIVILEGES;
-- 3. (확인용) 현재 부여된 권한 확인
SHOW GRANTS FOR 'eruso_emh_user'@'localhost';

CREATE DATABASE eruso_eternal_memory_Hue;



USE eruso_eternal_memory_Hue;

-- 1. 사진 복원 요청 메인 테이블 생성
CREATE TABLE IF NOT EXISTS restoration_requests (
    request_id VARCHAR(36) PRIMARY KEY,
    user_email VARCHAR(255) NOT NULL,
    status ENUM('RECEIVED', 'RESTORING', 'PREVIEW_READY', 'PAID', 'DELIVERED', 'COMPLETED', 'FAILED') DEFAULT 'RECEIVED',
    original_file_path VARCHAR(512),
    preview_file_path VARCHAR(512),
    final_file_path VARCHAR(512),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. 상태 변경 이력 로그 테이블 생성 (장애 추적용)
CREATE TABLE IF NOT EXISTS status_logs (
    log_id INT AUTO_INCREMENT PRIMARY KEY,
    request_id VARCHAR(36) NOT NULL,
    previous_status VARCHAR(20),
    new_status VARCHAR(20),
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX(request_id),
    FOREIGN KEY (request_id) REFERENCES restoration_requests(request_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;