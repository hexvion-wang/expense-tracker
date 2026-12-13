import { supabase } from './supabase'
import type { Account, Category, IncomeRule, Rule, Transaction, TransactionInput } from './types'
import { findIncomeRule } from './incomeRules'
import { findRule } from './rules'
import { matchAccount, parseBankCategory, parseText } from './parser'
import { classifyNotice, isCardPaymentNotice, isEmptyNotice, matchNoticeAccount, parseBalanceAfter, type NoticeKind } from './notice'
import { generateToken, sha256Hex } from './tokens'
import type { Adjustment } from './accountHistory'

const db = () => supabase!

const TX_COLUMNS = 'id, amount, currency, merchant, note, category_id, source, status, raw_text, occurred_at, account_id, kind'
// 分帳欄位（009_split.sql）：還沒執行 009 時讀不到，App 改用舊欄位照常運作、隱藏分帳功能
const SPLIT_COLUMNS = ', shared_amount, settles_id'
let splitReady: boolean | null = null
/** 資料庫是否已有分帳欄位（第一次讀取紀錄後才知道） */
export const isSplitReady = () => splitReady === true
const isMissingSplitColumn = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42703' || e.code === 'PGRST204') && /shared_amount|settles_id/.test(e.message ?? '')

type TxRow = Record<string, unknown>
const toTx = (t: TxRow) => ({
  ...t,
  amount: t.amount == null ? null : Number(t.amount),
  shared_amount: t.shared_amount == null ? null : Number(t.shared_amount),
}) as unknown as Transaction

/** 讀取紀錄：先試含分帳欄位，資料庫還沒有這些欄位時改用舊欄位 */
async function selectTx(run: (cols: string) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>): Promise<Transaction[]> {
  if (splitReady !== false) {
    const r = await run(TX_COLUMNS + SPLIT_COLUMNS)
    if (!r.error) { splitReady = true; return ((r.data ?? []) as TxRow[]).map(toTx) }
    if (!isMissingSplitColumn(r.error)) throw r.error
    splitReady = false
  }
  const r = await run(TX_COLUMNS)
  if (r.error) throw r.error
  return ((r.data ?? []) as TxRow[]).map(toTx)
}

export async function listCategories(): Promise<Category[]> {
  const { data, error } = await db().from('categories').select('id, name, icon, monthly_budget, sort_order').order('sort_order')
  if (error) throw error
  return (data ?? []).map((c) => ({ ...c, monthly_budget: c.monthly_budget == null ? null : Number(c.monthly_budget) }))
}

export async function listTransactions(start: string, end: string): Promise<Transaction[]> {
  // Postgres 的 numeric 會以字串傳回，toTx 會轉成數字
  return selectTx((cols) => db().from('transactions').select(cols)
    .gte('occurred_at', start).lt('occurred_at', end).order('occurred_at', { ascending: false }))
}

export async function saveTransaction(input: TransactionInput, id?: string): Promise<void> {
  // 手動填好金額的交易，一律視為已確認
  const kind = input.kind ?? 'expense'
  // 轉入／轉出不記分類與商家
  const row: Record<string, unknown> = { ...input, kind, ...(kind !== 'expense' ? { category_id: null, merchant: null, shared_amount: null } : {}), status: input.amount != null ? 'confirmed' : 'pending' }
  // 還沒執行 009 時不送分帳欄位，避免整筆存不進去
  if (!isSplitReady()) delete row.shared_amount
  const { error } = id
    ? await db().from('transactions').update(row).eq('id', id)
    : await db().from('transactions').insert({ ...row, source: 'manual' })
  if (error) throw error
}

export async function deleteTransaction(id: string): Promise<void> {
  const { error } = await db().from('transactions').delete().eq('id', id)
  if (error) throw error
}

export async function saveCategory(c: Pick<Category, 'name' | 'icon' | 'monthly_budget'>, id?: string, sortOrder?: number): Promise<void> {
  const { error } = id
    ? await db().from('categories').update(c).eq('id', id)
    : await db().from('categories').insert({ ...c, sort_order: sortOrder ?? 99 })
  if (error) throw error.code === '23505' ? new Error('已經有同名的分類') : error
}

export async function deleteCategory(id: string): Promise<void> {
  const { error } = await db().from('categories').delete().eq('id', id)
  if (error) throw error
}

