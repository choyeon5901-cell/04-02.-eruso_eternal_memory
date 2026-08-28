-- 공개추모관 좌측 소개(description) 글자수 제한
-- 전체화면·사진 확대 시 하단 잘림 방지 → VARCHAR(200)

UPDATE memorial_rooms
SET description = LEFT(description, 200)
WHERE description IS NOT NULL
  AND CHAR_LENGTH(description) > 200;

ALTER TABLE memorial_rooms
  MODIFY COLUMN description VARCHAR(200) NULL
  COMMENT '공개화면 좌측 소개 (최대 200자)';
