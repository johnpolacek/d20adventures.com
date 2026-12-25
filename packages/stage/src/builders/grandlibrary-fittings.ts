import { z } from "zod"
import { TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { acanthus, arc, balustrade, carving, FILLET, medal, plate, run, straight, taper } from "./blackthorn-kit"
import { add, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP } from "./fair"
import { block, DEEP, EBONY, face, lathe, NUT, OLD_GOLD, openBook, paper, pile, quill, rod, RUBBED, scroll, stub } from "./library-books"
import { type BuildCtx, coord, defineBuilder, num, vec3 } from "./types"
import { held, hold } from "./wild"
import { cross, curve, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// What stands in the Old Grand Library: reading tables and what readers have left on them, lecterns, wing chairs,
// lamps shaped as the heavens, and the stone room behind the red door. The hall itself is in grandlibrary.ts.

const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const both = [-1, 1] as const
function yard(ctx: BuildCtx, make: (y: Yard, r: Rand) => void) { const y = new Yard(ctx); make(y, ctx.rand); y.pour() }

// ── What readers leave ───────────────────────────────────────────────────────
type Clear = P2[]
// Covers a top `l` by `w` at `h` with work in progress. Things keep off one another, and off what `clear` names.
function strew(y: Yard, ctx: BuildCtx, l: number, w: number, h: number, r: Rand, { busy = 1, lamps = [] as number[], sides = [-1, 1], fine = true, chart = 0.3 }: { busy?: number; lamps?: number[]; sides?: number[]; fine?: boolean; chart?: number } = {}) {
  const spots: [number, number, number][] = lamps.map((x) => [x, 0, 0.17])
  const free = (x: number, q: number, k: number) => Math.abs(x) + k * 0.8 < l / 2 && Math.abs(q) + k * 0.7 < w / 2 + 0.05 && spots.every(([a, b, c]) => Math.hypot(a - x, b - q) > c + k)
  const take = (x: number, q: number, k: number) => { spots.push([x, q, k]) }
  for (const x of lamps) lamp(y, ctx, [x, h, 0], r)
  // A place for each reader: a book open before them, papers under and beside it.
  const n = Math.max(1, Math.round((l * busy) / 0.95))
  for (const side of sides) for (let i = 0; i < n; i++) {
    const x = -l / 2 + ((i + 0.5) * l) / n + r(-0.12, 0.12)
    const q = side * (w / 2 - 0.27)
    const yaw = side > 0 ? 0 : Math.PI
    if (r() < 0.16) continue
    if (free(x, q, 0.24)) {
      if (r() < chart) paper(y, [x, h, q * 0.86], yaw + r(-0.2, 0.2), r, { kind: "chart" })
      else { if (r() < 0.6) paper(y, [x + r(-0.2, 0.2), h, q + side * 0.02], yaw + r(-0.5, 0.5), r); openBook(y, [x, h + 0.004, q], yaw + r(-0.22, 0.22), r, { size: r(0.86, 1.12), fine }) }
      take(x, q, 0.25)
    }
  }
  for (let k = 0; k < l * w * 5 * busy; k++) {
    const [x, q] = [r(-l / 2, l / 2), r(-w / 2, w / 2)]
    const kind = r()
    if (kind < 0.42) { if (free(x, q, 0.19)) { pile(y, [x, h, q], 1 + Math.floor(r(0.4, 6)), r, { size: r(0.8, 1.15) }); take(x, q, 0.19) } }
    else if (kind < 0.7) { if (free(x, q, 0.13)) { paper(y, [x, h, q], r(0, TAU), r, { curl: r(0.006, 0.02) }); take(x, q, 0.1) } }
    else if (kind < 0.86) { if (free(x, q, 0.08)) { quill(y, [x, h, q], r); take(x, q, 0.08) } }
    else if (free(x, q, 0.16)) { const a = r(0, TAU); const d: P3 = [Math.cos(a), 0, Math.sin(a)]; const c: P3 = [x, h + 0.024, q]; scroll(y.of("libGoods"), add(c, d, -0.16), add(c, d, 0.16), r(0.016, 0.026), r, 9); take(x, q, 0.13) }
  }
}
// A reading lamp: a gilt stem with three candles in a fluted shade of old vellum.
function lamp(y: Yard, ctx: BuildCtx, o: P3, r: Rand) {
  const g = y.of("bkGilt")
  turned(g, o, [[0.12, 0], [0.125, 0.015], [0.09, 0.03], [0.05, 0.045], [0.022, 0.08], [0.03, 0.14], [0.018, 0.18], [0.016, 0.32], [0.032, 0.35], [0.016, 0.38], [0.014, 0.62], [0.03, 0.65], [0.012, 0.68], [0, 0.72]], OLD_GOLD, { sides: 16 })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4
    const d: P3 = [Math.cos(a), 0, Math.sin(a)]
    const tip = add(add(o, UP, 0.42), d, 0.14)
    tube(g, curve([add(o, UP, 0.36), add(add(o, UP, 0.33), d, 0.08), tip], 7), 0.008, OLD_GOLD, { sides: 5, caps: false })
    taper(y, ctx, tip, r, { high: 0.13, thick: 0.012, pan: 0.036, halo: 0.18 + 0.2 * lumps(tip[0] * 9, tip[1] * 7, tip[2] * 9), size: 0.055 })
  }
}
const CLAW: P2[] = [[0.06, 0], [0.075, 0.03], [0.06, 0.07], [0.04, 0.09], [0.05, 0.13], [0.085, 0.24], [0.092, 0.33], [0.07, 0.42], [0.042, 0.47], [0.05, 0.5], [0.042, 0.53], [0.05, 0.6]]
const libTable = defineBuilder(z.object({ length: num(0.5, 8), width: num(0.3, 3), height: num(0.3, 1.5).default(0.78), lamps: z.array(coord).max(8).default([]), busy: num(0, 2).default(1), sides: z.array(z.number().int().min(-1).max(1)).max(2).default([-1, 1]), chart: num(0, 1).default(0.3), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const s = y.of("libCase")
    const [l, w, h] = [p.length, p.width, p.height]
    // Three boards for a top, rubbed pale where sleeves go, its edge moulded.
    for (let i = 0; i < 3; i++) {
      const q = ((i - 1) * w) / 3
      s.sheet(16, 3, (u, v) => [(u - 0.5) * l, h, q + (0.5 - v) * (w / 3 - 0.003)], (u, v) => [u * l + i * 0.7, v * 0.33 + i], (u, v) => { const z0 = q + (0.5 - v) * (w / 3); const worn = step(w * 0.16, w * 0.44, Math.abs(z0)); return mul(lerp3(NUT, RUBBED, 0.2 + 0.6 * worn * lumps(u * l * 1.4, z0 * 2, 3)), 0.9 + 0.3 * lumps(u * l * 3, z0 * 4, 9)) })
    }
    face(s, [0, h - 0.055, 0], X, Z, l, w, mul(NUT, 0.25), r)
    const rim = (out: P3, a: P3, b: P3) => run(y, straight(a, b, out), { from: [-0.03, -0.055], strips: [[-0.01, -0.05, "plain", NUT], [0.004, -0.03, "plain", RUBBED], [0.004, -0.01, "plain", RUBBED], [-0.004, 0, "plain", RUBBED]] })
    const [a, b] = [l / 2, w / 2]
    rim(Z, [-a, h, b], [a, h, b]); rim([0, 0, -1], [a, h, -b], [-a, h, -b]); rim(X, [a, h, b], [a, h, -b]); rim([-1, 0, 0], [-a, h, -b], [-a, h, b])
    // The frieze under it, with a gilt scroll at each leg.
    const [fa, fb] = [a - 0.12, b - 0.1]
    const deep = 0.11
    for (const e of both) {
      face(s, [0, h - 0.055 - deep / 2, e * fb], mul(X, e), UP, fa * 2, deep, mul(NUT, 0.7), r)
      face(s, [e * fa, h - 0.055 - deep / 2, 0], [0, 0, -e], UP, fb * 2, deep, mul(NUT, 0.6), r)
      run(y, straight([-fa, h - 0.165, e * fb], [fa, h - 0.165, e * fb], [0, 0, e]), { from: [0, 0], strips: [[0.01, 0.004, "bead"], [0.012, 0.018], [0, 0.022]] }, { tint: OLD_GOLD })
    }
    const n = Math.max(1, Math.round(l / 2.2))
    for (let i = 0; i <= n; i++) for (const e of both) {
      const x = lerp(-fa + 0.05, fa - 0.05, i / n)
      const o: P3 = [x, 0, e * (fb - 0.04)]
      lathe(s, o, CLAW.map(([q, k]): P2 => [q, (k * (h - 0.05)) / 0.6]), (f, u) => mul(lerp3(NUT, RUBBED, 0.35 * f), 0.55 + 0.4 * f + 0.15 * Math.sin(u * TAU * 8)), { sides: 18, lobes: 8, depth: 0.07 })
      carving(y, "rose", [x, h - 0.11, e * (fb + 0.006)], mul(X, e), UP, 0.1, 0.1, OLD_GOLD)
    }
    for (const e of both) block(s, [0, 0.13, e * (fb - 0.04)], X, fa * 2 - 0.1, 0.06, 0.07, mul(NUT, 0.7), r, { skip: "" })
    for (let i = 0; i <= n; i++) block(s, [lerp(-fa + 0.05, fa - 0.05, i / n), 0.135, 0], X, 0.07, 0.05, fb * 2 - 0.12, mul(NUT, 0.7), r, { skip: "" })
    strew(y, ctx, l, w, h + 0.001, r, { busy: p.busy, lamps: p.lamps, sides: p.sides, chart: p.chart })
    if (p.lamps.length) for (const x of [-l * 0.27, l * 0.12]) stub(y, ctx, [x, h, r(-0.1, 0.1)], r, { halo: 0.34 })
  })
})

