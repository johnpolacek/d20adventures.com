import type * as THREE from "three"
import { PlaneGeometry } from "three"
import { M4, TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { add, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP, Yard } from "./fair"
import type { BuildCtx } from "./types"
import { clamp01, cross, curve, flame, len, lumps, type Soup, step, tube } from "./wyrmhall-kit"

// What House Blackthorn's rooms are built from: cut marble, columns with carved capitals, running mouldings, carved
// panels, arched windows and their curtains, balustrades, candles and gilt. Rooms: blackthorn.ts. Textures:
// scripts/stage-textures-blackthorn.mjs. Materials: asset-library/alternatives/blackthorn-ballroom.ts.
//
// Marble, silk and velvet are laid in surface metres and coloured by their vertices. Mouldings and carvings are cut from
// two atlases, so all the gilt in a room is one draw.

// ── Tones, over undyed pictures ──────────────────────────────────────────────
export const PEACOCK: P3 = [0.74, 0.66, 0.58]
export const PORTORO: P3 = [0.13, 0.105, 0.075]
export const ROSSO: P3 = [0.75, 0.17, 0.09]
export const VERDE: P3 = [0.12, 0.24, 0.17]
export const CREAM: P3 = [0.92, 0.76, 0.52]
export const RUST: P3 = [0.55, 0.16, 0.07]
export const NIGHT: P3 = [0.045, 0.04, 0.045]
export const OCHRE: P3 = [0.52, 0.37, 0.2]
export const LEAF: P3 = [1, 1, 1]
export const CRIMSON: P3 = [0.27, 0.011, 0.016]
export const BLACK: P3 = [0.03, 0.022, 0.024]
export const WALNUT: P3 = [0.42, 0.27, 0.16]
const tinted = (c: P3, k: P3): P3 => [c[0] * k[0], c[1] * k[1], c[2] * k[2]]

// ── Mouldings ────────────────────────────────────────────────────────────────
const ROW = { plain: 0, bead: 1, egg: 2, leaf: 3, guilloche: 4, laurel: 5, gadroon: 6, vine: 7 }
export type Row = keyof typeof ROW
// One station of a moulding: where it is, the way out of the wall, and the way up the moulding's face.
export type Frame = { o: P3; out: P3; up: P3 }
// A strip of the moulding's face: how far out and up it ends, its carving, and what it is made of.
export type Strip = [number, number, Row?, ("gilt" | P3)?]
export type Profile = { from: P2; strips: Strip[] }

export function run(y: Yard, frames: Frame[], { from, strips }: Profile, { smooth = false, tint = LEAF, u0 = 0, stone = CREAM }: { smooth?: boolean; tint?: P3; u0?: number; stone?: P3 } = {}) {
  const far = [u0]
  for (let i = 1; i < frames.length; i++) far.push(far[i - 1] + len(sub(frames[i].o, frames[i - 1].o)))
  const on = (f: Frame, q: P2) => add(add(f.o, f.out, q[0]), f.up, q[1])
  let a = from
  for (const [ox, uy, row = "plain", of = "gilt"] of strips) {
    const b: P2 = [ox, uy]
    const s = y.of(of === "gilt" ? "bkGilt" : "bkCarved")
    const wide = Math.max(0.004, Math.hypot(b[0] - a[0], b[1] - a[1]))
    const pad = row === "plain" ? 0.2 : 0.012
    const [v0, v1] = [1 - (ROW[row] + 1 - pad) / 8, 1 - (ROW[row] + pad) / 8]
    const colour = of === "gilt" ? tint : tinted(stone, of)
    // Undersides hold the dark.
    const under = b[1] <= a[1] + 1e-4 ? 0.62 : 1
    const slope = (i: number) => {
      const [p, q] = [frames[Math.max(0, i - 1)], frames[Math.min(frames.length - 1, i + 1)]]
      return unit(sub(q.o, p.o))
    }
    const face = (f: Frame, along: P3) => {
      const n = unit(cross(along, sub(on(f, b), on(f, a))))
      const want = add(mul(f.out, b[1] - a[1]), f.up, a[0] - b[0])
      return n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0 ? mul(n, -1) : n
    }
    for (let i = 0; i + 1 < frames.length; i++) {
      const [f, g] = [frames[i], frames[i + 1]]
      const flat = unit(sub(g.o, f.o))
      const [n0, n1] = smooth ? [face(f, slope(i)), face(g, slope(i + 1))] : [face(f, flat), face(g, flat)]
      const [A, B, C, D] = [on(f, a), on(g, a), on(g, b), on(f, b)]
      const [ua, ub] = [far[i] / (wide * 16), far[i + 1] / (wide * 16)]
      const c = mul(colour, under)
      const quad: [P3, P3, P2][] = [[A, n0, [ua, v0]], [B, n1, [ub, v0]], [C, n1, [ub, v1]], [D, n0, [ua, v1]]]
      const turn = cross(sub(B, A), sub(D, A))
      const order = turn[0] * n0[0] + turn[1] * n0[1] + turn[2] * n0[2] > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
      for (const k of order) s.vertex(quad[k][0], quad[k][1], quad[k][2], c)
    }
    a = b
  }
}
export const straight = (a: P3, b: P3, out: P3, up: P3 = UP): Frame[] => [{ o: a, out, up }, { o: b, out, up }]
// Round an arch, its face toward `out`. Angles run from the right springing over the crown.
export const arc = (o: P3, right: P3, up: P3, out: P3, R: number, { from = 0, to = Math.PI, n = 20, rise = R }: { from?: number; to?: number; n?: number; rise?: number } = {}): Frame[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = lerp(from, to, i / n)
    return { o: add(add(o, right, Math.cos(a) * R), up, Math.sin(a) * rise), out, up: unit(add(mul(right, Math.cos(a) * rise), up, Math.sin(a) * R)) }
  })
// Round a panel, mitred at its corners. The moulding's own `up` runs away from the middle.
export const around = (o: P3, right: P3, up: P3, w: number, h: number): Frame[] => {
  const out = cross(right, up)
  return [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([i, j]) => ({ o: add(add(o, right, (i * w) / 2), up, (j * h) / 2), out, up: add(mul(right, i), up, j) }))
}

export const PICTURE: Profile = { from: [0, 0], strips: [[0.02, 0], [0.03, 0.025, "bead"], [0.075, 0.06], [0.085, 0.1, "leaf"], [0.055, 0.13], [0.06, 0.16, "egg"], [0, 0.175]] }
export const FILLET: Profile = { from: [0, 0], strips: [[0.02, 0], [0.035, 0.02], [0.02, 0.045, "bead"], [0, 0.05]] }

