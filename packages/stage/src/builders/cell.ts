import * as THREE from "three"
import { z } from "zod"
import { M4 } from "../kit/geometry"
import { add, dye, grey, lerp, lerp3, mul, type P2, type P3, sub, timber, turned, unit, UP } from "./fair"
import { type Arch, type Face, gapOf, on } from "./quayside"
import { type BuildCtx, defineBuilder, num, vec2, vec3 } from "./types"
import { held, hold, seen } from "./wild"
import { cask, clamp01, cross, curve, flame, jug, len, lump, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// The watchhouse cell of Kordavos as Opus 5.6 builds it: an undercroft of big damp stones under black oak, cut in two by a
// riveted grille. `as` keeps the solids of the part a piece stands in for. Dressed by asset-library/alternatives/cell.ts.

const TAU = Math.PI * 2
const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
type Tint = P3 | ((p: P3) => P3)
type Rand = BuildCtx["rand"]
const whole = (r: Rand, a: number, b: number) => Math.floor(r(a, b + 1))
const tinted = (t: Tint) => (typeof t === "function" ? t : () => t)

// ── Stone ────────────────────────────────────────────────────────────────────
const GRANITE = ["#8c8c8a", "#7b7e80", "#989690", "#6c7176", "#83807a", "#a09d97"].map((c) => dye(c, 1.5))
const MOSS: P3 = [0.105, 0.125, 0.052]
type Plane = { o: P3; x: P3; y: P3; n: P3 }
const plane = (f: Face): Plane => ({ o: f.o, x: f.right, y: UP, n: f.out })
const lie = (f: Plane, u: number, v: number, q = 0): P3 => add(add(add(f.o, f.x, u), f.y, v), f.n, q)

// One big stone, its arrises rounded off by hands, damp and years, and its face never quite flat.
function stone(s: Soup, f: Plane, [u0, v0, u1, v1]: number[], tone: Tint, r: Rand, { q = 0, soft = 0.022, rough = 0.007, cell = 0.13, joint = 0.005, chips = 0, dip = (_: P3): number => 0, put = (u: number, v: number, h: number): P3 => lie(f, u, v, h) } = {}) {
  const [w, h] = [u1 - u0 - joint * 2, v1 - v0 - joint * 2]
  if (w < 0.04 || h < 0.04) return
  const c = Math.min(soft, w * 0.2, h * 0.2)
  const cuts = (L: number) => Math.max(1, Math.min(14, Math.round((L - c * 2) / cell))) + 4
  const [nu, nv] = [cuts(w), cuts(h)]
  // Two rows of the grid at each edge carry the round.
  const at = (t: number, n: number, L: number) => { const i = Math.round(t * n); return i < 2 ? i * c * 0.45 : i > n - 2 ? L - (n - i) * c * 0.45 : c + ((L - c * 2) * (i - 2)) / (n - 4) }
  const fall = (t: number, n: number) => { const i = Math.min(Math.round(t * n), n - Math.round(t * n)); return [1, 0.36, 0][Math.min(2, i)] }
  const k = r(0, 60)
  const lean = [r(-1, 1) * rough, r(-1, 1) * rough]
  const [ou, ov] = [r(0, 5), r(0, 5)]
  const chip = [r(), r(), r(), r()].map((x) => (x < 0.3 ? r(0.6, 1.6) : 0.2))
  const shade = tinted(tone)
  const spot = (u: number, v: number): P3 => {
    let [a, b] = [at(u, nu, w), at(v, nv, h)]
    const out = Math.max(fall(u, nu), fall(v, nv))
    if (chips) {
      // Its outline wanders in from the line it was cut to.
      const bite = lumps((u0 + a) * 9 + k, (v0 + b) * 9, k) * chips
      a += (u < 0.5 ? 1 : -1) * bite * fall(u, nu)
      b += (v < 0.5 ? 1 : -1) * bite * fall(v, nv)
    }
    // A knocked corner lets the face fall away toward it.
    const near = [[0, 0], [w, 0], [w, h], [0, h]].reduce((t, [x, y], i) => t + chip[i] * Math.max(0, 1 - Math.hypot(a - x, b - y) / 0.085), 0)
    const [U, V] = [u0 + joint + a, v0 + joint + b]
    const wave = (lumps(a * 3.1 + k, b * 3.1 + k * 0.7) - 0.5) * 2 * rough + lean[0] * (a / w - 0.5) + lean[1] * (b / h - 0.5)
    return put(U, V, q + wave - out * c * 1.15 - near * c * 0.8 - dip(lie(f, U, V)))
  }
  s.sheet(nu, nv, spot, (u, v) => [ou + at(u, nu, w), ov + at(v, nv, h)], (u, v) => { const e = Math.max(fall(u, nu), fall(v, nv)); return mul(shade(spot(u, v)), e > 0.9 ? 0.36 : e > 0.1 ? 1.3 : 1) })
}

type Gap = (v: number) => P2 | null
// Courses of them, broken round the openings, with mortar set back behind.
export function courses(y: Yard, name: string, f: Face, u0: number, u1: number, v0: number, v1: number, r: Rand, { gaps = [] as Gap[], stops = [] as number[], high = [0.3, 0.47] as P2, long = [0.55, 1.15] as P2, q = 0, tone = damp, mortar = 0.07, bend = Infinity } = {}) {
  const s = y.of(name)
  const p = plane(f)
  const runs = (v: number) => {
    const out: P2[] = []
    let from = u0
    for (const [a, b] of gaps.map((g) => g(v)).filter((g): g is P2 => !!g).sort((a, b) => a[0] - b[0])) { if (a > from) out.push([from, a]); from = Math.max(from, b) }
    return from < u1 ? [...out, [from, u1] as P2] : out
  }
  for (let v = v0; v < v1 - 0.05; ) {
    let top = v + r(high[0], high[1])
    if (v1 - top < high[0] * 0.7) top = v1
    const stop = stops.find((e) => e > v + 0.12 && e < top + high[0] * 0.6)
    if (stop) top = stop
    for (const [a, b] of runs(v + 0.02)) for (let u = a; u < b - 0.02; ) {
      let end = u + r(long[0], long[1])
      if (b - end < long[0] * 0.6) end = b
      const base = mul(r.pick(GRANITE), r() < 0.14 ? r(0.6, 0.78) : r(0.84, 1.14))
      stone(s, p, [u, v, end, top], tone(base), r, { q: q + r(-0.012, 0.014), soft: 0.017, joint: 0.002, chips: 0.012, rough: 0.009 })
      u = end
    }
    v = top
  }
  // Mortar, in strips a hand high where the wall is broken and in one piece where it is not. A wall that will be bent round
  // has it cut every `bend` metres.
  const back = (a: number, b: number, v: number, top: number): void => b - a > bend * 1.5 ? (back(a, a + bend, v, top), back(a + bend, b, v, top)) : s.quad(on(f, a, v, q - 0.024), on(f, b, v, q - 0.024), on(f, b, top, q - 0.024), on(f, a, top, q - 0.024), [a, v], [b, v], [b, top], [a, top], grey(mortar))
  if (!gaps.length) return back(u0, u1, v0, v1)
  for (let v = v0; v < v1 - 0.01; v += 0.1) for (const [a, b] of runs(v + 0.05)) back(a, b, v, Math.min(v1, v + 0.1))
}
// Where the wet comes from: up out of the ground, and down the wall from each window.
const LEAKS: P3[] = [[-2.24, 1.8, -4], [1.5, 1.8, 5.4], [-3.6, 2.4, 2.2], [3.6, 2.9, -2]]
const damp = (base: P3) => (p: P3): P3 => {
  const low = step(0, 1.15, p[1] + 0.5 * (lumps(p[0] * 1.6, p[2] * 1.6, 3) - 0.4))
  const run = LEAKS.reduce((t, l) => Math.max(t, p[1] > l[1] ? 0 : (1 - clamp01((Math.hypot(p[0] - l[0], p[2] - l[2]) - 0.1) / 0.55)) * lerp(1, 0.55, l[1] - p[1])), 0)
  const stain = lerp(0.58, 1.12, lumps(p[0] * 0.8 + 3, p[1] * 0.8, p[2] * 0.8))
  const wet = lerp(0.5, 1, low) * (1 - 0.45 * run * lumps(p[0] * 7, p[1] * 0.9, p[2] * 7))
  // Moss on the prisoners' side, in patches. The watch scrubs its own wall.
  const green = step(0.46, 0.64, lumps(p[0] * 2.7 + 9, p[1] * 2.2, p[2] * 2.7)) * Math.max((1 - low) * 1.25, run) * (p[2] < -3 ? 0.25 : 1)
  return lerp3(mul(base, stain * wet), mul(MOSS, 0.7 + lumps(p[0] * 11, p[1] * 11, p[2] * 11)), clamp01(green) * 0.86)
}
const FACES = {
  west: { o: [-3.6, 0, 0], right: [0, 0, -1], out: X } as Face,
  east: { o: [3.6, 0, 0], right: Z, out: [-1, 0, 0] } as Face,
  north: { o: [0, 0, -4], right: X, out: Z } as Face,
  south: { o: [0, 0, 5.4], right: [-1, 0, 0], out: [0, 0, -1] } as Face,
}
// A stone standing proud of a wall on all its sides: a pier's course, a corbel, a sill.
function lump3(s: Soup, f: Face, u0: number, v0: number, u1: number, v1: number, deep: number, base: P3, r: Rand, more: { under?: boolean; over?: boolean; from?: number } = {}) {
  const tone = damp(base)
  const from = more.from ?? 0
  stone(s, plane(f), [u0, v0, u1, v1], tone, r, { q: deep, joint: 0.003 })
  for (const e of [0, 1]) stone(s, { o: on(f, e ? u1 : u0, 0, e ? deep : from), x: mul(f.out, e ? -1 : 1), y: UP, n: mul(f.right, e ? 1 : -1) }, [0, v0, deep - from, v1], tone, r, { joint: 0.003 })
  if (more.under) stone(s, { o: on(f, u0, v0, from), x: f.right, y: f.out, n: [0, -1, 0] }, [0, 0, u1 - u0, deep - from], mul(base, 0.6), r, { joint: 0.003 })
  if (more.over) stone(s, { o: on(f, u0, v1, deep), x: f.right, y: mul(f.out, -1), n: UP }, [0, 0, u1 - u0, deep - from], base, r, { joint: 0.003 })
}

// A round arch of fitted stones over jambs of the same, near flush with the wall, and the reveal behind.
function ringed(s: Soup, f: Face, a: Arch, r: Rand, { ring = 0.2, proud = 0.03, deep = 0.3, stones = 9 } = {}) {
  const R = a.w / 2
  const mid = (R + ring / 2) * Math.PI
  const bent = (u: number, v: number, q: number, k = mid): P3 => { const t = (u / k) * Math.PI; return on(f, a.u - Math.cos(t) * (R + v), a.spring + Math.sin(t) * (R + v), q) }
  const flat = plane(f)
  const shade = (k: number) => damp(mul(r.pick(GRANITE), k * r(0.9, 1.1)))
  for (let k = 0; k < stones; k++) {
    const [u0, u1] = [(k / stones) * mid, ((k + 1) / stones) * mid]
    const tone = shade(1.02)
    stone(s, flat, [u0, 0, u1, ring * (k === (stones - 1) / 2 ? 1.16 : 1)], tone, r, { q: proud, soft: 0.016, joint: 0.002, chips: 0.008, cell: 0.07, put: bent })
    // Its underside, back to the window, and its outer edge down to the wall.
    stone(s, flat, [u0, -deep, u1, proud - 0.012], (q) => mul(tone(q), 0.7), r, { soft: 0.012, joint: 0.002, cell: 0.07, put: (u, v, q) => bent(u, -q, v) })
    const out = ring - 0.004
    for (let j = 0; j < 4; j++) { const [p, q] = [lerp(u0, u1, j / 4), lerp(u0, u1, (j + 1) / 4)]; s.quad(bent(p, out, proud - 0.014), bent(q, out, proud - 0.014), bent(q, out, -0.03), bent(p, out, -0.03), [p, 0], [q, 0], [q, 0.05], [p, 0.05], grey(0.16)) }
  }
  for (const e of [-1, 1]) {
    const n = Math.max(2, Math.round((a.spring - a.foot) / 0.34))
    for (let i = 0; i < n; i++) {
      const u = a.u + e * R
      const far = u + e * (i % 2 ? ring : ring * 1.5)
      lump3(s, f, Math.min(u, far), lerp(a.foot, a.spring, i / n), Math.max(u, far), lerp(a.foot, a.spring, (i + 1) / n), proud, mul(r.pick(GRANITE), r(0.92, 1.08)), r, { from: -deep })
    }
  }
}

// ── Iron ─────────────────────────────────────────────────────────────────────
const RUST: P3 = [0.92, 0.8, 0.7]
export const worn = (k = 1) => (p: P3): P3 => mul(lerp3([1, 0.97, 0.93], [1.06, 0.72, 0.5], step(0.44, 0.72, lumps(p[0] * 6 + 3, p[1] * 6, p[2] * 6))), k * (0.6 + 0.7 * lumps(p[0] * 17, p[1] * 17, p[2] * 17 + 5)))
// A turned piece seen end on, its picture laid flat across it so nothing gathers at the crown.
export function boss(s: Soup, o: P3, n: P3, profile: P2[], tone: P3 | ((f: number, a: number) => P3), sides = 16) {
  const x = unit(cross(Math.abs(n[1]) > 0.9 ? Z : UP, n))
  const y = cross(n, x)
  const m = profile.length - 1
  const shade = typeof tone === "function" ? tone : () => tone
  const [ou, ov] = [o[0] * 3.1 + o[1] * 1.7, o[1] * 2.3 + o[2] * 1.9]
  const at = (v: number) => profile[Math.round(v * m)]
  s.sheet(sides, m, (u, v) => { const [R, h] = at(v); return add(add(add(o, x, Math.cos(u * TAU) * Math.max(R, 1e-4)), y, Math.sin(u * TAU) * Math.max(R, 1e-4)), n, h) }, (u, v) => [ou + Math.cos(u * TAU) * at(v)[0], ov + Math.sin(u * TAU) * at(v)[0]], (u, v) => shade(v, u))
}
export const rivet = (s: Soup, o: P3, n: P3, R: number, tone: P3 = [1.7, 1.55, 1.35]) => boss(s, o, n, [[R, -0.002], [R * 0.95, R * 0.24], [R * 0.78, R * 0.47], [R * 0.45, R * 0.63], [0, R * 0.68]], tone, 14)
// A bar of iron, forged square with its corners knocked off, bright where hands and hammers have found them.
export const bar = (s: Soup, a: P3, b: P3, w: number, t: number, face: P3, r: Rand, k = 1) => squared(s, a, b, w, t, face, r, worn(k), { lit: 1.8 })
// Anything squared, its picture laid round it by the metre.
export function squared(s: Soup, a: P3, b: P3, w: number, t: number, face: P3, r: Rand, tone: (p: P3) => P3, { lit: glint = 1.3, chamfer = Math.min(w, t) * 0.2, seg = 0.3, from = 0 } = {}) {
  const L = len(sub(b, a))
  const along = unit(sub(b, a))
  const side = unit(cross(face, along))
  const front = unit(cross(along, side))
  const c = chamfer
  const [x, y] = [w / 2, t / 2]
  const ring: P2[] = [[-x, -y + c], [-x, y - c], [-x + c, y], [x - c, y], [x, y - c], [x, -y + c], [x - c, -y], [-x + c, -y]]
  const n = Math.max(1, Math.round(L / seg))
  const v0 = r(0, 5)
  const at = (i: number, q: P2) => add(add(lerp3(a, b, i / n), side, q[0]), front, q[1])
  let g = from
  for (let i = 0; i < 8; i++) {
    const [p, q] = [ring[i], ring[(i + 1) % 8]]
    const wide = Math.hypot(q[0] - p[0], q[1] - p[1])
    const lit = i % 2 ? glint : 1
    for (let j = 0; j < n; j++) {
      const [A, B, C, D] = [at(j, q), at(j, p), at(j + 1, p), at(j + 1, q)]
      s.quad(A, B, C, D, [g + wide, v0 + (L * j) / n], [g, v0 + (L * j) / n], [g, v0 + (L * (j + 1)) / n], [g + wide, v0 + (L * (j + 1)) / n], mul(tone(A), lit), mul(tone(B), lit), mul(tone(C), lit), mul(tone(D), lit))
    }
    g += wide
  }
  for (const [j, flip] of [[0, true], [n, false]] as const) {
    const pts = ring.map((q) => at(j, q))
    for (let i = 1; i < 7; i++) s.tri(pts[0], pts[flip ? i : i + 1], pts[flip ? i + 1 : i], [0, 0], [w, 0], [w, t], mul(tone(pts[0]), 0.9))
  }
}
// A plate cut to a shape, anticlockwise from the front, its edge filed to a bevel. The middle must see every corner.
export function plate(s: Soup, f: Plane, ring: P2[], thick: number, tone: Tint, bevel = 0.004, mid: P2 = [0, 0]) {
  const shade = tinted(tone)
  const n = ring.length
  const inner = ring.map(([u, v]): P2 => { const d = Math.hypot(u - mid[0], v - mid[1]) || 1; return [u - ((u - mid[0]) / d) * bevel, v - ((v - mid[1]) / d) * bevel] })
  const put = (q: P2, h: number) => lie(f, q[0], q[1], h)
  const c = put(mid, thick)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const [a, b, d, e] = [put(inner[i], thick), put(inner[j], thick), put(ring[j], thick - bevel), put(ring[i], thick - bevel)]
    s.tri(c, a, b, mid, inner[i], inner[j], shade(c), shade(a), shade(b))
    s.quad(e, d, b, a, ring[i], ring[j], inner[j], inner[i], mul(shade(e), 1.35))
    s.quad(put(ring[i], 0), put(ring[j], 0), d, e, [0, 0], [0.1, 0], [0.1, thick], [0, thick], mul(shade(e), 0.6))
  }
}
// Links hung from `a` to `b`, each turned a quarter from the last.
export function chain(s: Soup, a: P3, b: P3, r: Rand, { long = 0.052, wide = 0.017, thick = 0.0055, sag = 0 } = {}) {
  const pts = Array.from({ length: 25 }, (_, i) => add(lerp3(a, b, i / 24), UP, -sag * 4 * (i / 24) * (1 - i / 24)))
  const L = pts.slice(1).reduce((t, p, i) => t + len(sub(p, pts[i])), 0)
  const n = Math.max(1, Math.round(L / (long * 1.55)))
  const along = (d: number) => { let g = d; for (let i = 0; i < 24; i++) { const k = len(sub(pts[i + 1], pts[i])); if (g <= k) return lerp3(pts[i], pts[i + 1], g / k); g -= k } return pts[24] }
  for (let i = 0; i < n; i++) {
    const [p, q] = [along((L * i) / n), along((L * (i + 1)) / n)]
    const d = unit(sub(q, p))
    const x = unit(cross(Math.abs(d[1]) > 0.8 ? X : UP, d))
    const y = cross(d, x)
    const side = unit(add(mul(x, i % 2 ? 1 : 0.12), y, i % 2 ? 0.12 : 1))
    const o = lerp3(p, q, 0.5)
    tube(s, Array.from({ length: 13 }, (_, k) => { const t = (k / 12) * TAU; return add(add(o, d, Math.cos(t) * long), side, Math.sin(t) * wide * (1 + 0.25 * Math.cos(t) ** 2)) }), thick, mul(RUST, r(0.8, 1.3)), { sides: 5, caps: false })
  }
}
const poured = (ctx: BuildCtx, make: (y: Yard) => void) => { const y = new Yard(ctx); make(y); y.pour() }

