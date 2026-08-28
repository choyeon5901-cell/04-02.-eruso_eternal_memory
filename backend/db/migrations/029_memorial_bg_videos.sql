-- =============================================================
-- 029_memorial_bg_videos.sql
-- 추모관 배경영상 멀티 슬롯 (요금제 videos 한도: 1/1/2/3)
-- 공개 재생은 활성 클립 → memorial_rooms.bg_video_* 동기화
-- =============================================================
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS memorial_room_bg_videos (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  room_id         INT NOT NULL,
  title           VARCHAR(200) NULL,
  file_url        VARCHAR(500) NULL,
  poster_url      VARCHAR(500) NULL,
  duration_sec    VARCHAR(20) NULL,
  size_bytes      INT NULL,
  status          VARCHAR(20) NOT NULL DEFAULT 'none'
                  COMMENT 'none|processing|ready|failed',
  is_active       TINYINT(1) NOT NULL DEFAULT 0,
  sort_order      INT NOT NULL DEFAULT 0,
  error_message   VARCHAR(500) NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_bg_videos_room (room_id),
  INDEX idx_bg_videos_room_active (room_id, is_active),
  CONSTRAINT fk_bg_videos_room
    FOREIGN KEY (room_id) REFERENCES memorial_rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 레거시 단일 배경영상 → 트랙 이관
INSERT INTO memorial_room_bg_videos
  (room_id, title, file_url, poster_url, duration_sec, size_bytes, status, is_active, sort_order, created_at)
SELECT
  r.id,
  '배경영상',
  r.bg_video_url,
  r.bg_video_poster_url,
  r.bg_video_duration,
  r.bg_video_size_bytes,
  COALESCE(NULLIF(r.bg_video_status, ''), 'none'),
  1,
  0,
  COALESCE(r.bg_video_uploaded_at, NOW())
FROM memorial_rooms r
WHERE r.bg_video_url IS NOT NULL
  AND r.bg_video_url <> ''
  AND NOT EXISTS (
    SELECT 1 FROM memorial_room_bg_videos t WHERE t.room_id = r.id
  );
