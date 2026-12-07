// 從簡訊、Apple Pay、截圖文字中讀出金額、幣別、商家、時間
import type { Account } from './types'

export interface Parsed {
  amount: number | null
  currency: string | null // 'TWD' 或外幣代碼
  merchant: string | null
  occurredAt: string | null // ISO；讀不到則 null
}

const NUM = '([0-9][0-9,]*(?:\\.[0-9]{1,2})?)'
const toNumber = (s: string): number | null => {
  if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(s)) return null
  const n = Number(s.replace(/,/g, ''))
  return n > 0 && n < 100_000_000 ? n : null
}

const TWD_PATTERNS = [
  new RegExp(`(?:NT\\$|NTD|TWD|新[臺台]幣|[臺台]幣)\\s*${NUM}`, 'i'),
  new RegExp(`${NUM}\\s*(?:元|TWD|NTD)`, 'i'),
  new RegExp(`(?:金額|消費|刷卡|支付|付款|交易|扣款)[^0-9$\\n]{0,8}\\$\\s*${NUM}`),
]
const FOREIGN = new RegExp(`(?:\\b(USD|JPY|EUR|HKD|CNY|RMB|KRW|GBP|SGD|AUD|CAD|THB)\\s*\\$?\\s*${NUM}|\\b(US|HK|S|A|C)\\$\\s*${NUM})`, 'i')
const BARE_DOLLAR = new RegExp(`\\$\\s*${NUM}`, 'g')

export function parseAmount(text: string): { amount: number; currency: string } | null {
  for (const re of TWD_PATTERNS) {
    const m = text.match(re)
    const n = m && toNumber(m[1])
    if (n) return { amount: n, currency: 'TWD' }
  }
  const f = text.match(FOREIGN)
  if (f) {
    const code = (f[1] ?? `${f[3]}D`).toUpperCase().replace('RMB', 'CNY')
    const n = toNumber(f[2] ?? f[4])
    if (n) return { amount: n, currency: code }
  }
  // 只有一個「$金額」時視為台幣（台灣的 App 常這樣寫）
  const bare = [...text.matchAll(BARE_DOLLAR)].map((m) => toNumber(m[1])).filter((n): n is number => n != null)
  if (bare.length === 1 || (bare.length > 1 && bare.every((n) => n === bare[0]))) return { amount: bare[0], currency: 'TWD' }
  return null
}

const STOP = '(?=\\s*(?:[，,。；;|｜:：\\n]|$|消費|刷卡|交易|金額|付款|回饋|NT\\$|新[臺台]幣|TWD|\\$|已|，))'
const MERCHANT_PATTERNS = [
  // 標籤前面不能緊接中文字（避免把「便利商店」的「商店」當成標籤），後面要有冒號或空白
  new RegExp(`(?<![\\u4e00-\\u9fff])(?:商店\\s*名稱|特店\\s*名稱|店家\\s*名稱|交易\\s*商店|交易\\s*內容|消費\\s*商店|消費\\s*地點|收款方|商家|商店|特店|店家|店名)(?:\\s*[:：]\\s*|\\s+)([^\\n，,。；;|｜]+?)${STOP}`),
  /在\s*([^\n，,。；;\d\s][^\n，,。；;]{0,29}?)\s*(?:消費|刷卡|交易|使用)/,
  // 富邦推播：「於11/16 22:42:18CLAUDE.AI消費臺幣480元」，時間後面直接接商家
  /\d{1,2}:\d{2}(?::\d{2})?[ \t]*([^\n，,。；;\d\s【】\[\]()（）][^\n，,。；;【】]*?)\s*(?:消費|刷卡)/,
  /於\s*([^\n，,。；;\d/\s][^\n，,。；;]{0,29}?)\s*(?:消費|刷卡)/,
  /向\s*([^\n，,。；;]+?)\s*(?:付款|支付)/,
]

function cleanMerchant(s: string | undefined): string | null {
  if (!s) return null
  const m = s.replace(/\s+/g, ' ').replace(/^[:：\s]+|[\s:：]+$/g, '').slice(0, 60)
  if (m.length < 2 || /^[\d\s/:.\-]+$/.test(m) || /^(您|你)/.test(m)) return null
  // 銀行制式說明文字不是商家（例如富邦信件的「於本行網路銀行信用卡「服務申請」項目設定之卡片消費通知」）
  if (/[「」『』]|本行|網路銀行|設定之|服務申請/.test(m)) return null
  // 交易動作不是商家（例如 Richart「09:30 刷卡消費」會被誤抓成「刷卡」）
  if (/^(刷卡|消費|交易|付款|扣款|支付|轉帳|轉出|入帳)/.test(m)) return null
  // 國泰「暫無商店資訊」；單獨的兩個大寫字母多半是消費地區（TW、US），不是商家
  if (/^暫無/.test(m) || /^[A-Z]{2}$/.test(m)) return null
  return m
}

