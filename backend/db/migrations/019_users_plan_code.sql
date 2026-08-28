-- 019_users_plan_code.sql
-- users에 현재 요금제 캐시 컬럼 (조회 편의). 정본은 user_subscriptions.

ALTER TABLE users
  ADD COLUMN plan_code VARCHAR(20) NULL DEFAULT 'FREE'
    COMMENT '현재 요금제 캐시 FREE|PRESERVE|SHARE|ETERNAL (정본: user_subscriptions)'
  AFTER role;

-- 활성 구독 기준으로 백필
UPDATE users u
LEFT JOIN (
  SELECT us.user_id, us.plan_code
  FROM user_subscriptions us
  INNER JOIN (
    SELECT user_id, MAX(id) AS max_id
    FROM user_subscriptions
    WHERE status = 'active' AND expires_at > UTC_TIMESTAMP()
    GROUP BY user_id
  ) latest ON latest.max_id = us.id
) active ON active.user_id = u.id
SET u.plan_code = COALESCE(active.plan_code, 'FREE');

CREATE INDEX idx_users_plan_code ON users (plan_code);
