"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"

export type Point = {
  id: string
  name: string
  maker: string
  color: string
  score: number
  /** Cents per task, or null where the CLI reported no tokens. */
  cents: number | null
  seconds: number
}

const measures = {
  cost: { tab: "Cost", axis: "Cost per task", tick: (n: number) => `${n}¢`, value: (p: Point) => p.cents },
  time: { tab: "Time", axis: "Seconds per task", tick: (n: number) => `${n}s`, value: (p: Point) => p.seconds },
} as const
type Measure = keyof typeof measures

const W = 1100
const H = 560
const left = 64
const right = 24
const top = 48
const bottom = 480
// Each model's mark: a heater shield, its top rising in straight lines to a peak in the middle and its sides curving to a point, centered on its point.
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

/** Eases from where it stands to `target` over a moment, or jumps there for a reader who asks for less motion. */
function useTurn(target: number) {
  const [value, setValue] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = from.current
    if (start === target) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = target
      setValue(target)
      return
    }
    const began = performance.now()
    let frame = 0
    const step = (now: number) => {
      const p = Math.min(1, (now - began) / 700)
      const eased = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2
      from.current = start + (target - start) * eased
      setValue(from.current)
      if (p < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target])
  return value
}

/**
 * GM Intelligence against what it costs, as each model's point, with each maker's models joined by a line from
 * cheapest to dearest. The axis runs from cheap on the left to dear on the right, so the lines climb up and right and the
 * best buys sit up and left. Flip slides every point across to put the cheapest on the right instead.
 */
