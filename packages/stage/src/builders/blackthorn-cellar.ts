import { z } from "zod"
import { TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { glowOn, yard } from "./blackthorn-house"
import { add, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP } from "./fair"
import { type BuildCtx, defineBuilder, num } from "./types"
import { held, hold } from "./wild"
import { board, candle, cask, cheese, cross, curve, dish, flame, len, loaf, lumps, type Soup, step, tube, type Yard } from "./wyrmhall-kit"

// The Blackthorns' wine cellar, as Opus 5.6 builds it: a long vault of rough stone on heavy ribs, bottles standing three
// deep in arched niches, casks in rows with candles burnt down on them, and wet flags between. Everything solid keeps the
// set's own footprint through `as`. Dressed by asset-library/alternatives/blackthorn-cellar.ts.

// ── Tones and measures ───────────────────────────────────────────────────────
const STONE: P3 = [0.084, 0.078, 0.072]
const RIB: P3 = [0.5, 0.345, 0.11]
const BLOCK: P3 = [0.142, 0.138, 0.13]
const FLAG: P3 = [0.088, 0.075, 0.064]
const TIMBER: P3 = [0.62, 0.55, 0.44]
const STAVE: P3 = [1.35, 1.2, 0.98]
const HEAD: P3 = [2.5, 1.85, 1.1]
const NEW: P3 = [1.9, 1.6, 1.15]
const IRON: P3 = [1, 1, 1]
const BRASS: P3 = [0.78, 0.6, 0.34]
const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const DOWN: P3 = [0, -1, 0]
const both = [-1, 1] as const
const [WIDE, SPRING, LONG] = [3.8, 2.5, 22]
// A rib stands between every second pair of racks. Each rack has its own niche behind it.
const PITCH = 2.36
const RIBS = Array.from({ length: 5 }, (_, k) => -1.57 - k * PITCH * 2)
const NICHES = Array.from({ length: 8 }, (_, k) => -2.75 - k * PITCH)
const LAMP = 2.72
const ember = (tone: P3, k: number): P3 => [tone[0] * (1 + 2.7 * k), tone[1] * (1 + 2.1 * k), tone[2] * (1 + 0.7 * k)]
const near = (d: number, reach: number) => Math.exp(-((d / reach) ** 2))

// ── Stone ────────────────────────────────────────────────────────────────────
// One rough block, its arrises broken, standing on `o` and facing right x up.
export function rough(s: Soup, o: P3, right: P3, w: number, h: number, d: number, tone: P3 | ((p: P3) => P3), r: Rand, { round = 0.035, bump = 0.02, cells = 4, skip = "kb" } = {}) {
  const out = cross(right, UP)
  const c = add(o, UP, h / 2)
  const [a, b, e] = [w / 2, h / 2, d / 2]
  const q = Math.min(round, a * 0.6, b * 0.6, e * 0.8)
  const seed = r(0, 60)
  const [u0, v0] = [r(0, 3), r(0, 3)]
  const k = r(0.78, 1.16)
  const shade = typeof tone === "function" ? tone : () => tone
  const at = (x: number, y: number, f: number): P3 => {
    const inner: P3 = [Math.max(q - a, Math.min(a - q, x)), Math.max(q - b, Math.min(b - q, y)), Math.max(q - e, Math.min(e - q, f))]
    const away = unit([x - inner[0], y - inner[1], f - inner[2]])
    const g = q + (lumps(x * 5 + seed, y * 5, f * 5) - 0.5) * bump * 2
    return add(add(add(c, right, inner[0] + away[0] * g), UP, inner[1] + away[1] * g), out, inner[2] + away[2] * g)
  }
  const grid = (long: number) => Math.max(3, Math.min(9, Math.round(long * cells * 2)))
  const side = (name: string, nu: number, nv: number, p: (u: number, v: number) => P3, uv: (u: number, v: number) => P2, dark: number) => skip.includes(name) || s.sheet(nu, nv, (u, v) => p(u * 2 - 1, v * 2 - 1), (u, v) => { const t = uv(u, v); return [t[0] + u0, t[1] + v0] }, (u, v) => { const rim = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2; return mul(shade(p(u * 2 - 1, v * 2 - 1)), k * dark * (1 - 0.5 * step(0.78, 1, rim))) })
  side("f", grid(w), grid(h), (u, v) => at(u * a, v * b, e), (u, v) => [u * w, v * h], 1)
  side("r", grid(d), grid(h), (u, v) => at(a, v * b, -u * e), (u, v) => [u * d, v * h], 0.85)
  side("l", grid(d), grid(h), (u, v) => at(-a, v * b, u * e), (u, v) => [u * d, v * h], 0.85)
  side("t", grid(w), grid(d), (u, v) => at(u * a, b, -v * e), (u, v) => [u * w, v * d], 1.15)
  side("b", grid(w), grid(d), (u, v) => at(u * a, -b, v * e), (u, v) => [u * w, v * d], 0.45)
}
// Courses of rough blocks, `w` wide and `h` high, each with its own joints.
function courses(s: Soup, o: P3, right: P3, w: number, h: number, d: number, tone: (p: P3) => P3, r: Rand, { rise = 0.42, piece = 0.6, round = 0.035, bump = 0.02 } = {}) {
  const n = Math.max(1, Math.round(h / rise))
  const cuts = Array.from({ length: n + 1 }, (_, i) => (i === 0 || i === n ? (i / n) * h : ((i + r(-0.16, 0.16)) / n) * h))
  for (let i = 0; i < n; i++) {
    const m = Math.max(1, Math.round(w / piece + r(-0.4, 0.4)))
    const at = Array.from({ length: m + 1 }, (_, k) => (k === 0 || k === m ? (k / m - 0.5) * w : ((k + r(-0.18, 0.18)) / m - 0.5) * w))
    for (let k = 0; k < m; k++) rough(s, add(add(add(o, right, (at[k] + at[k + 1]) / 2), UP, cuts[i]), cross(right, UP), r(-0.015, 0.02)), right, at[k + 1] - at[k] - 0.012, cuts[i + 1] - cuts[i] - 0.01, d, tone, r, { round, bump })
  }
}
// The stones of an arch about `o`, `R` inside and `t` thick, standing `d` proud.
function voussoirs(s: Soup, o: P3, right: P3, R: number, rise: number, t: number, d: number, n: number, tone: (p: P3) => P3, r: Rand) {
  const out = cross(right, UP)
  for (let i = 0; i < n; i++) {
    const [a0, a1] = [(i / n) * Math.PI + 0.008, ((i + 1) / n) * Math.PI - 0.008]
    const k = r(0.8, 1.15)
    const [u0, v0, lift, seed] = [r(0, 3), r(0, 3), r(-0.012, 0.025), r(0, 50)]
    const p = (a: number, q: number, f: number): P3 => add(add(add(o, right, Math.cos(a) * (R + q)), UP, Math.sin(a) * (rise + q)), out, f)
    // Across its face from the inner edge, rolled over at both arrises.
    const ring: P2[] = [[0, 0], [0, d * 0.7], [0.03, d], [t * 0.35, d + 0.012], [t * 0.7, d + 0.012], [t - 0.03, d], [t, d * 0.7], [t, 0]]
    s.sheet(ring.length - 1, 5, (u, v) => { const [q, f] = ring[Math.round(u * 7)]; const a = lerp(a0, a1, v); const e = Math.min(v, 1 - v) < 0.1 ? -0.025 : 0; return p(a, q, f + lift + e + (lumps(q * 6 + seed, a * 6) - 0.5) * 0.03) }, (u, v) => [u0 + u * (t + d), v0 + v * R * (a1 - a0)], (u, v) => { const [q, f] = ring[Math.round(u * 7)]; return mul(tone(p(lerp(a0, a1, v), q, f)), k * (Math.min(v, 1 - v) < 0.1 ? 0.55 : 1) * (u < 0.1 || u > 0.9 ? 0.6 : 1)) })
  }
}

// ── The vault ────────────────────────────────────────────────────────────────
const NICHE = { half: 1.02, spring: 2.3, rise: 1.24, deep: 0.62 }
// How far a niche is cut in at height `h` and `z` along the wall, from 0 to 1.
function hollow(h: number, zed: number) {
  let best = 0
  for (const c of NICHES) {
    const q = Math.abs(zed - c) / NICHE.half
    if (q >= 1.05) continue
    const top = NICHE.spring + NICHE.rise * Math.sqrt(Math.max(0, 1 - q * q))
    best = Math.max(best, step(-0.03, 0.15, Math.min((1 - q) * NICHE.half, (top - h) * 0.9)))
  }
  return best
}
const curveLong = Math.PI * WIDE
const round = SPRING * 2 + curveLong
// A point on the inside of the cellar, `t` metres up the west wall, over and down the east, and the way in from it.
function shell(t: number): { x: number; h: number; into: P3 } {
  if (t < SPRING) return { x: -WIDE, h: t, into: [1, 0, 0] }
  if (t > SPRING + curveLong) return { x: WIDE, h: round - t, into: [-1, 0, 0] }
  const a = Math.PI - (t - SPRING) / WIDE
  return { x: Math.cos(a) * WIDE, h: SPRING + Math.sin(a) * WIDE, into: [-Math.cos(a), -Math.sin(a), 0] }
}
// The candles on the ribs light the stone about them. The crown is lost in its own smoke.
const lit = (h: number, zed: number) => { let k = 0; for (const c of RIBS) k += near(zed - c, 0.62) * near(h - LAMP - 0.35, h > LAMP ? 1.6 : 0.8); return Math.min(1.15, k) }
const smoked = (h: number) => 1 - 0.62 * step(3.9, 6.2, h)
const bcVault = defineBuilder(z.object({ sky: z.array(z.tuple([num(0, 180), num(-60, 60)])).max(8).default([]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("bcRock")
    const [nu, nv] = [176, 230]
    const point = (t: number, zed: number): P3 => {
      const { x, h, into } = shell(t)
      const cut = hollow(h, zed)
      const coarse = lumps(t * 1.1 + 3, zed * 1.1, 2) - 0.5
      const fine = lumps(t * 3.4, zed * 3.4, 7) - 0.5
      return add([x, h, zed], into, -cut * NICHE.deep + coarse * 0.16 + fine * 0.07 - 0.04)
    }
    s.sheet(nu, nv, (u, v) => point(u * round, lerp(-LONG - 0.02, 0.02, v)), (u, v) => { const [t, zed] = [u * round, lerp(-LONG, 0, v)]; const c = NICHES.reduce((q, n) => (Math.abs(zed - n) < Math.abs(zed - q) ? n : q)); const d = hollow(shell(t).h, zed) * NICHE.deep; return [v * LONG - Math.sign(zed - c) * d, t - (shell(t).h > NICHE.spring ? d : 0)] }, (u, v) => {
      const [t, zed] = [u * round, lerp(-LONG, 0, v)]
      const { h } = shell(t)
      const cut = hollow(h, zed)
      const k = (0.3 + 1.5 * lumps(t * 0.7, zed * 0.7, 9) ** 1.6) * smoked(h) * (0.7 + 0.3 * step(0, 0.9, h))
      const inside = cut * (0.42 + 0.5 * step(NICHE.spring - 0.4, NICHE.spring + NICHE.rise, h))
      return ember(mul(STONE, k * (1 - inside)), lit(h, zed) * (1 - 0.55 * cut))
    })
    // The ribs, plastered long ago and rubbed by every cask that went under them.
    const rib = y.of("bcRib")
    const cross2: P2[] = [[-0.31, -0.08], [-0.3, 0.14], [-0.25, 0.25], [-0.13, 0.3], [0, 0.31], [0.13, 0.3], [0.25, 0.25], [0.3, 0.14], [0.31, -0.08]]
    for (const c of RIBS) {
      const seed = r(0, 40)
      const [a, b] = [SPRING - 0.1, round - SPRING + 0.1]
      rib.sheet(110, cross2.length - 1, (u, v) => {
        const t = lerp(a, b, u)
        const { x, h, into } = shell(t)
        const [q, d] = cross2[Math.round(v * 8)]
        const w = 1 + (lumps(t * 0.9 + seed, 3) - 0.5) * 0.24
        const f = (lumps(t * 2.4 + seed, q * 5) - 0.5) * 0.09
        return add([x, h, c + q * w * 1.12 + (lumps(t * 0.8, seed) - 0.5) * 0.1], into, d * 1.35 + f)
      }, (u, v) => [lerp(a, b, u) + seed, v * 0.95], (u, v) => {
        const t = lerp(a, b, u)
        const { h } = shell(t)
        const face = [0.45, 0.75, 0.95, 1.1, 1.12, 1.1, 0.95, 0.75, 0.45][Math.round(v * 8)]
        return ember(mul(RIB, (0.6 + 0.9 * lumps(t * 1.3 + seed, v * 2)) * face * (1 - 0.55 * step(4.2, 6.3, h))), 0.85 * near(h - LAMP - 0.5, 1.9))
      })
      for (const side of both) {
        const right: P3 = [0, 0, side]
        const o: P3 = [side * (WIDE - 0.26), 0, c]
        const tone = (q: P3): P3 => ember(mul(BLOCK, 0.62 + 0.38 * step(0, 0.8, q[1])), 0.8 * near(q[1] - LAMP, 1.05))
        courses(y.of("bcBlock"), o, right, 0.66, 2.2, 0.52, tone, r, { rise: 0.36, piece: 0.44, round: 0.085, bump: 0.04 })
        rough(y.of("bcBlock"), [side * (WIDE - 0.29), 2.2, c], right, 0.8, 0.24, 0.62, tone, r, { skip: "k" })
      }
    }
    // Slots to the yard above, each in a frame of stones, with the night in it.
    for (const [deg, zed] of p.sky) {
      const a = (deg / 180) * Math.PI
      const into: P3 = [-Math.cos(a), -Math.sin(a), 0]
      const way = unit(cross(Z, into))
      const o: P3 = [Math.cos(a) * (WIDE - 0.02), SPRING + Math.sin(a) * (WIDE - 0.02), zed]
      const q = (i: number, j: number, f: number) => add(add(add(o, way, i), Z, j), into, f)
      const torn = Array.from({ length: 15 }, (_, k): P2 => { const g = (k / 14) * TAU; const w = 0.72 + 0.62 * lumps(Math.cos(g) * 1.9 + deg, Math.sin(g) * 1.9, 5); return [Math.cos(g) * 0.19 * w, Math.sin(g) * 0.5 * w] })
      for (let k = 0; k < 14; k++) { const [g, e] = [torn[k], torn[k + 1]]; y.of("bcSky").tri(q(0, 0, 0.1), q(g[0], g[1], 0.1), q(e[0], e[1], 0.1), [0.45, 0.7], [0.45 + g[0] * 0.2, 0.7 + g[1] * 0.2], [0.45 + e[0] * 0.2, 0.7 + e[1] * 0.2], [1, 1, 1]); y.of("bcSky").tri(q(0, 0, 0.1), q(e[0], e[1], 0.1), q(g[0], g[1], 0.1), [0.45, 0.7], [0.45 + e[0] * 0.2, 0.7 + e[1] * 0.2], [0.45 + g[0] * 0.2, 0.7 + g[1] * 0.2], [1, 1, 1]) }
      const bar = (i0: number, j0: number, i1: number, j1: number) => tube(y.of("bcRib"), [q(i0, j0, 0.07), q(lerp(i0, i1, 0.5), lerp(j0, j1, 0.5), 0.09), q(i1, j1, 0.07)], [0.075, 0.06], mul(STONE, 0.62), { sides: 7 })
      for (let k = 0; k < 14; k += 2) bar(torn[k][0] * 1.16, torn[k][1] * 1.1, torn[k + 2][0] * 1.16, torn[k + 2][1] * 1.1)
      for (const j of [-0.16, 0.14]) tube(y.of("wyrmIron"), [q(-0.2, j, 0.115), q(0.2, j, 0.115)], 0.011, IRON, { sides: 5 })
    }
  })
})

// ── Bottles ──────────────────────────────────────────────────────────────────
const GLASS: P3[] = [[0.026, 0.05, 0.022], [0.05, 0.034, 0.014], [0.012, 0.022, 0.014], [0.016, 0.016, 0.014], [0.05, 0.075, 0.03], [0.1, 0.066, 0.022]]
const FOIL: P3[] = [[0.42, 0.03, 0.022], [0.5, 0.34, 0.1], [0.05, 0.035, 0.03], [0.3, 0.02, 0.03], [0.6, 0.42, 0.15]]
const TALL: P2[] = [[0, 0.004], [0.9, 0], [1, 0.02], [1, 0.58], [0.9, 0.66], [0.5, 0.735], [0.37, 0.79], [0.34, 0.94], [0.42, 0.95], [0.42, 1], [0.28, 1]]
const FAT: P2[] = [[0, 0.004], [1.1, 0], [1.2, 0.03], [1.22, 0.42], [1.06, 0.54], [0.68, 0.68], [0.42, 0.78], [0.35, 0.94], [0.43, 0.95], [0.43, 1], [0.28, 1]]
const FAR: P2[] = [[0.95, 0], [1, 0.58], [0.4, 0.78], [0.36, 1], [0, 1]]
// A bottle on `o`. `fine` is for the front of a shelf, which has labels to read.
function bottle(y: Yard, o: P3, front: P3, r: Rand, { fine = true, axis = UP, size = 1, dust = 0, label = 0.62 }: { fine?: boolean; axis?: P3; size?: number; dust?: number; label?: number } = {}) {
  const s = y.of("bcGlass")
  const [R, H] = [0.0385 * size * r(0.92, 1.08), 0.325 * size * r(0.93, 1.1)]
  const tone = lerp3(r.pick(GLASS), [0.2, 0.15, 0.1], dust * r(0, 0.5))
  const shape = !fine ? FAR : r() < 0.3 ? FAT : TALL
  turned(s, o, shape.map(([a, b]): P2 => [a * R, b * H]), tone, { sides: fine ? 11 : 5, axis })
  if (!fine) { if (r() < 0.6) turned(y.of("bcGoods"), add(o, axis, H * 0.86), [[R * 0.43, 0], [R * 0.45, H * 0.14], [0, H * 0.145]], r.pick(FOIL), { sides: 5, axis }); return H }
  const foil = r.pick(FOIL)
  if (r() < 0.8) turned(y.of("bcFoil"), add(o, axis, H * 0.8), [[R * 0.41, 0], [R * 0.39, H * 0.13], [R * 0.47, H * 0.145], [R * 0.47, H * 0.205], [0, H * 0.21]], foil, { sides: 10, axis })
  else turned(y.of("bcGoods"), add(o, axis, H * 0.99), [[R * 0.3, 0], [R * 0.32, 0.016], [0, 0.018]], [0.62, 0.42, 0.25], { sides: 7, axis })
  if (r() < label) {
    const paper: P3 = mul(r.pick([[0.9, 0.8, 0.6], [0.7, 0.6, 0.42], [1, 0.92, 0.74], [0.5, 0.4, 0.26]] as P3[]), r(0.7, 1.05))
    const side = unit(cross(axis, front))
    const spin = r(-0.35, 0.35)
    const wide = shape === FAT ? 1.22 : 1
    const [h0, h1] = shape === FAT ? [0.1, 0.38] : [0.13, r(0.4, 0.52)]
    y.of("bcGoods").sheet(6, 4, (u, v) => { const a = spin + (u - 0.5) * 2; return add(add(add(o, front, Math.cos(a) * (R * wide + 0.0012)), side, Math.sin(a) * (R * wide + 0.0012)), axis, H * lerp(h0, h1, v)) }, (u, v) => [u * 0.1, v * 0.1], (u, v) => mul(v > 0.4 && v < 0.6 ? foil : paper, Math.abs(u - 0.5) > 0.4 ? 0.75 : 1))
  }
  return H
}
// Bottles lying in a heap, necks out along `front`: `n` in the lowest row.
function heap(y: Yard, o: P3, right: P3, front: P3, n: number, rows: number, r: Rand) {
  const w = 0.086
  for (let j = 0; j < rows; j++) for (let i = 0; i < n - (j % 2); i++) {
    if (j === rows - 1 && r() < 0.3) continue
    const c = add(add(add(o, right, (i - (n - (j % 2) - 1) / 2) * w), UP, 0.043 + j * w * 0.87), front, r(-0.015, 0.02))
    turned(y.of("bcGlass"), c, FAR.map(([a, b]): P2 => [a * 0.04, b * 0.31]), lerp3(r.pick(GLASS), [0.16, 0.12, 0.08], r(0, 0.5)), { sides: 6, axis: front })
    turned(y.of("bcGoods"), add(c, front, 0.268), [[0.0175, 0], [0.0175, 0.045], [0, 0.046]], r.pick(FOIL), { sides: 5, axis: front })
  }
}

// A niche's shelves: rough planks on posts, three deep in bottles. It faces +z, its back in the wall.
const SHELVES = [0.94, 1.48, 2.02]
const bcShelves = defineBuilder(z.object({ as: held, width: num(0.5, 6).default(2.3), covered: num(0, 3).default(0) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const wood = y.of("wyrmPlanks")
    const half = p.width / 2 - 0.02
    const glow = (x: number) => 0.75 + 0.55 * Math.abs(x / half) ** 2
    const plank = (h: number, f: number, w: number, reach: number, k: number, t = 0.058) => board(wood, [-reach, h - t / 2 + r(-0.006, 0.006), f], [reach, h - t / 2 + r(-0.006, 0.006), f], w, t, UP, (q) => mul(TIMBER, k * glow(q[0])), r, { seg: 0.5, chamfer: 0.012, sides: [0.9, 0.9] })
    for (const h of SHELVES) {
      plank(h, 0.27, 0.2, half, 1.15)
      plank(h, 0.075, 0.19, half, 0.8)
      plank(h, -0.14, 0.22, 0.98, 0.55)
      plank(h, -0.36, 0.2, 0.98, 0.4)
      // The front edge is one worn plank on its side.
      board(wood, [-half - 0.01, h - 0.035, 0.372], [half + 0.01, h - 0.035 + r(-0.008, 0.008), 0.372], 0.085, 0.03, Z, (q) => mul(TIMBER, 1.5 * glow(q[0])), r, { seg: 0.4, chamfer: 0.012 })
      for (const i of both) tube(y.of("wyrmIron"), curve([[i * 0.86, h - 0.3, 0.2], [i * 0.86, h - 0.16, 0.27], [i * 0.86, h - 0.075, 0.34]], 7), [0.011, 0.02], IRON, { sides: 5 })
    }
    for (const i of both) board(wood, [i * (half - 0.05), 0, 0.29], [i * (half - 0.05), SHELVES[2] - 0.05, 0.29], 0.11, 0.1, Z, (q) => mul(TIMBER, 0.75 + 0.3 * step(0.3, 2, q[1])), r, { seg: 0.5, chamfer: 0.012 })
    // Bins of laid bottles under them, on a stone kerb.
    rough(y.of("bcBlock"), [0, 0, 0.17], X, p.width - 0.06, 0.13, 0.34, mul(BLOCK, 0.5), r)
    for (const c of [-0.72, 0, 0.72]) heap(y, [c, 0.13, 0.0], X, Z, 7, 5, r)
    for (const c of [-0.37, 0.37]) board(wood, [c, 0.1, 0.17], [c, 0.9, 0.17], 0.36, 0.035, X, mul(TIMBER, 0.7), r, { back: true })
    for (const [level, h] of SHELVES.entries()) {
      const gap = r() < 0.55 ? r(-0.8, 0.8) : 9
      const wide = r(0.1, 0.24)
      for (let row = 0; row < 3; row++) {
        const f = 0.3 - row * 0.115
        const reach = row < 2 ? half - 0.1 : 0.92
        for (let x = -reach; x < reach; x += r(0.083, 0.099)) {
          if (Math.abs(x - gap) < wide && row < 2) continue
          bottle(y, [x, h + 0.001, f + r(-0.012, 0.012)], Z, r, { fine: row === 0, dust: 0.6, size: level === 2 ? r(1.02, 1.16) : 1 })
        }
      }
      if (gap < 9) {
        // Where some have been drunk, something else stands.
        const o: P3 = [gap, h, 0.24]
        const what = r()
        if (what < 0.45) { candle(y, ctx, o, r, { high: 0.13, thick: 0.026, halo: 0.26 }) }
        else if (what < 0.7) { heap(y, add(o, Z, -0.18), X, Z, 3, 3, r) }
        else jar(y, o, r, 0.9)
      }
    }
  })
})
// A stoppered jar of clay, for oil or vinegar.
function jar(y: Yard, o: P3, r: Rand, k = 1) {
  const tone = r.pick([[0.62, 0.3, 0.14], [0.5, 0.34, 0.2], [0.34, 0.2, 0.12]] as P3[])
  turned(y.of("bcClay"), o, ([[0, 0.002], [0.055, 0], [0.085, 0.06], [0.092, 0.13], [0.07, 0.2], [0.04, 0.235], [0.036, 0.26], [0.05, 0.275], [0.038, 0.278], [0, 0.27]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), (f) => mul(tone, 0.7 + 0.4 * f), { sides: 18 })
}
// A long jar hung on a rib in an iron ring, glazed and crackled.
function amphora(y: Yard, o: P3, out: P3, r: Rand) {
  const c = add(o, out, 0.17)
  const tone = r.pick([[0.62, 0.34, 0.13], [0.5, 0.26, 0.095], [0.7, 0.4, 0.17]] as P3[])
  const seed = r(0, 40)
  turned(y.of("bcClay"), add(c, UP, -0.52), [[0, 0], [0.03, 0.005], [0.045, 0.05], [0.085, 0.16], [0.125, 0.29], [0.138, 0.4], [0.118, 0.48], [0.075, 0.535], [0.062, 0.57], [0.085, 0.6], [0.09, 0.615], [0.06, 0.61], [0.05, 0.57]], (f, a) => mul(tone, (0.45 + 0.75 * lumps(a * 7 + seed, f * 5)) * (Math.abs(f - 0.62) < 0.05 ? 0.45 : 1)), { sides: 22 })
  tube(y.of("wyrmIron"), Array.from({ length: 21 }, (_, i): P3 => add(add(c, UP, -0.045), [Math.cos((i / 20) * TAU) * 0.13, 0, Math.sin((i / 20) * TAU) * 0.13])), 0.009, IRON, { sides: 5, caps: false })
  for (const h of [-0.045, 0.02]) tube(y.of("wyrmIron"), [add(o, UP, h - 0.05), add(add(o, out, 0.06), UP, h)], 0.01, IRON, { sides: 5 })
}

// ── Casks ────────────────────────────────────────────────────────────────────
// What is burnt into a head: a ring, and in it a branch with its thorns.
function brand(s: Soup, o: P3, out: P3, k: number, tone: P3) {
  const right = cross(UP, out)
  const at = (a: number, b: number) => add(add(add(o, out, 0.0035), right, a * k), UP, b * k)
  const line = (pts: P2[], w: number) => { for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const n: P2 = [(-(b[1] - a[1]) / d) * w, ((b[0] - a[0]) / d) * w]; s.quad(at(a[0] - n[0], a[1] - n[1]), at(b[0] - n[0], b[1] - n[1]), at(b[0] + n[0], b[1] + n[1]), at(a[0] + n[0], a[1] + n[1]), [0, 0], [0.1, 0], [0.1, 0.02], [0, 0.02], tone); s.quad(at(a[0] + n[0], a[1] + n[1]), at(b[0] + n[0], b[1] + n[1]), at(b[0] - n[0], b[1] - n[1]), at(a[0] - n[0], a[1] - n[1]), [0, 0], [0.1, 0], [0.1, 0.02], [0, 0.02], tone) } }
  line(Array.from({ length: 25 }, (_, i): P2 => [Math.cos((i / 24) * TAU), Math.sin((i / 24) * TAU)]), 0.045)
  line([[-0.1, -0.75], [0.06, -0.3], [-0.04, 0.1], [0.08, 0.72]], 0.055)
  for (const [x, h, i] of [[0.02, -0.42, 1], [0.05, -0.2, -1], [-0.02, 0.05, 1], [0, 0.25, -1], [0.05, 0.45, 1]] as const) line([[x, h], [x + i * 0.3, h + 0.16], [x + i * 0.42, h + 0.4]], 0.04)
}
// A tap in a cask's head, on `o`, pointing along `out`.
function tap(y: Yard, o: P3, out: P3) {
  const g = y.of("bcBrass")
  turned(g, o, [[0.026, 0], [0.03, 0.008], [0.017, 0.014], [0.015, 0.05], [0.022, 0.056], [0.022, 0.078], [0.013, 0.084], [0.012, 0.11]], BRASS, { sides: 12, axis: out })
  tube(g, curve([add(o, out, 0.1), add(add(o, out, 0.135), UP, -0.008), add(add(o, out, 0.14), UP, -0.05)], 6), 0.012, BRASS, { sides: 8 })
  turned(g, add(add(o, out, 0.066), UP, 0.015), [[0.008, 0], [0.008, 0.035], [0.012, 0.04], [0, 0.044]], BRASS, { sides: 8 })
  const side = cross(UP, out)
  tube(g, [add(add(add(o, out, 0.066), UP, 0.055), side, -0.032), add(add(add(o, out, 0.066), UP, 0.055), side, 0.032)], (f) => 0.0055 + 0.004 * Math.abs(f - 0.5) * 2, BRASS, { sides: 6 })
}
// Hoops with a rivet where each laps, over the plain ones.
export function hoops(y: Yard, o: P3, axis: P3, R: number, L: number, r: Rand) {
  const s = y.of("bcHoop")
  const belly = (f: number) => R * (0.83 + 0.17 * Math.sin(f * Math.PI) ** 0.85)
  for (const [f, w] of [[0.04, 0.085], [0.175, 0.062], [0.315, 0.056], [0.685, 0.056], [0.825, 0.062], [0.96, 0.085]]) {
    const [a, b] = [belly(Math.max(0, f - w / L / 2)), belly(Math.min(1, f + w / L / 2))]
    const k = r(0.75, 1.15)
    turned(s, add(o, axis, L * f - w / 2), [[a - 0.004, 0], [a + 0.0075, 0.001], [a + 0.01, 0.005], [(a + b) / 2 + 0.0115, w / 2], [b + 0.01, w - 0.005], [b + 0.0075, w - 0.001], [b - 0.004, w]], (e, g) => mul(IRON, k * (0.85 + 0.3 * lumps(g * 14, f * 20)) * (e < 0.2 || e > 0.8 ? 1.35 : 1)), { sides: 44, axis })
    const at = r(0.3, 2.8)
    const [u, v]: [P3, P3] = Math.abs(axis[1]) > 0.9 ? [X, Z] : [unit(cross(UP, axis)), UP]
    for (const q of [-0.02, 0.02]) { const d = add(mul(u, Math.cos(at + q * 3)), v, Math.sin(at + q * 3)); turned(s, add(add(o, axis, L * f), d, (a + b) / 2 + 0.0105), [[0.01, 0], [0.0075, 0.005], [0, 0.0065]], IRON, { sides: 6, axis: d }) }
  }
}
// A cask's head: seven boards of clean oak, darker where they meet the staves.
function end(s: Soup, o: P3, R: number, tone: P3, r: Rand) {
  for (let i = 0; i < 7; i++) {
    const [x0, x1] = [(i / 3.5 - 1) * R, ((i + 1) / 3.5 - 1) * R]
    const [strip, v0, k] = [Math.floor(r(0, 6)) / 6, r(0, 4), r(0.82, 1.14)]
    s.sheet(4, 8, (u, v) => { const x = lerp(x0, x1, u); return [o[0] + x, o[1] + (v * 2 - 1) * Math.sqrt(Math.max(0, R * R - x * x)), o[2]] }, (u, v) => [strip + 0.01 + u * 0.14, v0 + v * 2 * R], (u, v) => { const x = lerp(x0, x1, u); const q = Math.hypot(x, (v * 2 - 1) * Math.sqrt(Math.max(0, R * R - x * x))) / R; return mul(tone, k * (1 - 0.62 * step(0.72, 1, q)) * (u < 0.1 || u > 0.9 ? 0.55 : 1)) })
  }
}
// The staves alone: the plain hoops that come with them are left off, since better ones go on after.
const nothing = new Proxy({}, { get: () => () => {} }) as Soup
export const unbound = (y: Yard) => ({ of: (name: string) => (name === "wyrmIron" ? nothing : y.of(name)) }) as unknown as Yard
// One cask lying on its side, its head toward +z.
function lain(y: Yard, x: number, h: number, back: number, R: number, L: number, r: Rand, { taps = 0.3, marks = 0.75, k = 1 } = {}) {
  const tone = mul(lerp3(STAVE, [1.3, 1, 0.68], r()), r(0.75, 1.12) * k)
  const o: P3 = [x, h, back]
  cask(unbound(y), o, R, L, r, { axis: Z, tone, staves: 22 })
  hoops(y, o, Z, R, L, r)
  const face: P3 = [x, h, back + L * 0.955]
  end(y.of("wyrmPlanks"), add(face, Z, 0.002), R * 0.83 * 1.03, mul(lerp3(HEAD, [2.1, 1.35, 0.7], r()), r(0.7, 1.1) * k), r)
  if (r() < marks) brand(y.of("bcGoods"), add(face, UP, 0.06), Z, R * 0.32, [0.045, 0.022, 0.012])
  if (r() < 0.45) y.of("bcGoods").sheet(3, 3, (u, v) => [x + R * 0.42 + (u - 0.5) * 0.1, h - R * 0.3 + (v - 0.5) * 0.13, face[2] + 0.004 + (v < 0.1 ? 0.012 : 0)], (u, v) => [u * 0.1, v * 0.13], (u, v) => mul([0.72, 0.58, 0.38], v > 0.3 && v < 0.75 && u > 0.2 && u < 0.8 ? 0.6 : 0.9))
  if (r() < taps) tap(y, add(face, UP, -R * 0.62), Z)
  else turned(y.of("wyrmPlanks"), add(face, UP, -R * 0.62), [[0.026, 0], [0.022, 0.028], [0, 0.03]], mul(TIMBER, 0.7), { sides: 10, axis: Z })
  // The bung in its belly.
  turned(y.of("wyrmPlanks"), [x, h + R - 0.004, back + L * 0.5], [[0.036, 0], [0.03, 0.03], [0, 0.034]], mul(TIMBER, 1.1), { sides: 12 })
}
const bcCasks = defineBuilder(z.object({ as: held, r: num(0.2, 1.5), length: num(0.4, 3), count: z.number().int().min(1).max(8), tiers: z.number().int().min(1).max(3), gap: num(0, 1).default(0.06) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [R, L] = [p.r, p.length]
    const every = 2 * R + p.gap
    const wide = p.count * every
    const belly = (f: number) => R * (0.83 + 0.17 * Math.sin(f * Math.PI) ** 0.85)
    for (let t = 0; t < p.tiers; t++) for (let i = 0; i < p.count - t; i++) lain(y, -wide / 2 + every / 2 + i * every + (t * every) / 2, R + 0.16 + t * R * 1.72, -L / 2, R, L, r, { taps: t ? 0 : 0.5 })
    // Two rails under them, chocked, with their ends sawn long.
    const wood = y.of("wyrmPlanks")
    for (const f of [L * 0.33, -L * 0.33]) {
      board(wood, [-wide / 2 - 0.06, 0.08, f], [wide / 2 + 0.06, 0.08, f], 0.17, 0.16, f > 0 ? Z : [0, 0, -1], mul(TIMBER, 0.85), r, { chamfer: 0.014, back: true })
      for (let i = 0; i <= p.count; i++) for (const side of i === 0 ? [1] : i === p.count ? [-1] : both) {
        const x = -wide / 2 + i * every
        const q = (a: number, h: number, g: number): P3 => [x + side * a, h, f + g]
        const s = wood
        const [a, b, c] = [0.005, 0.2, 0.17]
        // A wedge up against the staves.
        for (const g of both) { const pts = [q(a, 0.16, g * 0.075), q(b, 0.16, g * 0.075), q(a, 0.16 + c, g * 0.075)]; const o = g * side > 0 ? pts : [pts[0], pts[2], pts[1]]; s.tri(o[0], o[1], o[2], [0.02, 0], [0.06, 0], [0.02, 0.2], mul(TIMBER, 0.9)) }
        const lid = [q(b, 0.16, -0.075), q(a, 0.16 + c, -0.075), q(a, 0.16 + c, 0.075), q(b, 0.16, 0.075)]
        s.quad(...((side > 0 ? lid : [lid[1], lid[0], lid[3], lid[2]]) as [P3, P3, P3, P3]), [0.02, 0], [0.02, 0.26], [0.07, 0.26], [0.07, 0], mul(TIMBER, 0.75))
      }
    }
    // Somebody works here: candles burnt down on the staves, cups, and the bottle being filled.
    const top = p.tiers - 1
    for (let i = 0; i < p.count - top; i++) {
      const x = -wide / 2 + every / 2 + i * every + (top * every) / 2
      const y0 = R + 0.16 + top * R * 1.72
      const on = (f: number, a = 0): P3 => [x + a, y0 + Math.sqrt(belly(f) ** 2 - a * a) - 0.006, -L / 2 + f * L]
      if (r() < 0.62) { const f = r(0.6, 0.84); wax(y, on(f), r); candle(y, ctx, on(f), r, { high: r(0.08, 0.2), thick: r(0.022, 0.034), halo: 0.31 }) }
      if (r() < 0.5) { const f = r(0.18, 0.4); for (let q = 0; q < 2; q++) cup(y, on(f + q * 0.1, r(-0.04, 0.04)), r) }
      if (r() < 0.42) for (let q = 0; q < 3; q++) bottle(y, on(0.36 + q * 0.09 + r(-0.01, 0.01), r(-0.06, 0.06)), Z, r, { size: 1.05 })
    }
  })
})
// Where wax has run and set.
const wax = (y: Yard, o: P3, r: Rand) => { const seed = r(0, 30); turned(y.of("wyrmWax"), add(o, UP, -0.012), [[0.085, 0], [0.07, 0.012], [0.04, 0.019], [0, 0.021]], (f, a) => mul([0.8, 0.62, 0.4], 0.7 + 0.4 * lumps(a * 6 + seed, f * 3)), { sides: 14, lobes: 5, depth: 0.25, phase: seed }) }
const cup = (y: Yard, o: P3, r: Rand) => turned(y.of("bcClay"), o, [[0, 0.002], [0.034, 0], [0.04, 0.03], [0.046, 0.062], [0.04, 0.064], [0.034, 0.02], [0, 0.018]], mul([0.9, 0.5, 0.22], r(0.7, 1.15)), { sides: 14 })

