-- 025_memorial_bgm_tracks.sql
-- 추모관 배경음악 플레이리스트 (최대 10곡) + 재생 모드

CREATE TABLE IF NOT EXISTS memorial_room_bgm_tracks (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  room_id     INT NOT NULL,
  title       VARCHAR(200) NULL,
  file_url    VARCHAR(500) NOT NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  size_bytes  INT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_bgm_tracks_room (room_id),
  CONSTRAINT fk_bgm_tracks_room
    FOREIGN KEY (room_id) REFERENCES memorial_rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 방 단위 재생 설정
ALTER TABLE memorial_rooms
  ADD COLUMN IF NOT EXISTS bgm_playback_mode VARCHAR(20) NOT NULL DEFAULT 'sequential'
    COMMENT 'sequential|random|selected';

ALTER TABLE memorial_rooms
  ADD COLUMN IF NOT EXISTS bgm_selected_track_id INT NULL
    COMMENT 'selected 모드에서 재생할 track id';

-- 레거시 단일 BGM → 트랙 이관 (중복 방지)
INSERT INTO memorial_room_bgm_tracks (room_id, title, file_url, sort_order, created_at)
SELECT r.id, COALESCE(NULLIF(r.bgm_title, ''), '배경음악'), r.bgm_url, 0, NOW()
FROM memorial_rooms r
WHERE r.bgm_url IS NOT NULL
  AND r.bgm_url <> ''
  AND NOT EXISTS (
    SELECT 1 FROM memorial_room_bgm_tracks t WHERE t.room_id = r.id
  );
