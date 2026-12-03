// Draws every icon the pages use with Ledger's pen, and writes them to packages/ui/src/pen-icons.tsx.
// Each takes its shape from the Lucide icon of the same name. The pen follows that shape in strokes that wander off
// the line and back, lifts at each sharp corner, runs a little past where a stroke ends, and overlaps itself where a
// loop closes. The same name always draws the same strokes.
//
// Run `pnpm icons:draw` after importing a new name from `@d20/ui/pen-icons`. Any Lucide name works.
import { execSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import * as lucide from "lucide-react"
import { seeded } from "../packages/ui/src/ledger/pen"

const OUT = "packages/ui/src/pen-icons.tsx"
const MODULE = "@d20/ui/pen-icons"

// The pen, on Lucide's 24 grid.
const WOBBLE = 0.6 // how far a stroke wanders off its line
const OVER = 1.1 // how far a stroke may run past its end
const SWAY = 6 // the length of one wander
const CORNER = (32 * Math.PI) / 180 // a sharper turn than this lifts the pen
const PIECE = 3 // the longest piece of a stroke, so a wander has room to bend
const TURN = (50 * Math.PI) / 180 // the most one piece may turn

type P = [number, number]
type Seg = { a: P; b: P; c: P; d: P }
type Sub = { segs: Seg[]; closed: boolean }

const add = (p: P, q: P): P => [p[0] + q[0], p[1] + q[1]]
const sub = (p: P, q: P): P => [p[0] - q[0], p[1] - q[1]]
const mul = (p: P, n: number): P => [p[0] * n, p[1] * n]
const mix = (p: P, q: P, t: number): P => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
const size = (p: P) => Math.hypot(p[0], p[1])
const unit = (p: P): P => {
  const n = size(p)
  return n < 1e-9 ? [0, 0] : [p[0] / n, p[1] / n]
}
const straight = (a: P, d: P): Seg => ({ a, b: mix(a, d, 1 / 3), c: mix(a, d, 2 / 3), d })

function at(s: Seg, t: number): P {
  const ab = mix(s.a, s.b, t)
  const bc = mix(s.b, s.c, t)
  const cd = mix(s.c, s.d, t)
  return mix(mix(ab, bc, t), mix(bc, cd, t), t)
}
function cut(s: Seg, t: number): [Seg, Seg] {
  const ab = mix(s.a, s.b, t)
  const bc = mix(s.b, s.c, t)
  const cd = mix(s.c, s.d, t)
  const abc = mix(ab, bc, t)
  const bcd = mix(bc, cd, t)
  const mid = mix(abc, bcd, t)
  return [
    { a: s.a, b: ab, c: abc, d: mid },
    { a: mid, b: bcd, c: cd, d: s.d },
  ]
}
function length(s: Seg) {
  let total = 0
  let last = s.a
  for (let i = 1; i <= 16; i++) {
    const p = at(s, i / 16)
    total += size(sub(p, last))
    last = p
  }
  return total
}
// The way a segment heads as it leaves and as it arrives.
const leaving = (s: Seg) => unit(size(sub(s.b, s.a)) > 1e-6 ? sub(s.b, s.a) : size(sub(s.c, s.a)) > 1e-6 ? sub(s.c, s.a) : sub(s.d, s.a))
const arriving = (s: Seg) => unit(size(sub(s.d, s.c)) > 1e-6 ? sub(s.d, s.c) : size(sub(s.d, s.b)) > 1e-6 ? sub(s.d, s.b) : sub(s.d, s.a))
const between = (p: P, q: P) => Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1])))

// An SVG arc as cubics, a quarter turn at most each.
function arc(from: P, rx: number, ry: number, tilt: number, large: boolean, sweep: boolean, to: P): Seg[] {
  if (rx === 0 || ry === 0) return [straight(from, to)]
  rx = Math.abs(rx)
  ry = Math.abs(ry)
  const phi = (tilt * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (from[0] - to[0]) / 2
  const dy = (from[1] - to[1]) / 2
  const x1 = cos * dx + sin * dy
  const y1 = -sin * dx + cos * dy
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  if (lambda > 1) {
    rx *= Math.sqrt(lambda)
    ry *= Math.sqrt(lambda)
  }
  const top = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, top / (rx * rx * y1 * y1 + ry * ry * x1 * x1)))
  const cx1 = (k * rx * y1) / ry
  const cy1 = (-k * ry * x1) / rx
  const cx = cos * cx1 - sin * cy1 + (from[0] + to[0]) / 2
  const cy = sin * cx1 + cos * cy1 + (from[1] + to[1]) / 2
  const angle = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const start = angle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry)
  let span = angle((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry)
  if (!sweep && span > 0) span -= 2 * Math.PI
  if (sweep && span < 0) span += 2 * Math.PI
  const count = Math.max(1, Math.ceil(Math.abs(span) / (Math.PI / 2) - 1e-9))
  const step = span / count
  const reach = (4 / 3) * Math.tan(step / 4)
  const on = (t: number): P => [cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos]
  const heading = (t: number): P => [-rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos]
  return Array.from({ length: count }, (_, i) => {
    const t0 = start + i * step
    const t1 = t0 + step
    const a = i === 0 ? from : on(t0)
    const d = i === count - 1 ? to : on(t1)
    return { a, b: add(a, mul(heading(t0), reach)), c: sub(d, mul(heading(t1), reach)), d }
  })
}

