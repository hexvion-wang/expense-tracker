import { useEffect, useState } from 'react'
import type { Account, Category } from '../lib/types'
import { ACCOUNT_TYPES } from '../lib/types'
import { listAccountActivity } from '../lib/api'
import { accountHistory, kindLabel } from '../lib/accountHistory'
import { formatTWD } from '../lib/money'
import Amount from './Amount'
import { Glyph } from './Glyph'

interface Props {
  account: Account
  categories: Category[]
  onClose: () => void
  onEdit: () => void
}

const PAGE = 50
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric', weekday: 'short' })
const KIND_ICON: Record<string, string> = { income: '↙️', transfer_in: '↙️', transfer_out: '↗️', adjust: '⚙️', expense: '💸' }

/** 帳戶明細：每一筆進出和當時的餘額（唯讀） */
export default function AccountSheet({ account, categories, onClose, onEdit }: Props) {
  const [data, setData] = useState<ReturnType<typeof accountHistory> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE)
  const owe = account.type === 'credit_card'
  const word = owe ? '欠款' : '餘額'
  // 信用卡用「欠款」看：數字反過來
  const show = (v: number) => owe ? -v : v

  useEffect(() => {
    let alive = true
    listAccountActivity(account.id)
      .then(({ transactions, adjustments }) => { if (alive) setData(accountHistory(account, transactions, adjustments, categories)) })
      .catch((e) => { if (alive) setError((e as Error).message) })
    return () => { alive = false }
  }, [account, categories])

  const signed = (v: number) => v === 0 ? formatTWD(0) : `${v > 0 ? '+' : '−'}${formatTWD(Math.abs(v))}`

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={`${account.name}明細`} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button className="link" onClick={onEdit}>編輯帳戶</button>
          <h2>{account.name}</h2>
          <button className="link strong" onClick={onClose}>完成</button>
        </div>

        {error && <p className="error" role="alert">讀取失敗：{error}</p>}
        {!data && !error && <p className="muted">讀取中…</p>}
        {data && <>
          <div className="acct-sum">
            <div><span className="label small">目前{word}</span><b><Amount value={show(data.balance)} /></b></div>
            <div><span className="label small">開戶{word}</span><b><Amount value={show(data.opening)} /></b></div>
            <div><span className="label small">紀錄</span><b>{data.rows.length} 筆</b></div>
          </div>
          {data.rows.length === 0
            ? <p className="muted notice-empty">這個帳戶還沒有任何進出紀錄。</p>
            : <ul className="notice-list acct-history">
                {data.rows.slice(0, shown).map((r) => (
                  <li key={r.id} className={r.pending ? 'pending' : ''}>
                    <div className="notice">
                      <span className="notice-icon" aria-hidden><Glyph icon={r.category?.icon ?? KIND_ICON[r.kind] ?? ACCOUNT_TYPES[account.type].icon} /></span>
                      <span className="notice-main">
                        <span className="acct-history-title">{r.title}</span>
                        <span className="muted small">
                          {[fmtDay(r.at), kindLabel(r.kind) !== r.title ? kindLabel(r.kind) : null, r.category && r.category.name !== r.title ? r.category.name : null, r.note,
                            r.shared ? `含別人要還 ${formatTWD(r.shared)}` : null, r.pending ? '待確認，還沒扣' : null].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className="acct-history-amt">
                        <b className={r.delta > 0 ? 'in' : ''}>{r.pending ? '—' : signed(r.delta)}</b>
                        <span className="muted small">{owe ? '欠' : '剩'} {formatTWD(show(r.balance))}</span>
                      </span>
                    </div>
                  </li>
                ))}
                {shown >= data.rows.length && (
                  <li className="acct-history-open muted small">開戶{word} {formatTWD(show(data.opening))}</li>
                )}
              </ul>}
          {shown < data.rows.length && (
            <button className="link acct-more" onClick={() => setShown((n) => n + PAGE)}>再顯示 {Math.min(PAGE, data.rows.length - shown)} 筆</button>
          )}
        </>}
      </div>
    </div>
  )
}