// ---------- 資產帳戶 ----------
const num = (v: unknown) => (v == null ? 0 : Number(v))

export async function listAccounts(): Promise<Account[]> {
  const [{ data, error }, { data: balances, error: e2 }] = await Promise.all([
    db().from('accounts').select('id, name, type, institution, last4, opening_balance, note, sort_order, archived').order('sort_order'),
    db().from('account_balances').select('id, balance'),
  ])
  if (error) throw error
  if (e2) throw e2
  return (data ?? []).map((a) => ({
    ...a,
    opening_balance: num(a.opening_balance),
    balance: num(balances?.find((b) => b.id === a.id)?.balance ?? a.opening_balance),
  }))
}

export type AccountInput = Pick<Account, 'name' | 'type' | 'institution' | 'last4' | 'opening_balance' | 'note' | 'archived'>

export async function saveAccount(a: AccountInput, id?: string, sortOrder?: number): Promise<void> {
  const { error } = id
    ? await db().from('accounts').update(a).eq('id', id)
    : await db().from('accounts').insert({ ...a, sort_order: sortOrder ?? 99 })
  if (error) throw error.code === '23505' ? new Error('已經有同名的帳戶') : error.code === '23514' ? new Error('內容含有不允許的資料（例如完整卡號或帳號）') : error
}

export async function deleteAccount(id: string): Promise<void> {
  const { error } = await db().from('accounts').delete().eq('id', id)
  if (error) throw error
}

/** 單一帳戶明細用：這個帳戶的所有紀錄和餘額校正 */
export async function listAccountActivity(accountId: string): Promise<{ transactions: Transaction[]; adjustments: Adjustment[] }> {
  const transactions = await selectTx((cols) => db().from('transactions').select(cols)
    .eq('account_id', accountId).order('occurred_at', { ascending: true }).limit(5000))
  const { data, error } = await db().from('account_adjustments').select('id, amount, note, occurred_at')
    .eq('account_id', accountId).order('occurred_at', { ascending: true })
  if (error) throw error
  const adjustments = (data ?? []).map((j) => ({ ...j, amount: Number(j.amount) })) as Adjustment[]
  return { transactions, adjustments }
}

export async function addAdjustment(accountId: string, amount: number, note: string | null): Promise<void> {
  const { error } = await db().from('account_adjustments').insert({ account_id: accountId, amount, note })
  if (error) throw error
}

// ---------- 規則 ----------
export async function listRules(): Promise<Rule[]> {
  const { data, error } = await db().from('rules')
    .select('id, match_type, pattern, category_id, account_id, note_template, priority, enabled, created_at')
    .order('priority', { ascending: false }).order('created_at')
  if (error) throw error
  return data ?? []
}

export type RuleInput = Pick<Rule, 'match_type' | 'pattern' | 'category_id' | 'account_id' | 'note_template' | 'priority' | 'enabled'>

export async function saveRule(r: RuleInput, id?: string): Promise<void> {
  const { error } = id ? await db().from('rules').update(r).eq('id', id) : await db().from('rules').insert(r)
  if (error) throw error
}

export async function deleteRule(id: string): Promise<void> {
  const { error } = await db().from('rules').delete().eq('id', id)
  if (error) throw error
}

/** 對「未分類」的紀錄套用規則（不會覆蓋你自己選過的分類）；回傳更新筆數 */
export async function applyRulesToUncategorized(rules: Rule[]): Promise<number> {
  const txs = await listAllTransactions()
  let updated = 0
  for (const t of txs.filter((x) => x.category_id == null && (x.kind ?? 'expense') === 'expense')) {
    const r = findRule(rules, t.merchant, t.raw_text)
    if (!r) continue
    const patch: Partial<Transaction> = { category_id: r.category_id }
    if (r.account_id && !t.account_id) patch.account_id = r.account_id
    if (r.note_template && !t.note) patch.note = r.note_template
    const { error } = await db().from('transactions').update(patch).eq('id', t.id)
    if (error) throw error
    updated++
  }
  return updated
}

// ---------- 匯出／備份 ----------
/** 分批讀取整張表（Supabase 一次最多回傳 1000 筆） */
export async function fetchAll(table: string, columns = '*'): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = []
  const size = 1000
  for (let from = 0; ; from += size) {
    const { data, error } = await db().from(table).select(columns).order('id').range(from, from + size - 1)
    if (error) throw error
    out.push(...((data ?? []) as unknown as Record<string, unknown>[]))
    if (!data || data.length < size) return out
  }
}

