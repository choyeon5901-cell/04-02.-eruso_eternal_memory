-- 커뮤니티 의견을 게시판별로 분리
-- user: 추모서비스사용자(앱·로그인 웹) / homepage: 홈페이지 접수

ALTER TABLE community_feedback
  ADD COLUMN board VARCHAR(20) NOT NULL DEFAULT 'homepage'
    COMMENT 'user=추모서비스사용자, homepage=홈페이지 접수';

CREATE INDEX idx_community_feedback_board ON community_feedback (board);
