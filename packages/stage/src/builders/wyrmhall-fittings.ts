import * as THREE from "three"
import { z } from "zod"
import { M4, TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { surfaceGeometry } from "../kit/surface"
import { add, grey, lerp, lerp3, mul, type P2, type P3, sub, timber, turned, unit, UP } from "./fair"
import { barrelProp as setBarrel, crateProp as setCrate, sackProp as setSack } from "./market"
import { bar as setBar, bench as setBench, chair as setChair, stairs as setStairs, stool as setStool, table as setTable, chandelier as setChandelier } from "./tavern"
import { type BuildCtx, coord, defineBuilder, num, vec3 } from "./types"
import {
  asBefore, at, band, BEAM, board, bottle, bunch, candle, cask, cheese, clamp01, cross, curve, dish, flame, fruit, garland, gourd, ham, inFrame, jug, leaf, len, loaf, lumps, mug,
  OAK, onion, planked, SMOKED, step, tankard, tube, wheel, WORN, Yard,
} from "./wyrmhall-kit"

// What stands in the Dragonbone Inn as Opus 5.6 builds it (wyrmhall.ts): the bar and its shelves, tables laid for the
// Harvest Festival, settles, casks, lanterns, garlands and the cat. Each keeps the plan of the set's own part.

const shape = z.record(z.string(), z.unknown())
const as = z.object({ as: shape.default({}) }).strict()
const OUT: P3 = [0, 0, 1]
// The dark where one board meets another, on wood that hands polish: worn pale along the middle, black in the corners.
const rubbed = (k: number, half: number, along: 0 | 2 = 0) => (q: P3): P3 => mul(lerp3(OAK, WORN, 0.4 * lumps(q[0] * 2.2, q[2] * 2.2, 7)), k * (0.72 + 0.4 * lumps(q[0] * 1.3, q[2] * 2.6)) * (0.8 + 0.2 * step(half, half * 0.6, Math.abs(q[along]))))

// ── Tables ───────────────────────────────────────────────────────────────────

const LAID = {
  // A table people are drinking at, by how many things the set lays on it.
  common(y: Yard, ctx: BuildCtx, h: number, spots: (u: number) => P2, many: number, r: Rand, mid: P3) {
    for (let i = 0; i < many; i++) {
      const [x, w] = spots((i + 0.35 + r(0, 0.3)) / many)
      const o: P3 = [x, h, w]
      const q = i % 4
      if (q === 0) tankard(y, o, r)
      else if (q === 1) { dish(y, o, r); if (r() < 0.5) loaf(y, add(o, UP, 0.012), r, 0.055); else { cheese(y, add(o, UP, 0.012), r, 0.055); fruit(y, add(o, [0.055, 0.012, 0.03]), r, 0.024) } }
      else if (q === 2) mug(y, o, r)
      else tankard(y, o, r, { scale: 0.95 })
    }
    jug(y, add(mid, [0.17, 0, r(-0.05, 0.05)]), r, 0.95)
    loaf(y, add(mid, [-0.2, 0, r(-0.06, 0.06)]), r, 0.075)
    for (let i = 0; i < 3; i++) fruit(y, add(mid, [0.02 + i * 0.055, 0, 0.1 + r(-0.02, 0.02)]), r, 0.03)
  },
}

const table = defineBuilder(
  z.object({
    as: shape,
    // What is on it. `company` is four full tankards round a jug, `lonely` two low mugs, `council` a lantern's papers.
    laid: z.enum(["common", "company", "lonely", "council", "bare"]).default("common"),
    candles: z.number().int().min(0).max(5).default(1),
    lit: z.boolean().default(true),
  }).strict(),
  (ctx, p) => {
    asBefore(ctx, setTable, p.as)
    const spec = setTable.params.parse(p.as) as { kind: string; length: number; width: number; radius: number; height: number; setting: number }
    const y = new Yard(ctx)
    const r = ctx.rand
    const top = y.of(spec.kind === "trestle" ? "wyrmTop" : "wyrmBoard")
    const frame = y.of("wyrmHewn")
    const h = spec.height
    const leg = mul(BEAM, 1.75)
    let spots: (u: number) => P2
    if (spec.kind === "trestle") {
      // Built to be danced on: three-inch planks strapped with iron, on four square posts with rails and a low stretcher.
      const { length: L, width: W } = spec
      const n = Math.max(3, Math.round(W / 0.23))
      const thick = 0.078
      for (let i = 0; i < n; i++) {
        const [w, wide] = [-W / 2 + ((i + 0.5) * W) / n, W / n]
        const reach = L / 2 + r(-0.007, 0.007)
        const own = r(0.85, 1.12)
        board(top, [-reach, h - thick / 2, w], [reach, h - thick / 2, w], wide - 0.005, thick, UP, (q) => mul(rubbed(1.15, L / 2)(q), own), r, { chamfer: 0.009, arris: 0.6, level: true, seg: 0.3, sides: [i ? 0.12 : 1.9, i < n - 1 ? 0.12 : 1.9] })
      }
      ctx.b.add(new THREE.BoxGeometry(1, 1, 1), ctx.mat("wyrmDark"), M4(0, h - 0.034, 0, 0, L - 0.05, 0.03, W - 0.05), { skipSight: true })
      const iron = y.of("wyrmIron")
      const under = h - thick
      const [px, pz] = [L / 2 - 0.15, W / 2 - 0.12]
      for (const k of [-1, 1]) {
        // The strap lies let into the planks, turns down over both edges and is nailed at every board.
        const x = k * (L / 2 - 0.15)
        timber(iron, [x, h + 0.0005, -W / 2 - 0.004], [x, h + 0.0005, W / 2 + 0.004], 0.052, 0.006, UP, grey(0.8), r, {})
        for (const s of [-1, 1]) timber(iron, [x, h + 0.002, s * (W / 2 + 0.003)], [x, h - 0.066, s * (W / 2 + 0.003)], 0.052, 0.007, [0, 0, s], grey(0.75), r, {})
        for (let i = 0; i < n; i++) turned(iron, [x, h + 0.003, -W / 2 + ((i + 0.5) * W) / n], [[0.011, 0], [0.008, 0.004], [0, 0.005]], grey(1.15), { sides: 8 })
        // Posts, squared with an adze and stout as a thigh, on their own low rail.
        for (const s of [-1, 1]) {
          timber(frame, [k * px, 0, s * pz], [k * px, under - 0.01, s * pz], 0.118, 0.118, [k, 0, 0], mul(leg, 0.95), r, { hewn: true, back: true, ends: false, wander: 0.003 })
          turned(frame, [k * (px + 0.059), 0.2, s * pz], [[0.013, 0], [0.011, 0.012], [0, 0.014]], mul(leg, 1.5), { axis: [k, 0, 0], sides: 8 })
        }
        timber(frame, [k * px, under - 0.032, -pz], [k * px, under - 0.032, pz], 0.07, 0.062, [k, 0, 0], mul(leg, 0.85), r, { hewn: true, back: true, wander: 0 })
        timber(frame, [k * px, 0.2, -pz], [k * px, 0.2, pz], 0.075, 0.1, [k, 0, 0], leg, r, { hewn: true, back: true, wander: 0 })
      }
      for (const s of [-1, 1]) timber(frame, [-px, under - 0.03, s * (pz - 0.01)], [px, under - 0.03, s * (pz - 0.01)], 0.058, 0.06, [0, 0, s], mul(leg, 0.85), r, { hewn: true, back: true, wander: 0 })
      timber(frame, [-px, 0.2, 0], [px, 0.2, 0], 0.09, 0.1, UP, leg, r, { hewn: true, back: true, wander: 0.003 })
      spots = (u) => { const [s, v] = [u < 0.5 ? -1 : 1, (u * 2) % 1]; return [lerp(-L / 2 + 0.2, L / 2 - 0.2, v), s * (W / 2 - 0.17)] }
    } else {
      const R = spec.radius
      planked(top, [0, h, 0], R, 0.05, 4, rubbed(1.05, R), r, true)
      band(y.of("wyrmIron"), [0, h - 0.028, 0], R, 0.03, UP, grey(1), 32, 0.004)
      for (const a of [0.5, 0.5 + Math.PI / 2]) {
        const d: P3 = [Math.cos(a), 0, Math.sin(a)]
        timber(frame, add(mul(d, -R * 0.8), UP, h - 0.09), add(mul(d, R * 0.8), UP, h - 0.09), 0.085, 0.07, UP, mul(leg, 0.8), r, { back: true, hewn: true, wander: 0 })
      }
      for (let i = 0; i < 4; i++) {
        const a = 0.5 + (i * TAU) / 4
        const d: P3 = [Math.cos(a), 0, Math.sin(a)]
        tube(frame, [add(mul(d, R * 0.52), UP, h - 0.08), add(mul(d, R * 0.6), UP, h * 0.55), add(mul(d, R * 0.74), UP, 0)], (f) => 0.037 + 0.008 * Math.sin(f * 9), leg, { sides: 8 })
      }
      for (const a of [0.5, 0.5 + Math.PI / 2]) {
        const d = mul([Math.cos(a), 0, Math.sin(a)], R * 0.66)
        tube(frame, [add(mul(d, -1), UP, 0.2 + a * 0.02), add(d, UP, 0.2 + a * 0.02)], 0.019, leg, { sides: 7 })
      }
      spots = (u) => [Math.cos(u * TAU) * R * 0.66, Math.sin(u * TAU) * R * 0.66]
    }
    const mid: P3 = [0, h, 0]
    if (p.laid === "common") LAID.common(y, ctx, h, spots, Math.max(3, spec.setting), r, mid)
    if (p.laid === "company") {
      // Four at the party's corner, filled and set down hard enough to spill.
      for (const [x, w] of [[-0.52, 0.02], [-0.44, 0.24], [0.05, 0.25], [0.46, -0.2]]) {
        tankard(y, [x, h, w], r, { scale: 1.08 })
        turned(y.of("wyrmGlaze"), [x + r(-0.02, 0.02), h + 0.0008, w + r(-0.02, 0.02)], [[0.064, 0], [0.058, 0.0006], [0.052, 0]], [0.2, 0.11, 0.05], { sides: 20 })
      }
      jug(y, [-0.02, h, -0.12], r, 1.15)
      dish(y, [0.24, h, 0.1], r, 0.14)
      loaf(y, [0.22, h + 0.014, 0.08], r, 0.07)
      cheese(y, [-0.24, h, -0.18], r, 0.085)
      for (const [x, w] of [[0.31, 0.15], [0.3, 0.03], [0.63, 0.12]]) fruit(y, [x, h + (x > 0.5 ? 0 : 0.014), w], r, 0.03)
      dish(y, [-0.64, h, -0.2], r, 0.1)
      timber(y.of("wyrmPewter"), [0.42, h + 0.004, 0.13], [0.55, h + 0.004, 0.2], 0.014, 0.003, UP, grey(1), r, {})
      timber(y.of("wyrmHewn"), [0.55, h + 0.007, 0.2], [0.65, h + 0.007, 0.254], 0.019, 0.014, UP, [0.5, 0.36, 0.25], r, {})
    }
    if (p.laid === "lonely") {
      mug(y, [-0.27, h, 0.05], r, 0.9)
      mug(y, [0.16, h, -0.14], r, 0.9)
      turned(y.of("wyrmGlaze"), [0.22, h + 0.0008, 0.12], [[0.055, 0], [0.05, 0.0006], [0.045, 0]], [0.2, 0.11, 0.05], { sides: 20 })
    }
    if (p.laid === "council") {
      // Loose sheets with nothing legible on them, a pot of ink and the wax to close them.
      for (const [x, w, a] of [[-0.42, 0.1, 0.3], [-0.3, -0.08, -0.4], [0.36, 0.16, 0.9]]) {
        const [c, s] = [Math.cos(a) * 0.5, Math.sin(a) * 0.5]
        const q = (i: number, j: number): P3 => [x + i * 0.2 * c * 2 + j * 0.27 * s * 2, h + 0.0015 + 0.004 * Math.abs(i * j) * 4, w - i * 0.2 * s * 2 + j * 0.27 * c * 2]
        y.of("wyrmGoods").quad(q(-0.5, 0.5), q(0.5, 0.5), q(0.5, -0.5), q(-0.5, -0.5), [0, 0], [0.2, 0], [0.2, 0.27], [0, 0.27], mul([0.95, 0.82, 0.62], r(0.8, 1.05)))
      }
      tankard(y, [0.62, h, -0.2], r)
      tankard(y, [-0.66, h, 0.26], r)
      jug(y, [0.3, h, -0.26], r, 0.9)
    }
    const c = r(0, TAU)
    for (let i = 0; i < p.candles; i++) {
      const a = c + (i * TAU) / Math.max(1, p.candles)
      const spread = p.candles > 1 ? 0.045 : 0
      const o: P3 = [Math.cos(a) * spread - (p.laid === "company" ? -0.1 : 0.02), h, Math.sin(a) * spread + (p.laid === "company" ? -0.27 : 0.0)]
      if (!i) turned(y.of("wyrmPewter"), o, [[0, 0.002], [0.07, 0], [0.078, 0.012], [0.072, 0.014], [0.03, 0.008], [0.026, 0.024], [0, 0.024]], grey(0.9), { sides: 18 })
      candle(y, ctx, add(o, UP, 0.008), r, { high: p.lit ? r(0.1, 0.17) : r(0.04, 0.08), thick: r(0.017, 0.022), lit: p.lit })
    }
    y.pour()
  }
)

const stool = defineBuilder(as, (ctx, p) => {
  asBefore(ctx, setStool, p.as)
  const spec = setStool.params.parse(p.as) as { height: number; radius: number }
  const y = new Yard(ctx)
  const r = ctx.rand
  const [h, R] = [spec.height, spec.radius * 1.06]
  const tone = r(0.85, 1.15)
  planked(y.of("wyrmPlanks"), [0, h, 0], R, 0.045, 2, (q) => mul(rubbed(tone, R)(q), 1.1), r)
  const spin = r(0, TAU)
  for (let i = 0; i < 3; i++) {
    const d: P3 = [Math.cos(spin + (i * TAU) / 3), 0, Math.sin(spin + (i * TAU) / 3)]
    tube(y.of("wyrmHewn"), [add(mul(d, R * 0.55), UP, h - 0.03), add(mul(d, R * 0.82), UP, h * 0.5), add(mul(d, R * 1.12), UP, 0)], (f) => 0.021 - 0.004 * f + 0.003 * Math.sin(f * 14), mul(BEAM, 1.5 * tone), { sides: 8 })
    // Rungs, each a little higher than the last so the holes do not meet.
    const e: P3 = [Math.cos(spin + ((i + 1) * TAU) / 3), 0, Math.sin(spin + ((i + 1) * TAU) / 3)]
    const q = 0.13 + i * 0.022
    tube(y.of("wyrmHewn"), [add(mul(d, R * lerp(1.12, 0.82, q / (h * 0.5))), UP, q), add(mul(e, R * lerp(1.12, 0.82, q / (h * 0.5))), UP, q)], 0.0105, mul(BEAM, 1.3 * tone), { sides: 6, caps: false })
  }
  y.pour()
})

// A plank bench on two splayed boards, its edge gone round with sitting.
const bench = defineBuilder(as, (ctx, p) => {
  asBefore(ctx, setBench, p.as)
  const spec = setBench.params.parse(p.as) as { length: number; height: number; depth: number }
  const y = new Yard(ctx)
  const r = ctx.rand
  const { length: L, height: h, depth: d } = spec
  for (const k of [-1, 1]) board(y.of("wyrmBoard"), [-L / 2, h - 0.025, (k * d) / 4], [L / 2, h - 0.025, (k * d) / 4], d / 2 - 0.003, 0.05, UP, rubbed(1.1, L / 2), r, { metric: true, chamfer: 0.012, arris: 0.45, level: true, seg: 0.3 })
  for (const k of [-1, 1]) {
    const x = k * (L / 2 - 0.2)
    for (const s of [-1, 1]) timber(y.of("wyrmHewn"), [x + k * 0.06, 0, s * d * 0.46], [x, h - 0.05, s * d * 0.28], 0.13, 0.045, [k, 0, 0], mul(BEAM, 1.4), r, { hewn: true, back: true })
    timber(y.of("wyrmHewn"), [x, h - 0.075, -d / 2 + 0.03], [x, h - 0.075, d / 2 - 0.03], 0.07, 0.05, UP, mul(BEAM, 1.3), r, { hewn: true, back: true })
  }
  timber(y.of("wyrmHewn"), [-L / 2 + 0.2, 0.17, 0], [L / 2 - 0.2, 0.17, 0], 0.045, 0.07, OUT, mul(BEAM, 1.3), r, { hewn: true, back: true, wander: 0.004 })
  y.pour()
})

const chair = defineBuilder(as, (ctx, p) => {
  asBefore(ctx, setChair, p.as)
  const spec = setChair.params.parse(p.as) as { height: number; back: number }
  const y = new Yard(ctx)
  const r = ctx.rand
  const [h, H, w, d] = [spec.height, spec.back, 0.43, 0.4]
  const wood = y.of("wyrmHewn")
  const tone = mul(BEAM, r(1.25, 1.6))
  for (let i = 0; i < 3; i++) board(y.of("wyrmPlanks"), [-w / 2 + ((i + 0.5) * w) / 3, h - 0.018, -d / 2], [-w / 2 + ((i + 0.5) * w) / 3, h - 0.018, d / 2], w / 3 - 0.003, 0.034, UP, rubbed(1.05, w / 2), r, { chamfer: 0.008 })
  for (const k of [-1, 1]) {
    tube(wood, [[k * (w / 2 - 0.03), 0, d / 2 - 0.03], [k * (w / 2 - 0.03), h - 0.03, d / 2 - 0.035]], (f) => 0.021 + 0.004 * Math.sin(f * 11), tone, { sides: 8 })
    tube(wood, curve([[k * (w / 2 - 0.03), 0, -d / 2 - 0.02], [k * (w / 2 - 0.03), h, -d / 2 + 0.03], [k * (w / 2 - 0.02), H * 0.8, -d / 2 - 0.02], [k * (w / 2 - 0.015), H, -d / 2 - 0.065]], 10), (f) => 0.022 - 0.003 * f, tone, { sides: 8 })
    tube(wood, [[k * (w / 2 - 0.03), 0.17, d / 2 - 0.03], [k * (w / 2 - 0.03), 0.17, -d / 2]], 0.012, tone, { sides: 6, caps: false })
  }
  tube(wood, [[-w / 2 + 0.03, 0.24, d / 2 - 0.03], [w / 2 - 0.03, 0.24, d / 2 - 0.03]], 0.013, tone, { sides: 6, caps: false })
  // Slats bent to a back, the top one shaped.
  for (const [q, tall] of [[0.6, 0.07], [0.77, 0.075], [0.93, 0.1]]) {
    const hh = H * q
    const lean = -d / 2 + 0.03 - 0.085 * step(h, H, hh)
    y.of("wyrmBoard").sheet(8, 3, (u, v) => [lerp(-w / 2 + 0.03, w / 2 - 0.03, u), hh + (v - 0.5) * tall * (1 + (q > 0.9 ? 0.35 * Math.sin(u * Math.PI) : 0)), lean - 0.035 * Math.sin(u * Math.PI) + 0.008], (u, v) => [v * tall, u * w], () => mul(OAK, 1.05))
    y.of("wyrmBoard").sheet(8, 3, (u, v) => [lerp(w / 2 - 0.03, -w / 2 + 0.03, u), hh + (v - 0.5) * tall * (1 + (q > 0.9 ? 0.35 * Math.sin(u * Math.PI) : 0)), lean - 0.035 * Math.sin(u * Math.PI) - 0.008], (u, v) => [v * tall, u * w], () => mul(OAK, 0.8))
  }
  y.pour()
})

// A high-backed settle, its wings cut to keep the draught off, with a fleece thrown over the seat.
const settle = defineBuilder(z.object({ as: shape, fleece: z.boolean().default(false) }).strict(), (ctx, p) => {
  asBefore(ctx, setBench, p.as)
  const spec = setBench.params.parse(p.as) as { length: number; height: number; depth: number; back: number }
  const y = new Yard(ctx)
  const r = ctx.rand
  const { length: L, height: h, depth: d, back: H } = spec
  const wood = y.of("wyrmPlanks")
  const frame = y.of("wyrmHewn")
  const [front, rear] = [d / 2, -d / 2 - 0.02]
  const tone = (k: number) => (q: P3): P3 => mul(OAK, k * (0.5 + 0.45 * step(0, h, q[1])) * (0.75 + 0.5 * lumps(q[0] * 2, q[1] * 2, q[2] * 2)))
  for (let x = -L / 2 + 0.05; x < L / 2 - 0.06; ) {
    const wide = Math.min(L / 2 - 0.05 - x, r(0.15, 0.22))
    const k = r(0.85, 1.2)
    board(wood, [x + wide / 2, h - 0.03, rear], [x + wide / 2, H - 0.03, rear], wide - 0.003, 0.026, OUT, tone(1.05 * k), r, { back: true, seg: 0.4 })
    board(wood, [x + wide / 2, 0.08, front - 0.035], [x + wide / 2, h - 0.04, front - 0.035], wide - 0.003, 0.024, OUT, tone(0.9 * k), r, {})
    x += wide
  }
  timber(frame, [-L / 2, H, rear], [L / 2, H, rear], 0.075, 0.085, UP, mul(BEAM, 1.6), r, { hewn: true, back: true, wander: 0 })
  timber(frame, [-L / 2 + 0.04, h + (H - h) * 0.55, rear + 0.024], [L / 2 - 0.04, h + (H - h) * 0.55, rear + 0.024], 0.085, 0.024, OUT, mul(BEAM, 1.5), r, { hewn: true })
  timber(frame, [-L / 2 + 0.04, h - 0.075, front - 0.018], [L / 2 - 0.04, h - 0.075, front - 0.018], 0.08, 0.026, OUT, mul(BEAM, 1.4), r, { hewn: true })
  timber(frame, [-L / 2, 0.05, front - 0.015], [L / 2, 0.05, front - 0.015], 0.1, 0.04, OUT, mul(BEAM, 0.95), r, { hewn: true })
  const seats = 3
  for (let i = 0; i < seats; i++) board(y.of("wyrmBoard"), [-L / 2 + 0.05, h - 0.018, lerp(rear, front + 0.02, (i + 0.5) / seats)], [L / 2 - 0.05, h - 0.018, lerp(rear, front + 0.02, (i + 0.5) / seats)], (front + 0.02 - rear) / seats - 0.002, 0.036, UP, rubbed(1.2, L / 2), r, { metric: true, chamfer: 0.012, arris: 0.45, level: true, seg: 0.3 })
  // The ends: one wide board each, waisted over the arm and swelling to a wing.
  for (const k of [-1, 1]) {
    const x = k * (L / 2 - 0.022)
    const edge = (f: number) => {
      const q = f * (H + 0.03)
      return q < h ? front + 0.015 : lerp(front + 0.035, rear + 0.13, step(h + 0.14, h + 0.36, q)) + 0.055 * step(H - 0.42, H - 0.12, q)
    }
    for (const side of [-1, 1]) {
      const s = y.of("wyrmHewn")
      s.sheet(3, 22, (u, v) => { const g = side * k > 0 ? u : 1 - u; return [x + side * 0.02, v * (H + 0.03), side > 0 ? lerp(edge(v), rear - 0.02, side * k > 0 ? g : 1 - g) : lerp(rear - 0.02, edge(v), side * k > 0 ? g : 1 - g)] }, (u, v) => [u * 0.4 + k, v * H], (u, v) => mul(OAK, (0.45 + 0.5 * step(0, 0.4, v)) * (0.85 + 0.3 * lumps(u * 3, v * 7, k))))
    }
    frame.sheet(2, 22, (u, v) => [x + (u - 0.5) * -0.04, v * (H + 0.03), edge(v)], (u, v) => [u * 0.04, v * H], () => mul(BEAM, 2))
    timber(frame, [x, h + 0.2, rear], [x, h + 0.2, front + 0.04], 0.075, 0.045, UP, mul(BEAM, 1.6), r, { hewn: true, back: true, wander: 0 })
  }
  if (p.fleece) {
    const [cx, wide] = [r(-0.2, 0.2), 0.6]
    y.of("wyrmFleece").sheet(20, 26, (u, v) => {
      const q = v * 1.05
      const ragged = 1 - 0.16 * lumps(v * 6, 3) - 0.1 * Math.abs(v - 0.5)
      const x = cx + (u - 0.5) * wide * ragged
      const puff = 0.022 * lumps(u * 9, v * 14, 2) + 0.012
      return q < 0.42 ? [x, H + 0.05 - q * ((H - h + 0.05) / 0.42) + puff * 0.2, rear + 0.045 + puff] : q < 0.8 ? [x, h + puff + 0.004, lerp(rear + 0.05, front + 0.03, (q - 0.42) / 0.38)] : [x, h - (q - 0.8) * 0.85, front + 0.02 + puff]
    }, (u, v) => [u * 0.6, v * 1], (u, v) => mul([1.45, 1.24, 0.95], 0.55 + 0.6 * lumps(u * 9, v * 14, 2)))
  }
  y.pour()
})

// ── The bar ──────────────────────────────────────────────────────────────────

const bar = defineBuilder(z.object({ as: shape, lit: z.boolean().default(true) }).strict(), (ctx, p) => {
  asBefore(ctx, setBar, p.as)
  const spec = setBar.params.parse(p.as) as { length: number; height: number; depth: number; back: number; gap: string; kegs: number }
  const y = new Yard(ctx)
  const r = ctx.rand
  const { length: L, height: h, depth: d } = spec
  const g = spec.gap === "left" ? -1 : 1
  const [x0, x1] = g < 0 ? [-L / 2 + 0.85, L / 2] : [-L / 2, L / 2 - 0.85]
  const planks = y.of("wyrmPlanks")
  const hewn = y.of("wyrmHewn")
  const slab = y.of("wyrmBoard")
  const iron = y.of("wyrmIron")
  const l = x1 - x0
  const kick = (k: number) => (q: P3): P3 => mul(OAK, k * (0.36 + 0.6 * step(0.02, 0.62, q[1])) * (0.7 + 0.55 * lumps(q[0] * 2, q[1] * 1.6)))
  for (let x = x0; x < x1 - 0.01; ) {
    const wide = Math.min(x1 - x, r(0.16, 0.25))
    board(planks, [x + wide / 2, 0.06, -0.045], [x + wide / 2, h - 0.08, -0.045], wide - 0.003, 0.034, OUT, kick(r(0.85, 1.2)), r, { seg: 0.3, ends: false })
    x += wide
  }
  const solid = new THREE.BoxGeometry(1, 1, 1)
  ctx.b.add(solid, ctx.mat("wyrmDark"), M4((x0 + x1) / 2, (h - 0.1) / 2, -d / 2 - 0.01, 0, l - 0.06, h - 0.1, d - 0.1))
  for (const x of [x0 + 0.012, x1 - 0.012]) for (let i = 0; i < 3; i++) board(planks, [x, 0.02, -0.06 - (i + 0.5) * ((d - 0.08) / 3)], [x, h - 0.08, -0.06 - (i + 0.5) * ((d - 0.08) / 3)], (d - 0.08) / 3 - 0.003, 0.03, [x < 0 ? -1 : 1, 0, 0], kick(1), r)
  // Posts, and on each a rib bone bent to carry the overhang.
  const posts = Math.round(l / 1.2)
  for (let i = 0; i <= posts; i++) {
    const x = lerp(x0 + 0.07, x1 - 0.07, i / posts)
    timber(hewn, [x, 0.02, -0.012], [x, h - 0.08, -0.012], 0.125, 0.05, OUT, mul(BEAM, r(1.1, 1.4)), r, { hewn: true, wander: 0.003 })
    tube(y.of("wyrmBone"), curve([[x, 0.42, 0.028], [x, 0.66, 0.036], [x, 0.88, 0.078], [x, h - 0.085, 0.175]], 16), (f) => { const k = 0.02 + 0.014 * f + 0.012 * Math.exp(-(((f - 1) / 0.08) ** 2)); return [k * 0.8, k * 1.15] }, (f, a, q) => mul([0.9, 0.78, 0.6], (0.62 + 0.4 * lumps(q[0] * 9, q[1] * 12, q[2] * 9)) * (0.8 + 0.3 * f)), { sides: 10, across: [1, 0, 0] })
  }
  timber(hewn, [x0, 0.06, -0.005], [x1, 0.06, -0.005], 0.13, 0.06, OUT, mul(BEAM, 0.85), r, { hewn: true })
  // The painted band again, scuffed by belts and elbows.
  const paint = y.of("wyrmFrieze")
  const cells = Math.round(l / 0.3)
  for (let i = 0; i < cells; i++) {
    const [a, b] = [lerp(x0, x1, i / cells), lerp(x0, x1, (i + 1) / cells)]
    const c = (x: number): P3 => mul([1, 0.92, 0.82], 0.55 + 0.5 * lumps(x * 1.4, 9))
    paint.quad([a, h - 0.25, -0.022], [b, h - 0.25, -0.022], [b, h - 0.11, -0.022], [a, h - 0.11, -0.022], [a / 0.9 + 9, 0], [b / 0.9 + 9, 0], [b / 0.9 + 9, 1], [a / 0.9 + 9, 1], c(a), c(b), c(b), c(a))
  }
  for (const q of [h - 0.258, h - 0.1]) timber(hewn, [x0, q, -0.016], [x1, q, -0.016], 0.022, 0.035, OUT, mul(BEAM, 1.4), r, { hewn: true, wander: 0 })
  // The top: two boards the length of the bar, waxed by sleeves, its lip gone soft.
  const lit = (q: P3): P3 => mul(lerp3([1.35, 1.12, 0.92], [2, 1.72, 1.4], 0.5 * step(-0.35, 0.08, q[2])), 0.7 + 0.45 * lumps(q[0] * 1.4, q[2] * 3))
  board(slab, [x0 - 0.06, h - 0.036, 0.0], [x1 + 0.06, h - 0.036, 0.0], 0.34, 0.072, UP, lit, r, { metric: true, chamfer: 0.018, seg: 0.25, back: true })
  board(slab, [x0 - 0.06, h - 0.037, -0.36], [x1 + 0.06, h - 0.037, -0.36], 0.374, 0.07, UP, lit, r, { metric: true, chamfer: 0.012, seg: 0.25, back: true })
  // A foot rail on forged brackets, rubbed bright.
  tube(iron, [[x0 + 0.05, 0.2, 0.19], [0, 0.198, 0.192], [x1 - 0.05, 0.2, 0.19]], 0.017, grey(1.6), { sides: 9 })
  for (let i = 0; i <= posts; i++) {
    const x = lerp(x0 + 0.07, x1 - 0.07, i / posts)
    tube(iron, curve([[x, 0.13, 0.012], [x, 0.12, 0.12], [x, 0.18, 0.19]], 7), [0.014, 0.009], grey(1), { sides: 6 })
  }

  // On it: a run of drinks, a cloth, bread and a cheese under the lanterns, a little cask on its cradle.
  const on = (x: number, w: number): P3 => [x, h, w]
  for (const [x, w] of [[x0 + 0.35, -0.02], [x0 + 0.52, -0.16], [-0.62, 0.02], [0.18, -0.06], [0.98, 0.0], [1.14, -0.14], [2.42, -0.02]]) tankard(y, on(x + r(-0.03, 0.03), w), r)
  for (const [x, w] of [[x0 + 0.72, -0.28], [0.42, -0.24], [1.62, -0.05]]) mug(y, on(x, w), r)
  jug(y, on(-0.3, -0.26), r, 1.2)
  jug(y, on(1.36, -0.3), r, 1)
  dish(y, on(-1.1, -0.2), r, 0.16)
  loaf(y, add(on(-1.12, -0.22), UP, 0.015), r, 0.085)
  loaf(y, add(on(-1.0, -0.14), UP, 0.015), r, 0.06)
  cheese(y, on(0.72, -0.22), r, 0.12)
  for (const x of [0.66, 0.74, 0.83]) fruit(y, on(x, -0.03 + r(-0.02, 0.02)), r, 0.032)
  gourd(y, on(2.1, -0.24), r, 0.12)
  gourd(y, on(2.29, -0.3), r, 0.085)
  bunch(y, on(1.93, -0.32), r, { kind: "wheat", up: true, long: 0.42, wide: 0.12 })
  y.of("wyrmGoods").sheet(8, 10, (u, v) => { const w = lerp(-0.34, 0.31, v); return [-0.06 + u * 0.26 + 0.012 * Math.sin(v * 7), w > 0.172 ? h - 0.02 - (w - 0.172) * 1.6 : h + 0.004 + 0.004 * Math.sin(u * 14 + v * 5), Math.min(w, 0.178 + 0.006 * Math.sin(u * 11))] }, (u, v) => [u * 0.26, v * 0.65], (u, v) => mul([1.25, 1.12, 0.9], 0.75 + 0.2 * Math.sin(u * 14 + v * 5) - (Math.abs(v - 0.86) < 0.03 ? 0.4 : 0)))
  inFrame(ctx, at(x0 + 1.02, h + 0.17, -0.36), (q) => {
    cask(q, [0, 0, 0], 0.135, 0.36, r, { axis: OUT, tone: mul(OAK, 1.05), staves: 14 })
    tube(q.of("wyrmPewter"), curve([[0, -0.07, 0.35], [0, -0.07, 0.42], [0, -0.1, 0.435]], 6), 0.011, grey(1), { sides: 7 })
    for (const w of [0.08, 0.28]) board(q.of("wyrmHewn"), [-0.13, -0.135, w], [0.13, -0.135, w], 0.05, 0.075, UP, mul(BEAM, 1.3), r, { back: true })
  })
  for (const [x, w, k] of [[x1 - 0.32, -0.34, 0.17], [x1 - 0.24, -0.28, 0.11], [x1 - 0.36, -0.25, 0.07]]) candle(y, ctx, on(x, w), r, { high: p.lit ? k : k * 0.5, thick: 0.021, lit: p.lit })

  shelves(ctx, y, spec, g, p.lit, r)
  y.pour()
  solid.dispose()
})

// Behind the bar: cupboards, three shelves crowded with drink, casks on a cradle, hams and herbs from the rail.
function shelves(ctx: BuildCtx, y: Yard, spec: { length: number; back: number; kegs: number }, g: number, lit: boolean, r: Rand) {
  const [L, z0] = [spec.length, -spec.back]
  const planks = y.of("wyrmPlanks")
  const hewn = y.of("wyrmHewn")
  const slab = y.of("wyrmBoard")
  const iron = y.of("wyrmIron")
  const TOP = 0.92
  const solid = new THREE.BoxGeometry(1, 1, 1)
  ctx.b.add(solid, ctx.mat("wyrmDark"), M4(0, 0.43, z0 + 0.22, 0, L - 0.02, 0.86, 0.42))
  solid.dispose()
  board(slab, [-L / 2 - 0.02, TOP, z0 + 0.26], [L / 2 + 0.02, TOP, z0 + 0.26], 0.54, 0.05, UP, (q) => mul(OAK, 1.15 * (0.6 + 0.5 * lumps(q[0] * 2, q[2] * 3))), r, { metric: true, chamfer: 0.01, seg: 0.4 })
  const doors = Math.round(L / 0.72)
  for (let i = 0; i < doors; i++) {
    const [a, b] = [-L / 2 + (i * L) / doors, -L / 2 + ((i + 1) * L) / doors]
    timber(hewn, [a, 0.02, z0 + 0.46], [a, TOP - 0.03, z0 + 0.46], 0.09, 0.04, OUT, mul(BEAM, 1.1), r, { hewn: true })
    for (let k = 0; k < 3; k++) board(planks, [lerp(a + 0.05, b - 0.05, (k + 0.5) / 3), 0.1, z0 + 0.452], [lerp(a + 0.05, b - 0.05, (k + 0.5) / 3), TOP - 0.08, z0 + 0.452], (b - a - 0.1) / 3 - 0.003, 0.022, OUT, mul(OAK, r(0.6, 0.85)), r)
    for (const q of [0.24, 0.7]) timber(iron, [a + 0.05, q, z0 + 0.468], [a + (b - a) * 0.6, q, z0 + 0.468], 0.028, 0.006, OUT, grey(1), r, {})
    turned(iron, [b - 0.13, 0.5, z0 + 0.464], [[0.018, 0], [0.015, 0.012], [0, 0.017]], grey(1.3), { axis: OUT, sides: 9 })
  }
  // Boards behind the shelves, nearly black, so what stands on them has something to stand out from.
  for (let x = -L / 2; x < L / 2 - 0.01; ) {
    const wide = Math.min(L / 2 - x, r(0.18, 0.28))
    board(planks, [x + wide / 2, TOP + 0.02, z0 + 0.008], [x + wide / 2, 2.8, z0 + 0.008], wide - 0.003, 0.02, OUT, (q) => mul(SMOKED, (0.62 + 0.35 * lumps(q[0] * 2, q[1])) * r(0.96, 1.04)), r, { seg: 0.6, ends: false })
    x += wide
  }
  const ups = Math.round(L / 1.1)
  const casks = spec.kegs * 0.62
  const free = (x: number) => (g < 0 ? x > -L / 2 + casks + 0.06 : x < L / 2 - casks - 0.06)
  const rows = [1.45, 1.92, 2.4]
  for (let i = 0; i <= ups; i++) {
    const x = lerp(-L / 2 + 0.04, L / 2 - 0.04, i / ups)
    timber(hewn, [x, free(x) || i === 0 ? TOP : 1.74, z0 + 0.14], [x, 2.8, z0 + 0.14], 0.075, 0.27, OUT, mul(BEAM, r(1, 1.3)), r, { hewn: true, wander: 0.003, ends: false })
  }
  timber(hewn, [-L / 2 - 0.05, 2.84, z0 + 0.17], [L / 2 + 0.05, 2.84, z0 + 0.17], 0.14, 0.33, OUT, mul(BEAM, 1.15), r, { hewn: true })
  const start = g < 0 ? -L / 2 + casks + 0.1 : -L / 2 + 0.06
  const stop = g < 0 ? L / 2 - 0.06 : L / 2 - casks - 0.1
  for (const [k, h] of rows.entries()) {
    const [a, b] = k === 0 ? [start - 0.04, stop + 0.04] : [-L / 2, L / 2]
    board(planks, [a, h, z0 + 0.15], [b, h, z0 + 0.15], 0.29, 0.034, UP, mul(OAK, 1.1), r, { seg: 0.7, back: true })
    timber(hewn, [a, h + 0.02, z0 + 0.292], [b, h + 0.02, z0 + 0.292], 0.03, 0.012, OUT, mul(BEAM, 1.7), r, {})
    const post = (x: number) => Array.from({ length: ups + 1 }, (_, i) => lerp(-L / 2 + 0.04, L / 2 - 0.04, i / ups)).some((q) => Math.abs(x - q) < 0.085)
    for (let x = a + 0.1; x < b - 0.08; ) {
      const pick = r()
      const o: P3 = [x, h + 0.017, z0 + 0.15 + r(-0.03, 0.05)]
      let wide = 0.1
      if (post(x)) { x += 0.06; continue }
      if (pick < 0.5) { bottle(y, o, r, k === 1 ? 1.05 : 0.95); wide = r(0.085, 0.115); if (r() < 0.6) bottle(y, [x + r(-0.03, 0.03), o[1], z0 + 0.06], r, 0.95) }
      else if (pick < 0.74) { jug(y, o, r, r(0.75, 1.05)); wide = 0.18 }
      else if (pick < 0.9) { tankard(y, o, r, { ale: false }); wide = 0.13 }
      else if (pick < 0.96) {
        // A dish stood on edge against the boards.
        inFrame(ctx, M4(x + 0.05, h + 0.14, z0 + 0.075, 0, 1, 1, 1, Math.PI / 2 - 0.2), (q) => dish(q, [0, 0, 0], r, 0.13))
        wide = 0.27
      } else { mug(y, o, r); mug(y, [x + 0.01, h + 0.105, o[2]], r); wide = 0.12 }
      x += wide
    }
  }
  // Tankards on hooks under the lowest shelf.
  for (let x = start + 0.12; x < stop - 0.08; x += r(0.17, 0.24)) {
    tube(iron, curve([[x, rows[0] - 0.012, z0 + 0.2], [x, rows[0] - 0.05, z0 + 0.2], [x, rows[0] - 0.062, z0 + 0.222]], 5), 0.0035, grey(1), { sides: 5 })
    inFrame(ctx, M4(x, rows[0] - 0.1, z0 + 0.21, 0, 1, 1, 1, 0, Math.PI / 2 + r(-0.12, 0.12)), (q) => tankard(q, [0.0, -0.06, 0], r, { ale: false, scale: 0.92 }))
  }
  for (let i = 0; i < spec.kegs; i++) {
    const x = g * (L / 2 - 0.35 - i * 0.62)
    inFrame(ctx, at(x, 1.31, z0 + 0.02), (q) => {
      cask(q, [0, 0, 0], 0.285, 0.52, r, { axis: OUT, tone: mul(OAK, r(0.95, 1.2)), staves: 18 })
      tube(q.of("wyrmPewter"), curve([[0, -0.16, 0.5], [0, -0.16, 0.6], [0, -0.2, 0.615]], 7), 0.015, grey(1), { sides: 8 })
      tube(q.of("wyrmPewter"), [[-0.035, -0.13, 0.575], [0.035, -0.13, 0.575]], 0.007, grey(1), { sides: 6 })
      for (const w of [0.1, 0.42]) board(q.of("wyrmHewn"), [-0.29, -0.315, w], [0.29, -0.315, w], 0.07, 0.11, UP, mul(BEAM, 1.2), r, { back: true })
    })
  }
  // From the rail over the shelves: what keeps best in smoke.
  const rail = z0 + 0.5
  tube(iron, [[-L / 2 + 0.2, 2.72, rail], [L / 2 - 0.2, 2.72, rail]], 0.011, grey(1), { sides: 7 })
  for (const x of [-L / 2 + 0.25, 0, L / 2 - 0.25]) tube(iron, [[x, 2.72, rail], [x, 2.84, z0 + 0.32]], 0.008, grey(1), { sides: 6 })
  for (let x = -L / 2 + 0.4, i = 0; x < L / 2 - 0.3; x += r(0.24, 0.42), i++) {
    if (Math.abs(x) < 0.22 || Math.abs(x - 2.6) < 0.22) continue
    const k = i % 5
    if (k === 0 || k === 3) bunch(y, [x, 2.715, rail], r, { long: r(0.3, 0.42) })
    else if (k === 1) ham(y, [x, 2.72, rail], r, r(0.8, 1.05))
    else if (k === 2) strand(y, [x, 2.72, rail], r)
    else bunch(y, [x, 2.715, rail], r, { long: 0.4, kind: "wheat", wide: 0.1 })
  }
}
// Onions plaited on a string.
function strand(y: Yard, o: P3, r: Rand, n = 9) {
  tube(y.of("wyrmDry"), [o, add(o, UP, -0.05 - n * 0.043)], 0.006, [0.7, 0.52, 0.3], { sides: 5 })
  for (let i = 0; i < n; i++) {
    const a = i * 2.4
    onion(y, [o[0] + Math.cos(a) * 0.036, o[1] - 0.12 - i * 0.043, o[2] + Math.sin(a) * 0.036], r(0.027, 0.036), r)
  }
}

// ── Stairs ───────────────────────────────────────────────────────────────────

const stairs = defineBuilder(as, (ctx, p) => {
  asBefore(ctx, setStairs, p.as)
  const spec = setStairs.params.parse(p.as) as { width: number; rise: number; run: number; rail: string }
  const y = new Yard(ctx)
  const r = ctx.rand
  const { width: W, rise: R, run: U } = spec
  const n = Math.max(2, Math.round(R / 0.19))
  const [rh, td] = [R / n, U / n]
  const planks = y.of("wyrmPlanks")
  const hewn = y.of("wyrmHewn")
  for (let i = 0; i < n; i++) {
    const [h, w] = [(i + 1) * rh, -i * td]
    // Treads dished by feet, pale in the middle.
    const own = r(0.88, 1.12)
    board(planks, [-W / 2, h - 0.024, w - td / 2 + 0.018], [W / 2, h - 0.024, w - td / 2 + 0.018], td + 0.045, 0.048, UP, (q) => mul(lerp3(OAK, WORN, step(0.45, 0.1, Math.abs(q[0]))), own * (0.62 + 0.4 * step(0.5, 0.15, Math.abs(q[0])))), r, { seg: 0.12, chamfer: 0.014, back: true })
    board(planks, [-W / 2 + 0.02, h - rh / 2 - 0.02, w + 0.0], [W / 2 - 0.02, h - rh / 2 - 0.02, w + 0.0], rh - 0.03, 0.022, OUT, mul(OAK, 0.5 * own), r, { back: true })
  }
  const d = unit([0, R, -U])
  const upn: P3 = [0, U / Math.hypot(U, R), R / Math.hypot(U, R)]
  for (const k of [-1, 1]) {
    const x = k * (W / 2 + 0.03)
    timber(hewn, [x, -0.02, 0.12], add([x, -0.02, 0.12], d, Math.hypot(R, U) + 0.05), 0.065, 0.3, upn, mul(BEAM, 1.3), r, { hewn: true, back: true, wander: 0.004 })
  }
  const k = spec.rail === "right" ? 1 : -1
  if (spec.rail !== "none") {
    const x = k * (W / 2 + 0.03)
    timber(hewn, [x, 0, 0.06], [x, 1.12, 0.06], 0.135, 0.135, OUT, mul(BEAM, 1.35), r, { hewn: true, back: true, wander: 0 })
    // The newel wears a carved knob, and someone has tied wheat round it.
    turned(hewn, [x, 1.12, 0.06], [[0.075, 0], [0.085, 0.018], [0.05, 0.034], [0.072, 0.075], [0.066, 0.12], [0.03, 0.15], [0, 0.155]], mul(BEAM, 1.7), { sides: 14 })
    bunch(y, [x + k * 0.07, 1.06, 0.13], r, { kind: "wheat", long: 0.36, wide: 0.09 })
    tube(hewn, [[x, 1.0, 0.03], [x, R + 0.94, -U + 0.1]], [0.036, 0.03], mul(BEAM, 1.9), { sides: 10, across: [1, 0, 0] })
    for (let i = 1; i < n; i++) {
      const [w, h] = [-i * td + td * 0.3, (i + 1) * rh]
      const top = 1.0 + ((0.03 - w) / (U - 0.07)) * (R - 0.06) - 0.02
      turned(hewn, [x, h - 0.01, w], [[0.02, 0], [0.024, 0.03], [0.014, 0.07], [0.022, (top - h) * 0.3], [0.024, (top - h) * 0.42], [0.012, (top - h) * 0.62], [0.018, (top - h) * 0.85], [0.018, top - h]], mul(BEAM, r(1.3, 1.6)), { sides: 9 })
    }
  }
  y.pour()
})

// ── Stores ───────────────────────────────────────────────────────────────────

// A cask, and with `top` the board and what is on it that make a table of it.
const barrel = defineBuilder(z.object({ as: shape, top: num(0, 1).default(0), lit: z.boolean().default(true) }).strict(), (ctx, p) => {
  asBefore(ctx, setBarrel, p.as)
  const spec = p.as as { r?: number; h?: number }
  const y = new Yard(ctx)
  const r = ctx.rand
  const [R, H] = [spec.r ?? 0.38, spec.h ?? 1]
  cask(y, [0, 0, 0], R, H, r, { tone: mul(OAK, r(0.85, 1.1)), staves: 20 })
  if (p.top) {
    planked(y.of("wyrmBoard"), [0, H + 0.05, 0], p.top, 0.05, 4, rubbed(1.05, p.top), r, true)
    band(y.of("wyrmIron"), [0, H + 0.022, 0], p.top, 0.034, UP, grey(1), 30, 0.004)
    const o: P3 = [0, H + 0.05, 0]
    tankard(y, add(o, [0.2, 0, 0.08]), r)
    tankard(y, add(o, [-0.17, 0, 0.16]), r)
    jug(y, add(o, [-0.12, 0, -0.17]), r, 0.9)
    dish(y, add(o, [0.14, 0, -0.17]), r, 0.1)
    fruit(y, add(o, [0.12, 0.012, -0.17]), r, 0.028)
    fruit(y, add(o, [0.18, 0.012, -0.2]), r, 0.028)
    turned(y.of("wyrmPewter"), add(o, [0.02, 0, 0.0]), [[0, 0.002], [0.05, 0], [0.054, 0.01], [0.02, 0.006], [0, 0.006]], grey(0.9), { sides: 14 })
    candle(y, ctx, add(o, [0.02, 0.005, 0]), r, { high: p.lit ? 0.13 : 0.05, thick: 0.019, lit: p.lit })
  }
  y.pour()
})

const crate = defineBuilder(as, (ctx, p) => {
  asBefore(ctx, setCrate, p.as)
  const S = ((p.as as { size?: number }).size ?? 0.8)
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("wyrmPlanks")
  const f = S / 2
  for (const [n, a] of [[OUT, [1, 0, 0]], [[0, 0, -1], [-1, 0, 0]], [[1, 0, 0], [0, 0, -1]], [[-1, 0, 0], [0, 0, 1]]] as [P3, P3][]) {
    for (let i = 0; i < 3; i++) {
      const h = ((i + 0.5) * S) / 3
      board(s, add(add(mul(a, -f + 0.01), UP, h), n, f - 0.022), add(add(mul(a, f - 0.01), UP, h), n, f - 0.022), S / 3 - 0.008, 0.022, n, mul([1.05, 0.82, 0.58], r(0.75, 1.1)), r)
    }
    for (const k of [-1, 1]) board(s, add(mul(a, k * (f - 0.045)), n, f - 0.004), add(add(mul(a, k * (f - 0.045)), UP, S), n, f - 0.004), 0.085, 0.022, n, mul([1.1, 0.86, 0.62], r(0.75, 1)), r)
  }
  for (let i = 0; i < 4; i++) board(s, [-f + 0.01, S - 0.012, -f + ((i + 0.5) * S) / 4], [f - 0.01, S - 0.012, -f + ((i + 0.5) * S) / 4], S / 4 - 0.008, 0.022, UP, mul([1.15, 0.9, 0.65], r(0.75, 1.1)), r)
  const solid = new THREE.BoxGeometry(1, 1, 1)
  ctx.b.add(solid, ctx.mat("wyrmDark"), M4(0, S / 2 - 0.02, 0, 0, S - 0.07, S - 0.06, S - 0.07))
  solid.dispose()
  y.pour()
})

const sack = defineBuilder(as, (ctx, p) => {
  asBefore(ctx, setSack, p.as)
  const S = ((p.as as { size?: number }).size ?? 0.6)
  const y = new Yard(ctx)
  const r = ctx.rand
  const k = r(0, 30)
  const s = y.of("wyrmSackcloth")
  s.sheet(26, 18, (u, v) => {
    const a = -u * TAU
    const body = v < 0.8 ? Math.sin(Math.min(1, v * 1.55 + 0.02) * Math.PI * 0.5) ** 0.5 * (1 - 0.5 * step(0.5, 0.8, v)) : 0.2 + 0.24 * step(0.8, 1, v)
    const fold = 1 + 0.07 * Math.sin(a * 5 + k + v * 4) * step(0.15, 0.7, v) + 0.12 * (lumps(Math.cos(a) * 1.5 + k, v * 3, Math.sin(a) * 1.5) - 0.5)
    const q = S * 0.36 * body * fold
    return [Math.cos(a) * q * 1.08, S * (v < 0.8 ? v * 1.05 : 0.84 + (v - 0.8) * 0.8), Math.sin(a) * q]
  }, (u, v) => [u * 2.4 * S, v * 1.6 * S], (u, v) => mul([0.92, 0.77, 0.55], (0.42 + 0.6 * step(0, 0.35, v)) * (0.8 + 0.35 * Math.sin(u * TAU * 5 + k + v * 4) ** 2)))
  turned(y.of("wyrmDry"), [0, S * 0.8, 0], [[S * 0.08, 0], [S * 0.1, 0.012], [S * 0.08, 0.024]], [0.7, 0.5, 0.28], { sides: 14 })
  y.pour()
})

// ── Lamps, shields and shelves ───────────────────────────────────────────────

// An iron lantern with panes of horn. It stands on `at`, or hangs from a chain that reaches up `drop` metres.
const lantern = defineBuilder(z.object({ drop: num(0, 6).default(0), arm: num(0, 2).default(0), size: num(0.3, 3).default(1), lit: z.boolean().default(true) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const k = p.size
  const iron = y.of("wyrmIron")
  const [R, H] = [0.068 * k, 0.2 * k]
  turned(iron, [0, 0, 0], [[0, 0], [R * 1.25, 0], [R * 1.3, 0.012 * k], [R * 1.1, 0.03 * k], [0, 0.03 * k]], grey(1), { sides: 8, phase: Math.PI / 8 })
  const spot = (i: number, h: number, q = R): P3 => { const a = Math.PI / 8 + (i * TAU) / 8; return [Math.cos(a) * q, h, Math.sin(a) * q] }
  for (let i = 0; i < 8; i++) {
    tube(iron, [spot(i, 0.03 * k), spot(i, 0.03 * k + H)], 0.0052 * k, grey(1), { sides: 5, caps: false })
    // Horn: hot low down by the flame, brown at the top.
    const s = y.of(p.lit ? "wyrmHorn" : "wyrmHornCold")
    const [a, b] = [spot(i + 1, 0.03 * k, R * 0.97), spot(i, 0.03 * k, R * 0.97)]
    s.sheet(1, 4, (u, v) => add(lerp3(a, b, u), UP, v * H), (u, v) => [u, v], (_, v) => mul([1, 0.62, 0.25], 0.5 + 0.85 * Math.exp(-(((v - 0.36) / 0.3) ** 2))))
  }
  for (const f of [0.36, 0.68]) turned(iron, [0, 0.03 * k + H * f, 0], [[R * 0.98, 0], [R * 1.05, 0.003], [R * 0.98, 0.007]], grey(1), { sides: 8, phase: Math.PI / 8 })
  turned(iron, [0, 0.03 * k + H, 0], [[R * 1.3, 0], [R * 1.28, 0.012 * k], [R * 0.8, 0.05 * k], [R * 0.42, 0.07 * k], [R * 0.44, 0.095 * k], [R * 0.2, 0.108 * k], [0, 0.11 * k]], grey(1), { sides: 8, phase: Math.PI / 8 })
  const top = 0.03 * k + H + 0.11 * k
  tube(iron, Array.from({ length: 13 }, (_, i): P3 => [Math.sin((i / 12) * TAU) * 0.034 * k, top + 0.024 * k - Math.cos((i / 12) * TAU) * 0.034 * k, 0]), 0.0045 * k, grey(1), { sides: 5, caps: false })
  if (p.lit) flame(ctx, [0, 0.06 * k, 0], 0.075 * k, 0.55 * k)
  if (p.drop > top + 0.08) {
    const n = Math.round((p.drop - top - 0.05 * k) / 0.045)
    for (let i = 0; i < n; i++) {
      const h = top + 0.05 * k + ((i + 0.5) / n) * (p.drop - top - 0.05 * k)
      tube(iron, Array.from({ length: 9 }, (_, j): P3 => { const t = (j / 8) * TAU; const c = Math.sin(t) * 0.0125; return [i % 2 ? c : 0, h + Math.cos(t) * 0.029, i % 2 ? 0 : c] }), 0.0036, grey(1), { sides: 5, caps: false })
    }
  }
  // A bracket off a wall behind it.
  if (p.arm) {
    tube(iron, curve([[0, top + 0.07, -p.arm], [0, top + 0.1, -p.arm * 0.4], [0, top + 0.085, 0], [0, top + 0.05, 0.012]], 9), [0.012, 0.008], grey(1), { sides: 6 })
    tube(iron, curve([[0, top - 0.08, -p.arm], [0, top - 0.02, -p.arm * 0.7], [0, top + 0.09, -p.arm * 0.35]], 7), 0.007, grey(1), { sides: 6 })
    timber(iron, [0, top - 0.13, -p.arm], [0, top + 0.13, -p.arm], 0.045, 0.012, OUT, grey(1), r, {})
  }
  y.pour()
})

// A cart's own wheel hung flat for a light: felloes, spokes and hub, an iron tyre, and fat candles that have run down
// over its rim for years. Hung from its hook at the origin on three chains.
const wheelLamp = defineBuilder(z.object({ as: shape }).strict(), (ctx, p) => {
  const spec = setChandelier.params.parse(p.as) as { radius: number; candles: number; drop: number }
  const y = new Yard(ctx)
  const r = ctx.rand
  const { radius: R, candles: n, drop } = spec
  const wood = y.of("wyrmHewn")
  const iron = y.of("wyrmIron")
  const o: P3 = [0, -drop, 0]
  const warm = (k: number) => (q: P3): P3 => mul(BEAM, k * (0.75 + 0.5 * lumps(q[0] * 5, q[2] * 5, 3)) * (q[1] > o[1] ? 1.5 : 1.1))
  wheel(wood, o, R, 0.085, 0.062, warm(1.5), r, 16)
  band(iron, [0, o[1] - 0.026, 0], R + 0.046, 0.052, UP, grey(1), 40, 0.006)
  turned(wood, [0, o[1] - 0.075, 0], [[0, 0], [0.05, 0], [0.085, 0.02], [0.095, 0.07], [0.085, 0.13], [0.055, 0.15], [0, 0.152]], mul(BEAM, 1.9), { sides: 16 })
  for (const h of [-0.05, 0.048]) turned(iron, [0, o[1] + h, 0], [[0.09, 0], [0.099, 0.002], [0.099, 0.014], [0.09, 0.016]], grey(1.1), { sides: 16 })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2
    tube(wood, [[Math.cos(a) * 0.08, o[1], Math.sin(a) * 0.08], [Math.cos(a) * (R - 0.03), o[1], Math.sin(a) * (R - 0.03)]], (f) => 0.023 - 0.006 * Math.sin(f * Math.PI), (_, a, q) => mul(warm(1.7)(q), Math.sin(a) > 0 ? 1.1 : 0.85), { sides: 8, caps: false })
  }
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU
    const c: P3 = [Math.cos(a) * R, o[1] + 0.031, Math.sin(a) * R]
    turned(iron, c, [[0, 0.002], [0.036, 0], [0.056, 0.012], [0.058, 0.018], [0.05, 0.013], [0, 0.006]], grey(1.1), { sides: 14 })
    candle(y, ctx, add(c, UP, 0.006), r, { high: r(0.075, 0.17), thick: r(0.024, 0.031), halo: 0.42 })
    // Wax over the rim, in ropes.
    for (let k = 0; k < 3; k++) {
      const b = a + r(-0.07, 0.07)
      const q = R + 0.052
      const long = r(0.03, 0.11)
      tube(y.of("wyrmWax"), [[Math.cos(b) * (R + 0.01), o[1] + 0.043, Math.sin(b) * (R + 0.01)], [Math.cos(b) * q, o[1] + 0.034, Math.sin(b) * q], [Math.cos(b) * (q + 0.004), o[1] + 0.034 - long, Math.sin(b) * (q + 0.004)]], (f) => 0.0085 - 0.004 * f, [0.95, 0.78, 0.54], { sides: 6 })
    }
  }
  // Three chains to one ring.
  const top: P3 = [0, -0.06, 0]
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5
    const foot: P3 = [Math.cos(a) * R * 0.94, o[1] + 0.035, Math.sin(a) * R * 0.94]
    const d = unit(sub(top, foot))
    const side = unit(cross(d, UP))
    const other = cross(side, d)
    const m = Math.round(len(sub(top, foot)) / 0.043)
    for (let k = 0; k < m; k++) {
      const c = lerp3(foot, top, (k + 0.5) / m)
      const w = k % 2 ? side : other
      tube(iron, Array.from({ length: 9 }, (_, j): P3 => { const t = (j / 8) * TAU; return add(add(c, d, Math.cos(t) * 0.03), w, Math.sin(t) * 0.014) }), 0.0048, grey(1), { sides: 5, caps: false })
    }
  }
  tube(iron, Array.from({ length: 13 }, (_, i): P3 => [Math.sin((i / 12) * TAU) * 0.036, -0.035 - Math.cos((i / 12) * TAU) * 0.036, 0]), 0.007, grey(1), { sides: 6, caps: false })
  y.pour()
})

