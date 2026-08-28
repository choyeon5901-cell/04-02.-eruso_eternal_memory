-- 제사당 게스트 입장용 방번호(입장코드) · 서비스 타입을 알림에 저장
ALTER TABLE user_notices ADD COLUMN jesa_room_code VARCHAR(16) NULL AFTER room_id;
ALTER TABLE user_notices ADD COLUMN jesa_service_type VARCHAR(20) NULL AFTER jesa_room_code;
CREATE INDEX ix_user_notices_jesa_room_code ON user_notices (jesa_room_code);