// ── Desks and lecterns ───────────────────────────────────────────────────────
const libLectern = defineBuilder(z.object({ length: num(0.4, 4), width: num(0.3, 2), double: z.boolean().default(false), candle: z.boolean().default(true), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [l, w] = [p.length, p.width]
    const s = y.of("libCase")
    const h = 0.84
    const [a, b] = [l / 2 - 0.05, w / 2 - 0.05]
    block(s, [0, 0, 0], X, l, 0.09, w, mul(NUT, 0.6), r)
    block(s, [0, 0.09, 0], X, a * 2, h - 0.09, b * 2, mul(NUT, 0.55), r)
    for (const e of both) {
      const out: P3 = [0, 0, e]
      const right = mul(X, e)
      const n = Math.max(2, Math.round(l / 0.48))
      // Its front is a low case of its own, books behind gilt frames.
      for (let i = 0; i < n; i++) {
        const c = -a + ((i + 0.5) * a * 2) / n
        const q = (a * 2) / n
        face(s, [c, h * 0.5, e * (b + 0.004)], right, UP, q - 0.09, h - 0.28, DEEP, r)
        run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([u, v]) => ({ o: [c + e * u * (q / 2 - 0.05), h * 0.5 + v * (h / 2 - 0.15), e * b] as P3, out, up: unit([e * u, v, 0]) })), { from: [0, 0], strips: [[0.02, 0.004, "bead"], [0.028, 0.018, "plain", NUT], [0.022, 0.03, "leaf"], [0, 0.036]] }, { tint: OLD_GOLD })
        carving(y, "urn", [c, h * 0.5, e * (b + 0.012)], right, UP, q * 0.44, h * 0.5, OLD_GOLD)
      }
      for (const k of both) carving(y, "strip", [k * (a - 0.02), h * 0.5, e * (b + 0.014)], right, UP, 0.07, h * 0.7, OLD_GOLD)
      run(y, straight([-e * (a + 0.02), h - 0.06, e * b], [e * (a + 0.02), h - 0.06, e * b], out), { from: [0, 0], strips: [[0.02, 0.01, "bead"], [0.05, 0.04, "egg"], [0.06, 0.06, "plain", NUT]] }, { tint: OLD_GOLD })
    }
    for (const e of both) {
      carving(y, "rose", [e * (a + 0.012), h * 0.5, 0], [0, 0, -e], UP, 0.34, 0.34, OLD_GOLD)
    }
    // The slope the book lies on, high at the back, with a ledge to stop it.
    const slope = (z0: number, z1: number, h0: number, h1: number, dir: number) => {
      const top: P3 = unit([0, h1 - h0, z1 - z0])
      const c: P3 = [0, (h0 + h1) / 2, (z0 + z1) / 2]
      const L = Math.hypot(h1 - h0, z1 - z0)
      const n = unit(cross(mul(X, dir), top))
      for (const [q, tone] of [[0, RUBBED], [-0.035, mul(NUT, 0.3)]] as [number, P3][]) face(s, add(c, n, q), q ? mul(X, -dir) : mul(X, dir), top, l + 0.06, L, mul(tone, 0.72), r)
      face(s, [0, h0 - 0.02, z0 + dir * 0.002], mul(X, dir), UP, l + 0.06, 0.045, NUT, r)
      face(s, [0, h1 - 0.02, z1], mul(X, -dir), UP, l + 0.06, 0.045, NUT, r)
      for (const e of both) s.sheet(1, 1, (u, v) => { const q = e * dir > 0 ? u : 1 - u; return [e * (l / 2 + 0.03), lerp(h - 0.02, lerp(h0, h1, q) - 0.001, v), lerp(z0, z1, q)] }, (u, v) => [u * L, v * 0.2], () => mul(NUT, 0.6))
      block(s, add([0, h0, z0 - dir * 0.03], n, 0), X, l + 0.02, 0.035, 0.03, RUBBED, r)
      const tilt = Math.atan2(h1 - h0, Math.abs(z1 - z0))
      const at = (x: number) => add(add([x, h0, z0] as P3, top, L * 0.52), n, 0.004)
      for (const x of l > 1.1 ? [-l * 0.24, l * 0.25] : [0]) openBook(y, at(x + r(-0.02, 0.02)), dir > 0 ? 0 : Math.PI, r, { size: r(1.08, 1.3), tilt, fine: true })
    }
    if (p.double) { slope(w / 2 + 0.02, 0.05, h + 0.02, h + 0.3, 1); slope(-w / 2 - 0.02, -0.05, h + 0.02, h + 0.3, -1); face(s, [0, h + 0.3, 0], X, [0, 0, -1], l + 0.06, 0.11, RUBBED, r) }
    else { slope(w / 2 + 0.02, -w / 2 + 0.16, h + 0.02, h + 0.27, 1); face(s, [0, h + 0.27, -w / 2 + 0.08], X, [0, 0, -1], l + 0.06, 0.17, RUBBED, r); face(s, [0, h + 0.12, -w / 2], [-1, 0, 0], UP, l + 0.06, 0.32, mul(NUT, 0.6), r) }
    const high = p.double ? h + 0.302 : h + 0.272
    if (p.candle) for (const e of both) stub(y, ctx, [e * (l / 2 - 0.1), high, p.double ? 0 : -w / 2 + 0.08], r, { high: 0.17, halo: 0.42 })
    else pile(y, [l * 0.3, high, -w / 2 + 0.1], 2, r, { size: 0.7, yaw: 0, loose: 0.1 })
  })
})
const libDesk = defineBuilder(z.object({ length: num(0.4, 4), width: num(0.3, 2), height: num(0.4, 1.4).default(0.78), lamp: z.boolean().default(true), busy: num(0, 2).default(1.2), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [l, w, h] = [p.length, p.width, p.height]
    const s = y.of("libCase")
    // Two pedestals of drawers and a kneehole between.
    for (const e of both) {
      const c = e * (l / 2 - 0.24)
      block(s, [c, 0, 0], X, 0.42, h - 0.1, w - 0.1, mul(NUT, 0.55), r)
      for (const f of both) for (let i = 0; i < 3; i++) {
        const o: P3 = [c, 0.15 + i * 0.2, f * (w / 2 - 0.05)]
        run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([u, v]) => ({ o: add(add(o, X, f * u * 0.15), UP, v * 0.07), out: [0, 0, f] as P3, up: unit([f * u, v, 0]) })), FILLET, { tint: OLD_GOLD })
        turned(y.of("bkGilt"), o, [[0.016, 0], [0.01, 0.01], [0.02, 0.024], [0, 0.034]], OLD_GOLD, { axis: [0, 0, f], sides: 10 })
      }
      for (const f of both) carving(y, "strip", [c + e * 0.18, (h - 0.1) / 2, f * (w / 2 - 0.042)], mul(X, f), UP, 0.05, h - 0.22, OLD_GOLD)
      carving(y, "rose", [c + e * 0.214, 0.36, 0], [0, 0, -e], UP, 0.3, 0.3, OLD_GOLD)
    }
    block(s, [0, h - 0.13, 0], X, l - 0.08, 0.09, w - 0.08, mul(NUT, 0.6), r, { skip: "" })
    block(s, [0, h - 0.045, 0], X, l, 0.045, w, mul(NUT, 0.95), r, { skip: "", top: 1 })
    // Green leather let into the top, tooled in gold round its edge.
    plate(y.of("libHide"), [0, h + 0.002, 0], X, [0, 0, -1], l - 0.16, w - 0.16, (u, v) => [u * l, v * w], (u, v) => mul([0.1, 0.2, 0.14], 0.8 + 0.5 * lumps(u * 5, v * 3, 2)), [6, 4])
    run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([u, v]) => ({ o: [u * (l / 2 - 0.09), h + 0.001, v * (w / 2 - 0.09)] as P3, out: UP, up: unit([u, 0, v]) })), { from: [0, 0], strips: [[0.003, 0.002, "bead"], [0.003, 0.012], [0, 0.014]] }, { tint: OLD_GOLD })
    strew(y, ctx, l, w, h + 0.004, r, { busy: p.busy, lamps: p.lamp ? [l * 0.32] : [], sides: [1] })
  })
})

