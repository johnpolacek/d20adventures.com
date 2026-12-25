import * as THREE from "three"
import { z } from "zod"
import { M4, TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { curtain } from "./blackthorn-kit"
import { bar, boss, chain, courses, rivet, squared } from "./cell"
import { add, ball, dye, grey, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP } from "./fair"
import { type Arch, archway, type Face, gapOf, moulding, on } from "./quayside"
import { bowl, gem, hoard, strand, sword, tassel } from "./nightmarket"
import { baulk } from "./serpenthall"
import { type BuildCtx, defineBuilder, num, size } from "./types"
import { held, hold, seen } from "./wild"
import { candle, clamp01, cross, curve, flame, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// The auction house under the Black Market as Opus 5.6 builds it: a round hall older than the city, its gallery streaked
// with wet, warm lamps down in its arches and cold light falling through the eye of its dome onto a stone stage. Walls,
// gallery and drum are laid out flat, block by block, and then bent round. `as` keeps the solids of the part a piece
// stands in for. Dressed by asset-library/alternatives/auction.ts.

const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const WHITE: P3 = [1, 1, 1]
const poured = (ctx: BuildCtx, make: (y: Yard) => void) => { const y = new Yard(ctx); make(y); y.pour() }
const near = (a: number, b: number, w: number) => Math.exp(-(((a - b) / w) ** 2))
const FLAT: Face = { o: [0, 0, 0], right: X, out: Z }
const proud = (q: number): Face => ({ ...FLAT, o: [0, 0, q] })

// ── Bent round ───────────────────────────────────────────────────────────────
type Spot = { p: P3; x: P3; y: P3; z: P3 }
type Lay = (u: number, v: number, q: number) => Spot
// Whatever is laid in it flat (along, up, out) is stood where `lay` says, and stained by where it lay.
class Round extends Yard {
  private laid = new Map<string, Soup>()
  constructor(ctx: BuildCtx, private lay: Lay, private stain?: (name: string, u: number, v: number, q: number) => P3 | undefined) { super(ctx) }
  of(name: string) { const s = super.of(name); this.laid.set(name, s); return s }
  pour() {
    for (const [name, s] of this.laid) for (let i = 0; i < s.p.length; i += 3) {
      const [u, v, q] = [s.p[i], s.p[i + 1], s.p[i + 2]]
      const at = this.lay(u, v, q)
      const [a, b, c] = [s.n[i], s.n[i + 1], s.n[i + 2]]
      for (let k = 0; k < 3; k++) { s.p[i + k] = at.p[k]; s.n[i + k] = at.x[k] * a + at.y[k] * b + at.z[k] * c }
      const by = this.stain?.(name, u, v, q)
      if (by) for (let k = 0; k < 3; k++) s.c[i + k] *= by[k]
    }
    super.pour()
  }
}
const R = 10
const SIDE = 7
const TURN = Math.PI * R
const LONG = SIDE * 2 + TURN
// The hall's wall as whoever stands inside reads it, left to right: up the east side, round the front, back down the west.
const AROUND: Lay = (u, v, q) => {
  if (u < SIDE) return { p: [R - q, v, -SIDE + u], x: Z, y: UP, z: [-1, 0, 0] }
  if (u > SIDE + TURN) return { p: [-R + q, v, -(u - SIDE - TURN)], x: [0, 0, -1], y: UP, z: X }
  const f = (u - SIDE) / R
  const [c, n] = [Math.cos(f), Math.sin(f)]
  return { p: [(R - q) * c, v, (R - q) * n], x: [-n, 0, c], y: UP, z: [-c, 0, -n] }
}
const MID = LONG / 2
const BAY = ((62 / 3) * Math.PI * R) / 180
const bay = (k: number) => MID + k * BAY
const pier = (k: number) => bay(k) + BAY / 2
// Lamplight lying on the wall about a flame: a soft card, stood where the wall is.
let sheen: THREE.PlaneGeometry | undefined
const pool = (ctx: BuildCtx, u: number, v: number, q: number, w: number, h: number, of = "aucWarm") => { sheen ??= new THREE.PlaneGeometry(1, 1); const at = AROUND(u, v, q); ctx.b.add(sheen, ctx.mat(of), M4(at.p[0], at.p[1], at.p[2], Math.atan2(at.z[0], at.z[2]), w, h, 1), { uv: "keep", skipSight: true }) }
// The sawn end of a turned piece, its rings showing.
function endGrain(s: Soup, o: P3, n: P3, q: number, tone: P3) {
  const x = unit(cross(Math.abs(n[1]) > 0.9 ? X : UP, n))
  const w = cross(n, x)
  s.sheet(26, 5, (u, v) => add(add(o, x, Math.cos(u * TAU) * q * (1 - v)), w, Math.sin(u * TAU) * q * (1 - v)), (u, v) => [Math.cos(u * TAU) * q * (1 - v) * 0.5, Math.sin(u * TAU) * q * (1 - v) * 4], (u, v) => mul(tone, 0.72 + 0.4 * lumps((1 - v) * 9 + 0.3 * Math.cos(u * TAU), 3) + 0.12 * Math.sin((1 - v) * 40)))
}
const PIERS = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map(pier)
const cut = (a: number, b: number, every: number, make: (a: number, b: number) => void) => { const n = Math.max(1, Math.round((b - a) / every)); for (let i = 0; i < n; i++) make(lerp(a, b, i / n), lerp(a, b, (i + 1) / n)) }

// Which piers carry a torch, and which arches have somebody's lamp in them.
const TORCHES = [-5, -4, -2, 1, 3, 4].map(pier)
// A dark one is a passage. One of them has a light round its corner.
const LOW: Record<number, "door" | "side" | "lamp" | "oak" | "dark"> = { [-5]: "oak", [-4]: "lamp", [-3]: "side", [-2]: "dark", [-1]: "lamp", [0]: "door", [1]: "oak", [2]: "lamp", [3]: "dark", [4]: "oak", [5]: "dark" }
const HIGH: Record<number, "lamp" | "blind"> = { [-4]: "lamp", [-3]: "blind", [-2]: "blind", [-1]: "lamp", [0]: "blind", [1]: "blind", [2]: "lamp", [3]: "blind", [4]: "blind" }
const COLD: P3 = [0.6, 0.74, 0.8]
// Where each torch and lamp burns against the wall, and how strongly. The stone is lit by them one by one, in its own
// finish (hallStone in asset-library/alternatives/harvest-fair-surfaces.ts), which costs the stage no lights.
const lamps = (list: Record<number, string>) => Object.entries(list).filter(([, is]) => is === "lamp").map(([k]) => bay(+k))
export const HALL_FIRES: [number, number, number, number][] = [
  ...TORCHES.map((u): [number, number, number, number] => [...AROUND(u, 2.5, 0.52).p, 1.15]),
  ...lamps(HIGH).map((u): [number, number, number, number] => [...AROUND(u + 0.6, 6.25, -0.95).p, 1.25]),
  // The torch by the east door, on the pier beside it.
  [...AROUND(13.45, 2.7, 1.25).p, 0.62],
  [...AROUND(bay(0) - 0.9, 2.3, -1.75).p, 0.5],
  [...AROUND(bay(3) + 0.6, 2.2, -1.15).p, 0.55],
  ...lamps(LOW).map((u): [number, number, number, number] => [...AROUND(u, 1.95, -0.3).p, 0.42]),
]
// Wet has come down the stone for centuries and left it streaked, green under every ledge.
const streaks = (u: number, v: number) => lumps(u * 3.4, v * 0.42, 5) * 0.65 + lumps(u * 9, v * 0.8, 2) * 0.35
const weather = (name: string, u: number, v: number, q: number): P3 | undefined => {
  if (name !== "laneStone") return undefined
  const wet = streaks(u, v)
  const green = step(0.4, 0.62, wet) * (v > 3.7 && v < 5.5 ? 1 : 0.5)
  let c: P3 = lerp3(COLD, [0.42, 0.66, 0.62], green * 0.6)
  c = mul(c, lerp(0.6, 1.12, step(0.25, 0.6, lumps(u * 0.9, v * 0.8, 9))) * (v < 3.9 ? lerp(0.5, 0.85, step(0, 1.6, v)) : v > 5.6 ? lerp(0.85, 0.5, step(6, 9.4, v)) : 1.12))
  return c
}

const GREY: P3 = [1.2, 1.1, 0.96]
// Its courses are cut from the same grey stone, one a shade off the next.
const HEWN = { bend: 0.6, high: [0.4, 0.58] as P2, long: [0.75, 1.5] as P2, tone: (c: P3) => (): P3 => mul(c, 1.45) }
// How the ring of an arch goes from its edge out: a chamfer, a flat, a hollow, a roll, and down to the wall.
const MOULD: P2[] = [[0, -0.32], [0, 0.03], [0.035, 0.075], [0.11, 0.08], [0.125, 0.045], [0.165, 0.035], [0.18, 0.075], [0.215, 0.105], [0.25, 0.1], [0.275, 0.065], [0.29, 0.05], [0.36, 0.045], [0.37, -0.024]]
const RING = 0.37
// An opening: its ring drawn in one piece and scored where its stones meet, the wall made good behind it, and a vaulted
// way `deep` through the wall.
function opening(s: Soup, a: Arch, r: Rand, { deep = 0.6, stones = 15, dark = 0.5, steps = 0, rise = 0.19 } = {}) {
  const half = a.w / 2
  const jamb = a.spring - a.foot
  const L = Math.PI * half + jamb * 2
  // Where the joints fall: up one jamb, round, and down the other.
  const beds = Math.max(1, Math.round(jamb / 0.46))
  const joints = [...Array.from({ length: beds }, (_, i) => (i * jamb) / beds), ...Array.from({ length: stones }, (_, i) => jamb + (i * Math.PI * half) / stones), ...Array.from({ length: beds + 1 }, (_, i) => L - jamb + (i * jamb) / beds)]
  const own = joints.map(() => r(0.78, 1.16))
  const stations = joints.flatMap((g, i) => (i === joints.length - 1 ? [[g, i - 1, 0]] : [[g, i, 0], [g + 0.009, i, 1], [lerp(g, joints[i + 1], 0.5), i, 2], [joints[i + 1] - 0.009, i, 1]]))
  const n = stations.length - 1
  const at = (g: number, d: number, q: number): P3 => {
    if (g < jamb) return [a.u - half - d, a.foot + g, q]
    if (g > L - jamb) return [a.u + half + d, a.foot + L - g, q]
    const w = (g - jamb) / half
    return [a.u - Math.cos(w) * (half + d), a.spring + Math.sin(w) * (half + d), q]
  }
  const m = MOULD.length - 1
  s.sheet(n, m, (u, v) => { const [g, , k] = stations[Math.round(u * n)]; const [d, q] = MOULD[Math.round(v * m)]; return at(g, d, k ? q : q - 0.016) }, (u, v) => [stations[Math.round(u * n)][0], MOULD[Math.round(v * m)][0] + 3.1], (u, v) => { const [g, i, k] = stations[Math.round(u * n)]; const [d, q] = MOULD[Math.round(v * m)]; return mul(GREY, own[i] * [0.22, 0.8, 1][k] * lerp(0.5, 1.12, step(-0.02, 0.09, q)) * (0.75 + 0.5 * lumps(g * 3, d * 9, a.u))) })
  // The wall made good round it, where a course stops short of the curve.
  s.sheet(48, 2, (u, v) => at(u * L, RING - 0.03 + v * 0.6, -0.015), (u, v) => [u * L, v * 0.6], (u, v) => mul(GREY, 0.5 + 0.35 * lumps(u * L * 2, v * 3, a.u)))
  // In through the wall.
  const rows = Math.max(1, Math.round((deep - 0.3) / 0.44))
  const beds2 = Array.from({ length: rows }, (_, j) => [[j, j, 0], [j + 0.03, j, 1], [j + 0.97, j, 1], [j + 1, j, 0]]).flat()
  s.sheet(n, beds2.length - 1, (u, v) => { const [b, , k] = beds2[Math.round(v * (beds2.length - 1))]; return at(stations[n - Math.round(u * n)][0], k ? 0 : 0.014, lerp(-0.3, -deep, b / rows)) }, (u, v) => [stations[n - Math.round(u * n)][0], (beds2[Math.round(v * (beds2.length - 1))][0] / rows) * deep], (u, v) => { const [g, i, k] = stations[n - Math.round(u * n)]; const [b, j, e] = beds2[Math.round(v * (beds2.length - 1))]; return mul(GREY, own[(i + j * 5) % own.length] * (k && e ? 1 : 0.34) * lerp(0.85, dark, b / rows) * (0.75 + 0.45 * lumps(g * 2.4, b * 1.1, a.u))) })
  s.quad([a.u - half, a.foot + 0.012, 0.05], [a.u + half, a.foot + 0.012, 0.05], [a.u + half, a.foot + 0.012, -deep], [a.u - half, a.foot + 0.012, -deep], [0, 0], [a.w, 0], [a.w, deep], [0, deep], mul(GREY, 0.6), mul(GREY, 0.6), mul(GREY, dark * 0.7), mul(GREY, dark * 0.7))
  for (let i = 0; i < steps; i++) { const q = -0.34 - i * 0.27; squared(s, [a.u - half, a.foot + (i + 0.5) * rise, q - 0.4], [a.u + half, a.foot + (i + 0.5) * rise, q - 0.4], 0.8, rise, UP, r, () => mul(GREY, 0.85 * lerp(1, 0.7, i / steps)), { chamfer: 0.02, seg: 0.6 }) }
  // What it springs from: a square block with a roll under it, each side.
  for (const e of [-1, 1]) {
    const [x0, x1] = [half - 0.05, half + RING + 0.06].map((d) => a.u + e * d)
    moulding(s, FLAT, Math.min(x0, x1), Math.max(x0, x1), a.spring - 0.13, 0.2, 0.15, mul(GREY, 0.95))
  }
}
// A square pier against the wall: foot, shaft, moulded cap.
function pilaster(y: Yard, u: number, w: number, v0: number, v1: number, q: number, r: Rand) {
  const s = y.of("laneStone")
  courses(y, "laneStone", proud(q), u - w / 2, u + w / 2, v0 + 0.34, v1 - 0.3, r, { ...HEWN, long: [w + 0.1, w + 0.2] })
  for (const e of [-1, 1]) cut(v0, v1, 0.9, (a, b) => { const p = (v: number, k: number): P3 => [u + (e * w) / 2, v, k]; e > 0 ? s.quad(p(a, q - 0.012), p(a, -0.05), p(b, -0.05), p(b, q - 0.012), [0, a], [q, a], [q, b], [0, b], mul(GREY, 0.6)) : s.quad(p(a, -0.05), p(a, q - 0.012), p(b, q - 0.012), p(b, -0.05), [0, a], [q, a], [q, b], [0, b], mul(GREY, 0.6)) })
  moulding(s, FLAT, u - w / 2 - 0.02, u + w / 2 + 0.02, v0, 0.34, q + 0.07, mul(GREY, 0.9))
  moulding(s, FLAT, u - w / 2, u + w / 2, v1 - 0.34, 0.12, q + 0.05, GREY)
  moulding(s, FLAT, u - w / 2 - 0.03, u + w / 2 + 0.03, v1 - 0.2, 0.2, q + 0.12, mul(GREY, 1.1))
  // A roll under the cap, a slab over it, and leaves turned out between.
  moulding(s, FLAT, u - w / 2 - 0.01, u + w / 2 + 0.01, v1 - 0.62, 0.07, q + 0.035, mul(GREY, 1.05))
  moulding(s, FLAT, u - w / 2 - 0.06, u + w / 2 + 0.06, v1 - 0.07, 0.07, q + 0.16, mul(GREY, 1.15))
  for (let i = 0; i < 5; i++) { const x = u + ((i - 2) / 2) * (w / 2 - 0.05); const big = i % 2 ? 0.8 : 1; tube(s, curve([[x, v1 - 0.56, q - 0.01], [x, v1 - 0.44, q + 0.03 * big], [x, v1 - 0.33, q + 0.075 * big], [x, v1 - 0.27 - 0.03 * (1 - big), q + 0.12 * big], [x, v1 - 0.31, q + 0.135 * big]], 9), (t) => [0.066 * (1 - t * 0.5), 0.016], (t) => mul(GREY, lerp(0.5, 1.25, t)), { sides: 6, across: X }) }
}
// A scrolled bracket: a long S from the foot of it out to what it carries, rolled at both ends, with a leaf up its front.
function bracket(s: Soup, r: Rand, u: number, w: number, top: number, reach: number) {
  const line: P2[] = curve([[reach, top, 0], [reach + 0.02, top - 0.16, 0], [reach - 0.1, top - 0.34, 0], [reach * 0.72, top - 0.4, 0], [reach * 0.46, top - 0.58, 0], [reach * 0.3, top - 0.86, 0], [0.26, top - 1.06, 0], [0.12, top - 1.1, 0], [0.02, top - 1.0, 0]], 30).map(([q, v]): P2 => [q, v])
  const n = line.length - 1
  const tone = (t: number) => lerp(1.1, 0.55, t)
  // Its front, dished either side of a raised rib.
  const across = [-1, -0.86, -0.72, -0.3, -0.16, 0, 0.16, 0.3, 0.72, 0.86, 1]
  const lift = [0, 0.012, -0.018, -0.018, 0.012, 0.03, 0.012, -0.018, -0.018, 0.012, 0]
  s.sheet(10, n, (x, t) => { const i = Math.round(t * n); const [q, v] = line[n - i]; const [a, b] = [line[Math.max(0, n - i - 1)], line[Math.min(n, n - i + 1)]]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const k = lift[Math.round(x * 10)]; return [u + (across[Math.round(x * 10)] * w) / 2, v + ((b[0] - a[0]) / d) * k, q - ((b[1] - a[1]) / d) * k] }, (x, t) => [x * w, t * 2.1], (x, t) => mul(GREY, tone(1 - t) * (0.72 + 9 * lift[Math.round(x * 10)]) * (0.8 + 0.4 * lumps(t * 9, x * 4, u))))
  for (const e of [-1, 1]) {
    for (let i = 0; i < n; i++) { const [a, b] = [line[i], line[i + 1]]; const p = (k: P2): P3 => [u + (e * w) / 2, k[1], k[0]]; const [c, d]: P2[] = [[-0.05, a[1]], [-0.05, b[1]]]; const t = mul(GREY, 0.62 * tone(i / n)); const uv = (k: P2): P2 => [k[0], k[1]]; e > 0 ? s.quad(p(a), p(b), p(d), p(c), uv(a), uv(b), uv(d), uv(c), t) : s.quad(p(b), p(a), p(c), p(d), uv(b), uv(a), uv(c), uv(d), t) }
    // The scrolls on its cheeks.
    for (const [q, v, R1, turns] of [[reach - 0.17, top - 0.17, 0.155, 2.1], [0.2, top - 0.93, 0.115, 1.8]]) {
      const coil = Array.from({ length: 34 }, (_, i): P3 => { const t = i / 33; const a = e * t * turns * TAU + 0.6; const d = R1 * (1 - t * 0.86); return [u + e * (w / 2 + 0.008 + 0.02 * t), v + Math.sin(a) * d, q + Math.cos(a) * d] })
      tube(s, coil, (t) => lerp(0.026, 0.014, t), (t) => mul(GREY, lerp(0.75, 1.15, t)), { sides: 6 })
      boss(s, [u + e * (w / 2 + 0.014), v, q], [e, 0, 0], [[0.034, 0], [0.028, 0.022], [0, 0.032]], mul(GREY, 1.2), 10)
    }
  }
  squared(s, [u, top + 0.04, -0.05], [u, top + 0.04, reach + 0.05], w + 0.09, 0.09, UP, r, () => GREY, { chamfer: 0.02, seg: 0.4 })
}
// A sconce: an iron back plate and three arms, each with a pan and a stub of candle in it. It gives back where they burn.
function sconce(y: Yard, u: number, v: number, q: number, r: Rand): P3[] {
  const iron = y.of("quayIron")
  boss(iron, [u, v - 0.12, q + 0.002], Z, [[0.085, 0], [0.08, 0.016], [0.045, 0.026], [0.02, 0.05], [0, 0.056]], grey(0.8), 16)
  bar(iron, [u, v - 0.42, q + 0.012], [u, v + 0.3, q + 0.012], 0.06, 0.02, Z, r)
  tube(iron, curve([[u, v + 0.3, q + 0.012], [u + 0.05, v + 0.38, q + 0.02], [u, v + 0.42, q + 0.03], [u - 0.03, v + 0.36, q + 0.03]], 10), 0.009, grey(0.7), { sides: 6 })
  return [-1, 0, 1].map((e): P3 => {
    const c: P3 = [u + e * 0.24, v + (e ? 0 : 0.09), q + (e ? 0.22 : 0.34)]
    tube(iron, curve([[u, v - 0.12, q + 0.03], [u + e * 0.13, v - 0.26, q + 0.14], [c[0], v - 0.18, c[2] + 0.02], [c[0], c[1], c[2]]], 14), 0.013, grey(0.75), { sides: 7 })
    turned(iron, c, [[0, 0], [0.03, 0], [0.062, 0.012], [0.07, 0.026], [0.062, 0.022], [0.02, 0.012], [0, 0.012]], grey(0.65), { sides: 16 })
    const tall = r(0.09, 0.17)
    turned(y.of("wyrmWax"), add(c, UP, 0.012), [[0.024, 0], [0.021, 0.02], [0.019, tall * 0.7], [0.021, tall], [0.012, tall - 0.008], [0, tall - 0.01]], (f) => mul([1, 0.86, 0.62], lerp(0.5, 1.2, f)), { sides: 12 })
    return add(c, UP, tall + 0.006)
  })
}

const aucWall = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  const y = new Round(ctx, AROUND, weather)
  const deco = new Round(seen(ctx), AROUND, weather)
  const s = y.of("laneStone")
  const void_ = y.of("mktVoid")
  const lows = Object.entries(LOW).map(([k, is]) => ({ is, k: +k, a: { u: bay(+k), w: is === "door" ? 2.6 : is === "side" ? 1.4 : 1.9, foot: 0, spring: is === "door" ? 2.1 : is === "side" ? 2 : 2.05 } as Arch }))
  const highs = Object.entries(HIGH).map(([k, is]) => ({ is, k: +k, a: { u: bay(+k), w: 2.1, foot: 4.3, spring: 6.35 } as Arch }))
  // Under the gallery, over it, and the dressed ring of every arch.
  const wider = (a: Arch) => gapOf({ ...a, w: a.w + 0.44 })
  courses(y, "laneStone", FLAT, 0, LONG, 0, 4.3, r, { ...HEWN, gaps: lows.map((l) => wider(l.a)), stops: [2.05] })
  courses(y, "laneStone", FLAT, 0, LONG, 4.3, 8.5, r, { ...HEWN, gaps: highs.map((l) => wider(l.a)), stops: [6.35] })
  const WAY = { door: 2.4, side: 1.8, dark: 1.7, lamp: 0.62, oak: 0.6 }
  for (const { a, is, k } of lows) opening(s, a, r, { deep: WAY[is], dark: is === "door" || k === 3 ? 0.55 : 0.12, steps: is === "dark" ? 4 : 0, rise: 0.17 })
  // Every one of them is a stair, and most of those go up into the dark.
  for (const { a, is } of highs) opening(s, a, r, { deep: is === "lamp" ? 2.35 : 1.6, stones: 17, dark: is === "lamp" ? 0.7 : 0.34, steps: is === "lamp" ? 7 : 5 })
  for (const u of PIERS) { pilaster(y, u, 0.56, 0, 3.86, 0.16, r); pilaster(y, u, 0.5, 4.3, 8.4, 0.14, r) }
  // What stands in each: a way out, a barred light with a lamp behind it, an old oak door, or a passage into the dark.
  const back = (soup: Soup, u: number, w: number, v0: number, v1: number, q: number, tone: P3) => cut(u - w / 2, u + w / 2, 0.8, (a, b) => cut(v0, v1, 0.8, (c, d) => soup.quad([a, c, q], [b, c, q], [b, d, q], [a, d, q], [a, c], [b, c], [b, d], [a, d], tone)))
  for (const { is, a, k } of lows) {
    if (is === "door" || is === "side") { back(is === "door" ? s : void_, a.u, a.w + 0.3, 0, a.spring + a.w / 2 + 0.1, -WAY[is], [0.3, 0.27, 0.22]); continue }
    if (is === "dark") { back(k === 3 ? s : void_, a.u, a.w + 0.2, 0, 3.1, -WAY.dark, [0.4, 0.35, 0.28]); continue }
    back(s, a.u, a.w + 0.2, 0, 3.1, -0.56, [0.42, 0.38, 0.32])
    if (is === "lamp") {
      // Three steps up to a slot of a window, all the light there is on this side.
      for (let i = 0; i < 3; i++) squared(s, [a.u - 0.9, 0.09 + i * 0.18, -0.12 - i * 0.16], [a.u + 0.9, 0.09 + i * 0.18, -0.12 - i * 0.16], 0.34, 0.18, UP, r, () => mul(GREY, 0.6), { chamfer: 0.02, seg: 0.5 })
      const pane = y.of("aucLamp")
      const [w, v0, v1] = [0.23, 1.45, 2.3]
      pane.quad([a.u - w, v0, -0.545], [a.u + w, v0, -0.545], [a.u + w, v1, -0.545], [a.u - w, v1, -0.545], [0.2, 0.3], [0.5, 0.3], [0.5, 0.75], [0.2, 0.75], WHITE)
      for (let i = 0; i < 8; i++) { const [t0, t1] = [(i / 8) * Math.PI, ((i + 1) / 8) * Math.PI]; pane.tri([a.u, v1, -0.545], [a.u + Math.cos(t0) * w, v1 + Math.sin(t0) * w, -0.545], [a.u + Math.cos(t1) * w, v1 + Math.sin(t1) * w, -0.545], [0.35, 0.75], [0.35 + 0.15 * Math.cos(t0), 0.75 + 0.12 * Math.sin(t0)], [0.35 + 0.15 * Math.cos(t1), 0.75 + 0.12 * Math.sin(t1)], WHITE) }
      const iron = deco.of("quayIron")
      for (const x of [-0.115, 0, 0.115]) bar(iron, [a.u + x, v0, -0.53], [a.u + x, v1 + 0.2, -0.53], 0.018, 0.018, Z, r)
      for (const v of [1.62, 1.84, 2.06, 2.28]) bar(iron, [a.u - w, v, -0.532], [a.u + w, v, -0.532], 0.014, 0.014, Z, r)
      moulding(s, proud(-0.56), a.u - 0.34, a.u + 0.34, v0 - 0.12, 0.12, 0.1, GREY)
    }
    if (is === "oak") {
      const wood = deco.of("quayOak")
      for (let i = 0; i < 6; i++) baulk(wood, [a.u - 0.79 + i * 0.316, 0.02, -0.5], [a.u - 0.79 + i * 0.316, 2.15 + Math.sqrt(Math.max(0, 0.9 - (0.79 - i * 0.316) ** 2)), -0.5], 0.3, 0.07, Z, () => mul([0.75, 0.6, 0.46], r(0.7, 1.1)), r, { fine: 0.7 })
      for (const v of [0.55, 1.85]) { bar(deco.of("quayIron"), [a.u - 0.86, v, -0.455], [a.u + 0.7, v, -0.455], 0.075, 0.012, Z, r); for (let i = 0; i < 6; i++) rivet(deco.of("quayIron"), [a.u - 0.79 + i * 0.29, v, -0.447], Z, 0.018) }
    }
  }
  for (const { is, a } of highs) {
    if (is === "blind") {
      for (let v = 5.1; v < 7.5; v += 0.46) for (let x = -1.15 - ((v * 10) % 3) * 0.12; x < 1.15; ) { const w = r(0.45, 0.8); squared(s, [a.u + x, v + 0.23, -1.62], [a.u + x + w, v + 0.23, -1.62], 0.45, 0.1, Z, r, () => mul([0.42, 0.47, 0.46], r(0.16, 0.34)), { chamfer: 0.012, seg: 0.5 }); x += w }
      continue
    }
    // A stair going up behind the gallery, with a lamp on its wall.
    back(s, a.u, a.w + 0.2, 4.3, 7.5, -2.33, [0.85, 0.75, 0.6])
    const iron = deco.of("quayIron")
    tube(iron, curve([[a.u + 1.02, 5.98, -0.95], [a.u + 0.84, 5.9, -0.95], [a.u + 0.62, 6.02, -0.95]], 10), 0.014, grey(0.7), { sides: 6 })
    turned(iron, [a.u + 0.6, 6.02, -0.95], [[0, 0], [0.05, 0.005], [0.085, 0.07], [0.076, 0.07], [0, 0.03]], grey(0.7), { sides: 12 })
  }
  // The entablature: a carved band between two mouldings, and brackets under the vault.
  cut(0, LONG, 0.4, (a, b) => { moulding(s, FLAT, a, b, 8.4, 0.2, 0.17, GREY); moulding(s, FLAT, a, b, 8.98, 0.3, 0.42, mul(GREY, 1.1)); s.quad([a, 8.6, 0.04], [b, 8.6, 0.04], [b, 8.98, 0.04], [a, 8.98, 0.04], [a, 0], [b, 0], [b, 0.38], [a, 0.38], mul(GREY, 0.6)) })
  for (let u = 0.16; u < LONG; u += 0.32) squared(s, [u, 8.66, 0.1], [u, 8.97, 0.1], 0.15, 0.13, Z, r, () => GREY, { chamfer: 0.015, seg: 0.4 })
  for (const u of TORCHES) for (const [i, [x, v, q]] of sconce(deco, u, 2.16, 0.16, r).entries()) { const [a, h, d] = AROUND(x, v, q).p; flame(ctx, [a, h, d], r(0.075, 0.1), i === 1 ? 0.8 : 0.3) }
  for (const { is, a } of highs) if (is === "lamp") { const [x, h, d] = AROUND(a.u + 0.6, 6.08, -0.95).p; flame(ctx, [x, h, d], 0.24, 0.95) }
  for (const { is, a } of lows) if (is === "lamp") pool(ctx, a.u, 1.95, -0.46, 1.1, 1.7)
  // The two ways out, hung with what has always hung there.
  curtain(deco, [MID, 3.36, -0.3], X, 2.64, 3.34, { gather: 0.62, tie: 0.42, folds: 20, deep: 0.08, tone: dye("#4a1016", 1.1), of: "mktVelvet", hem: false, bound: false, cells: 5, r })
  curtain(deco, [bay(-3), 2.68, -0.25], X, 1.44, 2.66, { gather: 0.3, tie: 0.45, folds: 12, deep: 0.06, tone: dye("#1f1a1c", 1.2), of: "mktVelvet", hem: false, bound: false, sides: [1], cells: 5, r })
  for (const e of [-1, 1]) tube(deco.of("quayRope"), curve([[MID + e * 1.3, 1.52, -0.24], [MID + e * 1.1, 1.42, -0.16], [MID + e * 0.86, 1.43, -0.22]], 10), 0.02, grey(0.7), { sides: 6 })
  y.pour()
  deco.pour()
})

