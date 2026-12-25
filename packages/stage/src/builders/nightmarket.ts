import { z } from "zod"
import { TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { curtain } from "./blackthorn-kit"
import { bar, boss, chain, courses, plate, rivet, squared, worn } from "./cell"
import { add, ball, dye, grey, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP } from "./fair"
import { type Arch, archway, type Face, gapOf, moulding, on, sack } from "./quayside"
import { baulk } from "./serpenthall"
import { type BuildCtx, defineBuilder, num, size, vec3 } from "./types"
import { held, hold, seen } from "./wild"
import { board, bunch, candle, clamp01, cross, curve, flame, jug, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// The Black Market as Opus 5.6 builds it: a painted wall with one carved arch and a gold curtain in it, and behind that a
// lane roofed in patched sail, hung with blown glass lamps, where every board is heaped with something stolen. `as` keeps
// the solids of the part a piece stands in for. Dressed by asset-library/alternatives/market.ts, on the old lanes' houses.

const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const DOWN: P3 = [0, -1, 0]
const WHITE: P3 = [1, 1, 1]
const hexed = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const poured = (ctx: BuildCtx, make: (y: Yard) => void) => { const y = new Yard(ctx); make(y); y.pour() }
const near = (a: number, b: number, w: number) => Math.exp(-(((a - b) / w) ** 2))

// ── Tones ────────────────────────────────────────────────────────────────────
const GOLD: P3 = dye("#cfa04a", 1.25)
const OLD: P3 = [0.62, 0.56, 0.5]
// Soot in every corner and damp up from the ground, over stone whose paint is in its own picture.
const painted = (base: P3) => (p: P3): P3 => {
  const lean = lerp3([0.95, 0.98, 0.99], [1.09, 1, 0.9], step(0.36, 0.6, lumps(p[0] * 0.85 + 3, p[1] * 0.8, 5)))
  const soot = lerp(0.42, 1, step(-0.1, 1.1, p[1] + 0.5 * (lumps(p[0] * 2, 3) - 0.5))) * lerp(0.62, 1.2, lumps(p[0] * 1.9 + 8, p[1] * 2.3, 9)) * lerp(0.78, 1.1, lumps(p[0] * 9, p[1] * 11, 4))
  return mul(lean, (0.76 + base[1] * 0.5) * soot)
}
// Timber gone silver in the weather, blue in its hollows and pale where it is rubbed.
const silvered = (own: number) => (q: P3, rub = 0): P3 => mul(lerp3([0.5, 0.6, 0.66], [1.28, 1.26, 1.16], clamp01(rub * 0.55 + 0.35 * step(0.5, 0.75, lumps(q[0] * 9, q[1] * 1.1, q[2] * 9)))), own * (0.45 + 0.75 * lumps(q[0] * 4, q[1] * 1.7, q[2] * 4)))
const timbered = (own: number, warm = 0.4) => (q: P3, rub: number): P3 => mul(lerp3([0.62, 0.6, 0.57], [1.45, 1.25, 1], clamp01(rub * warm)), own * (0.5 + 0.7 * lumps(q[0] * 4, q[1] * 1.7, q[2] * 4)))
// The same painted blue once, down to rusty wood along every edge.
const blued = (own: number) => (q: P3, rub = 0): P3 => mul(lerp3(lerp3([0.42, 0.68, 0.86], [0.66, 0.9, 1], step(0.4, 0.7, lumps(q[0] * 5, q[1] * 1.3, q[2] * 5))), [1.5, 0.86, 0.46], clamp01(rub * 0.7 + step(0.52, 0.68, lumps(q[0] * 13 + 3, q[1] * 2.6, q[2] * 13)))), own * (0.6 + 0.65 * lumps(q[0] * 4, q[1] * 1.7, q[2] * 4)))
// And one post in ochre, like the wall.
const ochred = (own: number) => (q: P3, rub = 0): P3 => mul(lerp3([1.9, 1.3, 0.62], [0.5, 0.62, 0.7], clamp01(rub * 0.3 + step(0.55, 0.7, lumps(q[0] * 7 + 5, q[1] * 2.2, q[2] * 7)))), own * (0.6 + 0.7 * lumps(q[0] * 4, q[1] * 1.7, q[2] * 4)))
// Boards painted ox red once.
const reddened = (own: number) => (q: P3): P3 => mul(lerp3([0.98, 0.66, 0.52], [0.52, 0.64, 0.72], step(0.4, 0.66, lumps(q[0] * 7, q[1] * 2.2, q[2] * 5))), own * 1.45 * lerp(0.74, 1.16, lumps(q[0] * 23, q[1] * 5, q[2] * 23)))
const plank = (own: number) => (q: P3): P3 => mul(lerp3([0.6, 0.6, 0.6], [1.1, 0.96, 0.78], lumps(q[0] * 3, q[1] * 2, q[2] * 3)), own)

// Darkens what has just been laid in a soup, by where it is.
function stained(s: Soup, make: () => void, by: (p: P3) => number) {
  const from = s.p.length
  make()
  for (let i = from; i < s.p.length; i += 3) { const k = by([s.p[i], s.p[i + 1], s.p[i + 2]]); s.c[i] *= k; s.c[i + 1] *= k ** 1.12; s.c[i + 2] *= k ** 1.3 }
}

// ── The way in ───────────────────────────────────────────────────────────────

// A moulding of any section, given as how far out and how far up, run along a wall and returned at both ends. Its hollows
// hold dirt, its edges are rubbed, and here and there it has been knocked.
function run(s: Soup, f: Face, u0: number, u1: number, v: number, prof: P2[], tone: (p: P3) => P3, { every = 0.05, per = 0, knock = 0.4 } = {}) {
  const long = [0]
  for (let k = 1; k < prof.length; k++) long.push(long[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]))
  const all = long[long.length - 1]
  const dirt = prof.map(([q], k) => { const [a, b] = [prof[Math.max(0, k - 1)][0], prof[Math.min(prof.length - 1, k + 1)][0]]; return lerp(0.38, 1.22, step(-0.02, 0.02, q - (a + b) / 2)) })
  const side = (at: (t: number, q: number, h: number) => P3, L: number, seed: number) => {
    const n = Math.max(1, Math.round(L / every))
    for (let k = 0; k + 1 < prof.length; k++) for (let i = 0; i < n; i++) {
      const p = (t: number, j: number): P3 => { const bite = knock * step(0.6, 0.78, lumps(t * L * 9 + seed, prof[j][1] * 7, seed)); return at(t, prof[j][0] * (1 - bite), prof[j][1]) }
      const [a, b] = [i / n, (i + 1) / n]
      const [A, B, C, D] = [p(a, k), p(b, k), p(b, k + 1), p(a, k + 1)]
      const uv = (t: number, j: number): P2 => (per ? [(t * L) / per + seed, long[j] / all] : [t * L + seed, long[j]])
      s.quad(A, B, C, D, uv(a, k), uv(b, k), uv(b, k + 1), uv(a, k + 1), mul(tone(A), dirt[k]), mul(tone(B), dirt[k]), mul(tone(C), dirt[k + 1]), mul(tone(D), dirt[k + 1]))
    }
  }
  side((t, q, h) => on(f, lerp(u0 - q, u1 + q, t), v + h, q), u1 - u0, 0.3)
  side((t, q, h) => on(f, u0 - q, v + h, lerp(-0.12, q, t)), 0.16, 1.7)
  side((t, q, h) => on(f, u1 + q, v + h, lerp(q, -0.12, t)), 0.16, 2.9)
}
// The same carried round the head of an arch, in flat facets so every edge stays sharp.
function hoop(s: Soup, f: Face, a: Arch, prof: P2[], tone: (p: P3) => P3, { n = 150, per = 0, knock = 0.3 } = {}) {
  const R = a.w / 2
  const long = [0]
  for (let k = 1; k < prof.length; k++) long.push(long[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]))
  const all = long[long.length - 1]
  const dirt = prof.map(([, q], k) => { const [x, y] = [prof[Math.max(0, k - 1)][1], prof[Math.min(prof.length - 1, k + 1)][1]]; return lerp(0.36, 1.24, step(-0.012, 0.012, q - (x + y) / 2)) })
  const p = (i: number, k: number): P3 => { const t = (i / n) * Math.PI; const [d, q] = prof[k]; const bite = per ? 0 : knock * step(0.6, 0.78, lumps(i * 0.42, d * 30, 6)); return on(f, a.u - Math.cos(t) * (R + d), a.spring + Math.sin(t) * (R + d), q * (1 - bite)) }
  const around = Math.PI * (R + (prof[0][0] + prof[prof.length - 1][0]) / 2)
  const uv = (i: number, k: number): P2 => (per ? [((i / n) * around) / per, long[k] / all] : [(i / n) * around, long[k]])
  for (let i = 0; i < n; i++) for (let k = 0; k + 1 < prof.length; k++) {
    const [A, B, C, D] = [p(i, k), p(i + 1, k), p(i + 1, k + 1), p(i, k + 1)]
    s.quad(A, B, C, D, uv(i, k), uv(i + 1, k), uv(i + 1, k + 1), uv(i, k + 1), mul(tone(A), dirt[k]), mul(tone(B), dirt[k]), mul(tone(C), dirt[k + 1]), mul(tone(D), dirt[k + 1]))
  }
}
// One side of a curtain that has hung too long: broad flats of stiff cloth between a few tight creases, drawn in and bound.
// `e` is the side its outer edge is on. The picture on it is one whole cloth.
function drape(y: Yard, e: number, o: P3, w: number, h: number, tie: number, r: Rand, held = 0.17) {
  const k = r(0, 60)
  const creases = [...Array.from({ length: 5 }, (_, i) => ({ c: (i + r(0, 1)) / 5, w: r(0.006, 0.022), d: r(0.3, 0.9), v: r(0, 1), long: r(0.3, 0.9) })), ...Array.from({ length: 7 }, (_, i) => ({ c: (i + 0.1 + 0.8 * lumps(i * 3.7, k)) / 7, w: 0.008 + 0.024 * lumps(i * 2.3, k + 5), d: 0.4 + 0.8 * lumps(i * 5.1, k + 9), v: 0.75, long: 1.1 }))]
  const reach = (v: number) => (v > tie ? lerp(held, 0.8, ((v - tie) / (1 - tie)) ** 0.62) : lerp(held, 0.4, clamp01((tie - v) / tie) ** 0.55))
  const fold = (u: number, v: number) => creases.reduce((t, q) => { const at = q.c + 0.05 * (lumps(v * 2.4 + q.c * 31, k) - 0.5); return t + q.d * Math.exp(-(((u - at) / q.w) ** 2)) * lerp(0.3, 1, near(v, q.v, q.long)) }, 0)
  const broad = (u: number, v: number) => lumps(u * 3.4 + k, v * 0.8, 2) - 0.5
  const spot = (u: number, v: number): P3 => {
    const bunch = near(v, tie, 0.1)
    const fray = u > 0.985 ? 0.012 * (lumps(v * 70, k) - 0.5) : 0
    const x = w * (1 - u * reach(v)) + fray
    // Near the stone it lies flat, so the arch cuts it in one clean line.
    const [R, up] = [w - 0.02, o[1] - h * (1 - v) - (o[1] + 0.12 - w)]
    const free = lerp(0.12, 1, step(R, R - 0.24, up > 0 ? Math.hypot(x, up) : Math.abs(x) * 0.9))
    const z2 = (0.2 * broad(u, v) * lerp(1, 0.5, bunch) - 0.05 * Math.min(1.25, fold(u, v)) * lerp(1, 0.6, bunch)) * free + 0.075 * bunch * Math.sin(u * Math.PI) + 0.012 * (lumps(u * 13 + k, v * 9) - 0.5)
    return [o[0] + e * x, o[1] - h * (1 - v) + (v < 0.03 ? 0.02 * (lumps(u * 60, k) - 0.5) : 0), o[2] + z2]
  }
  const U = (u: number) => (e < 0 ? u : 1 - u)
  y.of("mktCurtain").sheet(170, 60, (u, v) => spot(U(u), v), (u, v) => [U(u) * 0.62 + (e < 0 ? 0 : 0.38), v], (u, v) => {
    const q = U(u)
    return mul(WHITE, clamp01(1 - 0.62 * Math.min(1, fold(q, v)) + 0.5 * broad(q, v)) * lerp(0.7, 1.06, lumps(q * 26 + k, v * 1.4, 3)) * lerp(1, 0.7, near(v, tie, 0.05)) * lerp(1, 0.7, step(0.93, 1, v)) * lerp(0.7, 1, step(0, 0.1, q)))
  })
  // Threads come away from its foot.
  const s = y.of("mktThread")
  for (let i = 0; i < 40; i++) { const p = spot(r(0.04, 0.98), 0); const long = r(0.015, 0.05); tube(s, curve([p, add(p, [r(-0.01, 0.01), -long * 0.5, 0.006]), add(p, [r(-0.02, 0.02), -long, 0.01])], 5), 0.0011, dye("#a08c64", r(0.5, 1.1)), { sides: 3, caps: false }) }
}

// A flake of old render still stuck to a wall, or with `hole` the place a stone's face has dropped out. It is thin at a
// ragged edge, so it lies over the joints and shows none of its own.
function flake(s: Soup, f: Face, [u, v]: P2, [w, h]: P2, r: Rand, tone: (p: P3) => P3, { q = 0, hole = false } = {}) {
  const k = r(0, 90)
  const rim = (a: number) => 0.52 + 0.75 * lumps(Math.cos(a) * 1.7 + k, Math.sin(a) * 1.7) + 0.34 * (lumps(Math.cos(a) * 6 + k, Math.sin(a) * 6, 4) - 0.5) + 0.2 * (lumps(Math.cos(a) * 17 + k, Math.sin(a) * 17, 9) - 0.5)
  const at2 = (a: number, d: number): P2 => [u + Math.cos(a) * w * d * rim(-a), v - Math.sin(a) * h * d * rim(-a)]
  const out = (d: number, c: P2) => q + (hole ? 0.004 : 0.006 + 0.004 * (lumps(c[0] * 7, c[1] * 7, k) - 0.5)) * step(1, 0.96, d) - (hole ? 0 : 0.008) * step(0.96, 1, d)
  s.sheet(84, 7, (a, t) => { const d = 1 - (1 - t) ** 1.6; const c = at2(a * TAU, d); return on(f, c[0], c[1], out(d, c)) }, (a, t) => { const c = at2(a * TAU, 1 - (1 - t) ** 1.6); return [c[0] + k, c[1]] }, (a, t) => {
    const c = at2(a * TAU, 1 - (1 - t) ** 1.6)
    const p = on(f, c[0], c[1], q)
    if (hole) return mul([0.8, 0.85, 0.9], lerp(0.5, 0.07, step(-0.7, 0.5, -Math.sin(a * TAU) * t)) * lerp(0.6, 1, t))
    return mul(tone(p), t > 0.9 ? 0.86 : 1)
  })
}

