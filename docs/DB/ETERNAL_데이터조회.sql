### eruso_eternal-memory ###
SELECT * FROM users;
SELECT * FROM memorial_rooms;
SELECT * FROM deceased;
SELECT * FROM media;
SELECT * FROM memorial_photos;
SELECT * FROM messages;
SELECT * FROM memorial_room_change_logs;	//대장 이력 테이블명;
SELECT * FROM sms_notification_outbox; //SMS 발송 예약 대장 테이블;
SELECT * FROM ai_video_assets;


ALTER TABLE memorial_rooms ADD COLUMN memorial_name LONGTEXT;


SELECT login_id, password FROM users WHERE login_id = 'user01';
UPDATE users SET password = '$2b$12$Z.V09.vS5150c18G41eKmuK4o05u.kGk7Jp5k9z9i6p1C4kY/vjA.' WHERE login_id = 'user01';

user01 user01@eruso.local $2b$12$ZJ52N9J2d57wjtNQqVKlKOysmDe6zwT1ydazxCt9MoZ1TvwsjCRWO
ed952b7e3c904ae48f34d9d082566913.png
d836a3f2-f394-4ac4-89a5-1e125619e3d9_2024102202299_0.jpg

SHOW TABLE;

SELECT * FROM memorial_rooms WHERE owner_user_id = 3;
SELECT * FROM sms_notification_outbox ORDER BY scheduled_at DESC;

SELECT * FROM users;

SELECT * FROM archived_memories;

SELECT id, title, description, owner_user_id, template, created_at
FROM memorial_rooms
ORDER BY id DESC
LIMIT 10;

INSERT INTO users (name, role, password)
VALUES ('admin', 'admin', '1234');


ALTER TABLE memorial_rooms MODIFY image_url LONGTEXT;

SELECT id, name, role, password
FROM users
WHERE name = 'user01';

SELECT id, login_id, role, password
FROM users
WHERE login_id = 'user01';

id
title
description
image_url
bg_image_url
owner_user_id
visitor_message
template
bgm_url
bgm_autoplay
bgm_volume
bgm_title
is_public
is_active
deleted_at
deleted_by_user_id
deceased_id
created_at
middle_description
memorial_name
;

DESCRIBE memorial_rooms;
title

middle_description
memorial_name

DESCRIPTION 좌측 상단에 표기되고, middle_description 하단 인생이야기에 표기되도록 변경

1994년 봄, 세종특별자치시 조치원의 한 마을에서 태어나셨습니다. 어린 시절부터 컴퓨터를  좋아하셨셨던 그녀는 코딩을 배워 평생의 친구로 삼으셨습니다.
결혼 후에는 가족을 위해 프로그램을 개발하셨고, 그 프로그램은 이웃들에게도 위로의 공간이 되었습니다.;

1994년 3월 12일 — 2024년 5월 18일 · 향년31세 늘 따뜻한 미소;





$2b$12$EaDVP8yJjBbuo6YpjASCdurFsM8aBxDB9Ic.68y5JmXcYdxitdZLW
$2b$12$EaDVP8yJjBbuo6YpjASCdurFsM8aBxDB9Ic.68y5JmXcYdxitdZLW
;

SELECT 
    COLUMN_NAME, 
    COLUMN_TYPE, 
    IS_NULLABLE, 
    COLUMN_DEFAULT, 
    COLUMN_KEY, 
    EXTRA, 
    COLUMN_COMMENT
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = 'eruso_eternal_memory' 
  AND TABLE_NAME = 'users';




ALTER TABLE `deceased` 
MODIFY COLUMN `birth_date` DATE NOT NULL,
MODIFY COLUMN `death_date` DATE NOT NULL;