// ── The room ─────────────────────────────────────────────────────────────────

// Worn flags with the wet lying in their hollows. Water is a flat sheet a little under the walked face, so it shows only
// where a stone is worn below it and along the joints there.
const cellFloor = defineBuilder(
  z.object({ from: vec2, to: vec2, pools: z.array(z.tuple([num(-50, 50), num(-50, 50), num(0.1, 4), num(0.1, 4)])).max(12).default([]), deep: z.boolean().default(false) }).strict(),
  (ctx, p) => {
    const r = ctx.rand
    const [[x0, z0], [x1, z1]] = [p.from, p.to]
    const wet = (x: number, zed: number) => p.pools.reduce((t, [a, b, c, d]) => Math.max(t, 1 - Math.hypot((x - a) / c, (zed - b) / d)), 0)
    const dip = (q: P3) => { const k = wet(q[0], q[2]); return k > 0 ? step(0, 0.55, k * (0.45 + 1.1 * lumps(q[0] * 1.9 + 5, q[2] * 1.9))) * 0.011 : 0 }
    poured(ctx, (y) => {
      const s = y.of("cellFlag")
      const f: Plane = { o: [0, 0, 0], x: X, y: [0, 0, -1], n: UP }
      let zed = z0
      while (zed < z1 - 0.05) {
        let end = zed + r(0.4, 0.68)
        if (z1 - end < 0.3) end = z1
        for (let x = x0 - r(0, 0.4); x < x1 - 0.02; ) {
          let to = x + r(0.46, 1.12)
          if (x1 - to < 0.4) to = x1
          const base = mul(r.pick(GRANITE), r() < 0.3 ? r(0.42, 0.62) : r(0.72, 1.25))
          const tone = (q: P3) => {
            const edge = Math.min(q[0] - x0, x1 - q[0], q[2] - z0, z1 - q[2])
            const dirt = lerp(0.5, 1, step(0, 0.7, edge + 0.4 * (lumps(q[0] * 2, q[2] * 2) - 0.5)))
            return lerp3(mul(base, dirt * lerp(0.66, 1.1, lumps(q[0] * 1.4, q[2] * 1.4, 2))), mul(MOSS, 0.9), (1 - step(0.02, 0.4, edge)) * step(0.45, 0.7, lumps(q[0] * 3, q[2] * 3, 8)) * 0.7)
          }
          stone(s, f, [x, -end, to, -zed], tone, r, { soft: 0.03, rough: 0.0125, cell: 0.075, joint: r(0.001, 0.006), chips: 0.015, dip })
          x = to
        }
        zed = end
      }
      const bed = y.of("cellGrit")
      // Trodden earth and old straw, packed nearly flush, so a joint is a dark line and not a gutter.
      bed.sheet(60, 80, (u, v) => { const [x, q] = [lerp(x0, x1, u), lerp(z1, z0, v)]; return [x, (p.deep ? -0.024 : -0.0165) + 0.009 * lumps(x * 9, q * 9), q] }, (u, v) => [lerp(x0, x1, u), lerp(z1, z0, v)], (u, v) => grey(0.14 + 0.2 * lumps(u * 30, v * 40)))
      const pool = y.of("cellPool")
      for (const [a, b, c, d] of p.pools) {
        const n = 20
        for (let i = 0; i < n; i++) {
          const [t0, t1] = [(i / n) * TAU, ((i + 1) / n) * TAU]
          const e = (t: number): P3 => [Math.max(x0, Math.min(x1, a + Math.cos(t) * c)), -0.0052, Math.max(z0, Math.min(z1, b - Math.sin(t) * d))]
          pool.tri([a, -0.0052, b], e(t0), e(t1), [a, b], [e(t0)[0], e(t0)[2]], [e(t1)[0], e(t1)[2]], [1, 1, 1])
        }
      }
    })
  }
)