// ── Flat work ────────────────────────────────────────────────────────────────
export const CARVED = {
  trophy: [0, 0, 460, 1536], music: [460, 0, 460, 1536], strip: [920, 0, 243, 1536], rinceau: [1163, 0, 885, 335], urn: [1163, 335, 420, 862], sun: [1583, 335, 465, 465], rose: [1583, 800, 465, 465], capital: [1163, 1197, 420, 339], frieze: [0, 1536, 2048, 512],
} as const
export const CANVAS = {
  cave: [0, 0, 409, 860], pool: [409, 0, 409, 860], marius: [818, 0, 409, 860], vercellae: [1227, 0, 409, 860], carthage: [1636, 0, 412, 860], trojan: [0, 860, 682, 460], deer: [682, 860, 682, 460], wolf: [1364, 860, 684, 460], sun: [0, 1320, 600, 728], court: [600, 1320, 600, 728], harbour: [1200, 1320, 848, 728],
} as const
export type Carving = keyof typeof CARVED
export type Canvas = keyof typeof CANVAS
const N = 2048
// Where a point across and up a picture falls in its atlas.
export const within = (box: readonly number[], inset = 3) => (u: number, v: number): P2 => [(box[0] + inset + u * (box[2] - inset * 2)) / N, 1 - (box[1] + inset + (1 - v) * (box[3] - inset * 2)) / N]

// A flat piece `w` by `h` about `o`, facing right x up.
export function plate(s: Soup, o: P3, right: P3, up: P3, w: number, h: number, uv: (u: number, v: number) => P2, tone: P3 | ((u: number, v: number) => P3), [nu, nv]: P2 = [1, 1]) {
  s.sheet(nu, nv, (u, v) => add(add(o, right, (u - 0.5) * w), up, (v - 0.5) * h), uv, typeof tone === "function" ? tone : () => tone)
}
export const carving = (y: Yard, what: Carving, o: P3, right: P3, up: P3, w: number, h: number, tone: P3 = LEAF) => plate(y.of("bkCarving"), o, right, up, w, h, within(CARVED[what]), tone)
// The middle of a carving, cut round.
export function medal(y: Yard, what: Carving, o: P3, right: P3, up: P3, R: number, tone: P3 = LEAF) {
  const uv = within(CARVED[what])
  y.of("bkCarving").sheet(26, 2, (u, v) => add(add(o, right, Math.cos(-u * TAU) * R * v), up, Math.sin(-u * TAU) * R * v), (u, v) => uv(0.5 + Math.cos(-u * TAU) * 0.5 * v, 0.5 + Math.sin(-u * TAU) * 0.5 * v), () => tone)
}
// Silk, plaster or marble in metres, its pattern hung upright.
export const sheeted = (s: Soup, o: P3, right: P3, up: P3, w: number, h: number, tone: P3 | ((u: number, v: number) => P3), { turn = false, cells = [1, 1] as P2, shift = [0, 0] as P2 } = {}) =>
  plate(s, o, right, up, w, h, (u, v) => (turn ? [v * h + shift[1], u * w + shift[0]] : [u * w + shift[0], v * h + shift[1]]), tone, cells)

// Several pieces round a column or a figure share one bent surface, so a panel may be curved, arched or both.
export function arched(s: Soup, o: P3, right: P3, up: P3, w: number, h: number, uv: (u: number, v: number) => P2, tone: P3 | ((u: number, v: number) => P3), n = 14) {
  // `h` is to the crown. The head is a half round.
  const R = w / 2
  const shade = typeof tone === "function" ? tone : () => tone
  const top = (u: number) => h - R + Math.sqrt(Math.max(0, R * R - ((u - 0.5) * w) ** 2))
  s.sheet(n, 5, (u, v) => add(add(o, right, (u - 0.5) * w), up, v * top(u)), (u, v) => uv(u, (v * top(u)) / h), (u, v) => shade(u, (v * top(u)) / h))
}
// The wall about an arch: from the springing to `h`, `w` wide, with a half round of radius R cut from its middle.
export function spandrel(s: Soup, o: P3, right: P3, up: P3, w: number, h: number, R: number, tone: P3 | ((x: number, h: number) => P3), rise = R, n = 24) {
  const shade = typeof tone === "function" ? tone : () => tone
  for (const [x0, x1, cells] of [[-w / 2, -R, 1], [-R, R, n], [R, w / 2, 1]] as const) {
    if (x1 - x0 < 1e-3) continue
    // Evenly round the arch and not evenly across it.
    const X = (u: number) => (cells === 1 ? lerp(x0, x1, u) : -Math.cos(u * Math.PI) * R)
    const low = (x: number) => (Math.abs(x) >= R ? 0 : rise * Math.sqrt(Math.max(0, 1 - (x / R) ** 2)))
    s.sheet(cells, 3, (u, v) => add(add(o, right, X(u)), up, lerp(low(X(u)), h, v)), (u, v) => [X(u), lerp(low(X(u)), h, v)], (u, v) => shade(X(u), lerp(low(X(u)), h, v)))
  }
}
export function slab(s: Soup, lo: P3, hi: P3, tone: P3 | ((p: P3) => P3), { skip = "" }: { skip?: string } = {}) {
  const shade = typeof tone === "function" ? tone : () => tone
  const [a, b] = [lo, hi]
  const face = (name: string, p: P3, q: P3, r: P3, t: P3, U: 0 | 1 | 2, V: 0 | 1 | 2) => skip.includes(name) || s.quad(p, q, r, t, [p[U], p[V]], [q[U], q[V]], [r[U], r[V]], [t[U], t[V]], shade(p), shade(q), shade(r), shade(t))
  face("t", [a[0], b[1], b[2]], [b[0], b[1], b[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]], 0, 2)
  face("b", [a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]], [a[0], a[1], b[2]], 0, 2)
  face("s", [a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]], 0, 1)
  face("n", [b[0], a[1], a[2]], [a[0], a[1], a[2]], [a[0], b[1], a[2]], [b[0], b[1], a[2]], 0, 1)
  face("e", [b[0], a[1], b[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]], 2, 1)
  face("w", [a[0], a[1], a[2]], [a[0], a[1], b[2]], [a[0], b[1], b[2]], [a[0], b[1], a[2]], 2, 1)
}

// ── A floor of cut marbles ───────────────────────────────────────────────────
// One piece, with its own place and turn in the stone. Corners run either way round.
export function inlay(s: Soup, pts: P2[], h: number, tone: P3, r: Rand, shade: (x: number, z: number) => number, gap = 0.0035) {
  const m: P2 = [0, 0]
  for (const p of pts) { m[0] += p[0] / pts.length; m[1] += p[1] / pts.length }
  const [spin, u0, v0] = [r(0, TAU), r(0, 9), r(0, 9)]
  const [c, k] = [Math.cos(spin), Math.sin(spin)]
  const lit = mul(tone, r(0.78, 1.18))
  const q = pts.map(([x, zed]): P2 => { const d = Math.hypot(x - m[0], zed - m[1]) || 1; const f = 1 - gap / d; return [m[0] + (x - m[0]) * f, m[1] + (zed - m[1]) * f] })
  let area = 0
  q.forEach(([x, zed], i) => { const [a, b] = q[(i + 1) % q.length]; area += x * b - a * zed })
  const ring = area > 0 ? [...q].reverse() : q
  const uv = ([x, zed]: P2): P2 => [u0 + x * c - zed * k, v0 + x * k + zed * c]
  const put = ([x, zed]: P2) => s.vertex([x, h, zed], UP, uv([x, zed]), mul(lit, shade(x, zed)))
  for (let i = 1; i + 1 < ring.length; i++) { put(ring[0]); put(ring[i]); put(ring[i + 1]) }
}

