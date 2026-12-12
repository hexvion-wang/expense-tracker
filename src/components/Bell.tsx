import { useState } from 'react'
import type { CategoryTotal } from '../lib/report'
import type { RecentEntry } from '../lib/notifications'
import Amount from './Amount'
import { Glyph } from './Glyph'

export interface BellData {
  uncategorized: number
  review: number
  overBudget: (CategoryTotal & { over: number })[]
  backupDue: boolean
  daysSinceBackup: number | null
  recent: RecentEntry[]
  receivables: number
  receivableSum: number
  unseen: boolean
  count: number
}

interface Props {
  data: BellData
  onOpen: () => void
  onFilter: (f: 'uncategorized' | 'review') => void
  onBudget: () => void
  onReceivables: () => void
  onBackup: () => Promise<string>
  onSnooze: () => void
}

/** 標題列右側的鈴鐺；點開是底部面板 */
export default function Bell({ data, onOpen, onFilter, onBudget, onReceivables, onBackup, onSnooze }: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const label = data.count ? `通知，${data.count} 件待處理` : data.unseen ? '通知，有新的自動記帳結果' : '通知'
  const fmt = (iso: string) => new Date(iso).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
  const go = (fn: () => void) => { setOpen(false); fn() }

  return (
    <>
      <button className="bell" aria-label={label} onClick={() => { setOpen(true); setStatus(null); onOpen() }}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9" />
          <path d="M10 20a2.2 2.2 0 0 0 4 0" />
        </svg>
        {data.count > 0 ? <span className="bell-badge">{data.count}</span> : data.unseen && <span className="bell-dot" />}
      </button>

      {open && (
        <div className="sheet-backdrop" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-label="通知" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <span />
              <h2>通知</h2>
              <button className="link strong" onClick={() => setOpen(false)}>完成</button>
            </div>

            {data.count === 0 && <p className="muted notice-empty">沒有需要處理的事 🎉</p>}
            <ul className="notice-list">
              {data.uncategorized > 0 && (
                <li><button className="notice" onClick={() => go(() => onFilter('uncategorized'))}>
                  <span className="notice-icon" aria-hidden><Glyph icon="🏷️" /></span>
                  <span className="notice-main"><span>{data.uncategorized} 筆消費待分類</span><span className="muted small">點進去選分類</span></span>
                  <span className="chev" aria-hidden>›</span>
                </button></li>
              )}
              {data.review > 0 && (
                <li><button className="notice" onClick={() => go(() => onFilter('review'))}>
                  <span className="notice-icon" aria-hidden><Glyph icon="⚠️" /></span>
                  <span className="notice-main"><span>{data.review} 筆待確認</span><span className="muted small">讀不到金額、外幣，或沒配對到的轉出</span></span>
                  <span className="chev" aria-hidden>›</span>
                </button></li>
              )}
              {data.receivables > 0 && (
                <li><button className="notice" onClick={() => go(onReceivables)}>
                  <span className="notice-icon" aria-hidden><Glyph icon="🤝" /></span>
                  <span className="notice-main"><span>{data.receivables} 筆分帳待收款</span><span className="muted small">共 <Amount value={data.receivableSum} />，收到錢時點進去標記</span></span>
                  <span className="chev" aria-hidden>›</span>
                </button></li>
              )}
              {data.overBudget.length > 0 && (
                <li><button className="notice" onClick={() => go(onBudget)}>
                  <span className="notice-icon" aria-hidden><Glyph icon="💸" /></span>
                  <span className="notice-main">
                    <span>本月 {data.overBudget.length} 個分類超出預算</span>
                    <span className="muted small">
                      {data.overBudget.map((o, i) => <span key={o.id ?? i}>{i ? '、' : ''}{o.icon} {o.name} 超出 <Amount value={o.over} /></span>)}
                    </span>
                  </span>
                  <span className="chev" aria-hidden>›</span>
                </button></li>
              )}
              {data.backupDue && (
                <li className="notice notice-backup">
                  <span className="notice-icon" aria-hidden><Glyph icon="🗄️" /></span>
                  <span className="notice-main">
                    <span>{data.daysSinceBackup == null ? '還沒有做過完整備份' : `已 ${data.daysSinceBackup} 天沒有完整備份`}</span>
                    <span className="notice-actions">
                      <button className="secondary center fit" disabled={busy}
                        onClick={async () => { setBusy(true); setStatus(await onBackup().catch((e: Error) => `失敗：${e.message}`)); setBusy(false) }}>
                        {busy ? '備份中…' : '立即備份'}
                      </button>
                      <button className="link" onClick={onSnooze}>7 天後再提醒</button>
                    </span>
                    {status && <span className="muted small" role="status">{status}</span>}
                  </span>
                </li>
              )}
            </ul>

            {data.recent.length > 0 && (
              <>
                <h3 className="sub notice-recent-title">最近</h3>
                <ul className="recent-list">
                  {data.recent.map((r, i) => (
                    <li key={i}><span className="muted small">{fmt(r.at)}</span><span>{r.text}</span></li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
