import { z } from "zod"
import { TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { acanthus, arc, arched, balustrade, capital, carving, column, FILLET, inlay, medal, PICTURE, type Profile, run, sconce, straight, taper } from "./blackthorn-kit"
import { add, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP } from "./fair"
import { LIBRARY_FITTINGS } from "./grandlibrary-fittings"
import { block, corbel, DEEP, EBONY, face, ladder, lamplight, lathe, ledge, type Lod, NUT, OLD_GOLD, pile, rails, rod, RUBBED, shelfCase, shelve, spray, statue, tint, truss } from "./library-books"
import { type BuildCtx, coord, defineBuilder, num } from "./types"
import { held, hold } from "./wild"
import { cross, curve, flame, leaf, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// The Old Grand Library as Opus 5.6 builds it: a nave of black walnut and gilt, its piers carved as oaks whose boughs
// become the ribs of a vault painted with the stars, under a dome of leaded glass. Books and cases: library-books.ts.
// Tables, seats, lamps and the archives: grandlibrary-fittings.ts. Finishes, layout and light:
// asset-library/alternatives/old-library.ts.
//
// `as` names the set's own part, whose solids and anchors are kept (`hold`). The room is drawn in the set's own metres.

const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const both = [-1, 1] as const
export const SPAN = 7.8
export const SPRING = 12
const ROOF = 12.4
const PIERS = [-12, -5.75, 0.5, 6.75, 13, 19.25, 25.5, 31.75, 38]
const BAYS: P2[] = [[-12, -7.8], [7.8, 13], [13, 19.25], [19.25, 25.5], [25.5, 31.75], [31.75, 38]]
// Vertex tones of the painted plaster and the dark stone.
const SKY: P3 = [0.86, 0.92, 1]
const SLATE: P3 = [0.5, 0.47, 0.46]

function yard(ctx: BuildCtx, make: (y: Yard, r: Rand) => void) { const y = new Yard(ctx); make(y, ctx.rand); y.pour() }
// A gilt garland wound up a column, carved on a band that hugs it. `R` is the column's radius at a share of the way up.
function garland(y: Yard, o: P3, R: (f: number) => number, h0: number, h1: number, turns: number, wide = 0.2, n = 40) {
  const p = (f: number): P3 => { const a = f * turns * TAU + 0.6; return [o[0] + Math.cos(a) * R(f), o[1] + lerp(h0, h1, f), o[2] + Math.sin(a) * R(f)] }
  run(y, Array.from({ length: n + 1 }, (_, i) => { const f = i / n; const q = p(f); const out = unit([q[0] - o[0], 0, q[2] - o[2]]); const t = unit(sub(p(f + 0.002), p(f - 0.002))); const up = cross(t, out); return { o: q, out, up: up[1] < 0 ? mul(up, -1) : up } }), { from: [0, -wide / 2], strips: [[0.02, -wide * 0.46, "plain", EBONY], [0.032, -wide * 0.34, "bead"], [0.04, wide * 0.34, "vine"], [0.032, wide * 0.46, "bead"], [0, wide / 2, "plain", EBONY]] }, { smooth: true, tint: [0.72, 0.66, 0.54] })
  // A rose covers each end of it.
  for (const f of [0, 1]) { const q = p(f); const out = unit([q[0] - o[0], 0, q[2] - o[2]]); medal(y, "rose", add(q, out, 0.046), cross(UP, out), UP, wide * 0.72, [0.72, 0.66, 0.54]); turned(y.of("bkGilt"), add(q, out, 0.01), [[wide * 0.76, 0], [wide * 0.78, 0.03], [wide * 0.68, 0.045]], [0.72, 0.66, 0.54], { axis: out, sides: 14 }) }
}

// ── Arched windows and the walls they stand in ───────────────────────────────
interface Hole { c: number; w: number; sill: number; crown: number }
const headOf = (h: Hole, x: number) => h.crown - h.w / 2 + Math.sqrt(Math.max(0, (h.w / 2) ** 2 - (x - h.c) ** 2))
type Line = (x: number) => number
// A wall seen along `right`, between two lines, with arched holes in it. `o` is where x and y are nought.
function pierced(s: Soup, o: P3, right: P3, x0: number, x1: number, low: Line, high: Line, holes: Hole[], tone: (x: number, y: number) => P3, { fine = 5, rows = 3 }: { fine?: number; rows?: number } = {}) {
  const cuts = [x0, x1, ...holes.flatMap((h) => [h.c - h.w / 2, h.c + h.w / 2])].filter((x) => x >= x0 - 1e-6 && x <= x1 + 1e-6).sort((a, b) => a - b)
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]]
    if (b - a < 1e-3) continue
    const hole = holes.find((h) => Math.abs((a + b) / 2 - h.c) < h.w / 2)
    const n = hole ? 14 : fine
    const at = (u: number) => (hole ? lerp(a, b, 0.5 - Math.cos(u * Math.PI) / 2) : lerp(a, b, u))
    const strip = (lo: Line, hi: Line) => s.sheet(n, rows, (u, v) => { const x = at(u); return add(add(o, right, x), UP, lerp(lo(x), Math.max(lo(x), hi(x)), v)) }, (u, v) => { const x = at(u); return [x, lerp(lo(x), hi(x), v)] }, (u, v) => { const x = at(u); return tone(x, lerp(lo(x), hi(x), v)) })
    if (hole) { strip(low, () => hole.sill); strip((x) => headOf(hole, x), high) } else strip(low, high)
  }
}
// Walnut mouldings beside walnut boards: the same dark, a little warmer.
const WALL: P3 = [0.95, 0.84, 0.74]
const TRIM: Profile = { from: [0, 0], strips: [[0.05, 0, "plain", EBONY], [0.07, 0.03, "bead"], [0.1, 0.09, "plain", NUT], [0.1, 0.14, "leaf"], [0.06, 0.19, "plain", EBONY], [0, 0.2]] }
// The window in a hole: glass set back, a stone mullion with a round light over its two lancets, iron bars, a gilt rim.
function glazed(y: Yard, o: P3, right: P3, h: Hole, cell: number, { deep = 0.36, lights = 2, fine = true, rim = true, glass = "libGlass", stone = SLATE }: { deep?: number; lights?: number; fine?: boolean; rim?: boolean; glass?: string; stone?: P3 } = {}) {
  const out = cross(right, UP)
  const foot = add(add(o, right, h.c), UP, h.sill)
  const [w, tall, R] = [h.w, h.crown - h.sill, h.w / 2]
  const back = add(foot, out, -deep)
  const uv = glass === "libGlass" ? (u: number, v: number): P2 => [(cell + 0.01 + u * 0.98) / 4, v] : (u: number, v: number): P2 => [u, v]
  arched(y.of(glass), back, right, UP, w, tall, uv, (u, v) => mul([1, 1, 1], 0.78 + 0.3 * v - 0.12 * Math.abs(u - 0.5)), 14)
  const spring = tall - R
  const line: P3[] = [add(foot, right, R), ...arc(add(foot, UP, spring), right, UP, out, R, { n: 14 }).map((f) => f.o), add(foot, right, -R)]
  const s = y.of("libCase")
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]]
    s.quad(a, b, add(b, out, -deep), add(a, out, -deep), [0, 0.93], [0.1, 0.93], [0.1, 0.95], [0, 0.95], mul(stone, 0.8), mul(stone, 0.8), mul(stone, 1.5), mul(stone, 1.5))
  }
  s.quad(add(foot, right, -R), add(foot, right, R), add(add(foot, right, R), out, -deep), add(add(foot, right, -R), out, -deep), [0, 0.93], [0.1, 0.93], [0.1, 0.95], [0, 0.95], mul(stone, 1.1), mul(stone, 1.1), mul(stone, 2), mul(stone, 2))
  const front = add(back, out, 0.05)
  const bar = (pts: P3[], k: number | P2, sides = 4) => tube(s, pts, k, mul(stone, 0.75), { sides, caps: false })
  const top = (x: number) => spring + Math.sqrt(Math.max(0, R * R - x * x))
  const lane = w / lights
  for (let i = 1; i < lights; i++) { const x = -R + i * lane; bar([add(front, right, x), add(add(front, right, x), UP, spring - lane * 0.1)], [0.045, 0.06]) }
  if (lights > 1) {
    const q = lane / 2
    for (let i = 0; i < lights; i++) bar(arc(add(add(front, right, -R + (i + 0.5) * lane), UP, spring - q * 0.6), right, UP, out, q, { n: 8 }).map((f) => f.o), [0.04, 0.055])
    const eye = R * 0.33
    bar(Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * TAU; return add(add(front, right, Math.cos(a) * eye), UP, spring + R * 0.46 + Math.sin(a) * eye) }), 0.035)
  }
  if (fine) for (let j = 1; j * 0.62 < spring; j++) bar([add(add(front, right, -R), UP, j * 0.62), add(add(front, right, R), UP, j * 0.62)], 0.011, 3)
  void top
  if (!rim) return
  run(y, straight(add(foot, right, R), add(add(foot, right, R), UP, spring), out, right), TRIM, { stone: [1.5, 1.4, 1.35] })
  run(y, straight(add(foot, right, -R), add(add(foot, right, -R), UP, spring), out, mul(right, -1)), TRIM, { stone: [1.5, 1.4, 1.35] })
  run(y, arc(add(foot, UP, spring), right, UP, out, R, { n: 16 }), TRIM, { smooth: true, stone: [1.5, 1.4, 1.35] })
  run(y, straight(add(add(foot, right, -R - 0.24), UP, -0.14), add(add(foot, right, R + 0.24), UP, -0.14), out), { from: [0, 0], strips: [[0.08, 0.03, "leaf"], [0.12, 0.06, "plain", NUT], [0.14, 0.1, "bead"], [0.14, 0.14, "plain", NUT], [-0.05, 0.14, "plain", NUT]] })
}