// The wall across the end of the court: painted stone, a carved arch, gold curtains tied back from the dark, and a shut
// house either side of it. The dark is a closed tent of the same cloth, so from the lane it is only a curtain.
const mktFront = defineBuilder(z.object({ w: size(12).default(5.4), h: size(20).default(10.2), door: num(1, 4).default(2.3), high: num(2, 5).default(3.2) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const f: Face = { o: [0, 0, 0.25], right: X, out: Z }
  const R = p.door / 2
  const a: Arch = { u: 0, w: p.door, foot: 0, spring: p.high - R }
  // How wide the arch's mouldings are, against the full pattern of them, and where each house begins.
  const K = 0.68
  const ring = 0.29
  const HOUSE: P2[] = [[-2.62, -1.55], [R + ring - 0.02, 2.62]]
  const EAVES = [3.24, 2.3]
  poured(ctx, (y) => {
    const s = y.of("laneStone")
    const grown: Arch = { ...a, w: p.door + ring * 1.9 }
    const bay = (i: number) => (v: number): P2 | null => (v < EAVES[i] && v > -0.01 ? HOUSE[i] : null)
    // To the left of the door the stones are small, unequal and half out of their beds.
    const left = (v: number): P2 | null => (v < a.spring - 0.02 && v > -0.01 ? [-1.55, -R] : null)
    courses(y, "mktWall", f, -p.w / 2, p.w / 2, 0, 3.9, r, { gaps: [gapOf(grown), bay(0), bay(1), left], stops: [2.3, 3.24], high: [0.12, 0.32], long: [0.16, 0.62], tone: painted, mortar: 0.44 })
    courses(y, "mktWall", f, -1.55, -R, 0, a.spring - 0.02, r, { q: 0.03, high: [0.1, 0.27], long: [0.11, 0.4], tone: painted, mortar: 0.42 })
    s.quad(on(f, -R, 0, 0.03), on(f, -R, 0, -0.03), on(f, -R, a.spring, -0.03), on(f, -R, a.spring, 0.03), [0, 0], [0.06, 0], [0.06, 2], [0, 2], mul(OLD, 0.5))
    courses(y, "mktWall", f, -p.w / 2, p.w / 2, 3.9, p.h, r, { high: [0.24, 0.42], long: [0.35, 0.95], tone: painted })
    // Render that has held on in flakes across the joints, and stones that have lost their faces.
    const old = (k: number) => (q: P3) => mul(painted([0.95, 0.95, 0.95])(q), k)
    const skin = y.of("mktMould")
    for (const [u, v, w, h] of [[-1.46, 0.98, 0.07, 0.2], [-1.42, 0.24, 0.1, 0.15], [-1.3, 1.16, 0.13, 0.2], [-1.22, 0.62, 0.08, 0.2], [-1.33, 1.78, 0.17, 0.13]]) flake(skin, f, [u, v], [w, h], r, old(1.12), { q: 0.034 })
    for (const [u, v, w, h] of [[-0.7, 3.46, 0.3, 0.12], [1.94, 2.86, 0.24, 0.2], [-1.9, 3.5, 0.26, 0.12]]) flake(skin, f, [u, v], [w, h], r, old(1.12), { q: 0.004 })
    for (const [u, v, w, h] of [[-1.3, 1.56, 0.022, 0.04], [-1.45, 1.27, 0.055, 0.03]]) flake(skin, f, [u, v], [w, h], r, old(1), { q: 0.05, hole: true })
    // Behind it, the lane's side of the same wall.
    const b: Face = { o: [0, 0, -0.25], right: [-1, 0, 0], out: [0, 0, -1] }
    courses(y, "laneStone", b, -p.w / 2, p.w / 2, 0, p.h, r, { gaps: [gapOf(a)], stops: [a.spring], high: [0.3, 0.46], long: [0.6, 1.2], tone: (c) => (q) => mul(c, 0.5 + 0.4 * lumps(q[0] * 2, q[1] * 2)) })

    // The arch: thin sharp mouldings either side of a shallow band, and in the band a running scroll, worn away in places.
    const m = y.of("mktMould")
    const cut = (prof: P2[]) => prof.map(([d, q]): P2 => [d * K, q * 0.85])
    hoop(m, f, a, cut([[-0.004, 0], [-0.002, 0.046], [0.006, 0.058], [0.02, 0.062], [0.03, 0.054], [0.034, 0.04], [0.036, 0.03], [0.05, 0.03], [0.052, 0.046], [0.058, 0.052], [0.066, 0.052], [0.072, 0.046], [0.074, 0.03], [0.084, 0.03], [0.086, 0.044], [0.094, 0.047], [0.1, 0.04], [0.104, 0.03]]), old(1.25), { knock: 0.12 })
    hoop(y.of("mktCarve"), f, a, cut([[0.104, 0.03], [0.2, 0.036], [0.292, 0.03]]), old(1.35), { per: 0.256, n: 170 })
    hoop(m, f, a, cut([[0.292, 0.03], [0.296, 0.042], [0.304, 0.047], [0.312, 0.044], [0.314, 0.03], [0.326, 0.03], [0.33, 0.052], [0.34, 0.066], [0.354, 0.072], [0.362, 0.07], [0.364, 0.06], [0.374, 0.06], [0.378, 0.084], [0.386, 0.096], [0.4, 0.102], [0.416, 0.098], [0.424, 0.086], [0.427, -0.03]]), old(1.3), { knock: 0.2 })
    // Its underside and jambs, back into the dark.
    const under = (u: number, q: number): P3 => { const t = u * Math.PI; return on(f, -Math.cos(t) * R, a.spring + Math.sin(t) * R, q) }
    m.sheet(90, 4, (u, v) => under(u, lerp(-0.5, 0.012, v)), (u, v) => [u * 3.6, v * 0.5], (_, v) => mul(OLD, 0.12 + 0.5 * v))
    for (const e of [-1, 1]) {
      const g: Face = { o: [e * R, 0, 0.25], right: [0, 0, e], out: [-e, 0, 0] }
      courses(y, "mktWall", e > 0 ? g : { ...g, right: [0, 0, -1] }, e > 0 ? -0.5 : 0, e > 0 ? 0 : 0.5, 0, a.spring, r, { high: [0.2, 0.36], long: [0.5, 0.6], tone: painted })
    }
    // A square pier under it on the right, on a chamfered foot, with a moulded cap. On the left only a worn ledge.
    {
      const [u0, u1] = [R, R + ring]
      courses(y, "mktWall", f, u0, u1, 0, a.spring - 0.21, r, { q: 0.045, high: [0.12, 0.33], long: [0.13, 0.3], tone: painted, mortar: 0.42 })
      for (const u of [u0, u1]) s.quad(on(f, u, 0, u === u0 ? -0.02 : 0.045), on(f, u, 0, u === u0 ? 0.045 : -0.02), on(f, u, a.spring - 0.21, u === u0 ? 0.045 : -0.02), on(f, u, a.spring - 0.21, u === u0 ? -0.02 : 0.045), [0, 0], [0.07, 0], [0.07, 1.8], [0, 1.8], mul(OLD, 0.5))
      const cap: Face = { ...f, o: on(f, 0, 0, 0.045) }
      const V = a.spring - 0.228
      const lean = (prof: P2[]) => prof.map(([q, h]): P2 => [q * 0.72, h * 0.8])
      run(m, cap, u0, u1, V, lean([[0, 0], [0.016, 0.002], [0.024, 0.01], [0.024, 0.018], [0.016, 0.026], [0.006, 0.03], [0.006, 0.042]]), old(1.2))
      run(y.of("mktCarve"), cap, u0, u1, V, lean([[0.006, 0.042], [0.018, 0.08], [0.036, 0.12], [0.044, 0.142]]), old(1.3), { per: 0.17, knock: 0.15 })
      run(m, cap, u0, u1, V, lean([[0.044, 0.142], [0.056, 0.146], [0.06, 0.154], [0.056, 0.162], [0.05, 0.166], [0.054, 0.178], [0.068, 0.194], [0.09, 0.206], [0.11, 0.211], [0.114, 0.214], [0.114, 0.222], [0.124, 0.224], [0.127, 0.23], [0.127, 0.272], [0.122, 0.28], [0, 0.287]]), old(1.35))
      run(m, cap, u0, u1, 0, [[0.05, 0], [0.05, 0.1], [0.046, 0.112], [0.03, 0.118], [0.028, 0.128], [0.014, 0.146], [0, 0.156]], old(1))
      for (const [u, v, w, h] of [[1.26, 0.72, 0.08, 0.18], [1.33, 1.28, 0.09, 0.2], [1.25, 1.56, 0.06, 0.1]]) flake(skin, f, [u, v], [w, h], r, old(1.1), { q: 0.05 })
      run(m, { ...f, o: on(f, 0, 0, 0.03) }, -1.55, -R + 0.01, a.spring - 0.05, [[0, 0], [0.012, 0.002], [0.02, 0.01], [0.03, 0.024], [0.046, 0.03], [0.05, 0.036], [0.05, 0.058], [0.044, 0.066], [0, 0.07]], old(1.4), { knock: 0.7 })
    }
    // A string course over the arch, and stone brackets that once carried a gallery.
    run(m, f, -p.w / 2, p.w / 2, 3.85, [[0, 0], [0.02, 0.004], [0.03, 0.02], [0.03, 0.034], [0.05, 0.05], [0.08, 0.062], [0.1, 0.066], [0.1, 0.12], [0.09, 0.132], [0, 0.14]], old(1.1), { every: 0.08 })
    for (const u of [-2.5, -1.72, 1.72, 2.5]) for (const [v, q, h] of [[3.36, 0.16, 0.17], [3.53, 0.28, 0.16], [3.69, 0.4, 0.17]]) squared(m, on(f, u, v + h / 2, -0.05), on(f, u, v + h / 2, q), 0.24, h, UP, r, painted([0.95, 0.95, 0.95]), { chamfer: 0.025, seg: 0.12 })

    const oak = y.of("mktOak")
    const boards = y.of("quayBoard")
    const iron = y.of("quayIron")
    const bandedIn = (o: P3, w: number, d: number, high: number) => { for (const [n, at3, wide] of [[Z, [0, 0, d / 2 + 0.004], w], [X, [w / 2 + 0.004, 0, 0], d], [mul(X, -1), [-w / 2 - 0.004, 0, 0], d]] as [P3, P3, number][]) { const c = add(o, at3 as P3, 1); const along: P3 = n === Z ? X : Z; bar(iron, add(c, along, -wide / 2 - 0.004), add(c, along, wide / 2 + 0.004), high, 0.008, n, r, 1.2) } }
    // Left, a shuttered shop front behind tall blue-black posts, open boards under it.
    {
      const [u0, u1] = HOUSE[0]
      s.quad(on(f, u0, 0, -0.12), on(f, u1, 0, -0.12), on(f, u1, 3.24, -0.12), on(f, u0, 3.24, -0.12), [0, 0], [1, 0], [1, 2.6], [0, 2.6], grey(0.06))
      for (const [u, w, q] of [[-1.61, 0.12, 0.05], [-2.03, 0.15, 0.13], [-2.56, 0.14, 0.05]]) baulk(oak, on(f, u, 0, q), on(f, u, 3.32, q), w, 0.18, Z, u === -2.03 ? ochred(1.75) : blued(r(1.3, 1.6)), r, { fine: 0.1, chip: 1.5 })
      baulk(oak, on(f, u0 - 0.06, 3.2, 0.08), on(f, u1 + 0.1, 3.2, 0.08), 0.2, 0.22, Z, silvered(1.05), r, { fine: 0.12, chip: 1.3 })
      // Shutters either side of the second post, each in its frame, split and leaking a little of the wall behind.
      for (const [a0, a1] of [[-1.955, -1.67], [-2.49, -2.105]] as P2[]) {
        const n = Math.round((a1 - a0) / 0.072)
        for (let i = 0; i < n; i++) board(oak, on(f, lerp(a0, a1, (i + 0.5) / n), 1.16, -0.05 + r(-0.006, 0.006)), on(f, lerp(a0, a1, (i + 0.5) / n), 3.08 - r(0, 0.03), -0.05), (a1 - a0) / n - r(0.004, 0.012), 0.03, Z, blued(r(1.1, 1.8)), r, { seg: 0.25 })
        for (const v of [1.2, 1.98, 3.04]) board(boards, on(f, a0, v, -0.018), on(f, a1, v, -0.018), v === 1.98 ? 0.07 : 0.09, 0.034, Z, reddened(v === 1.98 ? 1.9 : 1.5), r)
        for (const v of [1.5, 2.6]) { bar(iron, on(f, a0 + 0.01, v, -0.026), on(f, a1 - 0.03, v, -0.026), 0.034, 0.008, Z, r, 1.3); for (let i = 0; i < 3; i++) rivet(iron, on(f, lerp(a0 + 0.04, a1 - 0.06, i / 2), v, -0.02), Z, 0.009) }
        for (let i = 0; i < n; i++) board(oak, on(f, lerp(a0, a1, (i + 0.5) / n), 0.02, -0.04), on(f, lerp(a0, a1, (i + 0.5) / n), 1.04, -0.04), (a1 - a0) / n - r(0.004, 0.01), 0.034, Z, silvered(r(0.6, 1.1)), r, { seg: 0.25 })
        baulk(oak, on(f, a0, 1.1, 0), on(f, a1, 1.1, 0), 0.1, 0.12, Z, silvered(1.1), r, { fine: 0.1 })
      }
      // A little lean-to of shakes over the shutters, with its rafter ends showing.
      const eave = (u: number, k: number): P3 => on(f, u, 3.02 - 0.2 * k, 0.1 + 0.34 * k)
      for (let row = 0; row < 3; row++) for (let u = u0 - 0.05; u < u1 - 0.02;) { const w = r(0.08, 0.15); const c = Math.min(u1 + 0.04, u + w); board(y.of("mktShake"), add(eave((u + c) / 2, row * 0.32), UP, 0.012 * (row + 1)), add(eave((u + c) / 2, Math.min(1.05, row * 0.32 + 0.44 + r(-0.03, 0.03))), UP, 0.012 * (row + 1)), c - u - 0.005, 0.014, unit([0, 0.86, 0.5]), plank(r(0.7, 1.3)), r, { seg: 0.2 }); u = c }
      for (const u of [-2.4, -1.82, -1.5]) baulk(oak, add(eave(u, 0), UP, -0.06), add(eave(u, 0.96), UP, -0.06), 0.06, 0.07, UP, silvered(1.2), r, { fine: 0.08 })
    }
    // Right, a red door hard against the pier, a louvre over it, and a tall post beyond.
    {
      const [u0, u1] = [HOUSE[1][0] + 0.03, 2.0]
      s.quad(on(f, HOUSE[1][0], 0, -0.12), on(f, 2.62, 0, -0.12), on(f, 2.62, 2.3, -0.12), on(f, HOUSE[1][0], 2.3, -0.12), [0, 0], [1, 0], [1, 2.6], [0, 2.6], grey(0.06))
      const mid = (u0 + u1) / 2
      for (const u of [u0 + 0.045, u1 - 0.045]) board(boards, on(f, u, 0.02, -0.004), on(f, u, 2.0, -0.004), 0.09, 0.05, Z, reddened(1.15), r, { seg: 0.25 })
      for (const [v, h] of [[0.11, 0.2], [1.02, 0.13], [1.94, 0.12]]) board(boards, on(f, u0 + 0.09, v, -0.002), on(f, u1 - 0.09, v, -0.002), h, 0.046, Z, reddened(1.2), r)
      for (const [v0, v1] of [[0.21, 0.955], [1.085, 1.88]]) {
        const [a0, a1] = [u0 + 0.09, u1 - 0.09]
        for (let i = 0; i < 3; i++) board(boards, on(f, lerp(a0, a1, (i + 0.5) / 3), v0, -0.04), on(f, lerp(a0, a1, (i + 0.5) / 3), v1, -0.04), (a1 - a0) / 3 - 0.003, 0.02, Z, reddened(r(0.6, 0.85)), r, { ends: false, seg: 0.25 })
        // The raised field and the bead round it.
        board(boards, on(f, mid, v0 + 0.075, -0.024), on(f, mid, v1 - 0.075, -0.024), a1 - a0 - 0.15, 0.024, Z, reddened(1.1), r, { seg: 0.25, chamfer: 0.014 })
        for (const u of [a0 + 0.012, a1 - 0.012]) board(boards, on(f, u, v0, -0.014), on(f, u, v1, -0.014), 0.022, 0.02, Z, reddened(0.95), r)
        for (const v of [v0 + 0.012, v1 - 0.012]) board(boards, on(f, a0, v, -0.014), on(f, a1, v, -0.014), 0.022, 0.02, Z, reddened(0.95), r)
      }
      board(boards, on(f, u0 - 0.03, 2.05, 0.01), on(f, u1 + 0.03, 2.05, 0.01), 0.08, 0.07, Z, reddened(1.25), r)
      for (let i = 0; i < 5; i++) board(boards, on(f, u0, 2.115 + i * 0.034, 0.006), on(f, u1, 2.115 + i * 0.034, 0.006), 0.042, 0.009, unit([0, 0.75, 1]), reddened(r(0.7, 1.2)), r)
      board(boards, on(f, u0 - 0.03, 2.3, 0.012), on(f, u1 + 0.03, 2.3, 0.012), 0.06, 0.07, Z, reddened(1.05), r)
      // A bent latch, a worn plate, two strap hinges.
      bar(iron, on(f, u0 + 0.05, 1.03, 0.024), on(f, u0 + 0.05, 1.19, 0.024), 0.045, 0.006, Z, r, 1.5)
      tube(iron, curve([on(f, u0 + 0.05, 1.13, 0.03), on(f, u0 + 0.05, 1.125, 0.062), on(f, u0 + 0.12, 1.12, 0.07), on(f, u0 + 0.17, 1.135, 0.064)], 10), 0.0075, worn(1.7)([0, 0, 0]), { sides: 6 })
      for (const v of [0.4, 1.7]) bar(iron, on(f, u1 + 0.02, v, 0.026), on(f, u1 - 0.3, v, 0.026), 0.04, 0.007, Z, r, 1.3)
      for (const [u, w, q, top] of [[2.09, 0.14, 0.1, 3.32], [2.56, 0.13, 0.04, 2.36]]) baulk(oak, on(f, u, 0, q), on(f, u, top, q), w, 0.18, Z, blued(r(1.2, 1.5)), r, { fine: 0.1, chip: 1.5 })
      for (let i = 0; i < 5; i++) board(oak, on(f, 2.2 + i * 0.076, 0.02, -0.03), on(f, 2.2 + i * 0.076, 2.26, -0.03), 0.07, 0.034, Z, silvered(r(0.6, 1.1)), r, { seg: 0.25 })
      // The stub of a gallery post, strapped, and a boxed hood over the door with a shadow in it.
      const g: P3 = on(f, 1.5, 0, 0.1)
      baulk(oak, add(g, UP, 2.42), add(g, UP, 3.34), 0.15, 0.17, Z, blued(1.3), r, { fine: 0.08, chip: 1.6 })
      baulk(oak, add(g, UP, 2.34), add(g, UP, 2.43), 0.11, 0.13, Z, silvered(0.9), r, { fine: 0.05 })
      for (const v of [2.52, 2.76, 3.0]) bandedIn(add(g, UP, v), 0.15, 0.17, 0.04)
      const [h0, h1] = [1.62, 2.0]
      for (let i = 0; i < 4; i++) { const k = (i + 0.5) / 4; board(oak, on(f, h0 - 0.03, lerp(2.92, 2.7, k), lerp(0.05, 0.3, k)), on(f, h1 + 0.03, lerp(2.92, 2.7, k), lerp(0.05, 0.3, k)), 0.09, 0.016, unit([0, 0.75, 0.66]), silvered(r(0.9, 1.5)), r, { seg: 0.15 }) }
      board(oak, on(f, h0, 2.62, 0.29), on(f, h1, 2.62, 0.29), 0.12, 0.024, Z, silvered(1.15), r, { seg: 0.12 })
      for (const u of [h0 + 0.02, h1 - 0.02]) for (const [v0, v1, q0, q1] of [[2.5, 2.66, 0.02, 0.28], [2.6, 2.88, 0.02, 0.05]]) baulk(oak, on(f, u, v0, q0), on(f, u, v1, q1), 0.05, 0.06, X, silvered(1), r, { fine: 0.06 })
      for (const u of [1.72, 2.36]) baulk(oak, on(f, u, 3.12, -0.05), on(f, u, 3.12, r(0.2, 0.32)), 0.13, 0.14, UP, blued(r(1.1, 1.5)), r, { fine: 0.08 })
    }
    // The curtains hang from a bar inside the arch, bleached and blotched by the lamp that has always smoked beside them.
    const silk = y.of("mktSilk")
    const blot = (q: P3) => lerp(0.24, 1.25, step(0.28, 0.58, lumps(q[0] * 4.2 + 2, q[1] * 1.7, q[2] * 2))) * lerp(0.7, 1.08, lumps(q[0] * 15, q[1] * 2.2, 7)) * lerp(0.5, 1, step(0, 0.7, q[1]))
    for (const e of [-1, 1]) drape(y, e, [0, p.high - 0.1, 0.0], R + 0.02, p.high - 0.1, 0.44, r)
    for (const e of [-1, 1]) {
      // Tied with old rope to a hook in the jamb.
      const c = (q: number, v: number, d: number): P3 => [e * (R - q), v, d]
      const [H, W] = [(p.high - 0.1) * 0.44, (R + 0.02) * 0.18]
      for (const [i, k] of [0, 0.024].entries()) tube(y.of("quayRope"), curve([c(-0.01, H + 0.08 + k, 0.09), c(W * 0.2, H + 0.012 + k, 0.112), c(W * 0.55, H - 0.012 + k, 0.118 - i * 0.004), c(W * 0.9, H + k, 0.066), c(W * 1.03, H + 0.012 + k, 0.0), c(W * 0.7, H + 0.03 + k, -0.06), c(0.02, H + 0.07 + k, -0.05)], 26), 0.0115, grey(0.62), { sides: 6 })
      for (const [q, long] of [[0.16, 0.2], [0.2, 0.31]]) tube(y.of("quayRope"), curve([c(q, H, 0.125), c(q + 0.01, H - long * 0.5, 0.135), c(q - 0.02, H - long, 0.128)], 8), (t) => 0.008 + 0.006 * t ** 6, grey(0.56), { sides: 5 })
      // Rags knotted through it.
      if (e < 0) for (const [q, long, lean, tone] of [[0.08, 0.2, 0.03, "#4c5450"], [0.12, 0.13, -0.03, "#57523f"]] as [number, number, number, string][]) cloth(y, "fairDrape", (u, v) => c(q + lean * v + (u - 0.5) * (0.034 + 0.012 * v) * (0.4 + 0.6 * step(0, 0.2, v)) + 0.012 * Math.sin(v * 9 + q * 40), H + 0.02 - v * long - 0.03 * Math.abs(u - 0.5) * (v > 0.9 ? 1 : 0), 0.135 + 0.014 * Math.sin(v * 7 + u * 4)), dye(tone, 0.85), [5, 12])
      if (e < 0) {
        // Two old tin plates on the wall beside it, one hung from the other, with nothing left to read on either.
        const q = -0.075
        const D = 0.318
        const tin = y.of("mktSteel")
        tube(iron, curve([c(q, H + 0.1, 0.27), c(q, H + 0.105, D + 0.02), c(q, H + 0.075, D + 0.026)], 8), 0.007, grey(1.1), { sides: 5 })
        for (const k of [-0.045, 0.045]) tube(y.of("quayRope"), [c(q, H + 0.08, D + 0.016), c(q + k, H - 0.03, D + 0.008)], 0.0036, grey(0.7), { sides: 4 })
        const plate = (v0: number, w0: number, long: number, lean: number) => {
          tin.sheet(14, 16, (u, v) => { const [x, h] = [(u - 0.5) * w0, v * long]; const edge = Math.min(u, 1 - u, v, 1 - v); return c(q - x + lean * h, v0 - long + h, D + 0.01 * step(0.1, 0, edge) + 0.01 * (lumps(u * 3 + v0 * 9, v * 3) - 0.5)) }, (u, v) => [u * w0, v * long], (u, v) => { const edge = Math.min(u, 1 - u, v, 1 - v); const rust = step(0.5, 0.7, lumps(u * 5 + v0 * 3, v * 5)); return mul(lerp3([1.15, 1.3, 1.38], [1.25, 0.85, 0.55], rust * 0.8), (0.55 + 0.9 * lumps(u * 7 + v0, v * 7)) * (edge < 0.06 ? 1.5 : edge < 0.14 ? 0.6 : 1)) })
          for (const k of [-1, 1]) tube(iron, Array.from({ length: 9 }, (_, i) => c(q + (k * w0) / 2.6 + 0.008 * Math.cos((i / 8) * TAU), v0 + 0.004 + 0.012 * Math.sin((i / 8) * TAU), D + 0.008)), 0.0026, grey(1.4), { sides: 4, caps: false })
        }
        plate(H - 0.03, 0.14, 0.15, 0.06)
        for (const k of [-0.035, 0.03]) tube(iron, [c(q + k, H - 0.172, D + 0.008), c(q + k, H - 0.24, D + 0.008)], 0.0028, grey(1.2), { sides: 4 })
        plate(H - 0.24, 0.11, 0.19, -0.05)
      }
      tube(iron, [c(-0.02, 1.43, 0.13), c(0.05, 1.42, 0.13), c(0.06, 1.46, 0.13)], 0.009, grey(0.9), { sides: 5 })
    }
    tube(iron, [[-R - 0.05, p.high - 0.08, 0.02], [R + 0.05, p.high - 0.08, 0.02]], 0.02, grey(0.7), { sides: 8 })
    // The tent behind: a back cloth and two sides, nearly black within and gold from the lane.
    const murk = y.of("mktMurk")
    murk.quad([-R - 0.1, 0, -1.2], [R + 0.1, 0, -1.2], [R + 0.1, 3.3, -1.2], [-R - 0.1, 3.3, -1.2], [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    murk.quad([-R - 0.02, 0.022, 0.12], [R + 0.02, 0.022, 0.12], [R + 0.02, 0.022, -1.2], [-R - 0.02, 0.022, -1.2], [0.02, 0.3], [0.98, 0.3], [0.98, 0.02], [0.02, 0.02], [0.3, 0.3, 0.3], [0.3, 0.3, 0.3], [0.9, 0.9, 0.9], [0.9, 0.9, 0.9])
    for (const e of [-1, 1]) murk.quad(...((e > 0 ? [[R + 0.02, 0, 0.2], [R + 0.02, 0, -1.2], [R + 0.02, 3.3, -1.2], [R + 0.02, 3.3, 0.2]] : [[-R - 0.02, 0, -1.2], [-R - 0.02, 0, 0.2], [-R - 0.02, 3.3, 0.2], [-R - 0.02, 3.3, -1.2]]) as [P3, P3, P3, P3]), ...((e > 0 ? [[0.55, 0], [0.98, 0], [0.98, 1], [0.55, 1]] : [[0.02, 0], [0.45, 0], [0.45, 1], [0.02, 1]]) as [P2, P2, P2, P2]), [1, 1, 1], [0.8, 0.8, 0.8], [0.8, 0.8, 0.8], [1, 1, 1])
    murk.quad([-R - 0.02, 3.24, -1.2], [R + 0.02, 3.24, -1.2], [R + 0.02, 3.24, 0.1], [-R - 0.02, 3.24, 0.1], [0.02, 0.98], [0.98, 0.98], [0.98, 0.62], [0.02, 0.62], WHITE)
    stained(silk, () => curtain(y, [0, 3.1, -1.27], [-1, 0, 0], 2.7, 3.08, { folds: 24, deep: 0.07, tone: mul(GOLD, 0.8), of: "mktSilk", hem: false, cells: 3, r }), blot)
    for (const e of [-1, 1]) stained(silk, () => curtain(y, [e * 1.33, 3.1, -0.75], [0, 0, -e], 1.02, 3.08, { folds: 9, deep: 0.06, tone: mul(GOLD, 0.7), of: "mktSilk", hem: false, cells: 3, r }), blot)
    tube(oak, [[-1.45, 3.13, -1.27], [1.45, 3.13, -1.27]], 0.03, OLD, { sides: 8 })
    for (const e of [-1, 1]) tube(oak, [[e * 1.33, 3.12, -0.25], [e * 1.33, 3.12, -1.34]], 0.026, OLD, { sides: 7 })
  })
  poured(seen(ctx), (y) => {
    // A black oak bench under the shutters with a copper pot and a rag on it, and a stand by the door with three bowls.
    const oak = y.of("mktOak")
    const o: P3 = [-1.57, 0, 0.47]
    for (const [i, d] of [-0.08, 0.08].entries()) baulk(oak, add(o, [-0.3, 1.07 + i * 0.002, d]), add(o, [0.3, 1.07, d]), 0.155, 0.065, UP, silvered(1.1), r, { fine: 0.08 })
    for (const e of [-0.22, 0.22]) for (const d of [-0.1, 0.1]) baulk(oak, add(o, [e, 0, d]), add(o, [e, 1.04, d]), 0.075, 0.07, Z, silvered(0.8), r, { fine: 0.14 })
    for (const v of [0.24, 0.94]) baulk(oak, add(o, [-0.24, v, 0.1]), add(o, [0.24, v, 0.1]), 0.09, 0.04, Z, silvered(1.1), r, { fine: 0.12 })
    for (let i = 0; i < 5; i++) board(oak, add(o, [lerp(-0.22, 0.22, (i + 0.5) / 5), 0.04, 0.085]), add(o, [lerp(-0.22, 0.22, (i + 0.5) / 5), 1.03, 0.085]), 0.084, 0.022, Z, silvered(r(0.7, 1.25)), r, { seg: 0.2 })
    bowl(y, "mktClay", add(o, [0.06, 1.104, 0.0]), 0.092, 0.11, [0.62, 0.42, 0.3], 0.72)
    turned(y.of("mktClay"), add(o, [0.06, 1.104, 0.0]), [[0.0895, 0.104], [0.0935, 0.107], [0.093, 0.1115], [0.088, 0.111]], [1.2, 1, 0.76], { sides: 28 })
    cloth(y, "fairDrape", (u, v) => { const x = lerp(0.17, 0.32, u); const d = v * 0.3; return add(o, [x + 0.02 * Math.sin(v * 9), 1.107 + 0.012 * lumps(u * 6, v * 6) - Math.max(0, d - 0.17) * 1.4 * (0.7 + 0.5 * lumps(u * 5, 2)), 0.02 + Math.min(d, 0.17) + 0.012 * Math.sin(u * 11)]) }, dye("#5c594b", 1), [12, 14])
    const q: P3 = [1.86, 0, 0.5]
    baulk(oak, add(q, [-0.24, 0.98, 0]), add(q, [0.24, 0.98, 0]), 0.26, 0.05, UP, silvered(1.05), r, { fine: 0.08 })
    for (const e of [-0.17, 0.17]) baulk(oak, add(q, [e, 0, 0]), add(q, [e, 0.96, 0]), 0.07, 0.16, Z, silvered(0.75), r, { fine: 0.14 })
    for (const [x, d, R] of [[-0.15, 0.03, 0.062], [-0.01, -0.02, 0.07], [0.14, 0.03, 0.074]]) bowl(y, "mktClay", add(q, [x, 1.005, d]), R, 0.065, r() < 0.5 ? [0.7, 0.48, 0.34] : [0.5, 0.44, 0.38], 0.7)
  })
})

// ── Small things ─────────────────────────────────────────────────────────────
// Open round things, standing on `o`: a bowl, a pan, a basket, a jar's lower half.
export function bowl(y: Yard, of: string, o: P3, R: number, H: number, tone: P3, foot = 0.5, sides = 24) {
  turned(y.of(of), o, [[0, 0.003], [R * foot, 0], [R * lerp(foot, 1, 0.55), H * 0.28], [R * 0.97, H * 0.7], [R, H * 0.97], [R * 0.985, H], [R * 0.94, H * 0.98], [R * 0.9, H * 0.66], [R * foot * 0.9, H * 0.16], [0, H * 0.12]], (f, a) => mul(tone, (0.62 + 0.5 * lumps(f * 7, a * 6, R * 40)) * (f > 0.62 ? 0.7 : 1)), { sides })
}
// A sheet of cloth laid where `at` says, seen from both sides.
const cloth = (y: Yard, of: string, at: (u: number, v: number) => P3, tone: P3 | ((u: number, v: number) => P3), [nu, nv]: P2 = [16, 12], per = 1) =>
  y.of(of).sheet(nu, nv, at, (u, v) => [u * per, v * per], typeof tone === "function" ? tone : (u, v) => mul(tone, 0.72 + 0.5 * lumps(u * 7, v * 7, tone[0] * 30)))
// A heap: a rough cone of whatever `of` is, with its rim on the board.
function mound(y: Yard, of: string, o: P3, rx: number, rz: number, h: number, tone: P3, r: Rand, bumps = 0.12, [nu, nv]: P2 = [22, 8]) {
  const k = r(0, 60)
  y.of(of).sheet(nu, nv, (u, v) => {
    const a = -u * TAU
    const q = (1 - v) * (1 + 0.16 * (lumps(Math.cos(a) * 2 + k, Math.sin(a) * 2) - 0.5))
    const [x, w] = [Math.cos(a) * q, Math.sin(a) * q]
    return add(o, [x * rx, Math.max(0.001, h * (1 - (1 - v) ** 1.7) + (lumps(x * 5 + k, w * 5, k) - 0.5) * bumps * h * (v > 0 ? 1 : 0)), w * rz])
  }, (u, v) => { const a = -u * TAU; return [Math.cos(a) * (1 - v) * rx * 4, Math.sin(a) * (1 - v) * rz * 4] }, (u, v) => mul(tone, (0.45 + 0.55 * step(0, 0.35, v)) * (0.75 + 0.5 * lumps(u * 12, v * 7, k))))
}
const bead = (y: Yard, o: P3, R: number, tone: P3, of = "mktBead") => turned(y.of(of), o, ball(R, R, 4), tone, { sides: 7 })
const REDS = ["#8f1a14", "#b03a1c", "#6d0f16", "#c2562a"]
const GEMS = ["#a01220", "#0f6a4a", "#1c3f9a", "#6a1f7a", "#c06a10", "#d8d0c0", "#0f7a86"]
// Beads on a thread between two points.
export function strand(y: Yard, a: P3, b: P3, sag: number, R: number, tones: string[], r: Rand, of = "mktBead") {
  const L = Math.hypot(...sub(b, a)) + sag * 1.4
  const n = Math.max(3, Math.min(70, Math.round(L / (R * 2.05))))
  const tone = dye(r.pick(tones), r(0.8, 1.3))
  for (let i = 0; i <= n; i++) { const t = i / n; bead(y, add(add(lerp3(a, b, t), UP, -sag * 4 * t * (1 - t)), UP, -R), R * (i % 7 === 3 ? 1.35 : 1), i % 7 === 3 ? mul(GOLD, 1.1) : tone, i % 7 === 3 ? "mktGold" : of) }
}
// A coin lying at `o`, tipped to `axis`.
const coin = (y: Yard, o: P3, r: Rand, axis: P3 = UP, R = 0.0125, own = r(0.8, 1.5)) => turned(y.of("mktGold"), o, [[R * 1.02, 0], [R * 0.97, R * 0.17], [R * 0.84, R * 0.12], [0, R * 0.12]], (f) => grey(own * (f > 0.7 ? 0.86 : f > 0.5 ? 0.62 : 1.12)), { axis, sides: 10 })
// Gold in a drift: a heap under it, coins over all of that, and some that have slid away.
export function hoard(y: Yard, o: P3, rx: number, rz: number, h: number, n: number, r: Rand) {
  mound(y, "mktGold", o, rx, rz, h * 0.86, [0.62, 0.5, 0.34], r, 0.62, [44, 14])
  for (let i = 0; i < n * 2.5; i++) {
    const [a, q] = [r(0, TAU), Math.sqrt(r()) * 1.12]
    const v = Math.max(0, 1 - q)
    const at = add(o, [Math.cos(a) * q * rx, h * (1 - (1 - v) ** 1.7) + r(0.001, 0.006), Math.sin(a) * q * rz])
    coin(y, at, r, unit([Math.cos(a) * r(-0.35, 0.95) * Math.min(1, q + 0.2), 1, Math.sin(a) * r(-0.35, 0.95) * Math.min(1, q + 0.2)]), r(0.011, 0.0145))
  }
}
const stack = (y: Yard, o: P3, n: number, r: Rand) => { for (let i = 0; i < n; i++) coin(y, add(o, [r(-0.0012, 0.0012), i * 0.0019, r(-0.0012, 0.0012)]), r) }
// A cut stone, catching the lamps.
export const gem = (y: Yard, o: P3, R: number, r: Rand) => turned(y.of("mktGem"), o, [[0, 0], [R * 0.62, R * 0.55], [R, R * 1.0], [R * 0.66, R * 1.35], [0, R * 1.36]], dye(r.pick(GEMS), r(0.9, 1.5)), { sides: 7, axis: unit([r(-0.5, 0.5), 1, r(-0.5, 0.5)]), phase: r(0, 1) })
// A sawn block, worn at its corners, that lifts one row of goods over the next.
// Its sides keep the marks of the saw.
const block = (y: Yard, o: P3, [w, h, d]: P3, r: Rand, own = 1) => baulk(y.of("quayPlank"), add(o, [-w / 2, h / 2, 0]), add(o, [w / 2, h / 2, 0]), d, h, UP, ((t) => (q: P3, rub: number): P3 => mul(t(q, rub), lerp(0.6, 1.2, step(0.3, 0.7, lumps(q[0] * 1.5, q[1] * 62 + q[0] * 6, q[2] * 1.5)))))(timbered(own * r(0.85, 1.2), 1.2)), r, { fine: 0.045, chip: 2.2 })
// Blown bottles for what nobody asks about. `of` names the glass.
const DRAUGHTS = ["#86180e", "#1f5c36", "#1c3f74", "#b06a1a", "#4c2360", "#6c6a28", "#7e2236", "#23605e", "#b8a67c", "#3a2a20"]
const smooth = (pts: P2[], n = 15) => curve(pts.map(([a, b]): P3 => [a, b, 0]), n).map(([a, b]): P2 => [Math.max(0, a), Math.max(0, b)])
function flask(y: Yard, o: P3, r: Rand, k = 1, tone = r.pick(DRAUGHTS), sides = 14) {
  const [R, H, shape] = [0.034 * k * r(0.85, 1.2), 0.16 * k * r(0.8, 1.2), r()]
  const body: P2[] = shape < 0.36 ? [[0, 0.003], [R * 1.1, 0], [R * 1.45, H * 0.2], [R * 1.3, H * 0.42], [R * 0.5, H * 0.62], [R * 0.4, H * 0.9]] : shape < 0.7 ? [[0, 0.003], [R, 0], [R * 1.04, H * 0.1], [R * 1.04, H * 0.62], [R * 0.45, H * 0.74], [R * 0.4, H * 0.92]] : [[0, 0.003], [R * 1.5, 0], [R * 1.55, H * 0.04], [R * 0.42, H * 0.66], [R * 0.36, H * 0.92]]
  const full = r(0.34, shape < 0.36 ? 0.5 : 0.62)
  const wall: P2[] = [body[0], body[1], ...smooth(body.slice(1), 11).slice(1)]
  turned(y.of("mktBottle"), o, [...wall, [R * 0.58, H * 0.94], [R * 0.56, H * 0.99], [R * 0.3, H]], WHITE, { sides })
  // The draught, its top flat, brightest low on the side away from the hand that holds the lamp.
  const wide = (h: number) => { let q = wall[1][0]; for (let i = 2; i < wall.length; i++) { const [[a, b], [c, d]] = [wall[i - 1], wall[i]]; if (h >= b && h <= d && d > b) q = lerp(a, c, (h - b) / (d - b)) } return q * 0.9 }
  const [ink, turn] = [dye(tone, r(0.95, 1.4)), r()]
  turned(y.of("mktDraught"), o, [[0, 0.005], [wide(0) * 0.96, 0.005], ...[0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1].map((f): P2 => [wide(H * full * f), 0.004 + H * full * f]), [0, H * full + 0.004]], (f, a) => mul(ink, (f > 0.97 ? 1.5 : 1.15 - 0.5 * f) * (0.72 + 0.5 * Math.abs(Math.sin((a + turn) * Math.PI)))), { sides: sides - 2 })
  turned(y.of("mktReed"), add(o, UP, H * 0.96), [[R * 0.34, 0], [R * 0.4, H * 0.1], [0, H * 0.115]], dye("#a8804e", r(0.6, 1.1)), { sides: 8 })
}
// A stoppered crock.
function crock(y: Yard, o: P3, r: Rand, k = 1) {
  const [R, H] = [0.062 * k * r(0.85, 1.2), 0.15 * k * r(0.85, 1.25)]
  const tone = dye(r.pick(["#8a4a2d", "#6b5a48", "#9a7a4e", "#4e5a54", "#7a3a24"]), r(0.7, 1.1))
  turned(y.of("mktClay"), o, [[0, 0.002], [R * 0.74, 0], [R * 0.98, H * 0.3], [R, H * 0.55], [R * 0.78, H * 0.82], [R * 0.62, H * 0.88], [R * 0.7, H * 0.95], [R * 0.66, H], [0, H * 1.01]], (f) => mul(tone, f > 0.93 ? 0.7 : 0.6 + 0.6 * f), { sides: 18 })
  if (r() < 0.6) { turned(y.of("fairDrape"), add(o, UP, H * 0.93), [[R * 0.76, -H * 0.09], [R * 0.74, 0.004], [R * 0.6, 0.016], [0, 0.02]], dye(r.pick(["#a8976e", "#7d5a3a", "#8d8a7a"]), 0.9), { sides: 16, lobes: 9, depth: 0.08 }); turned(y.of("quayRope"), add(o, UP, H * 0.905), [[R * 0.7, -0.004], [R * 0.76, 0], [R * 0.7, 0.004]], grey(0.7), { sides: 14 }) }
}
// A tassel of thread on a cord, its waist bound.
export function tassel(y: Yard, o: P3, long: number, tone: P3, fine = o[2] > -3) {
  const s = y.of("mktThread")
  const neck = add(o, UP, -long * 0.22)
  tube(s, [o, neck], 0.004, tone, { sides: 4, caps: false })
  turned(s, add(neck, UP, -long * 0.78), [[long * 0.082, long * 0.05], [long * 0.084, long * 0.24], [long * 0.066, long * 0.46], [long * 0.04, long * 0.55], [long * 0.058, long * 0.63], [long * 0.052, long * 0.72], [long * 0.018, long * 0.79]], (f, a) => mul(tone, (0.4 + 0.6 * f) * (f < 0.6 ? 0.45 + 0.6 * Math.abs(Math.sin(a * TAU * (fine ? 17 : 9))) : 0.75 + 0.4 * Math.abs(Math.sin(a * TAU * 11)))), { sides: fine ? 44 : 16, lobes: fine ? 22 : 8, depth: fine ? 0.18 : 0.26 })
  // Threads that have worked loose of it, some longer than the rest.
  const count = fine ? 24 : 8
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + long * 40
    const [c, d, out, low] = [Math.cos(a), Math.sin(a), long * (0.074 + 0.05 * lumps(i * 1.7, long * 90)), long * (0.76 + 0.34 * lumps(i * 2.3, long * 70, 4))]
    tube(s, [add(neck, [c * long * 0.05, -long * 0.32, d * long * 0.05]), add(neck, [c * out, -long * 0.58, d * out]), add(neck, [c * out * 1.06, -low, d * out * 1.06])], long * (fine ? 0.0052 : 0.0085), mul(tone, 0.55 + 0.8 * lumps(i * 3.1, 2)), { sides: 3, caps: false })
  }
  // Its head bound twice, over a knot.
  turned(s, add(neck, UP, -long * 0.06), ball(long * 0.05, long * 0.045, 4), mul(tone, 0.8), { sides: 8 })
  turned(y.of("mktGold"), add(neck, UP, -long * 0.33), [[long * 0.055, -0.006], [long * 0.068, 0], [long * 0.055, 0.006]], WHITE, { sides: 10 })
}
// How far out the glass of a lamp stands at each height.
const BLOWN: P2[] = [[0, 0], [0.05, 0.008], [0.09, 0.045], [0.107, 0.1], [0.1, 0.15], [0.072, 0.2], [0.05, 0.225]]
const blown = (h: number) => { const i = Math.max(1, BLOWN.findIndex((q) => q[1] >= h)); const [a, b] = [BLOWN[i - 1], BLOWN[i]]; return lerp(a[0], b[0], (h - a[1]) / (b[1] - a[1])) + 0.0014 }
// A lamp of blown glass on a wire, a candle alive in the bottom of it. `o` is where it hangs from.
function globe(y: Yard, ctx: BuildCtx, o: P3, k: number, r: Rand, halo: number) {
  const drop = 0.13 * k
  const foot = add(o, UP, -drop - 0.27 * k)
  const brass = y.of("mktBrass")
  for (const e of [-1, 1]) tube(brass, curve([add(o, UP, 0), add(o, [e * 0.03 * k, -drop * 0.5, 0]), add(o, [e * 0.052 * k, -drop - 0.012 * k, 0])], 6), 0.0028 * k, WHITE, { sides: 4, caps: false })
  turned(brass, add(foot, UP, 0.245 * k), [[0.043 * k, 0], [0.055 * k, 0.003 * k], [0.057 * k, 0.026 * k], [0.05 * k, 0.03 * k]], grey(0.9), { sides: 14 })
  turned(y.of("mktGlobe"), foot, [[0, 0], [0.05 * k, 0.008 * k], [0.09 * k, 0.045 * k], [0.107 * k, 0.1 * k], [0.1 * k, 0.15 * k], [0.072 * k, 0.2 * k], [0.05 * k, 0.225 * k], [0.05 * k, 0.262 * k]], WHITE, { sides: 18 })
  turned(y.of("mktAmber"), add(foot, UP, 0.004 * k), [[0, 0], [0.047 * k, 0.008 * k], [0.085 * k, 0.044 * k], [0.094 * k, 0.066 * k]], (f) => grey(1.2 - 0.7 * f), { sides: 16 })
  // Two long lights lying on the blown side of it.
  for (const [a, v0, v1, t] of [[r(0.4, 1), 0.05, 0.2, 0.0026], [r(2.2, 2.9), 0.03, 0.12, 0.002], [r(3.8, 4.6), 0.07, 0.19, 0.0022]]) tube(y.of("mktShine"), Array.from({ length: 9 }, (_, i): P3 => { const m = lerp(v0, v1, i / 8); return add(foot, [Math.cos(a) * blown(m) * k, m * k, Math.sin(a) * blown(m) * k]) }), (f) => t * k * Math.sin(Math.PI * clamp01(0.06 + f * 0.88)), WHITE, { sides: 4, caps: false })
  turned(y.of("wyrmWax"), add(foot, UP, 0.012 * k), [[0.034 * k, 0], [0.032 * k, 0.05 * k], [0.02 * k, 0.053 * k], [0, 0.05 * k]], WHITE, { sides: 10 })
  flame(ctx, add(foot, UP, 0.06 * k), 0.105 * k * r(0.85, 1.15), 0)
  // The burning heart of it, small and strong, inside the wide faint glow.
  for (const q of [0.24, 0.36]) flame(ctx, add(foot, UP, 0.1 * k + 0.17 * q * k), 0.001, q * k)
  if (halo) flame(ctx, add(foot, UP, 0.105 * k + 0.1 * halo), 0.001, halo)
}

// ── Overhead ─────────────────────────────────────────────────────────────────
const THREADS = ["#c79a4a", "#8a2a1e", "#d8c49a", "#5a2f3a", "#a8702c"].map((c) => dye(c, 1.1))
const mktLamps = defineBuilder(z.object({ from: vec3, to: vec3, sag: num(0, 3).default(0.45), count: z.number().int().min(1).max(12).default(4), k: num(0.4, 3).default(1), halo: num(0, 4).default(0.9), tassels: z.boolean().default(true) }).strict(), (ctx, p) => {
  const r = ctx.rand
  poured(seen(ctx), (y) => {
    const at = (t: number): P3 => add(lerp3(p.from as P3, p.to as P3, t), UP, -p.sag * 4 * t * (1 - t))
    tube(y.of("quayRope"), Array.from({ length: 19 }, (_, i) => at(i / 18)), 0.009, grey(0.55), { sides: 5 })
    for (let i = 0; i < p.count; i++) globe(y, ctx, add(at(lerp(0.1, 0.9, (i + 0.5 + r(-0.28, 0.28)) / p.count)), UP, -r(0, 0.22)), p.k * r(0.66, 1.26), r, p.halo * r(0.75, 1.15))
    if (p.tassels) for (let i = 1; i < p.count * 2; i += 2) for (const q of [-0.012, 0.02]) if (r() < 0.6) tassel(y, at(clamp01((i + 0.0) / (p.count * 2) + q + 0.5 / p.count)), r(0.16, 0.3), r.pick(THREADS))
  })
})
const mktGlobe = defineBuilder(z.object({ k: num(0.05, 3).default(1), halo: num(0, 4).default(0.9), cord: num(0, 3).default(0.2) }).strict(), (ctx, p) => poured(seen(ctx), (y) => { if (p.cord) tube(y.of("quayRope"), [[0, p.cord, 0], [0, 0, 0]], 0.006 * Math.min(1, Math.max(0.2, p.k * 1.6)), grey(0.6), { sides: 5 }); globe(y, ctx, [0, 0, 0], p.k, ctx.rand, p.halo) }))

// Old sail slung over the way by its corners, patched, holed at its edges and heavy with rain. `cover` is how much of
// its width it still has, from its first side to its second: the rest is sky.
const mktCanvas = defineBuilder(z.object({ corners: z.array(vec3).length(4), tone: hexed, sag: num(0, 3).default(0.4), cover: z.tuple([num(0, 1), num(0, 1)]).default([0, 1]), torn: num(0, 1).default(0.4), fringe: z.boolean().default(false) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const [A, B, C, D] = p.corners as P3[]
  const k = r(0, 60)
  const tone = dye(p.tone)
  const flat = (u: number, v: number) => lerp3(lerp3(A, B, u), lerp3(D, C, u), v)
  const [c0, c1] = p.cover
  const L: P2 = [Math.hypot(...sub(flat(c1, 0), flat(c0, 0))), Math.hypot(...sub(D, A))]
  // Folds run out from each rope and die away toward the middle.
  const drawn = (u: number, v: number) => [[0, 0], [1, 0], [1, 1], [0, 1]].reduce((t, [a, b], i) => { const [x, z] = [(u - a) * L[0], (v - b) * L[1]]; return t + Math.sin(Math.atan2(Math.abs(z), Math.abs(x)) * 15 + k + i * 2) * Math.exp(-Math.hypot(x, z) * 0.95) }, 0)
  const at = (u: number, v: number): P3 => {
    // The edges draw in between the ropes, and are bitten.
    const pull = 0.09 * Math.sin(v * Math.PI) * (u - 0.5) * -2 * step(0.3, 0.5, Math.abs(u - 0.5))
    const bite = p.torn * 0.1 * Math.max(0, lumps((u + v) * 9 + k, (u - v) * 9) - 0.42) * step(0.4, 0.5, Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)))
    const [uu, vv] = [lerp(c0, c1, clamp01(u + pull * 0.6 - bite * Math.sign(u - 0.5) * 2)), clamp01(v - bite * Math.sign(v - 0.5) * 2 - 0.05 * Math.sin(u * Math.PI) * Math.sign(v - 0.5) * step(0.35, 0.5, Math.abs(v - 0.5)))]
    const belly = Math.sin(clamp01(u) * Math.PI) * Math.sin(clamp01(v) * Math.PI)
    const crease = 0.07 * Math.sin(u * 13 + v * 5 + k) * (1 - belly * 0.6) + 0.11 * (lumps(u * 5 + k, v * 5) - 0.5) + 0.085 * drawn(u, v) + 0.03 * (lumps(u * 15 + k, v * 15) - 0.5)
    return add(flat(uu, vv), UP, -p.sag * belly * (0.85 + 0.3 * lumps(u * 2 + k, v * 2)) + crease)
  }
  poured(seen(ctx), (y) => {
    const s = y.of("mktSail")
    const wet = (u: number, v: number) => lerp(0.42, 1.1, lumps(u * 4 + k, v * 4)) * (0.8 + 0.3 * lumps(u * 19, v * 19, k)) * (1 - 0.5 * near((v * L[1]) % 0.62, 0, 0.03)) * (0.6 + 0.62 * clamp01(0.5 + 0.9 * drawn(u, v))) * lerp(0.45, 1, step(0, 0.09, Math.min(u, 1 - u, v, 1 - v) + 0.05 * lumps(u * 9, v * 9, k)))
    s.sheet(Math.max(16, Math.round(L[0] * 9)), Math.max(14, Math.round(L[1] * 9)), at, (u, v) => [u * L[0], v * L[1]], (u, v) => mul(tone, wet(u, v)))
    for (let i = 0; i < 1 + L[0] * L[1] * 0.12; i++) {
      const [u0, v0, w, h] = [r(0.12, 0.7), r(0.12, 0.7), r(0.35, 0.8) / L[0], r(0.35, 0.7) / L[1]]
      const own = mul(dye(r.pick(["#6f6658", "#7a4a34", "#4e5a5c", "#8a7a5c"])), r(0.6, 1))
      s.sheet(6, 6, (u, v) => add(at(u0 + u * w, v0 + v * h), UP, -0.012), (u, v) => [u * 0.6, v * 0.6], (u, v) => mul(own, (Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) > 0.42 ? 0.6 : 1) * wet(u0 + u * w, v0 + v * h)))
    }
    const rope = y.of("quayRope")
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const [a, b] = [at(u, v), flat(u ? Math.max(c1, 1) : Math.min(c0, 0), v)]
      const away = add(b, unit(sub(flat(u, v), flat(0.5, 0.5))), 0.35)
      tube(rope, [a, lerp3(a, away, 0.5), away], 0.011, grey(0.6), { sides: 5 })
      turned(y.of("mktBrass"), add(a, UP, -0.006), [[0.012, 0], [0.026, 0.003], [0.026, 0.009], [0.012, 0.012]], WHITE, { sides: 10 })
    }
    // Along its lower edge, whatever has been tied there to bring luck in.
    if (p.fringe) for (let i = 0; i <= Math.round(L[0] / 0.17); i++) { const u = clamp01(i / Math.round(L[0] / 0.17)); tassel(y, at(u, 0), r(0.12, 0.2), r.pick(THREADS)) }
  })
})