export function TradeChart({ points }: { points: Point[] }) {
  const [measure, setMeasure] = useState<Measure>("cost")
  const [flipped, setFlipped] = useState(false)
  const turn = useTurn(flipped ? 1 : 0)
  // Each label's drawn width, so a label can sit by its left edge on either side of its point.
  const names = useRef<Record<string, SVGTextElement | null>>({})
  const [widths, setWidths] = useState<Record<string, number>>({})
  useLayoutEffect(() => {
    const read = () => {
      const next: Record<string, number> = {}
      for (const [id, el] of Object.entries(names.current)) if (el) next[id] = Math.ceil(el.getComputedTextLength())
      setWidths((was) => (Object.keys(next).some((id) => was[id] !== next[id]) ? next : was))
    }
    read()
    document.fonts?.ready.then(read)
  }, [points])
  const m = measures[measure]
  const shown = points.flatMap((p) => {
    const v = m.value(p)
    return v == null ? [] : [{ ...p, v }]
  })
  const xs = shown.length ? ticks(0, Math.max(0.1, ...shown.map((p) => p.v))) : [0, 1]
  const ys = shown.length
    ? ticks(Math.max(0, Math.min(...shown.map((p) => p.score)) - 5), Math.min(100, Math.max(...shown.map((p) => p.score)) + 3), 6).filter((t) => t <= 100)
    : [0, 20, 40, 60, 80, 100]
  const xMax = xs[xs.length - 1] || 1
  const [yMin, yMax] = [ys[0] ?? 0, ys[ys.length - 1] ?? 100]
  const ySpan = yMax - yMin || 1
  // `turn` runs from 0, cheap on the left, to 1, cheap on the right. Each point slides across between the two.
  const xAt = (v: number, k: number) => left + (k + (1 - 2 * k) * (v / xMax)) * (W - left - right)
  const x = (v: number) => xAt(v, turn)
  const y = (s: number) => bottom - ((s - yMin) / ySpan) * (bottom - top)

  const makers = [...new Set(shown.map((p) => p.maker))]
  const widthOf = (p: Point) => widths[p.id] ?? p.name.length * 8.4
  // Labels go above a point, or below, right or left of it where that would cover another label or point. They are laid
  // out once for each side the axis can run, as offsets from their point, so a flip can slide each label between the two.
  const layout = (k: number) => {
    const placed: { x0: number; y0: number; x1: number; y1: number }[] = shown.map((p) => ({
      x0: xAt(p.v, k) - 8.5,
      y0: y(p.score) - 11.5,
      x1: xAt(p.v, k) + 8.5,
      y1: y(p.score) + 10.5,
    }))
    return shown.map((p) => {
      const px = xAt(p.v, k)
      const py = y(p.score)
      const w = widthOf(p)
      // Each spot gives the label's left edge and baseline, and the box it covers (including halo).
      const spot = (lx: number, ly: number) => ({ lx, ly, box: [lx - 2, ly - 12, lx + w + 2, ly + 3] })
      const edgeLeft = Math.max(left, px - 8)
      const edgeRight = Math.min(W - right, px + 8) - w
      const tries = [
        spot(px - w / 2, py - 15),
        spot(px - w / 2, py + 26),
        spot(px + 12, py + 5),
        spot(px - 12 - w, py + 5),
        spot(edgeLeft, py - 15),
        spot(edgeLeft, py + 26),
        spot(edgeRight, py - 15),
        spot(edgeRight, py + 26),
        spot(px + 12, py - 15),
        spot(px + 12, py + 26),
        spot(px - 12 - w, py - 15),
        spot(px - 12 - w, py + 26),
        spot(px - w / 2, py - 35),
        spot(px - w / 2, py + 46),
        spot(edgeLeft, py - 35),
        spot(edgeLeft, py + 46),
        spot(edgeRight, py - 35),
        spot(edgeRight, py + 46),
      ]
      for (const d of [56, 78]) {
        tries.push(spot(px - w / 2, py - d + 2))
        tries.push(spot(edgeLeft, py - d + 2))
        tries.push(spot(edgeRight, py - d + 2))
        tries.push(spot(px + 12, py + d - 2))
        tries.push(spot(px - 12 - w, py + d - 2))
      }
      // A label inside the plot that covers the least of the others: none, where any spot is free.
      const overlap = (b: number[]) =>
        placed.reduce((sum, o) => sum + Math.max(0, Math.min(b[2], o.x1) - Math.max(b[0], o.x0)) * Math.max(0, Math.min(b[3], o.y1) - Math.max(b[1], o.y0)), 0)
      const inside = tries.filter((t) => t.box[0] >= left - 2 && t.box[2] <= W && t.box[1] >= top - 20 && t.box[3] <= bottom)
      const pick = inside.reduce((best, t) => (overlap(t.box) < overlap(best.box) ? t : best), inside[0] ?? tries[0])
      placed.push({ x0: pick.box[0], y0: pick.box[1], x1: pick.box[2], y1: pick.box[3] })
      // A label set away from its point gets a thin line back to it.
      const far = Math.abs(pick.ly - py) > 30
      const reach = { x: Math.min(Math.max(px, pick.box[0]), pick.box[2]), y: pick.ly < py ? pick.box[3] : pick.box[1] }
      return { ox: pick.lx - px, oy: pick.ly - py, far, rx: reach.x - px, ry: reach.y - py }
    })
  }
  const [cheapLeft, cheapRight] = [layout(0), layout(1)]
  const mix = (a: number, b: number) => a + (b - a) * turn
  const labels = shown.map((p, i) => {
    const [a, b] = [cheapLeft[i], cheapRight[i]]
    const px = x(p.v)
    const py = y(p.score)
    return {
      ...p,
      px,
      py,
      lx: px + mix(a.ox, b.ox),
      ly: py + mix(a.oy, b.oy),
      far: (turn < 0.5 ? a : b).far,
      reach: { x: px + mix(a.rx, b.rx), y: py + mix(a.ry, b.ry) },
    }
  })

  return (
    <figure className="b-chart b-trade">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`GM Intelligence against ${m.axis.toLowerCase()}: ${shown.map((p) => `${p.name} ${p.score} at ${m.tick(Math.round(p.v * 10) / 10)}`).join(", ")}`}>
        <text className="b-trade-title" x={left - 10} y={top - 22}>
          GM Intelligence
        </text>
        {ys.map((t) => (
          <g key={`y${t}`}>
            <line className={t === yMin ? "b-axis" : "b-grid"} x1={left} x2={W - right} y1={y(t)} y2={y(t)} />
            <text className="b-tick" x={left - 10} y={y(t)} dy="0.32em" textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {xs.map((t) => (
          <g key={`x${t}`}>
            <line className="b-grid" x1={x(t)} x2={x(t)} y1={top} y2={bottom} />
            <text className="b-tick" x={x(t)} y={bottom + 22} textAnchor="middle">
              {m.tick(t)}
            </text>
          </g>
        ))}
        <text className="b-trade-axis" x={(left + W - right) / 2} y={bottom + 58} textAnchor="middle">
          {m.axis}
        </text>
        {makers.map((maker) => {
          const line = shown.filter((p) => p.maker === maker).sort((a, b) => b.v - a.v)
          return (
            <polyline
              key={maker}
              className="b-trade-line"
              points={line.map((p) => `${x(p.v)},${y(p.score)}`).join(" ")}
              stroke={line[0].color}
            />
          )
        })}
        {shown.map((p) => (
          <path key={p.id} className="b-trade-dot" transform={`translate(${x(p.v)} ${y(p.score)})`} d={SHIELD} fill={p.color} />
        ))}
        {labels.map((l) =>
          l.far ? <line key={`to${l.id}`} className="b-trade-leader" x1={l.px} y1={l.py} x2={l.reach.x} y2={l.reach.y} stroke={l.color} /> : null,
        )}
        {labels.map((l) => (
          <text
            key={l.id}
            ref={(el) => {
              names.current[l.id] = el
            }}
            className="b-trade-label"
            x={l.lx}
            y={l.ly}
            fill={l.color}
          >
            {l.name}
          </text>
        ))}
      </svg>
      <div className="b-tabs" role="group" aria-label="Measure across">
        {(Object.keys(measures) as Measure[]).map((k) => (
          <button key={k} type="button" aria-pressed={measure === k} onClick={() => setMeasure(k)}>
            {measures[k].tab}
          </button>
        ))}
        <button type="button" className="b-flip" onClick={() => setFlipped((f) => !f)} aria-label={`Flip the axis so the cheapest sits on the ${flipped ? "left" : "right"}`}>
          <span aria-hidden>⇄</span> Flip
        </button>
      </div>
      <figcaption>
        <p>Each line joins one maker’s models. Up and to the {flipped ? "right" : "left"} is smarter for less.</p>
      </figcaption>
    </figure>
  )
}
