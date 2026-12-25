import { z } from "zod"
import { TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { hoops, rough, unbound } from "./blackthorn-cellar"
import { glowOn, yard } from "./blackthorn-house"
import { add, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP } from "./fair"
import { type BuildCtx, defineBuilder, num, vec2 } from "./types"
import { held, hold } from "./wild"
import { board, cask, cross, curve, flame, len, lumps, type Soup, step, tube, type Yard } from "./wyrmhall-kit"

// The catacombs under the Blackthorns' cellar, as Opus 5.6 builds them: a drowned vault stacked with powder, a fork of
// tunnels worn smooth as shell, a black door burning with sigils, and a great cold cave with one bright way out of it.
// Walls stand where the set's own do, or further back, and only rubble fills the difference. Everything solid keeps the
// set's own footprint through `as`. Dressed by asset-library/alternatives/blackthorn-catacombs.ts.

const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const WHITE: P3 = [1, 1, 1]
const both = [-1, 1] as const
const tint = z.tuple([num(0, 20), num(0, 20), num(0, 20)])
// Where a lamp warms the stone, painted into it: the place, how far it reaches and how strongly.
const lit = z.array(z.tuple([num(-60, 60), num(-10, 30), num(-60, 60), num(0.1, 30), num(0, 40)])).max(24).default([])
type Lit = z.output<typeof lit>
// And where none reaches: the same, but the last figure is how much of its colour is lost there.
const shone = (base: P3, p: P3, spots: Lit, light: P3, dark: Lit = []): P3 => { for (const [x, y, zed, q, g] of dark) base = mul(base, 1 - g * Math.exp(-((p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - zed) ** 2) / (q * q))); let k = 0; for (const [x, y, zed, q, g] of spots) k += g * Math.exp(-((p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - zed) ** 2) / (q * q)); return [base[0] * (1 + k * light[0]), base[1] * (1 + k * light[1]), base[2] * (1 + k * light[2])] }
const crest = (x: number, y: number, zed = 0) => 1 - Math.abs(2 * lumps(x, y, zed) - 1)

// ── Ways ─────────────────────────────────────────────────────────────────────
type Station = { q: P2; t: P2; s: number }
// A path set out every `every` metres, its corners eased.
function walked(path: P2[], every: number): Station[] {
  const legs = path.slice(1).map((b, i) => Math.hypot(b[0] - path[i][0], b[1] - path[i][1]))
  const L = legs.reduce((a, b) => a + b, 0)
  const on = (s: number): P2 => { let i = 0; let q = Math.max(0, Math.min(L, s)); while (i < legs.length - 1 && q > legs[i]) q -= legs[i++]; const f = q / legs[i]; return [lerp(path[i][0], path[i + 1][0], f), lerp(path[i][1], path[i + 1][1], f)] }
  const n = Math.max(2, Math.round(L / every))
  return Array.from({ length: n + 1 }, (_, i) => { const s = (i / n) * L; const [a, b] = [on(s - 0.55), on(s + 0.55)]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { q: on(s), t: [(b[0] - a[0]) / d, (b[1] - a[1]) / d], s } })
}
const Kind = z.enum(["vault", "swirl", "rock", "strata"])
type Relief = z.output<typeof Kind>
// How far rock is worn back at a point, never less than nothing, and how light its colour is there. `s` runs along the
// way and `v` round it, in metres.
function worn(kind: Relief, p: P3, s: number, v: number): [number, number] {
  const broad = lumps(p[0] * 0.55 + 3, p[1] * 0.55, p[2] * 0.55)
  const fine = lumps(p[0] * 3.1, p[1] * 3.1 + 5, p[2] * 3.1)
  if (kind === "vault") {
    // Laid in rings long ago, and the wet has run down it ever since. The courses are the texture's, so this is only how it
    // has sagged, where it has cracked and where the face has come away.
    const crack = step(0.9, 0.985, crest(s * 0.55 + 9, v * 0.75, 4))
    const bare = step(0.56, 0.62, lumps(s * 0.42 + 20, v * 0.5, 8))
    const run = lumps(s * 3.4, v * 0.3, 6)
    return [0.07 * broad + 0.008 * fine + 0.02 * crack + 0.02 * bare, (0.32 + 1.25 * run ** 1.7) * (1 - 0.5 * crack) * (1 - 0.3 * bare)]
  }
  if (kind === "swirl") {
    // Water went round and round here, and left its grooves.
    const q = s * 1.15 + v * 0.42 + broad * 1.1
    const groove = crest(q * 1.25, v * 0.34, 3) ** 2
    const hair = crest(q * 5.2, v * 0.4, 9) ** 3
    return [0.22 * (1 - groove) + 0.05 * (1 - hair) + 0.24 * broad + 0.06 * fine, (0.1 + 1.35 * groove ** 1.3) * (0.62 + 0.75 * hair) * (0.7 + 0.6 * fine)]
  }
  if (kind === "strata") {
    // Rock that was folded while it was soft. No two folds are alike: some run far, some die out, and between them the wall
    // is broken stone. They come down toward the way on, more steeply on one side than the other.
    const warp = [lumps(p[0] * 0.2 + 3, p[1] * 0.2, p[2] * 0.2), lumps(p[0] * 0.2, p[1] * 0.2 + 9, p[2] * 0.2 + 4), lumps(p[0] * 0.6 + 5, p[1] * 0.6, p[2] * 0.6 + 2)]
    const fall = p[1] - Math.abs(p[0] + 1.5) * (p[0] < -1.5 ? 0.42 : 0.95) - p[2] * 0.18
    const q = fall + (warp[0] - 0.5) * 7 + (warp[2] - 0.5) * 1.5
    const along = s * 0.13 + warp[1] * 1.6
    const here = step(0.34, 0.66, lumps(p[0] * 0.16 + 12, p[1] * 0.19, p[2] * 0.16 + 7))
    const [great, small, hair] = [crest(q * 0.5, along, 3) ** 2, crest(q * 1.25 + 4, along * 2.2, 8) ** 3, crest(p[0] * 1.7 + q * 0.6, p[1] * 1.1, p[2] * 1.7) ** 3]
    // Only the lip of a fold takes the light. What lies behind it is in its own shadow.
    const lip = great ** 2.2 * (0.35 + 0.65 * here)
    return [1.7 * lumps(p[0] * 0.13, p[1] * 0.16, p[2] * 0.13 + 6) + 0.85 * (1 - great) * (0.35 + 0.65 * here) + 0.3 * (1 - small) + 0.16 * (1 - hair) + 0.14 * fine, (0.05 + 3.1 * lip + 0.95 * small * (0.3 + 0.7 * here) + 0.36 * hair ** 1.5) * (0.3 + 1.3 * fine) * (1 - 0.45 * step(5, 10, p[1]))]
  }
  const edge = crest(p[0] * 0.8, p[1] * 0.8, p[2] * 0.8 + 11) ** 2
  return [0.42 * broad + 0.2 * (1 - edge) + 0.09 * fine, (0.3 + 0.8 * edge) * (0.55 + 0.9 * fine)]
}
type Skin = { at: P3; uv: P2; tone: P3 }
// A grid of rock with openings left in it, rounded over as one skin.
function skinned(s: Soup, grid: Skin[][], leave: (i: number, j: number) => boolean) {
  const [n, m] = [grid.length - 1, grid[0].length - 1]
  const round = len(sub(grid[0][1].at, grid[n][1].at)) < 1e-4
  const row = (i: number) => (round ? ((i % n) + n) % n : Math.max(0, Math.min(n, i)))
  const normal = grid.map((_, i) => grid[0].map((__, j) => { const q = cross(sub(grid[row(i + 1)][j].at, grid[row(i - 1)][j].at), sub(grid[i][Math.min(m, j + 1)].at, grid[i][Math.max(0, j - 1)].at)); return len(q) < 1e-9 ? UP : unit(q) }))
  // Where the grain of one mouth meets another's, a cell keeps to the grain of its first corner.
  let from: P2 = [0, 0]
  let first: Skin | null = null
  const put = (i: number, j: number) => { const c = grid[i][j]; const q = first && len(sub(c.at, first.at)); s.vertex(c.at, normal[i][j], q === null ? c.uv : [from[0] + q * (Math.abs(c.at[1] - first!.at[1]) < q * 0.7 ? 1 : 0.3), from[1] + c.at[1] - first!.at[1]], c.tone) }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (!leave(i, j)) { from = grid[i][j].uv; first = [grid[i + 1][j], grid[i][j + 1], grid[i + 1][j + 1]].some((c) => Math.abs(c.uv[0] - from[0]) + Math.abs(c.uv[1] - from[1]) > 1.4) ? grid[i][j] : null; put(i, j); put(i + 1, j); put(i + 1, j + 1); put(i, j); put(i + 1, j + 1); put(i, j + 1) }
}
// A floor is one skin in two stuffs. What lies level is wet and has the place standing in it, and what has fallen on it is not.
function ground(y: Yard, nu: number, nv: number, floor: (u: number, v: number) => P3, tone: (q: P3) => P3, over = 0.05) {
  const grid = Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (__, j): Skin => { const at = floor(i / nu, j / nv); return { at, uv: [at[0], at[2]], tone: tone(at) } }))
  const dry = (i: number, j: number) => Math.max(grid[i][j].at[1], grid[i + 1][j].at[1], grid[i][j + 1].at[1], grid[i + 1][j + 1].at[1]) > over
  skinned(y.of("ctWet"), grid, dry)
  skinned(y.of("ctMud"), grid, (i, j) => !dry(i, j))
}
// The section of a way from the right foot over to the left, `f` from 0 to 1. A vault has walls and a round head. A bore
// is an egg, with its narrow end under the floor.
const across = (egg: boolean, half: number, walls: number, rise: number, low = 0.72) => {
  if (egg) return (f: number): P2 => { const a = lerp(-low, Math.PI + low, f); const h = Math.sin(a); return [-half * Math.cos(a) * (h < 0 ? 1 - 0.1 * h * h : 1), walls + (h < 0 ? walls + 0.35 : rise) * h] }
  const arc = Math.PI * Math.sqrt((half * half + rise * rise) / 2)
  const all = walls * 2 + arc
  return (f: number): P2 => { const g = f * all; if (g < walls) return [-half, g]; if (g > walls + arc) return [half, all - g]; const a = ((g - walls) / arc) * Math.PI; return [-half * Math.cos(a), walls + rise * Math.sin(a)] }
}
// How far a floor stands up at `d` metres outside the way that is walked: heaps of what has come off the walls.
const bank = (past: number, p: P2) => { const d = past - 0.34 * lumps(p[0] * 1.3 + 9, p[1] * 1.3, 5); return d <= 0 ? 0 : step(0, 1.1, d) * (0.06 + 0.52 * lumps(p[0] * 0.9 + 4, p[1] * 0.9) ** 1.5) + step(0, 0.35, d) * (0.15 * lumps(p[0] * 2.7, p[1] * 2.7, 2) + 0.13 * crest(p[0] * 2.1, p[1] * 2.1, 6) ** 2 + 0.05 * crest(p[0] * 5, p[1] * 5, 3)) }
const mud = (x: number, zed: number, k = 1) => ((lumps(x * 0.75 + 30, zed * 0.75, 1) - 0.5) * 0.085 + (lumps(x * 2.1 + 7, zed * 2.1, 3) - 0.5) * 0.034 + (lumps(x * 6.3 + 3, zed * 6.3, 7) - 0.5) * 0.026 + (crest(x * 5.5, zed * 5.5, 9) - 0.65) * 0.01 * k) * k + (k > 1 ? (crest(x * 0.62 + 2, zed * 0.4, 8) ** 2 - 0.5) * 0.06 * (k - 1) : 0)
// It is darkest at the water's edge, where it has drunk most, so no puddle has a rim.
const mudTone = (x: number, zed: number, h: number, base: P3) => mul(base, (0.45 + 0.85 * lumps(x * 2.2, zed * 2.2, 6)) * lerp(0.42, 1, step(-0.012, 0.03, h)) * (1 + 0.7 * step(0.1, 0.6, h)))
const soaked = { tone: tint.default([0.3, 0.3, 0.3]), mud: tint.default([0.22, 0.2, 0.17]), light: tint.default([1, 1, 1]), lit,
  // How far the water stands over the lowest of the floor, and how many stones lie to the metre along the foot of each wall.
  wet: num(-0.2, 0.2).default(0), scree: num(0, 30).default(7), stones: tint.default([0.16, 0.165, 0.155]), dark: lit,
  // How far the floor heaves, what shows in the water, and a second colour flecked through the rock.
  rough: num(0, 4).default(1), water: tint.default([1, 1, 1]), fleck: tint.optional() }