// ── Stalls ───────────────────────────────────────────────────────────────────
const WARES = ["cloth", "spices", "pots", "jewels", "baskets", "arms", "sacks", "cures", "none"] as const
type Ware = (typeof WARES)[number]
const SILKS = ["#4c2224", "#333c42", "#6e5a38", "#30364a", "#553626", "#3e4030", "#7e7460", "#3c2a38"]

// Cloth folded square and piled.
function folded(y: Yard, o: P3, [w, d]: P2, n: number, r: Rand) {
  let h = 0
  for (let i = 0; i < n; i++) {
    const t = r(0.035, 0.06)
    const tone = dye(r.pick(SILKS), r(0.8, 1.2))
    const [a, dx, dz, k] = [r(-0.1, 0.1), r(-0.015, 0.015), r(-0.015, 0.015), r(0, 30)]
    // A rounded slab: over the top and round the front fold.
    y.of("fairDrape").sheet(14, 14, (u, v) => {
      const g = v * TAU
      const m = (Math.abs(Math.cos(g)) ** 6 + Math.abs(Math.sin(g)) ** 6) ** (-1 / 6)
      const [q, e] = [Math.cos(g) * m * d * 0.5, Math.sin(g) * m * t * 0.5]
      const x = (u - 0.5) * w + 0.008 * Math.sin(g * 2 + k)
      return add(o, [x * Math.cos(a) + q * Math.sin(a) + dx, h + t / 2 + e + 0.004 * lumps(u * 6 + k, v * 9), -x * Math.sin(a) + q * Math.cos(a) + dz])
    }, (u, v) => [u * w, v * 0.6], (u, v) => mul(tone, (0.6 + 0.35 * Math.max(0, Math.sin(v * TAU))) * (0.8 + 0.4 * lumps(u * 9, v * 9, k))))
    h += t * 0.94
  }
}
// A blade by its hilt end: straight steel with a ridge, a guard, a wrapped grip and a pommel.
export function sword(y: Yard, o: P3, up: P3, side: P3, L: number, r: Rand, { wide = 0.024, curved = 0, hilt = 0.15 }: { wide?: number; curved?: number; hilt?: number } = {}) {
  const n = unit(cross(side, up))
  const s = y.of("mktSteel")
  const c = (t: number): P3 => add(add(o, up, t * L), side, curved * L * t * t)
  const w = (t: number) => wide * (1 - 0.3 * t) * step(1.001, 0.86, t)
  const N = 7
  for (let i = 0; i < N; i++) {
    const [t0, t1] = [i / N, (i + 1) / N]
    for (const e of [-1, 1]) for (const g of [-1, 1]) {
      const [a, b] = [add(c(t0), n, e * 0.0045), add(c(t1), n, e * 0.0045 * (1 - t1 * 0.6))]
      const [d, q] = [add(c(t1), side, g * w(t1)), add(c(t0), side, g * w(t0))]
      s.quad(a, b, d, q, [0, t0 * L], [0, t1 * L], [0.03, t1 * L], [0.03, t0 * L], grey(g > 0 ? 1.25 : 0.8))
    }
  }
  const brass = y.of(r() < 0.6 ? "mktBrass" : "mktSteel")
  tube(brass, curve([add(add(o, side, -0.085), up, 0.012), add(o, up, -0.004), add(add(o, side, 0.085), up, 0.012)], 8), (f) => [0.008 + 0.005 * Math.abs(2 * f - 1) ** 3, 0.007], WHITE, { sides: 8 })
  tube(y.of("mktHide"), Array.from({ length: 11 }, (_, i) => add(o, up, -0.012 - (i / 10) * hilt * 0.75)), (f) => 0.0125 + 0.0022 * Math.sin(f * Math.PI) + 0.0011 * Math.sin(f * 60), [0.45, 0.28, 0.18], { sides: 9 })
  turned(brass, add(o, up, -hilt * 0.8), [[0.01, 0], [0.022, 0.006], [0.025, 0.018], [0.018, 0.031], [0, 0.035]], WHITE, { sides: 12, axis: mul(up, -1) })
}
function axe(y: Yard, o: P3, up: P3, side: P3, L: number, r: Rand) {
  const n = unit(cross(side, up))
  tube(y.of("quayOak"), Array.from({ length: 9 }, (_, i) => add(add(o, up, (i / 8) * L), side, 0.012 * Math.sin((i / 8) * 4))), [0.017, 0.013], (f) => mul([1.3, 1.1, 0.85], 0.7 + 0.5 * f), { sides: 8, across: side })
  const h = add(o, up, L - 0.09)
  const K = r(0.85, 1.15)
  for (const e of [-1, 1]) plate(y.of("mktSteel"), { o: add(h, n, 0), x: mul(side, e), y: up, n: mul(n, e) }, (e > 0 ? [[-0.03, -0.035], [0.04, -0.03], [0.12, -0.1], [0.155, -0.04], [0.16, 0.03], [0.13, 0.1], [0.04, 0.035], [-0.03, 0.04]] : [[-0.13, -0.1], [-0.04, -0.03], [0.03, -0.035], [0.03, 0.04], [-0.04, 0.035], [-0.13, 0.1], [-0.16, 0.03], [-0.155, -0.04]]).map(([a, b]): P2 => [a * K, b * K]), 0.016, grey(1), 0.01)
}
function helm(y: Yard, o: P3, r: Rand, k = 1) {
  turned(y.of("mktSteel"), o, [[0.112 * k, 0], [0.116 * k, 0.012 * k], [0.11 * k, 0.016 * k], [0.108 * k, 0.08 * k], [0.094 * k, 0.14 * k], [0.06 * k, 0.185 * k], [0.02 * k, 0.205 * k], [0.01 * k, 0.225 * k], [0, 0.23 * k]], (f, a) => grey((0.7 + 0.5 * f) * (0.8 + 0.4 * lumps(f * 6, a * 7))), { sides: 22 })
  turned(y.of("mktBrass"), add(o, UP, 0.02 * k), [[0.109 * k, 0], [0.114 * k, 0.004], [0.113 * k, 0.018 * k], [0.107 * k, 0.022 * k]], WHITE, { sides: 22 })
  void r
}
// A round shield on its edge, leaning back.
function shield(y: Yard, o: P3, R: number, n: P3, tone: P3, r: Rand) {
  const c = add(o, unit(cross(cross(n, UP), n)), R)
  boss(y.of("quayBoard"), c, n, [[R, -0.012], [R, 0.004], [R * 0.7, 0.018], [R * 0.3, 0.028], [0, 0.03]], (f, a) => mul(tone, 0.6 + 0.6 * lumps(f * 5, a * 6)), 28)
  boss(y.of("mktSteel"), c, n, [[R * 1.02, -0.014], [R * 1.03, 0.008], [R * 0.93, 0.013], [R * 0.92, 0.004]], worn(1.4)([R, 0, 0]), 28)
  boss(y.of("mktSteel"), add(c, n, 0.022), n, [[R * 0.27, 0], [R * 0.25, 0.012], [R * 0.2, 0.034], [R * 0.1, 0.05], [0, 0.054]], grey(1.1), 18)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const x = unit(cross(UP, n)); rivet(y.of("mktSteel"), add(add(add(c, x, Math.cos(a) * R * 0.96), cross(n, x), Math.sin(a) * R * 0.96), n, 0.012), n, 0.01) }
  void r
}
const SPICES = ["#a82a12", "#c98a16", "#6a2f12", "#b8922e", "#b84a14", "#d8a838", "#4e2414", "#7a7a2a"]