// ── Lamps ────────────────────────────────────────────────────────────────────
function links(s: Soup, a: P3, b: P3, { long = 0.075, wide = 0.02, thick = 0.0065, tone = IRON } = {}) {
  const L = len(sub(b, a))
  const d = unit(sub(b, a))
  const [u, v] = Math.abs(d[1]) > 0.9 ? [X, Z] : [unit(cross(UP, d)), UP]
  const n = Math.max(1, Math.round(L / (long * 0.8)))
  for (let i = 0; i < n; i++) {
    const c = lerp3(a, b, (i + 0.5) / n)
    const side = i % 2 ? u : v
    tube(s, Array.from({ length: 11 }, (_, k): P3 => { const q = (k / 10) * TAU; return add(add(c, d, Math.sin(q) * long * 0.55), side, Math.cos(q) * wide) }), thick, tone, { sides: 5, caps: false })
  }
}
// A cartwheel of oak bound in iron, a basket of scrolls under it, and its chains drawn up to one hook.
const bcWheel = defineBuilder(z.object({ ring: num(1, 10), top: num(1, 12), radius: num(0.3, 3).default(0.92), count: z.number().int().min(4).max(24).default(16) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const [h, R] = [p.ring, p.radius]
    const o: P3 = [0, h, 0]
    const iron = y.of("wyrmIron")
    const brass = y.of("bcBrass")
    const grain = (f: number, a: number) => mul(TIMBER, (f > 0.5 ? 0.42 : 1.25 + 0.6 * lumps(a * 24, f * 3)) * (Math.abs(((a * 8) % 1) - 0.5) > 0.485 ? 0.4 : 1))
    turned(y.of("wyrmPlanks"), add(o, UP, -0.075), [[R - 0.06, -0.03], [R + 0.05, -0.03], [R + 0.062, -0.018], [R + 0.062, 0.138], [R + 0.05, 0.15], [R - 0.06, 0.15], [R - 0.07, 0.138], [R - 0.07, -0.018], [R - 0.06, -0.03]], grain, { sides: 56 })
    for (const q of [-0.108, 0.05]) turned(brass, add(o, UP, q), [[R + 0.055, 0], [R + 0.076, 0.002], [R + 0.08, 0.017], [R + 0.076, 0.032], [R + 0.055, 0.034]], mul(BRASS, 1.1), { sides: 56 })
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; const d: P3 = [Math.cos(a), 0, Math.sin(a)]; turned(brass, add(o, d, R + 0.055), [[0.02, 0], [0.018, 0.008], [0.008, 0.014], [0, 0.015]], BRASS, { sides: 8, axis: d }) }
    // The basket: scrolls that run in under it to a boss.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.2
      const d: P3 = [Math.cos(a), 0, Math.sin(a)]
      const q = (e: number, g: number) => add(add(o, d, e * R), UP, g)
      tube(iron, curve([q(0.98, -0.07), q(1.02, -0.17), q(0.86, -0.29), q(0.6, -0.33), q(0.34, -0.29), q(0.1, -0.35)], 20), [0.017, 0.027], IRON, { sides: 6 })
      tube(iron, curve([q(0.86, -0.28), q(0.74, -0.2), q(0.62, -0.12), q(0.7, -0.07), q(0.77, -0.11), q(0.72, -0.15)], 14), (f) => [0.014, 0.021 * (1.1 - 0.5 * f)], IRON, { sides: 5 })
      tube(iron, curve([q(0.5, -0.32), q(0.4, -0.2), q(0.27, -0.16), q(0.22, -0.22), q(0.29, -0.25)], 12), (f) => [0.013, 0.019 * (1.1 - 0.5 * f)], IRON, { sides: 5 })
    }
    turned(iron, add(o, UP, -0.46), [[0, 0], [0.025, 0.01], [0.03, 0.035], [0.014, 0.055], [0.07, 0.08], [0.1, 0.12], [0.07, 0.15], [0.02, 0.17], [0, 0.17]], IRON, { sides: 16 })
    tube(iron, Array.from({ length: 33 }, (_, i): P3 => add(add(o, UP, -0.31), [Math.cos((i / 32) * TAU) * R * 0.62, 0, Math.sin((i / 32) * TAU) * R * 0.62])), 0.012, IRON, { sides: 6, caps: false })
    // Candles in their pans.
    for (let i = 0; i < p.count; i++) {
      const a = (i / p.count) * TAU + 0.12 + r(-0.06, 0.06)
      const c = add(o, [Math.cos(a) * R, 0, Math.sin(a) * R], 1)
      const pan = add(c, UP, 0.065)
      turned(brass, pan, [[0.02, 0], [0.028, 0.012], [0.018, 0.02], [0.06, 0.032], [0.066, 0.044], [0.05, 0.038], [0.024, 0.04], [0.022, 0.05]], BRASS, { sides: 14 })
      candle(y, ctx, add(pan, UP, 0.042), r, { high: r(0.11, 0.3), thick: 0.019, halo: 0.3 })
    }
    // Chains to a hub, and the hub to the crown of the vault.
    const hub = add(o, UP, 1.02)
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.5; links(iron, add(add(o, [Math.cos(a) * R, 0, Math.sin(a) * R], 0.97), UP, 0.07), add(hub, [Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07], 1), { long: 0.1, wide: 0.029, thick: 0.0105 }) }
    turned(iron, add(hub, UP, -0.05), [[0, 0], [0.05, 0.01], [0.09, 0.05], [0.1, 0.075], [0.06, 0.1], [0.03, 0.13], [0.045, 0.17], [0.02, 0.2]], IRON, { sides: 16 })
    links(iron, add(hub, UP, 0.14), [0, p.top, 0], { long: 0.12, wide: 0.036, thick: 0.013 })
  })
})
// A bracket of scrolled iron on a rib with candles in it, and the glow of them on the stone.
function bracket(y: Yard, ctx: BuildCtx, o: P3, out: P3, r: Rand, { arms = 2, size = 1 }: { arms?: number; size?: number } = {}) {
  const right = cross(UP, out)
  const g = y.of("bcBrass")
  const at = (f: number, h: number, x = 0) => add(add(add(o, out, f * size), UP, h * size), right, x * size)
  turned(g, at(0, 0.02), [[0.075 * size, 0], [0.08 * size, 0.01], [0.05 * size, 0.02], [0.035 * size, 0.04], [0, 0.045]], BRASS, { sides: 14, axis: out })
  tube(g, curve([at(0.01, -0.2), at(0.04, -0.13), at(0.03, -0.04), at(0.1, -0.02), at(0.18, -0.08), at(0.25, -0.05), at(0.26, 0.03)], 20), [0.011 * size, 0.015 * size], BRASS, { sides: 7 })
  tube(g, curve([at(0.06, -0.05), at(0.12, -0.15), at(0.2, -0.15), at(0.21, -0.09), at(0.165, -0.085)], 14), (f) => [0.009 * size, 0.013 * size * (1.1 - 0.5 * f)], BRASS, { sides: 6 })
  for (let i = 0; i < arms; i++) {
    const x = arms === 1 ? 0 : (i / (arms - 1) - 0.5) * 0.3
    if (x) tube(g, curve([at(0.18, -0.06), at(0.22, -0.09, x * 0.5), at(0.25, -0.05, x), at(0.25, 0.02, x)], 10), 0.0095 * size, BRASS, { sides: 6 })
    const c = at(0.255, 0.02 + (x ? 0 : 0.02), x)
    turned(g, c, ([[0.012, 0], [0.024, 0.012], [0.016, 0.02], [0.05, 0.034], [0.056, 0.046], [0.04, 0.04], [0.022, 0.042]] as P2[]).map(([a, b]): P2 => [a * size, b * size]), BRASS, { sides: 14 })
    candle(y, ctx, add(c, UP, 0.04 * size), r, { high: r(0.09, 0.2) * size, thick: 0.02 * size, halo: 0.38 })
  }
  glowOn(ctx, at(0.02, 0.2), out, 1.35 * size, "bcGlow")
}
const bcSconces = defineBuilder(z.object({ bare: z.array(z.number().int().min(0).max(20)).max(10).default([]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    RIBS.forEach((zed, i) => {
      for (const side of both) {
        const out: P3 = [-side, 0, 0]
        const k = i * 2 + (side > 0 ? 1 : 0)
        if (p.bare.includes(k)) continue
        bracket(y, ctx, [side * (WIDE - 0.6), LAMP - 0.42, zed], out, r, { arms: 2 + (k % 2), size: 1.05 })
        if (k % 3 !== 2) amphora(y, [side * (WIDE - 0.52), 1.94, zed + (side > 0 ? -0.02 : 0.02)], out, r)
      }
    })
  })
})
// A pitch torch in an iron basket, where the set has one.
const bcTorch = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const iron = y.of("wyrmIron")
    turned(iron, [0, -0.04, 0], [[0.075, 0], [0.08, 0.014], [0.05, 0.026], [0, 0.03]], IRON, { sides: 12, axis: Z })
    tube(iron, curve([[0, -0.2, 0.01], [0, -0.14, 0.12], [0, -0.05, 0.19], [0, 0, 0.24]], 12), [0.014, 0.02], IRON, { sides: 7 })
    tube(y.of("wyrmPlanks"), [[0, -0.34, 0.2], [0, 0.18, 0.26]], (f) => 0.02 + 0.012 * f, mul(TIMBER, 0.8), { sides: 9 })
    for (const h of [0.02, 0.2]) tube(iron, Array.from({ length: 15 }, (_, i): P3 => [Math.cos((i / 14) * TAU) * 0.062, h, 0.25 + Math.sin((i / 14) * TAU) * 0.062]), 0.009, IRON, { sides: 5, caps: false })
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; tube(iron, curve([[Math.cos(a) * 0.03, -0.04, 0.25 + Math.sin(a) * 0.03], [Math.cos(a) * 0.066, 0.06, 0.25 + Math.sin(a) * 0.066], [Math.cos(a) * 0.075, 0.26, 0.25 + Math.sin(a) * 0.075]], 7), 0.008, IRON, { sides: 5 }) }
    turned(y.of("bcGoods"), [0, 0.08, 0.255], [[0.03, 0], [0.052, 0.03], [0.05, 0.11], [0, 0.15]], [0.03, 0.02, 0.014], { sides: 10 })
    for (let i = 0; i < 5; i++) flame(ctx, [r(-0.025, 0.025), 0.18 + i * 0.012, 0.255 + r(-0.025, 0.025)], r(0.16, 0.3), i ? 0 : 1.1)
    glowOn(ctx, [0, 0.4, 0.02], Z, 2.4, "bcGlow")
  })
})
// A standing branch of black iron, as tall as a man's chest.
const bcStand = defineBuilder(z.object({ as: held, height: num(0.5, 3).default(1.5) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const iron = y.of("wyrmIron")
    const H = p.height
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; const q = (e: number, h: number): P3 => [Math.cos(a) * e, h, Math.sin(a) * e]; tube(iron, curve([q(0.012, 0.42), q(0.05, 0.22), q(0.15, 0.1), q(0.22, 0.012), q(0.25, 0.03), q(0.23, 0.055)], 16), [0.012, 0.016], IRON, { sides: 6 }) }
    tube(iron, Array.from({ length: 24 }, (_, i): P3 => [Math.sin(i * 1.3) * 0.004, 0.2 + (i / 23) * (H - 0.2), Math.cos(i * 1.3) * 0.004]), 0.014, IRON, { sides: 7 })
    for (const h of [0.46, H * 0.62]) turned(iron, [0, h, 0], [[0.014, 0], [0.034, 0.015], [0.034, 0.03], [0.014, 0.045]], IRON, { sides: 12 })
    for (let i = 0; i < 5; i++) {
      const a = (i / 4) * TAU
      const e = i === 4 ? 0 : 0.17
      const q = (g: number, h: number): P3 => [Math.cos(a) * g, h, Math.sin(a) * g]
      if (e) tube(iron, curve([q(0.01, H - 0.2), q(0.09, H - 0.24), q(e, H - 0.16), q(e, H - 0.06)], 12), 0.009, IRON, { sides: 6 })
      const c = q(e, H - (e ? 0.06 : 0))
      turned(iron, c, [[0.012, 0], [0.045, 0.012], [0.05, 0.022], [0.03, 0.016], [0.02, 0.02]], IRON, { sides: 12 })
      candle(y, ctx, add(c, UP, 0.015), r, { high: r(0.1, 0.22), thick: 0.018, halo: 0.34 })
    }
  })
})

