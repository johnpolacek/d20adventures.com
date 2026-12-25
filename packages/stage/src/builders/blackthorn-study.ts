import { z } from "zod"
import { M4, TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { acanthus, around, arc, archWindow, type Canvas, CANVAS, carving, drop, FILLET, type Frame, LEAF, medal, pilaster, plate, type Profile, run, slab, spandrel, straight, taper, within } from "./blackthorn-kit"
import { foil, glowOn, ringed, scroll, spray, warmed, yard } from "./blackthorn-house"
import { add, lerp, lerp3, mul, type P2, type P3, turned, unit, UP } from "./fair"
import { block, face, lathe, openBook, paper, pile, quill, rod, scroll as rolled, shelfCase, shelve, stub, tome } from "./library-books"
import { type BuildCtx, defineBuilder, num } from "./types"
import { held, hold } from "./wild"
import { cross, curve, flame, framed, lumps, step, tube, type Yard } from "./wyrmhall-kit"

// Thaddeus Blackthorn's study, as Opus 5.6 builds it: red mahogany panelled to the cornice, two tall windows with the
// moon in them, a gilt landscape between, and a desk that stands on its own carpet. Everything solid keeps the set's own
// footprint through `as`. Dressed by asset-library/alternatives/blackthorn-study.ts. The mouldings are the mansion's
// (blackthorn-kit.ts, blackthorn-house.ts) and the books are the Old Grand Library's (library-books.ts).

// ── Tones ────────────────────────────────────────────────────────────────────
const RED: P3 = [0.156, 0.088, 0.056]
const GLOSS: P3 = [0.236, 0.112, 0.062]
// Carving left in the wood, and leaf laid on it.
const CUT: P3 = [0.25, 0.138, 0.08]
const LAID: P3 = [1.2, 0.78, 0.32]
const OLD: P3 = [0.78, 0.66, 0.44]
const SILVER: P3 = [0.78, 0.9, 1.05]
const NAVY: P3 = [0.028, 0.05, 0.082]
const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const DOWN: P3 = [0, -1, 0]
const LEAD: P3 = [0.05, 0.052, 0.058]
const both = [-1, 1] as const
const near = (d: number, reach: number) => Math.exp(-((d / reach) ** 2))
const [WIDE, LONG, TALL] = [4.5, 8.4, 4.6]

// ── Panelling ────────────────────────────────────────────────────────────────
// One wall in its own frame: `o` is the foot of its left end as it is seen from the room.
interface Side { y: Yard; r: Rand; o: P3; right: P3; long: number; lamps: P2[] }
const on = (s: Side, x: number, h: number, f = 0): P3 => add(add(add(s.o, s.right, x), UP, h), cross(s.right, UP), f)
const grain = (s: Side, tone: P3, x: number, h: number): P3 => warmed(mul(tone, (0.55 + 0.62 * lumps(x * 0.9 + s.o[0] + 7, h * 0.8, s.o[2])) * (0.6 + 0.4 * step(0, 0.7, h)) * (1 - 0.45 * step(3.2, 4.5, h))), x, h, s.lamps, 0.62, 1.5)
const wood = (k: number, tone: P3 = RED): P3 => mul(tone, k)
// Wood mouldings with one gilt bead in them.
const FRAME: Profile = { from: [0, 0.012], strips: [[0.016, 0.004, "plain", wood(0.7)], [0.03, 0.018, "plain", wood(1.5)], [0.034, 0.034, "bead"], [0.05, 0.046, "plain", wood(1.25)], [0.054, 0.066, "plain", wood(1.7)], [0.034, 0.086, "plain", wood(0.8)], [0, 0.092, "plain", wood(0.4)]] }
const PLAIN: Profile = { from: [0, 0.008], strips: [[0.012, 0.002, "plain", wood(0.6)], [0.024, 0.014, "plain", wood(1.5)], [0.026, 0.03, "plain", wood(1.2)], [0.012, 0.042, "plain", wood(0.7)], [0, 0.046, "plain", wood(0.4)]] }
const RAISED: Profile = { from: [0.02, 0], strips: [[0.018, 0.004, "plain", wood(1.7)], [0.003, 0.05, "plain", wood(0.8)]] }
const GILDED: Profile = { from: [0, 0], strips: [[0.016, 0.002], [0.026, 0.02, "bead"], [0.03, 0.03, "plain", wood(0.6)], [0.062, 0.07, "leaf"], [0.066, 0.078, "plain", wood(1.4)], [0.05, 0.1, "plain", wood(1)], [0, 0.108, "plain", wood(0.4)]] }
const white: P3 = [1, 1, 1]

// A panel in its frame, its middle standing forward of its edges.
function panel(s: Side, x0: number, x1: number, h0: number, h1: number, { p = FRAME, tone = RED, raised = true, corners = false }: { p?: Profile; tone?: P3; raised?: boolean; corners?: boolean } = {}) {
  const [w, h, mx, mh] = [x1 - x0, h1 - h0, (x0 + x1) / 2, (h0 + h1) / 2]
  const c = on(s, mx, mh, 0.004)
  const inset = Math.min(0.13, w * 0.16)
  run(s.y, around(c, s.right, UP, w - 0.15, h - 0.15), p, { stone: white })
  if (raised) {
    const [a, b] = [w - 0.15 - inset * 2, h - 0.15 - inset * 2]
    face(s.y.of("bsWood"), on(s, mx, mh, 0.024), s.right, UP, a, b, (u, v) => grain(s, tone, mx + (u - 0.5) * a, mh + (v - 0.5) * b), s.r, { cells: [Math.max(2, Math.ceil(a * 3)), Math.max(2, Math.ceil(b * 3))], across: false })
    run(s.y, around(on(s, mx, mh, 0.004), s.right, UP, a, b), RAISED, { stone: white })
  }
  if (corners) for (const i of both) for (const j of both) {
    const q = on(s, mx + i * (w / 2 - 0.15), mh + j * (h / 2 - 0.15), 0.03)
    const out = cross(s.right, UP)
    spray(s.y.of("bkGilt"), q, out, unit(add(mul(s.right, -i), UP, -j)), 0.17, OLD, 1)
    scroll(s.y, q, s.right, UP, 0.2, i > 0 ? -1.57 + j * 0.3 : 1.57 - j * 0.3, i * j * 0.7, OLD, 0.007)
  }
}
// The wall behind the panels, from `x0` to `x1`.
const back = (s: Side, x0: number, x1: number, h0: number, h1: number, k = 0.62) => face(s.y.of("bsWood"), on(s, (x0 + x1) / 2, (h0 + h1) / 2, 0), s.right, UP, x1 - x0, h1 - h0, (u, v) => mul(grain(s, RED, lerp(x0, x1, u), lerp(h0, h1, v)), k), s.r, { cells: [Math.max(1, Math.ceil((x1 - x0) * 2.5)), Math.max(1, Math.ceil((h1 - h0) * 2.5))], across: false })
const [DADO, HEAD] = [0.98, 3.5]
function skirting(s: Side, x0: number, x1: number) {
  const out = cross(s.right, UP)
  run(s.y, straight(on(s, x0, 0), on(s, x1, 0), out), { from: [0.05, 0], strips: [[0.05, 0.13, "plain", wood(0.55)], [0.042, 0.15, "plain", wood(1.6)], [0.03, 0.17, "bead"], [0.026, 0.2, "plain", wood(1.1)], [0, 0.22, "plain", wood(0.6)]] }, { stone: white })
}
function rail(s: Side, x0: number, x1: number, h = DADO) {
  const out = cross(s.right, UP)
  run(s.y, straight(on(s, x0, h - 0.13), on(s, x1, h - 0.13), out), { from: [0, 0], strips: [[0.018, 0.008, "plain", wood(0.8)], [0.026, 0.03, "bead"], [0.028, 0.07, "plain", wood(1.1)], [0.05, 0.084, "plain", wood(0.9)], [0.07, 0.11, "plain", wood(1.6)], [0.074, 0.135, "plain", wood(1.9)], [-0.02, 0.14, "plain", wood(1.4)]] }, { stone: white })
}
// Panels over a dado, `x0` to `x1`, each as near `every` wide as it goes.
function stretch(s: Side, x0: number, x1: number, { every = 1.1, low = true, high = true, skirt = true, corners = false }: { every?: number; low?: boolean; high?: boolean; skirt?: boolean; corners?: boolean } = {}) {
  back(s, x0, x1, 0, TALL - 0.55)
  if (skirt) skirting(s, x0, x1)
  if (low || high) rail(s, x0, x1)
  const n = Math.max(1, Math.round((x1 - x0) / every))
  for (let i = 0; i < n; i++) {
    const [a, b] = [lerp(x0, x1, i / n) + 0.03, lerp(x0, x1, (i + 1) / n) - 0.03]
    if (low) panel(s, a, b, 0.22, DADO - 0.12, { p: PLAIN })
    if (high) panel(s, a, b, DADO + 0.05, HEAD - 0.02, { corners })
  }
}
// The head of a wall: a carved and gilded frieze and a deep cornice over it.
function crown(s: Side) {
  const out = cross(s.right, UP)
  const line = (h: number, p: Profile) => run(s.y, straight(on(s, 0, h), on(s, s.long, h), out), p, { stone: white })
  line(HEAD, { from: [0, 0], strips: [[0.02, 0.008, "plain", wood(0.8)], [0.032, 0.035, "bead"], [0.034, 0.075, "plain", wood(1.1)], [0.06, 0.1, "leaf"], [0.07, 0.115, "plain", wood(1.7)], [0.05, 0.13, "plain", wood(1)], [0.02, 0.135, "plain", wood(0.6)]] })
  const n = Math.max(1, Math.round(s.long / 0.94))
  for (let i = 0; i < n; i++) {
    carving(s.y, "frieze", on(s, ((i + 0.5) / n) * s.long, HEAD + 0.255, 0.022), s.right, UP, s.long / n, 0.22, CUT)
    if (i) medal(s.y, "rose", on(s, (i / n) * s.long, HEAD + 0.255, 0.034), s.right, UP, 0.1, mul(OLD, 0.9))
  }
  line(HEAD + 0.375, { from: [0.02, 0], strips: [[0.034, 0.012], [0.046, 0.04, "bead"], [0.05, 0.075, "plain", wood(1.2)], [0.1, 0.12, "egg", wood(1.4)], [0.105, 0.13, "plain", wood(0.8)], [0.2, 0.15, "plain", wood(0.4)], [0.21, 0.2, "plain", wood(1.3)], [0.225, 0.215], [0.235, 0.25, "guilloche"], [0.24, 0.27, "plain", wood(1.5)], [0.33, 0.37, "leaf", wood(1.5)], [0.345, 0.39], [0.36, 0.44, "plain", wood(1.4)], [0.36, 0.46, "plain", wood(1.8)], [0.3, 0.725, "plain", wood(0.45)]] })
}
// A flat post with a length of gilt carving up its face.
function post(s: Side, x: number, w = 0.3) {
  pilaster(s.y, on(s, x, 0), s.right, w, HEAD + 0.01, { deep: 0.1, foot: DADO, cap: 0.34, tone: wood(1.05), of: "bsWood", strip: false })
  const [foot, head] = [DADO + 0.2, HEAD - 0.41]
  const c = on(s, x, (foot + head) / 2, 0.106)
  const tall = head - foot
  carving(s.y, "strip", c, s.right, UP, w * 0.56, tall - 0.06, mul(lerp3(CUT, OLD, 0.3), 1))
  run(s.y, around(c, s.right, UP, w * 0.6, tall), { from: [0, 0], strips: [[0.01, 0.003, "plain", wood(1.4)], [0.014, 0.012, "bead"], [0.008, 0.024, "plain", wood(0.7)], [0, 0.026, "plain", wood(0.4)]] }, { stone: white })
}
// A picture in a deep gilt frame, hung a little forward.
const GRAND: Profile = { from: [0, 0], strips: [[0.012, 0], [0.02, 0.018, "bead"], [0.034, 0.024], [0.06, 0.06, "leaf"], [0.066, 0.068], [0.045, 0.08, "bead"], [0.045, 0.086], [0.06, 0.138, "vine"], [0.064, 0.145], [0.092, 0.168, "laurel"], [0.1, 0.176], [0.1, 0.216, "egg"], [0.09, 0.222], [0.03, 0.246, "leaf"], [0, 0.25]] }
const SMALL: Profile = { from: [0, 0], strips: [[0.012, 0.002], [0.018, 0.014, "bead"], [0.036, 0.04, "leaf"], [0.042, 0.052], [0.03, 0.074, "egg"], [0, 0.082]] }
function picture(s: Side, what: Canvas, x: number, h: number, w: number, tall: number, { grand = false, tone = 0.9, cool = 0, crop = [0, 0, 1, 1] as number[] } = {}) {
  const out = cross(s.right, UP)
  const m = on(s, x, h, 0.055)
  const uv = within(CANVAS[what])
  plate(s.y.of("bkCanvas"), m, s.right, UP, w, tall, (u, v) => uv(lerp(crop[0], crop[2], u), lerp(crop[1], crop[3], v)), [tone * (1 - 0.42 * cool), tone * (1 - 0.18 * cool), tone * (1 + 0.5 * cool)])
  const edge = grand ? 0.24 : 0.08
  plate(s.y.of("bsWood"), on(s, x, h, 0.03), s.right, UP, w + edge * 2, tall + edge * 2, (u, v) => [v, u], wood(0.3))
  run(s.y, around(m, s.right, UP, w, tall), grand ? GRAND : SMALL, { tint: OLD })
  if (!grand) return
  const g = s.y.of("bkGilt")
  for (const i of both) for (const j of both) {
    const q = add(add(add(m, s.right, i * (w / 2 + 0.12)), UP, j * (tall / 2 + 0.12)), out, 0.07)
    turned(g, q, [[0.13, 0], [0.12, 0.03], [0.07, 0.035], [0.08, 0.055], [0.04, 0.07], [0, 0.06]], OLD, { sides: 24, axis: out, lobes: 8, depth: 0.22 })
    spray(g, q, out, unit(add(mul(s.right, -i), UP, 0)), 0.24, OLD, 1)
    spray(g, q, out, [0, -j, 0], 0.24, OLD, 1)
  }
}
// The crest over the great picture: a sun in a broken pediment of scrolls and leaves.
function crest(s: Side, x: number, h: number, k = 1) {
  const out = cross(s.right, UP)
  const g = s.y.of("bkGilt")
  const at = (a: number, b: number, f = 0.1) => on(s, x + a * k, h + b * k, f)
  medal(s.y, "sun", at(0, 0.16, 0.15), s.right, UP, 0.15 * k, OLD)
  turned(g, at(0, 0.16, 0.1), ([[0.16, 0], [0.17, 0.02], [0.155, 0.045], [0.14, 0.04]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), OLD, { sides: 28, axis: out })
  spray(g, at(0, 0.28), out, UP, 0.24 * k, OLD, 2)
  for (const i of both) {
    tube(g, curve([at(i * 0.68, -0.02), at(i * 0.6, 0.1), at(i * 0.42, 0.13), at(i * 0.27, 0.24), at(i * 0.2, 0.37), at(i * 0.27, 0.44), at(i * 0.34, 0.39), at(i * 0.31, 0.33), at(i * 0.27, 0.35)], 30), (f) => [0.034 * k * (1.1 - 0.5 * f), 0.03 * k], OLD, { sides: 7, across: out })
    foil(g, at(i * 0.17, 0.08), out, unit(add(mul(s.right, i), UP, 0.12)), 0.44 * k, 0.16 * k, OLD, i * -0.12)
    foil(g, at(i * 0.42, 0.14), out, unit(add(mul(s.right, i), UP, 0.9)), 0.22 * k, 0.1 * k, OLD, i * 0.2)
    foil(g, at(i * 0.24, 0.3), out, unit(add(mul(s.right, i * 0.6), UP, 1)), 0.18 * k, 0.09 * k, OLD, i * 0.3)
    foil(g, at(i * 0.55, 0.02), out, mul(s.right, i), 0.28 * k, 0.1 * k, OLD, i * 0.25)
  }
}

// ── Lights ───────────────────────────────────────────────────────────────────
// A standing branch of candles: a turned stem wound with leaves, and arms that roll out of it.
function candelabrum(y: Yard, ctx: BuildCtx, o: P3, H: number, r: Rand, { arms = 5, reach = 0.17, tone = OLD }: { arms?: number; reach?: number; tone?: P3 } = {}) {
  const g = y.of("bkGilt")
  const k = H / 0.9
  turned(g, o, ([[0.1, 0], [0.105, 0.014], [0.085, 0.03], [0.09, 0.044], [0.05, 0.07], [0.028, 0.1], [0.036, 0.13], [0.056, 0.17], [0.04, 0.21], [0.02, 0.24], [0.026, 0.27], [0.018, 0.3], [0.022, 0.42], [0.034, 0.46], [0.02, 0.5], [0.018, 0.6], [0.04, 0.64], [0.046, 0.68], [0.024, 0.72], [0.016, 0.78]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), (f, a) => mul(tone, 0.7 + 0.35 * Math.abs(Math.sin(a * TAU * 3 + f * 14))), { sides: 16, lobes: 8, depth: 0.08 })
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; const d: P3 = [Math.cos(a), 0, Math.sin(a)]; const p = (q: number, h: number) => add(add(o, d, q * k), UP, h * k); tube(g, curve([p(0.05, 0.09), p(0.09, 0.07), p(0.12, 0.03), p(0.15, 0.03), p(0.14, 0.055), p(0.12, 0.045)], 12), (f) => [0.016 * k * (1.1 - 0.4 * f), 0.013 * k], tone, { sides: 6 }); acanthus(g, p(0.03, 0.08), d, 0.12 * k, 0.07 * k, 0.05 * k, tone, [5, 6]) }
  const hub = add(o, UP, 0.62 * k)
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * TAU + 0.3
    const d: P3 = [Math.cos(a), 0, Math.sin(a)]
    const p = (q: number, h: number) => add(add(hub, d, q * k), UP, h * k)
    const lift = i % 2 ? 0.1 : 0.03
    tube(g, curve([p(0.01, 0.03), p(0.05, -0.06), p(0.12, -0.075), p(reach, -0.01), p(reach, 0.05 + lift)], 14), (f) => 0.0105 * k * (1.2 - 0.45 * f), tone, { sides: 6, caps: false })
    tube(g, curve([p(0.09, -0.07), p(0.13, -0.01), p(0.09, 0.03), p(0.065, 0), p(0.085, -0.012)], 10), (f) => 0.007 * k * (1.1 - f * 0.5), tone, { sides: 5 })
    foil(g, p(0.045, -0.055), unit(add(DOWN, d, 0.5)), d, 0.1 * k, 0.05 * k, tone, 0, [5, 7])
    taper(y, ctx, p(reach, 0.05 + lift), r, { high: 0.15, halo: 0.36, size: 0.062, pan: 0.036 })
  }
  taper(y, ctx, add(o, UP, 0.78 * k), r, { high: 0.17, halo: 0.4, size: 0.066, pan: 0.036 })
}
// Three arms against a wall, before a carved plate.
function bracket(s: Side, ctx: BuildCtx, x: number, h: number, k = 1) {
  const g = s.y.of("bkGilt")
  const out = cross(s.right, UP)
  const at = (a: number, b: number, f: number) => on(s, x + a * k, h + b * k, f * k)
  turned(g, at(0, 0, 0), ([[0.075, 0], [0.08, 0.012], [0.06, 0.024], [0.05, 0.03], [0, 0.045]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), OLD, { sides: 20, axis: out })
  spray(g, at(0, 0.05, 0.01), out, UP, 0.3 * k, OLD, 2)
  spray(g, at(0, -0.05, 0.01), out, DOWN, 0.26 * k, OLD, 1)
  for (const i of [-1, 0, 1]) {
    const lift = i ? 0.02 : 0.1
    tube(g, curve([at(0, -0.02, 0.04), at(i * 0.08, -0.12, 0.12), at(i * 0.17, -0.08, 0.17), at(i * 0.2, lift, i ? 0.17 : 0.22)], 12), (f) => 0.013 * k * (1.2 - 0.5 * f), OLD, { sides: 6, caps: false })
    taper(s.y, ctx, at(i * 0.2, lift, i ? 0.17 : 0.22), s.r, { halo: 0.36, high: 0.15, size: 0.06, pan: 0.038 })
  }
}

// ── The windows ──────────────────────────────────────────────────────────────
const [PANE, SILL, RISE] = [1.2, 0.84, 2.6]
// A curtain drawn off a window. Two hang there: thin grey stuff next the glass, which the moon comes through, and before it
// velvet nearly black. Each meets its fellow at the crown, sweeps out to its band and falls to the floor.
function drape(s: Side, x: number, side: number, half: number, sheer: boolean) {
  const { y, r } = s
  const [top, band] = [HEAD - 0.06, sheer ? 1.3 : 1.12]
  const seed = r(0, 40)
  // Each fold has its own width and its own depth, and runs into the next one as it falls.
  const n = sheer ? 6 : 5
  const lay = (count: number) => { const edges = [0]; const deep: number[] = []; for (let i = 0; i < count; i++) { edges.push(edges[i] + r(0.55, 1.6)); deep.push(r(0.45, 1.15)) } return { edges, deep, count } }
  const [great, small] = [lay(n), lay(n * 3)]
  const fold = ({ edges, deep, count }: ReturnType<typeof lay>, u: number, h: number, wander: number) => {
    const q = Math.min(0.9999, Math.max(0, u + (lumps(u * 3 + seed, h * 0.9) - 0.5) * wander * Math.sin(u * Math.PI))) * edges[count]
    let i = 0
    while (i < count - 1 && q > edges[i + 1]) i++
    const f = (q - edges[i]) / (edges[i + 1] - edges[i])
    return (Math.sin(f * Math.PI) ** 1.1 * 2 - 1) * deep[i]
  }
  const over = (h: number) => Math.min(1, Math.max(0, (h - band) / (top - band)))
  const swept = (h: number) => (h > band ? lerp(0.78, 0.0, step(0, 1, over(h)) ** 1.25) : lerp(0.42, 0.78, step(0.05, band, h) ** 1.8))
  const inner = (h: number) => (sheer ? swept(h) : lerp(0.3 + swept(h) * 0.78, 1, 0.12))
  const tight = (h: number) => 1 - 0.45 * near(h - band, 0.1)
  const ridge = (u: number, h: number) => fold(great, u, h, 0.16) * (0.72 + 0.5 * lumps(u * 5 + seed, h * 1.1)) + 0.34 * fold(small, u, h, 0.1) * step(0.36, 0.7, lumps(u * 6 + seed + 9, h * 1.6)) * (1 + 1.2 * step(top - 0.5, top, h) + 1.3 * near(h - band, 0.42))
  const [off, fall] = sheer ? [0.172, 0.026] : [0.238, 0.058]
  const point = (u: number, v: number): P3 => {
    const h = v * top
    const a = lerp(inner(h) * half * 1.05, half, u ** 0.94)
    // Pulled aside, its cloth swags toward the band, and on the floor it breaks.
    const sag = h > band ? 0.2 * Math.sin(over(h) * Math.PI) * (1 - u) ** 1.3 : 0
    const rest = 0.05 * step(0.16, 0, h) * (0.5 + lumps(u * 5 + seed, 3))
    return on(s, x + side * a, Math.max(0.006, h - sag), off + ridge(u, h) * fall * tight(h) + (sheer ? 0 : 0.075 * near(h - band - 0.2, 0.17) + 0.065 * near(h - band + 0.2, 0.2)) + rest)
  }
  const flip = side > 0 ? (u: number) => u : (u: number) => 1 - u
  y.of(sheer ? "bsSheer" : "bsDrape").sheet(sheer ? 54 : 72, 44, (u, v) => point(flip(u), v), (u, v) => [flip(u) * half * 1.5, v * top], (u0, v) => {
    const [u, h] = [flip(u0), v * top]
    const lit = Math.max(0, 0.5 + 0.5 * ridge(u, h))
    // The day behind it comes through where it is thinnest, all the way down.
    const thin = near(u, sheer ? 0.24 : 0.1) * (0.16 + 0.84 * step(0.1, SILL + 1.1, h))
    if (!sheer) return mul(lerp3([0.017, 0.02, 0.03], [0.17, 0.2, 0.25], thin * 0.6), (0.1 + 1.25 * lit ** 1.4) * (0.72 + 0.28 * step(0, 0.3, h)) * (1 - 0.45 * near(h - band, 0.07)))
    return mul(lerp3([0.017, 0.021, 0.031], [0.72, 0.8, 0.9], thin), 0.16 + 1.05 * lit ** 1.3)
  })
  if (sheer) return
  // Its band, and the tassel on it.
  // It goes right round the cloth, from a rosette on the wall and back to it.
  const [a0, a1] = [inner(band) * half * 1.05, half]
  const out = cross(s.right, UP)
  const g = y.of("bkGilt")
  const by = (a: number, h: number, f: number) => on(s, x + side * a, band + h, f)
  // Two turns of rope, each of three strands, drawn tight into the cloth and hanging lowest where the tassels are.
  for (const [dh, sag, fat] of [[0.022, 0, 0.0085], [-0.016, 0.02, 0.0085]]) {
    const cord = curve([by(a1 + 0.03, 0.12, 0.03), by(a1 + 0.02, 0.1 + dh, off - 0.02), by(lerp(a0, a1, 0.86), 0.055 + dh, off + 0.05), by(lerp(a0, a1, 0.55), 0.012 + dh - sag, off + 0.074), by(lerp(a0, a1, 0.26), -0.012 + dh - sag, off + 0.07), by(a0 + 0.012, -0.018 + dh, off + 0.03), by(a0 + 0.004, -0.012 + dh, off - 0.03), by(lerp(a0, a1, 0.4), 0.02, off - 0.1)], 56)
    for (let k = 0; k < 3; k++) tube(g, cord.map((q, i): P3 => { const a = i * 0.9 + (k / 3) * TAU; return add(add(q, UP, Math.cos(a) * fat), out, Math.sin(a) * fat) }), fat, (f) => mul(OLD, 0.55 + 0.45 * Math.abs(Math.sin(f * 80 + k))), { sides: 5, caps: false })
  }
  turned(g, by(a1 + 0.03, 0.12, 0.004), [[0.045, 0], [0.048, 0.006], [0.03, 0.012], [0.034, 0.018], [0.018, 0.03], [0, 0.034]], OLD, { sides: 14, axis: out })
  for (const [kx, drop2] of [[0.3, 0.1], [0.52, 0.16]]) {
  const knot = by(lerp(a0, a1, kx), -0.03, off + 0.095)
  tube(g, [knot, add(add(knot, UP, -drop2), out, 0.02)], 0.005, OLD, { sides: 5 })
  turned(g, add(add(knot, UP, -0.18 - drop2), out, 0.02), [[0.026, 0], [0.03, 0.02], [0.02, 0.12], [0.012, 0.135], [0.024, 0.15], [0.022, 0.17], [0, 0.185]], (_, a) => mul(OLD, 0.55 + 0.5 * Math.abs(Math.sin(a * TAU * 6))), { sides: 14 })
  }
}
// Stone tracery and leads: two lights under a ring, small panes between.
function tracery(s: Side, x: number, back: number) {
  const m = s.y.of("bsLead")
  const R = PANE / 2
  const spring = SILL + RISE - R
  const at = (a: number, h: number, f = 0.03) => on(s, x + a, h, back + f)
  const top = (a: number) => spring + Math.sqrt(Math.max(0, R * R - a * a))
  const out = cross(s.right, UP)
  const bar = (pts: P3[], k: number, deep = k) => tube(m, pts, [k, deep], LEAD, { sides: 4, caps: false, across: s.right })
  bar([at(0, SILL), at(0, spring + 0.02)], 0.021, 0.03)
  for (const i of both) {
    // Each light is pointed: two arcs that lean together.
    for (const e of both) bar(Array.from({ length: 9 }, (_, k) => { const f = k / 8; const c = i * R / 2; return at(c + e * (R / 2) * Math.cos(f * 1.18) ** 1.1, spring - 0.12 + 0.5 * Math.sin(f * 1.18) * 0.9) }), 0.014, 0.024)
    for (const e of [0.25, 0.75]) bar([at(i * R * e, SILL), at(i * R * e, Math.min(top(R * e), spring + 0.2))], 0.0055)
    bar([at(i * R * 0.5, SILL), at(i * R * 0.5, spring + 0.24)], 0.009)
  }
  tube(m, Array.from({ length: 25 }, (_, k) => { const a = (k / 24) * TAU; return at(Math.cos(a) * 0.15, spring + 0.37 + Math.sin(a) * 0.15) }), [0.014, 0.024], LEAD, { sides: 4, caps: false, across: out })
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4; bar([at(0, spring + 0.37), at(Math.cos(a) * 0.15, spring + 0.37 + Math.sin(a) * 0.15)], 0.006) }
  for (let h = SILL + 0.24, k = 1; h < spring + 0.05; h += 0.24, k++) tube(m, [at(-R, h), at(R, h)], k % 4 ? 0.0055 : 0.013, LEAD, { sides: 4, caps: false, across: UP })
}
function windowBay(s: Side, ctx: BuildCtx, x: number) {
  const { y } = s
  const R = PANE / 2
  const [half, spring] = [0.98, SILL + RISE - R]
  const W = 1.96
  const tone = (k: number) => (a: number, h: number) => mul(grain(s, RED, x + a, h), k)
  for (const i of both) face(y.of("bsWood"), on(s, x + (i * (W / 2 + R)) / 2, spring / 2), s.right, UP, W / 2 - R, spring, (u, v) => tone(0.7)(i * R, v * spring), s.r, { cells: [1, 6], across: false })
  face(y.of("bsWood"), on(s, x, SILL / 2), s.right, UP, PANE, SILL, (u, v) => tone(0.7)(u, v * SILL), s.r, { cells: [3, 2] })
  spandrel(y.of("bsWood"), on(s, x, spring), s.right, UP, W, TALL - 0.55 - spring, R, (a, h) => tone(0.6)(a, spring + h))
  skirting(s, x - W / 2, x + W / 2)
  panel(s, x - 0.62, x + 0.62, 0.2, SILL - 0.1, { p: PLAIN })
  archWindow(y, on(s, x, SILL), s.right, PANE, RISE, { deep: 0.26, bars: [1, 1], open: true, fine: false, pane: "bsPane", trim: { from: [0, 0], strips: [[0.02, 0.004, "plain", wood(1.4)], [0.035, 0.03, "bead"], [0.05, 0.07, "plain", wood(1.5)], [0, 0.09, "plain", wood(0.6)]] }, view: x < WIDE ? [0.02, 0.48] : [0.52, 0.98] })
  block(y.of("bsWood"), on(s, x, SILL - 0.13, 0.035), s.right, PANE + 0.16, 0.1, 0.07, wood(1), s.r, { skip: "" })
  tracery(s, x, -0.26)
  // A pole with a finial at each end, and a carved pelmet over it.
  const out = cross(s.right, UP)
  tube(y.of("bkGilt"), [on(s, x - half, HEAD - 0.05, 0.23), on(s, x + half, HEAD - 0.05, 0.23)], 0.02, OLD, { sides: 8 })
  for (const i of both) { drape(s, x, i, half, true); drape(s, x, i, half, false) }
  block(y.of("bsWood"), on(s, x, HEAD - 0.13, 0.165), s.right, half * 2 + 0.02, 0.135, 0.33, wood(0.95), s.r, { skip: "" })
  run(y, straight(on(s, x - half - 0.01, HEAD - 0.13, 0.332), on(s, x + half + 0.01, HEAD - 0.13, 0.332), out), { from: [0, 0], strips: [[0.012, 0.006, "bead"], [0.012, 0.024], [0.01, 0.1, "leaf"], [0.02, 0.112, "plain", wood(1.7)], [0.02, 0.13, "plain", wood(1.3)]] }, { stone: white })
  void ctx
}

// ── The room ─────────────────────────────────────────────────────────────────
const bsNorth = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y, r) => {
    const lamps: P2[] = [[WIDE - 0.98, 1.85], [WIDE + 0.98, 1.85], [0.55, 2.3], [WIDE * 2 - 0.5, 2.3]]
    const s: Side = { y, r, o: [-WIDE, 0, -LONG], right: X, long: WIDE * 2, lamps }
    const c = WIDE
    // A wall behind the panelling, or the moon finds the gaps in it.
    for (const [x0, x1, h0, h1] of [[-WIDE, -2.95, 0, TALL], [-1.75, 1.75, 0, TALL], [2.95, WIDE, 0, TALL], [-2.95, -1.75, 0, SILL - 0.02], [1.75, 2.95, 0, SILL - 0.02]]) y.of("bsWood").quad([x0, h0, -LONG - 0.03], [x1, h0, -LONG - 0.03], [x1, h1, -LONG - 0.03], [x0, h1, -LONG - 0.03], [0, 0], [1, 0], [1, 1], [0, 1], wood(0.2))
    // And its outer face, or a line of light creeps in along the floor.
    for (const [x0, x1, h0, h1] of [[-WIDE - 1, WIDE + 1, -0.4, 1.08], [-WIDE - 1, WIDE + 1, 3.75, 6.6], [-WIDE - 1, -3.02, 1.08, 3.75], [-1.52, 1.52, 1.08, 3.75], [3.02, WIDE + 1, 1.08, 3.75]]) y.of("bsWood").quad([x0, h0, -LONG - 0.5], [x1, h0, -LONG - 0.5], [x1, h1, -LONG - 0.5], [x0, h1, -LONG - 0.5], [0, 0], [1, 0], [1, 1], [0, 1], wood(0.2))
    // The middle, behind the great picture.
    back(s, c - 1.3, c + 1.3, 0, TALL - 0.55, 0.8)
    skirting(s, c - 1.3, c + 1.3)
    rail(s, c - 1.3, c + 1.3)
    panel(s, c - 0.86, c + 0.86, DADO + 0.05, HEAD - 0.02, { p: GILDED, raised: false })
    for (const i of both) panel(s, c + i * 1.0 - 0.13, c + i * 1.0 + 0.13, DADO + 0.05, HEAD - 0.02, { p: PLAIN, raised: false })
    picture(s, "pool", c, 2.2, 0.98, 1.24, { grand: true, crop: [0.01, 0.1, 0.99, 0.69], tone: 0.92, cool: 0.35 })
    crest(s, c, 3.04, 0.86)
    for (const i of both) {
      windowBay(s, ctx, c + i * 2.35)
      post(s, c + i * 1.3, 0.3)
      post(s, c + i * 3.42, 0.28)
      stretch(s, i > 0 ? c + 3.4 : 0, i > 0 ? WIDE * 2 : c - 3.4, { every: 1.1 })
      // The walls behind the candles burn gold.
      glowOn(ctx, on(s, c + i * 1.06, 1.95), Z, 1.15, "bhBlaze", 0.02)
      glowOn(ctx, on(s, c + i * 0.98, 1.95), Z, 0.7, "bhGlow", 0.03)
      glowOn(ctx, on(s, c + i * 1.3, 1.9), Z, 0.9, "bhBlaze", 0.12)
    }
    picture(s, "carthage", c - 3.95, 2.83, 0.5, 0.62, { crop: [0.1, 0, 0.9, 1] })
    picture(s, "deer", c + 3.95, 2.72, 0.54, 0.7, { crop: [0.18, 0, 0.82, 1] })
    crown(s)
  })
})
// The trees of the garden, which nobody in the room sees. The moon comes in through them. Only limbs and whole clumps of
// leaf are here, since anything finer falls on the floor as specks.
const bsBoughs = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y, r) => {
    const s = y.of("wyrmIron")
    const bough = (o: P3, d: P3, L: number, w: number, depth: number) => {
      const pts: P3[] = [o]
      let way = d
      for (let i = 0; i < 5; i++) { way = unit(add(way, [r(-0.3, 0.3), r(-0.24, 0.26), r(-0.1, 0.1)])); pts.push(add(pts[i], way, L / 5)) }
      if (depth) tube(s, pts, (f) => w * (1.1 - 0.8 * f), [1, 1, 1], { sides: 4, caps: false })
      if (depth) for (let i = 1; i < 6; i++) bough(pts[i], unit(add(way, [r(-1, 1), r(-0.7, 0.9), 0])), L * r(0.4, 0.62), w * 0.55, depth - 1)
      else {
        const c = pts[3]
        const [seed, q] = [r(0, 40), r(0.07, 0.17)]
        const edge = (k: number): P3 => { const a = (k / 9) * TAU; return add(c, [Math.cos(a) * q * 1.5, Math.sin(a) * q, 0], 0.55 + 0.9 * lumps(Math.cos(a) * 2 + seed, Math.sin(a) * 2)) }
        for (let k = 0; k < 9; k++) s.tri(c, edge(k), edge(k + 1), [0, 0], [0, 0.1], [0.1, 0], [1, 1, 1])
      }
    }
    for (const [x, h, d] of [[-4.6, 2.2, 1], [-4.4, 3.3, 1], [0.1, 2.7, -1], [0.3, 2.4, 1], [0.2, 3.5, 1], [4.8, 2.9, -1], [-4.5, 2.8, 1], [0.1, 3.1, -1], [4.7, 2.3, -1], [4.8, 3.6, -1]] as P3[]) bough([x, h, 0], unit([d, r(-0.1, 0.25), 0]), 2.5, 0.05, 2)
  })
})
const bsSide = defineBuilder(z.object({ side: z.union([z.literal(-1), z.literal(1)]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const west = p.side < 0
    // West runs from the door to the windows, east the other way.
    const lamps: P2[] = west ? [[7.3, 2.55], [0.85, 2.3]] : [[0.66, 2.2], [7.55, 2.3], [2.9, 2.3], [6.7, 2.3]]
    const s: Side = { y, r, o: west ? [-WIDE, 0, 0] : [WIDE, 0, -LONG], right: west ? [0, 0, -1] : Z, long: LONG, lamps }
    if (west) {
      // Behind the case the wall is hidden to its shoulder.
      stretch(s, 0, 1.45, { every: 0.75 })
      stretch(s, 1.45, 6.95, { low: false, high: false, skirt: false })
      for (const [a, b] of [[1.6, 3.3], [3.36, 5.04], [5.1, 6.8]]) panel(s, a, b, 3.18, HEAD - 0.02, { p: PLAIN })
      stretch(s, 6.95, LONG, { every: 0.75 })
      post(s, 1.45, 0.26)
      post(s, 6.95, 0.26)
      picture(s, "pool", 0.74, 2.2, 0.62, 0.86, { crop: [0, 0.25, 1, 0.92] })
      bracket(s, ctx, 7.5, 2.42)
    } else {
      stretch(s, 0, 0.95, { every: 0.95 })
      stretch(s, 0.95, 2.7, { every: 1.75, high: false })
      stretch(s, 2.7, 3.55, { every: 0.85 })
      stretch(s, 6.05, LONG, { every: 1.1 })
      back(s, 3.55, 6.05, 2.3, TALL - 0.55)
      post(s, 0.98, 0.26)
      post(s, 2.72, 0.26)
      post(s, 3.52, 0.26)
      post(s, 6.08, 0.26)
      bracket(s, ctx, 0.62, 2.1)
      bracket(s, ctx, 3.12, 2.25, 0.9)
      bracket(s, ctx, 6.46, 2.25, 0.9)
      picture(s, "cave", 7.35, 2.3, 0.78, 1.16, { crop: [0, 0.1, 1, 0.82] })
      crest(s, 7.35, 2.92, 0.5)
    }
    crown(s)
  })
})
// The way in, and its door standing open on the passage.
const bsSouth = defineBuilder(z.object({ door: num(-10, 10), width: num(0.5, 3), height: num(1, 4) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s: Side = { y, r, o: [WIDE, 0, 0], right: [-1, 0, 0], long: WIDE * 2, lamps: [] }
    const c = WIDE - p.door
    const [w, h] = [p.width / 2, p.height]
    stretch(s, 0, c - w - 0.2, { every: 1.2 })
    if (c + w + 0.2 < WIDE * 2 - 0.2) stretch(s, c + w + 0.2, WIDE * 2, { every: 1.2 })
    back(s, c - w - 0.2, c + w + 0.2, h, TALL - 0.55)
    for (const i of both) back(s, i > 0 ? c + w : c - w - 0.2, i > 0 ? c + w + 0.2 : c - w, 0, h)
    ringed(y, [on(s, c + w, 0), on(s, c + w, h), on(s, c - w, h), on(s, c - w, 0)], [0, 0, -1], { from: [0, 0], strips: [[0.05, 0.004, "plain", wood(1)], [0.05, 0.03, "plain", wood(1.4)], [0.064, 0.05, "bead"], [0.07, 0.12, "plain", wood(1.3)], [0.09, 0.14, "leaf"], [0.09, 0.17, "plain", wood(1.6)], [0, 0.19, "plain", wood(0.6)]] }, { stone: white }, true)
    carving(y, "rinceau", on(s, c, h + 0.52, 0.03), s.right, UP, 1.3, 0.46, OLD)
    for (const [x, what, wide, tall] of [[1.3, "deer", 1.15, 0.78], [3.7, "wolf", 1.2, 0.82]] as const) picture(s, what, x, 2.25, wide, tall)
    // The passage beyond is dark.
    for (const i of both) face(y.of("bsWood"), [p.door + i * w, h / 2, 0.3], [0, 0, i], UP, 0.62, h, wood(0.25), r)
    face(y.of("bsWood"), [p.door, h, 0.3], X, Z, w * 2, 0.62, wood(0.2), r)
    // Its leaf, swung into the room.
    const hinge: P3 = [p.door - w - 0.008, 0, 0.55]
    const way = unit([0.342, 0, -0.94])
    for (const e of both) {
      const right = mul(way, e)
      const out = cross(right, UP)
      const q: Side = { y, r, o: add(add(hinge, way, e > 0 ? 0 : w * 1.95), out, 0.024), right, long: w * 1.95, lamps: [] }
      face(y.of("bsWood"), on(q, w * 0.975, h / 2), right, UP, w * 1.95, h, wood(1.1), r, { cells: [2, 4], across: false })
      panel(q, 0.06, w * 1.95 - 0.06, 0.12, 0.9, { p: PLAIN })
      panel(q, 0.06, w * 1.95 - 0.06, 1.02, h - 0.08, {})
      turned(y.of("bkGilt"), on(q, e > 0 ? w * 1.95 - 0.06 : 0.06, 1, 0), [[0.03, 0], [0.02, 0.008], [0.012, 0.03], [0.026, 0.045], [0.03, 0.06], [0, 0.075]], OLD, { sides: 12, axis: out })
    }
    crown(s)
  })
})
// Beams both ways with a sunk panel and a rose between each.
const bsCeiling = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y, r) => {
    const s = y.of("bsWood")
    face(s, [0, TALL, -LONG / 2], X, Z, WIDE * 2, LONG, wood(0.26), r, { cells: [6, 6] })
    const [xs, zs] = [[-WIDE, -1.5, 1.5, WIDE], [0, -2.8, -5.6, -LONG]]
    const beam = (a: P3, b: P3) => {
      const d = unit([b[0] - a[0], 0, b[2] - a[2]])
      const side = cross(d, UP)
      const [w, deep] = [0.15, 0.2]
      face(s, add(lerp3(a, b, 0.5), UP, -deep), Math.abs(d[0]) > 0.5 ? X : Z, Math.abs(d[0]) > 0.5 ? Z : [-1, 0, 0], Math.hypot(b[0] - a[0], b[2] - a[2]), w * 2, wood(0.5), r)
      for (const i of both) {
        const o = mul(side, i)
        run(y, straight(add(add(a, o, w), UP, -deep), add(add(b, o, w), UP, -deep), o), { from: [0, 0], strips: [[0.012, 0.004, "plain", wood(0.8)], [0.02, 0.03, "bead"], [0.022, 0.07, "plain", wood(0.6)], [0.07, 0.12, "leaf", wood(0.9)], [0.08, 0.16, "plain", wood(0.6)], [0.1, 0.2, "plain", wood(0.35)]] }, { stone: white })
      }
    }
    for (const x of [-1.5, 1.5]) beam([x, TALL, 0], [x, TALL, -LONG])
    for (const q of [-2.8, -5.6]) beam([-WIDE, TALL - 0.004, q], [WIDE, TALL - 0.004, q])
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const c: P3 = [(xs[i] + xs[i + 1]) / 2, TALL - 0.005, (zs[j] + zs[j + 1]) / 2]
      const [w, d] = [xs[i + 1] - xs[i] - 0.9, zs[j] - zs[j + 1] - 0.9]
      run(y, around(c, X, Z, w, d), { from: [0, 0], strips: [[0.016, 0.004, "plain", wood(1)], [0.026, 0.03, "bead"], [0.05, 0.08, "plain", wood(1.2)], [0, 0.1, "plain", wood(0.5)]] }, { stone: white })
      for (const q of both) for (const e of both) spray(y.of("bkGilt"), add(add(add(c, DOWN, 0.02), X, q * (w / 2 - 0.1)), Z, e * (d / 2 - 0.1)), DOWN, unit([-q, 0, -e]), 0.3, mul(OLD, 0.7), 1)
      run(y, around(add(c, DOWN, 0.004), X, Z, w - 0.5, d - 0.5), { from: [0, 0], strips: [[0.01, 0.004, "plain", wood(0.7)], [0.012, 0.016, "bead"], [0, 0.03, "plain", wood(0.4)]] }, { stone: white })
      medal(y, "rose", add(c, DOWN, 0.012), X, Z, 0.3, mul(OLD, 0.7))
    }
  })
})