// What lies on a board `w` wide at height `top`, its front edge at `zf` and its back at `zb`.
// `clear` is how wide a gap is left in the middle, for whoever stands behind.
function lay(y: Yard, ctx: BuildCtx, goods: Ware, w: number, top: number, zf: number, zb: number, r: Rand, fine: boolean, clear = 0) {
  const at = (f: number, h: number, d: number): P3 => [(f - 0.5) * (w - 0.24), top + h, lerp(zb, zf, d)]
  const row = (n: number, put: (f: number, i: number) => void) => { for (let i = 0; i < n; i++) { const f = (i + 0.5) / n + r(-0.12, 0.12) / n; if (Math.abs(f - 0.5) * (w - 0.24) > clear / 2) put(f, i) } }
  if (goods === "jewels") {
    for (const [f, bw] of [[0.2, 0.5], [0.62, 0.62], [0.9, 0.26]]) block(y, at(f, 0, 0.2), [bw, r(0.1, 0.18), 0.2], r)
    row(5, (f, i) => { const o = at(f, 0, 0.72); bowl(y, i % 2 ? "mktBrass" : "mktCopper", o, 0.085, 0.045, WHITE); i % 2 ? hoard(y, add(o, UP, 0.02), 0.07, 0.07, 0.035, fine ? 26 : 8, r) : mound(y, "mktBead", add(o, UP, 0.02), 0.07, 0.07, 0.04, dye(r.pick(REDS)), r, 0.5) })
    row(fine ? 34 : 10, (f) => gem(y, at(f, 0, r(0.42, 0.95)), r(0.009, 0.017), r))
    row(5, (f) => { const [a, b] = [at(f, 0.17, 0.1), at(f + 0.07, 0.17, 0.12)]; strand(y, a, b, r(0.02, 0.05), 0.0085, GEMS, r) })
    row(6, (f, i) => stack(y, at(f, 0, 0.5 + (i % 2) * 0.14), Math.round(r(4, 12)), r))
  }
  if (goods === "spices") {
    row(5, (f) => { const o = at(f, 0, 0.3); const R = r(0.12, 0.16); turned(y.of("quaySack"), o, [[R * 0.9, 0], [R * 1.08, R * 0.5], [R * 1.02, R * 1.0], [R * 1.14, R * 1.12], [R * 1.08, R * 1.24], [R * 0.92, R * 1.14]], grey(r(0.7, 1)), { sides: 20, lobes: 9, depth: 0.05 }); mound(y, "mktSpice", add(o, UP, R * 1.08), R * 0.95, R * 0.95, R * r(0.5, 0.9), dye(r.pick(SPICES), 1.1), r, 0.1) })
    row(7, (f) => { const o = at(f, 0, 0.8); const R = r(0.06, 0.085); bowl(y, r() < 0.5 ? "mktCopper" : "mktClay", o, R, 0.05, r() < 0.5 ? WHITE : dye("#8a4a2d")); mound(y, "mktSpice", add(o, UP, 0.03), R * 0.88, R * 0.88, 0.05, dye(r.pick(SPICES), 1.2), r, 0.1, [16, 6]) })
  }
  if (goods === "pots") {
    row(6, (f, i) => (i % 3 === 1 ? bowl(y, "mktCopper", at(f, 0, 0.3), 0.13, 0.12, WHITE) : jug(y, at(f, 0, 0.3), r, r(1.05, 1.45))))
    row(7, (f, i) => (i % 2 ? crock(y, at(f, 0, 0.75), r, r(0.8, 1.15)) : bowl(y, "mktClay", at(f, 0, 0.78), r(0.07, 0.1), 0.06, dye("#94532e"))))
  }
  if (goods === "cloth") {
    row(4, (f) => folded(y, at(f, 0, 0.45), [r(0.34, 0.44), r(0.3, 0.38)], Math.round(r(3, fine ? 7 : 4)), r))
    for (const f of [0.14, 0.5, 0.84]) cloth(y, "fairDrape", (u, v) => { const o = at(f + (u - 0.5) * 0.16, 0.026, 0.9); const d = v * 0.55; return add(o, [0.012 * Math.sin(v * 8 + f * 9), -Math.max(0, d - 0.08) + 0.008 * lumps(u * 5, v * 5), Math.min(d, 0.12) + 0.03 + 0.09 * Math.max(0, d - 0.12) + 0.014 * Math.sin(u * 13 + v * 3) * Math.min(1, d * 4)]) }, dye(r.pick(SILKS), 1.1), [14, 14])
  }
  if (goods === "baskets") row(5, (f, i) => { const o = at(f, 0, i % 2 ? 0.66 : 0.38); const R = r(0.13, 0.18); bowl(y, "mktReed", o, R, R * 0.8, dye("#a07a44", r(0.7, 1.1)), 0.72); for (let k = 0; k < (fine ? 16 : 7); k++) { const [a, q] = [r(0, TAU), Math.sqrt(r()) * R * 0.75]; bead(y, add(o, [Math.cos(a) * q, R * (0.55 + 0.3 * (1 - q / R)), Math.sin(a) * q]), R * r(0.16, 0.22), dye(i % 2 ? r.pick(["#7a2a16", "#a84a1c", "#8a6a20"]) : r.pick(["#5c6a2a", "#8a7a3a", "#4a5a2a"]), r(0.7, 1.2)), "mktFruit") } })
  if (goods === "arms") {
    row(6, (f, i) => sword(y, at(f, 0.012, 0.98), unit([r(-0.16, 0.16), 0, -1]), unit([1, 0, r(-0.16, 0.16)]), r(0.36, 0.6), r, { wide: r(0.018, 0.028), curved: i % 3 === 2 ? 0.08 : 0 }))
    for (const [f, k] of [[0.2, 1], [0.78, 0.94]]) helm(y, at(f, 0.02, 0.16), r, k)
  }
  if (goods === "sacks") { row(3, (f) => sack(y, at(f, 0, 0.42), r(0.15, 0.19), r, r.pick(["#a8926a", "#8a7a5c", "#b8a67e"]))); row(4, (f) => crock(y, at(f, 0, 0.86), r, 0.9)) }
  if (goods === "cures" || goods === "none") {
    if (!clear) for (const [f, bw] of [[0.28, 0.8], [0.76, 0.62]]) block(y, at(f, 0, 0.18), [bw, 0.12, 0.2], r)
    row(fine ? 9 : 5, (f) => flask(y, at(f, 0.121, 0.18), r, r(0.9, 1.35)))
    row(fine ? 8 : 4, (f, i) => (i % 3 === 1 ? crock(y, at(f, 0, 0.55), r, 0.75) : flask(y, at(f, 0, r(0.46, 0.66)), r, r(0.8, 1.2))))
    row(4, (f, i) => { const o = at(f, 0, 0.88); if (i % 2) { bowl(y, "mktClay", o, 0.075, 0.05, dye("#5e6a58")); mound(y, "mktSpice", add(o, UP, 0.03), 0.066, 0.066, 0.035, dye("#5a6a2c", 1.2), r, 0.4) } else flask(y, o, r, 0.8) })
  }
}
// Goods along a shop's let-down shelf, from `a` to `b` on the wall `f`, and what hangs over them from the lintel.
export function sill(y: Yard, f: Face, [a, b]: P2, v: number, top: number, r: Rand) {
  const kind = r.pick(["baskets", "copper", "cures"])
  for (let u = a + 0.16; u < b - 0.12; ) {
    const o = on(f, u, v, r(0.16, 0.25))
    if (kind === "baskets" || r() < 0.18) {
      const R = r(0.08, 0.15)
      const H = R * r(0.6, 1.15)
      const straw = dye(r.pick(["#a5824e", "#7d6138", "#b39a6a", "#8a5f36"]), r(0.75, 1.1))
      bowl(y, "mktReed", o, R, H, straw, r(0.6, 0.8), 26)
      // Its rim is bound, and some are carried by a hoop.
      tube(y.of("mktReed"), Array.from({ length: 23 }, (_, i): P3 => add(o, [Math.cos((i / 22) * TAU) * R, H + 0.003 * Math.sin(i * 2.6), Math.sin((i / 22) * TAU) * R])), 0.009, mul(straw, 0.8), { sides: 5, caps: false })
      if (r() < 0.45) tube(y.of("mktReed"), Array.from({ length: 13 }, (_, i): P3 => { const t = (i / 12) * Math.PI; return add(add(o, f.right, Math.cos(t) * R), UP, H + Math.sin(t) * R * 1.25) }), 0.007, mul(straw, 0.9), { sides: 5, caps: false })
      const c = r()
      const hue = r.pick(["#8a2f16", "#b8762a", "#66702c", "#6a2a2e", "#c9b48a"])
      if (c < 0.6) for (let i = 0; i < 15; i++) { const [t, q] = [r(0, TAU), Math.sqrt(r()) * R * 0.74]; const K = R * r(0.19, 0.27); turned(y.of("mktFruit"), add(o, [Math.cos(t) * q, H * 0.72 + 0.5 * (R * 0.8 - q) * r(0.6, 1), Math.sin(t) * q]), ball(K, K * r(0.8, 1.05), 5), (h, w) => mul(dye(hue), (0.55 + 0.6 * h) * (0.7 + 0.6 * lumps(h * 3, w * 5, i))), { sides: 10 }) }
      else if (c < 0.85) mound(y, "mktSpice", add(o, UP, H * 0.74), R * 0.9, R * 0.9, R * 0.55, dye(r.pick(SPICES), 1.1), r, 0.1)
      u += R + r(0.09, 0.17)
    } else if (kind === "copper") {
      if (r() < 0.55) bowl(y, r() < 0.6 ? "mktCopper" : "mktBrass", o, r(0.07, 0.13), r(0.05, 0.11), WHITE)
      else jug(y, o, r, r(0.8, 1.25))
      u += r(0.17, 0.28)
    } else {
      if (r() < 0.62) flask(y, o, r, r(0.8, 1.25))
      else crock(y, o, r, r(0.7, 1))
      u += r(0.1, 0.2)
    }
  }
  const n = Math.max(3, Math.round((b - a) / 0.34))
  for (let i = 0; i < n; i++) {
    const o = on(f, lerp(a + 0.12, b - 0.12, (i + r(0.25, 0.75)) / n), top, r(0.2, 0.28))
    const [c, L] = [r(), r(0.1, 0.24)]
    if (c < 0.4) { bunch(y, o, r, { long: r(0.24, 0.36), wide: 0.065 }); continue }
    tube(y.of("quayRope"), [o, add(o, UP, -L)], 0.004, grey(0.6), { sides: 4, caps: false })
    const e = add(o, UP, -L)
    if (c < 0.65) {
      // A pan by its handle.
      const R = r(0.07, 0.11)
      const s = y.of("mktCopper")
      tube(s, [e, add(e, UP, -0.17)], [0.009, 0.004], WHITE, { sides: 6 })
      boss(s, add(e, UP, -0.16 - R), f.out, [[R * 0.92, -0.03], [R, 0], [R * 0.95, 0.002], [R * 0.88, -0.026], [0, -0.028]], (h, w) => grey(0.6 + 0.6 * lumps(h * 5, w * 5, R * 90)), 22)
    } else if (c < 0.85) {
      // A charm against the watch: a pierced disc of tin, with beads and little bells under it.
      const s = y.of("mktSilver")
      const R = r(0.032, 0.045)
      const m = add(e, UP, -R)
      boss(s, m, f.out, [[R, -0.003], [R * 1.05, 0.002], [R * 0.86, 0.005], [R * 0.8, 0.001], [R * 0.4, 0.003], [R * 0.34, 0.008], [0, 0.01]], (h, w) => grey((0.55 + 0.5 * h) * (0.75 + 0.35 * Math.cos(w * TAU * 8))), 24)
      for (const q of [-0.6, 0, 0.6]) { const p = add(add(m, f.right, q * R), UP, -R * Math.sqrt(1 - q * q)); const T = r(0.05, 0.1); tube(y.of("quayRope"), [p, add(p, UP, -T)], 0.0016, grey(0.6), { sides: 3, caps: false }); for (let j = 1; j < 4; j++) bead(y, add(p, UP, (-T * j) / 3.4), 0.0055, dye(r.pick(GEMS), 1.2)); turned(s, add(p, UP, -T - 0.02), [[0.011, 0], [0.01, 0.006], [0.006, 0.016], [0.002, 0.021]], grey(1), { sides: 9 }) }
    } else crock(y, add(e, UP, -0.17), r, 0.75)
  }
}