// ── The floor ────────────────────────────────────────────────────────────────
// Flags of every shape laid close, worn hollow down the middle and wet where the walls weep.
const bcFlags = defineBuilder(z.object({ x0: num(-60, 60), x1: num(-60, 60), z0: num(-60, 60), z1: num(-60, 60), dark: z.array(z.tuple([num(-60, 60), num(-60, 60), num(0, 10), num(0, 10), num(0, 1)])).max(60).default([]), warm: z.array(z.tuple([num(-60, 60), num(-60, 60), num(0, 6)])).max(60).default([]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("bcFlag")
    const joint = y.of("bcJoint")
    // Laid in rows across the room, no two rows or stones of a size, and every edge worn out of true.
    const rows: number[] = [p.z0]
    while (rows[rows.length - 1] < p.z1 - 0.2) rows.push(rows[rows.length - 1] + r(0.25, 0.42))
    rows[rows.length - 1] = p.z1
    const edge = (j: number, x: number) => rows[j] + (j === 0 || j === rows.length - 1 ? 0 : (lumps(x * 1.2, j * 5.7, 2) - 0.5) * 0.2)
    const stones: P2[][] = []
    for (let j = 0; j < rows.length - 1; j++) {
      let [x, lean] = [p.x0, 0]
      while (x < p.x1 - 0.01) {
        let next = x + r(0.38, 1) * (r(0, 1) < 0.2 ? 0.6 : 1)
        if (next > p.x1 - 0.3) next = p.x1
        const tilt = next === p.x1 ? 0 : r(-0.05, 0.05)
        const c = r(0.03, 0.07)
        const [l0, l1, r0, r1] = [x - lean, x + lean, next - tilt, next + tilt]
        const m = (x + next) / 2
        stones.push([[l0 + c, edge(j, l0 + c)], [l0, edge(j, l0) + c], [l1, edge(j + 1, l1) - c], [l1 + c, edge(j + 1, l1 + c)], [m, edge(j + 1, m)], [r1 - c, edge(j + 1, r1 - c)], [r1, edge(j + 1, r1) - c], [r0, edge(j, r0) + c], [r0 - c, edge(j, r0 - c)], [m, edge(j, m)]])
        ;[x, lean] = [next, tilt]
      }
    }
    const shade = (x: number, zed: number): P3 => {
      let k = (0.55 + 0.45 * step(0, 1.7, Math.min(x - p.x0, p.x1 - x))) * (0.8 + 0.4 * lumps(x * 0.6, zed * 0.6, 3))
      for (const [a, b, u, v, d] of p.dark) k *= 1 - d * near(Math.max(0, Math.abs(x - a) - u), 0.22) * near(Math.max(0, Math.abs(zed - b) - v), 0.22)
      let w = 0
      for (const [a, b, q] of p.warm) w += near(Math.hypot(x - a, zed - b), q)
      return ember(mul(FLAG, k), Math.min(1, w) * 0.7)
    }
    for (const ring of stones) {
      const m: P2 = [0, 0]
      for (const q of ring) { m[0] += q[0] / ring.length; m[1] += q[1] / ring.length }
      const [k, lift, u0, v0, spin, tx, tz] = [r(0.62, 1.25), r(-0.006, 0.006), r(0, 3), r(0, 3), r(-0.12, 0.12), r(-0.012, 0.012), r(-0.012, 0.012)]
      const uv = (q: P2): P2 => [u0 + (q[0] - m[0]) * Math.cos(spin) - (q[1] - m[1]) * Math.sin(spin), v0 + (q[0] - m[0]) * Math.sin(spin) + (q[1] - m[1]) * Math.cos(spin)]
      // Rings from the joint in: down in the joint, the worn edge, and the flat.
      const cuts = ring.length * 3
      const rim = (f: number): P2 => { const g = f * ring.length; const e = Math.floor(g) % ring.length; const [a, b] = [ring[e], ring[(e + 1) % ring.length]]; return [lerp(a[0], b[0], g - Math.floor(g)), lerp(a[1], b[1], g - Math.floor(g))] }
      const size = Math.sqrt(ring.reduce((t, q, e) => { const n = ring[(e + 1) % ring.length]; return t + (q[0] * n[1] - n[0] * q[1]) / 2 }, 0) ** 2) ** 0.5 || 0.3
      const steps: P2[] = [[1, -0.02], [1 - 0.01 / size, -0.008], [1 - 0.055 / size, 0.003], [0.55, 0.003], [0, 0]]
      const at = (u: number, v: number): P3 => { const [q, h] = steps[Math.round(v * 4)]; const e = rim(u); const x = m[0] + (e[0] + (lumps(e[0] * 3.1, e[1] * 3.1, 11) - 0.5) * 0.09 - m[0]) * q; const zed = m[1] + (e[1] + (lumps(e[0] * 3.1, e[1] * 3.1, 23) - 0.5) * 0.09 - m[1]) * q; return [x, h + lift + (x - m[0]) * tx + (zed - m[1]) * tz + (lumps(x * 5, zed * 5, 4) - 0.5) * 0.008 * (h > -0.01 ? 1 : 0), zed] }
      const tone = (q: P3, dim: number) => mul(shade(q[0], q[2]), k * dim)
      joint.sheet(cuts, 2, (u, v) => at(u, v / 2), (u, v) => { const q = at(u, v / 2); return uv([q[0], q[2]]) }, (u, v) => tone(at(u, v / 2), v < 0.3 ? 0.3 : v < 0.7 ? 0.7 : 1.1))
      s.sheet(cuts, 2, (u, v) => at(u, 0.5 + v / 2), (u, v) => { const q = at(u, 0.5 + v / 2); return uv([q[0], q[2]]) }, (u, v) => tone(at(u, 0.5 + v / 2), 1))
    }
  })
})
// Little lights and empties on the flags, at the feet of the casks. `spots` are where, how many candles, and whether bottles lie about.
const bcLeavings = defineBuilder(z.object({ spots: z.array(z.tuple([num(-60, 60), num(-60, 60), num(0, 8), num(0, 8), num(0, 8)])).max(40) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    for (const [x, zed, lights, stood, lying] of p.spots) {
      const about = (q: number): P3 => { const a = r(0, TAU); const e = Math.sqrt(r(0, 1)) * q; return [x + Math.cos(a) * e * 0.55, 0.004, zed + Math.sin(a) * e] }
      const taken: P3[] = []
      const free = (q: number, room: number) => { let c = about(q); for (let i = 0; i < 24 && taken.some((t) => Math.hypot(t[0] - c[0], t[2] - c[2]) < room); i++) c = about(q); taken.push(c); return c }
      for (let i = 0; i < lights; i++) { const c = free(0.34, 0.1); wax(y, add(c, UP, 0.01), r); candle(y, ctx, c, r, { high: r(0.05, 0.2), thick: r(0.02, 0.036), halo: 0.31 }) }
      for (let i = 0; i < stood; i++) bottle(y, free(0.4, 0.09), [Math.sign(-x) || 1, 0, 0], r, { size: 1.05 })
      for (let i = 0; i < lying; i++) { const c = free(0.55, 0.13); const a = r(0, TAU); bottle(y, add(c, UP, 0.04), UP, r, { axis: [Math.cos(a), 0, Math.sin(a)], size: 1.05 }) }
      for (let i = 0; i < lying * 2; i++) { const c = free(0.7, 0.03); const a = r(0, TAU); turned(y.of("bcGoods"), add(c, UP, 0.011), [[0, 0], [0.011, 0.001], [0.0105, 0.04], [0, 0.041]], [0.6, 0.4, 0.22], { sides: 8, axis: [Math.cos(a), 0, Math.sin(a)] }) }
    }
  })
})

