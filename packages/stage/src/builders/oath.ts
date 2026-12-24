import * as THREE from "three"
import { z } from "zod"
import { add, grey, lerp, mul, type P2, type P3, unit, UP } from "./fair"
import { type BuildCtx, defineBuilder, num, size, vec2 } from "./types"
import { blade, frond, held, hold, offTrail, seen, spray } from "./wild"
import { noise3 } from "./wilds"
import { cross, step as ss, Yard } from "./wyrmhall-kit"

// The Old Standing Stones as Opus 5.6 raises them: five hewn menhirs, each with its own outline, and river boulders, all
// cut from one granite with moss grown over it as a skin of its own, in a glade of deep turf, heather and sunken flags.
// Dressed by asset-library/alternatives/oath-stones.ts. What a part stands in for (`as`) keeps the set's own footprint.

type Soup = ReturnType<Yard["of"]>
type Noise = ReturnType<typeof noise3>
const TAU = Math.PI * 2
const lerpTo = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// ── Rock ─────────────────────────────────────────────────────────────────────
// A closed skin of points, `sides` round and `rows` up, with its slopes, near and broad.
type Skin = { sides: number; rows: number; p: P3[]; n: P3[]; broad: P3[] }
function slopes(sides: number, rows: number, p: P3[], reach: number, turns: boolean): P3[] {
  const w = sides + 1
  const col = (i: number) => (turns ? ((i % sides) + sides) % sides : clamp(i, 0, sides))
  return p.map((q, k) => {
    const [i, j] = [k % w, Math.floor(k / w)]
    const n = unit(cross(add(p[clamp(j + reach, 0, rows) * w + i], p[clamp(j - reach, 0, rows) * w + i], -1), add(p[j * w + col(i + reach)], p[j * w + col(i - reach)], -1)))
    return Number.isFinite(n[0]) && dot(n, n) > 0.5 ? n : UP
  })
}
function skin(sides: number, rows: number, at: (a: number, t: number) => P3, span: [number, number, number, number] = [0, TAU, 0, 1]): Skin {
  const p: P3[] = []
  const [a0, a1, t0, t1] = span
  const turns = a1 - a0 > 6.28
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= sides; i++) p.push(at(turns && i === sides ? a0 : lerp(a0, a1, i / sides), lerp(t0, t1, j / rows)))
  return { sides, rows, p, n: slopes(sides, rows, p, 1, turns), broad: slopes(sides, rows, p, Math.max(2, Math.round(rows / 28)), turns) }
}
// Lays a skin into a sheet. The picture is laid flat from whichever way the rock broadly faces, so it never stretches.
function lay(s: Soup, k: Skin, tile: number, turn: P2, tone: (p: P3, n: P3, i: number) => P3, keep: (i: number, j: number) => boolean = () => true, top = 0.8) {
  const w = k.sides + 1
  for (let j = 0; j < k.rows; j++) for (let i = 0; i < k.sides; i++) {
    if (!keep(i, j)) continue
    const c = [j * w + i, (j + 1) * w + i, (j + 1) * w + i + 1, j * w + i + 1]
    const b = k.broad[c[0]]
    const [x, y, zed] = [Math.abs(b[0]), Math.abs(b[1]) * top, Math.abs(b[2])]
    const uv = (p: P3): P2 => (y > x && y > zed ? [p[0] / tile + turn[0], p[2] / tile + turn[1]] : x > zed ? [p[2] / tile + turn[1], p[1] / tile + turn[0]] : [p[0] / tile + turn[0] + 0.37, p[1] / tile + turn[1]])
    for (const q of [0, 1, 2, 0, 2, 3]) s.vertex(k.p[c[q]], k.n[c[q]], uv(k.p[c[q]]), tone(k.p[c[q]], k.n[c[q]], c[q]))
  }
}
const ridge = (v: number) => 1 - Math.abs(v * 2 - 1)

// The faces a stone broke along, worn: whatever stands past a plane is taken most of the way back to it.
type Face = { n: P3; d: number; bite: number }
const hew = (p: P3, faces: Face[], k = 1): P3 => {
  let q = p
  for (const f of faces) { const over = dot(q, f.n) - f.d; if (over > 0) q = add(q, f.n, -over * f.bite * k) }
  return q
}
// Granite's own relief at three sizes: swells, flakes with a sharp lip, and hairline cracks that run in.
function weather(n: Noise, p: P3, k: number): number {
  const swell = (n(p[0] * 0.62 + 9, p[1] * 0.5, p[2] * 0.62 + 4) - 0.5) * 0.3 * k
  const flakes = (n(p[0] * 1.9, p[1] * 1.35 + 7, p[2] * 1.9) - 0.5) * 0.13 * k
  const lip = n(p[0] * 1.1 + 31, p[1] * 0.85, p[2] * 1.1)
  const step = (ss(0.47, 0.53, lip) - 0.5) * 0.055 * k
  const crack = ridge(n(p[0] * 1.35 + 3, p[1] * 0.75 + 17, p[2] * 1.35)) ** 22 * 0.035 * k
  const grain = (n(p[0] * 6.2, p[1] * 6.2, p[2] * 6.2) - 0.5) * 0.05 * Math.min(1, k + 0.3) + (n(p[0] * 13, p[1] * 13 + 3, p[2] * 13) - 0.5) * 0.022
  return swell + flakes + step - crack + grain
}

