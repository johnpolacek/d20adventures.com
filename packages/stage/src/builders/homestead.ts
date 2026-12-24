import { z } from "zod"
import type { Rand } from "../kit/rng"
import { add, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP } from "./fair"
import { defineBuilder } from "./types"
import { held, hold } from "./wild"
import { board, cross, curve, flame, len, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// Thalbern's Forest Home as Opus 5.6 builds it: a cottage of gathered fieldstone under weathered boards, with a steep roof
// of split shakes gone to moss, and what he has packed standing by the steps. Everything is laid piece by piece. Dressed by
// asset-library/alternatives/homestead.ts. What it stands in for is kept by `woodHeld`, so walls block as they did.

const TAU = Math.PI * 2
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
type Put = (x: number, h: number, out: number) => P3

// One of the set's own parts, kept for what it blocks and marks and not for its looks.
export const woodHeld = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => hold(ctx, p.as))

// A cut or gathered stone over any face: its middle swells, its arrises are rubbed round and its edges turn in. `on` maps
// across and up, each 0 to 1, and how far it stands out.
function dressed(s: Soup, on: (u: number, v: number, out: number) => P3, size: P2, proud: number, tone: P3, r: Rand, { nu = 9, nv = 7, rough = 1, moss = 0 } = {}) {
  const [k, ou, ov] = [r(0, 60), r(0, 4), r(0, 4)]
  const own = r(0.78, 1.16)
  const cast: P3 = r() < 0.5 ? [1.05, 0.98, 0.88] : [0.93, 0.95, 0.94]
  // Cells crowd to the edges, where it turns.
  const ease = (f: number) => (f < 0.5 ? 0.5 * (2 * f) ** 1.7 : 1 - 0.5 * (2 - 2 * f) ** 1.7)
  const near = (u: number, v: number) => Math.min(u * size[0], (1 - u) * size[0], v * size[1], (1 - v) * size[1])
  s.sheet(nu, nv, (a, b) => {
    const [u, v] = [ease(a), ease(b)]
    const e = clamp(near(u, v) / 0.035)
    const chip = (lumps(u * size[0] * 9 + k, v * size[1] * 9, 3) - 0.5) * 0.022 * rough + (lumps(u * size[0] * 26 + k, v * size[1] * 26, 5) - 0.5) * 0.008 * rough
    return on(clamp(u + (lumps(v * 5 + k, 1) - 0.5) * 0.03 * (u < 0.1 || u > 0.9 ? 1 : 0)), v, proud * (1 - (1 - e) ** 2.2) + chip * e - (e < 0.02 ? 0.03 : 0))
  }, (u, v) => [ou + u * size[0], ov + v * size[1]], (a, b) => {
    const [u, v] = [ease(a), ease(b)]
    const g = own * (0.74 + 0.5 * lumps(u * size[0] * 7 + k, v * size[1] * 7, 4)) * lerp(0.45, 1, step(0, 0.03, near(u, v)))
    const m = moss * step(0.46, 0.66, lumps(u * size[0] * 5 + k, v * size[1] * 5 + 9, 8))
    return [tone[0] * g * cast[0] * lerp(1, 0.52, m), tone[1] * g * cast[1] * lerp(1, 0.7, m), tone[2] * g * cast[2] * lerp(1, 0.24, m)]
  })
}

// Gathered stone laid dry over a face, `x0`–`x1` by `h0`–`h1`: big ones first, each broken square against its neighbours,
// faced by whatever way it split. `gap` keeps a stone out of a door or a window, and `fine` cuts them with more faces.
function rubble(s: Soup, put: Put, [x0, x1, h0, h1]: [number, number, number, number], size: number, tone: (x: number, h: number) => P3, r: Rand, { proud = 0.1, gap = () => false, fine = 1 }: { proud?: number; gap?: (x: number, h: number, R: number) => boolean; fine?: number } = {}) {
  const set: [number, number, number][] = []
  const WIDE = 0.62
  const span = (x1 - x0) * (h1 - h0)
  for (const [k, tries] of [[1, 26], [0.74, 60], [0.5, 130], [0.32, 260], [0.2, 340]] as const)
    for (let i = 0; i < tries * span; i++) {
      const R = size * k * r(0.86, 1.14)
      const [x, h] = [r(x0, x1), r(h0, h1)]
      if (!gap(x, h, R) && set.every(([a, b, q]) => Math.hypot((a - x) * WIDE, b - h) > (q + R) * 0.84)) set.push([x, h, R])
    }
  for (const [cx, cy, R] of set) {
    const sides: P3[] = [[1, 0, x1 - cx + 0.012], [-1, 0, cx - x0 + 0.012], [0, 1, h1 - cy + 0.01], [0, -1, cy - h0 + 0.01]]
    for (const [a, b, q] of set) {
      const D = Math.hypot(a - cx, b - cy)
      if (D > 1e-6 && D < size * 3.4) sides.push([(a - cx) / D, (b - cy) / D, D * ((R + (D * WIDE - q - R) * 0.3) / Math.max(1e-3, R + q + (D * WIDE - q - R) * 0.6)) - 0.004])
    }
    const [k, ou, ov, spin, kind] = [r(0, 60), r(0, 3), r(0, 3), r(0, TAU), r()]
    const own = r(0.7, 1.22)
    const cast: P3 = kind < 0.4 ? [1.05, 0.98, 0.88] : kind < 0.72 ? [0.9, 0.93, 0.94] : kind < 0.86 ? [0.7, 0.7, 0.7] : [1.12, 0.96, 0.78]
    const reach = (a: number) => {
      const [c, t] = [Math.cos(a), Math.sin(a)]
      let sum = 0
      for (const [nx, ny, d] of sides) sum += (Math.max(0, c * nx + t * ny) / Math.max(0.02, d)) ** 14
      return Math.min(R * 2.1, sum ** (-1 / 14)) * (0.94 + 0.12 * lumps(c * 2.2 + k, t * 2.2))
    }
    const deep = proud * r(0.62, 1.25) * Math.min(1, 0.5 + (R / size) * 0.55)
    // Two or three faces it split along, each tilted its own way.
    const faces = Array.from({ length: 3 }, () => { const [a, t] = [r(0, TAU), r(0.15, 0.75)]; return [Math.cos(a) * t, Math.sin(a) * t, r(0.72, 1.05)] as P3 })
    s.sheet(Math.round(18 * fine), Math.round(7 * fine), (u, v) => {
      const a = u * TAU
      const [c, t] = [Math.cos(a), Math.sin(a)]
      const f = 1 - v ** 1.15
      const at = reach(a) * f
      let up = Math.max(0, 1 - f ** 7) ** 0.7
      for (const [nx, ny, d] of faces) up = Math.min(up, d - (c * nx + t * ny) * f * 0.8)
      // Chipped, not worn: ridges as well as swells.
      const knock = (lumps(c * f * 2.6 + k, t * f * 2.6, 3) - 0.5) * 0.56 + (lumps(c * f * 7 + k, t * f * 7, 5) - 0.5) * 0.3 - Math.abs(lumps(c * f * 4.2 + k, t * f * 4.2, 9) - 0.5) * 0.7 + 0.12
      return put(cx + c * at, cy + t * at, Math.max(-0.01, up) * deep * (0.95 + knock) - f ** 14 * 0.03)
    }, (u, v) => { const [a, f] = [u * TAU + spin, (1 - v) * R * 1.12]; return [ou + Math.cos(a) * f, ov + Math.sin(a) * f] }, (u, v) => {
      const [a, f] = [u * TAU, 1 - v ** 1.15]
      const [x, h] = [cx + Math.cos(a) * f * R, cy + Math.sin(a) * f * R]
      const g = own * (0.7 + 0.6 * lumps(x * 9 + k, h * 9, 4)) * (1 - 0.66 * step(0.8, 1, f)) * (1 - 0.22 * step(0.2, 0.9, -Math.sin(a) * f))
      // Moss fills the joints and creeps in over the edges.
      const m = clamp(step(0.5, 0.9, f) * step(0.36, 0.54, lumps(x * 1.5 + 7, h * 1.9, 21)) * (0.5 + lumps(x * 14, h * 14, 6)))
      return tone(x, h).map((e, i) => lerp(e * cast[i] * g, [0.5, 0.58, 0.16][i] * (0.55 + 0.6 * lumps(x * 30, h * 30, 2)), m)) as P3
    })
  }
}

