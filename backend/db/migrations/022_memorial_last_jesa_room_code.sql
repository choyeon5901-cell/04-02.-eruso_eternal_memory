-- 추모관별 최근 제사당 방번호 캐시 (알림 표시·게스트 자동입력용)
ALTER TABLE memorial_rooms ADD COLUMN last_jesa_room_code VARCHAR(16) NULL;
ALTER TABLE memorial_rooms ADD COLUMN last_jesa_service_type VARCHAR(20) NULL;