// ── Columns ──────────────────────────────────────────────────────────────────
// An acanthus leaf standing on `o`, curling out along `d`: five lobes a side, ribbed, its tip turned over.
export function acanthus(s: Soup, o: P3, d: P3, tall: number, wide: number, lean: number, tone: P3 = LEAF, [nu, nv]: P2 = [8, 9]) {
  const side = unit(cross(UP, d))
  s.sheet(nu, nv, (u, v) => {
    const x = (u - 0.5) * 2
    const lobes = 0.8 + 0.2 * Math.abs(Math.cos(v * Math.PI * 4.2))
    const half = (wide / 2) * (0.62 + 0.5 * Math.sin(Math.min(1, v * 1.1) * Math.PI)) * lobes * (v > 0.85 ? 1 - (v - 0.85) * 4 : 1)
    const curl = step(0.55, 1, v)
    const up = tall * (v < 0.82 ? v : 0.82 + (v - 0.82) * 0.2 - curl * 0.09 * (v - 0.82) * 6)
    const forth = lean * (0.25 * v + 0.75 * v ** 3) + curl * tall * 0.13 - Math.abs(x) ** 1.6 * wide * 0.2 + Math.cos(x * Math.PI * 3) * wide * 0.022
    return add(add(add(o, UP, up), d, forth), side, x * half)
  }, (u, v) => [u * 0.05 + 0.2, 1 - 0.0625 + (v - 0.5) * 0.06], (u, v) => mul(tone, (0.34 + 0.72 * v) * (0.72 + 0.28 * Math.cos((u - 0.5) * Math.PI * 6))))
}
// A capital: a bell of leaves in two ranks, a volute under each corner of the slab.
export function capital(y: Yard, o: P3, R: number, H: number, { fine = true, tone = LEAF, half }: { fine?: boolean; tone?: P3; half?: P3 } = {}) {
  const s = y.of("bkGilt")
  const seen = (a: number) => !half || Math.cos(a) * half[0] + Math.sin(a) * half[2] > -0.15
  turned(s, o, [[R * 1.08, 0], [R * 1.16, H * 0.03], [R * 1.08, H * 0.07], [R * 0.96, H * 0.09], [R * 0.98, H * 0.4], [R * 1.12, H * 0.72], [R * 1.42, H * 0.86]], mul(tone, 0.42), { sides: fine ? 18 : 10 })
  const cells: P2 = fine ? [6, 8] : [4, 5]
  for (const [rank, tall, lean, base] of [[0, 0.42, 0.34, 0.07], [0.5, 0.68, 0.42, 0.07]] as const)
    for (let i = 0; i < 8; i++) {
      const a = ((i + rank) / 8) * TAU
      if (!seen(a)) continue
      const d: P3 = [Math.cos(a), 0, Math.sin(a)]
      acanthus(s, add(add(o, UP, H * base), d, R * 0.96), d, H * tall, R * 0.8, R * lean, mul(tone, rank ? 0.92 : 1.05), cells)
    }
  const top = H * 0.86
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    if (!seen(a)) continue
    const d: P3 = [Math.cos(a), 0, Math.sin(a)]
    // The stem climbs out of the leaves and rolls in on itself under the corner.
    const pts: P3[] = [add(add(o, UP, H * 0.42), d, R * 1.06), add(add(o, UP, H * 0.62), d, R * 1.18), add(add(o, UP, H * 0.78), d, R * 1.42)]
    const [cx, cy, q] = [R * 1.62, H * 0.7, H * 0.15]
    for (let k = 0; k <= (fine ? 13 : 7); k++) { const f = k / (fine ? 13 : 7); const b = Math.PI * 0.72 - f * 9.4; const w = q * (1 - f * 0.8); pts.push(add(add(o, UP, cy + Math.sin(b) * w), d, cx + Math.cos(b) * w)) }
    tube(s, fine ? curve(pts, 30) : pts, (f) => [R * 0.17 * (1 - f * 0.45), R * 0.06], tone, { sides: fine ? 6 : 4, across: unit(cross(UP, d)), caps: false })
  }
  if (fine) for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    const d: P3 = [Math.cos(a), 0, Math.sin(a)]
    if (seen(a)) turned(s, add(add(o, UP, H * 0.93), d, R * 1.4), [[0, R * 0.1], [R * 0.1, R * 0.08], [R * 0.2, R * 0.02], [R * 0.12, -R * 0.02]], tone, { sides: 10, axis: d, lobes: 5, depth: 0.4 })
  }
  // The slab, hollowed on each side.
  const reach = (a: number) => { const q = ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2) - Math.PI / 4; return R * (1.42 + 0.62 * (1 - Math.min(1, Math.abs(Math.abs(q) - 0) / (Math.PI / 4)) ** 0.7)) }
  const marble = y.of("bkGilt")
  const ring = 32
  const prof: P2[] = [[0.92, 0], [0.98, 0.02], [0.94, 0.045], [1, 0.06], [1, 0.14]]
  marble.sheet(ring, prof.length - 1, (u, v) => { const [k, h] = prof[Math.round(v * (prof.length - 1))]; const a = -u * TAU; return [o[0] + Math.cos(a) * reach(a) * k, o[1] + top + H * h, o[2] + Math.sin(a) * reach(a) * k] }, (u, v) => [u * 2, 0.92 + v * 0.03], (_, v) => mul(tone, 0.6 + v * 0.4))
}
// A round column on a plinth, `height` to the top of its capital.
export function column(y: Yard, o: P3, R: number, height: number, { tone = PEACOCK, fine = true, band = true, foot = 0.5, cap = R * 2.3, r }: { tone?: P3; fine?: boolean; band?: boolean; foot?: number; cap?: number; r: Rand }) {
  const [x, h, zed] = o
  const dark = y.of("bkBreccia")
  const w = R * 1.36
  slab(dark, [x - w, h, zed - w], [x + w, h + foot, zed + w], (p) => mul(PORTORO, p[1] > h + 0.1 ? 1.1 : 0.6), { skip: "b" })
  for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const out: P3 = [i, 0, j]
    const right = cross(UP, out)
    if (fine) run(y, around(add(add(o, out, w + 0.002), UP, foot / 2), right, UP, w * 1.3, foot * 0.5), FILLET)
    if (fine) carving(y, "rose", add(add(o, out, w + 0.006), UP, foot / 2), right, UP, foot * 0.42, foot * 0.42)
  }
  turned(y.of("bkCarved"), [x, h + foot, zed], [[w, 0], [w, 0.04], [R * 1.3, 0.045], [R * 1.36, 0.075], [R * 1.3, 0.11], [R * 1.14, 0.125], [R * 1.1, 0.15], [R * 1.18, 0.165], [R * 1.22, 0.19], [R * 1.16, 0.215], [R * 1.04, 0.225]], (f) => mul(CREAM, f < 0.15 ? 0.6 : 0.9), { sides: fine ? 28 : 14 })
  const low = h + foot + 0.215
  const high = h + height - cap
  const [u0, v0] = [r(0, 5), r(0, 5)]
  const s = y.of("bkBreccia")
  const cells: P2 = fine ? [28, 8] : [14, 3]
  s.sheet(cells[0], cells[1], (u, v) => { const a = -u * TAU; const q = R * (1 - 0.14 * Math.max(0, v - 0.3) ** 1.6 * 1.7); return [x + Math.cos(a) * q, lerp(low, high, v), zed + Math.sin(a) * q] }, (u, v) => [u0 + u * TAU * R * 0.9, v0 + v * (high - low) * 0.8], (_, v) => mul(tone, (0.62 + 0.38 * step(0, 0.1, v)) * (1 - 0.3 * step(0.9, 1, v))))
  if (band) {
    const at = low + (high - low) * 0.3
    const g = (h0: number, row: Row, hi: number, q: number) => run(y, Array.from({ length: (fine ? 24 : 12) + 1 }, (_, i) => { const a = (-i / (fine ? 24 : 12)) * TAU; const d: P3 = [Math.cos(a), 0, Math.sin(a)]; return { o: add([x, at + h0, zed], d, R * q), out: d, up: UP } }), { from: [0, 0], strips: [[0.022, 0.006], [0.026, hi - 0.006, row], [0, hi]] }, { smooth: true })
    g(-0.09, "bead", 0.05, 0.99)
    g(-0.03, "laurel", 0.13, 0.99)
    g(0.11, "bead", 0.05, 0.99)
  }
  capital(y, [x, high, zed], R * 0.88, cap, { fine })
}
// A flat pilaster on a wall, its shaft a carved strip.
export function pilaster(y: Yard, o: P3, right: P3, w: number, height: number, { deep = 0.09, foot = 0.5, cap = w * 0.95, strip = true, tone = PORTORO, of = "bkBreccia" }: { deep?: number; foot?: number; cap?: number; strip?: boolean; tone?: P3; of?: string } = {}) {
  const out = cross(right, UP)
  const s = y.of(of)
  const post = (a: number, b: number, half: number, d: number, k: P3) => {
    const p = (i: number, h: number, q: number): P3 => add(add(add(o, right, i * half), UP, h), out, q)
    s.quad(p(-1, a, d), p(1, a, d), p(1, b, d), p(-1, b, d), [0, a], [half * 2, a], [half * 2, b], [0, b], k)
    for (const i of [-1, 1]) { const q = i > 0 ? [p(1, a, d), p(1, a, 0), p(1, b, 0), p(1, b, d)] : [p(-1, a, 0), p(-1, a, d), p(-1, b, d), p(-1, b, 0)]; s.quad(q[0], q[1], q[2], q[3], [0, a], [d, a], [d, b], [0, b], mul(k, 0.8)) }
  }
  post(0, foot, w * 0.6, deep + 0.05, mul(tone, 1.1))
  post(foot, height, w / 2, deep, tone)
  const ledge = (h: number, half: number, d: number, p: Profile) => { const a = add(add(o, UP, h), out, d); run(y, [{ o: add(add(a, right, -half), out, -d), out: mul(right, -1), up: UP }, { o: add(a, right, -half), out: mul(right, -1), up: UP }], p); run(y, straight(add(a, right, -half), add(a, right, half), out), p); run(y, [{ o: add(a, right, half), out: right, up: UP }, { o: add(add(a, right, half), out, -d), out: right, up: UP }], p) }
  ledge(foot, w / 2, deep, { from: [0.05, 0], strips: [[0.05, 0.03], [0.035, 0.05, "bead"], [0.03, 0.09, "laurel"], [0, 0.12]] })
  const top = height - cap
  if (strip) {
    const mid = (foot + 0.2 + top - 0.08) / 2
    const tall = top - 0.08 - foot - 0.2
    carving(y, "strip", add(add(o, UP, mid), out, deep + 0.008), right, UP, w * 0.78, tall)
  }
  // Half a capital, bent round the face of the shaft.
  const g = y.of("bkGilt")
  ledge(top, w / 2, deep, { from: [0, -0.01], strips: [[0.025, 0], [0.028, 0.03, "bead"], [0, 0.04]] })
  for (const [n, tall, shift] of [[3, 0.46, 0], [2, 0.7, 0.5]] as const) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * w * (n === 3 ? 1.02 : 0.86)
    acanthus(g, add(add(add(o, right, x), UP, top + 0.03), out, deep - 0.01), out, cap * tall, w * 0.42, w * (0.16 + shift * 0.1), mul(LEAF, n === 3 ? 1.05 : 0.9), [6, 7])
  }
  for (const i of [-1, 1]) {
    const pts: P3[] = []
    const c = add(add(add(o, right, i * w * 0.5), UP, top + cap * 0.68), out, deep + w * 0.1)
    pts.push(add(add(add(o, right, i * w * 0.12), UP, top + cap * 0.4), out, deep), add(add(add(o, right, i * w * 0.22), UP, top + cap * 0.7), out, deep + w * 0.08))
    for (let k = 0; k <= 13; k++) { const f = k / 13; const b = Math.PI * 0.7 - f * 9.4; const q = cap * 0.15 * (1 - f * 0.78); pts.push(add(add(c, right, i * Math.cos(b) * q), UP, Math.sin(b) * q)) }
    tube(g, curve(pts, 28), [w * 0.05, w * 0.035], LEAF, { sides: 5, caps: false })
  }
  ledge(height - cap * 0.14, w * 0.62, deep + w * 0.18, { from: [-0.03, 0], strips: [[0.01, 0.012], [0.02, cap * 0.05, "egg"], [0.03, cap * 0.14]] })
}

