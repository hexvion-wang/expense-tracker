import { describe, expect, it } from 'vitest'
import { attentionCount, backupDue, hasUnseen, overBudget, parseRecent, pushRecent, RECENT_LIMIT } from './notifications'

const day = 86_400_000
const now = new Date('2026-12-03T12:00:00Z')

describe('最近清單', () => {
  it('新的在前，最多 10 則；壞掉的資料不會讓 App 出錯', () => {
    let list = parseRecent(null)
    for (let i = 0; i < 12; i++) list = pushRecent(list, `第 ${i} 則`, new Date(now.getTime() + i * 1000))
    expect(list).toHaveLength(RECENT_LIMIT)
    expect(list[0].text).toBe('第 11 則')
    expect(parseRecent('{壞掉')).toEqual([])
    expect(parseRecent('[{"at":1}]')).toEqual([])
  })
  it('有比上次看過更新的結果才算未讀', () => {
    const list = pushRecent([], 'x', now)
    expect(hasUnseen(list, null)).toBe(true)
    expect(hasUnseen(list, new Date(now.getTime() + 1).toISOString())).toBe(false)
    expect(hasUnseen([], null)).toBe(false)
  })
})

describe('備份提醒', () => {
  it('超過 30 天才提醒；稍後再提醒期間不出現，過了再出現', () => {
    expect(backupDue(new Date(now.getTime() - 10 * day), null, now)).toBe(false)
    expect(backupDue(null, null, now)).toBe(true)
    const old = new Date(now.getTime() - 40 * day)
    expect(backupDue(old, new Date(now.getTime() + day).toISOString(), now)).toBe(false)
    expect(backupDue(old, new Date(now.getTime() - day).toISOString(), now)).toBe(true)
  })
})

describe('超出預算與件數', () => {
  it('只列出有預算而且超過的分類', () => {
    const r = overBudget([
      { id: 'a', name: '餐飲', icon: '', amount: 6320, budget: 6000 },
      { id: 'b', name: '交通', icon: '', amount: 900, budget: 1000 },
      { id: 'c', name: '購物', icon: '', amount: 5000, budget: null },
    ])
    expect(r.map((x) => [x.name, x.over])).toEqual([['餐飲', 320]])
  })
  it('每一類事情算一件', () => {
    expect(attentionCount({ uncategorized: 2, review: 1, overBudget: 3, backup: true })).toBe(4)
    expect(attentionCount({ uncategorized: 0, review: 0, overBudget: 0, backup: false })).toBe(0)
    expect(attentionCount({ uncategorized: 0, review: 0, overBudget: 0, backup: false, receivables: 3 })).toBe(1)
  })
})
