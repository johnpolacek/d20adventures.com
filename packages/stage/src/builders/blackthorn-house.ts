import { PlaneGeometry } from "three"
import type * as THREE from "three"
import { z } from "zod"
import { M4, TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import {
  acanthus, arc, around, arched, archWindow, balustrade, type Canvas, CANVAS, carving, drop, FILLET, type Frame, inlay, LEAF, medal, PICTURE, pilaster, plate, pooled, type Profile, run, sconce, sheeted, slab, spandrel, straight, taper, urn, within,
} from "./blackthorn-kit"
import { BLACKTHORN } from "./blackthorn"
import { add, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP } from "./fair"
import { type BuildCtx, defineBuilder, num, vec3 } from "./types"
import { held, hold } from "./wild"
import { cross, curve, len, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// The rooms of House Blackthorn behind the ball, as Opus 5.6 builds them: a stair hall of cold marble, a corridor of old
// painted panelling and the carved doors at its end. Everything solid keeps the set's own footprint through `as`. Dressed
// by asset-library/alternatives/blackthorn-house.ts. What is shared with the ballroom is in blackthorn-kit.ts.

// ── Tones ────────────────────────────────────────────────────────────────────
export const PALE: P3 = [0.6, 0.68, 0.68]
export const SLATE: P3 = [0.24, 0.35, 0.36]
export const DEEP: P3 = [0.24, 0.42, 0.45]
export const BRONZE: P3 = [0.36, 0.39, 0.32]
export const NAVY: P3 = [0.0065, 0.0078, 0.0155]
export const OAK: P3 = [0.13, 0.068, 0.045]
const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const DOWN: P3 = [0, -1, 0]
const both = [-1, 1] as const
// The stage adds a deep orange light round every open flame. `fires` are where a part has them, from its own middle: what
// stands near is made that much less red, so that gilt stays gold and stone stays stone.
class Tempered extends Yard {
  private used = new Set<Soup>()
  constructor(ctx: BuildCtx, private fires: number[][]) { super(ctx) }
  of(name: string) { const s = super.of(name); this.used.add(s); return s }
  pour() {
    if (this.fires.length) for (const s of this.used) for (let i = 0; i < s.p.length; i += 3) {
      let k = 0
      for (const [x, h, zed] of this.fires) k += Math.max(0, 1 - ((s.p[i] - x) ** 2 + (s.p[i + 2] - zed) ** 2) / 11.6 - ((s.p[i + 1] - h) / 2.6) ** 2) ** 2
      k = Math.min(1, k * 1.2)
      s.c[i] *= 1 - 0.5 * k
      s.c[i + 1] *= 1 + 0.08 * k
      s.c[i + 2] *= 1 + 0.6 * k
    }
    super.pour()
  }
}
const FIRES = z.array(z.tuple([num(-60, 60), num(-10, 20), num(-60, 60)])).max(8).default([])
export const yard = (ctx: BuildCtx, make: (y: Yard, r: Rand) => void, fires: number[][] = []) => { const y = new Tempered(ctx, fires); make(y, ctx.rand); y.pour() }
// Beside a candle: brighter, and the warmer for being near it. `lamps` are along the wall and up it.
export const warmed = (tone: P3, a: number, h: number, lamps: P2[], reach = 0.85, gain = 1): P3 => {
  let k = 0
  for (const [x, y] of lamps) k += Math.exp(-(((a - x) / reach) ** 2) - ((h - y) / (reach * (h > y ? 1.45 : 0.9))) ** 2)
  k = Math.min(1.2, k) * gain
  return [tone[0] * (1 + 2 * k), tone[1] * (1 + 1.5 * k), tone[2] * (1 + 0.85 * k)]
}

// ── Joinery and stone ────────────────────────────────────────────────────────
// A moulding round any outline, mitred at each corner. Points run anticlockwise, seen from the front.
export function ringed(y: Yard, pts: P3[], out: P3, p: Profile, opt: Parameters<typeof run>[3] = {}, open = false) {
  const n = pts.length
  const away = (a: P3, b: P3) => unit(cross(sub(b, a), out))
  const frames: Frame[] = []
  for (let k = 0; k < (open ? n : n + 1); k++) {
    const [a, b, c] = [pts[(k - 1 + n) % n], pts[k % n], pts[(k + 1) % n]]
    const m = open && k === 0 ? away(b, c) : away(a, b)
    const q = open && k === n - 1 ? m : away(b, c)
    const dot = m[0] * q[0] + m[1] * q[1] + m[2] * q[2]
    frames.push({ o: b, out, up: mul(add(m, q), 1 / Math.max(0.5, 1 + dot)) })
  }
  run(y, frames, p, opt)
}
// The outline of a panel with a shaped head: shoulders cut in, and a swept crest between them.
export function crested(o: P3, right: P3, w: number, h: number, { cut = 0.11, crest = 0.24, foot = 0 }: { cut?: number; crest?: number; foot?: number } = {}): P3[] {
  const at = (x: number, v: number): P3 => add(add(o, right, x), UP, v)
  const [q, s] = [w / 2, h - crest]
  const head: P3[] = []
  const inner = q - cut
  for (let k = 0; k <= 14; k++) { const f = k / 14; const x = lerp(inner, -inner, f); const t = Math.abs(x) / inner; head.push(at(x, s + 0.05 + (crest - 0.05) * (1 - step(0.12, 1, t)))) }
  const low: P3[] = foot ? [at(-q, foot), at(-q + foot, foot), at(-q + foot, 0), at(q - foot, 0), at(q - foot, foot), at(q, foot)] : [at(-q, 0), at(q, 0)]
  return [...low, at(q, s), at(inner, s), ...head, at(-inner, s), at(-q, s)]
}
export const REEDED: Profile = { from: [0, 0], strips: [[0.018, 0.002], [0.026, 0.02], [0.014, 0.03], [0.022, 0.045, "bead"], [0.03, 0.058], [0, 0.066]] }
export const CASING: Profile = { from: [0, 0], strips: [[0.05, 0.004, "plain", PALE], [0.05, 0.035, "plain", PALE], [0.066, 0.045], [0.075, 0.075, "bead"], [0.06, 0.085, "plain", PALE], [0.07, 0.15, "vine", mul(PALE, 0.9)], [0.085, 0.165, "plain", mul(PALE, 1.1)], [0.09, 0.19, "plain", PALE], [0.1, 0.205], [0.1, 0.245, "leaf"], [0, 0.26]] }
// The case round a door or an opening, in one mitred piece. `half` is how far each side stands from the middle.
export const cased = (y: Yard, o: P3, right: P3, half: number, h: number, p: Profile, opt: Parameters<typeof run>[3] = {}) => {
  const at = (x: number, v: number) => add(add(o, right, x), UP, v)
  ringed(y, [at(half, 0), at(half, h), at(-half, h), at(-half, 0)], cross(right, UP), p, opt, true)
}
// A pilaster with seven round flutes cut in old paint. What gilding is left clings to the ridges between them.
export function fluted(y: Yard, o: P3, right: P3, w: number, h: number, { foot = 0.55, cap = w * 0.95, deep = 0.1, tone = BRONZE, base = SLATE, n = 7, lamps = [] as P2[], along = 0, of = "bkPlaster", worn = 0.5, gilt = 1, block = "bkPatina" } = {}) {
  const out = cross(right, UP)
  pilaster(y, o, right, w, h, { deep, foot, cap, strip: false, tone: base, of: block })
  if (foot > 0.8) {
    run(y, around(add(add(o, UP, foot * 0.52), out, deep + 0.052), right, UP, w * 0.82, foot * 0.62), REEDED, { tint: mul(BRONZE, 1.6) })
    for (const [up, p] of [[0, { from: [0.03, 0], strips: [[0.03, 0.12, "plain", mul(PALE, 0.4)], [0, 0.15, "bead"]] }], [foot - 0.1, { from: [0, 0], strips: [[0.02, 0.02, "bead"], [0.05, 0.05, "plain", base], [0.05, 0.1, "plain", base], [-0.05, 0.105, "plain", base]] }]] as [number, Profile][]) run(y, straight(add(add(add(o, UP, up), out, deep + 0.05), right, -w * 0.6), add(add(add(o, UP, up), out, deep + 0.05), right, w * 0.6), out), p)
  }
  const s = y.of(of)
  const g = y.of("bkGilt")
  const [a, b, W] = [foot + 0.13, h - cap - 0.02, w * 0.94]
  const R = (W / n) * 0.3
  const mid = Math.max(2, Math.round((b - a) / 0.3))
  const ups = [0, 0.2, 0.5, 0.8, 1.05].map((k) => a + 0.02 + k * R)
  const rows = [a, ...ups, ...Array.from({ length: mid - 1 }, (_, k) => lerp(a, b, (k + 1) / mid)), ...ups.map((v) => a + b - v).reverse(), b]
  // How deep the groove is here, each one ending in a round hollow.
  const cut = (u: number, up: number) => { const q = ((((u * n) % 1) + 1) % 1 - 0.5) / 0.3; const e = Math.max(0, 1.05 - (Math.min(up - a, b - up) - 0.02) / R); return Math.sqrt(Math.max(0, 1 - q * q - e * e)) }
  const up = (v: number) => rows[Math.round(v * (rows.length - 1))]
  const seed = along * 0.37 + o[0]
  s.sheet(n * 10, rows.length - 1, (u, v) => add(add(add(o, right, (u - 0.5) * W), UP, up(v)), out, deep + 0.03 - cut(u, up(v)) * R * 1.5), (u, v) => [seed + u * W, seed + up(v)], (u, v) => {
    const k = cut(u, up(v))
    return warmed(mul(tone, (1.3 - 1.2 * k ** 0.6) * (0.32 + 1.05 * lumps(seed * 5 + u * 9, up(v) * 0.6, 4)) * (0.7 + 0.3 * step(a, a + 0.8, up(v)))), along, up(v), lamps)
  })
  // Rubbed away to a point wherever it stops.
  const left = (k: number, v: number) => step(worn, worn + 0.22, lumps(k * 1.7 + seed * 9, v * 1.3, 6))
  for (let k = 0; k <= n; k++) for (let v = a + 0.02; v < b - 0.08; v += 0.06) {
    const [w0, w1] = [left(k, v), left(k, v + 0.06)]
    if (w0 + w1 < 0.05) continue
    const p = (i: number, q: number, wide: number) => add(add(add(o, right, (Math.max(0.012, Math.min(0.988, k / n)) - 0.5) * W + i * 0.0036 * gilt * wide), UP, q), out, deep + 0.032)
    const c = warmed(mul(BRONZE, 1.3 * gilt), along, v, lamps, 0.85, 0.6)
    g.quad(p(-1, v, w0), p(1, v, w0), p(1, v + 0.06, w1), p(-1, v + 0.06, w1), [v, 0.92], [v, 0.94], [v + 0.1, 0.94], [v + 0.1, 0.92], c)
  }
  // Two rows of leaves round the head of it, the higher behind the lower.
  for (const [count, foot2, tall, k] of [[4, 0.3, 0.6, 0.8], [5, 0, 0.5, 1.05]] as const) for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * w * 1.06
    foil(g, add(add(add(o, right, x), UP, h - cap + cap * foot2 + 0.03), out, deep + (k > 1 ? 0.03 : 0.008)), out, unit(add(UP, right, (x / w) * 0.35)), cap * tall, (w / count) * 1.25, warmed(mul(LEAF, 0.62 * k), along, h, lamps), (x / w) * 0.2, [6, 10])
  }
}
// A cut leaf laid on a wall, growing along `way`: scalloped edges, a raised rib and a tip that rolls forward. `bend` sweeps
// it to one side.
export function foil(s: Soup, o: P3, out: P3, way: P3, long: number, wide: number, tone: P3 = LEAF, bend = 0, [nu, nv]: P2 = [8, 14]) {
  const side = unit(cross(way, out))
  s.sheet(nu, nv, (u, v) => {
    const q = (u - 0.5) * 2
    const half = (wide / 2) * Math.sin(Math.min(1, 0.14 + v * 0.98) * Math.PI) ** 0.7 * (0.62 + 0.38 * Math.abs(Math.cos(v * Math.PI * 4.5)) ** 0.6)
    const lift = 0.01 + wide * (0.16 * (1 - q * q) * Math.sin(Math.min(1, v + 0.12) * Math.PI) + 0.045 * Math.cos((v * 9 - Math.abs(q) * 2.2) * Math.PI)) + long * 0.14 * step(0.68, 1, v)
    return add(add(add(o, way, long * (v - 0.07 * step(0.8, 1, v)) + Math.abs(q) * half * 0.35), side, q * half + bend * long * v * v), out, lift)
  }, (u, v) => [(v * long) / 0.6 + o[1] + o[2], 1 - 0.0625 + (u - 0.5) * Math.min(0.1, wide * 0.5)], (u, v) => { const q = Math.abs(u - 0.5) * 2; return mul(tone, (0.5 + 0.55 * v) * (0.6 + 0.4 * Math.cos((v * 9 - q * 2.2) * Math.PI)) * (q < 0.12 ? 1.35 : 1)) })
}
// A stem that winds into a scroll, a leaf at each turn. `lean` is where it sets out, from `up` toward `right`.
export function scroll(y: Yard, o: P3, right: P3, up: P3, size: number, lean: number, wind: number, tone: P3 = LEAF, w = 0.011) {
  const out = cross(right, up)
  const g = y.of("bkGilt")
  const pts: P3[] = [add(o, out, 0.012)]
  const n = 26
  const head = (f: number) => lean + wind * f ** 1.7 * 5
  for (let k = 0; k < n; k++) { const f = k / n; const a = head(f); pts.push(add(add(pts[k], right, (Math.sin(a) * size * (1.5 - f)) / n), up, (Math.cos(a) * size * (1.5 - f)) / n)) }
  tube(g, pts, (f) => w * (1.15 - 0.6 * f), tone, { sides: 6 })
  turned(g, add(pts[n], out, -0.004), [[w * 1.7, 0], [w * 1.8, w * 0.9], [w * 0.9, w * 1.9], [0, w * 2]], tone, { sides: 10, axis: out })
  for (const [k, turn, long] of [[5, 1, 0.34], [10, -1, 0.3], [14, 1, 0.24], [19, -1, 0.16]] as const) {
    const a = head(k / n) + turn * 0.75
    foil(g, pts[k], out, add(mul(right, Math.sin(a)), up, Math.cos(a)), size * long, size * long * 0.5, mul(tone, 1.05), turn * 0.2, [6, 10])
  }
}
// A spray of them: one along `way`, the rest opening to both sides and curling.
export function spray(s: Soup, o: P3, out: P3, way: P3, long: number, tone: P3 = LEAF, wings = 2) {
  const side = unit(cross(way, out))
  const turn = (a: number) => add(mul(way, Math.cos(a)), side, Math.sin(a))
  for (let k = wings; k > 0; k--) for (const i of both) foil(s, o, out, turn(i * k * 0.62), long * (1 - k * 0.12), long * 0.42, mul(tone, 1 - k * 0.08), i * 0.28)
  foil(s, add(o, out, 0.012), out, way, long * 1.08, long * 0.5, mul(tone, 1.1))
}
// A panel of cloudy marble with a round head, in a gilt frame. `o` is the middle of its foot, `h` is to its crown.
export function archPanel(y: Yard, o: P3, right: P3, w: number, h: number, { tone = DEEP, trim = PICTURE, of = "bkSmoke", shade, r, inner = 0 }: { tone?: P3; trim?: Profile | null; of?: string; shade?: (u: number, v: number) => P3; r: Rand; inner?: number }) {
  const out = cross(right, UP)
  const R = w / 2
  const [u0, v0] = [r(0, 4), r(0, 4)]
  arched(y.of(of), add(o, out, 0.012), right, UP, w, h, (u, v) => [u0 + u * w * 0.55, v0 + v * h * 0.55], (u, v) => { const k = 0.45 + 0.55 * Math.min(1, Math.min(u, 1 - u) * w * 5); return shade ? mul(shade(u, v), k) : mul(tone, k) }, 16)
  if (!trim) return
  const spring = h - R
  run(y, straight(add(o, right, R), add(add(o, right, R), UP, spring), out, right), trim)
  run(y, straight(add(o, right, -R), add(add(o, right, -R), UP, spring), out, mul(right, -1)), trim)
  run(y, arc(add(o, UP, spring), right, UP, out, R, { n: 22 }), trim, { smooth: true })
  if (!inner) return
  // A second, thinner moulding inside it.
  const q = R - inner
  const at = (x: number, v: number) => add(add(add(o, right, x), UP, v), out, 0.014)
  ringed(y, [at(-q, inner), at(q, inner), at(q, spring), ...Array.from({ length: 17 }, (_, k) => { const a = ((k + 1) / 18) * Math.PI; return at(Math.cos(a) * q, spring + Math.sin(a) * q) }), at(-q, spring)], out, FILLET, { tint: mul(BRONZE, 1.3) })
}
// The foot of a wall: a dado of framed stone between a skirting and a rail.
export function wainscot(y: Yard, a: P3, b: P3, out: P3, h: number, { of = "bkSmoke", tone = SLATE, every = 1.35, lamps = [] as P2[], rail = PALE, r }: { of?: string; tone?: P3; every?: number; lamps?: P2[]; rail?: P3; r: Rand }) {
  const right = cross(UP, out)
  const L = len(sub(b, a))
  if (L < 0.12) return
  const mid = lerp3(a, b, 0.5)
  const along = Math.abs(right[0]) > 0.5 ? 0 : 2
  const shift: P2 = [r(0, 4), r(0, 4)]
  sheeted(y.of(of), add(add(mid, UP, h / 2), out, 0.03), right, UP, L, h, (u, v) => { const p = add(mid, right, (u - 0.5) * L); return warmed(mul(tone, 0.55 + 0.5 * v), p[along], v * h, lamps) }, { cells: [Math.max(1, Math.round(L * 2)), 3], shift })
  const p = (f: number, up: number) => add(add(lerp3(a, b, f), UP, up), out, 0.03)
  run(y, straight(p(0, 0), p(1, 0), out), { from: [0.05, 0], strips: [[0.05, 0.13, "plain", mul(rail, 0.5)], [0.035, 0.15, "plain", rail], [0.02, 0.18, "bead"], [0, 0.2]] })
  run(y, straight(p(0, h - 0.13), p(1, h - 0.13), out), { from: [0, 0], strips: [[0.02, 0.01], [0.028, 0.035, "bead"], [0.05, 0.05, "plain", rail], [0.07, 0.1, "plain", rail], [0.08, 0.135, "plain", rail], [-0.03, 0.14, "plain", rail]] })
  const n = Math.max(1, Math.round(L / every))
  for (let i = 0; i < n; i++) {
    const w = L / n - 0.24
    if (w < 0.16) continue
    const c = p((i + 0.5) / n, 0.2 + (h - 0.33) / 2)
    run(y, around(c, right, UP, w, h - 0.56), REEDED)
  }
}
// A shelf of mouldings along a wall: a plain band, teeth, and a rolled lip. `a`..`b` is its underside.
export function shelf(y: Yard, a: P3, b: P3, out: P3, { h = 0.55, tone = PALE, teeth = true, vine = false, brackets = 0 }: { h?: number; tone?: P3; teeth?: boolean; vine?: boolean; brackets?: number } = {}) {
  const k = h / 0.55
  run(y, straight(a, b, out), { from: [0, 0], strips: [[0.02, 0.01], [0.03, 0.045, "bead"], [0.03, 0.2 * k, ...(vine ? ["vine", mul(tone, 0.8)] as const : ["plain", mul(tone, 0.62)] as const)], [0.055, 0.215 * k], [0.06, 0.235 * k, "plain", tone]] })
  run(y, straight(add(a, UP, 0.235 * k), add(b, UP, 0.235 * k), out), { from: [0.02, 0], strips: [[0.02, 0.075 * k, "plain", mul(tone, 0.35)], [0.17, 0.08 * k, "plain", mul(tone, 0.5)], [0.17, 0.14 * k, "plain", tone], [0.185, 0.15 * k], [0.2, 0.18 * k, "egg", tone], [0.27, 0.24 * k, "leaf", tone], [0.29, 0.26 * k], [0.29, 0.315 * k, "plain", tone], [-0.12, 0.32 * k, "plain", mul(tone, 0.8)]] })
  const L = len(sub(b, a))
  const along = unit(sub(b, a))
  if (teeth) {
    const n = Math.round(L / 0.15)
    const s = y.of("bkCarved")
    const c = mul(tone, 0.62)
    for (let i = 0; i < n; i++) {
      const o = add(add(add(a, along, ((i + 0.5) / n) * L), UP, 0.24 * k), out, 0.02)
      const [w, d, q] = [0.042, 0.1, 0.066 * k]
      const p = (x: number, v: number, f: number): P3 => add(add(add(o, along, x * w), UP, v * q), out, f * d)
      const flip = cross(along, UP)
      const e = flip[0] * out[0] + flip[2] * out[2] > 0 ? 1 : -1
      const t: [P2, P2, P2, P2] = [[0, 0.9], [0.01, 0.9], [0.01, 0.97], [0, 0.97]]
      s.quad(p(-e, 0, 1), p(e, 0, 1), p(e, 1, 1), p(-e, 1, 1), ...t, c)
      s.quad(p(e, 0, 1), p(e, 0, 0), p(e, 1, 0), p(e, 1, 1), ...t, mul(c, 0.7))
      s.quad(p(-e, 0, 0), p(-e, 0, 1), p(-e, 1, 1), p(-e, 1, 0), ...t, mul(c, 0.7))
      s.quad(p(-e, 0, 0), p(e, 0, 0), p(e, 0, 1), p(-e, 0, 1), ...t, mul(c, 0.4))
    }
  }
  if (brackets) {
    const n = Math.max(1, Math.round(L / brackets))
    for (let i = 0; i <= n; i++) {
      const o = add(add(a, along, 0.12 + ((L - 0.24) * i) / n), UP, 0.235 * k)
      const p = (q: number, v: number) => add(add(o, out, q), UP, v)
      tube(y.of("bkGilt"), curve([p(0.03, -0.42), p(0.08, -0.4), p(0.1, -0.3), p(0.07, -0.18), p(0.14, -0.07), p(0.24, -0.02)], 12), (f) => [0.075, 0.03 + 0.012 * f], mul(BRONZE, 1.1), { sides: 6, across: along })
      acanthus(y.of("bkGilt"), p(0.07, -0.34), out, 0.24, 0.17, 0.07, BRONZE, [6, 7])
    }
  }
}
// A square post with a sunk panel on each face, and an urn over it.
export function newel(y: Yard, [x, h, zed]: P3, q: number, tall: number, { tone = PALE, crown = 0.5 }: { tone?: P3; crown?: number } = {}) {
  slab(y.of("bkMarble"), [x - q, h, zed - q], [x + q, h + tall, zed + q], (p) => mul(tone, p[1] > h + 0.2 ? 0.85 : 0.5), { skip: "bt" })
  for (const d of [X, mul(X, -1), Z, mul(Z, -1)]) {
    const e = cross(UP, d)
    const o = add([x, h, zed], d, q)
    run(y, around(add(o, UP, tall * 0.54), e, UP, q * 1.35, tall * 0.62), REEDED, { tint: mul(BRONZE, 1.2) })
    carving(y, "strip", add(add(o, UP, tall * 0.54), d, 0.006), e, UP, q * 1.1, tall * 0.56, mul(BRONZE, 0.8))
    const ledge = (up: number, p: Profile) => run(y, straight(add(add(o, UP, up), e, -q), add(add(o, UP, up), e, q), d).map((f, i) => ({ ...f, o: f.o, out: add(d, e, i ? 1 : -1) })), p)
    ledge(0, { from: [0.045, 0], strips: [[0.045, 0.12, "plain", mul(tone, 0.6)], [0.03, 0.15, "plain", tone], [0, 0.17, "bead", tone]] })
    ledge(tall - 0.03, { from: [0, 0], strips: [[0.018, 0.01], [0.022, 0.03, "bead"], [0.05, 0.05, "plain", tone], [0.062, 0.095, "egg", tone], [0.07, 0.12, "plain", tone], [-q, 0.14, "plain", tone]] })
  }
  if (!crown) return
  turned(y.of("bkGilt"), [x, h + tall + 0.1, zed], [[q * 0.62, 0], [q * 0.62, 0.03], [q * 0.4, 0.05]], BRONZE, { sides: 16 })
  urn(y, [x, h + tall + 0.13, zed], q * 0.86, crown, mul(BRONZE, 1.25))
  const lid = h + tall + 0.13 + crown
  turned(y.of("bkGilt"), [x, lid - 0.02, zed], [[q * 0.86, 0], [q * 0.6, 0.05], [q * 0.3, 0.075], [q * 0.12, 0.1], [q * 0.2, 0.13], [q * 0.16, 0.17], [0, 0.2]], mul(BRONZE, 1.25), { sides: 18, lobes: 9, depth: 0.1 })
}
// The light a candle throws on the wall behind it.
let disc: THREE.BufferGeometry | null = null
export function glowOn(ctx: BuildCtx, o: P3, out: P3, w: number, name = "bhGlow", off = 0) {
  if (!disc) disc = new PlaneGeometry(1, 1)
  ctx.b.add(disc, ctx.mat(name), M4(o[0] + out[0] * (0.05 + off), o[1], o[2] + out[2] * (0.05 + off), Math.atan2(out[0], out[2]), w, w * 1.15, 1), { uv: "keep", skipSight: true })
}
// Arms of candles hung with cut glass, before a carved plate.
export function lustre(y: Yard, ctx: BuildCtx, o: P3, out: P3, r: Rand, { arms = 5, size = 1, glow = 1.7, halo = 0.34, tone = LEAF, rich = false }: { arms?: number; size?: number; glow?: number; halo?: number; tone?: P3; rich?: boolean } = {}) {
  const right = cross(UP, out)
  const [g, c, k] = [y.of("bkGilt"), y.of("bkCrystal"), size]
  const at = (x: number, v: number, f: number) => add(add(add(o, right, x * k), UP, v * k), out, f * k)
  // The plate: a boss in a spray of leaves, with scrolls out of its foot.
  turned(g, at(0, 0.02, 0), [[0.125, 0], [0.13, 0.014], [0.105, 0.03], [0.1, 0.024], [0.07, 0.034], [0.06, 0.05], [0, 0.062]].map(([a, b]): P2 => [a * k, b * k]), tone, { sides: 28, axis: out, lobes: 14, depth: 0.07 })
  // A rich one stands before a whole spray of gilt leaves, and is strung twice over.
  spray(g, at(0, 0.09, 0.01), out, UP, (rich ? 0.3 : 0.17) * k, mul(tone, rich ? 0.9 : 0.7), rich ? 2 : 1)
  spray(g, at(0, -0.06, 0.01), out, DOWN, (rich ? 0.24 : 0.14) * k, mul(tone, rich ? 0.9 : 0.7), 1)
  for (const i of both) scroll(y, at(i * 0.05, -0.06, 0.012), mul(right, 1), DOWN, 0.2 * k, i * 0.9, i * -0.9, tone, 0.009 * k)
  // The stem before it.
  turned(g, at(0, -0.3, 0.13), ([[0, 0], [0.018, 0.01], [0.034, 0.035], [0.016, 0.06], [0.05, 0.1], [0.062, 0.14], [0.04, 0.19], [0.02, 0.22], [0.02, 0.32], [0.034, 0.35], [0.028, 0.38], [0.014, 0.42], [0.012, 0.56], [0.03, 0.6], [0.036, 0.64], [0.02, 0.67], [0.012, 0.7], [0, 0.74]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), tone, { sides: 14, lobes: 7, depth: 0.1 })
  tube(g, [at(0, -0.05, 0.03), at(0, -0.09, 0.09), at(0, -0.1, 0.13)], 0.016 * k, tone, { sides: 7 })
  const hub = at(0, -0.1, 0.13)
  const crown = at(0, 0.38, 0.13)
  const string = (a: P3, b: P3, sag: number, w: number) => { const n = Math.max(4, Math.round((len(sub(b, a)) + sag) / (w * 2.3))); for (let i = 0; i <= n; i++) { const f = i / n; drop(c, add(add(lerp3(a, b, f), UP, -sag * 4 * f * (1 - f)), UP, w), w, w * 2.1, f * 7 + a[0]) } }
  const tips: P3[] = []
  for (let i = 0; i < arms; i++) {
    const a = arms === 1 ? 0 : ((i / (arms - 1)) * 2 - 1) * 1.25
    const way = unit(add(mul(out, Math.cos(a) * 0.8), right, Math.sin(a) * 1.1))
    const lift = (i % 2 ? 0.16 : 0.03) + (Math.abs(a) < 0.1 ? 0.06 : 0)
    const p = (q: number, v: number) => add(add(hub, way, q * k), UP, v * k)
    tube(g, curve([hub, p(0.06, -0.07), p(0.17, -0.1), p(0.27, -0.02), p(0.29, 0.1 + lift)], 16), (f) => 0.013 * k * (1.2 - f * 0.45), tone, { sides: 7, caps: false })
    // A curl under each arm.
    tube(g, curve([p(0.12, -0.095), p(0.17, -0.02), p(0.12, 0.03), p(0.09, -0.01), p(0.115, -0.025)], 12), (f) => 0.008 * k * (1.1 - f * 0.5), tone, { sides: 5 })
    foil(g, p(0.05, -0.075), unit(add(mul(UP, -1), way, 0.4)), way, 0.15 * k, 0.07 * k, tone, 0, [6, 9])
    const tip = p(0.29, 0.1 + lift)
    tips.push(tip)
    taper(y, ctx, tip, r, { halo, high: 0.16 * k, thick: 0.012, pan: 0.04 * k })
    for (let q = 0; q < 8; q++) { const b = (q / 8) * TAU; drop(c, add(add(tip, [Math.cos(b), 0, Math.sin(b)], 0.036 * k), UP, 0.004), 0.0065 * k, 0.055 * k, b) }
    drop(c, add(tip, UP, -0.02), 0.012 * k, 0.11 * k, a)
    string(crown, add(tip, UP, 0.0), 0.05 * k, 0.0082 * k)
    string(add(tip, UP, -0.01), at(0, -0.24, 0.13), 0.07 * k, 0.0082 * k)
  }
  for (let i = 0; i + 1 < tips.length; i++) {
    const [a, b] = [add(tips[i], UP, -0.01), add(tips[i + 1], UP, -0.01)]
    string(a, b, 0.05 * k, 0.0088 * k)
    string(a, b, 0.1 * k, 0.0082 * k)
    if (rich) {
      string(a, b, 0.16 * k, 0.0088 * k)
      for (const f of [0.18, 0.34, 0.66, 0.82]) drop(c, add(lerp3(a, b, f), UP, (-0.05 - 0.44 * f * (1 - f)) * k), 0.0095 * k, 0.075 * k, i + f)
    }
    drop(c, add(lerp3(a, b, 0.5), UP, -0.06 * k), 0.011 * k, 0.085 * k, i)
    drop(c, add(lerp3(a, b, 0.5), UP, -0.11 * k), 0.013 * k, 0.1 * k, i)
  }
  for (let i = 0; i < 9; i++) { const a = lerp(-1.4, 1.4, i / 8); const w = unit(add(mul(out, Math.cos(a)), right, Math.sin(a))); drop(c, add(add(hub, w, 0.055 * k), UP, -0.1 * k), 0.009 * k, 0.08 * k, a); drop(c, add(crown, w, 0.034 * k), 0.007 * k, 0.05 * k, a) }
  drop(c, at(0, -0.3, 0.13), 0.022 * k, 0.12 * k, 0.3)
  if (glow) glowOn(ctx, add(o, UP, 0.2 * size), out, glow * size)
}
// A wall with one round-headed opening through it, from the floor to `H`. `o` is the foot of the wall under its middle.
function pierced(s: Soup, o: P3, right: P3, W: number, H: number, w: number, h: number, sill: number, tone: (x: number, v: number) => P3) {
  const R = w / 2
  const spring = sill + h - R
  for (const i of both) sheeted(s, add(add(o, right, i * (R + (W / 2 - R) / 2)), UP, spring / 2), right, UP, W / 2 - R, spring, (u, v) => tone(i * (R + (W / 2 - R) / 2) + (u - 0.5) * (W / 2 - R), v * spring), { cells: [3, 6] })
  if (sill > 0.01) sheeted(s, add(o, UP, sill / 2), right, UP, w, sill, (u, v) => tone((u - 0.5) * w, v * sill), { cells: [3, 2] })
  spandrel(s, add(o, UP, spring), right, UP, W, H - spring, R, (x, v) => tone(x, spring + v))
}
// What shows through it: the sides of the opening and whatever stands at its back.
function reveal(s: Soup, o: P3, right: P3, w: number, h: number, sill: number, deep: number, tone: P3) {
  const out = cross(right, UP)
  const R = w / 2
  const line: P3[] = [add(add(o, right, R), UP, sill), ...arc(add(o, UP, sill + h - R), right, UP, out, R, { n: 18 }).map((f) => f.o), add(add(o, right, -R), UP, sill)]
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]]
    const [c, d] = [add(b, out, -deep), add(a, out, -deep)]
    s.quad(a, b, c, d, [0, a[1]], [0, b[1]], [deep, b[1]], [deep, a[1]], tone, tone, mul(tone, 0.4), mul(tone, 0.4))
  }
}