// Rough squared stone laid in courses that never quite run level: blocks split from the quarry and barely dressed, their
// faces chipped, with moss in the joints. `x0`–`x1` by `h0`–`h1` of a face.
export function coursed(s: Soup, put: Put, [x0, x1, h0, h1]: [number, number, number, number], tone: (x: number, h: number) => P3, r: Rand, { proud = 0.1, high = [0.17, 0.42] as P2, fine = 1, moss = 1 } = {}) {
  const seed = r(0, 90)
  const levels = [h0]
  while (levels[levels.length - 1] < h1 - high[0] * 1.2) levels.push(levels[levels.length - 1] + r(high[0], high[1]))
  const fit = (h1 - h0) / (levels[levels.length - 1] - h0)
  const bed = (i: number, x: number) => (i === 0 ? h0 : i === levels.length - 1 ? h1 : h0 + (levels[i] - h0) * fit + (lumps(x * 1.5 + seed, i * 3.7) - 0.5) * 0.2)
  const block = (xa: number, xb: number, lo: (x: number) => number, hi: (x: number) => number) => {
    const [w, tall] = [xb - xa, hi((xa + xb) / 2) - lo((xa + xb) / 2)]
    const [k, ou, ov, turn] = [r(0, 60), r(0, 4), r(0, 4), r() < 0.5]
    const own = r(0.66, 1.16)
    const kind = r()
    const cast: P3 = kind < 0.42 ? [1.04, 0.98, 0.9] : kind < 0.74 ? [0.92, 0.94, 0.94] : kind < 0.88 ? [0.72, 0.72, 0.7] : [1.1, 0.95, 0.8]
    const deep = proud * r(0.6, 1.2)
    // How far each corner is knocked off, and the ways its face split.
    const knocked = [0, 1, 2, 3].map(() => r(0.015, 0.075) * Math.min(1.2, tall / 0.2))
    const planes = Array.from({ length: 3 }, (): P3 => [r(-0.9, 0.9), r(-0.9, 0.9), r(0.75, 1.15)])
    const ease = (f: number) => (f < 0.5 ? 0.5 * (2 * f) ** 1.6 : 1 - 0.5 * (2 - 2 * f) ** 1.6)
    const spot = (a: number, b: number): P2 => {
      const [u, v] = [ease(a), ease(b)]
      const corner = knocked[(u > 0.5 ? 1 : 0) + (v > 0.5 ? 2 : 0)]
      const [eu, ev] = [Math.abs(2 * u - 1), Math.abs(2 * v - 1)]
      const rag = (n: number) => (lumps(n * 7 + k, a > 0.5 ? 3 : 9, b > 0.5 ? 2 : 6) - 0.5) * 0.035
      const x = lerp(xa, xb, u) - Math.sign(2 * u - 1) * (corner * eu ** 5 * ev ** 5 + rag(v * tall) * eu ** 6)
      const [l, t] = [lo(x), hi(x)]
      return [x, lerp(l, t, v) - Math.sign(2 * v - 1) * (corner * 0.8 * eu ** 5 * ev ** 5 + rag(u * w) * ev ** 6)]
    }
    const near = (a: number, b: number) => { const [u, v] = [ease(a), ease(b)]; return Math.min(u * w, (1 - u) * w, v * tall, (1 - v) * tall) }
    s.sheet(Math.max(5, Math.round((6 + w * 26) * fine)), Math.max(5, Math.round((5 + tall * 24) * fine)), (a, b) => {
      const [x, h] = spot(a, b)
      const e = clamp(near(a, b) / 0.045)
      let up = 1
      for (const [p, q, d] of planes) up = Math.min(up, d + p * (ease(a) - 0.5) + q * (ease(b) - 0.5))
      const chip = (lumps(x * 5 + k, h * 5, 3) - 0.5) * 0.9 - Math.abs(lumps(x * 10 + k, h * 10, 5) - 0.5) * 1.5 + 0.2 + (lumps(x * 24 + k, h * 24, 7) - 0.5) * 0.4
      return put(x, h, deep * (1 - (1 - e) ** 2) * Math.max(0.2, up + chip) - (e < 0.02 ? 0.03 : 0))
    }, (a, b) => { const [x, h] = spot(a, b); return turn ? [ou + x, ov + h] : [ou + h, ov + x] }, (a, b) => {
      const [x, h] = spot(a, b)
      const e = near(a, b)
      const g = own * (0.72 + 0.56 * lumps(x * 9 + k, h * 9, 4)) * lerp(0.34, 1, step(0, 0.035, e))
      const m = clamp((1 - step(0.016, 0.095, e)) * step(0.3, 0.5, lumps(x * 1.5 + 7, h * 1.9, 21)) * (0.6 + lumps(x * 14, h * 14, 6)) + 0.9 * step(0.62, 0.76, lumps(x * 2.4 + 30, h * 3.4, 11))) * moss
      return tone(x, h).map((q, i) => lerp(q * cast[i] * g, [0.46, 0.5, 0.15][i] * (0.55 + 0.7 * lumps(x * 30, h * 30, 2)), m)) as P3
    })
  }
  for (let i = 0; i + 1 < levels.length; i++) {
    const tall = (levels[i + 1] - levels[i]) * fit
    let x = x0
    while (x < x1 - 0.02) {
      let w = Math.max(0.16, tall * r(0.75, 1.9))
      if (x1 - x - w < tall * 0.7) w = x1 - x
      const twice = tall > 0.24 && r() < 0.3
      if (twice) w = Math.min(w, tall * 1.15)
      const [a, b] = [x + 0.005, x + w - 0.005]
      const [lo, hi] = [(q: number) => bed(i, q) + (i ? 0.005 : 0), (q: number) => bed(i + 1, q) - 0.005]
      // Now and then two thin stones make up the course.
      if (twice) { const m = r(0.4, 0.6); const mid = (q: number) => lerp(lo(q), hi(q), m); block(a, b, lo, (q) => mid(q) - 0.004); block(a, b, (q) => mid(q) + 0.004, hi) }
      else block(a, b, lo, hi)
      x += w
    }
  }
}

// ── The cottage ──────────────────────────────────────────────────────────────
const [WX, WZ] = [3.8, 3.1]
const STONE = 2
const EAVE = 3.12
const RIDGE = 7.3
const REACH: P2 = [4.62, 3.98]
const BROW = 6.15
const WARM: P3 = [1.12, 1.02, 0.86]
const WINDOWS = [-2.3, 2.3]
const SILL = 1.36
const [HALF, RING] = [0.45, 0.67]
const SPRING = 1.95

