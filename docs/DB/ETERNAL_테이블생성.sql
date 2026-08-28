CREATE DATABASE eruso_eternal_memory;
----------------------------------------------------------------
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
----------------------------------------------------------------	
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
----------------------------------------------------------------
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
----------------------------------------------------------------
CREATE TABLE timeline (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    deceased_id BIGINT,

    event_date DATE,
    title VARCHAR(255),
    description VARCHAR(200),

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (deceased_id) REFERENCES deceased(id)
);
----------------------------------------------------------------
CREATE TABLE family_access (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,

    deceased_id BIGINT,
    user_id BIGINT,

    role VARCHAR(50), -- owner, editor, viewer

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (deceased_id) REFERENCES deceased(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
);
----------------------------------------------------------------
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
----------------------------------------------------------------
CREATE INDEX idx_memories_deceased ON memories(deceased_id);
CREATE INDEX idx_deceased_owner ON deceased(owner_id);
----------------------------------------------------------------
;
USE eruso_eternal_memory;

CREATE TABLE ai_video_assets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    memorial_room_id INT NOT NULL,
    source_image_url VARCHAR(500),
    source_voice_url VARCHAR(500),
    generated_voice_url VARCHAR(500),
    generated_video_url VARCHAR(500),
    face_age_group VARCHAR(50),
    face_gender_hint VARCHAR(50),
    face_mood VARCHAR(50),
    selected_voice_profile VARCHAR(100),
    narration_text TEXT,
    subtitle_url VARCHAR(500),
    bgm_url VARCHAR(500),
    generation_status VARCHAR(30) DEFAULT 'pending',
    consent_checked BOOLEAN DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);