// ── The vault ────────────────────────────────────────────────────────────────
// Boughs that have been worked into ribs: walnut, with a gilt fillet down each edge and leaves on the underside.
const RIB = (k: number): Profile => ({ from: [-0.3 * k, 0.06], strips: [[-0.3 * k, -0.07 * k, "plain", EBONY], [-0.24 * k, -0.11 * k, "bead"], [-0.21 * k, -0.18 * k, "plain", EBONY], [-0.17 * k, -0.25 * k, "leaf"], [-0.11 * k, -0.29 * k, "plain", EBONY], [0.11 * k, -0.29 * k, "vine"], [0.17 * k, -0.25 * k, "plain", EBONY], [0.21 * k, -0.18 * k, "leaf"], [0.24 * k, -0.11 * k, "plain", EBONY], [0.3 * k, -0.07 * k, "bead"], [0.3 * k, 0.06, "plain", EBONY]] })
const rise = (a: number) => Math.min(4.6, a * 1.5)
const lunette = (z0: number, z1: number) => { const [a, c] = [(z1 - z0) / 2, (z0 + z1) / 2]; const H = rise(a); return { a, c, H, top: (w: number) => SPRING + H * Math.sqrt(Math.max(0, 1 - ((w - c) / a) ** 2)) } }
function vaultBay(y: Yard, z0: number, z1: number, cell: number) {
  const s = y.of("libVault")
  const { a, c, H, top } = lunette(z0, z1)
  const turnOf = (w: number) => Math.asin((top(w) - SPRING) / SPAN)
  // The dark of old candle smoke in the corners and along the ribs.
  const shade = (w: number, h: number): P3 => { const near = Math.min(w - z0, z1 - w); return mul(SKY, (0.4 + 0.6 * step(0, 1.1, near)) * (0.72 + 0.28 * step(13, 18, h)) * (0.78 + 0.4 * lumps(w * 0.7, h * 0.7, cell))) }
  for (const side of both) {
    const along = (u: number) => c - side * a * Math.cos(u * Math.PI)
    s.sheet(18, 10, (u, v) => { const w = along(u); const t = lerp(turnOf(w), Math.PI / 2, v); return [side * SPAN * Math.cos(t), SPRING + SPAN * Math.sin(t), w] }, (u, v) => { const w = along(u); return [w, lerp(turnOf(w), Math.PI / 2, v) * SPAN] }, (u, v) => { const w = along(u); return shade(w, SPRING + SPAN * Math.sin(lerp(turnOf(w), Math.PI / 2, v))) })
    // The lunette's own little vault, run in from the wall until it meets the great one.
    const back = (u: number) => c + side * a * Math.cos(u * Math.PI)
    s.sheet(18, 3, (u, v) => { const w = back(u); return [side * lerp(SPAN * Math.cos(turnOf(w)), SPAN, v), top(w), w] }, (u, v) => { const w = back(u); return [w, lerp(SPAN * Math.cos(turnOf(w)), SPAN, v) + 3] }, (u, v) => mul(shade(back(u), 14), 0.85 + 0.25 * v))
    const wall: P3 = side > 0 ? Z : [0, 0, -1]
    const o: P3 = [side * SPAN, 0, c]
    const w = a * 0.8
    const hole: Hole = { c: 0, w, sill: SPRING + 0.9, crown: SPRING + H - 0.32 }
    pierced(y.of("libCase"), o, wall, -a, a, () => ROOF - 0.3, (q) => top(c + q), [hole], (q, h) => mul(EBONY, 0.8 + 0.5 * step(ROOF, 16, h) - 0.3 * step(a * 0.7, a, Math.abs(q))))
    glazed(y, o, wall, hole, cell + (side > 0 ? 0 : 2), { lights: 2 })
    // The groins, from the springing over the window.
    const groin = Array.from({ length: 19 }, (_, i): P3 => { const q = c - a * Math.cos((i / 18) * Math.PI); const t = turnOf(q); return [side * (SPAN * Math.cos(t) - 0.03), top(q) - 0.04, q] })
    rod(y.of("libCase"), groin, [0.15, 0.12], (f) => mul(NUT, 0.75 + 0.35 * Math.sin(f * Math.PI)), { sides: 7, caps: false })
    tube(y.of("bkGilt"), groin.map((p): P3 => [p[0] - side * 0.07, p[1] - 0.1, p[2]]), 0.035, OLD_GOLD, { sides: 5, caps: false })
    // A gilt spray in the head of each lunette.
    for (const e of both) acanthus(y.of("bkGilt"), [side * (SPAN - 0.1), SPRING + 0.7, c + e * a * 0.86], [-side, 0, 0], 1.0, 0.4, 0.2, OLD_GOLD, [6, 7])
  }
  // The crown rib, and a boss where it is crossed.
  run(y, straight([0, SPRING + SPAN, z0], [0, SPRING + SPAN, z1], X), { from: [-0.16, 0.02], strips: [[-0.14, -0.05, "bead"], [-0.06, -0.12, "plain", NUT], [0.06, -0.12, "leaf"], [0.14, -0.05, "plain", NUT], [0.16, 0.02, "bead"]] })
  turned(y.of("bkGilt"), [0, SPRING + SPAN + 0.02, c], [[0.62, 0], [0.6, 0.06], [0.44, 0.1], [0.42, 0.18], [0.2, 0.26], [0.1, 0.4], [0, 0.46]], OLD_GOLD, { axis: [0, -1, 0], sides: 24, lobes: 12, depth: 0.16 })
}
// The crossing: four great arches, the four curved triangles between them, and the dome on its ring.
function crossing(y: Yard, r: Rand) {
  const R2 = SPAN * Math.SQRT2
  const s = y.of("libVault")
  const top = SPRING + SPAN
  for (let q = 0; q < 4; q++) {
    const at = (u: number) => ((q + u) * Math.PI) / 2
    const reach = (a: number) => SPAN / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))
    const low = (a: number) => SPRING + Math.sqrt(Math.max(0, R2 * R2 - reach(a) ** 2))
    const p = (u: number, v: number): P3 => { const a = at(u); const h = lerp(low(a), top, v); const k = Math.sqrt(R2 * R2 - (h - SPRING) ** 2); return [Math.cos(a) * k, h, Math.sin(a) * k] }
    s.sheet(28, 9, p, (u, v) => [u * 12, p(u, v)[1]], (u, v) => mul(SKY, 0.55 + 0.45 * v * step(0, 0.12, Math.min(u, 1 - u))))
    // A great gilt medal on each, with leaves climbing to it.
    const m = p(0.5, 0.56)
    const way = unit([-m[0], (SPRING - m[1]) * 1, -m[2]])
    const right = unit(cross(UP, way))
    const up = cross(way, right)
    const o = add(m, way, 0.1)
    medal(y, "sun", o, right, up, 1.05, OLD_GOLD)
    turned(y.of("bkGilt"), add(o, way, -0.06), [[1.34, 0], [1.38, 0.06], [1.26, 0.12], [1.16, 0.08], [1.04, 0.04]], OLD_GOLD, { axis: way, sides: 32 })
    for (const [k, tall] of [[0, 2.1], [-0.5, 1.5], [0.5, 1.5]] as P2[]) acanthus(y.of("bkGilt"), add(add(p(0.5, 0.06), way, 0.1), right, k * 0.7), way, tall, 0.8, 0.3, OLD_GOLD, [8, 9])
  }
  // The arches onto the nave, the short north bay and the two side walls.
  for (const e of both) {
    run(y, arc([0, SPRING, e * SPAN], X, UP, Z, SPAN, { n: 40 }), RIB(1.7), { smooth: true, stone: [1.1, 0.98, 0.9] })
    run(y, arc([e * SPAN, SPRING, 0], Z, UP, X, SPAN, { n: 40 }), RIB(1.4), { smooth: true, stone: [1.1, 0.98, 0.9] })
    const wall: P3 = e > 0 ? Z : [0, 0, -1]
    const o: P3 = [e * SPAN, 0, 0]
    const holes: Hole[] = [{ c: -3.55, w: 2.3, sill: 13, crown: 17.2 }, { c: 0, w: 2.7, sill: 13, crown: 18.9 }, { c: 3.55, w: 2.3, sill: 13, crown: 17.2 }]
    pierced(y.of("libCase"), o, wall, -SPAN, SPAN, () => ROOF - 0.3, (q) => SPRING + Math.sqrt(Math.max(0.15, SPAN ** 2 - q * q)), holes, (q, h) => mul(EBONY, 0.85 + 0.4 * step(13, 17, h) - 0.25 * step(5, 7.6, Math.abs(q))), { fine: 8 })
    holes.forEach((h, i) => glazed(y, o, wall, h, (i + (e > 0 ? 0 : 1)) % 4, {}))
    for (const q of [-1.85, 1.85]) carving(y, "strip", [e * (SPAN - 0.02), 15.3, q * (e > 0 ? 1 : -1)], wall, UP, 0.42, 3.6, OLD_GOLD)
  }
  // The ring, the drum behind it, and the glass.
  const ring = (h: number, k: number, p: Profile, n = 64) => run(y, Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * TAU; const d: P3 = [Math.cos(a), 0, Math.sin(a)]; return { o: [d[0] * k, h, d[2] * k] as P3, out: mul(d, -1), up: UP } }), p, { smooth: true, stone: [1.1, 0.98, 0.9] })
  ring(top - 0.14, SPAN, { from: [0, 0], strips: [[0.1, 0.02, "plain", EBONY], [0.14, 0.12, "bead"], [0.16, 0.5, "vine"], [0.2, 0.58, "bead"], [0.34, 0.72, "egg"], [0.42, 0.8, "plain", NUT], [0.44, 0.95], [-0.1, 1, "plain", NUT]] })
  const drum = y.of("libCase")
  drum.sheet(64, 2, (u, v) => { const a = u * TAU; return [Math.cos(a) * 7.62, lerp(top + 0.8, top + 2.4, v), Math.sin(a) * 7.62] }, (u, v) => [u * 47, v * 1.6], (_, v) => mul(EBONY, 0.4 + 0.2 * v))
  // Sixteen panels round the drum, each a spray of leaf in a gilt frame, with a carved strip between every two.
  for (let i = 0; i < 16; i++) {
    const at = (q: number) => { const a = ((i + q) / 16) * TAU; return { d: [Math.cos(a), 0, Math.sin(a)] as P3, right: [-Math.sin(a), 0, Math.cos(a)] as P3 } }
    const { d, right } = at(0.5)
    const out = mul(d, -1)
    const mid = add([0, top + 1.62, 0], d, 7.4)
    face(drum, add(mid, out, -0.03), right, UP, 2.3, 1.2, mul(EBONY, 0.5), r)
    run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ o: add(add(mid, right, a * 1.12), UP, b * 0.54), out, up: add(mul(right, a), UP, b) })), FILLET, { tint: [0.85, 0.77, 0.6] })
    spray(y.of("bkGilt"), add(mid, out, 0.01), right, UP, 2.1, 0.86, [1, 0.9, 0.7])
    const s = at(0)
    carving(y, "strip", add([0, top + 1.62, 0], s.d, 7.52), s.right, UP, 0.24, 1.36, [0.8, 0.72, 0.56])
  }
  ring(top + 2.3, 7.6, { from: [0, 0], strips: [[0.1, 0.03, "bead"], [0.14, 0.12, "leaf"], [0.2, 0.18, "plain", NUT], [0.2, 0.26]] })
  const [h0, G, H] = [top + 2.5, 7.45, 5]
  const at = (a: number, t: number): P3 => [Math.cos(a) * G * Math.cos(t), h0 + H * Math.sin(t), Math.sin(a) * G * Math.cos(t)]
  y.of("libDome").sheet(64, 14, (u, v) => at(u * TAU, v * 1.5), (u, v) => { const k = (1 - (v * 1.5) / (Math.PI / 2)) * 0.5; return [0.5 + Math.cos(u * TAU) * k, 0.5 + Math.sin(u * TAU) * k] }, () => [1, 1, 1])
  const g = y.of("bkGilt")
  for (let i = 0; i < 16; i++) tube(g, Array.from({ length: 13 }, (_, k) => { const p = at((i / 16) * TAU, (k / 12) * 1.44); return [p[0] * 0.988, p[1] - 0.06, p[2] * 0.988] as P3 }), (f) => 0.085 - 0.035 * f, mul(OLD_GOLD, 0.7), { sides: 5, caps: false })
  for (const t of [0.42, 0.82, 1.14]) tube(g, Array.from({ length: 49 }, (_, i) => { const p = at((i / 48) * TAU, t); return [p[0] * 0.988, p[1] - 0.06, p[2] * 0.988] as P3 }), 0.05, mul(OLD_GOLD, 0.7), { sides: 5, caps: false })
  turned(g, [0, h0 + H, 0], [[0.9, 0], [0.94, 0.08], [0.6, 0.16], [0.3, 0.3], [0.12, 0.7], [0.2, 0.9], [0, 1.2]], OLD_GOLD, { axis: [0, -1, 0], sides: 28, lobes: 14, depth: 0.1 })
}

