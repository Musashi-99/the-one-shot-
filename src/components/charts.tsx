import { useLayoutEffect, useRef, useState } from 'react'
import { fmtDay } from '../lib/dates'
import { inr } from '../lib/money'

export interface Point {
  day: number
  value: number // paise
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(300)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width || 300))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** Index of the point to highlight: the tapped one, else today, else the last. */
function useSelected(points: Point[], today: number) {
  const [picked, setPicked] = useState<number | null>(null)
  const found = points.findIndex((p) => p.day === (picked ?? today))
  return [found >= 0 ? found : points.length - 1, (i: number) => setPicked(points[i].day)] as const
}

export function AreaChart({ points, today }: { points: Point[]; today: number }) {
  const [ref, width] = useWidth()
  const [selected, select] = useSelected(points, today)
  const height = 150
  const max = Math.max(...points.map((p) => p.value), 1)
  const step = width / Math.max(1, points.length)
  const x = (i: number) => step * (i + 0.5)
  const y = (v: number) => 36 + (1 - v / max) * (height - 44)

  // horizontal control points keep the curve from dipping below zero
  const line = points
    .map((p, i) => (i === 0 ? `M ${x(0)} ${y(p.value)}` : `C ${x(i - 0.5)} ${y(points[i - 1].value)} ${x(i - 0.5)} ${y(p.value)} ${x(i)} ${y(p.value)}`))
    .join(' ')
  const point = points[selected]
  const every = Math.ceil(points.length / Math.max(1, Math.floor(width / 40)))

  return (
    <div ref={ref}>
      <svg width={width} height={height} className="block touch-pan-y" role="img" aria-label={`Spending per day, highest ${inr(max)}`}
        onPointerMove={(e) => select(Math.max(0, Math.min(points.length - 1, Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / step))))}
        onPointerDown={(e) => select(Math.max(0, Math.min(points.length - 1, Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / step))))}
      >
        <defs>
          <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--bright)" stopOpacity="0.28" />
            <stop offset="1" stopColor="var(--bright)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {points.length > 0 && (
          <>
            <path d={`${line} L ${x(points.length - 1)} ${height} L ${x(0)} ${height} Z`} fill="url(#area)" />
            <path d={line} fill="none" stroke="var(--bright)" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx={x(selected)} cy={y(point.value)} r="5.5" fill="var(--card)" stroke="var(--bright)" strokeWidth="2.5" />
            <g transform={`translate(${Math.min(width - 55, Math.max(55, x(selected)))} ${y(point.value) - 34})`}>
              <rect x="-55" y="0" width="110" height="22" rx="11" fill="var(--ink)" />
              <text y="15" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--bg)">
                {fmtDay(point.day)} · {inr(point.value)}
              </text>
            </g>
          </>
        )}
      </svg>
      <div className="flex">
        {points.map((p, i) => (
          <span key={p.day} className="flex min-w-0 flex-1 justify-center text-[10px] text-muted">
            {(i === selected || (i % every === 0 && Math.abs(i - selected) >= every)) && (
              <span className={`rounded-full px-1.5 whitespace-nowrap ${i === selected ? 'bg-brand text-on-brand' : ''}`}>
                {new Date(p.day * 86_400_000).getUTCDate()}
              </span>
            )}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Bars for the dark "Spending Analysis" card. */
export function BarChart({ points, today }: { points: Point[]; today: number }) {
  const [selected, select] = useSelected(points, today)
  const max = Math.max(...points.map((p) => p.value), 1)
  return (
    <div className="flex h-36 items-end gap-1">
      {points.map((p, i) => (
        <button key={p.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" onClick={() => select(i)} aria-pressed={i === selected}>
          {i === selected && <span className="mb-1 rounded-full bg-white px-2 text-[11px] font-semibold whitespace-nowrap text-[#111513]">{inr(p.value)}</span>}
          <span className="w-full max-w-7 flex-none rounded-full" style={{ height: `${Math.max(6, (p.value / max) * 72)}%`, background: i === selected ? '#4cd964' : '#23794b' }} />
          <span className="mt-1 text-[10px] text-white/80">{new Date(p.day * 86_400_000).getUTCDate()}</span>
          <span className="sr-only"> {fmtDay(p.day).split(' ')[1]}: {inr(p.value)}</span>
        </button>
      ))}
    </div>
  )
}

export function Donut({ slices, total }: { slices: { name: string; value: number; color: string }[]; total: number }) {
  const radius = 50
  const around = 2 * Math.PI * radius
  let offset = 0
  return (
    <svg viewBox="0 0 130 130" className="mx-auto block size-40" role="img" aria-label={`Total spent ${inr(total)}`}>
      <circle cx="65" cy="65" r={radius} fill="none" stroke="var(--line)" strokeWidth="16" />
      {slices.map((s) => {
        const length = total ? (s.value / total) * around : 0
        const circle = (
          <circle key={s.name} cx="65" cy="65" r={radius} fill="none" stroke={s.color} strokeWidth="16"
            strokeDasharray={`${Math.max(0, length - 1.5)} ${around}`} strokeDashoffset={-offset} transform="rotate(-90 65 65)" />
        )
        offset += length
        return circle
      })}
      <text x="65" y="64" textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--ink)">{inr(total)}</text>
      <text x="65" y="78" textAnchor="middle" fontSize="9" fill="var(--muted)">Total spent</text>
    </svg>
  )
}