const windowed = z.object({ u: num(-10, 10), w: num(0.3, 3), foot: num(0, 5), spring: num(0, 5) }).strict()
// One of the four walls, by its side of the room, with an arched window or a door in it.
const cellWall = defineBuilder(
  z.object({ side: z.enum(["north", "south", "east", "west"]), from: num(-10, 10), to: num(-10, 10), high: num(1, 8).default(3.45), window: windowed.optional(), door: z.object({ u: num(-10, 10), w: num(0.5, 2), high: num(1, 3) }).strict().optional(), haze: z.boolean().default(false) }).strict(),
  (ctx, p) => {
    const r = ctx.rand
    const f = FACES[p.side]
    poured(ctx, (y) => {
      const w = p.window
      const d = p.door
      const gaps: Gap[] = []
      const stops: number[] = []
      if (w) { gaps.push(gapOf(w)); stops.push(w.foot) }
      if (d) { gaps.push((v) => (v < d.high ? [d.u - d.w / 2 - 0.17, d.u + d.w / 2 + 0.17] : null)); stops.push(d.high) }
      courses(y, "cellStone", f, p.from, p.to, 0, p.high, r, { gaps, stops })
      if (w) {
        const s = y.of("cellStone")
        ringed(s, f, w, r)
        lump3(s, f, w.u - w.w / 2 - 0.24, w.foot - 0.16, w.u + w.w / 2 + 0.24, w.foot, 0.1, mul(GRANITE[1], 0.95), r, { over: true, under: true, from: -0.28 })
        // The night outside, over the roofs of the lower city.
        const sky = y.of("cellNight")
        // Moonlight standing in the damp air before it.
        if (p.haze) { const [x, h, q] = on(f, w.u + 0.1, (w.foot + w.spring) / 2, 0.45); ctx.b.add(new THREE.PlaneGeometry(1, 1), ctx.mat("cellHaze"), M4(x, h, q, Math.atan2(f.out[0], f.out[2]), 3.1, 3.3, 1), { uv: "keep", skipSight: true }) }
        const [a, b, top] = [w.u - w.w / 2 - 0.02, w.u + w.w / 2 + 0.02, w.spring + w.w / 2 + 0.02]
        sky.quad(on(f, a, w.foot, -0.28), on(f, b, w.foot, -0.28), on(f, b, top, -0.28), on(f, a, top, -0.28), [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1])
        // Bars let into the stone, with two flats across and a rivet at each crossing.
        const iron = y.of("cellIron")
        const n = Math.round(w.w / 0.17)
        const topAt = (u: number) => w.spring + Math.sqrt(Math.max(0, (w.w / 2) ** 2 - (u - w.u) ** 2))
        for (let i = 1; i < n; i++) {
          const u = w.u - w.w / 2 + (w.w * i) / n
          tube(iron, [on(f, u, w.foot, -0.12), on(f, u, topAt(u), -0.12)], 0.013, worn()([u, 1, 0]), { sides: 8, caps: false })
          for (const v of [lerp(w.foot, w.spring, 0.42), w.spring + 0.02]) rivet(iron, on(f, u, v, -0.095), f.out, 0.012)
        }
        for (const v of [lerp(w.foot, w.spring, 0.42), w.spring + 0.02]) bar(iron, on(f, w.u - w.w / 2, v, -0.105), on(f, w.u + w.w / 2, v, -0.105), 0.045, 0.02, f.out, r)
      }
      if (d) doorway(y, f, d, r)
    })
  }
)
// The way out to the guardroom: ledged oak under a stone lintel, shut.
function doorway(y: Yard, f: Face, d: { u: number; w: number; high: number }, r: Rand) {
  const s = y.of("cellStone")
  const [a, b] = [d.u - d.w / 2, d.u + d.w / 2]
  for (const e of [-1, 1]) for (let v = 0; v < d.high - 0.24; ) {
    const top = Math.min(d.high - 0.22, v + r(0.36, 0.52))
    const u = e < 0 ? a : b
    lump3(s, f, Math.min(u, u + e * 0.17), v, Math.max(u, u + e * 0.17), d.high - 0.22 - top < 0.15 ? d.high - 0.22 : top, 0.05, mul(r.pick(GRANITE), 0.9), r, { from: -0.16 })
    v = d.high - 0.22 - top < 0.15 ? d.high : top
  }
  lump3(s, f, a - 0.17, d.high - 0.22, b + 0.17, d.high, 0.06, GRANITE[2], r, { under: true, over: true, from: -0.16 })
  const oak = y.of("cellOak")
  const n = 5
  for (let i = 0; i < n; i++) {
    const u = lerp(a, b, (i + 0.5) / n)
    timber(oak, on(f, u, 0.02, -0.12), on(f, u, d.high - 0.23, -0.12), d.w / n - 0.006, 0.05, f.out, mul([0.62, 0.5, 0.38], r(0.8, 1.15)), r, { hewn: true, wander: 0 })
  }
  oak.quad(on(f, a, 0, -0.15), on(f, b, 0, -0.15), on(f, b, d.high, -0.15), on(f, a, d.high, -0.15), [0, 0], [1, 0], [1, 2], [0, 2], grey(0.02))
  const iron = y.of("cellIron")
  for (const v of [0.34, 1.02, d.high - 0.5]) {
    bar(iron, on(f, a + 0.02, v, -0.088), on(f, b - 0.05, v, -0.088), 0.062, 0.014, f.out, r)
    for (let i = 0; i < n; i++) rivet(iron, on(f, lerp(a, b, (i + 0.5) / n), v, -0.081), f.out, 0.013)
  }
  const ring = on(f, a + 0.14, 1.16, -0.07)
  plate(iron, { o: add(ring, f.out, -0.024), x: f.right, y: UP, n: f.out }, circle(0.05, 12), 0.012, worn())
  tube(iron, Array.from({ length: 17 }, (_, i) => add(add(ring, f.right, Math.sin((i / 16) * TAU) * 0.055), UP, -0.055 + Math.cos((i / 16) * TAU) * 0.055)), 0.008, [1.3, 1.2, 1.1], { sides: 6, caps: false })
}
const circle = (R: number, n: number): P2[] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU) * R, Math.sin((i / n) * TAU) * R])

// Piers up both sides with stepped corbels, tie beams across them on knee braces, and the floor of the room above.
const cellFrame = defineBuilder(
  z.object({ piers: z.array(num(-10, 10)).max(8), beams: z.array(num(-10, 10)).max(8), from: num(-10, 10), to: num(-10, 10), high: num(2, 6).default(3.45) }).strict(),
  (ctx, p) => {
    const r = ctx.rand
    poured(ctx, (y) => {
      const s = y.of("cellStone")
      const oak = y.of("cellOak")
      const iron = y.of("cellIron")
      for (const f of [FACES.west, FACES.east]) {
        const along = (zed: number) => f.right[2] * zed
        // A plinth between the piers, its top worn to a slope.
        for (let u = Math.min(along(p.from), along(p.to)); u < Math.max(along(p.from), along(p.to)) - 0.05; ) {
          let end = u + r(0.7, 1.3)
          if (Math.max(along(p.from), along(p.to)) - end < 0.4) end = Math.max(along(p.from), along(p.to))
          lump3(s, f, u, 0, end, r(0.29, 0.33), r(0.085, 0.1), mul(r.pick(GRANITE), 0.8), r, { over: true })
          u = end
        }
        for (const zed of p.piers) {
          const u = along(zed)
          for (let v = 0; v < 2.9; ) {
            const top = 2.96 - (v + 0.4) < 0.25 ? 2.96 : v + r(0.33, 0.46)
            const slack = r(-0.008, 0.01)
            lump3(s, f, u - 0.24 - slack, v, u + 0.24 + slack, top, 0.29 + r(-0.008, 0.01), mul(r.pick(GRANITE), r(0.85, 1.1)), r)
            v = top
          }
        }
        for (const zed of p.beams) {
          const u = along(zed)
          lump3(s, f, u - 0.28, 2.87, u + 0.28, 3.19, 0.48, mul(r.pick(GRANITE), 1.08), r, { under: true })
          bar(iron, on(f, u - 0.292, 3.1, 0.487), on(f, u + 0.292, 3.1, 0.487), 0.07, 0.016, f.out, r)
          for (const e of [-1, 1]) {
            bar(iron, on(f, u + e * 0.287, 3.1, 0.02), on(f, u + e * 0.287, 3.1, 0.492), 0.07, 0.016, mul(f.right, e), r)
            rivet(iron, on(f, u + e * 0.2, 3.1, 0.494), f.out, 0.017)
            for (const q of [0.12, 0.38]) rivet(iron, on(f, u + e * 0.294, 3.1, q), mul(f.right, e), 0.017)
          }
          // A knee up to the beam from the pier, or from a stone let into the wall where there is none. Strapped at both ends.
          const pier = p.piers.some((q) => Math.abs(q - zed) < 0.1)
          if (!pier) {
            lump3(s, f, u - 0.2, 1.98, u + 0.2, 2.29, 0.27, mul(r.pick(GRANITE), 1.02), r, { under: true, over: true })
          }
          const [a, b] = [pier ? on(f, u, 2.27, 0.2) : on(f, u, 2.27, 0.1), on(f, u, 3.24, 1.17)]
          const n0 = cross(unit(sub(b, a)), f.right)
          const n = n0[1] < 0 ? n0 : mul(n0, -1)
          for (const t of [0.27, 0.8]) {
            const c = lerp3(a, b, t)
            const at = (x: number, q: number) => add(add(c, f.right, x), n, q)
            bar(iron, at(-0.092, 0.099), at(0.092, 0.099), 0.052, 0.01, n, r)
            for (const e of [-1, 1]) { bar(iron, at(e * 0.09, -0.1), at(e * 0.09, 0.103), 0.052, 0.01, mul(f.right, e), r); rivet(iron, at(e * 0.05, 0.104), n, 0.0125) }
          }
          timber(oak, a, b, 0.17, 0.19, add(mul(UP, -1), f.out, 1), mul([0.78, 0.65, 0.49], r(0.9, 1.1)), r, { hewn: true, back: true, wander: 0.008 })
          for (const t of [0.42, 0.62]) for (const e of [-1, 1]) turned(oak, add(lerp3(a, b, t), f.right, e * 0.085), [[0.016, 0], [0.015, 0.012], [0, 0.014]], [0.5, 0.36, 0.24], { axis: mul(f.right, e), sides: 7 })
        }
      }
      for (const zed of p.beams) {
        const tone = mul([0.88, 0.73, 0.55], r(0.9, 1.08))
        timber(oak, [-3.5, 3.325, zed], [3.5, 3.325, zed], 0.25, 0.27, [0, -1, 0], tone, r, { hewn: true, back: true, wander: 0.009 })
        for (const x of [-2.28, 0.06, 2.3]) {
          const at = x + r(-0.2, 0.2)
          bar(iron, [at, 3.186, zed - 0.132], [at, 3.186, zed + 0.132], 0.05, 0.012, [0, -1, 0], r)
          for (const e of [-1, 1]) { bar(iron, [at, 3.186, zed + e * 0.134], [at, 3.43, zed + e * 0.134], 0.05, 0.012, [0, 0, e], r); rivet(iron, [at, 3.25, zed + e * 0.14], [0, 0, e], 0.014); rivet(iron, [at, 3.39, zed + e * 0.14], [0, 0, e], 0.014) }
        }
      }
      // Boards overhead, run along the room, no two of a width.
      const planks = y.of("cellBoard")
      planks.quad([-3.6, p.high + 0.03, p.from], [3.6, p.high + 0.03, p.from], [3.6, p.high + 0.03, p.to], [-3.6, p.high + 0.03, p.to], [0, 0], [1, 0], [1, 1], [0, 1], grey(0.02))
      for (let x = -3.62; x < 3.58; ) {
        const w = Math.min(3.62 - x, r(0.2, 0.37))
        for (let a = p.from - 0.02; a < p.to - 0.02; ) {
          // Butted over a beam, as a carpenter would.
          const left = p.beams.filter((b) => b > a + 1.5)
          const b = left.length && r() < 0.6 ? r.pick(left) : p.to + 0.02
          timber(planks, [x + w / 2, p.high + r(-0.02, 0.012), a + 0.003], [x + w / 2, p.high + r(-0.02, 0.012), b - 0.003], w - r(0.014, 0.034), 0.034, [0, -1, 0], mul(r.pick([[0.82, 0.68, 0.5], [0.6, 0.49, 0.36], [0.96, 0.8, 0.6]] as P3[]), r(0.62, 1.12)), r, { hewn: true, ends: false, wander: 0.002 })
          a = b
        }
        x += w
      }
    })
  }
)

// ── The grille ───────────────────────────────────────────────────────────────