// ── Seats ────────────────────────────────────────────────────────────────────
const SEAT: P3 = [0.3, 0.085, 0.045]
const libChair = defineBuilder(z.object({ back: num(0.3, 2).default(1.12), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const s = y.of("libCase")
    const h = 0.45
    const wood = mul(NUT, 0.95)
    for (const e of both) {
      lathe(s, [e * 0.2, 0, 0.18], [[0.024, 0], [0.034, 0.03], [0.022, 0.06], [0.026, 0.12], [0.034, 0.2], [0.026, 0.28], [0.03, 0.31], [0.024, 0.35], [0.028, h - 0.05]], (f) => mul(wood, 0.6 + 0.5 * f), { sides: 10 })
      const post = curve([[e * 0.2, 0, -0.2], [e * 0.2, h, -0.17], [e * 0.19, 0.8, -0.2], [e * 0.18, p.back, -0.26]], 9)
      rod(s, post, [0.022, 0.02], (f) => mul(wood, 0.6 + 0.55 * f), { sides: 7 })
      turned(y.of("bkGilt"), add(post[9], UP, -0.01), [[0.022, 0], [0.032, 0.012], [0.02, 0.03], [0.03, 0.05], [0, 0.08]], OLD_GOLD, { sides: 10 })
      block(s, [e * 0.2, 0.16, -0.01], X, 0.025, 0.03, 0.36, wood, r, { skip: "" })
    }
    block(s, [0, 0.2, 0.18], X, 0.38, 0.035, 0.022, wood, r, { skip: "" })
    block(s, [0, h - 0.07, 0], X, 0.44, 0.055, 0.4, wood, r, { skip: "" })
    // A stuffed seat, sat hollow, nailed round its edge.
    const hide = y.of("libHide")
    hide.sheet(8, 8, (u, v) => { const [a, b] = [(u - 0.5) * 2, (v - 0.5) * 2]; const dome = (1 - Math.abs(a) ** 4) * (1 - Math.abs(b) ** 4); return [a * 0.215, h - 0.018 + 0.03 * dome - 0.012 * Math.exp(-(a * a + b * b) * 4), -b * 0.195] }, (u, v) => [u * 0.44, v * 0.4], (u, v) => mul(SEAT, 0.7 + 0.8 * lumps(u * 4, v * 4, 5)))
    // The back: a leather panel in a carved frame, with an arched crest.
    const lean = (q: number): P3 => [0, q, lerp(-0.178, -0.258, step(h, p.back, q)) + 0.012]
    hide.sheet(6, 6, (u, v) => { const q = lerp(h + 0.2, p.back - 0.12, v); return add([(u - 0.5) * 0.33, 0, 0], add(lean(q), Z, 0.014 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI))) }, (u, v) => [u * 0.33, v * 0.45], (u, v) => mul(SEAT, 0.7 + 0.8 * lumps(u * 3, v * 4, 8)))
    hide.sheet(1, 4, (u, v) => { const q = lerp(h + 0.2, p.back - 0.12, v); return add([(0.5 - u) * 0.33, 0, 0], add(lean(q), Z, -0.02)) }, (u, v) => [u * 0.33, v * 0.45], () => mul(SEAT, 0.5))
    for (const q of [h + 0.17, p.back - 0.1]) block(s, add(lean(q), Z, -0.012), X, 0.37, 0.05, 0.028, wood, r, { skip: "" })
    carving(y, "rinceau", add(lean(p.back - 0.02), Z, 0.006), X, UP, 0.34, 0.13, OLD_GOLD)
    carving(y, "rinceau", add(lean(p.back - 0.02), Z, -0.004), [-1, 0, 0], UP, 0.34, 0.13, OLD_GOLD)
    const nails = y.of("bkGilt")
    for (const e of both) for (let i = 0; i < 8; i++) turned(nails, add(lean(lerp(h + 0.22, p.back - 0.14, i / 7)), [e * 0.158, 0, 0.004]), [[0.006, 0], [0.004, 0.004], [0, 0.005]], OLD_GOLD, { axis: Z, sides: 5 })
  })
})
const libBench = defineBuilder(z.object({ length: num(0.4, 8), depth: num(0.15, 1).default(0.34), height: num(0.2, 0.8).default(0.45), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const s = y.of("libCase")
    const [l, d, h] = [p.length, p.depth, p.height]
    // A leather squab on a walnut frame.
    y.of("libHide").sheet(Math.round(l * 7), 6, (u, v) => { const b = (v - 0.5) * 2; const a = (u - 0.5) * 2; const tuft = 0.011 * Math.abs(Math.sin(u * l * 4.4)) ** 0.5; return [a * (l / 2 - 0.01), h - 0.028 + (0.022 + tuft * 0.7) * (1 - b ** 4) * (1 - a ** 30), -b * (d / 2 - 0.005)] }, (u, v) => [u * l, v * d], (u, v) => mul(SEAT, 0.62 + 0.8 * lumps(u * l * 2, v * 3, 5)))
    block(s, [0, h - 0.09, 0], X, l, 0.062, d, mul(NUT, 0.9), r, { skip: "" })
    const n = Math.max(1, Math.round(l / 1.4))
    for (let i = 0; i <= n; i++) for (const e of both) lathe(s, [lerp(-l / 2 + 0.09, l / 2 - 0.09, i / n), 0, e * (d / 2 - 0.06)], [[0.026, 0], [0.036, 0.03], [0.022, 0.06], [0.036, 0.18], [0.022, 0.28], [0.03, 0.31], [0.026, h - 0.09]], (f) => mul(NUT, 0.5 + 0.5 * f), { sides: 10 })
    block(s, [0, 0.1, 0], X, l - 0.2, 0.05, 0.05, mul(NUT, 0.7), r, { skip: "" })
    for (const e of both) run(y, straight([-l / 2, h - 0.09, (e * d) / 2], [l / 2, h - 0.09, (e * d) / 2], [0, 0, e]), { from: [0, 0], strips: [[0.006, 0.004, "bead"], [0.007, 0.016], [0, 0.02]] }, { tint: OLD_GOLD })
  })
})
// A wing chair in teal leather, buttoned, its arms rolled, worn pale where hands and heads have been.
const libWing = defineBuilder(z.object({ dye: z.tuple([num(0, 1), num(0, 1), num(0, 1)]).default([0.05, 0.13, 0.155]), read: z.boolean().default(false), fine: z.boolean().default(true), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const s = y.of("libHide")
    const skin = (q: P3, worn = 0): P3 => mul(lerp3(p.dye as P3, [0.26, 0.33, 0.33], worn * 0.55), 0.7 + 0.7 * lumps(q[0] * 5, q[1] * 5, q[2] * 5))
    // A stuffed roll between points, its girth given as [across, deep].
    const roll = (pts: P3[], girth: (f: number) => P2, across: P3, worn = 0, n = p.fine ? 14 : 8) => { const line = curve(pts, n); tube(s, line, girth, (f, a, q) => skin(q, worn * (0.5 + 0.5 * Math.sin(a)) * Math.sin(f * Math.PI)), { sides: p.fine ? 14 : 7, across }) }
    // Seat, with a cushion on it that somebody has just left.
    const cushion = (y0: number, high: number, hx: number, z0: number, z1: number, dip: number) => s.sheet(p.fine ? 14 : 8, p.fine ? 14 : 8, (u, v) => {
      const [a, b] = [(u - 0.5) * 2.5, (v - 0.5) * 2.5]
      const [ca, cb] = [Math.max(-1, Math.min(1, a)), Math.max(-1, Math.min(1, b))]
      const over = Math.max(Math.abs(a), Math.abs(b)) - 1
      const round = (1 - Math.abs(ca) ** 8 * 0.25) * (1 - Math.abs(cb) ** 8 * 0.25)
      const h = over > 0 ? y0 + high * 0.75 * (1 - over / 0.25) : y0 + high * (0.75 + 0.25 * round) - dip * Math.exp(-(ca * ca * 2.4 + (cb + 0.1) ** 2 * 2.4))
      const puff = over > 0 ? 1 + 0.045 * Math.sin((over / 0.25) * Math.PI) : 1
      return [ca * hx * puff, h, lerp(z1, z0, (cb + 1) / 2) + (over > 0 && Math.abs(b) > 1 ? Math.sign(-b) * 0.02 * Math.sin((over / 0.25) * Math.PI) : 0)]
    }, (u, v) => [u, v], (u, v) => skin([u * 0.8, 0, v * 0.8], 0.9 * Math.exp(-(((u - 0.5) * 3) ** 2 + ((v - 0.45) * 3) ** 2))))
    cushion(0.15, 0.22, 0.38, -0.34, 0.39, 0)
    cushion(0.34, 0.15, 0.285, -0.22, 0.41, 0.035)
    // The back: buttoned in diamonds, its head rolled over.
    const buttons: P2[] = []
    for (let j = 0; j < 5; j++) for (let i = 0; i < (j % 2 ? 3 : 4); i++) buttons.push([((i + (j % 2 ? 1 : 0.5)) / 4 - 0.5) * 0.56, 0.58 + j * 0.115])
    const leanAt = (h: number) => -0.2 - 0.14 * step(0.4, 1.25, h)
    const front = (x: number, h: number): P3 => {
      let q = 0.075 * (1 - Math.abs(x / 0.345) ** 5) * step(0.4, 0.55, h) + 0.02
      for (const [bx, bh] of buttons) { const d = Math.hypot((x - bx) * 1, (h - bh) * 1); q -= 0.036 * Math.exp(-((d / 0.032) ** 2)) + 0.007 * Math.exp(-((d / 0.075) ** 2)) }
      for (const [bx, bh] of buttons) for (const e of both) { const t = ((h - bh) / 0.115 + 1) / 1; if (t > 1 && t < 2) { const f = t - 1; q -= 0.011 * Math.exp(-(((x - bx - e * f * 0.07) / 0.009) ** 2)) } }
      return [x, h, leanAt(h) + q]
    }
    s.sheet(p.fine ? 34 : 13, p.fine ? 40 : 15, (u, v) => front((u - 0.5) * 0.69, lerp(0.42, 1.14, v)), (u, v) => [u * 0.7, v * 0.8], (u, v) => { const [x, h] = [(u - 0.5) * 0.69, lerp(0.42, 1.14, v)]; let k = 1; for (const [bx, bh] of buttons) k -= 0.5 * Math.exp(-((Math.hypot(x - bx, h - bh) / 0.026) ** 2)); return mul(skin([x, h, 0], 0.8 * Math.exp(-(((x / 0.16) ** 2) + ((h - 0.98) / 0.14) ** 2))), k) })
    for (const [bx, bh] of buttons) { const o = front(bx, bh); turned(s, [o[0], o[1], o[2] - 0.004], [[0.013, 0], [0.011, 0.007], [0, 0.01]], mul(p.dye as P3, 1.3), { axis: Z, sides: p.fine ? 8 : 5 }) }
    roll([[-0.36, 1.11, leanAt(1.1) - 0.01], [-0.2, 1.18, leanAt(1.15) - 0.01], [0, 1.205, leanAt(1.15) - 0.01], [0.2, 1.18, leanAt(1.15) - 0.01], [0.36, 1.11, leanAt(1.1) - 0.01]], () => [0.075, 0.07], Z, 0.5)
    s.sheet(4, 6, (u, v) => { const h = lerp(0.16, 1.18, v); return [(0.5 - u) * 0.76, h, leanAt(h) - 0.07 - 0.03 * Math.sin(u * Math.PI)] }, (u, v) => [u * 0.7, v], (u, v) => mul(skin([u, v, 3]), 0.7))
    for (const e of both) {
      // The arm: a tall side, rolled over at the top, a scroll on its face.
      s.sheet(p.fine ? 10 : 4, p.fine ? 8 : 4, (u, v) => { const q = lerp(e > 0 ? 0.4 : -0.3, e > 0 ? -0.3 : 0.4, u); const h = lerp(0.14, 0.62, v); return [e * (0.415 + 0.012 * Math.sin(v * Math.PI)), h, q] }, (u, v) => [u * 0.7, v * 0.5], (u, v) => mul(skin([e, v, u]), 0.75 + 0.25 * v))
      s.sheet(p.fine ? 10 : 4, p.fine ? 6 : 3, (u, v) => { const q = lerp(e > 0 ? -0.24 : 0.4, e > 0 ? 0.4 : -0.24, u); const h = lerp(0.36, 0.62, v); return [e * (0.3 - 0.02 * Math.sin(v * Math.PI)), h, q] }, (u, v) => [u * 0.7, v * 0.3], (u, v) => mul(skin([e, v + 4, u]), 0.55 + 0.45 * v))
      roll([[e * 0.365, 0.62, 0.41], [e * 0.365, 0.63, 0.2], [e * 0.36, 0.64, -0.05], [e * 0.355, 0.68, -0.25]], () => [0.088, 0.062], X, 1)
      s.sheet(3, 6, (u, v) => [e * lerp(e > 0 ? 0.285 : 0.425, e > 0 ? 0.425 : 0.285, u), lerp(0.14, 0.64, v), 0.412 + 0.012 * Math.sin(u * Math.PI)], (u, v) => [u * 0.14, v * 0.5], (u, v) => mul(skin([u, v, 7]), 0.8))
      turned(y.of("bkGilt"), [e * 0.362, 0.622, 0.424], [[0.028, 0], [0.02, 0.008], [0.012, 0.004], [0, 0.012]], OLD_GOLD, { axis: Z, sides: 12 })
      if (p.fine) for (let i = 0; i < 11; i++) turned(y.of("bkGilt"), [e * 0.417, lerp(0.17, 0.56, i / 10), 0.42], [[0.0075, 0], [0.005, 0.005], [0, 0.006]], OLD_GOLD, { axis: Z, sides: 5 })
      // The wing, from the arm to the head.
      const wing = (side: number) => s.sheet(p.fine ? 8 : 5, p.fine ? 12 : 7, (u, v) => { const k = side * e > 0 ? u : 1 - u; const h = lerp(0.62, 1.15, v); const reach = 0.24 * Math.sin(Math.min(1, v * 1.5 + 0.22) * Math.PI * 0.62) * (1 - 0.6 * step(0.72, 1, v)); return [e * (0.375 + side * 0.028 * Math.sin(k * Math.PI) + 0.02 * k), h, leanAt(h) + 0.02 + k * reach] }, (u, v) => [u * 0.3, v * 0.6], (u, v) => mul(skin([u, v, 9 * side], 0.35 * u), side > 0 ? 0.8 : 1))
      wing(1); wing(-1)
      const lip = Array.from({ length: 11 }, (_, i): P3 => { const v = i / 10; const h = lerp(0.62, 1.15, v); const reach = 0.24 * Math.sin(Math.min(1, v * 1.5 + 0.22) * Math.PI * 0.62) * (1 - 0.6 * step(0.72, 1, v)); return [e * 0.395, h, leanAt(h) + 0.02 + reach] })
      tube(s, lip, 0.026, (_, __, q) => skin(q, 0.5), { sides: p.fine ? 8 : 5 })
    }
    for (const [x, q] of [[-0.35, 0.36], [0.35, 0.36], [-0.35, -0.3], [0.35, -0.3]] as P2[]) lathe(y.of("libCase"), [x, 0, q], [[0.02, 0], [0.036, 0.015], [0.036, 0.04], [0.022, 0.06], [0.044, 0.12], [0.05, 0.17]], (f) => mul(NUT, 0.6 + 0.4 * f), { sides: 12 })
    block(y.of("libCase"), [0, 0.13, 0.03], X, 0.78, 0.045, 0.74, mul(NUT, 0.7), r, { skip: "" })
    if (p.read) openBook(y, [0.02, 0.475, 0.08], r(-0.4, 0.4), r, { size: 0.8 })
  })
})