// The `d` of a path, as subpaths of cubics.
function parsePath(d: string): Sub[] {
  const subs: Sub[] = []
  let i = 0
  let command = ""
  let here: P = [0, 0]
  let start: P = [0, 0]
  let handle: P | null = null // the last control point, for S and T
  let current: Sub | null = null
  const space = () => {
    while (i < d.length && /[\s,]/.test(d[i])) i++
  }
  const number = () => {
    space()
    const m = /^[+-]?(?:\d*\.\d+|\d+\.?)(?:[eE][+-]?\d+)?/.exec(d.slice(i))
    if (!m) throw new Error(`Bad path number at ${i} in ${d}`)
    i += m[0].length
    return Number(m[0])
  }
  const flag = () => {
    space()
    return d[i++] === "1"
  }
  const push = (seg: Seg) => {
    if (!current) {
      current = { segs: [], closed: false }
      subs.push(current)
    }
    current.segs.push(seg)
    here = seg.d
  }
  while (i < d.length) {
    space()
    if (i >= d.length) break
    if (/[a-zA-Z]/.test(d[i])) command = d[i++]
    else if (command === "M") command = "L"
    else if (command === "m") command = "l"
    const rel = command === command.toLowerCase()
    const point = (): P => {
      const x = number()
      const y = number()
      return rel ? [here[0] + x, here[1] + y] : [x, y]
    }
    const kind = command.toUpperCase()
    if (kind === "M") {
      here = point()
      start = here
      current = null
      handle = null
    } else if (kind === "Z") {
      if (current) {
        if (size(sub(here, start)) > 1e-6) push(straight(here, start))
        ;(current as Sub).closed = true
      }
      here = start
      current = null
      handle = null
    } else if (kind === "L") {
      push(straight(here, point()))
      handle = null
    } else if (kind === "H") {
      const x = number()
      push(straight(here, [rel ? here[0] + x : x, here[1]]))
      handle = null
    } else if (kind === "V") {
      const y = number()
      push(straight(here, [here[0], rel ? here[1] + y : y]))
      handle = null
    } else if (kind === "C") {
      const b = point()
      const c = point()
      const to = point()
      push({ a: here, b, c, d: to })
      handle = c
    } else if (kind === "S") {
      const b: P = handle ? sub(mul(here, 2), handle) : here
      const c = point()
      const to = point()
      push({ a: here, b, c, d: to })
      handle = c
    } else if (kind === "Q" || kind === "T") {
      const q: P = kind === "Q" ? point() : handle ? sub(mul(here, 2), handle) : here
      const to = point()
      push({ a: here, b: mix(here, q, 2 / 3), c: mix(to, q, 2 / 3), d: to })
      handle = q
    } else if (kind === "A") {
      const rx = number()
      const ry = number()
      const tilt = number()
      const large = flag()
      const sweep = flag()
      const from = here
      for (const seg of arc(from, rx, ry, tilt, large, sweep, point())) push(seg)
      handle = null
    } else throw new Error(`Unknown path command ${command} in ${d}`)
  }
  return subs
}

