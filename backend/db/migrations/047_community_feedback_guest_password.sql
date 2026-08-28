-- 게시판 글쓰기: 작성자 이름 + 선택 비밀번호(해시)
ALTER TABLE community_feedback
  ADD COLUMN guest_password VARCHAR(255) NULL COMMENT '글 수정용 비밀번호 해시(선택)';
