-- =====================================================================
-- 006_clear_raw_text.sql：通知原文解析完、用完就清掉
-- 使用方式：Supabase 後台 → SQL Editor → New query → 貼上整份 → Run（005 之後執行）
--
-- 銀行信、簡訊、截圖的原文（raw_text）只在「讀出金額」之前需要。
-- 之後只要這筆紀錄有了金額（自動解析成功，或你手動填好按儲存），
-- 資料庫就自動把原文清空，只留下金額、商家、時間、分類、帳戶。
-- 讀不到金額的紀錄會保留原文，讓你點進去對照著手動填；填好儲存後一樣會清掉。
-- =====================================================================

create or replace function public.clear_raw_text_()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.amount is not null then
    new.raw_text := null;
  end if;
  return new;
end;
$$;

revoke all on function public.clear_raw_text_() from public, anon, authenticated;

drop trigger if exists clear_raw_text on public.transactions;
create trigger clear_raw_text
  before insert or update on public.transactions
  for each row execute function public.clear_raw_text_();

-- 已經有金額的舊紀錄：原文一次清掉
update public.transactions
   set raw_text = null
 where amount is not null
   and raw_text is not null;