// ── The carpet ───────────────────────────────────────────────────────────────
// One quarter of it is painted, and it is folded about both its middles. The pile is trodden before the desk.
const bsCarpet = defineBuilder(z.object({ width: num(1, 9), length: num(1, 9), pale: z.array(z.tuple([num(-9, 9), num(-9, 9), num(0, 4), num(0, 4)])).max(12).default([]), dark: z.array(z.tuple([num(-9, 9), num(-9, 9), num(0, 4), num(0, 4), num(0, 1)])).max(12).default([]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("bsCarpet")
    const [w, l] = [p.width / 2, p.length / 2]
    const tone = (x: number, q: number): P3 => {
      let k = 0.72 + 0.4 * lumps(x * 0.9 + 3, q * 0.9, 2) + 0.16 * lumps(x * 6, q * 6, 5)
      for (const [a, b, hx, hz, deep] of p.dark) k *= 1 - deep * (1 - step(0, 0.42, Math.max(Math.abs(x - a) - hx, Math.abs(q - b) - hz)))
      return [k, k, k]
    }
    for (const i of both) for (const j of both) s.sheet(14, 16, (u, v) => {
      const [a, b] = [i > 0 ? u : u - 1, j > 0 ? v : v - 1]
      return [a * w, 0.014 + 0.005 * lumps(a * 3, b * 3, 2), -b * l]
    }, (u, v) => { const [a, b] = [Math.abs(i > 0 ? u : u - 1), Math.abs(j > 0 ? v : v - 1)]; return [1 - a, b] }, (u, v) => { const [a, b] = [Math.abs(i > 0 ? u : u - 1) * w, Math.abs(j > 0 ? v : v - 1) * l]; const inside = (1 - step(w - 0.86, w - 0.8, a)) * (1 - step(l - 0.86, l - 0.8, b)); const k = tone((i > 0 ? u : u - 1) * w, -(j > 0 ? v : v - 1) * l)[0]; return lerp3([k * 1.06, k * 1.16, k * 1.2], [k * 0.74, k * 1.2, k * 1.86], inside) })
    const g = y.of("wyrmDry")
    for (const e of both) for (let i = 0; i < 220; i++) { const x = ((i + 0.5) / 220 - 0.5) * w * 2; const q = e * (l - 0.01); g.tri([x - 0.008, 0.017, q], [x + 0.008, 0.017, q], [x + r(-0.02, 0.02), 0.008, q + e * r(0.06, 0.1)], [0, 0], [0.02, 0], [0, 0.1], mul([0.5, 0.42, 0.3], r(0.6, 1.1))) }
  })
})