export const BACKUP_TABLES = ['categories', 'accounts', 'account_adjustments', 'rules', 'transactions'] as const

export async function fetchBackupData(): Promise<Record<string, unknown[]>> {
  const entries = await Promise.all(BACKUP_TABLES.map(async (t) => [t, await fetchAll(t)] as const))
  return Object.fromEntries(entries)
}

export async function listAllTransactions(): Promise<Transaction[]> {
  try {
    if (splitReady !== false) return (await fetchAll('transactions', TX_COLUMNS + SPLIT_COLUMNS)).map(toTx)
  } catch (e) {
    if (!isMissingSplitColumn(e as { code?: string; message?: string })) throw e
    splitReady = false
  }
  return (await fetchAll('transactions', TX_COLUMNS)).map(toTx)
}

// ---------- 自動記帳：處理捷徑、Email、推播送進來的紀錄 ----------
export interface ProcessResult {
  confirmed: number // 新增的支出
  merged: number // 和既有紀錄合併
  transfers: number // 轉入／轉出
  uncategorized: number // 新增但待分類
  needsReview: number // 轉出找不到對應入帳，等你確認
  ignored: number // 廣告、外幣等，已刪除
  emptyNotices: number // 捷徑沒有帶到通知內容，留在待確認
  income: number // 符合收入規則的入帳
  failed: number // 讀不到金額，留在待確認
}

const DUP_WINDOW_MS = 15 * 60_000
const PAIR_WINDOW_MS = 30 * 60_000
export const PAIRING_NOTE = '⏳ 等待配對（自己帳戶互轉會自動完成）'
export const PAIRED_NOTE = '↔ 自己帳戶互轉'
export const EMPTY_NOTICE_NOTE = '⚠️ 捷徑沒有帶到通知內容（只有標題或空白），請看下方原始內容，並告訴 Claude'
export const UNPAIRED_NOTE = '⚠️ 這筆轉出沒有對應的入帳：轉給別人（例如還朋友錢）請選「支出」並選分類；不是的話選「轉出（不算支出）」，再按儲存'

const near = (iso: string, ms: number) => {
  const at = new Date(iso).getTime()
  return [new Date(at - ms).toISOString(), new Date(at + ms).toISOString()] as const
}