// ── Arcades, aisles and outer walls ──────────────────────────────────────────
const ENTABLATURE: Profile = { from: [0, 0], strips: [[0.03, 0.03, "plain", EBONY], [0.05, 0.08, "bead"], [0.05, 0.42, "plain", EBONY], [0.09, 0.48, "egg"], [0.2, 0.56, "plain", NUT], [0.26, 0.62, "leaf"], [0.28, 0.72, "plain", EBONY], [0, 0.76, "plain", EBONY]] }
function arcades(y: Yard, r: Rand) {
  const wood = y.of("libCase")
  for (const side of both) for (let i = 0; i + 1 < PIERS.length; i++) {
    const c = (PIERS[i] + PIERS[i + 1]) / 2
    const [half, R, low, top] = [3.125, 2.62, 8.7, ROOF]
    const soffit = (x: number) => (Math.abs(x) >= R ? low : low + Math.sqrt(R * R - x * x))
    for (const face of both) {
      // Toward the nave, and toward the aisle.
      const x = side * SPAN - side * face * 0.26
      const right: P3 = side * face > 0 ? Z : [0, 0, -1]
      const o: P3 = [x, 0, c]
      const tone = (q: number, h: number) => mul(EBONY, (0.72 + 0.5 * step(9, 12, h)) * (0.8 + 0.4 * lumps(q, h, i * 3)))
      const strip = (a: number, b: number, n: number) => { const at = (u: number) => (n > 1 ? lerp(a, b, 0.5 - Math.cos(u * Math.PI) / 2) : lerp(a, b, u)); wood.sheet(n, 3, (u, v) => add(add(o, right, at(u)), UP, lerp(n > 1 ? soffit(at(u)) : low, top, v)), (u, v) => [at(u), lerp(soffit(at(u)), top, v)], (u, v) => tone(at(u), lerp(soffit(at(u)), top, v))) }
      strip(-half, -R, 1); strip(-R, R, 20); strip(R, half, 1)
      const out = cross(right, UP)
      run(y, arc([x, low, c], right, UP, out, R, { n: 22 }), { from: [0, -0.02], strips: [[0.05, 0, "bead"], [0.075, 0.03, "plain", EBONY], [0.075, 0.2, "vine"], [0.095, 0.23, "plain", EBONY], [0.11, 0.27, "leaf"], [0.1, 0.32, "plain", NUT], [0, 0.34, "plain", EBONY]] }, { smooth: true, stone: [1.1, 0.98, 0.9], tint: [0.8, 0.74, 0.62] })
      // A rose in a turned ring fills each corner over the arch.
      for (const e of both) { const a = add(add([x, 11.1, c], right, e * 2.46), out, 0.03); medal(y, "rose", a, right, UP, 0.37, OLD_GOLD); turned(y.of("bkGilt"), add(a, out, -0.03), [[0.47, 0], [0.48, 0.05], [0.42, 0.075], [0.38, 0.05], [0.36, 0.03]], OLD_GOLD, { axis: out, sides: 18 }) }
      // Over the crossing the great arches start behind the moulding.
      run(y, straight(add([x, ROOF - 0.62, c], right, -half), add([x, ROOF - 0.62, c], right, half), out), ENTABLATURE, { stone: [1.15, 1.02, 0.94] })
      // Toward the nave its frieze is black wood, with three sprays of modelled leaf between scrolled blocks.
      if (face > 0) {
        for (const k of [-1, 0, 1]) spray(y.of("bkGilt"), add(add([x, ROOF - 0.37, c], right, k * 2), out, 0.052), right, UP, 1.5, 0.29, [1, 0.9, 0.7])
        for (const k of [-3, -1, 1, 3]) truss(y, add(add([x, ROOF - 0.53, c], right, k * 1.0), out, 0.07), right, 0.2, 0.34, 0.1, [0.95, 0.86, 0.66], r)
      }
      // A keystone of leaves on each arch.
      const crown = add([x, low + R - 0.06, c], out, 0.1)
      acanthus(y.of("bkGilt"), crown, out, 0.66, 0.5, 0.2, [0.85, 0.77, 0.6], [8, 8])
      for (const e of both) acanthus(y.of("bkGilt"), add(add(crown, right, e * 0.2), out, -0.03), unit(add(out, right, e * 0.9)), 0.46, 0.34, 0.14, [0.7, 0.62, 0.48], [6, 6])
    }
    wood.sheet(20, 1, (u, v) => [side * SPAN - 0.26 + v * 0.52, low + Math.sin(u * Math.PI) * R, c + Math.cos(u * Math.PI) * R], (u, v) => [u * 8, v * 0.52], () => mul(EBONY, 0.85))
    // Its underside is carved from end to end, between two beaded edges.
    run(y, Array.from({ length: 23 }, (_, k) => { const a = (k / 22) * Math.PI; return { o: [side * SPAN, low + Math.sin(a) * R, c + Math.cos(a) * R] as P3, out: [0, -Math.sin(a), -Math.cos(a)] as P3, up: X } }), { from: [0, -0.2], strips: [[0.03, -0.19, "plain", EBONY], [0.035, -0.15, "bead"], [0.012, -0.13, "plain", EBONY], [0.02, 0.13, "vine"], [0.035, 0.15, "plain", EBONY], [0.03, 0.19, "bead"], [0, 0.2, "plain", EBONY]] }, { smooth: true, stone: [1, 0.9, 0.84], tint: [0.72, 0.66, 0.54] })
  }
}
const windowed = (i: number) => i % 2 === 1
function aisles(y: Yard, r: Rand) {
  const wood = y.of("libCase")
  const sky = y.of("libVault")
  for (const side of both) for (let i = 0; i + 1 < PIERS.length; i++) {
    const [z0, z1] = [PIERS[i], PIERS[i + 1]]
    const c = (z0 + z1) / 2
    // A shallow painted vault over each bay.
    sky.sheet(10, 6, (u, v) => { const x = side > 0 ? lerp(SPAN + 0.2, 15.1, u) : lerp(-15.1, -SPAN - 0.2, u); return [x, ROOF - 0.06 + 0.7 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), lerp(z0, z1, v)] }, (u, v) => [u * 7.3, v * 6.25 + i], (u, v) => mul(SKY, 0.6 + 0.6 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)))
    const beam = i ? z0 : z0 + 0.12
    run(y, straight([side * (SPAN + 0.2), ROOF, beam], [side * 15, ROOF, beam], Z), { from: [-0.2, 0.04], strips: [[-0.2, -0.2, "plain", EBONY], [-0.14, -0.24, "bead"], [0.14, -0.24, "vine"], [0.2, -0.2, "bead"], [0.2, 0.04, "plain", EBONY]] }, { stone: [1.1, 0.98, 0.9] })
    // The wall behind the cases, and the window over every second one.
    const right: P3 = side > 0 ? Z : [0, 0, -1]
    const o: P3 = [side * 15.02, 0, c]
    const holes: Hole[] = windowed(i) ? [{ c: 0, w: 2.9, sill: 9.0, crown: 12.05 }] : []
    pierced(wood, o, right, -3.125, 3.125, () => 0, () => ROOF, holes, (_, h) => mul(EBONY, h > 8.4 ? 1.05 : 0.6), { fine: 2 })
    if (!holes.length) continue
    glazed(y, o, right, holes[0], (i + (side > 0 ? 1 : 3)) % 4, { lights: 2, deep: 0.3 })
    // Panels either side of it, each with a gilt trophy.
    for (const e of both) {
      const p = add(add(o, right, e * 2.26), cross(right, UP), 0.03)
      run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ o: add(add(p, right, a * 0.5), UP, 10.3 + b * 1.3), out: cross(right, UP), up: add(mul(right, a), UP, b) })), FILLET)
      carving(y, e > 0 ? "trophy" : "music", add(add(p, UP, 10.3), cross(right, UP), 0.012), right, UP, 0.66, 2.2, OLD_GOLD)
    }
    void r
  }
}
// The two ends: a wall to the vault, its great window and a small one either side.
function ends(y: Yard) {
  for (const [z0, right, cells] of [[-12, X, [0, 1, 3]], [38, [-1, 0, 0], [2, 1, 3]]] as [number, P3, number[]][]) {
    const o: P3 = [0, 0, z0]
    const north = z0 < 0
    const holes: Hole[] = [{ c: 0, w: 3.2, sill: north ? 8.1 : 7.4, crown: 14.6 }, { c: -5.3, w: 1.7, sill: 12.9, crown: 16.1 }, { c: 5.3, w: 1.7, sill: 12.9, crown: 16.1 }]
    pierced(y.of("libCase"), o, right, -SPAN, SPAN, () => 5.2, (q) => SPRING + Math.sqrt(Math.max(0.01, SPAN ** 2 - q * q)), holes, (q, h) => mul(EBONY, (0.7 + 0.5 * step(6, 14, h)) * (0.8 + 0.4 * lumps(q * 0.7, h * 0.7, 5))), { fine: 5, rows: 5 })
    glazed(y, o, right, holes[0], cells[0], { lights: 1, glass: north ? "libThyra" : "libGlass" })
    glazed(y, o, right, holes[1], cells[1], { lights: 1 })
    glazed(y, o, right, holes[2], cells[2], { lights: 1 })
    // Behind the end cases, out to the corners.
    for (const e of both) y.of("libCase").sheet(1, 1, (u, v) => add(add(add(o, right, e > 0 ? lerp(3.6, 15.1, u) : lerp(-15.1, -3.6, u)), UP, lerp(0, ROOF + 0.1, v)), cross(right, UP), -0.02), (u, v) => [u * 11, v * 12], () => mul(EBONY, 0.7))
    const out = cross(right, UP)
    // A great moulded arch from one giant column to the other.
    run(y, arc([0, 14.95, z0], right, UP, out, 3.3, { n: 30 }), { from: [0, -0.34], strips: [[0.5, -0.34, "plain", EBONY], [0.54, -0.28, "bead"], [0.58, -0.05, "vine"], [0.66, 0.02, "egg"], [0.7, 0.12, "plain", NUT], [0.72, 0.24, "leaf"], [0, 0.26, "plain", EBONY]] }, { smooth: true, stone: [1.1, 0.98, 0.9] })
    medal(y, "sun", add([0, 18.2, z0], out, 0.76), right, UP, 0.5, OLD_GOLD)
    for (const e of both) {
      const p = add(add(o, right, e * 2.55), out, 0.02)
      for (const [h, tall] of [[11.2, 3.4]] as P2[]) carving(y, e > 0 ? "trophy" : "music", add(p, UP, h), right, UP, tall * 0.3, tall, OLD_GOLD)
    }
  }
}
const libHall = defineBuilder(z.object({}).strict(), (ctx) => {
  yard(ctx, (y, r) => {
    BAYS.forEach(([a, b], i) => vaultBay(y, a, b, i))
    for (const w of [-11.8, 13, 19.25, 25.5, 31.75, 37.8]) run(y, arc([0, SPRING, w], X, UP, Z, SPAN, { n: 36 }), RIB(1), { smooth: true, stone: [1.1, 0.98, 0.9] })
    crossing(y, r)
    arcades(y, r)
    aisles(y, r)
    ends(y)
  })
})

