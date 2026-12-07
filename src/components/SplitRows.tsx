import type { Category } from '../lib/types'

export interface Row {
  categoryId: string | null
  amount: string
}

interface Props {
  categories: Category[]
  rows: Row[]
  onChange: (rows: Row[]) => void
}

/** 「拆到其他分類」的列：每列一個分類＋金額，可以新增、刪除 */
export default function SplitRows({ categories, rows, onChange }: Props) {
  const update = (i: number, patch: Partial<Row>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <div className="split-rows">
      {rows.map((r, i) => (
        <div className="split-row" key={i}>
          <select aria-label={`第 ${i + 1} 份的分類`} value={r.categoryId ?? ''} onChange={(e) => update(i, { categoryId: e.target.value || null })}>
            <option value="">選分類</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
            ))}
          </select>
          <span className="amount-field small-amount">
            <span className="amount-prefix" aria-hidden>NT$</span>
            <input className="amount-input" inputMode="decimal" placeholder="0" aria-label={`第 ${i + 1} 份的金額（NT$）`}
              value={r.amount} onChange={(e) => update(i, { amount: e.target.value })} />
          </span>
          <button type="button" className="link" aria-label={`刪除第 ${i + 1} 份`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <button type="button" className="secondary fit" onClick={() => onChange([...rows, { categoryId: null, amount: '' }])}>{rows.length ? '＋ 再拆一份' : '＋ 拆一份'}</button>
    </div>
  )
}