SELECT * FROM deceased;
SELECT * FROM deceased WHERE birth_date IS NULL OR death_date IS NULL;
SELECT * FROM deceased WHERE id IN ('57');
SELECT * FROM deceased WHERE id='45' ;
SELECT * FROM deceased WHERE NAME = '현철';
2024년 7월 16일 — 2026년 8월 1일
늘 귀엽고 활발한 모습을 보인 모모. 함께한 시간은 짧았어도, 그 온기는 오래도록 남습니다.
「짧은 인생, 긴 기억」;
UPDATE deceased SET birth_date = '2024-07-16' WHERE birth_date;
UPDATE deceased SET birth_date = '1942-06-17'  WHERE id ='40';
UPDATE deceased SET death_date = '2024-07-15'  WHERE id ='40';
DELETE FROM deceased WHERE death_date IS NULL;

SELECT * FROM users;
SELECT * FROM users WHERE id IN ('3','24');
SELECT * FROM users WHERE id ='3';
SELECT * FROM users WHERE plan_code = IN('FREE','PRESERVE','SHARE','ETERNAL');
SELECT * FROM users WHERE plan_code IN ('FREE', 'PRESERVE', 'SHARE', 'ETERNAL');
SELECT * FROM users WHERE plan_code IN ('PRESERVE', 'SHARE', 'ETERNAL');
SELECT user_id FROM user_notices;
SELECT id, plan_code FROM users  WHERE id ='14';
SELECT * FROM users WHERE id ='67';
SELECT * FROM users WHERE login_id = '57';
SHOW COLUMNS FROM users;
UPDATE users SET login_id = 12 WHERE id ='12';
25 FREE
13 PRESERVE
12 SHARE
14 ETERNAL;


SELECT * FROM memorial_rooms WHERE title = '구하라';
SELECT * FROM memorial_rooms WHERE id IN ('14','18', '62');
SELECT * FROM memorial_rooms WHERE id  = '11';
SELECT * FROM memorial_rooms WHERE title  = '모모';
SELECT * FROM memorial_rooms WHERE owner_user_id = '25';
SELECT * FROM memorial_rooms;
UPDATE memorial_rooms 
SET title = '홍지훈' 
WHERE id = '53';

SELECT * FROM point_charge_orders;
SELECT * FROM memorial_room_change_logs;
SELECT * FROM columbarium_slots;

SELECT * FROM user_notices;
SELECT * FROM user_notices WHERE user_id='25';
SELECT * FROM user_subscriptions;
SELECT * FROM user_subscriptions WHERE user_id ='14';
SELECT * FROM user_subscriptions WHERE plan_code ='share';
UPDATE user_subscriptions SET plan_code = 'share' WHERE user_id ='14';

1958년 11월 16일 — 2025년 11월 25일 · 향년 67세
"오늘을 사랑하라";



COMMIT;


UPDATE deceased
SET name = '이루소',
    role = 'admin'
WHERE login_id = 'testuser';


[홈페이지 통계와 동일한 집계]
SELECT
  COALESCE(SUM(r.tribute_candle_count), 0)  AS candle,      -- 촛불켜기
  COALESCE(SUM(r.tribute_incense_count), 0) AS incense,     -- 향 올리기
  COALESCE(SUM(r.tribute_flower_count), 0)  AS flower,      -- 꽃 바치기
  COALESCE(SUM(r.tribute_candle_count), 0)
    + COALESCE(SUM(r.tribute_incense_count), 0)
    + COALESCE(SUM(r.tribute_flower_count), 0) AS offering, -- 헌화(합계)
  (
    SELECT COUNT(*)
    FROM guestbook_messages g
    WHERE g.deleted_at IS NULL
  ) AS messages,                                            -- 추모글
  COALESCE(SUM(r.visit_count), 0) AS visits                 -- 방문기록
FROM memorial_rooms r
WHERE r.deleted_at IS NULL
  AND (r.is_active IS NULL OR r.is_active = 1);
  
  
SELECT COUNT(*) AS visits
FROM guestbook_messages
WHERE deleted_at IS NULL;  






# eruso_health_monitoring #
SELECT * FROM alerts;
SELECT * FROM cms_posts;
SELECT * FROM cms_screen_permissions;
SELECT * FROM cms_users;
SELECT * FROM health;
SELECT * FROM health_analysis_events;
SELECT * FROM worksafe_health;	//대장 이력 테이블명;


