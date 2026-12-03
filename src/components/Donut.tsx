import type { Slice } from '../lib/report'
import Amount from './Amount'

// 第 1 塊（最大）用重點色，其餘灰階；顏色跟著排名固定順序，不循環
const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)']

/** 環形圖：每塊之間留 2px 間隙，中間顯示總額；旁邊的圖例直接標名稱與金額（不只靠顏色） */
export default function Donut({ slices, total }: { slices: Slice[]; total: number }) {
  const size = 200, stroke = 26, r = (size - stroke) / 2, c = 2 * Math.PI * r
  const gap = slices.length > 1 ? 2 : 0
  let offset = 0
  return (
    <div className="donut-wrap">
      <svg className="donut" viewBox={`0 0 ${size} ${size}`} role="img"
        aria-label={`各分類支出：${slices.map((s) => `${s.name} ${Math.round(s.share * 100)}%`).join('、')}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        {slices.map((s, i) => {
          const len = Math.max(0, s.share * c - gap)
          const el = (
            <circle key={s.key} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={COLORS[i]} strokeWidth={stroke}
              strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}>
              <title>{`${s.name} ${Math.round(s.share * 100)}%`}</title>
            </circle>
          )
          offset += s.share * c
          return el
        })}
      </svg>
      <div className="donut-center">
        <span className="muted small">本月合計</span>
        <span className="donut-total"><Amount value={total} /></span>
      </div>
    </div>
  )
}

export function SliceDot({ index }: { index: number }) {
  return <span className="slice-dot" style={{ background: COLORS[index] }} aria-hidden />
}