// ── The ends ─────────────────────────────────────────────────────────────────
const domed = (x: number) => SPRING + Math.sqrt(Math.max(0, WIDE * WIDE - x * x)) + 0.1
const FAR_LAMPS: P2[] = [[-2.72, 1.2], [2.72, 1.2], [2.72, 0.7], [-2.2, 1.7], [2.2, 1.7], [-0.7, 2.9], [0.7, 2.9], [0, 3.6]]
const bcNorth = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y, r) => {
    const s = y.of("bcRock")
    const warm = (x: number, h: number) => { let k = 0; for (const [a, b] of FAR_LAMPS) k += near(Math.hypot(x - a, h - b), 1.15); return Math.min(1.1, k) }
    const tone = (x: number, h: number, k = 1): P3 => ember(mul(STONE, k * (0.5 + 0.8 * lumps(x * 0.8 + 4, h * 0.8)) * smoked(h)), warm(x, h) * 0.8)
    // Three arches: a deep one over the great rack, never let go dark, and one each side of it.
    const arches = [[0, 1.72, 2.55, 1.6, 1.5], [-2.72, 0.76, 1.35, 0.76, 0.95], [2.72, 0.76, 1.35, 0.76, 0.95]] as const
    const cut = (x: number, h: number) => { for (const [c, w, spring, rise, deep] of arches) { const q = Math.abs(x - c) / w; if (q >= 1) continue; const top = spring + rise * Math.sqrt(1 - q * q); return -deep * step(0, 0.05, Math.min((1 - q) * w, top - h)) } return 0 }
    s.sheet(152, 96, (u, v) => { const x = lerp(-WIDE - 0.05, WIDE + 0.05, u); const h = v * domed(x); return [x, h, -LONG + cut(x, h) + (lumps(x * 1.3, h * 1.3, 5) - 0.5) * 0.1 + (lumps(x * 4, h * 4, 2) - 0.5) * 0.04 - 0.02] }, (u, v) => { const x = lerp(-WIDE, WIDE, u); return [u * WIDE * 2 - cut(x, v * domed(x)), v * domed(x)] }, (u, v) => { const x = lerp(-WIDE, WIDE, u); const h = v * domed(x); const d = step(0.02, 0.4, -cut(x, h)); return lerp3(tone(x, h), mul(RIB, 0.7 + 1.1 * lumps(x * 2.1, h * 2.1, 6)), d * (Math.abs(x) < 1.8 ? 0.85 : 0.5)) })
    for (const [c, w, spring, rise] of arches) {
      const shade = (q: P3) => ember(mul(BLOCK, 0.9), warm(q[0], q[1]) * 0.8)
      voussoirs(y.of("bcBlock"), [c, spring, -LONG], X, w, rise, c ? 0.26 : 0.36, c ? 0.1 : 0.16, c ? 9 : 15, shade, r)
      if (!c) for (const i of both) courses(y.of("bcBlock"), [i * (w + 0.17), 0, -LONG + 0.05], X, 0.34, spring, 0.2, shade, r, { rise: 0.36, piece: 0.4 })
      if (c) for (const i of both) courses(y.of("bcBlock"), [c + i * (w + 0.12), 0, -LONG + 0.03], X, 0.24, spring, 0.14, shade, r, { rise: 0.34, piece: 0.3 })
    }
    // The left arch has shelves in it. The right one is where the best of it sleeps, and is never let go dark.
    for (const h of [0.95, 1.42]) {
      board(y.of("wyrmPlanks"), [-3.44, h, -LONG - 0.4], [-2, h, -LONG - 0.4], 0.56, 0.05, UP, mul(TIMBER, 1), r, { seg: 0.4 })
      for (let row = 0; row < 2; row++) for (let x = -3.36; x < -2.06; x += r(0.085, 0.1)) bottle(y, [x, h + 0.026, -LONG - 0.2 - row * 0.13], Z, r, { fine: row === 0, dust: 0.5 })
    }
    // The ledge in the great arch: the best casks in the house, with a bank of candles kept before them.
    rough(y.of("bcBlock"), [0, 0, -LONG - 0.78], X, 3.44, 2.45, 1.5, (q) => ember(BLOCK, 0.5 + 0.02 * q[1]), r, { cells: 2 })
    for (const [x, R] of [[-1.05, 0.4], [-0.16, 0.44], [0.76, 0.4]]) lain(y, x, 2.45 + R, -LONG - 1.25, R, 0.92, r, { k: 1.15, taps: 1 })
    for (const [x, h, f, high] of [[-1.5, 2.45, 0.2, 0.3], [-1.36, 2.45, 0.12, 0.18], [-0.62, 2.45, 0.16, 0.26], [-0.5, 2.45, 0.1, 0.14], [0.3, 2.45, 0.14, 0.3], [0.4, 2.45, 0.2, 0.17], [1.24, 2.45, 0.16, 0.34], [1.36, 2.45, 0.1, 0.2], [1.5, 2.45, 0.2, 0.26], [-1.05, 3.24, 0.6, 0.22], [-0.16, 3.32, 0.55, 0.2], [0.8, 3.24, 0.6, 0.26]]) { wax(y, [x, h + 0.01, -LONG - f], r); candle(y, ctx, [x, h, -LONG - f], r, { high, thick: 0.032, halo: 0.46 }) }
    glowOn(ctx, [0, 3.2, -LONG - 1.35], Z, 3.6, "bcGlow")
    glowOn(ctx, [0, 3.1, -LONG + 0.3], Z, 3.4, "bcGlow")
    lain(y, -2.72, 0.42, -LONG - 0.95, 0.38, 0.86, r, { k: 0.85 })
    for (const [x, h] of [[2.36, 0.36], [3.06, 0.36], [2.71, 0.93]]) lain(y, x, h, -LONG - 0.95, 0.33, 0.82, r, { k: 1.1 })
    for (const [x, h, f] of [[2.26, 0.7, 0.35], [3.14, 0.7, 0.35], [2.62, 1.27, 0.45], [2.8, 1.27, 0.4], [2.71, 1.27, 0.55]]) candle(y, ctx, [x, h - 0.01, -LONG - f], r, { high: r(0.08, 0.18), thick: 0.026, halo: 0.37 })
    for (const x of [2.1, 2.3, 3.0, 3.2, 3.32]) candle(y, ctx, [x, 0.003, -LONG + r(0.12, 0.3)], r, { high: r(0.06, 0.2), thick: 0.028, halo: 0.31 })
    for (const x of [-2.2, -3.2, -3.3]) candle(y, ctx, [x, 0.003, -LONG + r(0.12, 0.3)], r, { high: r(0.06, 0.2), thick: 0.028, halo: 0.31 })
    glowOn(ctx, [2.72, 1.2, -LONG - 1.3], Z, 1.8, "bcGlow")
  })
})
// The great rack on the far wall. Its oak is younger than anything else down here.
const bcRack = defineBuilder(z.object({ as: held, width: num(0.5, 6), height: num(0.5, 4), depth: num(0.1, 1).default(0.36) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const wood = y.of("wyrmPlanks")
    const [W, H, D] = [p.width, p.height, p.depth]
    const [cols, rows] = [4, 5]
    board(wood, [-W / 2, H / 2, 0.012], [W / 2, H / 2, 0.012], H - 0.04, 0.02, Z, mul(NEW, 0.28), r)
    for (let i = 0; i <= cols; i++) board(wood, [-W / 2 + 0.04 + (i / cols) * (W - 0.08), 0, D / 2], [-W / 2 + 0.04 + (i / cols) * (W - 0.08), H, D / 2], 0.07, D, Z, mul(NEW, 0.72), r, { back: true })
    for (let j = 0; j <= rows; j++) { const h = 0.09 + (j / rows) * (H - 0.13); board(wood, [-W / 2, h, D / 2 - 0.005], [W / 2, h, D / 2 - 0.005], 0.045, D - 0.01, Z, mul(NEW, 0.8), r, { back: true }) }
    board(wood, [-W / 2 - 0.05, H + 0.03, D / 2 + 0.01], [W / 2 + 0.05, H + 0.03, D / 2 + 0.01], 0.075, D + 0.05, Z, NEW, r, { back: true, chamfer: 0.016 })
    board(wood, [-W / 2 - 0.02, 0.05, D + 0.005], [W / 2 + 0.02, 0.05, D + 0.005], 0.1, 0.03, Z, mul(NEW, 0.9), r)
    const [cw, ch] = [(W - 0.08) / cols, (H - 0.13) / rows]
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) heap(y, [-W / 2 + 0.04 + (i + 0.5) * cw, 0.09 + 0.022 + j * ch, 0.03], X, Z, 6, r() < 0.75 ? 4 : 3, r)
    // A brass plate on each shelf, for the year.
    for (let i = 0; i < cols; i++) for (let j = 1; j <= rows; j++) if (r() < 0.6) { const o: P3 = [-W / 2 + 0.04 + (i + 0.5) * cw, 0.09 + (j / rows) * (H - 0.13), D + 0.002]; y.of("bcBrass").quad(add(o, [-0.04, -0.014, 0]), add(o, [0.04, -0.014, 0]), add(o, [0.04, 0.014, 0]), add(o, [-0.04, 0.014, 0]), [0, 0], [0.08, 0], [0.08, 0.03], [0, 0.03], mul(BRASS, 1.1)) }
  })
})
const bcSouth = defineBuilder(z.object({ width: num(0.5, 4), height: num(1, 4) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("bcRock")
    const right: P3 = [-1, 0, 0]
    const back: P3 = [0, 0, -1]
    const half = p.width / 2
    const spring = p.height - half * 0.85
    const warm = (x: number, h: number) => Math.min(1.2, near(Math.hypot(Math.abs(x) - 1.15, h - 2.5), 1) + near(Math.hypot(x, h - 3.4), 1.1))
    const tone = (x: number, h: number): P3 => ember(mul(STONE, (0.5 + 0.8 * lumps(x * 0.8 + 9, h * 0.8)) * smoked(h) * (0.65 + 0.35 * step(0, 0.9, h))), warm(x, h) * 0.85)
    const skin = (x0: number, x1: number, low: (x: number) => number, n: number) => s.sheet(n, 46, (u, v) => { const x = lerp(x1, x0, u); const h = lerp(low(x), domed(x), v); return [x, h, -0.02 - (lumps(x * 1.3 + 20, h * 1.3) - 0.5) * 0.12 - (lumps(x * 4, h * 4, 8) - 0.5) * 0.045] }, (u, v) => [-u * (x1 - x0), v * 6], (u, v) => { const x = lerp(x1, x0, u); return tone(x, lerp(low(x), domed(x), v)) })
    const arch = (x: number) => spring + half * 0.85 * Math.sqrt(Math.max(0, 1 - (x / half) ** 2))
    skin(half, WIDE + 0.05, () => 0, 36)
    skin(-WIDE - 0.05, -half, () => 0, 36)
    skin(-half, half, arch, 24)
    const shade = (q: P3) => ember(mul(BLOCK, 0.95), warm(q[0], q[1]) * 0.8)
    const b = y.of("bcBlock")
    voussoirs(b, [0, spring, 0], right, half, half * 0.85, 0.34, 0.12, 11, shade, r)
    for (const i of both) courses(b, [i * (half + 0.17), 0, -0.02], right, 0.34, spring, 0.2, shade, r, { rise: 0.38, piece: 0.4 })
    // A blind arch thrown over the whole wall, and the house's thorn cut into the stone above the door, with lights kept to it.
    voussoirs(b, [0, 2.15, 0], right, 2.75, 2.95, 0.42, 0.24, 25, shade, r)
    for (const i of both) courses(b, [i * 2.96, 0, -0.02], right, 0.42, 2.15, 0.36, shade, r, { rise: 0.36, piece: 0.5 })
    const crest: P3 = [0, 3.72, -0.1]
    const cut = (q: P2[], f: number, k: number) => { const m = q.reduce((a, c): P2 => [a[0] + c[0] / q.length, a[1] + c[1] / q.length], [0, 0] as P2); for (let i = 0; i < q.length; i++) { const [a, c] = [q[i], q[(i + 1) % q.length]]; const p = (v: P2, d: number): P3 => [crest[0] - v[0], crest[1] + v[1], crest[2] - d]; b.tri(p(m, f), p(a, f), p(c, f), [0.5, 0.5], [0.5 + a[0], 0.5 + a[1]], [0.5 + c[0], 0.5 + c[1]], mul(BLOCK, k)); b.quad(p(a, f - 0.12), p(c, f - 0.12), p(c, f), p(a, f), [a[0], 0], [c[0], 0], [c[0], 0.12], [a[0], 0.12], mul(BLOCK, k * 0.6)) } }
    const shield = (k: number): P2[] => [[-0.42, 0.5], [-0.46, 0.05], [-0.34, -0.32], [0, -0.62], [0.34, -0.32], [0.46, 0.05], [0.42, 0.5], [0.2, 0.44], [0, 0.52], [-0.2, 0.44]].map(([x, v]): P2 => [x * k, v * k])
    cut(shield(1.16), 0.1, 2.4)
    cut(shield(0.98), 0.14, 1.5)
    brand(y.of("bcGoods"), [0, 3.72, -0.245], back, 0.36, [0.012, 0.01, 0.008])
    rough(b, [0, 2.86, -0.14], right, 1.5, 0.16, 0.34, mul(BLOCK, 2.2), r)
    for (const [x, high] of [[-0.6, 0.2], [-0.46, 0.12], [-0.3, 0.16], [0.34, 0.22], [0.48, 0.1], [0.62, 0.17]] as P2[]) { wax(y, [x, 3.03, -0.2], r); candle(y, ctx, [x, 3.02, -0.2], r, { high, thick: 0.028, halo: 0.37 }) }
    glowOn(ctx, [0, 3.5, -0.1], back, 2.4, "bcGlow")
    // The way up: walls, a low vault over the steps, and the door at the head of them.
    const deep = 3.55
    const dim = (h: number, f: number) => 0.75 - 0.4 * step(0.6, 3.2, f) + 0.1 * h * 0.2
    for (const i of both) s.sheet(20, 18, (u, v) => { const f = i > 0 ? u * deep : (1 - u) * deep; const h = v * 4; return [i * (half + (lumps(f * 2, h * 2, i + 5) - 0.5) * 0.07), h, f] }, (u, v) => [u * deep, v * 4], (u, v) => { const f = i > 0 ? u * deep : (1 - u) * deep; return ember(mul(STONE, dim(v * 4, f)), 0.5 * near(f, 0.8)) })
    s.sheet(16, 16, (u, v) => { const a = u * Math.PI; const f = (1 - v) * deep; const up = step(0.5, deep, f) * 1.05; return [Math.cos(a) * half, spring + up + Math.sin(a) * half * 0.85, f] }, (u, v) => [u * 2.2, v * deep], (_, v) => mul(STONE, 0.6 * dim(2, (1 - v) * deep)))
    // Steps with their edges worn round, over the set's own.
    for (let k = 0; k < 9; k++) rough(y.of("bcFlag"), [0, k * 0.19 - 0.02, -0.365 + 0.27 * k + 0.2], right, p.width + 0.04, 0.215, 0.44, (q) => mul(FLAG, 0.8 + 0.55 * (1 - Math.min(1, Math.abs(q[0]) / half) ** 2)), r, { round: 0.045, bump: 0.012 })
    const door: P3 = [0, 1.71, deep - 0.1]
    for (let k = 0; k < 7; k++) board(y.of("wyrmPlanks"), add(door, X, (k - 3) * 0.205), add(add(door, X, (k - 3) * 0.205), UP, 2.1), 0.2, 0.05, back, mul(TIMBER, 0.95), r)
    for (const h of [0.35, 1.45]) { tube(y.of("wyrmIron"), [add(door, [-0.66, h, -0.04]), add(door, [0.6, h, -0.04])], [0.012, 0.032], IRON, { sides: 6, across: Z }) }
    turned(y.of("wyrmIron"), add(door, [0.5, 0.95, -0.04]), [[0.05, 0], [0.05, 0.012], [0.02, 0.02], [0, 0.02]], IRON, { sides: 12, axis: back })
    // The cooper's hoops on their pegs, and the ropes that let the casks down.
    const peg = (x: number, h: number) => tube(y.of("wyrmPlanks"), [[x, h, 0], [x, h + 0.03, -0.16]], 0.02, TIMBER, { sides: 7 })
    for (const [x, h, n] of [[2.15, 2.1, 4], [-2.3, 2.15, 3]]) { peg(x, h); for (let i = 0; i < n; i++) { const R = 0.4 - i * 0.055; tube(y.of("bcHoop"), Array.from({ length: 31 }, (_, k): P3 => { const a = (k / 30) * TAU; return [x + Math.sin(a) * R, h - R + 0.022 + Math.cos(a) * R, -0.07 - i * 0.022] }), [0.004, 0.02], IRON, { sides: 6, across: Z, caps: false }) } }
    peg(3.05, 2.0)
    for (let i = 0; i < 6; i++) tube(y.of("bcRope"), Array.from({ length: 25 }, (_, k): P3 => { const a = (k / 24) * TAU; const w = 0.15 + i * 0.008; return [3.05 + Math.sin(a) * w, 2.0 - 0.32 + Math.cos(a) * (0.33 + (i % 3) * 0.012), -0.06 - (i % 3) * 0.022 - Math.floor(i / 3) * 0.02] }), 0.014, [0.62, 0.46, 0.28], { sides: 6, caps: false })
  })
})
// Where the sommelier tries them: a short oak table with a glass poured.
const bcTable = defineBuilder(z.object({ as: held, length: num(0.4, 4), width: num(0.3, 3), height: num(0.4, 1.4) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [L, W, H] = [p.length, p.width, p.height]
    const wood = y.of("wyrmPlanks")
    for (let i = 0; i < 4; i++) board(wood, [-L / 2, H - 0.03, (i - 1.5) * (W / 4)], [L / 2, H - 0.03, (i - 1.5) * (W / 4)], W / 4 - 0.004, 0.06, UP, mul(STAVE, 0.75), r, { chamfer: 0.008, sides: [0.9, 0.9] })
    for (const i of both) {
      const x = i * (L / 2 - 0.16)
      board(wood, [x, 0.04, -W / 2 + 0.03], [x, 0.04, W / 2 - 0.03], 0.1, 0.08, UP, mul(TIMBER, 0.9), r, { back: true })
      board(wood, [x, 0.08, 0], [x, H - 0.06, 0], 0.2, 0.08, [i, 0, 0], mul(TIMBER, 1), r, { back: true })
      board(wood, [x, H - 0.09, -W / 2 + 0.05], [x, H - 0.09, W / 2 - 0.05], 0.08, 0.06, UP, mul(TIMBER, 0.9), r, { back: true })
    }
    board(wood, [-L / 2 + 0.1, 0.3, 0], [L / 2 - 0.1, 0.3, 0], 0.1, 0.05, Z, TIMBER, r, { back: true })
    const on = (x: number, f: number): P3 => [x, H + 0.001, f]
    wax(y, on(0.02, -0.12), r)
    candle(y, ctx, on(0.02, -0.12), r, { high: 0.17, thick: 0.028, halo: 0.37 })
    candle(y, ctx, on(0.11, -0.19), r, { high: 0.09, thick: 0.024, halo: 0.31 })
    for (const [x, f] of [[-0.35, -0.1], [-0.2, 0.1], [0.35, -0.15]]) bottle(y, on(x, f), Z, r, { size: 1.1, label: 1 })
    dish(y, on(0.33, 0.16), r)
    cheese(y, add(on(0.33, 0.16), UP, 0.012), r, 0.07)
    loaf(y, on(-0.42, 0.2), r, 0.06)
    for (const [x, f, full] of [[0.08, 0.12, 1], [-0.05, 0.2, 0]]) {
      turned(y.of("bcCrystal"), on(x, f), [[0.036, 0], [0.034, 0.004], [0.005, 0.01], [0.0045, 0.07], [0.02, 0.085], [0.036, 0.115], [0.035, 0.165], [0.033, 0.165]], [1, 1, 1], { sides: 16 })
      if (full) turned(y.of("bcGlass"), add(on(x, f), UP, 0.086), [[0, 0], [0.018, 0.002], [0.032, 0.026], [0, 0.027]], [0.16, 0.006, 0.012], { sides: 14 })
    }
  })
})
export const BLACKTHORN_CELLAR = { bcVault, bcShelves, bcCasks, bcWheel, bcSconces, bcTorch, bcStand, bcFlags, bcLeavings, bcNorth, bcRack, bcSouth, bcTable }
