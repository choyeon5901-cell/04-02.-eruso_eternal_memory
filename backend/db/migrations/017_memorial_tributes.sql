-- 추모 행위(촛불·향·꽃) 누적 카운트 (MySQL/MariaDB)
-- 이미 있으면 경우 Duplicate column 오류는 무시해도 됨
ALTER TABLE memorial_rooms ADD COLUMN tribute_candle_count  INT NOT NULL DEFAULT 0;
ALTER TABLE memorial_rooms ADD COLUMN tribute_incense_count INT NOT NULL DEFAULT 0;
ALTER TABLE memorial_rooms ADD COLUMN tribute_flower_count  INT NOT NULL DEFAULT 0;