// ── The desk ─────────────────────────────────────────────────────────────────
// A swag handle on two bosses.
function handle(y: Yard, o: P3, right: P3, w = 0.12, tone: P3 = OLD) {
  const g = y.of("bkGilt")
  const out = cross(right, UP)
  for (const i of both) { turned(g, add(o, right, (i * w) / 2), [[0.017, 0], [0.018, 0.005], [0.01, 0.01], [0.012, 0.018], [0, 0.024]], tone, { axis: out, sides: 10 }); foil(g, add(add(o, right, (i * w) / 2), out, 0.002), out, unit(add(mul(right, i), UP, 0.25)), 0.05, 0.03, tone, 0, [4, 6]) }
  tube(g, curve([-0.5, -0.36, -0.12, 0.12, 0.36, 0.5].map((f): P3 => add(add(add(o, right, f * w), UP, -0.032 * (1 - (Math.abs(f) * 2) ** 2.4)), out, 0.018 + 0.008 * (1 - Math.abs(f) * 2))), 12), (f) => 0.0045 + 0.004 * Math.sin(f * Math.PI), tone, { sides: 6 })
  foil(g, add(o, out, 0.002), out, UP, 0.045, 0.045, tone, 0, [4, 6])
}
const lockPlate = (y: Yard, o: P3, right: P3, tone: P3 = OLD) => {
  const out = cross(right, UP)
  turned(y.of("bkGilt"), o, [[0.02, 0], [0.021, 0.004], [0.012, 0.007], [0.005, 0.006], [0, 0.002]], tone, { axis: out, sides: 14 })
}
// A flute cut into a post, with a flat left between it and the next: 0 on the flat, 1 at the bottom of it.
const channel = (f: number) => { const q = Math.abs(f - Math.floor(f) - 0.5) / 0.35; return q < 1 ? Math.sqrt(1 - q * q) : 0 }
// The desk's outline from above, drawn in by `q`: straight sides and a round bastion at each corner, fluted if asked.
function outline(L: number, D: number, q: number, h: number, reed = 0): P3[] {
  const R = 0.205
  const [cx, cz] = [L - R, D - R]
  const n = reed ? 84 : 34
  const out: P3[] = []
  for (const [sx, sz, from] of [[1, -1, 0], [-1, -1, 1], [-1, 1, 2], [1, 1, 3]] as const) for (let i = 0; i <= n; i++) {
    const a = (from * 90 - 45 + (180 * i) / n) * (Math.PI / 180)
    const flute = reed ? -reed * channel((i / n) * 7) : 0
    const k = R - q + flute
    out.push([sx * cx + Math.cos(a) * k, h, sz * cz - Math.sin(a) * k])
  }
  return out
}
const HIDES: P3[] = [[0.13, 0.032, 0.024], [0.03, 0.062, 0.04], [0.026, 0.04, 0.078], [0.12, 0.066, 0.034], [0.045, 0.036, 0.034]]
// A bound book lying on `o`: rounded back with raised bands and gilt between, boards with soft edges, and its leaves inside.
function folio(y: Yard, o: P3, yaw: number, w: number, l: number, t: number, tone: P3, r: Rand) {
  const d: P3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const x: P3 = cross(UP, d)
  const at = (a: number, h: number, b: number): P3 => add(add(add(o, x, a), UP, h), d, b)
  const [s, g, leaf] = [y.of("libTome"), y.of("bkGilt"), y.of("libGoods")]
  const [thin, lap] = [0.0045, 0.006]
  const seed = r(0, 30)
  // Its back faces +d. A slice through book and spine together, swept along its length.
  const slice: P2[] = []
  for (const [b, h] of [[-w / 2, 0.0015], [-w / 2 - 0.001, thin * 0.5], [-w / 2, thin], [w / 2 - 0.016, thin]] as P2[]) slice.push([b, h])
  const round = (k: number): P2[] => Array.from({ length: 13 }, (_, i) => { const a = lerp(-0.5, 0.5, i / 12) * Math.PI; return [w / 2 - 0.012 + Math.cos(a) * (0.017 + k), t / 2 + Math.sin(a) * (t / 2 + k * 0.5)] })
  const worn = (q: P3) => mul(tone, 0.72 + 0.6 * lumps(q[0] * 14 + seed, q[1] * 20, q[2] * 14))
  const cover = (h0: number, h1: number) => {
    const ring: P2[] = [[-w / 2 + 0.002, h0], [w / 2 - 0.014, h0], [w / 2 - 0.014, h1], [-w / 2 + 0.002, h1], [-w / 2, (h0 + h1) / 2]]
    for (let i = 0; i < ring.length; i++) { const [a, b] = [ring[i], ring[(i + 1) % ring.length]]; const q = [at(l / 2, a[1], a[0]), at(-l / 2, a[1], a[0]), at(-l / 2, b[1], b[0]), at(l / 2, b[1], b[0])] as const; s.quad(q[1], q[0], q[3], q[2], [l, a[0]], [0, a[0]], [0, b[0]], [l, b[0]], worn(q[1]), worn(q[0]), worn(q[3]), worn(q[2])) }
    for (const e of both) { const q = ring.slice(0, 4).map(([b, h]) => at((e * l) / 2, h, b)) as [P3, P3, P3, P3]; if (e > 0) s.quad(q[3], q[2], q[1], q[0], [0, 0], [w, 0], [w, 0.01], [0, 0.01], worn(q[0])); else s.quad(...q, [0, 0], [w, 0], [w, 0.01], [0, 0.01], worn(q[0])) }
  }
  cover(0, thin)
  cover(t - thin, t)
  const bands = [-0.36, -0.18, 0, 0.18, 0.36]
  const along = 46
  s.sheet(along, 12, (u, v) => { const a = (u - 0.5) * l; const k = bands.reduce((q, b) => Math.max(q, 0.0032 * near(a / l - b, 0.014)), 0); const [b, h] = round(k)[Math.round(v * 12)]; return at(a, h, b) }, (u, v) => [u * l, v * t], (u, v) => mul(worn(at(u * l, v * t, 0)), 0.8 + 0.7 * bands.reduce((q, b) => Math.max(q, near(u - 0.5 - b, 0.014)), 0)))
  for (const e of both) { const c = round(0); s.sheet(12, 1, (u, v) => { const q = c[Math.round((e > 0 ? 1 - u : u) * 12)]; return at((e * l) / 2, lerp(q[1], t / 2, v), lerp(q[0], w / 2 - 0.014, v)) }, (u, v) => [u * 0.05, v * 0.02], () => mul(tone, 0.6)) }
  for (const b of bands) for (const e of both) { const c = round(0.0008); for (let i = 1; i < 11; i++) { const [p, q] = [c[i], c[i + 1]]; const a = b * l + e * 0.0085; g.quad(at(a + 0.0011, p[1], p[0]), at(a - 0.0011, p[1], p[0]), at(a - 0.0011, q[1], q[0]), at(a + 0.0011, q[1], q[0]), [0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], OLD) } }
  // The leaves, a little in from the boards, their edges ruled by the pages.
  const rows = Math.max(4, Math.round((t - thin * 2) / 0.0024))
  const line = (k: number) => mul([0.62, 0.54, 0.4], 0.62 + 0.4 * ((k * 7) % 5) / 4)
  for (let i = 0; i < rows; i++) {
    const [h0, h1] = [lerp(thin, t - thin, i / rows), lerp(thin, t - thin, (i + 1) / rows)]
    const c = line(i)
    const bow = (h: number) => -w / 2 + lap + 0.004 * Math.sin(((h - thin) / (t - thin * 2)) * Math.PI)
    leaf.quad(at(-l / 2 + lap, h0, bow(h0)), at(-l / 2 + lap, h1, bow(h1)), at(l / 2 - lap, h1, bow(h1)), at(l / 2 - lap, h0, bow(h0)), [0, 0], [0, 0.01], [l, 0.01], [l, 0], c)
    for (const e of both) { const q = [at(e * (l / 2 - lap), h0, w / 2 - 0.01), at(e * (l / 2 - lap), h0, bow(h0)), at(e * (l / 2 - lap), h1, bow(h1)), at(e * (l / 2 - lap), h1, w / 2 - 0.01)] as const; if (e > 0) leaf.quad(q[0], q[1], q[2], q[3], [0, 0], [w, 0], [w, 0.01], [0, 0.01], c); else leaf.quad(q[1], q[0], q[3], q[2], [0, 0], [w, 0], [w, 0.01], [0, 0.01], c) }
  }
  // A gilt fillet round the upper board, with a lozenge in it.
  const lid = (a: number, b: number) => at(a, t + 0.0007, b)
  const rule = (a: P3, b: P3) => { const e = mul(unit(cross(add(b, a, -1), UP)), 0.0009); g.quad(add(a, e), add(b, e), add(b, e, -1), add(a, e, -1), [0, 0], [0.1, 0], [0.1, 0.01], [0, 0.01], OLD) }
  for (const m of [0.012, 0.018]) { const q: P3[] = [lid(l / 2 - m, -w / 2 + m), lid(-l / 2 + m, -w / 2 + m), lid(-l / 2 + m, w / 2 - m - 0.012), lid(l / 2 - m, w / 2 - m - 0.012)]; q.forEach((c, i) => rule(q[(i + 1) % 4], c)) }
  const m = -0.006
  const q: P3[] = [lid(l * 0.16, m), lid(0, m - w * 0.2), lid(-l * 0.16, m), lid(0, m + w * 0.2)]
  q.forEach((c, i) => rule(q[(i + 1) % 4], c))
}
// A chart rolled up: its layers show at each end, one edge lifts, and a ribbon holds it.
function chartRoll(y: Yard, a: P3, b: P3, R: number, r: Rand) {
  const s = y.of("libGoods")
  const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const [x, up] = [cross(UP, d), UP]
  const tone: P3 = mul([0.86, 0.64, 0.36], r(0.8, 1.1))
  const [turns, start] = [2.6, r(0, TAU)]
  const at = (f: number, g: number): P3 => { const q = R * (0.5 + 0.5 * f); const c = start + f * turns * TAU; return add(add(add(a, d, g * L + 0.008 * Math.sin(f * 9)), x, Math.cos(c) * q), up, Math.sin(c) * q) }
  s.sheet(64, 5, (u, v) => at(u, v), (u, v) => [u * 0.4, v * L], (u, v) => mul(tone, (0.45 + 0.55 * u) * (0.75 + 0.4 * lumps(u * 9, v * 5)) * (Math.abs(v - 0.5) > 0.47 ? 1.25 : 1)))
  const m = add(a, d, L * 0.52)
  for (const e of [0, 0.007]) tube(y.of("bsSilk"), Array.from({ length: 21 }, (_, i): P3 => { const c = (i / 20) * TAU; return add(add(add(m, d, e), x, Math.cos(c) * R * 1.05), up, Math.sin(c) * R * 1.05) }), 0.0028, [0.3, 0.03, 0.03], { sides: 5, caps: false })
}
const bsDesk = defineBuilder(z.object({ as: held, length: num(1, 4), width: num(0.5, 2), height: num(0.5, 1.2) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  // Whoever sits at it looks along its +z, so its great front is turned round to face the visitor.
  const turnedCtx = framed(ctx, M4(0, 0, 0, Math.PI))
  yard(turnedCtx, (y, r) => {
    const [L, D, H] = [p.length / 2, p.width / 2, p.height]
    const s = y.of("bsGloss")
    const g = y.of("bkGilt")
    const line = (q: number, h: number, pr: Profile) => ringed(y, outline(L, D, q, h), UP, pr, { stone: white, smooth: true })
    // The body, its corners reeded.
    const body = outline(L, D, 0.045, 0, 0.014)
    const plain = outline(L, D, 0.045, 0, 1e-9)
    const loop = [...body, body[0]]
    s.sheet(loop.length - 1, 4, (u, v) => { const q = loop[Math.round(u * (loop.length - 1))]; return [q[0], lerp(0.1, H - 0.09, v), q[2]] }, (u, v) => [v * 0.6, u * 5], (u, v) => { const q = loop[Math.round(u * (loop.length - 1))]; const flat = [...plain, plain[0]][Math.round(u * (loop.length - 1))]; return mul(GLOSS, (0.5 + 0.5 * v) * (0.75 + 0.4 * lumps(q[0] * 3, v * 2, q[2] * 3)) * (1.2 - 0.85 * Math.min(1, Math.hypot(flat[0] - q[0], flat[2] - q[2]) / 0.014))) })
    line(0.02, 0, { from: [0.15, -0.03], strips: [[0.142, -0.022, "plain", wood(0.8)], [0.138, -0.006, "plain", wood(1.4)], [0.128, 0.004, "plain", wood(1.5)], [0.118, 0.002, "plain", wood(1)], [0.108, -0.006, "bead"], [0.1, -0.002, "plain", wood(1.3)], [0.09, 0.012, "plain", wood(1.6)], [0.078, 0.02, "plain", wood(1.4)], [0.066, 0.02, "plain", wood(1.1)], [0.058, 0.014, "plain", wood(0.8)], [0.054, 0.034, "plain", wood(1.5)], [0, 0.036, "plain", wood(0.9)]] })
    line(0.02, H - 0.13, { from: [0.06, -0.025], strips: [[0.056, -0.012, "plain", wood(1.5)], [0.044, -0.004, "plain", wood(1.7)], [0.03, -0.006, "plain", wood(0.9)], [0.022, -0.012, "plain", wood(1.4)], [0, -0.025, "plain", wood(0.6)]] })
    // The top: a thumb moulding, polished until it holds the windows.
    line(0.02, H - 0.05, { from: [0.02, -0.042], strips: [[0.03, -0.034, "plain", wood(0.7)], [0.036, -0.028, "plain", wood(1.5)], [0.04, -0.02, "plain", wood(1.2)], [0.05, -0.018, "plain", wood(0.7)], ...Array.from({ length: 11 }, (_, i): [number, number, "plain", P3] => { const a = lerp(-0.42, 0.5, i / 10) * Math.PI; return [0.052 + Math.cos(a) * 0.026, 0.017 + Math.sin(a) * 0.033, "plain", wood(1.0 + 0.5 * (i / 10))] }), [0, 0.05, "plain", wood(1.45)]] })
    const rim = outline(L, D, 0.02, H)
    const ring = [...rim, rim[0]]
    const spot = (u: number, v: number): P2 => { const q = ring[Math.round(u * (ring.length - 1))]; return [q[0] * (1 - v), q[2] * (1 - v)] }
    y.of("bsTop").sheet(ring.length - 1, 5, (u, v) => { const [a, b] = spot(u, v); return [a, H, b] }, (u, v) => spot(u, v), (u, v) => { const [a, b] = spot(u, v); return mul(GLOSS, 0.92 + 0.4 * lumps(a * 2, b * 3, 4)) })
    // A line of brass let into it.
    for (const [q0, q1] of [[0.088, 0.095], [0.101, 0.1035]]) { const [a, b] = [outline(L, D, q0, H + 0.0052), outline(L, D, q1, H + 0.0052)]; for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length; y.of("bsLeaf").quad(a[i], a[j], b[j], b[i], [0, 0], [0.05, 0], [0.05, 0.01], [0, 0.01], mul(LAID, 0.8)) } }
    // Front and back: a framed panel between two short columns.
    for (const e of both) {
      const right: P3 = [e, 0, 0]
      const zf = e * (D - 0.205 + 0.16 * Math.SQRT1_2)
      const o: P3 = [0, 0, zf]
      const at = (x: number, h: number, f = 0) => add(add(add(o, right, x), UP, h), [0, 0, e], f)
      for (const i of both) {
        // A reeded half post beside each corner, on the same stacked foot, under a bell that takes the moulding.
        const c = at(i * 0.53, 0, -0.045)
        lathe(s, c, [[0.132, 0], [0.132, 0.05], [0.124, 0.056], [0.118, 0.066], [0.122, 0.076], [0.122, 0.09], [0.112, 0.098], [0.104, 0.104], [0.108, 0.114], [0.106, 0.128], [0.094, 0.138], [0.084, 0.15], [0.06, 0.152]], (f) => mul(GLOSS, 0.36 + 0.5 * f), { sides: 40 })
        const [foot, tall] = [0.148, H - 0.176 - 0.148]
        const flute = (u: number, v: number) => channel(u * 14) * step(0, 0.045, v) * step(1, 0.955, v)
        const rise = (v: number) => [0, 0.03, 0.05, 0.3, 0.7, 0.95, 0.97, 1][Math.round(v * 7)]
        s.sheet(168, 7, (u, v0) => { const v = rise(v0); const q = 0.09 * (1 - 0.13 * flute(u, v)); const a = -u * TAU; return add(c, [Math.cos(a) * q, foot + v * tall, Math.sin(a) * q]) }, (u, v) => [rise(v) * tall, u * 0.55], (u, v) => mul(GLOSS, (1.25 - 0.95 * flute(u, rise(v)) ** 0.8) * (0.75 + 0.35 * v)))
        turned(g, add(c, UP, H - 0.18), [[0.07, -0.002], [0.094, 0], [0.099, 0.004], [0.1, 0.009], [0.097, 0.014], [0.09, 0.017], [0.07, 0.018]], OLD, { sides: 36 })
        lathe(s, add(c, UP, H - 0.166), [[0.084, 0], [0.086, 0.01], [0.094, 0.02], [0.103, 0.027], [0.106, 0.034], [0.1, 0.038], [0.098, 0.041], [0.102, 0.045], [0.103, 0.05], [0.103, 0.0725], [0.02, 0.0726]], (f) => mul(GLOSS, f > 0.9 ? 0.2 : 0.7 + 0.5 * f), { sides: 40 })
      }
      if (e > 0) {
        // The visitor's side: one broad panel with the house's thorn in gilt on it.
        const q: Side = { y, r, o: at(-0.43, 0, 0.002), right, long: 0.86, lamps: [] }
        face(s, at(0, 0.39, 0.008), right, UP, 0.8, 0.5, (u, v) => mul(GLOSS, 0.7 + 0.5 * lumps(u * 3, v * 2, 8)), r, { cells: [6, 4], across: true })
        void q
        run(y, around(at(0, 0.385, 0.008), right, UP, 0.7, 0.4), { from: [0, 0], strips: [[0.012, 0.004], [0.018, 0.018, "bead"], [0.024, 0.024, "plain", wood(1)], [0.036, 0.04, "plain", wood(2.2)], [0.024, 0.056, "plain", wood(1)], [0, 0.06, "plain", wood(0.5)]] }, { stone: white })
        emblem(y, at(0, 0.375, 0.01), right, 0.17)
      } else {
        // His own side: a kneehole between drawers, the top one under a warded lock.
        slab(y.of("bsWood"), [-0.3, 0.1, Math.min(zf, zf + 0.012)], [0.3, H - 0.14, Math.max(zf, zf + 0.012)], wood(0.12))
        for (const i of both) for (let j = 0; j < 3; j++) {
          const c = at(i * 0.4, 0.2 + j * 0.17, 0.006)
          face(s, add(c, [0, 0, e], 0.004), right, UP, 0.2, 0.15, wood(1.6), r)
          run(y, around(c, right, UP, 0.17, 0.12), FILLET, { tint: OLD })
          handle(y, add(c, [0, 0, e], 0.012), right, 0.08)
        }
        face(s, at(0, H - 0.175, 0.03), right, UP, 0.62, 0.1, wood(1.8), r, { across: true })
        run(y, around(at(0, H - 0.175, 0.032), right, UP, 0.58, 0.07), FILLET, { tint: OLD })
        lockPlate(y, at(0, H - 0.175, 0.036), right)
        for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; const c = add(add(at(0, H - 0.175, 0.04), right, Math.cos(a) * 0.034), UP, Math.sin(a) * 0.026); tube(y.of("libWard"), [c, add(add(c, right, Math.cos(a + (k % 3)) * 0.007), UP, 0.008)], 0.0014, [1, 1, 1], { sides: 3 }) }
      }
    }
    // Each end: a panel between the bastions.
    for (const e of both) { const right: P3 = [0, 0, -e]; const c: P3 = [e * (L - 0.205 + 0.16 * Math.SQRT1_2 + 0.002), 0.385, 0]; run(y, around(c, right, UP, 0.26, 0.4), FRAME, { stone: mul(white, 1.4) }) }

    // What he works at. +z is the visitor's edge here.
    const top = H + 0.001
    const at = (x: number, q: number): P3 => [x, top, q]
    for (const [x, q, yaw, cell] of [[0.1, -0.12, Math.PI + 0.06, 1], [-0.05, -0.06, Math.PI - 0.22, 3], [0.22, 0.02, Math.PI + 0.4, 4]] as const) paper(y, at(x, q), yaw, r, { cell, size: 1.05 })
    paper(y, at(-0.5, 0.06), Math.PI + 0.12, r, { kind: "chart", cell: 1, size: 0.72 })
    openBook(y, at(-0.32, -0.16), Math.PI + 0.16, r, { size: 0.82, fat: 1.4 })
    // Ledgers in two stacks, letters tied in a bundle, and a box for the seals.
    let up = 0
    for (const [w, l, t, yaw, tone] of [[0.23, 0.31, 0.056, 0.06, 0], [0.2, 0.29, 0.042, -0.12, 1], [0.19, 0.26, 0.05, 0.2, 2], [0.15, 0.21, 0.03, -0.2, 3]] as const) { folio(y, add(at(0.66, 0.08), UP, up), yaw, w, l, t, HIDES[tone], r); up += t + 0.001 }
    up = 0
    for (const [w, l, t, yaw, tone] of [[0.17, 0.24, 0.04, 1.42, 4], [0.15, 0.22, 0.034, 1.7, 0]] as const) { folio(y, add(at(0.79, -0.24), UP, up), yaw, w, l, t, HIDES[tone], r); up += t + 0.001 }
    block(y.of("bsWood"), at(-0.78, 0.12), unit([1, 0, 0.12]), 0.26, 0.11, 0.18, wood(1.5), r)
    run(y, around(add(at(-0.78, 0.12), UP, 0.112), unit([1, 0, 0.12]), unit([0.12, 0, -1]), 0.2, 0.12), FILLET, { tint: OLD })
    for (let k = 0; k < 4; k++) paper(y, add(at(-0.79, -0.12), UP, k * 0.004), Math.PI + r(-0.2, 0.2), r, { cell: k, size: 0.62, curl: 0.004 })
    quill(y, at(0.36, -0.2), r)
    // An inkstand of gilt bronze with two wells.
    turned(g, at(0.06, 0.2), [[0.12, 0], [0.125, 0.01], [0.11, 0.018], [0, 0.018]], OLD, { sides: 24 })
    for (const i of both) turned(g, add(at(0.06 + i * 0.055, 0.2), UP, 0.016), [[0.026, 0], [0.034, 0.02], [0.03, 0.04], [0.018, 0.048], [0.02, 0.054], [0.012, 0.064], [0, 0.07]], OLD, { sides: 14 })
    turned(g, add(at(0.06, 0.2), UP, 0.016), [[0.01, 0], [0.006, 0.05], [0.014, 0.07], [0.02, 0.1], [0.008, 0.12], [0, 0.14]], OLD, { sides: 10 })
    // A cup on its dish, and rolled maps.
    turned(y.of("wyrmGlaze"), at(0.42, 0.27), [[0.03, 0], [0.066, 0.008], [0.07, 0.014], [0.03, 0.01], [0.022, 0.014], [0.034, 0.03], [0.044, 0.06], [0.046, 0.072], [0.04, 0.07], [0.034, 0.04]], [0.7, 0.68, 0.62], { sides: 20 })
    for (const [x, q, a] of [[-0.6, 0.3, 0.1], [-0.52, 0.335, 0.02], [-0.55, 0.31, 0.07]] as const) chartRoll(y, [x - 0.24, top + 0.024 + (a > 0.05 && a < 0.09 ? 0.04 : 0), q + a * 0.24], [x + 0.24, top + 0.024 + (a > 0.05 && a < 0.09 ? 0.04 : 0), q - a * 0.24], 0.022, r)
    // One lamp of three candles to work by.
    candelabrum(y, turnedCtx, at(-0.8, -0.14), 0.52, r, { arms: 3, reach: 0.16 })
  })
})
// The house's crest in laid gilt: a small shield with a thorn branch on it, two wings of slim feathers swept up, and a plume.
function emblem(y: Yard, o: P3, right: P3, R: number) {
  const out = cross(right, UP)
  const g = y.of("bsLeaf")
  const at = (x: number, v: number, f = 0.004) => add(add(add(o, right, x * R), UP, v * R), out, f)
  // One feather
  const feather = (x: number, v: number, a: number, long: number, wide: number, lift: number, tone: P3, bend: number) => {
    const p = (f: number): P2 => { const q = a + bend * f * f; return [x + Math.cos(q) * long * f, v + Math.sin(q) * long * f] }
    g.sheet(4, 9, (u, w) => {
      const [c, n] = [p(w), p(w + 0.02)]
      const d = Math.hypot(n[0] - c[0], n[1] - c[1]) || 1
      const half = wide * Math.sin(Math.min(1, w * 2.4 + 0.24) * Math.PI * 0.5) * Math.sqrt(Math.max(0, 1 - Math.max(0, (w - 0.72) / 0.28) ** 2.2))
      const e = (u - 0.5) * 2
      return at(c[0] + ((n[1] - c[1]) / d) * e * half, c[1] - ((n[0] - c[0]) / d) * e * half, lift + 0.0045 * (1 - e * e) * (1 - 0.5 * w))
    }, (u, w) => [u * 0.02, w * 0.1], (u, w) => mul(tone, (Math.abs(u - 0.5) < 0.1 ? 1.25 : 0.72 + 0.2 * w) * (0.85 + 0.3 * w)))
  }
  // The wings are cut as one piece: three rows of feathers, each lapping the next, dying into the wood at their ends.
  type Quill = { pts: P2[]; wide: number; base: number; long: number }
  const quills: Quill[] = []
  const lay = (n: number, x0: number, v0: number, a0: number, da: number, L0: number, dL: number, wide: number, base: number) => { for (let k = 0; k < n; k++) { const [a, long] = [a0 - k * da, L0 - k * dL]; quills.push({ wide, long, base: base - k * 0.0007, pts: Array.from({ length: 13 }, (_, q): P2 => { const f = q / 12; const t = a - 0.34 * f * f; return [x0 + k * 0.026 + Math.cos(t) * long * f, v0 - k * 0.07 + Math.sin(t) * long * f] }) }) } }
  lay(10, 0.2, 0.2, 1.3, 0.175, 1.16, 0.07, 0.1, 0.0095)
  lay(9, 0.19, 0.2, 1.26, 0.18, 0.76, 0.05, 0.085, 0.0145)
  lay(8, 0.17, 0.18, 1.2, 0.2, 0.42, 0.03, 0.075, 0.019)
  const cutAt = (x: number, v: number): P2 => {
    let [h, k] = [-0.004, 0.2]
    for (const { pts, wide, base, long } of quills) {
      let [d, f, s0] = [9, 0, 0]
      for (let q = 0; q < 12; q++) { const [a, b] = [pts[q], pts[q + 1]]; const [dx, dv] = [b[0] - a[0], b[1] - a[1]]; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (v - a[1]) * dv) / (dx * dx + dv * dv))); const w = Math.hypot(x - a[0] - dx * t, v - a[1] - dv * t); if (w < d) [d, f, s0] = [w, (q + t) / 12, (x - a[0]) * dv - (v - a[1]) * dx] }
      const half = wide * Math.min(1, 0.45 + f * 1.6) * Math.sqrt(Math.max(0, 1 - Math.max(0, (f - 0.7) / 0.3) ** 2.2))
      if (d > half) continue
      const e = d / (half || 1)
      const barb = Math.sin((f * long - (d / 1) * 0.9 * Math.sign(s0 || 1) * Math.sign(s0 || 1)) * 120)
      const up = lerp(-0.004, base * (1 - 0.35 * f) + 0.0042 * (1 - e * e) + 0.0004 * barb - (e < 0.09 ? 0.0012 : 0), step(0, 0.3, 1 - e))
      if (up > h) [h, k] = [up, (0.36 + 0.8 * Math.sqrt(1 - e) + 0.16 * barb) * (e < 0.09 ? 0.6 : 1)]
    }
    return [h, k]
  }
  for (const i of both) {
    const [nu, nv] = [120, 150]
    const field = Array.from({ length: nu + 1 }, (_, a) => Array.from({ length: nv + 1 }, (__, b) => cutAt(lerp(0.02, 1.5, a / nu), lerp(-0.72, 1.42, b / nv))))
    const cell = (u: number, w: number) => field[Math.round((i > 0 ? u : 1 - u) * nu)][Math.round(w * nv)]
    g.sheet(nu, nv, (u, w) => at(i * lerp(0.02, 1.5, i > 0 ? u : 1 - u), lerp(-0.72, 1.42, w), cell(u, w)[0]), (u, w) => [u * 0.25, w * 0.35], (u, w) => mul(LAID, cell(u, w)[1]))
    // The leading edge of the wing, and a ribbon that falls from it.
    tube(g, curve([at(i * 0.17, 0.0, 0.022), at(i * 0.21, 0.3, 0.024), at(i * 0.31, 0.64, 0.02), at(i * 0.5, 1.0, 0.012), at(i * 0.66, 1.26, 0.005)], 16), (f) => 0.0082 * (1.1 - 0.75 * f), mul(LAID, 0.95), { sides: 7 })
    tube(g, curve([at(i * 0.1, -0.62, 0.01), at(i * 0.3, -0.72, 0.012), at(i * 0.5, -0.62, 0.012), at(i * 0.62, -0.7, 0.01), at(i * 0.74, -0.62, 0.008)], 14), (f) => 0.0062 * (1.1 - 0.6 * f), LAID, { sides: 5 })
  }
  const half = (v: number) => 0.24 * (v < 0.6 ? Math.sin(((v / 0.6) * Math.PI) / 2) ** 0.75 : 1 + 0.06 * Math.sin(((v - 0.6) / 0.4) * Math.PI))
  const face2 = (q: number, v: number, f: number) => at(q * half(v), -0.6 + v * 0.92 + 0.05 * (1 - q * q) * v, f + 0.012 * (1 - q * q))
  g.sheet(10, 10, (u, v) => face2((u - 0.5) * 2, v, 0.012), (u, v) => [u * 0.1, v * 0.1], () => mul(LAID, 0.42))
  const edge = [...Array.from({ length: 11 }, (_, k) => face2(-1, 1 - k / 10, 0.014)), ...Array.from({ length: 11 }, (_, k) => face2(1, k / 10, 0.014)), ...Array.from({ length: 9 }, (_, k) => face2(1 - (k + 1) / 5, 1, 0.014))]
  tube(g, edge, 0.0055, mul(LAID, 1.15), { sides: 6 })
  tube(g, curve([at(0.01, -0.5, 0.026), at(-0.03, -0.2, 0.029), at(0.03, 0.02, 0.029), at(0, 0.26, 0.026)], 12), (f) => 0.0048 * (1.15 - 0.6 * f), LAID, { sides: 6 })
  for (const [i, v, k] of [[1, -0.3, 1], [-1, -0.2, 1], [1, -0.06, 0.8], [-1, 0.02, 0.7]]) tube(g, curve([at(0, v, 0.028), at(i * 0.07, v + 0.1 * k, 0.029), at(i * 0.15 * k, v + 0.13 * k, 0.026)], 7), (f) => 0.0038 * (1.1 - 0.8 * f), LAID, { sides: 5 })
  spray(g, at(0, 0.36, 0.012), out, UP, R * 0.42, mul(LAID, 1.05), 2)
  spray(g, at(0, -0.62, 0.01), out, DOWN, R * 0.36, mul(LAID, 0.9), 1)
}