// A Lucide icon's shapes, each as a path.
function shapes(name: string): Sub[] {
  const Icon = (lucide as unknown as Record<string, Parameters<typeof createElement>[0] | undefined>)[name]
  if (!Icon) throw new Error(`Lucide has no icon named ${name}`)
  const svg = renderToStaticMarkup(createElement(Icon))
  const subs: Sub[] = []
  for (const [, tag, attrs] of svg.matchAll(/<(path|circle|ellipse|rect|line|polyline|polygon)\b([^>]*?)\/?>/g)) {
    const get = (key: string) => new RegExp(`\\b${key}="([^"]*)"`).exec(attrs)?.[1]
    const n = (key: string) => Number(get(key) ?? 0)
    if (tag === "path") subs.push(...parsePath(get("d") ?? ""))
    else if (tag === "line") subs.push({ segs: [straight([n("x1"), n("y1")], [n("x2"), n("y2")])], closed: false })
    else if (tag === "polyline" || tag === "polygon") subs.push(...parsePath(`M${get("points")}${tag === "polygon" ? "Z" : ""}`))
    else if (tag === "circle" || tag === "ellipse") {
      const rx = tag === "circle" ? n("r") : n("rx")
      const ry = tag === "circle" ? n("r") : n("ry")
      // From the top and round with the clock, so the pen's overlap sits up top.
      subs.push(...parsePath(`M${n("cx")} ${n("cy") - ry}A${rx} ${ry} 0 1 1 ${n("cx")} ${n("cy") + ry}A${rx} ${ry} 0 1 1 ${n("cx")} ${n("cy") - ry}Z`))
    } else {
      const [x, y, w, h] = [n("x"), n("y"), n("width"), n("height")]
      const rx = Math.min(get("rx") ? n("rx") : n("ry"), w / 2)
      const ry = Math.min(get("ry") ? n("ry") : n("rx"), h / 2)
      subs.push(
        ...parsePath(
          rx && ry
            ? `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`
            : `M${x} ${y}H${x + w}V${y + h}H${x}Z`
        )
      )
    }
  }
  return subs
}

// Short pieces, so each can bend with the pen's wander.
function pieces(seg: Seg): Seg[] {
  const long = length(seg)
  if (long < 0.8 || (long <= PIECE && between(leaving(seg), arriving(seg)) <= TURN)) return [seg]
  const [first, second] = cut(seg, 0.5)
  return [...pieces(first), ...pieces(second)]
}

// Writes a path in tenths of a unit, each point given from the last, so it stays short.
function writer() {
  let out = ""
  let x = 0
  let y = 0
  const tenth = (n: number) => Math.round(n * 10)
  const text = (n: number) => {
    const s = String(n / 10).replace(/^(-?)0\./, "$1.")
    return s === "-0" ? "0" : s
  }
  const join = (numbers: number[]) => numbers.map((n, i) => (i && n >= 0 ? " " : "") + text(n)).join("")
  return {
    move(p: P) {
      x = tenth(p[0])
      y = tenth(p[1])
      out += `M${join([x, y])}`
    },
    line(p: P) {
      const [nx, ny] = [tenth(p[0]), tenth(p[1])]
      if (nx === x && ny === y) return
      out += `l${join([nx - x, ny - y])}`
      x = nx
      y = ny
    },
    curve(b: P, c: P, d: P) {
      const [nx, ny] = [tenth(d[0]), tenth(d[1])]
      out += `c${join([tenth(b[0]) - x, tenth(b[1]) - y, tenth(c[0]) - x, tenth(c[1]) - y, nx - x, ny - y])}`
      x = nx
      y = ny
    },
    dot(p: P) {
      this.move(p)
      out += "h.01"
    },
    done: () => out,
  }
}

