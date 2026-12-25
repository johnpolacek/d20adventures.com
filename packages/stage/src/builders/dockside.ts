import { z } from "zod"
import type { Rand } from "../kit/rng"
import { add, dye, grey, lerp, lerp3, mul, type P2, type P3, pole, sub, timber, turned, unit, UP } from "./fair"
import { barrel, crate, sack } from "./quayside"
import { coilOf, cord, sternLight } from "./quayships"
import { defineBuilder, num, size, vec2 } from "./types"
import { held, hold, seen } from "./wild"
import { cross, curve, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// The Kordavos docks as Opus 5.6 builds them: what the river quay (quayside.ts, quayships.ts) has not got. A cargo hatch
// and the hold and cage under it, whole or burst open, the sheds of Warehouse 14, a timber jetty, a landing stage of wet
// boards, and what a drake leaves behind it. `as` keeps the solids of the part each stands in for.
// Dressed by asset-library/alternatives/docks.ts.

const TAU = Math.PI * 2
const [X, Z]: P3[] = [[1, 0, 0], [0, 0, 1]]
const WHITE: P3 = [1, 1, 1]
type Tone = (p: P3) => P3
const PLANKS = { wyrmPlanks: 13, dockDeck: 6 } as const

// One board with its top a little worn, taking one plank of the picture for itself. Cut into lengths, so its tone can
// change along it, and `keep` can break it off.
function plank(y: Yard, name: keyof typeof PLANKS, a: P3, b: P3, w: number, thick: number, tone: Tone, r: Rand, { seg = 0.5, up = UP, keep = (_p: P3): boolean => true, warp = 0.006 } = {}) {
  const L = Math.hypot(...sub(b, a))
  if (L < 0.05) return
  const s = y.of(name)
  const along = unit(sub(b, a))
  const side = unit(cross(up, along))
  const N = PLANKS[name]
  const strip = Math.floor(r(0, N))
  const flip = r() < 0.5
  const [v0, tilt, lift] = [r(0, 6), r(-0.012, 0.012), r(-warp, warp)]
  const U = (f: number) => (strip + 0.06 + 0.88 * (flip ? 1 - f : f)) / N
  const n = Math.max(1, Math.round(L / seg))
  const at = (k: number, x: number, h: number) => add(add(lerp3(a, b, k / n), side, x), up, h + lift + x * tilt + 0.003 * Math.sin(k * 1.9 + v0))
  const c = Math.min(0.012, w * 0.06)
  const ring: [number, number, number, number][] = [[-w / 2, -thick, 0.02, 0.35], [-w / 2, -c, 0.05, 0.6], [-w / 2 + c, 0, 0.09, 1], [w / 2 - c, 0, 0.91, 1], [w / 2, -c, 0.95, 0.6], [w / 2, -thick, 0.98, 0.35]]
  let was = false
  for (let k = 0; k <= n; k++) {
    const here = k < n && keep(at(k + 0.5, 0, 0))
    // A broken end shows its raw inside.
    if (here !== was && (k > 0 || !here) && k < n + 1) {
      const g = ring.map(([x, h]) => at(k, x, h))
      const raw = mul(tone(g[2]), k === 0 || k === n ? 0.5 : 0.8)
      for (let i = 1; i + 1 < g.length; i++) { const q = here ? [g[0], g[i], g[i + 1]] : [g[0], g[i + 1], g[i]]; s.tri(q[0], q[1], q[2], [U(0.2), v0], [U(0.8), v0], [U(0.8), v0 + thick], raw) }
    }
    was = here
    if (!here) continue
    for (let i = 0; i + 1 < ring.length; i++) {
      const [p, q] = [ring[i], ring[i + 1]]
      const [A, B, C, D] = [at(k, q[0], q[1]), at(k, p[0], p[1]), at(k + 1, p[0], p[1]), at(k + 1, q[0], q[1])]
      const [va, vb] = [k, k + 1].map((m) => v0 + ((L * m) / n) / 1.6)
      const e = Math.min(p[3], q[3])
      s.quad(A, B, C, D, [U(q[2]), va], [U(p[2]), va], [U(p[2]), vb], [U(q[2]), vb], mul(tone(A), e), mul(tone(B), e), mul(tone(C), e), mul(tone(D), e))
    }
  }
}
const nail = (s: Soup, o: P3, q = 0.012, axis: P3 = UP) => turned(s, o, [[q, 0], [q * 0.8, q * 0.5], [0.001, q * 0.7]], grey(0.7), { sides: 6, axis })
// A long strap hinge, its end drawn to a point.
function strap(y: Yard, o: P3, d: P3, up: P3, long: number, r: Rand, tone: P3 = grey(1)) {
  const s = y.of("quayIron")
  const side = unit(cross(up, d))
  const n = 6
  const at = (f: number, e: number, h: number) => add(add(add(o, d, f * long), side, e * lerp(0.055, 0.03, f) * (f > 0.98 ? 0.2 : 1)), up, h)
  for (let k = 0; k < n; k++) {
    const [f, g] = [k / n, (k + 1) / n]
    s.quad(at(f, -1, 0.014), at(f, 1, 0.014), at(g, 1, 0.014), at(g, -1, 0.014), [0, f * long], [0.1, f * long], [0.1, g * long], [0, g * long], mul(tone, r(0.85, 1.1)))
    for (const e of [-1, 1]) { const q = [at(f, e, 0), at(g, e, 0), at(g, e, 0.014), at(f, e, 0.014)]; const w = e > 0 ? q : [q[1], q[0], q[3], q[2]]; s.quad(w[0], w[1], w[2], w[3], [0, 0], [0.1, 0], [0.1, 0.02], [0, 0.02], mul(tone, 0.7)) }
    if (k % 2 === 0) nail(s, add(at((f + g) / 2, 0, 0.014), up, 0), 0.014, up)
  }
}

// ── The landing stage ────────────────────────────────────────────────────────
// Old boards along the river's edge, wet and worn pale down the middle, laid in runs of uneven length.
export const dockStage = defineBuilder(z.object({ from: vec2, to: vec2, long: num(1, 9).default(3.8), wide: num(0.1, 0.6).default(0.3), rough: num(0, 1).default(0), eyes: z.array(vec2).max(6).default([]) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const [[x0, z0], [x1, z1]] = [p.from, p.to]
  const rows = Math.round((z1 - z0) / p.wide)
  const w = (z1 - z0) / rows
  for (let i = 0; i < rows; i++) {
    const zed = z0 + (i + 0.5) * w
    let x = x0 - r(0, p.long * 0.8)
    while (x < x1) {
      const end = x + p.long * r(0.75, 1.2)
      const [a, b] = [Math.max(x0, x) + r(0, 0.03), Math.min(x1, end) - r(0.004, 0.02)]
      if (b - a > 0.25) {
        const k = r(0.72, 1.18)
        const warm = r(0, 1)
        const near = Math.min(30, ...p.eyes.map(([ex, ez]) => Math.hypot((a + b) / 2 - ex, zed - ez)))
        const tone: Tone = ([px, , pz]) => {
          const [wet, worn] = [step(0.35, 0.75, lumps(px * 0.33 + 3, pz * 0.55)), step(0.42, 0.72, lumps(px * 0.5, pz * 0.8 + 7))]
          return mul(lerp3([0.86, 0.68, 0.47], [1.5, 1.08, 0.62], worn * (0.45 + 0.55 * warm)), k * (1 - 0.5 * wet))
        }
        // Rough, no two lie level, and the gaps between them open and close.
        const [sunk, sprung, gap] = p.rough ? [r(-0.02, 0.012), r(0, 1) ** 4 * 0.05, r(0, 1) ** 2 * 0.045].map((q) => q * p.rough) : [0, 0, 0]
        plank(y, "wyrmPlanks", [a, 0.012 + sunk, zed], [b, 0.012 + sunk + sprung, zed], w - r(0.008, 0.026) - gap, 0.055, tone, r, { seg: near < 9 ? 0.45 : 1.1, warp: 0.006 + 0.008 * p.rough })
        if (near < 14) for (const e of [a + 0.09, b - 0.09]) for (const m of [-0.28, 0.28]) nail(y.of("quayIron"), [e, 0.012, zed + m * w], 0.011)
      }
      x = end
    }
  }
  // A squared kerb along the landward side and the ends, spiked down.
  if (p.rough) for (const [a, b] of [[[x0 - 0.13, 0.03, z1 + 0.13], [x1 + 0.13, 0.03, z1 + 0.13]], [[x0 - 0.13, 0.03, z0], [x0 - 0.13, 0.03, z1]], [[x1 + 0.13, 0.03, z0], [x1 + 0.13, 0.03, z1]]] as [P3, P3][]) {
    const [n, way] = [Math.max(1, Math.round(Math.hypot(...sub(b, a)) / 4.6)), unit(sub(b, a))]
    for (let k = 0; k < n; k++) { const [q0, q1] = [lerp3(a, b, k / n), lerp3(a, b, (k + 1) / n)]; plank(y, "wyrmPlanks", add(q0, way, 0.012), add(q1, way, -0.012), 0.27, 0.11, () => mul([0.95, 0.74, 0.52], r.fork(`kerb-${k}`)(0.7, 1)), r, { seg: 0.8, warp: 0.004 }); for (const f of [0.05, 0.95]) nail(y.of("quayIron"), add(lerp3(q0, q1, f), UP, 0.004), 0.022) }
  }
  // The dark between them.
  const dark = p.rough ? -0.044 : 0.002
  y.of("fairVoid").quad([x0, dark, z1], [x1, dark, z1], [x1, dark, z0], [x0, dark, z0], [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
  y.pour()
})

// ── The hatch, the hold and the cage ─────────────────────────────────────────
// Patina over old iron: green in the pits, brown at the edges.
// The collar's own: pale verdigris, scabbed with rust and black where it has been knocked.
const patina = (o: P3, k = 1): P3 => { const [t, u] = [lumps(o[0] * 6 + 2, o[2] * 6 + o[1] * 5), lumps(o[0] * 15, o[2] * 15 + o[1] * 9 + 3)]; return mul(lerp3(lerp3([0.92, 1.22, 1.14], [0.95, 0.5, 0.26], step(0.56, 0.68, t)), [0.16, 0.15, 0.14], step(0.62, 0.74, u) * 0.8), k * (0.72 + 0.5 * u)) }
const rusty = (o: P3, k = 1): P3 => { const t = lumps(o[0] * 5 + 2, o[2] * 5 + o[1] * 4); return mul(lerp3([0.62, 1.05, 1.0], [1.5, 0.92, 0.6], step(0.45, 0.62, t)), k * (0.7 + 0.6 * t)) }
export const dockHatch = defineBuilder(
  z
    .object({
      as: held,
      // The middle of the hatch and how wide it is, in the ship's own measures, then the deck laid round it from z to z.
      at_z: num(-20, 20).default(-4.5),
      size: size(5).default(2.8),
      deck: z.tuple([num(-20, 20), num(-20, 20)]).default([-8, -0.6]),
      half: num(1, 8).default(5.35),
      floor: num(-6, -0.5).default(-2.15),
      burst: z.boolean().default(false),
    })
    .strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    const y = new Yard(ctx)
    const r = ctx.rand
    const cz = p.at_z
    const R = p.size / 2
    const jag = (a: number) => 0.09 * Math.sin(a * 5 + 1) + 0.07 * Math.sin(a * 11) + 0.05 * Math.sin(a * 23)
    const out = ([x, , zed]: P3) => Math.hypot(x, zed - cz) - R
    // Green paint about the hatch, gone to raw wood where feet and casks have rubbed. The acid ate it black in runs.
    const ate = (o: P3) => (p.burst ? step(0.52, 0.7, lumps(o[0] * 0.9 + 4, (o[2] - cz) * 0.7)) * (1 - step(0.6, 3, out(o))) : 0)
    const wide = 0.25
    const n = Math.round((p.half * 2) / wide)
    for (let i = 0; i < n; i++) {
      const x = -p.half + ((i + 0.5) * p.half * 2) / n
      const lot = r(0, 90)
      const base = r(0.62, 1.02)
      const rubbed = r.fork(`rubbed-${i}`)(0.2, 1)
      const tone: Tone = (o) => { const damp = step(0.4, 0.7, lumps(o[0] * 0.5 + 9, o[2] * 0.5)); const bare = p.burst ? rubbed * step(0.44, 0.66, lumps(lot, o[2] * 0.9)) : 0; return mul(lerp3(lerp3([1, 1, 1], [1.12, 0.95, 0.86], bare), [0.32, 0.28, 0.24], ate(o)), base * (1 - 0.42 * damp) * (0.85 + 0.3 * lumps(o[0] * 3 + lot, o[2] * 2))) }
      const keep = (o: P3) => out(o) > (p.burst ? 0.02 + jag(Math.atan2(o[2] - cz, o[0])) : 0.02)
      // Two lengths to each run, their butts kept clear of the hatch.
      const joint = i % 2 ? p.deck[0] + 1.1 + r(0, 0.4) : p.deck[1] - 1.1 - r(0, 0.4)
      for (const [a, b] of [[p.deck[0], joint], [joint, p.deck[1]]]) {
        plank(y, "dockDeck", [x, 0, a + 0.004], [x, 0, b - 0.004], (p.half * 2) / n - 0.012, 0.07, tone, r, { seg: 0.16, keep, warp: p.burst && Math.abs(x) < 2.6 ? 0.016 : 0.004 })
        for (const e of [a + 0.07, b - 0.07]) for (const m of [-0.07, 0.07]) if (keep([x, 0, e])) nail(y.of("quayIron"), [x + m, 0.002, e], 0.012)
      }
    }
    // The hold: a floor of rough boards, ribs up its sides, and what is stowed there.
    const F = p.floor
    const [h0, h1, hw] = [p.deck[0] - 1.4, p.deck[1] + 1.4, p.half - 0.35]
    for (let x = -hw; x < hw; x += 0.36) timber(y.of("quayBoard"), [x + 0.18, F - 0.03, h0], [x + 0.18, F - 0.03, h1], 0.345, 0.06, UP, dye("#6b5a48", r(0.6, 1.05)), r)
    for (const side of [-1, 1]) {
      for (let k = 0; k < 6; k++) timber(y.of("quayTar"), [side * (hw + 0.05 - 0.02 * k), F + 0.18 + k * 0.36, h0], [side * (hw + 0.05 - 0.02 * k), F + 0.18 + k * 0.36, h1], 0.35, 0.05, [-side, 0, 0], grey(r(0.4, 0.75)), r, { ends: false })
      for (let q = h0 + 0.4; q < h1; q += 0.8) tube(y.of("quayOak"), curve([[side * (hw - 0.45), F, q], [side * (hw - 0.05), F + 0.5, q], [side * hw, F + 1.3, q], [side * (hw - 0.02), -0.05, q]], 7), [0.09, 0.11], grey(r(0.45, 0.7)), { sides: 4 })
    }
    for (const [q, d] of [[h0, 1], [h1, -1]] as const) for (let x = -hw; x < hw; x += 0.4) timber(y.of("quayTar"), [x + 0.2, F, q], [x + 0.2, -0.08, q], 0.38, 0.05, [0, 0, d], grey(r(0.35, 0.65)), r, { ends: false })
    // Nothing but dark under the joints.
    const under = R + 0.3
    for (const [x0, x1, q0, q1] of [[-p.half, p.half, p.deck[0], cz - under], [-p.half, p.half, cz + under, p.deck[1]], [-p.half, -under, cz - under, cz + under], [under, p.half, cz - under, cz + under]]) y.of("fairVoid").quad([x0, -0.076, q1], [x1, -0.076, q1], [x1, -0.076, q0], [x0, -0.076, q0], [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    // Beams under the deck, framed round the opening.
    for (const q of [p.deck[0] + 0.3, cz - R - 0.2, cz + R + 0.2, p.deck[1] - 0.3]) timber(y.of("quayOak"), [-p.half, -0.2, q], [p.half, -0.2, q], 0.22, 0.24, UP, grey(0.55), r, { back: true })
    for (const e of [-1, 1]) timber(y.of("quayOak"), [e * (R + 0.2), -0.2, cz - R - 0.2], [e * (R + 0.2), -0.2, cz + R + 0.2], 0.2, 0.24, UP, grey(0.55), r, { back: true })
    for (const [x, q] of [[-2.9, cz - 1.4], [-3.5, cz - 0.6], [-2.8, cz + 1.7], [2.9, cz + 0.9], [3.5, cz + 0.1], [3, cz - 1.7]] as P2[]) if (r() < 0.8) barrel(y, [x, F, q], 0.36, 0.95, r)
    crate(y, [-3.1, F, cz + 0.6], [0.9, 0.7, 0.8], 0.2, r)
    sack(y, [2.3, F, cz + 2.2], 0.3, r)

    // The iron collar, bolted down all round.
    const iron = y.of("quayIron")
    const collar = y.of("dockPatina")
    const turn = p.burst ? 420 : 96
    const top = p.burst ? 0.02 : 0.34
    if (!p.burst) {
      const high = 0.4
      const prof: P2[] = [[R - 0.04, -0.16], [R - 0.05, high - 0.02], [R - 0.02, high], [R + 0.05, high], [R + 0.09, high - 0.03], [R + 0.11, 0.05], [R + 0.17, 0.026], [R + 0.34, 0.022], [R + 0.35, 0]]
      const ring = (i: number, q: P2): P3 => [Math.cos((i / turn) * TAU) * q[0], q[1], cz + Math.sin((i / turn) * TAU) * q[0]]
      for (let i = 0; i < turn; i++) {
        const [u, w] = [(i / turn) * TAU * R, ((i + 1) / turn) * TAU * R]
        let v = 0
        for (let k = 0; k + 1 < prof.length; k++) {
          const [A, B, C, D] = [ring(i, prof[k]), ring(i + 1, prof[k]), ring(i + 1, prof[k + 1]), ring(i, prof[k + 1])]
          const e = k === 0 ? 0.42 : k === 3 || k === 6 ? 1.1 : 0.8
          const v1 = v + Math.hypot(prof[k + 1][0] - prof[k][0], prof[k + 1][1] - prof[k][1])
          collar.quad(A, B, C, D, [u, v], [w, v], [w, v1], [u, v1], patina(A, e), patina(B, e), patina(C, e), patina(D, e))
          v = v1
        }
      }
      for (let i = 0; i < 32; i++) for (const [q, k] of [[ring(i * 3 + 0.5, [R + 0.26, 0.022]), 1], [ring(i * 3 + 0.5, [R + 0.02, high]), 0.65]] as [P3, number][]) turned(iron, q, [[0.034 * k, 0], [0.032 * k, 0.014], [0.018 * k, 0.026], [0.001, 0.029]], rusty(q, 1.5), { sides: 8 })
      // Two leaves of grating that meet across the middle.
      const reach = R - 0.05
      const gap = 0.165
      for (const side of [-1, 1]) {
        const leaf = (x: number, q: number, h = 0): P3 => [side * x, top + h, cz + q]
        const bar = (a: P3, b: P3, q: number) => tube(iron, [a, lerp3(a, b, 0.5), b], q, (_f, _a, o) => rusty(o, 1.2), { sides: 6 })
        for (let q = -reach + gap / 2; q < reach; q += gap) bar(leaf(Math.sqrt(reach * reach - q * q), q), leaf(0.03, q), 0.021)
        for (let x = gap * 0.6; x < reach; x += gap) { const far = Math.sqrt(reach * reach - x * x); bar(leaf(x, -far, 0.03), leaf(x, far, 0.03), 0.019) }
        for (const q of [-0.6, 0.6]) { const o: P3 = [side * (R + 0.3), 0.034, cz + q]; strap(y, o, [-side, 0, 0], UP, 0.42, r); turned(iron, add(leaf(Math.sqrt(reach * reach - q * q), q), Z, -0.09), [[0.035, 0], [0.035, 0.18]], rusty(o, 1.3), { axis: Z, sides: 9 }) }
      }
      // Chained shut, with a lock.
      for (let k = 0; k < 15; k++) { const f = k / 14; const o: P3 = [lerp(-0.62, 0.62, f), high + 0.02 - 0.02 * Math.sin(f * Math.PI), cz + 0.12 * Math.sin(f * 5)]; tube(iron, Array.from({ length: 9 }, (_, i): P3 => { const a = (i / 8) * TAU; const [u, v] = [Math.cos(a) * 0.062, Math.sin(a) * 0.036]; return k % 2 ? [o[0] + u, o[1] + v, o[2]] : [o[0] + u, o[1] + 0.012, o[2] + v] }), 0.012, grey(1.2), { sides: 5, caps: false }) }
      timber(iron, [0, high + 0.0, cz + 0.02], [0, high + 0.055, cz + 0.02], 0.17, 0.14, Z, grey(1.5), r, { back: true })
      tube(iron, curve([[-0.05, high + 0.05, cz + 0.02], [-0.05, high + 0.13, cz + 0.02], [0.05, high + 0.13, cz + 0.02], [0.05, high + 0.05, cz + 0.02]], 10), 0.014, grey(1.4), { sides: 6 })
    } else {
      // Burst, it is a flat plate: whole and riveted most of the way round, torn in four places where the edge has curled
      // back over the deck in strips.
      const near = (a: number, c: number) => Math.abs(((a - c + Math.PI * 5) % TAU) - Math.PI)
      const tears: P3[] = [[2.45, 0.62, 1], [3.8, 0.34, 0.8], [5.35, 0.3, 0.65], [0.55, 0.45, 0.9]]
      const torn = (a: number) => Math.max(0, ...tears.map(([c, w, k]) => k * Math.min(1, 1.6 * (1 - near(a, c) / w))))
      const n = 9
      const steel = (o: P3, k: number): P3 => { const [t, u] = [lumps(o[0] * 4 + 2, o[2] * 4 + o[1] * 5), lumps(o[0] * 13, o[2] * 13 + o[1] * 9 + 3)]; return mul(lerp3(lerp3([0.72, 0.78, 0.76], [0.6, 0.31, 0.15], step(0.5, 0.68, t)), [0.13, 0.12, 0.11], step(0.56, 0.7, u) * 0.8), k * (0.62 + 0.75 * u)) }
      // Along the plate from its outer edge to its inner one: it lies flat, then turns up and over where it is torn, more in one
      // place than the next, to an edge that was dragged apart.
      const rents = Array.from({ length: turn + 1 }, (_, i) => { const a = ((i % turn) / turn) * TAU; return torn(a) * (0.35 + 0.95 * lumps(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + 4)) })
      const lines = rents.map((rent, i) => {
        const a0 = ((i % turn) / turn) * TAU
        const long = 0.215 + 0.34 * rent * (0.35 + 1.1 * lumps(Math.cos(a0) * 13 + 3, Math.sin(a0) * 13)) + step(0.05, 0.3, rent) * (0.13 * (lumps(Math.cos(a0) * 44, Math.sin(a0) * 44) - 0.5) + 0.04 * (lumps(Math.cos(a0) * 120, Math.sin(a0) * 120) - 0.5))
        const out: P2[] = [[R + 0.2, 0.046]]
        for (let k = 1; k <= n; k++) { const f = k / n; const a = rent * 2.5 * Math.max(0, (f - 0.35) / 0.65) ** 1.2; const [q, h] = out[k - 1]; out.push([q - (Math.cos(a) * long) / n, h + (Math.sin(a) * long) / n]) }
        return out
      })
      for (let i = 0; i < turn; i++) {
        const rent = Math.max(rents[i], rents[i + 1])
        const long = 0.215 + 0.34 * rent
        const at = (e: number, k: number, under = 0): P3 => { const a = ((i + e) / turn) * TAU; const [q, h] = lines[i + e][k]; return [Math.cos(a) * q, h - under - (k === 0 ? 0.012 : 0) + (rent < 0.05 && k === n ? 0.012 : 0), cz + Math.sin(a) * q] }
        for (let k = 0; k < n; k++) {
          const [A, B, C, D] = [at(0, k + 1), at(1, k + 1), at(1, k), at(0, k)]
          const [u, w, v, v1] = [(i / turn) * TAU * R, ((i + 1) / turn) * TAU * R, (k * long) / n, ((k + 1) * long) / n]
          const e = k === n - 1 ? 1.7 : k === 0 ? 1.25 : 1
          collar.quad(A, B, C, D, [u, v1], [w, v1], [w, v], [u, v], steel(A, e), steel(B, e), steel(C, 1), steel(D, 1))
          const [a, b, c, d] = [at(0, k + 1, 0.013), at(1, k + 1, 0.013), at(1, k, 0.013), at(0, k, 0.013)]
          if (rent > 0.05 || k === n - 1) collar.quad(b, a, d, c, [w, v1], [u, v1], [u, v], [w, v], steel(b, 0.6), steel(a, 0.6), steel(d, 0.5), steel(c, 0.5))
        }
        const [p0, p1, q0, q1] = [at(0, 0), at(1, 0), at(0, 0, 0.04), at(1, 0, 0.04)]
        collar.quad(p0, p1, q1, q0, [0, 0], [0.1, 0], [0.1, 0.03], [0, 0.03], steel(p0, 0.8), steel(p1, 0.8), steel(q1, 0.4), steel(q0, 0.4))
        const [e0, e1, f0, f1] = [at(0, n), at(1, n), at(0, n, 0.013), at(1, n, 0.013)]
        collar.quad(f0, f1, e1, e0, [0, 0], [0.1, 0], [0.1, 0.03], [0, 0.03], steel(f0, 1.6), steel(f1, 1.6), steel(e1, 2), steel(e0, 2))
      }
      // Rivets seated in it, two rows where it is whole.
      for (let i = 0; i < 36; i++) for (const [q, k, off] of [[R + 0.14, 1.35, 0], [R + 0.03, 0.8, 0.5]]) {
        const a = ((i + off) / 36) * TAU
        if (off && torn(a) > 0) continue
        const o: P3 = [Math.cos(a) * q, 0.043, cz + Math.sin(a) * q]
        turned(collar, o, [[0.027, 0], [0.026, 0.009], [0.019, 0.018], [0.009, 0.023], [0.001, 0.024]].map(([x, h]): P2 => [x * k, h * k]), (f) => steel(o, 1 + 0.9 * f), { sides: 12 })
      }
      // The grating, forced down through the middle: bars bent like ribs, thinned by rust and drawn out where they gave.
      const reach = R - 0.03
      const skin = (o: P3, k = 1) => mul(lerp3([0.5, 0.54, 0.52], [0.78, 0.4, 0.2], step(0.46, 0.62, lumps(o[0] * 7, o[2] * 7 + o[1] * 9))), k * 0.62)
      const thin = (seed: number, q: number) => (f: number) => q * (0.72 + 0.5 * lumps(seed * 9.1, f * 7))
      for (const side of [-1, 1]) {
        const fall = (x: number, q: number) => { const d = (reach - x) / reach; return top - 0.02 - 0.08 * d - 0.62 * d ** 1.7 * (1 + 0.14 * Math.sin(q * 3 + side)) }
        const gone = (q: number) => 0.4 + 0.13 * Math.sin(q * 4.1 + side * 2) + 0.09 * Math.sin(q * 11 + side)
        const bars = 21
        for (let i = 0; i < bars; i++) {
          const q = lerp(-reach, reach, (i + 0.5) / bars)
          const far = Math.sqrt(reach * reach - q * q)
          const end = gone(q)
          if (far < end + 0.08) continue
          const pts = Array.from({ length: 9 }, (_, k): P3 => { const x = lerp(far, end, k / 8); return [side * x, fall(x, q), cz + q + 0.012 * Math.sin(k * 1.7 + i)] })
          const last = pts[8]
          pts.push(add(last, [-side * r(0.0, 0.07), -r(0.05, 0.2), r(-0.08, 0.08)]))
          tube(collar, pts, (f) => thin(i + side * 20, 0.0155)(f) * (f > 0.9 ? 0.6 : 1), (_f, _a, o) => skin(o, o[1] > -0.2 ? 1.35 : 0.9), { sides: 7 })
        }
        for (const [k, x] of [0.97, 0.79, 0.62, 0.5].map((f) => f * reach).entries()) {
          const wide = Math.sqrt(Math.max(0, reach * reach - x * x)) * 0.98
          const run = Array.from({ length: 15 }, (_, i): P3 => { const q = lerp(-wide, wide, i / 14); return [side * x, fall(x, q) + 0.022, cz + q] }).filter((o) => gone(o[2] - cz) < x + 0.03)
          if (run.length > 2) tube(collar, run, thin(k + side * 40, 0.0135), (_f, _a, o) => skin(o, 1.1), { sides: 6 })
        }
      }
      // Bands of iron across the boards, bolted at both ends. One has sprung.
      const band = (x: number, zed: number, long: number, yaw: number, sprung = 0) => {
        const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
        const parts = 10
        const at = (f: number, e: number, h: number): P3 => { const u = (f - 0.5) * long; const g = Math.max(0, (f - 0.62) / 0.38); return [x + u * c - e * s, 0.03 + h + sprung * g * g, cz + zed + u * s + e * c] }
        for (let k = 0; k < parts; k++) {
          const [f, g] = [k / parts, (k + 1) / parts]
          const w = 0.078
          const [A, B, C, D] = [at(f, w, 0), at(g, w, 0), at(g, -w, 0), at(f, -w, 0)]
          collar.quad(A, B, C, D, [f * long, 0.12], [g * long, 0.12], [g * long, 0], [f * long, 0], steel(A, 1.25), steel(B, 1.25), steel(C, 1.25), steel(D, 1.25))
          for (const e of [-1, 1]) { const q = [at(f, e * w, -0.03), at(g, e * w, -0.03), at(g, e * w, 0), at(f, e * w, 0)]; const o = e > 0 ? q : [q[1], q[0], q[3], q[2]]; collar.quad(o[0], o[1], o[2], o[3], [0, 0], [0.1, 0], [0.1, 0.02], [0, 0.02], steel(o[0], 0.6), steel(o[1], 0.6), steel(o[2], 1.5), steel(o[3], 1.5)) }
        }
        for (const f of [0.07, 0.3, 0.5, 0.7, 0.93]) { const o = at(f, 0, -0.002); turned(collar, o, [[0.032, 0], [0.029, 0.013], [0.016, 0.023], [0.001, 0.026]], steel(o, 1.9), { sides: 12 }) }
      }
      band(-0.35, R + 0.62, 1.25, 0.03)
      band(-0.5, R + 1.22, 1.1, -0.04)
      band(-0.3, -R - 0.66, 1.2, -0.02, 0.1)
      band(-0.55, -R - 1.3, 1.05, 0.05)
      band(1.15, R + 0.75, 0.95, 0.4)
      // Broken ends of boards flung over the deck, the long ones few, each snapped off ragged.
      for (let i = 0; i < 46; i++) {
        const [a, d] = [r(0, TAU), R + 0.34 + r(0, 1) ** 2 * 1.9]
        const o: P3 = [Math.cos(a) * d, 0.014 + r(0, 0.015), cz + Math.sin(a) * d]
        if (o[2] < p.deck[0] + 0.2 || o[2] > p.deck[1] - 0.2) continue
        const [t, L] = [r(0, TAU), 0.035 + r(0, 1) ** 3 * 0.17]
        const raw = i % 3 > 0
        const hue = mul(raw ? [1.5, 1.5, 1.35] : [0.95, 1, 0.95], r(0.3, 0.8))
        const [tail, tip] = [add(o, [-Math.cos(t) * L, 0, -Math.sin(t) * L]), add(o, [Math.cos(t) * L, r(0, 0.12) * L, Math.sin(t) * L])]
        const [w, thick] = [r(0.03, 0.1), r(0.012, 0.03)]
        plank(y, raw ? "wyrmPlanks" : "dockDeck", add(tail, UP, thick * 0.6), add(tip, UP, thick * 0.6), w, thick, () => hue, r, { seg: 0.3, warp: 0 })
        // Two or three slivers of it stand out past the break, no two alike.
        const [c0, c1] = [r(0.2, 0.5), r(0.6, 0.95)]
        for (const [f0, f1, long] of [[0, c0, r(0.1, 0.7)], [c0, c1, r(0.5, 1.7)], [c1, 1, r(0, 0.5)]]) { const [e0, e1] = [(f0 - 0.5) * w, (f1 - 0.5) * w]; const far = long * w; const p0 = add(tip, UP, thick * 0.6); y.of("wyrmPlanks").tri(add(p0, [-Math.sin(t) * e1, 0, Math.cos(t) * e1]), add(p0, [Math.cos(t) * far - Math.sin(t) * (e0 + e1) * 0.5, -thick * 0.7, Math.sin(t) * far + Math.cos(t) * (e0 + e1) * 0.5]), add(p0, [-Math.sin(t) * e0, 0, Math.cos(t) * e0]), [0, 0], [0.02, 0.06], [0.04, 0], mul(hue, 1.2)) }
      }
      // Flakes of paint, scale and rust, heaped where the plate tore and thinning over the deck.
      const flake = y.of("dockFlake")
      for (let i = 0; i < 4200; i++) {
        const heap = i % 13 > 0
        const [c, w] = tears[i % 7 === 0 ? 1 : i % 5 === 0 ? 3 : 0]
        const [a, d] = heap ? [c + (r(-1, 1) + r(-1, 1)) * w * 0.6, R + 0.06 + r(0, 1) ** 2.4 * 0.72] : [r(0, TAU), R + 0.25 + r(0, 1) ** 1.6 * 2]
        const q = heap ? 0.003 + 0.034 * r(0, 1) ** 4 : r(0.002, 0.006)
        const h = heap ? 0.03 + 0.07 * (1 - step(R + 0.1, R + 0.5, d)) * r(0.2, 1) : 0
        const o: P3 = [Math.cos(a) * d, 0.026 + h, cz + Math.sin(a) * d]
        if (d > R + 0.22) o[1] -= heap ? 0.05 * step(R + 0.22, R + 0.5, d) : 0.022
        if (o[2] < p.deck[0] + 0.1 || o[2] > p.deck[1] - 0.1) continue
        const [t, tip, roll] = [r(0, TAU), r(-0.5, 0.5), r(-0.5, 0.5)]
        const slim = 0.3 + 0.7 * lumps(i * 0.37, 2)
        const rim = Array.from({ length: 5 }, (_, j): P3 => { const b = t - (j / 5) * TAU; const g = q * r(0.6, 1.25); const [u, v] = [Math.cos(b) * g, Math.sin(b) * g * slim]; return add(o, [u, Math.max(-0.004, u * tip + v * roll), v]) })
        const top1 = add(o, UP, q * r(0.02, 0.14))
        const hue = mul(r.pick<P3>([[0.34, 0.17, 0.1], [0.3, 0.2, 0.15], [0.46, 0.56, 0.53], [0.2, 0.15, 0.12], [0.26, 0.15, 0.09], [0.22, 0.13, 0.09], [0.22, 0.2, 0.18], [0.16, 0.12, 0.1]]), r(0.35, 0.9))
        for (let j = 0; j < 5; j++) flake.tri(rim[j], rim[(j + 1) % 5], top1, [0, 0], [0.03, 0], [0.015, 0.03], hue)
      }
      // Two boards broken short at the edge of the hole.
      for (const [a, high1] of [[2.7, 0.12], [5.5, 0.16]]) { const [u, w] = [Math.cos(a), Math.sin(a)]; plank(y, "dockDeck", [u * (R + 0.62), 0.03, cz + w * (R + 0.62)], [u * (R + 0.04), high1, cz + w * (R + 0.04)], 0.19, 0.035, (o) => mul([0.95, 0.88, 0.78], 0.35 + 0.4 * step(R, R + 0.6, Math.hypot(o[0], o[2] - cz))), r, { seg: 0.12 }) }
      // Bilge lying black in the bottom of the hold.
      y.of("dockBilge").quad([-hw, F + 0.025, h1], [hw, F + 0.025, h1], [hw, F + 0.025, h0], [-hw, F + 0.025, h0], [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    }
    y.pour()
  }
)

// Ropes, casks and gear along a ship's rail, clear of where anyone stands: x, z, kind and size in the ship's measures.
export const dockGear = defineBuilder(z.object({ things: z.array(z.tuple([num(-60, 60), num(-60, 60), z.enum(["cask", "coil", "hank", "net", "chain", "line"]), num(0.2, 3)])).max(60) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  for (const [x, zed, kind, k] of p.things) {
    const o: P3 = [x, 0, zed]
    if (kind === "cask") barrel(y, o, 0.36 * k, 0.92 * k, r)
    if (kind === "coil") { coilOf(y, o, 0.42 * k, 0.036); coilOf(y, add(o, [0.03, 0.09, 0.02]), 0.36 * k, 0.036) }
    if (kind === "net") for (let i = 0; i < 3; i++) turned(y.of("quayNet"), add(o, [r(-0.2, 0.2), i * 0.1, r(-0.2, 0.2)]), [[0.52 * k, 0], [0.48 * k, 0.13], [0.3 * k, 0.25], [0.02, 0.3]], grey(r(0.45, 0.7)), { sides: 15, lobes: 6, depth: 0.25 })
    // A line let fall: it wanders off over the boards and doubles back, its end unlaid.
    if (kind === "line") {
      let [c, way]: [P3, number] = [add(o, [0, 0.022, 0]), x * 3 + zed]
      const pts: P3[] = [c]
      for (let i = 0; i < 46; i++) { way += 0.34 * Math.sin(i * 0.23 + zed * 2) + 0.12 * Math.sin(i * 0.71 + x); c = add(c, [Math.cos(way) * 0.075 * k, 0.012 * Math.sin(i * 0.9), Math.sin(way) * 0.075 * k]); pts.push([c[0], Math.max(0.02, c[1]), c[2]]) }
      tube(y.of("quayRope"), pts, 0.021, (f) => grey(0.62 + 0.3 * Math.abs(Math.sin(f * 190))), { sides: 7 })
      for (let j = 0; j < 7; j++) tube(y.of("quayRope"), [c, add(c, [Math.cos(way + (j - 3) * 0.3) * 0.06, 0.004, Math.sin(way + (j - 3) * 0.3) * 0.06]), add(c, [Math.cos(way + (j - 3) * 0.42) * 0.13, -0.004, Math.sin(way + (j - 3) * 0.42) * 0.13])], 0.0055, grey(0.8), { sides: 4 })
    }
    // Line hung in loops over a pin, down the inside of the rail.
    if (kind === "hank") for (let i = 0; i < 5; i++) { const [w, d] = [0.13 * k * r(0.7, 1.1), 0.62 * k * r(0.8, 1.15)]; tube(y.of("quayRope"), Array.from({ length: 15 }, (_, j): P3 => { const a = (j / 14) * TAU; return add(o, [(i - 2) * 0.012, 0.98 - d / 2 + (Math.cos(a) * d) / 2, Math.sin(a) * w + (i - 2) * 0.025]) }), 0.022, grey(r(0.55, 0.9)), { sides: 5, caps: false }) }
    if (kind === "chain") {
      // Each link lies through the last, every other one on its edge, along a line that wanders.
      const n = Math.round(26 * k)
      let [c, way]: [P3, number] = [add(o, [0, 0.022, -n * 0.045]), 0]
      for (let i = 0; i < n; i++) {
        way = 0.9 * Math.sin(i * 0.31 + zed)
        const [d, e]: P3[] = [[Math.sin(way), 0, Math.cos(way)], [Math.cos(way), 0, -Math.sin(way)]]
        tube(y.of("quayIron"), Array.from({ length: 11 }, (_, j): P3 => { const a = (j / 10) * TAU; return add(add(c, d, Math.cos(a) * 0.068), i % 2 ? e : UP, Math.sin(a) * (i % 2 ? 0.036 : 0.026)) }), 0.0125, rusty(c, 1.5), { sides: 6, caps: false })
        c = add(c, d, 0.096)
      }
    }
  }
  y.pour()
})
// Two steep stairs up to the after deck, one each side, and the wheel between the masts.
export const dockShipFittings = defineBuilder(z.object({ stairs: z.tuple([num(0, 8), num(-30, 30), num(-30, 30), num(0.5, 9)]), wheel: num(-30, 30) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const [x, z0, z1, top] = p.stairs
  for (const e of [-1, 1]) {
    const n = Math.round(top / 0.28)
    for (const s of [-1, 1]) timber(y.of("quayOak"), [e * x + s * 0.36, 0, z0], [e * x + s * 0.36, top, z1], 0.06, 0.24, X, grey(0.95), r, { back: true })
    for (let i = 1; i < n; i++) timber(y.of("quayPlank"), [e * x - 0.34, (top * i) / n, lerp(z0, z1, i / n)], [e * x + 0.34, (top * i) / n, lerp(z0, z1, i / n)], 0.22, 0.04, UP, grey(r(0.85, 1.1)), r, { back: true })
    for (const s of [-1, 1]) { pole(y.of("quayGilt"), [e * x + s * 0.38, 0.95, z0 + 0.1], [e * x + s * 0.38, top + 0.9, z1 + 0.05], 0.03, 0.03, grey(0.95), r, { sides: 6, knots: false, crook: 0 }); pole(y.of("quayOak"), [e * x + s * 0.38, 0, z0 + 0.1], [e * x + s * 0.38, 1, z0 + 0.1], 0.045, 0.035, grey(0.95), r, { sides: 6, knots: false, crook: 0 }) }
  }
  const o: P3 = [0, 0, p.wheel]
  for (const e of [-1, 1]) timber(y.of("quayOak"), add(o, [0, 0, e * 0.22]), add(o, [0, 0.96, e * 0.22]), 0.34, 0.1, Z, grey(0.9), r, { back: true })
  const hub = add(o, [0, 0.98, 0.34])
  for (let i = 0; i < 24; i++) { const at = (k: number): P3 => add(hub, [Math.cos((k / 24) * TAU) * 0.42, Math.sin((k / 24) * TAU) * 0.42, 0]); timber(y.of("quayHull"), at(i), at(i + 1), 0.08, 0.06, Z, grey(1), r, { back: true, ends: false }) }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; pole(y.of("quayOak"), hub, add(hub, [Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0]), 0.022, 0.026, grey(1.05), r, { sides: 6, knots: false, crook: 0 }) }
  turned(y.of("quayGilt"), add(hub, Z, -0.12), [[0.05, 0], [0.09, 0.04], [0.09, 0.16], [0.03, 0.2]], grey(1), { axis: Z, sides: 12 })
  y.pour()
})
// The iron cage. `melted` draws its bars out like wax from the top of one side.
export const dockCage = defineBuilder(z.object({ as: held, width: size(6).default(2.3), depth: size(6).default(2.3), height: size(5).default(1.9), melted: num(0, 1).default(0) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("quayIron")
  const [w, d, h] = [p.width / 2, p.depth / 2, p.height]
  const burnt = (o: P3, k = 1) => rusty(add(o, [3, 0, 1]), k)
  timber(y.of("quayBoard"), [-w, 0.07, 0], [w, 0.07, 0], p.depth, 0.1, UP, dye("#5b4a3a", 0.8), r, { back: true })
  for (let i = 0; i < 40; i++) { const [a, q, t, L] = [r(-w, w) * 0.9, r(-d, d) * 0.9, r(0, TAU), r(0.08, 0.2)]; timber(y.of("fairStraw"), [a, 0.135 + r(0, 0.03), q], [a + Math.cos(t) * L, 0.14 + r(0, 0.03), q + Math.sin(t) * L], 0.012, 0.004, UP, dye("#c0a05c", r(0.5, 1)), r, { ends: false }) }
  // How far the metal ran here, most at one corner.
  const ran = (x: number, zed: number) => p.melted * Math.max(0, 1 - Math.hypot(x - w * 0.5, zed - d) / (w * 2.2))
  for (const v of [0.13, h * 0.5, h]) for (const [a, b] of [[[-w, -d], [w, -d]], [[w, -d], [w, d]], [[w, d], [-w, d]], [[-w, d], [-w, -d]]] as [P2, P2][]) {
    const pts = Array.from({ length: 13 }, (_, i): P3 => { const f = i / 12; const [x, q] = [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]; const m = ran(x, q); return [x + m * 0.15 * Math.sin(f * 9), v - (v > 0.2 ? m * v * 0.55 : 0), q + m * 0.2 * Math.sin(f * 7)] })
    tube(s, pts, 0.038, (_f, _a, o) => burnt(o, 1.25), { sides: 6 })
  }
  const n = 11
  for (const [a, b] of [[[-w, -d], [w, -d]], [[w, -d], [w, d]], [[w, d], [-w, d]], [[-w, d], [-w, -d]]] as [P2, P2][]) for (let i = 0; i < n; i++) {
    const f = i / n
    const [x, q] = [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]
    const m = ran(x, q)
    const gone = m > 0.26
    const top = gone ? h * r(0.18, 0.55) : h - m * h * 0.55
    tube(s, curve([[x, 0.1, q], [x + m * r(-0.2, 0.2), top * 0.5, q + m * r(0, 0.3)], [x + m * r(-0.3, 0.3), top, q + m * r(0, 0.4)]], 6), (t) => 0.026 * (gone ? 1 - 0.7 * t : 1), (_f, _a, o) => burnt(o, 1.2), { sides: 6 })
    if (gone) turned(s, [x, 0.1, q], [[0.09, 0], [0.07, 0.03], [0.03, 0.07]], burnt([x, 0, q], 1.4), { sides: 7 })
  }
  for (let i = 0; i < n; i++) for (const cross1 of [0, 1]) {
    const e = lerp(-w, w, (i + 0.5) / n)
    const pts = Array.from({ length: 9 }, (_, k): P3 => { const q = lerp(-d, d, k / 8); const [x, zed] = cross1 ? [q, e] : [e, q]; const m = ran(x, zed); return [x, h - m * h * 0.8 + cross1 * 0.03, zed] })
    const cut = p.melted ? pts.filter((o) => ran(o[0], o[2]) < 0.3) : pts
    if (cut.length > 1 && (!cross1 || i % 2 === 0)) tube(s, cut, 0.024, (_f, _a, o) => burnt(o, 1.25), { sides: 5 })
  }
  y.pour()
})

// ── Warehouse 14 ─────────────────────────────────────────────────────────────
// A shed of tarred boards on an oak frame, its front toward +x: double doors standing open, a small light, a flat roof of
// boards and pitch with a hoist beam over the door. Hollow, and finished inside. Local to the middle of its floor.
export const dockShed = defineBuilder(z.object({ w: size(30).default(9.74), d: size(30).default(10.24), h: size(12).default(4.2), door: num(1, 6).default(3), tall: num(1, 5).default(3), light: num(-10, 10).default(3.4), lamp: num(-10, 10).default(-1.9), lit: z.boolean().default(true) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const web = new Yard(seen(ctx))
  const r = ctx.rand
  const { h } = p
  const [W, D] = [p.w / 2, p.d / 2]
  const oak = y.of("quayOak")
  const skin = y.of("quayBoard")
  // One wall: boards outside and in, a stone foot, posts and rails, with holes as u0, u1, v0, v1.
  const wall = (o: P3, right: P3, out: P3, L: number, holes: [number, number, number, number][], front: boolean) => {
    const at = (u: number, v: number, q = 0) => add(add(add(o, right, u), UP, v), out, q)
    const n = Math.round(L / 0.27)
    const w = L / n
    for (let i = 0; i < n; i++) {
      const u = -L / 2 + (i + 0.5) * w
      const hole = holes.find((q) => u > q[0] && u < q[1])
      const runs = hole ? [[0.02, hole[2]], [hole[3], h]] : [[0.02, h]]
      const hue = mul(lerp3(dye("#8d7a66"), dye("#6c5c4e"), r(0, 1)), r(0.75, 1.2))
      for (const [a, b] of runs) if (b - a > 0.1) {
        // Two lengths up the wall where it is tall enough, their joint hidden by a rail.
        timber(skin, at(u, a, 0.1 + r(0, 0.012)), at(u, b, 0.1 + r(0, 0.012)), w - r(0.004, 0.022), 0.035, out, hue, r)
        timber(skin, at(u, a, -0.1), at(u, b, -0.1), w - 0.004, 0.03, mul(out, -1), dye("#8a7358", r(0.6, 1)), r)
      }
      // A strip over the joint, as on any shed that must keep the rain out.
      if (front || i % 2 === 0) if (!holes.some((q) => u + w / 2 > q[0] - 0.05 && u + w / 2 < q[1] + 0.05)) timber(skin, at(u + w / 2, 0.02, 0.128), at(u + w / 2, h, 0.128), 0.05, 0.02, out, mul(hue, 0.85), r)
    }
    for (const v of [0.12, h * 0.52, h - 0.12]) {
      const cuts = holes.filter((q) => v > q[2] - 0.1 && v < q[3] + 0.1)
      let from = -L / 2
      for (const q of [...cuts, [L / 2, L / 2, 0, 0]]) { if (q[0] - from > 0.2) for (const e of [1, -1]) timber(oak, at(from, v, e * 0.16), at(q[0], v, e * 0.16), 0.2, 0.09, mul(out, e), grey(r(0.6, 0.85)), r, { hewn: true }); from = q[1] }
    }
    const posts = Math.round(L / 2.1)
    for (let i = 0; i <= posts; i++) { const u = lerp(-L / 2 + 0.1, L / 2 - 0.1, i / posts); if (holes.some((q) => u > q[0] - 0.12 && u < q[1] + 0.12 && q[2] < 1)) continue; const v1 = holes.find((q) => u > q[0] && u < q[1])?.[2] ?? h; for (const e of [1, -1]) timber(oak, at(u, 0, e * 0.19), at(u, v1, e * 0.19), 0.2, 0.12, mul(out, e), grey(r(0.6, 0.9)), r, { hewn: true }) }
    for (const q of holes) {
      for (const u of [q[0], q[1]]) timber(oak, at(u, q[2], 0), at(u, q[3] + 0.12, 0), 0.2, 0.42, out, grey(0.8), r, { back: true, hewn: true })
      timber(oak, at(q[0] - 0.3, q[3] + 0.1, 0), at(q[1] + 0.3, q[3] + 0.1, 0), 0.26, 0.46, out, grey(0.85), r, { back: true, hewn: true })
      if (q[2] > 0.5) { timber(oak, at(q[0] - 0.12, q[2] - 0.05, 0.02), at(q[1] + 0.12, q[2] - 0.05, 0.02), 0.1, 0.48, out, grey(0.9), r, { back: true }); for (let u = q[0] + 0.15; u < q[1]; u += 0.16) turned(y.of("quayIron"), at(u, q[2], 0.05), [[0.014, 0], [0.014, q[3] - q[2]]], grey(1), { sides: 6 }) }
    }
  }
  const dz = p.door / 2
  // Seen from outside the front runs from -u at +z.
  const front: [number, number, number, number][] = [[-p.light - 0.45, -p.light + 0.45, 2.3, 3], [-dz, dz, 0, p.tall]]
  wall([W, 0, 0], [0, 0, -1], X, p.d, front, true)
  wall([-W, 0, 0], Z, [-1, 0, 0], p.d, [], false)
  wall([0, 0, D], X, Z, p.w, [], false)
  wall([0, 0, -D], [-1, 0, 0], [0, 0, -1], p.w, [], true)
  // The doors, folded back against the front on their hinges.
  for (const e of [-1, 1]) {
    const [a, b] = [e * dz, e * (dz + 1.5)]
    const n = 6
    for (let i = 0; i < n; i++) { const q = lerp(a, b, (i + 0.5) / n); timber(skin, [W + 0.27, 0.06, q], [W + 0.27, p.tall - 0.02, q], 1.5 / n - 0.01, 0.05, X, dye("#5f6f66", r(0.65, 1.1)), r) }
    for (const v of [0.4, 1.5, 2.6]) { timber(oak, [W + 0.31, v, a], [W + 0.31, v, b], 0.16, 0.05, X, grey(0.8), r); strap(y, [W + 0.336, v, a], [0, 0, e], X, 1.2, r, grey(1.2)) }
    timber(oak, [W + 0.31, 0.48, a], [W + 0.31, 1.42, b], 0.14, 0.045, X, grey(0.75), r)
    timber(oak, [W + 0.31, 1.58, a], [W + 0.31, 2.52, b], 0.14, 0.045, X, grey(0.75), r)
    tube(y.of("quayIron"), Array.from({ length: 15 }, (_, i): P3 => [W + 0.37, 1.18 + Math.cos((i / 14) * TAU) * 0.09, lerp(a, b, 0.86) + Math.sin((i / 14) * TAU) * 0.09]), 0.014, grey(1.2), { sides: 5, caps: false })
  }
  // Its number, burnt into a board over the door.
  const sign = p.tall + 0.62
  timber(y.of("quayPlank"), [W + 0.24, sign, 1.05], [W + 0.24, sign, -1.05], 0.62, 0.06, X, grey(0.95), r, { back: true })
  const mark = (a: P2, b: P2) => timber(y.of("fairVoid"), [W + 0.275, sign + a[1], -a[0]], [W + 0.275, sign + b[1], -b[0]], 0.055, 0.008, X, WHITE, r)
  for (const [a, b] of [[[-0.62, 0.19], [-0.32, -0.19]], [[-0.32, 0.19], [-0.62, -0.19]], [[-0.12, 0.19], [-0.12, -0.19]], [[0.1, 0.19], [0.27, -0.19]], [[0.44, 0.19], [0.27, -0.19]]] as [P2, P2][]) mark(a, b)
  // The roof: boards on beams, tarred seams, a low kerb, and a hoist over the doors.
  for (const x of [-0.72, -0.24, 0.24, 0.72]) timber(oak, [x * W * 0.82, h - 0.1, -D], [x * W * 0.82, h - 0.1, D], 0.18, 0.24, UP, grey(0.7), r, { back: true, hewn: true })
  const rows = Math.round((p.d + 0.56) / 0.3)
  for (let i = 0; i < rows; i++) { const q = -D - 0.28 + ((i + 0.5) * (p.d + 0.56)) / rows; timber(skin, [-W - 0.28, h + 0.075, q], [W + 0.28, h + 0.075, q], (p.d + 0.56) / rows - 0.008, 0.06, UP, dye("#7d7063", r(0.7, 1.15)), r, { back: true }) }
  for (const [a, b, d] of [[[W + 0.3, D + 0.3], [W + 0.3, -D - 0.3], X], [[-W - 0.3, -D - 0.3], [-W - 0.3, D + 0.3], [-1, 0, 0]], [[-W - 0.3, D + 0.3], [W + 0.3, D + 0.3], Z], [[W + 0.3, -D - 0.3], [-W - 0.3, -D - 0.3], [0, 0, -1]]] as [P2, P2, P3][]) timber(oak, [a[0], h + 0.05, a[1]], [b[0], h + 0.05, b[1]], 0.24, 0.08, d, grey(0.8), r, { back: true, hewn: true })
  for (let i = 0; i < 9; i++) timber(oak, [W - 0.2, h - 0.03, lerp(-D + 0.4, D - 0.4, i / 8)], [W + 0.62, h - 0.03, lerp(-D + 0.4, D - 0.4, i / 8)], 0.11, 0.13, UP, grey(r(0.6, 0.85)), r, { back: true })
  timber(oak, [W - 1.4, h + 0.22, 0], [W + 1.35, h + 0.22, 0], 0.2, 0.24, UP, grey(0.9), r, { back: true, hewn: true })
  turned(y.of("quayIron"), [W + 1.18, h - 0.08, -0.05], [[0.02, 0], [0.13, 0.01], [0.1, 0.05], [0.13, 0.09], [0.02, 0.1]], grey(1), { axis: Z, sides: 14 })
  cord(web.of("quayRope"), [W + 1.3, h - 0.06, 0], [W + 1.3, 3.35, 0], 0.02)
  tube(y.of("quayIron"), curve([[W + 1.3, 3.36, 0], [W + 1.3, 3.22, 0], [W + 1.36, 3.13, 0], [W + 1.43, 3.2, 0]], 8), 0.018, grey(1.1), { sides: 6 })
  // Floor boards inside, swept down the middle.
  const cols = Math.round(p.d / 0.28)
  for (let i = 0; i < cols; i++) { const q = -D + ((i + 0.5) * p.d) / cols; const joint = r(-2.5, 2.5); for (const [a, b] of [[-W, joint], [joint, W]]) timber(y.of("quayPlank"), [a, -0.007, q], [b - 0.01, -0.007, q], p.d / cols - 0.008, 0.05, UP, mul([0.92, 0.8, 0.66], r(0.62, 1.05)), r) }
  sternLight(y, [W + 0.52, 2.25, p.lamp], 0.5, p.lit ? 1 : 0, r)
  timber(y.of("quayIron"), [W + 0.15, 2.72, p.lamp], [W + 0.56, 2.72, p.lamp], 0.03, 0.03, UP, grey(1), r, { back: true })
  y.pour()
  web.pour()
})
// A strongbox: boards bound in iron, with a chain round it or a lock on its lid.
export const dockChest = defineBuilder(z.object({ as: held, width: size(4), height: size(4), depth: size(4), chain: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const { width: w, height: h, depth: d } = p
  const big = h > 0.6
  if (big) crate(y, [0, 0, 0], [w, h, d], 0, r)
  else for (const [v, t] of [[h * 0.32, h * 0.62], [h * 0.83, h * 0.3]]) timber(y.of("quayHull"), [-w / 2, v, 0], [w / 2, v, 0], d, t, UP, grey(0.75), r, { back: true, hewn: true })
  const s = y.of("quayIron")
  const bw = big ? 0.09 : 0.035
  const e0 = big ? 0.045 : 0.008
  const around = (at: (a: number, b: number) => P3, a: number, b: number, f1: P3, f2: P3) => { timber(s, at(-1, 0), at(-1, 1), bw, 0.012, mul(f1, -1), grey(1.2), r); timber(s, at(1, 0), at(1, 1), bw, 0.012, f1, grey(1.2), r); timber(s, at(-1, 1), at(1, 1), bw, 0.012, f2, grey(1.3), r); void a; void b }
  for (const x of big ? [-0.36, 0, 0.36] : [-0.34, 0.34]) around((a, b) => [x * w, b * (h + e0), a * (d / 2 + e0)], 0, 0, Z, UP)
  if (p.chain) for (const [c0, c1] of [[[-1, 0], [1, 1]], [[-1, 1], [1, 0]]] as [P2, P2][]) for (let i = 0; i < 26; i++) {
    const f = i / 25
    const c: P3 = [lerp(c0[0], c1[0], f) * w * 0.5, lerp(c0[1], c1[1], f) * h * 0.92 + 0.05, d / 2 + 0.075]
    const t = unit([(c1[0] - c0[0]) * w * 0.5, (c1[1] - c0[1]) * h * 0.92, 0])
    const q: P3 = i % 2 ? [0, 0, 1] : [-t[1], t[0], 0]
    tube(s, Array.from({ length: 9 }, (_, j): P3 => { const a = (j / 8) * TAU; return add(add(c, t, Math.cos(a) * 0.055), q, Math.sin(a) * 0.032) }), 0.013, grey(1.3), { sides: 5, caps: false })
  }
  const lock: P3 = [0, big ? h * 0.5 : h * 0.62, d / 2 + (big ? 0.12 : 0.02)]
  const k = big ? 1.5 : 0.55
  timber(s, add(lock, UP, -0.08 * k), add(lock, UP, 0.05 * k), 0.13 * k, 0.05 * k, Z, grey(1.7), r, { back: true })
  tube(s, curve([add(lock, [-0.045 * k, 0.05 * k, 0]), add(lock, [-0.045 * k, 0.14 * k, 0]), add(lock, [0.045 * k, 0.14 * k, 0]), add(lock, [0.045 * k, 0.05 * k, 0])], 10), 0.012 * k, grey(1.5), { sides: 6 })
  y.pour()
})
// One crate, or two with the upper set askew, as the set stacks them.
export const dockCrate = defineBuilder(z.object({ as: held, size: size(3).default(0.9), stack: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const k = p.size
  crate(y, [0, 0, 0], [k, k, k], 0, r)
  if (p.stack) crate(y, [r(-0.06, 0.06) * k, k + 0.01, r(-0.05, 0.05) * k], [k * 0.74, k * 0.68, k * 0.74], r(-0.4, 0.4), r)
  y.pour()
})

// ── The jetty ────────────────────────────────────────────────────────────────
// Boards on piles, running out toward +z with the water `depth` below them.
export const dockJetty = defineBuilder(z.object({ as: held, length: size(60).default(20), width: size(8).default(2.6), depth: size(12).default(5.5) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const web = new Yard(seen(ctx))
  const r = ctx.rand
  const w = p.width / 2
  const n = Math.round(p.length / 0.27)
  for (let i = 0; i < n; i++) {
    const q = ((i + 0.5) * p.length) / n
    if (r() < 0.02) continue
    const k = r(0.6, 1.1)
    const t = r(-0.02, 0.02)
    plank(y, "wyrmPlanks", [-w - r(0, 0.09), 0.01, q - t], [w + r(0, 0.09), 0.01, q + t], p.length / n - r(0.012, 0.035), 0.06, ([x]) => mul(lerp3([0.8, 0.7, 0.56], [1.25, 1.02, 0.72], Math.max(0, 1 - Math.abs(x / w))), k), r, { seg: 0.9 })
  }
  for (const e of [-1, 1]) timber(y.of("quayOak"), [e * w * 0.8, -0.18, 0], [e * w * 0.8, -0.18, p.length], 0.22, 0.26, UP, grey(0.7), r, { back: true, hewn: true })
  for (let q = 0.8; q < p.length + 0.4; q += 2.6) {
    for (const e of [-1, 1]) {
      const up = r() < 0.5 ? r(0.5, 1.1) : 0.05
      pole(y.of("quayTar"), [e * (w + 0.1) + e * 0.12, -p.depth - 1.2, q], [e * (w + 0.1), up, q], 0.17, 0.14, grey(0.95), r, { sides: 9, crook: 0.04 })
      // Weed and wet up to the tide's height.
      turned(y.of("quayTar"), [e * (w + 0.13), -p.depth - 0.1, q], [[0.185, 0], [0.2, 0.3], [0.19, 0.8], [0.16, 1.05]], (f) => lerp3([0.12, 0.2, 0.08], [0.5, 0.5, 0.35], f), { sides: 9 })
      if (up > 0.3) for (let k = 0; k < 3; k++) turned(y.of("quayRope"), [e * (w + 0.1), up - 0.3 + k * 0.05, q], [[0.15, 0], [0.178, 0.02], [0.15, 0.045]], grey(0.8), { sides: 10 })
    }
    timber(y.of("quayOak"), [-w - 0.2, -0.42, q], [w + 0.2, -0.42, q], 0.2, 0.24, Z, grey(0.65), r, { back: true, hewn: true })
    timber(y.of("quayOak"), [-w - 0.05, -0.6, q + 0.13], [w + 0.05, -p.depth + 0.7, q + 0.13], 0.12, 0.07, Z, grey(0.6), r, { back: true })
  }
  coilOf(y, [w * 0.6, 0.02, p.length - 1.1], 0.36, 0.03)
  barrel(y, [-w * 0.6, 0.01, p.length - 2.3], 0.34, 0.9, r)
  y.pour()
  web.pour()
})

// ── What the drake left ──────────────────────────────────────────────────────
// Broken boards, a burst crate, cloth trodden into the wet, a cart on its side, and wood and stone eaten by spit.
export const dockWreck = defineBuilder(
  z.object({ kind: z.enum(["boards", "crate", "silk", "cart", "cask", "acid"]), size: num(0.2, 9).default(1), count: z.number().int().min(1).max(200).default(40), tone: z.string().max(12).default("#ffffff"), clear: z.array(z.tuple([num(-40, 40), num(-40, 40), num(0, 9)])).max(12).default([]) }).strict(),
  (ctx, p) => {
    const y = new Yard(ctx)
    const r = ctx.rand
    const k = p.size
    const shard = (o: P3, t: number, L: number, w: number, rise: number) => {
      const d: P3 = [Math.cos(t), 0, Math.sin(t)]
      plank(y, "wyrmPlanks", add(o, d, -L / 2), add(add(o, d, L / 2), UP, rise), w, 0.026, (q) => mul(lerp3([1.2, 0.95, 0.68], [1.9, 1.45, 0.95], step(0.35, 0.5, Math.abs(Math.hypot(q[0] - o[0], q[2] - o[2])) / L)), r.fork("lot")(0.75, 1.1)), r, { seg: L / 3, warp: 0 })
      // Its broken end, drawn out in splinters.
      const e = add(add(o, d, L / 2), UP, rise - 0.013)
      const side = unit(cross(UP, d))
      for (let i = 0; i < 4; i++) { const a = add(e, side, (i / 3 - 0.5) * w * 0.8); y.of("wyrmPlanks").tri(add(a, side, -w * 0.13), add(a, side, w * 0.13), add(add(a, d, r(0.05, 0.16)), UP, r(-0.01, 0.03)), [0.02, 0], [0.05, 0], [0.03, 0.1], [1.9, 1.5, 1.05]) }
    }
    if (p.kind === "boards") for (let i = 0; i < p.count; i++) {
      const [a, q] = [r(0, TAU), Math.sqrt(r(0, 1)) * k]
      const o: P3 = [Math.cos(a) * q, 0.03 + r(0, 0.05), Math.sin(a) * q * 0.62]
      const [t, L, w, rise] = [r(0, TAU), r(0.25, 1.15), r(0.07, 0.17), r() < 0.25 ? r(0.08, 0.3) : r(0, 0.03)]
      if (p.clear.some(([x, zed, c]) => Math.hypot(o[0] - x, o[2] - zed) < c)) continue
      shard(o, t, L, w, rise)
    }
    if (p.kind === "crate") {
      // Two sides still nailed together, the rest fallen flat round them.
      for (const [t, lean] of [[0, 0.35], [Math.PI / 2, 0.12]]) for (let i = 0; i < 5; i++) { const d: P3 = [Math.cos(t), 0, Math.sin(t)]; const out: P3 = [-d[2], 0, d[0]]; const v = 0.09 + i * 0.17; if (r() < 0.2) continue; plank(y, "wyrmPlanks", add(add(mul(out, 0.42 + v * lean), UP, v * k), d, -0.45 * r(0.6, 1) * k), add(add(mul(out, 0.42 + v * lean), UP, v * k), d, 0.45 * k), 0.155 * k, 0.028, () => mul([1.35, 1.05, 0.72], r(0.75, 1.05)), r, { up: out, seg: 0.5, warp: 0.004 }) }
      for (let i = 0; i < 9; i++) shard([r(-0.8, 0.8) * k, 0.03 + r(0, 0.08), r(-0.8, 0.8) * k], r(0, TAU), r(0.4, 0.95) * k, r(0.1, 0.17), r(0, 0.2))
      for (let i = 0; i < 60; i++) { const [a, q, t, L] = [r(0, TAU), Math.sqrt(r()) * 0.9 * k, r(0, TAU), r(0.08, 0.2)]; const o: P3 = [Math.cos(a) * q, 0.03 + r(0, 0.05), Math.sin(a) * q]; timber(y.of("fairStraw"), o, add(o, [Math.cos(t) * L, r(0, 0.03), Math.sin(t) * L]), 0.014, 0.004, UP, dye("#caa75f", r(0.7, 1.1)), r, { ends: false }) }
    }
    if (p.kind === "silk") {
      const hue = dye(p.tone, 1.15)
      const seed = r(0, 40)
      // A length pulled off its bolt, lying in folds and trodden flat between them.
      y.of("fairDrape").sheet(46, 20, (u, v) => {
        const [x, zed] = [(u - 0.5) * 2.6 * k, (v - 0.5) * 0.95 * k + 0.22 * Math.sin(u * 5 + seed) * k]
        const fold = Math.max(0, Math.sin(u * 21 + 3.5 * Math.sin(v * 4 + seed) + seed)) ** 2 * 0.09 + Math.max(0, Math.sin(v * 13 + u * 9 + seed)) ** 3 * 0.06
        return [x + 0.06 * Math.sin(v * 17 + seed), 0.028 + fold * k * (0.35 + 0.65 * lumps(u * 4 + seed, v * 3)) * Math.sin(Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 9) * 1.57), zed]
      }, (u, v) => [u * 2.6 * k, v * k], (u, v) => mul(hue, 0.62 + 0.5 * Math.max(0, Math.sin(u * 21 + 3.5 * Math.sin(v * 4 + seed) + seed)) ** 2))
      turned(y.of("fairDrape"), [1.36 * k, 0.13, -0.5 * k], [[0.001, 0], [0.11, 0.004], [0.12, 0.5 * k], [0.11, k - 0.004], [0.001, k]], (f) => mul(hue, 0.85 + 0.12 * Math.sin(f * 40)), { axis: Z, sides: 14 })
    }
    if (p.kind === "cask") {
      const tilt = 0.36 * k
      const s = y.of("quayPlank")
      const hue = dye("#b58a5a", 1.05)
      const lot = r(0, 90)
      const belly: P2[] = Array.from({ length: 9 }, (_, i) => { const f = i / 8; return [0.36 * k * (0.8 + 0.2 * Math.sin(f * Math.PI) ** 0.8), f * 0.92 * k] })
      const o: P3 = [-0.46 * k, tilt, 0]
      turned(s, o, [[0.26 * k, 0.05 * k], [0.26 * k, 0], ...belly, [0.26 * k, 0.92 * k], [0.26 * k, 0.87 * k]], (f, a) => mul(hue, (0.72 + 0.34 * (Math.sin(Math.floor(a * 18) * 12.9 + lot) * 0.5 + 0.5)) * (f < 0.06 || f > 0.94 ? 0.7 : 1)), { axis: X, sides: 34 })
      // Its two heads, each five boards let in under the rim.
      for (const [x, out] of [[0.05 * k, -1], [0.87 * k, 1]]) for (let i = -2; i <= 2; i++) { const reach = Math.sqrt(0.578 - (Math.abs(i) * 0.288 + 0.09) ** 2) * 0.36 * k; const c = add(add(o, X, x), Z, i * 0.288 * 0.36 * k); timber(s, add(c, UP, -reach), add(c, UP, reach), 0.1 * k, 0.02, [out, 0, 0], mul(hue, r(0.6, 0.95)), r, { ends: false }) }
      for (const f of [0.06, 0.24, 0.76, 0.94]) { const q = 0.36 * k * (0.8 + 0.2 * Math.sin(f * Math.PI) ** 0.8); turned(y.of("quayIron"), add(o, X, f * 0.92 * k - 0.022), [[q - 0.004, 0], [q + 0.008, 0.002], [q + 0.008, 0.042], [q - 0.004, 0.044]], grey(1), { axis: X, sides: 26 }) }
    }
    if (p.kind === "cart") {
      // Over on its side: the bed stands on edge, one wheel under it and one in the air.
      const bed = (u: number, v: number, q = 0): P3 => [q, 0.12 + v, u]
      for (let i = 0; i < 6; i++) plank(y, "wyrmPlanks", bed(-1.3, 0.13 + i * 0.24), bed(1.3, 0.13 + i * 0.24), 0.228, 0.04, ([, h]) => mul([1.15, 0.92, 0.66], 0.8 + 0.15 * h), r, { up: [-1, 0, 0], seg: 0.7 })
      for (const u of [-1.2, 0, 1.2]) timber(y.of("quayOak"), bed(u, 0.05, 0.08), bed(u, 1.5, 0.08), 0.1, 0.1, X, grey(0.9), r, { back: true })
      for (const v of [0.02, 1.5]) for (const h of [0, 1]) timber(y.of("quayOak"), bed(-1.3, v, -0.12 - h * 0.24), bed(1.3, v, -0.12 - h * 0.24), 0.19, 0.04, [0, v > 1 ? 1 : -1, 0], grey(r(0.8, 1)), r, { back: true })
      for (const v of [0.3, 1.22]) pole(y.of("quayOak"), bed(1.2, v, 0.05), bed(3, v - 0.12, 0.1), 0.05, 0.035, grey(0.95), r, { sides: 7, crook: 0.03 })
      timber(y.of("quayOak"), [0.2, -0.02, -0.1], [0.2, 1.95, -0.1], 0.1, 0.1, X, grey(0.8), r, { back: true })
      for (const [hub, axis] of [[[0.2, 1.86, -0.1], unit([0.08, 1, 0.04])], [[0.34, 0.09, -0.12], unit([0.05, 1, 0])]] as [P3, P3][]) {
        const a = unit(cross(axis, Z))
        const b = cross(a, axis)
        const at = (t: number, q: number) => add(add(hub, a, Math.cos(t) * q), b, Math.sin(t) * q)
        const n = 20
        for (let i = 0; i < n; i++) { timber(y.of("quayOak"), at((i / n) * TAU, 0.56), at(((i + 1) / n) * TAU, 0.56), 0.075, 0.09, axis, grey(0.95), r, { back: true, ends: false }); timber(y.of("quayIron"), at((i / n) * TAU, 0.61), at(((i + 1) / n) * TAU, 0.61), 0.02, 0.095, axis, grey(1.1), r, { back: true, ends: false }) }
        for (let i = 0; i < 10; i++) if (i !== 3 || hub[1] < 1) timber(y.of("quayOak"), at((i / 10) * TAU, 0.08), at((i / 10) * TAU, 0.53), 0.05, 0.045, axis, grey(0.95), r, { back: true })
        turned(y.of("quayOak"), add(hub, axis, -0.12), [[0.05, 0], [0.1, 0.03], [0.11, 0.12], [0.1, 0.21], [0.05, 0.24]], grey(0.85), { axis, sides: 12 })
      }
      for (let i = 0; i < 3; i++) sack(y, [-0.55 - r(0, 0.4), 0, -0.7 + i * 0.62], 0.27, r)
    }
    if (p.kind === "acid") {
      // Pits with raised rims, wet and green in the bottom, thickest at the middle of the splash.
      const s = y.of("dockAcid")
      for (let i = 0; i < p.count; i++) {
        const [a, q] = [r(0, TAU), r(0, 1) ** 1.3 * k]
        const [cx, cz, R] = [Math.cos(a) * q, Math.sin(a) * q * 0.7, r(0.04, 0.2) * (1.2 - (q / k) * 0.8)]
        const n = 12
        const lot = r(0, 9)
        const rim = (j: number, m: number, h: number): P3 => { const t = (j / n) * TAU; const g = R * m * (1 + 0.28 * Math.sin(t * 3 + lot) + 0.14 * Math.sin(t * 5 + lot)); return [cx + Math.cos(t) * g, h, cz + Math.sin(t) * g] }
        const lay = 0.026 + i * 0.00006
        for (let j = 0; j < n; j++) {
          s.tri([cx, lay, cz], rim(j + 1, 0.55, lay), rim(j, 0.55, lay), [0, 0], [0.1, 0], [0, 0.1], [0.4, 0.62, 0.2])
          s.quad(rim(j, 1, lay), rim(j, 0.55, lay), rim(j + 1, 0.55, lay), rim(j + 1, 1, lay), [0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1], [0.05, 0.05, 0.04], [0.16, 0.2, 0.08], [0.16, 0.2, 0.08], [0.05, 0.05, 0.04])
        }
      }
    }
    y.pour()
  }
)
export const DOCKSIDE = { dockStage, dockHatch, dockGear, dockShipFittings, dockCage, dockShed, dockChest, dockCrate, dockJetty, dockWreck }
