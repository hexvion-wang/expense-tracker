import type { Account, Category, Transaction } from '../lib/types'
import { UNPAIRED_NOTE } from '../lib/api'
import type { Month } from '../lib/money'
import Amount from '../components/Amount'
import { budgetUse, groupByDay, incomeTotal, myShare, total } from '../lib/report'
import { formatTWD } from '../lib/money'
import MonthSwitcher from '../components/MonthSwitcher'
import { Glyph } from '../components/Glyph'

interface Props {
  month: Month
  onMonthChange: (m: Month) => void
  transactions: Transaction[]
  categories: Category[]
  accounts: Account[]
  onEdit: (t: Transaction) => void
  /** 從鈴鐺進來的篩選：列出所有月份需要處理的紀錄 */
  filter: 'all' | 'uncategorized' | 'review'
  filtered: Transaction[]
  onClearFilter: () => void
  /** 還沒收回的分帳支出 id */
  unsettled: Set<string>
}

export default function HomePage({ month, onMonthChange, transactions, categories, accounts, onEdit, filter, filtered, onClearFilter, unsettled }: Props) {
  const sum = total(transactions)
  // 預算只跟「有設預算的分類」比，跟股票 Dashboard 的算法一樣
  const { budget, spent: budgetSpent } = budgetUse(transactions, categories)
  const isExpense = (t: Transaction) => (t.kind ?? 'expense') === 'expense'
  const shown = filter === 'all' ? transactions : filtered
  const accountName = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? '未指定帳戶'

  const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })
  const expenseCount = transactions.filter((t) => isExpense(t) && t.status === 'confirmed' && t.amount != null).length
  const now = new Date()
  const isThisMonth = month.year === now.getFullYear() && month.month === now.getMonth() + 1
  const days = isThisMonth ? now.getDate() : new Date(month.year, month.month, 0).getDate()
  const perDay = expenseCount ? sum / days : 0
  const income = incomeTotal(transactions)

  return (
    <>
      {filter === 'all' && <>
      <MonthSwitcher month={month} onChange={onMonthChange} />
      <section className="card hero">
        <p className="label">本月支出</p>
        <p className="total"><Amount value={sum} /></p>
        {budget > 0 && (
          <>
            <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={budgetSpent}>
              <div className={`meter-fill${budgetSpent > budget ? ' over' : ''}`} style={{ width: `${Math.min(100, (budgetSpent / budget) * 100)}%` }} />
            </div>
            <p className="small hero-budget">
              {budgetSpent > budget
                ? <span className="warn">⚠️ 超出預算 <Amount value={budgetSpent - budget} /></span>
                : <span className="label">預算剩餘 <Amount value={budget - budgetSpent} /></span>}
              <span className="muted">已用 <Amount value={budgetSpent} /> / <Amount value={budget} /></span>
            </p>
          </>
        )}
        <div className="hero-stats three">
          <div><p className="muted small">本月收入</p><p className="num"><Amount value={income} /></p></div>
          <div><p className="muted small">結餘</p><p className="num"><Amount value={income - sum} /></p></div>
          <div><p className="muted small">{isThisMonth ? '日均（至今）' : '每日平均'}</p><p className="num"><Amount value={Math.round(perDay)} /></p></div>
        </div>
      </section>
      </>}

      {filter !== 'all' && (
        <div className="filter-pill-row">
          <span className="filter-pill">
            正在顯示：{filter === 'uncategorized' ? '🏷️ 待分類' : '⚠️ 待確認'}（所有月份）
            <button aria-label="顯示全部紀錄" onClick={onClearFilter}>✕</button>
          </span>
        </div>
      )}

      {shown.length === 0 ? (
        <p className="empty">{filter === 'all' ? '這個月還沒有紀錄，點右下角的 ＋ 新增第一筆吧！' : '都處理完了 🎉'}</p>
      ) : (
        groupByDay(shown).map((g) => (
          <section key={g.day} className="day-group">
            <h3 className="day">{g.day}<Amount value={total(g.items)} /></h3>
            <ul className="tx-list">
              {g.items.map((t) => {
                const c = categories.find((x) => x.id === t.category_id)
                const systemNote = /^(⚠️|⏳|↔)/.test(t.note ?? '') ? t.note : null
                if (t.kind === 'income') {
                  return (
                    <li key={t.id}>
                      <button className="tx income" onClick={() => onEdit(t)}>
                        <span className="tx-icon" aria-hidden><Glyph icon="💰" /></span>
                        <span className="tx-main">
                          <span className="tx-title">{t.note || '收入'} · {accountName(t.account_id)}</span>
                          <span className="tx-sub">{fmtTime(t.occurred_at)}</span>
                        </span>
                        <span className="tx-amount"><Amount value={t.amount ?? 0} sign="+" /></span>
                      </button>
                    </li>
                  )
                }
                if (!isExpense(t)) {
                  const out = t.kind === 'transfer_out'
                  return (
                    <li key={t.id}>
                      <button className="tx transfer" onClick={() => onEdit(t)}>
                        <span className="tx-icon" aria-hidden><Glyph icon={out ? '↗️' : '↙️'} /></span>
                        <span className="tx-main">
                          <span className="tx-title">{out ? '轉出' : '轉入'} · {accountName(t.account_id)}</span>
                          <span className="tx-sub">{[systemNote ?? t.note, fmtTime(t.occurred_at)].filter(Boolean).join(' · ')}</span>
                        </span>
                        <span className="tx-amount">
                          {t.note === UNPAIRED_NOTE ? <span className="badge">待確認</span> : <Amount value={t.amount ?? 0} sign={out ? '−' : '+'} />}
                        </span>
                      </button>
                    </li>
                  )
                }
                const sub = systemNote
                  ? [systemNote]
                  : [t.merchant ? c?.name ?? '🏷️ 待分類' : null, t.account_id ? accountName(t.account_id) : null, fmtTime(t.occurred_at), t.note]
                const split = t.shared_amount != null && t.status === 'confirmed'
                const owed = split && unsettled.has(t.id)
                return (
                  <li key={t.id}>
                    <button className="tx" onClick={() => onEdit(t)}>
                      <span className="tx-icon" aria-hidden><Glyph icon={c?.icon ?? '🏷️'} /></span>
                      <span className="tx-main">
                        <span className="tx-title">{t.merchant || c?.name || '待分類'}</span>
                        <span className="tx-sub">{sub.filter(Boolean).join(' · ')}</span>
                        {split && (
                          <span className={`tx-sub tx-split${owed ? '' : ' done'}`}>
                            <span className="nowrap">{owed ? `🤝 待收 ${formatTWD(t.shared_amount ?? 0)}` : '🤝 ✓ 已收回'}</span> · <span className="nowrap">總額 {formatTWD(t.amount ?? 0).replace('NT$ ', '')}</span>
                          </span>
                        )}
                      </span>
                      <span className="tx-amount">
                        {t.status === 'pending' ? <span className="badge">待確認</span> : <Amount value={split ? myShare(t) : t.amount ?? 0} />}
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
