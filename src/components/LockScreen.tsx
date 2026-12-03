import { useState } from 'react'
import { unlock, type LockSettings } from '../lib/lock'

export default function LockScreen({ settings, onUnlocked, onSignOut }: {
  settings: LockSettings; onUnlocked: () => void; onSignOut: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function tryUnlock() {
    setBusy(true)
    setError(null)
    try {
      if (await unlock(settings)) onUnlocked()
      else setError('驗證沒有通過，請再試一次')
    } catch (e) {
      setError((e as Error).name === 'NotAllowedError' ? '已取消或逾時，請再試一次' : `無法使用 Face ID：${(e as Error).message}`)
    }
    setBusy(false)
  }

  return (
    <main className="app lock">
      <div className="lock-icon" aria-hidden>
        <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
          <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" />
          <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      </div>
      <h1>我的記帳本</h1>
      <p className="muted">已上鎖</p>
      <button className="primary" disabled={busy} onClick={tryUnlock}>{busy ? '驗證中…' : '用 Face ID 解鎖'}</button>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="link" onClick={() => { if (confirm('登出後需要用 Email 與密碼重新登入，App 鎖也會一併關閉。')) onSignOut() }}>
        無法使用 Face ID？登出改用密碼登入
      </button>
    </main>
  )
}
