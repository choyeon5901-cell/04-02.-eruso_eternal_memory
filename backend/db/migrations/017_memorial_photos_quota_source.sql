-- 포인트로 등록한 사진은 요금제 횟수 한도에서 제외
-- MariaDB 10.x: IF NOT EXISTS 지원. 이미 있으면 경우 무시하고 진행하세요.
ALTER TABLE memorial_photos
  ADD COLUMN quota_source VARCHAR(16) NOT NULL DEFAULT 'plan';