// ── Piers ────────────────────────────────────────────────────────────────────
// A tower of books on eight sides, and over it an oak: its trunk goes up the wall and its boughs go out along the arches.
const libPier = defineBuilder(z.object({ side: num(-1, 1), lod: z.number().int().min(0).max(2).default(0), near: z.boolean().default(false), flat: z.boolean().default(false), dim: num(0, 2).default(1), far: z.boolean().default(false), candles: z.boolean().default(true), saint: z.boolean().default(true), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const wood = y.of("libCase")
    const gilt = y.of("bkGilt")
    const A = 0.74
    const half = A * Math.tan(Math.PI / 8)
    const [foot, top] = [0.42, 3.42]
    const oct = (h: number, k: number, prof: Profile, stone: P3 = [1.9, 1.75, 1.6]) => run(y, Array.from({ length: 9 }, (_, i) => { const a = -((i + 0.5) * Math.PI) / 4; const c = 1 / Math.cos(Math.PI / 8); const out: P3 = [Math.cos(a) * c, 0, Math.sin(a) * c]; return { o: add([0, h, 0] as P3, out, A * k), out, up: UP } }), prof, { stone })
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      const out: P3 = [Math.cos(a), 0, Math.sin(a)]
      const right: P3 = [Math.sin(a), 0, -Math.cos(a)]
      const at = (x: number, h: number, q: number) => add(add(add([0, 0, 0] as P3, right, x), UP, h), out, q)
      face(wood, at(0, foot / 2, A + 0.035), right, UP, half * 2.1, foot, mul(NUT, 0.55), r)
      carving(y, "rose", at(0, foot / 2 + 0.02, A + 0.04), right, UP, 0.26, 0.26, OLD_GOLD)
      face(wood, at(0, (foot + top) / 2, A - 0.27), right, UP, half * 1.6, top - foot, DEEP, r)
      // Nine shelves, the folios lowest.
      const lines = [0, 0.43, 0.82, 1.19, 1.54, 1.88, 2.2, 2.51, 2.8, 3.0].map((h) => foot + h)
      for (let j = 0; j + 1 < lines.length; j++) {
        const [h, up] = [lines[j], lines[j + 1]]
        const w = half - 0.045
        const t = mul(NUT, r(0.8, 1.2) * p.dim)
        wood.sheet(1, 1, (u, v) => at(lerp(-w, w, u), h - 0.022 + v * 0.022, A), (u, v) => [u * 0.6, v * 0.02], () => t)
        y.of("bkCarved").sheet(1, 1, (u, v) => at(lerp(-w, w, u), h, A - v * 0.26), (u, v) => [u * 0.6, 0.93 + v * 0.03], (_, v) => mul(t, 0.45 - 0.4 * v))
        if (h > 1.4) wood.sheet(1, 1, (u, v) => at(lerp(-w, w, u), h - 0.022, A - 0.26 + v * 0.26), (u, v) => [u * 0.6, v * 0.26], (_, v) => mul(t, 0.15 + 0.35 * v))
        shelve(y.of("libBook"), { o: at(0.04 - w, h, A - 0.03), right, w: w * 2 - 0.08, h: up - h - 0.024, deep: 0.2 }, r, { lod: p.lod as Lod, full: 0.95, thick: p.near ? 1.02 : 1.18, above: h < 2.6, far: p.far, tone: 0.4 + 0.6 * p.dim })
      }
      // A colonnette on each corner.
      const q = ((i + 0.5) * Math.PI) / 4
      const k = A / Math.cos(Math.PI / 8)
      const d: P3 = [Math.cos(q) * k, 0, Math.sin(q) * k]
      // A board from the corner to the core parts one face's books from the next.
      for (const e of [-1, 1]) face(wood, add(mul(d, 1 - 0.13 / k), UP, (foot + top) / 2), mul(unit(d), e), UP, 0.27, top - foot, DEEP, r)
      lathe(wood, add(d, UP, foot), [[0.055, 0], [0.055, 0.05], [0.036, 0.08], [0.034, 1.4], [0.05, 1.44], [0.05, 1.5], [0.034, 1.54], [0.032, 2.86], [0.05, 2.92], [0.055, 3]], (f) => mul(NUT, 0.75 + 0.35 * f), { sides: p.lod ? 10 : 6 })
      for (const h of [0.06, 1.47, 2.9]) turned(gilt, add(d, UP, foot + h - 0.03), [[0.036, 0], [0.058, 0.012], [0.058, 0.04], [0.036, 0.055]], OLD_GOLD, { sides: p.lod || p.near ? 9 : 5 })
    }
    oct(0, 1.03, { from: [0.06, 0], strips: [[0.06, 0.09, "plain", EBONY], [0.03, 0.13, "leaf"], [0, 0.15, "plain", EBONY]] })
    oct(foot - 0.03, 1.02, { from: [0, 0], strips: [[0.03, 0.012, "bead"], [0.034, 0.03, "plain", NUT], [-0.05, 0.034, "plain", NUT]] })
    oct(top - 0.02, 1, { from: [0, 0], strips: [[0.02, 0.02, "bead"], [0.024, 0.07, "plain", EBONY], [0.07, 0.11, "egg"], [0.09, 0.13, "plain", NUT], [0.12, 0.17, "leaf"], [0.13, 0.22, "plain", NUT], [-0.3, 0.26, "plain", EBONY]] })
    // The column, on a moulded foot: a drum of gilt carving on black, then flutes with the light on their edges.
    const low = top + 0.2
    const split = 8.5
    lathe(wood, [0, low, 0], [[0.58, 0], [0.58, 0.12], [0.52, 0.15], [0.55, 0.22], [0.52, 0.29], [0.45, 0.32], [0.47, 0.38], [0.43, 0.42]], (f) => mul(NUT, (0.36 + 0.5 * f) * p.dim), { sides: p.near ? 28 : 18 })
    for (const [h, q] of [[0.13, 0.55], [0.4, 0.45], [1.62, 0.43], [1.78, 0.42]] as P2[]) turned(gilt, [0, low + h, 0], [[q - 0.03, 0], [q, 0.012], [q, 0.035], [q - 0.03, 0.05]], OLD_GOLD, { sides: p.near ? 28 : 18 })
    lathe(wood, [0, low + 0.42, 0], [[0.4, 0], [0.4, 1.2], [0.42, 1.22], [0.42, 1.38], [0.38, 1.42]], (f) => mul(EBONY, (0.7 + 0.5 * f) * p.dim), { sides: p.near ? 28 : 18 })
    // Eight carved panels round the drum, with a gilt-edged rib over every joint.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      const d: P3 = [Math.cos(a), 0, Math.sin(a)]
      carving(y, i % 2 ? "trophy" : "music", add([0, low + 1.02, 0], d, 0.402), [Math.sin(a), 0, -Math.cos(a)], UP, 0.27, 1.12, OLD_GOLD)
      const e: P3 = [Math.cos(a + Math.PI / 8), 0, Math.sin(a + Math.PI / 8)]
      lathe(wood, add([0, low + 0.44, 0], e, 0.402), [[0.05, 0], [0.034, 0.05], [0.03, 0.58], [0.034, 1.1], [0.05, 1.16]], mul(EBONY, 0.8), { sides: 7 })
      tube(gilt, [add([0, low + 0.5, 0], e, 0.436), add([0, low + 1.56, 0], e, 0.436)], 0.009, OLD_GOLD, { sides: 4, caps: false })
    }
    const [f0, f1] = [low + 1.82, 7.52]
    const flute = (a: number) => Math.abs(Math.sin(a * 8)) ** 0.75
    // Cut from the wood of the mouldings, which has no shine: its grain runs up it and its edges are rubbed.
    y.of("bkCarved").sheet(64, 6, (u, v) => { const a = -u * TAU; const q = (0.385 - 0.055 * v * v) * (1 - 0.13 * flute(a) * step(0, 0.02, v)); return [Math.cos(a) * q, lerp(f0, f1, v), Math.sin(a) * q] }, (u, v) => [u * 2.4, 0.932 + v * 0.028], (u, v) => { const k = 1 - flute(-u * TAU); const rub = lumps(u * 9, v * 3, p.side * 5); return mul(lerp3(mul(EBONY, 0.5), mul(RUBBED, 0.62), k ** 2.5 * (0.35 + 0.75 * rub)), (0.75 + 0.45 * lumps(u * 23, v * 5, 3)) * p.dim) })
    garland(y, [0, 0, 0], (f) => 0.384 - 0.055 * f * f, f0 + 0.16, f1 - 0.16, 1.25, 0.24, p.near ? 40 : 26)
    capital(y, [0, 7.5, 0], 0.315, 1, { fine: p.near, tone: [0.9, 0.84, 0.72] })
    // The block over it, which the arches spring from.
    oct(split - 0.02, 0.8, { from: [0, 0], strips: [[0.02, 0.03, "bead"], [0.03, 0.09, "plain", EBONY], [0.1, 0.14, "egg"], [0.12, 0.2, "plain", EBONY], [-0.4, 0.21, "plain", EBONY]] }, [1, 0.95, 0.9])
    wood.sheet(8, 1, (u, v) => { const a = -(u * 8 + 0.5) * (Math.PI / 4); const q = lerp(0.2, (A * 0.8) / Math.cos(Math.PI / 8), v); return [Math.cos(a) * q, split - 0.021, Math.sin(a) * q] }, (u, v) => [u * 3, v * 0.6], () => mul(EBONY, 0.4))
    // Over the block it grows, as an oak would: two stems wound up the wall into the ribs, and a bough out over the aisle.
    const bough = (pts: P3[], thick: number, thin: number, n = 16) => rod(wood, curve(pts, n), (f) => lerp(thick, thin, f), (f, a) => mul(lerp3(EBONY, RUBBED, 0.22 * Math.abs(Math.sin(a * 3 + f * 5))), 0.6 + 0.5 * Math.abs(Math.sin(a * 3 + f * 5))), { sides: p.near ? 10 : 7, caps: false })
    const n = -p.side
    for (const e of both) {
      if (p.flat && e < 0) continue
      const wind = (h: number): P3 => { const a = (h - 8.6) * 1.75 + (e > 0 ? 0 : Math.PI); return [n * (0.24 + 0.1 * Math.cos(a)), h, 0.15 * Math.sin(a)] }
      bough(Array.from({ length: 9 }, (_, i) => wind(lerp(8.6, SPRING + 0.15, i / 8))), 0.17, 0.15, p.near ? 24 : 16)
      bough([[n * 0.2, 11.2, e * 0.1], [n * 0.2, 11.9, e * 0.28], [n * 0.16, SPRING + 0.7, e * 0.55]], 0.15, 0.12, 8)
    }
    for (const h of [9.5, 10.9]) for (const e of both) acanthus(gilt, [n * 0.34, h, e * 0.12], unit([n, 0, e * 0.7]), 0.6, 0.3, 0.16, OLD_GOLD, [5, 6])
    bough([[-n * 0.2, 8.6, 0], [-n * 0.7, 9.7, 0], [-n * 1.9, 11.1, 0], [-n * 4, ROOF - 0.15, 0]], 0.2, 0.11)
    // A gilt saint before the trunk, on her own bracket, looking down on the nave.
    const yaw = n > 0 ? Math.PI / 2 : -Math.PI / 2
    turned(gilt, [n * 0.62, low - 0.02, 0], [[0.34, 0], [0.36, 0.05], [0.3, 0.1], [0.32, 0.14], [0.24, 0.17]], OLD_GOLD, { sides: 16 })
    if (p.saint) statue(y, p.near ? "saintNear" : "saint", [n * 0.62, low + 0.13, 0], 1.62, yaw)
    if (p.candles) for (const d of [[n, 0, 0], [-n, 0, 0]] as P3[]) sconce(y, ctx, add(add([0, 0, 0] as P3, UP, 3.02), d, A + 0.05), d, r, { arms: 3, size: 0.82, plate: true, halo: r(0.2, 0.34) })
  })
})