// ── Seats ────────────────────────────────────────────────────────────────────
// The master's chair: a high back buttoned in diamonds up to its carved rail, wings, rolled arms and a line of brass nails.
const bsWing = defineBuilder(z.object({ as: held, scale: num(0.5, 2).default(1.14) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(framed(ctx, M4(0, 0, 0, 0, p.scale, p.scale * 1.06, p.scale)), (y, r) => {
    const [s, wd, g] = [y.of("libHide"), y.of("bsGloss"), y.of("bkGilt")]
    const skin = (q: P3, k = 1): P3 => mul(lerp3(NAVY, [0.075, 0.115, 0.155], 0.7 * step(0.45, 0.75, lumps(q[0] * 5 + 3, q[1] * 5, q[2] * 5))), k * (0.75 + 0.5 * lumps(q[0] * 11, q[1] * 11, q[2] * 11)))
    const W = 0.36
    const head = (x: number) => 1.16 + 0.12 * Math.cos((Math.min(1, Math.abs(x) / W) * Math.PI) / 2) ** 1.2
    const lean = (h: number) => -0.2 - 0.15 * step(0.36, 1.3, h)
    // Diamonds: the leather is drawn down along two sets of slanting pleats, and hardest where they cross.
    const [A, H] = [0.142, 0.17]
    const pleat = (x: number, h: number): number => { const [a, b] = [x / A + (h - 0.62) / H, x / A - (h - 0.62) / H]; return (Math.abs(Math.sin(a * Math.PI)) * Math.abs(Math.sin(b * Math.PI))) ** 0.42 }
    const puff = (x: number, h: number) => { const [e, t] = [1 - Math.abs(x / W) ** 7, step(0, 0.07, head(x) - h)]; return 0.03 + (0.045 + 0.034 * pleat(x, h)) * e * (0.35 + 0.65 * t) }
    const front = (x: number, h: number): P3 => [x, h, lean(h) + puff(x, h)]
    s.sheet(92, 96, (u, v) => { const x = (u - 0.5) * 2 * W; return front(x, lerp(0.42, head(x), v)) }, (u, v) => [u * 0.7, v * 0.85], (u, v) => { const x = (u - 0.5) * 2 * W; const h = lerp(0.42, head(x), v); return skin([x, h, 0], 0.32 + 0.78 * pleat(x, h)) })
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const [x, h] = [(A * (i + j)) / 2, 0.62 + (H * (i - j)) / 2]; if (Math.abs(x) > W - 0.03 || h < 0.5 || h > head(x) - 0.05) continue; const o = front(x, h); turned(s, [o[0], o[1], o[2] - 0.002], [[0.013, 0], [0.012, 0.006], [0.007, 0.01], [0, 0.011]], skin(o, 1.5), { axis: Z, sides: 10 }) }
    // Its back, plain, and the rail round it from arm to arm.
    s.sheet(10, 12, (u, v) => { const x = (0.5 - u) * 2 * W; const h = lerp(0.2, head(x), v); return [x, h, lean(h) - 0.03 * Math.cos((x / W) * 1.4)] }, (u, v) => [u * 0.7, v], (u, v) => skin([u, v, 3], 0.7))
    const rail = Array.from({ length: 41 }, (_, i): P3 => { const f = (i / 40) * 2 - 1; const a = Math.abs(f); const x = Math.sign(f) * Math.min(W + 0.012, (a / 0.62) * (W + 0.012)); const h = a < 0.62 ? head(x) + 0.018 : lerp(head(W) + 0.018, 0.66, (a - 0.62) / 0.38); return [x, h, lean(h) + 0.012] })
    rod(wd, rail, (f) => [0.03, 0.034 - 0.008 * Math.abs(f - 0.5)], GLOSS, { sides: 12, across: Z })
    tube(g, rail.map((q): P3 => [q[0] * 0.95, q[1] - 0.018, q[2] + 0.034]), 0.0045, OLD, { sides: 5 })
    spray(g, [0, 1.3, lean(1.3) + 0.03], Z, UP, 0.13, OLD, 2)
    for (const i of both) { for (const [x, k] of [[0.05, 0.2], [0.17, 0.15]]) foil(g, [i * x, head(x) + 0.026, lean(1.25) + 0.044], Z, unit([i, -0.18 - x, 0]), k, 0.055, OLD, 0, [5, 8]); turned(wd, [i * (W + 0.012), head(W) + 0.03, lean(1.17) + 0.012], [[0.03, 0], [0.034, 0.012], [0.02, 0.026], [0.026, 0.04], [0.022, 0.056], [0, 0.066]], GLOSS, { sides: 12 }) }
    for (const i of both) {
      // The wing, padded, its fore edge rolled.
      const edge = (h: number) => lean(h) + 0.03 + 0.31 * Math.sqrt(Math.max(0, 1 - Math.max(0, (h - 0.6) / 0.6) ** 2.6)) * (0.8 + 0.2 * Math.cos((h - 0.6) * 9))
      const wing = (f: number, v: number, q: number): P3 => { const h = lerp(0.6, 1.2, v); return [i * (W - 0.012 + 0.075 * f ** 1.6 + q * (0.03 + 0.012 * Math.sin(v * 9 + 1) * Math.sin(f * Math.PI))), h, lerp(lean(h) - 0.012, edge(h), f)] }
      s.sheet(12, 14, (u, v) => wing(i > 0 ? 1 - u : u, v, -(Math.sin((i > 0 ? 1 - u : u) * Math.PI) ** 0.6)), (u, v) => [u * 0.3, v * 0.6], (u, v) => skin([u, v, i + 5], 0.75))
      s.sheet(12, 14, (u, v) => wing(i > 0 ? u : 1 - u, v, Math.sin((i > 0 ? u : 1 - u) * Math.PI) ** 0.6), (u, v) => [u * 0.3, v * 0.6], (u, v) => skin([u, v, i + 8], 0.7))
      tube(s, Array.from({ length: 15 }, (_, k) => wing(1, k / 14, 0)), 0.026, (f, a) => skin([f, a, i], 1.1), { sides: 10 })
      for (let k = 1; k < 14; k++) { const q = wing(1, k / 14, 0); turned(g, [q[0], q[1], q[2] + 0.024], [[0.0065, 0], [0.005, 0.004], [0, 0.0055]], OLD, { axis: Z, sides: 6 }) }
      // The arm: a tall side, a fat roll over it, and a scrolled face studded round.
      for (const e of both) s.sheet(8, 8, (u, v) => { const q = lerp(e * i > 0 ? 0.36 : -0.3, e * i > 0 ? -0.3 : 0.36, u); return [i * 0.37 + e * (0.056 + 0.012 * Math.sin(v * Math.PI)), lerp(0.17, 0.62, v), q] }, (u, v) => [u * 0.7, v * 0.5], (u, v) => skin([e, v, u], 0.6 + 0.3 * v))
      tube(s, curve([[i * 0.37, 0.62, 0.385], [i * 0.37, 0.628, 0.2], [i * 0.37, 0.64, 0], [i * 0.37, 0.67, -0.24]], 14), [0.088, 0.066], (f, a) => skin([f * 0.7, a, i], 0.85 + 0.5 * Math.sin(a)), { sides: 18, across: X })
      s.sheet(4, 8, (u, v) => [i * 0.37 + (u - 0.5) * 0.12, lerp(0.17, 0.62, v), 0.362 + 0.014 * Math.sin(u * Math.PI)], (u, v) => [u * 0.12, v * 0.5], (u, v) => skin([u, v, 7], 0.8))
      turned(g, [i * 0.37, 0.622, 0.386], [[0.04, 0], [0.042, 0.004], [0.03, 0.008], [0.026, 0.003], [0.016, 0.009], [0, 0.012]], OLD, { axis: Z, sides: 16 })
      for (let k = 0; k < 12; k++) for (const e of both) turned(g, [i * 0.37 + e * 0.05, lerp(0.19, 0.55, k / 11), 0.366], [[0.0065, 0], [0.005, 0.004], [0, 0.0055]], OLD, { axis: Z, sides: 6 })
      for (const [q, d] of [[0.3, 1], [-0.24, -1]]) rod(wd, curve([[i * 0.36, 0.2, q], [i * 0.385, 0.13, q + d * 0.03], [i * 0.36, 0.06, q + d * 0.012], [i * 0.38, 0.012, q + d * 0.04]], 10), (f) => 0.036 * (1.15 - 0.45 * f), GLOSS, { sides: 10 })
    }
    // A cushion with its corners full, on a railed seat.
    block(wd, [0, 0.17, 0.02], X, 0.66, 0.1, 0.66, wood(1.3), r, { skip: "" })
    s.sheet(26, 26, (u, v) => { const [a, b] = [(u - 0.5) * 2.4, (0.5 - v) * 2.4]; const [ca, cb] = [Math.max(-1, Math.min(1, a)), Math.max(-1, Math.min(1, b))]; const out = Math.min(1, Math.max(0, Math.max(Math.abs(a), Math.abs(b)) - 1) / 0.2); const h = 0.49 + 0.03 * (1 - ca ** 4) * (1 - cb ** 4) - 0.02 * Math.exp(-(ca * ca + cb * cb) * 3); return [ca * 0.305 * (1 + 0.05 * Math.sin(out * Math.PI)), lerp(h, 0.27, out), 0.07 + cb * 0.3 * (1 + 0.05 * Math.sin(out * Math.PI))] }, (u, v) => [u * 0.7, v * 0.7], (u, v) => skin([u, v, 2], 1.05))
  })
})
// The visitor's chair: a low back, open arms, grey silk in a carved frame. Nobody is meant to be comfortable in it.
const bsGuest = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const wd = y.of("bsGloss")
    const silk = y.of("bsSilk")
    const g = y.of("bkGilt")
    const tone: P3 = [0.055, 0.085, 0.125]
    const leg = (x: number, q: number, f: number) => rod(wd, curve([[x, 0.4, q], [x * 1.12, 0.3, q + f * 0.05], [x * 0.98, 0.13, q + f * 0.01], [x * 1.12, 0.02, q + f * 0.07]], 12), (k) => 0.036 * (1.2 - 0.62 * k), wood(1.5), { sides: 10 })
    for (const i of both) { leg(i * 0.29, 0.27, 1); leg(i * 0.27, -0.25, -1) }
    silk.sheet(16, 14, (u, v) => { const [a, b] = [(u - 0.5) * 2, (0.5 - v) * 2]; const dome = (1 - Math.abs(a) ** 5) * (1 - Math.abs(b) ** 5); return [a * 0.32, 0.41 + 0.085 * dome ** 0.6 - 0.02 * Math.exp(-(a * a + b * b) * 3), b * 0.3] }, (u, v) => [u * 0.64, v * 0.6], (u, v) => mul(tone, 0.75 + 0.5 * lumps(u * 4, v * 4)))
    for (const [out, L, at] of [[Z, 0.33, 0.3], [[0, 0, -1] as P3, 0.31, 0.29], [X, 0.3, 0.32], [[-1, 0, 0] as P3, 0.3, 0.32]] as const) { const right = cross(UP, out); const o = add([0, 0.34, 0], out, at); run(y, straight(add(o, right, -L), add(o, right, L), out), { from: [0, 0], strips: [[0.014, 0.004, "plain", wood(1.6)], [0.024, 0.03, "plain", wood(2.2)], [0.02, 0.05, "bead"], [0.012, 0.08, "plain", wood(1.4)], [-0.02, 0.085, "plain", wood(1)]] }, { stone: white }) }
    // The back, an oval in a rolled frame.
    const lean = (h: number) => -0.27 - 0.14 * ((h - 0.45) / 0.5)
    const oval = (a: number, k: number): P3 => { const h = 0.74 + Math.sin(a) * 0.25 * k; return [Math.cos(a) * 0.27 * k, h, lean(h)] }
    silk.sheet(26, 5, (u, v) => add(oval(-u * TAU, v), Z, 0.05 * Math.sqrt(1 - v * v * 0.98)), (u, v) => [Math.cos(u * TAU) * v * 0.3, Math.sin(u * TAU) * v * 0.3], (u, v) => mul(tone, 1 - 0.3 * v))
    silk.sheet(26, 1, (u, v) => add(oval(u * TAU, v), Z, -0.02), (u, v) => [Math.cos(u * TAU) * v * 0.3, Math.sin(u * TAU) * v * 0.3], () => mul(tone, 0.5))
    rod(wd, Array.from({ length: 37 }, (_, i) => oval((i / 36) * TAU, 1.04)), 0.028, wood(1.6), { sides: 10, caps: false })
    tube(g, Array.from({ length: 37 }, (_, i) => add(oval((i / 36) * TAU, 1.0), Z, 0.026)), 0.006, OLD, { sides: 5, caps: false })
    spray(g, add(oval(Math.PI / 2, 1.06), Z, 0.02), Z, UP, 0.1, OLD, 2)
    for (const i of both) {
      rod(wd, curve([[i * 0.27, 0.72, lean(0.72)], [i * 0.36, 0.7, -0.16], [i * 0.37, 0.68, 0.08], [i * 0.35, 0.63, 0.17], [i * 0.33, 0.55, 0.12], [i * 0.32, 0.42, 0.14]], 18), (f) => 0.026 - 0.004 * f, wood(1.6), { sides: 10 })
      silk.sheet(8, 5, (u, v) => { const a = v * Math.PI; return [i * 0.367 + Math.cos(a) * 0.036 * (i > 0 ? 1 : 1), 0.69 + Math.sin(a) * 0.036, lerp(0.06, -0.16, u)] }, (u, v) => [u * 0.2, v * 0.1], () => mul(tone, 0.9))
      rod(wd, [[i * 0.27, 0.42, -0.27], [i * 0.24, 0.52, lean(0.52)]], 0.026, wood(1.5), { sides: 10 })
    }
    void r
  })
})

