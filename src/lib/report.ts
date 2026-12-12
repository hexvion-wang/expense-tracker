import type { Category, Transaction } from './types'
import { addMonths, type Month } from './money'

// 只計算已確認的「支出」；轉入、轉出不算
const counted = (t: Transaction) => t.status === 'confirmed' && t.amount != null && (t.kind ?? 'expense') === 'expense'

/** 我自己負擔的金額：總額減掉分帳時別人要還的部分 */
export function myShare(t: Pick<Transaction, 'amount' | 'shared_amount'>): number {
  return Math.max(0, Math.round(((t.amount ?? 0) - (t.shared_amount ?? 0)) * 100) / 100)
}

/** 平分成 n 份時，別人要還的金額（我的那份四捨五入到分，其餘都算別人的） */
export function othersShare(amount: number, n: number): number {
  const mine = Math.round((amount / n) * 100) / 100
  return Math.round((amount - mine) * 100) / 100
}

export function total(txs: Transaction[]): number {
  return txs.filter(counted).reduce((s, t) => s + myShare(t), 0)
}

export interface CategoryTotal {
  id: string | null
  name: string
  icon: string
  amount: number
  budget: number | null
}

/** 依分類加總，金額由大到小；沒有分類的歸到「未分類」 */
export function byCategory(txs: Transaction[], categories: Category[]): CategoryTotal[] {
  const map = new Map<string | null, number>()
  for (const t of txs.filter(counted)) {
    const key = categories.some((c) => c.id === t.category_id) ? t.category_id : null
    map.set(key, (map.get(key) ?? 0) + myShare(t))
  }
  return [...map.entries()]
    .map(([id, amount]) => {
      const c = categories.find((x) => x.id === id)
      return { id, amount, name: c?.name ?? '未分類', icon: c?.icon ?? '❔', budget: c?.monthly_budget ?? null }
    })
    .sort((a, b) => b.amount - a.amount)
}

/** 最近 n 個月（含 end 當月）每月總額，舊到新 */
export function monthlyTotals(txs: Transaction[], end: Month, n: number): { month: Month; amount: number }[] {
  const months = Array.from({ length: n }, (_, i) => addMonths(end, i - (n - 1)))
  return months.map((m) => ({
    month: m,
    amount: total(txs.filter((t) => {
      const d = new Date(t.occurred_at)
      return d.getFullYear() === m.year && d.getMonth() + 1 === m.month
    })),
  }))
}

/** 依日期分組（本地時區），新到舊 */
export function groupByDay(txs: Transaction[]): { day: string; items: Transaction[] }[] {
  const sorted = [...txs].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
  const groups: { day: string; items: Transaction[] }[] = []
  for (const t of sorted) {
    const day = new Date(t.occurred_at).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric', weekday: 'short' })
    const last = groups[groups.length - 1]
    if (last?.day === day) last.items.push(t)
    else groups.push({ day, items: [t] })
  }
  return groups
}

export interface Slice { key: string; name: string; icon: string; amount: number; budget: number | null; share: number }

/**
 * 環形圖用：保留金額最大的前 n 類，其餘合併成「其餘 N 類」。
 * 分類太多時灰階會分不出來，所以最多 n＋1 塊；share 是占比（0～1）。
 */
export function foldCategories(rows: CategoryTotal[], n = 3): Slice[] {
  const sum = rows.reduce((s, r) => s + r.amount, 0)
  if (sum <= 0) return []
  const top = rows.slice(0, n).map((r) => ({
    key: r.id ?? 'none', name: r.id ? r.name : '待分類', icon: r.id ? r.icon : '🏷️', amount: r.amount, budget: r.budget, share: r.amount / sum,
  }))
  const rest = rows.slice(n)
  if (rest.length) {
    const amount = rest.reduce((s, r) => s + r.amount, 0)
    top.push({ key: 'rest', name: `其餘 ${rest.length} 類`, icon: '⋯', amount, budget: null, share: amount / sum })
  }
  return top
}

/** 已確認的收入合計 */
export function incomeTotal(txs: Transaction[]): number {
  return txs.filter((t) => t.kind === 'income' && t.status === 'confirmed' && t.amount != null).reduce((s, t) => s + (t.amount ?? 0), 0)
}

/** 最近 n 個月（含 end 當月）每月收入，舊到新 */
export function monthlyIncome(txs: Transaction[], end: Month, n: number): { month: Month; amount: number }[] {
  const months = Array.from({ length: n }, (_, i) => addMonths(end, i - (n - 1)))
  return months.map((m) => ({
    month: m,
    amount: incomeTotal(txs.filter((t) => {
      const d = new Date(t.occurred_at)
      return d.getFullYear() === m.year && d.getMonth() + 1 === m.month
    })),
  }))
}

/** 預算用量：只算「有設預算的分類」的花費，跟這些分類的預算總和比（沒設預算的分類不算進來） */
export function budgetUse(txs: Transaction[], categories: Category[]): { budget: number; spent: number } {
  const budgeted = new Map(categories.filter((c) => (c.monthly_budget ?? 0) > 0).map((c) => [c.id, c.monthly_budget as number]))
  const budget = [...budgeted.values()].reduce((s, b) => s + b, 0)
  const spent = txs.filter((t) => counted(t) && t.category_id != null && budgeted.has(t.category_id)).reduce((s, t) => s + myShare(t), 0)
  return { budget, spent: Math.round(spent * 100) / 100 }
}