// What hangs over it from the front beam.
function hang(y: Yard, goods: Ware, w: number, h: number, zed: number, r: Rand, fine: boolean, close: boolean) {
  const n = Math.round(w / (fine ? 0.24 : 0.42))
  for (let i = 0; i < n; i++) {
    const o: P3 = [((i + 0.5) / n - 0.5) * (w - 0.4) + r(-0.04, 0.04), h, zed]
    const c = r()
    if (goods === "cloth" && c < 0.55) cloth(y, "fairDrape", (u, v) => { const d = v * r.pick([1]) * 0.72; return add(o, [(u - 0.5) * 0.3 * (1 - 0.25 * Math.sin(v * 2)), -d, 0.03 * Math.sin(u * 12 + i) * Math.min(1, v * 5)]) }, dye(SILKS[(i * 3 + 1) % 8], 1.1), [14, 10])
    else if (goods === "spices" && c < 0.55) bunch(y, o, r, { long: r(0.24, 0.36), wide: 0.07 })
    else if (goods === "pots" && c < 0.5) { const R = r(0.07, 0.11); tube(y.of("mktCopper"), [o, add(o, UP, -0.2)], [0.009, 0.004], WHITE, { sides: 6 }); boss(y.of("mktCopper"), add(o, UP, -0.2 - R), Z, [[R, 0], [R * 0.98, 0.03], [R * 0.86, 0.045], [0, 0.047]], (f, a) => grey(0.7 + 0.5 * lumps(f * 5, a * 5, R * 90)), 20) }
    else if (goods === "arms" && c < 0.4) sword(y, add(o, UP, -0.18), DOWN, X, r(0.3, 0.5), r)
    else if ((goods === "cures" || goods === "none") && c < 0.45) bunch(y, o, r, { long: r(0.2, 0.34), wide: 0.06 })
    else if (goods === "jewels" && c < 0.6) strand(y, add(o, X, -0.06), add(o, X, 0.06), r(0.16, 0.34), 0.0095, GEMS, r)
    else if (c < 0.82) tassel(y, o, r(0.15, 0.27), r.pick(THREADS), close)
  }
}
const mktStall = defineBuilder(
  // `drawn` pulls the hanging behind it to one end, so the house's windows show past it.
  z.object({ as: held, drawn: num(-1, 1).default(0), w: size(6).default(2.3), d: size(4).default(1.3), roof: z.enum(["cloth", "boards"]).default("cloth"), tone: hexed.default("#5a4a34"), hem: hexed.default("#6d4a2c"), back: hexed.default("#3a2a22"), goods: z.enum(WARES).default("cures"), lamp: num(-1, 1).default(0.6), h: num(1.8, 3).default(2.24), fine: z.boolean().default(true), close: z.boolean().default(false) }).strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    const r = ctx.rand
    const { w, d, h } = p
    const [zf, zb, rear] = [d / 2, -d / 2, h + 0.42]
    const k = r(0, 50)
    poured(seen(ctx), (y) => {
      const oak = y.of("quayOak")
      const f = p.fine ? 0.2 : 0.7
      for (const e of [-1, 1]) {
        baulk(oak, [e * (w / 2 - 0.06), 0, zf - 0.06], [e * (w / 2 - 0.06) + r(-0.03, 0.03), h, zf - 0.05], 0.1, 0.1, Z, timbered(r(0.8, 1.15), 0.7), r, { fine: f, chip: 1.2 })
        baulk(oak, [e * (w / 2 - 0.06), 0, zb + 0.06], [e * (w / 2 - 0.06), rear, zb + 0.06], 0.09, 0.09, Z, timbered(0.8), r, { fine: 0.6 })
        baulk(oak, [e * (w / 2 - 0.05), h - 0.02, zf + 0.1], [e * (w / 2 - 0.05), rear - 0.02, zb], 0.07, 0.08, UP, timbered(0.8), r, { fine: 0.4 })
      }
      baulk(oak, [-w / 2 - 0.1, h - 0.06, zf - 0.02], [w / 2 + 0.1, h - 0.06 + r(-0.03, 0.03), zf - 0.02], 0.09, 0.09, Z, timbered(0.95, 0.6), r, { fine: f })
      baulk(oak, [-w / 2 - 0.08, rear - 0.05, zb + 0.05], [w / 2 + 0.08, rear - 0.05, zb + 0.05], 0.08, 0.08, Z, timbered(0.8), r, { fine: 0.6 })
      if (p.roof === "boards") {
        // Weathered boards lapped down the slope, wet, and a stone or two to keep them there.
        const n = Math.round((w + 0.3) / 0.19)
        for (let i = 0; i < n; i++) { const x = lerp(-w / 2 - 0.12, w / 2 + 0.12, (i + 0.5) / n); board(y.of("mktShake"), [x + r(-0.01, 0.01), rear + 0.02 + (i % 2) * 0.022, zb - r(0.02, 0.14)], [x + r(-0.02, 0.02), h - 0.05 + (i % 2) * 0.022, zf + r(0.24, 0.5)], (w + 0.3) / n + 0.02, 0.022, unit([0, 1, 0.3]), plank(r(0.6, 1.1)), r, { seg: 0.4, back: true }) }
        baulk(oak, [-w / 2 - 0.16, (h + rear) / 2 + 0.07, 0.05], [w / 2 + 0.16, (h + rear) / 2 + 0.06, 0.05], 0.07, 0.04, UP, timbered(1.1), r, { fine: 0.4 })
      } else {
        const [tone, hem] = [dye(p.tone), dye(p.hem)]
        const over = 0.34
        cloth(y, "mktOil", (u, v) => {
          const x = lerp(-w / 2 - 0.13, w / 2 + 0.13, u)
          const s = Math.min(1, v / 0.8)
          const fall = Math.max(0, v - 0.8) / 0.2
          const rag = 0.2 + 0.13 * lumps(u * 7 + k, 3) + 0.05 * Math.abs(Math.sin(u * w * 7 + k))
          return [x * (1 + 0.015 * Math.sin(v * 6)), lerp(rear + 0.03, h + 0.0, s) - 0.13 * Math.sin(s * Math.PI) * (0.35 + 0.65 * Math.abs(Math.sin(u * Math.PI * 2 + k))) + 0.02 * Math.sin(u * 23 + k) * s - fall * rag, lerp(zb - 0.06, zf + over, s) + fall * (0.03 + 0.045 * Math.sin(u * w * 9 + k))]
        }, (u, v) => mul(v > 0.86 ? hem : tone, (0.5 + 0.75 * lumps(u * 5 + k, v * 5)) * (v > 0.8 ? 0.95 : 1) * (1 - 0.3 * near((u * w) % 0.7, 0, 0.02))), p.fine ? [Math.round(w * 16), 20] : [Math.round(w * 7), 10], w)
        // Tapes that hold it to its poles, and a patch.
        for (const e of [-1, 1]) turned(y.of("quayRope"), [e * (w / 2 - 0.05), h - 0.05, zf - 0.04], [[0.066, -0.03], [0.076, -0.01], [0.074, 0.02], [0.064, 0.035]], grey(0.7), { sides: 9 })
      }
      // Behind, a hanging nobody is meant to look past.
      const back = dye(p.back)
      const [h0, h1] = [p.drawn > 0 ? w / 2 - 0.05 - (w - 0.1) * 0.3 : -w / 2 + 0.05, p.drawn < 0 ? -w / 2 + 0.05 + (w - 0.1) * 0.3 : w / 2 - 0.05]
      cloth(y, "fairDrape", (u, v) => [lerp(h0, h1, u), lerp(rear - 0.1, 0.08, v), zb + 0.12 + 0.045 * Math.sin(u * w * 11 + k + v * 0.7) * (0.4 + 0.6 * v)], (u, v) => mul(back, (0.55 + 0.45 * Math.sin(u * w * 11 + k + v * 0.7 + 0.7)) * (1 - 0.5 * v)), [Math.round(w * (p.fine ? 22 : 10)), 5])
      // The board, on boxes, with a cloth thrown over part of it.
      const top = 0.92
      const [cf, cb] = [zf - 0.04, zf - 0.72]
      const boards = y.of("quayPlank")
      for (let i = 0; i < 4; i++) board(boards, [-w / 2 + 0.1 + r(-0.03, 0.03), top - 0.02, lerp(cb, cf, (i + 0.5) / 4)], [w / 2 - 0.1 + r(-0.03, 0.03), top - 0.02, lerp(cb, cf, (i + 0.5) / 4)], (cf - cb) / 4 - 0.006, 0.04, UP, plank(r(0.8, 1.3)), r, { seg: 0.5, back: true })
      const n = Math.round((w - 0.2) / 0.2)
      for (let i = 0; i < n; i++) if (r() < 0.86) board(boards, [lerp(-w / 2 + 0.1, w / 2 - 0.1, (i + 0.5) / n), 0.02, cf - 0.06], [lerp(-w / 2 + 0.1, w / 2 - 0.1, (i + 0.5) / n), top - 0.05, cf - 0.06], (w - 0.2) / n - r(0.004, 0.02), 0.026, Z, plank(r(0.45, 0.85)), r, { seg: 0.4 })
      if (p.goods !== "none") {
        const [u0, u1] = r() < 0.5 ? [-0.46, r(-0.1, 0.2)] : [r(-0.2, 0.1), 0.46]
        const tone = dye(p.hem, 1.1)
        cloth(y, "fairDrape", (u, v) => { const g = v * 1.15; return [lerp(u0, u1, u) * w, top + 0.006 - Math.max(0, g - 0.62) - (g > 0.62 ? 0.05 * lumps(u * 6 + k, 4) : 0), Math.min(cf + 0.012, cb + 0.04 + g) + Math.max(0, g - 0.62) * 0.07 * Math.sin(u * 17 + k) + (g > 0.62 ? 0.012 : 0)] }, tone, [p.fine ? 26 : 12, p.fine ? 18 : 9], w * 0.6)
      }
      lay(y, ctx, p.goods, w, top + 0.008, cf - 0.04, cb + 0.05, r, p.fine)
      hang(y, p.goods, w, h - 0.1, zf + 0.0, r, p.fine, p.close)
      if (p.lamp) globe(y, ctx, [p.lamp * (w / 2 - 0.3), h - 0.1, zf - 0.12], 0.95, r, 0.8)
    })
  }
)

