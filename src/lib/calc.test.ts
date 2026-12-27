import { describe, expect, it } from 'vitest'
import { calc, isExpr, press, resolveExpr } from './calc'
import { parseAmount } from './money'

const keys = (...k: string[]) => k.reduce(press, '')

describe('calc', () => {
  it('四則運算：先乘除後加減，全形和 × ÷ − 都可以', () => {
    const cases: [string, number][] = [['1000-300', 700], ['1000−300', 700], ['500×2+100×3+27', 1327], ['10-2*3', 4],
      ['100÷3', 33.33], ['1,200＋３０', 1230], ['0.1+0.2', 0.3], ['-500', -500], ['5--3', 8], ['0-0', 0]]
    for (const [s, v] of cases) expect(calc(s), s).toBe(v)
  })
  it('沒打完、看不懂、除以 0 都回傳 null', () => {
    for (const s of ['', '12+', '5/0', 'abc', '1..2']) expect(calc(s), s).toBeNull()
  })
})

describe('press', () => {
  it('按鍵組成算式，按 = 變成結果', () => {
    expect(keys('1', '00', '0', '-', '3', '00')).toBe('1000−300')
    expect(keys('1', '00', '0', '-', '3', '00', '=')).toBe('700')
  })
  it('連按兩個符號時用後面那個；同一個數字只有一個小數點', () => {
    expect(keys('5', '+', '*', '2')).toBe('5×2')
    expect(keys('.', '5', '.', '1')).toBe('0.51')
    expect(keys('+', '7')).toBe('7')
  })
})

describe('resolveExpr', () => {
  it('算式算完再交給 parseAmount；一般數字的規則不變', () => {
    expect(parseAmount(resolveExpr('1000−300'))).toBe(700)
    expect(parseAmount(resolveExpr('1,234.5'))).toBe(1234.5)
    for (const s of ['12+', '300-1000', '1.234', '']) expect(parseAmount(resolveExpr(s)), s).toBeNull()
  })
  it('負數不是算式，可以拿來記減少', () => {
    expect(isExpr('−500')).toBe(false)
    expect(resolveExpr('−500')).toBe('-500')
  })
})