// ── Doors ────────────────────────────────────────────────────────────────────
// Dark varnish worn red where hands and years have been.
const stained = (a: number, b: number, k = 1): P3 => mul(lerp3([0.034, 0.024, 0.019], [0.118, 0.044, 0.023], step(0.44, 0.76, lumps(a * 2.6 + 3, b * 1.5, 6)) * (0.4 + 0.6 * lumps(a * 9, b * 6, 2))), k * (0.55 + 0.8 * lumps(a * 5 + 9, b * 3.4, 12)))
const LIP: Profile = { from: [0, 0], strips: [[0.02, 0.003, "plain", mul(OAK, 0.5)], [0.036, 0.014, "plain", mul(OAK, 1.0)], [0.042, 0.026, "plain", mul(OAK, 1.5)], [0.034, 0.038, "plain", mul(OAK, 1.1)], [0.014, 0.044, "plain", mul(OAK, 0.25)], [0.012, 0.052, "plain", mul(OAK, 0.25)], [0.026, 0.058, "plain", mul(OAK, 0.9)], [0.028, 0.072, "plain", mul(OAK, 1.3)], [0.016, 0.084, "plain", mul(OAK, 0.7)], [0.003, 0.09, "plain", mul(OAK, 0.3)], [0, 0.094, "plain", mul(OAK, 0.3)]] }
// The corners of an outline eased off.
const eased = (pts: P2[], q: number): P2[] => pts.flatMap((p, k) => {
  const [a, b] = [pts[(k - 1 + pts.length) % pts.length], pts[(k + 1) % pts.length]]
  const to = (t: P2): P2 => { const d = Math.hypot(t[0] - p[0], t[1] - p[1]); const f = Math.min(0.48, q / (d || 1)); return [lerp(p[0], t[0], f), lerp(p[1], t[1], f)] }
  const [m, n] = [to(a), to(b)]
  if (Math.hypot(a[0] - p[0], a[1] - p[1]) < q * 1.2 && Math.hypot(b[0] - p[0], b[1] - p[1]) < q * 1.2) return [p]
  return [0, 0.25, 0.5, 0.75, 1].map((f): P2 => [lerp(lerp(m[0], p[0], f), lerp(p[0], n[0], f), f), lerp(lerp(m[1], p[1], f), lerp(p[1], n[1], f), f)])
})
// Two tall leaves of dark oak under a flat or a swept head: on each a high panel over a low one, the rail between them
// climbing to the lock, where gilt scrolls spread. `o` is the middle of the sill, `rise` how far the head arches.
export function oakDoors(y: Yard, o: P3, right: P3, w: number, h: number, { lamp = 1, rise = 0 }: { lamp?: number; rise?: number; r: Rand }) {
  const out = cross(right, UP)
  const s = y.of("bkWalnut")
  const R = rise ? ((w / 2) ** 2 + rise ** 2) / (2 * rise) : 0
  const head = (x: number) => (rise ? h + rise - R + Math.sqrt(Math.max(0, R * R - x * x)) : h)
  const at = (x: number, v: number, f: number) => add(add(add(o, right, x), UP, v), out, f)
  for (const i of both) {
    const [half, seed] = [w / 2 + 0.012, i * 3.7]
    const lit = (x: number, v: number, k = 1) => stained(x + seed, v, k * lamp * (0.75 + 0.3 * step(0, 1.6, v)))
    s.sheet(10, 16, (u, v) => { const x = i * lerp(i > 0 ? 0.004 : half, i > 0 ? half : 0.004, u); return at(x, v * head(x), 0.02) }, (u, v) => [v * h + seed, u * half * 0.8 + seed], (u, v) => lit(i > 0 ? u : 1 - u, v * h))
    const [x0, x1] = [0.105, half - 0.115]
    const split = (x: number) => h * (0.27 + 0.13 * (1 - step(x0, x0 + (x1 - x0) * 0.85, x)))
    const line = (from: number, to: number, f: (x: number) => number, n = 12): P2[] => Array.from({ length: n + 1 }, (_, k): P2 => { const x = lerp(from, to, k / n); return [x, f(x)] })
    // The high panel's shoulder dips on the hinge side, following the arch over the rest.
    const brow = (x: number) => head(x) - 0.16 - (rise ? 0.02 : 0.2 * step(0.1, 0.8, 1 - (x - x0) / (x1 - x0)) * 0.9)
    for (const [low, high] of [[(_: number) => 0.2, (x: number) => split(x) - 0.13], [(x: number) => split(x) + 0.13, brow]]) {
      // The outline, worked out again for every depth of its bevel, its corners swept round.
      const ringAt = (d: number, f: number) => {
        const [a, b, q] = [x0 + d, x1 - d, Math.max(0.035, 0.12 - d * 0.8)]
        const [L, T] = [(x: number) => low(x) + d, (x: number) => high(x) - d]
        const turn = (m: P2, c: P2, e: P2): P2[] => [0, 0.2, 0.4, 0.6, 0.8, 1].map((t): P2 => [lerp(lerp(m[0], c[0], t), lerp(c[0], e[0], t), t), lerp(lerp(m[1], c[1], t), lerp(c[1], e[1], t), t)])
        const ring: P2[] = [...turn([b, L(b) + q], [b, L(b)], [b - q, L(b - q)]), ...line(b - q, a + q, L).slice(1, -1), ...turn([a + q, L(a + q)], [a, L(a)], [a, L(a) + q]), ...turn([a, T(a) - q], [a, T(a)], [a + q, T(a + q)]), ...line(a + q, b - q, T).slice(1, -1), ...turn([b - q, T(b - q)], [b, T(b)], [b, T(b) - q])]
        return (i > 0 ? ring.reverse() : ring).map(([x, v]) => at(i * x, v, 0.022 + f))
      }
      const pts = ringAt(0, 0)
      ringed(y, pts, out, LIP, { smooth: true })
      // Its field: a bevel all round, and the wood standing proud inside.
      const n = pts.length
      const c = pts.reduce((t, p) => add(t, p, 1 / n), [0, 0, 0] as P3)
      const uv = (p: P3): P2 => { const q = sub(p, o); return [q[1] + seed, (q[0] * right[0] + q[2] * right[2]) * 0.8 + seed] }
      for (const [d0, f0, d1, f1, k0, k1] of [[0, -0.001, 0.02, 0.0, 0.25, 0.5], [0.02, 0, 0.085, 0.02, 0.5, 0.8], [0.085, 0.02, 0.095, 0.022, 0.8, 0.8]]) for (let q = 0, [near, far] = [ringAt(d0, f0), ringAt(d1, f1)]; q < n; q++) {
        const [a, b] = [q, (q + 1) % n]
        const e = [near[a], near[b], far[b], far[a]]
        const shade = (p: P3, k: number) => lit(sub(p, o)[0] + sub(p, o)[2], p[1], k)
        s.quad(e[0], e[1], e[2], e[3], uv(e[0]), uv(e[1]), uv(e[2]), uv(e[3]), shade(e[0], k0), shade(e[1], k0), shade(e[2], k1), shade(e[3], k1))
      }
      const field = ringAt(0.095, 0.022)
      s.sheet(n, 12, (u, v) => { const p = field[Math.round(u * n) % n]; return lerp3(c, p, v).map((q, k) => (k === 1 ? q : q + out[k] * 0.022 * (1 - v))) as P3 }, (u, v) => uv(lerp3(c, field[Math.round(u * n) % n], v)), (u, v) => { const p = lerp3(c, pts[Math.round(u * n) % n], v); return lit(sub(p, o)[0] + sub(p, o)[2], p[1], 1.25 - 0.45 * v ** 3) })
    }
    // Gilt scrolls spreading from the lock.
    const lock = at(i * 0.066, split(x0) + 0.03, 0.022)
    const g = y.of("bkGilt")
    const side = mul(right, i)
    const big = Math.min(1, w / 1.9)
    // `scroll` works in a right-handed frame, so the left leaf turns the other way about.
    const wind = (up: number, long: number, lean: number, turn: number) => scroll(y, add(lock, UP, up), right, UP, long * big * 1.22, i * lean, i * turn, mul(LEAF, 1.05), 0.0062)
    wind(0.02, 0.42, 0.12, 0.5); wind(0.06, 0.26, 0.7, 0.75); wind(0.0, 0.3, 1.15, -0.5); wind(-0.04, 0.34, 2.5, -0.55); wind(-0.02, 0.2, 1.95, 0.8); wind(0.16, 0.24, 0.05, 0.95)
    turned(g, lock, [[0.03, 0], [0.036, 0.008], [0.016, 0.014], [0.012, 0.03], [0.03, 0.045], [0.036, 0.06], [0.022, 0.075], [0, 0.08]], LEAF, { sides: 16, axis: out })
    foil(g, add(lock, UP, -0.02), out, unit(add(mul(UP, -1), side, 0.15)), 0.18, 0.07, LEAF, 0, [6, 10])
  }
  // The bead where they meet, reeded and rounded.
  for (const [x, q] of [[0, 0.017], [-0.02, 0.008], [0.02, 0.008]]) tube(s, Array.from({ length: 9 }, (_, k) => at(x, 0.01 + (head(0) - 0.02) * (k / 8), 0.024)), [q, q * 1.3], (f) => stained(x, f * h, 0.9 * lamp), { sides: 6, across: right })
}
// The house's crest: a black tree, its boughs and roots bent round until they close.
export function treeCrest(y: Yard, o: P3, right: P3, R: number, { of = "bhBough", tone = [0.5, 0.42, 0.34] as P3, plate: shown = true }: { of?: string; tone?: P3; plate?: boolean } = {}) {
  const out = cross(right, UP)
  const s = y.of(of)
  const at = (x: number, v: number, f = 0.03): P3 => add(add(add(o, right, x * R), UP, v * R), out, f)
  if (shown) medalPlate(y, o, right, R * 1.16)
  for (const k of [0, 1, 2]) tube(s, Array.from({ length: 109 }, (_, i) => { const a = (i / 108) * TAU; const q = 1 + 0.045 * Math.cos(a * 9 + (k * TAU) / 3); return at(Math.cos(a) * q, Math.sin(a) * q, 0.035 + 0.03 * Math.sin(a * 9 + (k * TAU) / 3)) }), R * 0.04, tone, { sides: 6, caps: false })
  tube(s, curve([at(0.02, -0.42), at(-0.05, -0.2), at(0.05, 0.02), at(-0.02, 0.24)], 12), (f) => R * (0.12 - 0.045 * f), tone, { sides: 8 })
  for (const i of both) {
    for (const [a, b, c, d, w] of [[0.1, 0.4, 0.42, 0.5, 0.055], [0.06, 0.62, 0.72, 0.28, 0.045], [0.03, 0.72, 0.34, 0.86, 0.045], [0.3, 0.2, 0.86, 0.02, 0.036]] as const) {
      tube(s, curve([at(0, 0.1 + a * 0.4), at(i * 0.18, a + 0.24), at(i * c * 0.8, b), at(i * (c + 0.12), d), at(i * (c + 0.02), d - 0.16)], 16), (f) => R * w * (1.1 - f * 0.8), tone, { sides: 6 })
      tube(s, curve([at(i * c * 0.62, b - 0.03), at(i * c * 0.7, b + 0.12), at(i * c * 0.5, b + 0.2)], 8), (f) => R * w * 0.55 * (1.1 - f), tone, { sides: 5 })
    }
    for (const [c, d, w] of [[0.5, -0.72, 0.06], [0.24, -0.9, 0.05], [0.8, -0.5, 0.045]] as const) tube(s, curve([at(0, -0.3), at(i * c * 0.4, -0.5), at(i * c * 0.8, d * 0.8), at(i * c * 0.86, d)], 12), (f) => R * w * (1.2 - f * 0.8), tone, { sides: 6 })
  }
}
const medalPlate = (y: Yard, o: P3, right: P3, R: number) => {
  const out = cross(right, UP)
  y.of("bkCarved").sheet(96, 5, (u, v) => add(add(add(o, right, Math.cos(-u * TAU) * R * v), UP, Math.sin(-u * TAU) * R * v), out, 0.012), (u) => [u, 0.94], (u, v) => mul([0.86, 0.6, 0.25], (0.25 + 0.75 * lumps(Math.cos(u * TAU) * v * 5, Math.sin(u * TAU) * v * 5, 3)) * (0.88 + 0.12 * Math.cos(u * TAU * 24)) * (1 - 0.5 * step(0.7, 1, v))))
  run(y, arc(o, right, UP, out, R * 0.98, { to: TAU, n: 96 }), { from: [0, 0], strips: [[0.03, 0.004], [0.04, 0.03, "bead"], [0.045, 0.085, "laurel"], [0.03, 0.1], [0, 0.11]] }, { smooth: true, tint: mul(LEAF, 0.72) })
}

