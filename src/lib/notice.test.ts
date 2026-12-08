import { describe, expect, it } from 'vitest'
import { bankOf, classifyNotice, isAdvanceNotice, isCardPaymentNotice, isCashWithdrawal, isEmptyNotice, matchNoticeAccount, parseBalanceAfter } from './notice'
import { parseText } from './parser'
import type { Account } from './types'

// 測試樣本：依使用者提供的通知「格式」改寫，金額、末幾碼、商家、時間皆為假資料
const N = {
  linePayMoney: '來源：LINE\nLINE錢包\nLINE Pay 付款 NT$ 123 付款完成。 商店名稱: 測試超商 付款後餘額: NT$ 456',
  linePayCard: '來源：LINE\nLINE錢包\nLINE Pay 付款 NT$ 321 付款完成。 商店名稱: TEST.SHOP : 回饋: 富邦J卡一般消費回饋: 1%【日韓泰一般消費享 3% 回饋無上限】',
  fubonIn: '來源：富邦+\n帳務通知\n【存款入帳-轉帳】您的存款帳號末四碼0000於01/02 09:00有金額入帳臺幣1,000元',
  fubonCard: '來源：富邦+\n信用卡刷卡消費通知\n【刷卡消費通知】您的信用卡末四碼0000於01/02 09:00:00TEST.SHOP消費臺幣100元',
  richartCard: '來源：Richart\nRichart\n【信用卡消費通知】您的Richart卡 (末四碼0000)於01/02-09:30 刷卡消費約新臺幣1,234元，實際消費資訊以帳單為準，如有疑問請洽客服',
  richartOut: '來源：Richart\nRichart\n你在 01/02 09:00 從新臺幣帳戶末五碼00000轉出 $1,000元，詳細內容請登入看交易明細',
  cathayOut: '來源：國泰世華\n國泰世華\n【帳戶出帳通知】您於 2026/01/02 09:00:00 電子轉出,金額為NT$2,500元',
  cathayIn: '來源：國泰世華\n國泰世華\n【帳戶入帳通知】您於 2026/01/02 08:59:00 網銀外存,金額為NT$500元',
  cathayFx: '來源：國泰世華\n國泰世華\n【外幣出帳通知】自動化通路交易\n帳號：末五碼00000\n交易時間:2026/01/02 08:59:00\n摘要：台幣提款',
  fubonCash: '來源：富邦+\n帳務通知\n【存款扣款-提領】您的存款帳號末四碼0000於01/02 09:00有金額扣款臺幣1,000元',
  promo: '來源：Richart\nRichart\n限時優惠！刷 Richart 卡滿 1,000 元送 100 元，立即登錄',
  hello: '來源：富邦+\n富邦+\n您的裝置已成功登入',
  fubonAhead: '來源：富邦+\n帳務通知\n【預約轉帳通知】您的存款帳號末四碼0000預計於01/02轉帳扣款臺幣1,000元，請留意帳戶餘額',
  fubonAheadDone: '來源：富邦+\n帳務通知\n【存款扣款-預約轉帳】您的存款帳號末四碼0000於01/02 06:00有金額扣款臺幣1,000元',
}

describe('classifyNotice', () => {
  it.each([
    ['linePayMoney', 'expense'], ['linePayCard', 'expense'], ['fubonCard', 'expense'], ['richartCard', 'expense'],
    ['fubonIn', 'transfer_in'], ['cathayIn', 'transfer_in'],
    ['richartOut', 'transfer_out'], ['cathayOut', 'transfer_out'], ['fubonCash', 'transfer_out'],
    ['cathayFx', 'ignore'], ['promo', 'ignore'], ['hello', 'ignore'], ['fubonAhead', 'ignore'],
  ] as const)('%s → %s', (key, kind) => {
    expect(classifyNotice(N[key])).toBe(kind)
  })
})

describe('isAdvanceNotice（預告通知）', () => {
  it('預計轉帳的提醒不記，真的扣款了才記', () => {
    expect(isAdvanceNotice(N.fubonAhead)).toBe(true)
    expect(isAdvanceNotice(N.fubonAheadDone)).toBe(false)
    expect(classifyNotice(N.fubonAheadDone)).not.toBe('ignore')
  })
  it('一般消費、轉帳通知都不是預告', () => {
    for (const k of ['linePayMoney', 'fubonCard', 'richartCard', 'fubonIn', 'richartOut', 'cathayOut', 'fubonCash'] as const) expect(isAdvanceNotice(N[k])).toBe(false)
  })
})

describe('isCashWithdrawal（領現金）', () => {
  it('富邦「存款扣款-提領」是領現金，讀得到金額', () => {
    expect(isCashWithdrawal(N.fubonCash)).toBe(true)
    expect(parseText(N.fubonCash, 'push', new Date(2026, 0, 2, 12, 0)).amount).toBe(1000)
  })
  it('轉帳、刷卡、外幣提款都不是', () => {
    for (const k of ['richartOut', 'cathayOut', 'fubonCard', 'fubonIn', 'cathayFx'] as const) expect(isCashWithdrawal(N[k])).toBe(false)
  })
})