/** 解讀「還沒有金額」的自動紀錄，並處理轉帳配對 */
export async function processPending(rules: Rule[], accounts: Account[], categories: Category[], incomeRules: IncomeRule[] = []): Promise<ProcessResult> {
  const { data, error } = await db().from('transactions').select(TX_COLUMNS)
    .eq('status', 'pending').is('amount', null).neq('source', 'manual')
    .order('occurred_at', { ascending: true }).limit(200)
  if (error) throw error
  const r: ProcessResult = { confirmed: 0, merged: 0, transfers: 0, uncategorized: 0, needsReview: 0, ignored: 0, emptyNotices: 0, income: 0, failed: 0 }

  for (const t of (data ?? []) as Transaction[]) {
    const text = t.raw_text ?? ''
    const kind: NoticeKind = t.source === 'push' ? classifyNotice(text) : isCardPaymentNotice(text) ? 'ignore' : 'expense'
    if (kind === 'ignore') {
      if (isEmptyNotice(text)) {
        // 捷徑沒有帶到通知內容：不刪，留在待確認並保留原文，方便看出捷徑實際送了什麼
        if (t.note !== EMPTY_NOTICE_NOTE) await mustOk(db().from('transactions').update({ note: EMPTY_NOTICE_NOTE }).eq('id', t.id))
        r.emptyNotices++
        continue
      }
      // 廣告、外幣、無關通知：整筆刪除，不保留原文
      await mustOk(db().from('transactions').delete().eq('id', t.id))
      r.ignored++
      continue
    }
    // 以「收到的時間」為基準解讀日期（而不是打開 App 的時間）
    const p = parseText(text, t.source, new Date(t.occurred_at))
    if (p.amount == null) { r.failed++; continue }
    if (p.currency !== 'TWD') {
      // 外幣：先記下商家與原幣金額，台幣金額等帳單出來再手動填
      if (!t.note) await mustOk(db().from('transactions').update({ merchant: p.merchant, note: `外幣 ${p.currency} ${p.amount}，請填入台幣金額` }).eq('id', t.id))
      r.failed++
      continue
    }
    const occurredAt = p.occurredAt ?? t.occurred_at
    const rule = kind === 'expense' ? findRule(rules, p.merchant, text) : null
    const accountId = rule?.account_id ?? matchAccount(text, accounts) ?? matchNoticeAccount(text, kind, accounts)

    if (kind !== 'expense') {
      // 轉入／轉出：不記對象或商家（避免存到別人的姓名）
      const [from, to] = near(occurredAt, DUP_WINDOW_MS)
      let dupQ = db().from('transactions').select('id').eq('kind', kind).eq('amount', p.amount).neq('id', t.id).gte('occurred_at', from).lt('occurred_at', to)
      dupQ = accountId ? dupQ.eq('account_id', accountId) : dupQ.is('account_id', null)
      const { data: same, error: e1 } = await dupQ.limit(1)
      if (e1) throw e1
      if (same?.length) {
        await mustOk(db().from('transactions').delete().eq('id', t.id))
        r.merged++
        continue
      }
      // 入帳符合收入規則（例如富邦活存 ≥ 門檻）→ 記成收入
      const income = kind === 'transfer_in' ? findIncomeRule(incomeRules, accountId, p.amount) : null
      await mustOk(db().from('transactions').update({
        amount: p.amount, kind: income ? 'income' : kind, account_id: accountId, merchant: null, category_id: null, raw_text: null, occurred_at: occurredAt,
        status: kind === 'transfer_out' ? 'pending' : 'confirmed',
        note: income ? income.label : kind === 'transfer_out' ? PAIRING_NOTE : null,
      }).eq('id', t.id))
      if (income) r.income++
      else r.transfers++
      continue
    }

    // 支出：分類依序用你的規則 → 銀行信件的消費類別（同名時）→ 留空＝待分類
    const categoryId = rule?.category_id ?? categories.find((c) => c.name === parseBankCategory(text))?.id ?? null
    const note = rule?.note_template ?? null
    let finalAccount = accountId

    // 15 分鐘內同金額的支出 → 自動合併：補上對方缺少的資訊，刪掉這筆
    const [from, to] = near(occurredAt, DUP_WINDOW_MS)
    const { data: dups, error: e2 } = await db().from('transactions').select(TX_COLUMNS)
      .eq('kind', 'expense').eq('amount', p.amount).eq('status', 'confirmed').neq('id', t.id)
      .gte('occurred_at', from).lt('occurred_at', to).order('occurred_at').limit(1)
    if (e2) throw e2
    const dup = (dups?.[0] ?? null) as Transaction | null
    if (dup) {
      const fill: Partial<Transaction> = {}
      if (!dup.merchant && p.merchant) fill.merchant = p.merchant
      if (!dup.account_id && accountId) fill.account_id = accountId
      if (!dup.category_id && categoryId) fill.category_id = categoryId
      if (!dup.note && note) fill.note = note
      if (Object.keys(fill).length) await mustOk(db().from('transactions').update(fill).eq('id', dup.id))
      await mustOk(db().from('transactions').delete().eq('id', t.id))
      finalAccount = dup.account_id ?? accountId
      r.merged++
    } else {
      await mustOk(db().from('transactions').update({
        amount: p.amount, merchant: p.merchant, category_id: categoryId, account_id: accountId, note,
        occurred_at: occurredAt, status: 'confirmed', kind: 'expense', raw_text: null,
      }).eq('id', t.id))
      r.confirmed++
      if (!categoryId) r.uncategorized++
    }

    // LINE 錢包「付款後餘額」→ 校正電子錢包餘額（只記差額，不把餘額數字寫進備註）
    const balanceAfter = parseBalanceAfter(text)
    const acc = accounts.find((a) => a.id === finalAccount)
    if (balanceAfter != null && acc?.type === 'e_wallet') {
      const { data: b, error: e3 } = await db().from('account_balances').select('balance').eq('id', acc.id).single()
      if (e3) throw e3
      const delta = Math.round((balanceAfter - Number(b?.balance ?? 0)) * 100) / 100
      if (Math.abs(delta) >= 0.01) await addAdjustment(acc.id, delta, 'LINE 錢包餘額同步')
    }
  }

  r.needsReview = await pairTransfers()
  return r
}

