import { useState } from 'react'
import type { Month } from '../lib/money'
import { formatTWD } from '../lib/money'
import Amount from './Amount'

interface Point { month: Month; amount: number }

/**
 * 每月支出折線（重點色），預算以灰色虛線標示。
 * showIncome 時另畫灰色收入線；否則收入只出現在上方文字，支出線不會被薪水壓平。
 * 點每個月份的範圍（比點本身大）可查看金額；預設顯示最新月份。
 */
export default function TrendLine({ points, budget, income, showIncome = false }: {
  points: Point[]; budget: number; income?: Point[]; showIncome?: boolean
}) {
  const [picked, setPicked] = useState(points.length - 1)
  const W = 320, H = 150, padX = 16, padTop = 16, padBottom = 26
  const hasIncome = !!income && income.some((p) => p.amount > 0)
  const drawIncome = hasIncome && showIncome
  const max = Math.max(1, budget, ...points.map((p) => p.amount), ...(drawIncome ? income!.map((p) => p.amount) : [])) * 1.12
  const x = (i: number) => padX + (i * (W - padX * 2)) / Math.max(1, points.length - 1)
  const y = (v: number) => padTop + (1 - v / max) * (H - padTop - padBottom)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.amount).toFixed(1)}`).join(' ')
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H - padBottom} L${x(0).toFixed(1)},${H - padBottom} Z`
  const cur = points[Math.min(picked, points.length - 1)]
  const curIncome = hasIncome ? income![Math.min(picked, income!.length - 1)].amount : null
  const incomeLine = drawIncome ? income!.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.amount).toFixed(1)}`).join(' ') : ''
  const prev = points[picked - 1]
  const delta = prev && prev.amount > 0 ? (cur.amount - prev.amount) / prev.amount : null
  const colW = (W - padX * 2) / Math.max(1, points.length - 1)

  return (
    <div>
      <p className="trend-readout" aria-live="polite">
        <span className="muted small">{cur.month.year} 年 {cur.month.month} 月</span>
        <span className="trend-value"><Amount value={cur.amount} /></span>
        {delta != null && (
          <span className="muted small">比上月 {delta >= 0 ? '+' : '−'}{Math.abs(Math.round(delta * 100))}%</span>
        )}
      </p>
      {curIncome != null && (
        <p className="trend-income small">
          {drawIncome && <span><span className="key key-spend" aria-hidden />支出</span>}
          <span>{drawIncome && <span className="key key-income" aria-hidden />}收入 <Amount value={curIncome} /></span>
          <span className="muted">結餘 <Amount value={curIncome - cur.amount} /></span>
        </p>
      )}
      <svg className="trend" viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={`近 ${points.length} 個月支出：${points.map((p) => `${p.month.month}月 ${formatTWD(p.amount)}`).join('、')}${drawIncome ? `；收入：${income!.map((p) => `${p.month.month}月 ${formatTWD(p.amount)}`).join('、')}` : ''}`}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={padX} x2={W - padX} y1={H - padBottom} y2={H - padBottom} stroke="var(--line)" strokeWidth="1" />
        {budget > 0 && (
          <g>
            <line x1={padX} x2={W - padX} y1={y(budget)} y2={y(budget)} stroke="var(--text-3)" strokeWidth="1.5" strokeDasharray="5 5" />
            <text x={W - padX} y={y(budget) - 6} textAnchor="end" className="trend-label">預算 {formatTWD(budget)}</text>
          </g>
        )}
        {drawIncome && <path d={incomeLine} fill="none" stroke="var(--chart-2)" strokeWidth="2" strokeLinejoin="round" />}
        {drawIncome && income!.map((p, i) => <circle key={`i${i}`} cx={x(i)} cy={y(p.amount)} r="3" fill="var(--chart-2)" />)}
        <path d={area} fill="url(#trendFill)" />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {x(picked) != null && (
          <line x1={x(picked)} x2={x(picked)} y1={padTop} y2={H - padBottom} stroke="var(--surface-3)" strokeWidth="1" />
        )}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.amount)} r={i === picked ? 5 : 4}
              fill={i === picked ? 'var(--accent)' : 'var(--surface-1)'} stroke="var(--accent)" strokeWidth="2" />
            <text x={x(i)} y={H - 8} textAnchor="middle" className={`trend-label${i === picked ? ' on' : ''}`}>{p.month.month}月</text>
            {/* 點擊範圍：整個月份欄位，比點本身大 */}
            <rect x={x(i) - colW / 2} y={0} width={colW} height={H} fill="transparent" style={{ cursor: 'pointer' }}
              onClick={() => setPicked(i)} role="button" aria-label={`${p.month.month} 月 ${formatTWD(p.amount)}`} />
          </g>
        ))}
      </svg>
    </div>
  )
}