// ── The best of it ───────────────────────────────────────────────────────────
// The counter by the gate, where Grendar's own goods are: gold and gems heaped up its steps at the end a buyer comes
// from, falling to a clear place at the middle where he counts. `plain` is somebody else's, with less on it.
const mktHoard = defineBuilder(z.object({ as: held, length: size(6).default(2), width: size(3).default(0.7), h: num(0.4, 1.4).default(0.92), plain: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  const { length: L, width: W, h } = p
  poured(seen(ctx), (y) => {
    const boards = y.of("quayPlank")
    for (let i = 0; i < 4; i++) board(boards, [-L / 2 + r(-0.02, 0.02), h - 0.025, lerp(-W / 2, W / 2, (i + 0.5) / 4)], [L / 2 + r(-0.02, 0.02), h - 0.025, lerp(-W / 2, W / 2, (i + 0.5) / 4)], W / 4 - 0.005, 0.05, UP, plank(r(0.9, 1.4)), r, { seg: 0.25, back: true })
    const oak = y.of("quayOak")
    for (const x of [-L / 2 + 0.1, 0, L / 2 - 0.1]) for (const d of [-W / 2 + 0.07, W / 2 - 0.09]) baulk(oak, [x, 0, d], [x, h - 0.05, d], 0.1, 0.1, Z, timbered(r(0.8, 1.1), 0.6), r, { fine: 0.2 })
    const n = Math.round(L / 0.18)
    for (let i = 0; i < n; i++) board(boards, [lerp(-L / 2, L / 2, (i + 0.5) / n), 0.02, W / 2 - 0.05], [lerp(-L / 2, L / 2, (i + 0.5) / n), h - 0.06, W / 2 - 0.05], L / n - r(0.003, 0.012), 0.026, Z, plank(r(1, 1.6)), r, { seg: 0.3 })
    const q = (x: number, d: number, up = 0): P3 => [x, h + 0.002 + up, d]
    if (p.plain) {
      const plum = dye("#4a1f3e", 1.2)
      cloth(y, "fairDrape", (u, v) => { const g = v * (W + 0.35); return [lerp(-L / 2 + 0.04, L / 2 - 0.04, u), h + 0.008 - Math.max(0, g - W) - (g > W ? 0.03 * lumps(u * 9, 2) : 0), Math.min(W / 2 + 0.012, -W / 2 + g) + Math.max(0, g - W) * 0.1 * Math.sin(u * 24)] }, plum, [34, 16], 1.4)
      for (const e of [-1, 1]) block(y, q(e * L * 0.33, -W * 0.27), [0.44, 0.12, 0.2], r)
      lay(y, ctx, "cures", L, h + 0.01, W / 2 - 0.06, -W / 2 + 0.05, r, true, 0.46)
      skull(y, q(-L * 0.3, W * 0.2), r)
      skull(y, q(L * 0.34, W * 0.12), r, 0.6)
      return
    }
    // Sawn blocks step up to the near end, with gold cloth thrown over the lowest and falling down the front.
    for (const [x, d, w, t, deep] of [[0.82, -0.18, 0.3, 0.3, 0.26], [0.84, 0.06, 0.26, 0.2, 0.22], [0.58, -0.2, 0.22, 0.2, 0.24], [0.6, 0.04, 0.22, 0.1, 0.2], [-0.78, -0.18, 0.36, 0.2, 0.24], [-0.5, -0.22, 0.24, 0.1, 0.2]]) block(y, q(x * L * 0.5, d), [w, t, deep], r, 1.9)
    const gilt = dye("#dcb866", 1.15)
    const crumple = (u: number, v: number) => { const a = lumps(u * 3.1 + v * 1.4, v * 3.4 - u, 6); const b = lumps(u * 6.3 - v * 2, v * 5.1, 9); return 1 - Math.min(1, 6 * Math.abs(a - 0.47)) + 0.5 * (1 - Math.min(1, 6 * Math.abs(b - 0.47))) }
    const fall = (u: number, v: number): P3 => {
      const x = lerp(0.35, 0.63 + 0.03 * Math.sin(v * 6), u) * L * 0.5 * (1 + 0.05 * Math.sin(v * 5))
      const g = v * 0.95
      const lift = 0.1 * step(0.44, 0.53, x) * step(0.19, 0.1, 0.02 + g)
      const over = Math.max(0, g - 0.34)
      const lies = 1 - step(0, 0.05, over)
      return [x + 0.03 * Math.sin(v * 7 + u * 3) + 0.05 * (u - 0.5) * step(0, 0.5, over) - 0.012 * crumple(u, v) * lies, h + 0.01 + lift + 0.026 * crumple(u, v) * lies + 0.006 * lumps(u * 19, v * 26) - over * (1 + 0.3 * (lumps(u * 3, 2) - 0.4)), Math.min(W / 2 + 0.02, 0.02 + g) + (0.03 * step(0, 0.08, over) + over * 0.16) * (Math.sin(u * 17 + 2.2 * Math.sin(v * 3) + 1.5 * lumps(u * 3, v * 2)) * 0.7 + 0.5 * Math.sin(u * 39 + v * 3) * lumps(u * 4, 7)) + 0.02 * step(0, 0.1, over)]
    }
    y.of("mktCloth").sheet(120, 84, fall, (u, v) => [u * 0.28 * L * 0.5, v * 0.95], (u, v) => mul(gilt, (0.62 + 0.4 * lumps(u * 8, v * 8, 3)) * (0.5 + 0.6 * Math.min(1, crumple(u, v))) * (Math.min(u, 1 - u) < 0.03 || (v > 0.93 && v < 0.955) ? 0.55 : v >= 0.955 ? 1.3 : 1)))
    // A bullion fringe along its foot.
    for (let i = 0; i < 58; i++) { const o = fall((i + 0.5) / 58, 1); tube(y.of("mktThread"), [o, add(o, [r(-0.004, 0.004), -0.022, 0.003]), add(o, [r(-0.007, 0.007), -r(0.038, 0.048), 0.002])], 0.0026, mul(gilt, r(0.6, 1.2)), { sides: 4, caps: false }) }
    // Ropes of pearl and gold hung over the front of the steps.
    strand(y, q(0.735, 0.178, 0.198), q(0.95, 0.176, 0.198), 0.11, 0.0072, ["#efe2c8"], r, "mktPearl")
    strand(y, q(0.76, 0.182, 0.198), q(0.9, 0.182, 0.198), 0.07, 0.0055, ["#ffd890"], r, "mktGold")
    strand(y, q(0.5, 0.146, 0.1), q(0.68, 0.146, 0.1), 0.055, 0.0062, GEMS, r)
    // Red beads by the bowl, on the high block where the light finds them.
    const red = (o: P3, R: number, n: number) => { mound(y, "mktSpice", o, R * 0.96, R * 0.77, R * 0.5, dye("#3a0c08"), r, 0.4); for (let i = 0; i < n; i++) { const [a, t] = [r(0, TAU), Math.sqrt(r())]; bead(y, add(o, [Math.cos(a) * t * R, R * 0.55 * (1 - t ** 1.7) + 0.001, Math.sin(a) * t * R * 0.8]), r(0.0065, 0.0095), dye(r.pick(REDS), r(0.8, 1.6))) } }
    red(q(0.82, -0.17, 0.3), 0.12, 300)
    red(q(0.6, 0.02, 0.118), 0.075, 130)
    red(q(0.4, 0.2), 0.06, 46)
    bowl(y, "mktBrass", q(0.84, 0.07, 0.2), 0.1, 0.05, WHITE)
    hoard(y, q(0.84, 0.07, 0.222), 0.064, 0.064, 0.05, 34, r)
    // Pale glass, squat, stoppered.
    turned(y.of("mktPale"), q(-0.6, 0.02), [[0, 0.004], [0.07, 0], ...smooth([[0.07, 0], [0.086, 0.02], [0.087, 0.09], [0.078, 0.135], [0.05, 0.168], [0.026, 0.182], [0.024, 0.2]], 16).slice(1), [0.034, 0.206], [0.033, 0.218], [0.02, 0.22]], WHITE, { sides: 26 })
    for (const [a, v0, v1, t, k] of [[1.1, 0.03, 0.15, 0.002, 1], [1.45, 0.168, 0.2, 0.0012, 0.4]] as number[][]) tube(y.of("mktShine"), Array.from({ length: 10 }, (_, i): P3 => { const v = lerp(v0, v1, i / 9); const R = k < 1 ? 0.0275 : lerp(0.0885, 0.066, step(0.1, 0.16, v)); return q(-0.6 + Math.cos(a) * R, 0.02 + Math.sin(a) * R, v) }), (f) => t * Math.sin(Math.PI * clamp01(0.06 + f * 0.88)), WHITE, { sides: 4, caps: false })
    // Purses, tied, one of them open, and a ledger under a stack of coin.
    const purse = (o: P3, k: number, tone: P3) => { turned(y.of("mktVelvet"), o, [[0, 0.002], [0.052 * k, 0], [0.069 * k, 0.012 * k], [0.068 * k, 0.03 * k], [0.05 * k, 0.056 * k], [0.03 * k, 0.074 * k], [0.017 * k, 0.086 * k], [0.026 * k, 0.1 * k], [0.043 * k, 0.116 * k], [0.03 * k, 0.108 * k], [0.008 * k, 0.092 * k]], (f, a) => mul(tone, (f > 0.45 && f < 0.72 ? 0.5 : 0.85) * (0.62 + 0.5 * Math.abs(Math.sin(a * TAU * 4.5 + k)))), { sides: 45, lobes: 9, depth: 0.2, phase: k }); turned(y.of("quayRope"), add(o, UP, 0.086 * k), [[0.022 * k, -0.005], [0.027 * k, 0], [0.022 * k, 0.005]], grey(0.9), { sides: 14 }) }
    purse(q(0.94, 0.262), 1.1, dye("#6a4a5a", 0.9))
    purse(q(0.8, 0.275), 0.82, dye("#8a7650", 0.8))
    hoard(y, q(0.885, 0.31), 0.05, 0.03, 0.018, 16, r)
    squared(y.of("mktHide"), q(0.985, 0.0, 0.018), q(1.19, 0.03, 0.018), 0.15, 0.036, UP, r, () => dye("#3c4a3a", 1.7), { chamfer: 0.005, seg: 0.05 })
    squared(y.of("fairDrape"), q(0.992, 0.004, 0.019), q(1.192, 0.034, 0.019), 0.144, 0.026, UP, r, () => dye("#cdbb94", 0.8), { chamfer: 0.002, seg: 0.1 })
    for (const [x, d, n] of [[1.05, -0.01, 12], [1.082, 0.02, 7]]) stack(y, q(x, d, 0.037), n, r)
    // The shallow gold dish he works from, and the drift it came out of.
    bowl(y, "mktGold", q(0.18, 0.1), 0.145, 0.055, grey(1.1), 0.45, 34)
    hoard(y, q(0.18, 0.1, 0.018), 0.106, 0.106, 0.058, 96, r)
    hoard(y, q(-0.22, 0.2), 0.17, 0.1, 0.055, 90, r)
    hoard(y, q(0.46, 0.25, 0.02), 0.12, 0.07, 0.045, 70, r)
    for (let i = 0; i < 90; i++) coin(y, q(r(-0.6, 0.66), r(-0.04, 0.33), 0.001 + r(0, 0.003)), r, unit([r(-0.08, 0.08), 1, r(-0.08, 0.08)]))
    for (const [x, d, k] of [[0.02, 0.27, 9], [0.045, 0.24, 13], [-0.02, 0.25, 6], [0.33, 0.02, 11], [0.36, 0.05, 7], [-0.42, 0.02, 14], [-0.45, 0.05, 8]]) stack(y, q(x, d), k, r)
    for (let i = 0; i < 70; i++) gem(y, q(r(-0.5, 0.72), r(0.02, 0.33), 0.002), r(0.008, 0.019), r)
    // River pearls, no two of a size, spilt from a purse.
    for (let i = 0; i < 74; i++) {
      const [a, t] = [r(0, TAU), Math.sqrt(r())]
      const R = 0.0055 + 0.0085 * r() ** 2.4
      turned(y.of("mktPearl"), q(0.43 + Math.cos(a) * t * 0.095, 0.17 + Math.sin(a) * t * 0.062, 0.02 + 0.03 * (1 - t ** 1.6)), ball(R, R * r(0.78, 1.05), 5), dye(r.pick(["#f2e8d4", "#e6d6bc", "#d8d2cc", "#efd9c6"]), r(0.75, 1.15)), { sides: 10, phase: r(0, 1) })
    }
    for (const [a, b, sag] of [[[0.3, -0.1], [0.62, 0.3], 0], [[-0.6, 0.12], [-0.2, 0.31], 0], [[0.1, 0.3], [0.5, 0.33], 0]] as [P2, P2, number][]) { const pts = curve([q(a[0], a[1], 0.004), q((a[0] + b[0]) / 2 + 0.06, (a[1] + b[1]) / 2 - 0.07, 0.004), q(b[0], b[1], 0.004)], 44); for (const o of pts) bead(y, o, 0.0062, dye("#e8dcc0"), "mktPearl"); void sag }
    // At the far end a strongbox with its lid up, a covered cup, and a small god with ruby eyes.
    const box: P3 = q(-0.78, -0.17, 0.2)
    for (const [a, b, w] of [[[-0.15, 0, 0.08], [0.15, 0, 0.08], 0.13], [[-0.15, 0, -0.08], [0.15, 0, -0.08], 0.13]] as [P3, P3, number][]) board(y.of("quayOak"), add(add(box, a), UP, 0.065), add(add(box, b), UP, 0.065), w, 0.014, a[2] > 0 ? Z : [0, 0, -1], [1.1, 0.7, 0.45], r, { back: true })
    for (const e of [-1, 1]) board(y.of("quayOak"), add(box, [e * 0.143, 0.065, -0.08]), add(box, [e * 0.143, 0.065, 0.08]), 0.13, 0.014, [e, 0, 0], [1, 0.62, 0.4], r, { back: true })
    y.of("quayOak").sheet(16, 10, (u, v) => { const a = lerp(0.1, Math.PI - 0.1, v); return add(box, [(u - 0.5) * 0.31, 0.15 + 0.1 * Math.cos(a) * 0.9 + 0.07, -0.09 - 0.07 * Math.sin(a)]) }, (u, v) => [u * 0.3, v * 0.3], (u, v) => mul([1.2, 0.76, 0.48], 0.6 + 0.4 * lumps(u * 8, v * 6)))
    for (const x of [-0.11, 0.11]) bar(y.of("mktBrass"), add(box, [x, 0.0, 0.089]), add(box, [x, 0.13, 0.089]), 0.022, 0.006, Z, r)
    hoard(y, add(box, UP, 0.09), 0.125, 0.062, 0.05, 60, r)
    for (let i = 0; i < 14; i++) gem(y, add(box, [r(-0.1, 0.1), 0.135, r(-0.04, 0.04)]), r(0.01, 0.018), r)
    turned(y.of("mktGold"), q(-0.5, -0.2, 0.1), [[0, 0.003], [0.045, 0], [0.047, 0.008], [0.014, 0.022], [0.012, 0.06], [0.018, 0.068], [0.012, 0.076], [0.045, 0.104], [0.052, 0.15], [0.056, 0.156], [0.05, 0.166], [0.024, 0.19], [0.01, 0.198], [0.014, 0.21], [0, 0.224]], (f) => grey(0.8 + 0.5 * f), { sides: 22 })
    const idol = q(-0.36, -0.12)
    turned(y.of("mktGold"), idol, [[0.055, 0], [0.06, 0.012], [0.05, 0.03], [0.058, 0.07], [0.042, 0.115], [0.022, 0.13], [0.036, 0.155], [0.032, 0.185], [0.014, 0.205], [0, 0.215]], (f, a) => grey(0.8 + 0.4 * Math.sin(a * TAU * 3) * f), { sides: 16, lobes: 4, depth: 0.1 })
    for (const e of [-1, 1]) bead(y, add(idol, [e * 0.013, 0.162, 0.03]), 0.006, dye("#d01818", 1.6), "mktGem")
    // One fat candle, so he can see what he is given.
    turned(y.of("mktBrass"), q(-0.26, 0.02), [[0, 0.002], [0.055, 0], [0.06, 0.007], [0.05, 0.011], [0, 0.009]], WHITE, { sides: 20 })
    candle(y, ctx, q(-0.26, 0.02, 0.008), r, { high: 0.13, thick: 0.02, halo: 0.34 })
  })
})
// A skull, its hollows dark and its crown rubbed. The face looks along +z.
function skull(y: Yard, o: P3, r: Rand, k = 1, far = false) {
  const s = y.of("mktBone")
  const yaw = r(-0.5, 0.5)
  const [c, n] = [Math.cos(yaw), Math.sin(yaw)]
  const [stain, own] = [r(0, 40), r(0.75, 1.05)]
  const C: P3 = [0, 0.098, -0.012]
  // How far from the middle of the crown each lump of bone reaches: crown, brow, the two cheeks and the upper jaw.
  const LUMPS: [P3, P3][] = [[C, [0.068, 0.068, 0.088]], [[0, 0.094, 0.042], [0.05, 0.02, 0.03]], [[-0.04, 0.062, 0.038], [0.02, 0.014, 0.026]], [[0.04, 0.062, 0.038], [0.02, 0.014, 0.026]], [[0, 0.034, 0.042], [0.034, 0.042, 0.036]]]
  const reach = (d: P3, [m, w]: [P3, P3]) => { const [p, q] = [C.map((v, i) => (v - m[i]) / w[i]), d.map((v, i) => v / w[i])]; const [A, B, Q] = [q[0] ** 2 + q[1] ** 2 + q[2] ** 2, p[0] * q[0] + p[1] * q[1] + p[2] * q[2], p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - 1]; const D = B * B - A * Q; return D < 0 ? 0 : Math.max(0, (Math.sqrt(D) - B) / A) }
  const bone = (u: number, v: number): { at: P3; hole: number } => {
    // Most of its corners are spent on the face.
    const [a, b] = [-(u - 0.1 * Math.sin(TAU * (u - 0.75))) * TAU, v * Math.PI]
    const d: P3 = [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)]
    const q = LUMPS.reduce((t, l) => t + reach(d, l) ** 16, 0) ** (1 / 16)
    const [x, h, z] = add(C, d, q)
    const front = step(0.1, 0.45, d[2])
    const socket = front * Math.max(...[-1, 1].map((e) => step(0.0195, 0.0125, Math.hypot(x - e * 0.0262, (h - 0.077) * 1.12))))
    const nose = front * step(0.0105, 0.006, Math.hypot(x * (1 + Math.max(0, h - 0.048) * 40), (h - 0.05) * 0.7))
    const teeth = front * step(0.03, 0.024, h)
    return { at: [x, Math.max(0.001, h), z - 0.03 * socket - 0.02 * nose + teeth * 0.0016 * Math.cos((x / 0.0082) * TAU)], hole: Math.max(socket, nose, teeth * 0.75 * step(0.35, 0.95, -Math.cos((x / 0.0082) * TAU))) }
  }
  s.sheet(far ? 20 : k < 0.8 ? 34 : 46, far ? 14 : k < 0.8 ? 24 : 32, (u, v) => { const [x, h, d] = bone(u, v).at; return add(o, [(x * c + d * n) * k, h * k, (-x * n + d * c) * k]) }, (u, v) => [u * 0.4, v * 0.25], (u, v) => { const { at: [x, h, d], hole } = bone(u, v); const low = step(0.09, 0.02, h); return mul(lerp3([1, 0.86, 0.62], [0.62, 0.42, 0.24], clamp01(low * 0.55 + 0.75 * step(0.5, 0.72, lumps(x * 22 + stain, h * 22, d * 22)))), own * (1 - 0.93 * hole) * (0.7 + 0.4 * lumps(x * 60, h * 60, d * 60 + stain))) })
}