// ── The stair hall ───────────────────────────────────────────────────────────
// The flight keeps the set's own steps, so a hero's feet fall on these.
const bhStair = defineBuilder(z.object({ as: held, fires: FIRES, inner: z.union([z.literal(-1), z.literal(1)]), width: num(1, 4), rise: num(1, 10), run: num(1, 20) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const w = p.width / 2
    const n = Math.max(2, Math.round(p.rise / 0.19))
    const [rh, td] = [p.rise / n, p.run / n]
    const stone = y.of("bkMarble")
    const rug = y.of("bhStairRug")
    const c = Math.min(0.7, w * 0.56)
    for (let i = 0; i < n; i++) {
      const [top, front] = [(i + 1) * rh, -i * td]
      const lit = r(0.86, 1.08)
      const side = (u: number) => (1.12 - 0.3 * step(0.44, 0.5, Math.abs(u - 0.5))) * (0.8 + 0.35 * lumps(u * 5 + i, i * 0.7, 3))
      const shift: P2 = [r(0, 3), r(0, 3)]
      sheeted(stone, [0, top - rh / 2, front], X, UP, w * 2, rh, (u, v) => mul(PALE, lit * side(u) * (0.42 + 0.4 * v)), { cells: [8, 2], shift })
      plate(stone, [0, top, front - td / 2 + 0.02], X, [0, 0, -1], w * 2, td + 0.04, (u, v) => [shift[0] + u * w * 2, shift[1] + 1 + v * td], (u, v) => mul(PALE, lit * side(u) * (1.12 - 0.55 * step(0.5, 1, v))), [8, 2])
      run(y, straight([-w, top - 0.046, front], [w, top - 0.046, front], Z), { from: [0, 0], strips: [[0.014, 0.004, "plain", mul(PALE, 0.5)], [0.034, 0.016, "plain", PALE], [0.038, 0.032, "plain", mul(PALE, 1.15)], [0.026, 0.046, "plain", mul(PALE, 1.2)], [-0.01, 0.047, "plain", mul(PALE, 1.1)]] })
      // The runner, laid over the nosing and held by a rod in the angle.
      const lay = (a: number, b: number, tone: P3) => {
        const [m, q] = [(a + b) / 2, b - a]
        plate(rug, [m, top - rh / 2 - 0.004, front + 0.046], X, UP, q, rh - 0.02, (u, v) => [a + u * q, v * rh], (_, v) => mul(tone, 0.4 + 0.5 * v), [1, 2])
        plate(rug, [m, top + 0.014, front - td / 2 + 0.03], X, [0, 0, -1], q, td + 0.01, (u, v) => [a + u * q, rh + v * td], (_, v) => mul(tone, 1.25 - 0.6 * v), [1, 2])
        rug.sheet(1, 4, (u, v) => { const g = (v * Math.PI) / 2; return [a + u * q, top - 0.014 + Math.sin(g) * 0.028, front + 0.02 + Math.cos(g) * 0.026] }, (u, v) => [a + u * q, v * 0.04], () => mul(tone, 4.6))
      }
      for (const [a, b, tone] of [[-c, -c + 0.05, NAVY], [-c + 0.05, -c + 0.075, [0.09, 0.075, 0.05]], [-c + 0.075, c - 0.075, NAVY], [c - 0.075, c - 0.05, [0.09, 0.075, 0.05]], [c - 0.05, c, NAVY]] as [number, number, P3][]) lay(a, b, tone)
      // Small lozenges woven in it, one row to a tread.
      for (let k = -2; k <= 2; k++) { const [x, zed, q] = [k * (c / 2.9), front - td / 2 + 0.04, k % 2 ? 0.032 : 0.05]; rug.quad([x + q, top + 0.0155, zed], [x, top + 0.0155, zed - q], [x - q, top + 0.0155, zed], [x, top + 0.0155, zed + q], [0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1], mul([0.05, 0.047, 0.05], k % 2 ? 0.8 : 1)) }
      if (i) tube(y.of("bkGilt"), [[-c - 0.05, top - rh + 0.024, front + 0.056], [c + 0.05, top - rh + 0.024, front + 0.056]], 0.009, LEAF, { sides: 6 })
    }
    // Closed strings down both sides, a rail of pale balusters over each, and posts at the foot.
    const slope = p.rise / p.run
    const line = (zed: number) => rh + -zed * slope
    for (const i of both) {
      const face = i * (w + 0.035)
      const out: P3 = [i, 0, 0]
      const right = cross(UP, out)
      const inside = i === p.inner
      const field = y.of("bkSmoke")
      const at = (u: number, v: number): P3 => { const zed = -p.run * (i > 0 ? u : 1 - u); return [face, v * (line(zed) - 0.05), zed] }
      const [u0, v0] = [r(0, 4), r(0, 4)]
      field.sheet(24, 8, at, (u, v) => { const q = at(u, v); return [u0 + q[2] * 0.6, v0 + q[1] * 0.6] }, (u, v) => { const q = at(u, v); return warmed(mul(SLATE, 0.6 + 0.5 * v), q[2], q[1], inside ? [[-4.95, 1.62]] : [], 0.9) })
      const [a, b]: [P3, P3] = [[face, line(0) - 0.3, 0], [face, line(-p.run) - 0.3, -p.run]]
      run(y, straight(a, b, out), { from: [0, -0.1], strips: [[0.02, -0.095], [0.03, -0.065, "bead"], [0.03, 0.13, "vine", mul(PALE, 0.9)], [0.045, 0.14], [0.06, 0.18, "egg", PALE], [0.08, 0.2, "plain", PALE], [0.08, 0.27, "plain", PALE], [0.06, 0.3, "plain", PALE], [-0.05, 0.31, "plain", PALE]] })
      run(y, straight([face, 0, 0], [face, 0, -p.run], out), { from: [0.05, 0], strips: [[0.05, 0.13, "plain", mul(PALE, 0.5)], [0.03, 0.16, "plain", PALE], [0, 0.19, "bead"]] })
      if (inside) {
        const niche: P3 = [face, 0.19, -4.95]
        archPanel(y, niche, right, 1.3, 2.5, { tone: mul(DEEP, 0.8), r, shade: (u, v) => warmed(mul(DEEP, 0.75), (u - 0.5) * 1.3, v * 2.5, [[0, 1.45]], 0.6) })
        const low = (zed: number, up: number): P3 => [face, up, zed]
        const top = (zed: number) => line(zed) - 0.56
        const frame = (z0: number, z1: number) => { const pts = [low(z0, 0.34), low(z1, 0.34), low(z1, top(z1)), low(z0, top(z0))]; ringed(y, i > 0 ? pts : [pts[1], pts[0], pts[3], pts[2]], out, FILLET, { tint: mul(BRONZE, 1.4) }) }
        frame(-1.25, -2.55)
        frame(-2.75, -3.95)
        for (const [zed, up, q, v] of [[-2.12, 0.55, 0.74, 0.26], [-3.35, 0.82, 0.9, 0.36]] as const) carving(y, "rinceau", add([face, up, zed], out, 0.012), right, UP, q, v, mul(BRONZE, 1.1))
      }
      balustrade(y, [i * (w - 0.02), line(0) + 0.0, -0.16], [i * (w - 0.02), line(-p.run) + 0.0, -p.run + 0.02], 0.92, { of: "bkMarble", tone: PALE, rail: PALE, every: 0.21, sides: 14 })
      // The hand rail is rounded over.
      const rail = (zed: number): P3 => [i * (w - 0.02), line(zed) + 0.925, zed]
      tube(stone, Array.from({ length: 9 }, (_, k) => rail(lerp(-0.12, -p.run, k / 8))), () => [0.088, 0.05], (f, a) => mul(PALE, 0.8 + 0.45 * Math.max(0, Math.sin(a * TAU))), { sides: 12, across: X })
      newel(y, [i * (w - 0.02), 0, -0.1], 0.17, 1.3, { crown: 0.46 })
    }
  }, p.fires)
})
const bhGallery = defineBuilder(z.object({ as: held, length: num(1, 60), level: num(0, 20), depth: num(0.5, 6), gaps: z.array(z.tuple([num(-100, 100), num(0.2, 20)])).max(8).default([]) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [L, H, d] = [p.length / 2, p.level, p.depth]
    sheeted(y.of("bkSmoke"), [0, H, d / 2], X, [0, 0, -1], L * 2, d, mul(SLATE, 1.1), { cells: [12, 2] })
    // Under it: coffers between ribs, dark.
    sheeted(y.of("bkPlaster"), [0, H - 0.5, d / 2], X, Z, L * 2, d, (u, v) => warmed(mul(SLATE, 0.55), (u - 0.5) * L * 2, v * d, [[-1.62, 0.2], [1.62, 0.2]], 1.2, 0.7), { cells: [20, 4] })
    const n = 8
    for (let i = 0; i < n; i++) ringed(y, around([lerp(-L, L, (i + 0.5) / n), H - 0.5, d / 2], X, Z, (L * 2) / n - 0.34, d - 0.5).slice(0, 4).map((f) => f.o), DOWN, { from: [0, 0], strips: [[0.05, 0.01], [0.06, 0.04, "bead"], [0.09, 0.1, "plain", SLATE], [0.09, 0.17, "plain", SLATE]] })
    const front = d - 0.02
    shelf(y, [-L, H - 0.55, front], [L, H - 0.55, front], Z, { vine: true })
    const z1 = d - 0.06
    const cuts = p.gaps.map(([x, w]): P2 => [x - w / 2, x + w / 2]).sort((a, b) => a[0] - b[0])
    let from = -L + 0.05
    const post = (x: number, crown: number) => newel(y, [x, H, z1], 0.13, 1.02, { crown })
    for (const [a, b] of [...cuts, [L - 0.05, L] as P2]) {
      if (a - from > 0.3) balustrade(y, [from, H, z1], [a, H, z1], 0.98, { of: "bkMarble", tone: PALE, rail: PALE, every: 0.2, sides: 12 })
      if (b < L) { post(a, 0.4); post(b, 0.4) }
      from = b
    }
    void r
  })
})
const SPAN = 6
const [LOW, ENTAB] = [4.2, 7.0]
// One long side. Dark arches and sconces below, a railed ledge at the gallery's height, blind arches over it.
const bhHallSide = defineBuilder(z.object({ side: z.union([z.literal(-1), z.literal(1)]), fires: FIRES }).strict(), (ctx, { side, fires }) => {
  yard(ctx, (y, r) => {
    const x = side * SPAN
    const out: P3 = [-side, 0, 0]
    const right = cross(UP, out)
    const field = y.of("bkPatina")
    const posts = [-0.42, -3.5, -6.5, -9.5, -12.5, -15.5, -17.75]
    const lamps: P2[] = []
    for (let i = 0; i + 1 < posts.length; i++) if (i !== 1 && i !== 3) lamps.push([(posts[i] + posts[i + 1]) / 2, 2.1])
    for (let i = 0; i + 1 < posts.length; i++) {
      const [z0, z1] = [i ? posts[i] : 0, i + 2 < posts.length ? posts[i + 1] : -18]
      const [m, W] = [(z0 + z1) / 2, z0 - z1]
      const o: P3 = [x, 0, m]
      const wall = (u: number, h: number) => warmed(mul([0.12, 0.158, 0.165], (0.5 + 0.6 * lumps((m + u) * 0.8, h * 0.8, side * 3)) * (0.5 + 0.5 * step(0, 2, h))), m + u, h, lamps, 0.8, 2.6)
      if (i === 1 || i === 3) {
        // A dark way through, hung with a curtain.
        pierced(field, o, right, W, LOW - 0.5, 1.7, 3.3, 0, wall)
        reveal(y.of("bkMarble"), o, right, 1.7, 3.3, 0, 0.32, mul(PALE, 0.5))
        const cloth = y.of("bkVelvet")
        cloth.sheet(40, 6, (u, v) => { const f = Math.sin(u * 46 + Math.sin(u * 9) * 2) * 0.05; const top = 3.3 - 0.85 + Math.sqrt(Math.max(0, 0.85 ** 2 - ((u - 0.5) * 1.7) ** 2)); return add(add(add(o, right, (u - 0.5) * 1.7), UP, v * top), out, -0.24 + f) }, (u, v) => [u * 2.4, v * 3], (u) => mul([0.03, 0.045, 0.06], 0.6 + 0.6 * (Math.sin(u * 46 + Math.sin(u * 9) * 2) * 0.5 + 0.5)))
        for (const q of both) run(y, straight(add(o, right, q * 0.85), add(add(o, right, q * 0.85), UP, 2.45), out, mul(right, q)), CASING, { tint: mul(BRONZE, 1.5) })
        run(y, arc(add(o, UP, 2.45), right, UP, out, 0.85, { n: 22 }), CASING, { smooth: true, tint: mul(BRONZE, 1.5) })
        acanthus(y.of("bkGilt"), add(add(o, UP, 3.28), out, 0.06), out, 0.36, 0.26, 0.12, BRONZE)
        for (const q of both) wainscot(y, add(o, right, q > 0 ? 1.12 : -W / 2), add(o, right, q > 0 ? W / 2 : -1.12), out, 0.95, { r, lamps })
      } else {
        sheeted(field, add(o, UP, (LOW - 0.5) / 2), right, UP, W, LOW - 0.5, (u, v) => wall((u - 0.5) * W * (right[2] > 0 ? 1 : -1), v * (LOW - 0.5)), { cells: [10, 12] })
        wainscot(y, add(o, right, -W / 2), add(o, right, W / 2), out, 0.95, { r, lamps })
        archPanel(y, add(o, UP, 1.08), right, 1.62, 2.42, { r, shade: (u, v) => warmed(mul(DEEP, 0.85), (u - 0.5) * 1.62, v * 2.42, [[0, 1.15]], 0.62, 1.9) })
        lustre(y, ctx, add(add(o, UP, 2.05), out, 0.05), out, r, { arms: 5, size: 1.15, glow: 1.05, halo: 0.24 })
      }
      // Over the ledge.
      sheeted(field, add(o, UP, (LOW + ENTAB) / 2), right, UP, W, ENTAB - LOW, (u, v) => mul([0.13, 0.2, 0.21], 0.6 + 0.3 * v), { cells: [3, 3] })
      archPanel(y, add(o, UP, LOW + 0.2), right, 1.5, 2.2, { r, of: "bkPatina", inner: 0.16, shade: (u, v) => mul(DEEP, 0.3 * (0.25 + 0.75 * lumps(m + u * 2.4, v * 3, side + 2)) * (1 - 0.6 * v)) })
    }
    for (const [i, zed] of posts.entries()) {
      fluted(y, [x, 0, zed], right, 0.42, LOW - 0.55, { lamps, along: zed })
      fluted(y, [x, LOW, zed], right, 0.36, ENTAB - LOW - 0.35, { foot: 0.3 })
      if (zed > -15.6 && i) newel(y, [x - side * 0.27, LOW, zed], 0.11, 1.0, { crown: i % 2 ? 0.34 : 0 })
    }
    shelf(y, [x, LOW - 0.55, 0], [x, LOW - 0.55, -18], out, { vine: true, brackets: 1.5 })
    balustrade(y, [x - side * 0.27, LOW, 0], [x - side * 0.27, LOW, -15.7], 0.96, { of: "bkMarble", tone: PALE, rail: PALE, every: 0.21, sides: 12 })
    shelf(y, [x, ENTAB - 0.45, 0], [x, ENTAB - 0.45, -18], out, { h: 0.5, teeth: false })
  }, fires)
})
// The end over the stairs: doors under the gallery, and a tall window over it between pilasters and dark panels.
const bhHallNorth = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y, r) => {
    const zed = -18
    const field = y.of("bkPlaster")
    const low: P2[] = [[-1.52, 2.1], [1.52, 2.1]]
    const high: P2[] = [[-1.72, 6.25], [1.72, 6.25], [-3.62, 6.25], [3.62, 6.25]]
    sheeted(field, [0, 1.85, zed], X, UP, 12, 3.7, (u, v) => warmed(mul([0.115, 0.16, 0.17], 0.7), (u - 0.5) * 12, v * 3.7, low, 1, 1.3), { cells: [36, 12] })
    for (const i of both) {
      wainscot(y, [i > 0 ? 1.06 : -6, 0, zed], [i > 0 ? 6 : -1.06, 0, zed], Z, 0.95, { r, lamps: low })
      fluted(y, [i * 1.52, 0, zed], X, 0.42, 3.65, { lamps: low, along: i * 1.52 })
      fluted(y, [i * 3.3, 0, zed], X, 0.42, 3.65)
      archPanel(y, [i * 2.42, 1.08, zed], X, 1.06, 2.3, { r, shade: (u, v) => warmed(DEEP, i * 2.42 + (u - 0.5) * 1.06, 1.08 + v * 2.3, low, 0.8) })
      archPanel(y, [i * 4.6, 1.08, zed], X, 1.5, 2.3, { r })
      sconce(y, ctx, [i * 1.52, 2.05, zed + 0.16], Z, r, { arms: 3, size: 0.9, plate: false })
      glowOn(ctx, [i * 1.52, 2.25, zed + 0.12], Z, 1.1)
    }
    // The doors, and a broken pediment over them with the house's tree.
    oakDoors(y, [0, 0, zed + 0.03], X, 1.56, 2.72, { r, lamp: 0.8 })
    cased(y, [0, 0, zed], X, 0.79, 2.75, CASING)
    shelf(y, [-1.1, 3.0, zed + 0.04], [1.1, 3.0, zed + 0.04], Z, { h: 0.3, teeth: false })
    // Over the gallery.
    const spring = 8.45
    const lit = (u: number, h: number) => warmed(mul([0.13, 0.2, 0.215], 0.95 - 0.45 * step(7.6, 12.6, h)), u, h, high, 1.05)
    pierced(field, [0, LOW, zed], X, 12, 13.2 - LOW, 2.1, 4.25, 1.0, (u, h) => lit(u, LOW + h))
    archWindow(y, [0, LOW + 1.0, zed], X, 2.1, 4.25, { deep: 0.28, bars: [3, 6], pane: "bhMoon", trim: CASING, view: [0.28, 0.96] })
    for (const i of both) {
      for (const at of [1.72, 3.62, 5.62]) fluted(y, [i * at, LOW, zed], X, 0.44, 3.55, { foot: 0.5, lamps: high, along: i * at })
      archPanel(y, [i * 2.67, LOW + 0.55, zed], X, 1.08, 2.75, { r, shade: (u, v) => warmed(mul(DEEP, 1.25), i * 2.67 + (u - 0.5) * 1.08, LOW + 0.55 + v * 2.75, high, 0.85) })
      archPanel(y, [i * 4.62, LOW + 0.55, zed], X, 1.26, 2.75, { r, shade: (u, v) => warmed(mul(DEEP, 1.2), i * 4.62 + (u - 0.5) * 1.26, LOW + 0.55 + v * 2.75, high, 0.85) })
      for (const at of [1.72, 3.62]) { sconce(y, ctx, [i * at, 6.2, zed + 0.16], Z, r, { arms: 3, size: 0.95, plate: false, halo: 0.4 }); glowOn(ctx, [i * at, 6.42, zed + 0.12], Z, 1.15) }
      shelf(y, [i > 0 ? 1.4 : -6, LOW + 3.55, zed], [i > 0 ? 6 : -1.4, LOW + 3.55, zed], Z, { h: 0.55 })
      medal(y, "sun", [i * 3.0, 9.7, zed + 0.03], X, UP, 0.62, mul(LEAF, 0.7))
      run(y, arc([i * 3.0, 9.7, zed], X, UP, Z, 0.64, { to: TAU, n: 30 }), { from: [0, 0], strips: [[0.05, 0.01], [0.06, 0.05, "bead"], [0.05, 0.13, "laurel"], [0, 0.14]] }, { smooth: true })
    }
    void spring
  })
})
// Behind the camera: great doors to the ball, shut, and the small arch to the cellar stairs.
// `flame` is where the set has its wall torch, which the stage still lights from.
const bhHallSouth = defineBuilder(z.object({ door: z.tuple([num(-20, 20), num(0.5, 4), num(1, 5)]), flame: z.tuple([num(-20, 20), num(0, 5), num(-2, 2)]) }).strict(), (ctx, p) => {
  ctx.anchor("fire", ...p.flame)
  yard(ctx, (y, r) => {
    const back: P3 = [0, 0, -1]
    const right = cross(UP, back)
    const field = y.of("bkPlaster")
    const [at, w, h] = p.door
    const lamps: P2[] = [[at - 1.55, 2.1], [-2.7, 2.1], [2.0, 2.1]]
    const tone = (x: number, v: number) => warmed(mul([0.13, 0.2, 0.205], 0.7 + 0.2 * lumps(x, v, 4)), x, v, lamps, 1)
    const flat = (x0: number, x1: number, h0: number, h1: number) => sheeted(field, [(x0 + x1) / 2, (h0 + h1) / 2, 0], right, UP, x1 - x0, h1 - h0, (u, v) => tone(lerp(x1, x0, u), lerp(h0, h1, v)), { cells: [Math.max(2, Math.round((x1 - x0) * 2)), 8] })
    flat(-6, at - w / 2, 0, LOW - 0.5)
    flat(at + w / 2, 6, 0, LOW - 0.5)
    flat(at - w / 2, at + w / 2, h, LOW - 0.5)
    cased(y, [at, 0, 0], right, w / 2, h, CASING)
    shelf(y, [at + w / 2 + 0.3, h + 0.25, -0.04], [at - w / 2 - 0.3, h + 0.25, -0.04], back, { h: 0.34 })
    carving(y, "rinceau", [at, h + 0.82, -0.03], right, UP, 1.3, 0.42)
    // The way down: a lined passage over the steps, with a candle at its turn.
    const lamp: P2[] = [[-1.2, 1.35]]
    for (const i of both) sheeted(y.of("bkBreccia"), [at + (i * w) / 2, 0.1, 1.9], i > 0 ? [0, 0, 1] : [0, 0, -1], UP, 3.8, 5, (u, v) => warmed(mul(SLATE, 0.55), i > 0 ? -(u * 3.8) : -(1 - u) * 3.8, -2.4 + v * 5, lamp, 1.1, 1.2), { cells: [12, 14] })
    sheeted(y.of("bkBreccia"), [at, h, 1.9], X, Z, w, 3.8, mul(SLATE, 0.4))
    for (const zed of [0.35, 1.5, 2.65]) run(y, straight([at - w / 2, h - 0.02, zed], [at + w / 2, h - 0.02, zed], DOWN, Z), { from: [0, -0.14], strips: [[0.12, -0.13, "plain", SLATE], [0.13, 0.13, "plain", SLATE], [0, 0.14, "plain", SLATE]] })
    lustre(y, ctx, [at + w / 2 - 0.03, 1.2, 1.2], [-1, 0, 0], r, { arms: 3, size: 0.75, glow: 1.6 })
    // The great doors.
    oakDoors(y, [-0.35, 0, -0.03], right, 2.3, 3.1, { r })
    cased(y, [-0.35, 0, 0], right, 1.16, 3.13, CASING)
    for (const [x0, x1] of [[-6, -1.8], [1.1, at - w / 2 - 0.28], [at + w / 2 + 0.28, 6]]) wainscot(y, [x1, 0, 0], [x0, 0, 0], back, 0.95, { r, lamps })
    for (const x of [-5.75, -4.1, -2.05, 1.36, 2.7]) fluted(y, [x, 0, 0], right, 0.36, LOW - 0.55, { lamps, along: x })
    for (const x of [-4.92, -3.08]) archPanel(y, [x, 1.08, 0], right, 1.1, 2.4, { r })
    archPanel(y, [2.03, 1.08, 0], right, 0.86, 2.4, { r, shade: (u, v) => warmed(DEEP, (u - 0.5) * 0.86, v * 2.4, [[0, 1.0]], 0.6) })
    lustre(y, ctx, [2.03, 2.05, -0.05], back, r, { arms: 5, size: 0.9 })
    lustre(y, ctx, [-3.08, 2.05, -0.05], back, r, { arms: 5, size: 0.9 })
    shelf(y, [6, LOW - 0.55, 0], [-6, LOW - 0.55, 0], back, { vine: true })
    sheeted(field, [0, (LOW + 13.2) / 2, 0], right, UP, 12, 13.2 - LOW, (_, v) => mul([0.13, 0.2, 0.21], 0.7 - 0.3 * v), { cells: [4, 6] })
    for (const x of [-4.4, -1.6, 1.6, 4.4]) archPanel(y, [x, LOW + 0.4, 0], right, 1.7, 3.2, { r, tone: mul(DEEP, 0.8) })
  }, [p.flame])
})
// A barrel vault, coffered between ribs, a gilt rose in every coffer.
const bhVault = defineBuilder(z.object({ from: num(-60, 60), to: num(-60, 60), spring: num(1, 20), radius: num(1, 12), ribs: z.array(num(-60, 60)).max(16) }).strict(), (ctx, p) => {
  yard(ctx, (y) => {
    const s = y.of("bkPlaster")
    const R = p.radius
    const L = p.from - p.to
    const on = (a: number, q: number, zed: number): P3 => [Math.cos(a) * q, p.spring + Math.sin(a) * q, zed]
    s.sheet(48, Math.round(L), (u, v) => on(u * Math.PI, R, p.from - v * L), (u, v) => [u * Math.PI * R, v * L], (u, v) => mul([0.17, 0.235, 0.25], 0.75 + 0.35 * lumps(u * 9, v * L * 0.5, 9)))
    const rib = (zed: number) => run(y, Array.from({ length: 41 }, (_, k): Frame => { const a = (k / 40) * Math.PI; return { o: on(a, R, zed), out: Z, up: [-Math.cos(a), -Math.sin(a), 0] } }), { from: [-0.2, 0], strips: [[-0.19, 0.06, "plain", SLATE], [-0.13, 0.075, "bead"], [0.13, 0.075, "guilloche", mul(PALE, 0.8)], [0.19, 0.06, "bead"], [0.2, 0, "plain", SLATE]] }, { smooth: true })
    for (const zed of p.ribs) rib(zed)
    const rows = 9
    for (let i = 0; i + 1 < p.ribs.length; i++) {
      const [z0, z1] = [p.ribs[i] - 0.2, p.ribs[i + 1] + 0.2]
      const cols = Math.max(1, Math.round((z0 - z1) / 1.5))
      for (let c = 0; c < cols; c++) for (let k = 0; k < rows; k++) {
        const a = ((k + 0.5) / rows) * Math.PI
        const inward: P3 = [-Math.cos(a), -Math.sin(a), 0]
        const o = on(a, R - 0.01, lerp(z0, z1, (c + 0.5) / cols))
        const e = cross(Z, inward)
        const [w, h] = [((Math.PI * R) / rows) - 0.24, (z0 - z1) / cols - 0.24]
        run(y, around(o, e, Z, w, h).map((f) => ({ ...f, out: inward })), { from: [0, 0], strips: [[0.05, 0.01], [0.06, 0.04, "bead"], [0.085, 0.07, "plain", SLATE], [0.085, 0.13, "plain", mul(SLATE, 1.2)]] })
        carving(y, "rose", add(o, inward, 0.03), e, Z, 0.62, 0.62, mul(LEAF, 0.8))
      }
    }
  })
})
// Cloudy marble so polished the candles stand in it: great squares set cornerwise in a pale line, in a dark border.
const bhMarbleFloor = defineBuilder(z.object({ fires: FIRES, x0: num(-60, 60), x1: num(-60, 60), z0: num(-60, 60), z1: num(-60, 60), square: num(0.3, 4).default(1.4), dark: z.array(z.tuple([num(-60, 60), num(-60, 60), num(0, 10), num(0, 1)])).max(80).default([]), warm: z.array(z.tuple([num(-60, 60), num(-60, 60)])).max(40).default([]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("bhFloor")
    const pool = pooled(p.dark)
    const shade = (x: number, zed: number) => pool(x, zed) * (0.6 + 0.4 * step(0, 1.3, Math.min(x - p.x0, p.x1 - x))) * (0.55 + 0.45 * step(0, 2, zed - p.z0)) * (0.85 + 0.3 * lumps(x * 0.5, zed * 0.5, 3))
    slab(s, [p.x0, -0.05, p.z0], [p.x1, 0, p.z1], (q) => mul([0.5, 0.56, 0.55], 0.5 * shade(q[0], q[2])), { skip: "bnsew" })
    const [edge, line] = [0.55, 0.07]
    const [a, b, c, d] = [p.x0 + edge, p.x1 - edge, p.z0 + edge, p.z1 - edge]
    const lay = (pts: P2[], tone: P3) => inlay(s, pts, 0.004, tone, r, shade, 0.0028)
    const bar = (x0: number, z0: number, x1: number, z1: number, tone: P3, piece: number) => { const L = Math.max(x1 - x0, z1 - z0); const n = Math.max(1, Math.round(L / piece)); for (let i = 0; i < n; i++) x1 - x0 > z1 - z0 ? lay([[lerp(x0, x1, i / n), z0], [lerp(x0, x1, (i + 1) / n), z0], [lerp(x0, x1, (i + 1) / n), z1], [lerp(x0, x1, i / n), z1]], tone) : lay([[x0, lerp(z0, z1, i / n)], [x1, lerp(z0, z1, i / n)], [x1, lerp(z0, z1, (i + 1) / n)], [x0, lerp(z0, z1, (i + 1) / n)]], tone) }
    const dark: P3 = [0.24, 0.255, 0.26]
    const pale: P3 = [0.4, 0.44, 0.44]
    for (const [x0, z0, x1, z1] of [[p.x0, p.z0, p.x1, c - line], [p.x0, d + line, p.x1, p.z1], [p.x0, c - line, a - line, d + line], [b + line, c - line, p.x1, d + line]]) bar(x0, z0, x1, z1, mul(dark, 0.7), 1.6)
    for (const [x0, z0, x1, z1] of [[a - line, c - line, b + line, c], [a - line, d, b + line, d + line], [a - line, c, a, d], [b, c, b + line, d]]) bar(x0, z0, x1, z1, pale, 1.2)
    // Squares set cornerwise, cut off where they meet the border.
    const q = p.square * Math.SQRT1_2
    const clip = (pts: P2[]): P2[] => {
      let ring = pts
      for (const [k, lim, sign] of [[0, a, 1], [0, b, -1], [1, c, 1], [1, d, -1]] as const) {
        const next: P2[] = []
        for (let i = 0; i < ring.length; i++) {
          const [m, n] = [ring[i], ring[(i + 1) % ring.length]]
          const [fm, fn] = [(m[k] - lim) * sign, (n[k] - lim) * sign]
          if (fm >= 0) next.push(m)
          if (fm * fn < 0) { const t = fm / (fm - fn); next.push([lerp(m[0], n[0], t), lerp(m[1], n[1], t)]) }
        }
        ring = next
      }
      return ring
    }
    const [mx, mz] = [(a + b) / 2, (c + d) / 2]
    const [nx, nz] = [Math.ceil((b - a) / q / 2) + 1, Math.ceil((d - c) / q / 2) + 1]
    for (let i = -nx; i <= nx; i++) for (let j = -nz; j <= nz; j++) {
      if ((i + j) % 2) continue
      const [cx, cz] = [mx + i * q, mz + j * q]
      const ring = clip([[cx - q, cz], [cx, cz - q], [cx + q, cz], [cx, cz + q]])
      if (ring.length > 2) lay(ring, mul(dark, (((i % 4) + 4) % 4 < 2 ? 1.12 : 0.92)))
    }
  }, p.fires)
})