## health_analysis_events ##
SELECT COUNT(worker_name) FROM health_analysis_events;
SELECT * FROM health_analysis_events;
SELECT DISTINCT health_analysis_events
FROM workker_id;

docker_db_eruso_eternal-MEMORY / 

SELECT
    worker_id,
    worker_name
FROM health_analysis_events;

SELECT
    id,
    email,
    password,
    name,
    phone AS encrypted_phone
FROM users;

SELECT
    id,
    CAST(AES_DECRYPT(UNHEX(email), 'SECRET_KEY') AS CHAR) AS email,
    CAST(AES_DECRYPT(UNHEX(name), 'SECRET_KEY') AS CHAR) AS name,
    CAST(AES_DECRYPT(UNHEX(phone), 'SECRET_KEY') AS CHAR) AS phone
FROM users;



SELECT * FROM restoration_requests;
SELECT * FROM restoration_requests WHERE request_id = 'REQ-06d3d9f6';
REQ-071b9042

UPDATE restoration_requests 
SET download_token = 'TEST-TOKEN-123' 
WHERE request_id = 'REQ-31f0e55d';

SELECT request_id, status, download_token 
FROM restoration_requests 
ORDER BY created_at DESC 
LIMIT 5;


UPDATE restoration_requests SET download_token = 'test' WHERE request_id = 'REQ-06d3d9f6';


DROP TABLE restoration_requests;





ALTER TABLE memorial_rooms MODIFY COLUMN id BIGINT NOT NULL AUTO_INCREMENT;
ALTER TABLE memorial_rooms MODIFY COLUMN title VARCHAR(255) AFTER id;
ALTER TABLE memorial_rooms MODIFY COLUMN memorial_name VARCHAR(255) AFTER title;
ALTER TABLE memorial_rooms MODIFY COLUMN middle_description TEXT AFTER memorial_name;
ALTER TABLE memorial_rooms MODIFY COLUMN description TEXT AFTER middle_description;
ALTER TABLE memorial_rooms MODIFY COLUMN image_url VARCHAR(500) AFTER description;
ALTER TABLE memorial_rooms MODIFY COLUMN bg_image_url VARCHAR(500) AFTER image_url;
ALTER TABLE memorial_rooms MODIFY COLUMN owner_user_id BIGINT AFTER bg_image_url;
ALTER TABLE memorial_rooms MODIFY COLUMN visitor_message TEXT AFTER owner_user_id;
ALTER TABLE memorial_rooms MODIFY COLUMN template VARCHAR(50) AFTER visitor_message;
ALTER TABLE memorial_rooms MODIFY COLUMN bgm_url VARCHAR(500) AFTER template;
ALTER TABLE memorial_rooms MODIFY COLUMN bgm_autoplay TINYINT(1) DEFAULT 0 AFTER bgm_url;
ALTER TABLE memorial_rooms MODIFY COLUMN bgm_volume INT DEFAULT 50 AFTER bgm_autoplay;
ALTER TABLE memorial_rooms MODIFY COLUMN bgm_title VARCHAR(255) AFTER bgm_volume;
ALTER TABLE memorial_rooms MODIFY COLUMN is_public TINYINT(1) DEFAULT 1 AFTER bgm_title;
ALTER TABLE memorial_rooms MODIFY COLUMN is_active TINYINT(1) DEFAULT 1 AFTER is_public;
ALTER TABLE memorial_rooms MODIFY COLUMN deleted_at DATETIME NULL AFTER is_active;
ALTER TABLE memorial_rooms MODIFY COLUMN deleted_by_user_id BIGINT NULL AFTER deleted_at;
ALTER TABLE memorial_rooms MODIFY COLUMN deceased_id BIGINT AFTER deleted_by_user_id;
ALTER TABLE memorial_rooms MODIFY COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP AFTER deceased_id;