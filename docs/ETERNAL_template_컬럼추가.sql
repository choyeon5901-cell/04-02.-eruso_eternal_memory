-- memorial_rooms 테이블에 template 컬럼 추가
-- 템플릿 종류: classic(기본), modern, garden, minimalist

ALTER TABLE memorial_rooms
ADD COLUMN template VARCHAR(20) DEFAULT 'classic' NOT NULL;

-- 기존 데이터에 기본 템플릿 설정
UPDATE memorial_rooms 
SET template = 'classic'
WHERE template IS NULL;

-- 확인
SELECT id, title, template FROM memorial_rooms;