// How the moss lies: thick on what faces up, on the damp side, and in the hollows.
type Mossy = { way: P3; much: number; shoulder?: number }
function mossOf(n: Noise, m: Mossy, p: P3, q: P3, tall: number) {
  const lump = n(p[0] * 1.5 + 50, p[1] * 1.15, p[2] * 1.5) * 0.32 + n(p[0] * 4.1, p[1] * 3 + 20, p[2] * 4.1) * 0.3 + n(p[0] * 12, p[1] * 9 + 30, p[2] * 12) * 0.38
  const up = ss(0.12, 0.72, q[1]) * (tall > 1.8 ? 1 - ss(0.86, 0.99, p[1] / tall) * 0.8 : 1)
  const side = ss(0.1, 0.85, dot(q, m.way))
  const foot = 1 - ss(0.1, 0.24 * tall, p[1])
  const shoulder = m.shoulder ? Math.exp(-(((p[1] / tall - m.shoulder) / 0.1) ** 2)) * ss(-0.2, 0.5, dot(q, m.way)) : 0
  return ss(0.47, 0.64, lump * 0.72 + (up * 0.26 + side * 0.13 + foot * 0.08 + shoulder * 0.24) * m.much)
}
// Rock, moss and the moss's short pile.
function clad(ctx: BuildCtx, k: Skin, n: Noise, m: Mossy, tall: number, { tile = 1.9, pile = 5200, wet = 0, thick = 0.032, nap = 1, hole = () => false, cut = () => 0, dry = false }: { tile?: number; pile?: number; wet?: number; thick?: number; nap?: number; hole?: (i: number, j: number) => boolean; cut?: (p: P3) => number; dry?: boolean } = {}) {
  const r = ctx.rand.fork("clad")
  const y = new Yard({ ...ctx, rand: r })
  const soft = new Yard({ ...seen(ctx), rand: r })
  const turn: P2 = [r(), r()]
  const damp = 0.1 + tall * 0.035
  const deep = k.p.map((p, i) => mossOf(n, m, p, k.broad[i], tall) * (1 - cut(p)))
  const tone = (p: P3, q: P3, i: number): P3 => {
    // Rain has drawn dark streaks down from the crown, and the foot is dark with damp.
    const streak = ss(0.52, 0.76, n(p[0] * 2.6 + 4, p[1] * 0.3, p[2] * 2.6 + 8)) * 0.3 * (1 - ss(0.4, 0.9, q[1]))
    const broad = 0.82 + 0.4 * n(p[0] * 0.8, p[1] * 0.7 + 40, p[2] * 0.8)
    const low = lerp(0.42, 1, ss(-0.02, damp * 2.2, p[1])) * (wet ? lerp(0.45, 1, ss(-0.1, wet, p[1])) : 1)
    const g = broad * (1 - streak) * low * (1 - 0.64 * cut(p))
    const green = (1 - ss(0, damp * 5, p[1])) * 0.16 + cut(p) * 0.1
    // Where the moss thins out it still stains the stone.
    const film = ss(0.005, 0.42, deep[i] + 0.12 * ss(0.5, 0.75, n(p[0] * 7 + 9, p[1] * 7, p[2] * 7)) * ss(0.001, 0.2, deep[i])) * 0.9
    return [g * (1 - green) * lerp(1, 0.44, film), g * lerp(1, 0.5, film), g * (1 - green * 1.5) * lerp(1, 0.2, film)]
  }
  lay(y.of(dry ? "oathGraniteDry" : "oathGranite"), k, tile, turn, tone, (i, j) => !hole(i, j), tall > 1.8 ? 0.45 : 0.8)
  // The moss is a second skin that rises out of the rock where it is thick, so its edge is as ragged as real moss.
  const bump = (p: P3) => 0.45 + 0.7 * n(p[0] * 9 + 2, p[1] * 9, p[2] * 9) + 0.5 * n(p[0] * 21 + 2, p[1] * 21, p[2] * 21)
  const over = k.p.map((p, i) => add(p, k.n[i], (deep[i] - 0.36) * thick * 1.9 * bump(p)))
  const fur: Skin = { ...k, p: over, n: slopes(k.sides, k.rows, over, 1, true) }
  const w = k.sides + 1
  const shows = (i: number, j: number) => Math.max(deep[j * w + i], deep[j * w + i + 1], deep[(j + 1) * w + i], deep[(j + 1) * w + i + 1]) > 0.34
  lay(y.of("oathMoss"), fur, 0.62, turn, (p, q) => {
    const g = (0.35 + 0.65 * n(p[0] * 3, p[1] * 3 + 60, p[2] * 3) + 0.45 * n(p[0] * 17, p[1] * 17 + 60, p[2] * 17)) * lerp(0.6, 1.1, ss(-0.3, 0.8, q[1])) * lerp(0.55, 1, ss(0, damp * 2, p[1]))
    return [g * 1.02, g, g * 0.72]
  }, shows)
  const thickAt: number[] = []
  for (let i = 0; i < deep.length; i++) if (deep[i] > 0.44 && i % w < k.sides && over[i][1] > 0.03) thickAt.push(i)
  if (thickAt.length) for (let i = 0; i < pile; i++) {
    const q = thickAt[Math.floor(r() * thickAt.length)]
    const [n0, side] = [fur.n[q], unit(cross(fur.n[q], [r(-1, 1), r(-1, 1), r(-1, 1)]))]
    if (!Number.isFinite(side[0])) continue
    const j = Math.min(k.rows - 1, Math.floor(q / w))
    const o = add(add(over[q], add(over[j * w + (q % w) + 1], over[q], -1), r()), add(over[(j + 1) * w + (q % w)], over[q], -1), r())
    const [L, b] = [r(0.01, 0.032) * nap, r(0.0026, 0.0055)]
    const tip = add(add(add(o, n0, L * 0.75), side, r(-0.5, 0.5) * L), UP, r(-0.5, 0.25) * L)
    const t = r()
    const g = soft.of("oathPile")
    for (const [v, h] of [[add(o, side, -b), 0.15], [add(o, side, b), 0.15], [tip, 1]] as [P3, number][]) g.vertex(v, n0, [t, h], grey(1))
  }
  y.pour()
  soft.pour()
}

// Each menhir's outline, foot to crown: [left, right, height, half its depth], as shares of half the width, of the
// height and of half the depth. The set gives each its size, and these give it its own back and shoulders.
type Cut = [number, number, number, number][]
const MENHIRS: Record<string, Cut> = {
  // The oath stone: broad, upright, rounding to one side at the top.
  oath: [[-0.9, 0.94, -0.09, 0.95], [-0.97, 1, 0.02, 1], [-1.02, 1, 0.2, 1.02], [-0.94, 0.94, 0.42, 0.97], [-0.8, 0.83, 0.62, 0.89], [-0.63, 0.7, 0.79, 0.76], [-0.48, 0.57, 0.89, 0.6], [-0.33, 0.43, 0.953, 0.42], [-0.14, 0.25, 0.988, 0.22], [0.05, 0.05, 1, 0]],
  // The widow: a plumb back, one long mossed shoulder, a point.
  widow: [[-0.86, 0.96, -0.12, 0.95], [-0.92, 1.04, 0.05, 1], [-0.84, 1.02, 0.24, 1.02], [-0.76, 0.86, 0.44, 0.92], [-0.68, 0.58, 0.64, 0.72], [-0.58, 0.24, 0.82, 0.46], [-0.47, -0.04, 0.94, 0.22], [-0.36, -0.2, 0.99, 0.08], [-0.28, -0.28, 1, 0]],
  // The needle: slim and round-topped, bent a little like a listener.
  needle: [[-0.78, 0.96, -0.15, 0.95], [-0.84, 0.98, 0.06, 1], [-0.74, 0.86, 0.3, 0.98], [-0.68, 0.7, 0.55, 0.86], [-0.6, 0.5, 0.76, 0.7], [-0.48, 0.28, 0.9, 0.48], [-0.32, 0.06, 0.975, 0.24], [-0.14, -0.14, 1, 0]],
  // The river stone: a wide foot worn by floods, drawn up to a blunt tooth.
  tooth: [[-0.9, 1.02, -0.17, 0.98], [-0.98, 1.06, 0.04, 1.06], [-0.86, 0.84, 0.28, 1], [-0.66, 0.62, 0.55, 0.84], [-0.48, 0.38, 0.78, 0.6], [-0.27, 0.2, 0.92, 0.32], [-0.09, 0.07, 0.985, 0.12], [0, 0, 1, 0]],
  // The broken one: its crown went long ago, along a slope.
  broken: [[-0.94, 0.9, -0.15, 0.95], [-1, 0.97, 0.05, 1.02], [-0.96, 0.9, 0.3, 1], [-0.88, 0.82, 0.58, 0.92], [-0.78, 0.68, 0.78, 0.78], [-0.6, 0.38, 0.92, 0.52], [-0.4, 0, 0.985, 0.24], [-0.24, -0.24, 1, 0]],
}
// A smooth line through a stone's cuts, `t` from foot to crown.
function along(c: Cut, t: number): [number, number, number, number] {
  const f = clamp(t) * (c.length - 1)
  const i = Math.min(c.length - 2, Math.floor(f))
  const u = f - i
  const at = (k: number, v: number) => c[clamp(k, 0, c.length - 1)][v]
  return [0, 1, 2, 3].map((v) => {
    const [a, b, d, e] = [at(i - 1, v), at(i, v), at(i + 1, v), at(i + 2, v)]
    return 0.5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - e) * u * u + (3 * b - a - 3 * d + e) * u * u * u)
  }) as [number, number, number, number]
}

// The Valkaran star-cut: an eight-pointed star in a ring, pecked into the oath stone and rained on ever since. 0 to 1.
function starCut(x: number, y: number, n: Noise) {
  const R = Math.hypot(x, y)
  if (R > 0.66) return 0
  const wide = 0.016
  const line = (d: number, w = wide) => 1 - ss(w * 0.45, w * 1.25, d)
  const a = Math.atan2(x, y)
  const sector = TAU / 8
  const k = Math.round(a / sector)
  const f = Math.abs(a - k * sector)
  const long = Math.abs(k) % 2 ? 0.36 : 0.5
  const [px, py] = [Math.sin(f) * R, Math.cos(f) * R]
  // From each point back to the notch between two, and a cut along its middle.
  const [ax, ay, bx, by] = [0, long, Math.sin(sector / 2) * 0.19, Math.cos(sector / 2) * 0.19]
  const t = clamp(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))
  const edge = Math.hypot(px - ax - (bx - ax) * t, py - ay - (by - ay) * t)
  const cut = Math.max(line(edge), py < long * 0.92 ? line(px, 0.01) * 0.7 : 0, line(Math.abs(R - 0.6), 0.018), line(Math.abs(R - 0.07), 0.014))
  return cut * ss(0.24, 0.5, n(x * 2.2 + 70, y * 2.2, 5) * 0.6 + n(x * 7, y * 7 + 70, 2) * 0.4)
}