// ── Balustrades ──────────────────────────────────────────────────────────────
export function balustrade(y: Yard, a: P3, b: P3, h: number, { every = 0.27, fine = true, tone = LEAF, rail = PORTORO, of = "bkGilt", sides = fine ? 9 : 6 }: { every?: number; fine?: boolean; tone?: P3; rail?: P3; of?: string; sides?: number } = {}) {
  const L = len(sub(b, a))
  const n = Math.max(1, Math.round(L / every))
  const s = y.of(of)
  const [w, foot, top] = [0.07, 0.1, 0.11]
  const tall = h - foot - top
  const k = tall / 0.74
  const prof: P2[] = ([[0.045, 0], [0.045, 0.04], [0.026, 0.055], [0.022, 0.08], [0.05, 0.16], [0.064, 0.25], [0.05, 0.36], [0.026, 0.47], [0.02, 0.56], [0.036, 0.58], [0.036, 0.61], [0.024, 0.64], [0.044, 0.7], [0.044, 0.74]] as P2[]).map(([r, v]) => [r, v * k])
  const some = fine ? prof : [prof[0], prof[3], prof[5], prof[8], prof[10], prof[13]]
  for (let i = 0; i < n; i++) turned(s, add(lerp3(a, b, (i + 0.5) / n), UP, foot), some, (f) => mul(tone, 0.45 + 0.65 * f), { sides })
  const dir = unit(sub(b, a))
  for (const i of [-1, 1]) {
    const out = mul(cross(dir, UP), i)
    const p = add(a, out, w)
    const q = add(b, out, w)
    run(y, straight(p, q, out), { from: [0.03, 0], strips: [[0.03, foot * 0.55, "plain", rail], [0.01, foot * 0.8], [-w, foot, "plain", rail]] })
    run(y, straight(add(p, UP, h - top), add(q, UP, h - top), out), { from: [-w, 0], strips: [[0, 0.004, "plain", rail], [0.012, 0.035, "bead"], [0.035, 0.05, "plain", rail], [0.045, 0.085, "plain", rail], [0.02, top, "plain", rail], [-w, top, "plain", rail]] })
  }
}