// ── Lamps ────────────────────────────────────────────────────────────────────
// The heavens in gilt, hung on a chain: rings for the horizon, the year and the poles, the sun in the middle of them, and
// a candle for every house of the sky.
const libArmillary = defineBuilder(z.object({ radius: num(0.3, 4).default(1.5), hang: num(0.3, 20).default(8), count: z.number().int().min(3).max(32).default(18), spin: num(-360, 360).default(0) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const g = y.of("bkGilt")
    const R = p.radius
    const turn = (p.spin * Math.PI) / 180
    const ring = (k: number, normal: P3, wide: number, deep: number, tone: P3 = OLD_GOLD) => {
      const n = unit(normal)
      const a = unit(cross(Math.abs(n[1]) > 0.95 ? X : UP, n))
      const b = cross(n, a)
      const N = 64
      run(y, Array.from({ length: N + 1 }, (_, i) => { const t = (i / N) * TAU; const d = add(mul(a, Math.cos(t)), b, Math.sin(t)); return { o: mul(d, k), out: d, up: n } }), { from: [-deep / 2, -wide / 2], strips: [[deep / 2, -wide / 2], [deep / 2 + 0.008, wide / 2, "vine"], [-deep / 2, wide / 2], [-deep / 2 - 0.006, -wide / 2, "guilloche"]] }, { smooth: true, tint: tone })
      return { a, b, n }
    }
    const tip = (a: number, t: number): P3 => [Math.sin(a) * Math.cos(turn + t), Math.cos(a), Math.sin(a) * Math.sin(turn + t)]
    ring(R, UP, 0.13, 0.05)
    ring(R * 0.93, tip(Math.PI / 2, 0), 0.075, 0.035)
    ring(R * 0.9, tip(Math.PI / 2, Math.PI / 2), 0.075, 0.035)
    ring(R * 0.84, tip(0.41, 0.6), 0.15, 0.03)
    ring(R * 0.52, tip(0.75, 2.4), 0.05, 0.025)
    ring(R * 0.4, tip(1.1, 4.1), 0.04, 0.022)
    // The axis through it, and the sun with its rays.
    const axis = tip(0.41, 0.6)
    tube(g, [mul(axis, -R * 0.96), mul(axis, R * 0.96)], 0.012, OLD_GOLD, { sides: 6 })
    turned(y.of("libSun"), [0, -0.2, 0], Array.from({ length: 11 }, (_, i): P2 => [Math.sin((i / 10) * Math.PI) * 0.2, 0.2 - Math.cos((i / 10) * Math.PI) * 0.2]), [1, 1, 1], { sides: 18 })
    for (let i = 0; i < 26; i++) { const t = Math.acos(1 - (2 * (i + 0.5)) / 26); const f = i * 2.39996; const d: P3 = [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)]; tube(g, [mul(d, 0.19), mul(d, i % 2 ? 0.29 : 0.35)], (k) => 0.016 * (1 - k) + 0.002, [1, 1, 1], { sides: 4 }) }
    // Worlds on their rings.
    for (const [k, a, t, f, q, tone] of [[0.52, 0.75, 2.4, 1, 0.075, [0.2, 0.34, 0.5]], [0.4, 1.1, 4.1, 3.6, 0.05, [0.6, 0.22, 0.12]], [0.84, 0.41, 0.6, 2.2, 0.1, [0.52, 0.44, 0.3]]] as [number, number, number, number, number, P3][]) {
      const n = tip(a, t)
      const u = unit(cross(UP, n))
      const o = mul(add(mul(u, Math.cos(f)), cross(n, u), Math.sin(f)), R * k)
      turned(y.of("libGoods"), add(o, UP, -q), Array.from({ length: 9 }, (_, i): P2 => [Math.sin((i / 8) * Math.PI) * q, q - Math.cos((i / 8) * Math.PI) * q]), tone, { sides: 14 })
    }
    for (let i = 0; i < p.count; i++) {
      const a = (i / p.count) * TAU
      const d: P3 = [Math.cos(a), 0, Math.sin(a)]
      const o = add(mul(d, R + 0.13), UP, 0.06)
      tube(g, curve([mul(d, R + 0.02), add(mul(d, R + 0.09), UP, -0.05), o], 6), 0.012, OLD_GOLD, { sides: 5, caps: false })
      taper(y, ctx, o, r, { high: 0.24, thick: 0.017, pan: 0.058, halo: 0.42, size: 0.08 })
      if (i % 3 === 0) acanthus(g, add(mul(d, R - 0.02), UP, -0.3), d, 0.3, 0.16, 0.06, OLD_GOLD, [5, 5])
    }
    // Its crown, four stays, and the chain with a knot of silk.
    const top = R + 0.42
    turned(g, [0, top - 0.24, 0], [[0, 0], [0.07, 0.05], [0.13, 0.13], [0.06, 0.2], [0.1, 0.28], [0.03, 0.36], [0.03, 0.44]], OLD_GOLD, { sides: 16, lobes: 8, depth: 0.12 })
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + turn + Math.PI / 4; const d: P3 = [Math.cos(a), 0, Math.sin(a)]; tube(g, [mul(d, R), add(mul(d, R * 0.5), UP, R * 0.72), [0, top - 0.06, 0]], 0.011, OLD_GOLD, { sides: 5 }) }
    for (let h = top + 0.2, i = 0; h < p.hang; h += 0.115, i++) { const a = i % 2 ? 0 : Math.PI / 2; const side: P3 = [Math.cos(a), 0, Math.sin(a)]; tube(g, Array.from({ length: 9 }, (_, k): P3 => { const t = (k / 8) * TAU; return add([0, h + Math.sin(t) * 0.075, 0], side, Math.cos(t) * 0.036) }), 0.011, mul(OLD_GOLD, 0.7), { sides: 4, caps: false }) }
  })
})
// Books left on the floor, on a stair or against a pier.
const libHeap = defineBuilder(z.object({ piles: z.array(z.object({ at: vec3, count: z.number().int().min(1).max(20), size: num(0.4, 2).default(1), lit: z.boolean().default(false), open: z.boolean().default(false) }).strict()).max(80) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    for (const q of p.piles) {
      const o = q.at as P3
      const h = pile(y, o, q.count, r, { size: q.size, loose: 0.5 })
      if (q.lit) stub(y, ctx, add(o, UP, h + 0.001), r, { high: 0.15, halo: 0.5 })
      else if (q.open) openBook(y, add(o, UP, h + 0.004), r(0, TAU), r, { size: 0.85 })
    }
  })
})
// Loose leaves blown or dropped over the floor.
const libLitter = defineBuilder(z.object({ spots: z.array(z.tuple([coord, coord, coord, num(0.05, 6), z.number().int().min(1).max(60)])).max(40) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => { for (const [x, h, w, R, n] of p.spots) for (let i = 0; i < n; i++) { const [a, q] = [r(0, TAU), Math.sqrt(r()) * R]; paper(y, [x + Math.cos(a) * q, h + 0.004 + i * 0.0004, w + Math.sin(a) * q], r(0, TAU), r, { curl: r(0.01, 0.035), size: r(0.85, 1.1), lit: 0.85 }) } })
})
// Reading stands round the globe and a chart on an easel, for the corners.
const libEasel = defineBuilder(z.object({ cell: z.number().int().min(0).max(2).default(1), size: num(0.3, 4).default(1.6) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("libCase")
    const w = p.size
    const h = w * 0.565
    const lean = 0.16
    const up = unit([0, Math.cos(lean), -Math.sin(lean)])
    const o: P3 = [0, 0.62 + h / 2, 0]
    plate(y.of("libPage"), add(o, cross(X, up), 0.012), X, up, w, h, (u, v) => [(p.cell * 682 + 4 + u * 674) / 2048, 1 - (1604 + (1 - v) * 376) / 2048], [1, 1, 1], [6, 4])
    face(s, add(o, cross(X, up), -0.012), [-1, 0, 0], up, w + 0.08, h + 0.08, mul(NUT, 0.6), r)
    run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ o: add(add(o, X, (a * w) / 2), up, (b * h) / 2), out: cross(X, up), up: unit(add(mul(X, a), up, b)) })), { from: [0, 0], strips: [[0.03, 0.005, "bead"], [0.034, 0.04, "leaf"], [0, 0.05, "plain", NUT]] }, { tint: OLD_GOLD })
    for (const e of both) rod(s, [[e * w * 0.42, 0, 0.16], add([e * w * 0.26, 0, -0.03], UP, h + 0.95)], [0.028, 0.02], mul(NUT, 0.8), { sides: 6 })
    rod(s, [[0, 0, -0.62], [0, h + 0.8, -0.09]], [0.028, 0.02], mul(NUT, 0.7), { sides: 6 })
    block(s, [0, 0.55, 0.1], X, w * 0.95, 0.045, 0.09, RUBBED, r, { skip: "" })
  })
})

