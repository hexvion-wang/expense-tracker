import type { IncomeRule } from './types'

/** 找出符合的收入規則：同一個帳戶、金額達到門檻；有多條時取門檻最高的那條（最具體） */
export function findIncomeRule(rules: IncomeRule[], accountId: string | null, amount: number): IncomeRule | null {
  if (!accountId) return null
  return rules
    .filter((r) => r.enabled && r.account_id === accountId && amount >= r.min_amount)
    .sort((a, b) => b.min_amount - a.min_amount)[0] ?? null
}
