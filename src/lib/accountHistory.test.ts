import { describe, expect, it } from 'vitest'
import { accountHistory } from './accountHistory'
import type { Transaction } from './types'

const tx = (p: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36).slice(2), amount: 100, currency: 'TWD', merchant: null, note: null, category_id: null,
  source: 'manual', status: 'confirmed', raw_text: null, occurred_at: '2026-12-01T10:00:00Z', account_id: 'a', kind: 'expense', ...p,
})

describe('accountHistory', () => {
  it('從開戶餘額一路加減，最新的在前面', () => {
    const h = accountHistory({ opening_balance: 0 }, [
      tx({ kind: 'transfer_in', amount: 5000, occurred_at: '2026-01-06T09:00:00Z', note: '自己帳戶互轉' }),
      tx({ amount: 1200, merchant: '測試商店', occurred_at: '2026-01-11T12:00:00Z' }),
      tx({ amount: 450, occurred_at: '2026-01-11T12:30:00Z' }),
      tx({ amount: 80, occurred_at: '2026-01-12T12:00:00Z' }),
    ], [], [])
    expect(h.balance).toBe(3270)
    expect(h.rows.map((r) => r.balance)).toEqual([3270, 3350, 3800, 5000])
    expect(h.rows[3].title).toBe('自己帳戶互轉')
  })

  it('待確認的支出不扣；轉出不管狀態都扣；校正直接加減；收入加', () => {
    const h = accountHistory({ opening_balance: 500 }, [
      tx({ amount: 200, status: 'pending', occurred_at: '2026-12-02T00:00:00Z' }),
      tx({ kind: 'transfer_out', amount: 100, status: 'pending', occurred_at: '2026-12-03T00:00:00Z' }),
      tx({ kind: 'income', amount: 50, occurred_at: '2026-12-04T00:00:00Z' }),
      tx({ amount: null, occurred_at: '2026-12-05T00:00:00Z' }),
    ], [{ id: 'j', amount: -30, note: null, occurred_at: '2026-12-06T00:00:00Z' }], [])
    expect(h.rows).toHaveLength(4)
    expect(h.balance).toBe(420)
    expect(h.rows.find((r) => r.pending)?.delta).toBe(0)
    expect(h.rows[0].kind).toBe('adjust')
  })
})