// ── The archives ─────────────────────────────────────────────────────────────
// Thyra's own room, older than the library round it: worn stone under a low barrel, ribbed, with ivy in at its lights.
const stone = (s: Soup, at: (u: number, v: number) => P3, nu: number, nv: number, uv: (u: number, v: number) => P2, tone: (u: number, v: number) => P3) => s.sheet(nu, nv, at, uv, tone)
const libArchive = defineBuilder(z.object({ box: z.tuple([coord, coord, coord, coord]), spring: num(1, 6).default(3), lights: z.array(z.tuple([coord, coord, num(0.2, 3), num(0.4, 4)])).max(12).default([]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("libStone")
    const [x0, z0, x1, z1] = p.box
    const [R, cx] = [(x1 - x0) / 2, (x0 + x1) / 2]
    const H = p.spring
    const damp = (a: number, h: number, k: number) => { const n = lumps(a * 0.8, h * 0.8, k); return mul(lerp3([0.46, 0.45, 0.42], [0.86, 0.78, 0.64], n), (0.55 + 0.45 * step(0, 0.8, h)) * (0.75 + 0.5 * lumps(a * 3, h * 3, k + 4))) }
    // Side walls, with the lights let through them.
    for (const e of both) {
      const x = e > 0 ? x1 : x0
      const right: P3 = e > 0 ? Z : [0, 0, -1]
      const holes = p.lights.filter((q) => q[0] * e > 0).map((q) => ({ c: e > 0 ? q[1] - (z0 + z1) / 2 : (z0 + z1) / 2 - q[1], w: q[2], h: q[3] }))
      const half = (z1 - z0) / 2
      const cuts = [-half, half, ...holes.flatMap((h) => [h.c - h.w / 2, h.c + h.w / 2])].sort((a, b) => a - b)
      const o: P3 = [x, 0, (z0 + z1) / 2]
      for (let i = 0; i + 1 < cuts.length; i++) {
        const [a, b] = [cuts[i], cuts[i + 1]]
        const hole = holes.find((h) => Math.abs((a + b) / 2 - h.c) < h.w / 2)
        const n = Math.max(2, Math.round((b - a) / 0.4))
        const strip = (lo: number, hi: (x: number) => number, from = (_: number) => lo) => stone(s, (u, v) => { const q = lerp(a, b, u); return add(add(o, right, q), UP, lerp(from(q), hi(q), v)) }, n, 6, (u, v) => [lerp(a, b, u), lerp(from(lerp(a, b, u)), hi(lerp(a, b, u)), v)], (u, v) => damp(lerp(a, b, u), lerp(from(lerp(a, b, u)), hi(lerp(a, b, u)), v), e * 9))
        if (!hole) { strip(0, () => H + 0.1); continue }
        const sill = 1.75
        const top = (q: number) => sill + hole.h - hole.w / 2 + Math.sqrt(Math.max(0, (hole.w / 2) ** 2 - (q - hole.c) ** 2))
        strip(0, () => sill)
        strip(sill, () => H + 0.1, top)
        const out = cross(right, UP)
        const back = add(add(add(o, right, hole.c), UP, sill), out, -0.3)
        y.of("libSaint").sheet(8, 6, (u, v) => { const q = (u - 0.5) * hole.w; return add(add(back, right, q), UP, v * (top(hole.c + q) - sill)) }, (u, v) => [u, (v * (top(hole.c + (u - 0.5) * hole.w) - sill)) / hole.h], () => [1, 1, 1])
        for (const k of both) s.sheet(1, 4, (u, v) => { const g = add(add(add(o, right, hole.c + (k * hole.w) / 2), UP, lerp(sill, top(hole.c + k * hole.w * 0.5), v)), out, k > 0 ? -0.3 * u : -0.3 * (1 - u)); return g }, (u, v) => [u * 0.3, v], () => [1, 0.94, 0.85])
        s.quad(add(add(add(o, right, hole.c - hole.w / 2), UP, sill), out, 0), add(add(add(o, right, hole.c + hole.w / 2), UP, sill), out, 0), add(add(add(o, right, hole.c + hole.w / 2), UP, sill), out, -0.3), add(add(add(o, right, hole.c - hole.w / 2), UP, sill), out, -0.3), [0, 0], [0.5, 0], [0.5, 0.3], [0, 0.3], [1.1, 1, 0.9])
        run(y, arc(add(add(o, right, hole.c), UP, sill + hole.h - hole.w / 2), right, UP, out, hole.w / 2, { n: 12 }), { from: [0, 0], strips: [[0.06, 0.01, "plain", [0.5, 0.46, 0.4]], [0.08, 0.06, "leaf", [0.5, 0.46, 0.4]], [0, 0.12, "plain", [0.4, 0.37, 0.32]]] }, { smooth: true, stone: [1, 1, 1] })
      }
    }
    // The end wall and the inside of the door's wall.
    for (const e of both) stone(s, (u, v) => { const x = e > 0 ? lerp(x1, x0, u) : lerp(x0, x1, u); const top = H + Math.sqrt(Math.max(0, R * R - (x - cx) ** 2)); const low = e > 0 && Math.abs(x - cx) < 0.9 ? 2.1 + Math.sqrt(Math.max(0, 0.81 - (x - cx) ** 2)) : 0; return [x, lerp(low, top, v), e > 0 ? z1 : z0] }, 32, 8, (u, v) => [u * R * 2, v * 6], (u, v) => damp(u * 6, v * 5, 20 + e))
    // The barrel, its ribs, and stars cut and gilded in it.
    stone(s, (u, v) => { const a = v * Math.PI; return [cx + Math.cos(a) * R, H + Math.sin(a) * R, lerp(z1, z0, u)] }, 8, 18, (u, v) => [u * (z1 - z0), v * Math.PI * R], (u, v) => mul(damp(u * 6, v * 9, 31), 0.8))
    const n = Math.round((z1 - z0) / 1.55)
    for (let i = 0; i <= n; i++) {
      const w = lerp(z0 + 0.12, z1 - 0.12, i / n)
      run(y, arc([cx, H, w], X, UP, Z, R, { n: 22 }), { from: [-0.13, 0.03], strips: [[-0.13, -0.08, "plain", [0.5, 0.45, 0.38]], [-0.06, -0.16, "leaf", [0.55, 0.5, 0.42]], [0.06, -0.16, "vine"], [0.13, -0.08, "leaf", [0.55, 0.5, 0.42]], [0.13, 0.03, "plain", [0.5, 0.45, 0.38]]] }, { smooth: true, stone: [1, 1, 1], tint: OLD_GOLD })
      for (const e of both) acanthus(y.of("bkCarved"), [cx + e * (R - 0.14), H - 0.42, w], [-e, 0, 0], 0.5, 0.34, 0.14, [0.6, 0.54, 0.46], [7, 8])
    }
    for (let i = 0; i < n; i++) for (const a of [0.8, Math.PI / 2, Math.PI - 0.8]) { const d: P3 = [Math.cos(a), Math.sin(a), 0]; medal(y, "sun", add([cx, H, lerp(z0 + 0.12, z1 - 0.12, (i + 0.5) / n)], d, R - 0.02), [Math.sin(a), -Math.cos(a), 0], Z, 0.24, OLD_GOLD) }
    // Flags hollowed by a path from the door to the table and round it.
    const f = y.of("libStone")
    for (let i = 0, x = x0; x < x1 - 0.05; i++) {
      const w = Math.min(x1 - x, r(0.62, 0.95))
      for (let q = z0 - r(0, 0.5); q < z1 - 0.02;) {
        const l = r(0.6, 1.25)
        const [a, b] = [Math.max(z0, q), Math.min(z1, q + l)]
        q += l
        if (b - a < 0.05) continue
        const tone = mul(lerp3([0.44, 0.42, 0.38], [0.82, 0.74, 0.6], r()), r(0.8, 1.1))
        const [u0, v0] = [r(0, 4), r(0, 4)]
        const low = (px: number, pz: number) => { const path = Math.exp(-(((px + 0.9) / 0.6) ** 2)); return 0.004 - 0.01 * path * lumps(px * 2, pz * 2) }
        f.sheet(4, 4, (u, v) => { const [px, pz] = [lerp(x + 0.005, x + w - 0.005, u), lerp(b - 0.005, a + 0.005, v)]; return [px, low(px, pz), pz] }, (u, v) => [u0 + u * w, v0 + v * (b - a)], (u, v) => { const [px, pz] = [lerp(x, x + w, u), lerp(b, a, v)]; const e = Math.min(u, 1 - u, v, 1 - v); const wall = Math.min(px - x0, x1 - px, pz - z0, z1 - pz); return mul(tone, (0.6 + 0.4 * step(0, 0.12, e)) * (0.45 + 0.55 * step(0.2, 0.9, wall)) * (1 + 0.35 * Math.exp(-(((px + 0.9) / 0.5) ** 2)))) })
      }
      x += w
    }
    f.quad([x0, -0.02, z1], [x1, -0.02, z1], [x1, -0.02, z0], [x0, -0.02, z0], [0, 0], [6, 0], [6, 6], [0, 6], [0.06, 0.055, 0.05])
  })
})
// The locked cabinet: walnut and silvered iron, warded glass, and Drakovan things on blue silk that light it from within.
const libCabinet = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    // Its front faces -x. The frame below turns it to face +z.
    const s = y.of("libCase")
    const [l, d, h0, h1] = [1.6, 0.6, 0.85, 2.1]
    const t = (q: P3): P3 => [-q[2], q[1], q[0]]
    const right: P3 = t(X)
    const out: P3 = t(Z)
    const at = (x: number, h: number, w: number) => t([x, h, w])
    block(s, [0, 0, 0], right, l, h0, d, mul(NUT, 0.62), r)
    for (const e of [-0.27, 0.27]) {
      run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ o: at(e * l * 0.93 + a * 0.32, 0.44 + b * 0.28, d / 2), out, up: unit(add(mul(right, a), UP, b)) })), { from: [0, 0], strips: [[0.02, 0.005, "bead"], [0.026, 0.03, "leaf"], [0, 0.045, "plain", NUT]] })
      carving(y, "sun", at(e * l * 0.93, 0.44, d / 2 + 0.01), right, UP, 0.44, 0.44)
    }
    const edge = (h: number, k: number) => { for (const [a, b, o] of [[at(-l / 2, h, d / 2), at(l / 2, h, d / 2), out], [at(l / 2, h, d / 2), at(l / 2, h, -d / 2), right], [at(-l / 2, h, -d / 2), at(-l / 2, h, d / 2), mul(right, -1)]] as [P3, P3, P3][]) run(y, straight(a, b, o), { from: [0, 0], strips: [[0.02 * k, 0.01, "bead"], [0.05 * k, 0.04, "egg"], [0.06 * k, 0.07, "plain", NUT], [-0.02, 0.075, "plain", NUT]] }) }
    edge(h0 - 0.05, 1)
    edge(h1 - 0.02, 1.2)
    block(s, [0, h1, 0], right, l, 0.08, d, mul(NUT, 0.8), r, { skip: "" })
    carving(y, "rinceau", at(0, h1 + 0.24, d / 2 - 0.04), right, UP, 0.9, 0.36)
    for (const x of [-l / 2 + 0.03, 0, l / 2 - 0.03]) for (const w of x ? [d / 2 - 0.03, -d / 2 + 0.03] : [d / 2 - 0.03]) turned(y.of("bkGilt"), at(x, h0, w), [[0.028, 0], [0.028, 0.03], [0.014, 0.05], [0.013, 0.6], [0.02, 0.62], [0.013, 0.64], [0.014, 1.18], [0.028, 1.2], [0.028, 1.25]], OLD_GOLD, { sides: 10 })
    for (const q of [h0 + 0.05, 1.46]) {
      const silk = y.of("libGoods")
      silk.sheet(26, 8, (u, v) => { const [a, b] = [(u - 0.5) * (l - 0.1), (0.5 - v) * (d - 0.1)]; return at(a, q + 0.02 * lumps(a * 7, b * 7, q) + 0.012 * Math.sin(a * 22 + b * 9) ** 2, b) }, (u, v) => [u * l, v * d], (u, v) => mul([0.045, 0.08, 0.2], 0.5 + 1.2 * lumps(u * 11, v * 4, q)))
      if (q > 1) block(s, [0, q - 0.03, 0], right, l - 0.08, 0.025, d - 0.08, mul(NUT, 0.6), r, { skip: "" })
    }
    // Wards on the glass: rings of runes that keep it shut.
    for (const e of [-1, 1]) {
      const c = at(e * 0.385, 1.5, d / 2 + 0.012)
      for (const k of [0.27, 0.215]) tube(y.of("libWard"), Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * TAU; return add(add(c, right, Math.cos(a) * k), UP, Math.sin(a) * k) }), 0.0035, [1, 1, 1], { sides: 4, caps: false })
      for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; const o = add(add(c, right, Math.cos(a) * 0.243), UP, Math.sin(a) * 0.243); const g = unit(add(mul(right, Math.cos(a + (i % 3))), UP, Math.sin(a + (i % 3)))); tube(y.of("libWard"), [add(o, g, -0.016), o, add(add(o, g, 0.014), cross(out, g), i % 2 ? 0.012 : -0.01)], 0.003, [1, 1, 1], { sides: 3 }) }
    }
    plate(y.of("libPane"), at(0, 1.48, d / 2 + 0.005), right, UP, l - 0.08, 1.2, (u, v) => [u, v], [1, 1, 1])
    for (const e of both) plate(y.of("libPane"), at(e * (l / 2 - 0.01), 1.48, 0), e > 0 ? mul(out, -1) : out, UP, d - 0.06, 1.2, (u, v) => [u, v], [1, 1, 1])
    face(s, at(0, 1.48, -d / 2 + 0.02), right, UP, l, 1.25, mul(EBONY, 0.6), r)
    // What is in it: a crown, a horned mask, a dagger, a sealed roll and a jar of stars.
    const g = y.of("bkGilt")
    const crown = at(-0.45, h0 + 0.09, 0)
    turned(g, crown, [[0.11, 0], [0.118, 0.01], [0.114, 0.05], [0.118, 0.06], [0.11, 0.06]], [1, 1, 1], { sides: 28 })
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const c: P3 = [Math.cos(a), 0, Math.sin(a)]; tube(g, [add(add(crown, UP, 0.05), c, 0.114), add(add(crown, UP, i % 2 ? 0.12 : 0.17), c, 0.13)], (f) => 0.017 * (1 - f) + 0.002, [1, 1, 1], { sides: 5 }); turned(y.of("libWard"), add(add(crown, UP, 0.03), c, 0.118), [[0.011, 0], [0.006, 0.007], [0, 0.009]], [1, 1, 1], { axis: c, sides: 6 }) }
    const mask = at(0.42, 1.72, -0.06)
    y.of("libGoods").sheet(16, 16, (u, v) => { const a = (u - 0.5) * 2.6; const q = 0.105 * Math.sqrt(Math.max(0, 1 - ((v - 0.45) * 1.75) ** 2)); const nose = 0.045 * Math.exp(-((a / 0.22) ** 2)) * Math.exp(-(((v - 0.42) / 0.16) ** 2)); const eye = 0.026 * (Math.exp(-(((a - 0.5) / 0.22) ** 2) - ((v - 0.6) / 0.06) ** 2) + Math.exp(-(((a + 0.5) / 0.22) ** 2) - ((v - 0.6) / 0.06) ** 2)); const k = q + nose - eye; return add(add(add(mask, right, Math.sin(a) * k), UP, (v - 0.5) * 0.32), out, Math.cos(a) * k) }, (u, v) => [u, v], (u, v) => mul([0.2, 0.17, 0.14], 0.6 + 0.8 * lumps(u * 5, v * 5)))
    for (const e of both) tube(y.of("libGoods"), curve([add(add(mask, right, e * 0.06), UP, 0.11), add(add(mask, right, e * 0.17), UP, 0.19), add(add(add(mask, right, e * 0.19), UP, 0.33), out, 0.06)], 9), (f) => 0.026 * (1 - f) + 0.003, [0.34, 0.26, 0.18], { sides: 8 })
    const blade = at(-0.42, 1.56, 0.04)
    tube(y.of("bkGilt"), [add(blade, right, -0.24), add(blade, right, 0.1)], (f) => [0.028 * Math.min(1, f * 4 + 0.05), 0.005], [0.9, 0.9, 0.95], { sides: 6, across: out })
    tube(g, [add(add(blade, right, 0.1), out, -0.07), add(add(blade, right, 0.1), out, 0.07)], 0.011, [1, 1, 1], { sides: 6 })
    tube(y.of("libGoods"), [add(blade, right, 0.1), add(blade, right, 0.24)], (f) => 0.014 + 0.004 * Math.sin(f * 20), [0.16, 0.03, 0.03], { sides: 8 })
    for (let i = 0; i < 4; i++) { const c = at(0.08 + i * 0.05, h0 + 0.1 + (i === 3 ? 0.045 : 0), 0.08 - i * 0.02); scroll(y.of("libGoods"), add(c, out, 0.13), add(c, out, -0.15), 0.024, r, 10) }
    pile(y, at(0.05, 1.48, -0.04), 3, r, { size: 0.8, yaw: Math.PI / 2, loose: 0.15 })
    // The lock.
    turned(g, at(0, 1.3, d / 2), [[0.05, 0], [0.052, 0.014], [0.03, 0.02], [0.018, 0.034], [0, 0.036]], [1, 1, 1], { axis: out, sides: 18 })
  })
})
void balustrade; void sub

export const LIBRARY_FITTINGS = { libTable, libLectern, libDesk, libChair, libBench, libWing, libArmillary, libHeap, libLitter, libEasel, libArchive, libCabinet }
