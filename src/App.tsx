import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import { ensureDefaultCategories } from './lib/seed'
import { isUncategorized, listAccounts, listCategories, listIncomeRules, listNeedsAttention, listReceivables, listRules, listTransactions, needsReview, processPending } from './lib/api'
import { currentMonth, monthRange, type Month } from './lib/money'
import type { Account, Category, IncomeRule, Rule, Transaction } from './lib/types'
import { getLockSettings, setLockSettings } from './lib/lock'
import { lastBackupAt } from './lib/backupReminder'
import { addRecent, attentionCount, backupDue, backupSnoozeUntil, hasUnseen, lastSeenAt, markRecentSeen, overBudget, recentEntries, snoozeBackup } from './lib/notifications'
import { byCategory } from './lib/report'
import { runFullBackup } from './lib/backup'
import Bell from './components/Bell'
import Login from './components/Login'
import LockScreen from './components/LockScreen'
import TransactionForm from './components/TransactionForm'
import ReceivablesSheet from './components/ReceivablesSheet'
import RulesSection from './components/RulesSection'
import ExportSection from './components/ExportSection'
import LockSection from './components/LockSection'
import ShortcutSection from './components/ShortcutSection'
import IncomeRulesSection from './components/IncomeRulesSection'
import HomePage from './pages/HomePage'
import ReportsPage from './pages/ReportsPage'
import AssetsPage from './pages/AssetsPage'
import CategoriesPage from './pages/CategoriesPage'
import { Glyph } from './components/Glyph'

function signOut() {
  setLockSettings(null) // 登出時一併關閉這台裝置的 App 鎖
  return supabase!.auth.signOut()
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false) })
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!supabase) {
    return (
      <main className="app">
        <h1>我的記帳本</h1>
        <section className="card">
          <h2>尚未設定資料庫</h2>
          <p className="muted">缺少 Supabase 的連線設定（VITE_SUPABASE_URL、VITE_SUPABASE_ANON_KEY）。請依照 docs/supabase-setup.md 設定。</p>
        </section>
      </main>
    )
  }
  if (loading) return <main className="app"><p className="muted">載入中…</p></main>
  if (!session) {
    return (
      <main className="app auth">
        <div className="brand">
          <img className="brand-tile" src={`${import.meta.env.BASE_URL}icon-v2.svg`} alt="" />
          <h1>我的記帳本</h1>
          <p className="muted">私人記帳・只有你看得到</p>
        </div>
        <Login client={supabase} />
      </main>
    )
  }
  return <LockGate><Shell email={session.user.email ?? ''} /></LockGate>
}

/** 有開 App 鎖時：啟動時、以及離開 App 超過設定時間後回來時，要先用 Face ID 解鎖 */
function LockGate({ children }: { children: React.ReactNode }) {
  const [locked, setLocked] = useState(() => getLockSettings() != null)
  const hiddenAt = useRef<number | null>(null)

  useEffect(() => {
    const onChange = () => {
      const s = getLockSettings()
      if (!s) return
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now()
        if (s.afterMinutes === 0) setLocked(true) // 立即上鎖，也讓多工切換畫面看不到內容
      } else if (hiddenAt.current != null && Date.now() - hiddenAt.current >= s.afterMinutes * 60_000) {
        setLocked(true)
      }
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])

  const settings = getLockSettings()
  if (locked && settings) return <LockScreen settings={settings} onUnlocked={() => setLocked(false)} onSignOut={signOut} />
  return <>{children}</>
}

type Tab = 'home' | 'reports' | 'assets' | 'settings'