export const woodCottage = defineBuilder(z.object({}).strict(), (ctx) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const stone = y.of("homeStone")
  const wood = y.of("homeBoards")
  const hewn = y.of("homeHewn")
  const dark = y.of("homeDark")
  const iron = y.of("homeIron")
  const front: Put = (x, h, out) => [x, h, WZ + out]
  const back: Put = (x, h, out) => [-x, h, -WZ - out]
  const left: Put = (x, h, out) => [-WX - out, h, x]
  const right: Put = (x, h, out) => [WX + out, h, -x]
  const patch = (on: Put, x0: number, x1: number, h0: number, h1: number, s: Soup, out: number, tone: P3) => s.quad(on(x0, h0, out), on(x1, h0, out), on(x1, h1, out), on(x0, h1, out), [x0, h0], [x1, h0], [x1, h1], [x0, h1], tone)
  // Damp and moss climb from the ground, and moss lies along the top of the stone where the boards drip.
  const wall = (seed: number) => (x: number, h: number): P3 => {
    const m = clamp(step(0.44, 0.64, lumps(x * 1.3 + seed, h * 1.6, seed)) * (0.35 + 0.9 * step(1.35, 1.95, h) + 0.7 * (1 - step(0.1, 0.8, h))))
    const g = 1.02 * lerp(0.62, 1, step(-0.05, 0.45, h))
    return [WARM[0] * g * lerp(1, 0.62, m), WARM[1] * g * lerp(1, 0.8, m), WARM[2] * g * lerp(1, 0.32, m)]
  }
  const lime: P3 = [0.26, 0.27, 0.13]
  for (const [a, b] of [[-WX, -2.3 - HALF], [-2.3 + HALF, 2.3 - HALF], [2.3 + HALF, WX]]) patch(front, a, b, -0.3, STONE + 0.1, stone, -0.012, lime)
  for (const w of WINDOWS) patch(front, w - HALF, w + HALF, -0.3, SILL, stone, -0.012, lime)
  for (const on of [left, right]) patch(on, -WZ, WZ, -0.3, STONE + 0.1, stone, -0.012, lime)
  patch(back, -WX, WX, -0.3, STONE + 0.1, stone, -0.012, lime)
  // Full courses up to the sills, then what fits between the door, the windows and the corners.
  for (const s of [-1, 1]) for (const [a, b, h0, h1] of [[0.82, WX + 0.06, -0.12, SILL - 0.17], [0.82, 2.3 - RING + 0.02, SILL - 0.17, STONE + 0.04], [2.3 + RING - 0.02, WX + 0.06, SILL - 0.17, STONE + 0.04]] as const)
    coursed(stone, front, s > 0 ? [a, b, h0, h1] : [-b, -a, h0, h1], wall(s * 3), r, { proud: 0.125, fine: 1.15 })
  for (const [on, seed] of [[left, 11], [right, 23]] as const) coursed(stone, on, [-WZ - 0.06, WZ + 0.06, -0.12, STONE + 0.04], wall(seed), r, { proud: 0.12, fine: 0.8 })
  coursed(stone, back, [-WX, WX, -0.12, STONE + 0.04], wall(37), r, { proud: 0.12, fine: 0.5, high: [0.24, 0.4] })

  // Boards above: long, weathered, lapped a little, each with its own tone. They stop at the windows' arches.
  const plank = (h: number, k: number) => (q: P3): P3 => { const g = k * (0.62 + 0.72 * lumps(q[0] * 1.1 + q[2] * 1.1, q[1] * 5, k * 9)) * lerp(0.72, 1, step(EAVE, EAVE - 0.5, h)); return [1.08 * g, 1.07 * g, 1.02 * g] }
  const HIGH = 0.192
  for (let i = 0; i < 6; i++) {
    const h = STONE + 0.05 + HIGH * (i + 0.5)
    const lay = (on: Put, a: number, b: number) => {
      if (b - a < 0.12) return
      const cut = b - a > 2.6 ? lerp(a, b, r(0.3, 0.7)) : null
      for (const [c, d] of cut === null ? [[a, b]] : [[a, cut - 0.003], [cut + 0.003, b]]) {
        const [A, B] = [on(c, h + r(-0.006, 0.006), 0.03), on(d, h + r(-0.006, 0.006), 0.03)]
        board(wood, A, B, HIGH - r(0.004, 0.012), 0.055 + r(0, 0.012), sub(on(0, h, 1), on(0, h, 0)), plank(h, r(0.72, 1.18)), r, { seg: 0.5, tilt: r(-0.03, 0.09), chamfer: 0.008 })
        // Two nails at either end, and a rust stain in the grain about them.
        if (on === front) for (const x of [c + 0.05, d - 0.05]) for (const v of [-0.045, 0.045]) turned(iron, on(x + r(-0.008, 0.008), h + v, 0.092), [[0.0085, 0], [0.007, 0.004], [0, 0.0055]], [0.9, 0.8, 0.7], { axis: sub(on(0, h, 1), on(0, h, 0)), sides: 6 })
      }
    }
    // Past the hole at its lower edge and still behind the arch at its upper.
    const chord = (R: number, q: number) => Math.sqrt(Math.max(0, R * R - (q - SPRING) ** 2))
    const inner = chord(HALF, h - HIGH / 2)
    const wide = inner > 0 ? Math.max(inner + 0.015, (inner + chord(RING, h + HIGH / 2)) / 2) : 0
    const ends = [-WX - 0.03, ...(wide > 0.1 ? [-2.3 - wide, -2.3 + wide] : []), -0.8, 0.8, ...(wide > 0.1 ? [2.3 - wide, 2.3 + wide] : []), WX + 0.03]
    for (let k = 0; k + 1 < ends.length; k += 2) lay(front, ends[k], ends[k + 1])
    lay(left, -WZ, WZ)
    lay(right, -WZ, WZ)
    lay(back, -WX, WX)
  }
  for (const on of [left, right, back]) patch(on, on === back ? -WX : -WZ, on === back ? WX : WZ, STONE, EAVE + 0.1, dark, 0, [1, 1, 1])
  // The boards run on up behind the eaves to the underside of the roof.
  for (const [on, half, high, slip] of [[front, WX, 0.72, 0.8], [back, WX, 0.72, 0.8], [left, WZ, 0.48, 0.42], [right, WZ, 0.48, 0.42]] as const) wood.quad(on(-half, EAVE, 0.01), on(half, EAVE, 0.01), on(half - slip, EAVE + high, 0.01), on(-half + slip, EAVE + high, 0.01), [0.1, 0], [0.9, 0], [0.9, 0.7], [0.1, 0.7], [0.2, 0.15, 0.11])
  for (const [a, b] of [[-WX, -2.3 - HALF], [-2.3 + HALF, -0.7], [0.7, 2.3 - HALF], [2.3 + HALF, WX]]) patch(front, a, b, STONE, EAVE + 0.1, dark, 0, [1, 1, 1])
  patch(front, -WX, WX, SPRING + HALF, EAVE + 0.1, dark, -0.002, [1, 1, 1])
  // The sill beam on the stone, the plate under the roof and the corner posts.
  const beam = (a: P3, b: P3, w: number, t: number, face: P3, k = 1) => board(hewn, a, b, w, t, face, (q) => mul([1.2, 1.1, 0.94], k * (0.76 + 0.44 * lumps(q[0] * 2, q[1] * 2, q[2] * 2))), r, { metric: true, chamfer: 0.014, seg: 0.6 })
  beam(front(-WX - 0.12, EAVE - 0.03, 0.06), front(WX + 0.12, EAVE - 0.03, 0.06), 0.17, 0.17, [0, 0, 1], 0.8)
  for (const s of [-1, 1]) beam([s * (WX + 0.06), EAVE - 0.03, -WZ], [s * (WX + 0.06), EAVE - 0.03, WZ], 0.17, 0.17, [s, 0, 0], 0.8)

  // ── Door ──
  for (const s of [-1, 1]) beam([s * 0.72, 0.36, WZ + 0.06], [s * 0.72, 2.98, WZ + 0.06], 0.2, 0.2, [0, 0, 1], 1.05)
  beam([-0.62, 2.83, WZ + 0.05], [0.62, 2.83, WZ + 0.05], 0.28, 0.17, [0, 0, 1], 0.95)
  patch(front, -0.66, 0.66, 0.4, 2.8, dark, -0.06, [1, 1, 1])
  for (let i = 0, x = -0.615; i < 5; i++) {
    const w = 1.23 / 5
    const k = r(0.82, 1.1)
    board(wood, [x + w / 2, 0.61, WZ - 0.005], [x + w / 2, 2.7, WZ - 0.005], w - 0.008, 0.05, [0, 0, 1], (q) => mul([1.02, 0.99, 0.92], k * (0.72 + 0.5 * lumps(q[0] * 5, q[1] * 1.4, k * 7)) * lerp(0.7, 1, step(0.6, 1, q[1]))), r, { seg: 0.35, chamfer: 0.007 })
    x += w
  }
  // Two ledges across, strap hinges with their rivets, and a ring to pull it by.
  for (const h of [0.98, 2.05]) {
    const strap = curve([[-0.6, h, WZ + 0.028], [-0.2, h, WZ + 0.03], [0.28, h + 0.004, WZ + 0.028]], 6)
    tube(iron, strap, (f) => [0.024 * (1 - f * 0.55), 0.006], [1, 1, 1], { sides: 6, across: UP })
    turned(iron, [0.29, h, WZ + 0.024], [[0, 0], [0.03, 0.002], [0.026, 0.008], [0, 0.011]], [1, 1, 1], { axis: [0, 0, 1], sides: 8 })
    for (const x of [-0.5, -0.26, 0, 0.18]) turned(iron, [x, h, WZ + 0.032], [[0.011, 0], [0.009, 0.006], [0, 0.009]], [1.2, 1.2, 1.2], { axis: [0, 0, 1], sides: 7 })
  }
  turned(iron, [0.44, 1.62, WZ + 0.02], [[0.042, 0], [0.04, 0.006], [0.012, 0.01], [0.012, 0.02], [0, 0.022]], [1, 1, 1], { axis: [0, 0, 1], sides: 12 })
  tube(iron, Array.from({ length: 17 }, (_, i): P3 => { const a = (i / 16) * TAU; return [0.44 + Math.sin(a) * 0.046, 1.575 + Math.cos(a) * 0.046, WZ + 0.045 + Math.cos(a) * 0.004] }), 0.0062, [1, 1, 1], { sides: 6, caps: false })

  // ── Windows ──
  const pale: P3 = [1.3, 1.2, 1.02]
  for (const w of WINDOWS) {
    // The hole: deep stone cheeks, an oak shutter pulled to at the back and the dark behind it.
    const deep = -0.34
    const edge: P2[] = [[-HALF, SILL], [-HALF, SPRING], ...Array.from({ length: 11 }, (_, i): P2 => { const a = Math.PI * (1 - (i + 1) / 12); return [Math.cos(a) * HALF, SPRING + Math.sin(a) * HALF] }), [HALF, SPRING], [HALF, SILL]]
    for (let i = 0; i + 1 < edge.length; i++) {
      const [a, b] = [edge[i], edge[i + 1]]
      stone.quad(front(w + a[0], a[1], 0.05), front(w + a[0], a[1], deep), front(w + b[0], b[1], deep), front(w + b[0], b[1], 0.05), [0, i * 0.2], [0.4, i * 0.2], [0.4, i * 0.2 + 0.2], [0, i * 0.2 + 0.2], [0.7, 0.62, 0.5], [0.12, 0.1, 0.08], [0.12, 0.1, 0.08], [0.7, 0.62, 0.5])
    }
    stone.quad(front(w - HALF, SILL, 0.05), front(w + HALF, SILL, 0.05), front(w + HALF, SILL, deep), front(w - HALF, SILL, deep), [0, 0], [0.9, 0], [0.9, 0.4], [0, 0.4], [0.8, 0.72, 0.58], [0.8, 0.72, 0.58], [0.16, 0.14, 0.1], [0.16, 0.14, 0.1])
    patch(front, w - HALF - 0.05, w + HALF + 0.05, SILL - 0.1, SPRING + HALF + 0.05, dark, deep - 0.01, [1, 1, 1])
    for (let i = 0; i < 4; i++) { const x = w - HALF + (i + 0.5) * HALF * 0.5; board(wood, front(x, SILL - 0.02, deep + 0.02), front(x, SPRING + HALF, deep + 0.02), HALF * 0.5 - 0.008, 0.03, [0, 0, 1], [0.13, 0.1, 0.07], r, { seg: 0.5 }) }
    // Voussoirs round the arch, jambs below them and a thick sill.
    const parts = 7
    for (let i = 0; i < parts; i++) {
      const [a0, a1] = [Math.PI * (1 - i / parts), Math.PI * (1 - (i + 1) / parts)]
      const R = RING + r(-0.015, 0.03)
      dressed(stone, (u, v, out) => { const a = lerp(a0 - 0.012, a1 + 0.012, u); const q = lerp(HALF - 0.01, R, v); return front(w + Math.cos(a) * q, SPRING + Math.sin(a) * q, 0.05 + out) }, [0.25, 0.22], 0.09, pale, r, { moss: 0.35 })
    }
    for (const s of [-1, 1]) for (let k = 0, h = SILL + 0.005; k < 2; k++) {
      const high = k ? SPRING - h : r(0.26, 0.33)
      const [a, b] = [HALF - 0.01, RING + r(-0.03, 0.05)]
      const h0 = h
      dressed(stone, (u, v, out) => { const x = lerp(a, b, s > 0 ? u : 1 - u); return front(w + s * x, lerp(h0 + 0.004, h0 + high - 0.004, v), 0.05 + out) }, [0.24, high], 0.09, pale, r, { moss: 0.25 })
      h += high
    }
    // The sill wraps from its face over the top.
    const [sx, sh] = [0.76, 0.17]
    dressed(stone, (u, v, out) => { const x = w + lerp(-sx, sx, u); const f = v * (sh + 0.26); return f < sh ? front(x, SILL - sh + f + 0.012, 0.13 + out * 0.4) : front(x, SILL + 0.012 + out * 0.3, 0.16 - (f - sh)) }, [sx * 2, sh + 0.26], 0.05, pale, r, { nu: 18, nv: 12, moss: 0.7 })
    dressed(stone, (u, v, out) => front(w + lerp(-sx, sx, u), SILL - sh + 0.012 - out * 0.1, lerp(-0.02, 0.14, v)), [sx * 2, 0.16], 0.01, mul(pale, 0.5), r, { nu: 6, nv: 3 })
  }

  // ── Steps ── cut stones laid side by side, each wrapped from its riser over a worn nose to its tread.
  const flight = (xs: number[], h0: number, h1: number, z0: number, z1: number) => {
    for (let i = 0; i + 1 < xs.length; i++) {
      const [a, b] = [xs[i] + 0.006, xs[i + 1] - 0.006]
      const [rise, go, sag] = [h1 - h0, z1 - z0, r(-0.012, 0.012)]
      const push = r(-0.03, 0.03)
      dressed(stone, (u, v, out) => {
        const x = lerp(a, b, u)
        const f = v * (rise + go)
        const nose = 0.035
        const zed = z1 + push + (lumps(x * 3, h0 * 9, 2) - 0.5) * 0.05
        if (f < rise - nose) return [x, h0 + f, zed + out]
        if (f > rise + nose) return [x, h1 + sag + out * 0.35 - (lumps(x * 1.4, f * 3, 6) - 0.4) * 0.02, zed - (f - rise)]
        const c = ((f - rise + nose) / (nose * 2)) * Math.PI * 0.5
        return [x, h1 + sag - nose + Math.sin(c) * nose + out * 0.35 * Math.sin(c), zed - nose + Math.cos(c) * nose + out * Math.cos(c)]
      }, [b - a, rise + go], 0.03, mul(WARM, 1.05), r, { nu: 12, nv: 16, moss: 0.55 })
    }
    for (const s of [0, xs.length - 1]) { const [x, k] = [xs[s], s ? 1 : -1]; dressed(stone, (u, v, out) => [x + k * (out - 0.01), lerp(h0, h1 - 0.02, v), k > 0 ? lerp(z1 - 0.02, z0, u) : lerp(z0, z1 - 0.02, u)], [z1 - z0, h1 - h0], 0.03, WARM, r, { moss: 0.5 }) }
  }
  flight([-1.32, -0.5, 0.42, 1.3], -0.1, 0.22, 3.05, 4)
  flight([-1.06, 0.1, 1.05], 0.1, 0.42, 3, 3.5)
  flight([-0.7, 0.7], 0.3, 0.6, 2.95, 3.16)

  // ── Lantern ── an iron cage on a bracket, lit.
  {
    const [x, h, zed] = [1.08, 2.36, WZ + 0.3]
    tube(iron, curve([[x, h + 0.34, WZ + 0.04], [x, h + 0.36, WZ + 0.18], [x, h + 0.3, zed]], 8), 0.011, [1, 1, 1], { sides: 6 })
    tube(iron, curve([[x, h + 0.12, WZ + 0.05], [x, h + 0.18, WZ + 0.16], [x, h + 0.33, WZ + 0.19]], 6), 0.007, [1, 1, 1], { sides: 6 })
    board(iron, [x, h + 0.08, WZ + 0.05], [x, h + 0.42, WZ + 0.05], 0.05, 0.014, [0, 0, 1], [1, 1, 1], r, { metric: true })
    tube(iron, Array.from({ length: 11 }, (_, i): P3 => { const a = (i / 10) * TAU; return [x, h + 0.268 + Math.cos(a) * 0.026, zed + Math.sin(a) * 0.026] }), 0.004, [1, 1, 1], { sides: 5, caps: false })
    const at = (a: number, R: number, up: number): P3 => [x + Math.cos(a) * R, h + up, zed + Math.sin(a) * R]
    // A stepped cap of six leaves, a base, six bars, and seeded panes between them.
    turned(iron, [x, h + 0.14, zed], [[0.115, 0], [0.118, 0.008], [0.062, 0.062], [0.058, 0.066], [0.036, 0.086], [0.022, 0.09], [0.018, 0.11], [0, 0.112]], [1, 1, 1], { sides: 6 })
    turned(iron, [x, h - 0.155, zed], [[0, 0], [0.08, 0], [0.098, 0.012], [0.098, 0.022], [0.085, 0.03], [0, 0.03]], [1, 1, 1], { sides: 6 })
    for (let i = 0; i < 6; i++) {
      const [a, b] = [(i / 6) * TAU, ((i + 1) / 6) * TAU]
      tube(iron, [at(a, 0.084, -0.13), at(a, 0.096, 0.145)], 0.0055, [1, 1, 1], { sides: 5 })
      y.of("homeGlass").quad(at(b, 0.08, -0.13), at(a, 0.08, -0.13), at(a, 0.092, 0.14), at(b, 0.092, 0.14), [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1])
    }
    turned(y.of("homeWax"), [x, h - 0.13, zed], [[0.022, 0], [0.021, 0.085], [0.014, 0.09], [0, 0.088]], [1, 0.9, 0.7], { sides: 10 })
    flame(ctx, [x, h - 0.045, zed], 0.1, 0.85)
  }

  // ── Roof ──────────────────────────────────────────────────────────────────
  // Four slopes with a small gable at each end over a hip. Split shakes in courses, every one its own length, thickness and
  // lift, with moss thick where they lap.
  const shakes = y.of("homeShakes")
  const moss = y.of("homeMoss")
  const fur = y.of("homeFur")
  const under = y.of("homeBoards")
  const rise = (RIDGE - EAVE) / REACH[0]
  const cut = (BROW - EAVE) / rise // how far in from the eaves the hip stops
  const RUN = 0.72
  const set = REACH[1] - cut * RUN // where the small gable stands
  type Slope = { o: P3; u: P3; t: P3; n: P3; span: (t: number) => P2; long: number; hold?: (x: number, t: number) => boolean }
  const slope = (o: P3, u: P3, up: P3, span: Slope["span"], long: number, hold?: Slope["hold"]): Slope => ({ o, u, t: up, n: unit(cross(u, up)), span, long, hold })
  const sideUp = (s: number) => unit([-s, rise, 0] as P3)
  const sideLong = Math.hypot(REACH[0], RIDGE - EAVE)
  const sideCut = Math.hypot(cut, BROW - EAVE)
  const hipUp = (s: number) => unit([0, BROW - EAVE, -s * cut * RUN] as P3)
  const hipLong = Math.hypot(cut * RUN, BROW - EAVE)
  const LIP = 0.34
  const [aw] = [REACH[1]]
  const slopes: Slope[] = [
    ...[1, -1].map((s) => slope([s * REACH[0], EAVE, 0], [0, 0, -s], sideUp(s), (t): P2 => { const e = t < sideCut ? aw - (t / sideCut) * cut * RUN : set + LIP; return [-e, e] }, sideLong)),
    ...[1, -1].map((s) => slope([0, EAVE, s * aw], [s, 0, 0], hipUp(s), (t): P2 => { const e = REACH[0] - (t / hipLong) * cut; return [-e, e] }, hipLong)),
  ]
  const furry = (x: number, t: number, k: number) => step(0.45, 0.68, lumps(x * 0.75 + k, t * 0.9, k)) * 0.8 + step(0.52, 0.7, lumps(x * 2.6 + k, t * 3.2, k + 3)) * 0.5
  const cushion = (at: P3, n: P3, u: P3, t: P3, R: number, high: number, run = 1.35) => {
    const k = r(0, 40)
    const tone = mul([0.92, 1, 0.5], r(0.72, 1.25))
    moss.sheet(run > 2 ? 15 : 9, 3, (a, b) => { const q = a * TAU; const f = 1 - b; const g = R * (0.7 + 0.6 * lumps(Math.cos(q) * 1.4 + k, Math.sin(q) * 1.4)) * f; return add(add(add(at, u, Math.cos(q) * g * run), t, Math.sin(q) * g), n, high * (1 - f ** 2.4) - f * 0.012) }, (a, b) => [k + Math.cos(a * TAU) * (1 - b) * R, Math.sin(a * TAU) * (1 - b) * R], (_, b) => mul(tone, 0.55 + 0.5 * b))
    for (let i = 0, m = Math.round(R * 190 * run); i < m; i++) {
      const [q, d] = [r(0, TAU), Math.sqrt(r()) * R]
      const o = add(add(add(at, u, Math.cos(q) * d * run * 0.96), t, Math.sin(q) * d), n, high * 0.75 * (1 - (d / R) ** 2))
      const [w, l] = [r(0.004, 0.0065), r(0.006, 0.013)]
      const tip = add(add(add(o, n, l), u, r(-0.5, 0.5) * l), UP, l * 0.4)
      const c = clamp(r(0.1, 0.9))
      for (const [v, h] of [[add(o, u, -w), 0.2], [add(o, u, w), 0.2], [tip, 1]] as [P3, number][]) fur.vertex(v, unit(add(n, UP, 0.5)), [c, h], [1, 1, 1])
    }
  }
  slopes.forEach((S, k) => {
    const seenFrom = k !== 1 && k !== 3
    const at = (x: number, t: number, out: number): P3 => add(add(add(S.o, S.u, x), S.t, t), S.n, out + (lumps(x * 0.35 + k * 5, t * 0.4, k) - 0.5) * 0.09)
    const COURSE = 0.38
    // Sheathing: dark above, boards seen from beneath the eaves.
    for (let t = 0; t < S.long - 0.01; t += S.long / 6) {
      const [t0, t1] = [t, t + S.long / 6]
      const [a, b] = [S.span(t0 + 1e-3), S.span(t1 - 1e-3)]
      dark.quad(at(a[0], t0, -0.03), at(a[1], t0, -0.03), at(b[1], t1, -0.03), at(b[0], t1, -0.03), [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1])
      under.quad(at(a[1], t0, -0.05), at(a[0], t0, -0.05), at(b[0], t1, -0.05), at(b[1], t1, -0.05), [a[1] * 0.3, t0], [a[0] * 0.3, t0], [b[0] * 0.3, t1], [b[1] * 0.3, t1], [0.3, 0.21, 0.14])
    }
    for (let t = -0.05, c = 0; t < S.long - 0.06; t += COURSE, c++) {
      const [e0, e1] = S.span(clamp(t, 0, S.long))
      let x = e0 - r(0, 0.1)
      while (x < e1) {
        const w = (r() < 0.24 ? r(0.15, 0.24) : r(0.05, 0.12)) * (seenFrom ? 1 : 1.8)
        const [mx, long] = [x + w / 2, r(0.7, 0.86)]
        const room = S.span(clamp(t + 0.39, 0, S.long))
        const [xa, xb] = [Math.max(x + 0.002, Math.min(e0, room[0]) - 0.03), Math.min(x + w - 0.002, Math.max(e1, room[1]) + 0.03)]
        x += w
        if (xb - xa < 0.04) continue
        const [low, thick] = [t - r(-0.014, 0.018) - (r() < 0.07 ? r(0.02, 0.07) : 0), r(0.03, 0.05)]
        const top = Math.min(S.long, low + long)
        const [lift, cup, skew] = [0.05 + r(0, 0.022) + (r() < 0.07 ? r(0.012, 0.035) : 0), r(-0.008, 0.01), r(-0.012, 0.012)]
        const green = furry(mx, t, k * 7)
        const g = r(0.6, 1.2) * (0.86 + 0.3 * lumps(mx * 0.8, t * 0.8, k + 9))
        const cast: P3 = r() < 0.6 ? [1.04, 0.98, 0.88] : [0.92, 0.94, 0.92]
        const [strip, v0] = [Math.floor(r(0, 13)), r(0, 4)]
        const U = (f: number) => (strip + 0.06 + 0.88 * f) / 13
        const parts = seenFrom ? 4 : 1
        const p = (f: number, s: number, out: number) => { const q = lerp(xa, xb, f) + skew * s; return at(q, lerp(low, top, s) + (s === 0 ? (lumps(q * 27, t * 9, 3) - 0.5) * 0.05 : 0), lerp(lift, 0.004, s) + out + cup * (4 * (f - 0.5) ** 2) * (1 - s)) }
        const hue = (f: number, s: number): P3 => {
          // Pale along the worn lower edge, dark where the next course lies over it, green where moss has hold.
          const e = g * lerp(1.08, 0.46, step(0.3, 0.56, s)) * (0.84 + 0.32 * lumps(f * 3 + mx * 9, s * 5, k))
          const m = clamp(green * (0.7 + 0.8 * step(0.08, 0.4, s) + 0.5 * lumps(f * 4 + mx, s * 7 + t, 4)) - 0.22)
          return [lerp(e * cast[0], 0.78 * g, m), lerp(e * cast[1], 0.9 * g, m), lerp(e * cast[2], 0.26 * g, m)]
        }
        for (let i = 0; i < parts; i++) for (const [s0, s1] of [[0, 0.24], [0.24, 0.56]] as P2[]) {
          const [f0, f1] = [i / parts, (i + 1) / parts]
          shakes.quad(p(f0, s0, thick), p(f1, s0, thick), p(f1, s1, thick * 0.8), p(f0, s1, thick * 0.8), [U(f0), v0 + s0 * long], [U(f1), v0 + s0 * long], [U(f1), v0 + s1 * long], [U(f0), v0 + s1 * long], hue(f0, s0), hue(f1, s0), hue(f1, s1), hue(f0, s1))
        }
        for (let i = 0; i < parts; i++) { const [f0, f1] = [i / parts, (i + 1) / parts]; shakes.quad(p(f0, 0, -0.012), p(f1, 0, -0.012), p(f1, 0, thick), p(f0, 0, thick), [U(f0), v0], [U(f1), v0], [U(f1), v0 + 0.03], [U(f0), v0 + 0.03], mul(cast, g * 0.5)) }
        for (const f of [0, 1]) { const q = [p(f, 0, -0.012), p(f, 0, thick), p(f, 0.5, thick), p(f, 0.5, -0.012)]; const l = f ? [q[1], q[0], q[3], q[2]] : q; shakes.quad(l[0], l[1], l[2], l[3], [U(0.4), v0], [U(0.5), v0], [U(0.5), v0 + 0.25], [U(0.4), v0 + 0.25], mul(cast, g * 0.62)) }
        // Moss lies in mats, thickest just over the butts and where one course dies under the next.
        if (green > 0.25 && r() < (seenFrom ? 0.8 : 0.25) * green) { const edge = r() < 0.65; cushion(at(r(xa, xb), low + (edge ? r(0.01, 0.05) : r(0.3, 0.38)), lift + thick * 0.8), S.n, S.u, S.t, r(0.03, 0.075) * (0.7 + green * 0.6), r(0.012, 0.026), r(1.5, 3.6)) }
      }
    }
  })
  // Hips and ridge, capped with pairs of shakes that lap uphill.
  const cap = (a: P3, b: P3, n0: P3, n1: P3) => {
    const [L, d] = [len(sub(b, a)), unit(sub(b, a))]
    for (let s = -0.04, i = 0; s < L - 0.1; s += 0.225, i++) {
      const g = r(0.6, 1.1)
      const m = r() < 0.55
      for (const [n, other] of [[n0, n1], [n1, n0]]) {
        // Down its own slope, away from the other's.
        const e = unit(cross(n, d))
        const away = e[0] * other[0] + e[1] * other[1] + e[2] * other[2] < 0 ? e : mul(e, -1)
        const w = r(0.12, 0.17)
        const [o, q] = [add(add(add(a, d, s), n, 0.075 + r(0, 0.012)), away, w * 0.42), add(add(add(a, d, Math.min(L, s + 0.42)), n, 0.048), away, w * 0.42)]
        board(shakes, o, q, w, 0.024, n, m ? [0.56 * g, 0.66 * g, 0.24 * g] : [1.02 * g, 0.92 * g, 0.78 * g], r, { seg: 0.3 })
      }
      if (r() < 0.75) cushion(add(add(add(a, d, s + r(0, 0.2)), n0, 0.07), n1, 0.05), unit(add(n0, n1)), d, unit(cross(unit(add(n0, n1)), d)), r(0.05, 0.12), r(0.02, 0.045))
    }
  }
  const norm = (k: number) => slopes[k].n
  for (const [sx, a] of [[1, 0], [-1, 1]] as const) for (const [sz, b] of [[1, 2], [-1, 3]] as const) cap([sx * REACH[0], EAVE, sz * REACH[1]], [sx * (REACH[0] - cut), BROW, sz * set], norm(a), norm(b))
  cap([0, RIDGE, set + LIP], [0, RIDGE, -set - LIP], norm(0), norm(1))
  // The small gable: upright boards, a bargeboard down either side and the hip's top tucked beneath it.
  for (const s of [1, -1]) {
    const half = (RIDGE - BROW) / rise
    for (let x = -half + 0.02; x < half; x += 0.2) {
      const top = RIDGE - (Math.abs(x + 0.1) + 0.1) * rise + 0.04
      if (top - BROW < 0.03) continue
      const k = r(0.6, 1)
      board(wood, [s * (x + 0.1), BROW - 0.08, s * set], [s * (x + 0.1), top, s * set], 0.194, 0.04, [0, 0, s], [1.24 * k, 1.14 * k, 0.98 * k], r, { seg: 0.5 })
    }
    for (const e of [1, -1]) board(hewn, [e * (half + 0.16), BROW - 0.13, s * (set + LIP - 0.02)], [0, RIDGE - 0.02, s * (set + LIP - 0.02)], 0.2, 0.05, [0, 0, s], [0.96, 0.84, 0.68], r, { metric: true, seg: 0.6, chamfer: 0.01 })
  }
  // Rafters' feet under the eaves, and the board along their ends.
  for (let x = -4.2; x <= 4.21; x += 0.6) for (const s of [1, -1]) beam([x, EAVE - 0.075, s * (REACH[1] - 0.06)], [x, EAVE - 0.075 + (REACH[1] - WZ - 0.02) * ((BROW - EAVE) / (cut * RUN)), s * (WZ - 0.04)], 0.085, 0.12, [0, 1, 0], 0.55)
  for (let q = -3.6; q <= 3.61; q += 0.6) for (const s of [1, -1]) beam([s * (REACH[0] - 0.06), EAVE - 0.075, q], [s * (WX - 0.04), EAVE - 0.075 + (REACH[0] - WX - 0.02) * rise, q], 0.085, 0.12, [0, 1, 0], 0.55)
  for (const s of [1, -1]) {
    beam([-REACH[0] + 0.03, EAVE - 0.035, s * (REACH[1] - 0.035)], [REACH[0] - 0.03, EAVE - 0.035, s * (REACH[1] - 0.035)], 0.12, 0.035, [0, 0, s], 0.75)
    beam([s * (REACH[0] - 0.035), EAVE - 0.035, -REACH[1] + 0.03], [s * (REACH[0] - 0.035), EAVE - 0.035, REACH[1] - 0.03], 0.12, 0.035, [s, 0, 0], 0.75)
  }

  // ── Chimney ── the same stone, up through the left slope.
  {
    const [cx, cz, W, top] = [-2.7, -1.4, 0.48, 7.45]
    const faces: Put[] = [(x, h, o) => [cx + x, h, cz + W + o], (x, h, o) => [cx - x, h, cz - W - o], (x, h, o) => [cx - W - o, h, cz + x], (x, h, o) => [cx + W + o, h, cz - x]]
    for (const [i, on] of faces.entries()) {
      patch(on, -W, W, 3.6, top, stone, -0.012, lime)
      coursed(stone, on, [-W - 0.05, W + 0.05, 3.9, top], (x, h) => mul(wall(50 + i)(x, h - 3), 0.95), r, { proud: 0.09, fine: 0.7, high: [0.14, 0.24] })
      dressed(stone, (u, v, out) => on(lerp(-W - 0.12, W + 0.12, u), top + v * 0.13, 0.1 + out), [1.2, 0.13], 0.02, WARM, r, { nu: 10, nv: 4, moss: 0.6 })
    }
    for (const [h, s] of [[top + 0.125, -1], [top + 0.005, 1]]) stone.quad([cx - W - 0.11, h, cz + s * -(W + 0.11)], [cx + W + 0.11, h, cz + s * -(W + 0.11)], [cx + W + 0.11, h, cz + s * (W + 0.11)], [cx - W - 0.11, h, cz + s * (W + 0.11)], [0, 0], [1.1, 0], [1.1, 1.1], [0, 1.1], s < 0 ? [0.8, 0.9, 0.5] : [0.3, 0.28, 0.22])
    turned(y.of("homeClay"), [cx, top + 0.1, cz], [[0.17, 0], [0.155, 0.3], [0.18, 0.34], [0.175, 0.38], [0.13, 0.38], [0.12, 0.1]], [1, 1, 1], { sides: 14 })
  }
  y.pour()
})