// ── Chests and what stands on them ───────────────────────────────────────────
// A chest of drawers against a wall: `o` is the middle of its foot at the wall, and it stands `d` forward of it.
function chest(y: Yard, o: P3, right: P3, w: number, h: number, d: number, cols: number, rows: number, r: Rand) {
  const s = y.of("bsGloss")
  const out = cross(right, UP)
  const at = (x: number, v: number, f: number) => add(add(add(o, right, x), UP, v), out, f)
  const f = d - 0.03
  block(s, at(0, 0.1, f / 2), right, w - 0.04, h - 0.14, f, mul(GLOSS, 0.6), r)
  // Round posts at the corners on turned feet.
  for (const i of both) {
    lathe(s, at(i * (w / 2 - 0.045), 0, d - 0.075), [[0.028, 0], [0.05, 0.02], [0.05, 0.05], [0.03, 0.08], [0.056, 0.1], [0.056, 0.14], [0.044, 0.15], [0.044, h - 0.12], [0.056, h - 0.11], [0.056, h - 0.05]], (k) => mul(GLOSS, 0.7 + 0.5 * k), { sides: 24, lobes: 8, depth: 0.09 })
    for (const v of [0.155, h - 0.125]) turned(y.of("bkGilt"), at(i * (w / 2 - 0.045), v, d - 0.075), [[0.045, 0], [0.053, 0.005], [0.053, 0.012], [0.045, 0.017]], OLD, { sides: 16 })
  }
  const [x0, tall] = [-(w / 2 - 0.11), h - 0.28]
  const wide = (w - 0.22) / cols
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const c = at(x0 + (i + 0.5) * wide, 0.17 + ((j + 0.5) * tall) / rows, f + 0.004)
    const [a, b] = [wide - 0.05, tall / rows - 0.04]
    face(s, add(c, out, 0.006), right, UP, a, b, (u, v) => mul(GLOSS, 0.75 + 0.5 * lumps(u * 3 + i, v * 2 + j, 3)), r, { cells: [4, 2], across: true })
    run(y, around(c, right, UP, a - 0.03, b - 0.03), { from: [0.006, 0], strips: [[0.014, 0.004, "plain", wood(1.8)], [0.016, 0.014, "bead"], [0.006, 0.026, "plain", wood(1)], [0, 0.028, "plain", wood(0.4)]] }, { stone: white })
    if (a > 0.5) for (const e of both) handle(y, add(at(x0 + (i + 0.5) * wide + e * a * 0.26, 0.17 + ((j + 0.5) * tall) / rows, f + 0.014), UP, 0.005), right, 0.12)
    else handle(y, add(c, out, 0.01), right, 0.11)
    lockPlate(y, add(add(c, out, 0.008), UP, b * 0.26), right)
  }
  const edge = (h0: number, p: Profile) => { const [a, b, c, e] = [at(-w / 2, h0, 0), at(-w / 2, h0, d), at(w / 2, h0, d), at(w / 2, h0, 0)]; run(y, [{ o: a, out: mul(right, -1), up: UP }, { o: b, out: add(mul(right, -1), out), up: UP }, { o: c, out: add(right, out), up: UP }, { o: e, out: right, up: UP }] as Frame[], p, { stone: white }) }
  edge(0.08, { from: [-0.02, 0], strips: [[0.012, 0.004, "plain", wood(1)], [0.014, 0.04, "plain", wood(1.6)], [0, 0.06, "bead"]] })
  edge(h - 0.055, { from: [-0.02, 0], strips: [[0, 0.004, "plain", wood(1)], [0.01, 0.018, "bead"], [0.02, 0.026, "plain", wood(1.6)], [0.026, 0.045, "plain", wood(2.4)], [0.014, 0.055, "plain", wood(2)]] })
  face(y.of("bsTop"), at(0, h, d / 2 + 0.004), right, mul(out, -1), w + 0.026, d + 0.02, (u, v) => mul(GLOSS, 0.9 + 0.35 * lumps(u * 4, v * 2, 6)), r, { cells: [6, 2], across: true })
}
// Books standing in a row by themselves, a little uneven, and a small picture leaning on a wall.
const row = (y: Yard, o: P3, right: P3, w: number, r: Rand, h = 0.3, deep = 0.2) => shelve(y.of("libBook"), { o, right, w, h, deep }, r, { lod: 1, full: 0.97, thick: 1.15, above: true, tone: 1 })
function leaning(y: Yard, what: Canvas, o: P3, right: P3, w: number, h: number, back2 = 0.16, crop: number[] = [0, 0, 1, 1]) {
  const out = cross(right, UP)
  const up = unit(add(UP, out, -back2))
  const c = add(add(o, up, h / 2 + 0.05), out, 0)
  const uv = within(CANVAS[what])
  plate(y.of("bkCanvas"), add(c, cross(right, up), 0.006), right, up, w, h, (u, v) => uv(lerp(crop[0], crop[2], u), lerp(crop[1], crop[3], v)), [1, 1, 1])
  run(y, around(c, right, up, w, h), { from: [0, 0], strips: [[0.012, 0.002], [0.016, 0.014, "bead"], [0.022, 0.034, "leaf"], [0, 0.046]] }, { tint: OLD })
  plate(y.of("bsWood"), add(c, cross(right, up), -0.006), mul(right, -1), up, w + 0.09, h + 0.09, (u, v) => [u, v], wood(0.4))
}
// What stands between the desk and the picture: a long chest with a branch of candles at each end of it.
const bsCredenza = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y, r) => {
    const h = 0.94
    chest(y, [0, 0, 0], X, 2.3, h, 0.44, 3, 3, r)
    for (const i of both) candelabrum(y, ctx, [i * 0.98, h, 0.24], 0.98, r, { arms: 5, reach: 0.18 })
    row(y, [0.36, h, 0.32], X, 0.42, r, 0.3, 0.2)
    row(y, [-0.78, h, 0.3], X, 0.2, r, 0.27, 0.2)
    leaning(y, "cave", [-0.3, h, 0.16], X, 0.17, 0.2, 0.16, [0, 0.4, 1, 0.98])
    leaning(y, "deer", [0.06, h, 0.2], X, 0.15, 0.13, 0.2, [0.2, 0, 0.8, 1])
    // Scales, for weighing what he is owed.
    const g = y.of("bkGilt")
    turned(g, [-0.5, h, 0.3], [[0.06, 0], [0.064, 0.012], [0.04, 0.024], [0.012, 0.04], [0.01, 0.16], [0.02, 0.17], [0.01, 0.18], [0.009, 0.3], [0.02, 0.31], [0, 0.34]], OLD, { sides: 14 })
    tube(g, curve([[-0.66, h + 0.29, 0.3], [-0.58, h + 0.315, 0.3], [-0.5, h + 0.3, 0.3], [-0.42, h + 0.315, 0.3], [-0.34, h + 0.27, 0.3]], 12), 0.006, OLD, { sides: 6 })
    for (const [x, q] of [[-0.66, 0.29], [-0.34, 0.27]]) { for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; tube(g, [[x, h + q, 0.3], [x + Math.cos(a) * 0.05, h + q - 0.17, 0.3 + Math.sin(a) * 0.05]], 0.0016, OLD, { sides: 3 }) } turned(g, [x, h + q - 0.19, 0.3], [[0.01, 0], [0.04, 0.008], [0.054, 0.022], [0.05, 0.022], [0.03, 0.01], [0, 0.006]], OLD, { sides: 16 }) }
    for (const [x, q, tone] of [[0.28, 0.33, [0.16, 0.05, 0.02]], [0.22, 0.36, [0.03, 0.05, 0.08]]] as [number, number, P3][]) turned(y.of("wyrmGlaze"), [x, h, q], [[0.03, 0], [0.036, 0.02], [0.036, 0.08], [0.014, 0.11], [0.012, 0.15], [0.018, 0.155], [0.014, 0.18], [0, 0.19]], tone, { sides: 14 })
  })
})
// A chest in the corner by the east window, a case of black books on it.
const bsCorner = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y, r) => {
    const [w, h] = [0.98, 0.92]
    chest(y, [0, 0, 0], X, w, h, 0.44, 1, 4, r)
    const s = y.of("bsWood")
    const [H, d] = [1.02, 0.26]
    face(s, [0, h + H / 2, 0.02], X, UP, w - 0.06, H, wood(0.3), r)
    for (const i of both) block(s, [i * (w / 2 - 0.05), h, d / 2], X, 0.04, H, d, wood(1.2), r)
    for (const [k, q] of [[0, 0.02], [0.35, 0.025], [0.69, 0.025], [H, 0.04]]) block(s, [0, h + k, d / 2], X, w - 0.06, q, d, wood(1.4), r, { skip: "" })
    for (const [k, q] of [[0.03, 0.31], [0.385, 0.29], [0.725, 0.28]]) row(y, [-(w / 2 - 0.075), h + k, d - 0.02], X, w - 0.15, r, q, 0.19)
    run(y, [{ o: [-w / 2 + 0.03, h + H, 0], out: [-1, 0, 0], up: UP }, { o: [-w / 2 + 0.03, h + H, d], out: [-1, 0, 1], up: UP }, { o: [w / 2 - 0.03, h + H, d], out: [1, 0, 1], up: UP }, { o: [w / 2 - 0.03, h + H, 0], out: X, up: UP }] as Frame[], { from: [0, 0], strips: [[0.012, 0.01, "bead"], [0.03, 0.03, "plain", wood(1.6)], [0.036, 0.055, "plain", wood(2)], [-0.03, 0.06, "plain", wood(1)]] }, { stone: white })
    leaning(y, "wolf", [-0.28, h, 0.36], X, 0.13, 0.17, 0.2, [0.3, 0.1, 0.75, 0.9])
    candelabrum(y, ctx, [0.3, h, 0.35], 0.42, r, { arms: 3, reach: 0.11 })
    turned(y.of("bsSilver"), [0.04, h, 0.36], [[0.03, 0], [0.034, 0.006], [0.01, 0.014], [0.008, 0.05], [0.03, 0.066], [0.042, 0.1], [0.036, 0.102], [0.026, 0.07], [0, 0.066]], [0.8, 0.86, 0.94], { sides: 18 })
    // His travelling case, locked, by its foot.
    block(y.of("libHide"), [-0.86, 0, 0.24], unit([1, 0, 0.18]), 0.5, 0.3, 0.3, [0.085, 0.052, 0.034], r)
    for (const i of both) block(y.of("bkGilt"), add([-0.86, 0, 0.24], unit([1, 0, 0.18]), i * 0.15), unit([1, 0, 0.18]), 0.03, 0.303, 0.306, mul(OLD, 0.7), r)
  })
})

