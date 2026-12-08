// App 推播通知（iOS 27「收到通知時」自動化）的判斷：
// 這是消費、轉入、轉出，還是可以忽略的通知？是哪家銀行、哪個帳戶？
import type { Account, AccountType, Kind } from './types'

export type NoticeKind = Kind | 'ignore'

const FOREIGN = /外幣/
const PROMO = /優惠|活動|抽獎|限時|好禮|登錄|折扣|專屬|邀請|加碼|首刷|滿\s*[\d,]+\s*[元送]|立即(?:申辦|領取|參加)|贈|紅利點數/
const TRANSFER_IN = /入帳|轉入|存入|匯入|收款|退款|退刷/
const TRANSFER_OUT = /轉出|出帳|提款|提領|取款|匯出|轉帳給|跨行轉|扣款-轉帳/
// 從銀行帳戶領現金（例如富邦「【存款扣款-提領】…有金額扣款臺幣…」）：錢只是換到錢包，不是花掉
const WITHDRAW = /提領|提款|取款|領現/

/** 是不是「從銀行領現金」的通知（帳戶轉出、錢進到自己的錢包） */
export function isCashWithdrawal(text: string): boolean {
  return WITHDRAW.test(text) && !/轉帳|轉出|匯出|刷卡|消費/.test(text) && !FOREIGN.test(text)
}
const EXPENSE = /刷卡|消費|付款完成|付款成功|扣款|支付成功|交易成功/
// 預告通知（例如預約轉帳「預計於12/08扣款」）：錢還沒動，等真的扣款的通知再記
const AHEAD = /預計|將於|即將|預定/
const DONE = /成功|已(?:完成|執行|扣款|轉出|入帳)|有金額(?:扣款|入帳)/

/** 是不是「還沒發生」的預告通知 */
export function isAdvanceNotice(text: string): boolean {
  return AHEAD.test(text) && !DONE.test(text)
}

/**
 * 銀行信裡的「信用卡繳款」通知不是消費（例如富邦「您繳納之信用卡帳款已入帳」：信件底下有
 * 「信用卡即時消費通知」的廣告字，會被 Gmail 腳本一起抓進來）。
 * 注意：國泰消費彙整信的頁面標題是「信用卡繳款入帳彙整通知」，所以不能只看「繳款入帳」。
 */
export function isCardPaymentNotice(text: string): boolean {
  return /繳納之?信用卡帳款|信用卡帳款已入帳|繳款金額/.test(text)
}

/** 判斷推播的種類；外幣、廣告、看不懂的回傳 ignore */
export function classifyNotice(text: string): NoticeKind {
  if (FOREIGN.test(text)) return 'ignore' // 外幣帳戶不自動處理（手動校正）
  if (PROMO.test(text) && !/付款完成|刷卡消費|消費通知/.test(text)) return 'ignore'
  if (isAdvanceNotice(text)) return 'ignore' // 預告，錢還沒動
  if (TRANSFER_IN.test(text) && !EXPENSE.test(text.replace(/退刷|退款/g, ''))) return 'transfer_in'
  if (TRANSFER_OUT.test(text) && !/刷卡|信用卡消費|付款完成/.test(text)) return 'transfer_out'
  if (EXPENSE.test(text)) return 'expense'
  return 'ignore'
}

/** 銀行代號 → 會出現在通知或帳戶「機構／名稱」欄裡的字 */
export const BANKS: Record<string, RegExp> = {
  台新: /台新|Richart/i,
  富邦: /富邦|Fubon/i,
  國泰: /國泰|cube|Cathay/i,
  台銀: /台銀|臺銀|臺灣銀行|台灣銀行/,
  LINE: /LINE ?Pay|LINE錢包|^LINE$/im,
}

/** 通知是哪家銀行發的：優先看捷徑附上的「來源：」，再看內文 */
export function bankOf(text: string): string | null {
  const src = text.match(/^來源[:：]\s*(.+)$/m)?.[1] ?? ''
  for (const t of [src, text]) {
    for (const [bank, re] of Object.entries(BANKS)) if (re.test(t)) return bank
  }
  return null
}

/** LINE 錢包「付款後餘額: NT$ 843」 */
export function parseBalanceAfter(text: string): number | null {
  const m = text.match(/付款後餘額\s*[:：]?\s*NT\$\s*([0-9][0-9,]*(?:\.\d{1,2})?)/)
  return m ? Number(m[1].replace(/,/g, '')) : null
}

type Acc = Pick<Account, 'id' | 'name' | 'type' | 'institution' | 'note' | 'archived'>

const matches = (a: Acc, re: RegExp) => re.test(`${a.institution ?? ''} ${a.name}`)

/**
 * 依「銀行＋類型」找帳戶，不需要帳號末幾碼。
 * - LINE 錢包：有「付款後餘額」→ 名稱含 LINE 的電子錢包；有寫綁定哪家的卡 → 那家的信用卡
 * - 刷卡、信用卡消費 → 那家的信用卡；其他（帳戶出帳、入帳）→ 那家的銀行帳戶（排除外幣帳戶）
 * 找不到或有兩個以上符合時回傳 null，不亂猜
 */
export function matchNoticeAccount(text: string, kind: Kind, accounts: Acc[]): string | null {
  const active = accounts.filter((a) => !a.archived)
  const bank = bankOf(text)
  if (!bank) return null
  const pick = (type: AccountType, re: RegExp) => {
    const list = active.filter((a) => a.type === type && matches(a, re) && !/外幣/.test(`${a.name} ${a.note ?? ''}`))
    return list.length === 1 ? list[0].id : null
  }
  if (bank === 'LINE') {
    if (parseBalanceAfter(text) != null) return pick('e_wallet', /LINE/i)
    const cardBank = Object.entries(BANKS).find(([b, re]) => b !== 'LINE' && re.test(text))?.[0]
    return cardBank ? pick('credit_card', BANKS[cardBank]) : null
  }
  const isCard = kind === 'expense' && /刷卡|信用卡|卡\s*[(（]|Richart卡/.test(text)
  return pick(isCard ? 'credit_card' : 'bank', BANKS[bank])
}

/**
 * 捷徑有沒有帶到通知內容：拿掉「來源：」那一行後，內容太短或完全沒有數字
 * → 多半是捷徑輸入沒帶到內文（只有標題或空白），不能當廣告刪掉，要留下來讓你看到
 */
export function isEmptyNotice(text: string): boolean {
  const body = text.replace(/^來源[:：].*$/m, '').replace(/\s+/g, '')
  return body.length < 12 || !/\d/.test(body)
}