/**
 * 轉出配對：30 分鐘內自己另一個帳戶有同金額入帳 → 自己互轉，自動完成；
 * 超過 30 分鐘仍找不到 → 標記讓你確認（可能是轉給別人）。回傳待確認筆數。
 */
async function pairTransfers(): Promise<number> {
  const { data: outs, error } = await db().from('transactions').select(TX_COLUMNS)
    .eq('kind', 'transfer_out').eq('status', 'pending').limit(100)
  if (error) throw error
  let review = 0
  for (const out of (outs ?? []) as Transaction[]) {
    if (out.amount == null) continue
    const [from, to] = near(out.occurred_at, PAIR_WINDOW_MS)
    const { data: ins, error: e1 } = await db().from('transactions').select('id, account_id, note')
      .eq('kind', 'transfer_in').eq('amount', out.amount).gte('occurred_at', from).lt('occurred_at', to).limit(10)
    if (e1) throw e1
    const match = (ins ?? []).find((i) => i.note !== PAIRED_NOTE && !isRepaymentNote(i.note) && (!out.account_id || i.account_id !== out.account_id))
    if (match) {
      await mustOk(db().from('transactions').update({ note: PAIRED_NOTE }).eq('id', match.id))
      await mustOk(db().from('transactions').update({ note: PAIRED_NOTE, status: 'confirmed' }).eq('id', out.id))
    } else if (Date.now() - new Date(out.occurred_at).getTime() > PAIR_WINDOW_MS) {
      if (out.note !== UNPAIRED_NOTE) await mustOk(db().from('transactions').update({ note: UNPAIRED_NOTE }).eq('id', out.id))
      review++
    }
  }
  return review
}

async function mustOk(q: PromiseLike<{ error: unknown }>): Promise<void> {
  const { error } = await q
  if (error) throw error
}

// ---------- 捷徑 token ----------
export interface IngestToken { id: string; label: string; created_at: string; last_used_at: string | null }

export async function listTokens(): Promise<IngestToken[]> {
  const { data, error } = await db().from('ingest_tokens').select('id, label, created_at, last_used_at').order('created_at')
  if (error) throw error
  return data ?? []
}

/** 產生新 token：回傳原始 token（只會顯示這一次），資料庫只存雜湊 */
export async function createToken(label: string): Promise<string> {
  const token = generateToken()
  const { error } = await db().from('ingest_tokens').insert({ label, token_hash: await sha256Hex(token) })
  if (error) throw error
  return token
}

export async function revokeToken(id: string): Promise<void> {
  const { error } = await db().from('ingest_tokens').delete().eq('id', id)
  if (error) throw error
}

/** 所有月份裡需要你處理的紀錄：待確認（pending），以及沒有分類的支出 */
export async function listNeedsAttention(): Promise<Transaction[]> {
  const [pending, uncategorized] = await Promise.all([
    selectTx((cols) => db().from('transactions').select(cols).eq('status', 'pending').order('occurred_at', { ascending: false }).limit(200)),
    selectTx((cols) => db().from('transactions').select(cols).eq('status', 'confirmed').eq('kind', 'expense').is('category_id', null)
      .order('occurred_at', { ascending: false }).limit(200)),
  ])
  return [...pending, ...uncategorized]
}

export const isUncategorized = (t: Transaction) => t.status === 'confirmed' && (t.kind ?? 'expense') === 'expense' && !t.category_id
/** 待確認：讀不到金額、外幣、可能重複的支出，以及找不到對應入帳的轉出（等待配對中的不算） */
export const needsReview = (t: Transaction) => t.status === 'pending' && ((t.kind ?? 'expense') === 'expense' || t.note === UNPAIRED_NOTE)

// ---------- 收入規則 ----------
export async function listIncomeRules(): Promise<IncomeRule[]> {
  const { data, error } = await db().from('income_rules').select('id, account_id, min_amount, label, enabled, created_at').order('created_at')
  if (error) throw error
  return (data ?? []).map((r) => ({ ...r, min_amount: Number(r.min_amount) }))
}

export type IncomeRuleInput = Pick<IncomeRule, 'account_id' | 'min_amount' | 'label' | 'enabled'>