export const oathStone = defineBuilder(
  z
    .object({
      as: held,
      cut: z.enum(["oath", "widow", "needle", "tooth", "broken"]), height: size(12), width: size(6), depth: size(4),
      // Which way it leans and how far, degrees, and the side its moss keeps to, degrees round from its right.
      lean: num(-12, 12).default(0), damp: num(-360, 360).default(0), moss: num(0, 2).default(1),
      shoulder: num(0, 1).optional(),
      // Height of the star-cut on its face.
      star: size(8).optional(),
      // It stands back from the river, which is spared from mirroring it.
      dry: z.boolean().default(false),
    })
    .strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    const r = ctx.rand.fork("oath-" + p.cut)
    const n = noise3(r.fork("rock"))
    const [W, D, H] = [p.width / 2, p.depth / 2, p.height]
    const k = clamp(p.width / 2, 0.55, 1.15)
    const shape = MENHIRS[p.cut]
    const faces: Face[] = Array.from({ length: 13 }, (_, i) => {
      const [a, up] = [(i / 13) * TAU + r(-0.3, 0.3), r(-0.12, 0.34)]
      const q: P3 = unit([Math.cos(a), up, Math.sin(a)])
      return { n: q, d: Math.hypot(q[0] * W, q[2] * D) * r(0.76, 0.98) + q[1] * H * r(0.42, 0.62), bite: r(0.72, 0.94) }
    })
    const tilt = Math.tan((p.lean * Math.PI) / 180)
    const at = (a: number, t: number): P3 => {
      const [l, right, h, d] = along(shape, t)
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const sq = (Math.abs(c) ** 2.9 + Math.abs(s) ** 2.9) ** (-1 / 2.9)
      const half = ((right - l) / 2) * W
      const y = h * H
      const mid = ((right + l) / 2) * W
      let q: P3 = [mid + c * sq * half, y, s * sq * Math.max(0, d) * D]
      const out = unit([c / Math.max(0.05, half), 0, s / Math.max(0.05, d * D)])
      const thin = clamp(Math.min(half, d * D) / 0.3, 0.12, 1)
      // The face was dressed smooth where the star is cut.
      const dressed = p.star && q[2] > 0 ? 1 - 0.7 * (1 - ss(0.6, 0.95, Math.hypot(q[0] - 0.04, y - p.star))) : 1
      q = add(q, out, weather(n, [q[0] + 11, y, q[2] + 5], k) * thin * dressed)
      q = hew(q, faces, 1 - ss(0.72, 0.95, h))
      if (p.star && q[2] > 0) q = add(q, [0, 0, 1], -0.028 * starCut(q[0] - 0.04, y - p.star, n))
      return [q[0] + y * tilt, y, q[2]]
    }
    const round = Math.round(clamp((p.width + p.depth) * 2 * 15, 60, 116))
    const rows = Math.round(clamp(H * 18, 56, 116))
    const body = skin(round, rows, at)
    // The carved part of the face is laid again as fine as the chisel that cut it.
    const [i0, i1] = [Math.round(round * 0.16), Math.round(round * 0.34)]
    let [j0, j1] = [0, 0]
    if (p.star) { const w = round + 1; const mid = Math.round(round / 4); while (body.p[j0 * w + mid][1] < p.star - 0.72) j0++; j1 = j0; while (body.p[j1 * w + mid][1] < p.star + 0.72) j1++ }
    const moss: Mossy = { way: [Math.cos((p.damp * Math.PI) / 180), 0.1, Math.sin((p.damp * Math.PI) / 180)], much: p.moss, shoulder: p.shoulder }
    const cut = (q: P3) => (p.star && q[2] > 0 ? starCut(q[0] - q[1] * tilt - 0.04, q[1] - p.star, n) : 0)
    clad(ctx, body, n, moss, H, { dry: p.dry, pile: Math.round(900 * p.width * H), hole: (i, j) => !!p.star && i >= i0 && i < i1 && j >= j0 && j < j1, cut: p.star ? cut : undefined })
    if (p.star) {
      const face = skin((i1 - i0) * 5, (j1 - j0) * 5, at, [(i0 / round) * TAU, (i1 / round) * TAU, j0 / rows, j1 / rows])
      // It takes the stone's own broad slopes and the same turn of the picture, or its edges would show as a seam.
      const b = (i: number, j: number) => body.broad[j * (round + 1) + i]
      face.broad = face.p.map((_, k) => {
        const [u, v] = [i0 + (k % (face.sides + 1)) / 5, j0 + Math.floor(k / (face.sides + 1)) / 5]
        const [i, j] = [Math.min(i1 - 1, Math.floor(u)), Math.min(j1 - 1, Math.floor(v))]
        return unit(lerpTo(lerpTo(b(i, j), b(i + 1, j), u - i), lerpTo(b(i, j + 1), b(i + 1, j + 1), u - i), v - j))
      })
      clad(ctx, face, n, moss, H, { dry: p.dry, pile: 0, cut })
    }
  }
)

// A boulder the river left, or the stone that fell: rounded, cracked, sunk in the turf and mossed along its back.
export const oathRock = defineBuilder(
  z.object({ as: held, size: size(10), flat: num(0.15, 1.5).default(0.6), long: num(0.6, 2).default(1.12), moss: num(0, 2).default(0.8), damp: num(-360, 360).default(70), wet: num(0, 2).default(0) }).strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    const r = ctx.rand.fork("oath-rock")
    const n = noise3(r.fork("rock"))
    const s = p.size
    const [X, Y, Z] = [s * p.long, s * (p.flat * 1.02 + 0.06), s * r(0.66, 0.82)]
    const faces: Face[] = Array.from({ length: 9 }, (_, i) => {
      const [a, up] = [(i / 9) * TAU + r(-0.35, 0.35), i < 3 ? r(0.7, 1.8) : r(-0.1, 0.45)]
      const q = unit([Math.cos(a), up, Math.sin(a)])
      return { n: q, d: Math.hypot(q[0] * X, q[1] * Y, q[2] * Z) * r(0.72, 0.95), bite: r(0.6, 0.9) }
    })
    const k = clamp(s * 0.62, 0.22, 1)
    const at = (a: number, t: number): P3 => {
      const f = lerp(0.28, 1, t) * Math.PI
      const [c, w, h] = [Math.cos(a), Math.sin(f), -Math.cos(f)]
      const e = 2.5
      const d = Math.sin(a)
      const sq = (Math.abs(c * w) ** e + Math.abs(h) ** e + Math.abs(d * w) ** e) ** (-1 / e)
      const u: P3 = [c * w * sq * X, h * sq * Y, d * w * sq * Z]
      const q = add(u, unit([u[0] / X / X, u[1] / Y / Y, u[2] / Z / Z]), weather(n, [u[0] + 7, u[1], u[2] + 3], k) * 0.9)
      return hew(q, faces)
    }
    const round = Math.round(clamp(s * 50, 28, 72))
    const spin = r(-0.5, 0.5)
    const [c, d] = [Math.cos(spin), Math.sin(spin)]
    const body = skin(round, Math.round(round * 0.62), (a, t) => { const q = at(a, t); return [q[0] * c - q[2] * d, q[1], q[0] * d + q[2] * c] })
    clad(ctx, body, n, { way: [Math.cos((p.damp * Math.PI) / 180), 0.2, Math.sin((p.damp * Math.PI) / 180)], much: p.moss }, Y * 2, { tile: 1.5, pile: Math.round(650 * s * s), wet: p.wet, thick: 0.028, nap: 0.55 })
  }
)