const flecked = (tone: P3, fleck: P3 | undefined, p: P3): P3 => (fleck ? lerp3(tone, fleck, 0.75 * step(0.55, 0.72, lumps(p[0] * 1.3 + 8, p[1] * 1.3, p[2] * 1.3)) * step(0.62, 0.86, crest(p[0] * 3.3, p[1] * 3.3, p[2] * 3.3))) : tone)
// The rock each kind of wall is cut in.
const SKIN: Record<Relief, string> = { vault: "ctVault", swirl: "ctFlow", rock: "ctRock", strata: "ctRock" }

const ctBore = defineBuilder(z.object({
  as: held, path: z.array(vec2).min(2).max(12), width: num(0.5, 12), walls: num(0.2, 6), wide: num(0, 4).default(0.3), tall: num(0, 5).default(0.2), kind: Kind.default("rock"), egg: z.boolean().default(false),
  // Metres left off each end, where a chamber's own wall takes over.
  trim: z.tuple([num(0, 5), num(0, 5)]).default([0, 0]), caps: z.tuple([z.boolean(), z.boolean()]).default([false, false]),
  // Where it opens out: how far along, over what length, and by how much more each side.
  bulge: z.array(z.tuple([num(0, 90), num(0.2, 20), num(0, 6)])).max(6).default([]),
  // A doorway left in the wall at the far end: half its width, its walls and its head.
  gap: z.tuple([num(0.2, 5), num(0, 5), num(0.1, 5)]).optional(), ...soaked,
}).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const all = walked(p.path as P2[], p.kind === "rock" ? 0.2 : 0.16)
    const L = all[all.length - 1].s
    const way = all.filter(({ s }) => s >= p.trim[0] - 0.01 && s <= L - p.trim[1] + 0.01)
    const more = (s: number) => p.bulge.reduce((k, [a, q, w]) => k + w * Math.exp(-(((s - a) / q) ** 2)), 0)
    const [n, m] = [way.length - 1, p.kind === "rock" ? 64 : 96]
    const rows = way.map(({ q, t, s }) => {
      const half = p.width / 2 + p.wide + more(s)
      const [walls, rise] = [p.walls * (1 + more(s) * 0.12), p.width / 2 + p.tall + more(s) * 0.55]
      const sec = across(p.egg, half, walls, rise)
      const round = (walls + half) * 2.6
      return Array.from({ length: m + 1 }, (_, i) => {
        const [u, h] = sec(i / m)
        const v = (i / m) * round
        const flat: P3 = [q[0] + t[1] * u, h, q[1] - t[0] * u]
        const away = unit([t[1] * u, (h - walls * 0.8) * 0.9, -t[0] * u])
        const [d, k] = worn(p.kind, flat, s, v)
        return { at: add(flat, away, d * (p.kind === "vault" ? step(-0.1, 0.5, h) : 0.35 + 0.65 * step(0, 1.2, h))), k: k * (0.55 + 0.45 * step(-0.1, 0.9, h)), uv: (p.kind === "vault" ? [v, s] : [s, v]) as P2 }
      })
    })
    const cell = (u: number, v: number) => rows[Math.round(v * n)][Math.round(u * m)]
    y.of(SKIN[p.kind]).sheet(m, n, (u, v) => cell(u, v).at, (u, v) => cell(u, v).uv, (u, v) => { const c = cell(u, v); return shone(mul(flecked(p.tone as P3, p.fleck as P3 | undefined, c.at), c.k), c.at, p.lit, p.light as P3, p.dark) })
    // The floor, and what has fallen on it at the sides.
    const g = 60
    const wide = (i: number) => p.width / 2 + p.wide + more(way[i].s) + 0.5
    const floor = (u: number, v: number): P3 => { const i = Math.min(n - 1, Math.floor(u * n)); const f = u * n - i; const [a, b] = [way[i], way[i + 1]]; const [q, t] = [[lerp(a.q[0], b.q[0], f), lerp(a.q[1], b.q[1], f)], [lerp(a.t[0], b.t[0], f), lerp(a.t[1], b.t[1], f)]]; const w = lerp(-wide(i), wide(i), v); const [x, zed] = [q[0] + t[1] * w, q[1] - t[0] * w]; return [x, mud(x, zed, p.rough) - p.wet + bank(Math.abs(w) - p.width / 2 + 0.12, [x, zed]), zed] }
    for (let k = 0; k < (way[n].s - way[0].s) * p.scree * 2; k++) {
      const [i, side, off] = [Math.floor(r(0, n)), r() < 0.5 ? -1 : 1, r(0.02, p.wide + 0.25 + more(way[Math.floor(n / 2)].s))]
      const at = floor(i / n, 0.5 + (side * (p.width / 2 + off)) / wide(i) / 2)
      const size = Math.min(0.05 + off * 0.55, 0.05 + 0.36 * r() ** 4)
      stone(y.of("ctStone"), [at[0], at[1] - size * 0.35, at[2]], [size * r(0.8, 1.3), size * r(0.45, 0.8), size * r(0.7, 1.1)], shone(p.stones as P3, at, p.lit, p.light as P3, p.dark), r)
    }
    ground(y, n * 2, g, floor, (q) => shone(flecked(mudTone(q[0], q[2], q[1], p.mud as P3), p.fleck as P3 | undefined, q), q, p.lit, p.light as P3, p.dark))
    const lie = (i: number, w: number): P3 => { const { q, t } = way[i]; return [q[0] + t[1] * w, -0.008, q[1] - t[0] * w] }
    for (let i = 0; i < n; i += 4) { const j = Math.min(n, i + 4); const w = p.width / 2 + 0.3; const [a, b, c, d] = [lie(i, -w), lie(j, -w), lie(j, w), lie(i, w)]; y.of("ctPool").quad(a, b, c, d, [a[0], a[2]], [b[0], b[2]], [c[0], c[2]], [d[0], d[2]], p.water as P3) }
    for (const end of [0, 1] as const) {
      if (!p.caps[end]) continue
      const { q, t } = way[end ? n : 0]
      const back: P3 = end ? [-t[0], 0, -t[1]] : [t[0], 0, t[1]]
      const right = cross(UP, back)
      const [w, h] = [p.width / 2 + p.wide + more(way[end ? n : 0].s) + 0.6, p.walls + p.width / 2 + p.tall + 1.6]
      const face = (u: number, v: number) => { const o: P3 = add(add([q[0], -0.1, q[1]], right, lerp(-w, w, u)), UP, v * h); const [d, k] = worn(p.kind === "vault" ? "rock" : p.kind, o, u * w * 2, v * h); return { at: add(o, back, 0.12 - d * 0.8), k } }
      const [a, b] = [Math.round(w * 14), Math.round(h * 7)]
      const grid = Array.from({ length: a + 1 }, (_, i) => Array.from({ length: b + 1 }, (_, j) => { const f = face(i / a, j / b); return { at: f.at, uv: [(i / a) * w * 2, (j / b) * h] as P2, tone: shone(mul(p.tone as P3, f.k), f.at, p.lit, p.light as P3, p.dark) } }))
      skinned(y.of("ctRock"), grid, (i, j) => {
        const [x, up] = [Math.abs(lerp(-w, w, (i + 0.5) / a)), ((j + 0.5) / b) * h - 0.1]
        return !!(end && p.gap && x < p.gap[0] && up < p.gap[1] + p.gap[2] * Math.sqrt(Math.max(0, 1 - (x / p.gap[0]) ** 2)))
      })
    }
  })
})
// A chamber: the set's own oval, its rock worn back from the line, with openings where ways come in.
const ctCave = defineBuilder(z.object({
  as: held, rx: num(1, 40), rz: num(1, 40), height: num(1, 40), kind: Kind.default("rock"),
  mouths: z.array(z.object({ at: num(-360, 360), half: num(0.3, 6), walls: num(0, 6), rise: num(0.2, 6), egg: z.boolean().default(false) }).strict()).max(6).default([]),
  // Blind recesses, by bearing, half width, height of the middle and depth.
  blind: z.array(z.tuple([num(-360, 360), num(0.3, 4), num(0, 5), num(0.1, 5)])).max(6).default([]), rim: num(0, 6).default(0.6), ...soaked,
}).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [n, m] = [Math.min(520, Math.round((p.rx + p.rz) * 30)), Math.min(180, Math.max(100, Math.round(p.height * 16)))]
    const from = (a: number, b: number) => { const d = ((a - b * (Math.PI / 180) + Math.PI) % TAU + TAU) % TAU - Math.PI; return d * Math.hypot(p.rx * Math.sin(a), p.rz * Math.cos(a)) }
    const open = (a: number, h: number, more: number) => p.mouths.some((o) => { const d = Math.abs(from(a, o.at)) - more; if (o.egg) return h < o.walls ? d < o.half : (d / o.half) ** 2 + ((h - o.walls) / (o.rise + more)) ** 2 < 1; return d < o.half && h < o.walls + more + o.rise * Math.sqrt(Math.max(0, 1 - (Math.max(0, d) / o.half) ** 2)) })
    const at = (a: number, t: number) => {
      const inward = 1 - (Math.max(0, t - 0.35) / 0.65) ** 2
      const h = p.height * (t < 0.35 ? (t / 0.35) * 0.45 : 0.45 + 0.55 * Math.sin(((t - 0.35) / 0.65) * (Math.PI / 2)))
      const o: P3 = [Math.sin(a) * p.rx * inward, h - 0.05, Math.cos(a) * p.rz * inward]
      const arc = (a * (p.rx + p.rz)) / 2
      let [gs, gv] = [arc, h]
      // Water went round the mouths of the ways, and its grooves are rings about them.
      if (p.kind === "swirl") { let near = 99; for (const e of p.mouths) { const [x, q] = [from(a, e.at), h - e.walls]; const l = Math.hypot(x, q); if (l < near) [near, gs, gv] = [l, l * 1.25, Math.atan2(q, x) * 1.6] } }
      const [d, k] = worn(p.kind, o, gs, gv)
      let cut = 0
      for (const [b, w, c, deep] of p.blind) { const q = Math.hypot(from(a, b) / w, (h - c) / (h < c ? c + 0.4 : w * 1.05)); cut = Math.max(cut, deep * step(1.02, 0.86, q)) }
      // Where water has worn it, floor and wall are one curve, but at the ways out.
      const way = Math.min(...p.mouths.map((e) => Math.abs(from(a, e.at)) - e.half - 0.45), 9)
      const foot = p.kind === "swirl" ? p.rim * 1.35 * Math.max(0, 1 - h / 1.9) ** 2.3 * step(0, 0.9, way) : 0
      return { at: add(add(o, unit([Math.sin(a), 0.35 * t, Math.cos(a)]), d + cut), [Math.sin(a), 0, Math.cos(a)], -foot), k: k * (0.5 + 0.5 * step(0, 1, h)) * (1 - 0.75 * step(0, 1, cut)), uv: (p.kind === "swirl" ? [gs, gv * 1.7] : [arc, h + (1 - inward) * p.rx]) as P2 }
    }
    const grid = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => at(-(i / n) * TAU, j / m)))
    // Laid by hand rather than as one sheet, since the openings are left out of it.
    const s = y.of(SKIN[p.kind])
    const shade = (c: { at: P3; k: number }) => shone(mul(flecked(p.tone as P3, p.fleck as P3 | undefined, c.at), c.k), c.at, p.lit, p.light as P3, p.dark)
    skinned(s, grid.map((row) => row.map((c) => ({ at: c.at, uv: c.uv, tone: shade(c) }))), (i, j) => open(-((i + 0.5) / n) * TAU, (grid[i][j].at[1] + grid[i][j + 1].at[1]) / 2, 0.06))
    // The floor runs level until it is near the wall, then climbs over what has fallen, but for the ways out.
    const floor = (a: number, q: number): P3 => {
      const [x, zed] = [Math.sin(a) * p.rx * q, Math.cos(a) * p.rz * q]
      const left = (1 - q) * Math.min(p.rx, p.rz)
      const clear = Math.min(...p.mouths.map((o) => Math.abs(from(a, o.at)) - o.half + 0.35), 9)
      const foot = bank(p.rim - left, [x, zed]) * (p.kind === "swirl" ? 0.4 : 1)
      return [x, mud(x, zed, p.rough) - p.wet + foot * step(0, 0.8, clear), zed]
    }
    for (let k = 0; k < Math.PI * (p.rx + p.rz) * p.scree; k++) {
      const [a, off] = [r(0, TAU), r(0.02, p.rim + 0.3)]
      if (p.mouths.some((o) => Math.abs(from(a, o.at)) < o.half + 0.35)) continue
      const at = floor(a, 1 - (p.rim - off) / Math.min(p.rx, p.rz))
      const size = Math.min(0.05 + off * 0.55, 0.05 + 0.5 * r() ** 4)
      stone(y.of("ctStone"), [at[0], at[1] - size * 0.35, at[2]], [size * r(0.8, 1.3), size * r(0.45, 0.8), size * r(0.7, 1.1)], shone(p.stones as P3, at, p.lit, p.light as P3, p.dark), r)
    }
    // A square drawn out into a round, so that no point of it is a hub for all the rest.
    const round = (u: number, v: number): P3 => { const [a, b] = [v * 2 - 1, u * 2 - 1]; const [x, zed] = [a * Math.sqrt(1 - (b * b) / 2), b * Math.sqrt(1 - (a * a) / 2)]; return floor(Math.atan2(x, zed), Math.hypot(x, zed) * 1.1) }
    const [gz, gx] = p.rx > 8 ? [260, 200] : [180, 170]
    ground(y, gz, gx, round, (q) => shone(flecked(mudTone(q[0], q[2], q[1], p.mud as P3), p.fleck as P3 | undefined, q), q, p.lit, p.light as P3, p.dark), 0.05 * Math.max(1, p.rough * 1.6))
    const pool = (k: number): P3 => { const a = (k / 40) * TAU; return [Math.sin(a) * p.rx, -0.008, Math.cos(a) * p.rz] }
    for (let k = 0; k < 40; k++) { const [a, b] = [pool(k), pool(k + 1)]; y.of("ctPool").tri([0, -0.008, 0], a, b, [0, 0], [a[0], a[2]], [b[0], b[2]], p.water as P3) }
  })
})

