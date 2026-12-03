-- =====================================================================
-- 007_push_and_transfers.sql：iOS 27「收到通知時」自動記帳、轉入／轉出
-- 使用方式：Supabase 後台 → SQL Editor → New query → 貼上整份 → Run（006 之後執行）
--
-- * 新增來源「push」（App 推播通知）
-- * 紀錄新增「種類」：支出 expense／轉入 transfer_in／轉出 transfer_out
--   轉入、轉出不算支出，只影響帳戶餘額
-- * 帳戶餘額計算納入轉入、轉出
-- =====================================================================

alter table public.transactions drop constraint transactions_source_check;
alter table public.transactions add constraint transactions_source_check
  check (source in ('manual', 'applepay', 'sms', 'ocr', 'email', 'quick', 'push'));

alter table public.transactions add column kind text not null default 'expense'
  check (kind in ('expense', 'transfer_in', 'transfer_out'));

-- 帳戶餘額：期初 ＋ 校正 － 已確認的支出 － 轉出 ＋ 轉入
-- （轉出在等待配對時就先扣，因為錢已經離開這個帳戶）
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
                where t.account_id = a.id and t.amount is not null and t.kind = 'transfer_in'), 0)
    as balance
from public.accounts a;

revoke all on public.account_balances from anon;
grant select on public.account_balances to authenticated;

-- 投遞函式：與 004 相同，只是多接受 'push'
create or replace function public.ingest(p_token text, p_text text, p_source text default 'sms')
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_id   uuid;
begin
  if p_token is null or char_length(p_token) not between 32 and 128 then
    raise exception 'invalid token' using errcode = '28000';
  end if;
  if p_source is null or p_source not in ('applepay', 'sms', 'ocr', 'email', 'push') then
    raise exception 'invalid source' using errcode = '22023';
  end if;
  if p_text is null or char_length(btrim(p_text)) = 0 then
    raise exception 'empty text' using errcode = '22023';
  end if;

  update public.ingest_tokens
     set last_used_at = now()
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  returning user_id into v_user;

  if v_user is null then
    raise exception 'invalid token' using errcode = '28000';
  end if;

  if (select count(*) from public.transactions
       where user_id = v_user and source <> 'manual' and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too many requests' using errcode = '54000';
  end if;

  insert into public.transactions (user_id, status, source, raw_text)
  values (v_user, 'pending', p_source, left(btrim(p_text), 4000))
  returning id into v_id;

  return json_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.ingest(text, text, text) from public;
grant execute on function public.ingest(text, text, text) to anon, authenticated;