// ── The west wall ────────────────────────────────────────────────────────────
const bsBooks = defineBuilder(z.object({ as: held, length: num(1, 9), height: num(1, 5) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [L, H, D] = [p.length, p.height, 0.42]
    shelfCase(y, { L, H, D, lod: 1, shelves: 4, bay: 1.24, carved: true, chest: 0.66, scrolls: 0, full: 0.95, ends: true, glow: 1.5 }, r)
    // Boards behind the books, or the gaps between them are holes.
    face(y.of("bsBack"), [0, (0.81 + H - 0.26) / 2, 0.034], X, UP, L - 0.27, H - 0.26 - 0.81, wood(0.7), r, { cells: [8, 4] })
    // Handles and locks on the cupboards.
    for (let i = 0; i < 4; i++) lockPlate(y, [(-1.5 + i) * ((L - 0.18) / 4) + 0.46, 0.5, D + 0.02], X)
    // Its ends boarded and panelled, foot to shoulder.
    for (const i of both) {
      const right: P3 = [0, 0, -i]
      const e = i * (L / 2 + 0.012)
      block(y.of("bsWood"), [e, 0, D / 2 + 0.02], right, D + 0.1, 0.7, 0.05, wood(1), r, { skip: "" })
      run(y, around([e + i * 0.026, 0.4, D / 2 + 0.02], right, UP, D - 0.12, 0.36), PLAIN, { stone: white })
    }
    // Along the head of it: a globe of the stars, boxes, and books that found no shelf.
    const top = H + 0.004
    pile(y, [-1.9, top, 0.2], 3, r, { size: 1.1, yaw: 0.2 })
    pile(y, [1.1, top, 0.2], 2, r, { size: 1.2, yaw: 1.4 })
    block(y.of("bsWood"), [-0.7, top, 0.2], X, 0.44, 0.2, 0.26, wood(1.3), r)
    for (const [x, k] of [[0.2, 1], [2.1, 0.8]]) turned(y.of("bkGilt"), [x, top, 0.2], ([[0.1, 0], [0.1, 0.02], [0.04, 0.05], [0.03, 0.09], [0.08, 0.14], [0.15, 0.24], [0.16, 0.32], [0.1, 0.4], [0.11, 0.43], [0.06, 0.47], [0.02, 0.5], [0.03, 0.53], [0, 0.56]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), OLD, { sides: 22, lobes: 11, depth: 0.05 })
  })
})
// The glass cabinet: gems on velvet, daggers no two alike, and a small idol of black wood that looks back.
const bsVitrine = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y, r) => {
    const s = y.of("bsGloss")
    const g = y.of("bkGilt")
    const [w, d, h0, h1] = [0.98, 0.56, 0.62, 2.06]
    block(s, [0, 0.06, 0], X, w, h0 - 0.06, d, mul(GLOSS, 0.65), r, { skip: "" })
    for (const i of both) for (const j of both) lathe(s, [i * (w / 2 - 0.05), 0, j * (d / 2 - 0.05)], [[0.03, 0], [0.045, 0.02], [0.03, 0.06]], mul(GLOSS, 0.7), { sides: 12 })
    // A pair of doors under the glass, and a panel on each flank.
    for (const i of both) {
      const c: P3 = [i * 0.235, 0.34, d / 2 + 0.003]
      face(s, add(c, Z, 0.004), X, UP, 0.42, 0.42, (u, v) => mul(GLOSS, 0.8 + 0.4 * lumps(u * 2 + i, v * 2)), r, { cells: [4, 4] })
      run(y, around(c, X, UP, 0.36, 0.38), { from: [0, 0], strips: [[0.014, 0.004, "plain", wood(1.8)], [0.018, 0.018, "bead"], [0.01, 0.034, "plain", wood(1)], [0, 0.036, "plain", wood(0.5)]] }, { stone: white })
      carving(y, "rose", add(c, Z, 0.012), X, UP, 0.2, 0.2, OLD)
      lockPlate(y, [i * 0.03, 0.36, d / 2 + 0.01], X)
      const f: P3 = [i * (w / 2 + 0.003), 0.34, 0]
      run(y, around(f, [0, 0, -i], UP, 0.38, 0.38), { from: [0, 0], strips: [[0.014, 0.004, "plain", wood(1.8)], [0.018, 0.018, "bead"], [0.01, 0.034, "plain", wood(1)], [0, 0.036, "plain", wood(0.5)]] }, { stone: white })
    }
    const round = (h: number, pr: Profile, k = 0) => ringed(y, [[-w / 2 + k, h, d / 2 - k], [w / 2 - k, h, d / 2 - k], [w / 2 - k, h, -d / 2 + k], [-w / 2 + k, h, -d / 2 + k]].reverse() as P3[], UP, pr, { stone: white })
    void round
    const belt = (h: number, pr: Profile) => { const q: P3[] = [[-w / 2, h, -d / 2], [-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2]]; run(y, [{ o: q[0], out: [-1, 0, 0], up: UP }, { o: q[1], out: [-1, 0, 1], up: UP }, { o: q[2], out: [1, 0, 1], up: UP }, { o: q[3], out: X, up: UP }] as Frame[], pr, { stone: white }) }
    belt(0.05, { from: [0, 0], strips: [[0.02, 0.004, "plain", wood(1)], [0.02, 0.05, "plain", wood(1.4)], [0, 0.07, "plain", wood(1)]] })
    belt(h0 - 0.06, { from: [0, 0], strips: [[0.012, 0.01, "bead"], [0.03, 0.03, "leaf"], [0.036, 0.06, "plain", wood(2.2)], [-0.02, 0.064, "plain", wood(1.6)]] })
    belt(h1 - 0.03, { from: [0, 0], strips: [[0.01, 0.01, "bead"], [0.012, 0.05, "plain", wood(1.4)], [0.04, 0.08, "egg"], [0.05, 0.1, "plain", wood(2)], [0.05, 0.12, "plain", wood(2)], [-0.2, 0.124, "plain", wood(0.8)]] })
    carving(y, "rinceau", [0, h1 + 0.2, d / 2 - 0.02], X, UP, 0.66, 0.24, OLD)
    // A lid on it, so nobody looks out through its head.
    block(s, [0, h1 - 0.012, 0], X, w - 0.02, 0.05, d - 0.02, wood(1.2), r, { skip: "" })
    // Slender gilt posts, and the glass between them.
    for (const i of both) for (const j of both) turned(g, [i * (w / 2 - 0.022), h0, j * (d / 2 - 0.022)], [[0.022, 0], [0.022, 0.03], [0.011, 0.05], [0.011, 0.66], [0.017, 0.68], [0.017, 0.7], [0.011, 0.72], [0.011, 1.34], [0.022, 1.37], [0.022, 1.42]], OLD, { sides: 10 })
    turned(g, [0, h0, d / 2 - 0.012], [[0.012, 0], [0.012, 1.42]], OLD, { sides: 8 })
    block(s, [0, h0 - 0.01, -d / 2 + 0.012], X, w - 0.02, h1 - h0 + 0.02, 0.024, wood(0.8), r, { skip: "" })
    face(y.of("bkVelvet"), [0, (h0 + h1) / 2, -d / 2 + 0.027], X, UP, w - 0.05, h1 - h0, (u, v) => mul([0.05, 0.022, 0.026], 0.5 + 0.9 * lumps(u * 5, v * 7, 2)), r, { cells: [6, 9] })
    plate(y.of("libPane"), [0, (h0 + h1) / 2, d / 2 - 0.006], X, UP, w - 0.04, h1 - h0 - 0.04, (u, v) => [u, v], [1, 1, 1])
    for (const i of both) plate(y.of("libPane"), [i * (w / 2 - 0.006), (h0 + h1) / 2, 0], [0, 0, -i], UP, d - 0.04, h1 - h0 - 0.04, (u, v) => [u, v], [1, 1, 1])
    const cloth = (h: number) => { y.of("bkVelvet").sheet(20, 10, (u, v) => { const [a, b] = [(u - 0.5) * (w - 0.08), (0.5 - v) * (d - 0.08)]; return [a, h + 0.012 * lumps(a * 9, b * 9, h) + 0.006 * Math.sin(a * 26 + b * 9), b] }, (u, v) => [u * w, v * d], (u, v) => mul([0.05, 0.08, 0.18], 0.6 + 1.1 * lumps(u * 9, v * 5, h))); block(s, [0, h - 0.03, 0], X, w - 0.05, 0.028, d - 0.05, wood(1.4), r, { skip: "" }) }
    for (const h of [h0 + 0.02, 1.12, 1.62]) cloth(h)
    // Gems on the lowest shelf, each on its own cushion, cut six ways.
    const gem = y.of("bkGem")
    const stones: P3[] = [[0.5, 0.01, 0.03], [0.01, 0.12, 0.42], [0.02, 0.32, 0.1], [0.5, 0.3, 0.02], [0.24, 0.02, 0.4], [0.02, 0.3, 0.36], [0.6, 0.62, 0.7]]
    stones.forEach((c, i) => { const o: P3 = [-0.36 + i * 0.12, h0 + 0.045, i % 2 ? 0.06 : 0.15]; const k = 0.03 + 0.013 * ((i * 7) % 3); turned(y.of("bkVelvet"), o, [[0.05, 0], [0.055, 0.012], [0.04, 0.02], [0, 0.016]], [0.12, 0.015, 0.02], { sides: 14 }); const q = add(o, UP, 0.024); for (let e = 0; e < 8; e++) { const [a, b] = [(e / 8) * TAU, ((e + 1) / 8) * TAU]; const p = (t: number, m: number, v: number): P3 => [q[0] + Math.cos(t) * k * m, q[1] + v * k, q[2] + Math.sin(t) * k * m]; const f = 1.4 + 1.6 * ((e * 5) % 3) / 2; gem.tri(p(b, 0.15, 0), p(b, 1, 0.8), p(a, 1, 0.8), [0, 0], [0, 0], [0, 0], mul(c, f)); gem.tri(p(b, 1, 0.8), p(b, 0.6, 1.25), p(a, 1, 0.8), [0, 0], [0, 0], [0, 0], mul(c, f * 1.6)); gem.tri(p(b, 0.6, 1.25), p(a, 0.6, 1.25), p(a, 1, 0.8), [0, 0], [0, 0], [0, 0], mul(c, f * 1.3)); gem.tri(p(b, 0.6, 1.25), [q[0], q[1] + k * 1.25, q[2]], p(a, 0.6, 1.25), [0, 0], [0, 0], [0, 0], mul(c, 2)) } })
    // Three daggers laid slantwise on the middle one.
    // Each lies on a slope of velvet, so whoever stands before the glass sees the whole of it.
    y.of("bkVelvet").quad([-w / 2 + 0.06, 1.13, 0.2], [w / 2 - 0.06, 1.13, 0.2], [w / 2 - 0.06, 1.42, -0.2], [-w / 2 + 0.06, 1.42, -0.2], [0, 0], [1, 0], [1, 0.5], [0, 0.5], [0.2, 0.02, 0.03])
    for (const [x, long, hilt, curveK] of [[-0.28, 0.34, [0.16, 0.02, 0.02], 0.0], [0, 0.4, [0.02, 0.05, 0.12], 0.05], [0.28, 0.32, [0.03, 0.09, 0.05], -0.03]] as [number, number, P3, number][]) {
      const a: P3 = [x - 0.13, 1.175, 0.16]
      const way = unit([0.62, 0.62, -0.86])
      const side = unit(cross(way, unit([0, 0.81, 0.58])))
      const pt = (f: number, q = 0) => add(add(a, way, f * long * 1.08), side, q + Math.sin(f * Math.PI) * curveK)
      tube(y.of("bsSteel"), Array.from({ length: 9 }, (_, i) => pt(0.32 + (i / 8) * 0.68)), (f) => [0.026 * Math.sqrt(1 - f * 0.98), 0.004], [1, 1, 1], { sides: 6, across: side })
      tube(y.of("libGoods"), [pt(0.02), pt(0.15), pt(0.29)], (f) => 0.011 + 0.003 * Math.sin(f * 24), hilt, { sides: 8 })
      tube(g, curve([pt(0.31, -0.055), pt(0.29, -0.03), pt(0.3, 0), pt(0.29, 0.03), pt(0.31, 0.055)], 10), 0.008, LEAF, { sides: 6 })
      turned(g, pt(0.0), [[0.012, 0], [0.018, 0.008], [0.012, 0.02], [0, 0.024]], LEAF, { axis: mul(way, -1), sides: 10 })
      turned(gem, pt(-0.05), [[0.008, 0], [0.006, 0.005], [0, 0.007]], mul(hilt, 5), { axis: mul(way, -1), sides: 8 })
    }
    // The idol: squat, long eared, its hands on its knees, worn smooth.
    const w0 = y.of("libTome")
    const o: P3 = [0.02, 1.645, 0.03]
    const ink = (k: number): P3 => mul([0.055, 0.034, 0.024], k)
    turned(w0, o, [[0.09, 0], [0.092, 0.02], [0.07, 0.028], [0.066, 0.04]], ink(1), { sides: 18 })
    turned(w0, add(o, UP, 0.035), [[0.05, 0], [0.066, 0.03], [0.06, 0.075], [0.045, 0.11], [0.034, 0.125], [0.05, 0.14], [0.06, 0.17], [0.054, 0.21], [0.03, 0.236], [0, 0.245]], (f) => ink(0.8 + f * 0.8), { sides: 20 })
    for (const i of both) {
      tube(w0, curve([add(o, [i * 0.05, 0.125, 0]), add(o, [i * 0.082, 0.09, 0.02]), add(o, [i * 0.05, 0.062, 0.062])], 9), 0.014, ink(1.4), { sides: 7 })
      tube(w0, curve([add(o, [i * 0.03, 0.045, 0.02]), add(o, [i * 0.07, 0.07, 0.05]), add(o, [i * 0.046, 0.04, 0.075])], 9), 0.02, ink(1.2), { sides: 7 })
      tube(w0, curve([add(o, [i * 0.052, 0.22, 0]), add(o, [i * 0.072, 0.19, 0]), add(o, [i * 0.064, 0.15, 0.004])], 7), (f) => [0.012, 0.007], ink(1.5), { sides: 6 })
      turned(y.of("libWard"), add(o, [i * 0.023, 0.205, 0.052]), [[0.006, 0], [0.004, 0.003], [0, 0.004]], [1, 1, 1], { axis: Z, sides: 8 })
    }
    turned(g, add(o, UP, 0.255), [[0.05, 0], [0.054, 0.008], [0.036, 0.02], [0.014, 0.034], [0, 0.06]], OLD, { sides: 12, lobes: 6, depth: 0.2 })
    for (const i of both) { rolled(y.of("libGoods"), [i * 0.3 - 0.1, 1.668, 0.05], [i * 0.3 + 0.1, 1.668, -0.02], 0.024, r, 12); turned(g, [i * 0.3, 1.64, 0.14], [[0.03, 0], [0.034, 0.03], [0.02, 0.05], [0.028, 0.08], [0.02, 0.1], [0, 0.12]], OLD, { sides: 14 }) }
  })
})

