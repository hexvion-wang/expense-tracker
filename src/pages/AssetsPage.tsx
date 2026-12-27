import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Account, AccountType, Category } from '../lib/types'
import { ACCOUNT_TYPES } from '../lib/types'
import { formatTWD, parseAmount } from '../lib/money'
import Amount from '../components/Amount'
import { addAdjustment, deleteAccount, saveAccount, saveTransaction } from '../lib/api'
import { allocate } from '../lib/allocate'
import { isExpr, resolveExpr } from '../lib/calc'
import { CalcButton, CalcPad, CalcResult } from '../components/CalcPad'
import SplitRows from '../components/SplitRows'
import type { Row } from '../components/SplitRows'
import { hasLongNumber, SENSITIVE_HINT } from '../lib/sensitive'
import { Glyph } from '../components/Glyph'
import AccountSheet from '../components/AccountSheet'

interface Props { accounts: Account[]; categories: Category[]; onChanged: () => void }

export default function AssetsPage({ accounts, categories, onChanged }: Props) {
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const [adjusting, setAdjusting] = useState<Account | null>(null)
  const [viewing, setViewing] = useState<Account | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const active = accounts.filter((a) => !a.archived)
  const assets = active.filter((a) => a.balance > 0).reduce((s, a) => s + a.balance, 0)
  const debts = active.filter((a) => a.balance < 0).reduce((s, a) => s + a.balance, 0)
  const visible = showArchived ? accounts : active
  const done = () => { setEditing(null); setAdjusting(null); onChanged() }

  return (
    <>
      <section className="card hero">
        <p className="label">淨資產</p>
        <p className="total"><Amount value={assets + debts} /></p>
        {assets - debts > 0 && (
          <div className="ratio" role="img" aria-label={`資產 ${formatTWD(assets)}，負債 ${formatTWD(-debts)}`}>
            <div className="ratio-assets" style={{ flexGrow: assets }} />
            {debts < 0 && <div className="ratio-debts" style={{ flexGrow: -debts }} />}
          </div>
        )}
        <div className="split">
          <div>
            <p className="label small"><span className="key key-assets" aria-hidden />資產</p>
            <p className="num"><Amount value={assets} /></p>
          </div>
          <div>
            <p className="label small"><span className="key key-debts" aria-hidden />負債{assets > 0 && debts < 0 && <span className="muted">（負債比 {Math.round((-debts / assets) * 100)}%）</span>}</p>
            <p className="num"><Amount value={-debts} /></p>
          </div>
        </div>
      </section>

      <div className="row-between section-head">
        <h2>帳戶</h2>
        <button className="link" onClick={() => setEditing('new')}>＋ 新增帳戶</button>
      </div>

      {visible.length === 0 ? (
        <p className="empty">還沒有帳戶。新增你的銀行、信用卡、LINE Pay 或現金吧！</p>
      ) : (
        (Object.keys(ACCOUNT_TYPES) as AccountType[]).map((type) => {
          const list = visible.filter((a) => a.type === type)
          if (list.length === 0) return null
          return (
            <section key={type} className="day-group">
              <h3 className="day">{ACCOUNT_TYPES[type].label}<Amount value={list.filter((a) => !a.archived).reduce((s, a) => s + a.balance, 0)} /></h3>
              <ul className="tx-list">
                {list.map((a) => (
                  <li key={a.id} className="account-row">
                    <button className="tx" onClick={() => setViewing(a)} aria-label={`${a.name}，看明細`}>
                      <span className={`tx-icon acct-tile acct-${a.type}`} aria-hidden><Glyph icon={ACCOUNT_TYPES[a.type].icon} /></span>
                      <span className="tx-main">
                        <span className="tx-title">{a.name}{a.archived && '（已封存）'}</span>
                        <span className="tx-sub">{[a.institution, a.last4 && `末四碼 ${a.last4}`].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className="tx-amount"><Amount value={a.balance} /></span>
                    </button>
                    <button className="adjust-btn" onClick={() => setAdjusting(a)}>校正</button>
                  </li>
                ))}
              </ul>
            </section>
          )
        })
      )}
      {accounts.some((a) => a.archived) && (
        <button className="link" onClick={() => setShowArchived(!showArchived)}>{showArchived ? '隱藏已封存帳戶' : '顯示已封存帳戶'}</button>
      )}
      <p className="muted small note-box">
        🔐 只存帳戶暱稱、末 4 碼與餘額。<strong>不要</strong>輸入完整帳號、卡號、有效期限、CVV 或任何密碼。
      </p>

      {viewing && <AccountSheet account={viewing} categories={categories} onClose={() => setViewing(null)} onEdit={() => { setEditing(viewing); setViewing(null) }} />}
      {editing && <AccountForm account={editing === 'new' ? null : editing} nextOrder={accounts.length} onCancel={() => setEditing(null)} onDone={done} />}
      {adjusting && <AdjustForm account={adjusting} categories={categories} onCancel={() => setAdjusting(null)} onDone={done} />}
    </>
  )
}

function parseSigned(input: string): number | null {
  const s = input.replace(/[,\s]/g, '')
  return /^-?\d{1,12}(\.\d{1,2})?$/.test(s) ? Number(s) : null
}

function AccountForm({ account, nextOrder, onCancel, onDone }: {
  account: Account | null; nextOrder: number; onCancel: () => void; onDone: () => void
}) {
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<AccountType>(account?.type ?? 'bank')
  const [institution, setInstitution] = useState(account?.institution ?? '')
  const [last4, setLast4] = useState(account?.last4 ?? '')
  const [opening, setOpening] = useState(account ? String(account.opening_balance) : '')
  const [note, setNote] = useState(account?.note ?? '')
  const [archived, setArchived] = useState(account?.archived ?? false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('請輸入帳戶名稱')
    if ([name, institution, note].some(hasLongNumber)) return setError(SENSITIVE_HINT)
    if (last4 && !/^\d{4}$/.test(last4)) return setError('末四碼請輸入 4 個數字，或留空')
    const ob = opening.trim() ? parseSigned(opening) : 0
    if (ob == null) return setError('期初餘額請輸入數字（信用卡欠款可輸入負數）')
    setBusy(true)
    try {
      await saveAccount({
        name: name.trim(), type, institution: institution.trim() || null, last4: last4 || null,
        opening_balance: ob, note: note.trim() || null, archived,
      }, account?.id, nextOrder)
      onDone()
    } catch (err) { setError((err as Error).message); setBusy(false) }
  }

  async function remove() {
    if (!account || !confirm(`刪除「${account.name}」？\n相關的支出紀錄會保留，但不再連結到這個帳戶；餘額校正紀錄會一併刪除。\n\n如果只是不再使用，建議改用「封存」。`)) return
    setBusy(true)
    try { await deleteAccount(account.id); onDone() } catch (err) { setError((err as Error).message); setBusy(false) }
  }

  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <form className="sheet" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button type="button" className="link" onClick={onCancel}>取消</button>
          <h2>{account ? '編輯帳戶' : '新增帳戶'}</h2>
          <button className="link strong" disabled={busy}>儲存</button>
        </div>
        <div className="field">
          <span className="label">類型</span>
          <div className="chips">
            {(Object.entries(ACCOUNT_TYPES) as [AccountType, { label: string; icon: string }][]).map(([key, t]) => (
              <button type="button" key={key} aria-pressed={type === key} className={`chip${type === key ? ' selected' : ''}`} onClick={() => setType(key)}>
                {t.icon} {t.label}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          <span className="label">名稱</span>
          <input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="例如：國泰活存、LINE Pay Money" />
        </label>
        <div className="row">
          <label className="field grow">
            <span className="label">機構（選填）</span>
            <input value={institution} maxLength={50} onChange={(e) => setInstitution(e.target.value)} placeholder="例如：國泰世華" />
          </label>
          <label className="field last4-field">
            <span className="label">末四碼</span>
            <input inputMode="numeric" value={last4} maxLength={4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))} placeholder="選填" />
          </label>
        </div>
        <label className="field">
          <span className="label">期初餘額（NT$）{type === 'credit_card' && '— 信用卡未繳金額請填負數'}</span>
          <input inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" />
        </label>
        <label className="field">
          <span className="label">備註（選填）</span>
          <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="例如：結帳日 每月 5 號" />
        </label>
        {account && (
          <label className="check">
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
            封存（不再顯示於選單與淨資產，但保留紀錄）
          </label>
        )}
        <p className="muted small">🔐 請勿輸入完整帳號、卡號、CVV 或密碼。</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>儲存</button>
        {account && <button type="button" className="danger" disabled={busy} onClick={remove}>刪除這個帳戶</button>}
      </form>
    </div>
  )
}

/** 對帳時錢變少的差額，預設歸到這個分類（沒有就是「待分類」） */
const RECONCILE_CATEGORY = '生活花費'

function AdjustForm({ account, categories, onCancel, onDone }: { account: Account; categories: Category[]; onCancel: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<'set' | 'delta'>('set')
  const [value, setValue] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // 錢變少時，差額記成支出（可以分類、之後再拆）；現金帳戶預設打開
  const [asExpense, setAsExpense] = useState(account.type === 'cash')
  const [restCat, setRestCat] = useState<string | null>(categories.find((c) => c.name === RECONCILE_CATEGORY)?.id ?? null)
  const [rows, setRows] = useState<Row[]>([])
  const [pad, setPad] = useState(false)
  const n = parseSigned(resolveExpr(value))
  const delta = n == null ? null : mode === 'set' ? Math.round((n - account.balance) * 100) / 100 : n
  const spend = delta != null && delta < 0 && asExpense
  const parts = spend ? allocate(-delta!, rows.map((r) => ({ categoryId: r.categoryId, amount: r.amount.trim() ? parseAmount(r.amount) ?? -1 : null })), restCat) : null

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (delta == null) return setError(isExpr(value) ? '算式還沒打完' : '請輸入數字')
    if (delta === 0) return onCancel()
    if (hasLongNumber(note)) return setError(SENSITIVE_HINT)
    if (typeof parts === 'string') return setError(parts)
    setBusy(true)
    try {
      if (parts) {
        // 差額記成支出：一份一筆，都從這個帳戶扣
        const when = new Date().toISOString()
        for (const p of parts) {
          await saveTransaction({
            amount: p.amount, kind: 'expense', category_id: p.categoryId, account_id: account.id,
            merchant: null, note: note.trim() || '對帳差額', occurred_at: when, raw_text: null,
          })
        }
      } else {
        await addAdjustment(account.id, delta, note.trim() || (mode === 'set' ? '對帳校正' : null))
      }
      onDone()
    } catch (err) { setError((err as Error).message); setBusy(false) }
  }

  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <form className="sheet" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button type="button" className="link" onClick={onCancel}>取消</button>
          <h2>校正「{account.name}」</h2>
          <button className="link strong" disabled={busy}>儲存</button>
        </div>
        <p className="muted">目前 App 計算的餘額：<strong>{formatTWD(account.balance)}</strong></p>
        <div className="chips field">
          <button type="button" aria-pressed={mode === 'set'} className={`chip${mode === 'set' ? ' selected' : ''}`} onClick={() => setMode('set')}>設定實際餘額</button>
          <button type="button" aria-pressed={mode === 'delta'} className={`chip${mode === 'delta' ? ' selected' : ''}`} onClick={() => setMode('delta')}>增加／減少</button>
        </div>
        <div className="field">
          <span className="label">{mode === 'set' ? (account.type === 'cash' ? '手上實際有多少現金' : '銀行 App 上顯示的實際餘額') : '金額（增加填正數、減少填負數）'}</span>
          <span className="amount-field with-calc no-prefix">
            <input className="amount-input" inputMode={pad ? 'none' : 'decimal'} autoFocus aria-label="金額（NT$）" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0" />
            <CalcButton open={pad} onToggle={() => setPad(!pad)} />
          </span>
          <CalcResult value={value} />
          {pad && <CalcPad value={value} onChange={setValue} />}
          {delta != null && delta !== 0 && <span className="hint">將{delta > 0 ? '增加' : '減少'} {formatTWD(Math.abs(delta))}，校正後餘額 {formatTWD(account.balance + delta)}</span>}
        </div>
        {delta != null && delta < 0 && (
          <div className="field split-box">
            <label className="split-toggle">
              <span><span aria-hidden>🧾 </span>差額記成支出</span>
              <input type="checkbox" role="switch" checked={asExpense} onChange={(e) => setAsExpense(e.target.checked)} />
            </label>
            {asExpense ? (
              <>
                <span className="hint">少掉的 {formatTWD(-delta)} 會記成支出（算進報表），之後可以在紀錄裡再拆到不同分類</span>
                <label className="label" htmlFor="rest-cat">歸到</label>
                <select id="rest-cat" value={restCat ?? ''} onChange={(e) => setRestCat(e.target.value || null)}>
                  <option value="">🏷️ 待分類（之後再分）</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
                </select>
                {!categories.some((c) => c.name === RECONCILE_CATEGORY) && <span className="hint">想固定歸到「{RECONCILE_CATEGORY}」，可以到「分類」新增這個分類</span>}
                <span className="label">知道其中幾筆是什麼？拆出來（選填）</span>
                <SplitRows categories={categories} rows={rows} onChange={setRows} />
                {Array.isArray(parts) && parts.length > 1 && (
                  <span className="hint">會記 {parts.length} 筆：{parts.map((p) => `${categories.find((c) => c.id === p.categoryId)?.name ?? '待分類'} ${formatTWD(p.amount)}`).join('、')}</span>
                )}
                {typeof parts === 'string' && <span className="hint warn">{parts}</span>}
              </>
            ) : (
              <span className="hint">只調整餘額，不算進支出和報表</span>
            )}
          </div>
        )}
        <label className="field">
          <span className="label">說明（選填）</span>
          <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={spend ? '對帳差額' : mode === 'set' ? '對帳校正' : '例如：薪水入帳、繳卡費'} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>儲存</button>
      </form>
    </div>
  )
}