// ── Cloth ────────────────────────────────────────────────────────────────────
export type Dye = { tone: P3; of?: string; turn?: boolean }
// A curtain hung from `o` (the middle of its rail) down to `o.y - h`. `gather` draws both halves to the sides, where a cord
// holds them at `tie` of the way up.
export function curtain(y: Yard, o: P3, right: P3, w: number, h: number, { gather = 0, tie = 0.42, folds = 10, deep = 0.09, tone = CRIMSON, of = "bkVelvet", hem = true, sides = [-1, 1], cells = 5, cloth = true, bound = gather > 0.3, slack = 0, r }: { gather?: number; tie?: number; folds?: number; deep?: number; tone?: P3; of?: string; hem?: boolean; sides?: number[]; cells?: number; cloth?: boolean; bound?: boolean; slack?: number; r: Rand }) {
  const out = cross(right, UP)
  const s = y.of(of)
  for (const side of sides) {
    const n = Math.max(3, Math.round(folds / 2))
    const seed = r(0, 40)
    // No two folds are as wide or as deep, and each is a round ridge between two tight creases.
    const edges = [0]
    const depth: number[] = []
    for (let i = 0; i < n; i++) { edges.push(edges[i] + r(0.4, 1.8)); depth.push(r(0.4, 1.25)) }
    const total = edges[n]
    // How far from the outer edge the inner edge has been drawn, at a share of the height.
    const across = (v: number) => {
      const held = lerp(1, 0.2, gather)
      const above = lerp(held, 1, step(tie, 1, v) ** 0.8)
      const below = lerp(held, lerp(1, 0.34, gather), step(tie, 0, v))
      return v > tie ? above : below
    }
    const width = (v: number) => (w / 2) * lerp(1, across(v), Math.min(1, gather * 2))
    const pleat = (u: number, v: number) => {
      const at = clamp01(u + (lumps(u * 4 + seed, v * 1.6) - 0.5) * 0.045 * Math.sin(u * Math.PI)) * total * 0.9999
      let i = 0
      while (i < n - 1 && at > edges[i + 1]) i++
      const f = (at - edges[i]) / (edges[i + 1] - edges[i])
      const full = 1 - 0.45 * step(0.12, 0, Math.abs(v - tie)) * gather
      // Pinched at the rail, and some folds run out before the floor.
      const ridge = Math.sin(f * Math.PI) ** lerp(0.75, 1.5, step(0.8, 1, v))
      const dying = 1 - 0.5 * step(0.5, 0.1, v) * (depth[i] < 0.75 ? 1 : 0)
      return (ridge * 2 - 1) * depth[i] * dying * deep * full * (0.6 + 0.4 * (1 - v)) + (lumps(u * 9 + seed, v * 5) - 0.5) * deep * 0.35
    }
    const at = (u: number, v: number): P3 => {
      const x = side * (w / 2 - u * width(v))
      const swell = gather * 0.05 * Math.sin(Math.min(1, v / Math.max(0.01, tie)) * Math.PI)
      return add(add(add(o, right, x), UP, -h * (1 - v)), out, pleat(u, v) + swell)
    }
    const flip = side < 0
    const nv = 16
    const A = (u: number, v: number) => at(flip ? u : 1 - u, v)
    const wide = w / 2 * 1.35
    if (cloth) s.sheet(n * cells, nv, A, (u, v) => (of === "bkSatin" ? [v * h, u * wide] : [u * wide, v * h]), (u, v) => {
      const q = flip ? u : 1 - u
      const lit = 0.62 + 0.56 * (pleat(q, v) / deep)
      return mul(tone, Math.max(0.09, lit) * (0.78 + 0.22 * step(0, 0.12, v)) * (1 - 0.35 * gather * step(0.1, 0, Math.abs(v - tie))))
    })
    if (cloth && hem) {
      // A gold galloon up the leading edge and along the foot, with a fringe under it.
      const g = y.of("bkGilt")
      const v0 = 1 - 2 / 8
      const lead = (v: number, k: number) => add(at(1 - k * 0.09 / Math.max(0.2, width(v)), v), out, 0.012)
      g.sheet(1, nv * 2, (u, v) => lead(v, flip ? 1 - u : u), (u, v) => [(v * h) / 1.6, v0 + (0.02 + u * 0.96) / 8], (_, v) => mul(LEAF, 0.7 + 0.2 * Math.sin(v * 9)))
      g.sheet(n * cells, 1, (u, v) => add(add(A(u, 0.02), UP, v * 0.1), out, 0.012), (u, v) => [(u * wide) / 1.6, v0 + (0.02 + v * 0.96) / 8], (u) => mul(LEAF, 0.6 + 0.4 * (pleat(flip ? u : 1 - u, 0) / deep)))
    }
    if (bound) {
      const c = add(add(add(o, right, side * (w / 2 - width(tie) * 0.5)), UP, -h * (1 - tie)), out, 0.02)
      const q = width(tie) * 0.56
      tube(y.of("bkGilt"), curve([add(c, right, side * q), add(add(add(c, out, 0.13), right, side * q * 0.4), UP, -slack), add(add(add(c, out, 0.14), right, -side * q * 0.5), UP, -slack * 1.3), add(add(c, right, -side * q), UP, -slack * 0.6)], 12), 0.02 + slack * 0.1, LEAF, { sides: 6, caps: false })
      tassel(y, add(add(c, out, 0.15), UP, -0.02 - slack * 1.2), 0.3)
    }
  }
}
export function tassel(y: Yard, o: P3, long: number, tone: P3 = LEAF) {
  const s = y.of("bkGilt")
  tube(s, [o, add(o, UP, -long * 0.3)], 0.008, tone, { sides: 5, caps: false })
  const p = add(o, UP, -long * 0.3)
  turned(s, add(p, UP, -long * 0.7), [[long * 0.12, 0], [long * 0.1, long * 0.3], [long * 0.055, long * 0.46], [long * 0.075, long * 0.52], [long * 0.09, long * 0.6], [long * 0.03, long * 0.7]], (f, a) => mul(tone, (0.5 + 0.5 * f) * (f < 0.55 ? 0.6 + 0.4 * Math.abs(Math.sin(a * 40)) : 1)), { sides: 12 })
}
// Cloth looped between two hooks, folds falling from both.
export function swag(y: Yard, a: P3, b: P3, out: P3, drop: number, { tone = CRIMSON, of = "bkVelvet", fringe = true, belly = 0.16, folds = 5, cells = [18, 14] as P2 }: { tone?: P3; of?: string; fringe?: boolean; belly?: number; folds?: number; cells?: P2 } = {}) {
  const L = len(sub(b, a))
  const dip = (u: number) => 1 - Math.abs(2 * u - 1) ** 2.2
  const at = (u: number, v: number): P3 => {
    const w = dip(u)
    const fold = Math.sin(v * folds * TAU) * 0.5 + 0.5
    return add(add(lerp3(a, b, u), UP, -(0.05 + drop * w) * v - 0.02 * w * Math.sin(v * folds * TAU)), out, (0.02 + belly * w) * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.75) + fold * (0.015 + 0.055 * w))
  }
  const right = sub(b, a)
  const flip = cross(right, UP)
  const turn = flip[0] * out[0] + flip[1] * out[1] + flip[2] * out[2] < 0
  const A = (u: number, v: number) => at(turn ? 1 - u : u, 1 - v)
  y.of(of).sheet(cells[0], cells[1], A, (u, v) => [u * L * 1.1, v * drop * 1.3], (_, v) => mul(tone, 0.34 + 0.75 * (Math.sin((1 - v) * folds * TAU + 0.8) * 0.5 + 0.5)))
  if (!fringe) return
  const g = y.of("bkGilt")
  g.sheet(cells[0], 1, (u, v) => { const p = A(u, 0); return add(add(p, UP, (v - 1) * 0.11 + 0.02), out, 0.008) }, (u, v) => [(u * L) / 0.9, 1 - 7 / 8 + (0.02 + v * 0.96) / 8], (_, v) => mul(LEAF, 0.5 + 0.5 * v))
}
// The tail of a swag: a fall of cloth stepped along its foot.
export function jabot(y: Yard, o: P3, right: P3, w: number, h: number, side: number, { tone = CRIMSON, of = "bkVelvet" }: { tone?: P3; of?: string } = {}) {
  const out = cross(right, UP)
  const low = (u: number) => h * (0.45 + 0.55 * (side > 0 ? u : 1 - u))
  const zig = (u: number) => Math.abs(((u * 3.5) % 1) * 2 - 1)
  const at = (u: number, v: number): P3 => add(add(add(o, right, (u - 0.5) * w * (0.7 + 0.3 * (1 - v))), UP, -(1 - v) * low(u)), out, 0.03 + zig(u) * 0.1 * (0.4 + 0.6 * (1 - v)))
  y.of(of).sheet(21, 6, at, (u, v) => [u * w * 1.6, v * h], (u, v) => mul(tone, (0.4 + 0.65 * zig(u)) * (0.75 + 0.25 * v)))
  y.of("bkGilt").sheet(21, 1, (u, v) => add(add(at(u, 0), UP, (v - 1) * 0.09), out, 0.008), (u, v) => [(u * w) / 0.9, 1 - 7 / 8 + (0.02 + v * 0.96) / 8], (_, v) => mul(LEAF, 0.5 + 0.5 * v))
}