// A round shield off some old wall, its paint in quarters, hung to face +z.
const shield = defineBuilder(z.object({ radius: num(0.1, 2).default(0.38), field: z.enum(["quarters", "ribs"]).default("quarters") }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const R = p.radius
  const s = y.of("wyrmPlanks")
  const n = 6
  const spin = r(-0.1, 0.1)
  for (let i = 0; i < n; i++) {
    const [a, b] = [-R + (i * 2 * R) / n, -R + ((i + 1) * 2 * R) / n]
    const strip = Math.floor(r(0, 13))
    const own = r(0.85, 1.12)
    const v0 = r(0, 4)
    s.sheet(4, 18, (u, v) => {
      const x = lerp(a, b, u)
      const reach = Math.sqrt(Math.max(0, R * R - x * x))
      const h = lerp(-reach, reach, v)
      return [x, h, 0.018 + 0.045 * (1 - (x * x + h * h) / (R * R))]
    }, (u, v) => [(strip + 0.04 + 0.92 * u) / 13, v0 + v * 2 * R], (u, v) => {
      const x = lerp(a, b, u)
      const reach = Math.sqrt(Math.max(0, R * R - x * x))
      const h = lerp(-reach, reach, v)
      const red = p.field === "quarters" ? x * h > 0 : Math.abs(Math.sin(Math.atan2(h, x) * 4 + Math.hypot(x, h) * 9)) > 0.5
      const paint: P3 = red ? [1.25, 0.3, 0.17] : [1.35, 0.95, 0.42]
      const flake = step(0.36, 0.5, lumps(x * 9, h * 5, 3))
      return mul(lerp3([0.9, 0.7, 0.5], paint, flake), own * (0.6 + 0.4 * step(R, R * 0.7, Math.hypot(x, h))))
    })
  }
  const iron = y.of("wyrmIron")
  tube(iron, Array.from({ length: 41 }, (_, i): P3 => [Math.cos((i / 40) * TAU) * R, Math.sin((i / 40) * TAU) * R, 0.02]), [0.011, 0.018], grey(1.1), { sides: 8, across: OUT, caps: false })
  turned(iron, [0, 0, 0.05], [[R * 0.3, 0], [R * 0.29, 0.012], [R * 0.2, 0.014], [R * 0.18, 0.04], [R * 0.1, 0.068], [0, 0.075]], grey(1.25), { axis: OUT, sides: 22 })
  for (let i = 0; i < 12; i++) turned(iron, [Math.cos((i / 12) * TAU + spin) * R * 0.93, Math.sin((i / 12) * TAU + spin) * R * 0.93, 0.022], [[0.013, 0], [0.01, 0.008], [0, 0.011]], grey(1.4), { axis: OUT, sides: 7 })
  y.pour()
})