// Rods as thick as a thumb through two flats at each rail, collared and riveted, a door hung in it and a brass lock.
const cellGrille = defineBuilder(z.object({ as: held }).strict(), (outer, p) => {
  hold(outer, p.as)
  const r = outer.rand
  poured(outer, (y) => {
    const iron = y.of("cellGate")
    // Posts, door stiles and the lock's case are what the eye cannot pass.
    for (const [x, w] of [[-1.6, 0.13], [-0.1, 0.13], [-3.52, 0.09], [3.52, 0.09]]) {
      bar(iron, [x, 0, 0], [x, 3.2, 0], w, 0.1, Z, r)
      for (let v = 0.24; v < 3.2; v += 0.31) for (const e of [-1, 1]) rivet(iron, [x, v, e * 0.05], [0, 0, e], 0.02)
      for (const e of [-1, 1]) plate(iron, { o: [x, 0, e * 0.05], x: [e, 0, 0], y: UP, n: [0, 0, e] }, [[-w * 0.75, 0], [w * 0.75, 0], [w * 0.75, 0.1], [w * 0.4, 0.15], [-w * 0.4, 0.15], [-w * 0.75, 0.1]], 0.012, worn(), 0.004, [0, 0.07])
    }
    for (const x of [-1.49, -0.21]) bar(iron, [x, 0.06, 0], [x, 2.36, 0], 0.075, 0.07, Z, r)
  })
  poured(seen(outer), (y) => {
    const iron = y.of("cellGate")
    const parts = [[-3.52, -1.6, 9, 0], [-1.49, -0.21, 6, 1], [-0.1, 3.52, 17, 0]] as const
    for (const [left, right, n, door] of parts) {
      const rails = door ? [0.1, 0.74, 2.32] : [0.1, 0.74, 2.32, 3.12]
      for (let i = 1; i < n; i++) {
        const x = lerp(left, right, i / n)
        const bent = r(-0.004, 0.004)
        const runs = door ? [[0.05, 2.37], [2.42, 3.2]] : [[0.02, 3.2]]
        for (const [a, b] of runs) {
          const m = Math.max(3, Math.round((b - a) / 0.28))
          tube(iron, Array.from({ length: m + 1 }, (_, k) => [x + Math.sin((k / m) * Math.PI) * bent, lerp(a, b, k / m), 0] as P3), (f) => 0.0185 * (0.95 + 0.12 * lump(f * 13 + x * 9, 1)), (_, __, q) => mul(worn()(q), 1.05), { sides: 9, caps: false })
        }
        for (const v of rails) {
          bar(iron, [x, v - 0.056, 0], [x, v + 0.056, 0], 0.074, 0.096, Z, r, 1.35)
          for (const e of [-1, 1]) rivet(iron, [x, v, e * 0.048], [0, 0, e], 0.0215)
        }
      }
      const [a, b] = door ? [left + 0.02, right - 0.02] : [left, right]
      for (const v of rails) for (const e of [-1, 1]) bar(iron, [a, v, e * 0.029], [b, v, e * 0.029], 0.074, 0.013, [0, 0, e], r)
    }
    // The head rail over the door, and its strap hinges.
    for (const e of [-1, 1]) bar(iron, [-1.6, 2.44, e * 0.029], [-0.1, 2.44, e * 0.029], 0.06, 0.013, [0, 0, e], r)
    for (const v of [0.42, 1.96]) {
      turned(iron, [-1.545, v - 0.13, 0.075], [[0, 0], [0.026, 0.004], [0.03, 0.014], [0.03, 0.246], [0.026, 0.256], [0, 0.26]], (f) => mul(RUST, Math.abs(f - 0.33) < 0.05 || Math.abs(f - 0.66) < 0.05 ? 0.4 : 1.25), { sides: 14 })
      const o: Plane = { o: [-1.545, v, 0.045], x: X, y: UP, n: Z }
      plate(iron, o, [[0, -0.045], [0.46, -0.026], [0.5, -0.05], [0.56, 0], [0.5, 0.05], [0.46, 0.026], [0, 0.045]], 0.014, worn(1.1), 0.004, [0.27, 0])
      for (const u of [0.08, 0.2, 0.32, 0.44]) rivet(iron, [-1.545 + u, v, 0.058], Z, 0.015)
    }
    lock(y, r)
  })
})
// The lock: an iron case, and a brass plate with a raised rim and a dome at each corner, worn bright round the keyhole.
function lock(y: Yard, r: Rand) {
  const iron = y.of("cellGate")
  const brass = y.of("cellBrass")
  const dark = y.of("cellDark")
  const [cx, cy] = [-0.32, 1.09]
  bar(iron, [cx, cy - 0.182, 0], [cx, cy + 0.182, 0], 0.364, 0.12, Z, r, 0.8)
  bar(iron, [cx + 0.17, cy, 0], [cx + 0.29, cy, 0], 0.07, 0.05, Z, r, 1.4)
  for (const side of [1, -1]) {
    const f: Plane = { o: [cx, cy, side * 0.06], x: [side, 0, 0], y: UP, n: [0, 0, side] }
    const cut = (R: number, c: number): P2[] => [[-R, -R + c], [-R + c, -R], [R - c, -R], [R, -R + c], [R, R - c], [R - c, R], [-R + c, R], [-R, R - c]]
    const bright = (p: P3): P3 => {
      const d = Math.hypot(p[0] - cx, p[1] - cy)
      return mul(lerp3([1.7, 1.78, 1.3], [1.05, 1.02, 0.62], step(0.07, 0.2, d + 0.09 * (lumps(p[0] * 21, p[1] * 21) - 0.5))), 0.8 + 0.4 * lumps(p[0] * 40, p[1] * 40, 3))
    }
    plate(brass, f, cut(0.166, 0.03), 0.012, bright, 0.004)
    const rim = cut(0.154, 0.026)
    rim.forEach((a, i) => { const b = rim[(i + 1) % rim.length]; squared(brass, lie(f, a[0], a[1], 0.0145), lie(f, b[0], b[1], 0.0145), 0.021, 0.013, f.n, r, (p) => mul(bright(p), 1.12), { lit: 1.3, chamfer: 0.004, seg: 0.06 }) })
    for (const u of [-0.117, 0.117]) for (const v of [-0.117, 0.117]) boss(brass, lie(f, u, v, 0.012), f.n, [[0.0265, 0], [0.026, 0.006], [0.0225, 0.0135], [0.0155, 0.019], [0.007, 0.0215], [0, 0.022]], [1.7, 1.72, 1.2], 22)
    // The rose round the keyhole, three turns of it, and the way in.
    const rose = lie(f, 0, 0.006, 0.012)
    boss(brass, rose, f.n, [[0.076, 0], [0.076, 0.006], [0.072, 0.0125], [0.066, 0.015], [0.06, 0.0125], [0.056, 0.007], [0.052, 0.0045], [0.026, 0.0045], [0, 0.0045]], (t) => mul([1.7, 1.7, 1.2], t > 0.8 ? 0.7 : t > 0.6 ? 0.45 : 0.85 + 0.4 * Math.sin(t * 6) ** 2), 44)
    const slot: Plane = { ...f, o: add(rose, f.n, 0.0056) }
    const shape: P2[] = [...Array.from({ length: 13 }, (_, i): P2 => { const a = -Math.PI / 2 + 0.5 + (i / 12) * (TAU - 1); return [Math.cos(a) * 0.0185, 0.012 + Math.sin(a) * 0.0185] }), [-0.0135, -0.04], [0.0135, -0.04]]
    for (let i = 0; i < shape.length; i++) { const [a, b] = [shape[i], shape[(i + 1) % shape.length]]; dark.tri(lie(slot, 0, 0), lie(slot, a[0], a[1]), lie(slot, b[0], b[1]), [0, 0], a, b, [1, 1, 1]) }
    // Whoever has been at it before.
    for (let i = 0; i < 26; i++) {
      const a = r(0, TAU)
      const [d, l, t] = [r(0.08, 0.13), r(0.01, 0.045), a + r(-0.5, 0.5)]
      const q: P2 = [Math.cos(a) * d, 0.012 + Math.sin(a) * d]
      const e: P2 = [q[0] + Math.cos(t) * l, q[1] + Math.sin(t) * l]
      if (Math.max(Math.abs(e[0]), Math.abs(e[1]), Math.abs(q[0]), Math.abs(q[1])) > 0.14 || Math.min(Math.hypot(q[0], q[1] - 0.006), Math.hypot(e[0], e[1] - 0.006)) < 0.08 || Math.min(Math.hypot(Math.abs(q[0]) - 0.117, Math.abs(q[1]) - 0.117), Math.hypot(Math.abs(e[0]) - 0.117, Math.abs(e[1]) - 0.117)) < 0.03) continue
      const w: P2 = [-Math.sin(t) * 0.0007, Math.cos(t) * 0.0007]
      brass.quad(lie(f, q[0] - w[0], q[1] - w[1], 0.0125), lie(f, e[0] - w[0], e[1] - w[1], 0.0125), lie(f, e[0] + w[0], e[1] + w[1], 0.0125), lie(f, q[0] + w[0], q[1] + w[1], 0.0125), [0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [2.3, 2.3, 1.7])
    }
  }
}

// ── The lamp ─────────────────────────────────────────────────────────────────

// Six panes in an iron cage on a chain, with a tallow stump alight in it. `at` is the hook, and the lamp hangs below.
const cellLamp = defineBuilder(z.object({ drop: num(0.2, 3).default(0.7), as: held, bright: z.boolean().default(false) }).strict(), (outer, p) => {
  hold(outer, p.as)
  const ctx = seen(outer)
  const r = ctx.rand
  poured(ctx, (y) => {
    const s = y.of("cellBlack")
    const top = -p.drop
    chain(s, [0, -0.03, 0], [0, top - 0.02, 0], r, { long: 0.053, wide: 0.0245, thick: 0.0088 })
    tube(s, curve([[0, 0.02, 0], [0.024, -0.005, 0], [0.022, -0.036, 0], [-0.006, -0.046, 0], [-0.018, -0.03, 0]], 12), 0.006, RUST, { sides: 7 })
    const six = (R: number, h: number, i: number): P3 => [Math.cos(((i + 0.5) / 6) * TAU) * R, h, Math.sin(((i + 0.5) / 6) * TAU) * R]
    const facets = (soup: Soup, profile: P2[], tone: (k: number) => P3) => {
      for (let k = 0; k + 1 < profile.length; k++) for (let i = 0; i < 6; i++) {
        const [[a, b], [c, d]] = [profile[k], profile[k + 1]]
        soup.quad(six(a, b, i + 1), six(a, b, i), six(c, d, i), six(c, d, i + 1), [0.1, b], [0, b], [0, d], [0.1, d], tone(k))
      }
    }
    // Roof, vented collar, cage and pan.
    const e = top - 0.17
    facets(s, [[0.13, e - 0.012], [0.142, e - 0.004], [0.142, e + 0.008], [0.1, e + 0.045], [0.062, e + 0.088], [0.05, e + 0.092], [0.05, e + 0.118], [0.066, e + 0.124], [0.04, e + 0.146], [0.012, e + 0.158], [0, e + 0.16]], (k) => mul(RUST, [0.6, 1.3, 1.5, 1.05, 0.9, 0.7, 0.8, 1.3, 1.05, 1, 1][k]))
    turned(s, [0, e + 0.155, 0], [[0.012, 0], [0.012, 0.014], [0, 0.016]], RUST, { sides: 9 })
    const foot = e - 0.29
    facets(s, [[0, foot - 0.05], [0.02, foot - 0.044], [0.05, foot - 0.034], [0.118, foot - 0.02], [0.132, foot - 0.014], [0.132, foot + 0.004], [0.112, foot + 0.008], [0, foot + 0.008]], (k) => mul(RUST, [1, 1, 0.9, 1.2, 1.5, 1.5, 0.8, 0.7][k]))
    turned(s, [0, foot - 0.082, 0], [[0, 0], [0.013, 0.007], [0.017, 0.018], [0.011, 0.03], [0.02, 0.038]], [1.3, 1.15, 1], { sides: 12 })
    for (let i = 0; i < 6; i++) {
      tube(s, [six(0.119, foot, i), six(0.124, e - 0.008, i)], 0.0065, [1.2, 1.05, 0.9], { sides: 6, caps: false })
      for (const v of [foot + 0.02, e - 0.022]) tube(s, [six(0.119, v, i), six(0.119, v, i + 1)], [0.004, 0.007], [1.25, 1.1, 0.95], { sides: 5, caps: false })
    }
    const glass = y.of("cellGlass")
    for (let i = 0; i < 6; i++) glass.quad(six(0.116, foot + 0.01, i + 1), six(0.116, foot + 0.01, i), six(0.121, e - 0.01, i), six(0.121, e - 0.01, i + 1), [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1])
    if (p.bright) {
      // An open oil flame on two crossed cards, no two tongues alike, with its glow round it and its light along the edges of the glass.
      const card = new THREE.PlaneGeometry(1, 1)
      const burn = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
      for (let i = 0; i < 2; i++) ctx.b.add(burn, ctx.mat("cellFlame"), M4(0, foot + 0.012, 0, (i * Math.PI) / 2 + 0.3, 0.16, 0.235, 1), { uv: "keep", skipSight: true })
      for (let i = 0; i < 3; i++) ctx.b.add(card, ctx.mat("wyrmHalo"), M4(0, foot + 0.1, 0, (i * Math.PI) / 3, 1.5, 1.55, 1), { uv: "keep", skipSight: true })
      const rim = y.of("cellRim")
      for (let i = 0; i < 6; i++) for (const v of [foot + 0.026, e - 0.03]) tube(rim, [six(0.1145, v, i), six(0.1145, v, i + 1)], 0.0016, [1, 1, 1], { sides: 4, caps: false })
      return
    }
    // The stump, run down on one side.
    const wax = y.of("wyrmWax")
    const k = r(0, 9)
    wax.sheet(20, 8, (u, v) => { const a = -u * TAU; const run = Math.max(0, lumps(Math.cos(a) * 1.7 + k, Math.sin(a) * 1.7) - 0.48) * 1.6; const w = 0.034 * (v > 0.99 ? 0.6 : 1 + run * (1 - v * 0.5) + (v < 0.13 ? 0.45 : 0)); return [Math.cos(a) * w, foot + 0.009 + 0.1 * (v > 0.99 ? 0.97 : v), Math.sin(a) * w] }, (u, v) => [u, v], (_, v) => lerp3([0.95, 0.72, 0.42], [1.6, 1.25, 0.78], v * v))
    flame(ctx, [0, foot + 0.108, 0], 0.085, 1.05)
  })
})

// ── The watch’s side ─────────────────────────────────────────────────────────

// The captain’s desk: pegged oak, the arrest book open at the day, ink, scales and the boxes of what was found on whom.
const cellDesk = defineBuilder(z.object({ as: held, candle: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  poured(ctx, (y) => {
    const oak = y.of("cellTop")
    const top = 0.94
    const wood: P3 = [0.92, 0.72, 0.52]
    // Pale where sleeves have rubbed it, dark with ink, wax and old rings.
    const rubbed = (base: P3) => (q: P3): P3 => mul(base, lerp(0.62, 1.18, lumps(q[0] * 2.6 + 4, q[2] * 4.2)) * (q[1] < top - 0.02 ? 0.72 : 1))
    let zed = -0.4
    for (const w of [0.21, 0.185, 0.215, 0.19]) {
      squared(oak, [-1.08, top - 0.035 + r(-0.0015, 0.001), zed + w / 2], [1.08, top - 0.035 + r(-0.0015, 0.001), zed + w / 2], w - 0.0035, 0.07, UP, r, rubbed(mul(wood, r(0.86, 1.1))), { chamfer: 0.005, seg: 0.12, lit: 1.12, from: r(0, 3) })
      zed += w
    }
    for (const e of [-1, 1]) {
      squared(oak, [e * 1.14, top - 0.035, -0.41], [e * 1.14, top - 0.035, 0.41], 0.12, 0.074, UP, r, rubbed(mul(wood, 0.94)), { chamfer: 0.008, seg: 0.1, lit: 1.2, from: r(0, 3) })
      for (const q of [-0.27, 0, 0.27]) { turned(oak, [e * 1.14, top + 0.0012, q], [[0.0165, 0], [0.0165, 0.0008], [0, 0.0009]], [0.14, 0.09, 0.06], { sides: 16 }); turned(oak, [e * 1.14, top + 0.0012, q], [[0.0128, 0], [0.0126, 0.0036], [0.0098, 0.0056], [0, 0.0062]], [1.05, 0.8, 0.56], { sides: 16 }) }
      for (const q of [-0.31, 0.31]) {
        timber(oak, [e * 1.04, 0, q], [e * 1.04, top - 0.07, q], 0.105, 0.105, Z, mul(wood, 0.72), r, { hewn: true, back: true, wander: 0.002 })
        timber(oak, [e * 1.0, 0.62, q], [e * 0.72, top - 0.09, q], 0.06, 0.05, Z, mul(wood, 0.66), r, { back: true })
      }
      timber(oak, [e * 1.04, 0.2, -0.31], [e * 1.04, 0.2, 0.31], 0.08, 0.05, UP, mul(wood, 0.6), r, { back: true })
    }
    timber(oak, [-1.1, 0.2, 0], [1.1, 0.2, 0], 0.09, 0.045, Z, mul(wood, 0.6), r, { back: true })
    for (const q of [-0.34, 0.34]) timber(oak, [-1.0, top - 0.13, q], [1.0, top - 0.13, q], 0.12, 0.03, [0, 0, Math.sign(q)], mul(wood, 0.74), r, { back: true })
    book(y, r, [-0.55, top, 0.05])
    ink(y, r, [-0.02, top, -0.12], p.candle ? "wyrmGlaze" : "cellBrass")
    scales(y, r, [0.38, top, -0.06], p.candle ? "cellScale" : "cellBrass")
    boxes(y, r, [0.86, top, 0.02], p.candle)
    if (p.candle) {
      // A tall candle by the boxes, for the reading of names.
      const o: P3 = [0.6, top, -0.16]
      turned(y.of("cellBrass"), o, [[0.072, 0], [0.075, 0.008], [0.066, 0.014], [0.03, 0.02], [0.014, 0.034], [0.011, 0.06], [0.02, 0.074], [0.02, 0.084], [0.01, 0.098], [0.009, 0.16], [0.016, 0.172], [0.026, 0.18], [0.028, 0.196], [0.018, 0.198], [0.016, 0.19]], (q) => mul([0.8, 0.62, 0.36], 0.7 + 0.5 * q), { sides: 20 })
      turned(y.of("wyrmWax"), add(o, UP, 0.19), [[0.0155, 0], [0.0145, 0.1], [0.0135, 0.168], [0.009, 0.172], [0.003, 0.168]], (q) => lerp3([0.95, 0.66, 0.34], [1.8, 1.18, 0.56], q * q), { sides: 14 })
      flame(ctx, add(o, UP, 0.36), 0.076, 0.38)
    }
    // Fines taken today, counted into threes and fives.
    const gold = y.of("cellCoin")
    for (const [x, q, n] of [[0.1, 0.24, 5], [0.17, 0.27, 3], [0.15, 0.18, 7], [0.32, 0.29, 1], [0.05, 0.31, 1]]) for (let i = 0; i < n; i++) turned(gold, [x + r(-0.002, 0.002), top + i * 0.0034, q + r(-0.002, 0.002)], [[0.0145, 0], [0.0155, 0.0008], [0.0155, 0.0026], [0.0143, 0.0033], [0, 0.0031]], mul([1, 0.84, 0.5], r(0.7, 1.1)), { sides: 16 })
  })
})
// Two boards in dark hide, a finger’s depth of leaves of every size between them, and a night’s arrests struck off in fives.
function book(y: Yard, r: Rand, o: P3) {
  const hide = y.of("cellHide")
  const page = y.of("cellPage")
  const pen = y.of("cellInk")
  const rule = y.of("cellRule")
  const vellum = y.of("cellVellum")
  const [half, deep] = [0.395, 0.27]
  const rise = (a: number) => 0.016 + 0.024 * Math.sin(Math.min(1, a / 0.3) * Math.PI * 0.62) * (1 - 0.35 * (a / half) ** 2)
  for (const e of [-1, 1]) {
    plate(hide, { o: add(o, X, e * (half / 2 + 0.008)), x: X, y: [0, 0, -1], n: UP }, [[-half / 2 - 0.008, -deep - 0.02], [half / 2 + 0.02, -deep - 0.02], [half / 2 + 0.02, deep + 0.02], [-half / 2 - 0.008, deep + 0.02]].map(([u, v]): P2 => (e > 0 ? [u, v] : [-u, -v])), 0.0125, [0.5, 0.25, 0.14], 0.0035)
    // The leaves’ edges, seen as lines, then the top one.
    // Cut by hand to one wandering line, each gathering a hair out of true and dark where it lies on the next.
    const leaves = 9
    const base = 0.0125
    const at = (a: number, t: number, q: number): P3 => [o[0] + e * a, o[1] + base + (rise(a) - base) * t, o[2] + q]
    const cut = (q: number) => half - 0.007 - 0.007 * lumps(q * 11 + e * 3, 2)
    const foot = (a: number, w: number) => deep - 0.005 - 0.006 * lumps(a * 12 + w * 5, 7 + e)
    for (let i = 0; i < leaves; i++) {
      const [lo, hi] = [i / leaves, (i + 1) / leaves]
      const tone = mul([1.55, 1.28, 0.9], r(0.84, 1.05))
      const low = mul(tone, 0.34)
      const proud = i % 2 ? 0.0012 : 0
      for (let k = 0; k < 16; k++) {
        const [q0, q1] = [lerp(e, -e, k / 16) * (deep - 0.006), lerp(e, -e, (k + 1) / 16) * (deep - 0.006)]
        page.quad(at(cut(q0) + proud, lo, q0), at(cut(q1) + proud, lo, q1), at(cut(q1) + proud, hi, q1), at(cut(q0) + proud, hi, q0), [k * 0.03, 0], [k * 0.03 + 0.03, 0], [k * 0.03 + 0.03, 0.004], [k * 0.03, 0.004], low, low, tone, tone)
      }
      for (const w of [-1, 1]) for (let k = 0; k < 14; k++) {
        const [a0, a1] = [((half - 0.008) * k) / 14, ((half - 0.008) * (k + 1)) / 14]
        const [q0, q1] = [w * (foot(a0, w) + proud), w * (foot(a1, w) + proud)]
        const quad = [at(a0, lo, q0), at(a1, lo, q1), at(a1, hi, q1), at(a0, hi, q0)]
        const [a, b, c, d] = e * w > 0 ? quad : [quad[1], quad[0], quad[3], quad[2]]
        page.quad(a, b, c, d, [0, 0], [0.03, 0], [0.03, 0.004], [0, 0.004], low, low, tone, tone)
      }
    }
    // The leaf under the open one, out to the cut.
    page.sheet(14, 14, (u, v) => { const a = (e > 0 ? u : 1 - u) * (half - 0.009); const q = (v * 2 - 1) * -(deep - 0.007); return add(at(a, 1, q), UP, -0.0012) }, (u, v) => [u * 0.4, v * 0.5], () => [1.35, 1.1, 0.76])
    const curl = r(0.4, 1)
    const leaf = (a: number, q: number): P3 => [o[0] + e * a, o[1] + rise(a) + 0.0015 + 0.012 * curl * Math.max(0, a / half - 0.8) * Math.max(0, q / deep - 0.4) * 6 + 0.0012 * Math.sin(a * 30 + q * 11), o[2] + q]
    const stain = (a: number): P3 => grey(0.66 * lerp(0.42, 1, step(0, 0.06, a)))
    // Its edge is torn, more in some places than in others.
    const tear = (t: number, n: number) => 0.003 + 0.022 * Math.max(0, lumps(t * 19 + n * 5, n * 3.7) - 0.5) + 0.004 * lump(t * 90, n)
    const pt = (u: number, v: number): P2 => { const [a, q] = [(e > 0 ? u : 1 - u) * half, (v * 2 - 1) * -deep]; return [a * (1 - (tear(q, e) / half) * step(0.8, 1, a / half)), q * (1 - (tear(a, 2 + Math.sign(q) * e) / deep) * step(0.8, 1, Math.abs(q) / deep))] }
    vellum.sheet(56, 64, (u, v) => { const [a, q] = pt(u, v); return leaf(a, q) }, (u, v) => (e > 0 ? [u, v] : [u, 1 - v]), (u, v) => stain(pt(u, v)[0]))
    // Ruled lines, then the tallies on them.
    const stroke = (a: P2, b: P2, w: number, nib = pen) => {
      const d = unit([b[0] - a[0], 0, b[1] - a[1]])
      const side: P2 = [-d[2] * w, d[0] * w]
      const up = (q: P2, s: number) => add(leaf(q[0] + side[0] * s, q[1] + side[1] * s), UP, 0.0008)
      const quad = [up(a, -1), up(b, -1), up(b, 1), up(a, 1)]
      const n = cross(sub(quad[1], quad[0]), sub(quad[3], quad[0]))
      const [A, B, C, D] = n[1] > 0 ? quad : [quad[3], quad[2], quad[1], quad[0]]
      nib.quad(A, B, C, D, [0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [1, 1, 1])
    }
    for (let line = 0; line < 9; line++) {
      const q = -0.2 + line * 0.049
      for (let k = 0; k < 12; k++) stroke([0.03 + k * 0.0285, q + 0.017], [0.03 + (k + 1) * 0.0285 + 0.0004, q + 0.017], 0.0006, rule)
      if (e > 0 && line > 6) continue
      // A name in a cramped hand, then what they were taken for, in fives.
      let a = e > 0 ? 0.045 : 0.33
      const go = e > 0 ? 1 : -1
      // One joined line, looping on, with a tall letter here and there and a lift between the words.
      const [long, seed] = [r(0.055, 0.085), r(0, 90)]
      const letter = (t: number): P2 => { const x = t * long; const w = x * 760; const tall = lump(x * 160 + seed, 3) > 0.66 ? 0.011 : 0.0046; return [a + go * (x + 0.0011 * Math.sin(w)), q + 0.0105 - tall * (0.5 + 0.5 * Math.cos(w))] }
      for (let k = 0; k < 54; k++) if (lump((k / 54) * long * 90 + seed, 9) > 0.2) stroke(letter(k / 54), letter((k + 1) / 54), 0.0007 + 0.0004 * lump(k * 0.3, seed))
      a += go * long
      a += go * 0.03
      for (let g = 0, m = whole(r, 1, 3); g < m; g++) {
        const n = r() < 0.7 ? 5 : whole(r, 2, 4)
        const x = a
        for (let k = 0; k < Math.min(4, n); k++) { stroke([a, q - r(0.013, 0.017)], [a + r(-0.003, 0.003), q + r(0.01, 0.014)], 0.0015); a += go * 0.0112 }
        if (n > 4) stroke([x - go * 0.008, q + 0.009], [a + go * 0.002, q - 0.011], 0.0014)
        a += go * 0.022
      }
    }
  }
}
function ink(y: Yard, r: Rand, o: P3, pot: string) {
  turned(y.of(pot), o, [[0.046, 0], [0.05, 0.006], [0.046, 0.014], [0.041, 0.03], [0.039, 0.056], [0.044, 0.063], [0.044, 0.069], [0.034, 0.071], [0.03, 0.066], [0.029, 0.05], [0, 0.048]], (f) => mul(pot === "cellBrass" ? [0.5, 0.42, 0.28] : [0.5, 0.3, 0.2], f > 0.78 ? 0.35 : 0.8 + 0.3 * Math.sin(f * 14)), { sides: 22 })
  // A goose quill, its vanes split where fingers have been.
  const s = y.of("cellFeather")
  const [a, b] = [add(o, UP, 0.05), add(o, [0.075, 0.27, -0.02])]
  const shaft = curve([a, lerp3(a, b, 0.5), add(b, [0.012, -0.004, 0])], 14)
  tube(s, shaft, (f) => 0.0036 * (1 - f * 0.78), [2.5, 2.35, 1.9], { sides: 8 })
  const stem = (f: number) => { const g = Math.min(13.999, f * 14); return lerp3(shaft[Math.floor(g)], shaft[Math.floor(g) + 1], g % 1) }
  for (const e of [-1, 1]) {
    const splits = [r(0.12, 0.3), r(0.45, 0.6), r(0.72, 0.9)]
    // One smooth vane each side, full low down and drawn to a point, leaning up the shaft as barbs do.
    const wide = (u: number) => 0.031 * (e > 0 ? 1.12 : 0.74) * Math.min(1, u / 0.16) ** 0.6 * (1 - u ** 2.6) ** 0.8 * splits.reduce((t, c, i) => t * (1 - (i === 1 ? 0.5 : 0.28) * Math.max(0, 1 - Math.abs(u - c) / 0.03)), 1)
    s.sheet(150, 6, (u, v) => { const w = wide(u) * v; return add(add(add(stem(0.25 + 0.74 * u), X, e * w * 0.86), UP, w * 0.75), Z, 0.004 * v * v * (e > 0 ? 1 : -1) + e * w * 0.16) }, (u, v) => [u * 0.2, v * 0.03], (u, v) => // Barbs, combed up from the shaft.
      mul([2.1, 2.02, 1.8], (0.78 + 0.26 * step(-0.5, 0.7, Math.sin((u - v * 0.05) * 230)) * (0.6 + 0.4 * lump(u * 30, e + 2))) * lerp(0.7, 1, v ** 0.5)))
  }
}
function scales(y: Yard, r: Rand, o: P3, metal: string) {
  const s = y.of(metal)
  const gold: P3 = [0.95, 0.76, 0.46]
  turned(s, o, [[0.085, 0], [0.088, 0.008], [0.08, 0.014], [0.055, 0.02], [0.03, 0.03], [0.014, 0.045], [0.011, 0.07], [0.018, 0.08], [0.018, 0.088], [0.009, 0.1], [0.0075, 0.36], [0.013, 0.372], [0.013, 0.384], [0.006, 0.394], [0.009, 0.408], [0, 0.418]], (f) => mul(gold, 0.72 + 0.5 * f), { sides: 24 })
  const tilt = 0.022
  const beamAt = (x: number): P3 => add(o, [x, 0.378 - (x / 0.25) * tilt - 0.014 * (Math.abs(x) / 0.25) ** 2, 0])
  tube(s, Array.from({ length: 13 }, (_, i) => beamAt(lerp(-0.25, 0.25, i / 12))), (f) => [0.0035, 0.0075 - 0.004 * Math.abs(f - 0.5) * 2], gold, { sides: 8, across: Z })
  for (const e of [-1, 1]) {
    const hook = beamAt(e * 0.25)
    const pan = add(hook, UP, -0.215)
    turned(s, pan, [[0, -0.018], [0.03, -0.0155], [0.058, -0.007], [0.076, 0.004], [0.078, 0.0055], [0.075, 0.0065], [0.056, -0.0045], [0.03, -0.013], [0, -0.0155]], (f) => mul(gold, f > 0.55 ? 1.15 : 0.7), { sides: 28 })
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; tube(s, [add(hook, UP, -0.012), add(pan, [Math.cos(a) * 0.074, 0.006, Math.sin(a) * 0.074])], 0.0011, mul(gold, 0.9), { sides: 4, caps: false }) }
    if (e > 0) for (const [x, q, k] of [[0, 0, 1], [0.03, 0.018, 0.7], [-0.02, 0.03, 0.55]]) turned(s, add(pan, [x, -0.011, q]), [[0.016 * k, 0], [0.018 * k, 0.004 * k], [0.016 * k, 0.026 * k], [0.007 * k, 0.03 * k], [0.009 * k, 0.038 * k], [0, 0.042 * k]], mul(gold, r(0.7, 0.9)), { sides: 14 })
  }
}
// `lit` keeps their red wood and pale tags clear of the dark behind them.
function boxes(y: Yard, r: Rand, o: P3, lit = false) {
  const oak = y.of("cellTop")
  const iron = y.of("cellIron")
  const tag = y.of(lit ? "cellBill" : "cellPage")
  const one = (c: P3, w: number, h: number, d: number, yaw: number, lit: P3) => {
    const [cs, sn] = [Math.cos(yaw), Math.sin(yaw)]
    const at = (x: number, u: number, q: number): P3 => [c[0] + x * cs + q * sn, c[1] + u, c[2] - x * sn + q * cs]
    const [fx, fz]: P3[] = [[cs, 0, -sn], [sn, 0, cs]]
    for (const e of [-1, 1]) {
      timber(oak, at(-w / 2, h * 0.36, e * (d / 2 - 0.008)), at(w / 2, h * 0.36, e * (d / 2 - 0.008)), h * 0.72, 0.016, mul(fz, e), lit, r, { back: true })
      timber(oak, at(e * (w / 2 - 0.008), h * 0.36, -d / 2 + 0.016), at(e * (w / 2 - 0.008), h * 0.36, d / 2 - 0.016), h * 0.72, 0.016, mul(fx, e), mul(lit, 0.85), r, { back: true })
      bar(iron, at(e * w * 0.3, 0.004, d / 2 + 0.003), at(e * w * 0.3, h, d / 2 + 0.003), 0.022, 0.005, fz, r)
      bar(iron, at(e * w * 0.3, h + 0.002, d / 2), at(e * w * 0.3, h + 0.002, -d / 2), 0.022, 0.005, UP, r)
    }
    timber(oak, at(-w / 2 - 0.006, h * 0.87, 0), at(w / 2 + 0.006, h * 0.87, 0), d + 0.012, h * 0.26, UP, mul(lit, 1.08), r, { back: true, hewn: true, wander: 0 })
    // The hasp, and a parchment tag sealed to it.
    bar(iron, at(0, h * 0.56, d / 2 + 0.006), at(0, h * 0.92, d / 2 + 0.006), 0.026, 0.006, fz, r, 1.2)
    const [a, b, e, g] = [at(-0.026, h * 0.16, d / 2 + 0.012), at(0.022, h * 0.14, d / 2 + 0.016), at(0.024, h * 0.54, d / 2 + 0.01), at(-0.022, h * 0.55, d / 2 + 0.01)]
    tag.quad(a, b, e, g, [0, 0], [0.05, 0], [0.05, 0.07], [0, 0.07], [0.95, 0.82, 0.6])
  }
  const [w, h, d] = [0.24, 0.115, 0.27]
  const tones: P3[] = lit ? [[1.7, 0.98, 0.62], [1.35, 0.74, 0.46], [1.95, 1.18, 0.76]] : [[0.8, 0.58, 0.4], [0.62, 0.42, 0.28], [0.95, 0.72, 0.5]]
  for (const [x, u, q, yaw] of [[-0.125, 0, 0, 0.03], [0.125, 0, 0.01, -0.04], [-0.13, 1, 0.005, -0.05], [0.12, 1, -0.01, 0.06], [-0.06, 2, 0, 0.12]]) one(add(o, [x, u * (h + 0.005), q]), w, h, d, yaw, mul(r.pick(tones), r(0.85, 1.1)))
}

// The captain’s seat: a joined stool with a back worn round.
const cellStool = defineBuilder(z.object({ high: num(0.3, 1).default(0.48), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  poured(ctx, (y) => {
    const oak = y.of("cellTop")
    const wood: P3 = [0.8, 0.6, 0.42]
    for (let i = 0; i < 3; i++) timber(oak, [-0.22, p.high - 0.02, -0.14 + i * 0.14], [0.22, p.high - 0.02, -0.14 + i * 0.14], 0.137, 0.04, UP, mul(wood, r(0.85, 1.1)), r, { hewn: true, back: true, wander: 0 })
    for (const x of [-1, 1]) for (const q of [-1, 1]) timber(oak, [x * 0.19, 0, q * 0.17], [x * 0.155, p.high - 0.04, q * 0.135], 0.045, 0.045, Z, mul(wood, 0.75), r, { hewn: true, back: true, wander: 0 })
    for (const q of [-0.16, 0.16]) timber(oak, [-0.18, 0.14, q], [0.18, 0.14, q], 0.035, 0.025, Z, mul(wood, 0.65), r, { back: true })
  })
})

// The city’s colours on an iron rod, moth-eaten at the foot. The cloth’s arms are the set’s own.
const cellBanner = defineBuilder(z.object({ w: num(0.3, 4), h: num(0.3, 6), cloth: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/), as: held, shaded: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  poured(ctx, (y) => {
    const s = y.of(p.cloth)
    // Its shadow on the wall behind, seen through its tears and past its hem.
    if (p.shaded) y.of("cellShade").quad([-p.w * 0.47, -p.h * 0.94, -0.02], [p.w * 0.47, -p.h * 0.94, -0.02], [p.w * 0.47, -0.04, -0.02], [-p.w * 0.47, -0.04, -0.02], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1])
    const k = r(0, 9)
    const fold = (u: number, v: number) => (0.012 + 0.03 * (1 - v)) * Math.sin(u * 17 + k + v * 1.4) + 0.012 * Math.sin(u * 31 + v * 3)
    for (const back of [false, true]) s.sheet(40, 26, (u, v) => { const q = back ? 1 - u : u; return [(q - 0.5) * p.w * (1 - 0.03 * (1 - v)), -p.h * (1 - v), 0.055 + fold(q, v) - (back ? 0.003 : 0)] }, (u, v) => [back ? 1 - u : u, v], () => [1, 1, 1])
    const iron = y.of("cellIron")
    tube(iron, [[-p.w / 2 - 0.12, 0.012, 0.055], [p.w / 2 + 0.12, 0.012, 0.055]], 0.015, worn()([0, 0, 0]), { sides: 10 })
    for (const e of [-1, 1]) {
      turned(iron, [e * (p.w / 2 + 0.12), 0.012, 0.055], [[0.015, 0], [0.026, 0.008], [0.03, 0.024], [0.02, 0.042], [0, 0.056]], [1.3, 1.2, 1.05], { axis: [e, 0, 0], sides: 12 })
      bar(iron, [e * (p.w / 2 + 0.06), 0.012, -0.04], [e * (p.w / 2 + 0.06), 0.012, 0.05], 0.024, 0.024, UP, r)
    }
    for (let i = 0; i < 9; i++) tube(iron, Array.from({ length: 11 }, (_, j) => [lerp(-p.w / 2 + 0.04, p.w / 2 - 0.04, i / 8), 0.006 + Math.cos((j / 10) * TAU) * 0.026, 0.055 + Math.sin((j / 10) * TAU) * 0.024] as P3), 0.0035, [1.2, 1.1, 1], { sides: 5, caps: false })
  })
})

// ── The prisoners’ side ──────────────────────────────────────────────────────

const STRAW = ["#c9a55a", "#b08a44", "#d8bc78", "#94743a", "#a58f58"].map((c) => dye(c, 1.3))
// One stalk, bent once, lying where it fell.
function stalk(s: Soup, o: P3, yaw: number, long: number, rise: number, r: Rand) {
  const d: P3 = [Math.cos(yaw), 0, Math.sin(yaw)]
  const w: P3 = mul([-d[2], 0, d[0]], r(0.0016, 0.0032))
  const mid = add(add(add(o, d, long * 0.5), UP, rise * r(0.4, 1)), w, r(-3, 3))
  const end = add(add(o, d, long), UP, rise * r(0, 1.2))
  const tone = mul(r.pick(STRAW), r(0.5, 1.1))
  for (const [a, b] of [[o, mid], [mid, end]]) s.quad(sub(a, w), add(a, w), add(b, w), sub(b, w), [0, 0], [0.01, 0], [0.01, 0.1], [0, 0.1], tone)
}
// Straw kicked to the foot of the walls. Each heap is [x, z, across, along, stalks].
const cellStraw = defineBuilder(z.object({ heaps: z.array(z.tuple([num(-50, 50), num(-50, 50), num(0.05, 5), num(0.05, 5), num(1, 900)])).max(16) }).strict(), (ctx, p) => {
  const r = ctx.rand
  poured(seen(ctx), (y) => {
    const s = y.of("cellStraw")
    for (const [x, q, w, d, n] of p.heaps) for (let i = 0; i < n; i++) {
      const [a, k] = [r(0, TAU), Math.sqrt(r())]
      const deep = 1 - k
      stalk(s, [x + Math.cos(a) * k * w, 0.004 + deep * r(0, 0.045), q + Math.sin(a) * k * d], r(0, TAU), r(0.07, 0.26), r(0.003, 0.02) + deep * 0.02, r)
    }
  })
})
// A sacking tick stuffed with straw, split at a seam, with a watch blanket thrown back over its foot.
const cellPallet = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  const [w, d] = [0.52, 0.98]
  const k = r(0, 30)
  const height = (x: number, q: number) => {
    const edge = clamp01((1 - Math.abs(x / w) ** 3) * (1 - Math.abs(q / d) ** 5) * 1.6) ** 0.5
    return edge * (0.115 + 0.07 * lumps(x * 3.1 + k, q * 3.1) - 0.045 * Math.exp(-((x / 0.24) ** 2) - ((q - 0.1) / 0.55) ** 2))
  }
  poured(ctx, (y) => {
    const s = y.of("cellSack")
    s.sheet(34, 60, (u, v) => { const [x, q] = [(u * 2 - 1) * w, (1 - v * 2) * d]; return [x + 0.02 * Math.sin(q * 9 + k), 0.004 + height(x, q), q] }, (u, v) => [u * w * 2, v * d * 2], (u, v) => {
      const [x, q] = [(u * 2 - 1) * w, (1 - v * 2) * d]
      return mul(lerp3([0.42, 0.33, 0.22], [1.05, 0.9, 0.66], step(0.25, 0.75, lumps(x * 2.4 + 7, q * 2.4))), 0.55 + 0.5 * Math.min(1, height(x, q) / 0.12))
    })
    // The long seam, whipped with twine.
    const twine = y.of("cellStraw")
    for (let q = -0.9; q < 0.9; q += 0.035) { const [a, b] = [r(-0.012, -0.006) + 0.17, r(0.006, 0.012) + 0.17]; twine.quad([a, 0.008 + height(a, q), q + 0.002], [b, 0.008 + height(b, q), q + 0.012], [b, 0.008 + height(b, q), q + 0.008], [a, 0.008 + height(a, q), q - 0.002], [0, 0], [0.02, 0], [0.02, 0.01], [0, 0.01], [1.1, 0.9, 0.6]) }
    // The blanket, in folds, with a dyed band near each hem.
    const wool = y.of("cellBlanket")
    for (const under of [false, true]) wool.sheet(46, 34, (u0, v) => {
      const u = under ? 1 - u0 : u0
      const [x, q] = [(u * 2 - 1) * 0.62, 0.98 - v * 0.8 - 0.09 * Math.sin(u * 5 + 1)]
      const fold = 0.028 * Math.max(0, Math.sin(v * 15 + u * 3.2 + Math.sin(u * 7) * 0.8)) * step(0.35, 0.9, v) + 0.014 * lumps(u * 6 + 3, v * 6)
      const under1 = Math.max(...[-0.03, -0.015, 0, 0.015, 0.03].map((e) => height(Math.max(-w, Math.min(w, x + e)), Math.min(q, d - 0.03))))
      const drop = Math.max(under1, Math.abs(x) > w - 0.03 ? height(w - 0.03, q) - (Math.abs(x) - w + 0.03) * 1.5 : 0)
      return [Math.sign(x) * Math.min(Math.abs(x), w + 0.04 + 0.03 * Math.sin(q * 11)), 0.014 + drop + fold - (under ? 0.006 : 0), q]
    }, (u, v) => [u * 1.2, v * 0.9], (u, v) => mul(v > 0.8 && v < 0.86 ? [0.6, 0.46, 0.27] : v > 0.89 && v < 0.91 ? [0.6, 0.46, 0.27] : [0.25, 0.085, 0.075], 0.72 + 0.5 * lumps(u * 8, v * 8)))
  })
  poured(seen(ctx), (y) => {
    const s = y.of("cellStraw")
    for (let i = 0; i < 620; i++) {
      // Out of the split, over the tick's head, and round its skirts.
      const [x, q] = i < 260 ? [0.17 + r(-0.1, 0.13), r(-0.92, -0.2)] : i < 380 ? [r(-0.5, 0.5), r(-1, -0.72)] : [Math.sign(r(-1, 1)) * r(0.44, 0.74), r(-1.1, 1.05)]
      stalk(s, [x, 0.006 + (Math.abs(x) < w ? height(x, Math.max(-d, Math.min(d, q))) : 0), q], r(0, TAU), r(0.06, 0.22), r(0.004, 0.03), r)
    }
  })
})