// ── The corridor ─────────────────────────────────────────────────────────────
const BAY = 2.7
const POSTS = Array.from({ length: 11 }, (_, k) => -1.85 - k * BAY)
const [WIDE, TALL, LONG] = [2.2, 4.6, 30]
const PAINT: P3 = [0.35, 0.415, 0.43]
const DADO: P3 = [0.16, 0.21, 0.215]
const FRAMING: Profile = { from: [0, 0], strips: [[0.018, 0.003], [0.026, 0.02, "bead"], [0.036, 0.026], [0.05, 0.05, "egg"], [0.054, 0.058], [0.036, 0.088, "leaf"], [0.03, 0.093], [0.012, 0.108, "bead"], [0, 0.112]] }
const GRAND: Profile = { from: [0, 0], strips: [[0.012, 0], [0.02, 0.02, "bead"], [0.034, 0.026], [0.07, 0.07, "leaf"], [0.076, 0.078], [0.05, 0.094, "bead"], [0.05, 0.1], [0.064, 0.16, "vine"], [0.068, 0.166], [0.1, 0.19, "laurel"], [0.108, 0.198], [0.112, 0.245, "egg"], [0.1, 0.252], [0.05, 0.282, "leaf"], [0, 0.287]] }
// A panel of old paint with a shaped head, leaves at its crest and its corners.
function shaped(y: Yard, o: P3, right: P3, w: number, h: number) {
  const out = cross(right, UP)
  ringed(y, crested(add(o, out, 0.004), right, w, h), out, FRAMING, { tint: mul(BRONZE, 1.5) })
  // A spray of leaves over the crest.
  const g = y.of("bkGilt")
  const at = (q: number, v: number, f = 0.03) => add(add(add(o, right, q), UP, v), out, f)
  spray(g, at(0, h - 0.05, 0.04), out, UP, 0.15, mul(BRONZE, 2), 2)
  for (const i of both) for (const [lean, turn, size] of [[1.25, 0.7, 0.3], [2.1, -0.7, 0.17]] as const) scroll(y, at(i * 0.05, h - 0.045, 0.026), right, UP, size * Math.min(1, w), i * lean, i * turn, mul(BRONZE, 1.9), 0.0085)
  for (const i of both) {
    // A scroll each side of the crest, and leaves run out along the mouldings from every corner.
    foil(g, at(i * 0.09, h - 0.05, 0.03), out, unit(add(mul(right, i), UP, -0.12)), 0.2, 0.075, mul(BRONZE, 1.8), i * -0.2)
    spray(g, at(i * (w / 2 - 0.02), 0.02, 0.03), out, unit(add(mul(right, -i), UP, 1)), 0.13, mul(BRONZE, 1.9), 2)
    scroll(y, at(i * (w / 2 - 0.04), 0.04, 0.024), right, UP, 0.24, i * -1.35, i * 0.75, mul(BRONZE, 1.8), 0.008)
    scroll(y, at(i * (w / 2 - 0.04), 0.05, 0.024), right, UP, 0.24, i * -0.2, i * -0.75, mul(BRONZE, 1.8), 0.008)
    foil(g, at(i * (w / 2 - 0.06), 0.03, 0.03), out, mul(right, -i), 0.17, 0.06, mul(BRONZE, 1.6), i * 0.1)
    foil(g, at(i * (w / 2 - 0.02), 0.08, 0.03), out, UP, 0.17, 0.06, mul(BRONZE, 1.6), i * -0.05)
    foil(g, at(i * (w / 2 - 0.09), h - 0.24, 0.04), out, unit(add(mul(right, i), UP, 1.1)), 0.15, 0.08, mul(BRONZE, 1.8), i * 0.3)
    foil(g, at(i * (w / 2 - 0.03), h - 0.25, 0.03), out, DOWN, 0.18, 0.065, mul(BRONZE, 1.6), i * 0.08)
  }
}
// A picture in a deep gilt frame, a crest over it. It hangs a little forward of the wall.
function picture(y: Yard, what: Canvas, o: P3, right: P3, w: number, h: number, crop: [number, number] = [0, 1], tone = 0.8) {
  const out = cross(right, UP)
  const m = add(o, out, 0.05)
  const uv = within(CANVAS[what])
  plate(y.of("bkCanvas"), m, right, UP, w, h, (u, v) => uv(u, lerp(crop[0], crop[1], v)), [tone, tone, tone])
  plate(y.of("bkWalnut"), add(o, out, 0.03), right, UP, w + 0.5, h + 0.5, (u, v) => [v, u], mul(OAK, 0.3))
  run(y, around(m, right, UP, w, h), GRAND)
  medal(y, "sun", add(add(m, UP, h / 2 + 0.27), out, 0.115), right, UP, 0.13)
  for (const i of both) {
    foil(y.of("bkGilt"), add(add(add(m, right, i * 0.1), UP, h / 2 + 0.24), out, 0.08), out, unit(add(mul(right, i), UP, -0.06)), 0.36, 0.17, LEAF, i * -0.18)
    foil(y.of("bkGilt"), add(add(add(m, right, i * 0.08), UP, h / 2 + 0.34), out, 0.08), out, unit(add(mul(right, i), UP, 1)), 0.2, 0.12, LEAF, i * 0.25)
    for (const j of both) turned(y.of("bkGilt"), add(add(add(m, right, i * (w / 2 + 0.14)), UP, j * (h / 2 + 0.14)), out, 0.06), [[0.17, 0], [0.15, 0.05], [0.09, 0.055], [0.1, 0.08], [0.05, 0.1], [0, 0.085]], LEAF, { sides: 24, axis: out, lobes: 8, depth: 0.22 })
  }
}
// A woven hanging on a rod: a scene of war inside a flowered border.
function tapestry(y: Yard, what: Canvas, o: P3, right: P3, w: number, h: number, r: Rand) {
  const out = cross(right, UP)
  const seed = r(0, 20)
  const hang = (u: number, v: number) => (Math.sin(u * 17 + seed) * 0.02 + Math.sin(u * 7 + seed * 2) * 0.022) * (1 - v * 0.8) + 0.05
  const at = (u: number, v: number): P3 => add(add(add(o, right, (u - 0.5) * w), UP, (v - 1) * h + Math.sin(u * 5 + seed) * 0.012 * (1 - v)), out, hang(u, v))
  const lit = (u: number) => 0.62 + 0.4 * (Math.sin(u * 17 + seed + 1.1) * 0.5 + 0.5)
  const [b, c] = [0.17 / w, 0.17 / h]
  const uv = within(CANVAS[what], 8)
  const part = (name: string, u0: number, u1: number, v0: number, v1: number, tex: (u: number, v: number) => P2, k: number, cells: P2) => y.of(name).sheet(cells[0], cells[1], (u, v) => at(lerp(u0, u1, u), lerp(v0, v1, v)), tex, (u) => mul([1, 1, 1], lit(lerp(u0, u1, u)) * k))
  part("bhTapestry", b, 1 - b, c, 1 - c, uv, 0.95, [22, 10])
  // The border is the long carpet's own, 0.186 of its width.
  const edge = 0.186
  part("bhRunner", 0, b, 0, 1, (u, v) => [u * edge, (v * h) / 1.25], 0.9, [4, 10])
  part("bhRunner", 1 - b, 1, 0, 1, (u, v) => [1 - edge + u * edge, (v * h) / 1.25], 0.9, [4, 10])
  part("bhRunner", b, 1 - b, 0, c, (u, v) => [v * edge, (u * w) / 1.25], 0.9, [22, 2])
  part("bhRunner", b, 1 - b, 1 - c, 1, (u, v) => [edge - v * edge, (u * w) / 1.25], 0.9, [22, 2])
  y.of("bkGilt").sheet(26, 1, (u, v) => add(at(u, 0), UP, (v - 1) * 0.1 + 0.01), (u, v) => [(u * w) / 0.9, 1 - 7 / 8 + (0.02 + v * 0.96) / 8], (_, v) => mul(LEAF, 0.4 + 0.5 * v))
  const rod = add(add(o, UP, 0.02), out, 0.06)
  tube(y.of("bkGilt"), [add(rod, right, -w / 2 - 0.12), add(rod, right, w / 2 + 0.12)], 0.022, LEAF, { sides: 10 })
  for (const i of both) turned(y.of("bkGilt"), add(rod, right, i * (w / 2 + 0.12)), [[0.012, 0], [0.04, 0.02], [0.045, 0.05], [0.02, 0.08], [0.03, 0.11], [0, 0.17]], LEAF, { sides: 10, axis: mul(right, i) })
}
const bhCorridorSide = defineBuilder(
  z.object({ side: z.union([z.literal(-1), z.literal(1)]), fires: FIRES, door: z.tuple([num(-40, 0), num(0.5, 4), num(1, 4)]).optional(), lamps: z.array(num(-40, 0)).max(12), art: z.array(z.tuple([num(-40, 0), z.enum(["picture", "tapestry"]), z.string()])).max(12) }).strict(),
  (ctx, p) => {
    yard(ctx, (y, r) => {
      const x = p.side * WIDE
      const out: P3 = [-p.side, 0, 0]
      const right = cross(UP, out)
      const paint = y.of("bkPatina")
      const lamps = p.lamps.map((zed): P2 => [zed, 2.42])
      const posts = POSTS.filter((zed) => !p.door || Math.abs(zed - p.door[0]) > p.door[1] / 2 + 0.4)
      const tone = (zed: number, h: number) => warmed(mul(PAINT, (0.55 + 0.35 * lumps(zed * 0.9, h * 0.9, p.side * 5)) * (0.62 + 0.38 * step(0, 0.9, h)) * (1 - 0.4 * step(3.3, 4.5, h))), zed, h, lamps, 0.62, 1.25)
      const edges = [0, ...posts, -LONG]
      for (let i = 0; i + 1 < edges.length; i++) {
        const [z0, z1] = [edges[i], edges[i + 1]]
        const [m, W] = [(z0 + z1) / 2, z0 - z1]
        const o: P3 = [x, 0, m]
        const door = p.door && p.door[0] < z0 && p.door[0] > z1 ? p.door : null
        sheeted(paint, [x, TALL / 2, m], right, UP, W, TALL, (u, v) => tone(m + right[2] * (u - 0.5) * W, v * TALL), { cells: [Math.max(2, Math.round(W * 4)), 16], shift: [r(0, 4), r(0, 4)] })
        if (door) {
          const [at, w, h] = door
          for (const q of both) {
            const [a, b] = q > 0 ? [z0, at + w / 2 + 0.3] : [at - w / 2 - 0.3, z1]
            wainscot(y, right[2] > 0 ? [x, 0, b] : [x, 0, a], right[2] > 0 ? [x, 0, a] : [x, 0, b], out, 1.15, { of: "bkPatina", tone: mul(PAINT, 0.62), r, lamps, rail: DADO, every: 1 })
            if (a - b > 0.9) shaped(y, [x, 1.36, (a + b) / 2], right, a - b - 0.62, 2.3)
          }
          const c: P3 = [x, 0, at]
          oakDoors(y, add(c, out, 0.03), right, w, h, { r, lamp: 0.85 })
          cased(y, c, right, w / 2 + 0.01, h, GRAND, { tint: mul(LEAF, 0.8) })
          // The tree that grows round until it closes, over the meeting of the leaves.
          treeCrest(y, add(add(c, UP, h * 0.62), out, 0.075), right, 0.56)
          continue
        }
        wainscot(y, add(o, right, -W / 2), add(o, right, W / 2), out, 1.15, { of: "bkPatina", tone: mul(PAINT, 0.62), r, lamps, rail: DADO, every: 2 })
        if (W < 1.2) continue
        shaped(y, [x, 1.36, m], right, W - 0.78, 2.38)
        const art = p.art.find(([zed]) => Math.abs(zed - m) < 0.6)
        if (art?.[1] === "picture") picture(y, art[2] as Canvas, [x, 2.46, m], right, 0.98, 1.46, CANVAS[art[2] as Canvas][3] > CANVAS[art[2] as Canvas][2] * 1.8 ? [0.16, 0.9] : [0, 1])
        if (art?.[1] === "tapestry") tapestry(y, art[2] as Canvas, add([x, 3.82, m], out, 0.02), right, 1.42, 2.86, r)
      }
      for (const zed of posts) {
        const near = lamps.filter(([a]) => Math.abs(a - zed) < 0.1).map(([a, h]): P2 => [a, h])
        fluted(y, [x, 0, zed], right, 0.4, TALL - 0.62, { foot: 1.15, worn: 0.26, gilt: 1.45, tone: [0.185, 0.215, 0.205], base: mul(PAINT, 0.5), lamps: near.map(([a, h]): P2 => [a, h + 0.25]), along: zed })
        // A console over each, carrying the cornice.
        slab(y.of("bkCarved"), [Math.min(x, x - p.side * 0.16), TALL - 0.62, zed - 0.21], [Math.max(x, x - p.side * 0.16), TALL - 0.4, zed + 0.21], mul(SLATE, 1.3), { skip: "t" })
        foil(y.of("bkGilt"), [x - p.side * 0.165, TALL - 0.42, zed], out, DOWN, 0.36, 0.3, mul(BRONZE, 1.7))
        if (near.length) lustre(y, ctx, [x - p.side * 0.17, 2.2, zed], out, r, { arms: 5, size: 1.05, glow: 1.5, rich: true })
      }
      shelf(y, [x, TALL - 0.55, 0], [x, TALL - 0.55, -LONG], out, { h: 0.5, tone: mul(SLATE, 1.5), vine: true })
    }, p.fires)
  }
)
// Boughs that climb both sides of a door and meet over it, carved as if they had grown there.
function boughs(y: Yard, zed: number, r: Rand, { foot = 1.62, crown = 3.74 }: { foot?: number; crown?: number } = {}) {
  const s = y.of("bhBough")
  const bark = (f: number, a: number, p: P3): P3 => mul(lerp3([0.7, 0.7, 0.66], [3.3, 3.2, 2.8], step(0.42, 0.72, lumps(p[0] * 7, p[1] * 7, 3))), (0.2 + 0.8 * step(-0.4, 1, Math.sin(a * TAU))) * (0.6 + 0.4 * step(0, 0.7, p[1])))
  const twig = (from: P3, way: P3, long: number, w: number, deep: number) => {
    const pts: P3[] = [from]
    let d = way
    const n = 7
    for (let k = 0; k < n; k++) { d = unit(add(add(d, [r(-0.6, 0.6), r(-0.5, 0.5), r(-0.25, 0.25)], 1), UP, 0.08)); const q = add(pts[k], d, long / n); q[2] = Math.max(zed + 0.03, Math.min(zed + 0.4, q[2])); q[1] = Math.min(q[1], 4.02); pts.push(q) }
    tube(s, curve(pts, deep ? 14 : 9), (f) => w * (1.05 - 0.92 * f), bark, { sides: deep ? 5 : 4, caps: false })
    if (deep > 0) for (const k of [2, 4, 5]) twig(pts[k], unit(add(sub(pts[k + 1], pts[k]), [r(-0.2, 0.2), r(-0.2, 0.2), 0.02], 1)), long * r(0.35, 0.7), w * (0.85 - k / 9), deep - 1)
  }
  for (const i of both) {
    const spine = curve([[foot, 0, 0], [foot - 0.16, 0.55, 0], [foot + 0.14, 1.25, 0], [foot - 0.1, 2.0, 0], [foot - 0.2, 2.65, 0], [foot - 0.72, 3.36, 0], [foot - 1.24, crown - 0.08, 0], [0, crown, 0]].map(([a, b, c]): P3 => [a * i, b, c + zed]), 64)
    for (let k = 0; k < 19; k++) {
      const [phase, turns, big] = [(k / 12) * TAU * 2.4 + r(-0.3, 0.3), (k % 2 ? 1 : -1) * r(1.3, 3), k < 4]
      const stop = big ? 64 : Math.round(r(38, 60))
      const pts = spine.slice(0, stop + 1).map((p, j): P3 => {
        const f = j / 64
        const t = unit(sub(spine[Math.min(64, j + 1)], spine[Math.max(0, j - 1)]))
        const n: P3 = [t[1], -t[0], 0]
        const a = phase + f * turns * TAU
        const w = lerp(0.27, 0.14, f) * (0.55 + 0.75 * lumps(f * 5 + k * 3, k, i + 2))
        const q = add(p, n, Math.cos(a) * w)
        return [q[0], Math.max(0, q[1]), zed + 0.13 + Math.sin(a) * 0.09 + (big ? 0.03 : 0)]
      })
      const girth = big ? r(0.046, 0.07) : k < 12 ? r(0.018, 0.034) : r(0.006, 0.012)
      tube(s, pts, (f) => girth * (1.15 - 0.62 * f) * (1 + 0.22 * Math.sin(f * 40 + k)), bark, { sides: big ? 9 : k < 12 ? 6 : 4, caps: false })
      for (let t = 0; t < (big ? 4 : k < 12 ? 5 : 1); t++) {
        const j = Math.round(r(16, stop - 3))
        const away: P3 = [pts[j][0] - spine[j][0] + i * r(0.02, 0.3), pts[j][1] - spine[j][1] + r(-0.05, 0.25), 0.03]
        twig(pts[j], unit(away), r(0.3, 0.8), big ? girth * 0.3 : girth * 0.45, big ? 2 : 1)
      }
    }
    // Roots knotted at the foot.
    for (let k = 0; k < 11; k++) {
      const c: P3 = [i * (foot + r(-0.1, 0.1)), r(0.02, 0.18), zed + r(0.08, 0.2)]
      const pts = Array.from({ length: 6 }, (_, j): P3 => { const a = r(0, TAU); const q = 0.12 + 0.05 * j; return [Math.max(-2.12, Math.min(2.12, c[0] + Math.cos(a) * q)), Math.max(0.01, c[1] + Math.abs(Math.sin(a)) * q * 0.9), Math.max(zed + 0.03, c[2] + Math.sin(a * 1.7) * 0.12)] })
      tube(s, curve(pts, 22), (f) => 0.034 * (1.1 - f * 0.7), bark, { sides: 6, caps: false })
    }
  }
  treeCrest(y, [0, crown + 0.02, zed + 0.16], X, 0.3, { of: "bhBough", tone: [1.3, 1.08, 0.84], plate: false })
}
const bhCorridorEnd = defineBuilder(z.object({ width: num(1, 4), height: num(1, 4) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const zed = -LONG
    const lamps: P2[] = [[-1.76, 3.15], [1.76, 3.15]]
    // The paint by a flame turns amber, and takes it in licks and patches.
    const tone = (x: number, h: number): P3 => {
      const c = warmed(mul(PAINT, (0.3 + 0.3 * lumps(x * 0.9, h * 0.9, 11)) * (0.6 + 0.4 * step(0, 0.9, h)) * (1 - 0.35 * step(3.3, 4.5, h))), x, h, lamps, 0.34 + 0.4 * lumps(x * 5, h * 3.5, 21), 0.6 + 4 * lumps(x * 7 + 3, h * 5, 23) ** 1.6)
      const near = Math.max(...lamps.map(([a, b]) => Math.exp(-(((x - a) / 0.75) ** 2) - ((h - b) / 1) ** 2)))
      const lick = 1 + near * (1.9 * lumps(x * 10, h * 6.5, 27) ** 1.5 - 0.62)
      return [c[0] * lick, c[1] * lick * (1 - 0.2 * near), c[2] * lick * (1 - 0.84 * near)]
    }
    sheeted(y.of("bkPatina"), [0, TALL / 2, zed], X, UP, WIDE * 2, TALL, (u, v) => tone((u - 0.5) * WIDE * 2, v * TALL), { cells: [96, 92] })
    const [w, h, rise, J] = [p.width, p.height, 0.3, 0.3]
    const stone: P3 = [0.4, 0.42, 0.34]
    const block = y.of("bkPatina")
    for (const i of both) {
      wainscot(y, [i > 0 ? w / 2 + J : -WIDE, 0, zed], [i > 0 ? WIDE : -w / 2 - J, 0, zed], Z, 1.15, { of: "bkPatina", tone: mul(PAINT, 0.62), r, lamps, rail: DADO })
      shaped(y, [i * 1.74, 1.36, zed], X, 0.74, 2.5)
      lustre(y, ctx, [i * 1.76, 2.95, zed + 0.05], Z, r, { arms: 5, size: 0.95, glow: 0, halo: 0.42, tone: mul(LEAF, 0.4) })
      // The wall burns white behind the candles, then gold, and is dark again an arm's length off.
      glowOn(ctx, [i * 1.76, 3.2, zed], Z, 2.2, "bhBlaze", -0.036)
      glowOn(ctx, [i * 1.76, 3.2, zed], Z, 0.8, "bhCore", -0.032)
      // And a little of it hangs in the air before the frame.
      glowOn(ctx, [i * 1.76, 3.2, zed], Z, 1.1, "bhGlow", 0.26)
      // Flat stained jambs, a worn bead down their inner edge.
      const [x0, x1] = i > 0 ? [w / 2, w / 2 + J] : [-w / 2 - J, -w / 2]
      slab(block, [x0, 0, zed], [x1, h + 0.12, zed + 0.13], (q) => mul(stone, (0.45 + 0.75 * lumps(q[0] * 3 + i, q[1] * 1.6, 7)) * (0.45 + 0.55 * step(0, 0.7, q[1]))), { skip: "nb" })
    }
    // Two leaves under a low swept arch, in a case of pale stone, on a stone sill.
    oakDoors(y, [0, 0.05, zed + 0.02], X, w, h - 0.05, { r, rise })
    const R = ((w / 2) ** 2 + rise ** 2) / (2 * rise)
    const head = (x: number) => h + rise - R + Math.sqrt(Math.max(0, R * R - x * x))
    // The hood over it swells at the middle and sweeps out flat at both ends.
    const reach = w / 2 + J + 0.1
    const hood = (x: number) => h + 0.07 + (rise + 0.05) * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.abs(x) / reach)))
    const span = (u: number) => (u - 0.5) * w
    block.sheet(20, 3, (u, v) => [span(u), lerp(head(span(u)), hood(span(u)) + 0.04, v), zed + 0.13], (u, v) => [span(u) + 7, v * 0.2 + span(u) * 0.1], (u, v) => mul(stone, (0.5 + 0.7 * lumps(u * 5, v * 0.6, 2)) * (0.75 + 0.25 * v)))
    block.sheet(20, 1, (u, v) => [span(u), head(span(u)), zed + 0.13 * v], (u, v) => [span(u) + 3, v * 0.13], (_, v) => mul(stone, 0.4 + 0.4 * v))
    ringed(y, [[w / 2, 0.05, zed + 0.13], ...Array.from({ length: 25 }, (_, k): P3 => { const x = lerp(w / 2, -w / 2, k / 24); return [x, head(x), zed + 0.13] }), [-w / 2, 0.05, zed + 0.13]], Z, { from: [-0.08, -0.004], strips: [[0.012, 0, "plain", mul(stone, 0.6)], [0.022, 0.026, "plain", mul(stone, 1.15)], [0.006, 0.05, "plain", mul(stone, 0.7)], [0, 0.056, "plain", mul(stone, 0.45)]] }, { smooth: true, stone: [1, 1, 1] }, true)
    ringed(y, Array.from({ length: 33 }, (_, k): P3 => { const x = lerp(reach, -reach, k / 32); return [x, hood(x), zed + 0.13] }), Z, { from: [-0.12, -0.01], strips: [[0.012, 0, "plain", mul(stone, 0.5)], [0.02, 0.03, "plain", stone], [0.012, 0.04, "plain", mul(stone, 0.4)], [0.05, 0.075, "leaf", mul(stone, 0.95)], [0.085, 0.085, "plain", stone], [0.088, 0.12, "egg", mul(stone, 0.9)], [0.1, 0.128, "plain", mul(stone, 1.1)], [0.1, 0.15, "plain", mul(stone, 0.8)], [-0.12, 0.165, "plain", mul(stone, 0.4)]] }, { smooth: true, stone: [1, 1, 1] }, true)
    slab(y.of("bkMarble"), [-w / 2 - 0.36, 0, zed], [w / 2 + 0.36, 0.05, zed + 0.42], (q) => mul([0.62, 0.6, 0.5], q[1] > 0.01 ? 0.9 : 0.4), { skip: "bn" })
    boughs(y, zed + 0.13, r)
    shelf(y, [-WIDE, TALL - 0.55, zed], [WIDE, TALL - 0.55, zed], Z, { h: 0.5, tone: mul(SLATE, 1.5), vine: true })
  })
})
// The near end: a plain oak door standing open on the stairs.
const bhCorridorSouth = defineBuilder(z.object({ width: num(0.5, 3), height: num(1, 4) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const back: P3 = [0, 0, -1]
    const right = cross(UP, back)
    const [w, h] = [p.width, p.height]
    const tone = (x: number, v: number) => mul(PAINT, (0.5 + 0.35 * lumps(x, v, 7)) * (0.6 + 0.4 * step(0, 0.9, v)))
    const flat = (x0: number, x1: number, h0: number, h1: number) => sheeted(y.of("bkPatina"), [(x0 + x1) / 2, (h0 + h1) / 2, 0], right, UP, x1 - x0, h1 - h0, (u, v) => tone(lerp(x1, x0, u), lerp(h0, h1, v)), { cells: [6, 10] })
    flat(-WIDE, -w / 2, 0, TALL)
    flat(w / 2, WIDE, 0, TALL)
    flat(-w / 2, w / 2, h, TALL)
    for (const i of both) {
      wainscot(y, [i > 0 ? WIDE : -w / 2 - 0.26, 0, 0], [i > 0 ? w / 2 + 0.26 : -WIDE, 0, 0], back, 1.15, { of: "bkPatina", tone: mul(PAINT, 0.62), r, rail: DADO })
      shaped(y, [i * 1.52, 1.36, 0], right, 0.92, 2.3)
      // The landing beyond.
      sheeted(y.of("bkPatina"), [i * (w / 2 + 0.1), 1.3, 0.8], [0, 0, i], UP, 1.7, 2.8, mul(PAINT, 0.2))
    }
    cased(y, [0, 0, 0], right, w / 2, h, CASING, { stone: [0.56, 0.58, 0.5] })
    carving(y, "rinceau", [0, h + 0.62, -0.03], right, UP, 1.3, 0.46)
    sheeted(y.of("bkPatina"), [0, h + 0.05, 0.8], X, Z, w + 0.3, 1.7, mul(PAINT, 0.12))
    // Its leaf, thrown back.
    const way = unit([0.34, 0, 0.94])
    const face = cross(way, UP)
    const hinge: P3 = [-w / 2 + 0.02, 0, 0.28]
    plate(y.of("bkWalnut"), add(add(hinge, way, w / 2), UP, h / 2), way, UP, w, h, (u, v) => [v * h, u * w], mul(OAK, 0.8), [2, 4])
    for (const [m, t] of [[0.55, 0.7], [1.5, 0.9]] as const) run(y, around(add(add(add(hinge, way, w / 2), UP, m), face, 0.01), way, UP, w - 0.36, t), { from: [0, 0], strips: [[0.02, 0.01, "plain", OAK], [0.01, 0.05, "plain", mul(OAK, 1.4)], [0, 0.06, "plain", OAK]] })
    shelf(y, [WIDE, TALL - 0.55, 0], [-WIDE, TALL - 0.55, 0], back, { h: 0.5, tone: mul(SLATE, 1.5), vine: true })
  })
})
// Plaster in deep frames between beams, a rose in each.
const bhCorridorCeiling = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y) => {
    const s = y.of("bkPlaster")
    sheeted(s, [0, TALL, -LONG / 2], X, Z, WIDE * 2, LONG, (_, v) => mul([0.3, 0.38, 0.37], 0.7 + 0.4 * lumps(v * 20, 1)), { cells: [4, 24] })
    for (const zed of POSTS) {
      slab(y.of("bkWalnut"), [-WIDE, TALL - 0.17, zed - 0.19], [WIDE, TALL, zed + 0.19], mul(OAK, 0.8), { skip: "tew" })
      run(y, straight([-WIDE, TALL - 0.172, zed - 0.12], [WIDE, TALL - 0.172, zed - 0.12], DOWN, Z), { from: [0, 0], strips: [[0.012, 0.004], [0.012, 0.236, "guilloche"], [0, 0.24]] }, { tint: mul(BRONZE, 1.4) })
    }
    const edges = [0, ...POSTS, -LONG]
    for (let i = 0; i + 1 < edges.length; i++) {
      const [z0, z1] = [edges[i] - (i ? 0.19 : 0), edges[i + 1] + 0.19]
      const [m, d] = [(z0 + z1) / 2, z0 - z1]
      if (d < 0.7) continue
      run(y, around([0, TALL, m], X, Z, WIDE * 2 - 1.2, d - 0.44), { from: [0, 0], strips: [[0.03, 0.01], [0.045, 0.045, "bead"], [0.07, 0.1, "leaf"], [0.07, 0.13], [0, 0.18]] }, { tint: mul(BRONZE, 1.4) })
      medal(y, "sun", [0, TALL - 0.02, m], X, Z, 0.42, mul(LEAF, 0.8))
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) medal(y, "rose", [a * (WIDE - 0.92), TALL - 0.015, m + b * (d / 2 - 0.5)], X, Z, 0.16, mul(LEAF, 0.7))
    }
  })
})
// A small lamp hung close under a low ceiling, more glass than gilt.
const bhCrystal = defineBuilder(z.object({ as: held, ring: num(0.5, 12), top: num(1, 14), radius: num(0.2, 2).default(0.55), arms: z.number().int().min(4).max(16).default(10) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [g, c, h, R] = [y.of("bkGilt"), y.of("bkCrystal"), p.ring, p.radius]
    tube(g, Array.from({ length: 13 }, (_, i): P3 => [0, h + 0.62 + (p.top - h - 0.62) * (i / 12), 0]), (f) => 0.012 + 0.006 * Math.abs(Math.sin(f * 38)), LEAF, { sides: 6, caps: false })
    turned(g, [0, h - 0.3, 0], [[0, 0], [0.03, 0.02], [0.05, 0.08], [0.02, 0.13], [0.08, 0.2], [0.11, 0.3], [0.08, 0.38], [0.03, 0.44], [0.028, 0.72], [0.09, 0.8], [0.11, 0.86], [0.03, 0.92]], LEAF, { sides: 14, lobes: 7, depth: 0.12 })
    const hoop = (q: number, up: number) => run(y, Array.from({ length: 25 }, (_, i): Frame => { const a = (-i / 24) * TAU; const d: P3 = [Math.cos(a), 0, Math.sin(a)]; return { o: add([0, h + up, 0], d, q), out: d, up: UP } }), { from: [-0.015, 0], strips: [[0.012, 0], [0.018, 0.02, "bead"], [0.012, 0.05, "vine"], [-0.015, 0.055], [-0.015, 0]] }, { smooth: true })
    hoop(R * 0.6, 0.02)
    hoop(R * 0.24, 0.5)
    const string = (a: P3, b: P3, sag: number, n: number, w: number) => { for (let i = 0; i <= n; i++) { const f = i / n; drop(c, add(add(lerp3(a, b, f), UP, -sag * 4 * f * (1 - f)), UP, w), w, w * 2.2, f * 7 + a[0]) } }
    const tips: P3[] = []
    for (let i = 0; i < p.arms; i++) {
      const a = (i / p.arms) * TAU
      const d: P3 = [Math.cos(a), 0, Math.sin(a)]
      const at = (q: number, up: number): P3 => add([0, h + up, 0], d, q)
      const tip = at(R, i % 2 ? 0.1 : 0.02)
      tube(g, curve([at(0.05, 0), at(R * 0.45, -0.12), at(R * 0.8, -0.1), tip], 8), (f) => 0.012 - 0.004 * f, LEAF, { sides: 5, caps: false })
      taper(y, ctx, tip, r, { high: 0.13, halo: 0.3, size: 0.05, pan: 0.038 })
      for (let k = 0; k < 4; k++) { const b = (k / 4) * TAU + a; drop(c, add(tip, [Math.cos(b), 0, Math.sin(b)], 0.034), 0.01, 0.075, b) }
      drop(c, add(tip, UP, -0.04), 0.016, 0.13, a)
      tips.push(tip)
    }
    tips.forEach((t, i) => string(add(t, UP, -0.015), add(tips[(i + 1) % p.arms], UP, -0.015), 0.09, 7, 0.01))
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU
      const d: P3 = [Math.cos(a), 0, Math.sin(a)]
      string(add([0, h + 0.5, 0], d, R * 0.24), add([0, h + 0.06, 0], d, R * 0.6), 0.05, 9, 0.011)
      string(add([0, h + 0.02, 0], d, R * 0.58), add([0, h - 0.3, 0], d, 0.05), 0.07, 9, 0.011)
      drop(c, add([0, h + 0.5, 0], d, R * 0.25), 0.012, 0.1, a)
      drop(c, add([0, h + 0.02, 0], d, R * 0.62), 0.013, 0.12, a)
    }
    drop(c, [0, h - 0.28, 0], 0.04, 0.17, 0.4)
  })
})
// Herringbone oak, waxed for a century, between dark boards along the walls.
const bhOakFloor = defineBuilder(z.object({ fires: FIRES, x0: num(-60, 60), x1: num(-60, 60), z0: num(-60, 60), z1: num(-60, 60), dark: z.array(z.tuple([num(-60, 60), num(-60, 60), num(0, 10), num(0, 1)])).max(80).default([]), warm: z.array(z.tuple([num(-60, 60), num(-60, 60), num(0, 6)])).max(40).default([]), tone: z.tuple([num(0, 3), num(0, 3), num(0, 3)]).default([0.38, 0.205, 0.125]) }).strict(), (ctx, p) => {
  yard(ctx, (y) => {
    const pool = pooled(p.dark)
    const shade = (x: number, zed: number): P3 => {
      const k = pool(x, zed) * (0.62 + 0.38 * step(0, 0.7, Math.min(x - p.x0, p.x1 - x))) * (0.5 + 0.75 * lumps(x * 1.5, zed * 1.5, 3)) * (0.62 + 0.76 * lumps(x * 6.5, zed * 6.5, 9))
      const glow = Math.min(1, p.warm.reduce((t, [a, b, q]) => t + Math.exp(-(((x - a) ** 2 + (zed - b) ** 2) / (q * q || 1))), 0))
      return [k * (1 + 0.9 * glow), k * (1 + 0.5 * glow), k * (1 + 0.15 * glow)]
    }
    const [W, L, e] = [p.x1 - p.x0, p.z1 - p.z0, 0.3]
    const put = (name: string, x0: number, x1: number, z0: number, z1: number, tone: P3, turn = false) => plate(y.of(name), [(x0 + x1) / 2, 0.004, (z0 + z1) / 2], X, [0, 0, -1], x1 - x0, z1 - z0, (u, v) => (turn ? [v * (z1 - z0), u * (x1 - x0)] : [u * (x1 - x0), v * (z1 - z0)]), (u, v) => { const c = shade(lerp(x0, x1, u), lerp(z1, z0, v)); return [tone[0] * c[0], tone[1] * c[1], tone[2] * c[2]] }, [Math.max(1, Math.round((x1 - x0) * 5)), Math.max(1, Math.round((z1 - z0) * 5))])
    put("bhParquet", p.x0 + e, p.x1 - e, p.z0 + e, p.z1 - e, p.tone as P3)
    const edge = mul(p.tone as P3, 0.42)
    put("bhParquet", p.x0, p.x0 + e, p.z0, p.z1, edge)
    put("bhParquet", p.x1 - e, p.x1, p.z0, p.z1, edge)
    put("bhParquet", p.x0 + e, p.x1 - e, p.z0, p.z0 + e, edge)
    put("bhParquet", p.x0 + e, p.x1 - e, p.z1 - e, p.z1, edge)
    void [W, L]
  }, p.fires)
})
// A long carpet down the middle, fringed at its ends.
const bhLongRug = defineBuilder(z.object({ fires: FIRES, width: num(0.4, 6), length: num(0.5, 40), warm: z.array(z.tuple([num(-60, 60), num(-60, 60), num(0, 6)])).max(40).default([]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("bhRunner")
    const [w, L] = [p.width, p.length]
    const lift = (u: number, v: number) => 0.016 + 0.006 * lumps(u * 3, v * L * 1.2, 2)
    s.sheet(8, Math.round(L * 3), (u, v) => [(u - 0.5) * w, lift(u, v), L / 2 - v * L], (u, v) => [u, (v * L) / (w * 1.333)], (u, v) => mul([0.62, 0.6, 0.58], (0.4 + 0.5 * lumps(u * 2, v * L * 0.7, 5) + 0.35 * lumps(u * 11, v * L * 5, 8)) * (1 + 0.6 * Math.min(1, p.warm.reduce((t, [a, b, q]) => t + Math.exp(-((((u - 0.5) * w - a) ** 2 + (L / 2 - v * L - b) ** 2) / (q * q || 1))), 0)))))
    const g = y.of("wyrmDry")
    for (const e of both) for (let i = 0; i < 90; i++) { const x = ((i + 0.5) / 90 - 0.5) * w; const z0 = e * (L / 2 - 0.01); g.tri([x - 0.007, 0.018, z0], [x + 0.007, 0.018, z0], [x + r(-0.02, 0.02), 0.009, z0 + e * r(0.06, 0.1)], [0, 0], [0.02, 0], [0, 0.1], mul([0.6, 0.5, 0.34], r(0.6, 1.1))) }
  }, p.fires)
})

// The kit's candle stand, in a gilt that stays gold this near its own flames.
const bhTorchere = defineBuilder(BLACKTHORN.bkTorchere.params, (ctx, p) => BLACKTHORN.bkTorchere.build({ ...ctx, mat: (name) => ctx.mat(name === "bkGilt" ? "bhBrass" : name) }, p))
// Cold air that hangs across the end of a passage, in sheets one behind another.
const bhHaze = defineBuilder(z.object({ cards: z.array(z.tuple([vec3, num(0.2, 20), num(0.2, 12)])).max(12) }).strict(), (ctx, p) => {
  if (!disc) disc = new PlaneGeometry(1, 1)
  for (const [o, w, h] of p.cards) ctx.b.add(disc, ctx.mat("bhMist"), M4(o[0], o[1], o[2], 0, w, h, 1), { uv: "keep", skipSight: true })
})

export const BLACKTHORN_HOUSE = { bhHaze, bhTorchere,  bhStair, bhGallery, bhHallSide, bhHallNorth, bhHallSouth, bhVault, bhMarbleFloor, bhCorridorSide, bhCorridorEnd, bhCorridorSouth, bhCorridorCeiling, bhCrystal, bhOakFloor, bhLongRug }