// ── The gallery ──────────────────────────────────────────────────────────────
const DEEP = 1.7
const [G0, G1] = [SIDE - 5.8, LONG - SIDE + 5.8]
// A sunk panel in the parapet, cut from one stone: a serpent, a wheel among flowers, or a hung wreath. Whoever carved them
// had a different god.
function panel(s: Soup, c: number, v: number, kind: number) {
  const [W, H] = [BAY / 2 - 0.2, 0.41]
  const round = (d: number, w: number, h: number) => (d < w ? h * Math.sqrt(1 - (d / w) ** 2) : 0)
  const petal = (x: number, t: number, n: number, q: number) => { const d = Math.hypot(x, t); const a = Math.atan2(t, x); return Math.max(round(d, q * 0.3, 0.04), round(Math.abs(d - q * 0.62), q * 0.36, 0.034) * Math.abs(Math.cos((a * n) / 2)) ** 0.5) }
  const cut = (x: number, t: number) => {
    if (kind === 0) {
      const y = 0.115 * Math.sin(x * 7.4)
      const thick = 0.052 * step(0.99, 0.55, Math.abs(x)) * (x > 0 ? 1 : step(-0.95, -0.2, x)) + 0.004
      let k = round(Math.abs(t - y) * Math.cos(Math.atan(0.85 * Math.cos(x * 7.4))), thick, 0.055) * (0.8 + 0.2 * Math.abs(Math.sin(x * 60)))
      k = Math.max(k, round(Math.hypot((x - 0.86) * 0.7, t - 0.115 * Math.sin(0.86 * 7.4)), 0.075, 0.06))
      for (let i = -3; i <= 3; i++) { const o = ((i + 0.5) * Math.PI) / 7.4; k = Math.max(k, petal(x - o, t + 0.13 * Math.sin(o * 7.4), 5, 0.085)) }
      return k
    }
    if (kind === 1) {
      const d = Math.hypot(x, t)
      const a = Math.atan2(t, x)
      let k = Math.max(round(Math.abs(d - 0.2), 0.034, 0.05), round(d, 0.055, 0.058))
      if (d < 0.2) k = Math.max(k, round(Math.abs(Math.sin(a * 4)) * d * 0.25, 0.012, 0.036))
      for (const e of [0.42, 0.68, 0.91]) k = Math.max(k, petal(Math.abs(x) - e, t, 6, 0.115))
      return k
    }
    const q = ((x + 2.16) % 0.72) / 0.36 - 1
    const y = 0.13 - 0.2 * (1 - q * q)
    let k = round(Math.abs(t - y) * 0.86, 0.036 + 0.036 * (1 - q * q), 0.056) * (0.66 + 0.34 * Math.abs(Math.sin(q * 15 + t * 40)))
    k = Math.max(k, petal(0.36 - Math.abs(q) * 0.36, t - 0.15, 5, 0.08))
    if (Math.abs(q) > 0.9) k = Math.max(k, round((1 - Math.abs(q)) * 0.36, 0.022, 0.03) * step(0.16, 0.1, t) * step(-0.24, -0.16, t))
    return k
  }
  // Out to in: a flat margin, a roll, a fillet, and the sunk field the carving stands up from.
  const at = (x: number, t: number) => {
    const d = Math.min(W - Math.abs(x), H - Math.abs(t))
    if (d < 0.06) return -0.02 * step(0.012, 0, d)
    if (d < 0.115) return 0.022 * Math.sin(((d - 0.06) / 0.055) * Math.PI)
    if (d < 0.14) return lerp(0, -0.052, (d - 0.115) / 0.025)
    return -0.052 + 1.5 * cut(x * 0.72, t * 1.02) * step(0.14, 0.17, d) + 0.007 * (lumps(x * 14 + c, t * 14) - 0.5)
  }
  s.sheet(160, 46, (u, w) => { const [x, t] = [(u - 0.5) * 2 * W, (w - 0.5) * 2 * H]; return [c + x, v + t, DEEP + 0.01 + at(x, t)] }, (u, w) => [c + u * 2 * W, w * 2 * H], (u, w) => { const [x, t] = [(u - 0.5) * 2 * W, (w - 0.5) * 2 * H]; const k = at(x, t); const d = Math.min(W - Math.abs(x), H - Math.abs(t)); return mul(GREY, (d < 0.012 ? 0.35 : d < 0.115 ? lerp(0.85, 1.25, step(0, 0.02, k)) : lerp(0.24, 1.42, step(-0.05, 0.018, k))) * (0.8 + 0.4 * lumps(x * 2 + c, t * 3))) })
}
const aucGallery = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  const y = new Round(ctx, AROUND, (name, u, v, q) => (name === "laneStone" ? mul(weather(name, u, v, q)!, v < 3.98 ? 0.6 : lerp(1.7, 0.85, step(0.46, 0.7, lumps(u * 7, v * 0.5, 11)))) : undefined))
  const s = y.of("laneStone")
  const f = proud(DEEP)
  // Its floor, and what is seen of it from below, between the great brackets.
  cut(G0, G1, 0.42, (a, b) => {
    s.quad([a, 4.3, DEEP - 0.1], [b, 4.3, DEEP - 0.1], [b, 4.3, 0], [a, 4.3, 0], [a, 0], [b, 0], [b, 1.6], [a, 1.6], mul(GREY, 0.7))
    s.quad([a, 3.86, 0], [b, 3.86, 0], [b, 3.86, DEEP + 0.02], [a, 3.86, DEEP + 0.02], [a, 0], [b, 0], [b, 1.7], [a, 1.7], mul(GREY, 0.42))
    s.quad([b, 4.3, DEEP - 0.14], [a, 4.3, DEEP - 0.14], [a, 5.24, DEEP - 0.14], [b, 5.24, DEEP - 0.14], [b, 0], [a, 0], [a, 0.95], [b, 0.95], mul(GREY, 0.6))
    // Two heavy mouldings carry the parapet, and a worn coping tops it.
    moulding(s, f, a, b, 3.82, 0.2, 0.09, mul(GREY, 0.85))
    moulding(s, f, a, b, 4.02, 0.28, 0.24, mul(GREY, 1.05))
    moulding(s, f, a, b, 5.12, 0.18, 0.1, mul(GREY, 1.2))
    s.quad([a, 5.3, DEEP + 0.06], [b, 5.3, DEEP + 0.06], [b, 5.3, DEEP - 0.18], [a, 5.3, DEEP - 0.18], [a, 0], [b, 0], [b, 0.24], [a, 0.24], mul(GREY, 1.15))
    s.quad([b, 5.12, DEEP - 0.18], [a, 5.12, DEEP - 0.18], [a, 5.3, DEEP - 0.18], [b, 5.3, DEEP - 0.18], [b, 0], [a, 0], [a, 0.18], [b, 0.18], mul(GREY, 0.8))
  })
  // Plain stone where no panel comes, at either end.
  courses(y, "laneStone", f, G0, G1, 4.3, 5.12, r, { ...HEWN, high: [0.38, 0.44], gaps: [() => [PIERS.find((u) => u > G0 + 0.3)! + 0.2, [...PIERS].reverse().find((u) => u < G1 - 0.3)! - 0.2]] })
  // Dies over the brackets, with a sunk panel between, some of them still carved.
  for (const [i, u] of PIERS.entries()) {
    if (u < G0 + 0.3 || u > G1 - 0.3) continue
    squared(s, [u, 4.28, DEEP + 0.02], [u, 5.14, DEEP + 0.02], 0.44, 0.16, Z, r, () => GREY, { chamfer: 0.025, seg: 0.25 })
    bracket(s, r, u, 0.36, 3.76, 1.52)
    const c = u + BAY / 2
    if (i < PIERS.length - 1 && PIERS[i + 1] < G1 - 0.3) panel(s, c, 4.71, i % 3)
  }
  // Each end shut off against the arch over the stage.
  for (const [u, e] of [[G0, -1], [G1, 1]]) { const p = (v: number, q: number): P3 => [u, v, q]; const [a, b] = e < 0 ? [0, DEEP] : [DEEP, 0]; s.quad(p(3.86, a), p(3.86, b), p(5.3, b), p(5.3, a), [0, 0], [1.7, 0], [1.7, 1.4], [0, 1.4], mul(GREY, 0.7)) }
  y.pour()
})