// A drain in the floor under a rusted grating that no longer sits true.
const cellDrain = defineBuilder(z.object({ w: num(0.3, 2).default(0.9), d: num(0.3, 2).default(0.66) }).strict(), (ctx, p) => {
  const r = ctx.rand
  poured(seen(ctx), (y) => {
    const iron = y.of("cellIron")
    const [a, b] = [p.w / 2, p.d / 2]
    const lift = (x: number, q: number) => 0.016 + (x + a) * 0.014 + (q + b) * 0.01
    y.of("cellDark").quad([-a, 0.007, b], [a, 0.007, b], [a, 0.007, -b], [-a, 0.007, -b], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1])
    const lay = (x0: number, q0: number, x1: number, q1: number, w: number, k = 1) => bar(iron, [x0, lift(x0, q0), q0], [x1, lift(x1, q1), q1], w, 0.018, UP, r, k)
    for (const e of [-1, 1]) { lay(-a, e * b, a, e * b, 0.05, 1.1); lay(e * a, -b, e * a, b, 0.05, 1.1) }
    for (let i = 1; i < 9; i++) lay(lerp(-a, a, i / 9) + r(-0.006, 0.006), -b, lerp(-a, a, i / 9) + r(-0.012, 0.012), b, 0.026)
    for (const q of [-b / 3, b / 3]) lay(-a, q, a, q, 0.03, 0.9)
    for (const x of [-1, 1]) for (const q of [-1, 1]) rivet(iron, [x * a, lift(x * a, q * b) + 0.008, q * b], UP, 0.014)
  })
})

