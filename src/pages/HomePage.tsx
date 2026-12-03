import { useState } from 'react'
import type { Account, Category, Transaction } from '../lib/types'
import { UNPAIRED_NOTE } from '../lib/api'
import { formatTWD, type Month } from '../lib/money'
import { groupByDay, total } from '../lib/report'
import MonthSwitcher from '../components/MonthSwitcher'

interface Props {
  month: Month
  onMonthChange: (m: Month) => void
  transactions: Transaction[]
  categories: Category[]
  accounts: Account[]
  onEdit: (t: Transaction) => void
}

export default function HomePage({ month, onMonthChange, transactions, categories, accounts, onEdit }: Props) {
  const sum = total(transactions)
  const budget = categories.reduce((s, c) => s + (c.monthly_budget ?? 0), 0)
  const isExpense = (t: Transaction) => (t.kind ?? 'expense') === 'expense'
  const uncategorized = transactions.filter((t) => isExpense(t) && t.status === 'confirmed' && !t.category_id)
  const needsReview = transactions.filter((t) => t.status === 'pending' && (isExpense(t) || t.note === UNPAIRED_NOTE))
  const [filter, setFilter] = useState<'all' | 'uncategorized' | 'review'>('all')
  const shown = filter === 'uncategorized' ? uncategorized : filter === 'review' ? needsReview : transactions
  const accountName = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? '未指定帳戶'

  return (
    <>
      <MonthSwitcher month={month} onChange={onMonthChange} />
      <section className="card">
        <p className="label">本月支出</p>
        <p className="total">{formatTWD(sum)}</p>
        {budget > 0 && (
          <>
            <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={sum}>
              <div className={`meter-fill${sum > budget ? ' over' : ''}`} style={{ width: `${Math.min(100, (sum / budget) * 100)}%` }} />
            </div>
            <p className="muted small">
              {sum > budget ? `⚠️ 超出預算 ${formatTWD(sum - budget)}` : `預算剩餘 ${formatTWD(budget - sum)}`}（總預算 {formatTWD(budget)}）
            </p>
          </>
        )}
      </section>

      {(uncategorized.length > 0 || needsReview.length > 0 || filter !== 'all') && (
        <div className="chips filter-row">
          <button className={`chip${filter === 'all' ? ' selected' : ''}`} onClick={() => setFilter('all')}>全部</button>
          {(uncategorized.length > 0 || filter === 'uncategorized') && (
            <button className={`chip${filter === 'uncategorized' ? ' selected' : ''}`} onClick={() => setFilter('uncategorized')}>🏷️ 待分類 {uncategorized.length}</button>
          )}
          {(needsReview.length > 0 || filter === 'review') && (
            <button className={`chip${filter === 'review' ? ' selected' : ''}`} onClick={() => setFilter('review')}>⚠️ 待確認 {needsReview.length}</button>
          )}
        </div>
      )}

      {shown.length === 0 ? (
        <p className="empty">{filter === 'all' ? '這個月還沒有紀錄，點右下角的 ＋ 新增第一筆吧！' : '都處理完了 🎉'}</p>
      ) : (
        groupByDay(shown).map((g) => (
          <section key={g.day} className="day-group">
            <h3 className="day">{g.day}<span>{formatTWD(total(g.items))}</span></h3>
            <ul className="tx-list">
              {g.items.map((t) => {
                const c = categories.find((x) => x.id === t.category_id)
                if (!isExpense(t)) {
                  const out = t.kind === 'transfer_out'
                  return (
                    <li key={t.id}>
                      <button className="tx transfer" onClick={() => onEdit(t)}>
                        <span className="tx-icon" aria-hidden>{out ? '↗️' : '↙️'}</span>
                        <span className="tx-main">
                          <span className="tx-title">{out ? '轉出' : '轉入'} · {accountName(t.account_id)}</span>
                          <span className="tx-sub">{t.note ?? ''}</span>
                        </span>
                        <span className="tx-amount muted">
                          {t.note === UNPAIRED_NOTE ? <span className="badge">待確認</span> : `${out ? '−' : '+'}${formatTWD(t.amount ?? 0)}`}
                        </span>
                      </button>
                    </li>
                  )
                }
                return (
                  <li key={t.id}>
                    <button className="tx" onClick={() => onEdit(t)}>
                      <span className="tx-icon" aria-hidden>{c?.icon ?? '🏷️'}</span>
                      <span className="tx-main">
                        <span className="tx-title">{t.merchant || c?.name || '待分類'}</span>
                        <span className="tx-sub">
                          {t.merchant ? c?.name ?? '🏷️ 待分類' : ''}{t.note ? `${t.merchant ? ' · ' : ''}${t.note}` : ''}
                        </span>
                      </span>
                      <span className="tx-amount">
                        {t.status === 'pending' ? <span className="badge">待確認</span> : formatTWD(t.amount ?? 0)}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))
      )}
    </>
  )
}