// ── The arch over the stage ──────────────────────────────────────────────────
const stageStain = (p: P3): P3 => {
  const wet = streaks(p[0] * 1.1 + 40, p[1])
  const c = lerp3([0.66, 0.8, 0.84], [0.36, 0.64, 0.6], step(0.46, 0.7, wet) * 0.7)
  return mul(c, lerp(0.5, 1.2, step(0.24, 0.6, lumps(p[0] * 0.9 + 3, p[1] * 0.8, 7))) * lerp(0.5, 1, step(0.6, 2.4, p[1])) * lerp(1, 0.5, step(7, 9.4, p[1])))
}
const damp = (k: number) => (base: P3) => (p: P3): P3 => { const c = stageStain(p); return [c[0] * k * (0.6 + base[0] * 0.5), c[1] * k * (0.6 + base[1] * 0.5), c[2] * k * (0.6 + base[2] * 0.5)] }
const aucArch = defineBuilder(z.object({}).strict(), (ctx) => {
  const r = ctx.rand
  const wall: Face = { o: [0, 0, -6.98], right: X, out: Z }
  const f: Face = { o: [0, 0, -6.35], right: X, out: Z }
  const a: Arch = { u: 0, w: 7.86, foot: 0, spring: 3.3 }
  poured(ctx, (y) => {
    const s = y.of("laneStone")
    const plain = damp(0.75)
    for (const e of [-1, 1]) courses(y, "laneStone", wall, e > 0 ? 5.1 : -10, e > 0 ? 10 : -5.1, 0, 9.5, r, { high: [0.44, 0.62], long: [0.9, 1.6], tone: plain })
    // The great arch stands out from it, a stone and a half thick.
    courses(y, "laneStone", f, -5.1, 5.1, 0, 7.75, r, { gaps: [gapOf(a)], stops: [3.3], high: [0.42, 0.6], long: [0.8, 1.4], tone: damp(1.05) })
    const from = s.p.length
    archway(s, f, a, r, { deep: 0.6, ring: 0.56, stones: 23, proud: 0.14, back: 0.2 })
    for (let i = from; i < s.p.length; i += 3) { const c = stageStain([s.p[i], s.p[i + 1], s.p[i + 2]]); for (let k = 0; k < 3; k++) s.c[i + k] *= c[k] * 1.1 }
    for (const e of [-1, 1]) for (const [v0, v1] of [[0, 4], [4, 9.5]]) { const p = (v: number, q: number): P3 => [e * 5.1, v, -6.98 + q]; const t = mul([0.6, 0.72, 0.76], v0 ? 0.6 : 0.5); e > 0 ? s.quad(p(v0, 0.63), p(v0, 0), p(v1, 0), p(v1, 0.63), [0, v0], [0.6, v0], [0.6, v1], [0, v1], t) : s.quad(p(v0, 0), p(v0, 0.63), p(v1, 0.63), p(v1, 0), [0, v0], [0.6, v0], [0.6, v1], [0, v1], t) }
    // A second ring, rolled and beaded, round the first.
    for (const [k, rad, thick, beads] of [[0, 4.62, 0.075, 0], [1, 4.82, 0.045, 96]] as number[][]) {
      const ring = Array.from({ length: 61 }, (_, i): P3 => { const t = (i / 60) * Math.PI; return [-Math.cos(t) * rad, 3.3 + Math.sin(t) * rad, -6.33 + 0.02 * k] })
      tube(s, ring, thick, (t, _, p) => mul(stageStain(p), 1.35 * (0.9 + 0.1 * Math.sin(t * 50))), { sides: 9 })
      for (let i = 0; i < beads; i++) { const t = ((i + 0.5) / beads) * Math.PI; const p: P3 = [-Math.cos(t) * (rad + 0.1), 3.3 + Math.sin(t) * (rad + 0.1), -6.35]; boss(s, p, Z, [[0.045, 0], [0.042, 0.024], [0.022, 0.042], [0, 0.046]], mul(stageStain(p), 1.3), 9) }
    }
    // Paired half columns either side, on a high foot, under a carved band and a deep cornice.
    for (const e of [-1, 1]) {
      const c: P3 = [e * 4.5, 0, -6.28]
      squared(s, add(c, UP, 0), add(c, UP, 1.02), 1.1, 0.34, Z, r, (p) => mul(stageStain(p), 1.1), { chamfer: 0.03, seg: 0.4 })
      moulding(s, { ...f, o: [0, 0, -6.12] }, e * 4.5 - 0.58, e * 4.5 + 0.58, 0, 0.22, 0.08, mul([0.5, 0.6, 0.64], 1))
      moulding(s, { ...f, o: [0, 0, -6.12] }, e * 4.5 - 0.58, e * 4.5 + 0.58, 1, 0.14, 0.1, mul([0.8, 0.95, 1], 1.1))
      const o = add(c, [0, 1.14, 0.0])
      turned(s, o, [[0.36, 0], [0.38, 0.05], [0.36, 0.1], [0.31, 0.14], [0.33, 0.19], [0.29, 0.25], [0.285, 2.4], [0.265, 4.7], [0.29, 4.76], [0.27, 4.82]], (t, q) => mul(stageStain(add(o, UP, t * 4.8)), 1.25 * (t > 0.16 && t < 0.88 ? 0.7 + 0.4 * Math.abs(Math.sin(q * Math.PI * 16)) : 1)), { sides: 48, lobes: 16, depth: 0.045 })
      // Leaves round the head of it.
      const h = add(o, UP, 4.82)
      turned(s, h, [[0.26, 0], [0.27, 0.12], [0.31, 0.3], [0.4, 0.46], [0.43, 0.5]], mul([0.7, 0.85, 0.9], 1), { sides: 24 })
      for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) { const t = ((i + row * 0.5) / 9) * TAU; const d: P3 = [Math.sin(t), 0, Math.cos(t)]; if (d[2] < -0.4) continue; const p = (q: number, v: number): P3 => add(add(h, d, q), UP, v); tube(s, curve([p(0.27, row * 0.12), p(0.31, 0.16 + row * 0.12), p(0.4, 0.26 + row * 0.13), p(0.43, 0.2 + row * 0.13)], 10), (q) => [0.062 * (1 - q * 0.55), 0.02], mul([0.8, 0.95, 1], 1.1), { sides: 6, across: cross(d, UP) }) }
      squared(s, add(h, UP, 0.5), add(h, UP, 0.66), 1.0, 0.72, Z, r, (p) => mul(stageStain(p), 1.35), { chamfer: 0.03, seg: 0.3 })
    }
    const top: Face = { ...f, o: [0, 0, -6.05] }
    cut(-5.2, 5.2, 0.7, (p, q) => {
      moulding(s, top, p, q, 7.62, 0.18, 0.1, mul(stageStain([p, 7.7, 0]), 1.3))
      s.quad(on(top, p, 7.8, 0), on(top, q, 7.8, 0), on(top, q, 8.32, 0), on(top, p, 8.32, 0), [p, 0], [q, 0], [q, 0.52], [p, 0.52], mul(stageStain([p, 8, 0]), 0.85))
      moulding(s, top, p, q, 8.32, 0.3, 0.34, mul(stageStain([p, 8.4, 0]), 1.35))
      s.quad(on(top, p, 8.62, 0.3), on(top, q, 8.62, 0.3), on(top, q, 9.5, -0.1), on(top, p, 9.5, -0.1), [p, 0], [q, 0], [q, 0.9], [p, 0.9], mul(stageStain([p, 9, 0]), 0.8))
      s.quad(on(top, p, 7.62, -0.35), on(top, q, 7.62, -0.35), on(top, q, 7.62, 0.02), on(top, p, 7.62, 0.02), [p, 0], [q, 0], [q, 0.4], [p, 0.4], mul(stageStain([p, 7.6, 0]), 0.5))
    })
    // The band between them: a long vine, cut deep.
    const vine = Array.from({ length: 121 }, (_, i): P3 => [lerp(-5.1, 5.1, i / 120), 8.06 + 0.12 * Math.sin((i / 120) * TAU * 7), -6.04])
    tube(s, vine, 0.026, (_, __, p) => mul(stageStain(p), 1.4), { sides: 7 })
    for (let i = 0; i < 28; i++) { const x = -4.95 + (i / 27) * 9.9; const e = i % 2 ? 1 : -1; const c: P3 = [x, 8.06 - e * 0.08, -6.04]; for (const a of [-0.9, -0.3, 0.3, 0.9]) tube(s, curve([c, add(c, [Math.sin(a) * 0.09, e * 0.09, 0.03]), add(c, [Math.sin(a) * 0.17, e * 0.15 * Math.cos(a), 0.01])], 6), (t) => [0.034 * Math.sin(0.35 + t * 2.7), 0.012], mul(stageStain(c), 1.4), { sides: 5, across: X }) }
    // The house's serpent, on the key of the arch.
    const k: P3 = [0, 7.72, -6.12]
    boss(s, k, Z, [[0.62, -0.1], [0.62, 0.08], [0.55, 0.12], [0.5, 0.07], [0, 0.07]], (_, t) => mul([0.8, 0.95, 1], 0.9 + 0.3 * Math.abs(Math.sin(t * TAU * 12))), 36)
    const coil = Array.from({ length: 40 }, (_, i): P3 => { const t = i / 39; const q = t * TAU * 1.7 + 0.8; const w = lerp(0.4, 0.13, t); return [k[0] + Math.cos(q) * w, k[1] + Math.sin(q) * w, k[2] + 0.1 + 0.02 * Math.sin(q * 2)] })
    tube(y.of("mktGold"), coil, (t) => 0.018 + 0.034 * Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.7, WHITE, { sides: 9 })
    boss(y.of("mktGold"), coil[39], unit([0.2, 0.3, 1]), [[0.055, 0], [0.05, 0.03], [0.025, 0.055], [0, 0.06]], WHITE, 12)
    gem(y, add(coil[39], [0.02, 0.0, 0.05]), 0.018, r)
    // Curtains the colour of old wine, drawn back from the dark.
    curtain(y, [0, 7.3, -6.72], X, 7.9, 6.62, { gather: 0.62, tie: 0.5, folds: 38, deep: 0.13, tone: dye("#3a1016", 1.0), of: "mktVelvet", hem: false, bound: false, cells: 5, r })
    for (const e of [-1, 1]) { const c = (x: number, v: number, q: number): P3 => [e * x, v, -6.72 + q]; tube(y.of("mktThread"), curve([c(3.95, 3.78, 0.1), c(3.3, 3.58, 0.28), c(2.5, 3.6, 0.26), c(1.96, 3.7, 0.02)], 22), 0.034, dye("#b8893a"), { sides: 7 }); for (const [x, L] of [[2.9, 0.7], [2.76, 0.58]]) tassel(y, c(x, 3.62, 0.27), L, dye("#b8893a", 1.1)) }
    const dark = y.of("mktVoid")
    const BACK = -11.6
    dark.quad([-5, 0, BACK], [5, 0, BACK], [5, 7.6, BACK], [-5, 7.6, BACK], [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    for (const e of [-1, 1]) { const q = (v: number, d: number): P3 => [e * 4.9, v, d]; const [d0, d1] = e > 0 ? [-6.95, BACK] : [BACK, -6.95]; dark.quad(q(0, d0), q(0, d1), q(7.6, d1), q(7.6, d0), [0, 0], [1, 0], [1, 1], [0, 1], WHITE) }
    dark.quad([-5, 0.0, -6.95], [5, 0.0, -6.95], [5, 0.0, BACK], [-5, 0.0, BACK], [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    dark.quad([-5, 7.5, BACK], [5, 7.5, BACK], [5, 7.5, -6.95], [-5, 7.5, -6.95], [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    const far = y.of("aucFar")
    const stain = (x: number, v: number, own: number) => lerp(0.3, 1.15, step(0.3, 0.62, lumps(x * 1.6 + own, v * 0.7, 4) * 0.7 + lumps(x * 5 + own, v * 1.6, 9) * 0.3)) * lerp(0.55, 1, step(0, 1.6, v))
    // A wall of great blocks, black with damp, and before it two standing columns, two broken off, and square piers with
    // heavy caps that once held something up.
    courses(y, "aucFar", { o: [0, 0, -9.9], right: X, out: Z }, -4.9, 4.9, 0, 7.5, r, { high: [0.5, 0.72], long: [0.9, 1.7], tone: () => (q: P3) => mul([0.72, 0.88, 0.9], 0.62 * stain(q[0], q[1], 3) * lerp(0.1, 1, Math.exp(-(((q[0] - 0.1) / 1.5) ** 2) - ((q[1] - 2.3) / 1.7) ** 2))) })
    for (const [x, d, k, tall] of [[-1.28, -8.35, 1, 6], [1.42, -8.5, 0.95, 6], [-2.62, -9.1, 0.75, 2.5], [0.42, -9.25, 0.6, 3.1]]) {
      const own = r(0, 40)
      const tone = (t: number, a: number): P3 => mul([0.78, 0.9, 0.91], k * lerp(0.16, 0.95, Math.exp(-(((t * tall - 2.1) / 1.9) ** 2))) * (0.4 + 0.7 * Math.abs(Math.sin(a * Math.PI * 14)) ** 0.7) * stain(a * 4, t * tall, own))
      const shaft: P2[] = [[0.42, 0], [0.43, 0.09], [0.4, 0.17], [0.35, 0.22], [0.37, 0.29], [0.31, 0.38], [0.305, Math.min(2.2, tall * 0.8)], [0.29, tall * 0.92], [0.27, tall]]
      turned(far, [x, 0, d], shaft, tone, { sides: 56, lobes: 14, depth: 0.075 })
      if (tall > 5) turned(far, [x, 6, d], [[0.27, 0], [0.31, 0.06], [0.28, 0.12], [0.34, 0.3], [0.44, 0.44], [0.46, 0.6], [0.46, 0.8]], mul([0.7, 0.88, 0.9], k), { sides: 20 })
      else for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; squared(far, [x + Math.cos(a) * 0.15, tall - 0.12, d + Math.sin(a) * 0.15], [x + Math.cos(a) * 0.16, tall + r(0.02, 0.24), d + Math.sin(a) * 0.16], 0.17, 0.14, [Math.cos(a), 0, Math.sin(a)], r, () => mul([0.72, 0.9, 0.92], k * r(0.5, 1)), { chamfer: 0.03, seg: 0.12 }) }
    }
    for (const [x, d, tall] of [[2.72, -8.6, 2.75], [-3.7, -8.4, 3.05]]) {
      for (let v = 0; v < tall - 0.1; v += 0.5) squared(far, [x, v + 0.005, d], [x, Math.min(tall, v + 0.495), d], 0.62, 0.62, Z, r, (q) => mul([0.7, 0.9, 0.93], 0.95 * stain(q[0] * 2, q[1], x)), { chamfer: 0.022, seg: 0.16 })
      for (const [v, h, g] of [[tall, 0.07, 0.05], [tall + 0.07, 0.12, 0.13], [tall + 0.19, 0.17, 0.22]]) squared(far, [x, v, d], [x, v + h, d], 0.62 + g, 0.62 + g, Z, r, (q) => mul([0.72, 0.92, 0.95], 1.05 * stain(q[0] * 3, q[1] * 2, x + 9)), { chamfer: 0.03, seg: 0.14 })
    }
  })
})

// ── The stage ────────────────────────────────────────────────────────────────
const aucStage = defineBuilder(z.object({ as: held, radius: size(20).default(4), height: size(3).default(0.7) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  const { radius: Q, height: H } = p
  const pale = (base: P3) => (q: P3): P3 => mul([0.72, 0.86, 0.9], (0.55 + base[1] * 0.4) * lerp(0.55, 1.2, step(0.25, 0.6, lumps(q[0] * 1.1, q[1] * 1.1, 3 + q[2]))) * lerp(0.75, 1.12, lumps(q[0] * 7, q[1] * 7, 5)))
  // The drum, laid flat and rolled up.
  const drum = new Round(ctx, (u, v, q) => { const a = u / Q; const [n, c] = [Math.sin(a), Math.cos(a)]; return { p: [(Q + q) * n, v, (Q + q) * c], x: [c, 0, -n], y: UP, z: [n, 0, c] } }, (name, _, v) => (name === "laneStone" ? mul(WHITE, lerp(0.45, 1, step(0, 0.6, v))) : undefined))
  const E = (Q * Math.PI) / 2
  courses(drum, "laneStone", FLAT, -E, E, 0.12, H - 0.13, r, { high: [0.2, 0.24], long: [0.5, 0.9], tone: pale })
  cut(-E, E, 0.3, (a, b) => { moulding(drum.of("laneStone"), FLAT, a, b, 0, 0.13, 0.08, [0.45, 0.54, 0.56]); moulding(drum.of("laneStone"), FLAT, a, b, H - 0.15, 0.09, 0.07, [0.6, 0.72, 0.75]) })
  // A worn nosing, stone by stone, and ring within ring of old paving.
  drum.pour()
  let o = Q + 0.09
  for (const w of [0.5, 0.86, 0.92, 0.9, 0.9]) {
    const [r0, r1] = [Math.max(0.02, o - w), o]
    const m = (r0 + r1) / 2
    const lip = o > Q
    const ring = new Round(ctx, (u, v, q) => { const a = -u / m; const [n, c] = [Math.sin(a), Math.cos(a)]; return { p: [v * n, H - 0.005 + q, v * c], x: [-c, 0, n], y: [n, 0, c], z: UP } }, (_, u, v, q) => (lip && v > r1 - 0.05 ? mul(WHITE, 1.25 - Math.min(0.5, -q * 6)) : mul(WHITE, lerp(0.14, 1, step(-0.026, -0.013, q)))))
    courses(ring, "aucPave", FLAT, -(m * Math.PI) / 2, (m * Math.PI) / 2, r0, r1, r, { high: [w - 0.01, w], long: m < 0.6 ? [0.9, 1.3] : [0.7, 1.25], tone: pale })
    ring.pour()
    o = r0
  }
  poured(ctx, (y) => {
    const s = y.of("laneStone")
    // Nothing under the paving shows through its joints.
    for (let i = 0; i < 24; i++) { const [a, b] = [(i / 24 - 0.5) * Math.PI, ((i + 1) / 24 - 0.5) * Math.PI]; y.of("mktVoid").quad([0, H - 0.05, 0], [Math.sin(a) * Q, H - 0.05, Math.cos(a) * Q], [Math.sin(b) * Q, H - 0.05, Math.cos(b) * Q], [0, H - 0.05, 0], [0, 0], [1, 0], [1, 1], [0, 1], WHITE) }
    for (let i = 0; i < 24; i++) { const [a, b] = [(i / 24 - 0.5) * Math.PI, ((i + 1) / 24 - 0.5) * Math.PI]; const at = (t: number, v: number): P3 => [Math.sin(t) * (Q - 0.075), v, Math.cos(t) * (Q - 0.075)]; y.of("mktVoid").quad(at(a, 0), at(b, 0), at(b, H - 0.05), at(a, H - 0.05), [0, 0], [1, 0], [1, 1], [0, 1], WHITE) }
    // The lip hangs a hand over the drum. Its edge is its own thin course.
    for (let i = 0; i < 44; i++) { const [a, b] = [(i / 44 - 0.5) * Math.PI, ((i + 1) / 44 - 0.5) * Math.PI]; const at = (t: number, q: number, v: number): P3 => [Math.sin(t) * q, v, Math.cos(t) * q]; s.quad(at(a, Q + 0.085, H - 0.07), at(b, Q + 0.085, H - 0.07), at(b, Q + 0.085, H - 0.012), at(a, Q + 0.085, H - 0.012), [i * 0.29, 0], [i * 0.29 + 0.29, 0], [i * 0.29 + 0.29, 0.06], [i * 0.29, 0.06], [0.6, 0.72, 0.75]) }
    // Four steps up at either side.
    for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const v = (H * (i + 1)) / 4; const x = 5.02 - i * 0.29; squared(s, [e * x, v / 2, 0.92], [e * x, v / 2, 2.06], 0.31, v, UP, r, (q) => pale([0.8, 0.8, 0.8])([q[0], q[2], 1]), { chamfer: 0.025, seg: 0.4 }) }
  })
})

// ── Overhead ─────────────────────────────────────────────────────────────────
// A dark ceiling on dark beams, cut through by the dome, and at the top of that an eye of thick old glass.
const aucDome = defineBuilder(z.object({ y: size(40).default(9.5), radius: size(20).default(5), rise: size(12).default(3.4), z: num(-9, 9).default(1), eye: num(0.2, 3).default(1.05) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const at = (a: number, q: number, v: number): P3 => [Math.sin(a) * q, v, p.z + Math.cos(a) * q]
  poured(ctx, (y) => {
    const s = y.of("laneStone")
    // The flat part, from the hole's edge out past the walls: three rings of sunk slabs between stone ribs, with a boss in each.
    for (const [r0, r1] of [[p.radius + 0.5, p.radius + 1.85], [p.radius + 1.85, p.radius + 3.3], [p.radius + 3.3, p.radius + 5.1]] as P2[]) {
      const m = (r0 + r1) / 2
      const ring = new Round(ctx, (u, v, q) => { const a = u / m; const [n1, c] = [Math.sin(a), Math.cos(a)]; return { p: [v * n1, p.y - 0.02 - q, p.z + v * c], x: [c, 0, -n1], y: [n1, 0, c], z: [0, -1, 0] } })
      courses(ring, "laneStone", FLAT, -m * Math.PI, m * Math.PI, r0, r1, r, { high: [(r1 - r0) / 2 - 0.01, (r1 - r0) / 2], long: [0.5, 1.1], bend: 0.6, tone: (c: P3) => (): P3 => mul(lerp3(c, [0.5, 0.62, 0.63], 0.5), 0.62) })
      ring.pour()
    }
    const RIBS = 32
    const damped = (own: number) => (q: P3): P3 => mul([0.7, 0.9, 0.92], own * lerp(0.45, 1.15, lumps(q[0] * 1.3, q[2] * 1.3, 5)) * lerp(0.75, 1.1, lumps(q[0] * 7, q[2] * 7, 2)))
    for (let i = 0; i < RIBS; i++) {
      const a = ((i + 0.5) / RIBS) * TAU
      const big = i % 2 === 0
      squared(s, at(a, p.radius + 0.45, p.y - 0.07), at(a, p.radius + 5.2, p.y - 0.07), big ? 0.3 : 0.17, big ? 0.24 : 0.17, [0, -1, 0], r, damped(big ? 1.1 : 0.95), { chamfer: big ? 0.05 : 0.03, seg: 0.42 })
      for (const [q, w] of [[p.radius + 1.2, 0.17], [p.radius + 2.57, 0.2]]) { const m = a + Math.PI / RIBS; boss(s, at(m, q, p.y - 0.03), [0, -1, 0], [[w, 0], [w * 0.96, 0.03], [w * 0.74, 0.045], [w * 0.66, 0.02], [w * 0.4, 0.03], [w * 0.3, 0.07], [0, 0.085]], (h, t) => mul([0.7, 0.9, 0.92], (0.6 + 0.6 * h) * (0.72 + 0.34 * Math.cos(t * TAU * 8))), 24) }
    }
    const hoops: P2[] = [[0.14, 0.02], [0.14, -0.1], [0.1, -0.15], [0.05, -0.16], [0.03, -0.13], [-0.03, -0.13], [-0.05, -0.16], [-0.1, -0.15], [-0.14, -0.1], [-0.14, 0.02]]
    for (const q0 of [p.radius + 1.85, p.radius + 3.3]) s.sheet(192, hoops.length - 1, (u, v) => { const [q, h] = hoops[Math.round(v * (hoops.length - 1))]; return at(-u * TAU, q0 + q, p.y + h) }, (u, v) => [u * TAU * q0, v * 0.6], (u, v) => mul(damped(1)([Math.cos(u * TAU) * q0, 0, Math.sin(u * TAU) * q0]), v > 0.05 && v < 0.95 ? 1 : 0.5))
    const n = 48
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU]
      for (let k = 0; k < 4; k++) { const q = (j: number) => lerp(p.radius, 13, j / 4); s.quad(at(a, q(k), p.y + 0.01), at(b, q(k), p.y + 0.01), at(b, q(k + 1), p.y + 0.01), at(a, q(k + 1), p.y + 0.01), [a * 5, q(k)], [b * 5, q(k)], [b * 5, q(k + 1)], [a * 5, q(k + 1)], mul([0.3, 0.38, 0.4], r(0.3, 0.85))) }
    }
    // The shell: ring over ring of dressed stone between twelve ribs, each cut and laid by itself, black where the wet comes in.
    const curveAt = (t: number): P2 => [lerp(p.eye, p.radius, Math.cos((t * Math.PI) / 2) ** 0.85), p.y + 0.3 + p.rise * Math.sin((t * Math.PI) / 2)]
    const ROWS = 11
    // Mortar behind the stones, so that nothing outside shows between them.
    s.sheet(72, 14, (u, v) => { const [q, h] = curveAt(v); return at(-u * TAU, q + 0.1, h + 0.08) }, (u, v) => [u * 20, v * 6], () => [0.07, 0.09, 0.09])
    for (let row = 0; row < ROWS; row++) {
      const count = [36, 36, 36, 36, 24, 24, 24, 24, 12, 12, 12][row]
      const [q0] = curveAt((row + 0.5) / ROWS)
      for (let i = 0; i < count; i++) {
        const [a0, a1] = [((i + (row % 2) * 0.5) / count) * TAU, ((i + 1 + (row % 2) * 0.5) / count) * TAU]
        const [own, sink, k] = [r(0.5, 1.28) * (r() < 0.14 ? 0.55 : 1), r(-0.024, 0.03), r(0, 40)]
        const wide = (a1 - a0) * q0
        const X5 = [0, 0.011 / wide, 0.034 / wide, 0.28, 0.5, 0.72, 1 - 0.034 / wide, 1 - 0.011 / wide, 1]
        const Y5 = [0, 0.03, 0.09, 0.5, 0.91, 0.97, 1]
        const deep = (i2: number, j2: number) => Math.min([0, 1, 2][Math.min(2, i2, X5.length - 1 - i2)], [0, 1, 2][Math.min(2, j2, Y5.length - 1 - j2)])
        s.sheet(8, 6, (u, v) => { const [i2, j2] = [Math.round(u * 8), Math.round(v * 6)]; const a = lerp(a0, a1, X5[i2]); const [q, h] = curveAt((row + Y5[j2]) / ROWS); const e = [0.04, 0.009, 0][deep(i2, j2)] + sink + 0.012 * (lumps(a * 11, row * 3 + Y5[j2] * 2, k) - 0.5); return at(-a, q + e, h + e * 0.6) }, (u, v) => [k + X5[Math.round(u * 8)] * wide, Y5[Math.round(v * 6)] * 0.52], (u, v) => { const [i2, j2] = [Math.round(u * 8), Math.round(v * 6)]; const a = lerp(a0, a1, X5[i2]); return mul([0.62, 0.84, 0.86], own * [0.26, 0.8, 1][deep(i2, j2)] * lerp(0.7, 1.7, ((row + Y5[j2]) / ROWS) ** 2) * (0.75 + 0.45 * lumps(a * 9, row + Y5[j2] * 1.5, k))) })
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * TAU
      // Three rolls and two hollows, run in one length from under the ring to behind the collar.
      const cross2: P2[] = [[-1.1, -0.04], [-1, 0.05], [-0.8, 0.085], [-0.62, 0.05], [-0.48, 0.06], [-0.28, 0.14], [0, 0.17], [0.28, 0.14], [0.48, 0.06], [0.62, 0.05], [0.8, 0.085], [1, 0.05], [1.1, -0.04]]
      s.sheet(12, 40, (u, v) => { const t = lerp(-0.03, 0.985, v); const [q, h] = curveAt(Math.max(0, t)); const [x, k] = cross2[Math.round(u * 12)]; const w = lerp(0.2, 0.1, v); const g = k * lerp(1, 0.7, v); const o = at(a, q - g * Math.cos(v * 1.4), h - g * Math.sin(v * 1.4) + Math.min(0, t) * 9); return add(o, [Math.cos(a), 0, -Math.sin(a)], -x * w) }, (u, v) => [u * 0.5, v * 6], (u, v) => { const [, k] = cross2[Math.round(u * 12)]; return mul([0.7, 0.92, 0.94], (0.65 + 0.5 * lumps(v * 14, i, 3)) * lerp(0.8, 1.6, v * v) * lerp(0.4, 1.15, step(0, 0.12, k)) * (Math.abs(((v * 13) % 1) - 0.5) > 0.46 ? 0.45 : 1)) })
    }
    // A collar round the eye, and the ring the whole dome stands on: a roll, a hollow, a row of teeth, and a lip.
    tube(s, Array.from({ length: 49 }, (_, i) => at((i / 48) * TAU, p.eye + 0.1, p.y + 0.24 + p.rise)), 0.13, (_, __, q) => mul([0.8, 1, 1.02], 0.8 + 0.5 * lumps(q[0] * 5, q[2] * 5)), { sides: 10, caps: false })
    const lip: P2[] = [[0.62, 0.001], [0.6, -0.1], [0.52, -0.13], [0.42, -0.1], [0.4, -0.04], [0.34, -0.05], [0.26, -0.16], [0.14, -0.2], [0.02, -0.16], [-0.04, -0.06], [-0.05, 0.04], [0.04, 0.06], [0.05, 0.3], [-0.06, 0.33], [-0.12, 0.42], [-0.08, 0.52], [0.06, 0.55]]
    s.sheet(240, lip.length - 1, (u, v) => { const [q, h] = lip[Math.round(v * (lip.length - 1))]; return at(-u * TAU, p.radius + q, p.y + h) }, (u, v) => [u * TAU * p.radius, v * 1.6], (u, v) => { const [, h] = lip[Math.round(v * (lip.length - 1))]; return mul([0.7, 0.9, 0.93], (0.55 + 0.6 * lumps(u * 24, v * 2)) * (Math.abs(((u * 36) % 1) - 0.5) > 0.485 ? 0.4 : 1) * (h > 0.05 && h < 0.31 ? 0.55 : 1)) })
    for (let i = 0; i < 84; i++) { const a = (i / 84) * TAU; squared(s, at(a, p.radius + 0.0, p.y + 0.08), at(a, p.radius + 0.0, p.y + 0.29), 0.2, 0.12, [Math.sin(a), 0, Math.cos(a)], r, () => mul([0.7, 0.9, 0.93], r(0.85, 1.1)), { chamfer: 0.012, seg: 0.4 }) }
    const top = p.y + 0.3 + p.rise
    const eye = y.of("aucEye")
    for (let i = 0; i < 24; i++) { const [a, b] = [(i / 24) * TAU, ((i + 1) / 24) * TAU]; eye.tri([0, top - 0.02, p.z], at(b, p.eye + 0.03, top - 0.02), at(a, p.eye + 0.03, top - 0.02), [0.5, 0.5], [0.5 + 0.5 * Math.sin(b), 0.5 + 0.5 * Math.cos(b)], [0.5 + 0.5 * Math.sin(a), 0.5 + 0.5 * Math.cos(a)], WHITE) }
    const iron = y.of("quayIron")
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; tube(iron, [at(a, p.eye, top - 0.06), at(a + Math.PI, p.eye, top - 0.06)], 0.022, grey(0.4), { sides: 5 }) }
    tube(iron, Array.from({ length: 25 }, (_, i) => at((i / 24) * TAU, p.eye * 0.5, top - 0.06)), 0.018, grey(0.4), { sides: 5 })
  })
})

// An iron wheel of candles on three chains.
const aucRing = defineBuilder(z.object({ as: held, radius: size(4).default(0.8), candles: z.number().int().min(3).max(30).default(12), drop: num(0.2, 12).default(4.3), rod: num(0.2, 6).default(0.6) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  poured(seen(ctx), (y) => {
    const iron = y.of("quayIron")
    const h = -p.drop
    const at = (a: number, q: number, v: number): P3 => [Math.cos(a) * q, h + v, Math.sin(a) * q]
    for (const [q, w, t] of [[p.radius, 0.055, 0.014], [p.radius * 0.46, 0.04, 0.012]]) turned(iron, [0, h, 0], [[q - t, 0], [q, 0], [q, w], [q - t, w]], (_, a) => grey(0.6 + 0.6 * lumps(a * 20, q * 9)), { sides: 40 })
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; tube(iron, [at(a, p.radius * 0.45, 0.02), at(a, p.radius * 0.72, 0.012), at(a, p.radius, 0.024)], 0.0135, grey(0.95), { sides: 6 }) }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.3; chain(iron, at(a, p.radius, 0.05), [0, h + 1.15, 0], r, { long: 0.07, wide: 0.024, thick: 0.006 }) }
    turned(iron, [0, h + 1.12, 0], [[0, 0], [0.05, 0.01], [0.06, 0.05], [0.03, 0.1], [0, 0.12]], grey(0.8), { sides: 12 })
    chain(iron, [0, h + 1.2, 0], [0, p.rod, 0], r, { long: 0.095, wide: 0.036, thick: 0.009 })
    for (let i = 0; i < p.candles; i++) {
      const a = (i / p.candles) * TAU + 0.1
      const o = at(a, p.radius, 0.05)
      turned(iron, o, [[0, 0], [0.022, 0], [0.05, 0.02], [0.052, 0.03], [0.02, 0.022], [0, 0.02]], grey(0.7), { sides: 12 })
      candle(y, ctx, add(o, UP, 0.02), r, { high: r(0.06, 0.15), thick: 0.016, halo: i % 3 ? 0 : 0.5 })
    }
  })
})
// A tall iron stand, its arms at different heights, and years of wax down it.
const aucStand = defineBuilder(z.object({ as: held, height: size(3).default(1.6), candles: z.number().int().min(1).max(9).default(5) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  poured(seen(ctx), (y) => {
    if (p.height < 0.6) { const brass = y.of("mktBrass"); turned(brass, [0, 0, 0], [[0, 0.002], [0.055, 0], [0.06, 0.008], [0.02, 0.02], [0.011, 0.05], [0.018, 0.075], [0.01, 0.1], [0.024, 0.125], [0.02, 0.13], [0, 0.128]], WHITE, { sides: 20 }); candle(y, ctx, [0, 0.128, 0], r, { high: 0.1, thick: 0.012, halo: 0.42 }); return }
    const iron = y.of("quayIron")
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; const at = (q: number, v: number): P3 => [Math.cos(a) * q, v, Math.sin(a) * q]; tube(iron, curve([at(0.24, 0.02), at(0.2, 0.06), at(0.08, 0.14), at(0.012, 0.3)], 12), 0.012, grey(0.8), { sides: 6 }); turned(iron, at(0.24, 0), [[0.022, 0], [0.024, 0.02], [0, 0.036]], grey(0.8), { sides: 8 }) }
    tube(iron, Array.from({ length: 30 }, (_, i): P3 => [0, 0.2 + (i / 29) * (p.height - 0.34), 0]), (t) => 0.013 + 0.007 * near(t, 0.3, 0.02) + 0.009 * near(t, 0.62, 0.02) + 0.01 * near(t, 0.95, 0.02), grey(0.85), { sides: 8 })
    for (let i = 0; i < p.candles; i++) {
      const mid = i === 0
      const a = ((i - 1) / Math.max(1, p.candles - 1)) * TAU + 0.6
      const q = mid ? 0 : 0.21
      const h = p.height - (mid ? 0 : 0.12 + 0.07 * (i % 2))
      const at = (k: number, v: number): P3 => [Math.cos(a) * k, v, Math.sin(a) * k]
      if (!mid) tube(iron, curve([at(0.006, h - 0.22), at(q * 0.55, h - 0.28), at(q, h - 0.16), at(q, h - 0.12)], 12), 0.009, grey(0.8), { sides: 6 })
      const o = at(q, h - 0.12)
      turned(iron, o, [[0, 0], [0.02, 0.002], [0.05, 0.018], [0.053, 0.028], [0.022, 0.022], [0, 0.02]], grey(0.7), { sides: 14 })
      candle(y, ctx, add(o, UP, 0.018), r, { high: r(0.09, 0.19), thick: 0.017, halo: mid || i % 2 ? 0.5 : 0 })
    }
  })
})

// ── Seats ────────────────────────────────────────────────────────────────────
// An old carved chair in black oak and split hide, its arms rubbed bare.
const aucChair = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  const own = r(0.8, 1.15)
  poured(seen(ctx), (y) => {
    const s = y.of("aucOak")
    const wood = (k: number) => (q: P3): P3 => mul([1, 0.82, 0.64], own * k * (0.65 + 0.5 * lumps(q[0] * 6, q[1] * 3, q[2] * 6)))
    const w = 0.27
    for (const e of [-1, 1]) {
      squared(s, [e * w, 0, 0.21], [e * w, 0.68, 0.21], 0.05, 0.05, Z, r, wood(1), { chamfer: 0.008, seg: 0.7 })
      squared(s, [e * w, 0, -0.22], [e * w, 1.0, -0.27], 0.05, 0.055, Z, r, wood(0.9), { chamfer: 0.008, seg: 0.6 })
      turned(s, [e * w, 1.0, -0.27], [[0.026, 0], [0.034, 0.02], [0.02, 0.036], [0.03, 0.06], [0.014, 0.09], [0, 0.096]], mul([1.1, 0.9, 0.7], own), { sides: 9 })
      tube(s, curve([[e * w, 0.72, -0.25], [e * (w + 0.012), 0.72, -0.05], [e * (w + 0.008), 0.7, 0.14], [e * w, 0.665, 0.27]], 9), (t) => [0.032, 0.018 + 0.008 * t ** 4], (t) => mul([1.45, 1.12, 0.82], own * (0.7 + 0.5 * near(t, 0.75, 0.2))), { sides: 7, across: X })
      squared(s, [e * w, 0.13, 0.2], [e * w, 0.13, -0.21], 0.03, 0.045, X, r, wood(0.75), { chamfer: 0.006, seg: 0.6 })
    }
    for (const [v, d, t] of [[0.4, 0.21, 0.07], [0.4, -0.225, 0.07], [0.16, 0.0, 0.04]]) squared(s, [-w, v, d], [w, v, d], t, 0.035, Z, r, wood(0.8), { chamfer: 0.006, seg: 0.7 })
    // The back: a panel of hide in a frame, under a crest cut like a wave.
    const hide = y.of("aucHide")
    const tone = dye(r.pick(["#5a1a16", "#4a2016", "#3c1c22", "#5e2c1a"]), 1.5)
    hide.sheet(6, 6, (u, v) => { const [x, h] = [(u - 0.5) * 0.48, lerp(0.52, 0.94, v)]; return [x, h, -0.205 - 0.05 * v - 0.025 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)] }, (u, v) => [u * 0.48, v * 0.42], (u, v) => mul(tone, own * (0.55 + 0.6 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI))))
    s.quad([0.24, 0.5, -0.262], [-0.24, 0.5, -0.262], [-0.24, 0.97, -0.3], [0.24, 0.97, -0.3], [0, 0], [0.48, 0], [0.48, 0.47], [0, 0.47], [0.4, 0.32, 0.25])
    squared(s, [-w, 0.5, -0.235], [w, 0.5, -0.235], 0.05, 0.035, Z, r, wood(0.9), { chamfer: 0.006, seg: 0.7 })
    tube(s, curve([[-w, 0.95, -0.265], [-0.14, 1.0, -0.272], [0, 1.075, -0.28], [0.14, 1.0, -0.272], [w, 0.95, -0.265]], 14), (t) => [0.02, 0.034 + 0.026 * near(t, 0.5, 0.2)], mul([1.1, 0.9, 0.7], own), { sides: 6, across: Z })
    // A flat cushion, long sat on.
    hide.sheet(12, 5, (u, v) => { const a = -u * TAU; const m = (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** (-1 / 5); const q = [1, 1.02, 0.99, 0.8, 0.4, 0][Math.round(v * 5)]; return [Math.cos(a) * m * 0.262 * q, 0.42 + [0, 0.025, 0.045, 0.05, 0.042, 0.038][Math.round(v * 5)], 0.0 + Math.sin(a) * m * 0.235 * q] }, (u, v) => [u * 1.6, v * 0.3], (_, v) => mul(tone, own * (0.5 + 0.55 * v)))
  })
})

