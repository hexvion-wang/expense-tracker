import { describe, expect, it } from 'vitest'
import { budgetUse, byCategory, foldCategories, incomeTotal, monthlyTotals, myShare, othersShare, total } from './report'
import type { Category, Transaction } from './types'

const cats: Category[] = [
  { id: 'food', name: '餐飲', icon: '🍱', monthly_budget: 5000, sort_order: 0 },
  { id: 'sub', name: '訂閱服務', icon: '🔁', monthly_budget: null, sort_order: 1 },
]
let n = 0
const tx = (amount: number | null, category_id: string | null, occurred_at = '2026-11-10T04:00:00Z', status: Transaction['status'] = 'confirmed'): Transaction =>
  ({ id: String(n++), amount, currency: 'TWD', merchant: null, note: null, category_id, source: 'manual', status, raw_text: null, occurred_at, account_id: null, kind: 'expense' })

describe('total', () => {
  it('不計入待確認或沒有金額的交易', () => {
    expect(total([tx(100, 'food'), tx(50, null), tx(null, null, undefined, 'pending'), tx(999, 'food', undefined, 'pending')])).toBe(150)
  })
})

describe('轉入轉出不算支出', () => {
  it('total 排除 transfer_in／transfer_out', () => {
    expect(total([tx(100, 'food'), { ...tx(5000, null), kind: 'transfer_out' }, { ...tx(5000, null), kind: 'transfer_in' }])).toBe(100)
  })
})

describe('byCategory', () => {
  it('依金額排序，找不到的分類歸到未分類', () => {
    const r = byCategory([tx(100, 'food'), tx(700, 'sub'), tx(30, null), tx(20, 'deleted')], cats)
    expect(r.map((x) => [x.name, x.amount])).toEqual([['訂閱服務', 700], ['餐飲', 100], ['未分類', 50]])
    expect(r[1].budget).toBe(5000)
  })
})

describe('monthlyTotals', () => {
  it('回傳最近 n 個月，包含沒有支出的月份', () => {
    const r = monthlyTotals([tx(100, 'food', '2026-11-10T04:00:00Z'), tx(40, 'food', '2026-09-10T04:00:00Z')], { year: 2026, month: 11 }, 3)
    expect(r.map((x) => [x.month.month, x.amount])).toEqual([[9, 40], [10, 0], [11, 100]])
  })
})

describe('foldCategories', () => {
  const row = (id: string | null, amount: number) => ({ id, name: id ?? '未分類', icon: 'x', amount, budget: null })
  it('保留前 3 類，其餘合併並算出占比', () => {
    const s = foldCategories([row('a', 500), row('b', 300), row(null, 100), row('d', 60), row('e', 40)])
    expect(s.map((x) => [x.name, x.amount])).toEqual([['a', 500], ['b', 300], ['待分類', 100], ['其餘 2 類', 100]])
    expect(s.reduce((t, x) => t + x.share, 0)).toBeCloseTo(1)
  })
  it('分類不多時不合併；沒有支出時回傳空陣列', () => {
    expect(foldCategories([row('a', 1), row('b', 1)]).length).toBe(2)
    expect(foldCategories([])).toEqual([])
  })
})

describe('incomeTotal', () => {
  it('只算已確認的收入；收入不算進支出', () => {
    const txs = [tx(100, 'food'), { ...tx(40000, null), kind: 'income' as const }, { ...tx(500, null), kind: 'transfer_in' as const }]
    expect(incomeTotal(txs)).toBe(40000)
    expect(total(txs)).toBe(100)
  })
})

describe('分帳', () => {
  const shared = (amount: number, s: number, cat: string | null = 'food') => ({ ...tx(amount, cat), shared_amount: s })
  it('報表只算我的部分（總額 − 別人要還的）', () => {
    expect(myShare(shared(3000, 2000))).toBe(1000)
    expect(total([shared(3000, 2000), tx(100, 'food')])).toBe(1100)
    expect(byCategory([shared(3000, 2000), tx(100, 'food')], cats)[0].amount).toBe(1100)
    expect(monthlyTotals([shared(3000, 2000)], { year: 2026, month: 11 }, 1)[0].amount).toBe(1000)
  })
  it('全部由別人付時我的部分是 0', () => {
    expect(myShare(shared(500, 500))).toBe(0)
  })
  it('平分：我的那份四捨五入，其餘算別人的', () => {
    expect(othersShare(3000, 2)).toBe(1500)
    expect(othersShare(1000, 3)).toBe(666.67)
    expect(othersShare(100, 4)).toBe(75)
  })
})

describe('budgetUse（首頁預算，跟股票 Dashboard 一樣只算有設預算的分類）', () => {
  it('沒設預算的分類、未分類、待確認、分帳別人的部分都不算', () => {
    const split = { ...tx(1000, 'food'), shared_amount: 600 }
    const r = budgetUse([tx(300, 'food'), split, tx(8000, 'sub'), tx(50, null), tx(999, 'food', undefined, 'pending')], cats)
    expect(r).toEqual({ budget: 5000, spent: 700 })
  })
  it('沒有任何分類設預算時，預算是 0', () => {
    expect(budgetUse([tx(100, 'sub')], cats.map((c) => ({ ...c, monthly_budget: null })))).toEqual({ budget: 0, spent: 0 })
  })
})