const OCR_SKIP = /通知|付款完成|付款成功|交易成功|支付成功|完成|金額|NT\$|\$|元|付款方式|交易|日期|時間|訂單|明細|返回|點數|回饋|LINE Pay|街口|全支付|收據|^\d|^[A-Z]?\d|分享|關閉/i

export function parseMerchant(text: string, source?: string): string | null {
  for (const re of MERCHANT_PATTERNS) {
    const m = cleanMerchant(text.match(re)?.[1] ?? text.replace(/\n/g, ' ').match(re)?.[1])
    if (m) return m
  }
  if (source === 'ocr') {
    // 截圖：付款完成畫面通常是「付款完成 → 店名 → 金額」，取第一行不是關鍵字的文字
    const line = text.split('\n').map((l) => l.trim()).find((l) => l.length >= 2 && l.length <= 40 && !OCR_SKIP.test(l))
    return cleanMerchant(line)
  }
  return null
}

/** 讀出交易時間；now 是收到通知的時間。只接受過去 90 天內（避免把其他日期誤認） */
export function parseDate(text: string, now = new Date()): string | null {
  // 通知常見的「昨天 晚上 10:42」「今天 下午 2:05」
  const rel = text.match(/(今天|昨天)\s*(上午|早上|凌晨|中午|下午|晚上)?\s*(\d{1,2})[:：](\d{2})/)
  if (rel) {
    let h = +rel[3]
    if (['下午', '晚上'].includes(rel[2]) && h < 12) h += 12
    if (['凌晨', '上午', '早上'].includes(rel[2]) && h === 12) h = 0
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (rel[1] === '昨天' ? 1 : 0), h, +rel[4])
    return d.getTime() <= now.getTime() + 60_000 ? d.toISOString() : null
  }
  // 民國年（富邦 Email：「消費日期：115 年 11 月 16 日」「消費時間：22:42:18」）
  const roc = text.match(/(1\d{2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/)
  if (roc) {
    const t = text.match(/(?:時間|時刻)\s*[:：]?\s*(\d{1,2}):(\d{2})/)
    const d = new Date(+roc[1] + 1911, +roc[2] - 1, +roc[3], t ? +t[1] : 12, t ? +t[2] : 0)
    const diff = now.getTime() - d.getTime()
    if (!t && d.toDateString() === now.toDateString()) return null
    if (diff > -86_400_000 && diff < 90 * 86_400_000) return d.toISOString()
    // 不在範圍內的民國日期多半是信件底下的說明文字（例如國泰「基準日為104年9月1日」），改看其他日期
  }
  const full = text.match(/(20\d{2})[/.-](\d{1,2})[/.-](\d{1,2})\s*(?:(\d{1,2}):(\d{2}))?/)
  // 「12/03 10:21」或 Richart 的「12/03-18:53」
  const short = full ? null : text.match(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])[\s-]*(?:(\d{1,2}):(\d{2}))?/)
  let d: Date | null = null
  // 日期和時間分在兩個欄位時（例如「授權日期：2026/11/15」「授權時間：18:27」）
  const labeledTime = text.match(/(?:時間|時刻)\s*[:：]?\s*(\d{1,2}):(\d{2})/)
  if (full && !full[4] && labeledTime) { full[4] = labeledTime[1]; full[5] = labeledTime[2] }
  if (full) d = new Date(+full[1], +full[2] - 1, +full[3], full[4] ? +full[4] : 12, full[5] ? +full[5] : 0)
  else if (short) {
    d = new Date(now.getFullYear(), +short[1] - 1, +short[2], short[3] ? +short[3] : 12, short[4] ? +short[4] : 0)
    if (d.getTime() > now.getTime() + 86_400_000) d.setFullYear(d.getFullYear() - 1) // 12/31 的簡訊在 1/1 才處理
  }
  if (!d || isNaN(d.getTime())) return null
  // 只有日期、沒有時間，而且就是收到通知的當天：回傳 null，改用收到的時間（比中午 12 點準）
  const hasTime = full ? !!full[4] : !!short?.[3]
  if (!hasTime && d.toDateString() === now.toDateString()) return null
  const diff = now.getTime() - d.getTime()
  return diff > -86_400_000 && diff < 90 * 86_400_000 ? d.toISOString() : null
}

const TABLE_LABEL = /金額|日期|時間|商店|名稱|類別|地區|卡別|卡號|備註|特店|店家|商家|交易/