// A wall shelf along x, its back to -z, with crocks on it and candles where asked.
const shelf = defineBuilder(z.object({ length: num(0.2, 6), depth: num(0.05, 1).default(0.28), candles: z.number().int().min(0).max(6).default(0), stores: z.boolean().default(false), lit: z.boolean().default(true) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const [L, d] = [p.length, p.depth]
  board(y.of("wyrmPlanks"), [-L / 2, 0, 0], [L / 2, 0, 0], d, 0.042, UP, mul(OAK, 1.1), r, { back: true, seg: 0.4 })
  for (const k of [-1, 1]) {
    const x = k * (L / 2 - 0.16)
    timber(y.of("wyrmHewn"), [x, -0.3, -d / 2 + 0.03], [x, -0.02, -d / 2 + 0.03], 0.06, 0.05, OUT, mul(BEAM, 1.3), r, { hewn: true })
    timber(y.of("wyrmHewn"), [x, -0.25, -d / 2 + 0.05], [x, -0.03, d / 2 - 0.05], 0.05, 0.045, [0, -0.7, 0.7], mul(BEAM, 1.4), r, { hewn: true, back: true })
  }
  const lights = Array.from({ length: p.candles }, (_, i) => lerp(-L / 2 + 0.14, L / 2 - 0.14, p.candles === 1 ? 0.5 : i / (p.candles - 1)) + r(-0.03, 0.03))
  for (const x of lights) candle(y, ctx, [x, 0.021, r(0, 0.06)], r, { high: p.lit ? r(0.08, 0.17) : 0.05, thick: 0.02, lit: p.lit })
  for (let x = -L / 2 + 0.12; x < L / 2 - 0.1; x += r(0.14, 0.22)) {
    if (lights.some((q) => Math.abs(q - x) < 0.1)) continue
    const o: P3 = [x, 0.021, r(-0.04, 0.03)]
    const k = r()
    if (p.stores && k < 0.35) loaf(y, o, r, 0.075)
    else if (p.stores && k < 0.55) cheese(y, o, r, 0.1)
    else if (k < 0.5) jug(y, o, r, r(0.8, 1.05))
    else if (k < 0.75) tankard(y, o, r, { ale: false })
    else bottle(y, o, r)
  }
  y.pour()
})

// ── What hangs, lies and sleeps ──────────────────────────────────────────────

const dressing = defineBuilder(
  z.object({
    garlands: z.array(z.object({ points: z.array(vec3).min(2).max(24), sag: num(0, 1).default(0.12), full: num(0.1, 3).default(1) }).strict()).max(16).default([]),
    // Hung from their points: herbs, wheat, onions and hams.
    hung: z.array(z.object({ kind: z.enum(["herb", "wheat", "onion", "ham"]), at: vec3, size: num(0.3, 2).default(1) }).strict()).max(48).default([]),
    // Heaps of the harvest on the floor, as [x, z, spread].
    heaps: z.array(z.tuple([coord, coord, num(0.05, 2)])).max(12).default([]),
    // Sheaves stood on end.
    sheaves: z.array(z.tuple([coord, coord, num(0.3, 2)])).max(12).default([]),
    // A hanging on a pole, its middle at `at`, facing `yaw`.
    banners: z.array(z.object({ at: vec3, yaw: num(-360, 360).default(0), width: num(0.2, 3), height: num(0.2, 4) }).strict()).max(6).default([]),
    rug: z.object({ at: z.tuple([coord, coord]), yaw: num(-360, 360).default(0), width: num(0.3, 5), length: num(0.3, 6) }).strict().optional(),
  }).strict(),
  (ctx, p) => {
    const y = new Yard(ctx)
    const r = ctx.rand
    for (const g of p.garlands) garland(y, g.points as P3[], g.sag, r, { full: g.full })
    for (const h of p.hung) {
      const o = h.at as P3
      if (h.kind === "ham") ham(y, o, r, h.size)
      else if (h.kind === "onion") strand(y, o, r, Math.round(9 * h.size))
      else bunch(y, o, r, { kind: h.kind, long: 0.36 * h.size, wide: 0.09 * h.size })
    }
    for (const [x, w, spread] of p.heaps) {
      const put: P3[] = []
      for (let i = 0; i < 9; i++) {
        const R = r(0.07, 0.17)
        const [a, q] = [r(0, TAU), Math.sqrt(r()) * spread]
        const [gx, gz] = [x + Math.cos(a) * q, w + Math.sin(a) * q]
        if (put.some((o) => Math.hypot(o[0] - gx, o[2] - gz) < (o[1] + R) * 1.02)) continue
        put.push([gx, R, gz])
        gourd(y, [gx, 0, gz], r, R)
      }
      for (let i = 0; i < 26; i++) { const a = r(0, TAU); leaf(y.of("wyrmDry"), [x + Math.cos(a) * spread * r(0.5, 1.5), 0.006, w + Math.sin(a) * spread * r(0.5, 1.5)], unit([r(-1, 1), 0.08, r(-1, 1)]), r(0.05, 0.09), r(0.015, 0.027), mul(r.pick([[0.8, 0.38, 0.08], [0.62, 0.2, 0.06], [0.72, 0.5, 0.14]] as P3[]), r(0.7, 1.2)), r) }
    }
    for (const [x, w, k] of p.sheaves) bunch(y, [x, 0, w], r, { kind: "wheat", up: true, long: 1.05 * k, wide: 0.24 * k })
    for (const b of p.banners) inFrame(ctx, M4(b.at[0], b.at[1], b.at[2], (b.yaw * Math.PI) / 180), (q) => {
      const [W, H] = [b.width, b.height]
      const ripple = (u: number, v: number) => 0.03 + 0.026 * (1 - v) * Math.sin(u * 13 + v * 1.3) + 0.012 * Math.sin(u * 5 - v * 4) * (1 - v)
      q.of("wyrmBanner").sheet(34, 20, (u, v) => [(u - 0.5) * W * (0.975 + 0.025 * v), (v - 0.5) * H + 0.012 * Math.sin(u * 13) * (1 - v), ripple(u, v)], (u, v) => [u, v], (u, v) => grey((0.72 + 0.28 * v) * (0.86 + 0.24 * Math.cos(u * 13 + v * 1.3))))
      for (const k of [-1, 1]) turned(q.of("wyrmIron"), [k * (W / 2 + 0.045), H / 2 + 0.012, 0.035], [[0.02, 0], [0.028, 0.014], [0.018, 0.034], [0, 0.044]].map(([a, c]) => [a, c] as P2), grey(1.2), { axis: [k, 0, 0], sides: 10 })
      tube(q.of("wyrmHewn"), [[-W / 2 - 0.05, H / 2 + 0.012, 0.035], [W / 2 + 0.05, H / 2 + 0.012, 0.035]], 0.017, mul(BEAM, 1.7), { sides: 9 })
      for (let i = 0; i < 40; i++) { const x = ((i + 0.5) / 40 - 0.5) * W * 0.97; tube(q.of("wyrmDry"), [[x, -H / 2 + 0.01, 0.03 + 0.026 * Math.sin((x / W + 0.5) * 13)], [x + r(-0.006, 0.006), -H / 2 - r(0.05, 0.075), 0.032 + 0.026 * Math.sin((x / W + 0.5) * 13)]], 0.0036, [0.95, 0.68, 0.28], { sides: 4, caps: false }) }
    })
    if (p.rug) inFrame(ctx, M4(p.rug.at[0], 0, p.rug.at[1], (p.rug.yaw * Math.PI) / 180), (q) => {
      const [W, H] = [p.rug!.width, p.rug!.length]
      const rise = (u: number, v: number) => 0.011 + 0.006 * lumps(u * 3, v * 5, 8) + 0.012 * Math.exp(-(((u + v * 0.35 - 0.92) / 0.05) ** 2)) * step(0.3, 0.7, v)
      q.of("wyrmRug").sheet(30, 44, (u, v) => [(u - 0.5) * W + 0.012 * Math.sin(v * 9), rise(u, v), (0.5 - v) * H], (u, v) => [u, v], (u, v) => grey(0.86 + 0.25 * (lumps(u * 3, v * 5, 8) - 0.4)))
      for (const k of [-1, 1]) for (let i = 0; i < 46; i++) { const x = ((i + 0.5) / 46 - 0.5) * W * 0.99; tube(q.of("wyrmDry"), [[x, 0.012, k * H * 0.498], [x + r(-0.012, 0.012), 0.005, k * (H * 0.5 + r(0.045, 0.075))]], 0.0035, [1, 0.8, 0.52], { sides: 4, caps: false }) }
    })
    y.pour()
  }
)

// The hearth cat, asleep in a round with its tail over its nose. It lies on `at` with its back away from +x.
const cat = defineBuilder(z.object({ size: num(0.3, 3).default(1) }).strict(), (ctx, p) => {
  const ball = (x: number, h: number, w: number, a: P3, R: P3) => {
    const q = Math.hypot((x - a[0]) / R[0], (h - a[1]) / R[1], (w - a[2]) / R[2])
    return (q - 1) * Math.min(...R) * (q > 1 ? 1 : 1)
  }
  const blend = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
  const tail = curve([[-0.17, 0.045, 0.02], [-0.15, 0.04, 0.13], [-0.04, 0.036, 0.185], [0.08, 0.036, 0.17], [0.155, 0.04, 0.1]], 14)
  const field = (x: number, h: number, w: number) => {
    let d = ball(x, h, w, [-0.045, 0.075, 0.0], [0.155, 0.085, 0.125])
    d = blend(d, ball(x, h, w, [-0.13, 0.07, -0.0], [0.09, 0.082, 0.1]), 0.05)
    d = blend(d, ball(x, h, w, [0.065, 0.066, -0.055], [0.095, 0.072, 0.08]), 0.05)
    d = blend(d, ball(x, h, w, [0.135, 0.062, 0.055], [0.058, 0.05, 0.05]), 0.03)
    d = blend(d, ball(x, h, w, [0.17, 0.045, 0.082], [0.026, 0.023, 0.025]), 0.02)
    for (const [ex, ew] of [[0.115, 0.012], [0.098, 0.082]]) d = blend(d, ball(x, h, w, [ex, 0.112, ew], [0.013, 0.03, 0.017]), 0.012)
    d = blend(d, ball(x, h, w, [-0.075, 0.035, 0.115], [0.1, 0.034, 0.04]), 0.03)
    for (const q of tail) d = blend(d, Math.hypot(x - q[0], h - q[1], w - q[2]) - 0.022, 0.012)
    return Math.max(d + (lumps(x * 55, h * 55, w * 55) - 0.5) * 0.007, -h)
  }
  const made = surfaceGeometry(field, [-0.27, -0.02, -0.19], [0.24, 0.19, 0.25], 0.0115)
  const g = made.index ? made.toNonIndexed() : made
  const P = g.attributes.position
  const uv = new Float32Array(P.count * 2)
  const c = new Float32Array(P.count * 3)
  for (let i = 0; i < P.count; i++) {
    const q: P3 = [P.getX(i), P.getY(i), P.getZ(i)]
    uv.set([q[0] + q[1], q[2] + q[1]], i * 2)
    // A brindled brown tabby, pale at the muzzle, barred along the back.
    const bars = step(0.35, 0.8, Math.sin(q[0] * 62 + lumps(q[0] * 14, q[1] * 14, q[2] * 14) * 7) * 0.5 + 0.5)
    const pale = Math.exp(-((len(sub(q, [0.185, 0.035, 0.09])) / 0.035) ** 2))
    c.set(mul(lerp3(lerp3([0.95, 0.6, 0.32], [0.24, 0.14, 0.085], bars), [1.6, 1.4, 1.1], clamp01(pale)), 0.35 + 0.65 * step(0, 0.08, q[1])), i * 3)
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
  g.setAttribute("color", new THREE.BufferAttribute(c, 3))
  ctx.b.add(g, ctx.mat("wyrmFur"), M4(0, 0, 0, 0, p.size, p.size, p.size), { uv: "keep", skipSight: true })
  g.dispose()
  if (made !== g) made.dispose()
})

export const FITTINGS = {
  wyrmWheel: wheelLamp, wyrmTable: table, wyrmStool: stool, wyrmChair: chair, wyrmSettle: settle, wyrmBench: bench, wyrmBar: bar, wyrmStairs: stairs, wyrmCask: barrel, wyrmCrate: crate, wyrmSack: sack,
  wyrmLantern: lantern, wyrmShield: shield, wyrmShelf: shelf, wyrmDressing: dressing, wyrmCat: cat,
}
