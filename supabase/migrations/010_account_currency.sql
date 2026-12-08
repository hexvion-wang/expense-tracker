-- =====================================================================
-- 010_account_currency.sql：帳戶幣別（台幣 TWD／美金 USD）
-- 使用方式：Supabase 後台 → SQL Editor → New query → 貼上整份 → Run（009 之後執行）
--
-- * 帳戶的開帳餘額、餘額校正、記在這個帳戶的紀錄，金額都用帳戶的幣別
-- * 餘額 view 不用改：同一個帳戶的金額本來就是同一種幣別
-- * 既有帳戶預設台幣，不會改到任何金額
-- =====================================================================

alter table public.accounts
  add column if not exists currency text not null default 'TWD' check (currency in ('TWD', 'USD'));