// ── Galleries and stairs ─────────────────────────────────────────────────────
// A gallery in its own frame: along x, its back to the wall at 0. `gaps` are where a flight comes up, as [middle, width].
const libDeck = defineBuilder(z.object({ length: num(0.5, 80), depth: num(0.3, 5).default(2.2), gaps: z.array(z.tuple([coord, num(0.1, 12)])).max(6).default([]), fine: z.array(z.tuple([coord, coord])).max(6).default([]), brackets: z.array(coord).max(30).default([]), lamps: z.array(coord).max(20).default([]), returns: z.array(z.number().int().min(-1).max(1)).max(2).default([]), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [L, D] = [p.length, p.depth]
    const wood = y.of("libCase")
    const n = Math.max(1, Math.round(L / 1.56))
    // Boards to walk on, and a coffered underside.
    for (let k = 0, q = 0.02; q < D; k++, q += 0.2) face(wood, [0, 0.002, q + 0.1], X, [0, 0, -1], L, 0.197, mul(NUT, r(0.7, 1)), r, { cells: [Math.max(1, Math.round(L / 3)), 1] })
    for (let i = 0; i < n; i++) {
      const [a, b] = [-L / 2 + (i * L) / n, -L / 2 + ((i + 1) * L) / n]
      const part = (b - a) / 2
      const close = p.fine.some(([lo, hi]) => b > lo && a < hi)
      for (const e of both) {
        const o: P3 = [(a + b) / 2 + (e * part) / 2, -0.1, D + 0.024]
        if (close) spray(y.of("bkGilt"), o, X, UP, part - 0.2, 0.13, [1.45, 1.36, 1.08], { fine: true })
        else if (e > 0 || p.lamps.length) spray(y.of("bkGilt"), o, X, UP, 0.5, 0.13, [1, 0.88, 0.66], { bare: true })
      }
      if (close) for (const x of [a, a + part]) medal(y, "rose", [x, -0.1, D + 0.027], X, UP, 0.066, [0.62, 0.56, 0.44])
      face(wood, [(a + b) / 2, -0.2, D / 2], X, [0, 0, 1], b - a, D, (_, v) => mul(EBONY, 0.45 + 0.35 * v), r, { cells: [1, 4] })
      run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([u, v]) => ({ o: [(a + b) / 2 + u * (b - a) * 0.4, -0.2, D / 2 + v * D * 0.36] as P3, out: [0, -1, 0] as P3, up: unit([u, 0, v]) })), { from: [0, 0], strips: [[0.03, 0.01, "plain", NUT], [0.035, 0.035, "bead"], [0, 0.055, "plain", NUT]] })
    }
    const edge: Profile = { from: [-0.12, -0.2], strips: [[0, -0.2, "plain", mul(EBONY, 0.3)], [0.02, -0.17, "bead"], [0.02, -0.03, "plain", mul(EBONY, 0.8)], [0.06, 0, "egg"], [0.08, 0.05, "plain", mul(NUT, 0.7)], [-0.2, 0.055, "plain", mul(NUT, 0.6)]] }
    run(y, straight([-L / 2, 0, D], [L / 2, 0, D], Z), edge, { tint: OLD_GOLD, stone: WALL })
    for (const e of p.returns) run(y, e > 0 ? straight([L / 2, 0, D], [L / 2, 0, 0], X) : straight([-L / 2, 0, 0], [-L / 2, 0, D], [-1, 0, 0]), edge, { tint: OLD_GOLD, stone: WALL })
    // The balustrade, broken where a flight lands.
    const cuts: P2[] = []
    let from = -L / 2
    for (const [c, w] of [...p.gaps].sort((a, b) => a[0] - b[0])) { if (c - w / 2 > from + 0.2) cuts.push([from, c - w / 2]); from = c + w / 2 }
    if (from < L / 2 - 0.2) cuts.push([from, L / 2])
    for (const [a, b] of cuts) {
      const posts = Math.max(1, Math.round((b - a) / 3.125))
      for (let i = 0; i < posts; i++) {
        const [q0, q1] = [lerp(a, b, i / posts), lerp(a, b, (i + 1) / posts)]
        const fine = p.fine.some(([lo, hi]) => (q0 + q1) / 2 > lo && (q0 + q1) / 2 < hi)
        rails(y, [q0 + 0.09, 0.05, D - 0.1], [q1 - 0.09, 0.05, D - 0.1], 0.98, { fine })
      }
      for (let i = 0; i <= posts; i++) newel(y, [lerp(a, b, i / posts), 0.05, D - 0.1], 1.06, r, i % 2 === 0)
    }
    // Scrolled brackets on the uprights between the cases.
    for (const x of p.brackets) {
      corbel(y, [x, -0.21, 0.54], X, Z, 0.95, Math.min(1.3, D - 0.75), 0.2)
    }
    for (const x of p.lamps) { const o: P3 = [x, 1.11, D - 0.1]; taper(y, ctx, add(o, UP, 0.08), r, { high: 0.2, halo: 0.4 }); turned(y.of("bkGilt"), o, [[0.06, 0], [0.03, 0.02], [0.02, 0.05], [0.045, 0.08]], OLD_GOLD, { sides: 12 }) }
  })
})
function newel(y: Yard, o: P3, h: number, r: Rand, ball: boolean) {
  block(y.of("libCase"), o, X, 0.15, h, 0.15, mul(EBONY, 0.3), r)
  // A long sunk panel on the face that is seen, in a thin gilt frame above and below the boss.
  for (const [a, b] of [[0.1, 0.44], [0.66, 0.94]] as P2[]) run(y, [[-1, a], [1, a], [1, b], [-1, b], [-1, a]].map(([u, v], i) => ({ o: add(add(o, UP, h * v), [u * 0.05, 0, 0.076]), out: Z, up: unit([u, [-1, -1, 1, 1, -1][i], 0]) })), { from: [0, 0], strips: [[0.006, 0.003], [0.006, 0.011], [0, 0.014]] }, { tint: OLD_GOLD })
  if (ball) turned(y.of("bkGilt"), add(o, UP, h), [[0.05, 0], [0.035, 0.03], [0.06, 0.07], [0.075, 0.12], [0.05, 0.17], [0.015, 0.2], [0.02, 0.23], [0, 0.26]], OLD_GOLD, { sides: 12 })
  carving(y, "rose", add(add(o, UP, h * 0.55), Z, 0.077), X, UP, 0.11, 0.11, OLD_GOLD)
}
// A flight rising north, in its own frame: from z 0 at the floor to -run at `rise`.
const libFlight = defineBuilder(z.object({ rise: num(0.3, 12), run: num(0.3, 20), width: num(0.4, 8), rails: z.array(z.number().int().min(-1).max(1)).max(2).default([-1, 1]), closed: z.boolean().default(true), fine: z.boolean().default(true), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const wood = y.of("libCase")
    const n = Math.round(p.rise / 0.175)
    const [dh, dz, w] = [p.rise / n, p.run / n, p.width]
    for (let i = 0; i < n; i++) {
      const [h, q] = [(i + 1) * dh, -i * dz]
      const worn = (u: number) => mul(lerp3(NUT, RUBBED, 0.75 * Math.exp(-(((u - 0.5) / 0.22) ** 2))), 0.85 + 0.2 * lumps(i, u * 3))
      wood.sheet(8, 1, (u, v) => [lerp(-w / 2, w / 2, u), h - 0.004 * Math.exp(-(((u - 0.5) / 0.2) ** 2)), q + 0.03 - v * (dz + 0.03)], (u, v) => [u * w + i, v * dz], (u, v) => mul(worn(u), 1.05 - 0.4 * v))
      face(wood, [0, h - 0.016, q + 0.03], X, UP, w, 0.032, mul(RUBBED, 0.7), r)
      face(wood, [0, h - dh / 2 - 0.016, q], X, UP, w, dh - 0.03, mul(NUT, 0.42), r)
      if (i % 2 === 0) for (const x of [-w * 0.25, w * 0.25]) carving(y, "rinceau", [x, h - dh / 2 - 0.016, q + 0.004], X, UP, 0.34, 0.12, OLD_GOLD)
      // A long runner up the middle, held by brass rods.
      const [c0, c1] = [w * 0.24, 0.006]
      y.of("libRunner").sheet(4, 3, (u, v) => { const x = lerp(-c0, c0, u); const g: P3[] = [[x, h - dh + c1, q + c1], [x, h - 0.03, q + c1], [x, h + c1, q + 0.03 + c1], [x, h + c1, q - dz + c1]]; return g[Math.round(v * 3)] }, (u, v) => [u, (i * (dh + dz) + [0, dh - 0.03, dh + 0.03, dh + dz][Math.round(v * 3)]) / 6], (_, v) => mul([1, 1, 1], v < 0.4 ? 0.55 : 1))
      tube(y.of("bkGilt"), [[-c0 - 0.06, h - dh + 0.02, q + 0.016], [c0 + 0.06, h - dh + 0.02, q + 0.016]], 0.009, OLD_GOLD, { sides: 5 })
    }
    if (p.closed) for (const e of both) {
      const x = (e * w) / 2
      wood.sheet(12, 2, (u, v) => { const q = e > 0 ? -u * p.run : -(1 - u) * p.run; return [x, v * (-q / p.run) * p.rise, q] }, (u, v) => [u * p.run, v * 3], (_, v) => mul(NUT, 0.45 + 0.3 * v))
      run(y, [{ o: [x, 0, 0], out: [e, 0, 0], up: UP }, { o: [x, p.rise, -p.run], out: [e, 0, 0], up: UP }], { from: [0, -0.2], strips: [[0.03, -0.18, "plain", NUT], [0.04, -0.04, "vine"], [0.05, 0, "bead"], [0, 0.03, "plain", NUT]] }, { tint: OLD_GOLD })
    }
    for (const e of p.rails) {
      const x = e * (w / 2 - 0.1)
      rails(y, [x, dh, -0.1], [x, p.rise + dh * 0.3, -p.run + 0.1], 0.98, { every: 0.25, fine: p.fine })
      newel(y, [x, 0, 0.1], 1.3, r, false)
      newel(y, [x, p.rise, -p.run], 1.06, r, true)
      // A lamp on the foot of the rail.
      const o: P3 = [x, 1.3, 0.1]
      turned(y.of("bkGilt"), o, [[0.1, 0], [0.11, 0.03], [0.05, 0.06], [0.03, 0.2], [0.05, 0.26], [0.03, 0.32], [0.03, 0.55]], OLD_GOLD, { sides: 14 })
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; const d: P3 = [Math.cos(a), 0, Math.sin(a)]; const tip = add(add(o, UP, 0.55), d, 0.2); tube(y.of("bkGilt"), curve([add(o, UP, 0.42), add(add(o, UP, 0.36), d, 0.12), tip], 6), 0.011, OLD_GOLD, { sides: 5 }); taper(y, ctx, tip, r, { halo: 0.4 }) }
    }
  })
})

