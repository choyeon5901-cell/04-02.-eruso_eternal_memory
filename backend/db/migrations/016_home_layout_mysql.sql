-- 016: 추모관 홈 레이아웃 템플릿 (MySQL)
-- monument | gallery | cathedral | funeral edition ids

ALTER TABLE memorial_rooms
  ADD COLUMN home_layout VARCHAR(50) NOT NULL DEFAULT 'monument';