// Shelves up the wall behind a counter: glass in every colour, lit from a lamp stood among it.
const mktShelf = defineBuilder(z.object({ as: held, w: size(4).default(2), h: size(4).default(2.2), rows: z.number().int().min(2).max(7).default(5), lamp: z.boolean().default(true), fore: num(0, 0.5).default(0), far: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  const { w, h, rows, fore: F } = p
  // Moved forward it is shallower, so its front stays about where it was.
  const D = F ? 0.19 : 0.3
  poured(seen(ctx), (y) => {
    const oak = y.of("quayOak")
    const warm = (own: number) => (q: P3): P3 => mul(lerp3([0.7, 0.62, 0.52], [1.5, 1.05, 0.6], near(q[1], h * 0.62, 0.5) * near(q[0], 0.1, 0.8)), own * (0.7 + 0.5 * lumps(q[0] * 3, q[1] * 3)))
    const n = Math.round(w / 0.22)
    // Nothing shows through between its boards.
    y.of("mktVoid").quad([-w / 2, 0, F - D / 2 - 0.012], [w / 2, 0, F - D / 2 - 0.012], [w / 2, h, F - D / 2 - 0.012], [-w / 2, h, F - D / 2 - 0.012], [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    for (let i = 0; i < n; i++) board(y.of("cellTop"), [lerp(-w / 2, w / 2, (i + 0.5) / n), 0.02, F - D / 2 + 0.006], [lerp(-w / 2, w / 2, (i + 0.5) / n), h - r(0, 0.05), F - D / 2 + 0.006], w / n - 0.005, 0.024, Z, warm(r(0.42, 0.74)), r, { seg: 0.3, metric: true })
    for (const x of [-w / 2, -w / 6, w / 6, w / 2]) baulk(oak, [x, 0, F - (Math.abs(x) > w / 3 ? 0 : 0.02)], [x, h + 0.06, F - (Math.abs(x) > w / 3 ? 0 : 0.02)], 0.05, D - 0.02, Z, timbered(1, 0.6), r, { fine: 0.3 })
    for (let k = 0; k <= rows; k++) {
      const v = 0.12 + (k / rows) * (h - 0.16)
      baulk(oak, [-w / 2 - 0.02, v, F], [w / 2 + 0.02, v + r(-0.008, 0.008), F], D, 0.036, UP, (q, rub) => mul(warm(1)(q), 1 + rub * 0.4), r, { fine: 0.2 })
      if (k === rows) continue
      const gap = (h - 0.16) / rows - 0.05
      for (let x = -w / 2 + 0.09; x < w / 2 - 0.07; ) {
        const c = r()
        const o: P3 = [x, v + 0.019, F + (F ? r(-0.01, 0.02) : r(-0.03, 0.05))]
        const fit = Math.min(1.5, gap / 0.2)
        if (c < 0.52) { flask(y, o, r, fit * r(0.75, 1.05), undefined, p.far ? 8 : 14); if (r() < 0.6 && !F) flask(y, add(o, [r(-0.03, 0.03), 0, -0.085]), r, fit, undefined, p.far ? 8 : 12); x += r(0.075, 0.11) }
        else if (c < 0.72) { crock(y, add(o, X, 0.03), r, Math.min(1.1, gap / 0.19)); x += r(0.14, 0.18) }
        else if (c < 0.8 && gap > 0.2) { skull(y, add(o, X, 0.04), r, Math.min(1, gap / 0.2), p.far); x += 0.19 }
        else if (c < 0.92) { let lean = 0; for (let i = 0; i < Math.round(r(2, 5)); i++) { const t = r(0.028, 0.05); const H = Math.min(gap - 0.02, r(0.17, 0.25)); squared(y.of("mktHide"), [x + lean, o[1], F - 0.01], [x + lean, o[1] + H, F - 0.01], t, 0.15, Z, r, () => mul(dye(r.pick(["#5a2418", "#2c3a30", "#6a5030", "#2a2c40"]), 1.8), 1), { chamfer: 0.006, seg: 0.3 }); lean += t + 0.003 } x += lean + 0.04 }
        else x += r(0.05, 0.14)
      }
    }
    if (p.lamp) candle(y, ctx, [0.1, 0.12 + (Math.floor(rows * 0.6) / rows) * (h - 0.16) + 0.02, F + (F ? 0.05 : 0.09)], r, { high: 0.07, thick: 0.016, halo: 0.42 })
  })
})

// Steel on a rack against the wall: blades hung in their notches, axes and hammers under them, a shield at the foot.
const mktRack = defineBuilder(z.object({ as: held, w: size(4).default(1.6), h: size(4).default(1.8) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  const { w, h } = p
  poured(seen(ctx), (y) => {
    const oak = y.of("quayOak")
    for (const e of [-1, 1]) baulk(oak, [e * w * 0.5, 0, 0], [e * w * 0.5, h + 0.16, -0.06], 0.1, 0.1, Z, timbered(1.05, 0.7), r, { fine: 0.14, chip: 1.2 })
    for (const [v, d] of [[h, -0.02], [h * 0.56, 0.02], [0.24, 0.05]]) baulk(oak, [-w * 0.56, v, d], [w * 0.56, v, d], 0.1, 0.09, Z, timbered(1.1, 0.8), r, { fine: 0.12 })
    cloth(y, "fairDrape", (u, v) => [lerp(-w / 2 + 0.03, w / 2 - 0.03, u), lerp(h, 0.1, v), -0.11 + 0.02 * Math.sin(u * 17)], (u) => mul(dye("#3e1716"), 0.6 + 0.5 * Math.sin(u * 17 + 0.8) ** 2), [30, 4], w)
    const n = 7
    for (let i = 0; i < n; i++) {
      const x = lerp(-w * 0.43, w * 0.43, i / (n - 1))
      const o: P3 = [x, h - 0.03 + r(-0.02, 0.02), 0.055]
      if (i === 1 || i === 5) axe(y, [x, h - 0.66, 0.06], unit([0, 1, -0.05]), X, 0.72, r)
      else sword(y, o, unit([r(-0.02, 0.02), -1, 0.05]), X, r(0.6, 0.86), r, { wide: i === 3 ? 0.036 : r(0.022, 0.03), curved: i === 4 ? 0.07 : 0, hilt: 0.17 })
      for (const e of [-0.03, 0.03]) tube(y.of("quayIron"), [[x + e, h - 0.045, 0.02], [x + e, h - 0.04, 0.085]], 0.0055, grey(1), { sides: 5 })
    }
    shield(y, [-w * 0.27, 0.02, 0.16], 0.27, unit([0.05, 0.22, 1]), dye("#5a1c18", 1.2), r)
    shield(y, [w * 0.24, 0.02, 0.15], 0.24, unit([-0.08, 0.2, 1]), dye("#2f4a4a", 1.2), r)
    helm(y, [-w * 0.42, h * 0.56 + 0.05, 0.06], r, 0.9)
    helm(y, [w * 0.4, h * 0.56 + 0.05, 0.06], r, 0.95)
    for (const e of [-1, 1]) tassel(y, [e * w * 0.55, h - 0.05, 0.05], 0.24, THREADS[1])
  })
})

// A trestle, and on it either a smith's daggers on hide, or what an elf's house was robbed of.
const mktTable = defineBuilder(z.object({ as: held, length: size(5).default(1.4), width: size(3).default(0.6), h: num(0.4, 1.2).default(0.76), laid: z.enum(["knives", "elven"]) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  const { length: L, width: W, h } = p
  poured(seen(ctx), (y) => {
    const s = y.of("quayPlank")
    for (let i = 0; i < 3; i++) board(s, [-L / 2, h - 0.02, lerp(-W / 2, W / 2, (i + 0.5) / 3)], [L / 2, h - 0.02, lerp(-W / 2, W / 2, (i + 0.5) / 3)], W / 3 - 0.005, 0.04, UP, plank(r(0.9, 1.3)), r, { seg: 0.3, back: true })
    for (const e of [-1, 1]) { for (const d of [-1, 1]) baulk(y.of("quayOak"), [e * (L / 2 - 0.16), 0, d * W * 0.44], [e * (L / 2 - 0.2), h - 0.04, d * W * 0.2], 0.07, 0.07, X, timbered(1), r, { fine: 0.2 }); baulk(y.of("quayOak"), [e * (L / 2 - 0.18), 0.3, -W * 0.36], [e * (L / 2 - 0.18), 0.3, W * 0.36], 0.05, 0.06, X, timbered(0.9), r, { fine: 0.3 }) }
    const q = (x: number, d: number, up = 0): P3 => [x, h + 0.004 + up, d]
    if (p.laid === "knives") {
      cloth(y, "mktHide", (u, v) => { const [x, d] = [lerp(-L * 0.46, L * 0.46, u), lerp(-W * 0.42, W * 0.46, v)]; return q(x + 0.03 * (lumps(v * 4, 3) - 0.5), d + 0.03 * (lumps(u * 5, 7) - 0.5), 0.004 + 0.006 * lumps(u * 7, v * 5)) }, (u, v) => mul([0.62, 0.36, 0.22], 0.6 + 0.6 * lumps(u * 9, v * 6)), [22, 10], 1.2)
      for (let i = 0; i < 9; i++) { const x = lerp(-L * 0.4, L * 0.4, i / 8); sword(y, q(x, W * 0.14 + r(-0.02, 0.02), 0.022), unit([r(-0.1, 0.1), 0, -1]), unit([1, 0, r(-0.1, 0.1)]), r(0.16, 0.27), r, { wide: r(0.014, 0.022), curved: i % 4 === 2 ? 0.12 : 0, hilt: 0.12 }) }
      helm(y, q(-L * 0.38, -W * 0.3), r, 0.95)
      squared(y.of("laneStone"), q(L * 0.2, W * 0.4, 0.02), q(L * 0.36, W * 0.38, 0.02), 0.05, 0.035, UP, r, () => [0.6, 0.62, 0.66], { chamfer: 0.006 })
      flask(y, q(L * 0.42, -W * 0.3), r, 0.9, "#b06a1a")
      return
    }
    const moon = dye("#8fa8b8", 1.1)
    cloth(y, "mktCloth", (u, v) => { const g = v * (W + 0.42); return [lerp(-L / 2 - 0.02, L / 2 + 0.02, u), h + 0.018 + 0.006 * lumps(u * 9, v * 7) - Math.max(0, g - W - 0.03) - (g > W ? 0.06 * Math.sin(u * Math.PI) : 0), Math.min(W / 2 + 0.03, -W / 2 + g) + Math.max(0, g - W) * (0.1 * Math.sin(u * 63 + Math.sin(u * 7) * 3) + 0.1)] }, (u, v) => mul(moon, (0.5 + 0.7 * lumps(u * 7, v * 9, 4)) * (v > 0.62 ? 0.72 + 0.4 * Math.sin(u * 63 + Math.sin(u * 7) * 3 + 0.8) : 1) * (Math.abs(v - 0.97) < 0.012 ? 1.7 : 1)), [170, 30], 1.4)
    // Silver as thin as leaves: goblets like flower heads, a ewer, a mirror, a branch for candles.
    const silver = y.of("mktSilver")
    for (const [x, d, k] of [[-0.62, 0.06, 1], [-0.36, 0.16, 0.94], [-0.18, -0.02, 1.05], [0.02, 0.17, 0.9]]) turned(silver, q(x, d, 0.012), ([[0, 0.003], [0.04, 0], [0.036, 0.006], [0.008, 0.024], [0.006, 0.09], [0.012, 0.104], [0.034, 0.124], [0.045, 0.165], [0.041, 0.205], [0.05, 0.225], [0.047, 0.225], [0.037, 0.2], [0.03, 0.135], [0, 0.125]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), (f, a) => grey((0.75 + 0.4 * f) * (0.85 + 0.2 * Math.sin(a * TAU * 6))), { sides: 24, lobes: 6, depth: 0.09 })
    const e0 = q(0.3, -0.08, 0.012)
    turned(silver, e0, [[0, 0.003], [0.05, 0], [0.054, 0.01], [0.03, 0.03], [0.062, 0.09], [0.07, 0.14], [0.05, 0.2], [0.024, 0.25], [0.022, 0.29], [0.036, 0.315], [0.03, 0.31]], (f, a) => grey(0.8 + 0.3 * Math.sin(a * TAU * 8 + f * 5)), { sides: 26, lobes: 8, depth: 0.05 })
    tube(silver, curve([add(e0, [0.03, 0.3, 0]), add(e0, [0.12, 0.29, 0]), add(e0, [0.13, 0.18, 0]), add(e0, [0.068, 0.12, 0])], 18), (f) => 0.0065 - 0.002 * f, WHITE, { sides: 7 })
    const m = q(0.62, -0.12, 0.2)
    boss(silver, m, unit([-0.2, 0.25, 1]), [[0.135, -0.008], [0.14, 0.006], [0.115, 0.014], [0.112, 0.008], [0, 0.008]], (f, a) => grey(f > 0.7 ? 1.4 : 0.8 + 0.4 * Math.sin(a * TAU * 11)), 32)
    baulk(y.of("quayOak"), q(0.62, -0.22, 0.01), q(0.62, -0.16, 0.2), 0.05, 0.02, Z, timbered(1), r, { fine: 0.1 })
    // Two dancers cut from pale wood, and a harp no longer than an arm.
    for (const [x, d, k, lean] of [[0.44, 0.12, 1, 0.12], [0.56, 0.1, 0.82, -0.16]]) { const o = q(x, d, 0.01); tube(y.of("mktBone"), curve([o, add(o, [lean * 0.12, 0.09 * k, 0]), add(o, [lean * 0.5, 0.19 * k, 0.01]), add(o, [lean * 0.3, 0.27 * k, 0])], 16), (f) => (0.03 * (1 - f) ** 1.5 + 0.011 + 0.008 * near(f, 0.72, 0.1)) * k, [1.1, 0.95, 0.72], { sides: 12 }); bead(y, add(o, [lean * 0.28, 0.27 * k, 0]), 0.016 * k, [1.1, 0.95, 0.72], "mktBone"); for (const e of [-1, 1]) tube(y.of("mktBone"), curve([add(o, [lean * 0.48, 0.225 * k, 0]), add(o, [lean * 0.4 + e * 0.05 * k, 0.27 * k, 0.01]), add(o, [lean * 0.3 + e * 0.035 * k, 0.345 * k, 0])], 8), 0.0055 * k, [1.1, 0.95, 0.72], { sides: 6 }) }
    const g = q(-0.74, -0.14, 0.012)
    const arm = curve([add(g, [0, 0, 0]), add(g, [-0.03, 0.2, 0]), add(g, [0.02, 0.36, 0]), add(g, [0.14, 0.4, 0])], 18)
    const neck = curve([add(g, [0, 0, 0]), add(g, [0.12, 0.05, 0]), add(g, [0.18, 0.2, 0]), add(g, [0.14, 0.4, 0])], 18)
    tube(y.of("mktBone"), arm, 0.011, [1, 0.8, 0.55], { sides: 8 })
    tube(y.of("mktBone"), neck, [0.013, 0.02], [1, 0.8, 0.55], { sides: 8 })
    for (let i = 3; i < 16; i++) tube(silver, [arm[i], neck[i]], 0.0011, grey(1.3), { sides: 3, caps: false })
    candle(y, ctx, q(0.12, -0.2, 0.012), r, { high: 0.16, thick: 0.013, halo: 0.36 })
    for (let i = 0; i < 6; i++) gem(y, q(r(-0.1, 0.24), r(0.1, 0.27), 0.012), 0.01, r)
  })
})

// ── The house at the end ─────────────────────────────────────────────────────
const mktHouse = defineBuilder(z.object({ w: size(12).default(7), h: size(20).default(11), door: num(1, 4).default(2.6), high: num(2, 5).default(3.6) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const f: Face = { o: [0, 0, 0.25], right: X, out: Z }
  const a: Arch = { u: 0, w: p.door, foot: 0, spring: p.high - p.door / 2 }
  const wine = dye("#7a1a22", 1.1)
  poured(ctx, (y) => {
    const s = y.of("laneStone")
    const lights: Arch[] = [-2.3, 2.3].map((u) => ({ u, w: 0.86, foot: 6, spring: 7.3 }))
    courses(y, "laneStone", f, -p.w / 2, p.w / 2, 0, p.h, r, { gaps: [gapOf({ ...a, w: p.door + 0.5 }), ...lights.map((l) => gapOf(l))], stops: [6], high: [0.34, 0.5], long: [0.6, 1.2], tone: (c) => (q) => mul(c, lerp(0.4, 1.05, lumps(q[0] * 1.4, q[1] * 1.1, 6)) * lerp(0.5, 1, step(0, 1.4, q[1]))) })
    archway(s, f, a, r, { deep: 0.7, ring: 0.34, stones: 11, proud: 0.09, tone: 1 })
    for (const l of lights) {
      archway(s, f, l, r, { deep: 0.24, ring: 0.18, stones: 7, proud: 0.05, tone: 0.95 })
      const g = y.of(l.u < 0 ? "fairGlass" : "mktVoid")
      const pane = (u: number, v: number): P3 => on(f, l.u + u * 0.43, v, -0.2)
      g.quad(pane(-1, 6), pane(1, 6), pane(1, 7.3), pane(-1, 7.3), [0, 0], [0.8, 0], [0.8, 1.3], [0, 1.3], WHITE)
      for (let i = 0; i < 10; i++) { const [t0, t1] = [(i / 10) * Math.PI, ((i + 1) / 10) * Math.PI]; g.tri(pane(0, 7.3), pane(Math.cos(t0), 7.3 + Math.sin(t0) * 0.43), pane(Math.cos(t1), 7.3 + Math.sin(t1) * 0.43), [0.4, 1.3], [0.4 + 0.4 * Math.cos(t0), 1.3 + 0.4 * Math.sin(t0)], [0.4 + 0.4 * Math.cos(t1), 1.3 + 0.4 * Math.sin(t1)], WHITE) }
      for (const u of [-0.33, 0.33]) bar(y.of("quayIron"), pane(u, 6), pane(u, 7.64), 0.03, 0.03, Z, r)
      for (const v of [6.45, 6.9, 7.3]) bar(y.of("quayIron"), pane(-1, v), pane(1, v), 0.03, 0.03, Z, r)
    }
    // Two square columns carry a heavy lintel, cut with a key pattern and picked out in gold.
    for (const e of [-1, 1]) {
      const c: P3 = [e * 1.75, 0, 0.5]
      for (const [v0, v1, t] of [[0, 0.3, 0.56], [0.3, 0.42, 0.48], [0.42, 3.86, 0.38], [3.86, 3.98, 0.46], [3.98, 4.2, 0.56]]) squared(s, add(c, UP, v0), add(c, UP, v1), t, t, Z, r, (q) => mul(OLD, 0.7 + 0.7 * lumps(q[0] * 4, q[1] * 2.5, q[2] * 4)), { chamfer: 0.03, seg: 0.35 })
      for (const v of [0.36, 3.92]) for (const [n, x] of [[Z, X], [mul(X, e), Z]] as [P3, P3][]) squared(y.of("mktGold"), add(add(add(c, UP, v), n, v < 1 ? 0.245 : 0.235), x, -0.22), add(add(add(c, UP, v), n, v < 1 ? 0.245 : 0.235), x, 0.22), 0.05, 0.02, n, r, () => grey(0.8), { chamfer: 0.006 })
    }
    squared(s, [-2.3, 4.4, 0.42], [2.3, 4.4, 0.42], 0.4, 0.66, Z, r, (q) => mul(OLD, 0.7 + 0.7 * lumps(q[0] * 3, q[1] * 3)), { chamfer: 0.03, seg: 0.4 })
    const face: Face = { o: [0, 0, 0.72], right: X, out: Z }
    moulding(s, face, -2.36, 2.36, 4.58, 0.16, 0.16, mul(OLD, 1.2))
    for (let i = 0; i < 17; i++) { const u = -2.08 + i * 0.26; const g = y.of("mktGold"); for (const [u0, v0, u1, v1] of [[0, 0, 0.18, 0], [0.18, 0, 0.18, 0.16], [0.18, 0.16, 0.06, 0.16], [0.06, 0.16, 0.06, 0.08]]) squared(g, on(face, u + u0 - 0.09, 4.32 + v0, 0.012), on(face, u + u1 - 0.09, 4.32 + v1, 0.012), 0.024, 0.02, Z, r, () => grey(0.7), { chamfer: 0.004 }) }
    // Its curtain, wine dark and lit from inside.
    const velvet = y.of("mktVelvet")
    const lit = (q: P3) => lerp(1.25, 0.5, step(0, 1.2, Math.abs(q[0]))) * lerp(0.6, 1.1, lumps(q[0] * 6, q[1] * 1.5, 3))
    stained(velvet, () => curtain(y, [0, p.high - 0.08, -0.05], X, p.door + 0.04, p.high - 0.1, { gather: 0.5, tie: 0.42, folds: 18, deep: 0.09, tone: wine, of: "mktVelvet", hem: false, bound: false, cells: 6, r }), lit)
    for (const e of [-1, 1]) { const c = (q: number, v: number, d: number): P3 => [e * (p.door / 2 - q), v, d]; tube(y.of("mktThread"), curve([c(0, 1.52, 0.1), c(0.3, 1.44, 0.14), c(0.62, 1.46, 0.06), c(0.7, 1.48, -0.06)], 16), 0.018, THREADS[0], { sides: 6 }); tassel(y, c(0.36, 1.45, 0.14), 0.4, THREADS[0]) }
    const hall = y.of("mktHall")
    hall.quad([-1.4, 0, -1.1], [1.4, 0, -1.1], [1.4, 3.7, -1.1], [-1.4, 3.7, -1.1], [0.02, 0.25], [0.58, 0.25], [0.58, 1], [0.02, 1], WHITE)
    for (const e of [-1, 1]) y.of("mktVoid").quad(...((e > 0 ? [[1.4, 0, 0], [1.4, 0, -1.1], [1.4, 3.7, -1.1], [1.4, 3.7, 0]] : [[-1.4, 0, -1.1], [-1.4, 0, 0], [-1.4, 3.7, 0], [-1.4, 3.7, -1.1]]) as [P3, P3, P3, P3]), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    moulding(s, f, -p.w / 2, p.w / 2, 5.55, 0.2, 0.2, mul(OLD, 1.1))
    moulding(s, f, -p.w / 2, p.w / 2, 9.2, 0.26, 0.3, mul(OLD, 1.1))
    // Three broad steps' worth of worn sill, only a hand high.
    squared(s, [-1.6, 0.03, 0.62], [1.6, 0.03, 0.62], 0.7, 0.07, UP, r, (q) => mul(OLD, 0.8 + 0.5 * lumps(q[0] * 5, 1, q[2] * 5)), { chamfer: 0.02 })
  })
})

// An iron basket on three legs with a fire of offcuts in it.
const mktBrazier = defineBuilder(z.object({ as: held, k: num(0.4, 2).default(1) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand
  const k = p.k
  poured(seen(ctx), (y) => {
    const iron = y.of("quayIron")
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; const at = (q: number, v: number): P3 => [Math.cos(a) * q * k, v * k, Math.sin(a) * q * k]; tube(iron, curve([at(0.3, 0), at(0.17, 0.3), at(0.2, 0.62), at(0.31, 0.94)], 14), 0.014 * k, grey(0.8), { sides: 7 }); turned(iron, at(0.3, 0), [[0.03, 0], [0.032, 0.012], [0.014, 0.03]], grey(0.9), { sides: 9 }) }
    turned(iron, [0, 0.3 * k, 0], [[0.168 * k, 0], [0.18 * k, 0.006], [0.18 * k, 0.026], [0.168 * k, 0.03]], grey(0.9), { sides: 26 })
    for (const [v, R] of [[0.66, 0.2], [0.78, 0.265], [0.92, 0.31]]) turned(iron, [0, v * k, 0], [[(R - 0.012) * k, 0], [R * k, 0.004], [R * k, 0.034 * k], [(R - 0.012) * k, 0.038 * k]], (_, a) => grey(0.6 + 0.6 * lumps(a * 12, v * 9)), { sides: 28 })
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; const at = (q: number, v: number): P3 => [Math.cos(a) * q * k, v * k, Math.sin(a) * q * k]; bar(iron, at(0.13, 0.62), at(0.306, 0.95), 0.02 * k, 0.008 * k, [Math.cos(a), 0, Math.sin(a)], r) }
    turned(iron, [0, 0.62 * k, 0], [[0, 0], [0.14 * k, 0], [0.2 * k, 0.05 * k], [0.13 * k, 0.02 * k], [0, 0.02 * k]], grey(0.5), { sides: 20 })
    // Coals, grey over and red under, and split wood laid across them.
    for (let i = 0; i < 46; i++) { const [a, q] = [r(0, TAU), Math.sqrt(r()) * 0.24]; turned(y.of(r() < 0.55 ? "mktEmber" : "mktChar"), [Math.cos(a) * q * k, (0.76 + 0.06 * (1 - q * 4) + r(0, 0.04)) * k, Math.sin(a) * q * k], ball(r(0.024, 0.045) * k, r(0.018, 0.03) * k, 4), grey(r(0.6, 1.2)), { sides: 6, phase: r(0, 1) }) }
    for (let i = 0; i < 4; i++) { const a = r(0, TAU); baulk(y.of("mktChar"), [Math.cos(a) * 0.24 * k, 0.86 * k, Math.sin(a) * 0.24 * k], [-Math.cos(a + 0.4) * 0.2 * k, (0.88 + i * 0.03) * k, -Math.sin(a + 0.4) * 0.2 * k], 0.05 * k, 0.045 * k, UP, () => grey(r(0.6, 1)), r, { fine: 0.1 }) }
    for (let i = 0; i < 11; i++) { const [a, q] = [r(0, TAU), Math.sqrt(r()) * 0.17]; flame(ctx, [Math.cos(a) * q * k, 0.82 * k, Math.sin(a) * q * k], r(0.16, 0.36) * (1 - q * 2) * k, i ? 0 : 1.7) }
    // A line of iron bells and a chained rake.
    chain(iron, [0.31 * k, 0.9 * k, 0], [0.33 * k, 0.4 * k, 0.05], r, { long: 0.03, wide: 0.012, thick: 0.004 })
  })
})

export const MARKET = { mktFront, mktLamps, mktGlobe, mktCanvas, mktStall, mktHoard, mktShelf, mktRack, mktTable, mktHouse, mktBrazier }
