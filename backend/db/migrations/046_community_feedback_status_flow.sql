-- 커뮤니티 의견 상태 흐름: 신청 → 검토중 → 접수 → 승인/반려 → 완료
-- status 를 VARCHAR 로 바꿔 accepted 추가, 적용예상일 컬럼

ALTER TABLE community_feedback
  MODIFY COLUMN status VARCHAR(20) NOT NULL DEFAULT 'pending'
    COMMENT 'pending=신청, reviewing=검토중, accepted=접수, approved=승인, applied=완료, rejected=반려';

ALTER TABLE community_feedback
  ADD COLUMN expected_at DATE NULL COMMENT '승인 시 적용 예상일';