// ── Laid stone ───────────────────────────────────────────────────────────────
// Stones set round an opening: a doorway's head on its legs, or a whole ring like the mouth of a drain.
function ringed(s: Soup, edge: (f: number) => { p: P2; out: P2 }, n: number, thick: number, deep: number, tone: (p: P3) => P3, r: Rand) {
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n + 0.0012, (i + 1) / n - 0.0012]
    const [k, u0, v0, lift, seed, t] = [r(0.66, 1.22), r(0, 3), r(0, 3), r(-0.03, 0.045), r(0, 50), thick * r(0.86, 1.14)]
    const ring: P2[] = [[0, -deep], [0, -0.05], [0.035, 0], [t * 0.35, 0.014], [t * 0.7, 0.014], [t - 0.035, 0], [t, -0.05], [t, -deep]]
    // Its edges are knocked off in two short steps, so a joint is a fine dark line however it is lit.
    const along = [0, 0.03, 0.1, 0.36, 0.64, 0.9, 0.97, 1]
    const way = ring.map((_, i) => ring.slice(7 - i, 7).reduce((d, c, j) => d + Math.hypot(c[0] - ring[8 - i + j][0], c[1] - ring[8 - i + j][1]), 0))
    const at = (u: number, w: number): P3 => { const j = Math.round(w * 7); const v = along[j]; const [q, f] = ring[7 - Math.round(u * 7)]; const { p, out } = edge(lerp(a, b, v)); const e = j % 7 === 0 ? 0.03 : (j + 6) % 5 === 2 ? 0.008 : 0; const g = q + (q < 0.02 ? e : q > t - 0.02 ? -e : 0) + (lumps(q * 5 + seed, v * 2) - 0.5) * 0.045; return [p[0] + out[0] * g, p[1] + out[1] * g, f + (f > -0.2 ? lift - e : 0) + (lumps(q * 6 + seed, v * 3, 4) - 0.5) * 0.035] }
    s.sheet(7, 7, at, (u, w) => [u0 + way[Math.round(u * 7)], v0 + along[Math.round(w * 7)] * 0.45], (u, w) => mul(tone(at(u, w)), k * (Math.min(w, 1 - w) < 0.05 ? 0.4 : 1) * (u < 0.1 || u > 0.9 ? 0.6 : 1)))
  }
}
// What they are bedded in: a dark band behind their faces and under their heads, so nothing shows between them.
function bedded(s: Soup, edge: (f: number) => { p: P2; out: P2 }, thick: number, deep: number, front: number, tone: P3) {
  const put = (g: number, h: number, v: number): P3 => { const { p, out } = edge(v); return [p[0] + out[0] * g, p[1] + out[1] * g, front + h] }
  s.sheet(1, 72, (u, v) => put(lerp(thick - 0.03, 0.03, u), -0.055, v), (u, v) => [u * thick, v * 6], () => tone)
  s.sheet(1, 72, (u, v) => put(0.035, lerp(-0.05, -deep, u), v), (u, v) => [u * deep, v * 6], () => tone)
}
const ctRing = defineBuilder(z.object({ half: num(0.3, 6), walls: num(0, 6), rise: num(0.2, 6), egg: z.boolean().default(false), thick: num(0.1, 1.5).default(0.4), deep: num(0.1, 4).default(1.2), n: z.number().int().min(5).max(90).default(28), tone: tint.default([0.4, 0.4, 0.4]), inner: num(0, 1).default(0.6), lip: num(0.02, 2).default(0.34) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const sec = across(p.egg, p.half, p.walls, p.rise, 0.9)
    const edge = (f: number) => { const [a, b, c] = [sec(Math.max(0, f - 0.004)), sec(f), sec(Math.min(1, f + 0.004))]; const d = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return { p: b, out: [-(c[1] - a[1]) / d, (c[0] - a[0]) / d] as P2 } }
    ringed(y.of("ctBlock"), edge, p.n, p.thick, p.deep, (q) => mul(p.tone as P3, (0.5 + 0.5 * step(0, 1.1, q[1])) * lerp(p.inner, 1, step(-p.lip, -p.lip * 0.12, q[2]))), r)
    bedded(y.of("ctBlock"), edge, p.thick, p.deep, 0, mul(p.tone as P3, 0.22))
  })
})
// A pier of laid stone, spreading at the head into the vault, its foot in the wet.
const ctPier = defineBuilder(z.object({ as: held, r: num(0.1, 3), height: num(1, 12), tone: tint.default([0.3, 0.3, 0.3]) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const s = y.of("ctBlock")
    const n = 9
    for (let i = 0; i < n; i++) {
      const [h0, h1] = [(i / n) * p.height, ((i + 1) / n) * p.height]
      const flare = (h: number) => p.r * (1 + 0.16 * step(0.7, 0, h) + 1.1 * step(p.height * 0.62, p.height, h) ** 2)
      const m = 7
      const turn = r(0, TAU)
      for (let k = 0; k < m; k++) {
        const [a0, a1, tone, seed] = [turn + (k / m) * TAU + 0.012, turn + ((k + 1) / m) * TAU - 0.012, r(0.7, 1.2), r(0, 40)]
        s.sheet(6, 5, (u, v) => { const a = lerp(a1, a0, u); const h = lerp(h0 + 0.008, h1 - 0.008, v); const rim = Math.min(u, 1 - u, v, 1 - v) < 0.05 ? 0.035 : 0; const q = flare(h) - rim + (lumps(a * 3 + seed, h * 3) - 0.5) * 0.05; return [Math.cos(a) * q, h, Math.sin(a) * q] }, (u, v) => [seed + u * 0.6, v * 0.7], (u, v) => { const h = lerp(h0, h1, v); return shone(mul(p.tone as P3, tone * (Math.min(u, 1 - u, v, 1 - v) < 0.05 ? 0.35 : 0.65 + 0.7 * lumps(u * 3 + seed, h * 2)) * (0.6 + 0.4 * step(0, 0.9, h))), [0, h, 0], [], WHITE) })
      }
    }
  })
})
// Arches thrown from pier to pier.
const ctArches = defineBuilder(z.object({ spans: z.array(z.tuple([num(-40, 40), num(-40, 40), num(-40, 40), num(-40, 40)])).max(24), spring: num(0.5, 12), rise: num(0.2, 6), thick: num(0.1, 1).default(0.36), deep: num(0.1, 2).default(0.6), tone: tint.default([0.3, 0.3, 0.3]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    for (const [x0, z0, x1, z1] of p.spans) {
      const [a, b]: [P3, P3] = [[x0, p.spring, z0], [x1, p.spring, z1]]
      const L = len(sub(b, a))
      const right = unit(sub(b, a))
      const out = cross(right, UP)
      const mid = lerp3(a, b, 0.5)
      const n = Math.max(7, Math.round(L * 2.6))
      for (let i = 0; i < n; i++) {
        const [f0, f1] = [(i / n) * Math.PI + 0.01, ((i + 1) / n) * Math.PI - 0.01]
        const [k, seed, lift] = [r(0.7, 1.2), r(0, 40), r(-0.02, 0.03)]
        const ring: P2[] = [[p.thick, p.deep / 2], [0.03, p.deep / 2], [0, p.deep / 2 - 0.03], [0, 0.03 - p.deep / 2], [0.03, -p.deep / 2], [p.thick, -p.deep / 2]]
        const at = (u: number, v: number): P3 => { const [q, f] = ring[Math.round(u * 5)]; const e = lerp(f0, f1, v); const g = q + lift + (Math.min(v, 1 - v) < 0.1 ? 0.022 : 0) + (lumps(f * 4 + seed, e * 5) - 0.5) * 0.04; return add(add(add(mid, right, -Math.cos(e) * (L / 2 + g)), UP, Math.sin(e) * (p.rise + g)), out, f) }
        y.of("ctBlock").sheet(5, 4, at, (u, v) => [seed + u * 1.3, v * 0.4], (u, v) => mul(p.tone as P3, k * (Math.min(v, 1 - v) < 0.1 ? 0.4 : 1) * (0.6 + 0.6 * lumps(u * 3 + seed, v * 2))))
      }
    }
  })
})

