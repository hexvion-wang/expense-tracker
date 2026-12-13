import type { Account, Category, Transaction } from './types'

export interface Adjustment { id: string; amount: number; note: string | null; occurred_at: string }

export interface HistoryRow {
  id: string
  at: string
  kind: Transaction['kind'] | 'adjust'
  title: string
  category: Category | null
  note: string | null
  /** 這筆讓帳戶多了（正）或少了（負）多少；待確認的支出還沒扣，是 0 */
  delta: number
  /** 這筆之後的餘額 */
  balance: number
  pending: boolean
  shared: number | null
}

const KIND_LABEL: Record<string, string> = { expense: '支出', income: '收入', transfer_in: '轉入', transfer_out: '轉出', adjust: '餘額校正' }
export const kindLabel = (k: string) => KIND_LABEL[k] ?? ''

const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * 帳戶明細：每一筆進出和當時的餘額，最新的在前面。
 * 算法跟資料庫的 account_balances 一樣：支出只算已確認的整筆金額，轉出、轉入、收入不管狀態都算，餘額校正直接加減。
 */
export function accountHistory(account: Pick<Account, 'opening_balance'>, txs: Transaction[], adjustments: Adjustment[], categories: Category[]) {
  const cats = new Map(categories.map((c) => [c.id, c]))
  const rows: Omit<HistoryRow, 'balance'>[] = []
  for (const t of txs) {
    if (t.amount == null) continue
    const kind = t.kind ?? 'expense'
    const pending = kind === 'expense' && t.status !== 'confirmed'
    const delta = kind === 'expense' ? (pending ? 0 : -t.amount)
      : kind === 'transfer_out' ? -t.amount
      : t.amount
    const category = (t.category_id && cats.get(t.category_id)) || null
    rows.push({
      id: t.id,
      at: t.occurred_at,
      kind,
      title: t.merchant || t.note || category?.name || kindLabel(kind),
      category,
      note: t.merchant && t.note ? t.note : null,
      delta: round2(delta),
      pending,
      shared: t.shared_amount ? t.shared_amount : null,
    })
  }
  for (const j of adjustments) {
    rows.push({ id: j.id, at: j.occurred_at, kind: 'adjust', title: '餘額校正', category: null, note: j.note, delta: round2(j.amount), pending: false, shared: null })
  }
  rows.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
  let bal = account.opening_balance
  const out: HistoryRow[] = rows.map((r) => {
    bal = round2(bal + r.delta)
    return { ...r, balance: bal }
  })
  return { opening: account.opening_balance, balance: bal, rows: out.reverse() }
}
