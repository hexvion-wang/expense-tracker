-- =====================================================================
-- 009_split.sql：分帳（別人要還我的錢）與待收款
-- 使用方式：Supabase 後台 → SQL Editor → New query → 貼上整份 → Run（008 之後執行）
--
-- * 支出可以填「別人要還的金額」shared_amount：報表只算「總額 − 別人要還」
--   帳戶餘額仍扣總額（刷卡的錢確實付出去了）
-- * 收到還款時，那筆「轉入」用 settles_id 連到原本的支出 → 算已收回
--   一筆支出只能連一筆還款；刪掉支出時，還款紀錄保留、只解除連結
-- =====================================================================

alter table public.transactions
  add column shared_amount numeric(12, 2) check (shared_amount > 0),
  add column settles_id uuid;

-- 只有支出能分帳，而且別人要還的不能超過總額
alter table public.transactions add constraint transactions_shared_check
  check (shared_amount is null or (kind = 'expense' and amount is not null and shared_amount <= amount));

-- 還款只能連到「自己的」紀錄，也不能連到自己
alter table public.transactions add constraint transactions_id_user_key unique (id, user_id);
alter table public.transactions add constraint transactions_settles_fk
  foreign key (settles_id, user_id) references public.transactions (id, user_id) on delete set null (settles_id);
alter table public.transactions add constraint transactions_settles_self_check
  check (settles_id is null or settles_id <> id);
create unique index transactions_settles_uidx on public.transactions (settles_id) where settles_id is not null;