// ── Candles ──────────────────────────────────────────────────────────────────
// A flame in its own soft light. The glow's card stands taller than the light in it, so nothing of it is cut off.
let card: THREE.BufferGeometry | null = null
function lit(ctx: BuildCtx, o: P3, size: number, halo: number) {
  flame(ctx, o, size, 0)
  if (!halo) return
  if (!card) {
    card = new PlaneGeometry(1, 1.5)
    card.translate(0, 0.25, 0)
    const uv = card.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 1.5)
  }
  for (let i = 0; i < 3; i++) ctx.b.add(card, ctx.mat("wyrmHalo"), M4(o[0], o[1] + size * 0.5 - halo * 0.17, o[2], (i * Math.PI) / 3, halo * 0.85, halo, 1), { uv: "keep", skipSight: true })
}
// A taper on `o`, with its drip pan. Plain enough that a room may hold two hundred.
export function taper(y: Yard, ctx: BuildCtx, o: P3, r: Rand, { high = 0.17, thick = 0.013, pan = 0.042, halo = 0.3, size = 0.055 }: { high?: number; thick?: number; pan?: number; halo?: number; size?: number } = {}) {
  const tall = high * r(0.6, 1.1)
  if (pan) turned(y.of("bkGilt"), o, [[pan * 0.3, -0.012], [pan * 0.9, 0.002], [pan, 0.012], [pan * 0.5, 0.004], [thick * 1.5, 0.006], [thick * 1.6, 0.03], [thick, 0.032]], LEAF, { sides: 10 })
  turned(y.of("wyrmWax"), o, [[thick * 1.05, 0.02], [thick, tall * 0.7], [thick * 1.18, tall * 0.94], [thick * 0.5, tall]], (f) => lerp3([0.75, 0.6, 0.4], [1.7, 1.3, 0.8], f * f), { sides: 7 })
  lit(ctx, add(o, UP, tall + 0.004), size, halo)
}
// Arms of candles off a wall or a column. `d` is the way out.
export function sconce(y: Yard, ctx: BuildCtx, o: P3, d: P3, r: Rand, { arms = 3, size = 1, plate: shown = true, halo = 0.34 }: { arms?: number; size?: number; plate?: boolean; halo?: number } = {}) {
  const right = cross(UP, d)
  const g = y.of("bkGilt")
  if (shown) medal(y, "sun", add(o, d, 0.03), right, UP, 0.25 * size)
  if (shown) turned(g, add(o, d, 0.005), [[0.27 * size, 0], [0.28 * size, 0.02], [0.25 * size, 0.035], [0.235 * size, 0.022]], LEAF, { sides: 20, axis: d })
  for (let i = 0; i < arms; i++) {
    const a = arms === 1 ? 0 : ((i / (arms - 1)) * 2 - 1) * 0.95
    const way = unit(add(mul(d, Math.cos(a)), right, Math.sin(a)))
    const reach = 0.36 * size
    const lift = (Math.abs(a) < 0.1 ? 0.16 : 0.06) * size
    const p = (q: number, h: number) => add(add(o, way, q * size), UP, h * size)
    tube(g, curve([add(o, UP, -0.1 * size), p(0.14, -0.19), p(0.3, -0.12), add(add(o, way, reach), UP, lift)], 10), (f) => 0.016 * size * (1.25 - f * 0.5), LEAF, { sides: 6, caps: false })
    acanthus(g, p(0.12, -0.18), way, 0.16 * size, 0.09 * size, 0.09 * size, LEAF, [4, 5])
    taper(y, ctx, add(add(o, way, reach), UP, lift), r, { halo })
  }
}

