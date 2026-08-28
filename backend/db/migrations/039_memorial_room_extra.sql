-- 추모관 추가 구매 슬롯 (ROOM_1 = 3,000원/개)
ALTER TABLE users
  ADD COLUMN memorial_room_extra INT NOT NULL DEFAULT 0
  COMMENT '유료 구매 추모관 슬롯(1개=1슬롯)' AFTER family_seat_extra;
