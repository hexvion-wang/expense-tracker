import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Account, Category, Kind, Rule, Transaction } from '../lib/types'
import { ACCOUNT_TYPES } from '../lib/types'
import { parseAmount, toLocalInput } from '../lib/money'
import { deleteTransaction, isSplitReady, saveTransaction } from '../lib/api'
import { othersShare } from '../lib/report'
import { findRule } from '../lib/rules'
import { matchAccount, parseText } from '../lib/parser'
import { formatTWD } from '../lib/money'
import { allocate } from '../lib/allocate'
import { isExpr, resolveExpr } from '../lib/calc'
import { CalcButton, CalcPad, CalcResult } from './CalcPad'
import SplitRows from './SplitRows'
import type { Row } from './SplitRows'
import { Glyph } from './Glyph'

interface Props {
  categories: Category[]
  accounts: Account[]
  rules: Rule[]
  editing: Transaction | null // null = 新增
  onDone: () => void
  onCancel: () => void
}

export default function TransactionForm({ categories, accounts, rules, editing, onDone, onCancel }: Props) {
  const [amount, setAmount] = useState(editing?.amount != null ? String(editing.amount) : '')
  const [categoryId, setCategoryId] = useState<string | null>(editing?.category_id ?? null)
  const [accountId, setAccountId] = useState<string | null>(editing?.account_id ?? null)
  const [merchant, setMerchant] = useState(editing?.merchant ?? '')
  // 系統提示（⚠️ 開頭）只顯示、不當成備註儲存
  const systemHint = /^(⚠️|⏳|↔)/.test(editing?.note ?? '') ? editing!.note : null
  const [kind, setKind] = useState<Kind>(editing?.kind ?? 'expense')
  const isExpense = kind === 'expense'
  const [note, setNote] = useState(systemHint ? '' : editing?.note ?? '')
  // 分帳：別人要還我的金額
  const [splitOn, setSplitOn] = useState(editing?.shared_amount != null)
  const [shared, setShared] = useState(editing?.shared_amount != null ? String(editing.shared_amount) : '')
  const [pad, setPad] = useState(false)
  const amountValue = parseAmount(resolveExpr(amount))
  const sharedValue = parseAmount(shared)
  const canSplit = isExpense && isSplitReady()
  const [when, setWhen] = useState(toLocalInput(editing?.occurred_at ?? new Date().toISOString()))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // 使用者自己點過的欄位，規則就不再覆蓋
  const [touched, setTouched] = useState({ category: !!editing?.category_id, account: !!editing?.account_id, note: !!editing?.note && !systemHint })
  const [ruleHint, setRuleHint] = useState<string | null>(null)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasted, setPasted] = useState('')
  const [pasteResult, setPasteResult] = useState<string | null>(null)
  // 拆到其他分類（只有編輯既有的支出時）：原本這筆留下剩餘，拆出的每份新增一筆
  const [catSplit, setCatSplit] = useState<Row[]>([])
  const canCatSplit = !!editing && isExpense
  const activeAccounts = accounts.filter((a) => !a.archived || a.id === accountId)
  // 計算機的「帶入餘額」：用選好的帳戶；還沒選就用現金帳戶，並順便選起來
  const bookAccount = editing ? null : accounts.find((a) => a.id === accountId) ?? activeAccounts.find((a) => a.type === 'cash') ?? null
  // 帳戶列可以左右捲動：打開時把已選的帳戶捲到看得見的位置
  const accountRow = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = accountRow.current
    const sel = row?.querySelector<HTMLElement>('.selected')
    if (row && sel) row.scrollLeft = sel.offsetLeft - row.clientWidth / 2 + sel.offsetWidth / 2
  }, [])

  /** 貼上通知或簡訊文字 → 讀出金額、商家、時間、付款帳戶，並套用規則 */
  function recognize(text: string) {
    const t = text.trim()
    if (!t) return setPasteResult('請先貼上文字')
    const p = parseText(t, 'ocr')
    if (p.amount == null) return setPasteResult('⚠️ 讀不到金額，請手動輸入')
    if (p.currency !== 'TWD') {
      setPasteResult(`⚠️ 這是外幣 ${p.currency} ${p.amount}，請填入台幣金額`)
    } else {
      setAmount(String(p.amount))
    }
    if (p.merchant) onMerchantChange(p.merchant, t)
    if (p.occurredAt) setWhen(toLocalInput(p.occurredAt))
    const acc = matchAccount(t, accounts)
    if (acc && !touched.account) setAccountId(acc)
    if (p.currency === 'TWD') {
      setPasteResult(`✅ 已辨識：${formatTWD(p.amount)}${p.merchant ? `・${p.merchant}` : ''}${p.occurredAt ? `・${new Date(p.occurredAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}，請確認後儲存`)
    }
    setPasteOpen(false)
  }

  async function pasteFromClipboard() {
    try {
      const t = await navigator.clipboard.readText()
      setPasted(t)
      recognize(t)
    } catch {
      setPasteResult('無法讀取剪貼簿，請在下方欄位長按「貼上」')
    }
  }

  function onMerchantChange(value: string, context?: string) {
    setMerchant(value)
    const r = findRule(rules, value, context)
    if (!r) { setRuleHint(null); return }
    const cat = categories.find((c) => c.id === r.category_id)
    if (!touched.category) setCategoryId(r.category_id)
    if (!touched.account && r.account_id) setAccountId(r.account_id)
    if (!touched.note && r.note_template) setNote(r.note_template)
    setRuleHint(`已套用規則「${r.pattern}」→ ${cat?.icon ?? ''} ${cat?.name ?? ''}`)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const value = amountValue
    if (value == null) return setError(isExpr(amount) ? '金額的算式還沒打完，或算出來不大於 0' : '請輸入大於 0 的金額，最多兩位小數')
    if (!when) return setError('請選擇日期時間')
    const split = canSplit && splitOn
    if (split && sharedValue == null) return setError('請輸入別人要還你的金額，或關閉分帳')
    if (split && sharedValue! > value) return setError('別人要還的金額不能超過總額')
    // 拆到其他分類：先算好每一份，錯了就不存
    const pieces = canCatSplit && catSplit.length
      ? allocate(value, catSplit.map((r) => ({ categoryId: r.categoryId, amount: r.amount.trim() ? parseAmount(r.amount) ?? -1 : null })), categoryId, { keepRest: true })
      : null
    if (typeof pieces === 'string') return setError(pieces)
    const keep = pieces ? pieces[0].amount : value
    if (split && sharedValue! > keep) return setError('拆完後這筆剩下的金額，要大於等於別人要還的金額')
    setBusy(true)
    setError(null)
    try {
      // 先新增拆出去的幾筆，再把原本這筆改成剩下的金額（同帳戶、同時間，帳戶餘額不變）
      for (const p of pieces?.slice(1) ?? []) {
        await saveTransaction({
          amount: p.amount, kind: 'expense', category_id: p.categoryId, account_id: accountId,
          merchant: merchant.trim() || null, note: note.trim() || null,
          occurred_at: new Date(when).toISOString(), raw_text: null,
        })
      }
      await saveTransaction({
        amount: keep,
        kind,
        category_id: isExpense ? categoryId ?? categories.find((c) => c.name === '其他')?.id ?? null : null,
        account_id: accountId,
        merchant: isExpense ? merchant.trim() || null : null,
        note: note.trim() || null,
        ...(isSplitReady() ? { shared_amount: canSplit && splitOn ? sharedValue : null } : {}),
        occurred_at: new Date(when).toISOString(),
        // 原文只用來辨識，不存進資料庫；編輯「讀不到金額」的紀錄時，填好金額就清掉原文
        raw_text: null,
      }, editing?.id)
      onDone()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  async function remove() {
    if (!editing || !confirm('確定要刪除這筆紀錄嗎？')) return
    setBusy(true)
    try {
      await deleteTransaction(editing.id)
      onDone()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <form className="sheet" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button type="button" className="link" onClick={onCancel}>取消</button>
          <h2>{editing ? '編輯紀錄' : kind === 'income' ? '新增收入' : kind === 'expense' ? '新增支出' : '新增轉帳'}</h2>
          <button className="link strong" disabled={busy}>儲存</button>
        </div>

        {!editing && (
          <div className="paste-box">
            {pasteOpen ? (
              <>
                <textarea rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} autoFocus
                  placeholder="貼上通知、簡訊或 Email 的文字。iPhone 小技巧：在「照片」打開截圖，長按文字即可選取並拷貝" />
                <div className="row">
                  <button type="button" className="secondary fit grow" onClick={() => recognize(pasted)}>🔍 辨識</button>
                  <button type="button" className="link" onClick={() => setPasteOpen(false)}>收起</button>
                </div>
              </>
            ) : (
              <div className="row">
                <button type="button" className="secondary fit grow" onClick={pasteFromClipboard}>📋 從剪貼簿貼上並辨識</button>
                <button type="button" className="link" onClick={() => setPasteOpen(true)}>手動貼上</button>
              </div>
            )}
            {pasteResult && <p className="small hint" role="status">{pasteResult}</p>}
          </div>
        )}
        {systemHint && <p className="warn small">{systemHint}</p>}

        <div className="field">
          <span className="label">種類</span>
          <div className="segmented" role="group" aria-label="種類">
            {([['expense', '💸 支出', ''], ['transfer_out', '↗️ 轉出', '（不算支出）'], ['transfer_in', '↙️ 轉入', ''], ['income', '💰 收入', '']] as const).map(([k, label, sub]) => (
              <button type="button" key={k} aria-pressed={kind === k} className={`chip${kind === k ? ' selected' : ''}`} onClick={() => setKind(k)}>
                {label}{sub && <small>{sub}</small>}
              </button>
            ))}
          </div>
          {(kind === 'transfer_in' || kind === 'transfer_out') && <span className="hint">轉出、轉入只會調整帳戶餘額，不算進支出和報表</span>}
          {kind === 'income' && <span className="hint">收入會加到帳戶餘額，並算進首頁的「本月收入」與「結餘」；備註可填名稱，例如薪水、獎金</span>}
        </div>
        {editing?.raw_text && <p className="raw">原始內容：{editing.raw_text}</p>}

        <div className="field">
          <span className="label">金額</span>
          <span className="amount-field with-calc">
            <span className="amount-prefix" aria-hidden>NT$</span>
            <input className="amount-input" inputMode={pad ? 'none' : 'decimal'} autoFocus={!editing} placeholder="0" aria-label="金額（NT$）"
              value={amount} onChange={(e) => setAmount(e.target.value)} />
            <CalcButton open={pad} onToggle={() => setPad(!pad)} />
          </span>
          <CalcResult value={amount} />
          {pad && (
            <CalcPad value={amount} onChange={setAmount}
              book={bookAccount && {
                name: bookAccount.name, balance: bookAccount.balance,
                onUse: () => { setAccountId(bookAccount.id); setTouched((t) => ({ ...t, account: true })) },
              }} />
          )}
        </div>

        {canSplit && (
          <div className="field split-box">
            <label className="split-toggle">
              <span><span aria-hidden>🤝 </span>分帳（有人要還我錢）</span>
              <input type="checkbox" role="switch" checked={splitOn} onChange={(e) => setSplitOn(e.target.checked)} />
            </label>
            {splitOn && (
              <>
                <span className="label">別人要還我</span>
                <span className="amount-field small-amount">
                  <span className="amount-prefix" aria-hidden>NT$</span>
                  <input className="amount-input" inputMode="decimal" placeholder="0" aria-label="別人要還我的金額（NT$）"
                    value={shared} onChange={(e) => setShared(e.target.value)} />
                </span>
                <div className="chips split-quick" role="group" aria-label="平分">
                  {[2, 3, 4].map((n) => (
                    <button type="button" key={n} className="chip" disabled={amountValue == null}
                      onClick={() => amountValue != null && setShared(String(othersShare(amountValue, n)))}>
                      平分 ÷{n}
                    </button>
                  ))}
                </div>
                {amountValue != null && sharedValue != null && (
                  sharedValue > amountValue
                    ? <span className="hint warn">別人要還的金額超過總額了</span>
                    : <span className="hint split-mine">我的部分 <strong>{formatTWD(Math.round((amountValue - sharedValue) * 100) / 100)}</strong>，報表只算這部分；帳戶仍扣總額。收到錢後到 🔔 標記「已收到」</span>
                )}
              </>
            )}
          </div>
        )}

        {isExpense && <label className="field">
          <span className="label">商家（選填，會自動套用規則）</span>
          <input value={merchant} maxLength={200} onChange={(e) => onMerchantChange(e.target.value)} placeholder="例如：全家、Anthropic" />
          {ruleHint && <span className="hint">✨ {ruleHint}</span>}
        </label>}

        {isExpense && <div className="field">
          <span className="label">分類{!categoryId && '（未選擇時歸到「其他」）'}</span>
          <div className="cat-grid">
            {categories.map((c) => (
              <button type="button" key={c.id} aria-pressed={c.id === categoryId}
                className={`chip cat-tile${c.id === categoryId ? ' selected' : ''}`}
                onClick={() => { setCategoryId(c.id); setTouched((t) => ({ ...t, category: true })) }}>
                <span className="cat-icon"><Glyph icon={c.icon} /></span> <span className="cat-name">{c.name}</span>
              </button>
            ))}
          </div>
        </div>}

        {canCatSplit && (
          <div className="field">
            {catSplit.length === 0 ? (
              <button type="button" className="secondary fit" onClick={() => setCatSplit([{ categoryId: null, amount: '' }])}>✂️ 拆到其他分類</button>
            ) : (
              <>
                <span className="label">拆到其他分類（例如對帳差額裡有吃飯和看醫生）</span>
                <SplitRows categories={categories} rows={catSplit} onChange={setCatSplit} />
                {(() => {
                  if (amountValue == null) return null
                  const r = allocate(amountValue, catSplit.map((x) => ({ categoryId: x.categoryId, amount: x.amount.trim() ? parseAmount(x.amount) ?? -1 : null })), categoryId, { keepRest: true })
                  return typeof r === 'string'
                    ? <span className="hint warn">{r}</span>
                    : <span className="hint">這筆會留下 <strong>{formatTWD(r[0].amount)}</strong>，另外新增 {r.length - 1} 筆；付款帳戶和時間都一樣，餘額不變</span>
                })()}
              </>
            )}
          </div>
        )}

        {activeAccounts.length > 0 && (
          <div className="field">
            <span className="label">{isExpense ? '付款帳戶（選填，會自動扣餘額）' : kind === 'transfer_out' ? '從哪個帳戶轉出' : kind === 'income' ? '收入存到哪個帳戶' : '轉入哪個帳戶'}</span>
            <div className="chips scroll-row" ref={accountRow}>
              <button type="button" aria-pressed={accountId == null} className={`chip${accountId == null ? ' selected' : ''}`}
                onClick={() => { setAccountId(null); setTouched((t) => ({ ...t, account: true })) }}>不指定</button>
              {activeAccounts.map((a) => (
                <button type="button" key={a.id} aria-pressed={a.id === accountId}
                  className={`chip${a.id === accountId ? ' selected' : ''}`}
                  onClick={() => { setAccountId(a.id); setTouched((t) => ({ ...t, account: true })) }}>
                  {ACCOUNT_TYPES[a.type].icon} {a.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <label className="field">
          <span className="label">備註（選填）</span>
          <input value={note} maxLength={500} onChange={(e) => { setNote(e.target.value); setTouched((t) => ({ ...t, note: true })) }} />
        </label>
        <label className="field">
          <span className="label">日期時間</span>
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>

        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? '儲存中…' : '儲存'}</button>
        {editing && <button type="button" className="danger" disabled={busy} onClick={remove}>刪除這筆紀錄</button>}
      </form>
    </div>
  )
}