// ── Windows ──────────────────────────────────────────────────────────────────
// An arched window set in a wall, `h` to its crown: a stone reveal, gilt bars and moonlit panes behind them.
export function archWindow(y: Yard, o: P3, right: P3, w: number, h: number, { deep = 0.3, bars = [2, 5] as P2, pane = "bkMoon", trim = PICTURE, fine = true, sill = true, open = false, view = [0, 0.46] }: { deep?: number; bars?: P2; pane?: string; trim?: Profile | null; fine?: boolean; sill?: boolean; open?: boolean; view?: P2 } = {}) {
  const out = cross(right, UP)
  const R = w / 2
  const back = add(o, out, -deep)
  const s = y.of(pane)
  // `view` is how much of the night sky it looks out on, from left to right. The moon is at 0.62.
  arched(s, back, right, UP, w, h, (u, v) => [lerp(view[0], view[1], u), v], (_, v) => mul([1, 1, 1], 0.72 + 0.4 * v), 12)
  const wall = y.of("bkCarved")
  const spring = h - R
  const line: P3[] = [add(o, right, R), ...arc(add(o, UP, spring), right, UP, out, R, { n: fine ? 16 : 9 }).map((f) => f.o), add(o, right, -R)]
  // The reveal.
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]]
    const [c, d] = [add(b, out, -deep), add(a, out, -deep)]
    wall.quad(a, b, c, d, [0, 0.93], [0.1, 0.93], [0.1, 0.95], [0, 0.95], mul(CREAM, 0.75), mul(CREAM, 0.75), mul(CREAM, 0.45), mul(CREAM, 0.45))
  }
  const g = y.of("bkGilt")
  const front = add(back, out, 0.03)
  const top = (x: number) => spring + Math.sqrt(Math.max(0, R * R - x * x))
  const bar = (a: P3, b: P3, k: number) => tube(g, [a, b], [k, k * 0.8], mul(LEAF, 0.6), { sides: 4, caps: false, across: Math.abs(unit(sub(b, a))[1]) > 0.7 ? right : UP })
  // `open` stands clear to the springing, with a fanlight over it.
  if (!open) for (let i = 1; i < bars[0]; i++) { const x = (i / bars[0] - 0.5) * w; bar(add(front, right, x), add(add(front, right, x), UP, top(x)), 0.028) }
  if (fine && !open) for (let i = 0; i < bars[0]; i++) { const x = ((i + 0.5) / bars[0] - 0.5) * w; bar(add(front, right, x), add(add(front, right, x), UP, top(x)), 0.013) }
  for (let j = open ? bars[1] : 1; j <= bars[1]; j++) { const v = (j / bars[1]) * spring; bar(add(add(front, right, -R), UP, v), add(add(front, right, R), UP, v), j === bars[1] ? 0.03 : 0.015) }
  if (fine) for (const a of [0.25, 0.5, 0.75]) { const c = add(front, UP, spring); bar(c, add(add(c, right, Math.cos(a * Math.PI) * R), UP, Math.sin(a * Math.PI) * R), 0.014) }
  if (trim) {
    run(y, straight(add(o, right, R), add(add(o, right, R), UP, spring), out, right), trim)
    run(y, straight(add(o, right, -R), add(add(o, right, -R), UP, spring), out, mul(right, -1)), trim)
    run(y, arc(add(o, UP, spring), right, UP, out, R, { n: fine ? 18 : 10 }), trim, { smooth: true })
  }
  if (sill) run(y, straight(add(add(o, right, -R - 0.2), UP, -0.12), add(add(o, right, R + 0.2), UP, -0.12), out), { from: [0, 0], strips: [[0.06, 0.02, "plain", LEAF], [0.09, 0.05, "leaf"], [0.13, 0.07, "plain", LEAF], [0.13, 0.12, "plain", LEAF], [-deep, 0.12, "plain", LEAF]] })
}

