UPDATE health_analysis_events
SET 작업자 =
    CASE
        WHEN 작업자 = '#1' THEN '이루소'
        WHEN 작업자 = '#2' THEN '장동혁'
    END
WHERE 작업자 IN ('#1', '#2');

dn5901
eruso1

UPDATE memorial_rooms
SET owner_user_id = 3
WHERE owner_user_id IS NULL;
COMMIT;

SELECT * FROM users;

SELECT * FROM memorial_rooms;

UPDATE memorial_rooms
SET template = 'modern'
WHERE id = 34;

UPDATE memorial_rooms
SET template = 'classic'
WHERE id = 34;

UPDATE memorial_rooms
SET template = 'garden'
WHERE id = 34;

UPDATE memorial_rooms
SET owner_user_id = 1
WHERE id BETWEEN 42 AND 58;

SELECT * FROM memorial_rooms;
COMMIT;


SELECT id, title, owner_user_id, template
FROM memorial_rooms
WHERE id = 34;

python -c "from passlib.context import CryptContext; pwd_context = CryptContext(schemes=['bcrypt'], deprecated='auto'); print(pwd_context.hash('1234'))";

UPDATE users
SET password = '$2b$12$IoPOq7FpnX4UOUzQEw1LGuypH0VB5KvkiR8RatvFK2KMZUpILRxK6',
    role = 'user'
WHERE login_id = 'dn5901';


UPDATE users
SET role = 'admin'
WHERE name = 'adm`in';

ALTER TABLE users
ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user';


UPDATE ai_video_assets
SET generation_status = 'pending',
    generated_video_url = NULL,
    generated_voice_url = NULL,
    subtitle_url = NULL
WHERE id = 1;


SELECT * FROM deceased;

UPDATE deceased
SET owner_id = 1
WHERE id BETWEEN 2 AND 17;

COMMIT;



ALTER TABLE restoration_requests 
ADD COLUMN download_token VARCHAR(64) NULL;
CREATE UNIQUE INDEX idx_download_token ON restoration_requests(download_token);
