"use client"

import { useState } from "react"
import { cn } from "../utils"

export type TradeMeasure<K extends string = string> = {
  key: K
  tab: string
  axis: string
  tick: (n: number) => string
}

export type TradePoint<K extends string = string> = {
  id: string
  name: string
  group: string
  color: string
  score: number
  values: Partial<Record<K, number | null>>
}

const W = 1100
const H = 560
const left = 64
const right = 24
const top = 48
const bottom = 480
// Each point's mark: a heater shield, its top rising in straight lines to a peak in the middle and its sides curving to a point, centered on its point.
const SHIELD = "M-8 -8.5L0 -11.5L8 -8.5V-2C8 4 4.5 8 0 10.5C-4.5 8-8 4-8-2Z"

/** Round steps for an axis from `lo` to past `hi`. */
function ticks(lo: number, hi: number, count = 6) {
  const raw = (hi - lo) / count || 1
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)!
  const out: number[] = []
  for (let t = Math.floor(lo / step) * step; t < hi + step * 0.999; t += step) out.push(Math.round(t * 1e6) / 1e6)
  return out
}

/**
 * A framed scatter chart plotting a score against one or more selectable measures (such as cost and speed), with
 * dotted paths joining each group's points and automatic collision-avoiding labels. Lower X values sit to the left, so
 * each group's line climbs up and right. When `invertX` is true, lower X values sit to the right instead.
 */
