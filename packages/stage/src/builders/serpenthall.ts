import * as THREE from "three"
import { z } from "zod"
import { M4, TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { add, grey, lerp, lerp3, mul, type P2, type P3, sub, timber, turned, unit, UP } from "./fair"
import { SERPENT_FITTINGS } from "./serpenthall-fittings"
import { type BuildCtx, coord, defineBuilder, num } from "./types"
import { held, hold } from "./wild"
import { band, board, clamp01, cross, curve, inFrame, len, lump, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// The Silver Serpent as Opus 5.6 builds it: a tavern knocked together out of a broken-up ship. Its walls are lapped hull
// strakes on ribs, its beams sit on grown knees, its ceiling is a tarred deck seen from below, and the great arch onto
// the quay is ringed with a ship's own frames. What stands in it is in serpenthall-fittings.ts.
//
// `as` names the set's own part, whose solids and anchors are kept (`hold`). The finishes and the layout are in
// asset-library/alternatives/serpent-tavern.ts.

const OUT: P3 = [0, 0, 1]
const X: P3 = [1, 0, 0]
// Over the planks' warm grey: Stockholm tar, bare deck and what hands and boots have polished.
export const TAR: P3 = [0.6, 0.55, 0.5]
export const DECK: P3 = [1, 0.91, 0.8]
export const RUBBED: P3 = [1.46, 1.3, 1.08]
const SALT: P3 = [1.25, 1.28, 1.26]

// Four corners laid so they face `n`, whichever way round they come.
function facing(s: Soup, q: [P3, P3, P3, P3], n: P3, t: [P2, P2, P2, P2], c: [P3, P3, P3, P3]) {
  const f = cross(sub(q[1], q[0]), sub(q[2], q[0]))
  if (f[0] * n[0] + f[1] * n[1] + f[2] * n[2] >= 0) s.quad(q[0], q[1], q[2], q[3], t[0], t[1], t[2], t[3], c[0], c[1], c[2], c[3])
  else s.quad(q[3], q[2], q[1], q[0], t[3], t[2], t[1], t[0], c[3], c[2], c[1], c[0])
}

// A squared baulk with a hundred years on it: adzed faces that are not quite flat, arrises gone round and chipped.
export function baulk(s: Soup, a: P3, b: P3, w: number, t: number, face: P3, tone: (p: P3, worn: number) => P3, r: Rand, { fine = 0.14, chip = 1 }: { fine?: number; chip?: number } = {}) {
  const L = len(sub(b, a))
  const along = unit(sub(b, a))
  const side = unit(cross(face, along))
  const front = unit(cross(along, side))
  const [x, y] = [w / 2, t / 2]
  const c = Math.min(w, t) * 0.09
  const quarter = (sx: number, sy: number): P2[] => { const q: P2[] = [[sx * x, sy * (y - c)], [sx * (x - c * 0.3), sy * (y - c * 0.3)], [sx * (x - c), sy * y]]; return sx * sy > 0 ? q : q.reverse() }
  const ring: P2[] = [...quarter(1, 1), [x * 0.35, y], [-x * 0.35, y], ...quarter(-1, 1), [-x, y * 0.35], [-x, -y * 0.35], ...quarter(-1, -1), [-x * 0.35, -y], [x * 0.35, -y], ...quarter(1, -1), [x, -y * 0.35], [x, y * 0.35]]
  ring.push(ring[0])
  const round = ring.map((q, i) => (i ? Math.hypot(q[0] - ring[i - 1][0], q[1] - ring[i - 1][1]) : 0)).map(((g) => (d) => (g += d))(0))
  const corner = ring.map((q) => Math.abs(q[0]) > x - c * 1.01 && Math.abs(q[1]) > y - c * 1.01)
  const m = ring.length - 1
  const n = Math.max(1, Math.round(L / fine))
  const k = r(0, 60)
  const [ou, ov] = [r(0, 5), r(0, 5)]
  const spot = (u: number, v: number): P3 => {
    const i = Math.round(u * m)
    const q = ring[i]
    const h = v * L
    const nick = corner[i] ? step(0.6, 0.78, lump(h * 5.5 + k, q[0] > 0 ? 3 : 9, q[1] > 0 ? 4 : 11)) * c * 0.8 * chip : 0
    const adze = (lump(h * 3.1 + k, q[0] * 9, q[1] * 9 + 5) - 0.5) * 0.011
    const g = 1 - (nick - adze) / Math.max(x, y)
    return add(add(add(a, along, h), side, q[0] * g), front, q[1] * g)
  }
  s.sheet(m, n, spot, (u, v) => [ou + round[Math.round(u * m)], ov + v * L], (u, v) => {
    const i = Math.round(u * m)
    const p = spot(u, v)
    return tone(p, corner[i] ? 0.55 + 0.45 * lump(v * L * 4 + k, i) : 0)
  })
}
// An iron strap round a square post, riveted.
function strap(s: Soup, brass: Soup, o: P3, half: number, high: number, r: Rand) {
  const q = half + 0.006
  for (const [n, d] of [[X, OUT], [mul(X, -1), OUT], [OUT, X], [mul(OUT, -1), X]] as [P3, P3][]) {
    const c = add(o, n, q)
    // Beaten close to the timber, and no two sides rusted alike.
    const rust = lumps(o[0] * 3 + n[0] * 5, o[1] * 9, o[2] * 3 + n[2] * 5)
    timber(s, add(c, d, -q + 0.001), add(c, d, q - 0.001), high, 0.015, n, mul(lerp3([1.25, 1.2, 1.15], [1.5, 0.95, 0.62], rust), 0.8 + 0.5 * rust), r, { hewn: true, wander: 0.002 })
    for (const k of [-0.6, 0, 0.6]) turned(brass, add(add(c, d, k * half), n, 0.007), [[0.021, 0], [0.017, 0.009], [0.009, 0.014], [0, 0.015]], grey(1), { axis: n, sides: 10 })
  }
}
// Rope taken round and round a square post, its end tucked.
function wrap(s: Soup, x: number, w: number, h: number, half: number, turns: number, r: Rand, thick = 0.014) {
  const pts: P3[] = []
  const per = 16
  for (let i = 0; i <= turns * per; i++) {
    const a = (i / per) * TAU
    const [c, q] = [Math.cos(a), Math.sin(a)]
    const k = (half + thick * 0.8) / Math.max(Math.abs(c), Math.abs(q)) ** 0.82
    pts.push([x + c * k, h + (i / per) * thick * 1.92 + r(-0.0015, 0.0015), w + q * k])
  }
  tube(s, pts, thick, (f, a) => grey((0.72 + 0.3 * Math.sin(f * turns * 90 + a * 2)) * (0.85 + 0.25 * Math.sin(a))), { sides: 6 })
}

// A grown knee: a crook of oak that turns the corner between an upright and a beam. `c` is that corner.
function knee(s: Soup, iron: Soup, c: P3, out: P3, drop: number, reach: number, thick: number, tone: P3, r: Rand) {
  const side = unit(cross(UP, out))
  const n = 12
  const inner = curve([add(add(c, out, 0.075), UP, -drop), add(add(c, out, 0.13), UP, -drop * 0.55), add(add(c, out, reach * 0.34), UP, -drop * 0.27), add(add(c, out, reach * 0.66), UP, -0.13), add(add(c, out, reach), UP, -0.07)], n)
  const outer = (k: number): P3 => { const f = k / n; return f < 0.5 ? add(c, UP, -drop * (1 - 2 * f)) : add(c, out, reach * (2 * f - 1)) }
  const [u0, v0] = [r(0, 5), r(0, 5)]
  let v = v0
  const shade = (p: P3, k: number) => mul(tone, k * (0.7 + 0.55 * lumps(p[0] * 7, p[1] * 7, p[2] * 7)))
  for (let k = 0; k < n; k++) {
    const [a, b, p, q] = [outer(k), outer(k + 1), inner[k], inner[k + 1]]
    const v1 = v + len(sub(q, p))
    const [w0, w1] = [len(sub(p, a)), len(sub(q, b))]
    for (const e of [-1, 1]) {
      const o = mul(side, (e * thick) / 2)
      facing(s, [add(a, o), add(b, o), add(q, o), add(p, o)], mul(side, e), [[u0 + w0, v], [u0 + w1, v1], [u0, v1], [u0, v]], [shade(a, 0.62), shade(b, 0.62), shade(q, 1.15), shade(p, 1.15)])
    }
    const n0 = unit(sub(add(add(c, out, reach), UP, -drop), lerp3(p, q, 0.5)))
    const [l, m] = [mul(side, -thick / 2), mul(side, thick / 2)]
    facing(s, [add(p, l), add(p, m), add(q, m), add(q, l)], n0, [[u0, v], [u0 + thick, v], [u0 + thick, v1], [u0, v1]], [shade(p, 1.3), shade(p, 1.3), shade(q, 1.3), shade(q, 1.3)])
    v = v1
  }
  for (const k of [1, 3, 8, 10]) {
    const p = lerp3(inner[k], outer(k), 0.45)
    for (const e of [-1, 1]) turned(iron, add(p, side, (e * thick) / 2), [[0.02, 0], [0.016, 0.008], [0, 0.012]], grey(1.3), { axis: mul(side, e), sides: 8 })
  }
}

// ── Floor and deck ───────────────────────────────────────────────────────────

const rect = z.tuple([coord, coord, coord, coord])
const floor = defineBuilder(
  z.object({
    area: rect,
    // Where people walk, as [x, z, x, z, half width].
    paths: z.array(z.tuple([coord, coord, coord, coord, num(0.1, 4)])).max(24).default([]),
    // Where things stand over the boards, as [x, z, radius, how dark].
    under: z.array(z.tuple([coord, coord, num(0.05, 5), num(0, 1)])).max(120).default([]),
  }).strict(),
  (ctx, p) => {
    const y = new Yard(ctx)
    const r = ctx.rand
    const [x0, z0, x1, z1] = p.area
    const tread = (x: number, w: number) => {
      let k = 0
      for (const [ax, az, bx, bz, h] of p.paths) {
        const [dx, dz] = [bx - ax, bz - az]
        const t = clamp01(((x - ax) * dx + (w - az) * dz) / (dx * dx + dz * dz || 1))
        k = Math.max(k, 1 - step(h * 0.3, h * 1.5, Math.hypot(x - ax - dx * t, w - az - dz * t)))
      }
      return k
    }
    const tone = ([x, , w]: P3): P3 => {
      const n = lumps(x * 0.8, w * 0.8, 3)
      const worn = clamp01(tread(x, w) * (0.5 + 0.7 * lumps(x * 1.6 + 9, w * 1.6)))
      let k = (0.62 + 0.42 * n) * (1 + 0.28 * worn)
      k *= 0.5 + 0.5 * step(0, 0.7, Math.min(x - x0, x1 - x) - 0.1)
      for (const [ux, uz, ur, deep] of p.under) k *= 1 - deep * (1 - step(ur * 0.5, ur * 1.25, Math.hypot(x - ux, w - uz)))
      // Salt dried out of the quay's water in tide marks.
      const tide = Math.exp(-(((lumps(x * 0.55 + 4, w * 0.55, 17) - 0.5) / 0.022) ** 2)) * 0.45
      return mul(lerp3(lerp3([0.8, 0.73, 0.65], [1.14, 1.03, 0.89], worn), SALT, tide * 0.35), k)
    }
    ctx.b.add(new THREE.BoxGeometry(1, 1, 1), ctx.mat("wyrmDark"), M4((x0 + x1) / 2, -0.02, (z0 + z1) / 2, 0, x1 - x0, 0.012, z1 - z0), { skipSight: true })
    const s = y.of("serpFloor")
    const nail = y.of("wyrmIron")
    for (let u = x0; u < x1 - 0.02; ) {
      const wide = x1 - u < 0.34 ? x1 - u : r(0.21, 0.33)
      const mid = u + wide / 2
      for (let w = z0 - r(0, 2.4); w < z1; ) {
        const end = w + r(1.9, 4.3)
        const [a, b] = [Math.max(w, z0), Math.min(end, z1)]
        w = end
        if (b - a < 0.05) continue
        const own = r(0.72, 1.2)
        // A few boards have sunk and a few have sprung, by the thickness of a coin.
        const lie = r(-0.0045, 0.0015)
        board(s, [mid, -0.021 + lie, a + 0.003], [mid, -0.021 + lie, b - 0.003], wide - r(0.007, 0.013), 0.042, UP, (q) => mul(tone(q), own), r, { seg: 0.42, chamfer: 0.009, arris: 0.55, level: true, sides: [0.08, 0.08] })
        for (const e of [a + 0.07, b - 0.07])
          for (const f of [-0.29, 0.29]) {
            const o: P3 = [mid + f * wide + r(-0.012, 0.012), lie + 0.0012, e + r(-0.014, 0.014)]
            const R = r(0.007, 0.011)
            for (let i = 0; i < 7; i++) {
              const [t, q] = [(i / 7) * TAU, ((i + 1) / 7) * TAU]
              nail.tri(o, add(o, [Math.cos(q) * R, -0.0006, Math.sin(q) * R]), add(o, [Math.cos(t) * R, -0.0006, Math.sin(t) * R]), [0, 0], [0.01, 0], [0, 0.01], [0.6, 0.45, 0.36])
            }
          }
      }
      u += wide
    }
    y.pour()
  }
)

// The deck of the upper storey from below: tarred boards with the oakum hanging out of a seam here and there.
const deck = defineBuilder(z.object({ area: rect, y: num(1, 12), lamps: z.array(z.tuple([coord, coord, num(0.1, 8)])).max(8).default([]) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const [x0, z0, x1, z1] = p.area
  const s = y.of("serpDeck")
  for (let u = x0; u < x1 - 0.02; ) {
    const wide = x1 - u < 0.3 ? x1 - u : r(0.17, 0.26)
    for (let w = z0 - r(0, 2); w < z1; ) {
      const end = w + r(2.2, 4.6)
      const [a, b] = [Math.max(w, z0), Math.min(end, z1)]
      w = end
      if (b - a < 0.05) continue
      const own = r(0.66, 1.18)
      board(s, [u + wide / 2, p.y + 0.02 + r(-0.004, 0.004), a + 0.002], [u + wide / 2, p.y + 0.02, b - 0.002], wide - r(0.01, 0.017), 0.04, [0, -1, 0], (q) => {
        // Black over each lamp, where its smoke has gone up.
        let soot = 1
        for (const [lx, lz, lr] of p.lamps) soot *= 1 - 0.6 * (1 - step(lr * 0.2, lr, Math.hypot(q[0] - lx, q[2] - lz)))
        return mul(TAR, own * soot * (0.62 + 0.5 * lumps(q[0], q[2])))
      }, r, { seg: 0.8, level: true, chamfer: 0.012, arris: 0.42, sides: [0.07, 0.07] })
    }
    u += wide
  }
  y.pour()
  ctx.b.add(new THREE.BoxGeometry(1, 1, 1), ctx.mat("wyrmDark"), M4((x0 + x1) / 2, p.y + 0.1, (z0 + z1) / 2, 0, x1 - x0, 0.09, z1 - z0))
})

// ── The frame ────────────────────────────────────────────────────────────────

const frame = defineBuilder(
  z.object({
    // Beams from wall to wall by z, and the two girders under them by x.
    cross: z.array(coord).max(16),
    girders: z.array(coord).max(4),
    area: rect,
    // The undersides of each.
    over: num(1, 12).default(4.46),
    under: num(1, 12).default(4.2),
    // [x, z, turns of rope]. No rope for 0.
    posts: z.array(z.tuple([coord, coord, num(0, 40)])).max(16),
    // The posts, by [x, z], with a lantern on their south face, whose light runs down the grain.
    lamps: z.array(z.tuple([coord, coord])).max(16).default([]),
  }).strict(),
  (ctx, p) => {
    const y = new Yard(ctx)
    const r = ctx.rand
    const oak = y.of("serpOak")
    const iron = y.of("wyrmIron")
    const rope = y.of("quayRope")
    const [x0, z0, x1, z1] = p.area
    const smoked = (own: number) => (q: P3, worn: number): P3 => mul(lerp3([0.74, 0.68, 0.62], [1.35, 1.22, 1.06], worn * 0.5), own * (0.6 + 0.6 * lumps(q[0] * 1.6, q[1] * 1.6, q[2] * 1.6)))
    for (const w of p.cross) baulk(oak, [x0, p.over + 0.17, w], [x1, p.over + 0.17, w], 0.3, 0.34, [0, -1, 0], smoked(r(0.8, 1.1)), r, { fine: 0.24 })
    for (const u of p.girders) {
      baulk(oak, [u, p.under + 0.15, z0], [u, p.under + 0.15, z1], 0.34, 0.3, [0, -1, 0], smoked(r(0.95, 1.12)), r, { fine: 0.2 })
      // Scarfed where two trees were joined, and strapped over it.
      for (let w = z0 + r(2.6, 4); w < z1 - 2; w += r(4.4, 6)) for (const d of [-0.22, 0.22]) {
        const q = [[-0.177, 0.27], [-0.177, -0.006], [0.177, -0.006], [0.177, 0.27]]
        for (let i = 0; i < 3; i++) { const [a, b] = [q[i], q[i + 1]]; timber(iron, [u + a[0], p.under + a[1], w + d], [u + b[0], p.under + b[1], w + d], 0.06, 0.01, unit([b[1] - a[1], a[0] - b[0], 0]), grey(1), r, {}) }
        for (const k of [-0.1, 0.1]) turned(iron, [u + k, p.under - 0.008, w + d], [[0.016, 0], [0.012, 0.008], [0, 0.011]], grey(1.4), { axis: [0, -1, 0], sides: 8 })
      }
    }
    for (const [u, w, turns] of p.posts) {
      const own = r(0.92, 1.1)
      const lit = p.lamps.some((q) => Math.hypot(q[0] - u, q[1] - w) < 0.1)
      baulk(oak, [u, 0, w], [u, p.under + 0.02, w], 0.3, 0.3, OUT, (q, worn) => {
        // Greased by shoulders to head height, black where boots kick it.
        const hand = Math.exp(-(((q[1] - 1.25) / 0.5) ** 2))
        const c = lerp3([0.92, 0.84, 0.75], [1.4, 1.27, 1.1], clamp01(worn * 0.35 + hand * 0.16))
        const glow = lit && (q[2] > w + 0.1 || Math.abs(q[0] - u) > 0.13) ? (q[2] > w + 0.13 ? 0.5 : 0.95) * Math.exp(-(((q[1] - 2.25) / (q[1] < 2.25 ? 0.75 : 0.35)) ** 2)) : 0
        return mul(glow ? [c[0] * (1 + glow), c[1] * (1 + glow * 0.86), c[2] * (1 + glow * 0.62)] : c, own * (0.42 + 0.58 * step(0, 0.55, q[1])) * (0.68 + 0.5 * lumps(q[0] * 5, q[1] * 1.5, q[2] * 5)) * (1 - 0.3 * step(3.1, 4.2, q[1])))
      }, r, { fine: 0.1, chip: 0.4 })
      for (const h of [0.16, 0.42, 3.02]) strap(iron, y.of("serpBrass"), [u, h, w], 0.15, 0.085, r)
      if (turns) {
        wrap(rope, u, w, 1.98, 0.15, turns, r)
        // Pins to belay to, and a hank of line hung on one.
        for (const d of [-1, 1]) for (const k of [-0.075, 0.075]) turned(y.of("serpBrass"), [u + d * 0.168, 1.62, w + k], [[0.006, 0], [0.011, 0.02], [0.009, 0.11], [0.02, 0.13], [0.024, 0.16], [0.014, 0.2], [0.018, 0.225], [0, 0.235]], grey(0.9), { sides: 9 })
        const c: P3 = [u + 0.19, 1.56, w]
        for (let k = 0; k < 5; k++) tube(rope, Array.from({ length: 19 }, (_, i): P3 => { const a = (i / 18) * TAU; return [c[0] + 0.012 * k + 0.01 * Math.sin(a * 2), c[1] - 0.17 + Math.cos(a) * (0.2 + 0.012 * k), c[2] + Math.sin(a) * (0.075 + 0.008 * k)] }), 0.0095, grey(0.9 - 0.06 * k), { sides: 5, caps: false })
      }
      // Knees to the girder both ways along it.
      for (const d of [-1, 1]) if (w + d * 0.9 > z0 && w + d * 0.9 < z1) knee(oak, iron, [u, p.under, w + d * 0.148], [0, 0, d], 0.92, 0.86, 0.17, mul([0.95, 0.86, 0.76], own), r)
      // And across, to whatever beam passes over.
      for (const d of [-1, 1]) knee(oak, iron, [u + d * 0.148, p.under + 0.02, w], [d, 0, 0], 0.62, 0.5, 0.13, mul([0.88, 0.8, 0.71], own), r)
    }
    y.pour()
  }
)

// ── The hull that makes the walls ────────────────────────────────────────────

interface Opening { at: number; width: number; height: number; sill?: number; kind?: string; leaf?: number; panes?: P2 }
type Box = [number, number, number, number]
// Upright planking over a stretch of wall, cut round its openings, every second plank lapped over its neighbours.
function uprights(s: Soup, nail: Soup, [x0, h0, x1, h1]: Box, holes: Box[], face: number, r: Rand, tone: (q: P3) => P3) {
  const stops = [x0, ...holes.flatMap((q) => [q[0], q[2]]).filter((x) => x > x0 + 0.02 && x < x1 - 0.02), x1].sort((a, b) => a - b)
  let proud = 0
  for (let j = 0; j + 1 < stops.length; j++)
    for (let u = stops[j]; u < stops[j + 1] - 0.01; ) {
      const end = stops[j + 1] - u < 0.36 ? stops[j + 1] : u + r(0.17, 0.27)
      const [mid, wide, own] = [(u + end) / 2, end - u, r(0.7, 1.22)]
      proud = 1 - proud
      let from = h0
      const runs: P2[] = []
      for (const q of holes.filter((o) => mid > o[0] && mid < o[2]).sort((a, b) => a[1] - b[1])) { if (q[1] - from > 0.04) runs.push([from, q[1]]); from = Math.max(from, q[3]) }
      if (h1 - from > 0.04) runs.push([from, h1])
      for (const [a, b] of runs)
        for (let h = a; h < b - 0.01; ) {
          const top = b - h < 3 ? b : h + r(1.5, 3)
          const w = face + 0.016 + proud * 0.02
          board(s, [mid, h + 0.002, w], [mid, top - 0.002, w], wide + (proud ? 0.022 : -0.004), 0.034, OUT, (q) => mul(tone(q), own), r, { seg: 0.3, chamfer: 0.009, arris: 0.62, sides: [0.24, 0.24] })
          for (const e of [h + 0.07, top - 0.07]) for (const f of [-0.26, 0.26]) turned(nail, [mid + f * wide, e + r(-0.012, 0.012), w + 0.0165], [[0.011, 0], [0.008, 0.004], [0, 0.005]], [0.6, 0.52, 0.46], { axis: OUT, sides: 7 })
          h = top
        }
      u = end
    }
}

const hull = defineBuilder(
  z.object({
    as: held,
    length: num(0.5, 60),
    height: num(0.5, 20),
    thick: num(0.05, 2).default(0.3),
    openings: z.array(z.object({ at: num(-40, 40), width: num(0.1, 12), height: num(0.1, 12), sill: num(0, 8).optional(), kind: z.string().max(12).optional(), leaf: num(-180, 180).optional(), panes: z.tuple([num(1, 8), num(1, 12)]).optional() }).strict()).max(8).default([]),
    // Where the ribs stand along it, and their knees' reach under a beam at `beam`.
    ribs: z.array(num(-40, 40)).max(24).default([]),
    beam: num(1, 12).default(4.46),
    knees: z.boolean().default(true),
    // Stretches of wall with something of their own over them, as [x, y, x, y]: no rib or wale crosses these.
    bare: z.array(rect).max(8).default([]),
  }).strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    const y = new Yard(ctx)
    const r = ctx.rand
    const [L, H, T] = [p.length, p.height, p.thick]
    const f = T / 2
    const on = (x: number, h: number, q = 0): P3 => [x, h, f + q]
    const opens = p.openings.map((o) => ({ sill: 0, kind: "window", ...o }) as Opening & { sill: number; kind: string })
    const holes = opens.map((o): Box => [o.at - o.width / 2 - 0.02, o.sill, o.at + o.width / 2 + 0.02, o.sill + o.height])
    // What is wall behind the boards: solid and black, so no light comes through a seam.
    const core = new THREE.BoxGeometry(1, 1, 1)
    const cuts = [-L / 2, ...[...opens].sort((a, b) => a.at - b.at).flatMap((o) => [o.at - o.width / 2, o.at + o.width / 2]), L / 2]
    const sorted = [...opens].sort((a, b) => a.at - b.at)
    const dark = (a: number, h0: number, b: number, h1: number) => { if (b - a > 0.004 && h1 - h0 > 0.004) ctx.b.add(core, ctx.mat("wyrmDark"), M4((a + b) / 2, (h0 + h1) / 2, -0.004, 0, b - a, h1 - h0, T - 0.008)) }
    for (let j = 0; j + 1 < cuts.length; j++) {
      const o = j % 2 ? sorted[(j - 1) / 2] : null
      if (!o) dark(cuts[j], 0, cuts[j + 1], H)
      else { dark(cuts[j], 0, cuts[j + 1], o.sill); dark(cuts[j], o.sill + o.height, cuts[j + 1], H) }
    }
    core.dispose()
    const top = Math.min(H, p.beam + 0.36)
    const k = r(0, 40)
    // Tar gone thin at shoulder height, damp and salt along the foot, black smoke under the deck.
    const tone = (q: P3): P3 => {
      const n = lumps(q[0] * 0.7 + k, q[1] * 1.1, 4)
      const rub = Math.exp(-(((q[1] - 1.35) / 0.5) ** 2)) * (0.3 + 0.7 * lumps(q[0] * 1.8 + k, q[1] * 3))
      const salt = step(0.56, 0.72, lumps(q[0] * 1.3 + k * 2, q[1] * 0.6, 9)) * step(1.7, 0.2, q[1])
      const c = lerp3(lerp3(TAR, DECK, clamp01(rub * 0.75)), SALT, salt * 0.24)
      return mul(c, (0.6 + 0.62 * n) * (0.5 + 0.5 * step(0, 0.5, q[1])) * (1 - 0.42 * step(2.9, 4.6, q[1])))
    }
    uprights(y.of("serpHull"), y.of("wyrmIron"), [-L / 2, 0, L / 2, top], holes, f, r, tone)

    const oak = y.of("serpOak")
    const iron = y.of("wyrmIron")
    const covered = (x: number, h: number) => p.bare.some((b) => x > b[0] && x < b[2] && h > b[1] && h < b[3])
    const smoked = (own: number) => (q: P3, worn: number): P3 => mul(lerp3([0.86, 0.78, 0.7], [1.4, 1.26, 1.08], worn * 0.55), own * (0.6 + 0.56 * lumps(q[0] * 3, q[1] * 1.6, 7)) * (0.5 + 0.5 * step(0, 0.5, q[1])))
    // Wales: the thick strakes a hull is girdled with, bolted through.
    for (const [h, wide, deep] of [[1.04, 0.2, 0.1], [2.62, 0.24, 0.11]]) {
      let from: number | null = null
      for (let x = -L / 2; x <= L / 2 + 0.049; x += 0.05) {
        const free = x < L / 2 && !holes.some((q) => x > q[0] - 0.16 && x < q[2] + 0.16 && h > q[1] - 0.16 && h < q[3] + 0.16) && !covered(x, h)
        if (free && from === null) from = x
        if (!free && from !== null) {
          if (x - from > 0.25) {
            baulk(oak, on(from, h, deep / 2 + 0.03), on(x, h, deep / 2 + 0.03), wide, deep, OUT, smoked(r(0.9, 1.1)), r, { fine: 0.22 })
            for (let e = from + 0.18; e < x - 0.1; e += 0.62) turned(iron, on(e, h + r(-0.04, 0.04), deep + 0.028), [[0.021, 0], [0.017, 0.008], [0, 0.013]], grey(1.4), { axis: OUT, sides: 9 })
          }
          from = null
        }
      }
    }
    // Ribs, each running up into a knee under its beam.
    for (const x of p.ribs) {
      const stops = [0, ...p.bare.filter((b) => x > b[0] - 0.12 && x < b[2] + 0.12).flatMap((b) => [b[1], b[3]]), ...holes.filter((b) => x > b[0] - 0.12 && x < b[2] + 0.12).flatMap((b) => [b[1] - 0.12, b[3] + 0.16]), top].sort((a, b) => a - b)
      for (let j = 0; j + 1 < stops.length; j += 2) if (stops[j + 1] - stops[j] > 0.15) baulk(oak, on(x, stops[j], 0.09), on(x, stops[j + 1], 0.09), 0.21, 0.17, OUT, smoked(r(0.85, 1.12)), r, { fine: 0.15 })
      if (p.knees && !covered(x, p.beam - 0.5)) knee(oak, iron, on(x, p.beam, 0.17), OUT, 0.98, 0.92, 0.18, mul([0.9, 0.81, 0.72], r(0.9, 1.1)), r)
    }
    timber(oak, on(-L / 2, 0.07, 0.06), on(L / 2, 0.07, 0.06), 0.14, 0.06, OUT, mul(TAR, 0.55), r, { hewn: true, ends: false })

    for (const o of opens) if (o.kind !== "doorway") casement(ctx, y, o, f, T, r)
    y.pour()
  }
)

// A ship's stern light let into the wall: heavy frame, small panes in lead and oak bars, a deep sill with things on it.
// Or the street door: planks on straps, with a scuttle to look through.
function casement(ctx: BuildCtx, y: Yard, o: Opening & { sill: number; kind: string }, f: number, T: number, r: Rand) {
  const oak = y.of("serpOak")
  const iron = y.of("wyrmIron")
  const [a, b, top] = [o.at - o.width / 2, o.at + o.width / 2, o.sill + o.height]
  const tone: P3 = [1, 0.9, 0.78]
  const own = (q: P3, worn: number): P3 => mul(lerp3(tone, [1.5, 1.33, 1.1], worn * 0.6), 0.66 + 0.5 * lumps(q[0] * 4, q[1] * 4))
  for (const x of [a - 0.085, b + 0.085]) baulk(oak, [x, o.sill - (o.kind === "door" ? 0 : 0.1), f + 0.06], [x, top + 0.04, f + 0.06], 0.18, 0.16, OUT, own, r, { fine: 0.16 })
  baulk(oak, [a - 0.24, top + 0.1, f + 0.075], [b + 0.24, top + 0.1, f + 0.075], 0.2, 0.2, OUT, own, r, { fine: 0.16 })
  for (const [x, d] of [[a, 1], [b, -1]] as const) facing(y.of("serpPlank"), [[x, o.sill, -f], [x, o.sill, f + 0.04], [x, top, f + 0.04], [x, top, -f]], [d, 0, 0], [[0.02, 0], [0.07, 0], [0.07, o.height], [0.02, o.height]], [mul(TAR, 0.5), mul(TAR, 0.9), mul(TAR, 0.9), mul(TAR, 0.5)])
  timber(oak, [a, top + 0.01, 0], [b, top + 0.01, 0], T, 0.05, [0, -1, 0], mul(tone, 0.6), r, { ends: false })
  if (o.kind === "window") {
    baulk(oak, [a - 0.2, o.sill - 0.04, f * 0.5 + 0.08], [b + 0.2, o.sill - 0.04, f * 0.5 + 0.08], T * 0.5 + 0.2, 0.09, UP, (q, worn) => mul(own(q, worn), 1.1), r, { fine: 0.16 })
    const glass = y.of("wyrmGlass")
    const [cols, rows] = [4, 5]
    const [w, h] = [o.width / cols, o.height / rows]
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const [cx, cy] = [a + (i + 0.5) * w, o.sill + (j + 0.5) * h]
        const [tx, ty] = [r(-0.09, 0.09), r(-0.09, 0.09)]
        const q = (e: number, g: number): P3 => [cx + (e * w) / 2, cy + (g * h) / 2, -0.02 + (e * tx * w) / 2 + (g * ty * h) / 2]
        const k = r(0.3, 1.2)
        const u = Math.floor(r(0, 6))
        glass.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), [u, 0], [u + 1, 0], [u + 1, 1], [u, 1], grey(k))
      }
    for (let i = 0; i <= cols; i++) timber(oak, [a + i * w, o.sill, -0.01], [a + i * w, top, -0.01], i % 2 ? 0.022 : 0.05, i % 2 ? 0.045 : 0.09, OUT, mul(tone, 0.8), r, { ends: false, back: true })
    for (let j = 0; j <= rows; j++) timber(oak, [a, o.sill + j * h, -0.008], [b, o.sill + j * h, -0.008], j % rows ? 0.022 : 0.055, j % rows ? 0.045 : 0.09, OUT, mul(tone, 0.8), r, { ends: false, back: true })
    return
  }
  const [w, h] = [o.width - 0.03, o.height - 0.03]
  inFrame(ctx, M4(a + 0.02, 0, f - 0.05, (-(o.leaf ?? 0) * Math.PI) / 180), (q) => {
    const s = q.of("serpPlank")
    const c: P3 = [w / 2, 1.62, 0]
    const R = 0.15
    const n = 6
    for (let i = 0; i < n; i++) {
      const [u, wide] = [((i + 0.5) * w) / n, w / n]
      const own2 = r(0.8, 1.14)
      const t = (e: P3): P3 => mul(lerp3(TAR, RUBBED, 0.35 * Math.exp(-(((e[1] - 1.1) / 0.4) ** 2))), own2 * (0.5 + 0.5 * step(0, 0.7, e[1])) * (0.72 + 0.5 * lumps(e[0] * 3, e[1])))
      const cut = Math.abs(u - c[0]) < R + wide / 2 - 0.02
      for (const [lo, hi] of cut ? [[0.01, c[1] - R * 0.9], [c[1] + R * 0.9, h]] : [[0.01, h]]) board(s, [u, lo, -0.03], [u, hi, -0.03], wide - 0.004, 0.056, OUT, t, r, { back: true, seg: 0.4 })
    }
    for (const g of [0.3, 1.08, h - 0.3]) board(s, [0.03, g, 0.013], [w - 0.03, g, 0.013], 0.15, 0.034, OUT, mul(TAR, 1.15), r)
    for (const g of [0.3, h - 0.3]) {
      tube(q.of("wyrmIron"), [[0, g, 0.036], [w * 0.5, g, 0.036], [w * 0.86, g, 0.036]], (e) => [0.006, 0.032 - 0.018 * e] as P2, grey(1), { sides: 6, across: OUT })
      for (let u = 0.07; u < w * 0.8; u += 0.14) turned(q.of("wyrmIron"), [u, g, 0.041], [[0.014, 0], [0.011, 0.007], [0, 0.01]], grey(1.3), { axis: OUT, sides: 8 })
    }
    const brass = q.of("serpBrass")
    // The square the boards leave is closed with a plate, cut round.
    const hole = [w / n + 0.02, R * 0.9 + 0.03]
    s.sheet(48, 1, (u, v) => { const a = u * TAU; const [x, h] = [Math.cos(a), Math.sin(a)]; const k = v ? R + 0.01 : Math.min(hole[0] / Math.max(1e-6, Math.abs(x)), hole[1] / Math.max(1e-6, Math.abs(h))); return [c[0] + x * k, c[1] + h * k, 0.004] }, (u, v) => [(3.1 + 0.8 * u) / 13, v * 0.1], () => mul(TAR, 0.95))
    turned(brass, [c[0], c[1], -0.005], [[R + 0.055, 0], [R + 0.05, 0.03], [R + 0.03, 0.045], [R, 0.045], [R - 0.012, 0.03], [R - 0.012, -0.02]], grey(1), { axis: OUT, sides: 30 })
    for (let i = 0; i < 8; i++) { const t = (i / 8) * TAU; turned(brass, [c[0] + Math.cos(t) * (R + 0.026), c[1] + Math.sin(t) * (R + 0.026), 0.038], [[0.01, 0], [0.008, 0.007], [0, 0.009]], grey(1.3), { axis: OUT, sides: 8 }) }
    turned(q.of("wyrmGlass"), [c[0], c[1], -0.012], [[R, 0], [0, 0.012]], grey(1), { axis: OUT, sides: 26 })
    const g: P3 = [w - 0.13, 1.08, 0.05]
    turned(q.of("wyrmIron"), [g[0], g[1] + 0.06, 0.03], [[0.045, 0], [0.04, 0.008], [0.016, 0.012], [0.014, 0.026], [0, 0.028]], grey(1), { axis: OUT, sides: 14 })
    tube(q.of("wyrmIron"), Array.from({ length: 19 }, (_, i): P3 => [g[0] + Math.sin((i / 18) * TAU) * 0.062, g[1] + Math.cos((i / 18) * TAU) * 0.062, g[2]]), 0.0085, grey(1.2), { sides: 7, caps: false })
  })
  board(y.of("serpPlank"), [a, 0.012, 0], [b, 0.012, 0], T + 0.12, 0.05, UP, mul(RUBBED, 0.62), r, { ends: false })
}