function Shell({ email }: { email: string }) {
  const [tab, setTab] = useState<Tab>('home')
  const [month, setMonth] = useState<Month>(currentMonth())
  const [categories, setCategories] = useState<Category[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [rules, setRules] = useState<Rule[]>([])
  const [incomeRules, setIncomeRules] = useState<IncomeRule[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<Transaction | 'new' | null>(null)
  const [attention, setAttention] = useState<Transaction[]>([])
  const [receivables, setReceivables] = useState<Transaction[]>([])
  const [receivablesOpen, setReceivablesOpen] = useState(false)
  const [filter, setFilter] = useState<'all' | 'uncategorized' | 'review'>('all')
  const [recent, setRecent] = useState(recentEntries())
  const [seenAt, setSeenAt] = useState(lastSeenAt())
  const [, setTick] = useState(0) // 備份、稍後提醒等存在手機上的狀態改變後重新計算
  const fail = (e: Error) => setError(e.message)

  const loadCategories = useCallback(async () => {
    await ensureDefaultCategories(supabase!)
    setCategories(await listCategories())
  }, [])
  const loadAccounts = useCallback(async () => setAccounts(await listAccounts()), [])
  const loadRules = useCallback(async () => setRules(await listRules()), [])
  // 還沒執行 008 的話讀不到收入規則：當作沒有規則，不影響其他功能
  const loadIncomeRules = useCallback(async () => setIncomeRules(await listIncomeRules().catch(() => [])), [])
  const loadTransactions = useCallback(async () => {
    const { start, end } = monthRange(month)
    // 同時更新「所有月份裡需要處理的紀錄」，給鈴鐺與篩選用
    const [txs, att] = await Promise.all([listTransactions(start, end), listNeedsAttention()])
    setTransactions(txs)
    setAttention(att)
    // 讀過紀錄後才知道資料庫有沒有分帳欄位（009），所以待收款放在後面讀
    setReceivables(await listReceivables())
  }, [month])

  useEffect(() => { loadAccounts().catch(fail); loadRules().catch(fail); loadIncomeRules() }, [loadAccounts, loadRules, loadIncomeRules])
  useEffect(() => { loadTransactions().catch(fail) }, [loadTransactions])

  // 處理捷徑送進來的紀錄（用最新的規則、帳戶、分類），有變動就重新整理畫面
  const busyAuto = useRef(false)
  const runAuto = useCallback(async () => {
    if (busyAuto.current) return
    busyAuto.current = true
    try {
      const [r, a, c, ir] = await Promise.all([listRules(), listAccounts(), listCategories(), listIncomeRules().catch(() => [])])
      const res = await processPending(r, a, c, ir)
      if (res.confirmed + res.merged + res.transfers + res.income + res.ignored > 0 || res.needsReview > 0) {
        await Promise.all([loadTransactions(), loadAccounts()])
      }
      const parts = [
        res.confirmed && `已自動記帳 ${res.confirmed} 筆`,
        res.merged && `合併重複 ${res.merged} 筆`,
        res.income && `💰 收入 ${res.income} 筆`,
        res.transfers && `轉帳 ${res.transfers} 筆`,
        res.uncategorized && `🏷️ ${res.uncategorized} 筆待分類`,
        res.needsReview && `⚠️ ${res.needsReview} 筆轉出待確認`,
        res.emptyNotices && `⚠️ ${res.emptyNotices} 則推播沒有內容`,
        res.ignored && `略過 ${res.ignored} 則無關通知`,
      ].filter(Boolean)
      // 自動記帳結果只記在鈴鐺的「最近」，不跳出提示
      if (parts.length) setRecent(addRecent(`✨ ${parts.join('，')}`))
    } catch (e) { fail(e as Error) } finally { busyAuto.current = false }
  }, [loadTransactions, loadAccounts])

  useEffect(() => { loadCategories().then(runAuto).catch(fail) }, [loadCategories, runAuto])

  // 從背景切回 App 時：重新整理並處理新的自動紀錄
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      loadTransactions().catch(() => {})
      loadAccounts().catch(() => {})
      runAuto()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [loadTransactions, loadAccounts, runAuto])

  const refreshTxAndAccounts = () => { loadTransactions().catch(fail); loadAccounts().catch(fail) }
  const titles: Record<Tab, string> = { home: '我的記帳本', reports: '報表', assets: '資產', settings: '設定' }
  const last = lastBackupAt()
  const uncategorizedList = attention.filter(isUncategorized)
  const reviewList = attention.filter(needsReview)
  const over = overBudget(byCategory(transactions, categories))
  const due = (transactions.length > 0 || attention.length > 0) && backupDue(last, backupSnoozeUntil())
  const bellData = {
    uncategorized: uncategorizedList.length,
    review: reviewList.length,
    overBudget: over,
    backupDue: due,
    daysSinceBackup: last ? Math.floor((Date.now() - last.getTime()) / 86_400_000) : null,
    recent,
    unseen: hasUnseen(recent, seenAt),
    receivables: receivables.length,
    receivableSum: receivables.reduce((s, t) => s + (t.shared_amount ?? 0), 0),
    count: attentionCount({ uncategorized: uncategorizedList.length, review: reviewList.length, overBudget: over.length, backup: due, receivables: receivables.length }),
  }

  return (
    <>
      <main className="app with-tabs">
        <header className="page-head">
          <h1>{titles[tab]}</h1>
          <Bell data={bellData}
            onOpen={() => { markRecentSeen(); setSeenAt(lastSeenAt()) }}
            onFilter={(f) => { setFilter(f); setTab('home') }}
            onBudget={() => setTab('reports')}
            onReceivables={() => setReceivablesOpen(true)}
            onBackup={async () => { const r = await runFullBackup(); setTick((n) => n + 1); return r === 'cancelled' ? '已取消' : '✅ 完整備份已產生' }}
            onSnooze={() => { snoozeBackup(); setTick((n) => n + 1) }} />
        </header>
        {/* 錯誤訊息直接顯示，不收進鈴鐺 */}
        {error && <p className="error" role="alert">讀取失敗：{error}（如果是新功能，請確認已在 SQL Editor 執行最新的 migration）</p>}
        {tab === 'home' && (
          <HomePage month={month} onMonthChange={setMonth} transactions={transactions} categories={categories} accounts={accounts} onEdit={setForm}
            filter={filter} onClearFilter={() => setFilter('all')}
            filtered={filter === 'uncategorized' ? uncategorizedList : filter === 'review' ? reviewList : []}
            unsettled={new Set(receivables.map((t) => t.id))} />
        )}
        {tab === 'reports' && (
          <ReportsPage month={month} onMonthChange={setMonth} transactions={transactions} categories={categories} />
        )}
        {tab === 'assets' && <AssetsPage accounts={accounts} categories={categories} onChanged={() => { loadAccounts().catch(fail); loadTransactions().catch(() => {}) }} />}
        {tab === 'settings' && (
          <>
            <CategoriesPage categories={categories} onChanged={() => { loadCategories().catch(fail); loadTransactions().catch(() => {}) }} />
            <RulesSection rules={rules} categories={categories} accounts={accounts}
              onChanged={() => { loadRules().catch(fail); refreshTxAndAccounts() }} />
            <IncomeRulesSection rules={incomeRules} accounts={accounts}
              onChanged={() => { loadIncomeRules(); refreshTxAndAccounts() }} />
            <ShortcutSection />
            <ExportSection month={month} monthTransactions={transactions} categories={categories} accounts={accounts} />
            <LockSection email={email} />
            <section className="card">
              <h2>帳號</h2>
              <p className="muted small">已登入：{email}</p>
              <button className="danger" onClick={signOut}>登出</button>
            </section>
          </>
        )}
      </main>

      {/* ＋ 放在分頁列正中間：任何頁面都能記帳，也不會蓋住清單內容 */}
      <nav className="tabbar" aria-label="主要分頁">
        {([['home', '🏠', '首頁'], ['reports', '📊', '報表'], ['add', '', ''], ['assets', '🏦', '資產'], ['settings', '⚙️', '設定']] as const).map(([key, icon, label]) =>
          key === 'add' ? (
            <button key="add" className="fab" aria-label="新增支出" onClick={() => setForm('new')}><span aria-hidden>＋</span></button>
          ) : (
            <button key={key} className={tab === key ? 'active' : ''} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>
              <span aria-hidden><Glyph icon={icon} size={24} /></span>{label}
            </button>
          ))}
      </nav>

      {form && (
        <TransactionForm categories={categories} accounts={accounts} rules={rules} editing={form === 'new' ? null : form}
          onCancel={() => setForm(null)}
          onDone={() => { setForm(null); refreshTxAndAccounts() }} />
      )}
      {receivablesOpen && (
        <ReceivablesSheet receivables={receivables} accounts={accounts}
          onClose={() => setReceivablesOpen(false)} onChanged={refreshTxAndAccounts} />
      )}
    </>
  )
}