// What the cell and the watch have about their walls. Each thing is `[side of the room, along it, height]`.
const cellGear = defineBuilder(z.object({ kind: z.enum(["shackles", "tally", "bills", "halberds", "shelf", "cloak", "bucket", "supper", "shield"]), side: z.enum(["north", "south", "east", "west"]).default("north"), u: num(-10, 10).default(0), v: num(0, 4).default(0), n: num(1, 60).default(2), spot: vec3.optional() }).strict(), (outer, p) => {
  const ctx = seen(outer)
  const r = ctx.rand
  const f = FACES[p.side]
  const face = (u = 0, v = 0, q = 0): Plane => ({ o: on(f, p.u + u, p.v + v, q), x: f.right, y: UP, n: f.out })
  poured(ctx, (y) => {
    const iron = y.of("cellIron")
    if (p.kind === "shackles") {
      // A ring bolt in the wall and two cuffs on a chain, one shut and one hanging open.
      const o = on(f, p.u, p.v, 0.01)
      plate(iron, face(0, 0, 0.004), [[-0.06, -0.06], [0.06, -0.06], [0.06, 0.06], [-0.06, 0.06]], 0.014, worn())
      for (const a of [-0.042, 0.042]) for (const b of [-0.042, 0.042]) rivet(iron, on(f, p.u + a, p.v + b, 0.018), f.out, 0.009)
      const eye = add(o, f.out, 0.05)
      tube(iron, [o, eye], 0.013, [1.2, 1.1, 1], { sides: 8 })
      tube(iron, Array.from({ length: 19 }, (_, i) => add(add(eye, f.right, Math.sin((i / 18) * TAU) * 0.042), UP, -0.036 + Math.cos((i / 18) * TAU) * 0.042)), 0.0075, [1.35, 1.2, 1.05], { sides: 7, caps: false })
      for (const e of [-1, 1]) {
        const end = add(add(add(eye, f.right, e * r(0.1, 0.17)), UP, -r(0.5, 0.72)), f.out, 0.005)
        chain(iron, add(eye, UP, -0.075), end, r, { long: 0.03, wide: 0.012, thick: 0.0046 })
        const open = e > 0 ? 0.75 : 0
        const c = add(end, UP, -0.075)
        const span = TAU * (1 - open * 0.24)
        const ring = Array.from({ length: 21 }, (_, i) => { const a = Math.PI / 2 + open + (i / 20) * span; return add(add(c, f.right, Math.cos(a) * 0.044), UP, Math.sin(a) * 0.044) })
        tube(iron, ring, [0.0045, 0.0165], (t) => mul(RUST, t < 0.06 || t > 0.94 ? 1.6 : 1.15), { sides: 8, across: f.right })
      }
      return
    }
    if (p.kind === "tally") {
      // Days, scratched pale into the stone with a buckle, by someone who lost count.
      const s = y.of("cellScratch")
      let [a, b] = [0, 0]
      const cut = (q: P2, e: P2, w: number) => { const t = unit([e[0] - q[0], e[1] - q[1], 0]); const k: P2 = [-t[1] * w, t[0] * w]; const g = (m: P2, i: number) => on(f, p.u + m[0] + k[0] * i, p.v + m[1] + k[1] * i, 0.021); s.quad(g(q, -1), g(e, -1), g(e, 1), g(q, 1), [0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], grey(r(0.6, 1.2))) }
      for (let i = 0; i < p.n; i++) {
        const five = i % 5 === 4
        if (five) cut([a - 0.098, b + 0.012 + r(-0.01, 0.01)], [a - 0.004, b + 0.075 + r(-0.01, 0.01)], 0.0019)
        else { cut([a + r(-0.003, 0.003), b + r(-0.006, 0.006)], [a + r(-0.007, 0.007), b + 0.088 + r(-0.012, 0.01)], r(0.0013, 0.0024)); a += 0.024 }
        if (five) { a += 0.04; if (a > 0.5) { a = r(-0.02, 0.05); b -= 0.135 } }
      }
      return
    }
    if (p.kind === "bills") {
      // Faces the watch would like a word with, pinned over each other.
      const page = y.of("cellPage")
      const pen = y.of("cellInk")
      for (let i = 0; i < p.n; i++) {
        const [w, h] = [r(0.21, 0.27), r(0.29, 0.35)]
        const o = face(i * 0.33 + r(-0.03, 0.03), (i % 2) * 0.07 + r(-0.03, 0.03), 0.024 + (i % 2) * 0.004)
        const t = r(-0.06, 0.06)
        const g: Plane = { ...o, x: unit(add(mul(o.x, Math.cos(t)), UP, Math.sin(t))), y: unit(add(mul(UP, Math.cos(t)), o.x, -Math.sin(t))) }
        const lift = (u: number, v: number) => 0.022 * Math.max(0, 0.32 - v) * (u > 0.5 ? 2.4 : 1) + 0.004 * Math.sin(v * 7 + u * 3)
        page.sheet(10, 12, (u, v) => lie(g, (u - 0.5) * w, (v - 0.5) * h, lift(u, v)), (u, v) => [u * 0.25 + i, v * 0.3], (u, v) => { const e = Math.min(u, 1 - u, v, 1 - v); return mul(lerp3([0.6, 0.42, 0.24], [0.98, 0.86, 0.66], step(0, 0.13, e + 0.05 * lumps(u * 9, v * 9 + i))), 0.9) })
        const dot = (a: P2, b: P2, k: number) => { const d = unit([b[0] - a[0], b[1] - a[1], 0]); const e: P2 = [-d[1] * k, d[0] * k]; const put = (q: P2, m: number) => { const [u, v] = [q[0] + e[0] * m, q[1] + e[1] * m]; return lie(g, u * w, v * h, lift(u + 0.5, v + 0.5) + 0.0012) }; pen.quad(put(a, -1), put(b, -1), put(b, 1), put(a, 1), [0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [1, 1, 1]) }
        for (let k = 0; k < 7; k++) dot([-0.34 + k * 0.1, 0.385], [-0.28 + k * 0.1, 0.385], 0.03)
        // A head and shoulders under a hood, a hat or a shock of hair, in a few hatched strokes.
        const wide = r(0.15, 0.2)
        for (let k = 0; k < 15; k++) { const v = 0.29 - k * 0.026; const half = k < 9 ? wide * Math.sin(((k + 1.6) / 11) * Math.PI) ** 0.6 : wide * (0.7 + (k - 8) * 0.2); dot([-half, v], [half * (k > 2 && k < 8 ? -0.35 : 1), v + 0.006], 0.008); if (k > 2 && k < 8) dot([half * 0.45, v], [half, v + 0.004], 0.008) }
        for (const e of [-0.05, 0.06]) dot([e - 0.014, 0.165], [e + 0.016, 0.168], 0.011)
        dot([-0.04, 0.085], [0.05, 0.09], 0.007)
        for (let k = 0; k < 3; k++) for (let j = 0, u = -0.36; u < 0.32 - k * 0.12; j++) { const l = r(0.05, 0.13); dot([u, -0.24 - k * 0.075], [Math.min(0.38, u + l), -0.24 - k * 0.075], 0.0085); u += l + 0.03 }
        rivet(iron, lie(g, 0, h * 0.455, lift(0.5, 0.95)), f.out, 0.008)
      }
      return
    }
    if (p.kind === "halberds") {
      // Three in a pegged rack, the watch's own, points up.
      const oak = y.of("cellOak")
      for (const v of [0.42, 1.36]) timber(oak, on(f, p.u - 0.34, v, 0.045), on(f, p.u + 0.34, v, 0.045), 0.1, 0.05, f.out, [0.7, 0.54, 0.4], r, { hewn: true, back: true, wander: 0 })
      for (let i = 0; i < 3; i++) {
        const u = p.u - 0.22 + i * 0.22
        for (const e of [-0.032, 0.032]) tube(oak, [on(f, u + e, 1.36, 0.06), on(f, u + e, 1.375, 0.135)], 0.009, [0.7, 0.5, 0.34], { sides: 7 })
        const [a, b] = [on(f, u, 0.02, 0.13), on(f, u + r(-0.015, 0.015), 1.98, 0.1)]
        tube(oak, [a, lerp3(a, b, 0.5), b], 0.0155, [0.95, 0.72, 0.5], { sides: 9 })
        const steel = y.of("cellSteel")
        const top: Plane = { o: b, x: mul(f.right, i === 1 ? -1 : 1), y: UP, n: mul(f.out, i === 1 ? -1 : 1) }
        const shine = (q: P3) => mul([1, 1, 1], 0.62 + 0.6 * lumps(q[0] * 9, q[1] * 9, q[2] * 9))
        // Axe, fluke and spike, drawn once on each face.
        for (const side of [1, -1]) {
          const g: Plane = { ...top, x: mul(top.x, side), n: mul(top.n, side) }
          const turn = (ring: P2[]): P2[] => (side > 0 ? ring : ring.map(([x, h]): P2 => [-x, h]).reverse())
          plate(steel, g, turn([[0.012, -0.12], [0.1, -0.2], [0.155, -0.16], [0.175, -0.07], [0.165, 0.03], [0.13, 0.11], [0.08, 0.06], [0.012, 0.03]]), 0.007, shine, 0.006, side > 0 ? [0.09, -0.05] : [-0.09, -0.05])
          plate(steel, g, turn([[-0.012, 0.0], [-0.07, -0.02], [-0.15, -0.085], [-0.09, -0.075], [-0.012, -0.075]]), 0.006, shine, 0.004, side > 0 ? [-0.05, -0.045] : [0.05, -0.045])
          plate(steel, g, turn([[-0.013, 0.03], [0.013, 0.03], [0.021, 0.07], [0.0, 0.38], [-0.021, 0.07]]), 0.007, shine, 0.005, [0, 0.12])
        }
        for (const v of [-0.17, 0.02]) turned(steel, add(b, UP, v), [[0.016, 0], [0.021, 0.004], [0.021, 0.02], [0.016, 0.024]], [0.9, 0.9, 0.9], { sides: 12 })
        turned(iron, a, [[0, -0.018], [0.012, -0.01], [0.019, 0.01], [0.018, 0.06]], [1.1, 1, 0.9], { sides: 10 })
      }
      return
    }
    if (p.kind === "shield") {
      const oak = y.of("cellTop")
      const steel = y.of("cellSteel")
      const g = face(0, 0, 0.03)
      turned(oak, g.o, [[0.3, 0], [0.3, 0.016], [0.24, 0.034], [0.12, 0.05], [0, 0.054]], (t, a) => mul([0.16, 0.2, 0.42], 0.6 + 0.7 * lumps(Math.cos(a * TAU) * (1 - t) * 4 + 5, Math.sin(a * TAU) * (1 - t) * 4)), { axis: f.out, sides: 36 })
      turned(steel, g.o, [[0.302, 0], [0.318, 0.004], [0.318, 0.022], [0.3, 0.027], [0.288, 0.023]], (_, a) => grey(0.7 + 0.5 * lump(a * 20, 2)), { axis: f.out, sides: 36 })
      for (let i = 0; i < 12; i++) rivet(steel, lie(g, Math.cos((i / 12) * TAU) * 0.303, Math.sin((i / 12) * TAU) * 0.303, 0.025), f.out, 0.009)
      // The city's tower, in brass.
      const h = lie(g, 0, 0, 0.044)
      plate(y.of("cellBrass"), { ...g, o: h }, [[-0.1, -0.13], [0.1, -0.13], [0.1, -0.095], [0.07, -0.08], [0.07, 0.05], [0.1, 0.07], [0.1, 0.13], [0.06, 0.13], [0.06, 0.1], [0.022, 0.1], [0.022, 0.13], [-0.022, 0.13], [-0.022, 0.1], [-0.06, 0.1], [-0.06, 0.13], [-0.1, 0.13], [-0.1, 0.07], [-0.07, 0.05], [-0.07, -0.08], [-0.1, -0.095]], 0.012, [0.95, 0.76, 0.42], 0.003)
      return
    }
    if (p.kind === "shelf") {
      // What was taken off whom, ticketed: boots, a rolled cloak, swords tied in a bundle, a jug, a sack.
      const oak = y.of("cellTop")
      for (const v of [0, 0.46]) {
        timber(oak, on(f, p.u - 0.62, p.v + v, 0.14), on(f, p.u + 0.62, p.v + v, 0.14), 0.27, 0.032, UP, mul([0.78, 0.6, 0.43], r(0.9, 1.1)), r, { hewn: true, back: true, wander: 0 })
        for (const e of [-0.46, 0.46]) timber(oak, on(f, p.u + e, p.v + v - 0.2, 0.02), on(f, p.u + e, p.v + v - 0.02, 0.21), 0.04, 0.04, f.right, [0.6, 0.45, 0.32], r, { back: true })
      }
      const hide = y.of("cellHide")
      const put = (u: number, v: number, q = 0.14) => on(f, p.u + u, p.v + v + 0.016, q)
      for (const u of [-0.5, -0.38]) {
        const o = put(u, 0, 0.1)
        tube(hide, curve([add(o, UP, 0.3), add(o, UP, 0.17), add(add(o, UP, 0.07), f.out, 0.012), add(add(o, UP, 0.045), f.out, 0.075), add(add(o, UP, 0.03), f.out, 0.13)], 16), (t) => [0.043 - 0.006 * Math.sin(t * 6), t < 0.55 ? 0.052 : lerp(0.044, 0.024, (t - 0.55) / 0.45)], (t) => mul([0.5, 0.29, 0.17], 0.65 + 0.5 * lumps(t * 9, u * 8)), { sides: 14 })
      }
      const wool = y.of("cellWool")
      const roll = put(0.02, 0.075)
      tube(wool, Array.from({ length: 9 }, (_, i) => add(add(roll, f.right, -0.21 + i * 0.0525), UP, 0.004 * Math.sin(i * 2))), (t) => 0.073 * (0.92 + 0.1 * lumps(t * 9, 4)), (t, a) => mul([0.16, 0.24, 0.17], 0.6 + 0.6 * Math.abs(Math.sin(a * 1.5 + t * 2))), { sides: 18 })
      for (const e of [-0.11, 0.12]) turned(hide, add(roll, f.right, e), [[0.074, -0.011], [0.08, -0.008], [0.08, 0.008], [0.074, 0.011]], [0.4, 0.24, 0.15], { axis: f.right, sides: 18 })
      jug(y, put(0.44, 0), r, 1.05)
      for (let i = 0; i < 4; i++) {
        const o = put(-0.12, 0.47 + (i > 1 ? 0.034 : 0), 0.085 + (i % 2) * 0.052)
        const [a, b] = [add(o, f.right, -0.44 + r(-0.03, 0.03)), add(o, f.right, 0.3)]
        tube(hide, [a, b], [0.022, 0.01], mul(r.pick([[0.42, 0.24, 0.14], [0.2, 0.12, 0.08], [0.5, 0.14, 0.1]] as P3[]), r(0.8, 1.2)), { sides: 10, across: UP })
        const steel = y.of("cellSteel")
        bar(steel, add(b, f.out, -0.07), add(b, f.out, 0.07), 0.016, 0.012, f.right, r)
        tube(hide, [b, add(b, f.right, 0.105)], 0.012, [0.3, 0.18, 0.11], { sides: 9 })
        turned(steel, add(b, f.right, 0.105), [[0.01, 0], [0.02, 0.006], [0.023, 0.018], [0.015, 0.03], [0, 0.034]], grey(0.9), { axis: f.right, sides: 12 })
      }
      const page = y.of("cellPage")
      for (const [u, v] of [[-0.44, -0.075], [0.02, -0.075], [0.44, -0.075], [-0.1, 0.39]]) page.quad(lie(face(u, v, 0.282), -0.022, -0.05), lie(face(u, v, 0.286), 0.024, -0.052), lie(face(u, v, 0.279), 0.022, 0.03), lie(face(u, v, 0.279), -0.024, 0.032), [0, 0], [0.05, 0], [0.05, 0.08], [0, 0.08], [0.95, 0.82, 0.62])
      return
    }
    if (p.kind === "cloak") {
      // A sergeant's cloak on a peg, still wet at the hem.
      tube(iron, curve([on(f, p.u, p.v, 0), on(f, p.u, p.v - 0.01, 0.07), on(f, p.u, p.v + 0.03, 0.1)], 8), 0.009, [1.2, 1.1, 1], { sides: 8 })
      const wool = y.of("cellWool")
      const long = 1.12
      wool.sheet(44, 22, (u, v) => {
        const t = 1 - v
        const wide = lerp(0.07, 0.31, step(0, 0.5, t) * 0.8 + t * 0.2)
        const a = (u - 0.5) * 2
        const deep = 0.055 + 0.09 * step(0, 0.35, t) * Math.sqrt(Math.max(0, 1 - a * a)) + (0.014 + 0.03 * t) * Math.sin(u * 17 + 1.2 * Math.sin(t * 3))
        return on(f, p.u + a * wide * (1 + 0.05 * Math.sin(t * 5)), p.v + 0.02 - t * long - 0.02 * Math.sin(u * 9), Math.max(0.03, deep))
      }, (u, v) => [u * 0.9, v * long], (u, v) => mul([0.1, 0.12, 0.19], lerp(0.45, 1.1, step(0.02, 0.3, v)) * (0.75 + 0.5 * lumps(u * 9, v * 5))))
      return
    }
    const o = p.spot ?? [0, 0, 0]
    if (p.kind === "bucket") {
      cask(y, o, 0.155, 0.3, r, { staves: 13, tone: [0.7, 0.56, 0.42] })
      tube(iron, Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * Math.PI; return add(o, [Math.cos(a) * 0.15, 0.27 + Math.sin(a) * 0.035, 0.02 + Math.sin(a) * 0.145]) }), 0.0045, RUST, { sides: 6 })
      return
    }
    // A tin plate with a crust on it, and a cup on its side.
    const steel = y.of("cellSteel")
    turned(steel, o, [[0, 0.006], [0.07, 0.004], [0.082, 0.008], [0.108, 0.02], [0.112, 0.021], [0.11, 0.018], [0.082, 0.002], [0, 0]].map(([a, b]): P2 => [a, b]).reverse(), grey(0.62), { sides: 28 })
    turned(y.of("wyrmGoods"), add(o, [0.012, 0.006, 0.01]), [[0, 0], [0.05, 0.002], [0.064, 0.014], [0.062, 0.028], [0.05, 0.041], [0.03, 0.049], [0.012, 0.052], [0, 0.0525]], (f, a) => mul([1.05, 0.62, 0.3], 0.5 + 0.55 * lumps(Math.cos(a * TAU) * (1 - f) * 5 + 9, Math.sin(a * TAU) * (1 - f) * 5) + (Math.abs(((a * 4) % 1) - 0.5) < 0.05 && f > 0.55 ? 0.35 : 0)), { sides: 28 })
    turned(steel, add(o, [0.2, 0.036, 0.07]), [[0.034, 0], [0.036, 0.003], [0.036, 0.085], [0.038, 0.088], [0.035, 0.088], [0.033, 0.006], [0, 0.005]], (t) => grey(t > 0.75 ? 0.22 : 0.7), { axis: unit([0.8, 0.03, 0.6]), sides: 20 })
  })
})

export const CELL = { cellFloor, cellWall, cellFrame, cellGrille, cellLamp, cellDesk, cellStool, cellBanner, cellStraw, cellPallet, cellDrain, cellGear }