// ── Portals ──────────────────────────────────────────────────────────────────
// The great door at either end, in its own frame: x along the wall, z out of it. The north one is Thyra's: red leaves
// under a gilt sun, saints either side, and a balcony over it with a red door of its own.
const libPortal = defineBuilder(z.object({ width: num(1, 6), height: num(1.5, 8), thyra: z.boolean().default(true) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const wood = y.of("libCase")
    const gilt = y.of("bkGilt")
    const [w, h] = [p.width, p.height]
    const over = p.thyra ? 4.0 : 5.2
    // The wall round the door, its head a half round.
    pierced(wood, [0, 0, 0.03], X, -3.8, 3.8, () => 0, () => 5.3, [{ c: 0, w, sill: 0, crown: h }], (q, v) => mul(EBONY, 0.75 + 0.3 * lumps(q, v, 2)), { fine: 3 })
    const spring = h - w / 2
    const arch: Profile = { from: [-0.02, 0], strips: [[0.06, 0], [0.09, 0.03, "bead"], [0.16, 0.08], [0.18, 0.18, "leaf"], [0.13, 0.22], [0.15, 0.28, "egg"], [0.09, 0.33], [0.1, 0.36, "bead"], [0, 0.38]] }
    for (const e of both) run(y, straight([e * w * 0.5, 0, 0.03], [e * w * 0.5, spring, 0.03], Z, [e, 0, 0]), arch)
    run(y, arc([0, spring, 0.03], X, UP, Z, w / 2, { n: 28 }), arch, { smooth: true })
    // Carved panels in the door's own red, from the architrave to the columns.
    const in0 = w / 2 + 0.46
    const in1 = 2.34
    if (p.thyra) for (const e of both) {
      const [c, half] = [(e * (in0 + in1)) / 2, (in1 - in0) / 2]
      face(wood, [c, 2, 0.05], X, UP, half * 2, 3.9, mul(EBONY, 0.8), r, { cells: [1, 4] })
      carving(y, e > 0 ? "trophy" : "music", [c, 1.82, 0.06], X, UP, half * 1.3, 2.9, OLD_GOLD)
      run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ o: [c + a * half * 0.9, 2.02 + b * 1.82, 0.05] as P3, out: Z, up: unit([a, b, 0]) })), FILLET)
    }
    // Spandrels and the entablature over all.
    for (const e of both) { const o: P3 = [e * (w * 0.5 + 0.17), h + 0.32, 0.05]; medal(y, "rose", add(o, Z, 0.02), X, UP, 0.17, OLD_GOLD); turned(gilt, o, [[0.21, 0], [0.22, 0.03], [0.18, 0.045], [0.165, 0.03]], OLD_GOLD, { axis: Z, sides: 20 }) }
    if (p.thyra) {
      // Thyra's sun on the keystone, its rays over the moulding.
      const c: P3 = [0, h + 0.5, 0.62]
      medal(y, "sun", c, X, UP, 0.3)
      turned(gilt, add(c, Z, -0.06), [[0.38, 0], [0.4, 0.05], [0.34, 0.08], [0.3, 0.07]], [1, 1, 1], { axis: Z, sides: 28 })
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; const d: P3 = [Math.cos(a), Math.sin(a), 0]; tube(gilt, [add(add(c, Z, -0.04), d, 0.37), add(add(c, Z, -0.04), d, i % 2 ? 0.48 : 0.56)], (f) => 0.022 * (1 - f) + 0.003, [1, 1, 1], { sides: 4 }) }
    }
    run(y, straight([-3.7, over - 0.36, 0.1], [3.7, over - 0.36, 0.1], Z), { from: [-0.1, 0], strips: [[0.24, 0, "plain", EBONY], [0.26, 0.05, "bead"], [0.27, 0.19, "vine"], [0.34, 0.24, "egg"], [0.4, 0.28, "plain", NUT], [0.42, 0.36, "plain", EBONY]] })
    if (!p.thyra) return
    // The balcony: bowed, on a bell of mouldings, with leaves hanging from its edge.
    const bow = (q: number) => 2.2 + 0.95 * Math.max(0, Math.cos((q / 3.8) * (Math.PI / 2))) ** 1.2
    const n = 30
    const rim = (k: number, dh: number) => Array.from({ length: n + 1 }, (_, i) => { const q = lerp(-3.8, 3.8, i / n); const e = 0.02; const t = unit([2 * e, 0, bow(q + e) - bow(q - e)]); return { o: [q, 4.2 + dh, bow(q) * k + 0.02] as P3, out: unit([-t[2], 0, t[0]]) as P3, up: UP } })
    y.of("libCase").sheet(n, 4, (u, v) => { const q = lerp(-3.8, 3.8, u); return [q, 4.2, lerp(bow(q), 0, v)] }, (u, v) => [u * 7.6, v * 3], () => mul(NUT, 0.85))
    y.of("libCase").sheet(n, 4, (u, v) => { const q = lerp(-3.8, 3.8, u); return [q, 3.98 - 0.1 * v * v, lerp(0, bow(q) - 0.5, v)] }, (u, v) => [u * 7.6, v * 3], (_, v) => mul(NUT, 0.28 + 0.2 * v))
    run(y, rim(1, 0), { from: [-0.62, -0.34], strips: [[-0.5, -0.36, "leaf"], [-0.3, -0.33, "plain", NUT], [-0.16, -0.24, "plain", EBONY], [-0.1, -0.22, "gadroon"], [-0.06, -0.12, "plain", EBONY], [0, -0.1], [0.02, 0.02, "vine"], [0.07, 0.05, "egg"], [0.09, 0.1, "plain", NUT], [-0.2, 0.105, "plain", NUT]] }, { smooth: true })
    const f = rim(1, 0.1)
    for (let i = 0; i < n; i += 5) {
      const seg = f.slice(i, i + 6)
      for (let k = 0; k + 1 < seg.length; k++) balustrade(y, add(seg[k].o, seg[k].out, -0.12), add(seg[k + 1].o, seg[k + 1].out, -0.12), 0.98, { every: 0.15, fine: true, tone: [0.5, 0.45, 0.36], rail: EBONY })
    }
    for (let i = 0; i <= n; i += 5) { const a = f[i]; newel(y, add(a.o, a.out, -0.12), 1.06, r, true) }
    // Swags of gilt leaves hung along its edge, with a tassel between every two.
    const hem = rim(1, -0.02)
    for (let i = 0; i <= n; i += 3) {
      const a = add(hem[i].o, hem[i].out, 0.06)
      turned(gilt, add(a, UP, -0.52), [[0, 0], [0.035, 0.03], [0.05, 0.12], [0.03, 0.2], [0.045, 0.24], [0.02, 0.3], [0.05, 0.38], [0.075, 0.45], [0.05, 0.5], [0, 0.52]], [0.95, 0.86, 0.68], { sides: 9, lobes: 6, depth: 0.16 })
      if (i + 3 > n) continue
      const b = add(hem[i + 3].o, hem[i + 3].out, 0.06)
      tube(gilt, Array.from({ length: 9 }, (_, k) => add(lerp3(a, b, k / 8), UP, -0.3 * Math.sin((k / 8) * Math.PI))), (f) => 0.022 + 0.04 * Math.sin(f * Math.PI) * (0.75 + 0.25 * Math.abs(Math.sin(f * 24))), [0.95, 0.86, 0.68], { sides: 7 })
    }
    // Two scrolled consoles under it, over the columns.
    for (const e of both) corbel(y, [e * 2.85, 3.93, 0.3], X, Z, 0.6, 2.0, 0.4)
    // Beside it on the balcony, a pair of columns with a gilt saint in the niche between them.
    const storey = (e: number) => {
      for (const q of [1.32, 2.74]) {
        lathe(wood, [e * q, 4.22, 0.3], [[0.24, 0], [0.24, 0.34], [0.2, 0.38], [0.22, 0.44], [0.18, 0.5], [0.165, 0.56], [0.15, 2.5]], (f) => mul(EBONY, 0.6 + 0.5 * f), { sides: 16 })
        garland(y, [e * q, 4.2, 0.3], (f) => 0.166 - 0.012 * f, 0.66, 2.4, 1.5, 0.13, 26)
        for (const hh of [0.5, 2.44]) turned(gilt, [e * q, 4.22 + hh, 0.3], [[0.16, 0], [0.19, 0.015], [0.19, 0.045], [0.16, 0.06]], OLD_GOLD, { sides: 16 })
        capital(y, [e * q, 6.7, 0.3], 0.15, 0.6, { fine: false, tone: [0.9, 0.84, 0.72] })
      }
      const c = e * 2.03
      arched(wood, [c, 4.5, 0.05], X, UP, 1.0, 2.5, (u, v) => [v * 2.5, u], (u, v) => mul(DEEP, 0.7 + 1.1 * v * (1 - Math.abs(u - 0.5))))
      run(y, arc([c, 6.5, 0.05], X, UP, Z, 0.5, { n: 14 }), FILLET, { smooth: true, tint: OLD_GOLD })
      turned(wood, [c, 4.22, 0.34], [[0.3, 0], [0.3, 0.5], [0.34, 0.56], [0.34, 0.62], [0, 0.62]], mul(NUT, 0.6), { sides: 14 })
      statue(y, "saint", [c, 4.84, 0.34], 1.75, 0)
    }
    // The upper door, shut, in its own gilt frame.
    const [uw, uh] = [1.6, 2.72]
    arched(y.of("libDoor"), [0, 4.2, 0.09], X, UP, uw, uh, (u, v) => [u, v], (u) => mul([1, 1, 1], Math.abs(u - 0.5) < 0.012 ? 0.2 : 0.95))
    for (const e of both) { run(y, straight([e * uw * 0.5, 4.2, 0.05], [e * uw * 0.5, 4.2 + uh - uw / 2, 0.05], Z, [e, 0, 0]), PICTURE); storey(e) }
    run(y, arc([0, 4.2 + uh - uw / 2, 0.05], X, UP, Z, uw / 2, { n: 20 }), PICTURE, { smooth: true })
    // A cornice over the order, broken in the middle for two scrolls and a sun.
    for (const e of both) {
      run(y, straight(e < 0 ? [-3.7, 7.3, 0.3] : [1.02, 7.3, 0.3], e < 0 ? [-1.02, 7.3, 0.3] : [3.7, 7.3, 0.3], Z), { from: [-0.3, 0], strips: [[0.04, 0.02, "bead"], [0.06, 0.2, "vine"], [0.12, 0.26, "egg"], [0.22, 0.34, "plain", NUT], [0.24, 0.4, "leaf"], [-0.3, 0.42, "plain", EBONY]] }, { stone: [1.1, 0.98, 0.9], tint: [0.8, 0.74, 0.62] })
      const roll: P3[] = [[e * 1.75, 7.72, 0.34], [e * 1.2, 7.8, 0.36], [e * 0.72, 8.02, 0.38], [e * 0.5, 8.3, 0.4]]
      for (let k = 0; k <= 10; k++) { const a = Math.PI * 0.1 + k * 0.62; const q = 0.17 * (1 - k * 0.075); roll.push([e * (0.66 - Math.cos(a) * q), 8.3 + Math.sin(a) * q, 0.4]) }
      tube(gilt, curve(roll, 34), (f) => [0.11 * (1 - f * 0.55), 0.05], [0.85, 0.79, 0.66], { sides: 7, across: Z })
    }
    medal(y, "sun", [0, 7.72, 0.42], X, UP, 0.44, [0.85, 0.79, 0.66])
    turned(gilt, [0, 7.72, 0.3], [[0.56, 0], [0.58, 0.07], [0.5, 0.13], [0.45, 0.11]], [0.8, 0.74, 0.62], { axis: Z, sides: 26 })
  })
})
// Leaves of a door, hung in the set's own opening. Each side of it is seen.
const libDoors = defineBuilder(z.object({ width: num(0.4, 6), height: num(1, 8), thyra: z.boolean().default(true), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [w, h] = [p.width, p.height]
    if (p.thyra) {
      arched(y.of("libDoor"), [0, 0, 0], X, UP, w, h, (u, v) => [u, v], (u, v) => mul([1, 1, 1], (Math.abs(u - 0.5) < 0.008 ? 0.15 : 1) * (0.8 + 0.25 * step(0, 0.1, v))), 20)
      // Rings, and the beaten edge where the leaves meet.
      for (const e of both) {
        const o: P3 = [e * 0.085, h * 0.465, 0.02]
        turned(y.of("bkGilt"), o, [[0.05, 0], [0.05, 0.012], [0.03, 0.02], [0.022, 0.05], [0, 0.056]], OLD_GOLD, { axis: Z, sides: 14 })
        tube(y.of("bkGilt"), Array.from({ length: 19 }, (_, i): P3 => { const a = (i / 18) * TAU; return [o[0] + Math.sin(a) * 0.062, o[1] - 0.062 + Math.cos(a) * 0.062, 0.062] }), 0.009, OLD_GOLD, { sides: 6, caps: false })
      }
      return
    }
    // Plain walnut leaves, six panels each.
    const wood = y.of("libCase")
    arched(wood, [0, 0, 0], X, UP, w, h, (u, v) => [v * h, u * w], (u, v) => mul(NUT, (Math.abs(u - 0.5) < 0.004 ? 0.15 : 0.75) * (0.85 + 0.3 * lumps(u * 6, v * 9))), 20)
    for (const e of both) for (const [c, t] of [[0.75, 0.95], [2.05, 1.15], [3.35, 0.95]] as P2[]) {
      const half = w * 0.18
      face(wood, [e * w * 0.25, c, 0.02], X, UP, half * 1.7, t * 0.82, mul(RUBBED, 0.6), r)
      run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ o: [e * w * 0.25 + a * half, c + (b * t) / 2, 0] as P3, out: Z, up: unit([a, b, 0]) })), { from: [0, 0], strips: [[0.03, 0.006, "plain", NUT], [0.036, 0.03, "bead"], [0.03, 0.05, "plain", NUT], [0, 0.07, "plain", NUT]] })
      carving(y, "rose", [e * w * 0.25, c, 0.026], X, UP, 0.4, 0.4, OLD_GOLD)
    }
  })
})
// The set's columns by the doors: the short pair under the balcony, and the giants up to the window's head.
const libColumn = defineBuilder(z.object({ height: num(0.5, 20), radius: num(0.1, 2), fine: z.boolean().default(true), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const giant = p.height > 8
    column(y, [0, 0, 0], p.radius * 0.72, p.height, { tone: [0.2, 0.17, 0.15], fine: p.fine, band: true, foot: giant ? 0.9 : 0.42, cap: giant ? 1.25 : 0.62, r })
    if (giant) garland(y, [0, 0, 0], () => p.radius * 0.72 * 0.98, 4.4, 12.6, 3, 0.3, 72)
    else garland(y, [0, 0, 0], () => p.radius * 0.72 * 0.985, 1.55, 2.42, 0.9, 0.16, 26)
  })
})
// A gilt saint on the small drum the set keeps by the red door.
const libSaint = defineBuilder(z.object({ tall: num(0.3, 6).default(1.9), as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y) => {
    turned(y.of("bkBreccia"), [0, 0, 0], [[0.33, 0], [0.33, 0.06], [0.29, 0.08], [0.29, 0.5], [0.32, 0.54], [0.32, 0.6], [0, 0.6]], [0.18, 0.15, 0.13], { sides: 24 })
    turned(y.of("bkGilt"), [0, 0.6, 0], [[0.3, 0], [0.31, 0.03], [0.24, 0.06], [0, 0.06]], OLD_GOLD, { sides: 24 })
    statue(y, "saintNear", [0, 0.65, 0], p.tall, 0, [0.6, 0.56, 0.5])
  })
})