describe('金額、商家、時間', () => {
  const now = new Date(2026, 0, 2, 12, 0)
  it('各格式讀出正確金額（不會讀成餘額）', () => {
    expect(parseText(N.linePayMoney, 'push', now).amount).toBe(123)
    expect(parseText(N.richartCard, 'push', now).amount).toBe(1234)
    expect(parseText(N.richartOut, 'push', now).amount).toBe(1000)
    expect(parseText(N.cathayOut, 'push', now).amount).toBe(2500)
    expect(parseText(N.fubonIn, 'push', now).amount).toBe(1000)
  })
  it('有商家才讀商家；Richart 沒有商家時是 null（不會讀成「刷卡」）', () => {
    expect(parseText(N.linePayMoney, 'push', now).merchant).toBe('測試超商')
    expect(parseText(N.fubonCard, 'push', now).merchant).toBe('TEST.SHOP')
    expect(parseText(N.richartCard, 'push', now).merchant).toBeNull()
  })
  it('Richart「01/02-09:30」讀得到時間', () => {
    const d = new Date(parseText(N.richartCard, 'push', now).occurredAt!)
    expect([d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()]).toEqual([1, 2, 9, 30])
  })
  it('LINE 錢包付款後餘額', () => {
    expect(parseBalanceAfter(N.linePayMoney)).toBe(456)
    expect(parseBalanceAfter(N.linePayCard)).toBeNull()
  })
})

describe('bankOf / matchNoticeAccount', () => {
  const acc = (id: string, name: string, type: Account['type'], institution: string | null, archived = false) =>
    ({ id, name, type, institution, note: null, archived })
  const accounts = [
    acc('cathay-twd', '國泰台幣', 'bank', '國泰'), acc('cathay-fx', '國泰外幣', 'bank', '國泰'), acc('cube', 'CUBE卡', 'credit_card', '國泰'),
    acc('ts-bank', '台新活存', 'bank', '台新'), acc('richart-card', 'Richart卡', 'credit_card', '台新'),
    acc('fb-bank', '富邦活存', 'bank', '富邦'), acc('fb-card', '富邦J卡', 'credit_card', '富邦'),
    acc('line', 'LINE Pay Money', 'e_wallet', null), acc('old', '舊卡', 'credit_card', '台新', true),
  ]
  it('辨識銀行', () => {
    expect(bankOf(N.richartCard)).toBe('台新')
    expect(bankOf(N.cathayOut)).toBe('國泰')
    expect(bankOf(N.linePayCard)).toBe('LINE')
  })
  it.each([
    ['richartCard', 'expense', 'richart-card'], ['richartOut', 'transfer_out', 'ts-bank'],
    ['cathayOut', 'transfer_out', 'cathay-twd'], ['cathayIn', 'transfer_in', 'cathay-twd'],
    ['fubonIn', 'transfer_in', 'fb-bank'], ['fubonCard', 'expense', 'fb-card'],
    ['linePayMoney', 'expense', 'line'], ['linePayCard', 'expense', 'fb-card'],
  ] as const)('%s → %s', (key, kind, id) => {
    expect(matchNoticeAccount(N[key], kind, accounts)).toBe(id)
  })
  it('同類型有兩個以上帳戶時不亂猜', () => {
    expect(matchNoticeAccount(N.richartOut, 'transfer_out', [...accounts, acc('ts-2', '台新另一戶', 'bank', '台新')])).toBeNull()
  })
})

describe('isEmptyNotice', () => {
  it('只有來源、只有標題或空白 → 沒有內容（不能當廣告刪掉）', () => {
    expect(isEmptyNotice('來源：LINE\n')).toBe(true)
    expect(isEmptyNotice('來源：LINE\nLINE錢包')).toBe(true)
  })
  it('有內文的通知、廣告都算有內容', () => {
    expect(isEmptyNotice(N.linePayMoney)).toBe(false)
    expect(isEmptyNotice(N.promo)).toBe(false)
  })
})

describe('isCardPaymentNotice（信用卡繳款信不是消費）', () => {
  // 富邦繳款信的格式（日期、金額、身分證都是假資料）；信件底下有「信用卡即時消費通知」的廣告字
  const fubonPaid = [
    '台北富邦銀行繳納信用卡帳款之訊息',
    '親愛的客戶您好！(A12*****00)',
    '感謝您使用富邦信用卡，您繳納之信用卡帳款已入帳，請詳閱下方內容：',
    '\t\t繳款日期\t', '\t\t繳款金額\t', '\t\t說明\t', '\t\t115/01/02\t', '\t\t1,234\t', '\t\t自動扣繳\t',
    '【信用卡即時消費通知不漏接，立即用手機點選綁定台北富邦LINE官方帳號吧! 點我綁定】',
  ].join('\n')
  it('富邦繳款信 → 是繳款通知', () => {
    expect(isCardPaymentNotice(fubonPaid)).toBe(true)
  })
  it('消費通知信不受影響（包括國泰標題寫「信用卡繳款入帳彙整通知」的消費彙整信）', () => {
    expect(isCardPaymentNotice('【國泰世華銀行】信用卡繳款入帳彙整通知\n消費彙整通知\n消費金額\t\nNT$350\t')).toBe(false)
    expect(isCardPaymentNotice('富邦信用卡即時消費通知\n・授權金額： NT$ 1,200 元\n※ 是否常常忘記繳信用卡款呢?')).toBe(false)
    expect(isCardPaymentNotice(N.fubonCard)).toBe(false)
  })
})
