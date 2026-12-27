import { useRef } from 'react'
import { calc, endsWithOp, isExpr, press } from '../lib/calc'
import { formatTWD } from '../lib/money'

/** 金額欄右邊的開關。打開時收起 iPhone 的鍵盤，免得蓋住計算機（金額欄同時要設 inputMode="none"） */
export function CalcButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={`calc-toggle${open ? ' on' : ''}`} aria-label="計算機" aria-expanded={open}
      onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); onToggle() }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <rect x="5" y="3" width="14" height="18" rx="2.5" />
        <path d="M8.5 7.5h7M8.7 12h.01M12 12h.01M15.3 12h.01M8.7 16.5h.01M12 16.5h.01M15.3 16.5h.01" />
      </svg>
    </button>
  )
}

/** 算式的結果；只是一般數字時不顯示 */
export function CalcResult({ value }: { value: string }) {
  if (!isExpr(value)) return null
  const v = calc(value)
  return <span className="calc-result" aria-live="polite">{v == null ? '算式還沒打完' : `= ${formatTWD(v)}`}</span>
}

const KEYS: [key: string, text: string, label?: string][] = [
  ['7', '7'], ['8', '8'], ['9', '9'], ['*', '×', '乘'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['-', '−', '減'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['+', '+', '加'],
  ['00', '00'], ['0', '0'], ['.', '.', '小數點'], ['=', '=', '等於'],
]

interface Props {
  value: string
  onChange: (v: string) => void
  /** 有值時多一個「帶入餘額」鍵：帳面餘額 − 手上現金 = 這陣子花的現金 */
  book?: { name: string; balance: number; onUse: () => void } | null
}

export function CalcPad({ value, onChange, book }: Props) {
  // 剛按過「=」時，再按數字就重新開始（和一般計算機一樣）
  const done = useRef<string | null>(null)
  function hit(k: string) {
    const fresh = done.current != null && done.current === value && /^[\d.]+$/.test(k)
    const next = press(fresh ? '' : value, k)
    done.current = k === '=' && calc(value) != null ? next : null
    onChange(next)
  }
  return (
    <div className="calc-pad" role="group" aria-label="計算機">
      {book && (
        <button type="button" className="book" onClick={() => {
          done.current = null
          onChange(endsWithOp(value) ? value + book.balance : String(book.balance))
          book.onUse()
        }}>帶入「{book.name}」餘額 <strong>{formatTWD(book.balance)}</strong></button>
      )}
      <button type="button" className="wide" onClick={() => hit('C')}>清除</button>
      <button type="button" aria-label="刪一個字" onClick={() => hit('⌫')}>⌫</button>
      <button type="button" className="op" aria-label="除" onClick={() => hit('/')}>÷</button>
      {KEYS.map(([k, text, label]) => (
        <button type="button" key={k} aria-label={label} onClick={() => hit(k)}
          className={k === '=' ? 'eq' : '+-*'.includes(k) ? 'op' : undefined}>{text}</button>
      ))}
    </div>
  )
}
