import { describe, expect, it } from 'vitest'
import { allocate } from './allocate'

describe('allocate', () => {
  it('沒有拆時，整筆歸到剩餘分類', () => {
    expect(allocate(1500, [], 'life')).toEqual([{ categoryId: 'life', amount: 1500 }])
  })
  it('拆出幾份，剩下的放第一份', () => {
    expect(allocate(1500, [{ categoryId: 'food', amount: 900 }, { categoryId: 'med', amount: 350 }], 'life')).toEqual([
      { categoryId: 'life', amount: 250 },
      { categoryId: 'food', amount: 900 },
      { categoryId: 'med', amount: 350 },
    ])
  })
  it('全部拆完時沒有剩餘那份', () => {
    expect(allocate(1000, [{ categoryId: 'food', amount: 600 }, { categoryId: 'med', amount: 400 }], 'life')).toEqual([
      { categoryId: 'food', amount: 600 },
      { categoryId: 'med', amount: 400 },
    ])
  })
  it('小數到分，不會有浮點誤差', () => {
    const r = allocate(100.3, [{ categoryId: 'a', amount: 0.1 }, { categoryId: 'b', amount: 0.2 }], null)
    expect(r).toEqual([
      { categoryId: null, amount: 100 },
      { categoryId: 'a', amount: 0.1 },
      { categoryId: 'b', amount: 0.2 },
    ])
  })
  it('空白的列會被忽略', () => {
    expect(allocate(500, [{ categoryId: null, amount: null }], 'life')).toEqual([{ categoryId: 'life', amount: 500 }])
  })
  it('錯誤：超過總額、沒填金額、沒選分類', () => {
    expect(allocate(500, [{ categoryId: 'a', amount: 600 }], 'life')).toMatch('超過')
    expect(allocate(500, [{ categoryId: 'a', amount: null }], 'life')).toMatch('金額')
    expect(allocate(500, [{ categoryId: null, amount: 100 }], 'life')).toMatch('分類')
  })
  it('拆既有紀錄時，原本那筆不能變 0', () => {
    expect(allocate(500, [{ categoryId: 'a', amount: 500 }], 'life', { keepRest: true })).toMatch('至少')
  })
})
