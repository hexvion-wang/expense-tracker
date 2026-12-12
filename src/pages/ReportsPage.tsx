import { useEffect, useState } from 'react'
import type { Category, Transaction } from '../lib/types'
import { addMonths, monthRange, type Month } from '../lib/money'
import { byCategory, foldCategories, monthlyIncome, monthlyTotals, total } from '../lib/report'
import { listTransactions } from '../lib/api'
import MonthSwitcher from '../components/MonthSwitcher'
import Amount from '../components/Amount'
import Donut, { SliceDot } from '../components/Donut'
import TrendLine from '../components/TrendLine'
import { getItem, setItem } from '../lib/storage'
import { Glyph } from '../components/Glyph'

// 折線圖要不要畫收入線：只記在這支手機
const TREND_MODE_KEY = 'trend-mode'

interface Props {
  month: Month
  onMonthChange: (m: Month) => void
  transactions: Transaction[]
  categories: Category[]
}

export default function ReportsPage({ month, onMonthChange, transactions, categories }: Props) {
  const rows = byCategory(transactions, categories)
  const sum = total(transactions)
  const slices = foldCategories(rows, 3)
  const budget = categories.reduce((s, c) => s + (c.monthly_budget ?? 0), 0)

  // 近 6 個月趨勢：另外抓 6 個月的資料
  const [history, setHistory] = useState<Transaction[]>([])
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const start = monthRange(addMonths(month, -5)).start
    const end = monthRange(month).end
    listTransactions(start, end).then(setHistory).catch((e: Error) => setError(e.message))
  }, [month, transactions])
  const trend = monthlyTotals(history, month, 6)
  const income = monthlyIncome(history, month, 6)
  const hasIncome = income.some((p) => p.amount > 0)
  const [trendMode, setTrendMode] = useState<'spend' | 'both'>(() => (getItem(TREND_MODE_KEY) === 'both' ? 'both' : 'spend'))

  return (
    <>
      <MonthSwitcher month={month} onChange={onMonthChange} />
      <section className="card">
        <h2>各分類支出</h2>
        {slices.length === 0 ? (
          <p className="muted">這個月還沒有支出。</p>
        ) : (
          <>
            <Donut slices={slices} total={sum} />
            <ul className="legend">
              {slices.map((s, i) => (
                <li key={s.key}>
                  <div className="legend-row">
                    <SliceDot index={i} />
                    <span className="legend-name"><span className="legend-icon"><Glyph icon={s.icon} size={18} /></span>{s.name}</span>
                    <span className="legend-pct muted small">{Math.round(s.share * 100)}%</span>
                    <span className="legend-amt"><Amount value={s.amount} /></span>
                  </div>
                  {s.budget != null && s.budget > 0 && (
                    <p className={`small legend-budget ${s.amount > s.budget ? 'warn' : 'muted'}`}>
                      {s.amount > s.budget
                        ? <>⚠️ 超出預算 <Amount value={s.amount - s.budget} />（預算 <Amount value={s.budget} />）</>
                        : <>預算 <Amount value={s.budget} />，已用 {Math.round((s.amount / s.budget) * 100)}%</>}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card">
        <div className="row-between">
          <h2>近 6 個月{hasIncome && trendMode === 'both' ? '收支' : '支出'}</h2>
          {hasIncome && (
            <div className="mini-seg" role="group" aria-label="折線圖顯示">
              {([['spend', '支出'], ['both', '收支']] as const).map(([m, label]) => (
                <button key={m} type="button" className={trendMode === m ? 'selected' : ''} aria-pressed={trendMode === m}
                  onClick={() => { setTrendMode(m); setItem(TREND_MODE_KEY, m) }}>{label}</button>
              ))}
            </div>
          )}
        </div>
        {error ? <p className="error">讀取失敗：{error}</p> : <TrendLine key={`${month.year}-${month.month}`} points={trend} budget={budget} income={income} showIncome={trendMode === 'both'} />}
      </section>
    </>
  )
}
