const fmt = new Intl.NumberFormat('zh-TW')

/**
 * 金額顯示：整數不顯示 .00；有小數（例如美金）時，小數點後用小字。
 * sign 可指定前面的正負號（例如轉入 '+'、轉出 '−'）；負數預設顯示「−」，不用紅色。
 */
export default function Amount({ value, prefix = 'NT$', sign, className }: {
  value: number; prefix?: string; sign?: '+' | '−'; className?: string
}) {
  const cents = Math.round(Math.abs(value) * 100)
  const int = Math.floor(cents / 100)
  const dec = cents % 100
  const s = sign ?? (value < 0 && cents > 0 ? '−' : '')
  return (
    <span className={`amount${className ? ` ${className}` : ''}`}>
      {s}{prefix} {fmt.format(int)}
      {dec > 0 && <span className="amount-dec">.{String(dec).padStart(2, '0')}</span>}
    </span>
  )
}