// ── Crystal ──────────────────────────────────────────────────────────────────
export const drop = (s: Soup, o: P3, w: number, h: number, a: number) => {
  // A cut drop: eight facets.
  const mid = Array.from({ length: 4 }, (_, i): P3 => [o[0] + Math.cos(a + (i * Math.PI) / 2) * w, o[1] - h * 0.62, o[2] + Math.sin(a + (i * Math.PI) / 2) * w])
  const foot = add(o, UP, -h)
  for (let i = 0; i < 4; i++) {
    const [p, q] = [mid[i], mid[(i + 1) % 4]]
    s.tri(o, q, p, [0, 0], [0, 0], [0, 0], [1, 1, 1])
    s.tri(foot, p, q, [0, 0], [0, 0], [0, 0], [1, 1, 1])
  }
}
export function chandelier(y: Yard, ctx: BuildCtx, o: P3, hang: number, R: number, r: Rand, { count = 16, inner = 8, chains = true }: { count?: number; inner?: number; chains?: boolean } = {}) {
  const g = y.of("bkGilt")
  const c = y.of("bkCrystal")
  const [x, h, zed] = o
  // The chain in its silk sleeve, the crown, and the stem.
  tube(y.of("bkVelvet"), Array.from({ length: 15 }, (_, i): P3 => [x, h + 1.9 + (hang - 1.9) * (i / 14), zed]), (f) => 0.045 + 0.012 * Math.sin(f * 60), CRIMSON, { sides: 8, caps: false })
  turned(g, [x, h - 0.62, zed], [[0, 0], [0.05, 0.03], [0.09, 0.1], [0.04, 0.17], [0.13, 0.26], [0.2, 0.38], [0.17, 0.5], [0.07, 0.58], [0.06, 0.7], [0.11, 0.78], [0.22, 0.88], [0.24, 0.98], [0.1, 1.08], [0.055, 1.2], [0.05, 1.5], [0.1, 1.58], [0.17, 1.72], [0.1, 1.86], [0.04, 1.98], [0.04, 2.5], [0.1, 2.53], [0.05, 2.58]], (f, a) => mul(LEAF, 0.6 + 0.4 * Math.abs(Math.sin(a * TAU * 4 + f * 4))), { sides: 18, lobes: 9, depth: 0.12 })
  const ring = (q: number, up: number, n: number) => run(y, Array.from({ length: n + 1 }, (_, i) => { const a = (-i / n) * TAU; const d: P3 = [Math.cos(a), 0, Math.sin(a)]; return { o: add([x, h + up, zed], d, q), out: d, up: UP } }), { from: [-0.03, 0], strips: [[0.02, 0], [0.035, 0.03, "bead"], [0.03, 0.11, "vine"], [0.04, 0.14, "bead"], [-0.03, 0.14], [-0.03, 0]] }, { smooth: true })
  ring(R * 0.62, 0.12, 36)
  ring(R * 0.3, 1.02, 22)
  const string = (a: P3, b: P3, sag: number, n: number, w: number) => { for (let i = 0; i <= n; i++) { const f = i / n; const p = add(lerp3(a, b, f), UP, -sag * 4 * f * (1 - f)); drop(c, add(p, UP, w), w, w * 2, f * 7 + a[0]) } }
  const tier = (n: number, reach: number, up: number, from: number, dip: number) => {
    const tips: P3[] = []
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 * (from < 0.2 ? 1 : 0)) / n) * TAU
      const d: P3 = [Math.cos(a), 0, Math.sin(a)]
      const p = (q: number, k: number): P3 => add([x, h + up + k, zed], d, q)
      const tip = p(reach, i % 2 && n > 10 ? 0.2 : 0.04)
      tube(g, curve([p(from, 0.02), p(lerp(from, reach, 0.35), -dip), p(lerp(from, reach, 0.75), -dip * 0.9), tip], 9), (f) => 0.02 - 0.007 * f, LEAF, { sides: 5, caps: false })
      acanthus(g, p(lerp(from, reach, 0.5), -dip * 1.02), d, 0.15, 0.09, 0.12, LEAF, [4, 4])
      taper(y, ctx, tip, r, { high: 0.16, halo: 0.42, size: 0.07, pan: 0.055 })
      for (let k = 0; k < 4; k++) { const b = a + (k / 4) * TAU; drop(c, add(tip, [Math.cos(b), 0, Math.sin(b)], 0.05), 0.011, 0.085, b) }
      drop(c, add(tip, UP, -0.05), 0.022, 0.16, a)
      tips.push(tip)
    }
    return tips
  }
  const low = tier(count, R, 0.12, R * 0.6, 0.22)
  const high = tier(inner, R * 0.56, 1.02, R * 0.28, 0.16)
  if (!chains) return
  low.forEach((p, i) => string(add(p, UP, -0.02), add(low[(i + 1) % count], UP, -0.02), 0.17, 9, 0.012))
  high.forEach((p, i) => string(add(p, UP, -0.02), add(high[(i + 1) % inner], UP, -0.02), 0.15, 8, 0.012))
  // A tent of strings from the crown to each ring, and a basket under the lower.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU
    const d: P3 = [Math.cos(a), 0, Math.sin(a)]
    string(add([x, h + 1.86, zed], d, 0.13), add([x, h + 1.16, zed], d, R * 0.3), 0.1, 9, 0.013)
    string(add([x, h + 1.0, zed], d, R * 0.3), add([x, h + 0.26, zed], d, R * 0.62), 0.12, 11, 0.013)
    string(add([x, h + 0.1, zed], d, R * 0.6), add([x, h - 0.5, zed], d, 0.12), 0.1, 14, 0.014)
  }
  drop(c, [x, h - 0.62, zed], 0.07, 0.26, 0.4)
}

// ── Small gilt ───────────────────────────────────────────────────────────────
export function goblet(y: Yard, o: P3, k: number, wine = true, glass = false) {
  turned(y.of(glass ? "bkCrystal" : "bkGilt"), o, [[0.034 * k, 0], [0.032 * k, 0.005 * k], [0.007 * k, 0.012 * k], [0.006 * k, 0.045 * k], [0.013 * k, 0.055 * k], [0.007 * k, 0.065 * k], [0.026 * k, 0.082 * k], [0.036 * k, 0.11 * k], [0.034 * k, 0.15 * k], [0.03 * k, 0.15 * k], [0.03 * k, 0.12 * k]], LEAF, { sides: 11 })
  if (wine) turned(y.of("bkWine"), add(o, UP, 0.128 * k), [[0.031 * k, 0], [0, 0.001]], [1, 1, 1], { sides: 11 })
}
export function urn(y: Yard, o: P3, R: number, H: number, tone: P3 = LEAF, of = "bkGilt") {
  turned(y.of(of), o, [[R * 0.62, 0], [R * 0.62, H * 0.05], [R * 0.3, H * 0.09], [R * 0.2, H * 0.2], [R * 0.3, H * 0.24], [R * 0.72, H * 0.38], [R, H * 0.62], [R * 0.96, H * 0.76], [R * 0.62, H * 0.86], [R * 0.66, H * 0.92], [R * 0.95, H], [R * 0.84, H], [R * 0.5, H * 0.9]], (f, a) => mul(tone, (0.55 + 0.45 * f) * (f > 0.35 && f < 0.6 ? 0.7 + 0.3 * Math.abs(Math.sin(a * TAU * 7)) : 1)), { sides: 24, lobes: 0 })
}
export function posy(y: Yard, o: P3, R: number, r: Rand, count = 40, reds: P3[] = [[0.5, 0.02, 0.03], [0.75, 0.6, 0.45], [0.32, 0.01, 0.04], [0.8, 0.32, 0.12]]) {
  const s = y.of("bkBloom")
  for (let i = 0; i < count; i++) {
    const [a, b] = [r(0, TAU), Math.acos(r(-0.15, 1))]
    const d: P3 = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]
    const p = add(o, d, R * r(0.82, 1.08))
    const q = R * r(0.16, 0.26)
    if (i % 3 === 2) { const side = unit(cross(d, [0.3, 1, 0.2])); const green = mul([0.05, 0.11, 0.035], r(0.7, 1.5)); s.tri(add(p, side, -q * 0.5), add(p, side, q * 0.5), add(add(p, d, q * 1.4), UP, -q * 0.4), [0, 0], [0.02, 0], [0, 0.03], green); continue }
    const tone = r.pick(reds)
    // Three rings of petals, dark at the heart.
    turned(s, add(p, d, -q * 0.3), [[q * 0.3, 0], [q, q * 0.4], [q * 0.92, q * 0.62], [q * 0.6, q * 0.42], [q * 0.55, q * 0.74], [q * 0.25, q * 0.5], [0, q * 0.62]], (f) => mul(tone, f < 0.4 ? 0.75 : f > 0.8 ? 0.35 : 1.1), { sides: 8, axis: d, lobes: 5, depth: 0.2 })
  }
}
// The dark under and beside what stands on a floor.
export const pooled = (spots: number[][]) => (x: number, zed: number) => {
  let k = 1
  for (const [a, b, q, deep] of spots) { const d = Math.hypot(x - a, zed - b) / q; if (d < 1.6) k *= 1 - deep * (1 - clamp01((d - 0.55) / 1.05)) ** 1.5 }
  return k
}
export { M4, tinted }
export type Mat = THREE.Material
