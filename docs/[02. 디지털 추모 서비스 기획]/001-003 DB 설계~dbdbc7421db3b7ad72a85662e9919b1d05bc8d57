001-003 DB 설계

============================================================================
■ 전체 구조 개요

핵심은 4가지 축이야:

👤 사용자 (User)
🕊️ 고인 (Deceased)
📦 추모 콘텐츠 (Memory)
👪 관계/공유 (Access & Family)
============================================================================
============================================================================
■ ERD 개념 구조

User
 ├── Deceased (고인)
 │      ├── Memory (사진/영상/음성/텍스트)
 │      ├── AI_Profile (성격/말투/데이터)
 │      └── Timeline (연대기)
 │
 ├── Family (공유 사용자)
 └── Subscription (결제)
============================================================================
============================================================================
■ 테이블 설계 (핵심)

CREATE DATABASE eruso_eternal_memory;

CREATE TABLE users (
		id BIGINT AUTO_INCREMENT PRIMARY KEY,
		email VARCHAR(255) UNIQUE,
		password VARCHAR(255),
		name VARCHAR(100),
		phone VARCHAR(20),

		provider VARCHAR(50), -- google, kakao 등
		provider_id VARCHAR(255),

		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);
	
	
CREATE TABLE deceased (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    owner_id BIGINT,

    name VARCHAR(100),
    birth_date DATE,
    death_date DATE,

    profile_image TEXT,
    introduction TEXT,

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (owner_id) REFERENCES users(id)
);	



CREATE TABLE ai_profiles (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    deceased_id BIGINT,

    voice_style VARCHAR(100),
    personality TEXT,
    speaking_style TEXT,

    data_json JSON,

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (deceased_id) REFERENCES deceased(id)
);


CREATE TABLE timeline (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    deceased_id BIGINT,

    event_date DATE,
    title VARCHAR(255),
    description TEXT,

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (deceased_id) REFERENCES deceased(id)
);


CREATE TABLE family_access (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,

    deceased_id BIGINT,
    user_id BIGINT,

    role VARCHAR(50), -- owner, editor, viewer

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (deceased_id) REFERENCES deceased(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
);


CREATE TABLE subscriptions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT,

    plan VARCHAR(50),
    status VARCHAR(50),

    started_at DATETIME,
    expired_at DATETIME,

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id)
);


CREATE INDEX idx_memories_deceased ON memories(deceased_id);
CREATE INDEX idx_deceased_owner ON deceased(owner_id);

deleted_at DATETIME;

SHOW DATABASES;
SHOW tables;	
USE eruso_eternal_memory;
============================================================================











