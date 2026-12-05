// 🔔 通知：從現有資料算出「要你處理的事」，以及最近的自動記帳結果
// 「最近」清單與「7 天後再提醒」只存在這支手機（localStorage），讀不到時照常運作
import { getItem, setItem } from './storage'
import { backupOverdue } from './backupReminder'
import type { CategoryTotal } from './report'

export interface RecentEntry { at: string; text: string }

const RECENT_KEY = 'recent-auto'
const SEEN_KEY = 'recent-seen-at'
const SNOOZE_KEY = 'backup-snooze-until'
export const RECENT_LIMIT = 10
export const SNOOZE_DAYS = 7

export function parseRecent(raw: string | null): RecentEntry[] {
  try {
    const v = JSON.parse(raw ?? '[]')
    return Array.isArray(v) ? v.filter((e) => typeof e?.at === 'string' && typeof e?.text === 'string').slice(0, RECENT_LIMIT) : []
  } catch { return [] }
}

/** 新的放最前面，最多保留 10 則 */
export function pushRecent(list: RecentEntry[], text: string, now = new Date()): RecentEntry[] {
  return [{ at: now.toISOString(), text }, ...list].slice(0, RECENT_LIMIT)
}

export const recentEntries = () => parseRecent(getItem(RECENT_KEY))
export function addRecent(text: string): RecentEntry[] {
  const next = pushRecent(recentEntries(), text)
  setItem(RECENT_KEY, JSON.stringify(next))
  return next
}

export const lastSeenAt = () => getItem(SEEN_KEY)
export const markRecentSeen = (now = new Date()) => setItem(SEEN_KEY, now.toISOString())
export const hasUnseen = (list: RecentEntry[], seenAt: string | null) => !!list[0] && (!seenAt || list[0].at > seenAt)

export const backupSnoozeUntil = () => getItem(SNOOZE_KEY)
export function snoozeBackup(now = new Date()): void {
  setItem(SNOOZE_KEY, new Date(now.getTime() + SNOOZE_DAYS * 86_400_000).toISOString())
}
/** 超過 30 天沒備份，而且不在「稍後再提醒」期間 */
export function backupDue(last: Date | null, snoozeUntil: string | null, now = new Date()): boolean {
  if (!backupOverdue(last, now)) return false
  return !snoozeUntil || new Date(snoozeUntil).getTime() <= now.getTime()
}

/** 本月超出預算的分類 */
export function overBudget(rows: CategoryTotal[]): (CategoryTotal & { over: number })[] {
  return rows.filter((r) => r.budget != null && r.budget > 0 && r.amount > r.budget).map((r) => ({ ...r, over: r.amount - r.budget! }))
}

/** 鈴鐺上的數字：待辦「件數」（每一類事情算一件；「最近」不算） */
export function attentionCount(x: { uncategorized: number; review: number; overBudget: number; backup: boolean; receivables?: number }): number {
  return [x.uncategorized > 0, x.review > 0, x.overBudget > 0, x.backup, (x.receivables ?? 0) > 0].filter(Boolean).length
}