// ── Floor ────────────────────────────────────────────────────────────────────
// Walnut laid in herringbone within bands of black marble, polished down its middle by feet and dull along the walls.
const libFloor = defineBuilder(z.object({ area: z.tuple([coord, coord, coord, coord]), under: z.array(z.tuple([coord, coord, num(0.05, 8), num(0.05, 8), num(0, 1)])).max(160).default([]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("libFloor")
    const [x0, z0, x1, z1] = p.area
    // What stands on it takes its light, softly.
    const shade = (x: number, w: number) => {
      let k = 0.86 + 0.34 * lumps(x * 0.5, w * 0.5, 7)
      k *= 0.6 + 0.4 * step(0, 1.1, Math.min(x - x0, x1 - x, w - z0, z1 - w))
      for (const [a, b, hx, hz, d] of p.under) { const q = Math.hypot(Math.max(0, Math.abs(x - a) - hx), Math.max(0, Math.abs(w - b) - hz)); if (q < 0.7) k *= 1 - d * (1 - step(0, 0.7, q)) }
      const tread = Math.max(Math.exp(-((x / 2.6) ** 2)), 0.7 * Math.exp(-(((Math.abs(x) - 9.4) / 1) ** 2)))
      return k * (1 + 0.3 * tread * lumps(x * 1.3, w * 1.3, 11))
    }
    const [W, L] = [0.11, 0.66]
    const band = (x: number) => Math.abs(Math.abs(x) - 6.62) < 0.24
    // Herringbone: pairs of blocks at right angles, stepped down the hall and turned to its length.
    const c = Math.SQRT1_2
    const turn = (a: number, b: number): P2 => [(a - b) * c, (a + b) * c]
    const inside = ([x, w]: P2) => x > x0 - 0.3 && x < x1 + 0.3 && w > z0 - 0.3 && w < z1 + 0.3
    const lay = (a: number, b: number, da: number, db: number) => {
      const mid = turn(a + da / 2, b + db / 2)
      mid[1] += 13
      if (!inside(mid) || band(mid[0])) return
      const pts = [[a, b], [a + da, b], [a + da, b + db], [a, b + db]].map(([i, j]) => { const q = turn(i, j); return [q[0], q[1] + 13] as P2 })
      const tone = lerp3([0.2, 0.135, 0.092], [0.46, 0.31, 0.2], r() ** 1.5)
      const lit = mul(tone, r(0.8, 1.12))
      // The grain runs along each block.
      const [u0, v0] = [r(0, 9), r(0, 9)]
      const long = da > db
      const g = 0.0016
      const k = pts.map(([x, w]) => { const d = Math.hypot(x - mid[0], w - mid[1]); const f = 1 - g / d; return [mid[0] + (x - mid[0]) * f, mid[1] + (w - mid[1]) * f] as P2 })
      const uv: P2[] = long ? [[0, 0], [da, 0], [da, db], [0, db]] : [[0, 0], [0, da], [db, da], [db, 0]]
      const put = (i: number) => s.vertex([k[i][0], 0.004, k[i][1]], UP, [u0 + uv[i][0], v0 + uv[i][1]], mul(lit, shade(k[i][0], k[i][1])))
      for (const i of [0, 2, 1, 0, 3, 2]) put(i)
    }
    // On a grid one block's width square, every cell knows whether it lies along or across by how far down the diagonal it is.
    const m = Math.round(L / W)
    const reach = Math.ceil(31 / W)
    for (let i = -reach; i < reach; i++) for (let j = -reach; j < reach; j++) {
      const d = (((i + j) % (2 * m)) + 2 * m) % (2 * m)
      if (d === 0) lay(i * W, j * W, L, W)
      else if (d === m) lay(i * W, j * W, W, L)
    }
    // Two bands of black marble with a line of cream, down the feet of the piers.
    for (const e of both) for (let w = z0; w < z1; w += 0.98) {
      const q = Math.min(z1, w + 0.98)
      inlay(y.of("bkBreccia"), [[e * 6.4, w], [e * 6.84, w], [e * 6.84, q], [e * 6.4, q]], 0.004, [0.16, 0.13, 0.11], r, shade, 0.003)
      for (const x of [6.375, 6.845]) inlay(y.of("bkBreccia"), [[e * x, w], [e * (x + 0.03), w], [e * (x + 0.03), q], [e * x, q]], 0.005, [0.42, 0.33, 0.2], r, shade, 0.001)
    }
    // Under it all, so no light comes up between the blocks.
    s.quad([x0, -0.004, z1], [x1, -0.004, z1], [x1, -0.004, z0], [x0, -0.004, z0], [0, 0], [30, 0], [30, 50], [0, 50], [0.05, 0.035, 0.025])
  })
})
// The long red carpet, in lengths. It lies as something fifty years walked on does: rucked, and bare down its middle.
const libCarpet = defineBuilder(z.object({ from: coord, to: coord, x: coord.default(0), tone: num(0.1, 2).default(1), width: num(0.5, 8).default(3), under: z.array(z.tuple([coord, coord, num(0.05, 8), num(0.05, 8), num(0, 1)])).max(160).default([]) }).strict(), (ctx, p) => {
  yard(ctx, (y) => {
    const s = y.of("libRunner")
    const L = p.to - p.from
    const w = p.width
    const n = Math.max(4, Math.round(L / 0.14))
    const high = (x: number, q: number) => 0.016 + 0.011 * step(0.45, 0.8, lumps(x * 0.9 + 3, q * 1.7)) * Math.sin(q * 9 + x * 2) ** 2
    const shade = (x: number, q: number) => { let k = 0.86 + 0.3 * lumps(x, q, 4); for (const [a, b, hx, hz, d] of p.under) { const f = Math.hypot(Math.max(0, Math.abs(x - a) - hx), Math.max(0, Math.abs(q - b) - hz)); if (f < 0.6) k *= 1 - d * (1 - step(0, 0.6, f)) } return k }
    const at = (u: number, v: number): P3 => { const q = p.to - v * L; const x = p.x + (u - 0.5) * w + 0.025 * Math.sin(q * 0.9) + 0.01 * Math.sin(q * 4.1); return [x, high(x, q), q] }
    s.sheet(14, n, at, (u, v) => [u, (v * L) / (w * 2)], (u, v) => { const q = at(u, v); return mul([p.tone, p.tone, p.tone], shade(q[0], q[2])) })
    // Its thickness at the sides, and a fringe at each end.
    for (const e of both) s.sheet(n, 1, (u, v) => { const q = at((e + 1) / 2, e > 0 ? u : 1 - u); return [q[0], q[1] * v, q[2]] }, (u) => [0.02, (u * L) / (w * 2)], () => [0.4, 0.4, 0.4])
    const g = y.of("libGoods")
    for (const e of both) for (let i = 0; i < 90; i++) { const u = (i + 0.5) / 90; const q = at(u, e > 0 ? 0 : 1); tube(g, [q, [q[0] + Math.sin(i * 7) * 0.012, 0.008, q[2] + e * 0.075]], 0.0045, [0.62, 0.5, 0.33], { sides: 3, caps: false }) }
  })
})

// ── Light and leaves ─────────────────────────────────────────────────────────
const libShafts = defineBuilder(z.object({ from: z.array(z.tuple([coord, coord, coord, num(0.1, 6), num(0, 2)])).max(24), way: z.tuple([coord, coord, coord]), eye: z.tuple([coord, coord, coord]), long: num(1, 60) }).strict(), (ctx, p) => {
  yard(ctx, (y) => {
    const s = y.of("libShaft")
    const way = unit(p.way as P3)
    // Two thin sheets to a window, turned either way from square to the door. One seen on its edge would be a bright line.
    for (const [ox, oy, oz, w, k] of p.from) for (const [turn, dim] of [[-0.6, 1.2], [0.6, 1.2]] as P2[]) {
      const a = unit(cross(way, sub(p.eye as P3, add([ox, oy, oz], way, p.long * 0.45))))
      const side = add(mul(a, Math.cos(turn)), cross(way, a), Math.sin(turn))
      // It thins to nothing at its sides, so no edge of it is ever seen.
      const own = (u: number) => Math.sin(u * Math.PI) ** 1.6 * (0.55 + 0.45 * lumps(u * 5 + ox, oz, turn))
      s.sheet(12, 8, (u, v) => add(add([ox, oy, oz], side, (u - 0.5) * w * (1.1 + v * 0.3)), way, v * p.long), (u, v) => [u, 1 - v], (u, v) => mul([1, 1, 1], k * dim * own(u) * step(0, 0.05, v) * (1 - v) ** 0.7))
    }
  })
})
// Ivy that has come in at the old windows and down over the stone.
const libIvy = defineBuilder(z.object({ trails: z.array(z.object({ from: z.tuple([coord, coord, coord]), out: z.tuple([coord, coord, coord]), long: num(0.2, 14), wander: num(0, 3).default(0.5) }).strict()).max(60) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("libGoods")
    for (const t of p.trails) {
      const out = unit(t.out as P3)
      const side = unit(cross(UP, out))
      const n = Math.max(4, Math.round(t.long / 0.35))
      const k = r(0, 60)
      const pts = Array.from({ length: n + 1 }, (_, i): P3 => { const f = i / n; return add(add(add(t.from as P3, UP, -f * t.long), side, (lumps(f * 3 + k, 1) - 0.5) * 2 * t.wander * f ** 0.6), out, 0.05 + 0.05 * lumps(f * 9, k)) })
      rod(y.of("libCase"), pts, (f) => 0.016 * (1.1 - f), mul(NUT, 0.6), { sides: 4, caps: false })
      for (let i = 0; i < t.long * 38; i++) {
        const f = r() ** 0.85
        const g = f * n
        const a = pts[Math.min(n - 1, Math.floor(g))]
        const b = pts[Math.min(n, Math.floor(g) + 1)]
        const o = add(add(lerp3(a, b, g - Math.floor(g)), side, r(-0.16, 0.16) * (1.2 - f)), out, r(0, 0.09))
        const d = unit(add(add(mul(side, r(-1, 1)), out, r(0.2, 0.9)), UP, r(-1, 0.1)))
        leaf(s, o, d, r(0.05, 0.095), r(0.045, 0.075), mul(lerp3([0.035, 0.075, 0.022], [0.12, 0.17, 0.045], r()), r(0.6, 1.15)), r)
      }
    }
  })
})