// ── What lies about ──────────────────────────────────────────────────────────
// One broken stone, sitting in the mud at `o`.
function stone(s: Soup, o: P3, size: P3, tone: P3, r: Rand) {
  const [seed, turn, k] = [r(0, 90), r(0, TAU), r(0.6, 1.3)]
  const [c, d] = [Math.cos(turn), Math.sin(turn)]
  const at = (u: number, v: number): P3 => {
    const [a, b] = [-u * TAU, (v - 0.5) * Math.PI]
    const n: P3 = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]
    // Squared off by the way it broke.
    const g = 1 / Math.max(Math.abs(n[0]) * 0.98, Math.abs(n[1]) * 1.05, Math.abs(n[2]), 0.72) * (0.74 + 0.42 * lumps(n[0] * 1.7 + seed, n[1] * 1.7, n[2] * 1.7) + (size[0] > 0.22 ? 0.16 * (crest(n[0] * 3.1 + seed, n[1] * 3.1, n[2] * 3.1) - 0.6) : 0))
    const q: P3 = [n[0] * g * size[0], n[1] * g * size[1], n[2] * g * size[2]]
    return [o[0] + q[0] * c - q[2] * d, o[1] + q[1] + size[1] * 0.45, o[2] + q[0] * d + q[2] * c]
  }
  const [nu, nv] = size[0] > 0.22 ? [18, 11] : [9, 6]
  s.sheet(nu, nv, at, (u, v) => [seed + u * size[0] * 4, v * size[1] * 3], (u, v) => mul(tone, k * (0.35 + 0.75 * v) * (0.7 + 0.6 * lumps(u * 6 + seed, v * 4))))
}
// A piece split off the rock: flat faces and hard edges.
function shard(s: Soup, o: P3, size: P3, tone: P3, r: Rand) {
  const [nu, nv] = size[0] > 0.2 ? [12, 7] : [7, 4]
  const [turn, tip] = [r(0, TAU), r(-0.4, 0.4)]
  const [c, d, e, f] = [Math.cos(turn), Math.sin(turn), Math.cos(tip), Math.sin(tip)]
  const cuts = Array.from({ length: 12 }, () => { const [a, b] = [r(0, TAU), r(-1, 1)]; const q = Math.sqrt(1 - b * b); return { n: [Math.cos(a) * q, b, Math.sin(a) * q] as P3, k: r(0.5, 0.92) } })
  const at = (i: number, j: number): P3 => {
    const [a, b] = [(-(i % nu) / nu) * TAU, (j / nv - 0.5) * Math.PI]
    const n: P3 = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]
    let g = 1.25
    for (const cut of cuts) { const q = n[0] * cut.n[0] + n[1] * cut.n[1] + n[2] * cut.n[2]; if (q > 0.05) g = Math.min(g, cut.k / q) }
    const [x, y, zed] = [n[0] * g * size[0], n[1] * g * size[1], n[2] * g * size[2]]
    const [p, h] = [x * e - y * f, x * f + y * e]
    return [o[0] + p * c - zed * d, o[1] + h + size[1] * 0.4, o[2] + p * d + zed * c]
  }
  const [k, u0] = [r(0.6, 1.25), r(0, 20)]
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const [p, q, t, w] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
    const n = unit(cross(sub(j ? q : t, p), sub(w, p)))
    const shade = mul(tone, k * (0.45 + 0.4 * n[1] + 0.35 * lumps(n[0] * 3 + u0, n[1] * 3, n[2] * 3)) * (0.55 + 0.45 * (j / nv)))
    const [ax, ay, az] = n.map(Math.abs)
    const uv = (g: P3): P2 => (ay > ax && ay > az ? [u0 + g[0], g[2]] : ax > az ? [u0 + g[2], g[1]] : [u0 + g[0], g[1]])
    if (!j) s.tri(p, t, w, uv(p), uv(t), uv(w), shade)
    else if (j === nv - 1) s.tri(p, q, w, uv(p), uv(q), uv(w), shade)
    else s.quad(p, q, t, w, uv(p), uv(q), uv(t), uv(w), shade)
  }
}
const ctRubble = defineBuilder(z.object({
  // How much of it is split rock and not worn stones, and how thick it lies for its width.
  split: num(0, 1).default(0), flat: num(0.1, 2).default(1),
  // Heaps: where, how far each way, how many stones, and the size of the largest.
  heaps: z.array(z.tuple([num(-60, 60), num(-60, 60), num(0, 20), num(0, 20), z.number().int().min(1).max(260), num(0.02, 1.4)])).max(60),
  // Flat broken slabs sunk in the floor, low enough to walk over: where, how far each way, how many, and the largest.
  slabs: z.array(z.tuple([num(-60, 60), num(-60, 60), num(0, 20), num(0, 20), z.number().int().min(1).max(600), num(0.02, 1.4)])).max(12).default([]),
  // Ground kept clear of anything over a hand high: x, z and radius, or a way by its two ends and half width.
  clear: z.array(z.tuple([num(-60, 60), num(-60, 60), num(0, 10)])).max(40).default([]), ways: z.array(z.tuple([num(-60, 60), num(-60, 60), num(-60, 60), num(-60, 60), num(0, 10)])).max(20).default([]), tone: tint.default([0.3, 0.3, 0.3]),
}).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const s = y.of("ctStone")
    const off = (x: number, zed: number) => {
      let d = 9
      for (const [a, b, q] of p.clear) d = Math.min(d, Math.hypot(x - a, zed - b) - q)
      for (const [x0, z0, x1, z1, q] of p.ways) { const [dx, dz] = [x1 - x0, z1 - z0]; const f = Math.max(0, Math.min(1, ((x - x0) * dx + (zed - z0) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - x0 - dx * f, zed - z0 - dz * f) - q) }
      return d
    }
    for (const [x, zed, rx, rz, n, big] of p.slabs) for (let i = 0; i < n; i++) {
      const [a, e] = [r(0, TAU), Math.sqrt(r(0, 1))]
      const [px, pz] = [x + Math.cos(a) * rx * e, zed + Math.sin(a) * rz * e]
      // They lie in drifts, with bare ground between.
      if (lumps(px * 0.5 + 3, pz * 0.5, 9) < r(0.36, 0.62)) continue
      const k = big * (0.2 + 0.8 * r(0, 1) ** 2.2)
      shard(s, [px, r(-0.035, 0.012), pz], [k * r(0.7, 1.3), r(0.045, 0.075), k * r(0.5, 1)], p.tone as P3, r)
    }
    for (const [x, zed, rx, rz, n, big] of p.heaps) for (let i = 0; i < n; i++) {
      const [a, e] = [r(0, TAU), r(0, 1) ** 0.75]
      const [px, pz] = [x + Math.cos(a) * rx * e, zed + Math.sin(a) * rz * e]
      let k = big * (0.16 + 0.84 * r(0, 1) ** 3)
      const room = off(px, pz)
      if (room < k * 1.2) k = Math.min(k, 0.05 + Math.max(0, room) * 0.5)
      const up = Math.max(0, 1 - e) * big * 0.5 * step(0, 0.5, room) * (1 - 0.85 * step(0.12, 0.3, k)) - 0.42 * k * step(0.12, 0.3, k)
      const lay = p.split && r() < p.split ? shard : stone
      lay(s, [px, up + r(-0.3, 0.05) * k + (room > 0.2 ? bank(Math.min(0.5, room), [px, pz]) * 0.4 : 0), pz], [k * r(0.7, 1.25), k * r(0.4, 0.8) * p.flat, k * r(0.6, 1.1)], p.tone as P3, r)
    }
  })
})
// A pan of black iron on the wall, thick with old wax, and the stubs that burn in it.
const ctSconce = defineBuilder(z.object({ n: z.number().int().min(1).max(12).default(6) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const [iron, wax] = [y.of("wyrmIron"), y.of("wyrmWax")]
    turned(iron, [0, -0.1, 0], [[0.07, 0], [0.074, 0.014], [0.03, 0.03], [0, 0.034]], WHITE, { sides: 12, axis: Z })
    tube(iron, curve([[0, -0.1, 0.01], [0, -0.17, 0.09], [0, -0.13, 0.17], [0, -0.012, 0.17]], 12), 0.012, WHITE, { sides: 6 })
    const pan = Array.from({ length: 17 }, (_, i): P3 => { const a = lerp(-1.35, 1.35, i / 16); return [Math.sin(a) * 0.26, 0, 0.06 + Math.cos(a) * 0.13] })
    tube(iron, pan, [0.05, 0.01], WHITE, { sides: 8 })
    for (let i = 0; i < p.n; i++) {
      const f = (i + 0.5) / p.n
      const o = pan[Math.round(f * 16)]
      const [h, w] = [r(0.05, 0.2), r(0.017, 0.026)]
      turned(wax, [o[0], 0.008, o[2]], [[w * 1.7, 0], [w * 1.3, 0.012], [w, 0.03], [w * 0.96, h], [w * 0.6, h - 0.006], [0, h - 0.01]], mul([0.5, 0.36, 0.19], r(0.6, 1.1)), { sides: 10 })
      for (let k = 0; k < 3; k++) { const a = r(-1.4, 1.4); tube(wax, [[o[0] + Math.sin(a) * w * 1.6, 0.006, o[2] + Math.cos(a) * w * 1.6], [o[0] + Math.sin(a) * w * 2.2, -r(0.02, 0.12), o[2] + Math.cos(a) * w * 2.1]], (e) => 0.0065 * (1.2 - 0.7 * e), [0.42, 0.3, 0.16], { sides: 5 }) }
      flame(ctx, [o[0], h + 0.012, o[2]], r(0.055, 0.1), i % 3 === 1 ? 0.62 : 0)
    }
    glowOn(ctx, [0, 0.13, 0.16], Z, 1.5, "bcGlow")
  })
})
// A keg of powder, on its end in the wet or lying across two others.
const ctKeg = defineBuilder(z.object({ as: held, r: num(0.1, 1.5), h: num(0.2, 3), lying: z.boolean().default(false), tone: tint.default([0.8, 0.66, 0.5]) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const [R, H] = [p.r, p.h]
    const [o, axis]: [P3, P3] = p.lying ? [[0, R, -H / 2], Z] : [[0, 0, 0], UP]
    const tone = mul(p.tone as P3, r(0.8, 1.15))
    cask(unbound(y), o, R, H, r, { axis, tone, staves: 20 })
    hoops(y, o, axis, R, H, r)
    for (const f of p.lying ? [0.045, 0.955] : [0.955]) turned(y.of("wyrmPlanks"), add(o, axis, H * f), f < 0.5 ? [[0, 0], [R * 0.85, 0.001]] : [[R * 0.85, 0], [0, 0.001]], (_, a) => mul(tone, 1.15 * (Math.abs(((Math.cos(a * TAU) * 3.5) % 1 + 1) % 1 - 0.5) > 0.45 ? 0.4 : 1)), { sides: 40, axis })
    if (!p.lying) {
      // Its bung is out, and the black grain has run down from it.
      turned(y.of("bcGoods"), [R * 0.2, H * 0.956, R * 0.1], [[0.05, 0], [0.03, 0.012], [0, 0.02]], [0.012, 0.012, 0.014], { sides: 10 })
      for (let i = 0; i < 9; i++) { const a = r(0, TAU); const q = R + r(0.02, 0.22); turned(y.of("bcGoods"), [Math.cos(a) * q, 0.0, Math.sin(a) * q], [[r(0.03, 0.1), 0], [0.02, 0.012], [0, 0.016]], [0.01, 0.01, 0.012], { sides: 8 }) }
    }
  })
})
// A crate of rough boards, battened at its corners, and a smaller one on it where the set stacks them.
const ctCrate = defineBuilder(z.object({ as: held, size: num(0.2, 3), stack: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y, r) => {
    const wood = y.of("wyrmPlanks")
    const box = (o: P3, k: number, turn: number) => {
      const [c, d] = [Math.cos(turn), Math.sin(turn)]
      const at = (x: number, h: number, f: number): P3 => [o[0] + x * c + f * d, o[1] + h, o[2] - x * d + f * c]
      const way = (x: number, f: number): P3 => [x * c + f * d, 0, -x * d + f * c]
      const e = k / 2
      for (const [x, f] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const side = (a: number, h: number, out = 0): P3 => at(x * (e - 0.012 + out) + (f ? a * f : 0), h, f * (e - 0.012 + out) + (x ? -a * x : 0))
        for (let i = 0; i < 5; i++) board(wood, side(-e + 0.02, k * (i + 0.5) / 5), side(e - 0.02, k * (i + 0.5) / 5), k / 5 - 0.008, 0.022, way(x, f), [0.6, 0.5, 0.36], r)
        for (const q of both) board(wood, side(q * (e - 0.05), 0.01, 0.02), side(q * (e - 0.05), k - 0.01, 0.02), 0.085, 0.026, way(x, f), [0.44, 0.36, 0.26], r)
      }
      for (let i = 0; i < 5; i++) board(wood, at(-e, k + 0.008, -e + (k * (i + 0.5)) / 5), at(e, k + 0.008, -e + (k * (i + 0.5)) / 5), k / 5 - 0.008, 0.024, UP, [0.66, 0.55, 0.4], r)
    }
    box([0, 0, 0], p.size, 0)
    if (p.stack) box([0.03, p.size + 0.02, -0.02], p.size * 0.74, 0.5)
  })
})
// A length of slow match laid across the floor, tarred, with the fire at the end of it.
const ctFuse = defineBuilder(z.object({ path: z.array(vec2).min(2).max(40), burning: z.boolean().default(true) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const pts = (p.path as P2[]).flatMap((a, i, all): P3[] => { const b = all[i + 1]; if (!b) return [[a[0], 0.022, a[1]]]; const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.22)); return Array.from({ length: n }, (_, k): P3 => { const f = k / n; const w = k ? 0.05 : 0; return [lerp(a[0], b[0], f) + r(-w, w), 0.02 + r(0, 0.012), lerp(a[1], b[1], f) + r(-w, w)] }) })
    tube(y.of("bcRope"), curve(pts, pts.length * 3), 0.013, (f) => mul([0.42, 0.33, 0.22], 0.7 + 0.5 * Math.abs(Math.sin(f * 900))), { sides: 6 })
    if (!p.burning) return
    const [x, , zed] = pts[pts.length - 1]
    for (let i = 0; i < 4; i++) flame(ctx, [x + r(-0.02, 0.02), 0.03, zed + r(-0.02, 0.02)], r(0.05, 0.11), i ? 0 : 0.9)
  })
})
// A lantern of iron and horn on the ground.
const ctLantern = defineBuilder(z.object({ as: held, k: num(0.3, 3).default(1) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  yard(ctx, (y) => {
    const [iron, k] = [y.of("wyrmIron"), p.k]
    turned(iron, [0, 0, 0], ([[0, 0], [0.1, 0], [0.105, 0.02], [0.085, 0.035], [0, 0.036]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), WHITE, { sides: 18 })
    turned(iron, [0, 0.235 * k, 0], ([[0.092, 0], [0.1, 0.012], [0.07, 0.055], [0.035, 0.085], [0.03, 0.11], [0, 0.115]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), WHITE, { sides: 18 })
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; tube(iron, [[Math.cos(a) * 0.086 * k, 0.03 * k, Math.sin(a) * 0.086 * k], [Math.cos(a) * 0.086 * k, 0.24 * k, Math.sin(a) * 0.086 * k]], 0.006 * k, WHITE, { sides: 5 }) }
    tube(iron, Array.from({ length: 13 }, (_, i): P3 => { const a = (i / 12) * Math.PI; return [Math.cos(a) * 0.07 * k, (0.33 + Math.sin(a) * 0.1) * k, 0] }), 0.005 * k, WHITE, { sides: 5 })
    turned(y.of("wyrmWax"), [0, 0.036 * k, 0], [[0.026 * k, 0], [0.026 * k, 0.07 * k], [0, 0.074 * k]], [0.9, 0.7, 0.45], { sides: 10 })
    flame(ctx, [0, 0.11 * k, 0], 0.07 * k, 0.85)
  })
})
// Roots and rusted chain let down through the crown of a vault. Each hangs from [x, height, z] by its own length.
const ctHangings = defineBuilder(z.object({ from: z.array(z.tuple([num(-60, 60), num(0, 20), num(-60, 60), num(0.1, 6)])).max(60), tone: tint.default([0.12, 0.1, 0.07]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    for (const [x, h, zed, L] of p.from) for (let i = 0; i < 9; i++) {
      const [a, b, l] = [r(-0.34, 0.34), r(-0.34, 0.34), L * r(0.25, 1.15)]
      tube(y.of("ctStone"), curve([[x + a, h + 0.3, zed + b], [x + a * 1.6 + r(-0.05, 0.05), h - l * 0.4, zed + b * 1.4], [x + a * 0.8 + r(-0.12, 0.12), h - l * 0.75, zed + b + r(-0.1, 0.1)], [x + a * 1.2 + r(-0.16, 0.16), h - l, zed + b * 1.5]], 9), (f) => (i < 2 ? 0.014 : 0.0075) * (1.25 - f), mul(p.tone as P3, r(0.5, 1.1)), { sides: 5 })
    }
  })
})
// Crystals that have grown out of the rock, and the signs cut round them that woke them.
const ctCrystals = defineBuilder(z.object({ size: num(0.1, 3).default(1), n: z.number().int().min(1).max(30).default(11) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    for (let i = 0; i < p.n; i++) {
      const a = r(0, TAU)
      const e = r(0, 0.2) * p.size
      const d = unit([Math.cos(a) * r(0.15, 0.9), Math.sin(a) * r(0.15, 0.9), 0.9])
      const [L, w] = [p.size * r(0.2, 0.56), p.size * r(0.036, 0.078)]
      const [o, right] = [[Math.cos(a) * e, Math.sin(a) * e, -0.12] as P3, unit(cross(d, UP))]
      const up = cross(right, d)
      const spin = r(0, TAU)
      const at = (k: number, q: number, f: number): P3 => add(add(add(o, d, L * f), right, Math.cos(spin + (k / 6) * TAU) * w * q), up, Math.sin(spin + (k / 6) * TAU) * w * q)
      const [tip, cut] = [r(0.7, 0.84), r(0.05, 0.3)]
      for (let k = 0; k < 6; k++) {
        const g = r(0.35, 1.5)
        const face = y.of((k + i) % 3 ? "ctCrystal" : "ctCrystalDeep")
        face.quad(at(k + 1, 0.85, 0), at(k, 0.85, 0), at(k, 1, tip), at(k + 1, 1, tip), [0, 0], [0.05, 0], [0.05, L], [0, L], mul([0.3, 0.85, 1], g * (k % 2 ? 0.45 : 1.1)))
        const end = y.of((k + i) % 2 ? "ctCrystalPale" : "ctCrystalDeep")
        end.quad(at(k + 1, 1, tip), at(k, 1, tip), at(k, cut, 1), at(k + 1, cut, 1), [0, 0], [0.05, 0], [0.04, 0.05], [0.01, 0.05], mul([0.8, 1.2, 1.25], g * 1.4))
        end.tri(at(k + 1, cut, 1), at(k, cut, 1), add(o, d, L * 1.004), [0, 0], [0.05, 0], [0.02, 0.02], mul([0.8, 1.2, 1.25], g * 1.4))
      }
    }
    for (let i = 0; i < 9; i++) sign(y.of("ctRune"), add([0, 0, 0.035], [Math.cos((i / 9) * TAU), Math.sin((i / 9) * TAU), 0], 0.46 * p.size), X, UP, 0.075 * p.size, r, 0.0055)
    glowOn(ctx, [0, 0, 0.12], Z, 2.1 * p.size, "ctColdGlow")
  })
})
// One sign: a stave and two or three strokes off it.
function sign(s: Soup, o: P3, right: P3, up: P3, k: number, r: Rand, w = 0.007) {
  const at = (x: number, h: number): P3 => add(add(o, right, x * k), up, h * k)
  const stroke = (a: P2, b: P2) => tube(s, [at(...a), at(...b)], w, WHITE, { sides: 4 })
  stroke([0, -1], [0, 1])
  const ends = [[-0.7, 0.9], [0.7, 0.9], [0.7, 0.1], [-0.7, -0.2], [0.65, -0.8], [-0.6, -0.9]] as P2[]
  const first = Math.floor(r(0, 6))
  for (let i = 0; i < 2 + (r() < 0.5 ? 1 : 0); i++) stroke([0, [0.3, 0.8, -0.3][i]], ends[(first + i * 2) % 6])
}
// The sealed door: black iron on its stone, and burning in it the seal that keeps it shut.
const ctDoor = defineBuilder(z.object({ width: num(0.5, 5).default(1.9), height: num(1, 8).default(2.7), tone: tint.default([0.4, 0.4, 0.4]), bare: z.boolean().default(false), spill: num(0, 6).default(0) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    const [half, H] = [p.width / 2, p.height]
    const walls = H - half * 0.95
    const sec = across(false, half, walls, half * 0.95)
    const top = (x: number) => walls + half * 0.95 * Math.sqrt(Math.max(0, 1 - (x / half) ** 2))
    const iron = y.of("ctIron")
    // Boards of black oak, charred and pitted by what burns on them, under three straps of iron.
    const seam = (x: number) => { const b = (x + half) / 0.21; return Math.abs(b - Math.round(b)) * 0.21 }
    y.of("wyrmPlanks").sheet(108, 70, (u, v) => { const x = lerp(-half, half, u); const h = v * top(x); return [x, h, (lumps(x * 9, h * 2.4, 3) - 0.5) * 0.016 - 0.02 * step(0.016, 0.002, seam(x)) - 0.012 * step(0.6, 0.75, lumps(x * 16, h * 11, 5))] }, (u, v) => { const x = lerp(-half, half, u); return [x + Math.floor((x + half) / 0.21) * 0.37, v * top(x)] }, (u, v) => { const x = lerp(-half, half, u); return mul([0.1, 0.066, 0.046], (0.3 + 1 * lumps(x * 8 + Math.floor((x + half) / 0.21) * 3, v * 2.2, 3)) * (0.22 + 0.78 * step(0.002, 0.016, seam(x))) * (0.25 + 0.75 * step(0, 0.3, Math.min(u, 1 - u)))) })
    for (const h of [0.34, 1.02, 1.7]) { iron.quad([-half, h - 0.06, 0.035], [half, h - 0.06, 0.035], [half, h + 0.06, 0.035], [-half, h + 0.06, 0.035], [0, 0], [half * 2, 0], [half * 2, 0.12], [0, 0.12], [0.24, 0.21, 0.2]); for (let i = 0; i < 9; i++) turned(iron, [lerp(-half + 0.1, half - 0.1, i / 8), h, 0.036], [[0.03, 0], [0.026, 0.012], [0, 0.022]], [0.4, 0.36, 0.34], { sides: 10, axis: Z }) }
    // A door that has lost its seal is only its iron, seen from both sides.
    if (p.bare) { iron.sheet(8, 12, (u, v) => { const x = lerp(half, -half, u); return [x, v * top(x), -0.05] }, (u, v) => [u * half * 2, v * H], () => [0.4, 0.37, 0.36]); return }
    // The seal: rings one within another, chords thrown across them, and signs between.
    // It burns hottest at the middle ring, and what lies outside that is only red hot.
    const heat = (h: number, x: number, w = 1) => { const d = Math.hypot(x, (h - 1.42) * 0.8) / w + r(-0.07, 0.07); return y.of(d < 0.24 ? "ctCore" : d < 0.46 ? "ctSigil" : d < 0.74 ? "ctEmber" : "ctCoal") }
    const pen = (w: number) => { const [a, b] = [r(0, 30), r(1.2, 3)]; return (f: number) => w * (0.25 + 1.35 * lumps(f * b + a, 3) ** 1.3) }
    const inside = (x: number, h: number) => Math.abs(x) < half - 0.08 && h > 0.08 && h < top(x) - 0.07
    // Drawn by hand, so nothing in it is quite straight. A line is whole from end to end, and only its heat changes.
    const line = (a: P2, b: P2, w = 0.004) => {
      if (!inside(...a) || !inside(...b)) return
      const [dx, dh, bow, thick] = [b[0] - a[0], b[1] - a[1], r(-0.09, 0.09), w * r(0.6, 1.05)]
      const on = (f: number): P3 => { const q = Math.sin(f * Math.PI) * bow; return [lerp(a[0], b[0], f) - dh * q, lerp(a[1], b[1], f) + dx * q, 0.068] }
      for (let k = 0; k < 3; k++) { const mid = on((k + 0.5) / 3); if (r() < 0.1) continue; tube(heat(mid[1], mid[0]), [0, 1, 2, 3].map((i) => on((k + i / 3) / 3)), pen(thick * 1.25), WHITE, { sides: 4, caps: false }) }
    }
    const round = (c: P2, R: number, w: number, squash = 1, lean = 0) => {
      const [wave, turn, thick] = [r(0.004, 0.014), r(0, TAU), w * r(0.7, 1)]
      const on = (i: number): P3 => { const e = (i / 48) * TAU; const q = R * (1 + wave * Math.sin(e * 3 + turn)); const [a, b] = [Math.cos(e) * q, Math.sin(e) * q * squash]; return [c[0] + a * Math.cos(lean) - b * Math.sin(lean), c[1] + a * Math.sin(lean) + b * Math.cos(lean), 0.07] }
      for (let k = 0; k < 12; k++) { const pts = [0, 1, 2, 3, 4].map((i) => on(k * 4 + i)); if (r() > 0.13 && pts.every((q) => inside(q[0], q[1]))) tube(heat(pts[2][1], pts[2][0]), pts, pen(thick * 1.3), WHITE, { sides: 5, caps: false }) }
    }
    const star = (c: P2, R: number, n: number, skip: number, turn: number, w = 0.004) => { for (let i = 0; i < n; i++) { const [a, b] = [turn + (i / n) * TAU, turn + ((i + skip) / n) * TAU]; line([c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R], [c[0] + Math.cos(b) * R, c[1] + Math.sin(b) * R], w) } }
    const rings: [P2, number, number, number][] = [[[0, 1.42], 0.56, 7, 3], [[0, 2.02], 0.36, 5, 2], [[0, 0.74], 0.38, 6, 2]]
    for (const [c, R, n, skip] of rings) {
      round(c, R, 0.007); round(c, R * 0.86, 0.004); round(c, R * 0.46, 0.0055); round(c, R * 0.17, 0.007)
      star(c, R * 0.86, n, skip, Math.PI / 2, 0.005); star(c, R * 0.86, n + 4, skip + 2, r(0, 3)); star(c, R * 0.46, 3, 1, Math.PI / 2); star(c, R * 0.46, 3, 1, -Math.PI / 2)
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; sign(heat(c[1], c[0]), [c[0] + Math.cos(a) * R * 0.93, c[1] + Math.sin(a) * R * 0.93, 0.068], [-Math.sin(a), Math.cos(a), 0], [Math.cos(a), Math.sin(a), 0], R * 0.055, r, 0.0035) }
    }
    // Loose strokes, as if whoever drew it had been in a hurry at the last.
    for (let i = 0; i < 110; i++) { const [x, h, a, l] = [r(-0.5, 0.5), 1.42 + r(-1, 1) * r(0.05, 1.05), r(0, TAU), r(0.05, 0.5)]; line([x, h], [x + Math.cos(a) * l, h + Math.sin(a) * l], r(0.0016, 0.0032)) }
    for (let i = 0; i < 20; i++) round([r(-0.24, 0.24), 1.42 + r(-1, 1) * r(0.1, 0.85)], r(0.12, 0.52), r(0.002, 0.0038), r(0.45, 1), r(0, 3))
    for (const i of both) for (let k = 0; k < 9; k++) sign(y.of("ctEmber"), [i * (half - 0.14), 0.3 + k * 0.17, 0.066], X, UP, 0.05, r, 0.0045)
    for (const [h, w, f] of [[1.42, 1.5, 0.02], [1.9, 1, 0.02], [0.84, 1, 0.02], [1.3, 2.6, 0.4], [0.1, 1.9, 0.12], [0.06, 1.2, 0.3]]) glowOn(ctx, [0, h, 0.04], Z, w, "ctHotGlow", f)
    for (const [h, w, f] of [[1.42, 1.1, 0.03], [1.42, 0.62, 0.04], [0.9, 0.7, 0.03]]) glowOn(ctx, [0, h, 0.04], Z, w, "ctCoreGlow", f)
    // Light runs out under it, and down the wet floor in broken streaks.
    if (p.spill) for (let i = 0; i < 26; i++) { const x = r(-half, half) * 0.92; const [w, a, b, lean] = [r(0.03, 0.2), r(0.12, 0.5), r(0.5, 1) ** 1.6 * p.spill, r(-0.12, 0.12) + x * 0.22]; y.of("ctSpill").sheet(6, 1, (u, v) => { const f = lerp(a, b, u); return [x + lean * f + (v - 0.5) * w * (0.35 + Math.sin(Math.PI * Math.min(0.96, u + 0.06))) + 0.03 * Math.sin(f * 9 + i), 0.075 + 0.012 * (i % 5), f] }, (u, v) => [(i * 0.37) % 1 + u * 0.05, 0.06 + 0.88 * v], () => WHITE) }
    y.of("ctSigil").quad([-half + 0.1, 0.052, 0.2], [half - 0.1, 0.052, 0.2], [half - 0.04, 0.056, 0.04], [-half + 0.04, 0.056, 0.04], [0, 0], [1, 0], [1, 0.1], [0, 0.1], [0.8, 0.8, 0.8])
    // The stones it hangs in, two deep.
    const edge = (g: number) => (f: number) => { const [a, b, c] = [sec(Math.max(0, f - 0.004)), sec(f), sec(Math.min(1, f + 0.004))]; const d = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; const out: P2 = [-(c[1] - a[1]) / d, (c[0] - a[0]) / d]; return { p: [b[0] + out[0] * g, b[1] + out[1] * g] as P2, out } }
    const b: Soup = y.of("ctBlock")
    // Their inner faces take the fire of the seal.
    const near = (q: P3): P3 => { const k = Math.exp(-(((Math.abs(q[0]) - half) / 0.3) ** 2)) * step(0.62, 0.1, q[2]) * (q[1] < H + 0.2 ? 1 : 0.6); return [p.tone[0] * (1 + 1.5 * k), p.tone[1] * (1 + 1.05 * k), p.tone[2] * (1 + 0.1 * k)] }
    const set = (g: number, thick: number, deep: number, front: number, n: number, dim = 1) => ringed({ sheet: (nu: number, nv: number, at: (u: number, v: number) => P3, uv: (u: number, v: number) => P2, c: (u: number, v: number) => P3) => b.sheet(nu, nv, (u, v) => add(at(u, v), Z, front), uv, c) } as unknown as Soup, edge(g), n, thick, deep, (q) => mul(near(q), dim * (0.6 + 0.4 * step(0, 0.8, q[1]))), r)
    set(0, 0.17, 0.5, 0.42, 25)
    set(0.16, 0.36, 0.7, 0.56, 19, 0.66)
    bedded(b, edge(0), 0.17, 0.5, 0.42, mul(p.tone as P3, 0.2))
    bedded(b, edge(0.16), 0.36, 0.7, 0.56, mul(p.tone as P3, 0.2))
    rough(b, [0, -0.04, 0.3], X, half * 2 + 0.5, 0.075, 0.62, mul(p.tone as P3, 0.9), r)
  })
})
// Low worn slabs that go up into the light, one behind another.
const ctSteps = defineBuilder(z.object({ width: num(0.5, 6), long: num(0.5, 20), n: z.number().int().min(1).max(30), rise: num(0, 0.4).default(0.02), tone: tint.default([0.4, 0.4, 0.4]) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    for (let i = 0; i < p.n; i++) for (let k = 0; k < 3; k++) rough(y.of("ctBlock"), [((k - 1) * p.width) / 3 + r(-0.02, 0.02), -0.14 + i * p.rise, -(i + 0.5) * (p.long / p.n)], X, p.width / 3 - 0.012, 0.15 + (k === 1 ? -0.012 : 0), p.long / p.n - 0.014, p.tone as P3, r, { round: 0.03, bump: 0.012 })
  })
})
// Light with nothing in it: discs that face the way out, one behind another, for a far mouth full of mist.
const ctGlow = defineBuilder(z.object({ size: num(0.2, 30), n: z.number().int().min(1).max(8).default(3), gap: num(0, 6).default(0.8), cold: z.enum(["ctFarGlow", "ctColdGlow", "ctHotGlow", "bcGlow"]).default("ctFarGlow") }).strict(), (ctx: BuildCtx, p) => {
  for (let i = 0; i < p.n; i++) glowOn(ctx, [0, 0, 0], Z, p.size * (1 - 0.22 * i), p.cold, i * p.gap)
})
// Streaks of lit mist, each a short arc about the middle of the way, deeper ones smaller. It faces the way out.
const ctSwirl = defineBuilder(z.object({ half: num(0.3, 6), deep: num(0.2, 30), n: z.number().int().min(1).max(300).default(90), loose: z.boolean().default(false) }).strict(), (ctx, p) => {
  yard(ctx, (y, r) => {
    for (let i = 0; i < p.n; i++) {
      const back = r(0, 1)
      const R = p.half * r(0.28, 0.98) * (1 - 0.12 * back)
      const [a0, long, w, wind] = p.loose ? [r(0, TAU), r(0.6, 2.1), p.half * r(0.05, 0.34), r(0.05, 0.4) * p.half] : [r(0, TAU), r(0.6, 2.7), p.half * r(0.025, 0.15), r(0.02, 0.22) * p.half]
      // More of it, and brighter, over the head of the way than under foot.
      if (Math.sin(a0 + long / 2) < (p.loose ? r(-0.7, 0.85) : r(-1.1, 0.5))) continue
      const o = r(0, 1)
      // Loose arcs go round no one middle.
      const [cx, cy] = p.loose ? [r(-0.24, 0.24) * p.half * (0.3 + back), r(-0.1, 0.3) * p.half * (0.3 + back)] : [0, 0]
      y.of(R > p.half * 0.62 ? "ctSwirlRim" : "ctSwirl").sheet(18, 1, (u, v) => { const a = a0 + u * long; const q = R - wind * u + (v - 0.5) * w * Math.sin(Math.PI * u) ** 0.7; return [cx + Math.cos(a) * q * 0.97, cy + Math.sin(a) * q * 1.04, -back * p.deep - 0.4 * u] }, (u, v) => [o + u * 0.16, 0.04 + 0.92 * v], () => WHITE)
    }
  })
})
export const BLACKTHORN_CATACOMBS = { ctSwirl, ctBore, ctCave, ctRing, ctPier, ctArches, ctRubble, ctSconce, ctKeg, ctCrate, ctFuse, ctLantern, ctHangings, ctCrystals, ctDoor, ctSteps, ctGlow }
