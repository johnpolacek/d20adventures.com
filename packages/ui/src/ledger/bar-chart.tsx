import { useId, type ReactNode } from "react"
import { cn } from "../utils"

export type BarChartItem = {
  id: string
  name: string
  value: number
  label: string
  color: string
  href?: string
}

// The plot's box in SVG units. Names hang below it on a slant, so the box leaves them room.
const W = 360
const H = 282
const left = 44
const right = 8
const top = 12
const bottom = 196

/** Round numbers for the axis: about five steps of 1, 2, 2.5 or 5 times a power of ten, reaching past `max`. */
function ticksFor(max: number) {
  if (max <= 0) return [0, 1]
  const raw = max / 5
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)!
  const out: number[] = []
  for (let t = 0; t < max + step * 0.999; t += step) out.push(Math.round(t * 1e6) / 1e6)
  return out
}

/**
 * One measure across named items on a riveted Ledger plaque, sorted best first. `ticks` fixes the axis (for example
 * 0 to 100 for a percentage); otherwise the scale fits the highest bar.
 */
export function LedgerBarChart({
  title,
  icon,
  note,
  better,
  bars,
  ticks,
  tick = (n) => String(n),
  className,
}: {
  title: string
  icon?: ReactNode
  note: string
  better: "higher" | "lower"
  bars: BarChartItem[]
  ticks?: number[]
  tick?: (n: number) => string
  className?: string
}) {
  const shadeId = useId()
  const sorted = [...bars].sort((a, b) => (better === "higher" ? b.value - a.value : a.value - b.value))
  const axis = ticks ?? ticksFor(Math.max(0, ...bars.map((b) => b.value)))
  const max = axis[axis.length - 1] || 1
  const y = (v: number) => bottom - (v / max) * (bottom - top)
  const slot = sorted.length ? (W - left - right) / sorted.length : W - left - right
  const width = Math.min(slot * 0.8, 42)

  return (
    <figure className={cn("up-chart", className)}>
      <figcaption>
        <h2>
          {icon && (
            <span className="up-mark-icon" aria-hidden>
              {icon}
            </span>
          )}
          {title}
        </h2>
        <p>
          {note} · {better === "higher" ? "Higher" : "Lower"} is better
        </p>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${sorted.map((b) => `${b.name} ${b.label}`).join(", ")}`}>
        <defs>
          <linearGradient id={shadeId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.14" />
            <stop offset="1" stopColor="#000" stopOpacity="0.22" />
          </linearGradient>
        </defs>
        {axis.map((t) => (
          <g key={t}>
            <line className={t === 0 ? "up-chart-axis" : "up-chart-grid"} x1={left} x2={W - right} y1={y(t)} y2={y(t)} />
            <text className="up-chart-tick" x={left - 6} y={y(t)} dy="0.32em" textAnchor="end">
              {tick(t)}
            </text>
          </g>
        ))}
        <line className="up-chart-axis" x1={left} x2={left} y1={top} y2={bottom} />
        {sorted.map((b, i) => {
          const x = left + slot * i + (slot - width) / 2
          const barTop = y(b.value)
          const inside = bottom - barTop > 22
          const nameEl = (
            <text className="up-chart-label" transform={`translate(${x + width / 2 + 3} ${bottom + 10}) rotate(-42)`} textAnchor="end">
              {b.name}
            </text>
          )
          return (
            <g key={b.id}>
              <rect x={x} y={barTop} width={width} height={Math.max(0, bottom - barTop)} rx="1.5" fill={b.color} />
              <rect x={x} y={barTop} width={width} height={Math.max(0, bottom - barTop)} rx="1.5" fill={`url(#${shadeId})`} />
              <text
                className={inside ? "up-chart-value" : "up-chart-value is-out"}
                x={x + width / 2}
                y={inside ? barTop + 14 : barTop - 4}
                textAnchor="middle"
              >
                {b.label}
              </text>
              {b.href ? <a href={b.href}>{nameEl}</a> : nameEl}
            </g>
          )
        })}
      </svg>
    </figure>
  )
}
