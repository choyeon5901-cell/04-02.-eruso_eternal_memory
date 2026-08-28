-- 포인트·팩으로 구매한 사진 등록 슬롯 중 이미 사용(소진)한 수
-- 삭제해도 감소하지 않음 → 재등록 시 잔여에서 다시 차감
ALTER TABLE usage_counters
  ADD COLUMN photo_point_consumed INT NOT NULL DEFAULT 0
    COMMENT '포인트·팩 등록 슬롯 소진 수 (삭제해도 복구 안 됨)'
  AFTER photo_point_extra;

-- 기존 데이터 1회 보정 (현재 등록분 기준 하한)
UPDATE usage_counters uc
SET photo_point_consumed = LEAST(
  uc.photo_point_extra,
  GREATEST(
    0,
    (
      SELECT COUNT(*)
      FROM memorial_photos mp
      WHERE mp.room_id = uc.memorial_id
        AND mp.quota_source = 'points'
    )
    + GREATEST(
      0,
      (
        SELECT COUNT(*)
        FROM memorial_photos mp
        WHERE mp.room_id = uc.memorial_id
          AND (mp.quota_source IS NULL OR mp.quota_source = '' OR mp.quota_source = 'plan')
      ) - uc.photo_free_limit
    )
  )
);
