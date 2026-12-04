import { describe, expect, it } from 'vitest'
import { findIncomeRule } from './incomeRules'
import type { IncomeRule } from './types'

const r = (id: string, account_id: string, min_amount: number, label: string, enabled = true): IncomeRule =>
  ({ id, account_id, min_amount, label, enabled, created_at: '2026-01-01' })

describe('findIncomeRule', () => {
  const rules = [r('1', 'fb', 30000, '薪水'), r('2', 'fb', 80000, '年終獎金'), r('3', 'ts', 1000, '停用', false)]
  it('同帳戶、達到門檻才算收入', () => {
    expect(findIncomeRule(rules, 'fb', 45000)?.label).toBe('薪水')
    expect(findIncomeRule(rules, 'fb', 29999)).toBeNull()
    expect(findIncomeRule(rules, 'other', 99999)).toBeNull()
    expect(findIncomeRule(rules, null, 99999)).toBeNull()
  })
  it('多條都符合時取門檻最高的；停用的不算', () => {
    expect(findIncomeRule(rules, 'fb', 90000)?.label).toBe('年終獎金')
    expect(findIncomeRule(rules, 'ts', 5000)).toBeNull()
  })
})