// ── The block ────────────────────────────────────────────────────────────────
// The auctioneer's desk: a slab of black slate, split and chipped, on a carved stone foot. What is up for sale lies on it.
// A slab of slate as it was split from the hill: one thick block in three beds, each broken back by itself to a raw face
// under a sharp lip, near black but where its grain stands up into the light. `v` is where it lies. A crack runs in from
// its front at `split`.
function slab(y: Yard, r: Rand, W: number, D: number, v: number, split: number) {
  const s = y.of("aucSlate")
  const N = 340
  const ragged = (n: number, soft = true) => { const h = Array.from({ length: n }, () => r()); return (t: number) => { const k = (((t % 1) + 1) % 1) * n; const i = Math.floor(k); const f = k - i; return lerp(h[i % n], h[(i + 1) % n], soft ? f * f * (3 - 2 * f) : f) } }
  const [whole, big, mid, fine, chips] = [ragged(19), ragged(37, false), ragged(97, false), ragged(N, false), ragged(61, false)]
  const THICK = 0.075
  // Its outline, which is one break the whole way round, and how far in from that each bed stands.
  const out = (t: number) => {
    const [c, n] = [Math.cos(-t * TAU), Math.sin(-t * TAU)]
    const m = (Math.abs(c) ** 14 + Math.abs(n) ** 14) ** (-1 / 14)
    const gap = n > 0.6 ? Math.max(0, 1 - Math.abs(c * m * W - split) / 0.02) : 0
    const bite = 0.004 + 0.045 * whole(t) ** 4 + 0.034 * big(t) ** 3 + 0.012 * mid(t) + 0.004 * fine(t)
    return { p: [c * m * (W - bite), n * m * (D - bite - gap * 0.075)] as P2, gap }
  }
  const broken = (n: number) => { const h = Array.from({ length: n }, () => r()); return (t: number) => { const k = (((t % 1) + 1) % 1) * n; const i = Math.floor(k); return lerp(h[i % n], h[(i + 1) % n], step(0.84, 1, k - i)) } }
  const BEDS = 3
  const beds = Array.from({ length: BEDS }, () => ({ back: broken(47), nick: ragged(131, false), wave: broken(29) }))
  const foot = (k: number, t: number) => (k === 0 ? 0 : k === BEDS ? THICK - 0.003 : THICK * (k === 1 ? 0.3 : 0.58) + 0.013 * (beds[k].wave(t) - 0.5))
  const ridged = (a: number, b: number, c: number) => 1 - Math.abs(2 * lumps(a, b, c) - 1)
  const FACE = [0.02, 0.3, 0.55, 0.78, 0.98]
  const ROWS = BEDS * FACE.length + 1
  const cutBack = (u: number, w: number) => {
    const { p } = out(u)
    const j = Math.round(w * ROWS)
    // The first row runs in under it, and the last is the lip itself.
    const [k, f] = j === 0 ? [0, 0] : j === ROWS ? [BEDS - 1, 1] : [Math.floor((j - 1) / FACE.length), FACE[(j - 1) % FACE.length]]
    const bed = beds[k]
    const raw = 0.0085 * ridged(u * 170 + k * 9, f * 2.4, k * 5) * Math.sin(Math.min(1, f + 0.12) * Math.PI) ** 0.5 + 0.003 * lumps(u * 420, f * 7, k)
    const d = j === 0 ? 0.07 : j === ROWS ? 0 : (k === BEDS - 1 ? 0 : 0.004) + 0.034 * bed.back(u) ** 2 * (k === BEDS - 1 ? 0.3 : 1) + 0.006 * bed.nick(u) ** 2 + raw + 0.004 * (1 - f)
    return { p, d, h: lerp(foot(k, u), foot(k + 1, u), f) }
  }
  s.sheet(N, ROWS, (u, w) => { const { p, d, h } = cutBack(u, w); return [p[0] * (1 - d / W), v + h, p[1] * (1 - d / D)] }, (u, w) => { const { d, h } = cutBack(u, w); return [u * 4.3, (h - d) * 1.2] }, (u, w) => {
    const { gap } = out(u)
    const j = Math.round(w * ROWS)
    const f = j === 0 ? 0 : j === ROWS ? 1 : FACE[(j - 1) % FACE.length]
    return mul([0.84, 0.97, 1.03], (j === 0 ? 0.04 : lerp(0.13, 0.35, f ** 1.5)) * (0.5 + 1.0 * lumps(u * 90, j * 0.8, 4)) * (1 - 0.9 * gap))
  })
  // Its top, in one piece out to the lip: long low grain, and places where a thin leaf has come away and left a step.
  const steps = (x: number, z: number) => { const t = lumps(x * 2.4 + 5, z * 3.1) * 0.72 + lumps(x * 9, z * 12, 4) * 0.28; return step(0.462, 0.474, t) * 0.55 + step(0.56, 0.57, t) * 0.45 }
  const RINGS = 52
  const lie = (u: number, w: number): { x: number; z: number; e: number } => { const { p } = out(u); const q = 1 - w ** 1.45; return { x: p[0] * q, z: p[1] * q, e: (1 - q) * Math.hypot(p[0], p[1]) } }
  s.sheet(N, RINGS, (u, w) => {
    const { x, z, e } = lie(u, w)
    const flake = 0.0034 * step(0.53, 0.56, lumps(x * 15, z * 17, 5)) * step(0.075, 0.03, e) + 0.0045 * chips(u) ** 3 * step(0.022, 0, e)
    const grain = 0.0011 * lumps(x * 9, z * 70, 6) + 0.0007 * lumps(x * 30, z * 120, 2)
    return [x, v + THICK - 0.0012 + grain - 0.0036 * (1 - steps(x, z)) * step(0.008, 0.05, e) - flake - 0.0028 * step(0.007, 0, e), z]
  }, (u, w) => { const { x, z } = lie(u, w); return [x, z] }, (u, w) => {
    const { x, z, e } = lie(u, w)
    const grain = step(0.5, 0.66, lumps(x * 6, z * 48, 8)) * 0.55 + step(0.56, 0.7, lumps(x * 17, z * 90, 3)) * 0.45
    const worn = 0.55 + 0.9 * lumps(x * 4.5, z * 4.5, 3)
    return mul([0.88, 0.98, 1.03], 0.27 * worn * lerp(0.8, 2.1, grain) * lerp(0.78, 1.1, steps(x, z)) * lerp(1.7, 1, step(0, 0.014, e)))
  })
  // The crack, forking as it goes: black all the way down, between two crumbled lips.
  const vein = (x: number, z0: number, z1: number, lean: number, wide: number) => {
    const n = Math.ceil((z0 - z1) / 0.011)
    let at = x
    const path = Array.from({ length: n + 1 }, (_, i): P2 => { at += i ? lean * 0.011 + r(-0.0062, 0.0062) : 0; return [at, lerp(z0, z1, i / n)] })
    const h = v + 0.0771
    const w = Array.from({ length: n + 1 }, (_, k) => [0, 1].map((e) => wide * (1 - k / n) ** 0.7 * (0.1 + 1.7 * lumps(k * 0.55, x * 9, e * 7) ** 1.5) + 0.0007 * (1 - k / n)))
    const lip = Array.from({ length: n + 1 }, (_, k) => [0, 1].map((e) => 0.0012 + 0.005 * lumps(k * 1.3, x * 5 + 3, e * 9) ** 2 * (1 - (0.6 * k) / n)))
    for (let i = 0; i < n; i++) {
      const [a, b] = [path[i], path[i + 1]]
      y.of("aucCrack").quad([a[0] - w[i][0], h, a[1]], [a[0] + w[i][1], h, a[1]], [b[0] + w[i + 1][1], h, b[1]], [b[0] - w[i + 1][0], h, b[1]], [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
      for (const e of [0, 1]) {
        const g = e ? 1 : -1
        const [p0, p1] = [a[0] + g * w[i][e], b[0] + g * w[i + 1][e]]
        const [q0, q1] = [p0 + g * lip[i][e], p1 + g * lip[i + 1][e]]
        const c = [[p0, h - 0.0006, a[1]], [q0, h + 0.0002, a[1]], [q1, h + 0.0002, b[1]], [p1, h - 0.0006, b[1]]] as P3[]
        const uv: P2[] = c.map((t) => [t[0], t[2]])
        const [dim, lit] = [mul([0.8, 0.95, 1], 0.08), mul([0.9, 1, 1.04], 0.24 + 0.3 * lumps(i * 0.8, e * 5))]
        e ? s.quad(c[0], c[1], c[2], c[3], uv[0], uv[1], uv[2], uv[3], dim, lit, lit, dim) : s.quad(c[1], c[0], c[3], c[2], uv[1], uv[0], uv[3], uv[2], lit, dim, dim, lit)
      }
    }
    return path
  }
  const main = vein(split, D - 0.036, -0.24, 0.16, 0.0072)
  const fork = main[Math.round(main.length * 0.36)]
  vein(fork[0], fork[1], fork[1] - 0.17, -0.8, 0.0036)
  const spur = main[Math.round(main.length * 0.6)]
  vein(spur[0], spur[1], spur[1] - 0.12, 1.1, 0.0028)
}
const aucLectern = defineBuilder(
  z.object({ as: held, width: size(3).default(1.15), height: size(2).default(1.08), lot: z.enum(["none", "map", "dagger"]).default("none") }).strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    const r = ctx.rand
    const [W, H] = [p.width + 0.16, p.height]
    const top = H - 0.01
    poured(ctx, (y) => {
      const s = y.of("laneStone")
      const f: Face = { o: [0, 0, 0.29], right: X, out: Z }
      const pale = (base: P3) => (q: P3): P3 => mul([0.72, 0.86, 0.9], (0.6 + base[1] * 0.4) * lerp(0.45, 1.15, step(0, 0.7, q[1])) * lerp(0.6, 1.2, lumps(q[0] * 5, q[1] * 5, 4)))
      courses(y, "laneStone", f, -W / 2 + 0.1, W / 2 - 0.1, 0.13, H - 0.17, r, { high: [0.34, 0.42], long: [0.6, 1.3], tone: pale })
      for (const e of [-1, 1]) courses(y, "laneStone", { o: [e * (W / 2 - 0.1), 0, 0], right: [0, 0, -e], out: [e, 0, 0] }, -0.29, 0.29, 0.13, H - 0.17, r, { high: [0.34, 0.42], long: [0.6, 0.6], tone: pale })
      courses(y, "laneStone", { o: [0, 0, -0.29], right: [-1, 0, 0], out: [0, 0, -1] }, -W / 2 + 0.1, W / 2 - 0.1, 0.13, H - 0.17, r, { high: [0.34, 0.42], long: [0.6, 1.3], tone: pale })
      for (const [v, h, g] of [[0.065, 0.13, 0.05], [H - 0.14, 0.08, 0.012]]) squared(s, [-W / 2 + 0.1 - g, v, 0], [W / 2 - 0.1 + g, v, 0], 0.58 + g * 2, h, UP, r, (q) => mul(pale([0.9, 0.9, 0.9])(q), v > 0.5 ? 0.16 : 1), { chamfer: 0.02, seg: 0.12 })
      // On its front the serpent again, in a sunk round.
      boss(s, [0, 0.52, 0.29], Z, [[0.27, 0], [0.27, 0.03], [0.24, 0.045], [0.22, 0.012], [0, 0.012]], [0.75, 0.9, 0.94], 40)
      const coil = Array.from({ length: 34 }, (_, i): P3 => { const t = i / 33; const a = t * TAU * 1.6 + 0.8; const q = lerp(0.18, 0.05, t); return [Math.cos(a) * q, 0.52 + Math.sin(a) * q, 0.31] })
      tube(s, coil, (t) => 0.008 + 0.016 * Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.7, [0.85, 1, 1.05], { sides: 8 })
      for (const e of [-1, 1]) for (const d of [0.4]) { squared(s, [e * d, 0.18, 0.3], [e * d, H - 0.2, 0.3], 0.11, 0.06, Z, r, (q) => pale([1, 1, 1])(q), { chamfer: 0.02, seg: 0.16 }) }
      slab(y, r, W / 2 + 0.045, 0.395, H - 0.085, 0.31)
    })
    poured(seen(ctx), (y) => {
      const oak = y.of("aucOak")
      const brass = y.of("aucBrass")
      // The sounding block and the gavel laid down across it: a turned head banded in brass, on a long waisted handle.
      const g: P3 = [W / 2 - 0.23, top, -0.1]
      turned(oak, g, [[0, 0], [0.098, 0], [0.102, 0.006], [0.1, 0.014], [0.092, 0.018], [0.09, 0.03], [0.082, 0.034], [0.078, 0.031]], (f, a) => mul([1.15, 0.78, 0.52], 0.7 + 0.3 * lumps(f * 5, a * 5)), { sides: 72 })
      endGrain(oak, add(g, UP, 0.031), UP, 0.0785, [1.5, 0.9, 0.52])
      const h = add(g, [0.0, 0.031 + 0.041, 0.0])
      const d = unit((p.lot === "map" ? [0.75, 0, 0.66] : [-0.62, 0, 0.78]) as P3)
      const across = unit(cross(UP, d))
      turned(oak, add(h, across, -0.068), [[0.03, 0], [0.036, 0.006], [0.04, 0.02], [0.036, 0.032], [0.0335, 0.04], [0.035, 0.068], [0.0335, 0.096], [0.036, 0.104], [0.04, 0.116], [0.036, 0.13], [0.03, 0.136]], (f, a) => mul([1.05, 0.68, 0.44], 0.74 + 0.3 * lumps(f * 9, a * 5, 3)), { sides: 60, axis: across })
      endGrain(oak, add(h, across, 0.068), across, 0.0302, [1.3, 0.76, 0.44])
      endGrain(oak, add(h, across, -0.068), mul(across, -1), 0.0302, [1.3, 0.76, 0.44])
      for (const e of [0.041, 0.09]) turned(brass, add(h, across, e - 0.068), [[0.0335, 0], [0.0372, 0.001], [0.0372, 0.005], [0.0335, 0.006]], grey(0.8), { sides: 60, axis: across })
      const grip = Array.from({ length: 26 }, (_, i): P3 => { const t = i / 25; return add(add(h, d, 0.03 + t * 0.25), UP, -0.052 * t ** 1.05) })
      tube(oak, grip, (t) => 0.0085 + 0.0045 * near(t, 0.08, 0.05) + 0.0055 * near(t, 0.72, 0.2) + 0.004 * near(t, 0.97, 0.03), (t, a) => mul([1.08, 0.72, 0.46], 0.7 + 0.35 * lumps(t * 16, a * 3)), { sides: 14 })
      // His light: a tall stick of old brass, all knops and rings, gone brown but where hands and rags have been.
      const c: P3 = [-W / 2 + 0.17, top, -0.17]
      const old = (f: number, a: number): P3 => lerp3([0.34, 0.3, 0.23], [0.98, 0.92, 0.74], step(0.46, 0.8, lumps(a * 7, f * 9, 2) + 0.14 * f))
      for (const part of [[[0, 0.002], [0.06, 0], [0.064, 0.005], [0.062, 0.011], [0.05, 0.015]], [[0.05, 0.015], [0.047, 0.022], [0.052, 0.029], [0.049, 0.036], [0.03, 0.046], [0.02, 0.06], [0.0165, 0.075]], [[0.0165, 0.075], [0.026, 0.08], [0.0325, 0.09], [0.031, 0.1], [0.02, 0.108], [0.013, 0.114]], [[0.013, 0.114], [0.0115, 0.15], [0.0135, 0.186], [0.018, 0.2]], [[0.018, 0.2], [0.0265, 0.204], [0.0275, 0.21], [0.02, 0.216], [0.012, 0.222]], [[0.012, 0.222], [0.011, 0.25], [0.0145, 0.276], [0.024, 0.284], [0.0285, 0.294], [0.024, 0.304], [0.0135, 0.311]], [[0.0135, 0.311], [0.016, 0.326], [0.03, 0.34], [0.05, 0.349], [0.055, 0.358], [0.052, 0.36], [0.044, 0.353], [0.018, 0.348], [0.017, 0.366], [0, 0.366]]] as P2[][]) turned(brass, c, part, old, { sides: 76 })
      // A round candle, burnt down on one side, with its wax run down it and over the edge of the pan.
      const wax = y.of("wyrmWax")
      const tall = 0.128
      wax.sheet(44, 12, (u, w) => {
        const a = -u * TAU
        const drip = Math.max(0, lumps(Math.cos(a) * 2.6 + 4, Math.sin(a) * 2.6, 2) - 0.46) * 0.013 * step(0.02, 0.2, w) * lerp(1, 0.35, w)
        const h = w > 0.95 ? tall - 0.003 : w > 0.9 ? tall * (1 + 0.012 * Math.sin(a * 3)) : (w / 0.9) * tall
        const q = w > 0.95 ? 0.006 : w > 0.9 ? 0.0118 : 0.0133 + drip + 0.007 * step(0.09, 0, w)
        return add(c, [Math.cos(a) * q, 0.353 + h, Math.sin(a) * q])
      }, (u, w) => [u, w], (_, w) => lerp3([0.62, 0.5, 0.36], [1.12, 0.92, 0.64], w ** 2))
      turned(wax, add(c, UP, 0.353 + tall - 0.003), [[0.0062, 0], [0, -0.001]], [0.95, 0.76, 0.5], { sides: 20 })
      tube(y.of("wyrmIron"), [add(c, UP, 0.35 + tall), add(c, UP, 0.365 + tall)], 0.0012, [0.2, 0.2, 0.2], { sides: 5 })
      flame(ctx, add(c, UP, 0.361 + tall), 0.042, 0.2)
      turned(wax, add(c, UP, 0.35), [[0.0135, 0.0085], [0.02, 0.0062], [0.031, 0.0046], [0.042, 0.0034], [0.047, 0.001]], (f, a) => mul([0.7, 0.58, 0.4], 0.75 + 0.4 * lumps(a * 6, f * 4, 3)), { sides: 40, lobes: 5, depth: 0.07 })
      for (const [a, from, to, fat] of [[0.5, 0.99, 0.3, 0.0021], [0.82, 0.97, 0.06, 0.0027], [1.34, 0.99, 0.56, 0.0018], [2.1, 0.98, 0.04, 0.0024], [2.75, 0.96, 0.42, 0.002], [4.4, 0.98, 0.1, 0.0025]]) {
        const at = (h: number, i: number): P3 => { const b = a + 0.07 * Math.sin(i * 1.3 + a * 5); const q = 0.0136 + 0.0062 * step(0.14, 0, h); return add(c, [Math.cos(b) * q, 0.353 + h * tall, Math.sin(b) * q]) }
        tube(wax, Array.from({ length: 12 }, (_, i) => at(lerp(from, to, i / 11), i)), (t) => fat * (0.55 + 0.45 * t) + fat * 0.7 * near(t, 0.95, 0.07), (t) => lerp3([1.0, 0.82, 0.56], [0.74, 0.6, 0.42], t), { sides: 9 })
      }
      for (const [a, L, fat] of [[0.86, 0.019, 0.0034], [0.99, 0.008, 0.0028]]) {
        const at = (q: number, h: number): P3 => add(c, [Math.cos(a) * q, 0.352 + h, Math.sin(a) * q])
        tube(wax, curve([at(0.036, 0.003), at(0.047, 0.0052), at(0.0535, 0.0082), at(0.0562, 0.0046), at(0.0545, -L * 0.45), at(0.0524, -L)], 16), (t) => lerp(fat, fat * 0.55, t) + fat * 0.4 * near(t, 0.97, 0.05), [0.7, 0.58, 0.4], { sides: 10 })
      }
      // Three books of the house's, one on another as they were put down.
      const b: P3 = [W / 2 - 0.165, top, 0.2]
      let up = 0
      for (const [t, w2, deep, turn, slip, tone] of [[0.04, 0.215, 0.15, -0.06, 0, "#33241d"], [0.026, 0.18, 0.13, 0.2, 0.008, "#2f3230"], [0.021, 0.145, 0.1, -0.24, -0.012, "#5c4630"]] as [number, number, number, number, number, string][]) {
        const hide = y.of("aucHide")
        const [v, c2, n2] = [up, Math.cos(turn), Math.sin(turn)]
        const P = (x: number, h: number, d2: number): P3 => add(b, [slip + x * c2 - d2 * n2, v + h, x * n2 + d2 * c2])
        const [L, D2, T] = [w2, deep, 0.0032]
        const col = dye(tone, 1.6)
        for (const h of [T / 2, t - T / 2]) squared(hide, P(-L / 2, h, 0), P(L / 2, h, 0), D2, T, UP, r, (q) => mul(col, 0.55 + 0.6 * lumps(q[0] * 22, q[2] * 22)), { chamfer: 0.0005, seg: 0.02 })
        // Its leaves, bowed a little in the middle, and dirty at the edge.
        for (const [e, side] of [[-1, 0], [1, 0], [0, -1]] as P2[]) y.of("mktBone").sheet(10, 14, (u, w) => { const h = lerp(T, t - T, w); const sag = 0.0022 * Math.sin(w * Math.PI); return e ? P(e * (L / 2 - 0.0065 + sag), h, (e * (0.5 - u)) * (D2 - 0.02)) : P(-side * (0.5 - u) * -(L - 0.013), h, side * (D2 / 2 - 0.0065 + sag)) }, (u, w) => [u, w], (u, w) => mul(dye("#8a7658"), (Math.round(w * 14) % 2 ? 0.62 : 0.46) * r(0.86, 1.02) * lerp(0.8, 1, Math.sin(u * Math.PI))))
        hide.sheet(30, 10, (u, w) => { const a = (w - 0.5) * Math.PI; const cord = Math.max(...[0.14, 0.34, 0.64, 0.86].map((q) => near(u, q, 0.02))); return P((u - 0.5) * L, t / 2 + Math.sin(a) * (t / 2 + 0.002 * cord), D2 / 2 - 0.006 + Math.cos(a) * (0.011 + 0.0034 * cord)) }, (u, w) => [u * L, w * t * 1.6], (u, w) => mul(col, (0.5 + 0.9 * Math.max(...[0.14, 0.34, 0.64, 0.86].map((q) => near(u, q, 0.02)))) * (0.75 + 0.5 * lumps(u * 9, w * 4, t * 90))))
        up += t
      }
      if (p.lot === "dagger") {
        const pad: P3 = [-0.05, top, 0.03]
        y.of("mktVelvet").sheet(36, 10, (u, v) => { const a = -u * TAU; const m = (Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4) ** (-1 / 4); const q = Math.sin(((1 - v * 0.5) * 2 - 1) * Math.PI * 0.5) ** 0.4; const h = v < 0.3 ? 0.03 * (v / 0.3) : 0.03 + 0.045 * Math.sin(((v - 0.3) / 0.7) * Math.PI * 0.5); const k = v < 0.3 ? 0.93 + 0.07 * (v / 0.3) : Math.cos(((v - 0.3) / 0.7) * Math.PI * 0.5) ** 0.45; void q; const [x, d2] = [Math.cos(a) * m * 0.21 * k, Math.sin(a) * m * 0.15 * k]; return add(pad, [x, h - 0.016 * Math.exp(-((d2 / 0.03) ** 2)) * step(0.25, 0.6, v), d2]) }, (u, v) => [u, v * 0.3], (_, v) => mul(dye("#6a1018", 1.3), 0.45 + 0.7 * v))
        sword(y, add(pad, [-0.075, 0.071, 0]), unit([1, -0.02, 0.05]), unit([-0.05, 0, 1]), 0.24, r, { wide: 0.017, curved: 0.04, hilt: 0.12 })
        gem(y, add(pad, [-0.08, 0.079, 0]), 0.011, r)
        for (const [x, z2] of [[-0.21, -0.15], [0.21, -0.15], [-0.21, 0.15], [0.21, 0.15]]) tassel(y, add(pad, [x * 0.85, 0.034, z2 * 0.85]), 0.05, dye("#c79a4a"))
      }
    })
    if (p.lot === "map") poured(seen(ctx), (y) => {
      // The relic, propped on a rest so the whole house can see it. It was folded in four for longer than anyone knows, and
      // will not lie flat.
      const [cx, foot, lean] = [-0.05, 0.2, 0.56]
      const [c, n] = [Math.cos(lean), Math.sin(lean)]
      const on2 = (x: number, t: number, q: number): P3 => [cx + x, top + 0.022 + t * n + q * c, foot - t * c + q * n]
      const out: P3 = [0, c, n]
      const oak = y.of("aucOak")
      const wood = (p2: P3) => mul([0.15, 0.095, 0.062], 0.6 + 0.6 * lumps(p2[0] * 14, p2[1] * 30, p2[2] * 30))
      for (let i = 0; i < 3; i++) squared(oak, on2(-0.306, 0.078 + i * 0.155, -0.012), on2(0.306, 0.078 + i * 0.155, -0.012), 0.151, 0.019, out, r, wood, { chamfer: 0.003, seg: 0.09 })
      squared(oak, on2(-0.322, -0.011, 0.004), on2(0.322, -0.011, 0.004), 0.021, 0.046, out, r, wood, { chamfer: 0.004, seg: 0.09 })
      for (const e of [-1, 1]) { squared(oak, on2(e * 0.25, 0.02, -0.031), on2(e * 0.25, 0.45, -0.031), 0.034, 0.02, out, r, wood, { chamfer: 0.003, seg: 0.12 }); squared(oak, on2(e * 0.25, 0.41, -0.04), [cx + e * 0.25, top + 0.004, foot - 0.5], 0.026, 0.02, Z, r, wood, { chamfer: 0.003, seg: 0.12 }) }
      const [MW, MH] = [0.65, 0.467]
      const torn = (k: number) => { const h = Array.from({ length: 140 }, () => r() ** 2 * k * 0.34); const rips = Array.from({ length: 5 }, () => [r(0.04, 0.96), k * r(0.6, 2.4), r(0.008, 0.026)]); return (t: number) => { const q = t * 138; const i = Math.floor(q); return lerp(h[i], h[i + 1], q - i) + 0.4 * k * lumps(t * 7, k * 900) + rips.reduce((a, [at, deep, wide]) => Math.max(a, deep * (1 - Math.abs(t - at) / (t > at ? wide : wide * 0.5))), 0) } }
      const [left, right, low, high] = [torn(0.011), torn(0.011), torn(0.008), torn(0.012)]
      const curl = (u: number, v: number, cu: number, cv: number, k: number, wide: number) => k * step(wide, 0, Math.hypot((cu - u) * MW, (cv - v) * MH)) ** 1.6
      // It is torn at its edges, not squeezed by them: what is past a tear is not there.
      const kept = (x: number, a: number, b: number) => (x < a ? a + (x - a) * 0.002 : x > b ? b + (x - b) * 0.002 : x)
      const lies = (u: number, v: number): P2 => [kept((u - 0.5) * MW, -MW / 2 + left(v), MW / 2 - right(v)), kept(v * MH, 0.004 + low(u), MH - high(u))]
      const soft = (a: number, w: number) => Math.exp(-((a / w) ** 2))
      y.of("aucMap").sheet(156, 112, (u, v) => {
        const [x, t] = lies(u, v)
        const fold = 0.0065 * soft(u - 0.5, 0.03) + 0.003 * soft(v - 0.5, 0.032)
        const swell = 0.012 * Math.sin(Math.min(1, Math.abs(u - 0.5) * 2) * Math.PI) * (0.5 + lumps(u * 2.2, v * 1.6, 1)) + 0.0036 * lumps(u * 5, v * 4, 2) + 0.0007 * lumps(u * 21, v * 17, 6)
        const q = 0.002 + fold + swell * step(0, 0.05, v) + curl(u, v, 0, 0, 0.034, 0.13) + curl(u, v, 1, 0, 0.026, 0.11) + curl(u, v, 1, 1, 0.02, 0.07) + curl(u, v, 0, 1, 0.013, 0.06)
        return on2(x, t, q)
      }, (u, v) => { const [x, t] = lies(u, v); return [x / MW + 0.5, t / MH] }, (u, v) => grey(lerp(0.8, 1.06, step(0.25, 0.6, lumps(u * 5, v * 4, 2))) * lerp(1.06, 0.42, clamp01(0.75 * step(0.35, 1.05, v) + 0.5 * step(0.25, 0.75, Math.abs(u - 0.52)) * v))))
      for (const e of [-1, 1]) { const brass = y.of("aucBrass"); squared(brass, on2(e * 0.215, 0.44, 0.021), on2(e * 0.215, 0.49, 0.021), 0.032, 0.005, out, r, () => [0.8, 0.68, 0.48], { chamfer: 0.0015, seg: 0.02 }); boss(brass, on2(e * 0.215, 0.477, 0.0235), out, [[0.011, 0], [0.01, 0.005], [0.005, 0.009], [0, 0.01]], [1.1, 0.96, 0.7], 16) }
      // The case it came in, bound and shut, and the thin silver chain that holds it to the stone.
      const [o, end]: P3[] = [[-0.5, top + 0.0385, 0.302], [0.035, top + 0.0385, 0.328]]
      const d = unit(sub(end, o))
      const L = Math.hypot(...sub(end, o))
      const hide = y.of("aucHide")
      turned(hide, o, Array.from({ length: 22 }, (_, i): P2 => [0.0345 + 0.0012 * lumps(i * 0.6, 3), lerp(0.02, L - 0.02, i / 21)]), (f, a) => mul(dye("#3c2c22", 1.4), (0.45 + 0.7 * lumps(a * 5, f * 9, 7)) * (Math.abs(a - 0.62) < 0.008 ? 0.35 : 1)), { sides: 34, axis: d })
      const brass = y.of("aucBrass")
      const band = (at: number, wide: number, q: number) => turned(brass, add(o, d, at), [[q - 0.002, 0], [q, 0.0015], [q, wide - 0.0015], [q - 0.002, wide]], (f, a) => lerp3([0.5, 0.4, 0.28], [1.15, 1.02, 0.78], step(0.4, 0.7, lumps(a * 9, f * 3 + at * 20))), { sides: 34, axis: d })
      for (const [k, e] of [[0, 1], [L, -1]] as P2[]) { const from = add(o, d, k); turned(brass, from, e > 0 ? [[0, -0.004], [0.026, -0.003], [0.036, 0.002], [0.0385, 0.008], [0.0385, 0.046], [0.036, 0.048]] : [[0.036, -0.048], [0.0385, -0.046], [0.0385, -0.008], [0.036, -0.002], [0.026, 0.003], [0, 0.004]], (f, a) => lerp3([0.45, 0.36, 0.25], [1.2, 1.06, 0.8], step(0.4, 0.7, lumps(a * 8, f * 5, k))), { sides: 34, axis: d }) }
      const side = unit(cross(UP, d))
      const face = unit(add(mul(side, -1), UP, 0.9))
      for (const at of [0.155, 0.365]) { band(at, 0.024, 0.0372); const m = add(add(o, d, at + 0.01), face, 0.0365); boss(brass, m, face, [[0.0098, -0.002], [0.0095, 0.0015], [0.0068, 0.0046], [0, 0.006]], [0.95, 0.84, 0.64], 20) }
      const silver = y.of("mktSteel")
      const ringed = (at: P3, q: number, a: P3, b2: P3) => tube(silver, Array.from({ length: 17 }, (_, i) => { const k = (i / 16) * TAU; return add(add(at, a, Math.cos(k) * q), b2, Math.sin(k) * q) }), 0.0022, [1.5, 1.6, 1.65], { sides: 6, caps: false })
      const loop = add(o, d, -0.01)
      ringed(loop, 0.009, UP, d)
      const way: P3[] = [add(loop, UP, -0.008), [-0.545, top + 0.004, 0.297], [-0.6, top + 0.004, 0.25], [-0.592, top + 0.004, 0.17], [-0.548, top + 0.004, 0.135], [-0.56, top + 0.004, 0.06]]
      for (let i = 0; i + 1 < way.length; i++) chain(silver, way[i], way[i + 1], r, { long: 0.0135, wide: 0.0062, thick: 0.0015 })
      boss(y.of("quayIron"), [-0.562, top, 0.046], UP, [[0.022, 0], [0.021, 0.004], [0.009, 0.007], [0.008, 0.016], [0, 0.018]], grey(0.7), 16)
      ringed([-0.562, top + 0.013, 0.054], 0.009, UP, Z)
    })
  }
)

// ── The lots ─────────────────────────────────────────────────────────────────
// What waits its turn on the stage, each on a drum of old column.
const aucLot = defineBuilder(z.object({ as: held, kind: z.enum(["crown", "urn", "coffer", "sphere", "veiled", "register"]) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  poured(seen(ctx), (y) => {
    const s = y.of("laneStone")
    const pale = (f: number, a: number): P3 => mul([0.72, 0.86, 0.9], lerp(0.5, 1.1, f) * (0.7 + 0.6 * lumps(a * 9, f * 5, 3)))
    if (p.kind === "register") {
      const oak = y.of("aucOak")
      tube(oak, Array.from({ length: 12 }, (_, i): P3 => [0, (i / 11) * 0.72, 0]), (t) => 0.05 + 0.06 * near(t, 0, 0.12) + 0.03 * near(t, 0.5, 0.08) + 0.05 * near(t, 1, 0.1), [0.9, 0.7, 0.5], { sides: 14 })
      turned(oak, [0, 0.72, 0], [[0, 0], [0.4, 0], [0.425, 0.012], [0.425, 0.034], [0.41, 0.048], [0, 0.048]], (f, a) => mul([1, 0.76, 0.54], 0.7 + 0.6 * lumps(f * 4, a * 6)), { sides: 36 })
      for (const e of [-1, 1]) y.of("aucHide").sheet(8, 4, (u, v) => [e * (0.012 + u * 0.18) * (e > 0 ? 1 : 1), 0.77 + 0.022 * Math.sin(u * Math.PI * 0.8), (v - 0.5) * 0.27 * -e], (u, v) => [u * 0.2, v * 0.27], () => dye("#d8c49c", 1.2))
      tube(y.of("mktBone"), curve([[0.14, 0.8, 0.05], [0.2, 0.86, 0.12], [0.24, 0.96, 0.15]], 10), (t) => [0.003 + 0.016 * Math.sin(t * Math.PI), 0.002], WHITE, { sides: 5 })
      return
    }
    if (p.kind === "veiled") {
      // A picture on an easel, under a cloth till its number comes up. One gilt corner shows.
      const oak = y.of("aucOak")
      for (const [a, b] of [[[-0.42, 0, 0.14], [-0.2, 2.02, -0.06]], [[0.42, 0, 0.14], [0.2, 2.02, -0.06]], [[0, 0, -0.46], [0, 1.92, -0.1]]] as [P3, P3][]) squared(oak, a, b, 0.055, 0.045, Z, r, () => [0.9, 0.7, 0.5], { chamfer: 0.008, seg: 0.6 })
      squared(oak, [-0.56, 0.72, 0.13], [0.56, 0.72, 0.13], 0.09, 0.06, UP, r, () => [0.9, 0.7, 0.5], { chamfer: 0.01, seg: 0.5 })
      const at = (x: number, v: number, q = 0): P3 => [x, 0.77 + v, 0.125 - v * 0.105 + q]
      for (const [a, b] of [[[-0.54, 0], [0.54, 0]], [[-0.54, 1.16], [0.54, 1.16]], [[-0.54, 0], [-0.54, 1.16]], [[0.54, 0], [0.54, 1.16]]] as [P2, P2][]) squared(y.of("aucGilt"), at(...a), at(...b), 0.1, 0.055, Z, r, () => grey(0.9), { chamfer: 0.018, seg: 0.12 })
      y.of("mktVoid").quad(at(-0.5, 0, 0.0), at(0.5, 0, 0.0), at(0.5, 1.16, 0.0), at(-0.5, 1.16, 0.0), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
      y.of("mktVelvet").sheet(34, 26, (u, v) => { const x = lerp(-0.62, 0.62, u); const drop = lerp(1.24, 0.06 + 0.62 * step(0.62, 1, u) * u, v); const over = v < 0.06 ? -0.05 * (1 - v / 0.06) : 0; return [x * (1 + 0.05 * v), 0.77 + drop, 0.17 - drop * 0.1 + over + 0.028 * Math.sin(u * 27 + v * 2.4) * (0.25 + v) + 0.02 * lumps(u * 5, v * 4)] }, (u, v) => [u * 1.2, v * 1.2], (u, v) => mul(dye("#33444e", 1.2), 0.5 + 0.55 * Math.sin(u * 27 + v * 2.4 + 0.8) ** 2))
      return
    }
    // The stump: an odd drum, no two of them from the same column.
    const lobes = p.kind === "coffer" ? 12 : p.kind === "crown" ? 16 : 0
    const cutTo = (profile: P2[], k: number, fluted = false) => turned(s, [0, 0, 0], profile, (f, a) => mul(pale(f, a), k * (fluted ? 0.6 + 0.5 * Math.abs(Math.sin(a * Math.PI * lobes)) : 1)), { sides: fluted ? lobes * 4 : 52, lobes: fluted ? lobes : 0, depth: fluted ? 0.035 : 0 })
    cutTo([[0.33, 0], [0.336, 0.004], [0.336, 0.074], [0.328, 0.08], [0.29, 0.08]], 0.85)
    cutTo([[0.29, 0.08], [0.308, 0.086], [0.318, 0.102], [0.316, 0.12], [0.3, 0.134], [0.28, 0.138]], 1)
    cutTo([[0.28, 0.138], [0.262, 0.143], [0.256, 0.16], [0.264, 0.178], [0.272, 0.18], [0.272, 0.196], [0.25, 0.198]], 0.7)
    cutTo([[0.25, 0.198], [0.238, 0.225], [0.233, 0.5], [0.228, 0.79], [0.236, 0.815]], 1, lobes > 0)
    cutTo([[0.236, 0.815], [0.254, 0.82], [0.258, 0.832], [0.252, 0.844], [0.238, 0.848]], 1.1)
    cutTo([[0.238, 0.848], [0.244, 0.87], [0.262, 0.892], [0.292, 0.908], [0.3, 0.914], [0.3, 0.926]], 0.75)
    cutTo([[0.3, 0.926], [0.326, 0.928], [0.328, 0.934], [0.328, 0.99], [0.32, 1], [0, 1]], 1.1)
    if (p.kind === "crown") {
      y.of("mktVelvet").sheet(30, 9, (u, v) => { const a = -u * TAU; const m = (Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4) ** (-1 / 4); const k = v < 0.35 ? 0.9 + 0.1 * (v / 0.35) : Math.cos(((v - 0.35) / 0.65) * Math.PI * 0.5) ** 0.4; return [Math.cos(a) * m * 0.22 * k, 1 + (v < 0.35 ? (0.06 * v) / 0.35 : 0.06 + 0.055 * Math.sin(((v - 0.35) / 0.65) * Math.PI * 0.5)), Math.sin(a) * m * 0.22 * k] }, (u, v) => [u, v * 0.3], (_, v) => mul(dye("#5e1016", 1.3), 0.45 + 0.7 * v))
      for (const [x, d] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tassel(y, [x * 0.185, 1.05, d * 0.185], 0.12, dye("#c79a4a"))
      const o: P3 = [0, 1.1, 0]
      turned(y.of("mktGold"), o, [[0.092, 0], [0.098, 0.004], [0.098, 0.034], [0.092, 0.038]], WHITE, { sides: 40 })
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const at = (q: number, v: number, w = 0): P3 => add([Math.cos(a) * q - Math.sin(a) * w, v, Math.sin(a) * q + Math.cos(a) * w], o); const big = i % 3 === 0; const g = y.of("mktGold"); tube(g, curve([at(0.095, 0.03), at(0.1, 0.07), at(0.107, big ? 0.14 : 0.1)], 8), (t) => [0.026 * (1 - t) ** 0.7 + 0.004, 0.0035], WHITE, { sides: 6, across: [-Math.sin(a), 0, Math.cos(a)] }); turned(g, at(0.107, big ? 0.138 : 0.098), ball(0.0075, 0.0075, 4), WHITE, { sides: 8 }); gem(y, at(0.099, 0.012), 0.0105, r) }
      return
    }
    if (p.kind === "urn") {
      const o: P3 = [0, 1, 0]
      const tone = (f: number, a: number): P3 => mul([1, 0.95, 0.86], (0.7 + 0.5 * lumps(a * 6 + f * 3, f * 6)) * (0.8 + 0.3 * f))
      turned(y.of("mktBone"), o, [[0, 0.003], [0.09, 0], [0.094, 0.014], [0.07, 0.024], [0.03, 0.05], [0.034, 0.066], [0.1, 0.12], [0.148, 0.21], [0.155, 0.29], [0.12, 0.36], [0.064, 0.4], [0.054, 0.45], [0.09, 0.49], [0.086, 0.498], [0.05, 0.47], [0, 0.46]], tone, { sides: 40, lobes: 20, depth: 0.025 })
      for (const e of [-1, 1]) tube(y.of("mktGold"), curve([[e * 0.06, 1.43, 0], [e * 0.17, 1.46, 0], [e * 0.2, 1.36, 0], [e * 0.15, 1.29, 0]], 18), 0.0085, WHITE, { sides: 7 })
      for (const [v, q] of [[1.19, 0.137], [1.33, 0.149]]) turned(y.of("mktGold"), [0, v, 0], [[q, -0.004], [q + 0.007, 0], [q, 0.004]], WHITE, { sides: 40 })
      return
    }
    if (p.kind === "coffer") {
      const oak = y.of("aucOak")
      const [w, h, d, o] = [0.25, 0.18, 0.17, 1.002]
      for (const [a, b, n, t] of [[[-w, o + h / 2, d], [w, o + h / 2, d], Z, h], [[w, o + h / 2, -d], [-w, o + h / 2, -d], [0, 0, -1], h], [[w, o + h / 2, d], [w, o + h / 2, -d], X, h], [[-w, o + h / 2, -d], [-w, o + h / 2, d], [-1, 0, 0], h]] as [P3, P3, P3, number][]) squared(oak, a, b, t, 0.022, n, r, () => mul([0.9, 0.62, 0.42], r(0.85, 1.1)), { chamfer: 0.005, seg: 0.25 })
      oak.sheet(12, 12, (u, v) => { const a = v * Math.PI; return [(u - 0.5) * 2 * (w + 0.01), o + h + 0.18 + 0.17 * Math.cos(a) * 0.98, -d - 0.02 - 0.09 * Math.sin(a)] }, (u, v) => [u * 0.5, v * 0.4], (u, v) => mul([0.9, 0.62, 0.42], 0.6 + 0.6 * lumps(u * 8, v * 6)))
      for (const x of [-0.17, 0, 0.17]) { bar(y.of("aucGilt"), [x, o, d + 0.013], [x, o + h, d + 0.013], 0.03, 0.006, Z, r); for (const v of [0.03, 0.09, 0.15]) rivet(y.of("aucGilt"), [x, o + v, d + 0.017], Z, 0.006, WHITE) }
      hoard(y, [0, o + h - 0.05, 0], w * 0.92, d * 0.9, 0.09, 130, r)
      for (let i = 0; i < 22; i++) gem(y, [r(-0.18, 0.18), o + h + 0.02 + r(0, 0.02), r(-0.1, 0.12)], r(0.009, 0.018), r)
      strand(y, [-0.1, o + h + 0.01, d], [0.08, o + h + 0.02, d + 0.02], 0.12, 0.0075, ["#e8dcc0"], r, "mktPearl")
      bowl(y, "mktGold", [0.12, o + h, 0.02], 0.055, 0.05, WHITE)
      return
    }
    // An armillary: rings within rings about a small blue world.
    const g = y.of("mktGold")
    turned(g, [0, 1, 0], [[0, 0.003], [0.1, 0], [0.104, 0.01], [0.05, 0.03], [0.018, 0.07], [0.026, 0.1], [0.014, 0.13], [0.012, 0.17]], WHITE, { sides: 26 })
    const o: P3 = [0, 1.36, 0]
    for (const [k, [n, q, w]] of ([[[0, 0.9, 0.42], 0.2, 0.01], [[1, 0, 0.1], 0.19, 0.007], [[0.3, 0.2, 1], 0.18, 0.007], [[0.6, 0.75, -0.3], 0.155, 0.012]] as [P3, number, number][]).entries()) { const m = unit(n); const x = unit(cross(m, Math.abs(m[1]) > 0.9 ? X : UP)); const z2 = cross(m, x); tube(g, Array.from({ length: 45 }, (_, i): P3 => { const a = (i / 44) * TAU; return add(add(o, x, Math.cos(a) * q), z2, Math.sin(a) * q) }), [w, 0.0035], grey(1 - k * 0.08), { sides: 6, across: m, caps: false }) }
    tube(g, [add(o, unit([0.2, 1, 0.1]), -0.23), add(o, unit([0.2, 1, 0.1]), 0.23)], 0.004, WHITE, { sides: 6 })
    turned(y.of("mktGem"), add(o, UP, -0.045), ball(0.045, 0.045, 10), (f, a) => mul(dye("#2a5a8a", 1.4), 0.6 + 0.8 * lumps(f * 5, a * 6)), { sides: 20 })
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; tube(g, curve([[0, 1.17, 0], [Math.cos(a) * 0.08, 1.15, Math.sin(a) * 0.08], [Math.cos(a) * 0.15, 1.2, Math.sin(a) * 0.15]], 8), 0.005, WHITE, { sides: 5 }) }
  })
})

// A long old carpet up the middle, trodden grey down its length and frayed at both ends.
const aucRug = defineBuilder(z.object({ width: size(4).default(1.3), length: size(20).default(9.6) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const [w, L] = [p.width, p.length]
  poured(seen(ctx), (y) => {
    const edge = (u: number, v: number) => (u - 0.5) * w * (1 - 0.03 * lumps(v * 9, u > 0.5 ? 4 : 1))
    // Its pile is worn to the thread along the middle, a little at a time.
    y.of("aucRug").sheet(12, 60, (u, v) => [edge(u, v), 0.036 + 0.007 * lumps(u * 3, v * L * 1.3, 2) + 0.012 * Math.max(0, lumps(u * 1.4, v * 5, 6) - 0.62) * 4, L / 2 - v * L], (u, v) => [u, (v * L) / (w * 1.333)], (u, v) => { const trod = Math.exp(-(((u - 0.5) / 0.24) ** 2)); return mul(lerp3([1, 0.86, 0.82], [0.6, 0.57, 0.52], trod * 0.75), 0.5 + 0.4 * lumps(u * 1.4, v * L * 0.4, 5) + 0.2 * lumps(u * 7, v * L * 3, 8)) })
    for (const e of [-1, 1]) for (let i = 0; i < 70; i++) { const x = ((i + 0.5) / 70 - 0.5) * w * 0.97; const z0 = e * (L / 2 - 0.01); y.of("mktThread").tri([x - 0.007, 0.04, z0], [x + 0.007, 0.04, z0], [x + r(-0.03, 0.03), 0.03, z0 + e * r(0.03, 0.1)], [0, 0], [0.02, 0], [0, 0.1], mul([0.42, 0.34, 0.22], r(0.6, 1.1))) }
  })
})

// Long banners of dead houses, hung over the gallery.
const aucBanner = defineBuilder(z.object({ w: size(4).default(1.2), h: size(9).default(3.3), tone: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#3c1218") }).strict(), (ctx, p) => {
  const r = ctx.rand
  const k = r(0, 40)
  const tone = dye(p.tone, 1.2)
  poured(seen(ctx), (y) => {
    tube(y.of("quayIron"), [[-p.w / 2 - 0.1, 0, 0.05], [p.w / 2 + 0.1, 0, 0.05]], 0.018, grey(0.8), { sides: 6 })
    y.of("mktVelvet").sheet(22, 26, (u, v) => { const tail = Math.abs(u - 0.5) * 0.9 + 0.25 * Math.max(0, lumps(u * 9 + k, 3) - 0.4); return [(u - 0.5) * p.w * (1 - 0.06 * Math.sin(v * 3)), -v * p.h * (1 - (0.45 - tail) * 0.14), 0.06 + 0.05 * Math.sin(u * 15 + v * 1.5 + k) * (0.3 + 0.7 * v)] }, (u, v) => [u * p.w, v * p.h], (u, v) => mul(tone, (0.5 + 0.5 * Math.sin(u * 15 + v * 1.5 + k + 0.8) ** 2) * lerp(1, 0.45, v) * (0.7 + 0.5 * lumps(u * 6, v * 9, k))))
    for (const e of [-1, 1]) y.of("mktThread").sheet(1, 20, (u, v) => [e * p.w * (0.4 + 0.035 * u * e) , -v * p.h * 0.93, 0.072 + 0.05 * Math.sin((0.5 + e * 0.42) * 15 + v * 1.5 + k) * (0.3 + 0.7 * v)], (u, v) => [u * 0.05, v * 3], () => dye("#8a6a30", 0.8))
  })
})
void sub

// ── The floor ────────────────────────────────────────────────────────────────
// Flat flags laid tight in courses across the hall, worn level, with sale sheets trodden into them.
const aucFlags = defineBuilder(z.object({}).strict(), (ctx) => {
  const r = ctx.rand
  const y = new Round(ctx, (u, v, q) => ({ p: [u, 0.012 + q, -v], x: X, y: [0, 0, -1], z: UP }))
  const round = (e: number) => (v: number): P2 | null => { const z1 = -v - 0.3; const half = z1 > 0 ? Math.sqrt(Math.max(0, 10.25 ** 2 - z1 * z1)) : 10.25; return e < 0 ? [-10.4, -half] : [half, 10.4] }
  courses(y, "aucFloor", FLAT, -10.4, 10.4, -10.3, 7, r, { high: [0.34, 0.58], long: [0.42, 1.05], gaps: [round(-1), round(1)], mortar: 0.2, tone: (c: P3) => (): P3 => mul(lerp3(c, [0.4, 0.4, 0.4], 0.4), 1.5) })
  y.pour()
  poured(seen(ctx), (y2) => {
    for (let i = 0; i < 34; i++) {
      const [x, d, a, w] = [r(-7, 7), r(-1, 8), r(0, TAU), r(0.05, 0.09)]
      if (Math.hypot(x, d) > 9 || Math.abs(x) < 1) continue
      const p = (k: number, t: number): P3 => [x + Math.cos(a) * k * w - Math.sin(a) * t * w * 1.4, 0.032 + 0.02 * Math.max(0, k * t), d + Math.sin(a) * k * w + Math.cos(a) * t * w * 1.4]
      y2.of("laneLeaf").quad(p(-1, 1), p(1, 1), p(1, -1), p(-1, -1), [0, 0], [1, 0], [1, 1], [0, 1], mul([1, 0.95, 0.85], r(0.4, 0.9)))
    }
  })
})
// Smoke from all those candles, gathered under the eye and lying along one side of the hall: soft cards, lit from above.
const aucAir = defineBuilder(z.object({}).strict(), (ctx) => {
  const r = ctx.rand
  sheen ??= new THREE.PlaneGeometry(1, 1)
  const puff = (x: number, v: number, d: number, yaw: number, w: number, h: number) => ctx.b.add(sheen!, ctx.mat("aucWisp"), M4(x, v, d, yaw, w, h, 1), { uv: "keep", skipSight: true })
  for (let i = 0; i < 26; i++) { const t = i / 25; for (const yaw of [Math.PI, 0]) puff(0.7 + Math.sin(t * 5.4) * lerp(0.5, 1.6, t) + r(-0.5, 0.5), 5.2 + t * 5.6, 3.2 + r(-1.2, 1.5), yaw, lerp(1.6, 4.2, t) * r(0.7, 1.3), lerp(1.1, 2.1, t) * r(0.7, 1.4)) }
  for (let i = 0; i < 12; i++) { const t = i / 11; for (const yaw of [Math.PI, 0, Math.PI / 2, -Math.PI / 2]) ctx.b.add(sheen!, ctx.mat("aucShaft"), M4(lerp(0.05, 0.02, t) + r(-0.12, 0.12), lerp(12.2, 3.6, t), lerp(1, -1.7, t), yaw, lerp(2, 4.4, t), 4.6, 1), { uv: "keep", skipSight: true }) }
  for (let i = 0; i < 12; i++) puff(r(-6.8, -2.6), r(1.8, 3.3), r(4.8, 7.2), Math.PI, r(1.4, 3.2), r(0.6, 1.3))
  for (let i = 0; i < 7; i++) puff(r(3, 7), r(5.2, 6.8), r(5.5, 7.6), Math.PI, r(1.6, 3), r(0.5, 1))
})
export const AUCTION = { aucAir, aucFlags, aucWall, aucGallery, aucArch, aucStage, aucDome, aucRing, aucStand, aucChair, aucLectern, aucLot, aucRug, aucBanner }
