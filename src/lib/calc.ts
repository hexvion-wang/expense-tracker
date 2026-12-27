// 金額欄的算式：只認數字和 + − × ÷，先乘除後加減，不用 eval
const NORMAL: Record<string, string> = { '＋': '+', '－': '-', '−': '-', '–': '-', '×': '*', '＊': '*', x: '*', X: '*', '÷': '/', '／': '/', '．': '.' }
const SHOW: Record<string, string> = { '-': '−', '*': '×', '/': '÷' }

const clean = (s: string) =>
  s
    .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
    .replace(/[＋－−–×＊xX÷／．]/g, (c) => NORMAL[c])
    .replace(/[,，\s]/g, '')

/** 有沒有運算符號（開頭的負號不算） */
export const isExpr = (s: string): boolean => /[+\-*/]/.test(clean(s).slice(1))
export const endsWithOp = (s: string): boolean => /[+\-*/]$/.test(clean(s))

/** 算出結果（四捨五入到小數兩位）；空的、沒打完、看不懂、除以 0 都回傳 null */
export function calc(s: string): number | null {
  const src = clean(s)
  let i = 0
  const number = () => {
    const m = /^-?(\d+\.?\d*|\.\d+)/.exec(src.slice(i))
    if (!m) return NaN
    i += m[0].length
    return Number(m[0])
  }
  const term = () => {
    let v = number()
    while (src[i] === '*' || src[i] === '/') {
      const op = src[i++]
      const n = number()
      v = op === '*' ? v * n : v / n
    }
    return v
  }
  let v = term()
  while (src[i] === '+' || src[i] === '-') {
    const op = src[i++]
    const n = term()
    v = op === '+' ? v + n : v - n
  }
  if (i !== src.length || !Number.isFinite(v)) return null
  const r = (Math.sign(v) * Math.round((Math.abs(v) + 1e-9) * 100)) / 100
  return r === 0 ? 0 : r
}

/** 按一個鍵之後，金額欄變成什麼 */
export function press(cur: string, key: string): string {
  const s = cur
  if (key === 'C') return ''
  if (key === '⌫') return s.slice(0, -1)
  if (key === '=') return calc(s) == null ? s : String(calc(s))
  if ('+-*/'.includes(key)) {
    const base = endsWithOp(s) ? s.replace(/[^\d.]+$/, '') : s
    return base === '' ? (key === '-' ? '−' : '') : base + (SHOW[key] ?? key)
  }
  if (key === '.') {
    const last = /[\d.]*$/.exec(s)![0]
    return last.includes('.') ? s : s + (last ? '.' : '0.')
  }
  return s + key
}

/** 交給 parseAmount 前先把算式算完；不是算式就照原樣（沒打完的算式回傳空字串） */
export function resolveExpr(s: string): string {
  if (!isExpr(s)) return s.replace(/^\s*[−－]/, '-')
  const v = calc(s)
  return v == null ? '' : String(v)
}