// ── What he has packed ───────────────────────────────────────────────────────
// A wicker pack, a bedroll strapped across it, his quiver and his longbow, set down by the steps against the wall.
export const woodGear = defineBuilder(z.object({}).strict(), (ctx) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const wicker = y.of("homeWicker")
  const hide = y.of("homeHide")
  const cloth = y.of("homeCloth")
  const wood = y.of("homeHewn")
  // The basket: rods woven in and out of upright stakes, so each row passes in front where the next goes behind.
  {
    const [bx, bz, H] = [1.5, -1.86, 0.62]
    const [stakes, rows] = [26, 34]
    const belly = (f: number) => 0.155 + 0.15 * Math.sin(Math.min(1, f * 1.12) * Math.PI * 0.78 + 0.32) ** 1.15 - 0.07 * step(0.78, 1, f)
    const seed = r(0, 20)
    wicker.sheet(stakes * 3, rows * 3, (u, v) => {
      const a = -u * TAU
      const row = v * rows
      const [k, q] = [Math.min(rows - 1, Math.floor(row)), row % 1]
      const weave = Math.cos(a * stakes * 0.5 + (k % 2) * Math.PI)
      const g = belly(v) + weave * 0.0072 + Math.sin(q * Math.PI) * 0.008 + (lumps(Math.cos(a) * 2 + seed, k * 0.7, Math.sin(a) * 2) - 0.5) * 0.02
      return [bx + Math.cos(a) * g, v * H, bz + Math.sin(a) * g * 0.94]
    }, (u, v) => [u * 1.6, v * H], (u, v) => {
      const row = v * rows
      const [k, q] = [Math.floor(row), row % 1]
      const weave = Math.cos(-u * TAU * stakes * 0.5 + (k % 2) * Math.PI)
      const g = (0.42 + 0.62 * Math.sin(q * Math.PI)) * (0.78 + 0.26 * weave) * (0.76 + 0.5 * lumps(k * 3.1, u * 9, 2)) * lerp(0.6, 1, step(0, 0.2, v))
      return mul([1.16, 0.84, 0.52], g)
    })
    // Its rim, twisted, its mouth stuffed with a folded cloak, and two straps.
    tube(wicker, Array.from({ length: 41 }, (_, i): P3 => { const a = (i / 40) * TAU; const g = belly(1) + 0.004; return [bx + Math.cos(a) * g, H + 0.006 + Math.sin(a * 14) * 0.005, bz + Math.sin(a) * g * 0.94] }), 0.017, (f) => mul([1.12, 0.8, 0.5], 0.75 + 0.35 * Math.sin(f * TAU * 14)), { sides: 7, caps: false })
    cloth.sheet(24, 8, (u, v) => { const a = -u * TAU; const f = 1 - v; const g = belly(1) * 0.93 * f; return [bx + Math.cos(a) * g, H - 0.03 + 0.1 * (1 - f * f) + (lumps(Math.cos(a) * f * 3 + 4, Math.sin(a) * f * 3, 2) - 0.5) * 0.09 * (1 - f ** 4), bz + Math.sin(a) * g] }, (u, v) => [u, v * 0.3], (u, v) => mul([0.5, 0.6, 0.36], 0.55 + 0.7 * lumps(Math.cos(u * TAU) * (1 - v) * 3 + 4, Math.sin(u * TAU) * (1 - v) * 3, 2)))
    for (const s of [-1, 1]) tube(hide, curve([[bx + s * 0.09, H * 0.98, bz + 0.17], [bx + s * 0.115, H * 0.72, bz + 0.315], [bx + s * 0.12, H * 0.4, bz + 0.32], [bx + s * 0.09, H * 0.1, bz + 0.25]], 10), [0.021, 0.006], [0.9, 0.62, 0.42], { sides: 6, across: [1, 0, 0] })
  }
  // The bedroll, canvas over wool, rolled and strapped, lying on an upended log behind the pack.
  {
    turned(wood, [1.28, -0.02, -2.32], [[0.21, 0], [0.2, 0.3], [0.195, 0.56], [0.17, 0.575], [0, 0.578]], (f) => (f > 0.7 ? [1.5, 1.2, 0.86] : [0.62, 0.5, 0.38]), { sides: 18, lobes: 9, depth: 0.05 })
    const [a, b]: [P3, P3] = [[0.93, 0.71, -2.2], [1.84, 0.735, -2.29]]
    const axis = unit(sub(b, a))
    const X = unit(cross(UP, axis))
    const Y = cross(axis, X)
    const [L, turns, R] = [len(sub(b, a)), 4.4, 0.135]
    // Its skin sags between the straps, and each end shows the turns of the roll.
    cloth.sheet(30, 22, (u, v) => { const q = u * TAU; const pull = [0.22, 0.78].reduce((k, s) => k + Math.exp(-(((v - s) * L) ** 2) / 0.0006), 0); const g = R * (1 + (lumps(Math.cos(q) * 2, v * 7, Math.sin(q) * 2) - 0.5) * 0.16 + (lumps(Math.cos(q) * 5, v * 22, Math.sin(q) * 5) - 0.5) * 0.09) * (1 - 0.1 * pull) * (Math.sin(q) < -0.6 ? 0.95 : 1); return add(add(add(a, axis, v * L), X, Math.cos(q) * g), Y, Math.sin(q) * g) }, (u, v) => [u * 0.85, v * L], (u, v) => mul([1.16, 0.96, 0.66], 0.66 + 0.5 * lumps(Math.cos(u * TAU) * 2, v * 8, Math.sin(u * TAU) * 2)))
    for (const [o, out] of [[a, -1], [b, 1]] as const) {
      const n = 80
      for (let i = 0; i < n; i++) {
        const ring = (k: number, w: number): P3 => { const f = k / n; const q = f * turns * TAU; const g = R * (0.1 + 0.88 * f) + w; return add(add(add(o, X, Math.cos(q) * g), Y, Math.sin(q) * g), axis, out * (0.012 * (1 - f) + (w ? -0.012 : 0.004))) }
        const [p0, p1, q0, q1] = [ring(i, 0), ring(i + 1, 0), ring(i, 0.017), ring(i + 1, 0.017)]
        const c: P3 = mul([1.2, 1, 0.7], 0.85)
        const d: P3 = mul([0.5, 0.38, 0.26], 0.6)
        if (out > 0) cloth.quad(p0, q0, q1, p1, [0, 0], [0.02, 0], [0.02, 0.02], [0, 0.02], c, d, d, c)
        else cloth.quad(q0, p0, p1, q1, [0, 0], [0.02, 0], [0.02, 0.02], [0, 0.02], d, c, c, d)
      }
    }
    for (const f of [0.22, 0.78]) {
      const o = add(a, axis, f * L)
      tube(hide, Array.from({ length: 25 }, (_, i): P3 => { const q = (i / 24) * TAU; return add(add(o, X, Math.cos(q) * R * 0.93), Y, Math.sin(q) * R * 0.93) }), [0.018, 0.007], [0.86, 0.52, 0.32], { sides: 6, across: axis, caps: false })
      board(y.of("homeIron"), add(add(o, X, R * 0.96), Y, -0.028), add(add(o, X, R * 0.96), Y, 0.028), 0.042, 0.012, X, [1.6, 1.3, 0.8], r, { metric: true })
    }
  }
  // The quiver: stitched leather, a tooled band and five fletched shafts.
  {
    const [foot, mouth]: [P3, P3] = [[2.02, 0.02, -2.2], [2.12, 0.62, -2.52]]
    const axis = unit(sub(mouth, foot))
    const L = len(sub(mouth, foot))
    turned(hide, foot, [[0, 0], [0.052, 0], [0.058, 0.02], [0.066, L * 0.4], [0.076, L * 0.95], [0.082, L * 0.96], [0.082, L], [0.07, L], [0.066, L * 0.9]], (f, a) => mul([0.92, 0.56, 0.36], (0.6 + 0.6 * lumps(a * 9, f * 9, 1)) * (f > 0.9 ? 0.4 : 1)), { axis, sides: 18, squash: 0.8 })
    for (const f of [0.2, 0.78]) turned(hide, add(foot, axis, L * f), [[0.07, 0], [0.076, 0.004], [0.076, 0.03], [0.07, 0.034]], [0.42, 0.22, 0.12], { axis, sides: 18, squash: 0.8 })
    for (let i = 0; i < 6; i++) {
      const o = add(mouth, [r(-0.04, 0.04), 0, r(-0.035, 0.035)])
      const d = unit(add(axis, [r(-0.09, 0.09), 0, r(-0.09, 0.09)]))
      const tip = add(o, d, r(0.15, 0.22))
      tube(wood, [add(o, d, -0.1), tip], 0.0042, [1.5, 1.2, 0.8], { sides: 5 })
      const e = unit(cross(d, [0.3, 0.1, 1]))
      const tone: P3 = i % 3 ? [1.25, 1.18, 1.02] : [1, 0.34, 0.2]
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * TAU
        const w = unit(add(mul(e, Math.cos(a)), cross(d, e), Math.sin(a)))
        const q = (t: number, out: number) => add(add(tip, d, -t), w, out)
        for (const l of [[q(0.012, 0.004), q(0.03, 0.021), q(0.1, 0.017), q(0.115, 0.004)], [q(0.115, 0.004), q(0.1, 0.017), q(0.03, 0.021), q(0.012, 0.004)]]) cloth.quad(l[0], l[1], l[2], l[3], [0, 0], [0.02, 0], [0.02, 0.09], [0, 0.09], tone)
      }
    }
    tube(hide, curve([add(foot, axis, L * 0.2), [1.86, 0.2, -2.12], [1.84, 0.07, -2.02], [1.98, 0.05, -1.96], [2.16, 0.2, -2.16], add(foot, axis, L * 0.8)], 18), [0.013, 0.004], [0.62, 0.34, 0.18], { sides: 5 })
  }
  // The longbow, strung, laid along the sill with its back to the light.
  {
    const [a, b]: [P3, P3] = [[1.5, 1.4, -2.78], [3.06, 1.4, -2.74]]
    const d = unit(sub(b, a))
    const side = unit([0, 1, -0.16] as P3)
    const L = len(sub(b, a))
    const at = (f: number) => add(add(a, d, L * f), side, 0.34 * Math.sin(f * Math.PI) ** 0.85)
    tube(wood, Array.from({ length: 33 }, (_, i) => at(i / 32)), (f) => { const g = Math.sin(f * Math.PI) ** 0.5; return [0.01 + 0.014 * g, 0.009 + 0.012 * g] }, (f) => mul([1.35, 0.86, 0.5], Math.abs(f - 0.5) < 0.05 ? 0.4 : 0.9 + 0.2 * lumps(f * 9, 1)), { sides: 10 })
    tube(cloth, [at(0.012), at(0.988)], 0.0036, [1.2, 1.1, 0.85], { sides: 5 })
  }
  y.pour()
})

