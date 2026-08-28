-- 041_site_page_visits_referrer.sql
-- 유입 경로(referrer) · 기기/채널(pc|mobile|app)
ALTER TABLE site_page_visits
  ADD COLUMN referrer VARCHAR(500) NULL AFTER user_agent,
  ADD COLUMN channel VARCHAR(16) NULL AFTER referrer;