// ── The east wall ────────────────────────────────────────────────────────────
// A chimneypiece of black marble, the sword in its case over it.
const bsHearth = defineBuilder(z.object({ as: held, width: num(0.5, 6), height: num(1, 4), depth: num(0.2, 2), opening: z.tuple([num(0.3, 4), num(0.3, 3)]) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [W, H, D] = [p.width, p.height, p.depth]
    const [ow, oh] = p.opening
    const m = y.of("bkBreccia")
    const g = y.of("bkGilt")
    const ink = (k: number) => (q: P3): P3 => mul([0.15, 0.125, 0.12], k * (0.6 + 0.7 * lumps(q[0] * 2, q[1] * 2, 3)))
    const out = Z
    // Jambs and lintel, and the brick behind.
    for (const i of both) {
      slab(m, [i > 0 ? ow / 2 : -W / 2 + 0.06, 0, -D], [i > 0 ? W / 2 - 0.06 : -ow / 2, oh, 0.06], ink(1), { skip: "bn" })
      const c = i * (ow / 2 + 0.24)
      slab(m, [c - 0.15, 0, 0.06], [c + 0.15, 0.2, 0.2], ink(1.4), { skip: "bn" })
      lathe(m, [c, 0.2, 0.12], [[0.09, 0], [0.09, 0.03], [0.07, 0.05], [0.076, 0.07], [0.062, 0.09], [0.058, 0.6], [0.054, 0.76]], [0.32, 0.075, 0.045], { sides: 24 })
      for (const h of [0.27, 0.92]) turned(g, [c, h, 0.12], [[0.06, 0], [0.08, 0.008], [0.08, 0.02], [0.06, 0.03]], OLD, { sides: 18 })
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; const d: P3 = [Math.cos(a), 0, Math.sin(a)]; if (d[2] > -0.6) acanthus(g, add([c, 0.95, 0.12], d, 0.05), d, 0.13, 0.08, 0.06, OLD, [5, 6]) }
      slab(m, [c - 0.12, 1.08, 0.06], [c + 0.12, 1.13, 0.21], ink(1.6), { skip: "n" })
    }
    slab(m, [-W / 2 + 0.06, oh, -D], [W / 2 - 0.06, 1.13, 0.06], ink(1), { skip: "n" })
    run(y, straight([-ow / 2 - 0.02, oh + 0.115, 0.062], [ow / 2 + 0.02, oh + 0.115, 0.062], Z), { from: [0, -0.09], strips: [[0.006, -0.09], [0.012, -0.075, "bead"], [0.012, 0.075, "vine"], [0.012, 0.09, "bead"], [0, 0.092]] }, { tint: OLD })
    carving(y, "sun", [0, oh + 0.12, 0.09], X, UP, 0.3, 0.3, OLD)
    // The shelf.
    const lip = (h: number, pr: Profile, w = W / 2 - 0.04) => run(y, [{ o: [-w, h, 0], out: [-1, 0, 0], up: UP }, { o: [-w, h, 0.16], out: [-1, 0, 1], up: UP }, { o: [w, h, 0.16], out: [1, 0, 1], up: UP }, { o: [w, h, 0], out: X, up: UP }] as Frame[], pr, { stone: white })
    lip(1.12, { from: [0, 0], strips: [[0.02, 0.012, "bead"], [0.05, 0.04, "leaf"], [0.06, 0.05], [0.085, 0.06, "plain", [0.07, 0.06, 0.058]], [0.09, 0.1, "plain", [0.16, 0.14, 0.135]], [0.08, 0.108, "plain", [0.2, 0.17, 0.16]], [-0.3, 0.11, "plain", [0.12, 0.1, 0.1]]] })
    // The firebox.
    const soot = y.of("bsWood")
    for (const [a, b, c, d, k] of [[[-ow / 2, 0, -D + 0.12], [ow / 2, 0, -D + 0.12], [ow / 2, oh, -D + 0.12], [-ow / 2, oh, -D + 0.12], 1], [[-ow / 2, 0, 0.06], [-ow / 2, 0, -D + 0.12], [-ow / 2, oh, -D + 0.12], [-ow / 2, oh, 0.06], 0.7], [[ow / 2, 0, -D + 0.12], [ow / 2, 0, 0.06], [ow / 2, oh, 0.06], [ow / 2, oh, -D + 0.12], 0.7], [[-ow / 2, 0.02, 0.06], [ow / 2, 0.02, 0.06], [ow / 2, 0.02, -D + 0.12], [-ow / 2, 0.02, -D + 0.12], 0.8]] as [P3, P3, P3, P3, number][]) soot.quad(a, b, c, d, [0, 0], [1.2, 0], [1.2, 0.9], [0, 0.9], mul([0.08, 0.05, 0.04], k), mul([0.08, 0.05, 0.04], k), mul([0.02, 0.016, 0.015], k), mul([0.02, 0.016, 0.015], k))
    for (let c = 0; c < 8; c++) for (let x = -ow / 2 + (c % 2 ? 0 : -0.09); x < ow / 2; x += 0.2) { const [a, b] = [Math.max(-ow / 2, x), Math.min(ow / 2, x + 0.19)]; if (b - a > 0.02) face(m, [(a + b) / 2, 0.06 + c * 0.108, -D + 0.13], X, UP, b - a, 0.098, mul([0.34, 0.11, 0.06], r(0.4, 1) * (1 - 0.7 * step(0.2, 0.7, c / 8))), r) }
    // An iron grate with the night's fire burnt down to coals.
    const iron = y.of("wyrmIron")
    for (const i of both) { turned(iron, [i * 0.42, 0.02, 0.0], [[0.05, 0], [0.03, 0.02], [0.016, 0.06], [0.03, 0.14], [0.018, 0.2], [0.03, 0.3], [0.044, 0.34], [0.03, 0.38], [0, 0.4]], [0.7, 0.62, 0.5], { sides: 12 }); tube(iron, [[i * 0.42, 0.1, 0], [i * 0.42, 0.1, -0.4]], 0.014, [0.5, 0.5, 0.5], { sides: 6 }) }
    for (let i = 0; i < 9; i++) tube(iron, curve([[-0.4 + i * 0.1, 0.26, -0.02], [-0.4 + i * 0.1, 0.13, -0.03], [-0.4 + i * 0.1, 0.12, -0.38]], 7), 0.009, [0.5, 0.5, 0.5], { sides: 5 })
    for (const h of [0.14, 0.26]) tube(iron, [[-0.42, h, -0.02], [0.42, h, -0.02]], 0.011, [0.5, 0.5, 0.5], { sides: 6 })
    const coal = y.of("bsEmber")
    const ash = y.of("libGoods")
    for (let i = 0; i < 46; i++) {
      const o: P3 = [r(-0.38, 0.38), r(0.14, 0.2), r(-0.34, -0.05)]
      const k = r(0.03, 0.06)
      const hot = r() < 0.42
      turned(hot ? coal : ash, o, [[k * 0.5, 0], [k, k * 0.4], [k * 0.8, k], [0, k * 1.2]], hot ? [1, 1, 1] : mul([0.09, 0.075, 0.07], r(0.5, 1.6)), { sides: 6 })
    }
    for (const [x, a] of [[-0.12, 0.3], [0.14, -0.25], [0.02, 0.08]] as P2[]) tube(ash, curve([[x - 0.26, 0.24 + Math.abs(a) * 0.1, -0.2 + a * 0.3], [x, 0.26, -0.2], [x + 0.26, 0.23, -0.2 - a * 0.3]], 7), 0.045, (f, q) => mul([0.07, 0.05, 0.045], 0.5 + 0.9 * lumps(f * 9, q)), { sides: 8 })
    for (const [x, q, k] of [[-0.2, -0.2, 0.17], [-0.05, -0.16, 0.24], [0.1, -0.22, 0.2], [0.24, -0.18, 0.14], [0.02, -0.26, 0.28]]) flame(ctx, [x, 0.25, q], k, 0)
    glowOn(ctx, [0, 0.3, -0.12], Z, 1.1, "bhBlaze", 0)
    // A fender, and a clock and two urns on the shelf.
    run(y, [{ o: [-0.8, 0.0, 0.06], out: [-1, 0, 0], up: UP }, { o: [-0.8, 0, 0.42], out: [-1, 0, 1], up: UP }, { o: [0.8, 0, 0.42], out: [1, 0, 1], up: UP }, { o: [0.8, 0, 0.06], out: X, up: UP }] as Frame[], { from: [0, 0], strips: [[0.012, 0.01], [0.004, 0.07, "vine"], [0.012, 0.08], [0.012, 0.1, "bead"], [-0.016, 0.1]] }, { tint: OLD })
    slab(m, [-W / 2 + 0.1, 0, 0.06], [W / 2 - 0.1, 0.012, 0.44], ink(1.6), { skip: "bn" })
    const shelfTop = 1.23
    slab(m, [-0.16, shelfTop, 0], [0.16, shelfTop + 0.06, 0.18], ink(1.4), { skip: "b" })
    turned(g, [0, shelfTop + 0.22, 0.06], [[0.15, 0], [0.155, 0.05], [0.14, 0.08], [0.12, 0.076], [0.112, 0.08]], OLD, { sides: 30, axis: Z })
    turned(y.of("wyrmGlaze"), [0, shelfTop + 0.22, 0.137], [[0.115, 0], [0, 0.004]], [0.8, 0.76, 0.66], { sides: 28, axis: Z })
    for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; slab(iron, [Math.cos(a) * 0.092 - 0.004, shelfTop + 0.22 + Math.sin(a) * 0.092 - 0.004, 0.141], [Math.cos(a) * 0.092 + 0.004, shelfTop + 0.22 + Math.sin(a) * 0.092 + 0.004, 0.144], [0.05, 0.05, 0.05]) }
    tube(iron, [[0, shelfTop + 0.22, 0.146], [0.045, shelfTop + 0.275, 0.146]], 0.003, [0.05, 0.05, 0.05], { sides: 4 })
    tube(iron, [[0, shelfTop + 0.22, 0.147], [-0.014, shelfTop + 0.305, 0.147]], 0.0025, [0.05, 0.05, 0.05], { sides: 4 })
    spray(g, [0, shelfTop + 0.36, 0.1], Z, UP, 0.12, OLD, 2)
    for (const i of both) {
      turned(m, [i * 0.62, shelfTop, 0.1], [[0.07, 0], [0.07, 0.02], [0.03, 0.05], [0.03, 0.08], [0.08, 0.15], [0.1, 0.22], [0.08, 0.29], [0.05, 0.31], [0.07, 0.34], [0.06, 0.34], [0.03, 0.3]], [0.2, 0.06, 0.04], { sides: 24 })
      for (const h of [0.15, 0.3]) turned(g, [i * 0.62, shelfTop + h, 0.1], [[0.06, 0], [0.086, 0.006], [0.086, 0.014], [0.05, 0.02]], OLD, { sides: 20 })
      stub(y, ctx, [i * 0.92, shelfTop, 0.1], r, { high: 0.16, halo: 0.4 })
      stub(y, ctx, [i * 0.8, shelfTop, 0.14], r, { high: 0.1, halo: 0.3 })
    }

    // Over it, his grandfather's sword under glass.
    const c: P3 = [0, 2.9, 0]
    const [bw, bh] = [1.72, 0.52]
    const s: Side = { y, r, o: [-W / 2, 0, 0], right: X, long: W, lamps: [] }
    back(s, 0, W, 1.2, 2.45, 0.9)
    panel(s, 0.1, W - 0.1, 1.66, 2.5, { p: PLAIN })
    carving(y, "rinceau", on(s, W / 2, 2.08, 0.03), X, UP, W - 1.0, 0.44, lerp3(CUT, OLD, 0.25))
    face(y.of("bkVelvet"), add(c, Z, 0.02), X, UP, bw, bh, (u, v) => mul([0.24, 0.018, 0.026], 0.6 + 0.5 * lumps(u * 6, v * 3, 5) + 0.45 * Math.exp(-(((v - 0.5) / 0.3) ** 2))), r, { cells: [18, 8] })
    run(y, around(add(c, Z, 0.01), X, UP, bw, bh), { from: [0, 0], strips: [[0.1, 0], [0.11, 0.02, "bead"], [0.115, 0.07, "vine"], [0.12, 0.085, "bead"], [0.13, 0.1], [0.12, 0.13, "leaf"], [0.02, 0.16, "plain", wood(1.4)], [0, 0.17, "plain", wood(0.6)]] }, { tint: OLD, stone: white })
    plate(y.of("libPane"), add(c, Z, 0.1), X, UP, bw, bh, (u, v) => [u, v], [1, 1, 1])
    crest(s, W / 2, c[1] + bh / 2 + 0.17, 0.5)
    // It hangs in its scabbard: black leather, its throat and chape chased, a line of signs burning down it.
    const at = (x: number, v = 0, f = 0.062): P3 => [c[0] - x * 1.26 - 0.06, c[1] + v * 1.2 - 0.05 * (x / 0.7) ** 2 + 0.03, f]
    const sheath = Array.from({ length: 25 }, (_, i) => at(0.24 - (i / 24) * 0.98))
    tube(y.of("libHide"), sheath, (f) => [0.046 * (1 - 0.35 * f ** 2), 0.014], [0.05, 0.04, 0.042], { sides: 12, across: UP })
    for (const [f0, f1] of [[0, 0.11], [0.3, 0.34], [0.62, 0.65], [0.88, 1]]) tube(g, Array.from({ length: 6 }, (_, i) => at(0.24 - lerp(f0, f1, i / 5) * 0.98)), (f) => [0.051 * (1 - 0.35 * lerp(f0, f1, f) ** 2) + 0.002 * Math.sin(f * 18), 0.0165], LEAF, { sides: 12, across: UP })
    turned(g, at(-0.75), [[0.02, 0], [0.024, 0.01], [0.012, 0.024], [0.016, 0.034], [0, 0.044]], LEAF, { sides: 12, axis: X })
    for (let k = 0; k < 15; k++) {
      const f = 0.13 + (k / 14) * 0.73
      if (Math.abs(f - 0.32) < 0.03 || Math.abs(f - 0.635) < 0.03) continue
      const o = at(0.24 - f * 0.98, 0, 0.077)
      const q = (a: number, b: number): P3 => [o[0] + a * 0.012, o[1] + b * 0.024, o[2]]
      const mark = ([[q(-1, -1), q(0, 1), q(1, -1)], [q(-1, 1), q(-1, -1), q(1, 0)], [q(0, -1), q(0, 1), q(1, 0.2)], [q(-1, 0), q(0, 1), q(1, 0), q(0, -1)], [q(1, 1), q(-1, 0.3), q(1, -0.3), q(-1, -1)]] as P3[][])[k % 5]
      tube(y.of("libWard"), mark, 0.0028, [1, 1, 1], { sides: 4 })
    }
    // Guard, grip and pommel.
    tube(g, curve([at(0.255, -0.14), at(0.285, -0.09), at(0.262, 0), at(0.285, 0.09), at(0.255, 0.14)], 18), (f) => 0.013 + 0.006 * Math.abs(f - 0.5) * 2, LEAF, { sides: 8 })
    for (const i of both) turned(g, at(0.252, i * 0.145), [[0.012, 0], [0.02, 0.01], [0.012, 0.024], [0, 0.03]], LEAF, { sides: 10, axis: [0, i, 0] })
    tube(y.of("libHide"), Array.from({ length: 13 }, (_, i) => at(0.28 + (i / 12) * 0.2)), (f) => 0.017 + 0.0025 * Math.sin(f * 50), [0.16, 0.018, 0.02], { sides: 10 })
    turned(g, at(0.48), [[0.014, 0], [0.03, 0.012], [0.036, 0.03], [0.026, 0.05], [0.01, 0.06], [0, 0.064]], LEAF, { sides: 16, axis: [-1, 0, 0], lobes: 8, depth: 0.1 })
    turned(y.of("bkGem"), at(0.512, 0, 0.096), [[0.016, 0], [0.012, 0.008], [0, 0.012]], [0.02, 0.1, 0.4], { sides: 12, axis: Z })
    for (const x of [-0.5, 0.1]) { turned(g, at(x, -0.06, 0.03), [[0.02, 0], [0.012, 0.012], [0.01, 0.05], [0.016, 0.056], [0, 0.066]], OLD, { sides: 10, axis: Z }); tube(g, curve([at(x, -0.06, 0.085), at(x, -0.045, 0.1), at(x, -0.02, 0.102)], 5), 0.006, OLD, { sides: 6 }) }
  })
})
// The great tapestry, on rings. Its near edge stands off the wall a hand's breadth, as cloth does over a door.
const bsTapestry = defineBuilder(z.object({ width: num(0.5, 6), height: num(1, 5) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const [w, h] = [p.width, p.height]
    const seed = r(0, 20)
    const swell = (u: number, v: number) => 0.06 + (Math.sin(u * 15 + seed) * 0.02 + Math.sin(u * 6 + seed * 2) * 0.024) * (1 - v * 0.75) + 0.09 * Math.exp(-(((u - 0.96) / 0.1) ** 2)) * (1 - v) ** 0.7
    const at = (u: number, v: number): P3 => [(u - 0.5) * w, (v - 1) * h + Math.sin(u * 5 + seed) * 0.01 * (1 - v), swell(u, v)]
    const lit = (u: number) => 0.62 + 0.42 * (Math.sin(u * 15 + seed + 1.1) * 0.5 + 0.5)
    const [b, c] = [0.17 / w, 0.17 / h]
    const uv = within(CANVAS.marius, 8)
    const part = (name: string, u0: number, u1: number, v0: number, v1: number, tex: (u: number, v: number) => P2, k: number, cells: P2) => y.of(name).sheet(cells[0], cells[1], (u, v) => at(lerp(u0, u1, u), lerp(v0, v1, v)), tex, (u) => mul(white, lit(lerp(u0, u1, u)) * k))
    part("bhTapestry", b, 1 - b, c, 1 - c, uv, 0.95, [22, 12])
    const edge = 0.186
    part("bhRunner", 0, b, 0, 1, (u, v) => [u * edge, (v * h) / 1.25], 0.9, [4, 12])
    part("bhRunner", 1 - b, 1, 0, 1, (u, v) => [1 - edge + u * edge, (v * h) / 1.25], 0.9, [4, 12])
    part("bhRunner", b, 1 - b, 0, c, (u, v) => [v * edge, (u * w) / 1.25], 0.9, [22, 2])
    part("bhRunner", b, 1 - b, 1 - c, 1, (u, v) => [edge - v * edge, (u * w) / 1.25], 0.9, [22, 2])
    const g = y.of("bkGilt")
    g.sheet(26, 1, (u, v) => add(at(u, 0), UP, (v - 1) * 0.11 + 0.01), (u, v) => [(u * w) / 0.9, 1 - 7 / 8 + (0.02 + v * 0.96) / 8], (_, v) => mul(OLD, 0.4 + 0.5 * v))
    const rod: P3 = [0, 0.07, 0.08]
    tube(g, [add(rod, X, -w / 2 - 0.12), add(rod, X, w / 2 + 0.12)], 0.022, OLD, { sides: 10 })
    for (const i of both) turned(g, add(rod, X, i * (w / 2 + 0.12)), [[0.012, 0], [0.04, 0.02], [0.045, 0.05], [0.02, 0.08], [0.03, 0.11], [0, 0.17]], OLD, { sides: 12, axis: [i, 0, 0] })
    for (let i = 0; i < 12; i++) { const x = ((i + 0.5) / 12 - 0.5) * w; tube(g, Array.from({ length: 13 }, (_, k): P3 => { const a = (k / 12) * TAU; return [x, 0.05 + Math.cos(a) * 0.045, 0.08 + Math.sin(a) * 0.036] }), 0.004, OLD, { sides: 4, caps: false }) }
  })
})

