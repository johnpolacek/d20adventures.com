import * as THREE from "three"
import { z } from "zod"
import { M4, TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { bar, boss, chain, plate, rivet, squared, worn } from "./cell"
import { add, dye, grey, lerp, lerp3, mul, type P2, type P3, sub, timber, turned, unit, UP } from "./fair"
import { type Face, on } from "./quayside"
import { baulk, TAR } from "./serpenthall"
import { hawser } from "./serpenthall-fittings"
import { type BuildCtx, defineBuilder, num, vec2, vec3 } from "./types"
import { held, hold, seen } from "./wild"
import { band, board, bottle, cask, clamp01, cross, curve, flame, inFrame, jug, len, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// Silverhand's hideout as Opus 5.6 builds it: the low back room of a dead warehouse, tarred boards on ship's timber, with
// the harbour showing cold through every seam. A grating over the head of the table lets the moon down on whoever sits
// there. `as` keeps the solids of the part a piece stands in for. Dressed by asset-library/alternatives/hideout.ts.

const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const DOWN: P3 = [0, -1, 0]
const poured = (ctx: BuildCtx, make: (y: Yard) => void) => { const y = new Yard(ctx); make(y); y.pour() }
const near = (a: number, b: number, w: number) => Math.exp(-(((a - b) / w) ** 2))

// ── The room ─────────────────────────────────────────────────────────────────

const FACES = {
  west: { o: [-3.2, 0, 0], right: [0, 0, -1], out: X } as Face,
  east: { o: [3.2, 0, 0], right: Z, out: [-1, 0, 0] } as Face,
  north: { o: [0, 0, -11], right: X, out: Z } as Face,
  south: { o: [0, 0, 0], right: [-1, 0, 0], out: [0, 0, -1] } as Face,
}
const side = z.enum(["west", "east", "north", "south"])
// Upright boards on rails and studs, tarred once and never again. Where two have shrunk apart the night shows.
const denWall = defineBuilder(
  z.object({ side, from: num(-20, 20), to: num(-20, 20), high: num(1, 6).default(2.5), hole: z.tuple([num(-20, 20), num(-20, 20), num(0.5, 4)]).optional(), door: z.boolean().default(true), studs: z.array(num(-20, 20)).max(24).default([]), leaks: num(0, 1).default(0.3) }).strict(),
  (ctx, p) => {
    const r = ctx.rand
    const f = FACES[p.side]
    const k = r(0, 40)
    const tone = (own: number) => (q: P3): P3 => {
      const u = q[0] + q[2]
      const damp = step(0.95, 0.05, q[1] + 0.5 * (lumps(u * 1.3 + k, 2) - 0.5))
      const rub = near(q[1], 1.25, 0.45) * lumps(u * 1.7 + k, q[1] * 3)
      const c = lerp3(lerp3(TAR, [1.12, 1.04, 0.94], clamp01(rub * 0.9)), [0.42, 0.52, 0.44], damp * 0.62 * step(0.35, 0.65, lumps(u * 2.3, q[1] * 2, k)))
      return mul(c, own * (0.55 + 0.66 * lumps(u * 0.8 + k, q[1] * 1.1, 4)) * (1 - 0.35 * damp) * (1 - 0.35 * step(1.9, 2.5, q[1])))
    }
    poured(ctx, (y) => {
      const s = y.of("denBoard")
      const nail = y.of("wyrmIron")
      const spans: [number, number, number][] = p.hole ? [[p.from, p.hole[0], 0], [p.hole[0], p.hole[1], p.hole[2]], [p.hole[1], p.to, 0]] : [[p.from, p.to, 0]]
      for (const [a, b, foot] of spans) for (let u = a; u < b - 0.01; ) {
        const end = b - u < 0.32 ? b : u + r(0.15, 0.25)
        const gap = r() < p.leaks ? r(0.006, 0.013) : 0.002
        const wide = end - u - gap
        const lie = r(-0.008, 0.008)
        // A short board or two is let in where the foot has rotted off.
        const patch = !foot && r() < 0.16 ? r(0.3, 0.7) : 0
        for (const [lo, hi, q, own] of patch ? [[0, patch, 0.012, r(1.05, 1.4)], [patch, p.high, 0, r(0.7, 1.15)]] : [[foot, p.high, 0, r(0.66, 1.2)]])
          board(s, on(f, u + wide / 2, lo, lie + q - 0.014), on(f, u + wide / 2, hi, lie + q - 0.014), wide, 0.028, f.out, tone(own), r, { seg: 0.24, chamfer: 0.006, arris: 0.7, sides: [0.3, 0.3] })
        for (const v of [0.5, 1.5, 2.3]) if (v > foot) for (const e of [-0.28, 0.28]) rivet(nail, on(f, u + wide * (0.5 + e), v + r(-0.015, 0.015), lie), f.out, r(0.006, 0.009), [0.7, 0.55, 0.45])
        if (gap > 0.005) {
          // The water throws its light up, so a seam is brightest low down.
          const g = y.of("denLeak")
          const [lo, hi] = [Math.max(foot, r(0, 0.8)), r(1.3, p.high)]
          if (hi > lo + 0.1) g.quad(on(f, end - gap - 0.002, lo, -0.03), on(f, end + 0.002, lo, -0.03), on(f, end + 0.002, hi, -0.03), on(f, end - gap - 0.002, hi, -0.03), [0, r(0, 0.3)], [1, r(0, 0.3)], [1, r(0.7, 1)], [0, r(0.7, 1)], [1, 1, 1])
        }
        u = end
      }
      const back = y.of("wyrmDark")
      for (const [a, b, foot] of spans) back.quad(on(f, a, foot, -0.034), on(f, b, foot, -0.034), on(f, b, p.high, -0.034), on(f, a, p.high, -0.034), [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1])
      const oak = y.of("denOak")
      const smoked = (own: number) => (q: P3, rub: number): P3 => mul(lerp3([0.8, 0.74, 0.68], [1.45, 1.3, 1.1], rub * 0.55), own * (0.55 + 0.6 * lumps(q[0] * 3, q[1] * 1.6, q[2] * 3)) * (0.55 + 0.45 * step(0, 0.5, q[1])))
      const clear = (u: number, w = 0) => !p.hole || u + w < p.hole[0] || u - w > p.hole[1]
      for (const u of p.studs) if (clear(u, 0.06)) baulk(oak, on(f, u, 0, 0.055), on(f, u, p.high - 0.02, 0.055), 0.13, 0.11, f.out, smoked(r(0.85, 1.15)), r, { fine: 0.2 })
      const runs = p.hole ? [[p.from, p.hole[0]], [p.hole[1], p.to]] : [[p.from, p.to]]
      for (const [a, b] of runs) if (b - a > 0.2) {
        baulk(oak, on(f, a, 0.09, 0.04), on(f, b, 0.09, 0.04), 0.18, 0.08, f.out, smoked(0.62), r, { fine: 0.3 })
        baulk(oak, on(f, a, 1.02, 0.03), on(f, b, 1.02, 0.03), 0.12, 0.06, f.out, smoked(r(0.9, 1.1)), r, { fine: 0.3 })
      }
      if (p.hole && p.door) {
        // The way in: a frame gone black with hands, and the lane outside it.
        const [a, b, top] = p.hole
        for (const u of [a - 0.05, b + 0.05]) baulk(oak, on(f, u, 0, 0.01), on(f, u, top + 0.06, 0.01), 0.12, 0.2, f.out, smoked(1.1), r, { fine: 0.16 })
        baulk(oak, on(f, a - 0.16, top + 0.07, 0.03), on(f, b + 0.16, top + 0.07, 0.03), 0.16, 0.22, f.out, smoked(1), r, { fine: 0.16 })
        y.of("denLane").quad(on(f, a - 0.6, 0, -1.2), on(f, b + 0.6, 0, -1.2), on(f, b + 0.6, 2.5, -1.2), on(f, a - 0.6, 2.5, -1.2), [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1])
      }
    })
    if (p.hole && p.door) {
      const [a, b, top] = p.hole
      const o = on(f, b, 0, -0.06)
      leaf(ctx, M4(o[0], 0, o[2], -1.22), b - a, top, r)
    }
  }
)
// A ledged door on its hinge at the origin, running along +x, its face toward +z.
function leaf(ctx: BuildCtx, m: THREE.Matrix4, w: number, h: number, r: Rand) {
  inFrame(ctx, m, (y) => {
    const s = y.of("denBoard")
    const n = Math.round(w / 0.19)
    for (let i = 0; i < n; i++) board(s, [((i + 0.5) * w) / n, 0.015, 0], [((i + 0.5) * w) / n, h - 0.02, 0], w / n - 0.004, 0.045, Z, mul([0.95, 0.88, 0.8], r(0.75, 1.15)), r, { back: true, seg: 0.4 })
    for (const v of [0.3, 1.08, h - 0.3]) for (const e of [-1, 1]) board(s, [0.03, v, e * 0.036], [w - 0.03, v, e * 0.036], 0.15, 0.028, [0, 0, e], mul(TAR, 1.2), r)
    const iron = y.of("wyrmIron")
    for (const v of [0.3, h - 0.3]) for (const e of [-1, 1]) { bar(iron, [0, v, e * 0.055], [w * 0.8, v, e * 0.055], 0.05, 0.01, [0, 0, e], r); for (let u = 0.08; u < w * 0.78; u += 0.17) rivet(iron, [u, v, e * 0.06], [0, 0, e], 0.012) }
    ringPull(iron, [w - 0.12, 1.1, 0.05], Z)
  })
}
const ringPull = (iron: Soup, o: P3, n: P3) => {
  boss(iron, o, n, [[0.036, 0], [0.034, 0.008], [0.014, 0.012], [0.012, 0.02], [0, 0.022]], grey(1.1))
  const right = unit(cross(UP, n))
  tube(iron, Array.from({ length: 17 }, (_, i): P3 => { const a = (i / 16) * TAU; return add(add(add(o, n, 0.02), right, Math.sin(a) * 0.05), UP, -0.05 + Math.cos(a) * 0.05) }), 0.0065, grey(1.3), { sides: 6, caps: false })
}

// Two leaves onto the water, barred, with the cold coming in round them.
const denGate = defineBuilder(z.object({ w: num(0.6, 4).default(1.6), h: num(1, 4).default(2.06) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const { w, h } = p
  poured(ctx, (y) => {
    const s = y.of("denBoard")
    const oak = y.of("denOak")
    const iron = y.of("wyrmIron")
    const glow = y.of("denLeak")
    y.of("wyrmDark").quad([-w / 2 - 0.02, 0, 0.003], [w / 2 + 0.02, 0, 0.003], [w / 2 + 0.02, h, 0.003], [-w / 2 - 0.02, h, 0.003], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1])
    const thread = (a: P3, b: P3, wide: P3, n: number) => { for (let i = 0; i < n; i++) { if (r() < 0.42) continue; const [p0, p1] = [lerp3(a, b, i / n), lerp3(a, b, (i + r(0.5, 1)) / n)]; const [e, g] = [r(0.15, 0.5), r(0.1, 0.45)]; glow.quad(p0, p1, add(p1, wide, g), add(p0, wide, e), [0, i / n], [1, i / n], [1, i / n + 0.03], [0, i / n + 0.03], [1, 1, 1]) } }
    thread([-w / 2, 0.001, 0.004], [w / 2, 0.001, 0.004], [0, 0.02, 0], 26)
    for (const e of [-1, 1]) thread([e * (w / 2 - 0.004), e > 0 ? 0 : h, 0.004], [e * (w / 2 - 0.004), e > 0 ? h : 0, 0.004], [-0.012, 0, 0], 22)
    thread([0.004, 0, 0.004], [0.004, h, 0.004], [-0.008, 0, 0], 20)
    const tone = (own: number) => (q: P3): P3 => mul(lerp3([0.72, 0.68, 0.62], [0.5, 0.6, 0.55], step(0.7, 0, q[1])), own * (0.6 + 0.6 * lumps(q[0] * 3, q[1] * 1.4, 5)) * (0.5 + 0.5 * step(0, 0.5, q[1])))
    for (const e of [-1, 1]) {
      const n = 4
      const [a, b] = [0.004, w / 2 - 0.004]
      for (let i = 0; i < n; i++) board(s, [e * lerp(a, b, (i + 0.5) / n), 0.022, 0.035], [e * lerp(a, b, (i + 0.5) / n), h - 0.02, 0.035], (b - a) / n - r(0.001, 0.005), 0.04, Z, tone(r(0.75, 1.2)), r, { seg: 0.24, sides: [0.3, 0.3] })
      for (const v of [0.34, 1.7]) { board(s, [e * a, v, 0.072], [e * b, v, 0.072], 0.17, 0.034, Z, tone(1.25), r); bar(iron, [e * b, v, 0.094], [e * (a + 0.12), v, 0.094], 0.06, 0.012, Z, r); for (let i = 0; i < 5; i++) rivet(iron, [e * lerp(a + 0.16, b - 0.06, i / 4), v, 0.1], Z, 0.013) }
      const [p0, p1]: P3[] = [[e * (b - 0.06), 0.43, 0.07], [e * (a + 0.08), 1.6, 0.07]]
      board(s, p0, p1, 0.14, 0.032, Z, tone(1.1), r)
      // Keeps for the bar.
      for (const u of [0.24, 0.62]) { const x = e * u * (w / 2) * 1.1; bar(iron, [x, 0.98, 0.075], [x, 1.2, 0.075], 0.05, 0.014, Z, r); tube(iron, curve([[x, 1.01, 0.08], [x, 1.0, 0.19], [x, 1.1, 0.2], [x, 1.2, 0.2]], 8), [0.02, 0.007], grey(1.2), { sides: 6 }) }
      baulk(oak, [e * (w / 2 + 0.09), 0, 0.06], [e * (w / 2 + 0.09), h + 0.02, 0.06], 0.17, 0.17, Z, (q, rub) => mul(lerp3([0.8, 0.74, 0.68], [1.4, 1.25, 1.1], rub * 0.5), 0.6 + 0.5 * lumps(q[0] * 3, q[1] * 2)), r, { fine: 0.16 })
    }
    baulk(oak, [-w / 2 - 0.26, h + 0.1, 0.07], [w / 2 + 0.26, h + 0.1, 0.07], 0.2, 0.2, Z, (q, rub) => mul(lerp3([0.8, 0.74, 0.68], [1.4, 1.25, 1.1], rub * 0.5), 0.6 + 0.5 * lumps(q[0] * 2, q[1] * 3)), r, { fine: 0.16 })
    baulk(oak, [-w / 2 + 0.03, 1.09, 0.142], [w / 2 - 0.05, 1.11, 0.142], 0.13, 0.085, Z, (q, rub) => mul([1.25, 1.12, 0.96], (0.6 + 0.6 * lumps(q[0] * 4, 3)) * (1 + rub * 0.4)), r, { fine: 0.12 })
  })
})

let beam: THREE.PlaneGeometry | null = null
// What holds the roof up: joists, two girders on posts, their struts, and what years of hoisting have left hanging.
const denFrame = defineBuilder(
  z.object({ joists: z.array(num(-20, 20)).max(30), girders: z.array(num(-6, 6)).max(4), posts: z.array(vec2).max(8), from: num(-20, 20), to: num(-20, 20), half: num(1, 6).default(3.2), under: num(1, 5).default(2.08), roof: num(1.5, 6).default(2.5), well: z.tuple([num(-6, 6), num(-20, 20), num(-6, 6), num(-20, 20)]), shafts: z.boolean().default(false) }).strict(),
  (ctx, p) => {
    const r = ctx.rand
    poured(ctx, (y) => {
      const oak = y.of("denOak")
      const iron = y.of("wyrmIron")
      const rope = y.of("quayRope")
      const tone = (own: number) => (q: P3, rub: number): P3 => mul(lerp3([0.78, 0.71, 0.64], [1.4, 1.26, 1.08], rub * 0.6), own * (0.56 + 0.62 * lumps(q[0] * 2, q[1] * 2, q[2] * 2)))
      const [wx0, wz0, wx1, wz1] = p.well
      for (const w of p.joists) {
        const cut = w > wz0 + 0.05 && w < wz1 - 0.05
        for (const [a, b] of cut ? [[-p.half, wx0 - 0.02], [wx1 + 0.02, p.half]] : [[-p.half, p.half]]) baulk(oak, [a, p.roof - 0.08, w], [b, p.roof - 0.08, w], 0.12, 0.17, DOWN, tone(r(0.75, 1.15)), r, { fine: 0.22 })
      }
      for (const u of p.girders) {
        baulk(oak, [u, p.under + 0.14, p.from], [u, p.under + 0.14, p.to], 0.27, 0.28, DOWN, tone(r(0.95, 1.1)), r, { fine: 0.18 })
        for (const w of [-2.2, -5.4, -8.9]) {
          for (const d of [-0.14, 0.14]) { for (const [a, b, n] of [[[-0.142, 0.27], [-0.142, -0.004], [-1, 0, 0]], [[-0.142, -0.004], [0.142, -0.004], DOWN], [[0.142, -0.004], [0.142, 0.27], X]] as [P2, P2, P3][]) bar(iron, [u + a[0], p.under + a[1], w + d], [u + b[0], p.under + b[1], w + d], 0.05, 0.01, n, r) }
        }
      }
      for (const [u, w] of p.posts) {
        const own = r(0.95, 1.1)
        baulk(oak, [u, 0, w], [u, p.under + 0.02, w], 0.24, 0.24, Z, (q, rub) => mul(lerp3([0.9, 0.82, 0.73], [1.6, 1.42, 1.18], clamp01(rub * 0.45 + near(q[1], 1.2, 0.4) * 0.3)), own * (0.45 + 0.55 * step(0, 0.5, q[1])) * (0.62 + 0.55 * lumps(q[0] * 5, q[1] * 1.6, q[2] * 5))), r, { fine: 0.09, chip: 1.2 })
        for (const v of [0.14, 1.92]) for (const [n, x] of [[Z, X], [mul(Z, -1), X], [X, Z], [mul(X, -1), Z]] as [P3, P3][]) { const c = add([u, v, w] as P3, n, 0.123); p.shafts ? squared(iron, add(c, x, -0.124), add(c, x, 0.124), 0.06, 0.01, n, r, (q) => { const k = lumps(q[0] * 19, q[1] * 24, q[2] * 19); return mul(lerp3([1.15, 1.12, 1.08], [1.6, 0.92, 0.55], step(0.46, 0.66, k)), 0.55 + 0.9 * lumps(q[0] * 60, q[1] * 60, q[2] * 60)) }, { lit: 2.4 }) : bar(iron, add(c, x, -0.124), add(c, x, 0.124), 0.06, 0.01, n, r, 0.4) }
        // Each band is held by a pair of clenched bolts.
        if (p.shafts) for (const v of [0.14, 1.92]) for (const [n, x] of [[Z, X], [mul(Z, -1), X], [X, Z], [mul(X, -1), Z]] as [P3, P3][]) for (const e of [-0.075, 0.075]) rivet(iron, add(add([u, v, w] as P3, n, 0.128), x, e), n, 0.017)
        for (const d of [-1, 1]) baulk(oak, [u, 1.58, w + d * 0.1], [u, p.under + 0.05, w + d * 0.6], 0.12, 0.1, [0, -0.7, d * 0.7], tone(1.05), r, { fine: 0.14 })
        // A hank of line on a peg.
        const c: P3 = [u - Math.sign(u) * 0.14, 1.42, w + r(-0.04, 0.04)]
        turned(oak, add(c, [Math.sign(u) * 0.03, 0.06, 0]), [[0.013, 0], [0.012, 0.09], [0.017, 0.1], [0, 0.112]], [1.3, 1.1, 0.9], { axis: [-Math.sign(u), 0, 0], sides: 8 })
        for (let k = 0; k < 6; k++) tube(rope, Array.from({ length: 21 }, (_, i): P3 => { const a = (i / 20) * TAU; return [c[0] - Math.sign(u) * (0.008 * k + 0.008 * Math.sin(a * 2 + k)), c[1] - 0.18 + Math.cos(a) * (0.23 + 0.011 * k), c[2] + Math.sin(a) * (0.07 + 0.009 * k)] }), 0.009, grey(0.75 + 0.05 * k), { sides: 5, caps: false })
      }
      // Trimmers round the well and the grating laid in it.
      for (const u of [wx0, wx1]) baulk(oak, [u, p.roof - 0.08, wz0], [u, p.roof - 0.08, wz1], 0.12, 0.2, DOWN, tone(1.1), r, { fine: 0.16 })
      const grate = y.of("denOak")
      const [nx, nz] = [5, 5]
      for (let i = 1; i < nx; i++) baulk(grate, [lerp(wx0, wx1, i / nx), p.roof + 0.01, wz0], [lerp(wx0, wx1, i / nx), p.roof + 0.01, wz1], 0.055, 0.05, DOWN, tone(1.2), r, { fine: 0.2 })
      for (let i = 1; i < nz; i++) baulk(grate, [wx0, p.roof + 0.035, lerp(wz0, wz1, i / nz)], [wx1, p.roof + 0.035, lerp(wz0, wz1, i / nz)], 0.05, 0.045, DOWN, tone(1.1), r, { fine: 0.2 })
      y.of("denMoon").quad([wx0 - 0.5, p.roof + 0.5, wz0 - 0.5], [wx1 + 0.5, p.roof + 0.5, wz0 - 0.5], [wx1 + 0.5, p.roof + 0.5, wz1 + 0.5], [wx0 - 0.5, p.roof + 0.5, wz1 + 0.5], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1])
      const mid: P3 = [(wx0 + wx1) / 2, 0, (wz0 + wz1) / 2]
      beam ??= new THREE.PlaneGeometry(1, 1)
      if (!p.shafts) for (const [k, w] of [[0.3, 1.25], [1.35, 1.05], [2.4, 1.15]]) ctx.b.add(beam, ctx.mat("denBeam"), M4(mid[0], 1.72, mid[2] - 0.12, k, w, 3.1, 1), { uv: "keep", skipSight: true })
      // Lines slack along the girders, hooks, and a block on a strop.
      for (const [a, b, sag] of [[[-1.42, 2.06, -1.2], [-1.42, 2.06, -3.4], 0.16], [[1.44, 2.05, -4.1], [1.44, 2.05, -6.9], 0.2], [[-1.5, 2.05, -7.6], [1.5, 2.05, -9.9], 0.22]] as [P3, P3, number][]) hawser(rope, a, b, 0.013, grey(0.85), sag)
      for (const [x, w] of [[-1.6, -5.2], [1.6, -5.0], [-0.62, -4.9], [2.4, -6.2]] as P2[]) {
        const o: P3 = [x, Math.abs(x) === 1.6 ? p.under : p.roof - 0.16, w]
        chain(iron, o, add(o, UP, -0.24), r, { long: 0.03, wide: 0.011, thick: 0.004 })
        tube(iron, curve([add(o, UP, -0.24), add(o, UP, -0.33), add(o, [0.05, -0.39, 0]), add(o, [0.09, -0.34, 0]), add(o, [0.085, -0.29, 0])], 12), (g) => 0.01 * (1 - 0.7 * g), grey(1.2), { sides: 7 })
      }
    })
    if (!p.shafts) return
    // The moon through the grating: one shaft to a gap, close under the roof and opening as it falls, with the haze of
    // the room lit about them. One set faces down the room and one across it.
    poured(seen(ctx), (y) => {
      const s = y.of("denBeam")
      const [wx0, wz0, wx1, wz1] = p.well
      const shaft = (across: boolean, a: number, b: number, wide: number, foot: number, deep: number, low: number, gain: number) => {
        const at = (u: number, v: number): P3 => { const c = lerp(a, b, v) + (u - 0.5) * lerp(wide, foot, v); const g = deep + (u - 0.5) * 0.06; return across ? [g, lerp(p.roof - 0.02, low, v), c] : [c, lerp(p.roof - 0.02, low, v), g] }
        s.sheet(4, 10, at, (u, v) => [u, 0.57 + 0.43 * v ** 0.8], () => grey(gain))
      }
      const [cx, cz] = [(wx0 + wx1) / 2, (wz0 + wz1) / 2]
      for (let i = 0; i < 5; i++) {
        const f = (i + 0.5) / 5 - 0.5
        const own = [0.55, 0.85, 0.7, 0.9, 0.6][i]
        shaft(false, cx + f * (wx1 - wx0) * 0.8, cx + f * (wx1 - wx0) * 1.7, 0.25, 1.05, cz - 0.1 + (i % 2) * 0.16, [0.5, 0.2, 0.7, 0.3, 0.55][i], own)
        shaft(true, cz + f * (wz1 - wz0) * 0.94, cz - 0.12 + f * (wz1 - wz0) * 1.4, 0.3, 0.56, cx - 0.1 + (i % 2) * 0.16, [0.9, 1.1, 0.8, 1.05, 0.95][i], own * 0.3)
      }
      for (const across of [false, true]) shaft(across, across ? cz : cx, across ? cz - 0.1 : cx, 1.35, 2.6, across ? cx + 0.3 : cz + 0.3, 0.1, across ? 0.15 : 1.4)
    })
  }
)

// ── Contraband ───────────────────────────────────────────────────────────────

const PINE = ["#c79a68", "#b08a62", "#cfae84", "#967350", "#a9977e"]
// Deal boards on battens, rope at the ends, iron at the corners. No merchant's mark: where one was, the wood is shaved white.
function box(y: Yard, o: P3, [w, h, d]: P3, yaw: number, r: Rand, { open = false, scraped = true } = {}) {
  const [x, q]: P3[] = [[Math.cos(yaw), 0, -Math.sin(yaw)], [Math.sin(yaw), 0, Math.cos(yaw)]]
  const s = y.of("denDeal")
  const iron = y.of("wyrmIron")
  const hue = dye(r.pick(PINE), r(0.8, 1.15))
  const faces: [P3, P3, number, number][] = [[q, x, w / 2, d / 2], [mul(q, -1), mul(x, -1), w / 2, d / 2], [x, mul(q, -1), d / 2, w / 2], [mul(x, -1), q, d / 2, w / 2]]
  faces.forEach(([out, right, half, deep], k) => {
    const f: Face = { o: add(o, out, deep), right, out }
    const n = Math.max(2, Math.round(h / 0.17))
    const mark = scraped && k % 2 === 0 ? [r(-0.1, 0.1) * half, h * r(0.45, 0.6), half * r(0.28, 0.42), h * r(0.12, 0.18)] : null
    const dirt = (own: number) => (p: P3): P3 => {
      const u = (p[0] - o[0]) * right[0] + (p[2] - o[2]) * right[2]
      const v = p[1] - o[1]
      let c = mul(hue, own * (0.55 + 0.6 * lumps(p[0] * 3, p[1] * 3, p[2] * 3)) * (0.6 + 0.4 * step(0, 0.25, v)) * (0.72 + 0.28 * step(half, half * 0.75, Math.abs(u))))
      if (mark) c = lerp3(c, mul(hue, 1.75), clamp01(1.6 - 1.6 * Math.max(Math.abs(u - mark[0]) / mark[2], Math.abs(v - mark[1]) / mark[3]) ** 3) * (0.5 + 0.5 * lumps(u * 26, v * 5)))
      return c
    }
    for (let i = 0; i < n; i++) board(s, on(f, -half + 0.004, ((i + 0.5) * h) / n, -0.016 + r(-0.003, 0.003)), on(f, half - 0.004, ((i + 0.5) * h) / n, -0.016 + r(-0.003, 0.003)), h / n - r(0.004, 0.012), 0.024, out, dirt(r(0.72, 1.15)), r, { ends: false, seg: 0.09, sides: [0.3, 0.3] })
    for (const e of [-1, 1]) board(s, on(f, e * (half - 0.055), 0.002, 0.008), on(f, e * (half - 0.055), h - 0.002, 0.008), 0.1, 0.026, out, mul(hue, r(0.75, 1.1)), r, { seg: 0.3 })
    if (k % 2 === 0) board(s, on(f, -half + 0.11, 0.07, 0.006), on(f, half - 0.11, h - 0.07, 0.006), 0.085, 0.022, out, mul(hue, r(0.75, 1.05)), r, { seg: 0.3 })
    else {
      // A rope becket to lift it by.
      const [a, b] = [on(f, -0.13, h * 0.66, 0.01), on(f, 0.13, h * 0.66, 0.01)]
      tube(y.of("quayRope"), curve([a, add(add(a, out, 0.03), UP, -0.04), add(add(lerp3(a, b, 0.5), out, 0.045), UP, -0.095), add(add(b, out, 0.03), UP, -0.04), b], 14), 0.011, grey(1), { sides: 6 })
      for (const e of [a, b]) turned(y.of("quayRope"), e, [[0.02, 0], [0.024, 0.012], [0.012, 0.026], [0, 0.028]], grey(1), { axis: out, sides: 8 })
    }
    for (const e of [-1, 1]) for (const v of [0.05, h - 0.05]) { bar(iron, on(f, e * half, v, 0.022), on(f, e * (half - 0.15), v, 0.022), 0.045, 0.005, out, r); for (const g of [0.035, 0.12]) rivet(iron, on(f, e * (half - g), v, 0.024), out, 0.0075) }
  })
  const lid = (m: (a: number, b: number, c: number) => P3, up: P3, n = Math.max(3, Math.round(d / 0.17))) => {
    for (let i = 0; i < n; i++) board(s, m(-w / 2, 0, -d / 2 + ((i + 0.5) * d) / n), m(w / 2, 0, -d / 2 + ((i + 0.5) * d) / n), d / n - 0.006, 0.026, up, (p) => mul(hue, 0.6 + 0.7 * lumps(p[0] * 4, p[2] * 4, 2)), r, { seg: 0.2, back: true })
    for (const e of [-1, 1]) board(s, m(e * w * 0.34, 0.024, -d / 2 + 0.02), m(e * w * 0.34, 0.024, d / 2 - 0.02), 0.09, 0.024, up, mul(hue, 1), r)
  }
  const at = (a: number, b: number, c: number) => add(add(add(o, x, a), UP, b), q, c)
  if (!open) return lid((a, b, c) => at(a, h + 0.002 + b, c), UP)
  // Prised up and slid back, on a bed of straw with the necks of bottles in it.
  const tip = 0.3
  lid((a, b, c) => at(a, h + 0.1 + b * Math.cos(tip) - (c + d * 0.3) * Math.sin(tip) * 0.42, c - d * 0.34 - b * Math.sin(tip)), unit([q[0] * Math.sin(tip * 0.42), 1, q[2] * Math.sin(tip * 0.42)]))
  const straw = y.of("denStraw")
  straw.sheet(16, 16, (u, v) => at((u - 0.5) * (w - 0.05), h - 0.05 + 0.05 * lumps(u * 7, v * 7, 3), (0.5 - v) * (d - 0.05)), (u, v) => [u * w, v * d], (u, v) => grey(0.35 + 0.55 * lumps(u * 9, v * 9)))
  for (let i = 0; i < 130; i++) blade(straw, at(r(-0.46, 0.46) * w, h - 0.03 + r(0, 0.05), r(-0.1, 0.5) * d), r(0, TAU), r(0.08, 0.24), r(-0.03, 0.06), r)
  for (let i = 0; i < 6; i++) inFrameOf(at((-0.32 + (i % 3) * 0.3) * w, h - 0.07, (0.1 + 0.24 * Math.floor(i / 3)) * d), (p) => bottle(y, p, r, 0.95))
}
const inFrameOf = (o: P3, make: (o: P3) => void) => make(o)
// One stalk, bowed by the bundle it came out of and thin at its end.
function blade(s: Soup, o: P3, a: number, long: number, rise: number, r: Rand) {
  const d: P3 = [Math.cos(a), 0, Math.sin(a)]
  const side = cross(d, UP)
  const w = r(0.0018, 0.0046)
  const tone = mul(r() < 0.3 ? [0.56, 0.66, 0.32] : r() < 0.4 ? [0.62, 0.52, 0.36] : [1, 0.84, 0.5], r(0.45, 1.1))
  const [bow, kink, lift] = [r(-0.13, 0.13) * long, r() < 0.2 ? r(-0.16, 0.16) * long : 0, r(0, 0.05) * long]
  const n = long > 0.12 ? 4 : 2
  const at = (f: number, e: number): P3 => add(add(add(o, d, long * f), UP, rise * f + lift * Math.sin(f * Math.PI)), side, bow * 4 * f * (1 - f) + kink * Math.max(0, f - 0.6) + e * w * (1 - 0.6 * f))
  for (let i = 0; i < n; i++) { const [f, g] = [i / n, (i + 1) / n]; s.quad(at(f, -1), at(f, 1), at(g, 1), at(g, -1), [0, f], [0.01, f], [0.01, g], [0, g], mul(tone, 0.8 + 0.3 * f)) }
}

// Oilskin thrown over a stack and corded down, its corners gathered.
function shroud(y: Yard, o: P3, [w, h, d]: P3, yaw: number, r: Rand, hem = 0.12) {
  const s = y.of("denOilskin")
  const k = r(0, 60)
  const [x, q]: P3[] = [[Math.cos(yaw), 0, -Math.sin(yaw)], [Math.sin(yaw), 0, Math.cos(yaw)]]
  const [nu, nv] = [132, 30]
  const own = r(0.85, 1.2)
  const fold = (a: number, v: number) => (0.5 + 0.5 * Math.sin(a * 11 + k + Math.sin(a * 3 + k) * 2.1 + v * 1.4)) ** 2.4 * 0.62 + (0.5 + 0.5 * Math.sin(a * 24 + k * 2 + Math.sin(a * 5) * 1.5 - v * 1.1)) ** 3 * 0.2 * v + 0.3 * lumps(Math.cos(a) * 3 + k, Math.sin(a) * 3, v * 1.6)
  const spot = (u: number, v: number): P3 => {
    const a = u * TAU
    const [c, e] = [Math.cos(a), Math.sin(a)]
    const m = (Math.abs(c) ** 6 + Math.abs(e) ** 6) ** (-1 / 6)
    const corner = step(1.1, 1.3, m)
    if (v < 0.42) {
      const f = v / 0.42
      const g = f ** 0.8
      return add(add(add(o, x, c * m * (w / 2 + 0.012) * g), q, e * m * (d / 2 + 0.012) * g), UP, h + 0.02 + 0.05 * (lumps(c * g * 2.6 + k, e * g * 2.6) - 0.5) * (1 - f ** 3) - 0.045 * (1 - f * f) * (1 - near(c * g, 0, 0.25)) - 0.03 * f ** 5 + 0.012 * Math.sin((c * 7 + e * 4) * g + k) * f)
    }
    const f = (v - 0.42) / 0.58
    const drop = f * (h - hem * (0.5 + 1.1 * lumps(u * 11 + k, 2)))
    const out = 0.02 + 0.2 * f ** 0.9 * fold(a, f) + corner * 0.13 * f + 0.05 * (near(drop, h * 0.34, 0.1) + near(drop, h * 0.68, 0.12)) * (0.4 + fold(a, f))
    // The cord bites in round the middle.
    const cord = 0.96 * near(drop, h * 0.5, 0.05)
    const push = out * (1 - cord)
    return add(add(add(o, x, c * m * (w / 2 + push)), q, e * m * (d / 2 + push)), UP, h - 0.006 - drop)
  }
  s.sheet(nu, nv, spot, (u, v) => { const p = spot(u, v); return v < 0.42 ? [p[0], p[2]] : [u * (w + d) * 2, v * (h + 0.4)] }, (u, v) => {
    const f = clamp01((v - 0.42) / 0.58)
    return mul([1, 1, 1], own * (v < 0.42 ? 0.75 + 0.5 * lumps(u * 9, v * 9, k) : lerp(0.3, 1.5, clamp01(fold(u * TAU, f) * 1.15)) * (0.8 + 0.2 * f)))
  })
  const rope = y.of("quayRope")
  const ring = Array.from({ length: 61 }, (_, i): P3 => { const p = spot(i / 60, 0.42 + 0.58 * 0.5); const c = sub(p, o); const g = 1 + 0.012 / Math.max(0.2, Math.hypot(c[0], c[2])); return [o[0] + c[0] * g, o[1] + h * 0.5 + 0.008 * Math.sin(i * 1.7), o[2] + c[2] * g] })
  for (const e of [0, 0.024]) tube(rope, ring.map((p) => add(p, UP, e)), 0.0115, grey(1.05), { sides: 6, caps: false })
  const top = (a: P3, b: P3) => { const pts = Array.from({ length: 15 }, (_, i) => { const p = lerp3(a, b, i / 14); return add(p, UP, 0.03 + 0.008 * Math.sin(i)) }); tube(rope, [add(a, UP, -h * 0.5 + 0.02), add(a, UP, -0.05), ...pts, add(b, UP, -0.05), add(b, UP, -h * 0.5 + 0.02)], 0.0105, grey(1), { sides: 6 }) }
  const at = (a: number, c: number): P3 => add(add(add(o, x, a), q, c), UP, h)
  top(at(-w / 2 - 0.035, r(-0.1, 0.1) * d), at(w / 2 + 0.035, r(-0.1, 0.1) * d))
  top(at(r(-0.1, 0.1) * w, -d / 2 - 0.035), at(r(-0.1, 0.1) * w, d / 2 + 0.035))
}

// The set's stack of two crates, dressed as one of four things a smuggler piles against a wall.
const denStack = defineBuilder(z.object({ as: held, size: num(0.2, 3), look: z.enum(["crates", "oilskin", "open", "bales"]).default("crates") }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  const k = p.size
  poured(ctx, (y) => {
    const [u, w, turn] = [r(-0.05, 0.05) * k, r(-0.04, 0.04) * k, r(-0.32, 0.32)]
    if (p.look === "open") return box(y, [0, 0, 0], [k, k, k], 0, r, { open: true })
    if (p.look === "oilskin") return shroud(y, [0, 0, 0], [k * 0.98, k * 1.46, k * 0.98], 0, r)
    box(y, [0, 0, 0], [k, k, k], 0, r)
    if (p.look === "crates") return box(y, [u, k + 0.03, w], [k * 0.78, k * 0.6, k * 0.72], turn, r, { scraped: r() < 0.6 })
    roll(y, [u - 0.16 * k, k + 0.03, w], k * 0.95, r)
    roll(y, [u + 0.18 * k, k + 0.03, w], k * 0.9, r)
    roll(y, [u + 0.01 * k, k + 0.03 + 0.24 * k, w], k * 0.88, r)
  })
})
// A bolt of dear cloth rolled in canvas, lying along +z.
function roll(y: Yard, o: P3, long: number, r: Rand) {
  const R = long * 0.155
  const c = add(o, UP, R)
  const k = r(0, 20)
  const hue = dye(r.pick(["#7c2f2a", "#33505c", "#5c4a6a", "#8c6a35", "#4c5a3c"]), r(0.8, 1.1))
  const shell = y.of("wyrmSackcloth")
  shell.sheet(30, 22, (u, v) => { const a = u * TAU; const q = R * (1 + 0.16 * (lumps(Math.cos(a) * 2 + k, Math.sin(a) * 2, v * 4) - 0.5) + 0.05 * Math.sin(a * 5 + v * 6 + k) - 0.15 * (near(v, 0.24, 0.035) + near(v, 0.76, 0.035))); return add(add(add(c, X, Math.cos(a) * q * 1.05), UP, Math.sin(a) * q * (Math.sin(a) > 0 ? 0.93 : 1) - R * 0.1 * (2 * v - 1) ** 2 * (Math.sin(a) > -0.5 ? 1 : 0)), Z, (v - 0.5) * long * (0.94 + 0.05 * lumps(Math.cos(a) * 4 + k, Math.sin(a) * 4))) }, (u, v) => [u * TAU * R, v * long], (u, v) => mul([0.95, 0.82, 0.62], 0.6 + 0.6 * lumps(u * 7, v * 9, k)))
  for (const e of [-1, 1]) {
    const s = y.of("denCloth")
    const n = 90
    const at = (i: number): P3 => { const g = i / n; const a = g * TAU * 6; const q = R * (0.08 + 0.88 * g); return add(add(add(c, X, Math.cos(a) * q * e), UP, Math.sin(a) * q), Z, e * (long * 0.485 - 0.01 * Math.sin(g * 40) - 0.02 * g)) }
    s.sheet(20, 7, (u, v) => { const a = -u * TAU * e; return add(add(add(c, X, Math.cos(a) * R * 0.97 * v), UP, Math.sin(a) * R * 0.97 * v), Z, e * long * 0.47) }, (u, v) => [v * Math.cos(u * TAU) * R, v * Math.sin(u * TAU) * R], (u, v) => mul(hue, 0.42 + 0.5 * v))
    for (let i = 0; i < 46; i++) { const a = r(0, TAU); const o1: P3 = add(add(add(c, X, Math.cos(a) * R), UP, Math.sin(a) * R * 0.94), Z, e * long * 0.475); blade(shell, o1, e * (Math.PI / 2) + r(-0.6, 0.6), r(0.02, 0.06), r(-0.03, 0.006), r) }
    tube(s, Array.from({ length: n + 1 }, (_, i) => at(i)), [0.0045, 0.012], mul(hue, 1.25), { sides: 5, caps: false })
  }
  for (const v of [0.24, 0.76]) tube(y.of("quayRope"), Array.from({ length: 19 }, (_, i): P3 => { const a = (i / 18) * TAU; return add(add(add(c, X, Math.cos(a) * R * 0.97), UP, Math.sin(a) * R * 0.97), Z, (v - 0.5) * long * 0.94) }), 0.008, grey(1), { sides: 5, caps: false })
}
// A cask on the set's own spot, with a lashing round it and a smaller one on its head.
const denCask = defineBuilder(z.object({ as: held, r: num(0.1, 1), h: num(0.2, 2), top: z.boolean().default(true) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  poured(ctx, (y) => {
    cask(y, [0, 0, 0], p.r, p.h, r, { tone: mul([0.92, 0.78, 0.6], r(0.85, 1.05)), staves: 20 })
    if (p.top) { cask(y, [0.02, p.h + 0.19, -0.2], 0.17, 0.42, r, { axis: Z, tone: mul([0.98, 0.8, 0.58], r(0.85, 1.05)), staves: 14, heads: 2 }); for (const e of [-1, 1]) timber(y.of("denOak"), [e * 0.15, p.h + 0.03, -0.19], [e * 0.15, p.h + 0.03, 0.19], 0.06, 0.06, UP, [1, 0.88, 0.7], r, { hewn: true, back: true, wander: 0 }) }
  })
})
// A plank on iron brackets under the joists, with small dear things on it.
const denShelf = defineBuilder(z.object({ side, from: num(-20, 20), to: num(-20, 20), v: num(0.5, 3).default(1.72), deep: num(0.1, 0.6).default(0.27), brackets: z.array(num(-20, 20)).max(8) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const f = FACES[p.side]
  poured(ctx, (y) => {
    const s = y.of("denDeal")
    for (const e of [0.25, 0.75]) board(s, on(f, p.from, p.v - 0.018, 0.03 + p.deep * e), on(f, p.to, p.v - 0.018, 0.03 + p.deep * e), p.deep / 2 - 0.004, 0.034, UP, (q) => mul([1, 0.84, 0.64], 0.55 + 0.6 * lumps(q[0] * 3, q[2] * 3)), r, { seg: 0.25, back: true })
    const iron = y.of("wyrmIron")
    for (const u of p.brackets) { bar(iron, on(f, u, p.v - 0.36, 0.118), on(f, u, p.v - 0.03, 0.118), 0.04, 0.012, f.out, r); bar(iron, on(f, u, p.v - 0.042, 0.02), on(f, u, p.v - 0.042, p.deep + 0.04), 0.035, 0.012, UP, r); tube(iron, curve([on(f, u, p.v - 0.33, 0.12), on(f, u, p.v - 0.17, 0.15), on(f, u, p.v - 0.06, p.deep + 0.01)], 8), 0.009, grey(1.1), { sides: 6 }) }
    const o = (u: number, q = 0.17) => on(f, u, p.v, 0.02 + q)
    for (let u = p.from + 0.12; u < p.to - 0.1; ) {
      const pick = r()
      if (pick < 0.34) { const n = Math.floor(r(2, 5)); for (let i = 0; i < n; i++) bottle(y, o(u + i * 0.1, r(0.1, 0.2)), r, r(0.9, 1.1)); u += n * 0.1 + 0.08 }
      else if (pick < 0.52) { cask(y, add(o(u + 0.12, 0.16), UP, 0.12), 0.11, 0.26, r, { axis: f.out, staves: 12, tone: [0.95, 0.78, 0.56] }); u += 0.32 }
      else if (pick < 0.68) { jug(y, o(u + 0.07), r, r(0.8, 1.1)); u += 0.22 }
      else if (pick < 0.86) { const w = r(0.2, 0.34); box(y, o(u + w / 2, 0.15), [f.out[0] ? 0.2 : w, r(0.13, 0.2), f.out[0] ? w : 0.2], r(-0.08, 0.08), r, { scraped: false }); u += w + 0.07 }
      else { for (let k = 0; k < 4; k++) turned(y.of("quayRope"), add(o(u + 0.13, 0.15), UP, 0.014 + k * 0.024), [[0.075, -0.012], [0.112 - k * 0.004, 0], [0.075, 0.012]], grey(0.9 + 0.05 * k), { sides: 18 }); u += 0.32 }
    }
  })
})

// ── What waits in the corners ────────────────────────────────────────────────

// A heavy crossbow on an iron fork, spanned and loaded, looking along +z, its trigger tied to `cord`. `off` is how far to its
// side the post stands that holds it.
const denBow = defineBuilder(z.object({ off: num(-1, 1).default(0.08), cord: z.array(vec3).max(8).default([]) }).strict(), (ctx, p) => {
  const r = ctx.rand
  poured(ctx, (y) => {
    const oak = y.of("denTiller")
    const iron = y.of("denSteel")
    const tone = (q: P3): P3 => mul([1.1, 0.86, 0.62], 0.65 + 0.6 * lumps(q[0] * 12, q[1] * 12, q[2] * 5))
    squared(oak, [0, -0.005, -0.36], [0, 0, 0.1], 0.05, 0.062, UP, r, tone, { chamfer: 0.012, seg: 0.06 })
    squared(oak, [0, 0, 0.1], [0, 0, 0.36], 0.045, 0.05, UP, r, tone, { chamfer: 0.01, seg: 0.06 })
    squared(oak, [0, -0.02, -0.5], [0, -0.005, -0.34], 0.055, 0.075, UP, r, tone, { chamfer: 0.016, seg: 0.05 })
    const tip = (e: number): P3 => [e * 0.37, 0.02, 0.13]
    tube(iron, curve([tip(-1), [-0.26, 0.012, 0.25], [-0.1, 0.004, 0.325], [0, 0, 0.335], [0.1, 0.004, 0.325], [0.26, 0.012, 0.25], tip(1)], 26), (f) => { const k = 1 - Math.abs(f - 0.5) * 2; return [0.006 + 0.006 * k, 0.01 + 0.016 * k] as P2 }, (_, a) => grey(0.8 + 0.5 * Math.max(0, Math.sin(a))), { sides: 8, across: [0, 0, 1] })
    // The binding that holds bow to tiller, and the string drawn back to its nut.
    for (let i = 0; i < 6; i++) tube(y.of("quayRope"), [[-0.032, -0.03, 0.29 + i * 0.013], [-0.034, 0.03, 0.31 + i * 0.008], [0.034, 0.03, 0.29 + i * 0.013], [0.032, -0.03, 0.31 + i * 0.008]], 0.0055, grey(0.8), { sides: 5 })
    for (const e of [-1, 1]) tube(y.of("denString"), [tip(e), [e * 0.012, 0.037, -0.06]], 0.0032, grey(1), { sides: 5 })
    turned(y.of("denBrass"), [-0.016, 0.032, -0.062], [[0.016, 0], [0.017, 0.016], [0.016, 0.032], [0, 0.033]], grey(1), { axis: X, sides: 12 })
    tube(oak, [[0, 0.041, -0.05], [0, 0.041, 0.4]], 0.0062, [1.5, 1.25, 0.9], { sides: 7 })
    turned(iron, [0, 0.041, 0.39], [[0.0075, 0], [0.012, 0.012], [0.009, 0.04], [0, 0.075]], grey(1.8), { axis: Z, sides: 6 })
    for (const a of [0.6, 2.54]) y.of("denFletch").quad([0, 0.041, -0.03], [0, 0.041, 0.09], [Math.cos(a) * 0.026, 0.041 + Math.sin(a) * 0.026, 0.06], [Math.cos(a) * 0.026, 0.041 + Math.sin(a) * 0.026, -0.035], [0, 0], [1, 0], [1, 1], [0, 1], [0.9, 0.86, 0.78])
    tube(iron, curve([[-0.03, 0, 0.34], [-0.045, 0, 0.42], [0, 0, 0.46], [0.045, 0, 0.42], [0.03, 0, 0.34]], 14), 0.006, grey(1.1), { sides: 6 })
    tube(iron, curve([[0, -0.03, -0.1], [0, -0.07, -0.13], [0, -0.075, -0.24], [0, -0.05, -0.32]], 9), 0.0065, grey(1.2), { sides: 6 })
    // The fork: two cheeks on a pin, a stem back to the plate on the post.
    for (const e of [-1, 1]) bar(iron, [e * 0.036, -0.09, 0.0], [e * 0.036, 0.018, 0.0], 0.034, 0.009, [e, 0, 0], r)
    tube(iron, [[-0.05, -0.002, 0], [0.05, -0.002, 0]], 0.008, grey(1.5), { sides: 8 })
    bar(iron, [-0.042, -0.092, 0], [0.042, -0.092, 0], 0.036, 0.01, DOWN, r)
    const away: P3 = [-Math.sign(p.off), 0, 0]
    tube(iron, curve([[0, -0.095, 0], [0, -0.14, 0], [p.off * 0.4, -0.175, 0], [p.off, -0.18, 0]], 9), 0.013, grey(1.1), { sides: 8 })
    bar(iron, [p.off + away[0] * 0.006, -0.3, 0], [p.off + away[0] * 0.006, -0.06, 0], 0.075, 0.014, away, r)
    for (const v of [-0.28, -0.08]) rivet(iron, [p.off + away[0] * 0.013, v, 0], away, 0.013)
    if (p.cord.length > 1) tube(y.of("denString"), p.cord as P3[], 0.003, grey(1.1), { sides: 5 })
  })
})

// Old sail hung from a line to keep a lamp from the street. `lit` is the picture of the lamp behind it.
const denSail = defineBuilder(z.object({ w: num(0.3, 6), h: num(0.3, 4), lit: z.boolean().default(false), side: z.union([z.literal(1), z.literal(-1)]).default(1) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const k = r(0, 50)
  poured(seen(ctx), (y) => {
    const s = y.of(p.lit ? "denSailLit" : "denSail")
    const rope = y.of("quayRope")
    const n = Math.round(p.w / 0.24)
    const line = (u: number) => -0.05 * 4 * u * (1 - u)
    const spot = (u: number, v: number): P3 => {
      const x = (u - 0.5) * p.w
      const hang = 1 - v
      const pinch = Math.abs(Math.sin(u * n * Math.PI))
      const fold = Math.sin(u * p.w * 9 + k + Math.sin(u * 5 + k)) * 0.045 * (0.3 + 0.7 * hang) + 0.03 * (lumps(u * 5 + k, v * 3) - 0.5)
      return [x * (1 - 0.04 * hang), line(u) - 0.02 - 0.03 * pinch * (1 - hang) ** 9 - hang * p.h * (1 + 0.03 * (lumps(u * 6 + k, 3) - 0.5)), fold + 0.05 * hang * Math.sin(u * Math.PI)]
    }
    const shade = (u: number, v: number) => { const x = u * p.w * 9 + k + Math.sin(u * 5 + k); return mul([1, 0.95, 0.86], (0.6 + 0.4 * Math.sin(x + 0.9)) * (0.7 + 0.4 * lumps(u * 7, v * 5, k)) * (0.75 + 0.25 * v)) }
    s.sheet(Math.round(p.w * 40), 30, spot, (u, v) => (p.lit ? [u, v] : [u * p.w, v * p.h]), shade)
    s.sheet(Math.round(p.w * 40), 30, (u, v) => add(spot(1 - u, v), Z, -0.006), (u, v) => (p.lit ? [1 - u, v] : [(1 - u) * p.w, v * p.h]), (u, v) => shade(1 - u, v))
    hawser(rope, [-p.w / 2 - 0.12, 0.05, 0], [p.w / 2 + 0.12, 0.05, 0], 0.012, grey(1), 0.05)
    for (let i = 0; i <= n; i++) { const u = i / n; const o: P3 = [(u - 0.5) * p.w, line(u) + 0.012, 0]; tube(rope, Array.from({ length: 11 }, (_, j): P3 => { const a = (j / 10) * TAU; return add(o, [0.006 * Math.cos(a), Math.sin(a) * 0.036, Math.cos(a) * 0.026]) }), 0.0052, grey(1.1), { sides: 5, caps: false }) }
  })
})

const FUR: P3 = [0.3, 0.23, 0.17]
// A wharf rat, sitting up from its work, nose toward +z.
const denRat = defineBuilder(z.object({ size: num(0.3, 3).default(1), up: num(0, 1).default(0) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const k = p.size
  const s0 = r(0, 9)
  const lift = p.up * 0.07
  poured(seen(ctx), (y) => {
    const s = y.of("denFur")
    const body = (v: number): { o: P3; R: P2 } => {
      const back = [[-0.1, 0.035], [-0.075, 0.05], [-0.03, 0.058], [0.02, 0.055 + lift * 0.4], [0.06, 0.05 + lift * 0.8], [0.095, 0.05 + lift], [0.125, 0.044 + lift], [0.15, 0.036 + lift]]
      const wide = [[0.012, 0.012], [0.04, 0.035], [0.047, 0.045], [0.038, 0.038], [0.026, 0.027], [0.025, 0.025], [0.014, 0.014], [0.004, 0.004]]
      const f = v * (back.length - 1)
      const i = Math.min(back.length - 2, Math.floor(f))
      const g = step(0, 1, f - i) * 0.5 + (f - i) * 0.5
      return { o: [0, lerp(back[i][1], back[i + 1][1], g), lerp(back[i][0], back[i + 1][0], f - i)], R: [lerp(wide[i][0], wide[i + 1][0], g), lerp(wide[i][1], wide[i + 1][1], g)] }
    }
    s.sheet(16, 28, (u, v) => { const { o, R } = body(v); const a = u * TAU; const m = 1 + 0.08 * (lumps(Math.cos(a) * 4 + s0, Math.sin(a) * 4, v * 14) - 0.5); return mul([o[0] + Math.cos(a) * R[0] * m, Math.max(0.004, o[1] + Math.sin(a) * R[1] * m), o[2]], k) }, (u, v) => [u * 0.2, v * 0.3], (u, v) => mul(lerp3(FUR, [0.62, 0.52, 0.42], step(0.1, -0.7, Math.sin(u * TAU))), 0.6 + 0.8 * lumps(u * 22, v * 30, s0)))
    for (const e of [-1, 1]) {
      const { o } = body(0.68)
      turned(s, mul(add(o, [e * 0.019, 0.02, 0.002]), k), [[0.004 * k, 0], [0.013 * k, 0.003 * k], [0.0145 * k, 0.007 * k], [0.011 * k, 0.005 * k], [0.002 * k, 0.003 * k]], [0.75, 0.5, 0.42], { axis: unit([e * 0.8, 0.45, 0.5]), sides: 12 })
      const eye = body(0.77).o
      turned(y.of("denEye"), mul(add(eye, [e * 0.0145, 0.0085, 0]), k), [[0.0034 * k, 0], [0.003 * k, 0.002 * k], [0, 0.0032 * k]], grey(1), { axis: unit([e, 0.4, 0.4]), sides: 8 })
      for (const [q, w] of [[0.055, 0.01], [-0.06, 0.014]]) tube(s, curve([mul([e * 0.02, 0.028 + (q > 0 ? lift * 0.7 : 0), q], k), mul([e * 0.032, 0.014 + (q > 0 ? lift * 0.7 : 0), q + 0.012], k), mul([e * 0.03, 0.004 + (q > 0 ? lift * 0.7 : 0), q + 0.034], k)], 6), (f) => w * k * (1 - 0.6 * f), mul(FUR, 1.3), { sides: 6 })
    }
    const w = r(-1, 1)
    tube(s, curve([[0, 0.03, -0.098], [0.02 * w, 0.012, -0.13], [0.07 * w, 0.005, -0.18], [0.05 * w, 0.005, -0.24], [-0.03 * w, 0.005, -0.29]].map((q) => mul(q as P3, k)), 18), (f) => 0.0062 * k * (1 - 0.8 * f), [0.62, 0.42, 0.34], { sides: 6 })
  })
})

// ── His end of the table ─────────────────────────────────────────────────────

// Laid in the room's own metres: the candle, the whiskey with its cork out, the auction's map case, his knife and his money.
const denSpread = defineBuilder(z.object({ y: num(0.3, 1.2).default(0.78), from: vec2, to: vec2, chart: z.boolean().default(false) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const h = p.y
  poured(seen(ctx), (y) => {
    const pewter = y.of("denPewter")
    // The dish is wide and has a thumb ring. Years of tallow stand in it.
    const c: P3 = [-0.02, h, -7.84]
    turned(pewter, c, [[0, 0.003], [0.07, 0.001], [0.092, 0.006], [0.108, 0.018], [0.113, 0.019], [0.111, 0.0235], [0.094, 0.012], [0.07, 0.008], [0, 0.008]], (_, a) => grey(0.8 + 0.25 * Math.sin(a * TAU * 3 + 1)), { sides: 34 })
    tube(pewter, Array.from({ length: 15 }, (_, i): P3 => { const a = (i / 14) * TAU; return add(c, [0.135 + Math.cos(a) * 0.024, 0.02 + Math.sin(a) * 0.017, 0]) }), 0.0045, grey(1), { sides: 6, caps: false })
    const wax = y.of("wyrmWax")
    if (p.chart) {
      // The auction's chart, unrolled under it all and curling at its corners.
      const paper = y.of("denChart")
      const [cx, cz, ca] = [0.02, -7.84, 0.06]
      const bent = r.fork("chart")(0, 9)
      const flat = (u: number, v: number): P3 => {
        const [a, b] = [(u - 0.5) * 0.76 + 0.006 * Math.sin(v * 17 + bent), (v - 0.5) * 0.46 + 0.006 * Math.sin(u * 23 + bent)]
        const curl = Math.max(0, Math.abs(u - 0.5) * 2 - 0.86) * 0.03 + Math.max(0, Math.abs(u - 0.5) * 2 + Math.abs(v - 0.5) * 2 - 1.72) * 0.05
        return [cx + a * Math.cos(ca) + b * Math.sin(ca), h + 0.0012 + curl + 0.0012 * lumps(u * 6 + bent, v * 5), cz - a * Math.sin(ca) + b * Math.cos(ca)]
      }
      // A coast in brown ink, the soundings off it, and the lines it was folded on.
      const ink = (u: number, v: number) => {
        const land = lumps(u * 3.1 + bent, v * 2.3, 6) - 0.5
        const coast = Math.max(near(land, 0, 0.012), 0.5 * near(land, 0.045, 0.008))
        const fold = Math.max(near(u, 0.34, 0.006), near(u, 0.67, 0.006), near(v, 0.5, 0.008))
        const inside = step(0.05, 0.1, Math.min(u, 1 - u, v, 1 - v))
        return 1 - 0.62 * coast * inside - 0.22 * fold
      }
      paper.sheet(96, 60, (u, v) => flat(u, v), (u, v) => [u * 0.76, v * 0.46], (u, v) => mul(lerp3([0.5, 0.4, 0.27], [1.15, 1.05, 0.88], step(0, 0.09, Math.min(u, 1 - u, v, 1 - v) + 0.05 * (lumps(u * 9, v * 9, 4) - 0.5))), (0.72 + 0.4 * lumps(u * 4, v * 4, 9)) * ink(u, v)))
    }
    const RIM: P2[] = [[1, 0], [1.02, 0.35], [0.98, 0.75], [0.9, 0.98], [0.78, 1.02], [0.6, 1.1], [0.45, 1.5], [0.32, 2.3], [0.2, 3.2]]
    y.of("denTallow").sheet(72, 8, (u, v) => { const a = -u * TAU; const [k, t] = RIM[Math.round(v * 8)]; const q = (0.04 + 0.036 * lumps(Math.cos(a) * 1.9 + 3, Math.sin(a) * 1.9) + 0.007 * lumps(Math.cos(a) * 6, Math.sin(a) * 6 + 2)) * k; return add(c, [Math.cos(a) * q, 0.0078 + 0.0068 * t, Math.sin(a) * q]) }, (u, v) => [u * 0.3, v * 0.1], (u, v) => mul(lerp3([0.95, 0.98, 0.92], [1.5, 1.15, 0.7], step(0.45, 1, v)), 0.75 + 0.4 * lumps(u * 14, v * 3)))
    // One tall dip, dark with smoke below. Only the wax about the wick is lit through.
    const HIGH = 0.215
    const thick = (v: number, a: number) => (0.0142 + 0.004 * Math.max(0, 0.12 - v) * 8 + 0.0024 * (lumps(Math.cos(a) * 1.6 + 7, Math.sin(a) * 1.6 + v * 5) - 0.4)) * (v > 0.985 ? 0.72 : 1)
    const edge = (a: number) => 0.7 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7)
    const side = (a: number, v: number): P3 => add(c, [Math.cos(a) * thick(v, a) + 0.004 * v * v, 0.01 + v * HIGH, Math.sin(a) * thick(v, a)])
    if (!p.chart) y.of("denTallow").sheet(26, 12, (u, k) => { const a = -u * TAU; return side(a, k * edge(a)) }, (u, k) => [u * 0.2, k * 0.3], (u, k) => { const a = -u * TAU; const t = 0.5 + 0.5 * lumps(Math.cos(a) * 3, k * 6); return lerp3([0.62 * t, 0.66 * t, 0.66 * t], [1.9, 1.05, 0.34], step(0.6, 1, k)) })
    // Or in one skin, lit through at the top and less all the way down, with its runs standing on it.
    const RUNS: P3[] = [[0.9, 0.62, 0.0034], [1.75, 0.34, 0.0042], [2.9, 0.7, 0.003], [4.3, 0.5, 0.0038], [0.35, 0.22, 0.0036], [2.3, 0.5, 0.003], [3.6, 0.28, 0.004], [5.3, 0.4, 0.0036]]
    const skin = (a: number, v: number): P3 => {
      const o = side(a, v)
      const t = (((a % TAU) + TAU) % TAU)
      let out = 0
      for (const [at, end, high] of RUNS) { const d = Math.min(Math.abs(t - at), TAU - Math.abs(t - at)); out = Math.max(out, high * Math.exp(-((d / 0.17) ** 2)) * step(end - 0.03, end + 0.015, v) * (1 + 0.55 * near(v, end + 0.03, 0.045)) * (1 - 0.7 * step(0.94, 1, v))) }
      out += 0.0022 * step(0.6, 0.54, v + 0.09 * (lumps(Math.cos(a) * 2.6 + 3, Math.sin(a) * 2.6) - 0.5) * 2) + 0.004 * step(0.2, 0, v)
      return [o[0] + Math.cos(a) * out, o[1], o[2] + Math.sin(a) * out]
    }
    if (p.chart) y.of("denCandle").sheet(56, 34, (u, k) => skin(-u * TAU, k), (u, k) => [u, k], (u, k) => grey((0.5 + 0.7 * k) * (0.8 + 0.4 * lumps(u * 9, k * 6))))
    else wax.sheet(26, 7, (u, k) => { const a = -u * TAU; return side(a, lerp(edge(a), 1, k)) }, (u, k) => [u * 0.2, k * 0.1], (_, k) => lerp3([0.42, 0.2, 0.05], [1.3, 0.85, 0.34], k ** 1.4))
    turned(wax, add(c, [0.004, 0.01 + HIGH, 0]), [[0.0108, 0], [0.006, -0.003], [0, -0.004]], [1.5, 1.1, 0.66], { sides: 14 })
    tube(y.of("wyrmIron"), [add(c, [0.004, 0.006 + HIGH, 0]), add(c, [0.0045, 0.018 + HIGH, 0.001])], 0.0015, [0.1, 0.1, 0.1], { sides: 5 })
    flame(ctx, add(c, [0.0045, 0.014 + HIGH, 0.001]), 0.064, 0.19)
    // Runs of tallow, each ending in a bead. They go cold on the way down.
    if (!p.chart) for (const [a, long, lit] of [[0.9, 0.045, 1], [1.75, 0.1, 1], [2.9, 0.05, 1], [4.3, 0.06, 1], [0.6, 0.13, 0], [2.2, 0.15, 0], [3.6, 0.12, 0], [5.4, 0.14, 0]]) tube(lit ? wax : y.of("denTallow"), Array.from({ length: 8 }, (_, i): P3 => { const f = i / 7; const v = lit ? 0.985 - (long / HIGH) * f : 0.7 - (long / HIGH) * f; const o = side(a, Math.max(0.02, v)); return [o[0] + Math.cos(a) * 0.0012, o[1], o[2] + Math.sin(a) * 0.0012] }), (f) => 0.0026 + 0.0026 * f ** 3, lit ? [0.95, 0.52, 0.16] : [0.72, 0.76, 0.72], { sides: 6 })
    // The case's brass ends, each struck with a rim about a flat plate and gone brown. They stand over the case's own.
    if (p.chart) for (const s of [-1, 1]) boss(y.of("denCap"), [-0.06 + s * 0.279, h + 0.06, -8.045], [s, 0, 0], [[0.0585, -0.004], [0.0585, 0.006], [0.057, 0.0095], [0.054, 0.0105], [0.0525, 0.0115], [0.0515, 0.018], [0.0485, 0.0225], [0.0445, 0.0225], [0.0405, 0.0185], [0.028, 0.0183], [0, 0.0182]], (f, a) => { const q = f > 0.85 ? 0.3 : f > 0.75 ? 0.75 : 1; return mul(f > 0.85 ? [0.8, 0.72, 0.6] : f > 0.77 ? [0.34, 0.28, 0.2] : f > 0.55 ? [1.8, 1.55, 1.15] : f > 0.35 ? [0.42, 0.34, 0.24] : [1.2, 1.05, 0.84], 0.5 + 0.9 * lumps(Math.cos(a) * q * 3 + 4, Math.sin(a) * q * 3, s * 4)) }, 44)
    // Hammerdeep whiskey: squat dwarf glass, square shouldered, sealed in black wax and now open.
    const b: P3 = [0.29, h, -7.8]
    const glass = y.of("denGlass")
    turned(glass, b, [[0, 0.004], [0.046, 0], [0.05, 0.008], [0.05, 0.115], [0.046, 0.132], [0.024, 0.148], [0.0165, 0.16], [0.0155, 0.205], [0.0195, 0.208], [0.0195, 0.222], [0.013, 0.223], [0.012, 0.2]], (f) => grey(0.8 + 0.4 * f), { sides: 12, phase: 0.26 })
    turned(y.of("denWhiskey"), b, [[0, 0.006], [0.044, 0.006], [0.044, 0.094], [0, 0.094]], grey(1), { sides: 12, phase: 0.26 })
    y.of("denPaper").sheet(8, 2, (u, v) => { const a = 1.57 - (u - 0.5) * 1.7; return add(b, [Math.cos(a) * 0.0512, 0.03 + v * 0.062, Math.sin(a) * 0.0512]) }, (u, v) => [u * 0.09, v * 0.06], (u) => grey(0.75 + 0.25 * Math.sin(u * 3)))
    const mark = (u: number, v: number): P3 => { const a = 1.57 - u / 0.0516; return add(b, [Math.cos(a) * 0.0518, 0.06 + v, Math.sin(a) * 0.0518]) }
    const ink = y.of("wyrmDark")
    for (const [u0, v0, u1, v1] of [[-0.014, 0.003, 0.018, 0.016], [-0.019, 0.007, -0.014, 0.012], [-0.0022, -0.022, 0.0022, 0.003], [-0.03, 0.0225, 0.03, 0.0238], [-0.03, -0.0268, 0.03, -0.0255]]) ink.sheet(8, 1, (u, v) => mark(lerp(u0, u1, u), lerp(v0, v1, v)), (u, v) => [u, v], () => [1, 1, 1])
    turned(y.of("denWax"), add(b, UP, 0.176), [[0.0165, 0], [0.018, 0.004], [0.0182, 0.024], [0.0205, 0.031], [0.0205, 0.038], [0.0165, 0.039]], grey(1), { sides: 14 })
    turned(y.of("denCork"), [0.39, h + 0.0095, -7.72], [[0, 0], [0.0088, 0], [0.0102, 0.02], [0.0102, 0.034], [0, 0.034]], [0.95, 0.74, 0.5], { axis: unit([0.8, 0, 0.6]), sides: 12 })
    // One cup by him. One pushed down the table for whoever sits.
    const cup = (o: P3, full: boolean) => {
      turned(pewter, o, [[0, 0.003], [0.029, 0], [0.031, 0.006], [0.026, 0.013], [0.031, 0.05], [0.036, 0.074], [0.0335, 0.074], [0.028, 0.048], [0.023, 0.016], [0, 0.016]], grey(1), { sides: 20 })
      if (full) turned(y.of("denWhiskey"), add(o, UP, 0.05), [[0.0285, 0], [0, 0.0005]], grey(1.6), { sides: 18 })
    }
    cup([0.4, h, -7.93], true)
    cup([0.17, h, -6.52], true)
    // His knife, stood in the wood where a guest can see it.
    const k: P3 = [0.36, h - 0.045, -7.35]
    const up = unit([0.12, 1, -0.2])
    const flat = unit(cross(up, unit([1, 0, 0.7])))
    const steel = y.of("denSteel")
    const across = unit(cross(flat, up))
    for (const [a, long] of [[0.2, 0.05], [3.3, 0.07]]) blade(y.of("wyrmDark"), [0.366, h + 0.0012, -7.36], a, long, 0, r)
    const e = (g: number, v: number, t = 0): P3 => add(add(add(k, up, v), across, g), flat, t)
    for (const t of [-1, 1]) { const o = [e(0, 0), e(0.0125, 0.045), e(0.014, 0.17), e(-0.014, 0.17), e(-0.0125, 0.045), e(0, 0.17, t * 0.003), e(0, 0.03, t * 0.002)]; for (const [i, j] of [[0, 1], [1, 2], [3, 4], [4, 0]]) { const mid = i === 0 || j === 0 ? o[6] : null; if (mid) { t > 0 ? steel.tri(o[i], o[j], mid, [0, 0], [0.02, 0], [0.02, 0.1], grey(1.3)) : steel.tri(o[j], o[i], mid, [0, 0], [0.02, 0], [0.02, 0.1], grey(1)) } else t > 0 ? steel.quad(o[i], o[j], o[5], o[6], [0, 0], [0, 0.1], [0.02, 0.1], [0.02, 0], grey(i === 1 ? 1.5 : 1)) : steel.quad(o[j], o[i], o[6], o[5], [0, 0], [0, 0.1], [0.02, 0.1], [0.02, 0], grey(i === 1 ? 0.9 : 1.3)) } }
    tube(steel, [e(-0.042, 0.172), e(0, 0.176), e(0.042, 0.172)], [0.0055, 0.0045], grey(1.2), { sides: 7 })
    tube(y.of("denLeather"), Array.from({ length: 9 }, (_, i) => e(0, 0.178 + i * 0.0115)), (f) => 0.0095 + 0.0018 * Math.sin(f * Math.PI) + 0.0008 * Math.sin(f * 50), [0.42, 0.3, 0.22], { sides: 10 })
    turned(steel, e(0, 0.27), [[0.007, 0], [0.0125, 0.005], [0.0125, 0.013], [0.006, 0.019], [0, 0.02]], grey(1.3), { axis: up, sides: 12 })
    // Silver in three short stacks, and what slid off them.
    const coin = y.of("denCoin")
    const piece = (o: P3, axis: P3 = UP) => turned(coin, o, [[0, 0], [0.0125, 0], [0.013, 0.0006], [0.0125, 0.0018], [0.011, 0.0014], [0, 0.0014]], grey(r(0.75, 1.2)), { axis, sides: 14 })
    for (const [x, q, n] of [[-0.33, -7.92, 9], [-0.295, -7.905, 6], [-0.315, -7.88, 11]]) for (let i = 0; i < n; i++) piece([x + r(-0.0015, 0.0015), h + i * 0.0019, q + r(-0.0015, 0.0015)])
    for (let i = 0; i < 13; i++) piece([-0.27 + r(-0.08, 0.1), h + 0.0004 + (i % 3) * 0.0006, -7.82 + r(-0.07, 0.09)], unit([r(-0.05, 0.05), 1, r(-0.05, 0.05)]))
    // Straw off the packing, and the crumbs of a hundred nights.
    const straw = y.of("denStraw")
    const [[x0, z0], [x1, z1]] = [p.from, p.to]
    for (let i = 0; i < 150; i++) { const [x, q] = [lerp(x0, x1, r()), lerp(z0, z1, r() ** 0.8)]; if (Math.hypot(x + 0.02, q + 7.84) > 0.15) blade(straw, [x, h + 0.002, q], r(0, TAU), r(0.03, 0.2), r(0, 0.008), r) }
    for (let i = 0; i < 11; i++) { const [cx, cq, a] = [r(x0, x1), i < 5 ? r(-8.05, -7.5) : lerp(z0, z1, r()), r(0, TAU)]; if (Math.hypot(cx + 0.02, cq + 7.84) > 0.2) for (let j = 0; j < 9; j++) blade(straw, [cx + r(-0.03, 0.03), h + 0.002 + j * 0.0011, cq + r(-0.03, 0.03)], a + r(-0.5, 0.5) + (r() < 0.4 ? Math.PI : 0), r(0.05, 0.16), r(0, 0.018), r) }
    for (let i = 0; i < 34; i++) { const e = i % 2 ? 1 : -1; blade(straw, [e * r(0.16, 0.46), h + 0.002, r(-7.98, -7.45)], r(-0.5, 0.5) + (r() < 0.5 ? Math.PI : 0), r(0.06, 0.2), r(0, 0.01), r) }
  })
})
// A sack of meal, slumped on one side: the cloth drawn in pleats to a corded neck, and its mouth left standing in a ruffle.
function meal(y: Yard, o: P3, R: number, r: Rand) {
  const [turn, k] = [r(0, TAU), r(0, 40)]
  const s = y.of("denSacking")
  const ROW: [number, number][] = [[0.6, 0], [0.98, 0.05], [1.12, 0.22], [1.13, 0.42], [1.05, 0.66], [0.93, 0.88], [0.76, 1.08], [0.52, 1.24], [0.3, 1.35], [0.17, 1.44], [0.15, 1.5], [0.22, 1.58], [0.34, 1.7], [0.42, 1.8], [0.38, 1.84], [0.2, 1.72], [0.05, 1.6]]
  const n = ROW.length - 1
  const at = (u: number, v: number): P3 => {
    const a = -u * TAU
    const [w, h] = ROW[Math.round(v * n)]
    const neck = near(h, 1.45, 0.42)
    const pleat = 0.13 * neck * Math.sin(a * 9 + k + 1.4 * Math.sin(a * 2)) + 0.05 * neck * Math.sin(a * 17 + k)
    const sag = 0.17 * (lumps(Math.cos(a) * 1.4 + k, Math.sin(a) * 1.4 + h * 1.2) - 0.45) * step(0, 0.3, h) * (1 - neck)
    const q = R * w * (1 + pleat + sag)
    const slump = 0.24 * R * h * h * 0.5
    const rim = h > 1.6 ? 0.1 * Math.sin(a * 3 + k) + 0.05 * Math.sin(a * 8) : 0
    return [o[0] + Math.cos(a) * q + Math.cos(turn) * slump, o[1] + R * (h * 0.93 + rim * (h - 1.5) * 3), o[2] + Math.sin(a) * q * 0.94 + Math.sin(turn) * slump]
  }
  s.sheet(72, n, at, (u, v) => [u * TAU * R, ROW[Math.round(v * n)][1] * R], (u, v) => { const a = -u * TAU; const [, h] = ROW[Math.round(v * n)]; const neck = near(h, 1.45, 0.42); return dye("#d8ccb0", (v > 0.9 ? 0.35 : 1) * (0.55 + 0.45 * step(0, 0.5, h)) * (0.82 + 0.3 * lumps(Math.cos(a) * 3 + k, h * 4 + Math.sin(a) * 3)) * (1 + 0.4 * neck * Math.sin(a * 9 + k + 1.4 * Math.sin(a * 2)))) })
  const tie = 1.47
  const mid: P3 = [o[0] + Math.cos(turn) * 0.12 * R * tie * tie, o[1] + R * tie * 0.93, o[2] + Math.sin(turn) * 0.12 * R * tie * tie]
  for (const d of [-0.011, 0, 0.011]) tube(y.of("quayRope"), Array.from({ length: 21 }, (_, i): P3 => { const a = (i / 20) * TAU; return add(mid, [Math.cos(a) * R * 0.18, d + 0.003 * Math.sin(a * 2 + d * 90), Math.sin(a) * R * 0.17]) }), 0.0062, grey(0.9), { sides: 6, caps: false })
  for (const e of [-0.4, 0.5]) tube(y.of("quayRope"), curve([add(mid, [Math.sin(e) * R * 0.18, 0, R * 0.17]), add(mid, [Math.sin(e) * R * 0.45, -0.02, R * 0.42]), add(mid, [Math.sin(e) * R * 0.8, -0.1, R * 0.68])], 10), 0.0052, grey(0.9), { sides: 5 })
}
// The marks a hold's cargo and a hundred meetings leave underfoot: straw in drifts, chips, a dropped line.
const denLitter = defineBuilder(z.object({ heaps: z.array(z.tuple([num(-50, 50), num(-50, 50), num(0.05, 5), num(0.05, 5), num(1, 900)])).max(24), lines: z.array(z.array(vec3).min(2).max(12)).max(6).default([]), sacks: z.array(vec3).max(6).default([]) }).strict(), (ctx, p) => {
  const r = ctx.rand
  poured(seen(ctx), (y) => {
    const s = y.of("denStraw")
    for (const [x, q, w, d, n] of p.heaps) for (let i = 0; i < n; i++) { const [a, k] = [r(0, TAU), Math.sqrt(r())]; blade(s, [x + Math.cos(a) * k * w, 0.003 + (1 - k) * r(0, 0.03), q + Math.sin(a) * k * d], r(0, TAU), r(0.06, 0.24), r(0.002, 0.02), r) }
    // Small enough to step over, so they stop nobody. The third number is how wide each one is.
    for (const [x, q, R] of p.sacks) meal(y, [x, 0, q], R, r)
    for (const pts of p.lines) tube(y.of("quayRope"), curve(pts as P3[], 40), 0.011, grey(0.8), { sides: 6 })
  })
})

// The ends of the great table, where three hundred meetings have rubbed them: each plank's own sawn end, rounded and
// split, and the iron strap brought down over both sides. Stands on the table's own edge, in the room's metres.
const denTableEnd = defineBuilder(z.object({ area: z.tuple([num(-50, 50), num(-50, 50), num(-50, 50), num(-50, 50)]), y: num(0.3, 1.2).default(0.78), planks: z.number().int().min(2).max(12).default(4), thick: num(0.03, 0.2).default(0.084) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const [x0, z0, x1, z1] = p.area
  const mid = p.y - p.thick / 2 - 0.0005
  poured(seen(ctx), (y) => {
    const wood = y.of("denEdge")
    const iron = y.of("denStrap")
    const dark = y.of("wyrmDark")
    const grain = (seed: number, own: number) => (g: P3, rub: number): P3 => mul(lerp3([0.8, 0.69, 0.56], [1.5, 1.24, 0.96], clamp01(rub * 0.6)), own * (0.34 + 0.8 * lumps(g[0] * 3 + g[2] * 3, g[1] * 44, seed)))
    for (const [q, out] of [[z0, -1], [z1, 1]]) {
      const n: P3 = [0, 0, out]
      const w = (x1 - x0) / p.planks
      for (let i = 0; i < p.planks; i++) {
        const own = r(0.5, 1.05)
        const proud = r(0, 0.012)
        const [a, b] = [x0 + i * w + 0.003, x0 + (i + 1) * w - 0.003]
        baulk(wood, [a, mid - r(0, 0.004), q + out * proud], [b, mid - r(0, 0.004), q + out * proud], p.thick - r(0, 0.005), 0.03, n, (g, rub) => mul(lerp3([0.8, 0.68, 0.54], [1.5, 1.24, 0.94], clamp01(rub * 0.6)), own * (0.3 + 0.95 * lumps(g[0] * 26, g[1] * 38, i))), r, { fine: 0.024, chip: 2.2 })
        for (let k = r() < 0.4 ? 0 : 1; k < 2; k++) { const c = r(a + 0.02, b - 0.02); const g = p.thick * r(0.25, 0.8); const f = q + out * (proud + 0.0158); dark.quad([c - 0.0016, mid - g / 2, f], [c + 0.0016, mid - g / 2, f], [c + r(-0.006, 0.009), mid + g / 2, f], [c - 0.002, mid + g / 2, f], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]) }
      }
    }
    // Down both long sides the outer planks' own edge, a log's worth of it, split along the grain and broken at its corners.
    for (const [x, s] of [[x0, -1], [x1, 1]]) {
      const [a, b] = [z0 - 0.019, z1 + 0.019]
      const deep = 0.036
      const c = x - s * 0.004
      baulk(wood, [c, mid - 0.001, a], [c, mid - 0.001, b], p.thick - 0.001, deep, [s, 0, 0], grain(5 + s, 0.95), r, { fine: 0.03, chip: 1.7 })
      for (const [q, out] of [[a, -1], [b, 1]]) wood.sheet(6, 8, (u, v) => [c + out * (u - 0.5) * (deep - 0.003), mid + (v - 0.5) * (p.thick - 0.004), q + out * 0.004 * lumps(u * 5, v * 9, s)], (u, v) => [u * 0.05, v * 0.08], (u, v) => mul([0.95, 0.8, 0.62], 0.35 + 0.8 * lumps(u * 8, v * 14, 3)))
      for (let i = 0; i < 9; i++) {
        const [from, long, up] = [r(a + 0.1, b - 0.6), r(0.12, 0.5), r(-0.3, 0.34) * p.thick]
        const f = x + s * 0.0146
        const lean = r(-0.004, 0.004)
        const at = (u: number, d: number): P3 => [f, mid + up + lean * u + d * 0.0016 * Math.sin(u * Math.PI), from + long * u]
        for (let k = 0; k < 5; k++) { const [g, h] = [k / 5, (k + 1) / 5]; const ring: P3[] = [at(g, -1), at(h, -1), at(h, 1), at(g, 1)]; if (s > 0) ring.reverse(); dark.quad(ring[0], ring[1], ring[2], ring[3], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1]) }
      }
      // The strap let in over the top turns down across it.
      for (const [q, out] of [[z0, -1], [z1, 1]]) {
        const at: P3 = [x + s * 0.0165, mid, q - out * 0.15]
        bar(iron, add(at, UP, p.thick * 0.54), add(at, UP, -p.thick * 0.66), 0.056, 0.006, [s, 0, 0], r)
        bar(iron, [x - s * 0.02, p.y + 0.0036, at[2]], [x + s * 0.016, p.y + 0.0036, at[2]], 0.056, 0.005, UP, r)
      }
    }
  })
})

export const DEN = { denTableEnd, denWall, denGate, denFrame, denStack, denCask, denShelf, denBow, denSail, denRat, denSpread, denLitter }
void len