// ── Between the cases ────────────────────────────────────────────────────────
// A pilaster on the wall between two cases, in its own frame: black walnut round a carved gilt drop, a mask of leaves for
// its capital and, on the floor of the hall, an oil lamp in amber glass on a gilt arm.
const libPilaster = defineBuilder(z.object({ plain: z.boolean().default(false), height: num(1, 12).default(3.85), width: num(0.15, 1.5).default(0.44), depth: num(0.05, 1).default(0.54), lamp: z.boolean().default(false), bust: z.boolean().default(true), at: num(0.5, 8).default(2.12) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const wood = y.of("libCase")
    const gilt = y.of("bkGilt")
    const [h, w, d] = [p.height, p.width, p.depth]
    const lit = lamplight(p.lamp ? [[0, p.at]] : [], p.lamp ? 0.36 : 0.7, 0.4)
    const front = (c: number, tall: number, wide: number, q: number, tone: P3, n = 6) => face(wood, [0, c, q], X, UP, wide, tall, (_, v) => tint(tone, lit(0, c + (v - 0.5) * tall)), r, { cells: [1, n], across: false })
    front(h / 2, h, w, d, mul(EBONY, 0.8), 10)
    for (const e of both) face(wood, [(e * w) / 2, h / 2, d / 2], [0, 0, -e], UP, d, h, mul(EBONY, 0.6), r, { across: false })
    // Foot, and the frame of the shaft.
    block(wood, [0, 0, d / 2 + 0.02], X, w + 0.07, 0.34, d + 0.02, mul(NUT, 0.6), r, { skip: "bk" })
    face(wood, [0, 0.17, d + 0.034], X, UP, w * 0.8, 0.2, mul(NUT, 0.95), r, { across: false })
    run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ o: [a * w * 0.4, 0.17 + b * 0.1, d + 0.03] as P3, out: Z, up: unit([a, b, 0]) })), { from: [0, 0], strips: [[0.018, 0.004, "plain", EBONY], [0.02, 0.014, "bead"], [0, 0.026, "plain", EBONY]] }, { tint: OLD_GOLD })
    carving(y, "rose", [0, 0.17, d + 0.04], X, UP, 0.16, 0.16, OLD_GOLD)
    run(y, straight([-w / 2 - 0.035, 0.34, d + 0.03], [w / 2 + 0.035, 0.34, d + 0.03], Z), { from: [0, 0], strips: [[0.012, 0.01, "bead"], [0.004, 0.035, "plain", NUT], [-0.03, 0.05, "plain", NUT]] }, { tint: OLD_GOLD })
    const [low, high] = [0.46, h - 0.72]
    const frame: Profile = { from: [0, 0], strips: [[0.05, 0.004, "plain", EBONY], [0.058, 0.02, "bead"], [0.042, 0.032, "plain", EBONY], [0.03, 0.052, "leaf"], [0.004, 0.07, "plain", EBONY]] }
    const [hw, hh, c] = [w * 0.42, (high - low) / 2, (high + low) / 2]
    run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ o: [a * hw, c + b * hh, d + 0.002] as P3, out: Z, up: unit([a, b, 0]) })), frame, { tint: OLD_GOLD, stone: WALL })
    const drop = p.lamp ? p.at - 0.5 : high
    carving(y, "strip", [0, (low + drop) / 2 + 0.04, d + 0.006], X, UP, w * 0.4, (drop - low) * 0.86, OLD_GOLD)
    // The carving stands in a gilt frame of its own, with a leaf over it.
    if (p.lamp) {
      const [mid, fw, fh] = [(low + drop) / 2 + 0.04, w * 0.2 + 0.008, (drop - low) * 0.43 + 0.008]
      run(y, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ o: [a * fw, mid + b * fh, d + 0.004] as P3, out: Z, up: [a, b, 0] as P3 })), { from: [0, -0.004], strips: [[0.014, 0, "plain"], [0.018, 0.014, "bead"], [0, 0.024, "plain"]] }, { tint: [0.7, 0.62, 0.48] })
      acanthus(gilt, [0, mid + fh + 0.02, d + 0.004], Z, 0.17, w * 0.42, 0.06, [0.7, 0.62, 0.48], [6, 6])
    }
    // Over the lamp, a head of one of the founders on a bracket of his own.
    if (p.lamp && p.bust) { turned(gilt, [0, p.at + 0.42, d + 0.05], [[0.02, 0], [0.05, 0.05], [0.1, 0.09], [0.11, 0.12], [0, 0.12]], OLD_GOLD, { sides: 14 }); statue(y, "bust", [0, p.at + 0.54, d + 0.06], 0.46, 0) }
    else if (p.lamp) carving(y, "urn", [0, p.at + 0.62, d + 0.006], X, UP, w * 0.5, 0.52, OLD_GOLD)
    // The capital: leaves, a rose between them, and a moulded block over it.
    for (const e of [-1, 0, 1]) acanthus(gilt, [e * w * 0.33, h - 0.68, d + (e ? 0 : 0.03)], unit([e * 0.5, 0, 1]), e ? 0.42 : 0.5, w * 0.5, 0.17, OLD_GOLD, p.plain ? [4, 4] : [6, 7])
    run(y, straight([-w / 2 - 0.02, h - 0.2, d], [w / 2 + 0.02, h - 0.2, d], Z), { from: [0, 0], strips: [[0.04, 0.02, "bead"], [0.05, 0.05, "plain", EBONY], [0.12, 0.1, "egg"], [0.15, 0.14, "plain", NUT], [0.16, 0.2, "plain", EBONY], [-0.3, 0.21, "plain", EBONY]] }, { stone: WALL })
    if (!p.lamp) return
    // The lamp: a gilt shell on the wood, an arm out of it, and a chimney of amber glass with its flame behind.
    const o: P3 = [0, p.at, d]
    medal(y, "sun", add(o, Z, 0.03), X, UP, 0.17, [0.5, 0.45, 0.36])
    turned(gilt, add(o, Z, 0.012), [[0.21, 0], [0.215, 0.02], [0.19, 0.03], [0.165, 0.02]], OLD_GOLD, { axis: Z, sides: p.plain ? 14 : 26 })
    // A turned finial over the plate and a lobed drop under it.
    turned(gilt, add(add(o, UP, 0.19), Z, 0.03), [[0.02, 0], [0.05, 0.015], [0.055, 0.03], [0.026, 0.05], [0.03, 0.065], [0.058, 0.1], [0.05, 0.145], [0.02, 0.175], [0.026, 0.19], [0, 0.215]], OLD_GOLD, p.plain ? { sides: 6 } : { sides: 16, lobes: 8, depth: 0.12 })
    turned(gilt, add(add(o, UP, -0.43), Z, 0.03), [[0, 0], [0.018, 0.012], [0.022, 0.03], [0.012, 0.045], [0.04, 0.075], [0.066, 0.12], [0.07, 0.155], [0.045, 0.18], [0.055, 0.2], [0.03, 0.235]], OLD_GOLD, p.plain ? { sides: 6 } : { sides: 16, lobes: 8, depth: 0.16 })
    const tip: P3 = add(add(o, Z, 0.24), UP, -0.02)
    tube(gilt, curve([add(add(o, UP, -0.18), Z, 0.02), add(add(o, UP, -0.24), Z, 0.12), add(tip, UP, -0.09), tip], 9), 0.014, OLD_GOLD, { sides: 6 })
    turned(gilt, tip, [[0.012, -0.03], [0.05, 0], [0.066, 0.02], [0.06, 0.034], [0.042, 0.036], [0.04, 0.05]], [0.95, 0.86, 0.66], { sides: 14 })
    turned(y.of("libAmber"), add(tip, UP, 0.045), [[0.036, 0], [0.056, 0.035], [0.058, 0.07], [0.04, 0.115], [0.026, 0.16], [0.028, 0.18]], (f) => lerp3([1.5, 1, 0.5], [0.8, 0.34, 0.1], Math.abs(f - 0.35) * 1.5), { sides: p.plain ? 8 : 14 })
    flame(ctx, add(tip, UP, 0.05), 0.115, 0.42)
  })
})

// ── Cases ────────────────────────────────────────────────────────────────────
const libCase = defineBuilder(
  z.object({ length: num(0.4, 20), height: num(0.5, 8), depth: num(0.15, 1).default(0.46), lod: z.number().int().min(0).max(2).default(0), eye: num(-20, 20).default(1.7), carved: z.boolean().default(true), ends: z.boolean().default(false), chest: num(0, 1.2).default(0), scrolls: num(0, 1).default(0), gone: num(0, 1).default(0), full: num(0, 1).default(0.95), bay: num(0.4, 3).default(1.16), shelves: z.number().int().min(1).max(14).optional(), ladder: num(-12, 12).optional(), lamps: z.array(z.tuple([coord, coord])).max(8).default([]), glow: num(0, 4).default(1), far: z.boolean().default(false), desk: z.tuple([coord, coord]).optional(), tops: z.array(z.tuple([coord, z.enum(["bust", "globe", "pile", "box"])])).max(10).default([]), as: held }).strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    yard(ctx, (y, r) => {
      shelfCase(y, { L: p.length, H: p.height, D: p.depth, lod: p.lod as Lod, above: p.eye, carved: p.carved, ends: p.ends, chest: p.chest, scrolls: p.scrolls, gone: p.gone, full: p.full, bay: p.bay, shelves: p.shelves, lamps: p.lamps, glow: p.glow, far: p.far }, r)
      if (p.desk) ledge(y, ctx, p.desk[0], p.desk[1], p.depth + 0.02, r, p.lamps)
      if (p.ladder !== undefined) {
        const high = p.height - 0.31
        rod(y.of("libCase"), [[-p.length / 2 + 0.1, high, p.depth + 0.11], [p.length / 2 - 0.1, high, p.depth + 0.11]], 0.018, mul(RUBBED, 0.7), { sides: 8 })
        for (let x = -p.length / 2 + 0.13; x < p.length / 2; x += (p.length - 0.26) / 4) tube(y.of("bkGilt"), [[x, high, p.depth + 0.02], [x, high, p.depth + 0.11]], 0.01, OLD_GOLD, { sides: 5 })
        ladder(y, p.ladder, high, p.depth + 0.12, r)
      }
      for (const [x, kind] of p.tops) {
        const o: P3 = [x, p.height, p.depth * 0.5]
        if (kind === "bust") { block(y.of("libCase"), o, X, 0.26, 0.1, 0.26, EBONY, r); statue(y, "bust", add(o, UP, 0.1), 0.62, r(-0.3, 0.3), [0.62, 0.55, 0.46], "libMarble") }
        if (kind === "globe") { turned(y.of("bkGilt"), o, [[0.13, 0], [0.13, 0.03], [0.04, 0.06], [0.03, 0.18]], OLD_GOLD, { sides: 14 }); turned(y.of("libVault"), add(o, UP, 0.16), [[0, 0], [0.09, 0.025], [0.16, 0.08], [0.19, 0.16], [0.19, 0.22], [0.16, 0.3], [0.09, 0.355], [0, 0.38]], [0.9, 1, 1], { sides: 20 }); turned(y.of("bkGilt"), add(o, UP, 0.34), [[0.2, 0], [0.225, 0.01], [0.225, 0.025], [0.2, 0.035]], OLD_GOLD, { sides: 24 }) }
        if (kind === "pile") pile(y, o, 3 + Math.floor(r(0, 4)), r, { yaw: r(-0.4, 0.4) })
        if (kind === "box") block(y.of("libCase"), o, unit([1, 0, r(-0.2, 0.2)]), 0.5, 0.26, 0.3, tint(NUT, [1.1, 0.8, 0.7]), r)
      }
    })
  }
)

export const LIBRARY = { libHall, libPier, libDeck, libFlight, libPortal, libDoors, libColumn, libSaint, libFloor, libCarpet, libShafts, libIvy, libCase, libPilaster, ...LIBRARY_FITTINGS }