// ── Over the desk and by the door ────────────────────────────────────────────
// A lamp of silvered bronze: eight arms rolling out of a turned stem, a second tier over them, a little cut glass.
const bsLamp = defineBuilder(z.object({ as: held, ring: num(1, 6), top: num(2, 8), radius: num(0.3, 2) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const g = y.of("bsSilver")
    const c = y.of("bkCrystal")
    const [h, R] = [p.ring, p.radius]
    const t = (k: number) => mul(SILVER, k)
    for (let q = h + 0.78, i = 0; q < p.top; q += 0.052, i++) tube(g, Array.from({ length: 9 }, (_, k): P3 => { const a = (k / 8) * TAU; return i % 2 ? [Math.cos(a) * 0.016, q + Math.sin(a) * 0.034, 0] : [0, q + Math.sin(a) * 0.034, Math.cos(a) * 0.016] }), 0.0055, t(0.9), { sides: 5, caps: false })
    turned(g, [0, p.top - 0.07, 0], [[0.02, 0], [0.09, 0.02], [0.13, 0.05], [0.13, 0.07]], t(1), { sides: 20 })
    turned(g, [0, h - 0.36, 0], [[0, 0], [0.02, 0.012], [0.03, 0.04], [0.014, 0.07], [0.05, 0.11], [0.09, 0.18], [0.1, 0.25], [0.06, 0.32], [0.03, 0.36], [0.05, 0.4], [0.075, 0.44], [0.05, 0.5], [0.026, 0.54], [0.028, 0.66], [0.05, 0.7], [0.066, 0.78], [0.05, 0.85], [0.024, 0.9], [0.024, 1], [0.05, 1.04], [0.03, 1.1], [0.012, 1.14]], (f, a) => t(0.75 + 0.35 * Math.abs(Math.sin(a * TAU * 4 + f * 3))), { sides: 24, lobes: 8, depth: 0.09 })
    const tier = (n: number, reach: number, up: number, k: number, from: number) => {
      for (let i = 0; i < n; i++) {
        const a = ((i + from) / n) * TAU
        const d: P3 = [Math.cos(a), 0, Math.sin(a)]
        const q = (f: number, v: number): P3 => add([0, h + up + v * k, 0], d, f * reach)
        tube(g, curve([q(0.06, 0.05), q(0.24, 0.12), q(0.36, -0.02), q(0.55, -0.17), q(0.82, -0.16), q(1, -0.02), q(1, 0.06)], 22), (f) => 0.0165 * k * (1.2 - 0.45 * f), t(1), { sides: 8, caps: false })
        // Two curls spring from each arm and a leaf lies along it.
        tube(g, curve([q(0.5, -0.15), q(0.62, -0.02), q(0.74, 0.02), q(0.78, -0.06), q(0.7, -0.09), q(0.67, -0.05)], 16), (f) => 0.011 * k * (1.1 - 0.55 * f), t(1), { sides: 6 })
        tube(g, curve([q(0.3, 0.06), q(0.42, 0.16), q(0.52, 0.13), q(0.5, 0.05), q(0.45, 0.07)], 14), (f) => 0.01 * k * (1.1 - 0.55 * f), t(1), { sides: 6 })
        foil(g, q(0.5, -0.17), unit(add(DOWN, d, 0.3)), d, 0.26 * k, 0.1 * k, t(1), 0, [6, 9])
        turned(g, q(1, 0.05), ([[0.014, 0], [0.03, 0.012], [0.062, 0.03], [0.066, 0.04], [0.04, 0.034], [0.024, 0.04], [0.028, 0.075], [0.018, 0.08]] as P2[]).map(([b, v]): P2 => [b * k, v * k]), t(1), { sides: 16 })
        taper(y, ctx, add(q(1, 0.05), UP, 0.072 * k), r, { high: 0.16, halo: 0.36, size: 0.062, pan: 0 })
        for (let e = 0; e < 5; e++) { const b = (e / 5) * TAU + a; drop(c, add(add(q(1, 0.05), UP, 0.034 * k), [Math.cos(b), 0, Math.sin(b)], 0.06 * k), 0.009, 0.07, b) }
        drop(c, add(q(1, 0.02), UP, 0), 0.013, 0.1, a)
      }
    }
    tier(8, R, 0.02, 1, 0.25)
    tier(4, R * 0.52, 0.42, 0.8, 0.5)
    drop(c, [0, h - 0.35, 0], 0.03, 0.12, 0.3)
  })
})
// A globe of the known world in a brass meridian, on three turned legs.
const bsGlobe = defineBuilder(z.object({ as: held, spin: num(-360, 360).default(40) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [c, R] = [[0, 0.98, 0] as P3, 0.265]
    const s = y.of("bsGloss")
    const g = y.of("bkGilt")
    const spin = (p.spin * Math.PI) / 180
    const axis = unit([Math.sin(0.41), Math.cos(0.41), 0])
    const e1 = unit(cross(axis, Z))
    const e2 = cross(e1, axis)
    // Two charts, one for each side of the world.
    y.of("libPage").sheet(48, 24, (u, v) => { const [a, b] = [-u * TAU + spin, (v - 0.5) * Math.PI]; return add(add(add(c, e1, Math.cos(a) * Math.cos(b) * R), e2, Math.sin(a) * Math.cos(b) * R), axis, Math.sin(b) * R) }, (u, v) => { const f = (u * 2) % 1.0000001; const k = u > 0.5 ? 1 : 0; return [(k * 682 + 3 + f * 676) / 2048, 1 - (1600 + 3 + (1 - v) * 378) / 2048] }, (u, v) => mul([0.72, 0.6, 0.42], (0.75 + 0.4 * lumps(u * 9, v * 6)) * (0.8 + 0.2 * Math.sin(v * Math.PI))))
    for (const v of [0.5]) tube(g, Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * TAU; const b = (v - 0.5) * Math.PI; return add(add(add(c, e1, Math.cos(a) * Math.cos(b) * (R + 0.001)), e2, Math.sin(a) * Math.cos(b) * (R + 0.001)), axis, Math.sin(b) * R) }), 0.0025, mul(OLD, 0.7), { sides: 4, caps: false })
    // The meridian, the horizon it turns in, and the pins.
    tube(g, Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * TAU; return add(add(c, axis, Math.cos(a) * (R + 0.02)), e1, Math.sin(a) * (R + 0.02)) }), [0.005, 0.013], OLD, { sides: 6, across: Z, caps: false })
    for (const i of both) turned(g, add(c, axis, i * (R + 0.004)), [[0.012, 0], [0.014, 0.01], [0.006, 0.02], [0.01, 0.034], [0, 0.044]], OLD, { axis: mul(axis, i), sides: 10 })
    turned(s, [0, c[1] - 0.02, 0], [[R + 0.03, 0], [R + 0.066, 0.004], [R + 0.072, 0.02], [R + 0.066, 0.034], [R + 0.03, 0.036]], mul(GLOSS, 0.9), { sides: 48 })
    turned(g, [0, c[1] + 0.017, 0], [[R + 0.03, 0], [R + 0.032, 0.004], [R + 0.04, 0.004], [R + 0.042, 0]], OLD, { sides: 48 })
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4
      const d: P3 = [Math.cos(a), 0, Math.sin(a)]
      const o = add([0, 0, 0], d, R + 0.036) as P3
      lathe(s, o, [[0.018, 0], [0.032, 0.012], [0.032, 0.04], [0.018, 0.06], [0.024, 0.1], [0.036, 0.18], [0.03, 0.26], [0.018, 0.32], [0.028, 0.35], [0.028, 0.37], [0.018, 0.4], [0.03, 0.5], [0.036, 0.6], [0.024, 0.72], [0.016, 0.78], [0.026, 0.82], [0.026, 0.94]], (f) => mul(GLOSS, 0.6 + 0.5 * f), { sides: 14 })
      turned(g, add(o, UP, 0.34), [[0.024, 0], [0.034, 0.006], [0.034, 0.014], [0.024, 0.02]], OLD, { sides: 12 })
      tube(s, curve([add(o, UP, 0.22), add(add([0, 0, 0], d, R * 0.5), UP, 0.17), [0, 0.2, 0]], 8), 0.014, mul(GLOSS, 0.8), { sides: 7 })
    }
    turned(s, [0, 0.12, 0], [[0, 0], [0.03, 0.01], [0.05, 0.06], [0.03, 0.12], [0.02, 0.16], [0, 0.2]], GLOSS, { sides: 14 })
    void r
  })
})

export const BLACKTHORN_STUDY = { bsNorth, bsBoughs, bsSide, bsSouth, bsCeiling, bsCarpet, bsDesk, bsWing, bsGuest, bsCredenza, bsCorner, bsBooks, bsVitrine, bsHearth, bsTapestry, bsLamp, bsGlobe }
