-- 게시판 공개 답변글 (운영자 답변)
ALTER TABLE community_feedback
  ADD COLUMN public_reply TEXT NULL
    COMMENT '게시판에 공개되는 운영 답변글'
  AFTER applied_note,
  ADD COLUMN replied_at DATETIME NULL
    COMMENT '답변글 등록·수정 시각'
  AFTER public_reply;

-- 기존 반려/운영 메모 중 공개 가능한 내용을 1회 이관 (AI 자동처리 문구 제외)
UPDATE community_feedback
SET
  public_reply = CASE
    WHEN applied_note IS NOT NULL AND TRIM(applied_note) <> '' THEN applied_note
    WHEN reviewer_note IS NOT NULL
      AND TRIM(reviewer_note) <> ''
      AND reviewer_note NOT LIKE '[AI 자동처리]%'
      THEN reviewer_note
    ELSE NULL
  END,
  replied_at = COALESCE(applied_at, reviewed_at, updated_at, created_at)
WHERE public_reply IS NULL
  AND (
    (applied_note IS NOT NULL AND TRIM(applied_note) <> '')
    OR (
      reviewer_note IS NOT NULL
      AND TRIM(reviewer_note) <> ''
      AND reviewer_note NOT LIKE '[AI 자동처리]%'
      AND status IN ('rejected', 'approved', 'applied', 'accepted', 'reviewing')
    )
  );