// A trunk that came down years ago, its bark split and mossed over, and a post leant and forgotten.
export const woodLog = defineBuilder(z.object({ from: z.tuple([z.number(), z.number()]), to: z.tuple([z.number(), z.number()]), girth: z.number().min(0.03).max(1).default(0.17), up: z.tuple([z.number(), z.number()]).default([0, 0]) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const R = p.girth
  const [a, b]: [P3, P3] = [[p.from[0], R * 0.72 + p.up[0], p.from[1]], [p.to[0], R * 0.72 + p.up[1], p.to[1]]]
  const k = r(0, 30)
  const pts = Array.from({ length: 17 }, (_, i) => add(lerp3(a, b, i / 16), [0, (lumps(i * 0.4 + k, 1) - 0.5) * R * 0.3, (lumps(i * 0.4, k) - 0.5) * R * 0.5]))
  const crack = (f: number, q: number) => 1 - 0.1 * (1 - Math.abs(lumps(Math.cos(q) * 3 + k, f * 2.2, Math.sin(q) * 3) * 2 - 1)) ** 3
  tube(y.of("greenLog"), pts, (f) => R * (1 - 0.14 * f) * (0.94 + 0.12 * lumps(f * 6 + k, 3)), (f, q, at) => {
    const m = step(0, 0.7, Math.sin(q)) * step(0.4, 0.62, lumps(at[0] * 2.2 + k, at[2] * 2.2, 5))
    const g = (1 + 0.6 * lumps(Math.cos(q) * 3 + k, f * 9, Math.sin(q) * 3)) * crack(f, q)
    return [lerp(g, 0.55, m), lerp(g * 0.92, 0.72, m), lerp(g * 0.82, 0.22, m)]
  }, { sides: 22, across: [0, 0, 1], caps: false })
  // Sawn ends, ring on ring.
  const axis = unit(sub(b, a))
  for (const [o, d, g] of [[pts[0], mul(axis, -1), R * 0.99], [pts[16], axis, R * 0.86]] as [P3, P3, number][]) turned(y.of("greenCut"), add(o, d, -0.02), [[g, 0], [g * 0.97, 0.022], ...Array.from({ length: 13 }, (_, i): P2 => [g * 0.95 * (1 - i / 13), 0.025 + (i % 2) * 0.0015]), [0, 0.026]], (f, q) => mul([0.74, 0.66, 0.52], (1 - 0.6 * (1 - Math.abs(lumps(Math.cos(q) * 6 + k, Math.sin(q) * 6, 4) * 2 - 1)) ** 5) * (0.5 + 0.08 * Math.sin(f * 48 + lumps(Math.cos(q) * 2, Math.sin(q) * 2) * 3)) * (f < 0.12 ? 0.35 : 1) * (0.8 + 0.4 * lumps(Math.cos(q) * f * 5 + k, Math.sin(q) * f * 5))), { axis: d, sides: 22 })
  y.pour()
})

export const HOMESTEAD = { woodHeld, woodCottage, woodGear, woodLog }
