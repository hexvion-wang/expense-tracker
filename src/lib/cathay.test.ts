import { describe, expect, it } from 'vitest'
import { expandTables, parseBankCategory, parseText } from './parser'

// 國泰世華「消費彙整通知」經 Gmail 腳本轉成文字後的樣子（表格以 Tab 分隔；卡號、金額、時間、商店都是假資料）
const cathay = [
  '國泰世華銀行',
  '消費彙整通知',
  '通知日期：2026/11/16',
  '親愛的客戶，您好',
  '感謝您使用國泰世華銀行信用卡/簽帳金融卡消費，您最新的消費授權紀錄如下：',
  '卡號後4碼： 0000',
  '卡別\t行動卡號後4碼\t授權日期\t授權時間\t消費地區\t',
  '正卡\t\t2026/11/14\t12:05\tTW\t',
  '消費金額\t\t商店名稱\t消費類別\t備註\t',
  'NT$188\t\t麥當勞\t餐飲\t\t',
  '*若對消費有疑異，請透過本行智能助理取得協助。',
  '*消費金額說明：雙幣信用卡之外幣消費金額以授權時間約當新臺幣金額計算，惟實際請款仍依外幣消費金額計算(如非約定外幣，其海外消費匯率依商店請款日為準)。',
].join('\n')

describe('國泰世華 Email（表格排版）', () => {
  it('把表格轉成「標題：數值」', () => {
    const t = expandTables(cathay)
    expect(t).toContain('授權日期：2026/11/14')
    expect(t).toContain('商店名稱：麥當勞')
    expect(t).not.toContain('行動卡號後4碼：') // 空白欄位不輸出
  })
  it('讀出金額、商家、授權日期與時間（不是通知日期）', () => {
    const r = parseText(cathay, 'email', new Date(2026, 10, 16, 18, 30))
    expect([r.amount, r.currency, r.merchant]).toEqual([188, 'TWD', '麥當勞'])
    const d = new Date(r.occurredAt!)
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([14, 12, 5])
  })
  it('讀出銀行的消費類別', () => {
    expect(parseBankCategory(cathay)).toBe('餐飲')
    expect(parseBankCategory('沒有類別的簡訊 NT$100')).toBeNull()
  })
  it('非表格的 Tab 文字不受影響', () => {
    expect(expandTables('a\tb\n1\t2')).toBe('a\tb\n1\t2')
  })
})

// 國泰 HTML 信實際轉成文字的樣子：每個儲存格一行、以 Tab 結尾，空白儲存格整行消失（全部是假資料）
const cellRows = (rows: string[]) => rows.map((r) => `${r}\t`).join('\n')
const cathayCells = (opts: { mobile?: boolean; region?: string; shop?: string } = {}) =>
  [
    '消費彙整通知',
    '通知日期：2026/11/16',
    '感謝您使用國泰世華銀行信用卡/簽帳金融卡消費，您最新的消費授權紀錄如下：',
    '卡號後4碼： 0000\t',
    cellRows(['卡別', '行動卡號後4碼', '授權日期', '授權時間', '消費地區']),
    cellRows(['正卡', ...(opts.mobile ? ['1111'] : []), '2026/11/15', '21:58', opts.region ?? 'TW']),
    cellRows(['消費金額', '商店名稱', '消費類別', '備註']),
    cellRows(['NT$350', opts.shop ?? '測試餐廳', '餐飲']),
    '*若對消費有疑異，請透過本行智能助理取得協助。',
    '信用卡暨預借現金之各級別循環信用年利率為6.75％~15％（依本行信用評分制度定期評估，循環利率之基準日為104年9月1日）。',
  ].join('\n')

describe('國泰世華 Email（每個儲存格一行）', () => {
  const now = new Date(2026, 10, 16, 18, 30)
  it('空白欄位消失時，依內容把數值對到正確的標題', () => {
    const t = expandTables(cathayCells())
    expect(t).toContain('授權日期：2026/11/15')
    expect(t).toContain('消費地區：TW')
    expect(t).toContain('商店名稱：測試餐廳')
    expect(t).not.toContain('行動卡號後4碼：')
  })
  it('讀出金額、商家、授權時間（不是消費地區、不是信件底下的民國日期）', () => {
    for (const opts of [{}, { mobile: true, region: 'US' }]) {
      const r = parseText(cathayCells(opts), 'email', now)
      expect([r.amount, r.currency, r.merchant]).toEqual([350, 'TWD', '測試餐廳'])
      const d = new Date(r.occurredAt!)
      expect([d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()]).toEqual([11, 15, 21, 58])
    }
    expect(parseBankCategory(cathayCells())).toBe('餐飲')
  })
  it('「暫無商店資訊」不當成商家，也不會改抓消費地區', () => {
    expect(parseText(cathayCells({ shop: '暫無商店資訊' }), 'email', now).merchant).toBeNull()
  })
})