export function LedgerTradeChart<K extends string>({
  title,
  caption,
  measures,
  points,
  invertX = false,
  yBounds = [0, 100],
  className,
}: {
  title: string
  caption?: string
  measures: readonly TradeMeasure<K>[]
  points: TradePoint<K>[]
  invertX?: boolean
  yBounds?: [number, number]
  className?: string
}) {
  const [measureKey, setMeasureKey] = useState<K>(measures[0].key)
  const m = measures.find((item) => item.key === measureKey) ?? measures[0]

  const shown = points.flatMap((p) => {
    const v = p.values[m.key]
    return v == null ? [] : [{ ...p, v }]
  })

  const [yFloor, yCeil] = yBounds
  const xs = shown.length ? ticks(0, Math.max(0.1, ...shown.map((p) => p.v))) : [0, 1]
  const ys = shown.length
    ? ticks(Math.max(yFloor, Math.min(...shown.map((p) => p.score)) - 5), Math.min(yCeil, Math.max(...shown.map((p) => p.score)) + 3), 6).filter((t) => t <= yCeil)
    : [0, 20, 40, 60, 80, 100]
  const xMax = xs[xs.length - 1] || 1
  const [yMin, yMax] = [ys[0] ?? yFloor, ys[ys.length - 1] ?? yCeil]
  const ySpan = yMax - yMin || 1
  const x = (v: number) => left + (invertX ? 1 - v / xMax : v / xMax) * (W - left - right)
  const y = (s: number) => bottom - ((s - yMin) / ySpan) * (bottom - top)

  const groups = [...new Set(shown.map((p) => p.group))]

  // Labels go above a point, or below, right or left where that would cover another label or point.
  const placed: { x0: number; y0: number; x1: number; y1: number }[] = shown.map((p) => ({
    x0: x(p.v) - 6,
    y0: y(p.score) - 6,
    x1: x(p.v) + 6,
    y1: y(p.score) + 6,
  }))

  const labels = shown.map((p) => {
    const px = x(p.v)
    const py = y(p.score)
    const w = p.name.length * 8.4
    const tries: { lx: number; ly: number; anchor: "middle" | "start" | "end"; box: number[] }[] = [
      { lx: px, ly: py - 14, anchor: "middle", box: [px - w / 2, py - 30, px + w / 2, py - 10] },
      { lx: px, ly: py + 26, anchor: "middle", box: [px - w / 2, py + 10, px + w / 2, py + 30] },
      { lx: px + 12, ly: py + 5, anchor: "start", box: [px + 10, py - 10, px + 12 + w, py + 10] },
      { lx: px - 12, ly: py + 5, anchor: "end", box: [px - 12 - w, py - 10, px - 10, py + 10] },
      { lx: px, ly: py - 34, anchor: "middle", box: [px - w / 2, py - 50, px + w / 2, py - 30] },
      { lx: px, ly: py + 46, anchor: "middle", box: [px - w / 2, py + 30, px + w / 2, py + 50] },
      { lx: px - 12, ly: py - 14, anchor: "end", box: [px - 12 - w, py - 30, px - 10, py - 10] },
      { lx: px - 12, ly: py + 26, anchor: "end", box: [px - 12 - w, py + 10, px - 10, py + 30] },
    ]
    for (const d of [56, 78]) {
      tries.push({ lx: px, ly: py - d + 2, anchor: "middle", box: [px - w / 2, py - d - 14, px + w / 2, py - d + 6] })
      tries.push({ lx: px - 12, ly: py + d - 2, anchor: "end", box: [px - 12 - w, py + d - 18, px - 10, py + d + 2] })
    }
    const overlap = (b: number[]) =>
      placed.reduce(
        (sum, o) => sum + Math.max(0, Math.min(b[2], o.x1) - Math.max(b[0], o.x0)) * Math.max(0, Math.min(b[3], o.y1) - Math.max(b[1], o.y0)),
        0,
      )
    const inside = tries.filter((t) => t.box[0] >= left && t.box[2] <= W && t.box[1] >= top - 20)
    const pick = inside.reduce((best, t) => (overlap(t.box) < overlap(best.box) ? t : best), inside[0] ?? tries[0])
    placed.push({ x0: pick.box[0], y0: pick.box[1], x1: pick.box[2], y1: pick.box[3] })
    const far = Math.abs(pick.ly - py) > 30
    const reach = { x: Math.min(Math.max(px, pick.box[0]), pick.box[2]), y: pick.ly < py ? pick.box[3] : pick.box[1] }
    return { ...p, ...pick, px, py, far, reach }
  })

  return (
    <figure className={cn("up-chart up-trade", className)}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${title} against ${m.axis.toLowerCase()}: ${shown.map((p) => `${p.name} ${p.score} at ${m.tick(Math.round(p.v * 10) / 10)}`).join(", ")}`}
      >
        <text className="up-trade-title" x={left - 10} y={top - 22}>
          {title}
        </text>
        {ys.map((t) => (
          <g key={`y${t}`}>
            <line className={t === yMin ? "up-chart-axis" : "up-chart-grid"} x1={left} x2={W - right} y1={y(t)} y2={y(t)} />
            <text className="up-chart-tick" x={left - 10} y={y(t)} dy="0.32em" textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {xs.map((t) => (
          <g key={`x${t}`}>
            <line className="up-chart-grid" x1={x(t)} x2={x(t)} y1={top} y2={bottom} />
            <text className="up-chart-tick" x={x(t)} y={bottom + 22} textAnchor="middle">
              {m.tick(t)}
            </text>
          </g>
        ))}
        <text className="up-trade-axis" x={(left + W - right) / 2} y={bottom + 58} textAnchor="middle">
          {m.axis}
        </text>
        {groups.map((group) => {
          const line = shown.filter((p) => p.group === group).sort((a, b) => (invertX ? b.v - a.v : a.v - b.v))
          if (line.length < 2) return null
          return (
            <polyline
              key={group}
              className="up-trade-line"
              points={line.map((p) => `${x(p.v)},${y(p.score)}`).join(" ")}
              stroke={line[0].color}
            />
          )
        })}
        {shown.map((p) => (
          <path key={p.id} className="up-trade-dot" transform={`translate(${x(p.v)} ${y(p.score)})`} d={SHIELD} fill={p.color} />
        ))}
        {labels.map((l) =>
          l.far ? <line key={`to${l.id}`} className="up-trade-leader" x1={l.px} y1={l.py} x2={l.reach.x} y2={l.reach.y} stroke={l.color} /> : null,
        )}
        {labels.map((l) => (
          <text key={l.id} className="up-trade-label" x={l.lx} y={l.ly} textAnchor={l.anchor} fill={l.color}>
            {l.name}
          </text>
        ))}
      </svg>
      {measures.length > 1 && (
        <div className="up-pill-tabs" role="group" aria-label="Measure across">
          {measures.map((item) => (
            <button key={item.key} type="button" aria-pressed={m.key === item.key} onClick={() => setMeasureKey(item.key)}>
              {item.tab}
            </button>
          ))}
        </div>
      )}
      {caption && (
        <figcaption>
          <p>{caption}</p>
        </figcaption>
      )}
    </figure>
  )
}
