import * as THREE from "three"
import { z } from "zod"
import { M4, TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { surfaceGeometry } from "../kit/surface"
import { add, ball, grey, lerp, lerp3, mul, type P2, type P3, sub, timber, turned, unit, UP } from "./fair"
import { coilOf, cord } from "./quayships"
import { type BuildCtx, coord, defineBuilder, matName, num, vec3 } from "./types"
import { held, hold, seen } from "./wild"
import { at, band, board, bottle, candle, cask, clamp01, cross, curve, dish, flame, inFrame, jug, len, lump, lumps, mug, planked, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// What stands and hangs in the Silver Serpent as Opus 5.6 builds it (serpenthall.ts): the silver serpent over the bar,
// the carved sea map, panels of lamplit hide, ship's lanterns, net floats, tackle, and the bar with its stores.

const OUT: P3 = [0, 0, 1]
const X: P3 = [1, 0, 0]
const WOOD: P3 = [0.94, 0.85, 0.75]
const warm = (k: number, seed = 0) => (q: P3): P3 => mul(WOOD, k * (0.66 + 0.55 * lumps(q[0] * 3 + seed, q[1] * 3, q[2] * 3)))
const ring = (n: number, of: (a: number) => P3) => Array.from({ length: n + 1 }, (_, i) => of((i / n) * TAU))

// Three strands laid up into one rope, for mouldings and for what hangs heavy.
export function hawser(s: Soup, a: P3, b: P3, R: number, tone: P3 = [1, 1, 1], sag = 0) {
  const L = len(sub(b, a))
  const d = unit(sub(b, a))
  const n = Math.max(6, Math.round(L / (R * 0.95)))
  const p = unit(cross(Math.abs(d[1]) > 0.9 ? X : UP, d))
  const q = cross(d, p)
  for (let k = 0; k < 3; k++) {
    const pts = Array.from({ length: n + 1 }, (_, i): P3 => {
      const f = i / n
      const t = (f * L) / (R * 5.4) * TAU + (k * TAU) / 3
      const o = add(lerp3(a, b, f), UP, -sag * 4 * f * (1 - f))
      return add(add(o, p, Math.cos(t) * R * 0.52), q, Math.sin(t) * R * 0.52)
    })
    tube(s, pts, R * 0.56, (_, t) => mul(tone, 0.72 + 0.4 * Math.max(0, Math.sin(t))), { sides: 5, caps: false })
  }
}
// A pulley block in its iron strop, hanging from `o`.
function block(y: Yard, o: P3, k: number) {
  turned(y.of("serpOak"), add(o, UP, -0.2 * k), [[0, 0], [0.05 * k, 0.012 * k], [0.072 * k, 0.05 * k], [0.075 * k, 0.09 * k], [0.06 * k, 0.14 * k], [0, 0.16 * k]], (f) => mul(WOOD, 0.8 + 0.5 * f), { sides: 14, squash: 0.62 })
  tube(y.of("wyrmIron"), [add(o, UP, 0.01), add(o, [0, -0.05 * k, 0.05 * k]), add(o, [0, -0.2 * k, 0.05 * k]), add(o, [0, -0.23 * k, 0]), add(o, [0, -0.2 * k, -0.05 * k]), add(o, [0, -0.05 * k, -0.05 * k]), add(o, UP, 0.01)], 0.007 * k, grey(1), { sides: 5, caps: false })
}

// ── The carved sea map ───────────────────────────────────────────────────────

// Four of a ship's bottom planks, carved across and oiled, in a frame lashed with rope. It hangs off the wall by a
// hand's depth on ledges, and the lower ledge holds the candles that light it.
const map = defineBuilder(z.object({ width: num(1, 12).default(5.6), height: num(0.5, 6).default(3.15), candles: z.array(num(-6, 6)).max(16).default([]) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const [W, H] = [p.width, p.height]
  const s = y.of("serpMap")
  const cuts = [0, 0.262, 0.506, 0.757, 1]
  for (let i = 0; i < 4; i++) {
    const [a, b] = [cuts[i] * H + 0.004, cuts[i + 1] * H - 0.004]
    const [stand, lean] = [0.1 + r(-0.012, 0.012), r(-0.014, 0.014)]
    const [nu, nv] = [80, 16]
    s.sheet(nu, nv, (u, v) => {
      // Cupped across its width, its long edges rounded over.
      const e = Math.min(v, 1 - v)
      const dip = 0.02 * (1 - step(0, 0.05, e)) + 0.008 * Math.sin(v * Math.PI)
      return [(u - 0.5) * W, lerp(a, b, v), stand + lean * (u - 0.5) - dip + 0.004 * lumps(u * 9, v * 2, i)]
    }, (u, v) => [u, lerp(a, b, v) / H], (u, v) => grey(1.75 * (0.78 + 0.34 * lumps(u * 6, v * 1.4 + i * 3, 2)) * (0.4 + 0.6 * step(0, 0.045, Math.min(v, 1 - v))) * (0.55 + 0.45 * step(0, 0.035, Math.min(u, 1 - u)))))
  }
  ctx.b.add(new THREE.BoxGeometry(1, 1, 1), ctx.mat("wyrmDark"), M4(0, H / 2, 0.04, 0, W, H, 0.07))
  const oak = y.of("serpOak")
  const iron = y.of("wyrmIron")
  for (const h of [-0.09, H + 0.09]) timber(oak, [-W / 2 - 0.2, h, 0.1], [W / 2 + 0.2, h, 0.1], 0.19, 0.2, OUT, mul(WOOD, r(0.85, 1.05)), r, { hewn: true, back: true })
  for (const x of [-W / 2 - 0.09, W / 2 + 0.09]) timber(oak, [x, -0.1, 0.1], [x, H + 0.1, 0.1], 0.19, 0.18, OUT, mul(WOOD, r(0.85, 1.05)), r, { hewn: true })
  for (const [a, b] of [[[-W / 2, 0, 0.17], [W / 2, 0, 0.17]], [[-W / 2, H, 0.17], [W / 2, H, 0.17]], [[-W / 2, 0, 0.17], [-W / 2, H, 0.17]], [[W / 2, 0, 0.17], [W / 2, H, 0.17]]] as [P3, P3][]) hawser(y.of("quayRope"), a, b, 0.024, [1.05, 0.95, 0.8])
  // Bronze corners, let in and riveted.
  for (const sx of [-1, 1]) for (const h of [-0.09, H + 0.09]) {
    const o: P3 = [sx * (W / 2 + 0.09), h, 0.205]
    timber(y.of("serpBrass"), add(o, X, -0.13), add(o, X, 0.13), 0.13, 0.012, OUT, grey(0.9), r, {})
    timber(y.of("serpBrass"), add(o, UP, -0.13), add(o, UP, 0.13), 0.13, 0.014, OUT, grey(0.9), r, {})
    for (const [dx, dy] of [[-0.1, 0], [0.1, 0], [0, 0.1], [0, -0.1]]) turned(iron, add(o, [dx, dy, 0.006]), [[0.014, 0], [0.01, 0.007], [0, 0.009]], grey(1.2), { axis: OUT, sides: 8 })
  }
  // The ledge, and what has been burnt on it.
  board(y.of("serpPlank"), [-W / 2 - 0.05, -0.2, 0.2], [W / 2 + 0.05, -0.2, 0.2], 0.2, 0.045, UP, (q) => mul([1.15, 0.97, 0.78], 0.7 + 0.5 * lumps(q[0] * 2, 3)), r, { back: true, seg: 0.4 })
  for (let x = -W / 2 + 0.3; x < W / 2; x += 1.25) timber(oak, [x, -0.42, 0.06], [x, -0.23, 0.22], 0.07, 0.05, [0, -0.6, 0.8], mul(WOOD, 0.8), r, { back: true })
  for (const x of p.candles) for (let i = 0; i < 2 + Math.floor(r(0, 2)); i++) candle(y, ctx, [x + (i - 1) * 0.07 + r(-0.01, 0.01), -0.178, 0.22 + r(-0.03, 0.03)], r, { high: r(0.05, 0.17), thick: r(0.018, 0.027), halo: i ? 0 : 0.42 })
  y.pour()
})

// ── Lamplit hide ─────────────────────────────────────────────────────────────

// A painted hide nailed over a few boards, dried hard at the edges and come off its nails at the corners. `hung` stands
// it off a post on two battens.
const amber = defineBuilder(z.object({ picture: matName, width: num(0.2, 4), height: num(0.2, 4), depth: num(0.02, 0.6).default(0.14), hung: num(0, 2).default(0) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const [W, H, D] = [p.width, p.height, p.depth]
  const back = D - 0.045
  for (let i = 0; i < 5; i++) { const x = ((i + 0.5) / 5 - 0.5) * (W - 0.05); board(y.of("serpPlank"), [x, r(-0.03, 0.05), back], [x, H + r(-0.05, 0.03), back], (W - 0.05) / 5 - r(0.004, 0.012), 0.024, OUT, mul(WOOD, r(0.75, 1.1)), r, { back: true, chamfer: 0.006 }) }
  for (const f of [0.16, 0.84]) timber(y.of("serpOak"), [-W * 0.47, H * f, (back - 0.012) / 2], [W * 0.47, H * f, (back - 0.012) / 2], 0.09, back - 0.012, OUT, WOOD, r, { hewn: true, back: true })
  const k = r(0, 40)
  const loose = [r(0.5, 1), r(0.25, 0.7), r(0.3, 0.8), r(0.6, 1)]
  // How far each spot has lifted: most at the corners, a little between nails.
  const lift = (u: number, v: number) => { let c = 0; for (const [i, [a, b]] of ([[0, 0], [1, 0], [0, 1], [1, 1]] as P2[]).entries()) c = Math.max(c, loose[i] * step(0.24, 0, Math.hypot((u - a) * W, (v - b) * H))); return c }
  const spot = (u: number, v: number, q = 0): P3 => {
    const c = lift(u, v)
    const [e, g] = [0.012 * Math.sin(v * 17 + k) + 0.022 * (lumps(v * 7 + k, u > 0.5 ? 3 : 8) - 0.5), 0.01 * Math.sin(u * 13 + k) + 0.024 * (lumps(u * 6 + k, v > 0.5 ? 5 : 1) - 0.5)]
    const [x, h] = [(u - 0.5) * (W + 0.03) + (u - 0.5) * 2 * e - (u - 0.5) * 2 * c * 0.045, v * H + (v - 0.5) * 2 * g - (v - 0.5) * 2 * c * 0.04]
    return [x, h, D - 0.022 + 0.07 * c ** 1.4 + 0.009 * Math.abs(Math.sin(u * Math.PI * 4)) * Math.abs(Math.sin(v * Math.PI * 5)) + 0.006 * lumps(u * 5, v * 6, k) - q]
  }
  const grime = (u: number, v: number) => (0.5 + 0.5 * step(0, 0.09, Math.min(u, 1 - u, v, 1 - v))) * (0.72 + 0.42 * lumps(u * 3 + k, v * 4))
  y.of(p.picture).sheet(26, 30, (u, v) => spot(u, v), (u, v) => [0.08 + u * 0.84, 0.05 + v * 0.9], (u, v) => grey(grime(u, v)))
  y.of("wyrmGoods").sheet(26, 30, (u, v) => spot(1 - u, v, 0.004), (u, v) => [u * W, v * H], (u, v) => mul([0.42, 0.26, 0.13], grime(u, v)))
  const iron = y.of("wyrmIron")
  for (let i = 0; i < 5; i++) for (const e of [0.035, 0.965]) for (const [u, v] of [[(i + 0.6) / 5.2, e], [e, (i + 0.6) / 5.2]]) { const o = spot(u, v); if (lift(u, v) < 0.3) turned(iron, add(o, OUT, 0.001), [[0.012, 0], [0.009, 0.005], [0, 0.007]], grey(1.5), { axis: OUT, sides: 8 }) }
  y.pour()
})

// ── The silver serpent ───────────────────────────────────────────────────────

const blend = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
const carve = (a: number, b: number, k: number) => -blend(-a, b, k)
const rod = (p: P3, a: P3, b: P3, ra: number, rb: number, flat: P3 = [1, 1, 1]) => {
  const d = sub(b, a)
  const t = clamp01(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))
  const q = sub(p, add(a, d, t))
  return (Math.hypot(q[0] / flat[0], q[1] / flat[1], q[2] / flat[2]) - lerp(ra, rb, t)) * Math.min(...flat)
}
// The head looks along x, half a metre from nape to nose.
const headShape = (() => {
  let made: THREE.BufferGeometry | null = null
  return () => {
    if (made) return made
    const field = (x: number, yy: number, zed: number) => {
      const p: P3 = [x, yy, Math.abs(zed)]
      let d = rod(p, [-0.34, -0.03, 0], [-0.08, 0.0, 0], 0.118, 0.112, [1, 1, 0.94])
      d = blend(d, rod(p, [-0.06, 0.02, 0], [0.09, 0.03, 0], 0.112, 0.09, [1, 0.9, 1]), 0.06)
      d = blend(d, rod(p, [0.08, 0.025, 0], [0.36, -0.008, 0], 0.082, 0.05, [1, 0.72, 1]), 0.05)
      d = blend(d, rod(p, [0.355, 0.022, 0.024], [0.375, 0.018, 0.024], 0.03, 0.022), 0.025)
      d = blend(d, rod(p, [0.02, 0.1, 0.05], [0.2, 0.062, 0.058], 0.03, 0.013), 0.025)
      d = blend(d, rod(p, [0.1, 0.075, 0], [0.33, 0.035, 0], 0.016, 0.01), 0.03)
      // The lower jaw, dropped, and the hinge it swings on.
      d = blend(d, rod(p, [-0.02, -0.055, 0.055], [0.02, -0.05, 0.05], 0.062, 0.05), 0.04)
      d = blend(d, rod(p, [0.0, -0.085, 0], [0.3, -0.19, 0], 0.07, 0.036, [1, 0.6, 1]), 0.028)
      d = blend(d, rod(p, [0.29, -0.2, 0], [0.31, -0.24, 0], 0.02, 0.006), 0.03)
      d = carve(d, rod(p, [0.128, 0.052, 0.09], [0.15, 0.05, 0.095], 0.03, 0.026), 0.014)
      d = carve(d, rod(p, [0.392, 0.03, 0.03], [0.41, 0.02, 0.04], 0.011, 0.009), 0.01)
      d = carve(d, rod(p, [0.1, -0.075, 0], [0.33, -0.1, 0], 0.028, 0.045, [1, 0.7, 1.1]), 0.012)
      // Plates over the brow and cheek.
      const plate = Math.abs(((x * 21 + Math.abs(zed) * 9) % 1) - 0.5) - 0.5
      return d + plate * 0.004 * step(0.2, -0.05, x) + (lumps(x * 30, yy * 30, zed * 30) - 0.5) * 0.004
    }
    made = surfaceGeometry(field, [-0.36, -0.27, -0.17], [0.44, 0.17, 0.17], 0.0098)
    const g = made.index ? made.toNonIndexed() : made
    const [P, N] = [g.attributes.position, g.attributes.normal]
    const [uv, c] = [new Float32Array(P.count * 2), new Float32Array(P.count * 3)]
    for (let i = 0; i < P.count; i++) {
      const [x, yy, zed] = [P.getX(i), P.getY(i), P.getZ(i)]
      uv.set(Math.abs(N.getY(i)) > 0.7 ? [x, zed] : [x, yy], i * 2)
      const mouth = step(0.09, 0.02, Math.abs(yy + 0.075 + (x - 0.1) * 0.12)) * step(0.02, 0.1, x) * step(0.075, 0.03, Math.abs(zed))
      const eye = step(0.05, 0.03, Math.hypot(x - 0.14, yy - 0.052, Math.abs(zed) - 0.08))
      const k = (0.62 + 0.5 * lumps(x * 14, yy * 14, zed * 14)) * (0.72 + 0.4 * clamp01(N.getY(i) + 0.3)) * (1 - 0.72 * mouth) * (1 - 0.7 * eye)
      c.set(mul([1, 1, 1.02], k * 1.15), i * 3)
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
    g.setAttribute("color", new THREE.BufferAttribute(c, 3))
    made = g
    return g
  }
})()

const sign = defineBuilder(z.object({ width: num(1, 12).default(4.6), height: num(0.4, 4).default(1.3) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const [W, H] = [p.width, p.height]
  // The board: a red-brown transom out of the same ship, its paint worn to the wood.
  const paint = y.of("serpPaint")
  for (let i = 0; i < 5; i++) {
    const h = -H / 2 + ((i + 0.5) * H) / 5
    const own = r(0.85, 1.15)
    board(paint, [-W / 2, h, 0.02 + r(-0.005, 0.005)], [W / 2, h, 0.02], H / 5 - 0.007, 0.05, OUT, (q) => {
      const bare = step(0.52, 0.7, lumps(q[0] * 1.9 + i, q[1] * 7, 5))
      const near = 0.55 + 0.45 * step(0, 0.16, Math.min(W / 2 - Math.abs(q[0]), H / 2 - Math.abs(q[1])))
      return mul(lerp3([0.72, 0.3, 0.2], [1, 0.8, 0.62], bare * 0.8), near * own * (0.6 + 0.55 * lumps(q[0] * 1.3, q[1] * 4, i)))
    }, r, { seg: 0.16, chamfer: 0.012, arris: 0.5 })
  }
  const oak = y.of("serpOak")
  for (const k of [-1, 1]) {
    timber(oak, [-W / 2 - 0.07, (k * H) / 2, 0.07], [W / 2 + 0.07, (k * H) / 2, 0.07], 0.12, 0.17, OUT, mul(WOOD, 1.7), r, { hewn: true, back: true })
    timber(oak, [(k * W) / 2, -H / 2, 0.065], [(k * W) / 2, H / 2, 0.065], 0.13, 0.15, OUT, mul(WOOD, 1.6), r, { hewn: true })
    for (const e of [-1, 1]) for (const a of [0, 0.08]) turned(y.of("wyrmIron"), [e * (W / 2 - a), (k * H) / 2, 0.156], [[0.02, 0], [0.016, 0.008], [0, 0.012]], grey(1.4), { axis: OUT, sides: 9 })
    hawser(y.of("quayRope"), [-W / 2 + 0.06, k * (H / 2 - 0.08), 0.075], [W / 2 - 0.06, k * (H / 2 - 0.08), 0.075], 0.022, [1.1, 0.94, 0.72])
  }

  // Its line, tail to nape: up over a hump, once round in a coil, and rearing at the end to look out over the room.
  const line = curve([
    [2.14, 0.4, 0.07], [2.1, 0.12, 0.09], [1.86, -0.18, 0.11], [1.56, -0.12, 0.13], [1.32, 0.16, 0.14], [0.98, 0.33, 0.15], [0.66, 0.12, 0.15], [0.46, -0.2, 0.15], [0.12, -0.36, 0.15],
    [-0.24, -0.22, 0.16], [-0.34, 0.12, 0.18], [-0.06, 0.38, 0.22], [0.28, 0.3, 0.29], [0.38, -0.02, 0.36], [0.1, -0.28, 0.4], [-0.32, -0.34, 0.38], [-0.76, -0.28, 0.32], [-1.08, -0.04, 0.28], [-1.12, 0.26, 0.28], [-1.3, 0.44, 0.32], [-1.52, 0.4, 0.4],
  ] as P3[], 620)
  const n = line.length - 1
  const run = [0]
  for (let i = 1; i <= n; i++) run.push(run[i - 1] + len(sub(line[i], line[i - 1])))
  const girth = (f: number) => 0.012 + 0.118 * step(0, 0.5, f) ** 0.8 * (1 - 0.13 * step(0.72, 1, f))
  const ways = line.map((_, i) => unit(sub(line[Math.min(n, i + 2)], line[Math.max(0, i - 2)])))
  const backs = ways.map((t) => { const b = unit(cross(t, OUT)); return b })
  const outs = ways.map((t, i) => cross(backs[i], t))
  const metal = y.of("serpSilver")
  // Its scales are in the picture and its slopes, eight across: sixteen go round it, square however thick it is there.
  const rows = [0]
  for (let i = 1; i <= n; i++) rows.push(rows[i - 1] + ((run[i] - run[i - 1]) * 16) / (TAU * Math.max(0.045, girth(i / n)) * 0.92))
  const sides = 26
  // Laid over the half of it the room can see: from behind the back, round its flank, to under the belly.
  const turnOf = (u: number) => lerp(0.6, -0.1, u)
  y.of("serpScale").sheet(sides, n, (u, v) => {
    const i = Math.round(v * n)
    const a = turnOf(u)
    const q = girth(i / n) * (1.03 + 0.012 * Math.sin(rows[i] * TAU * 0.5))
    return add(add(line[i], backs[i], Math.cos(a * TAU) * q), outs[i], Math.sin(a * TAU) * q)
  }, (u, v) => [(turnOf(u) * 16) / 8, rows[Math.round(v * n)] / 8], (u, v) => {
    const i = Math.round(v * n)
    const a = turnOf(u)
    // Bright along the flank, sooted under the belly and down the root of the fin.
    const under = step(0.26, 0.5, Math.abs(a - 0.02))
    return mul([1, 1, 1.03], (0.86 + 0.5 * lumps(run[i] * 3, a * 4)) * (1 - 0.6 * under) * (0.7 + 0.3 * step(0, 0.09, Math.abs(a))))
  })
  // The fin down its back: spines with a torn web between them.
  const fin = y.of("serpFin")
  const reach = (f: number) => 0.2 * step(0.06, 0.3, f) * (1 - 0.35 * step(0.82, 1, f)) + 0.02
  const root = (i: number) => add(line[i], backs[i], girth(i / n) * 0.96)
  const every = 11
  const tips: P3[] = []
  const roots: number[] = []
  for (let i = Math.round(n * 0.05); i < n - 4; i += every) {
    const f = i / n
    const h = reach(f) * r(0.82, 1.12)
    const tip = add(add(add(root(i), backs[i], h), ways[i], -h * 0.62), outs[i], r(-0.012, 0.012))
    const mid = add(add(root(i), backs[i], h * 0.58), ways[i], -h * 0.2)
    tube(metal, curve([add(root(i), backs[i], -0.012), mid, tip], 7), (q) => (0.0085 + 0.012 * f) * (1 - q) + 0.0012, (q) => grey(0.7 + 0.65 * q), { sides: 6 })
    tips.push(tip)
    roots.push(i)
  }
  for (let k = 0; k + 1 < tips.length; k++) {
    const [i, j] = [roots[k], roots[k + 1]]
    const cut = r(0.42, 0.66)
    const edge = (u: number): P3 => { const c = lerp3(lerp3(root(i), tips[k], 0.9), lerp3(root(j), tips[k + 1], 0.9), u); const low = lerp3(root(i), root(j), u); return lerp3(low, c, 1 - (1 - cut) * Math.sin(u * Math.PI) ** 0.7) }
    fin.sheet(5, 4, (u, v) => lerp3(lerp3(root(i), root(j), u), edge(u), v), (u, v) => [u * 0.1, v * 0.2], (u, v) => grey((0.45 + 0.6 * v) * (0.8 + 0.3 * Math.abs(Math.sin(u * Math.PI)))))
  }
  // A leaf-shaped fluke at the tail.
  for (const k of [-1, 0, 1]) { const o = line[0]; const d = unit(add(mul(ways[0], -1), backs[0], k * 0.75)); tube(metal, curve([o, add(o, d, 0.12), add(add(o, d, 0.26), backs[0], k * 0.05)], 8), (q) => [0.045 * Math.sin(Math.min(1, q * 1.1 + 0.1) * Math.PI) + 0.002, 0.007] as P2, (q) => grey(0.6 + 0.5 * q), { sides: 8, across: unit(cross(d, OUT)) }) }

  // The head, turned a little out of the wall.
  const nape = line[n]
  const F = unit([-0.82, -0.2, 0.54])
  const S = unit(cross(F, UP))
  const U = cross(S, F)
  const frame = new THREE.Matrix4().makeBasis(new THREE.Vector3(...F), new THREE.Vector3(...U), new THREE.Vector3(...S))
  frame.setPosition(...add(nape, F, 0.17))
  ctx.b.add(headShape(), ctx.mat("serpSilver"), frame, { uv: "keep" })
  inFrame(ctx, frame, (q) => {
    const s = q.of("serpSilver")
    const bone = q.of("serpFang")
    const web = q.of("serpFin")
    for (const e of [-1, 1]) {
      turned(q.of("serpEye"), [0.138, 0.052, e * 0.068], ball(0.021, 0.021, 7), grey(1), { sides: 14 })
      // Horns laid back off the brow, and a lesser pair under them.
      tube(s, curve([[-0.0, 0.085, e * 0.055], [-0.1, 0.16, e * 0.085], [-0.24, 0.2, e * 0.12], [-0.38, 0.29, e * 0.13]], 22), (f) => 0.027 * (1 - f) ** 0.8 * (1 + 0.1 * Math.sin(f * 70)) + 0.002, (f) => grey(0.62 + 0.6 * f + 0.16 * Math.sin(f * 70)), { sides: 10 })
      tube(s, curve([[-0.05, 0.02, e * 0.1], [-0.14, 0.05, e * 0.155], [-0.25, 0.04, e * 0.185]], 12), (f) => 0.017 * (1 - f) + 0.0015, (f) => grey(0.7 + 0.5 * f), { sides: 8 })
      // Ear fins: rays with a web, held open.
      const base: P3 = [-0.075, -0.02, e * 0.1]
      const rays = [0.55, 0.22, -0.12, -0.48].map((t, i): P3 => add(base, unit([-0.72, Math.sin(t) * 1.05, e * 0.62]), [0.2, 0.25, 0.24, 0.17][i]))
      for (const t of rays) tube(s, curve([base, add(lerp3(base, t, 0.55), [0, 0, e * 0.016]), t], 7), (f) => 0.0095 * (1 - f) + 0.0014, (f) => grey(0.7 + 0.5 * f), { sides: 6 })
      for (let i = 0; i + 1 < rays.length; i++) web.sheet(5, 5, (u, v) => lerp3(base, lerp3(rays[i], rays[i + 1], u), v * (0.96 - 0.24 * Math.sin(u * Math.PI))), (u, v) => [u * 0.1, v * 0.2], (_, v) => grey(0.4 + 0.65 * v))
      // Teeth: fangs in front, the rest smaller to the hinge.
      for (let i = 0; i < 7; i++) {
        const f = i / 6
        const [x, w] = [lerp(0.352, 0.13, f), lerp(0.03, 0.062, f)]
        const big = i === 1 ? 0.062 : i === 0 ? 0.034 : 0.036 - 0.02 * f
        turned(bone, [x, lerp(-0.026, -0.018, f), e * w], [[0.0085, 0.008], [0.0075, -big * 0.35], [0.004, -big * 0.75], [0.0004, -big]], (g) => grey(0.8 + 0.3 * g), { sides: 7 })
        const low = i === 1 ? 0.052 : 0.03 - 0.014 * f
        turned(bone, [x - 0.045, lerp(-0.168, -0.092, f), e * w * 0.92], [[0.0075, -0.008], [0.0065, low * 0.35], [0.0035, low * 0.75], [0.0004, low]], (g) => grey(0.8 + 0.3 * g), { sides: 7 })
      }
      // Barbels off the chin.
      tube(s, curve([[0.24, -0.19, e * 0.03], [0.2, -0.25, e * 0.05], [0.12, -0.27, e * 0.065], [0.07, -0.235, e * 0.07]], 12), (f) => 0.0075 * (1 - f) + 0.001, grey(1), { sides: 6 })
      tube(q.of("serpTongue"), curve([[0.2, -0.105, 0], [0.34, -0.108, 0], [0.42, -0.08, e * 0.012], [0.47, -0.092, e * 0.04]], 12), (f) => 0.009 * (1 - f * 0.75), [1, 0.28, 0.2], { sides: 6 })
    }
  })

  // The sea it swims in: two rows of breakers cut out of plank, green gone to verdigris, silvered along the crest.
  for (const [row, depth, base, tall] of [[0, 0.24, -H / 2 + 0.02, 0.27], [1, 0.46, -H / 2 - 0.05, 0.22]] as const) {
    const count = 11
    const wide = (W - 0.1) / count
    for (let i = 0; i < count; i++) {
      const x0 = -W / 2 + 0.05 + i * wide + (row ? wide * 0.4 : 0)
      if (x0 + wide > W / 2) continue
      const k = r(0.88, 1.12)
      // The back of the wave climbs to a lip, which rolls over toward the head.
      const crest = curve([[x0 + wide * 1.25, base + tall * 0.12, depth], [x0 + wide * 0.8, base + tall * 0.34 * k, depth], [x0 + wide * 0.42, base + tall * 0.86 * k, depth + 0.02], [x0 + wide * 0.1, base + tall * k, depth + 0.04], [x0 - wide * 0.12, base + tall * 0.78 * k, depth + 0.05], [x0 - wide * 0.02, base + tall * 0.6 * k, depth + 0.045], [x0 + wide * 0.12, base + tall * 0.7 * k, depth + 0.035]] as P3[], 24)
      tube(metal, crest, (f) => 0.0125 * Math.sin(Math.min(1, f * 1.2 + 0.12) * Math.PI) ** 0.5 + 0.003, (f) => grey(0.55 + 0.5 * f), { sides: 7 })
      // Beaten out of the same silver: a belly bulged toward the room, fluted the way the water runs, dark in the hollows.
      const flute = (u: number, v: number) => Math.sin((u * 1.5 + v * 1.1) * TAU * 1.6)
      metal.sheet(24, 10, (u, v) => {
        const g = (1 - u) * 12
        const c = lerp3(crest[Math.floor(g)], crest[Math.min(12, Math.floor(g) + 1)], g % 1)
        return add(lerp3([c[0], base - 0.02, depth - 0.01], c, v), OUT, Math.sin(v * Math.PI) * (0.034 + 0.008 * flute(u, v)))
      }, (u, v) => [x0 + u * wide * 1.2, v * tall], (u, v) => mul([0.86, 0.96, 1], (0.16 + 0.5 * v) * (0.72 + 0.3 * flute(u, v)) * (0.75 + 0.45 * lumps(u * 5, v * 5, i))))
      for (const t of [0.35, 0.62]) tube(metal, curve([[x0 + wide * 1.1, base + tall * 0.05, depth + 0.012], [x0 + wide * 0.62, base + tall * 0.42 * t * 1.6 * k, depth + 0.016], [x0 + wide * 0.24, base + tall * 0.95 * t * k, depth + 0.024]] as P3[], 9), 0.004, grey(0.6), { sides: 5 })
    }
  }
  y.pour()
})

// ── Lamps ────────────────────────────────────────────────────────────────────

// A ship's lantern: six lights of horn in a brass cage, a domed cap with a chimney, and a ring to carry it by. It hangs
// from `drop` metres of rope or on an arm off what is behind it.
function lamp(y: Yard, ctx: BuildCtx, k: number, lit = true) {
  const brass = y.of("serpBrass")
  const [R, H, n] = [0.082 * k, 0.21 * k, 6]
  const turn = { sides: n, phase: Math.PI / n }
  turned(brass, [0, 0, 0], [[0, -0.018 * k], [R * 0.5, -0.016 * k], [R * 0.62, 0], [R * 1.22, 0.004 * k], [R * 1.26, 0.016 * k], [R * 1.08, 0.032 * k], [0, 0.032 * k]], grey(1), turn)
  const spot = (i: number, h: number, q = R): P3 => { const a = Math.PI / n + (i * TAU) / n; return [Math.cos(a) * q, h, Math.sin(a) * q] }
  for (let i = 0; i < n; i++) {
    const [top, foot] = [0.032 * k + H, 0.032 * k]
    tube(brass, [spot(i, foot), spot(i, top, R * 1.12)], 0.0066 * k, grey(1), { sides: 5, caps: false })
    const pane = y.of(lit ? "wyrmHorn" : "wyrmHornCold")
    const [a, b] = [spot(i + 1, foot, R * 0.97), spot(i, foot, R * 0.97)]
    const [c, d] = [spot(i + 1, top, R * 1.08), spot(i, top, R * 1.08)]
    pane.sheet(1, 5, (u, v) => lerp3(lerp3(a, b, u), lerp3(c, d, u), v), (u, v) => [u, v], (_, v) => mul([1, 0.66, 0.3], 0.55 + 0.9 * Math.exp(-(((v - 0.34) / 0.3) ** 2))))
    // The guard wires cross each light.
    for (const f of [0.34, 0.7]) tube(brass, [lerp3(spot(i, foot), spot(i, top, R * 1.12), f), lerp3(spot(i + 1, foot), spot(i + 1, top, R * 1.12), f)], 0.0036 * k, grey(0.9), { sides: 4, caps: false })
  }
  const lid = 0.032 * k + H
  turned(brass, [0, lid, 0], [[R * 1.36, 0], [R * 1.36, 0.01 * k], [R * 1.12, 0.026 * k], [R * 0.98, 0.062 * k], [R * 0.62, 0.09 * k], [R * 0.4, 0.096 * k], [R * 0.4, 0.13 * k], [R * 0.58, 0.136 * k], [R * 0.5, 0.152 * k], [0, 0.168 * k]], (f) => grey(f > 0.7 ? 0.5 : 1), { sides: 18 })
  const top = lid + 0.168 * k
  tube(brass, ring(14, (a) => [Math.sin(a) * 0.036 * k, top + 0.026 * k - Math.cos(a) * 0.036 * k, 0]), 0.005 * k, grey(1), { sides: 5, caps: false })
  turned(y.of("wyrmWax"), [0, 0.034 * k, 0], [[0.02 * k, 0], [0.019 * k, 0.05 * k], [0, 0.052 * k]], [1.15, 0.95, 0.66], { sides: 9 })
  if (lit) flame(ctx, [0, 0.084 * k, 0], 0.075 * k, 0.6 * k)
  return top + 0.05 * k
}
const lantern = defineBuilder(z.object({ drop: num(0, 6).default(0), arm: num(0, 2).default(0), size: num(0.3, 3).default(1), lit: z.boolean().default(true) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const top = lamp(y, ctx, p.size, p.lit)
  if (p.drop > top + 0.05) hawser(y.of("quayRope"), [0, top - 0.01, 0], [0, p.drop, 0], 0.011)
  if (p.arm) {
    const iron = y.of("wyrmIron")
    tube(iron, curve([[0, top + 0.05, -p.arm], [0, top + 0.075, -p.arm * 0.4], [0, top + 0.05, 0], [0, top + 0.012, 0.012]], 9), [0.013, 0.009], grey(1), { sides: 6 })
    tube(iron, curve([[0, top - 0.12, -p.arm], [0, top - 0.05, -p.arm * 0.7], [0, top + 0.06, -p.arm * 0.35]], 7), 0.0075, grey(1), { sides: 6 })
    timber(iron, [0, top - 0.16, -p.arm + 0.004], [0, top + 0.1, -p.arm + 0.004], 0.05, 0.012, OUT, grey(1), ctx.rand, {})
  }
  y.pour()
})

// Fishermen's glass floats in their nets, strung on a line, some with a candle end in them.
function float(y: Yard, ctx: BuildCtx, o: P3, R: number, lit: boolean, r: Rand) {
  turned(y.of(lit ? "serpGlobe" : "serpFloat"), add(o, UP, -R), ball(R, R, 9), (f) => (lit ? mul([1, 0.72, 0.36], 1.15 - 0.5 * f) : mul(r.pick([[0.5, 0.95, 0.75], [0.55, 0.8, 1], [0.8, 0.95, 0.6]] as P3[]), 0.8)), { sides: 16 })
  if (lit) flame(ctx, add(o, UP, -R * 0.4), R * 0.7, R * 6)
  const rope = y.of("quayRope")
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    for (const k of [-1, 1]) tube(rope, Array.from({ length: 9 }, (_, j): P3 => { const f = j / 8; const [b, q] = [a + k * f * 1.05, Math.sin(f * Math.PI) * R * 1.035]; return [o[0] + Math.cos(b) * q, o[1] - Math.cos(f * Math.PI) * R * 1.035, o[2] + Math.sin(b) * q] }), 0.0038, grey(0.9), { sides: 4, caps: false })
  }
  turned(rope, add(o, UP, R * 0.97), [[0.016, 0], [0.02, 0.012], [0.012, 0.03], [0.006, 0.05]], grey(0.85), { sides: 7 })
}
const floats = defineBuilder(z.object({ points: z.array(vec3).min(2).max(12), sag: num(0, 2).default(0.18), radius: num(0.02, 0.4).default(0.075), count: z.number().int().min(1).max(8).default(3), lit: num(0, 1).default(0.7) }).strict(), (ctx, p) => {
  const y = new Yard(seen(ctx))
  const r = ctx.rand
  for (let i = 0; i + 1 < p.points.length; i++) {
    const [a, b] = [p.points[i], p.points[i + 1]] as P3[]
    cord(y.of("quayRope"), a, b, 0.007, p.sag)
    for (let k = 0; k < p.count; k++) {
      const f = (k + 0.5 + r(-0.16, 0.16)) / p.count
      const R = p.radius * r(0.75, 1.25)
      const o = add(add(lerp3(a, b, f), UP, -p.sag * 4 * f * (1 - f)), UP, -R - 0.05)
      float(y, ctx, o, R, r() < p.lit, r)
    }
  }
  y.pour()
})

// A ship's helm. Flat in the plane of x and z, its handles running out past the rim.
function helm(y: Yard, R: number, r: Rand, spokes = 8) {
  const oak = y.of("serpHelm")
  const brass = y.of("serpBrass")
  const tone = (q: P3): P3 => mul([1.4, 0.78, 0.58], 0.7 + 0.5 * lumps(q[0] * 6, q[1] * 6, q[2] * 6))
  const parts = 16
  for (const [q, w, t] of [[R, 0.1, 0.066], [R * 0.72, 0.045, 0.05]]) for (let i = 0; i < parts; i++) {
    const [a, b] = [(i / parts) * TAU, ((i + 1) / parts) * TAU]
    board(oak, [Math.cos(a) * q, 0, Math.sin(a) * q], [Math.cos(b) * q, 0, Math.sin(b) * q], w, t, UP, (g) => mul(tone(g), i % 2 ? 0.94 : 1.06), r, { back: true, ends: false, seg: 0.1, chamfer: 0.012 })
  }
  for (const k of [-1, 1]) band(brass, [0, k * 0.036, 0], R - 0.012, 0.005, UP, grey(1), 44, 0.024)
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * TAU + 0.2
    const d: P3 = [Math.cos(a), 0, Math.sin(a)]
    const S = R - 0.05
    turned(oak, mul(d, 0.09), [[0.03, 0], [0.034, 0.03], [0.02, 0.05], [0.026, S * 0.2], [0.034, S * 0.42], [0.022, S * 0.58], [0.03, S * 0.62], [0.024, S * 0.68], [0.022, S - 0.09]].map(([q, h]): P2 => [q, h]), (f) => mul([1, 0.8, 0.64], 0.75 + 0.35 * Math.sin(f * 9)), { axis: d, sides: 10 })
    turned(oak, mul(d, R + 0.045), [[0.016, 0], [0.026, 0.012], [0.018, 0.03], [0.022, 0.06], [0.029, 0.11], [0.024, 0.16], [0.012, 0.185], [0, 0.188]], (f) => mul([1.2, 0.9, 0.7], 0.75 + 0.6 * f), { axis: d, sides: 12 })
    turned(brass, add(mul(d, R), UP, 0.034), [[0.014, 0], [0.011, 0.007], [0, 0.01]], grey(1.2), { sides: 8 })
  }
  turned(oak, [0, -0.07, 0], [[0, 0], [0.07, 0], [0.1, 0.02], [0.105, 0.07], [0.1, 0.12], [0.07, 0.14], [0, 0.142]], [0.95, 0.6, 0.42], { sides: 20 })
  for (const k of [-1, 1]) turned(brass, [0, k * 0.068, 0], (k > 0 ? [[0.085, 0], [0.08, 0.012], [0.04, 0.022], [0.03, 0.04], [0, 0.046]] : [[0, -0.046], [0.03, -0.04], [0.04, -0.022], [0.08, -0.012], [0.085, 0]]) as P2[], grey(1), { sides: 18 })
}
// One hung flat from the beams for a light, its candles stuck in cups along the rim.
const helmLamp = defineBuilder(z.object({ radius: num(0.2, 3).default(0.7), candles: z.number().int().min(0).max(24).default(8), drop: num(0.2, 6).default(1), globe: num(0, 4).default(0) }).strict(), (ctx, p) => {
  const { radius: R, drop } = p
  const r = ctx.rand
  const y = new Yard(ctx)
  inFrame(ctx, at(0, -drop, 0), (q) => helm(q, R, r))
  const o: P3 = [0, -drop, 0]
  for (let i = 0; i < p.candles; i++) {
    const a = ((i + 0.5) / p.candles) * TAU + 0.2
    const c: P3 = [Math.cos(a) * R, o[1] + 0.035, Math.sin(a) * R]
    turned(y.of("serpBrass"), c, [[0, 0.002], [0.04, 0], [0.058, 0.014], [0.06, 0.022], [0.05, 0.015], [0, 0.008]], grey(1), { sides: 14 })
    candle(y, ctx, add(c, UP, 0.008), r, { high: r(0.1, 0.22), thick: r(0.022, 0.029), halo: 0.27 })
    for (let k = 0; k < 2; k++) {
      const [b, q, long] = [a + r(-0.07, 0.07), R + 0.054, r(0.03, 0.12)]
      tube(y.of("wyrmGoods"), [[Math.cos(b) * (R + 0.01), o[1] + 0.047, Math.sin(b) * (R + 0.01)], [Math.cos(b) * q, o[1] + 0.036, Math.sin(b) * q], [Math.cos(b) * (q + 0.004), o[1] + 0.036 - long, Math.sin(b) * (q + 0.004)]], (f) => 0.0085 - 0.004 * f, [0.95, 0.78, 0.54], { sides: 6 })
    }
  }
  const eye: P3 = [0, -drop * 0.24, 0]
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.6; hawser(y.of("quayRope"), [Math.cos(a) * R * 0.95, o[1] + 0.03, Math.sin(a) * R * 0.95], eye, 0.0125) }
  tube(y.of("wyrmIron"), ring(14, (a) => [Math.sin(a) * 0.045, eye[1] + 0.03 - Math.cos(a) * 0.045, 0]), 0.009, grey(1), { sides: 6, caps: false })
  hawser(y.of("quayRope"), add(eye, UP, 0.06), [0, 0, 0], 0.016)
  if (p.globe) {
    // The brass globe under it: a caged riding light on its chain.
    const g: P3 = [0, o[1] - p.globe, 0]
    const n = Math.round((p.globe - 0.24) / 0.05)
    for (let i = 0; i < n; i++) { const h = g[1] + 0.24 + ((i + 0.5) / n) * (p.globe - 0.3); tube(y.of("wyrmIron"), ring(9, (t) => { const c = Math.sin(t) * 0.014; return [i % 2 ? c : 0, h + Math.cos(t) * 0.032, i % 2 ? 0 : c] }), 0.0042, grey(1), { sides: 5, caps: false }) }
    const R0 = 0.15
    turned(y.of("wyrmHorn"), add(g, UP, -R0), ball(R0, R0, 10), (f) => mul([1, 0.66, 0.3], 1.25 - 0.6 * Math.abs(f - 0.45)), { sides: 20 })
    const brass = y.of("serpBrass")
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; tube(brass, Array.from({ length: 13 }, (_, j): P3 => { const f = (j / 12) * Math.PI; return [Math.cos(a) * Math.sin(f) * (R0 + 0.008), g[1] - Math.cos(f) * (R0 + 0.008), Math.sin(a) * Math.sin(f) * (R0 + 0.008)] }), 0.0065, grey(1), { sides: 5, caps: false }) }
    for (const h of [-0.07, 0, 0.07]) tube(brass, ring(24, (a) => { const q = Math.sqrt(R0 * R0 - h * h) + 0.008; return [Math.cos(a) * q, g[1] + h, Math.sin(a) * q] }), h ? 0.005 : 0.01, grey(1), { sides: 5, caps: false })
    turned(brass, add(g, UP, R0 - 0.02), [[0.075, 0], [0.08, 0.014], [0.05, 0.04], [0.03, 0.06], [0.034, 0.08], [0, 0.1]], grey(1), { sides: 16 })
    turned(brass, add(g, UP, -R0 - 0.045), [[0, 0], [0.02, 0.008], [0.026, 0.026], [0.05, 0.05], [0.04, 0.065]], grey(1), { sides: 14 })
    flame(ctx, add(g, UP, -0.06), 0.11, 1)
  }
  y.pour()
})
// One set up on a wall, facing out along z.
const helmWall = defineBuilder(z.object({ radius: num(0.2, 3).default(0.55) }).strict(), (ctx, p) => {
  inFrame(ctx, M4(0, 0, 0.1, 0, 1, 1, 1, Math.PI / 2), (q) => helm(q, p.radius, ctx.rand))
  const y = new Yard(ctx)
  turned(y.of("wyrmIron"), [0, 0, 0], [[0.06, 0], [0.05, 0.04], [0.04, 0.1]], grey(1), { axis: OUT, sides: 12 })
  y.pour()
})

// ── The bar ──────────────────────────────────────────────────────────────────

const fish = (y: Yard, o: P3, a: number, k: number) => {
  const d: P3 = [Math.cos(a), 0, Math.sin(a)]
  // A herring: blunt at the gill, drawn out fine to the tail, blue-black along the back and bright below.
  const s = y.of("serpBlown")
  const girth = (f: number) => step(0, 0.2, f) ** 0.6 * (1 - 0.86 * step(0.25, 1, f)) + 0.04
  tube(s, curve([-0.5, -0.36, -0.12, 0.12, 0.34].map((f): P3 => add(add(o, d, f * 0.26 * k), UP, 0.017 * k)), 14), (f) => [0.024 * k * girth(f), 0.014 * k * girth(f)] as P2, (f, t) => mul(lerp3([0.05, 0.08, 0.1], [0.62, 0.64, 0.6], step(-0.2, 0.75, Math.abs(Math.cos(t)))), (f < 0.17 ? 0.6 : 1) * (0.85 + 0.2 * Math.sin(f * 90))), { sides: 12, across: [-d[2], 0, d[0]] })
  const [t, w] = [add(add(o, d, 0.08 * k), UP, 0.02 * k), [-d[2], 0, d[0]] as P3]
  s.tri(t, add(add(t, d, 0.05 * k), w, 0.026 * k), add(add(t, d, 0.05 * k), w, -0.026 * k), [0, 0], [0.03, 0], [0.03, 0.03], [0.2, 0.24, 0.25])
}
// A jar with a candle end in it: half the tavern is lit by these.
export function jar(y: Yard, ctx: BuildCtx, o: P3, r: Rand, k = 1) {
  // Thick glass with a foot, a shoulder and a rolled lip, its wax burnt a third down and lit through from the wick.
  const [R, H] = [0.047 * k * r(0.9, 1.12), 0.108 * k * r(0.9, 1.15)]
  turned(y.of("serpJar"), o, [[0, 0.002], [R * 0.84, 0], [R * 0.97, H * 0.05], [R, H * 0.16], [R, H * 0.7], [R * 0.87, H * 0.85], [R * 0.85, H * 0.92], [R * 0.93, H * 0.955], [R * 0.92, H], [R * 0.8, H * 0.99], [R * 0.76, H * 0.86], [R * 0.9, H * 0.69], [R * 0.9, H * 0.12]], (f) => grey(0.7 + 0.5 * f), { sides: 24 })
  turned(y.of("serpWax"), add(o, UP, H * 0.07), [[R * 0.86, 0], [R * 0.88, H * 0.3], [R * 0.84, H * 0.345], [R * 0.45, H * 0.31], [0, H * 0.3]], (f) => lerp3([0.42, 0.2, 0.07], [1.5, 1.05, 0.52], f ** 1.5), { sides: 20 })
  tube(y.of("quayRope"), ring(18, (a) => [o[0] + Math.cos(a) * R * 0.89, o[1] + H * 0.885, o[2] + Math.sin(a) * R * 0.89]), 0.0035 * k, grey(1), { sides: 5, caps: false })
  flame(ctx, add(o, UP, H * 0.39), 0.05 * k, 0.3)
}
// What stands on the shelves: bottles blown green, brown and amber, some still labelled, and pewter in rows.
const BLOWN: P3[] = [[0.06, 0.3, 0.09], [0.05, 0.2, 0.08], [0.42, 0.11, 0.035], [0.34, 0.08, 0.03], [0.5, 0.23, 0.045]]
function flask(y: Yard, o: P3, r: Rand, k: number, tone: P3) {
  const [R, H] = [0.036 * k * r(0.88, 1.2), 0.25 * k * r(0.82, 1.12)]
  const fat = r() < 0.3
  turned(y.of("serpBlown"), o, [[0, 0.004], [R * 0.95, 0], [R * (fat ? 1.3 : 1), H * 0.14], [R * (fat ? 1.16 : 1), H * 0.52], [R * 0.7, H * 0.63], [R * 0.4, H * 0.71], [R * 0.36, H * 0.93], [R * 0.48, H * 0.94], [R * 0.47, H * 0.97], [R * 0.38, H]], (f) => mul(tone, 0.55 + 0.85 * f), { sides: 16 })
  turned(y.of("wyrmGoods"), add(o, UP, H * 0.985), [[R * 0.33, 0], [R * 0.36, 0.014], [0, 0.017]], r() < 0.3 ? [0.4, 0.07, 0.04] : [0.62, 0.44, 0.27], { sides: 8 })
  if (r() < 0.35 && !fat) { const a = r(-0.5, 0.5); y.of("wyrmGoods").sheet(6, 1, (u, v) => { const t = a - 1 + u * 2; return [o[0] + Math.sin(t) * R * 1.03, o[1] + H * (0.18 + 0.24 * v), o[2] + Math.cos(t) * R * 1.03] }, (u, v) => [u * 0.06, v * 0.05], (u) => mul([0.66, 0.53, 0.34], 0.8 + 0.3 * lumps(u * 5, a * 9))) }
}
function stein(y: Yard, o: P3, r: Rand, k: number) {
  const [R, H, a, s] = [0.047 * k, 0.142 * k * r(0.95, 1.08), r(-0.7, 0.7), y.of("wyrmPewter")]
  turned(s, o, [[0, 0.002], [R * 1.08, 0], [R * 1.1, 0.01], [R * 0.98, 0.018], [R * 0.95, H * 0.3], [R, H * 0.32], [R * 0.94, H * 0.35], [R * 0.9, H * 0.94], [R * 0.95, H], [R * 0.86, H], [R * 0.84, H * 0.8]], (f) => grey(0.75 + 0.4 * f), { sides: 20 })
  const at = (q: number, h: number): P3 => [o[0] + Math.cos(a) * q, o[1] + h, o[2] + Math.sin(a) * q]
  tube(s, curve([at(R * 0.92, H * 0.84), at(R * 1.5, H * 0.86), at(R * 1.72, H * 0.6), at(R * 1.4, H * 0.3), at(R * 0.95, H * 0.2)], 12), 0.006 * k, grey(1), { sides: 7 })
}
// A drinker's pot. Pewter ones are spun with a stepped foot and two raised hoops, dented since, and black in every groove.
// The rest are staved like the casks they were filled from.
function pot(y: Yard, o: P3, r: Rand) {
  const [k, a, pewter] = [r(0.94, 1.06), r(0, TAU), r() < 0.45]
  const [R, H] = [0.048 * k, 0.142 * k]
  const at = (q: number, h: number): P3 => [o[0] + Math.cos(a) * q, o[1] + h, o[2] + Math.sin(a) * q]
  if (pewter) {
    const s = y.of("wyrmPewter")
    const lathe: [number, number, number][] = [[0, 0.002, 0.3], [1.06, 0, 0.5], [1.14, 0.03, 1.1], [1.14, 0.075, 1.2], [1.05, 0.1, 0.55], [1.0, 0.15, 0.5], [0.97, 0.22, 0.85], [0.955, 0.3, 1], [0.95, 0.36, 0.5], [1.0, 0.375, 1.2], [1.0, 0.42, 1.2], [0.945, 0.435, 0.5], [0.935, 0.5, 0.95], [0.925, 0.62, 1], [0.92, 0.76, 0.9], [0.92, 0.84, 0.5], [0.97, 0.86, 1.2], [0.985, 0.93, 1.25], [0.965, 0.99, 1.35], [0.92, 1, 1.3], [0.88, 0.97, 0.8], [0.86, 0.8, 0.35]]
    const m = lathe.length - 1
    turned(s, o, lathe.map(([q, h]): P2 => [R * q, H * h]), (f, t) => grey(lathe[Math.round(f * m)][2] * (0.55 + 0.75 * lumps(Math.cos(t * TAU) * 1.8 + a * 5, f * 3, Math.sin(t * TAU) * 1.8))), { sides: 36 })
    tube(s, curve([at(R * 0.93, H * 0.86), at(R * 1.42, H * 0.92), at(R * 1.8, H * 0.7), at(R * 1.62, H * 0.38), at(R * 1.0, H * 0.24)], 16), (f) => [0.0085 - 0.003 * f, 0.0045] as P2, (f) => grey(0.7 + 0.4 * Math.sin(f * Math.PI)), { sides: 8 })
  } else {
    const tone = mul([0.92, 0.8, 0.63], r(1.05, 1.45))
    turned(y.of("wyrmPlanks"), o, [[0, 0.002], [R * 1.08, 0], [R * 1.05, H * 0.25], [R * 1.02, H * 0.5], [R * 0.98, H * 0.75], [R * 0.94, H], [R * 0.82, H], [R * 0.82, H * 0.8]], (f, t) => mul(tone, (0.5 + 0.55 * Math.abs(Math.sin(t * 11 * Math.PI)) ** 0.4) * (f > 0.95 ? 0.4 : 1)), { sides: 44 })
    for (const f of [0.12, 0.78]) band(y.of("wyrmIron"), add(o, UP, H * f), R * (1.09 - 0.12 * f), H * 0.1, UP, [1, 1, 1], 24, 0.0018)
    tube(y.of("wyrmPlanks"), curve([at(R * 0.95, H * 0.84), at(R * 1.6, H * 0.84), at(R * 1.72, H * 0.5), at(R * 1.5, H * 0.2), at(R * 1.0, H * 0.18)], 12), [0.009, 0.007], mul(tone, 0.8), { sides: 8 })
  }
  // Dark ale, and what is left of its head clinging round the rim.
  turned(y.of("wyrmGoods"), add(o, UP, H * 0.84), [[R * 0.87, 0.002], [R * 0.7, 0.001], [R * 0.4, 0], [0, 0]], (f, t) => lerp3([0.85, 0.68, 0.44], [0.16, 0.06, 0.018], step(0.12, 0.5, f + 0.5 * (lumps(t * 14, f * 3, a) - 0.5))), { sides: 24 })
}
// A round loaf, cut with a cross before it went in the oven: a blistered crust, dark where it caught, flour on its crown.
function bread(y: Yard, o: P3, r: Rand, R = 0.085) {
  const [k, turn, long] = [r(0, 40), r(0, TAU), r(1, 1.16)]
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const slash = (x: number, w: number, v: number) => Math.max(step(0.011, 0.003, Math.abs(x + 0.12 * w)), step(0.011, 0.003, Math.abs(w - 0.1 * x))) * step(0.34, 0.5, v)
  const flat = (u: number, v: number): P2 => { const a = -u * TAU; const q = Math.cos((v * Math.PI) / 2) ** 0.7 * (1 + 0.09 * (lumps(Math.cos(a) * 2 + k, Math.sin(a) * 2, v * 2) - 0.5)); return [Math.cos(a) * q * R * long, Math.sin(a) * q * R] }
  y.of("wyrmGoods").sheet(64, 24, (u, v) => { const [x, w] = flat(u, v); return [o[0] + x * c - w * s, o[1] + R * 0.7 * Math.sin((v * Math.PI) / 2) ** 0.8 - 0.009 * slash(x, w, v) + 0.006 * (lumps(x * 70 + k, w * 70) - 0.5) * step(0.1, 0.4, v), o[2] + x * s + w * c] }, (u, v) => [u * 0.4, v * 0.1], (u, v) => {
    const [x, w] = flat(u, v)
    const crust = lerp3([0.2, 0.08, 0.024], [0.84, 0.46, 0.18], step(0.2, 0.7, lumps(x * 34 + k, w * 34, v * 3)) * (0.35 + 0.65 * step(0.02, 0.45, v)))
    const flour = step(0.38, 0.62, lumps(x * 60, w * 60, k)) * step(0.3, 0.8, v) * 0.75
    return lerp3(lerp3(crust, [0.78, 0.66, 0.5], flour), [0.7, 0.46, 0.2], slash(x, w, v) * 0.85)
  })
}
// A glazed pitcher, its slip run down one side and bare clay at the foot.
function pitcher(y: Yard, o: P3, r: Rand, k = 1, tone: P3 = [0.4, 0.15, 0.06]) {
  const [R, H, a, dip] = [0.075 * k * r(0.9, 1.12), 0.2 * k * r(0.92, 1.15), r(0, TAU), r(0.3, 0.5)]
  turned(y.of("serpGlaze"), o, [[0, 0.002], [R * 0.62, 0], [R * 0.66, H * 0.03], [R * 0.84, H * 0.14], [R * 0.98, H * 0.28], [R, H * 0.4], [R * 0.93, H * 0.54], [R * 0.76, H * 0.68], [R * 0.52, H * 0.8], [R * 0.46, H * 0.88], [R * 0.48, H * 0.94], [R * 0.57, H], [R * 0.5, H], [R * 0.4, H * 0.92]], (f, t) => {
    const run = dip + 0.22 * (lumps(Math.cos(t * TAU) * 2.4, Math.sin(t * TAU) * 2.4, dip * 20) - 0.5)
    const slip = step(run - 0.02, run + 0.02, f)
    return mul(lerp3([0.5, 0.29, 0.17], tone, slip), (0.5 + 0.8 * lumps(t * 11, f * 9, dip * 9)) * (0.92 + 0.12 * Math.sin(f * 90)) * (f > 0.93 ? 0.4 : 1))
  }, { sides: 34 })
  const at = (q: number, h: number): P3 => [o[0] + Math.cos(a) * q, o[1] + h, o[2] + Math.sin(a) * q]
  tube(y.of("serpGlaze"), curve([at(R * 0.5, H * 0.93), at(R * 1.02, H * 0.97), at(R * 1.28, H * 0.76), at(R * 0.92, H * 0.52)], 14), (f) => [0.011 * k, 0.0075 * k] as P2, mul(tone, 0.9), { sides: 8 })
}
// A potbellied crock with no handle, thrown in red clay and left bare but for its shoulder.
const TERRA: P3[] = [[0.46, 0.15, 0.075], [0.38, 0.11, 0.055], [0.5, 0.2, 0.1], [0.3, 0.1, 0.06]]
function crock(y: Yard, o: P3, r: Rand, k: number, tone: P3) {
  const [R, H, a] = [0.068 * k * r(0.9, 1.1), 0.18 * k * r(0.88, 1.14), r(0, 9)]
  turned(y.of("serpGlaze"), o, [[0, 0.002], [R * 0.58, 0], [R * 0.64, H * 0.03], [R * 0.9, H * 0.22], [R, H * 0.44], [R * 0.95, H * 0.62], [R * 0.7, H * 0.8], [R * 0.46, H * 0.88], [R * 0.45, H * 0.93], [R * 0.56, H * 0.985], [R * 0.52, H], [R * 0.38, H * 0.95]], (f, t) => mul(tone, (0.6 + 0.65 * lumps(t * 9 + a, f * 7, a)) * (0.93 + 0.1 * Math.sin(f * 80)) * (f > 0.94 ? 0.4 : 1)), { sides: 24 })
}
const CLAYS: P3[] = [[0.4, 0.13, 0.05], [0.3, 0.09, 0.04], [0.46, 0.2, 0.07], [0.12, 0.14, 0.06]]
// A candle stuck in the neck of a bottle that has seen a hundred of them.
export function bottled(y: Yard, ctx: BuildCtx, o: P3, r: Rand) {
  const [R, H] = [0.043, 0.2 * r(0.85, 1.1)]
  turned(y.of("wyrmGlaze"), o, [[0, 0.004], [R * 0.95, 0], [R, H * 0.1], [R, H * 0.55], [R * 0.4, H * 0.78], [R * 0.36, H], [0, H]], r.pick([[0.12, 0.24, 0.1], [0.3, 0.15, 0.05]] as P3[]), { sides: 18 })
  for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU + r(-0.15, 0.15); const long = r(0.16, 0.36) + (r() < 0.35 ? r(0.15, 0.55) : 0); tube(y.of("wyrmGoods"), [1, 0.86, 0.74, 0.6, 0.35, 0.1].filter((f) => f > 1 - long).map((f): P3 => { const q = f > 0.78 ? R * 0.42 : f > 0.55 ? lerp(R * 1.02, R * 0.42, (f - 0.55) / 0.23) : R * 1.02; return [o[0] + Math.cos(a) * q, o[1] + H * f, o[2] + Math.sin(a) * q] }), (f) => 0.0068 * (1 - 0.35 * f) + (f > 0.95 ? 0.0016 : 0), (f) => mul([0.95, 0.72, 0.42], 1 - 0.35 * f), { sides: 6 }) }
  candle(y, ctx, add(o, UP, H - 0.004), r, { high: r(0.05, 0.13), thick: 0.0135, halo: 0.42 })
}

// The counter's front edge: a squared baulk laid along it, split with its grain, its arris chipped where forty years of
// mugs and belt buckles have come down on it, and rubbed pale between.
function chewed(s: Soup, x0: number, x1: number, h: number, r: Rand) {
  for (let from = x0; from < x1 - 0.05; ) {
    const to = x1 - from < 2.9 ? x1 : from + r(1.9, 2.7)
    const [a, b, own, k, sit] = [from + 0.003, to - 0.003, r(0.88, 1.12), r(0, 40), r(-0.006, 0.004)]
    const n = Math.round((b - a) / 0.022)
    const [u0, v0] = [r(0, 5), r(0, 5)]
    // Chips a finger long along the top arris, fewer below.
    const chip = (x: number, low: number) => step(0.6, 0.72, lump(x * (low ? 5 : 9) + k, low ? 7.5 : 2.5)) * (0.5 + 0.5 * lump(x * 31, k)) * (low ? 0.02 : 0.016)
    const wave = (x: number, i: number) => 0.007 * (lump(x * 1.7 + k, i * 1.3) - 0.5)
    const edges: ((x: number) => P2)[] = [
      () => [0.1, 0.001],
      (x) => [0.192 - chip(x, 0) * 1.2 + wave(x, 1), 0.001 - chip(x, 0) * 0.15],
      (x) => [0.203 - chip(x, 0) * 0.5 + wave(x, 1), -0.011 - chip(x, 0)],
      (x) => [0.202 + wave(x, 2), -0.07],
      (x) => [0.2 - chip(x, 1) * 0.2 + wave(x, 3), -0.134 + chip(x, 1)],
      (x) => [0.187 - chip(x, 1), -0.148 + chip(x, 1) * 0.2],
      () => [0.1, -0.15],
    ]
    const tones = [[1.05, 1.35], [1.9, 1.75], [1.05, 0.9], [0.9, 0.7], [0.8, 0.6], [0.5, 0.3]]
    let girth = 0
    for (let j = 0; j + 1 < edges.length; j++) {
      const [e, f] = [edges[j], edges[j + 1]]
      const wide = Math.hypot(f(a)[0] - e(a)[0], f(a)[1] - e(a)[1])
      const g = girth
      s.sheet(1, n, (u, v) => { const x = lerp(a, b, v); const [w, d] = (u < 0.5 ? e : f)(x); return [x, h + d, w + sit] }, (u, v) => [u0 + g + u * wide, v0 + lerp(a, b, v)], (u, v) => {
        const x = lerp(a, b, v)
        const end = 0.45 + 0.55 * step(0, 0.03, Math.min(x - a, b - x))
        return mul(lerp3([1.12, 1, 0.86], [1.3, 1.12, 0.9], j === 1 ? 1 : 0), own * end * tones[j][u < 0.5 ? 0 : 1] * (0.62 + 0.62 * lumps(x * 2.6 + k, j, 2)))
      })
      girth += wide
    }
    from = to
  }
}

const bar = defineBuilder(z.object({ as: held, length: num(1, 20), height: num(0.5, 1.6).default(1.08), depth: num(0.2, 1.5).default(0.62), back: num(0.6, 4).default(1.55), gap: z.enum(["left", "right"]).default("left"), kegs: z.number().int().min(0).max(8).default(3) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const { length: L, height: h, depth: d } = p
  const g = p.gap === "left" ? -1 : 1
  const [x0, x1] = g < 0 ? [-L / 2 + 0.85, L / 2] : [-L / 2, L / 2 - 0.85]
  const l = x1 - x0
  const [plank, oak, iron, brass, slab] = [y.of("serpPlank"), y.of("serpOak"), y.of("wyrmIron"), y.of("serpBrass"), y.of("serpTop")]
  // The front: upright boards black with boots below and rubbed red above, between oak posts on a plinth.
  const front = (own: number) => (q: P3): P3 => mul(lerp3([0.62, 0.55, 0.48], [1.12, 0.97, 0.8], step(0.25, 0.95, q[1]) * (0.35 + 0.65 * lumps(q[0] * 1.8, q[1] * 3))), own * (0.5 + 0.5 * step(0.02, 0.6, q[1])) * (0.7 + 0.5 * lumps(q[0] * 2, q[1] * 1.5)))
  for (let x = x0; x < x1 - 0.01; ) {
    const wide = x1 - x < 0.24 ? x1 - x : r(0.14, 0.22)
    board(plank, [x + wide / 2, 0.08, -0.05 + r(-0.006, 0.006)], [x + wide / 2, h - 0.08, -0.05], wide - 0.012, 0.04, OUT, front(r(0.8, 1.2)), r, { seg: 0.12, ends: false, chamfer: 0.012, arris: 0.62, sides: [0.12, 0.12] })
    x += wide
  }
  const solid = new THREE.BoxGeometry(1, 1, 1)
  ctx.b.add(solid, ctx.mat("wyrmDark"), M4((x0 + x1) / 2, (h - 0.1) / 2, -d / 2 - 0.015, 0, l - 0.06, h - 0.1, d - 0.1))
  for (const x of [x0 + 0.012, x1 - 0.012]) for (let i = 0; i < 3; i++) board(plank, [x, 0.02, -0.06 - (i + 0.5) * ((d - 0.08) / 3)], [x, h - 0.08, -0.06 - (i + 0.5) * ((d - 0.08) / 3)], (d - 0.08) / 3 - 0.003, 0.03, [x < 0 ? -1 : 1, 0, 0], front(1), r)
  const posts = Math.round(l / 1.15)
  const post = (i: number) => lerp(x0 + 0.08, x1 - 0.08, i / posts)
  for (let i = 0; i <= posts; i++) {
    const x = post(i)
    board(plank, [x, 0.02, -0.014], [x, h - 0.08, -0.014], 0.13, 0.07, OUT, front(r(1.15, 1.5)), r, { seg: 0.12, ends: false, chamfer: 0.01, arris: 0.7, sides: [0.3, 0.3] })
    // A little knee under the overhang, as under the deck.
    const s = curve([[x, h - 0.5, 0.025], [x, h - 0.38, 0.045], [x, h - 0.27, 0.09], [x, h - 0.19, 0.135], [x, h - 0.11, 0.14]], 9)
    tube(oak, s, (f) => [0.045, 0.035 + 0.016 * Math.sin(f * Math.PI)] as P2, (f) => mul(WOOD, 0.8 + 0.45 * f), { sides: 8, across: X })
  }
  timber(oak, [x0, 0.075, -0.0], [x1, 0.075, -0.0], 0.15, 0.08, OUT, mul(WOOD, 0.62), r, { hewn: true })
  hawser(y.of("quayRope"), [x0 + 0.02, h - 0.115, 0.028], [x1 - 0.02, h - 0.115, 0.028], 0.024, [1.05, 0.9, 0.7])
  // The top: a hatch coaming and a plank behind it, notched and burnt along the edge, waxed by sleeves in the middle.
  const lit = (own: number) => (q: P3): P3 => mul(lerp3([0.9, 0.78, 0.64], [1.5, 1.28, 1.02], step(-0.3, 0.1, q[2]) * (0.3 + 0.7 * lumps(q[0] * 1.3, q[2] * 4))), own * (0.62 + 0.55 * lumps(q[0] * 1.2 + 5, q[2] * 3)))
  // Its front edge is a hand thick, split along the grain and chewed where mugs have come down on it.
  const split = (q: P3) => 1 - 0.55 * step(0.62, 0.7, lumps(q[0] * 1.1, q[2] * 34, 7))
  board(slab, [x0 - 0.07, h - 0.045, -0.02], [x1 + 0.07, h - 0.045, -0.02], 0.31, 0.09, UP, (q) => mul(lit(1)(q), split(q)), r, { chamfer: 0.012, seg: 0.1, back: true })
  chewed(oak, x0 - 0.07, x1 + 0.07, h, r)
  for (const [k, w] of [[0, -0.275], [1, -0.455]]) board(slab, [x0 - 0.06, h - 0.046, w], [x1 + 0.06, h - 0.046, w], 0.178, 0.086, UP, lit(k ? 0.8 : 0.92), r, { chamfer: 0.01, seg: 0.2, back: true })
  for (const x of [x0 + 0.4, 0, x1 - 0.4]) for (const w of [-0.5, 0.11]) turned(iron, [x, h, w], [[0.02, 0], [0.016, 0.004], [0, 0.006]], grey(1.2), { sides: 9 })
  // The foot rail, brass, rubbed bright between its brackets.
  tube(brass, Array.from({ length: 41 }, (_, i): P3 => [lerp(x0 + 0.04, x1 - 0.04, i / 40), 0.2, 0.2]), 0.028, (f) => grey((0.62 + 0.4 * Math.abs(Math.sin(f * Math.PI * posts))) * (0.75 + 0.5 * lumps(f * 60, 3))), { sides: 16 })
  for (const x of [x0 + 0.03, x1 - 0.03]) turned(brass, [x, 0.2, 0.2], ball(0.036, 0.036, 6).map(([q, v]): P2 => [q, v - 0.036]), grey(1), { axis: X, sides: 12 })
  for (let i = 0; i <= posts; i++) {
    tube(brass, curve([[post(i), 0.13, 0.02], [post(i), 0.115, 0.12], [post(i), 0.17, 0.195]], 7), [0.022, 0.014], grey(0.95), { sides: 9 })
    turned(brass, [post(i) - 0.035, 0.2, 0.2], [[0.028, 0], [0.036, 0.006], [0.036, 0.064], [0.028, 0.07]], grey(0.9), { axis: X, sides: 16 })
    turned(brass, [post(i), 0.13, 0.024], [[0.036, 0], [0.03, 0.01], [0, 0.012]], grey(0.9), { axis: OUT, sides: 12 })
  }

  const on = (x: number, w: number): P3 => [x, h, w]
  for (let x = x0 + 0.24, i = 0; x < x1 - 0.2; x += r(0.24, 0.44), i++) {
    const w = r(-0.12, 0.1)
    const k = i % 7
    if (k === 0 || k === 3 || k === 5) pot(y, on(x, w), r)
    else if (k === 1) jar(y, ctx, on(x, -0.2 + r(-0.04, 0.04)), r, 1.15)
    else if (k === 2) mug(y, on(x, w), r)
    else if (k === 4) stein(y, on(x, w - 0.1), r, 1.05)
    else flask(y, on(x, -0.32), r, 1.1, r.pick(BLOWN))
  }
  dish(y, on(-1.1, -0.1), r, 0.17)
  for (const [i, a] of [0.4, 0.55, 0.25].entries()) fish(y, add(on(-1.1, -0.15 + i * 0.05), UP, 0.012 + i * 0.006), a, 1.05)
  dish(y, on(1.7, -0.06), r, 0.13)
  bread(y, add(on(1.7, -0.06), UP, 0.014), r, 0.085)
  bottled(y, ctx, on(0.95, -0.36), r)
  bottled(y, ctx, on(x1 - 0.34, -0.3), r)
  for (const [x, w, k] of [[x0 + 0.5, -0.34, 0.16], [x0 + 0.57, -0.29, 0.09]]) candle(y, ctx, on(x, w), r, { high: k, thick: 0.022 })
  // The ship's own bell, hung on the end of the bar to call the hour, and time.
  const b: P3 = [x1 - 0.72, h, -0.38]
  for (const k of [-1, 1]) tube(oak, [add(b, X, k * 0.15), add(b, [k * 0.13, 0.42, 0])], 0.02, mul(WOOD, 1.1), { sides: 8 })
  tube(oak, [add(b, [-0.19, 0.43, 0]), add(b, [0.19, 0.43, 0])], 0.024, mul(WOOD, 1.2), { sides: 8 })
  turned(brass, add(b, UP, 0.16), [[0.112, 0], [0.116, 0.008], [0.098, 0.03], [0.078, 0.08], [0.07, 0.15], [0.056, 0.185], [0.02, 0.2], [0.014, 0.24], [0, 0.25]], (f) => grey(0.85 + 0.35 * Math.sin(f * 5)), { sides: 26 })
  turned(iron, add(b, UP, 0.125), ball(0.022, 0.022, 6), grey(1), { sides: 9 })
  cord(y.of("quayRope"), add(b, UP, 0.13), add(b, [0.02, 0.02, 0.05]), 0.007, 0)

  stores(ctx, y, p, g, r)
  y.pour()
  solid.dispose()
})

// Behind it: lockers, and over them a wall of pigeonholes with everything a sailor drinks out of, railed against a sea.
function stores(ctx: BuildCtx, y: Yard, spec: { length: number; back: number; kegs: number }, g: number, r: Rand) {
  const [L, z0, TOP] = [spec.length, -spec.back, 0.92]
  const [plank, oak, iron, brass, slab] = [y.of("serpPlank"), y.of("serpOak"), y.of("wyrmIron"), y.of("serpBrass"), y.of("serpTop")]
  const solid = new THREE.BoxGeometry(1, 1, 1)
  ctx.b.add(solid, ctx.mat("wyrmDark"), M4(0, 0.43, z0 + 0.22, 0, L - 0.02, 0.86, 0.42))
  solid.dispose()
  board(slab, [-L / 2 - 0.02, TOP, z0 + 0.26], [L / 2 + 0.02, TOP, z0 + 0.26], 0.54, 0.05, UP, (q) => mul([1.3, 1.05, 0.79], 0.6 + 0.5 * lumps(q[0] * 2, q[2] * 3)), r, { chamfer: 0.01, seg: 0.3 })
  const doors = Math.round(L / 0.7)
  for (let i = 0; i < doors; i++) {
    const [a, b] = [-L / 2 + (i * L) / doors, -L / 2 + ((i + 1) * L) / doors]
    timber(oak, [a, 0.02, z0 + 0.46], [a, TOP - 0.03, z0 + 0.46], 0.09, 0.05, OUT, mul(WOOD, 0.9), r, { hewn: true })
    for (let k = 0; k < 3; k++) board(plank, [lerp(a + 0.05, b - 0.05, (k + 0.5) / 3), 0.1, z0 + 0.452], [lerp(a + 0.05, b - 0.05, (k + 0.5) / 3), TOP - 0.08, z0 + 0.452], (b - a - 0.1) / 3 - 0.003, 0.022, OUT, mul(WOOD, r(0.55, 0.85)), r)
    turned(brass, [b - 0.13, 0.52, z0 + 0.464], [[0.024, 0], [0.02, 0.012], [0.026, 0.02], [0, 0.03]], grey(1), { axis: OUT, sides: 12 })
  }
  const bays = Math.round(L / 1.05)
  const up = (i: number) => lerp(-L / 2 + 0.05, L / 2 - 0.05, i / bays)
  const rows = [1.42, 1.84, 2.26, 2.84]
  // How much of the lamps gets in under a shelf: the back of a pigeonhole is dark, and darkest up under its lid.
  const inside = (q: P3) => { const lid = Math.min(...rows.filter((h) => h > q[1] - 0.01).map((h) => h - q[1]), 1); const f = (((q[0] - up(0)) / (up(1) - up(0))) % 1 + 1) % 1; return (0.16 + 0.7 * step(0.02, 0.36, lid)) * (0.35 + 0.65 * step(0.02, 0.22, Math.min(f, 1 - f))) }
  for (let x = -L / 2; x < L / 2 - 0.01; ) {
    const wide = L / 2 - x < 0.3 ? L / 2 - x : r(0.17, 0.26)
    board(plank, [x + wide / 2, TOP + 0.02, z0 + 0.008], [x + wide / 2, 2.84, z0 + 0.008], wide - 0.004, 0.02, OUT, (q) => mul([0.42, 0.35, 0.29], (0.5 + 0.45 * lumps(q[0] * 2, q[1])) * inside(q)), r, { seg: 0.08, ends: false })
    x += wide
  }
  // Three great casks where the set has four small: they stand over the shoulders of whoever leans there.
  const tuns = Math.min(3, spec.kegs)
  const casks = tuns * 0.83 + 0.04
  const free = (x: number) => (g < 0 ? x > -L / 2 + casks : x < L / 2 - casks)
  for (let i = 0; i <= bays; i++) timber(oak, [up(i), free(up(i)) || i === 0 || i === bays ? TOP : 1.7, z0 + 0.15], [up(i), 2.84, z0 + 0.15], 0.085, 0.3, OUT, mul([0.68, 0.56, 0.45], r(0.85, 1.1)), r, { hewn: true, wander: 0.003, ends: false })
  baulkish(oak, [-L / 2 - 0.06, 2.9, z0 + 0.18], [L / 2 + 0.06, 2.9, z0 + 0.18], 0.15, 0.38, r)
  hawser(y.of("quayRope"), [-L / 2, 2.83, z0 + 0.36], [L / 2, 2.83, z0 + 0.36], 0.018, [1.05, 0.9, 0.7])
  for (let i = 0; i < bays; i++) {
    const [a, b] = [up(i) + 0.05, up(i + 1) - 0.05]
    for (let k = 0; k < 3; k++) {
      const base = rows[k]
      if (k === 0 && !free(b)) continue
      board(plank, [a - 0.03, base, z0 + 0.16], [b + 0.03, base, z0 + 0.16], 0.31, 0.036, UP, (q) => mul([0.82, 0.62, 0.46], (0.5 + 0.5 * lumps(q[0] * 3, base)) * (0.45 + 0.55 * step(0.05, 0.26, q[2] - z0))), r, { seg: 0.5, back: true, chamfer: 0.007 })
      if (k === 0) {
        // The house's pewter, wiped and set back in its row, with a gap for each one that is out.
        for (let x = a + r(0.04, 0.08); x < b - 0.03; x += r(0.112, 0.132)) if (r() < 0.92) stein(y, [x, base + 0.018, z0 + 0.2 + r(-0.025, 0.025)], r, r(0.94, 1.04))
        continue
      }
      // Put back wherever there was room: two or three of a kind together, then something else, and gaps where it has been drunk.
      let [kind, left] = ["", 0]
      for (let x = a + r(0.05, 0.12); x < b - 0.045; left--) {
        if (left < 1) {
          const last = kind
          while (kind === last) kind = r.pick(k === 1 ? ["crock", "crock", "crock", "red", "jug", "pewter", "green"] : ["red", "red", "red", "green", "green", "crock", "pewter", "pewter"])
          left = kind === "jug" ? 1 : 1 + Math.floor(r(0, kind === "pewter" ? 2.4 : 3.4))
          if (last && r() < 0.22) x += r(0.02, 0.06)
          if (x > b - 0.05) break
        }
        const o: P3 = [x, base + 0.018, z0 + 0.19 + r(-0.05, 0.05)]
        const tone = kind === "red" ? r.pick(BLOWN.slice(2)) : r.pick(BLOWN.slice(0, 2))
        if (kind === "red" || kind === "green") { flask(y, o, r, r(0.9, 1.2), tone); x += r(0.075, 0.105) }
        else if (kind === "crock") { crock(y, o, r, r(0.82, 1.15), r.pick(TERRA)); x += r(0.125, 0.16) }
        else if (kind === "jug") { pitcher(y, o, r, r(0.88, 1.1), r.pick(CLAYS)); x += 0.19 }
        else { stein(y, o, r, r(0.88, 1.08)); x += r(0.12, 0.15) }
      }
    }
    // The bottom row is the counter itself: tankards upside down to drain, and a lamp among them.
    if (!free(b)) continue
    for (let x = a + 0.08; x < b - 0.05; x += r(0.12, 0.15)) {
      const o: P3 = [x, TOP + 0.026, z0 + 0.2 + r(-0.03, 0.03)]
      if (i % 3 === 1 && Math.abs(x - (a + b) / 2) < 0.09) { jar(y, ctx, o, r, 1.5); x += 0.08; continue }
      if (r() < 0.12) continue
      if (r() < 0.86) stein(y, o, r, r(0.9, 1.06)); else crock(y, o, r, 0.8, r.pick(TERRA))
    }
  }
  for (let i = 0; i < tuns; i++) {
    const x = g * (L / 2 - 0.45 - i * 0.83)
    inFrame(ctx, at(x, 1.4, z0 + 0.02), (q) => {
      cask(q, [0, 0, 0], 0.385, 0.56, r, { axis: OUT, tone: mul([1.25, 0.98, 0.73], r(0.85, 1.12)), staves: 24 })
      // Radial boards on the head, and a brass tap.
      for (let k = 0; k < 18; k++) { const [a, b, own] = [(k / 18) * TAU, ((k + 1) / 18) * TAU, r(0.75, 1.3)]; const [u0, wide] = [(Math.floor(r(0, 13)) + 0.2) / 13, 0.6 / 13]; q.of("serpTop").sheet(2, 5, (u, v) => { const [t, m] = [lerp(a + 0.012, b - 0.012, u), lerp(0.31, 0.03, v)]; return [Math.cos(t) * m, Math.sin(t) * m, 0.548] }, (u, v) => [u0 + u * wide, v * 0.2 + k * 0.13], (_, v) => mul([1.3, 1.08, 0.78], own * (0.4 + 0.6 * step(0, 0.25, v)) * (1 - 0.3 * v))) }
      turned(q.of("serpBrass"), [0, 0, 0.55], [[0.05, 0], [0.045, 0.01], [0, 0.014]], grey(1), { axis: OUT, sides: 16 })
      tube(q.of("serpBrass"), curve([[0, -0.21, 0.5], [0, -0.21, 0.65], [0, -0.26, 0.665]], 7), 0.019, grey(1), { sides: 9 })
      tube(q.of("serpBrass"), [[-0.045, -0.17, 0.62], [0.045, -0.17, 0.62]], 0.01, grey(1), { sides: 7 })
      for (const w of [0.1, 0.42]) board(q.of("serpPlank"), [-0.36, -0.41, w], [0.36, -0.41, w], 0.07, 0.11, UP, mul(WOOD, 1), r, { back: true })
    })
  }
  void iron
}
const baulkish = (s: Soup, a: P3, b: P3, w: number, t: number, r: Rand) => timber(s, a, b, w, t, OUT, mul([1.05, 0.85, 0.67], 1), r, { hewn: true, back: true })

// ── Seats, stores and tackle ─────────────────────────────────────────────────

// Where the house has put more people than it has stools: kegs, crates and three-legged things. Drawn only: they block
// nothing and take no fire, so the plan stays the set's own.
const seats = defineBuilder(z.object({ at: vec3.optional(), seats: z.array(z.tuple([coord, coord, num(0.3, 1)])).max(80), benches: z.array(z.tuple([coord, coord, num(0.4, 4), num(-180, 180)])).max(12).default([]) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  for (const [i, [x, w, h]] of p.seats.entries()) {
    const o: P3 = [x, 0, w]
    if (i % 3 === 1) {
      cask(y, o, 0.19, h, r, { staves: 14, tone: mul([1.1, 0.88, 0.68], r(0.8, 1.1)) })
      continue
    }
    if (i % 3 === 2) {
      const yaw = r(-0.4, 0.4)
      inFrame(ctx, at(x, 0, w, yaw), (q) => {
        const s = q.of("serpPlank")
        const k = 0.19
        for (const [n, a] of [[OUT, X], [[0, 0, -1], X], [X, OUT], [[-1, 0, 0], OUT]] as [P3, P3][]) for (let j = 0; j < 3; j++) { const c = add(mul(n, k), UP, 0.05 + (j + 0.5) * ((h - 0.08) / 3)); board(s, add(c, a, -k), add(c, a, k), (h - 0.08) / 3 - 0.008, 0.02, n, mul(WOOD, r(0.7, 1.1)), r, {}) }
        for (let j = 0; j < 3; j++) board(s, [-k - 0.012, h - 0.012, ((j - 1) * k * 2) / 3], [k + 0.012, h - 0.012, ((j - 1) * k * 2) / 3], (k * 2) / 3 - 0.004, 0.024, UP, mul([1.2, 1, 0.79], r(0.8, 1.05)), r, { back: true })
        for (const a of [-1, 1]) for (const b of [-1, 1]) timber(q.of("serpOak"), [a * k, 0, b * k], [a * k, h - 0.03, b * k], 0.045, 0.045, OUT, mul(WOOD, 0.9), r, { back: true })
      })
      continue
    }
    const tone = r(0.85, 1.15)
    planked(y.of("serpPlank"), [x, h, w], 0.18, 0.045, 2, (q) => mul([1.2, 1, 0.79], tone * (0.6 + 0.5 * lumps(q[0] * 5, q[2] * 5))), r)
    const spin = r(0, TAU)
    for (let k = 0; k < 3; k++) { const a = spin + (k * TAU) / 3; const d: P3 = [Math.cos(a), 0, Math.sin(a)]; tube(y.of("serpOak"), [add(add(o, d, 0.1), UP, h - 0.03), add(add(o, d, 0.15), UP, h * 0.5), add(o, d, 0.2)], (f) => 0.021 - 0.004 * f, mul(WOOD, tone), { sides: 8 }) }
  }
  for (const [x, w, long, yaw] of p.benches) inFrame(ctx, at(x, 0, w, (yaw * Math.PI) / 180), (q) => {
    for (const k of [-1, 1]) board(q.of("serpPlank"), [-long / 2, 0.42, k * 0.08], [long / 2, 0.42, k * 0.08], 0.157, 0.05, UP, (g) => mul([1.25, 1.03, 0.82], 0.55 + 0.6 * lumps(g[0] * 2, g[2] * 6, k)), r, { back: true, seg: 0.25, chamfer: 0.012 })
    for (const e of [-1, 1]) { const u = e * (long / 2 - 0.2); for (const k of [-1, 1]) timber(q.of("serpOak"), [u + e * 0.05, 0, k * 0.15], [u, 0.4, k * 0.09], 0.13, 0.045, [e, 0, 0], mul(WOOD, 0.95), r, { hewn: true, back: true }) }
    timber(q.of("serpOak"), [-long / 2 + 0.2, 0.16, 0], [long / 2 - 0.2, 0.16, 0], 0.045, 0.07, OUT, mul(WOOD, 0.85), r, { hewn: true, back: true })
  })
  y.pour()
})

// More on the tables than the set lays: jars and bottled candles, fish, cards, dice and spilt ale.
const spread = defineBuilder(z.object({ length: num(0.3, 6), width: num(0.3, 3), lamps: z.number().int().min(0).max(6).default(2), busy: num(0, 1).default(0.7) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const [L, W] = [p.length, p.width]
  const wicks: P3[] = []
  const stood: [P3, number, number][] = []
  const put = (o: P3, R: number, h: number) => { stood.push([o, R, h]); return o }
  for (let i = 0; i < p.lamps; i++) {
    const c: P3 = [lerp(-L / 2, L / 2, (i + 0.5) / p.lamps) + r(-0.08, 0.08), 0, r(-0.08, 0.08)]
    bottled(y, ctx, c, r)
    wicks.push(c)
    jar(y, ctx, add(c, [r(0.1, 0.14), 0, r(-0.07, 0.07)]), r, r(0.9, 1.2))
    if (r() < 0.7) jar(y, ctx, add(c, [r(-0.14, -0.1), 0, r(-0.07, 0.07)]), r, r(0.85, 1.1))
  }
  // A loaf and a pitcher to every table, off its middle, where nobody has to reach.
  const crumb = put([r(-0.12, 0.12), 0, r(-0.08, 0.08)], 0.12, 0.07)
  turned(y.of("wyrmPewter"), crumb, [[0, 0.003], [0.075, 0.001], [0.1, 0.009], [0.132, 0.015], [0.134, 0.019], [0.128, 0.02], [0.098, 0.0135], [0.074, 0.008], [0, 0.008]], (f, t) => grey(0.5 + 0.6 * lumps(Math.cos(t * TAU) * 2, f * 5, Math.sin(t * TAU) * 2)), { sides: 30 })
  bread(y, add(crumb, UP, 0.0075), r, r(0.075, 0.095))
  pitcher(y, put([-L / 2 + r(0.28, 0.4), 0, r(-0.1, 0.1)], 0.08, 0.2), r, 1.08, r.pick(CLAYS))
  for (const k of [-1, 1]) for (let x = -L / 2 + 0.2; x < L / 2 - 0.12; x += r(0.26, 0.42)) {
    if (r() > p.busy) continue
    const o: P3 = [x, 0, k * (W / 2 - r(0.13, 0.2))]
    const q = r()
    if (q < 0.4) pot(y, put(o, 0.05, 0.14), r)
    else if (q < 0.5) mug(y, put(o, 0.045, 0.09), r)
    else if (q < 0.56) stein(y, put([o[0], 0, o[2] * 0.8], 0.05, 0.14), r, 1)
    else if (q < 0.8) { dish(y, o, r, 0.105); if (r() < 0.6) { fish(y, add(o, UP, 0.012), r(0, TAU), 0.8); fish(y, add(o, [0.02, 0.016, 0.03]), r(0, TAU), 0.75) } else bread(y, add(o, UP, 0.012), r, 0.058); put(o, 0.1, 0.02) }
    else if (q < 0.9) for (let j = 0; j < 5; j++) {
      // A hand of cards, face down.
      const a = -0.5 + j * 0.25 + (k > 0 ? 0 : Math.PI)
      const [c, s] = [Math.cos(a) * 0.03, Math.sin(a) * 0.03]
      const t = (e: number, f: number): P3 => [o[0] + j * 0.014 + e * c + f * s * 1.5, 0.002 + j * 0.0012, o[2] - e * s + f * c * 1.5]
      y.of("wyrmGoods").quad(t(-1, 1), t(1, 1), t(1, -1), t(-1, -1), [0, 0], [0.1, 0], [0.1, 0.15], [0, 0.15], j % 2 ? [0.7, 0.2, 0.13] : [0.74, 0.24, 0.16])
    }
    else for (let j = 0; j < 5; j++) turned(y.of("serpBrass"), add(o, [r(-0.05, 0.05), 0, r(-0.05, 0.05)]), [[0.011, 0], [0.011, 0.003], [0, 0.003]], grey(1.1), { sides: 9 })
    if (r() < 0.4) turned(y.of("wyrmGlaze"), add(o, [r(-0.1, 0.1), 0.0008, r(-0.05, 0.05)]), [[r(0.04, 0.08), 0], [0.035, 0.0006], [0, 0.0007]], [0.18, 0.1, 0.045], { sides: 18, lobes: 5, depth: 0.12, squash: 0.7 })
  }
  // What each thing throws from the nearest candle, long over the boards, and the dark it stands in.
  const dark = y.of("serpShade")
  const patch = (o: P3, d: P3, near: number, far: number, wide: number) => {
    const e: P3 = [-d[2], 0, d[0]]
    const t = (f: number, g: number): P3 => add(add([o[0], 0.0022, o[2]], d, f), e, g)
    dark.quad(t(near, -wide), t(near, wide), t(far, wide), t(far, -wide), [0, 0], [1, 0], [1, 1], [0, 1], grey(1))
  }
  for (const [o, R, h] of stood) {
    const c = [...wicks].sort((a, b) => len(sub(a, o)) - len(sub(b, o)))[0]
    const far = c ? len(sub(o, c)) : 1
    const d = c && far > 0.02 ? unit(sub([o[0], 0, o[2]], [c[0], 0, c[2]])) : X
    patch(o, d, -R * 1.5, R * 1.5, R * 1.5)
    // Not over the edge of the table.
    const room = Math.min(d[0] ? ((d[0] > 0 ? L / 2 : -L / 2) - o[0]) / d[0] : 9, d[2] ? ((d[2] > 0 ? W / 2 : -W / 2) - o[2]) / d[2] : 9)
    patch(o, d, 0, Math.max(R, Math.min(room - 0.01, R + (far * h * 1.3) / Math.max(0.06, 0.3 - h))), R * 1.05)
  }
  y.pour()
})

// Nets hung to dry: each from one point to another, falling `drop`, belled `out` toward `face`.
const nets = defineBuilder(z.object({ nets: z.array(z.object({ a: vec3, b: vec3, drop: num(0.1, 6), sag: num(0, 2).default(0.3), out: vec3.default([0, 0, 0]), floats: z.number().int().min(0).max(12).default(4) }).strict()).max(12) }).strict(), (ctx, p) => {
  const y = new Yard(seen(ctx))
  const r = ctx.rand
  for (const q of p.nets) {
    const [a, b, o] = [q.a, q.b, q.out] as P3[]
    const L = len(sub(b, a))
    const k = r(0, 20)
    const spot = (u: number, v: number): P3 => {
      const sway = 4 * u * (1 - u)
      const fold = Math.sin(u * L * 5.5 + k + v * 1.3) * 0.055 * (0.35 + v)
      const top = add(lerp3(a, b, u), UP, -q.sag * sway * 0.55)
      return add(add(top, UP, -q.drop * v * (0.72 + 0.4 * sway * 0.7) + 0.05 * lumps(u * 5 + k, v * 2)), add(mul(o, Math.sin(v * Math.PI * 0.62) * (0.5 + 0.5 * sway)), unit(cross(UP, unit(sub(b, a)))), fold))
    }
    // Knotted diamond by diamond out of cord, so it is a net up close and against the light.
    const [nu, nv] = [Math.max(8, Math.round(L / 0.115)), Math.max(6, Math.round(q.drop / 0.095))]
    for (let j = 0; j < nv; j++) for (let i = j % 2; i <= nu; i += 2) for (const e of [-1, 1]) {
      if (i + e < 0 || i + e > nu) continue
      const [m, n] = [spot(i / nu, j / nv), spot((i + e) / nu, (j + 1) / nv)]
      tube(y.of("quayNet"), [m, add(lerp3(m, n, 0.5), UP, -0.006), n], 0.0042, grey(0.75 + 0.4 * lumps(i * 0.7, j * 0.7, k)), { sides: 4, caps: false })
    }
    for (const v of [0, 1]) for (let i = 0; i < nu; i++) cord(y.of("quayRope"), spot(i / nu, v), spot((i + 1) / nu, v), v ? 0.008 : 0.011, 0)
    for (let i = 0; i < q.floats; i++) {
      const u = (i + 0.5 + r(-0.3, 0.3)) / q.floats
      const e = spot(u, 1)
      if (i % 2) float(y, ctx, add(e, UP, -0.09), r(0.055, 0.085), false, r)
      else turned(y.of("wyrmGoods"), add(e, UP, -0.07), [[0, 0], [0.035, 0.004], [0.042, 0.03], [0.036, 0.055], [0, 0.06]], [0.85, 0.42, 0.2], { sides: 12 })
    }
  }
  y.pour()
})

// Lines, blocks and coils from the beams, and bundles stowed over them.
const tackle = defineBuilder(z.object({
  lines: z.array(z.object({ a: vec3, b: vec3, sag: num(0, 3).default(0.2), r: num(0.004, 0.06).default(0.014) }).strict()).max(40).default([]),
  blocks: z.array(z.object({ at: vec3, drop: num(0, 4).default(0.5), size: num(0.3, 3).default(1) }).strict()).max(30).default([]),
  coils: z.array(z.object({ at: vec3, r: num(0.05, 1).default(0.24) }).strict()).max(20).default([]),
  // Booms and yards, thickest in the middle.
  spars: z.array(z.object({ a: vec3, b: vec3, r: num(0.02, 0.4).default(0.1) }).strict()).max(12).default([]),
  // A sling of casks at the end of a fall.
  slings: z.array(z.object({ at: vec3, size: num(0.2, 2).default(0.8) }).strict()).max(6).default([]),
  // Hanks hung on a peg: at, and which way the wall faces in degrees.
  hanks: z.array(z.tuple([coord, coord, coord, num(-360, 360)])).max(24).default([]),
}).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const rope = y.of("quayRope")
  for (const q of p.lines) cord(rope, q.a as P3, q.b as P3, q.r, q.sag)
  for (const q of p.blocks) {
    const o = q.at as P3
    const e = add(o, UP, -q.drop)
    for (const k of [-1, 1]) cord(rope, add(o, [k * 0.03, 0, 0]), add(e, [k * 0.024 * q.size, 0, 0]), 0.0085, 0)
    block(y, e, q.size)
    cord(rope, add(e, UP, -0.12 * q.size), add(e, [0.04, -0.12 * q.size - q.drop * 0.7, 0.02]), 0.0085, 0)
  }
  for (const q of p.coils) coilOf(y, q.at as P3, q.r, 0.02)
  for (const q of p.spars) {
    const [a, b] = [q.a, q.b] as P3[]
    tube(y.of("quaySpar"), Array.from({ length: 13 }, (_, i) => lerp3(a, b, i / 12)), (f) => q.r * (0.62 + 0.38 * Math.sin(f * Math.PI)), (f) => mul(WOOD, 0.8 + 0.3 * lumps(f * 14, 3)), { sides: 10 })
    for (const f of [0.04, 0.5, 0.96]) band(y.of("wyrmIron"), lerp3(a, b, f), q.r * (0.64 + 0.38 * Math.sin(f * Math.PI)), 0.09, unit(sub(b, a)), grey(1), 14, 0.008)
  }
  for (const q of p.slings) {
    const [o, k] = [q.at as P3, q.size]
    for (const [i, [dx, dy, dz]] of ([[-0.28, 0, 0.1], [0.28, 0.02, -0.08], [0, 0.42, 0]] as P3[]).entries()) inFrame(ctx, at(o[0] + dx * k, o[1] + dy * k, o[2] + dz * k, i * 1.1, Math.PI / 2, i * 0.4), (c) => cask(c, [0, -0.36 * k, 0], 0.26 * k, 0.72 * k, r, { staves: 16, tone: mul(WOOD, 1) }))
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const [cx, cz] = [Math.cos(a), Math.sin(a)]; tube(rope, curve([[o[0], o[1] - 0.36 * k, o[2]], [o[0] + cx * 0.5 * k, o[1] - 0.2 * k, o[2] + cz * 0.5 * k], [o[0] + cx * 0.6 * k, o[1] + 0.24 * k, o[2] + cz * 0.55 * k], [o[0] + cx * 0.26 * k, o[1] + 0.8 * k, o[2] + cz * 0.26 * k], [o[0], o[1] + 1.15 * k, o[2]]], 12), 0.014, grey(0.9), { sides: 5, caps: false }) }
  }
  for (const [x, h, w, yaw] of p.hanks) inFrame(ctx, at(x, h, w, (yaw * Math.PI) / 180), (q) => {
    turned(q.of("serpOak"), [0, 0, 0], [[0.02, 0], [0.017, 0.09], [0.026, 0.1], [0.02, 0.12], [0, 0.125]], WOOD, { axis: OUT, sides: 9 })
    for (let k = 0; k < 7; k++) tube(q.of("quayRope"), ring(20, (a) => [Math.sin(a) * (0.1 + 0.012 * (k % 4)), -0.25 - Math.cos(a) * (0.27 + 0.014 * k), 0.035 + 0.011 * (k % 4) + 0.012 * Math.sin(a * 2 + k)]), 0.0105, grey(1 - 0.05 * k), { sides: 5, caps: false })
    for (let k = 0; k < 4; k++) tube(q.of("quayRope"), ring(12, (a) => [Math.sin(a) * 0.115, -0.2 - k * 0.02, 0.05 + Math.cos(a) * 0.045]), 0.0105, grey(0.95), { sides: 5, caps: false })
  })
  y.pour()
})

// An anchor off a big ship, hung by its ring: forged shank and arms, palms like spades, an oak stock banded with iron.
const anchor = defineBuilder(z.object({ height: num(0.3, 4).default(1.4) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const H = p.height
  const s = y.of("serpRust")
  const tone = (_: number, _a: number, q: P3): P3 => mul(lerp3([0.7, 0.62, 0.56], [1.1, 0.52, 0.26], step(0.5, 0.7, lumps(q[0] * 9, q[1] * 9, q[2] * 9))), 0.7 + 0.5 * lumps(q[0] * 22, q[1] * 22))
  tube(s, [[0, 0, 0.09], [0, -H * 0.5, 0.09], [0, -H, 0.09]], (f) => [H * (0.028 + 0.014 * f), H * (0.022 + 0.01 * f)] as P2, tone, { sides: 8, across: X })
  for (const k of [-1, 1]) {
    tube(s, curve([[0, -H * 0.99, 0.09], [k * H * 0.17, -H * 0.94, 0.09], [k * H * 0.33, -H * 0.8, 0.09], [k * H * 0.42, -H * 0.62, 0.09]], 14), (f) => [H * (0.045 - 0.026 * f), H * (0.032 - 0.014 * f)] as P2, tone, { sides: 8, across: OUT })
    const [o, d] = [[k * H * 0.355, -H * 0.75, 0.09] as P3, unit([k * 0.32, 0.9, 0])]
    const w = unit([-k * 0.9, 0.32, 0])
    const spade = [[-0.13, 0], [-0.05, 0.1], [0.1, 0.075], [0.2, 0]].map(([a, b]): [P3, P3] => [add(add(o, d, a * H), OUT, b * H), add(add(o, d, a * H), OUT, -b * H)])
    for (let i = 0; i + 1 < spade.length; i++) for (const e of [0, 1]) { const q = mul(w, e ? 0.03 * H : 0.012 * H); const [a, b, c, t] = [add(spade[i][0], q), add(spade[i][1], q), add(spade[i + 1][1], q), add(spade[i + 1][0], q)]; const g = tone(0, 0, a); if ((e === 1) === (k > 0)) s.quad(a, b, c, t, [0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1], g); else s.quad(t, c, b, a, [0, 0.1], [0.1, 0.1], [0.1, 0], [0, 0], g) }
  }
  timber(y.of("serpOak"), [-H * 0.42, -H * 0.15, 0.09], [H * 0.42, -H * 0.15, 0.09], H * 0.085, H * 0.085, OUT, mul(WOOD, 0.95), r, { hewn: true, back: true })
  for (const k of [-0.3, -0.08, 0.08, 0.3]) timber(s, [k * H, -H * 0.2, 0.09], [k * H, -H * 0.1, 0.09], 0.035, H * 0.1, OUT, grey(0.9), r, { back: true })
  tube(s, ring(20, (a) => [Math.sin(a) * H * 0.085, H * 0.07 - Math.cos(a) * H * 0.085, 0.09]), H * 0.014, grey(0.9), { sides: 7, caps: false })
  hawser(y.of("quayRope"), [0, H * 0.14, 0.09], [0.03, H * 0.62, 0.02], 0.028)
  for (let k = 0; k < 3; k++) tube(y.of("quayRope"), ring(12, (a) => [Math.sin(a) * 0.04, H * 0.14 + Math.cos(a) * 0.04, 0.06 + k * 0.026]), 0.015, grey(0.95), { sides: 6, caps: false })
  y.pour()
})

// A shelf of what sailors leave for their slate: a ship in a bottle, a spyglass, shells, a jaw, bottles from elsewhere.
const relics = defineBuilder(z.object({ length: num(0.3, 6).default(1.8), lamp: z.boolean().default(false) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const L = p.length
  board(y.of("serpPlank"), [-L / 2, 0, 0.16], [L / 2, 0, 0.16], 0.31, 0.045, UP, (q) => mul([1.15, 0.95, 0.75], 0.65 + 0.5 * lumps(q[0] * 3, q[2] * 6)), r, { back: true, seg: 0.3 })
  for (const x of [-L / 2 + 0.2, L / 2 - 0.2]) tube(y.of("serpOak"), curve([[x, -0.34, 0.03], [x, -0.2, 0.06], [x, -0.09, 0.14], [x, -0.03, 0.28]], 8), (f) => [0.035, 0.04 - 0.012 * f] as P2, WOOD, { sides: 8, across: X })
  hawser(y.of("quayRope"), [-L / 2, 0.075, 0.3], [L / 2, 0.075, 0.3], 0.009)
  const kinds = ["bottle", "conch", "ship", "jug", "glass", "coral", "bottle", "jaw"]
  let i = Math.floor(r(0, 8))
  for (let x = -L / 2 + 0.16; x < L / 2 - 0.1; i++) {
    const o: P3 = [x, 0.0235, 0.15 + r(-0.02, 0.03)]
    const kind = kinds[i % kinds.length]
    if (kind === "bottle") { bottle(y, o, r, 1.15); bottle(y, add(o, [0.09, 0, -0.03]), r, 0.95); x += 0.24 }
    if (kind === "jug") { jug(y, o, r, 1.1); x += 0.24 }
    if (kind === "conch") {
      const s = y.of("wyrmGlaze")
      s.sheet(44, 10, (u, v) => { const t = u * TAU * 3.2; const q = 0.014 + 0.05 * u ** 1.6; const c = 0.035 * u; const a = v * TAU; return [o[0] + 0.13 - u * 0.17 + Math.cos(a) * q * 0.6, o[1] + 0.066 + Math.cos(t) * c + Math.sin(a) * q * Math.cos(t), o[2] + Math.sin(t) * c + Math.sin(a) * q * Math.sin(t)] }, (u, v) => [u, v], (u, v) => mul(lerp3([1.1, 0.85, 0.66], [1, 0.5, 0.36], Math.abs(Math.sin(v * Math.PI))), 0.75 + 0.3 * Math.sin(u * 50)))
      x += 0.3
    }
    if (kind === "ship") {
      // In its bottle, on a cradle.
      const c = add(o, [0.17, 0.085, 0])
      turned(y.of("serpFloat"), add(c, X, -0.17), [[0, 0], [0.05, 0.004], [0.066, 0.03], [0.066, 0.2], [0.03, 0.26], [0.022, 0.32], [0.026, 0.34], [0, 0.342]], [0.75, 0.95, 0.9], { axis: X, sides: 16 })
      for (const k of [-0.09, 0.05]) timber(y.of("serpOak"), add(o, [0.17 + k, 0.012, -0.06]), add(o, [0.17 + k, 0.012, 0.06]), 0.03, 0.03, UP, WOOD, r, { back: true })
      tube(y.of("serpPlank"), curve([add(c, [-0.13, -0.012, 0]), add(c, [-0.05, -0.03, 0]), add(c, [0.04, -0.014, 0])], 8), (f) => [0.016 * Math.sin(f * Math.PI) + 0.003, 0.014] as P2, [1.4, 1, 0.6], { sides: 6 })
      for (const k of [-0.095, -0.045, 0.0]) { tube(y.of("serpPlank"), [add(c, [k, -0.02, 0]), add(c, [k, 0.042, 0])], 0.0016, [1.4, 1, 0.6], { sides: 4 }); y.of("wyrmGoods").quad(add(c, [k - 0.004, -0.004, 0.02]), add(c, [k - 0.004, -0.004, -0.02]), add(c, [k - 0.004, 0.036, -0.015]), add(c, [k - 0.004, 0.036, 0.015]), [0, 0], [0.04, 0], [0.04, 0.04], [0, 0.04], [1.5, 1.35, 1.05]); y.of("wyrmGoods").quad(add(c, [k - 0.003, -0.004, -0.02]), add(c, [k - 0.003, -0.004, 0.02]), add(c, [k - 0.003, 0.036, 0.015]), add(c, [k - 0.003, 0.036, -0.015]), [0, 0], [0.04, 0], [0.04, 0.04], [0, 0.04], [1.5, 1.35, 1.05]) }
      cork(y, add(c, X, 0.17))
      x += 0.46
    }
    if (kind === "glass") { const d = unit([1, 0, 0.35]); turned(y.of("serpBrass"), add(o, UP, 0.028), [[0.018, 0], [0.024, 0.004], [0.024, 0.1], [0.027, 0.104], [0.027, 0.2], [0.031, 0.204], [0.031, 0.31], [0.024, 0.312]], (f) => grey(Math.sin(f * 40) > 0.8 ? 0.6 : 1), { axis: d, sides: 14 }); x += 0.4 }
    if (kind === "coral") { for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI; const d = unit([Math.cos(a), 0.9 + r(0, 0.6), r(-0.3, 0.3)]); const long = r(0.1, 0.19); tube(y.of("wyrmGoods"), curve([add(o, [0.06, 0, 0]), add(add(o, [0.06, 0, 0]), d, long * 0.5), add(add(o, [0.06, 0.02, 0]), d, long)], 5), (f) => 0.011 * (1 - 0.6 * f), [1.2, 0.36, 0.26], { sides: 6 }) } x += 0.26 }
    if (kind === "jaw") { for (const k of [-1, 1]) { const pts = curve([add(o, [0.09, 0.0, 0.03]), add(o, [0.09 + k * 0.1, 0.05, 0.02]), add(o, [0.09 + k * 0.08, 0.17, 0]), add(o, [0.09, 0.21, -0.01])], 14); tube(y.of("serpFang"), pts, 0.011, grey(0.95), { sides: 7 }); for (let j = 2; j < 13; j++) { const e = unit(sub(add(o, [0.09, 0.11, 0.05]), pts[j])); tube(y.of("serpFang"), [pts[j], add(pts[j], e, 0.034)], (f) => 0.0085 * (1 - f) + 0.0005, grey(1.2), { sides: 4 }) } } x += 0.28 }
  }
  if (p.lamp) jar(y, ctx, [L / 2 - 0.1, 0.0235, 0.18], r, 1.3)
  y.pour()
})
const cork = (y: Yard, o: P3) => turned(y.of("wyrmGoods"), o, [[0.017, 0], [0.019, 0.018], [0, 0.02]], [0.85, 0.6, 0.38], { axis: X, sides: 8 })

// What a night leaves on the boards: straw trodden in off the quay, oyster shells, a dropped tankard with its ale run
// out along the grain. `spots` are where it gathers, as [x, z, how far it strays, how much]. Drawn only.
const litter = defineBuilder(z.object({ spots: z.array(z.tuple([coord, coord, num(0.1, 4), num(0, 1)])).max(40), dropped: z.array(z.tuple([coord, coord, num(-180, 180)])).max(8).default([]) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("wyrmGoods")
  const near = (x: number, w: number, far: number): P3 => { const [a, q] = [r(0, TAU), far * r(0, 1) ** 0.7]; return [x + Math.cos(a) * q, 0, w + Math.sin(a) * q] }
  for (const [x, w, far, much] of p.spots) {
    for (let i = 0; i < 70 * much; i++) {
      const o = near(x, w, far)
      const [a, long, thin, h] = [r(0, TAU), r(0.03, 0.1), r(0.0014, 0.0028), r(0.003, 0.007)]
      const [d, e] = [[Math.cos(a) * long, r(-0.002, 0.004), Math.sin(a) * long] as P3, [-Math.sin(a) * thin, 0, Math.cos(a) * thin] as P3]
      const c = mul([0.62, 0.45, 0.22], r(0.45, 1.1))
      const [q, b] = [add(o, UP, h), add(add(o, UP, h), d)]
      s.quad(add(q, e), add(b, e), sub(b, e), sub(q, e), [0, 0], [0.05, 0], [0.05, 0.01], [0, 0.01], c)
    }
    for (let i = 0; i < 5 * much; i++) {
      // Half an oyster, its cup up, pale inside and ragged at the lip.
      const o = near(x, w, far)
      const [R0, k, a] = [r(0.026, 0.042), r(0, 40), r(0, TAU)]
      s.sheet(12, 4, (u, v) => { const t = -u * TAU; const g = R0 * v * (0.8 + 0.4 * lumps(Math.cos(t) * 2 + k, Math.sin(t) * 2)); return [o[0] + Math.cos(t + a) * g * 1.35, 0.003 + 0.013 * v ** 2 + 0.003 * Math.sin(t * 5 + k) * v, o[2] + Math.sin(t + a) * g] }, (u, v) => [u * 0.1, v * 0.04], (u, v) => mul(lerp3([0.95, 0.9, 0.82], [0.3, 0.27, 0.22], v ** 3), 0.7 + 0.3 * lumps(u * 9, v * 3, k)))
    }
  }
  for (const [x, w, turn] of p.dropped) {
    const a = (turn * Math.PI) / 180
    const d: P3 = [Math.cos(a), 0, Math.sin(a)]
    const o: P3 = [x, 0.052, w]
    const staves = mul(WOOD, 1.25)
    turned(y.of("wyrmPlanks"), o, [[0, 0.002], [0.05, 0], [0.048, 0.07], [0.044, 0.142], [0.038, 0.142], [0.038, 0.02], [0, 0.018]], (f, g) => mul(staves, (f > 0.7 ? 0.35 : 0.75) + 0.35 * Math.abs(Math.sin(g * 11 * Math.PI))), { sides: 22, axis: d })
    for (const h of [0.02, 0.114]) band(y.of("wyrmIron"), add(o, d, h), 0.0495 - h * 0.02, 0.013, d, [1, 1, 1], 18, 0.0015)
  }
  y.pour()
})

export const SERPENT_FITTINGS = {
  serpentLitter: litter,
  serpentMap: map, serpentAmber: amber, serpentSign: sign, serpentLantern: lantern, serpentFloats: floats, serpentHelmLamp: helmLamp, serpentHelm: helmWall,
  serpentBar: bar, serpentSeats: seats, serpentSpread: spread, serpentNets: nets, serpentTackle: tackle, serpentAnchor: anchor, serpentRelics: relics,
}
