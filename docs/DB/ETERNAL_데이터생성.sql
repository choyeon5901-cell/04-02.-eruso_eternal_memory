INSERT INTO users (
    email,
    password,
    name,
    phone,
    provider,
    provider_id
) VALUES
(
    'test1@example.com',
    '$2a$10$exampleEncryptedPassword1',
    '홍길동',
    '010-1234-5678',
    'google',
    'google_10001'
),
(
    'test2@example.com',
    '$2a$10$exampleEncryptedPassword2',
    '김철수',
    '010-2222-3333',
    'kakao',
    'kakao_20002'
),
(
    'localuser@example.com',
    '$2a$10$exampleEncryptedPassword3',
    '이영희',
    '010-4444-5555',
    NULL,
    NULL
);
----------------------------------------------------------------	
### 단일 INSERT 예시: ###
INSERT INTO users (
    email,
    password,
    name,
    phone,
    provider,
    provider_id
) VALUES (
    'user@example.com',
    '$2a$10$encryptedPassword',
    '사용자명',
    '010-9999-8888',
    'google',
    'google_123456789'
);
----------------------------------------------------------------	