export async function saveIncomeRule(r: IncomeRuleInput, id?: string): Promise<void> {
  const { error } = id ? await db().from('income_rules').update(r).eq('id', id) : await db().from('income_rules').insert(r)
  if (error) throw error
}

export async function deleteIncomeRule(id: string): Promise<void> {
  const { error } = await db().from('income_rules').delete().eq('id', id)
  if (error) throw error
}

/** 把過去符合收入規則的「轉入」改成收入；已配對成自己互轉的不動。回傳更新筆數 */
export async function applyIncomeRulesToPast(rules: IncomeRule[]): Promise<number> {
  const { data, error } = await db().from('transactions').select(TX_COLUMNS).eq('kind', 'transfer_in').limit(1000)
  if (error) throw error
  let n = 0
  for (const t of (data ?? []) as Transaction[]) {
    if (t.note === PAIRED_NOTE || isRepaymentNote(t.note) || t.amount == null) continue
    const rule = findIncomeRule(rules, t.account_id, Number(t.amount))
    if (!rule) continue
    await mustOk(db().from('transactions').update({ kind: 'income', note: rule.label }).eq('id', t.id))
    n++
  }
  return n
}

// ---------- 分帳：待收款 ----------
export const REPAYMENT_PREFIX = '🤝 分帳還款'
export const isRepaymentNote = (note: string | null | undefined) => !!note?.startsWith(REPAYMENT_PREFIX)
const repaymentNote = (expense: Transaction) => `${REPAYMENT_PREFIX}：${expense.merchant ?? '分帳'}`

/** 還沒收回的分帳支出（所有月份，新到舊）；還沒執行 009 時回傳空清單 */
export async function listReceivables(): Promise<Transaction[]> {
  if (splitReady === false) return []
  const [shared, links] = await Promise.all([
    db().from('transactions').select(TX_COLUMNS + SPLIT_COLUMNS).not('shared_amount', 'is', null)
      .order('occurred_at', { ascending: false }).limit(500),
    db().from('transactions').select('settles_id').not('settles_id', 'is', null).limit(1000),
  ])
  for (const r of [shared, links]) {
    if (isMissingSplitColumn(r.error)) { splitReady = false; return [] }
    if (r.error) throw r.error
  }
  splitReady = true
  const settled = new Set((links.data ?? []).map((l) => (l as { settles_id: string }).settles_id))
  return ((shared.data ?? []) as unknown as TxRow[]).map(toTx).filter((t) => !settled.has(t.id))
}

/**
 * 可能是這筆分帳還款的「轉入」：支出前一天之後、還沒連到其他支出、不是自己帳戶互轉。
 * 金額剛好等於待收金額的排最前面。
 */
export async function listRepaymentCandidates(expense: Transaction): Promise<Transaction[]> {
  const from = new Date(new Date(expense.occurred_at).getTime() - 86_400_000).toISOString()
  const rows = await selectTx((cols) => db().from('transactions').select(cols)
    .eq('kind', 'transfer_in').is('settles_id', null).gte('occurred_at', from)
    .order('occurred_at', { ascending: true }).limit(100))
  const want = expense.shared_amount ?? 0
  return rows
    .filter((t) => t.note !== PAIRED_NOTE && !isRepaymentNote(t.note))
    .sort((a, b) => Number(b.amount === want) - Number(a.amount === want))
    .slice(0, 20)
}

const repaymentError = (e: { code?: string }) =>
  e.code === '23505' ? new Error('這筆分帳已經記過還款了') : (e as Error)

/** 錢已經自動記成一筆轉入：把它連到這筆分帳支出（不會重複加餘額） */
export async function linkRepayment(expense: Transaction, transferInId: string): Promise<void> {
  const { error } = await db().from('transactions')
    .update({ settles_id: expense.id, note: repaymentNote(expense) }).eq('id', transferInId).eq('kind', 'transfer_in')
  if (error) throw repaymentError(error)
}

/** 收到現金或還沒有紀錄：新增一筆轉入到指定帳戶，並連到這筆分帳支出 */
export async function recordRepayment(expense: Transaction, accountId: string | null, amount: number, occurredAt: string): Promise<void> {
  const { error } = await db().from('transactions').insert({
    kind: 'transfer_in', amount, account_id: accountId, settles_id: expense.id, note: repaymentNote(expense),
    occurred_at: occurredAt, source: 'manual', status: 'confirmed',
  })
  if (error) throw repaymentError(error)
}