// A leafy bush: sprays held out all over a low dome, darker within. It stands where the set has one.
export const oathShrub = defineBuilder(z.object({ as: held, size: size(6).default(1.2), fine: num(0, 1).default(1) }).strict(), (ctx, p) => {
  hold(ctx, p.as && { ...p.as, size: p.size })
  const r = ctx.rand.fork("oath-shrub")
  const n = noise3(r.fork("n"))
  const y = new Yard({ ...seen(ctx), rand: r })
  const S = p.size * 0.72
  const kind = r() < 0.65 ? "ash" : "oak"
  const count = Math.round(lerp(26, 112, p.fine) * clamp(p.size, 0.7, 1.7))
  for (let i = 0; i < count; i++) {
    const [a, h] = [i * 2.39996 + r(-0.3, 0.3), (i + r()) / count]
    const w = Math.sqrt(1 - h * h * 0.96)
    const lob = 0.72 + 0.56 * n(Math.cos(a) * 1.6 + 3, h * 2.2, Math.sin(a) * 1.6)
    const d = unit([Math.cos(a) * w, h * 0.8 + 0.12, Math.sin(a) * w])
    const o: P3 = [Math.cos(a) * w * S * lob * 0.62, h * S * 0.86 * lob + 0.04, Math.sin(a) * w * S * lob * 0.62]
    const lean = unit(add(d, [r(-0.55, 0.55), r(-0.35, 0.5), r(-0.55, 0.55)]))
    spray(y, r, h < 0.35 && r() < 0.5 ? "wildLeavesDark" : "oathLeaves", kind, o, lean, S * r(0.34, 0.52) * lerp(1.85, 1, p.fine), unit(add(d, UP, 0.3)), p.fine > 0.5)
  }
  y.pour()
})

// An oak grown for its whole shape, to be seen from across the water: a short thick trunk, boughs that spread, and a broad
// crown heaped up of round masses of leaf, each lit on top and dark beneath. Drawn on cards of clumped leaves, so a wood
// of them costs little. `detail` 1 stands on the far bank, 0 is a shape in the mist.
export const oathOak = defineBuilder(
  z.object({ as: held, height: size(40).default(13), detail: num(0, 1).default(1), broad: num(0.5, 2).default(1), low: num(0.05, 0.6).default(0.2), tall: num(0.5, 2).default(1.1), seen: vec2.optional() }).strict(),
  (ctx, p) => {
    hold(ctx, p.as && { ...p.as, height: p.height })
    const r = ctx.rand.fork("oath-oak")
    const y = new Yard({ ...ctx, rand: r })
    const soft = new Yard({ ...seen(ctx), rand: r })
    const H = p.height * p.tall
    const R = p.height * 0.034
    const wide = H * r(0.3, 0.43) * p.broad
    // Some stand in the light and some in another's shade.
    const dim = r(0.08, 0.62)
    const foot = H * p.low
    const bark = y.of("wildBark")
    const sides = p.detail > 0.5 ? 6 : 4
    // Its leaf is turned a little toward where it is seen from (`seen`, on the ground), so no card is caught edge on.
    const eye = p.seen && new THREE.Vector3(p.seen[0], 0, p.seen[1]).applyMatrix4(ctx.frame.clone().invert()).setY(0).normalize()
    const toEye: P3 | null = eye ? [eye.x, 0.12, eye.z] : null
    const tube = (pts: P3[], r0: number, r1: number) => {
      const ring = (j: number) => {
        const d = unit(add(pts[Math.min(pts.length - 1, j + 1)], pts[Math.max(0, j - 1)], -1))
        const s = unit(cross(d, Math.abs(d[1]) > 0.8 ? [1, 0, 0] : UP))
        const o = cross(s, d)
        const t = j / (pts.length - 1)
        return Array.from({ length: sides + 1 }, (_, i) => { const a = (i / sides) * TAU; const n = unit(add(mul(s, Math.cos(a)), o, Math.sin(a))); return { p: add(pts[j], n, lerp(r0, r1, t) * (j === 0 && r0 === R ? 1.25 : 1)), n, t: [(i / sides) * 2, pts[j][1] / 1.4] as P2 } })
      }
      for (let j = 0; j + 1 < pts.length; j++) { const [a, b] = [ring(j), ring(j + 1)]; for (let i = 0; i < sides; i++) for (const v of [a[i], b[i], b[i + 1], a[i], b[i + 1], a[i + 1]]) bark.vertex(v.p, v.n, v.t, grey(0.7)) }
    }
    const bend: P3 = [r(-0.05, 0.05) * H, 0, r(-0.05, 0.05) * H]
    const fork: P3 = [bend[0], foot + H * 0.16, bend[2]]
    tube([[0, -0.4, 0], [bend[0] * 0.2, H * 0.07, bend[2] * 0.2], [bend[0] * 0.7, foot * 0.8, bend[2] * 0.7], fork, [bend[0], foot + H * 0.34, bend[2]]], R, R * 0.4)
    // Round masses: a ring low down and out, a ring above, and a head.
    const masses: { o: P3; r: number }[] = []
    const [n0, n1] = p.detail > 0.5 ? [6, 4] : [4, 2]
    const a0 = r(0, TAU)
    for (let i = 0; i < n0; i++) { const a = a0 + (i / n0) * TAU + r(-0.3, 0.3); const d = wide * r(0.56, 0.8); masses.push({ o: [bend[0] + Math.cos(a) * d, foot + H * r(0.14, 0.28), bend[2] + Math.sin(a) * d], r: wide * r(0.38, 0.52) }) }
    for (let i = 0; i < n1; i++) { const a = a0 + 0.5 + (i / n1) * TAU + r(-0.3, 0.3); const d = wide * r(0.26, 0.46); masses.push({ o: [bend[0] + Math.cos(a) * d, foot + H * r(0.4, 0.5), bend[2] + Math.sin(a) * d], r: wide * r(0.42, 0.54) }) }
    masses.push({ o: [bend[0] + r(-0.1, 0.1) * wide, H * r(0.8, 0.86), bend[2] + r(-0.1, 0.1) * wide], r: wide * r(0.4, 0.5) })
    masses.push({ o: [bend[0], foot + H * 0.34, bend[2]], r: wide * 0.5 })
    for (const m of masses) if (r() < (p.detail > 0.5 ? 0.4 : 0.12)) tube([fork, add(lerpTo(fork, m.o, 0.5), UP, H * 0.03), m.o], R * 0.36, R * 0.08)
    // Leaf: cards laid over each mass, facing out, the lower ones and those turned inward darker.
    const mid: P3 = [bend[0], foot + H * 0.32, bend[2]]
    for (const m of masses) {
      const cards = Math.round((p.detail > 0.5 ? 21 : 8) * clamp(m.r / 2, 0.8, 1.6))
      const phase = r(0, TAU)
      for (let i = 0; i < cards; i++) {
        const h = 1 - ((i + r(0.2, 0.8)) / cards) * 1.62
        const a = phase + i * 2.39996
        const w = Math.sqrt(Math.max(0, 1 - h * h))
        const d: P3 = [Math.cos(a) * w, h, Math.sin(a) * w]
        const c = add(m.o, [d[0], d[1] * 0.82, d[2]], m.r * r(0.78, 0.98))
        const L = m.r * r(0.62, 0.86) * (p.detail > 0.5 ? 1 : 1.35)
        const look = unit(add(d, [r(-0.5, 0.5), r(-0.2, 0.5), r(-0.5, 0.5)]))
        const face = toEye ? unit(add(mul(look, dot(look, toEye) < 0 ? -0.45 : 0.6), toEye, 0.8)) : look
        // The clump's top is up, whichever way it faces.
        let e = cross(UP, face)
        e = Math.hypot(...e) < 0.2 ? [1, 0, 0] : unit(e)
        const q = unit(cross(face, e))
        const nrm = unit(add(add(d, unit(add(c, mid, -1)), 0.7), UP, 0.7))
        const [cu, cv] = [Math.floor(r(0, 1.999)) * 0.5, Math.floor(r(0, 1.999)) * 0.5]
        const under = h < -0.05
        const g = soft.of(under || r() < dim ? "oathClumpDark" : "oathClump")
        const flip = r() < 0.5 ? 1 : -1
        const at = (u: number, v: number): [P3, P2] => [add(add(c, e, u * L * flip), q, v * L), [cu + 0.25 + u * 0.247, cv + 0.25 + v * 0.247]]
        for (const [v, t] of [at(-1, -1), at(1, -1), at(1, 1), at(-1, -1), at(1, 1), at(-1, 1)]) g.vertex(v, nrm, t, UP)
      }
    }
    y.pour()
    soft.pour()
  }
)