// ── The great arch ───────────────────────────────────────────────────────────

// The opening onto the quay, ringed by a ship's frames: short curved timbers butted end to end in two courses, the joints
// of one over the middles of the other, bolted through. The square corners over it are boarded in.
const arch = defineBuilder(
  z.object({ width: num(1, 12).default(4.6), height: num(1, 12).default(4.2), depth: num(0.1, 3).default(0.56) }).strict(),
  (ctx, p) => {
    const y = new Yard(ctx)
    const r = ctx.rand
    const R = p.width / 2
    const cy = p.height - R
    const oak = y.of("serpOak")
    const iron = y.of("wyrmIron")
    const bend = Math.PI * R
    const total = bend + cy * 2
    // A point `d` metres along the line of the opening from the foot of its left side, pushed `q` out from it.
    const along = (d: number, q: number, w: number): [P3, P3] => {
      if (d < cy) return [[-R - q, d, w], [-1, 0, 0]]
      if (d > cy + bend) return [[R + q, total - d, w], [1, 0, 0]]
      const a = Math.PI - (d - cy) / R
      return [[Math.cos(a) * (R + q), cy + Math.sin(a) * (R + q), w], [Math.cos(a), Math.sin(a), 0]]
    }
    const course = (pieces: number, shift: number, q0: number, q1: number, w0: number, w1: number, tint: number) => {
      const ends = [0, ...Array.from({ length: pieces }, (_, i) => ((i + shift) / pieces) * total).filter((d) => d > 0.3 && d < total - 0.3), total]
      const ch = 0.022
      const ring: P2[] = [[q1, w0], [q0 + ch, w0], [q0, w0 + ch], [q0, (w0 + w1) / 2], [q0, w1 - ch], [q0 + ch, w1], [(q0 + q1) / 2, w1], [q1 - ch, w1], [q1, w1 - ch], [q1, w0]]
      const girth = ring.map((g, i) => (i ? Math.hypot(g[0] - ring[i - 1][0], g[1] - ring[i - 1][1]) : 0)).map(((t) => (d) => (t += d))(0))
      for (let i = 0; i + 1 < ends.length; i++) {
        const [a, b] = [ends[i] + 0.006, ends[i + 1] - 0.006]
        const n = Math.max(2, Math.round((b - a) / 0.11))
        const own = tint * r(0.82, 1.16)
        const [u0, v0, sit] = [r(0, 5), r(0, 5), r(-0.008, 0.008)]
        const m = ring.length - 1
        oak.sheet(m, n, (u, v) => {
          const g = ring[Math.round((1 - u) * m)]
          const chip = (lump(v * n * 0.8 + u0 * 9, g[0] * 30, g[1] * 30) - 0.5) * 0.014
          return along(lerp(a, b, v), g[0] + sit + chip, g[1])[0]
        }, (u, v) => [u0 + girth[Math.round((1 - u) * m)], v0 + lerp(a, b, v)], (u, v) => {
          const g = ring[Math.round((1 - u) * m)]
          const h = along(lerp(a, b, v), 0, 0)[0][1]
          const edge = g[0] === q0 || g[1] === w1 ? 1.25 : 0.95
          const seam = 0.45 + 0.55 * step(0, 0.03, Math.min(v, 1 - v) * (b - a))
          return mul([1.02, 0.94, 0.85], own * edge * seam * (0.42 + 0.58 * step(0, 0.6, h)) * (0.68 + 0.5 * lumps(v * n * 0.3 + u0, g[0] * 8, g[1] * 8)))
        })
        for (const d of [a + 0.14, b - 0.14]) for (const g of [0.3, 0.7]) {
          const [o] = along(d, lerp(q0, q1, g), w1)
          turned(iron, o, [[0.024, 0], [0.02, 0.01], [0, 0.016]], grey(1.4), { axis: OUT, sides: 10 })
        }
      }
    }
    const [back, face] = [-p.depth / 2, p.depth / 2]
    course(9, 0.5, 0, 0.4, back, face + 0.03, 1)
    course(8, 0, 0.09, 0.32, face + 0.02, face + 0.13, 1.18)
    // Corner boards: the wall's own upright planks, run in behind the ring.
    const nail = y.of("wyrmIron")
    for (const d of [-1, 1]) for (let k = 0, x = R + 0.06; x > 0.6; k++) {
      const wide = r(0.17, 0.25)
      const mid = x - wide / 2
      const foot = cy + Math.sqrt(Math.max(0, (R + 0.2) ** 2 - (mid + wide / 2) ** 2))
      if (p.height - foot > 0.03) {
        const own = r(0.8, 1.15)
        board(y.of("serpHull"), [d * mid, foot, p.depth / 2 - 0.034 + (k % 2) * 0.018], [d * mid, p.height + 0.02, p.depth / 2 - 0.034 + (k % 2) * 0.018], wide + (k % 2 ? 0.02 : -0.004), 0.034, OUT, (q) => mul(TAR, own * (0.6 + 0.5 * lumps(q[0] * 2, q[1] * 2))), r, { seg: 0.3, chamfer: 0.009, arris: 0.62, sides: [0.24, 0.24] })
        ctx.b.add(new THREE.BoxGeometry(1, 1, 1), ctx.mat("wyrmDark"), M4(d * mid, (foot + p.height) / 2, 0, 0, wide, p.height - foot, p.depth - 0.12))
      }
      x -= wide
    }
    // A sill of ship's timber, hollowed by traffic.
    board(y.of("serpFloor"), [-R, 0.004, 0], [R, 0.004, 0], p.depth + 0.1, 0.05, UP, (q) => mul([1.1, 0.9, 0.7], 0.7 + 0.4 * lumps(q[0] * 2, 3) - 0.2 * step(1.4, 2.2, Math.abs(q[0]))), r, { seg: 0.3 })
    band(nail, [0, -1, 0], 0.01, 0.01)
    y.pour()
  }
)

export const SERPENT = { serpentFloor: floor, serpentDeck: deck, serpentFrame: frame, serpentHull: hull, serpentArch: arch, ...SERPENT_FITTINGS }
