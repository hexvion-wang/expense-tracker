import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Account, IncomeRule } from '../lib/types'
import { ACCOUNT_TYPES } from '../lib/types'
import { applyIncomeRulesToPast, deleteIncomeRule, saveIncomeRule } from '../lib/api'
import { parseAmount } from '../lib/money'
import Amount from './Amount'
import { Glyph } from './Glyph'

interface Props { rules: IncomeRule[]; accounts: Account[]; onChanged: () => void }

/** 收入規則：指定帳戶的入帳達到門檻 → 記成收入（例如薪水） */
export default function IncomeRulesSection({ rules, accounts, onChanged }: Props) {
  const [editing, setEditing] = useState<IncomeRule | 'new' | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? '（帳戶已刪除）'

  async function applyPast() {
    setBusy(true); setStatus(null)
    try {
      const n = await applyIncomeRulesToPast(rules)
      setStatus(n ? `已把 ${n} 筆過去的入帳改成收入` : '沒有符合的過去入帳')
      onChanged()
    } catch (e) { setStatus(`失敗：${(e as Error).message}`) }
    setBusy(false)
  }

  return (
    <section className="card">
      <div className="row-between">
        <h2>收入規則</h2>
        <button className="link" onClick={() => setEditing('new')}>＋ 新增規則</button>
      </div>
      <p className="muted small">指定帳戶的入帳達到門檻金額，就記成收入（例如薪水）；其他入帳仍是轉入，只更新餘額。</p>
      {rules.length === 0 ? (
        <p className="muted">還沒有規則。例如：富邦活存入帳 ≥ NT$ 30,000 → 薪水。</p>
      ) : (
        <ul className="plain-list">
          {rules.map((r) => (
            <li key={r.id}>
              <button className={`tx${r.enabled ? '' : ' disabled'}`} onClick={() => setEditing(r)}>
                <span className="tx-icon" aria-hidden><Glyph icon="💰" /></span>
                <span className="tx-main">
                  <span className="tx-title">{r.label}{!r.enabled && '（停用）'}</span>
                  <span className="tx-sub">{name(r.account_id)} 入帳 ≥ <Amount value={r.min_amount} /></span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {rules.length > 0 && <button className="link" disabled={busy} onClick={applyPast}>{busy ? '套用中…' : '套用到過去的入帳'}</button>}
      {status && <p className="muted small" role="status">{status}</p>}
      {editing && (
        <IncomeRuleForm rule={editing === 'new' ? null : editing} accounts={accounts}
          onCancel={() => setEditing(null)} onDone={() => { setEditing(null); onChanged() }} />
      )}
    </section>
  )
}

function IncomeRuleForm({ rule, accounts, onCancel, onDone }: {
  rule: IncomeRule | null; accounts: Account[]; onCancel: () => void; onDone: () => void
}) {
  const choices = accounts.filter((a) => !a.archived && (a.type === 'bank' || a.type === 'e_wallet' || a.type === 'other'))
  const [accountId, setAccountId] = useState(rule?.account_id ?? choices[0]?.id ?? '')
  const [min, setMin] = useState(rule ? String(rule.min_amount) : '')
  const [label, setLabel] = useState(rule?.label ?? '薪水')
  const [enabled, setEnabled] = useState(rule?.enabled ?? true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const m = parseAmount(min)
    if (!accountId) return setError('請先在「資產」新增銀行帳戶')
    if (m == null) return setError('門檻請輸入大於 0 的金額')
    if (!label.trim()) return setError('請輸入名稱')
    setBusy(true)
    try { await saveIncomeRule({ account_id: accountId, min_amount: m, label: label.trim(), enabled }, rule?.id); onDone() }
    catch (err) { setError((err as Error).message); setBusy(false) }
  }

  async function remove() {
    if (!rule || !confirm('刪除這條收入規則？已經記成收入的紀錄不會改變。')) return
    setBusy(true)
    try { await deleteIncomeRule(rule.id); onDone() } catch (err) { setError((err as Error).message); setBusy(false) }
  }

  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <form className="sheet" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button type="button" className="link" onClick={onCancel}>取消</button>
          <h2>{rule ? '編輯收入規則' : '新增收入規則'}</h2>
          <button className="link strong" disabled={busy}>儲存</button>
        </div>
        <div className="field">
          <span className="label">入帳的帳戶</span>
          <div className="chips scroll-row">
            {choices.map((a) => (
              <button type="button" key={a.id} aria-pressed={a.id === accountId} className={`chip${a.id === accountId ? ' selected' : ''}`} onClick={() => setAccountId(a.id)}>
                {ACCOUNT_TYPES[a.type].icon} {a.name}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          <span className="label">金額門檻（入帳金額達到這個數字以上才算收入）</span>
          <span className="amount-field">
            <span className="amount-prefix" aria-hidden>NT$</span>
            <input className="amount-input" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder="30000" aria-label="金額門檻（NT$）" />
          </span>
        </label>
        <label className="field">
          <span className="label">名稱</span>
          <input value={label} maxLength={20} onChange={(e) => setLabel(e.target.value)} placeholder="薪水" />
        </label>
        <label className="check">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> 啟用這條規則
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>儲存</button>
        {rule && <button type="button" className="danger" disabled={busy} onClick={remove}>刪除這條規則</button>}
      </form>
    </div>
  )
}