// ── The glade ────────────────────────────────────────────────────────────────
const ring = z.tuple([num(-300, 300), num(-300, 300), num(0, 60)])
export const oathGlade = defineBuilder(
  z
    .object({
      // The near floor [x0, z0, x1, z1], the path in, the circle's open turf, and the river's two edges.
      area: z.tuple([num(-200, 200), num(-200, 200), num(-200, 200), num(-200, 200)]),
      path: z.array(vec2).min(2).max(32), glade: ring, near: z.array(vec2).min(2).max(40), far: z.array(vec2).min(2).max(40),
      flags: z.array(z.object({ points: z.array(vec2).min(2).max(16), width: size(6), size: z.tuple([size(2), size(2)]) }).strict()).max(6).default([]),
      // Rings [x, z, r]: where people stand, what the tall grass gathers round, and where heather grows.
      level: z.array(ring).max(60).default([]), feet: z.array(ring).max(60).default([]), heather: z.array(ring).max(40).default([]),
      // Kept low, for the cameras that stand here.
      open: z.array(ring).max(40).default([]),
      // Ferns and yarrow set by hand, [x, z], over those that seed themselves.
      fern: z.array(vec2).max(60).default([]), yarrow: z.array(vec2).max(120).default([]),
      // Rings [x, z, r] of tall grass gone to seed, arching over whatever is in them.
      tall: z.array(ring).max(40).default([]),
      sward: z.number().int().min(0).max(120000).default(43000), turf: z.number().int().min(0).max(60000).default(3900), ferns: z.number().int().min(0).max(600).default(78),
    })
    .strict(),
  (ctx, p) => {
    const r = ctx.rand
    const [nA, nB] = [noise3(r.fork("a")), noise3(r.fork("b"))]
    const y = new Yard(ctx)
    const soft = new Yard({ ...seen(ctx), rand: r })
    const path = p.path as P2[]
    const [x0, z0, x1, z1] = p.area
    // The river edge at a given z. Both edges run down the picture, so one x answers.
    const edge = (line: P2[], zed: number) => {
      const l = line[0][1] < line[line.length - 1][1] ? line : [...line].reverse()
      if (zed <= l[0][1]) return l[0][0]
      for (let i = 0; i + 1 < l.length; i++) if (zed <= l[i + 1][1]) return lerp(l[i][0], l[i + 1][0], ss(l[i][1], l[i + 1][1], zed) * 0.35 + ((zed - l[i][1]) / (l[i + 1][1] - l[i][1] || 1)) * 0.65)
      return l[l.length - 1][0]
    }
    const near = p.near as P2[]
    const far = p.far as P2[]
    // Past the near bank, in metres, with little coves in it.
    const wet = (x: number, zed: number) => x - edge(near, zed) + (nA(x * 0.4, 14, zed * 0.55) - 0.5) * 0.9 + (nB(x * 1.6, 15, zed * 1.6) - 0.5) * 0.3
    const calm = (x: number, zed: number) => { let k = 1; for (const [a, b, q] of p.level) k = Math.min(k, ss(q, q + 2, Math.hypot(x - a, zed - b))); return k }
    const wood = (x: number, zed: number) => ss(0, 3.4, Math.min(offTrail(path, x, zed) - 3.2, Math.hypot(x - p.glade[0], zed - p.glade[1]) - p.glade[2], 90) + (nA(x * 0.3, 41, zed * 0.3) - 0.5) * 3) * ss(-1.5, -5, wet(x, zed))

    // Flags, each a broken slab let into the turf.
    type Flag = { x: number; z: number; r: number; way: number; long: number; k: number[] }
    const flags: Flag[] = []
    for (const f of p.flags) {
      const pts = f.points as P2[]
      for (let i = 0; i + 1 < pts.length; i++) {
        const [[ax, az], [bx, bz]] = [pts[i], pts[i + 1]]
        const L = Math.hypot(bx - ax, bz - az)
        for (let q = 0; q < L * 9; q++) {
          const [t, o] = [r(), r(-0.5, 0.5) * f.width]
          const R = lerp(f.size[0], f.size[1], r() ** 1.5)
          const [x, zed] = [lerp(ax, bx, t) - ((bz - az) / L) * o, lerp(az, bz, t) + ((bx - ax) / L) * o]
          if (ctx.blocked(x, zed) || wet(x, zed) > -0.9) continue
          if (flags.some((g) => Math.hypot(g.x - x, g.z - zed) < (g.r + R) * 1.02)) continue
          flags.push({ x, z: zed, r: R, way: r(0, TAU), long: r(1, 1.45), k: Array.from({ length: Math.floor(r(5, 8)) }, () => r(0.72, 1.12)) })
        }
      }
    }
    const rim = (f: Flag, a: number) => {
      // Straight breaks between corners, knocked about.
      const m = f.k.length
      const u = (((a / TAU) % 1) + 1) % 1 * m
      const [i, q] = [Math.floor(u), u % 1]
      const [ra, rb] = [f.k[i % m], f.k[(i + 1) % m]]
      const w = TAU / m
      return (f.r * ra * rb * Math.sin(w)) / Math.max(0.05, ra * Math.sin(q * w) + rb * Math.sin((1 - q) * w))
    }
    const onFlag = (x: number, zed: number) => {
      let best = 9
      for (const f of flags) {
        const [dx, dz] = [x - f.x, zed - f.z]
        if (Math.abs(dx) > f.r * 2 || Math.abs(dz) > f.r * 2) continue
        const [u, v] = [(dx * Math.cos(f.way) + dz * Math.sin(f.way)) / f.long, -dx * Math.sin(f.way) + dz * Math.cos(f.way)]
        best = Math.min(best, Math.hypot(u, v) / rim(f, Math.atan2(v, u)))
      }
      return best
    }
    const height = (x: number, zed: number) => {
      const swell = (nA(x * 0.2, 1, zed * 0.2) - 0.5) * 0.42 + (nA(x * 0.75, 5, zed * 0.75) - 0.5) * 0.15 + (nB(x * 2.2, 3, zed * 2.2) - 0.5) * 0.05
      const k = lerp(0.12, 1, Math.min(calm(x, zed), ss(0.6, 3.4, offTrail(path, x, zed))))
      const dry = Math.max(-0.07, swell + 0.02) * k + (nB(x * 4, 8, zed * 4) - 0.5) * 0.02
      return lerp(dry, -0.62, ss(-0.4, 1.15, wet(x, zed)))
    }
    const mossy = (x: number, zed: number) => ss(0.4, 0.62, nA(x * 0.4 + 7, 9, zed * 0.4) * 0.6 + nB(x * 1.4, 2, zed * 1.4) * 0.4)

    // Three skins over one ground: turf in the glade, leaves under the trees, wet earth at the water.
    const step = 0.38
    const [nx, nz] = [Math.round((x1 - x0) / step), Math.round((z1 - z0) / step)]
    const [jx, jz] = [0, 1].map(() => { const q = r.fork("shake"); return Float32Array.from({ length: (nx + 1) * (nz + 1) }, () => q(-0.32, 0.32) * step) })
    const w = nx + 1
    const gx = (i: number, j: number) => lerp(x0, x1, i / nx) + jx[j * w + i]
    const gz = (i: number, j: number) => lerp(z0, z1, j / nz) + jz[j * w + i]
    const base = new Float32Array(w * (nz + 1))
    const [turf, duff, silt] = [0, 1, 2].map(() => new Float32Array(w * (nz + 1)))
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const [x, zed, k] = [gx(i, j), gz(i, j), j * w + i]
      base[k] = height(x, zed)
      const [under, water] = [wood(x, zed), ss(-0.35, 0.25, wet(x, zed))]
      turf[k] = Math.min(0, 0.5 - under * 1.5 + (nB(x * 1.1, 21, zed * 1.1) - 0.5) * 0.9 - water * 1.6) * 0.055
      duff[k] = -0.0275
      silt[k] = (water - 0.5) * 0.08 - 0.0275
    }
    const pave = (name: string, over: Float32Array, tile: number, tone: (x: number, zed: number) => P3) => {
      const s = y.of(name)
      const H = (i: number, j: number) => { const k = clamp(j, 0, nz) * w + clamp(i, 0, nx); return base[k] + over[k] }
      const cell = (i: number, j: number) => {
        const [x, zed] = [gx(i, j), gz(i, j)]
        return { p: [x, H(i, j), zed] as P3, n: unit([H(i - 1, j) - H(i + 1, j), step * 2, H(i, j - 1) - H(i, j + 1)]), t: [x / tile, zed / tile] as P2, c: tone(x, zed) }
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const ks = [j * w + i, j * w + i + 1, (j + 1) * w + i, (j + 1) * w + i + 1]
        if (ks.every((k) => over[k] < Math.max(turf[k], duff[k], silt[k]) - 0.004)) continue
        const q = [cell(i, j), cell(i, j + 1), cell(i + 1, j + 1), cell(i + 1, j)]
        for (const k of [0, 1, 2, 0, 2, 3]) s.vertex(q[k].p, q[k].n, q[k].t, q[k].c)
      }
    }
    const patch = (x: number, zed: number) => 0.68 + 0.6 * nB(x * 0.7, 4, zed * 0.7)
    pave("oathTurf", turf, 1.7, (x, zed) => { const g = patch(x, zed); const m = mossy(x, zed); return [g * lerp(0.92, 1.05, m), g, g * lerp(0.8, 0.62, m)] })
    pave("wildDuff", duff, 1.9, (x, zed) => grey(patch(x, zed)))
    pave("wildEarth", silt, 2, (x, zed) => grey(patch(x, zed) * 0.6))

    // The far bank: the same turf, dim, rising out of the water and running back under the trees.
    {
      const s = y.of("oathTurf")
      const [f0, f1] = [Math.max(-90, Math.min(...far.map((q) => q[1]))), Math.min(44, Math.max(...far.map((q) => q[1])))]
      const deep = [-1.2, -0.5, 0, 0.4, 0.9, 1.6, 2.6, 4, 6, 9, 13, 18, 25, 34]
      const m = Math.round((f1 - f0) / 1.1)
      const at = (i: number, j: number): P3 => {
        const zed = lerp(f0, f1, j / m)
        const d = deep[clamp(i, 0, deep.length - 1)] + (i < deep.length - 1 ? (nA(i * 3.1, 60, zed * 0.4) - 0.5) * 0.9 : 0)
        return [edge(far, zed) + d, lerp(-0.62, 0.03 + (nA(d * 0.2 + 9, 61, zed * 0.2) - 0.35) * 0.5 * ss(0.4, 5, d), ss(-0.9, 0.7, d)), zed]
      }
      for (let j = 0; j < m; j++) for (let i = 0; i + 1 < deep.length; i++) {
        const q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]
        const c = [0, 1, 2, 3].map((k) => { const g = patch(q[k][0], q[k][2]) * lerp(0.26, 0.42, ss(-0.05, 0.1, q[k][1])); return [g * 0.86, g, g * 0.66] as P3 })
        for (const k of [0, 1, 2, 0, 2, 3]) s.vertex(q[k], UP, [q[k][0] / 2.4, q[k][2] / 2.4], c[k])
      }
      for (let i = 0; i < 1100; i++) {
        const zed = r(-46, 36)
        const d = r() ** 1.8 * 4
        const [x, h] = [edge(far, zed) + d + 0.15, 0.02]
        const L = r(0.25, 0.75)
        for (let k = 0; k < 4; k++) blade(soft.of("oathTall"), [x + r(-0.15, 0.15), h - 0.1, zed + r(-0.15, 0.15)], r(0, TAU), L * r(0.7, 1.2), 0.014, r(0.2, 0.9), r(), 2)
      }
    }

    // Beyond both, plain ground as far as the trees run, dipping under the river.
    {
      const s = y.of("oathTurf")
      const cell = 4
      const ends = Math.max(...near.map((q) => q[1]))
      const at = (x: number, zed: number): P3 => [x, lerp(-0.03 + (nA(x * 0.06, 62, zed * 0.06) - 0.6) * 0.3, -0.62, Math.min(ss(-3, 0, x - edge(near, zed)), 1 - ss(1, 4, x - edge(far, zed)), 1 - ss(ends - 6, ends - 1, zed))), zed]
      for (let x = -128; x < 128; x += cell) for (let zed = -240; zed < 112; zed += cell) {
        if (x >= x0 + 1 && x + cell <= Math.max(x1 - 3, 0) && zed >= z0 + 1 && zed + cell <= z1 - 1) continue
        if (x >= edge(far, zed) + 3 && x + cell <= edge(far, zed) + 30 && zed > -84 && zed < 36) continue
        // Along a bank the cells are a quarter the size, so the waterline is a line and not a row of blocks.
        const mid = zed + cell / 2
        const n = Math.abs(x + cell / 2 - edge(near, mid)) < 6 || Math.abs(x + cell / 2 - edge(far, mid)) < 8 ? 4 : 1
        const w = cell / n
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const [u, v] = [x + i * w, zed + j * w]
          const q = [at(u, v), at(u, v + w), at(u + w, v + w), at(u + w, v)]
          if (q.every((k) => k[1] < -0.6)) continue
          const c = q.map((k) => { const g = 0.16 + 0.24 * nB(k[0] * 0.3, 4, k[2] * 0.3); return [g * 0.86, g, g * 0.66] as P3 })
          for (const k of [0, 1, 2, 0, 2, 3]) s.vertex(q[k], UP, [q[k][0] / 2.4, q[k][2] / 2.4], c[k])
        }
      }
    }

    // The flags themselves: worn tops that sink at the edge under the turf.
    for (const f of flags) {
      const s = y.of("oathGraniteDry")
      const [sides, rings] = [24, 6]
      const [c, d] = [Math.cos(f.way), Math.sin(f.way)]
      const tip = [r(-0.02, 0.02), r(-0.02, 0.02)]
      const at = (i: number, j: number): P3 => {
        const [a, k] = [(i / sides) * TAU, [0, 0.4, 0.72, 0.9, 1, 1.05][j] ?? 1.05]
        const R = rim(f, a) * (1 + (nB(Math.cos(a) * 3 + f.x, 7, Math.sin(a) * 3 + f.z) - 0.5) * 0.22) * k
        const [u, v] = [Math.cos(a) * R * f.long, Math.sin(a) * R]
        const [x, zed] = [f.x + u * c - v * d, f.z + u * d + v * c]
        const worn = (nB(x * 2.4, 71, zed * 2.4) - 0.5) * 0.045 + (ss(0.48, 0.54, nB(x * 1.5, 72, zed * 1.5)) - 0.5) * 0.02
        return [x, height(f.x, f.z) + 0.028 + u * tip[0] + v * tip[1] + worn - (j === 4 ? 0.03 : j > 4 ? 0.12 : 0), zed]
      }
      const g: P3[][] = Array.from({ length: rings }, (_, j) => Array.from({ length: sides + 1 }, (_, i) => at(i % sides, j)))
      const nrm = (i: number, j: number) => { const q = unit(cross(add(g[j][(i + 1) % sides], g[j][(i + sides - 1) % sides], -1), add(g[Math.min(rings - 1, j + 1)][i], g[Math.max(0, j - 1)][i], -1))); return j === 0 || !Number.isFinite(q[0]) ? UP : q[1] < 0 ? mul(q, -1) : q }
      const shade = r(0.78, 1.12)
      const put = (i: number, j: number) => {
        const q = g[j][i]
        const m = ss(0.4, 0.62, nB(q[0] * 2.1 + 5, 73, q[2] * 2.1) * 0.7 + nB(q[0] * 7, 75, q[2] * 7) * 0.3 + (j > 2 ? 0.16 : 0))
        const k = shade * (0.8 + 0.4 * nB(q[0] * 1.3, 74, q[2] * 1.3)) * (j > 3 ? 0.5 : 1)
        s.vertex(q, nrm(i, j), [q[0] / 1.6 + f.k[0], q[2] / 1.6 + f.k[1]], [k * lerp(1, 0.56, m), k * lerp(1, 0.68, m), k * lerp(1, 0.32, m)])
      }
      for (let j = 0; j + 1 < rings; j++) for (let i = 0; i < sides; i++) { put(i, j); put(i + 1, j); put(i + 1, j + 1); put(i, j); put(i + 1, j + 1); put(i, j + 1) }
    }

    const inside = (rings: number[][], x: number, zed: number, more = 0) => rings.some(([a, b, q]) => Math.hypot(x - a, zed - b) < q + more)
    // How near the foot of a stone, 1 against it.
    const foot = (x: number, zed: number) => { let k = 0; for (const [a, b, q] of p.feet) k = Math.max(k, 1 - ss(q, q + 0.75, Math.hypot(x - a, zed - b))); return k }

    // The turf's body: tufts drawn on cards, thick everywhere the glade is open, longer at the stones' feet and the bank.
    const [ax, bx, az, bz] = [Math.max(x0, -15), x1 + 1, Math.max(z0, -20), Math.min(z1, 34)]
    for (let i = 0, tries = 0; i < p.sward && tries < p.sward * 5; tries++) {
      const [x, zed] = [r(ax, bx), r(az, bz)]
      const over = wet(x, zed)
      if (over > 0.1 || r() < wood(x, zed) * 0.96) continue
      const f = onFlag(x, zed)
      const by = foot(x, zed)
      if (f < 0.9 || (ctx.blocked(x, zed) && by < 0.4)) continue
      i++
      const drift = nA(x * 0.5 + 3, 12, zed * 0.5) * 0.6 + nB(x * 1.7, 13, zed * 1.7) * 0.4
      const low = inside(p.level as number[][], x, zed) || inside(p.open as number[][], x, zed)
      const bank = ss(-1.5, -0.3, over) * (0.4 + 0.9 * ss(0.35, 0.6, nA(x * 0.5, 16, zed * 0.7)))
      let L = lerp(0.13, 0.25, ss(0.34, 0.66, drift)) * r(0.7, 1.25) * (f < 1.4 ? 0.62 : 1)
      L = low ? Math.min(L, 0.13) : Math.max(L, by * r(0.18, 0.4), bank * r(0.2, 0.5))
      const cell = L > 0.27 ? 2 : r() < 0.09 ? 3 : r() < 0.5 ? 0 : 1
      const [a, W] = [r(0, TAU), L * r(0.8, 1.2) * (cell === 2 ? 0.8 : 1.3)]
      const [c, d] = [Math.cos(a) * W * 0.5, Math.sin(a) * W * 0.5]
      const h = height(x, zed) - 0.012
      // It lies over in drifts, as grass does after wind and wet, more the longer it is.
      const lie = nA(x * 0.28, 18, zed * 0.28) * 12
      const [over1, off] = [r(0.05, 0.75) * L, lie + r(-1.3, 1.3)]
      const [lx, lz] = [Math.cos(off) * over1 + r(-0.2, 0.2) * L, Math.sin(off) * over1 + r(-0.2, 0.2) * L]
      const [u0, u1] = r() < 0.5 ? [cell * 0.25 + 0.004, cell * 0.25 + 0.246] : [cell * 0.25 + 0.246, cell * 0.25 + 0.004]
      const q: [P3, P2][] = [[[x - c, h, zed - d], [u0, 0.004]], [[x + c, h, zed + d], [u1, 0.004]], [[x + c + lx, h + L, zed + d + lz], [u1, 0.996]], [[x - c + lx, h + L, zed - d + lz], [u0, 0.996]]]
      const g = soft.of(drift + r(-0.22, 0.22) > 0.52 ? "oathSward" : "oathSwardDark")
      for (const k of [0, 1, 2, 0, 2, 3]) g.vertex(q[k][0], UP, q[k][1], UP)
    }
    // Over it, tussocks of fine blades that lie over in drifts, taller against the stones and down the bank.
    for (let i = 0, tries = 0; i < p.turf && tries < p.turf * 6; tries++) {
      const [x, zed] = [r(ax, bx), r(az, bz)]
      const over = wet(x, zed)
      if (over > 0.12 || r() < wood(x, zed) * 0.93) continue
      const far = zed < -9 || Math.hypot(x, zed - 8) > 20
      if (far && r() < 0.45) continue
      const f = onFlag(x, zed)
      if (f < 0.97 || ctx.blocked(x, zed)) { if (f < 0.97 || foot(x, zed) < 0.4) continue }
      i++
      const drift = nA(x * 0.5 + 3, 12, zed * 0.5) * 0.6 + nB(x * 1.7, 13, zed * 1.7) * 0.4
      const bank = ss(-1.7, -0.35, over) * (0.4 + 0.9 * ss(0.35, 0.6, nA(x * 0.5, 16, zed * 0.7)))
      const by = foot(x, zed)
      const low = inside(p.level as number[][], x, zed) || inside(p.open as number[][], x, zed)
      let L = lerp(0.12, 0.32, ss(0.34, 0.66, drift)) * r(0.7, 1.25) * (f < 1.5 ? 0.6 : 1)
      L = low ? Math.min(L, 0.15) : Math.max(L, by * r(0.22, 0.52), bank * r(0.35, 0.85))
      const tall = L > 0.3
      const g = soft.of(tall ? "oathTall" : r() < 0.12 ? "wildSedgeDry" : "oathBlade")
      const lie = nA(x * 0.28, 18, zed * 0.28) * 12
      const [tuft, h] = [clamp(drift * 1.4 - 0.25 + r(-0.2, 0.2)), height(x, zed) + 0.01]
      for (let k = 0, m = Math.round(tall ? r(6, 11) : r(8, 13)); k < m; k++) {
        const [a, q] = [r(0, TAU), Math.sqrt(r()) * (tall ? 0.1 : 0.13)]
        blade(g, [x + Math.cos(a) * q, h - 0.02, zed + Math.sin(a) * q], r() < 0.45 ? lie + r(-1, 1) : r(0, TAU), L * r(0.6, 1.2), tall ? r(0.006, 0.0115) : r(0.0045, 0.0085), r(0.25, 1.25), clamp(tuft + r(-0.15, 0.15)), tall ? 3 : 2)
      }
    }

    // Tall grass by the water and round the boulders, gone to seed: long stems that arch over, each with an open head.
    for (const [cx, cz, R] of p.tall) for (let i = 0, m = Math.round(4 + R * R * 16); i < m; i++) {
      const [a0, q0] = [r(0, TAU), Math.sqrt(r()) * R]
      const [x, zed] = [cx + Math.cos(a0) * q0, cz + Math.sin(a0) * q0]
      if (ctx.blocked(x, zed) || onFlag(x, zed) < 1.1 || wet(x, zed) > 0.15) continue
      const h = height(x, zed) - 0.02
      for (let k = 0, stems = Math.round(r(9, 15)); k < stems; k++) {
        const [a, L, l] = [r(0, TAU), r(0.34, 0.86), r(0.3, 1.15)]
        const o: P3 = [x + r(-0.07, 0.07), h, zed + r(-0.07, 0.07)]
        const seed = r() < 0.3
        blade(soft.of(seed ? "wildSedgeDry" : "oathTall"), o, a, L, seed ? 0.004 : r(0.0045, 0.0085), l, r(0.1, 0.8), 5)
        if (!seed) continue
        for (let e = 0; e < 16; e++) {
          const t = lerp(0.68, 1.02, e / 15)
          const c0 = add([o[0] + Math.cos(a) * L * l * t ** 1.7, h + L * (t * (1 - 0.35 * l) - l * 0.42 * t * t * t), o[2] + Math.sin(a) * L * l * t ** 1.7], [r(-1, 1), r(-0.3, 0.6), r(-1, 1)], 0.02 * (1.15 - t) + 0.003)
          const [z1a, B] = [r(0, TAU), r(0.004, 0.007)]
          for (const [u, up] of [[0, -1.2], [2.1, 0], [4.2, 1.6]]) soft.of("oathBloom").vertex([c0[0] + Math.cos(z1a + u) * B * 0.6, c0[1] + up * B, c0[2] + Math.sin(z1a + u) * B * 0.6], UP, [u, e], [0.62, 0.62, 0.42])
        }
      }
    }

    // Heather, in low cushions: wiry stems, the upper half set with bells.
    const bloom = soft.of("oathBloom")
    for (const [hx, hz, R] of p.heather) {
      for (let i = 0, m = Math.round(R * R * 27); i < m; i++) {
        const [a, q] = [r(0, TAU), Math.sqrt(r()) * R]
        const [x, zed] = [hx + Math.cos(a) * q, hz + Math.sin(a) * q]
        if (ctx.blocked(x, zed) || onFlag(x, zed) < 1.15 || wet(x, zed) > -0.3 || inside(p.level as number[][], x, zed, 0.2)) continue
        const [h, S] = [height(x, zed), r(0.2, 0.36) * lerp(1, 0.65, q / R)]
        const ripe = r()
        for (let k = 0, stems = Math.round(r(9, 16)); k < stems; k++) {
          const [b, l] = [r(0, TAU), r(0.1, 0.5)]
          const L = S * r(0.7, 1.15)
          const o: P3 = [x + r(-0.09, 0.09), h - 0.02, zed + r(-0.09, 0.09)]
          const tip = add(o, [Math.cos(b) * l * L, L, Math.sin(b) * l * L])
          blade(soft.of("oathTall"), o, b, L * 0.8, 0.0032, l * 0.7, 0.2, 2)
          for (let e = 0; e < 10; e++) {
            const t = lerp(0.42, 1, e / 9)
            const c0 = add([lerp(o[0], tip[0], t), lerp(o[1], tip[1], t), lerp(o[2], tip[2], t)], [r(-1, 1), 0, r(-1, 1)], 0.012 * (1.25 - t))
            const [z1a, B] = [r(0, TAU), r(0.008, 0.014)]
            const tint = mul(r() < 0.75 ? [0.72, 0.34, 0.86] : [1, 0.62, 1.1], lerp(0.55, 1.15, t) * lerp(0.75, 1.1, ripe))
            const v = (q1: number, up: number): P3 => [c0[0] + Math.cos(z1a + q1) * B, c0[1] + up * B, c0[2] + Math.sin(z1a + q1) * B]
            for (const pt of [v(0, -0.6), v(2.1, -0.2), v(4.2, 0.9)]) bloom.vertex(pt, unit([Math.cos(b), 0.9, Math.sin(b)]), [pt[0] * 4, pt[2] * 4], tint)
          }
        }
      }
    }
    // Yarrow and cow parsley, a few pale heads in the grass.
    const yarrow = (x: number, zed: number) => {
      const [h, L] = [height(x, zed), r(0.32, 0.6)]
      for (let k = 0, m = Math.round(r(2, 5)); k < m; k++) {
        const [b, l] = [r(0, TAU), r(0.1, 0.45)]
        const top: P3 = [x + Math.cos(b) * l * L, h + L * r(0.75, 1.05), zed + Math.sin(b) * l * L]
        blade(soft.of("oathTall"), [x, h - 0.02, zed], b, L, 0.003, l * 0.8, 0.5, 3)
        for (let e = 0; e < 30; e++) {
          const [q, u] = [r(0, TAU), Math.sqrt(r()) * 0.045]
          const c0: P3 = [top[0] + Math.cos(q) * u, top[1] + 0.012 - u * u * 5, top[2] + Math.sin(q) * u]
          const s = r(0.005, 0.0085)
          for (const v of [4.2, 2.1, 0]) bloom.vertex([c0[0] + Math.cos(v + q) * s, c0[1] + r(-0.3, 0.3) * s, c0[2] + Math.sin(v + q) * s], UP, [v, u], grey(r(1.1, 1.6)))
        }
      }
    }
    for (const [x, zed] of p.yarrow) yarrow(x, zed)
    for (let i = 0, tries = 0; i < 95 && tries < 3000; tries++) {
      const [x, zed] = [r(-8, 4.8), r(-4, 26)]
      if (ctx.blocked(x, zed) || onFlag(x, zed) < 1.3 || wood(x, zed) > 0.5 || wet(x, zed) > -0.2 || inside(p.level as number[][], x, zed, 0.3) || nA(x * 0.5 + 60, 6, zed * 0.5) < 0.46) continue
      i++
      yarrow(x, zed)
    }
    // Ferns at the wood's edge and in the lee of the stones.
    for (let i = 0, tries = 0; i < p.ferns && tries < p.ferns * 40; tries++) {
      const [x, zed] = [r(ax, bx), r(-16, 30)]
      if (ctx.blocked(x, zed) || onFlag(x, zed) < 1.5 || wet(x, zed) > -0.2 || inside(p.level as number[][], x, zed, 0.5) || inside(p.open as number[][], x, zed, 0.4)) continue
      const by = foot(x, zed) > 0.05
      const under = wood(x, zed)
      if (!(by && r() < 0.6) && (under < 0.12 || nB(x * 0.35 + 20, 3, zed * 0.35) < 0.45) && r() > 0.02) continue
      i++
      fern(x, zed, r(0.36, 0.62) * (by ? 0.85 : lerp(1, 1.5, under)), under > 0.7 ? 12 : 18)
    }
    function fern(x: number, zed: number, L: number, leaves: number) {
      const [tone, m] = [r(), Math.round(r(6, 10))]
      const o: P3 = [x, height(x, zed) - 0.02, zed]
      for (let k = 0; k < m; k++) frond(soft.of("wildFern"), r, o, (k / m) * TAU + r(-0.3, 0.3), L * r(0.75, 1.15), r(0.5, 0.95), clamp(tone + r(-0.1, 0.1)), leaves)
    }
    for (const [x, zed] of p.fern) fern(x, zed, r(0.42, 0.6), 18)
    // Leaves blown out from under the oaks.
    for (let i = 0, tries = 0; i < 2600 && tries < 20000; tries++) {
      const [x, zed] = [r(ax, bx), r(-14, 32)]
      const under = wood(x, zed)
      if (r() > 0.16 + under || ctx.blocked(x, zed) || wet(x, zed) > -0.2) continue
      i++
      const [L, a] = [r(0.026, 0.05), r(0, TAU)]
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const h = height(x, zed) + (under > 0.5 ? 0.02 : r(0.02, 0.07))
      const at = (u: number, v: number, k: number): P3 => [x + (u * c - v * s) * L, h + k * L, zed + (u * s + v * c) * L]
      const col = mul(r() < 0.6 ? [0.85, 0.6, 0.36] : [0.6, 0.5, 0.36], r(0.5, 1.1))
      const [t1, t2] = [r(0, 0.8), r(0, 0.8)]
      const q = [at(-1, 0, 0), at(-0.1, 0.48, t1), at(1.05, 0, r(0, 0.8)), at(-0.1, -0.48, t2)]
      for (const k of [0, 3, 2, 0, 2, 1]) soft.of("wildLitter").vertex(q[k], UP, [q[k][0] * 3, q[k][2] * 3], col)
    }
    y.pour()
    soft.pour()
  }
)

export const OATH = { oathStone, oathRock, oathShrub, oathOak, oathGlade }
