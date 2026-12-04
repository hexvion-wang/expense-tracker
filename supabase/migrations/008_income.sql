-- =====================================================================
-- 008_income.sql：收入（例如薪水）與收入規則
-- 使用方式：Supabase 後台 → SQL Editor → New query → 貼上整份 → Run（007 之後執行）
--
-- * 紀錄的「種類」新增 income（收入）：不算支出，計入帳戶餘額
-- * 收入規則：指定帳戶的入帳達到門檻金額 → 記成收入（例如：富邦活存 ≥ NT$ 30,000 → 薪水）
-- =====================================================================

alter table public.transactions drop constraint transactions_kind_check;
alter table public.transactions add constraint transactions_kind_check
  check (kind in ('expense', 'transfer_in', 'transfer_out', 'income'));

-- 帳戶餘額：期初 ＋ 校正 － 已確認的支出 － 轉出 ＋ 轉入 ＋ 收入
create or replace view public.account_balances with (security_invoker = true) as
select
  a.id,
  a.opening_balance
    + coalesce((select sum(j.amount) from public.account_adjustments j where j.account_id = a.id), 0)
    - coalesce((select sum(t.amount) from public.transactions t
                where t.account_id = a.id and t.amount is not null
                  and t.kind = 'expense' and t.status = 'confirmed'), 0)
    - coalesce((select sum(t.amount) from public.transactions t
                where t.account_id = a.id and t.amount is not null and t.kind = 'transfer_out'), 0)
    + coalesce((select sum(t.amount) from public.transactions t
                where t.account_id = a.id and t.amount is not null and t.kind in ('transfer_in', 'income')), 0)
    as balance
from public.accounts a;

revoke all on public.account_balances from anon;
grant select on public.account_balances to authenticated;

-- 收入規則
create table public.income_rules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id  uuid not null,
  min_amount  numeric(14, 2) not null check (min_amount > 0),
  label       text not null default '薪水' check (char_length(label) between 1 and 20),
  enabled     boolean not null default true,
  created_at  timestamptz not null default now(),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);

alter table public.income_rules enable row level security;
create policy "own income rules" on public.income_rules
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
