-- 공개 게시판 목록: board + 공개여부 + id 역순 페이징
CREATE INDEX idx_community_feedback_public_list
  ON community_feedback (board, is_public, id);

-- 분류 필터 목록
CREATE INDEX idx_community_feedback_public_cat
  ON community_feedback (board, is_public, category, id);
