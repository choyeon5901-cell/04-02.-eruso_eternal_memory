-- =============================================================
-- 024_point_wallet_paid_bonus.sql
-- PRD 2026-08-07: 유상(충전) / 무상(보너스) 포인트 분리
-- balance = paid_balance + bonus_balance (총잔액 유지)
-- =============================================================

SET NAMES utf8mb4;

ALTER TABLE point_wallets
  ADD COLUMN IF NOT EXISTS paid_balance  INT NOT NULL DEFAULT 0
    COMMENT '유상 충전 잔액 (환불 대상 가능)' AFTER balance,
  ADD COLUMN IF NOT EXISTS bonus_balance INT NOT NULL DEFAULT 0
    COMMENT '무상/이벤트 잔액 (환불 비대상)' AFTER paid_balance;

-- 기존 잔액은 유상으로 이관 (보수적: 환불 가능으로 취급)
UPDATE point_wallets
SET paid_balance = GREATEST(balance, 0),
    bonus_balance = 0
WHERE paid_balance = 0 AND bonus_balance = 0 AND balance > 0;

ALTER TABLE point_transactions
  ADD COLUMN IF NOT EXISTS wallet_kind VARCHAR(10) NULL DEFAULT NULL
    COMMENT 'paid | bonus | mixed — 충전/차감 속성' AFTER amount;