/** One icon, drawn by the pen: the `d` of a single path. */
export function drawIcon(name: string): string {
  let seed = 2166136261
  for (const ch of name) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619)
  const random = seeded(seed)
  const wander = (n: number): P => [(random() * 2 - 1) * n, (random() * 2 - 1) * n]
  const w = writer()

  // One stroke of the pen along `run`. A loop goes round once and on past its start.
  const stroke = (run: Seg[], loop: boolean) => {
    const parts = run.flatMap(pieces)
    const total = parts.reduce((sum, p) => sum + length(p), 0)
    if (loop) {
      // Go on past the start, along the way first taken.
      let extra = Math.min(4, total * (0.08 + 0.08 * random()))
      for (const part of [...parts]) {
        const long = length(part)
        if (extra <= 0.05) break
        parts.push(long <= extra ? part : cut(part, extra / long)[0])
        extra -= long
      }
    }
    const all = parts.reduce((sum, p) => sum + length(p), 0)
    const reach = WOBBLE * Math.max(0.35, Math.min(1, total / 8))
    const sways = all < 4 ? 1 : Math.max(2, Math.round(all / SWAY))
    const span = all / sways
    const knots = Array.from({ length: sways + 1 }, () => wander(reach))
    // How far off the line the pen is at `s` along the stroke, and how fast that is changing.
    const off = (s: number): [P, P] => {
      const i = Math.min(sways - 1, Math.max(0, Math.floor(s / span)))
      const t = Math.min(1, Math.max(0, s / span - i))
      const gap = sub(knots[i + 1], knots[i])
      return [add(knots[i], mul(gap, (1 - Math.cos(Math.PI * t)) / 2)), mul(gap, ((Math.PI / 2) * Math.sin(Math.PI * t)) / span)]
    }
    let s = 0
    const drawn = parts.map((part) => {
      const [from, fromRate] = off(s)
      s += length(part)
      const [to, toRate] = off(s)
      return {
        a: add(part.a, from),
        b: add(add(part.b, from), mul(fromRate, size(sub(part.b, part.a)))),
        c: sub(add(part.c, to), mul(toRate, size(sub(part.d, part.c)))),
        d: add(part.d, to),
      }
    })
    const over = loop ? 0 : Math.min(OVER, total * 0.25)
    const early = random() * over * 0.4
    const late = random() * over
    const first = drawn[0]
    const last = drawn[drawn.length - 1]
    w.move(sub(first.a, mul(leaving(first), early)))
    w.line(first.a)
    for (const part of drawn) w.curve(part.b, part.c, part.d)
    w.line(add(last.d, mul(arriving(last), late)))
  }

  for (const { segs, closed } of shapes(name)) {
    const kept = segs.filter((seg) => length(seg) > 1e-6)
    const total = kept.reduce((sum, seg) => sum + length(seg), 0)
    if (total < 0.5) {
      // A dot: set down where Lucide has it, a touch off.
      w.dot(add(segs[0].a, wander(0.2)))
      continue
    }
    // Where the path turns sharply, the pen lifts and starts a new stroke.
    const sharp = (i: number) => between(arriving(kept[i]), leaving(kept[(i + 1) % kept.length])) > CORNER
    const breaks = kept.map((_, i) => i).filter((i) => (i < kept.length - 1 || closed) && sharp(i))
    if (closed && breaks.length === 0) {
      stroke(kept, true)
      continue
    }
    // A closed path starts its first stroke after its last corner.
    const order = closed ? [...kept.slice(breaks[breaks.length - 1] + 1), ...kept.slice(0, breaks[breaks.length - 1] + 1)] : kept
    let run: Seg[] = []
    order.forEach((seg, i) => {
      run.push(seg)
      const lifts = i === order.length - 1 || between(arriving(seg), leaving(order[i + 1])) > CORNER
      if (lifts) {
        stroke(run, false)
        run = []
      }
    })
  }
  return w.done()
}

// The names pages import from the pen's icons, without any `Icon` on the end, and those asked for with it.
function wanted() {
  const names = new Set<string>()
  const suffixed = new Set<string>()
  const files = execSync("git ls-files -co --exclude-standard -- '*.ts' '*.tsx'", { encoding: "utf8" }).split("\n").filter(Boolean)
  for (const file of files) {
    if (file.startsWith("app/ui/") || file === OUT) continue
    let text: string
    try {
      text = readFileSync(file, "utf8")
    } catch {
      continue // deleted in the working tree
    }
    for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*"([^"]+)"/g)) {
      const own = m[2] === MODULE || (file.startsWith("packages/ui/src/") && /^(\.\.?\/)+pen-icons$/.test(m[2]))
      if (!own) continue
      for (const raw of m[1].split(",")) {
        const name = raw.trim().split(/\s+as\s+/)[0]
        if (!name || name.startsWith("type ")) continue
        const base = name.replace(/Icon$/, "")
        names.add(base)
        if (base !== name) suffixed.add(name)
      }
    }
  }
  return { names: [...names].sort(), suffixed: [...suffixed].sort() }
}

if (process.argv[1]?.endsWith("icons-draw.ts")) {
  const { names, suffixed } = wanted()
  const lines = [
    "// Written by `pnpm icons:draw` (scripts/icons-draw.ts). Do not edit: import a new name where it is needed and run that.",
    "// Every icon the pages draw, each a Lucide shape redrawn by Ledger's pen. /ui shows them all, under Shared.",
    'import { penIcon } from "./pen-icon"',
    "",
    ...names.map((name) => `export const ${name} = /* @__PURE__ */ penIcon("${drawIcon(name)}")`),
    "",
    "// The same icons under the longer names some pages ask for.",
    ...suffixed.map((name) => `export const ${name} = ${name.replace(/Icon$/, "")}`),
    "",
  ]
  writeFileSync(OUT, lines.join("\n"))
  console.log(`icons: drew ${names.length} with the pen, into ${OUT}`)
}