/** 直式表格的標題：例如「消費金額」「商店名稱」「行動卡號後4碼」 */
const CELL_LABEL = /^(?:[一-鿿]{0,4}(?:金額|日期|時間|名稱|類別|地區|卡別|卡號|備註|後4碼|後四碼))+$/
const LOOKS_DATE = /^\d{2,4}[/.-]\d{1,2}[/.-]\d{1,2}$/
const LOOKS_TIME = /^\d{1,2}:\d{2}(?::\d{2})?$/
const LOOKS_MONEY = /^(?:NT\$|US\$|\$|[A-Z]{3}\s*)?-?[\d,]+(?:\.\d+)?\s*元?$/

/** 這個數值放得進這個標題嗎？（空白儲存格會整行消失，要靠內容判斷是哪一欄） */
function fits(label: string, v: string): boolean {
  if (/日期/.test(label)) return LOOKS_DATE.test(v)
  if (/時間/.test(label)) return LOOKS_TIME.test(v)
  if (/金額/.test(label)) return LOOKS_MONEY.test(v)
  if (/卡號|後4碼|後四碼/.test(label)) return /^[\d*＊xX]{4,}$/.test(v)
  return !LOOKS_DATE.test(v) && !LOOKS_TIME.test(v) && !LOOKS_MONEY.test(v)
}

const singleCell = (l: string) => (/^[^\t]+\t$/.test(l) ? l.slice(0, -1).trim() : null)

/**
 * 直式表格：每個儲存格各佔一行、以 Tab 結尾（國泰世華的 HTML 信件轉成文字後是這樣）。
 * 先是一排標題、再一排數值；空白儲存格會整行消失，所以依內容把數值對到標題。
 */
function expandCellTables(lines: string[]): string[] {
  const pairs: string[] = []
  let i = 0
  while (i < lines.length) {
    const labels: string[] = []
    for (let c = singleCell(lines[i] ?? ''); c != null && CELL_LABEL.test(c); c = singleCell(lines[++i] ?? '')) labels.push(c)
    if (!labels.length) {
      i++
      continue
    }
    const vals: string[] = []
    for (let c = singleCell(lines[i] ?? ''); c != null && !CELL_LABEL.test(c) && vals.length < labels.length; c = singleCell(lines[++i] ?? '')) vals.push(c)
    let v = 0
    if (labels.length >= 2) for (const label of labels) if (v < vals.length && fits(label, vals[v])) pairs.push(`${label}：${vals[v++]}`)
  }
  return pairs
}

/**
 * Email 常用表格排版：一列標題、下一列數值（用 Tab 分隔），或每個儲存格各佔一行的直式表格。
 * 轉成「標題：數值」，放在最前面，讓後續規則優先使用。
 */
export function expandTables(text: string): string {
  const lines = text.split('\n')
  const pairs: string[] = expandCellTables(lines)
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!lines[i].includes('\t') || !lines[i + 1].includes('\t')) continue
    if (singleCell(lines[i]) != null || singleCell(lines[i + 1]) != null) continue // 直式表格上面處理過了
    const head = lines[i].split('\t').map((c) => c.trim())
    const vals = lines[i + 1].split('\t').map((c) => c.trim())
    if (head.length !== vals.length) continue
    const labels = head.filter(Boolean)
    if (!labels.length || !labels.every((h) => h.length <= 12 && !/[$/：:]/.test(h)) || !labels.some((h) => TABLE_LABEL.test(h))) continue
    head.forEach((h, j) => { if (h && vals[j]) pairs.push(`${h}：${vals[j]}`) })
    i++ // 數值列已使用
  }
  return pairs.length ? pairs.join('\n') + '\n' + text : text
}

/** 銀行信件自帶的消費類別，例如國泰的「消費類別：餐飲」 */
export function parseBankCategory(text: string): string | null {
  return expandTables(text).match(/(?:消費|交易)類別\s*[:：]\s*([^\n\t：:]{1,10})/)?.[1].trim() || null
}

export function parseText(text: string, source?: string, now = new Date()): Parsed {
  const t = expandTables(text)
  const a = parseAmount(t)
  return { amount: a?.amount ?? null, currency: a?.currency ?? null, merchant: parseMerchant(t, source), occurredAt: parseDate(t, now) }
}

/** 從文字找出付款帳戶：「末四碼 1234」這類寫法，或文字中出現帳戶名稱 */
export function matchAccount(text: string, accounts: Pick<Account, 'id' | 'name' | 'last4' | 'archived'>[]): string | null {
  const active = accounts.filter((a) => !a.archived)
  for (const a of active) {
    if (a.last4 && new RegExp(`(?:末四碼|末4碼|末碼|尾號|尾數|後四碼|卡號|[*＊xX]{2,}|卡)\\D{0,6}${a.last4}(?!\\d)`).test(text)) return a.id
  }
  const lower = text.toLowerCase()
  const byName = active.filter((a) => a.name.length >= 2 && lower.includes(a.name.toLowerCase()))
  return byName.length === 1 ? byName[0].id : null
}
