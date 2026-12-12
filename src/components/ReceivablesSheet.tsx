import { useEffect, useState } from 'react'
import type { Account, Transaction } from '../lib/types'
import { ACCOUNT_TYPES } from '../lib/types'
import { linkRepayment, listRepaymentCandidates, recordRepayment } from '../lib/api'
import { formatTWD, parseAmount } from '../lib/money'
import Amount from './Amount'
import { Glyph } from './Glyph'

interface Props {
  receivables: Transaction[]
  accounts: Account[]
  onClose: () => void
  onChanged: () => void
}

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric', weekday: 'short' })
const fmtTime = (iso: string) => new Date(iso).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

/** 🤝 待收款：列出還沒收回的分帳，收到錢時連到既有的轉入，或新增一筆還款 */
export default function ReceivablesSheet({ receivables, accounts, onClose, onChanged }: Props) {
  const [picked, setPicked] = useState<Transaction | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const sum = receivables.reduce((s, t) => s + (t.shared_amount ?? 0), 0)

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="待收款" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          {picked ? <button className="link" onClick={() => setPicked(null)}>‹ 返回</button> : <span />}
          <h2>{picked ? '已收到還款' : '待收款'}</h2>
          <button className="link strong" onClick={onClose}>完成</button>
        </div>

        {picked
          ? <Receive expense={picked} accounts={accounts} onDone={(msg) => { setPicked(null); setStatus(msg); onChanged() }} />
          : <>
              {status && <p className="small hint" role="status">✅ {status}</p>}
              {receivables.length === 0
                ? <p className="muted notice-empty">都收回來了 🎉</p>
                : <>
                    <p className="muted small">共 {receivables.length} 筆，待收 <Amount value={sum} /></p>
                    <ul className="notice-list">
                      {receivables.map((t) => (
                        <li key={t.id}>
                          <button className="notice" onClick={() => { setStatus(null); setPicked(t) }}>
                            <span className="notice-icon" aria-hidden><Glyph icon="🤝" /></span>
                            <span className="notice-main">
                              <span>{t.merchant || '分帳'}</span>
                              <span className="muted small">{fmtDay(t.occurred_at)} · 總額 {formatTWD(t.amount ?? 0)}</span>
                            </span>
                            <span className="receivable-amount"><Amount value={t.shared_amount ?? 0} /><span className="small accent-text">已收到 ›</span></span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>}
            </>}
      </div>
    </div>
  )
}

function Receive({ expense, accounts, onDone }: { expense: Transaction; accounts: Account[]; onDone: (msg: string) => void }) {
  const owed = expense.shared_amount ?? 0
  const [candidates, setCandidates] = useState<Transaction[] | null>(null)
  const active = accounts.filter((a) => !a.archived)
  const [accountId, setAccountId] = useState<string | null>(active.find((a) => a.type === 'cash')?.id ?? null)
  const [amount, setAmount] = useState(String(owed))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const accountName = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? '未指定帳戶'

  useEffect(() => {
    listRepaymentCandidates(expense).then(setCandidates).catch((e: Error) => { setCandidates([]); setError(e.message) })
  }, [expense])

  async function run(fn: () => Promise<void>, msg: string) {
    setBusy(true)
    setError(null)
    try { await fn(); onDone(msg) } catch (e) { setError((e as Error).message); setBusy(false) }
  }

  function record() {
    const v = parseAmount(amount)
    if (v == null) return setError('請輸入收到的金額')
    run(() => recordRepayment(expense, accountId, v, new Date().toISOString()), `已記錄 ${expense.merchant || '分帳'} 的還款 ${formatTWD(v)}，${accountName(accountId)} 餘額已加回`)
  }

  return (
    <>
      <p className="receive-summary">
        <span>{expense.merchant || '分帳'}</span>
        <span className="muted small">{fmtDay(expense.occurred_at)} · 待收 <Amount value={owed} /></span>
      </p>

      <h3 className="sub">A. 錢已經自動記進來了</h3>
      <p className="muted small">例如家人轉帳，銀行推播已經記成一筆「轉入」：點它連起來，餘額不會重複加</p>
      {candidates == null
        ? <p className="muted small">讀取中…</p>
        : candidates.length === 0
          ? <p className="muted small">找不到可以對應的轉入</p>
          : <ul className="notice-list">
              {candidates.map((c) => (
                <li key={c.id}>
                  <button className="notice" disabled={busy}
                    onClick={() => run(() => linkRepayment(expense, c.id), `已把 ${fmtTime(c.occurred_at)} 的轉入連到 ${expense.merchant || '分帳'}`)}>
                    <span className="notice-icon" aria-hidden><Glyph icon="↙️" /></span>
                    <span className="notice-main">
                      <span>轉入 · {accountName(c.account_id)}</span>
                      <span className="muted small">{fmtTime(c.occurred_at)}{c.amount === owed ? ' · ✓ 金額相符' : ''}</span>
                    </span>
                    <span className="receivable-amount"><Amount value={c.amount ?? 0} sign="+" /></span>
                  </button>
                </li>
              ))}
            </ul>}

      <h3 className="sub">B. 收到現金，或還沒有紀錄</h3>
      <p className="muted small">新增一筆「分帳還款」的轉入，選的帳戶餘額會加回來</p>
      <label className="field">
        <span className="label">收到的金額</span>
        <span className="amount-field small-amount">
          <span className="amount-prefix" aria-hidden>NT$</span>
          <input className="amount-input" inputMode="decimal" aria-label="收到的金額（NT$）" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </span>
      </label>
      {active.length > 0 && (
        <div className="field">
          <span className="label">存到哪個帳戶</span>
          <div className="chips scroll-row">
            <button type="button" aria-pressed={accountId == null} className={`chip${accountId == null ? ' selected' : ''}`} onClick={() => setAccountId(null)}>不指定</button>
            {active.map((a) => (
              <button type="button" key={a.id} aria-pressed={a.id === accountId} className={`chip${a.id === accountId ? ' selected' : ''}`} onClick={() => setAccountId(a.id)}>
                {ACCOUNT_TYPES[a.type].icon} {a.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy} onClick={record}>{busy ? '儲存中…' : '記一筆還款'}</button>
    </>
  )
}
