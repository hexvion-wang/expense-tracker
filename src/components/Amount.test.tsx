import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import Amount from './Amount'

const html = (el: React.ReactElement) => renderToStaticMarkup(el).replace(/<!-- -->/g, '')

describe('Amount', () => {
  it('整數不顯示小數', () => {
    expect(html(<Amount value={980} />)).toBe('<span class="amount">NT$ 980</span>')
    expect(html(<Amount value={12345} />)).toBe('<span class="amount">NT$ 12,345</span>')
  })
  it('有小數時小數點後用小字', () => {
    expect(html(<Amount value={19.99} prefix="US$" />)).toBe('<span class="amount">US$ 19<span class="amount-dec">.99</span></span>')
    expect(html(<Amount value={0.5} />)).toBe('<span class="amount">NT$ 0<span class="amount-dec">.50</span></span>')
  })
  it('負數用「−」號，也可以指定正負號；浮點誤差不會出錯', () => {
    expect(html(<Amount value={-650} />)).toBe('<span class="amount">−NT$ 650</span>')
    expect(html(<Amount value={2000} sign="+" />)).toBe('<span class="amount">+NT$ 2,000</span>')
    expect(html(<Amount value={0.1 + 0.2} />)).toBe('<span class="amount">NT$ 0<span class="amount-dec">.30</span></span>')
    expect(html(<Amount value={9.999} />)).toBe('<span class="amount">NT$ 10</span>')
  })
})
