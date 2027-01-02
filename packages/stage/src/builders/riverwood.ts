import * as THREE from "three"
import { z } from "zod"
import { STACK } from "../materials/pile"
import { createRand, type Rand } from "../kit/rng"
import { add, grey, lerp, lerp3, mul, type P2, type P3, sub, unit, UP } from "./fair"
import { along, furrow, type Limb, limbOf as anyLimb, netOf, type Net, skin as barkOf } from "./temple-oaks"
import { defineBuilder, num, size, vec2 } from "./types"
import { held, hold, offTrail, seen } from "./wild"
import { noise3 } from "./wilds"
import { clamp01, cross, curve, len, type Soup, step as ss, tube, Yard } from "./wyrmhall-kit"

// The Valkarr beside the river at first light, where Covert Cargo ends: a floor of deep moss in mounds, and old oaks whose
// trunk, roots and the feet of whose boughs are one carved body (temple-oaks.ts draws the net). Moss is laid in layers
// (materials/pile.ts) over the ground, over the roots and along the tops of the boughs. All of it stands on the same rises
// and the same two banks, which `Land` describes. Textures: scripts/stage-textures-riverside.mjs. Dressed by
// asset-library/alternatives/valkarr-riverside.ts.

const TAU = Math.PI * 2
const ring = z.tuple([num(-200, 200), num(-200, 200), num(0, 60)])

// ── The lie of the land ──────────────────────────────────────────────────────
// `near` and `far` are the two waterlines as [x, z], from -z to +z, with the river between them. `feet` are mounds
// [x, z, across, high], most of them under a tree. Inside the rings of `still` the ground is kept low for whoever stands
// there, and along `walk` nearly so.
export const land = z.object({
  near: z.array(vec2).min(2).max(40), far: z.array(vec2).min(2).max(40), water: num(-3, 0).default(-0.62),
  feet: z.array(z.tuple([num(-200, 200), num(-200, 200), num(0.1, 20), num(-2, 4)])).max(60).default([]),
  still: z.array(ring).max(20).default([]), walk: z.array(vec2).min(2).max(20),
}).strict()
export type Land = z.output<typeof land>
export type Lie = {
  height: (x: number, zed: number) => number
  // Metres in from the nearer waterline, below 0 over the water. 1 and -1 say which bank.
  inland: (x: number, zed: number) => number
  // 0 in the hollows between the mounds of moss, 1 on their tops.
  mound: (x: number, zed: number) => number
  offWalk: (x: number, zed: number) => number
  // `h` is the height there, for whoever has it already.
  slope: (x: number, zed: number, h?: number) => P3
}
const shore = (pts: P2[]) => {
  // A table of the line every half metre, so that asking it is cheap.
  const [z0, z1] = [pts[0][1], pts[pts.length - 1][1]]
  const fine = curve(pts.map(([x, zed]): P3 => [x, 0, zed]), 400)
  const n = Math.round((z1 - z0) * 2)
  const at = Array.from({ length: n + 1 }, (_, i) => { const q = z0 + i / 2; const k = Math.max(1, fine.findIndex((p) => p[2] >= q)); const [a, b] = [fine[k - 1], fine[k]]; return lerp(a[0], b[0], clamp01((q - a[2]) / (b[2] - a[2] || 1))) })
  return (zed: number) => { const g = Math.min(n - 1e-6, Math.max(0, (zed - z0) * 2)); const i = Math.floor(g); return lerp(at[i], at[i + 1], g - i) }
}
const lies = new Map<string, Lie>()
export function lieOf(l: Land): Lie {
  const key = JSON.stringify(l)
  const had = lies.get(key)
  if (had) return had
  const r = createRand(7719)
  const [n, m] = [noise3(r.fork("a")), noise3(r.fork("b"))]
  const [near, far] = [shore(l.near as P2[]), shore(l.far as P2[])]
  const nook = (zed: number, k: number) => (n(zed * 0.21, k, 1.5) - 0.5) * 2 + (n(zed * 0.8, k, 7.5) - 0.5) * 0.9
  const inland = (x: number, zed: number) => Math.max(x - near(zed) - nook(zed, 3.5), far(zed) - nook(zed, 9.5) - x)
  const offWalk = (x: number, zed: number) => offTrail(l.walk as P2[], x, zed)
  // Mounds: each a low dome that runs a little wider across the view than along it, and no two of a size.
  // What is rolled for a cell is kept, for every point near it asks again.
  const kept = (make: (u: number, v: number) => P3) => {
    const had = new Map<number, P3>()
    return (u: number, v: number) => { const key = (u + 4096) * 8192 + v + 4096; let c = had.get(key); if (!c) had.set(key, (c = make(u, v))); return c }
  }
  const dome = (k: number) => kept((u, v) => [u + 0.12 + 0.76 * m(u * 7.3 + k, v * 3.1, k), v + 0.12 + 0.76 * m(u * 3.7, v * 9.1 + k, k + 4), 0.82 + 0.5 * m(u * 5.1, v * 2.3, k + 9)])
  const [broad, small] = [dome(2), dome(6)]
  const domes = (x: number, zed: number, cell: (u: number, v: number) => P3) => {
    const [i, j] = [Math.floor(x), Math.floor(zed)]
    let [best, next] = [9, 9]
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const c = cell(i + a, j + b)
      const d = Math.hypot(c[0] - x, c[1] - zed) * c[2]
      if (d < best) { next = best; best = d } else if (d < next) next = d
    }
    return Math.sqrt(Math.max(0, 1 - best * best * 0.92)) * (0.35 + 0.65 * ss(0, 0.34, next - best))
  }
  // Hummocks standing on the swells, most of a stride across, with a dark seam round each.
  const tuft = kept((u, v) => {
    const k = m(u * 6.1 + 40, v * 4.3, 21)
    return [(u + 0.15 + 0.7 * m(u * 5.3, v * 7.7 + 40, 23)) * 0.92, (v + 0.15 + 0.7 * m(u * 8.9 + 40, v * 3.7, 27)) * 0.8, k < 0.35 ? 0 : lerp(0.3, 0.56, ss(0.35, 0.72, k))]
  })
  const hump = (x: number, zed: number) => {
    const [i, j] = [Math.floor(x / 0.92), Math.floor(zed / 0.8)]
    let top = 0
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const [cx, cz, R] = tuft(i + a, j + b)
      if (!R) continue
      const d = Math.hypot(cx - x, (cz - zed) * 1.18) / R
      if (d < 1) top = Math.max(top, (1 - d * d) ** 0.8 * lerp(0.62, 1, ss(0.3, 0.56, R)))
    }
    return top
  }
  const swells = (x: number, zed: number) => {
    const [wx, wz] = [x + (n(x * 0.9, 2.5, zed * 0.9) - 0.5) * 0.7, zed + (n(x * 0.9, 8.5, zed * 0.9) - 0.5) * 0.7]
    return (0.72 * domes(wx * 0.64, wz * 1.24, broad) + 0.28 * domes(wx * 1.5 + 3, wz * 2.4, small)) * lerp(0.5, 1.12, ss(0.3, 0.7, n(x * 0.55, 14.5, zed * 0.55)))
  }
  const mound = (x: number, zed: number) => clamp01(0.1 + 0.38 * swells(x, zed) + 0.66 * hump(x, zed))
  const calm = (x: number, zed: number) => l.still.reduce((k, [a, b, q]) => Math.min(k, ss(q * 0.6, q + 0.45, Math.hypot(x - a, zed - b))), 1)
  const height = (x: number, zed: number) => {
    const d = inland(x, zed)
    if (d < 0) return l.water + Math.max(-1.1, d * 0.5)
    const off = offWalk(x, zed)
    const open = ss(0.8, 4.5, off)
    const lip = ss(0, 1.9, d) ** 0.75
    const rise = 0.06 * Math.max(0, x - 2.8) ** 1.42 * (x < 20 ? 1 : (20 / x) ** 1.2)
    const swell = ((n(x * 0.16, 5.5, zed * 0.16) - 0.5) * 0.9 + (m(x * 0.5, 1.5, zed * 0.5) - 0.5) * 0.26) * (0.16 + 0.84 * open)
    let foot = 0
    for (const [a, b, q, h] of l.feet) { const e = ((x - a) ** 2 + (zed - b) ** 2) / (q * q); if (e < 6) foot += h * Math.exp(-e) }
    const c = calm(x, zed)
    const heap = (swells(x, zed) - 0.62) * lerp(0.28, 0.44, open) * (0.24 + 0.76 * c) + (hump(x, zed) - 0.3) * lerp(0.17, 0.22, open) * (0.16 + 0.84 * c)
    return lerp(l.water, -0.015 + swell * lip + Math.min(1.7, Math.max(0, rise)) + foot + heap * lip, lip)
  }
  const slope = (x: number, zed: number, h = height(x, zed)) => unit([h - height(x + 0.06, zed), 0.06, h - height(x, zed + 0.06)])
  const made = { height, inland, mound, offWalk, slope }
  if (lies.size > 8) lies.clear()
  lies.set(key, made)
  return made
}

// ── The floor ────────────────────────────────────────────────────────────────
// Lines across the ground, close together between `a` and `b` and ever farther apart beyond.
const lines = (lo: number, a: number, b: number, hi: number, fine: number) => {
  const out: number[] = []
  const n = Math.round((b - a) / fine)
  for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n)
  for (let q = b, w = fine; q < hi; ) { w = Math.min(4, w * 1.16); q += w; out.push(Math.min(hi, q)) }
  for (let q = a, w = fine; q > lo; ) { w = Math.min(4, w * 1.16); q -= w; out.unshift(Math.max(lo, q)) }
  return out
}
const TILE = 1.05
export const riverFloor = defineBuilder(
  z.object({
    land, area: z.tuple([num(-200, 0), num(-200, 0), num(0, 200), num(0, 200)]),
    // Where the moss is laid in layers, and the places it is seen from, near to which it has the most of them.
    deep: z.tuple([num(-60, 60), num(-60, 60), num(-60, 60), num(-60, 60)]), eyes: z.array(vec2).min(1).max(8),
    // The great oak, whose roots shade the moss beside them.
    oak: vec2.optional(),
    // `stems` is how far apart the clumps of stems stand where the floor is seen from.
    fine: num(0.08, 0.6).default(0.17), stems: num(0.03, 0.5).default(0.043), pile: num(0.01, 0.2).default(0.042), layers: z.number().int().min(2).max(24).default(14),
  }).strict(),
  (ctx, p) => {
    const l = lieOf(p.land)
    const n = noise3(ctx.rand.fork("floor"))
    const y = new Yard({ ...ctx, rand: ctx.rand })
    const soft = new Yard({ ...seen(ctx), rand: ctx.rand })
    const [x0, z0, x1, z1] = p.area
    const [a0, b0, a1, b1] = p.deep
    const [X, Z] = [lines(x0, a0, a1, x1, p.fine), lines(z0, b0, b1, z1, p.fine)]
    const roots = p.oak ? feetOf((x, zed) => l.height(x + p.oak![0], zed + p.oak![1])).flatMap((f) => f.way.map((q, i): P3 => [q[0] + p.oak![0], f.R[i], q[2] + p.oak![1]])).filter((_, i) => i % 2 === 0) : []
    const shade = (x: number, zed: number) => { if (!p.oak || Math.hypot(x - p.oak[0], zed - p.oak[1]) > 7) return 1; let d = 9; for (const q of roots) d = Math.min(d, Math.hypot(q[0] - x, q[2] - zed) - q[1]); return lerp(0.58, 1, ss(-0.05, 0.45, d)) }
    const mossAt = (x: number, zed: number, mound: number): P3 => {
      const hue = n(x * 0.33, 31, zed * 0.33) * 0.65 + n(x * 1.1, 33, zed * 1.1) * 0.35
      const k = lerp(0.58, 1.16, ss(0.08, 0.66, mound)) * lerp(0.86, 1.14, n(x * 0.5, 41, zed * 0.5)) * shade(x, zed)
      return [k * lerp(0.86, 1.22, hue), k * lerp(0.95, 1.08, hue), k * lerp(1.08, 0.82, hue)]
    }
    type Spot = { p: P3; n: P3; t: P2; c: P3; d: number; tall: number; lit: P3; mound: number }
    const spots: Spot[] = []
    for (const zed of Z) for (const x of X) {
      const d = l.inland(x, zed)
      const h = l.height(x, zed)
      const inside = Math.min(x - a0, a1 - x, zed - b0, b1 - zed)
      // Bare mud and old leaves show by the water and in patches off the walk.
      const bare = Math.max(1 - ss(0.25, 1.1, d + (n(x * 1.3, 4, zed * 1.3) - 0.5) * 0.9), ss(0.6, 0.72, n(x * 0.42, 11, zed * 0.42) * 0.7 + n(x * 1.5, 13, zed * 1.5) * 0.3) * ss(1.6, 3, l.offWalk(x, zed)))
      const tall = ss(0, 1.4, inside) * (1 - bare) * (0.72 + 0.56 * n(x * 0.8, 21, zed * 0.8))
      // Each mound is lighter and yellower on its crown, and the hollows between are dark and damp.
      const mound = l.mound(x, zed)
      const moss = mossAt(x, zed, mound)
      const mud: P3 = mul([0.62, 0.44, 0.52], lerp(0.55, 1, n(x * 2.1, 51, zed * 2.1)) * lerp(0.45, 1, ss(-0.2, 0.8, d)))
      spots.push({ p: [x, h, zed], n: l.slope(x, zed, h), t: [(x + 0.3 * Math.sin(zed * 0.61)) / TILE + 32, (zed + 0.3 * Math.sin(x * 0.53)) / TILE], c: mul(lerp3(moss, mud, bare), lerp(1, 0.42, clamp01(tall * 1.4))), d, tall, lit: moss, mound })
    }
    const W = X.length
    // What the floor is at a place where the moss is deep, out of the four spots about it.
    const [i0, j0, wide, long] = [X.indexOf(a0), Z.indexOf(b0), (a1 - a0) / Math.round((a1 - a0) / p.fine), (b1 - b0) / Math.round((b1 - b0) / p.fine)]
    const floorAt = (x: number, zed: number) => {
      const [u, v] = [(x - a0) / wide, (zed - b0) / long]
      const [i, j] = [Math.floor(u), Math.floor(v)]
      const k = (j + j0) * W + i + i0
      const [a, b, c, e] = [spots[k], spots[k + 1], spots[k + W], spots[k + W + 1]]
      const mix = (of: (q: Spot) => number) => lerp(lerp(of(a), of(b), u - i), lerp(of(c), of(e), u - i), v - j)
      const mix3 = (of: (q: Spot) => P3) => lerp3(lerp3(of(a), of(b), u - i), lerp3(of(c), of(e), u - i), v - j)
      return { h: mix((q) => q.p[1]), d: mix((q) => q.d), mound: mix((q) => q.mound), n: mix3((q) => q.n), lit: mix3((q) => q.lit) }
    }
    const floor = y.of("riverFloor")
    const put = (s: Soup, q: Spot, up: number, lay: number) => s.vertex(up ? add(q.p, q.n, up) : q.p, q.n, [q.t[0] + lay * STACK, q.t[1]], lay ? q.lit : q.c)
    const cells: [Spot[], number][] = []
    for (let j = 0; j + 1 < Z.length; j++) for (let i = 0; i + 1 < W; i++) {
      const q = [spots[j * W + i], spots[(j + 1) * W + i], spots[(j + 1) * W + i + 1], spots[j * W + i + 1]]
      if (Math.max(...q.map((s) => s.d)) < -2.6) continue
      // Cut across whichever way lies flatter, so a mound has no saw edge.
      const cut = Math.abs(q[0].p[1] - q[2].p[1]) < Math.abs(q[1].p[1] - q[3].p[1]) ? [0, 1, 2, 0, 2, 3] : [0, 1, 3, 1, 2, 3]
      const tri = cut.map((k) => q[k])
      for (const s of tri) put(floor, s, 0, 0)
      if (Math.max(...q.map((s) => s.tall)) < 0.12) continue
      // The first two are where the pictures are taken from.
      const away = Math.min(...p.eyes.map(([a, b], i) => Math.hypot(q[0].p[0] - a, q[0].p[2] - b) + (i > 1 ? 1.6 : 0)))
      cells.push([tri, away < 6 ? 5 : 7])
    }
    // From the tips down, so that what they hide is never drawn.
    const pile = soft.of("riverPile")
    for (let k = p.layers; k > 0; k--) for (const [tri, every] of cells) if ((p.layers - k) % every === 0) for (const s of tri) put(pile, s, (p.pile * k * s.tall) / p.layers - 0.02 * (1 - clamp01(s.tall * 2)) + 0.001, k)
    // Over it all stand the stems themselves, a clump to a card, thick before the places it is seen from and thinner and
    // larger beyond. Layers alone can only make crumbs.
    const stems = soft.of("riverStems")
    const g = ctx.rand.fork("stems")
    const [near, back] = [p.eyes[0], p.eyes[1] ?? p.eyes[0]]
    for (let zed = b0 + 1; zed < b1 - 1; zed += p.stems) for (let x = a0 + 1; x < a1 - 1; x += p.stems) {
      const roll = g()
      let want = 0
      let d = 14
      for (const [e, to] of [[near, back], [back, near]]) {
        const ahead = (zed - e[1]) * Math.sign(to[1] - e[1])
        const q = Math.hypot(x - e[0], zed - e[1])
        if (ahead > 0.4 && Math.abs(x - e[0]) < ahead * 0.95 + 0.6) { want = Math.max(want, Math.min(1, (4.4 / q) ** 2)); d = Math.min(d, q) }
      }
      for (const [a, b] of p.eyes.slice(2)) if (Math.hypot(x - a, zed - b) < 6) want = Math.max(want, 0.16)
      if (roll > want) continue
      const at: P2 = [x + g(-0.5, 0.5) * p.stems, zed + g(-0.5, 0.5) * p.stems]
      const here = floorAt(...at)
      if (here.d < 0.5 || (here.d < 1.4 && g() > here.d - 0.4)) continue
      const high = ss(0.1, 0.8, here.mound)
      const k = lerp(0.86, 1.9, ss(4, 13, d)) * g(0.8, 1.2)
      clump(stems, g, [at[0], here.h - 0.006, at[1]], here.n, 0.08 * k, 0.066 * k * lerp(0.5, 1.15, high), mul(here.lit, g(1.15, 1.6) * lerp(0.74, 1.24, high)), high > 0.5 && g() < 0.16 * ss(0.5, 0.66, n(at[0] * 0.9, 81, at[1] * 0.9)))
    }
    y.pour()
    soft.pour()
  }
)
// A clump of moss stems on a card that leans as it likes, lit as the ground under it is. `stalks` picks one with capsules.
function clump(s: Soup, r: Rand, o: P3, m: P3, w: number, h: number, c: P3, stalks: boolean) {
  const f = r(0, TAU)
  const x: P3 = [Math.cos(f) * w, 0, Math.sin(f) * w]
  const up = unit(add(add(m, UP, 0.8), [r(-0.5, 0.5), 0, r(-0.5, 0.5)]))
  const n = unit(add(m, up, 0.25))
  const [i, j] = [Math.floor(r(0, 3.99)), stalks ? 0 : 1 + Math.floor(r(0, 2.99))]
  const at = (a: number, v: number): [P3, P2] => [add(add(o, x, a), up, v * h), [6 * STACK + 32 + i * 0.25 + 0.125 + a * 0.123, j * 0.25 + 0.006 + v * 0.236]]
  for (const [a, v] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { const [q, t] = at(a, v); s.vertex(q, n, t, c) }
}

// Something the set keeps for what it blocks, with `child` drawn where the land puts it.
export const riverOn = defineBuilder(z.object({ land, as: held, child: z.looseObject({ type: z.string() }), sink: num(-3, 3).default(0) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const here = new THREE.Vector3().setFromMatrixPosition(ctx.frame)
  ctx.place(p.child, new THREE.Matrix4().makeTranslation(0, lieOf(p.land).height(here.x, here.z) - p.sink - here.y, 0), ctx.rand.fork("on"), "on")
})

// ── Oaks ─────────────────────────────────────────────────────────────────────
const limbOf: typeof anyLimb = (pts, girth, k, o) => anyLimb(pts, girth, k, { ...o, quick: true })
type Rod = { pts: P3[]; R0: number; R1: number; sides: number; dead?: boolean }
type Spray = { o: P3; d: P3; n: P3; k: number; dark: number }
type Oak = { far?: boolean; net: Net; limbs: Limb[]; rods: Rod[]; sprays: Spray[] }

// A branch that turns at every bud, throws others, and carries its leaves at the ends. `open` is where its leaves may
// hang, and `lift` how hard it turns up to the light.
function branch(out: Oak, r: Rand, o: P3, d: P3, L: number, R: number, depth: number, lift: number, clear: (p: P3) => boolean) {
  const n = Math.max(3, Math.round(L / 0.42))
  const pts: P3[] = [o]
  let way = d
  const turn: P3 = [r(-1, 1), r(-0.5, 0.5), r(-1, 1)]
  for (let i = 0; i < n; i++) {
    way = unit(add(add(add(way, [r(-1, 1), r(-0.8, 0.8), r(-1, 1)], 0.36), turn, 0.1), UP, lift * (0.06 + 0.14 * (i / n)) - 0.1 * way[1]))
    pts.push(add(pts[i], way, L / n))
  }
  if (!out.far || R > 0.035) out.rods.push({ pts: out.far ? [0, 0.25, 0.5, 0.75, 1].map((f) => pts[Math.round(f * n)]) : curve(pts, n * (depth > 1 ? 2 : 1)), R0: R, R1: Math.max(0.008, R * 0.34), sides: R > 0.09 ? 8 : R > 0.04 ? 6 : 4 })
  let side = r() < 0.5 ? 1 : -1
  for (let i = 1; i <= n; i++) {
    const f = i / n
    const fwd = unit(sub(pts[i], pts[i - 1]))
    const across = unit(cross(fwd, UP))
    side = -side
    const off = unit(add(add(mul(fwd, r(0.5, 0.9)), across, side * r(0.7, 1)), UP, r(-0.1, 0.45)))
    if (depth > 0 && f > 0.25 && i < n && r() < 0.86) branch(out, r, pts[i], off, L * lerp(0.62, 0.36, f) * r(0.8, 1.2), R * lerp(0.62, 0.42, f), depth - 1, lift, clear)
    if (depth > 1 || f < (depth ? 0.6 : 0.3)) continue
    for (let q = 0, m = i === n ? 3 : 1; q < m; q++) {
      const e = i === n ? unit(add(add(fwd, across, (q - 1) * 0.75), [r(-0.3, 0.3), r(-0.25, 0.3), r(-0.3, 0.3)])) : off
      const k = r(0.62, 1.08)
      if (clear(add(pts[i], e, k * 0.7))) out.sprays.push({ o: pts[i], d: e, n: unit(add([r(-0.5, 0.5), 1, r(-0.5, 0.5)], e, -0.2)), k, dark: r() })
    }
  }
}
// Branches thrown by a bough from `from` metres along it, every `every` or so.
function dressLimb(out: Oak, r: Rand, l: Limb, from: number, every: number, long: number, depth: number, lift: number, clear: (p: P3) => boolean, rise: P2 = [0, 0.9]) {
  let side = 1
  for (let g = from; g < l.L - 0.15; g += every * r(0.7, 1.3)) {
    const i = Math.max(1, l.far.findIndex((f) => f >= g))
    const t = clamp01((g - l.far[i - 1]) / (l.far[i] - l.far[i - 1]))
    const o = lerp3(l.way[i - 1], l.way[i], t)
    const fwd = unit(sub(l.way[i], l.way[i - 1]))
    const R = lerp(l.R[i - 1], l.R[i], t)
    side = -side
    const d = unit(add(add(mul(fwd, r(0.45, 0.9)), unit(cross(fwd, UP)), side * r(0.5, 1)), UP, r(...rise)))
    branch(out, r, o, d, long * lerp(1.1, 0.6, g / l.L) * r(0.75, 1.2), Math.min(0.13, R * 0.55), depth, lift, clear)
  }
  const n = l.way.length - 1
  branch(out, r, l.way[n], unit(sub(l.way[n], l.way[n - 2])), long * 0.8, l.R[n], Math.min(1, depth), lift, clear)
}
const stout = (R0: number, R1: number, from = 0.22) => (f: number) => lerp(R0, R1, clamp01((f - from * 0.3) / (1 - from * 0.3)) ** 0.62)
// A root: a ridge down the side of the trunk, then along the ground, thinning, and into it. `hop` lifts it clear part way.
function root(ground: (x: number, zed: number) => number, a: number, long: number, R: number, high: number, w: number, k: number, hop = 0, foot = 0.5): Limb {
  const at = (q: number, h: number, t: number, sit = true): P3 => { const [x, zed] = [Math.cos(a) * q - Math.sin(a) * t, Math.sin(a) * q + Math.cos(a) * t]; return [x, (sit ? ground(x, zed) : ground(0, 0)) + h, zed] }
  return limbOf([
    at(foot * 0.95, high, 0, false), at(foot * 1.4, high * 0.46, w * 0.03, false), at(foot + long * 0.2, high * 0.1 + R * 1.02, w * 0.2), at(foot + long * 0.36, R * 0.92 + hop * 0.5, w * 0.5),
    at(foot + long * 0.54, R * 0.8 + hop, w * 0.66), at(foot + long * 0.72, R * 0.58 + hop * 0.15, w * 0.3), at(foot + long * 0.9, R * 0.1, w * 0.1), at(foot + long * 1.06, -0.26, -w * 0.1),
  ], (f) => R * (f < 0.3 ? lerp(1, 0.94, f / 0.3) : lerp(0.94, 0.3, ((f - 0.3) / 0.7) ** 1.3)), k, { ribs: 5, deep: 0.1, every: 0.15, blend: 0.05 + R * 0.08, sway: 0.08 })
}

// The great oak's roots.
function feetOf(ground: (x: number, zed: number) => number) {
  const deg = Math.PI / 180
  // [which way, how long, how thick, how high up the trunk it starts, how far it wanders].
  const feet = ([[204, 3.7, 0.38, 1.9, 0.7], [170, 4.1, 0.46, 2.6, -0.8], [136, 4.5, 0.42, 2, 0.9], [101, 4.2, 0.44, 2.3, -0.8], [66, 3.5, 0.38, 1.7, 0.7], [24, 3.2, 0.4, 2.1, 0.5], [-24, 3.2, 0.4, 2, -0.5], [-62, 3.8, 0.42, 2.2, -0.8], [-98, 4.2, 0.43, 2, 0.9], [-130, 4.2, 0.42, 2.3, -0.7]] as number[][])
    .map(([a, long, R, high, w], i) => root(ground, a * deg, long, R, high * 1.15, w, 101 + i * 3.7, 0, 0.78))
  // Lesser ones part from them low down.
  const forks = ([[187, 3, 0.19, 0.9], [153, 3.2, 0.18, -1], [118, 3.4, 0.19, 1], [-44, 2.9, 0.18, 0.8], [-80, 3.2, 0.19, -0.9], [-115, 3.3, 0.18, 1]] as number[][])
    .map(([a, long, R, w], i) => root(ground, a * deg, long, R, 0.75, w, 151 + i * 4.1, 0, 1.15))
  return [...feet, ...forks]
}
// The great one. It stands at the head of the bank with its arm out over the walk to the river, and is set out by hand.
function great(ground: (x: number, zed: number) => number, clear: (p: P3) => boolean): Oak {
  const r = createRand(51907)
  const trunk = limbOf([[0.1, -0.7, 0], [0, 1.2, 0], [-0.08, 2.8, 0.05], [-0.22, 4.4, 0.05], [-0.05, 6.2, -0.08], [0.35, 8.4, -0.1], [0.5, 10.8, 0.1]], (_f, g) => lerp(0.98, 0.86, ss(0.5, 3.4, g)) * lerp(1, 0.42, ss(5, 11, g)) + 0.3 * Math.exp(-Math.max(0, g - 0.9) / 0.9) + 0.1 * Math.exp(-(((g - 5) / 1.1) ** 2)), 3, { ribs: 11, deep: 0.33, blend: 0.16, cut: 8.3, scars: [[2.1, 3.3, 0.2], [0.9, 4.1, 0.16], [-2.4, 3.1, 0.2], [-1.3, 4.5, 0.15]] })
  const arms = ([
    // The arm over the walk. It dips, lifts at its elbow, and runs out over the water.
    [0.6, 0.085, 4.6, [[-0.1, 2.9, 0.05], [-0.7, 4.2, 0.15], [-1.75, 5.2, 0.35], [-3.05, 5.95, 0.55], [-4.4, 6.2, 0.75], [-5.5, 5.55, 1], [-6.6, 5.35, 1.15], [-7.7, 5.95, 1.35], [-9.1, 6.2, 1.5], [-10.5, 5.6, 1.7], [-11.9, 5, 1.8]]],
    [0.42, 0.07, 3.8, [[-0.1, 4.1, -0.2], [-0.6, 5.8, -0.5], [-1.7, 7.2, -0.9], [-3.3, 7.9, -1.2], [-5.1, 7.7, -1.6], [-6.9, 8.4, -2.1], [-8.6, 8.2, -2.4]]],
    [0.45, 0.08, 3.8, [[0.2, 4.4, 0], [0.95, 5.9, 0.2], [2.2, 7, 0.5], [3.8, 7.7, 0.7], [5.5, 7.5, 1], [7, 8, 1.4]]],
    [0.4, 0.07, 3.6, [[0.1, 4.6, -0.3], [0.3, 6.1, -1.1], [0.1, 7.3, -2.5], [-0.7, 7.8, -4.1], [-1.5, 7.4, -5.9], [-1.7, 8, -7.5]]],
    [0.38, 0.07, 3.6, [[0, 4.9, 0.3], [-0.2, 6.4, 1.1], [-0.4, 7.6, 2.6], [-1.1, 8.2, 4.3], [-1.3, 7.8, 6.1], [-0.7, 8.4, 7.6]]],
  ] as [number, number, number, P3[]][]).map(([R0, R1, cut, pts], i) => limbOf(pts, stout(R0, R1), 11 + i * 7.3, { ribs: i ? 7 : 11, deep: 0.17, every: 0.18, cut, blend: 0.24, sway: i ? 0.14 : 0.05 }))
  const all = [trunk, ...arms, ...feetOf(ground)]
  const out: Oak = { net: netOf(all, [-5.3, -0.9, -5.2], [4.8, 8.6, 5.3], 0.07, 0.07), limbs: [trunk, ...arms], rods: [], sprays: [] }
  dressLimb(out, r.fork("arm"), arms[0], 4, 0.55, 2.5, 1, 0.12, clear, [-0.35, 0.7])
  arms.slice(1).forEach((l, i) => dressLimb(out, r.fork(`arm${i}`), l, 3.2, 0.9, 2.9, 2, 0.5, clear))
  dressLimb(out, r.fork("top"), trunk, 7.6, 0.55, 4, 2, 0.5, clear)
  return out
}
// One of the others, by its seed. `lean` bends the trunk over as the wood by the trail is bent, and its boughs run out level
// and crooked from a low fork.
type Form = { far?: boolean; seed: number; R: number; fork: number; lean: number; spread: number; boughs: number; cell: number }
function grow(f: Form): Oak {
  const r = createRand(f.seed)
  const { R, fork: F } = f
  const bend = r(0, TAU)
  const L: P3 = [f.lean, 0, 0]
  const sway = (t: number): P3 => [Math.cos(bend + t * 4) * R * 0.5 * t, 0, Math.sin(bend + t * 4) * R * 0.5 * t]
  const mid = (t: number): P3 => add(add([0, F * t * (1 - 0.18 * Math.abs(f.lean) / F * t), 0], L, t ** 1.7), sway(t))
  const top = mid(1)
  const trunk = limbOf([[-L[0] * 0.05, -0.7, 0], mid(0.02), mid(0.3), mid(0.55), mid(0.8), top, add(top, unit(add(mul(L, 0.25), UP)), F * 0.3)], (t, g) => R * (lerp(1, 0.74, t) + 0.42 * Math.exp(-Math.max(0, g - 0.7) / (R * 1.3))) * lerp(1, 0.45, ss(0.8, 1, t)), 3 + f.seed % 7, { ribs: 11, deep: 0.24, every: 0.25, blend: R * 0.24 })
  const arms: Limb[] = []
  const off = r(0, TAU)
  for (let i = 0; i < f.boughs; i++) {
    const a = off + (i / f.boughs) * TAU + r(-0.35, 0.35)
    const out: P3 = [Math.cos(a), 0, Math.sin(a)]
    const along2: P3 = [-out[2], 0, out[0]]
    const S = f.spread * r(0.75, 1.2)
    const t0 = r(0.62, 0.95)
    const s = mid(t0)
    const k = r(-0.5, 0.5)
    const h = F * r(0.16, 0.5)
    const at = (q: number, up: number, w: number): P3 => add(add(add(s, out, q * S), UP, up), along2, w * S)
    arms.push(limbOf([add(s, UP, -R * 1.3), at(0.1, h * 0.34, 0), at(0.26, h * 0.9, k * 0.1), at(0.42, h * r(0.8, 1.15), k * 0.3), at(0.58, h * r(0.5, 1), k * 0.25), at(0.78, h * r(1, 1.7), k * 0.05), at(1, h * r(1.1, 2.1), -k * 0.2)], stout(R * r(0.42, 0.6), 0.05), 20 + i * 5.3, { ribs: 5, deep: 0.16, every: 0.24, cut: S * 0.34 + R, blend: R * 0.35, sway: 0.12 }))
  }
  const ground = () => 0
  const feet = Array.from({ length: 8 }, (_, i) => root(ground, (i / 8) * TAU + r(-0.25, 0.25), R * r(3.4, 5.6), R * r(0.32, 0.5), R * r(1.8, 3.1), r(-1, 1) * R * 1.4, 60 + i * 3.1, r() < 0.3 ? R * 0.2 : 0, R * 0.8))
  const all = [trunk, ...arms, ...feet]
  const reach = R * 5.4
  const box = Math.max(reach, f.spread * 0.45 + R * 2 + Math.abs(f.lean))
  const made: Oak = { far: f.far, net: netOf(all, [-box, -0.8, -box], [box, F * 1.75, box], f.cell, R * 0.08), limbs: [trunk, ...arms], rods: [], sprays: [] }
  const all2 = () => true
  arms.forEach((l, i) => dressLimb(made, r.fork(`b${i}`), l, l.L * 0.3, 1.15, 2.9, 1, 0.7, all2))
  // Leaders go up from the fork to the roof of the wood.
  for (let i = 0; i < 4; i++) { const a = r(0, TAU); branch(made, r, add(top, UP, F * 0.1), unit([Math.cos(a) * 0.7, 1.2, Math.sin(a) * 0.7]), F * r(0.9, 1.3), R * 0.4, 2, 1, all2) }
  return made
}
const grown = new Map<string, Oak>()
const keep = (key: string, make: () => Oak) => { let o = grown.get(key); if (!o) { if (grown.size > 12) grown.clear(); grown.set(key, (o = make())) } return o }
const FORMS: Record<string, Form> = {
  mid: { seed: 311, R: 0.82, fork: 4.4, lean: -0.5, spread: 7, boughs: 6, cell: 0.115 },
  other: { seed: 877, R: 0.8, fork: 4.2, lean: 1, spread: 7.4, boughs: 6, cell: 0.14 },
  arch: { seed: 1403, R: 0.62, fork: 4.6, lean: 2.6, spread: 7, boughs: 5, cell: 0.13 },
  crook: { seed: 2211, R: 0.55, fork: 3.8, lean: 1.9, spread: 6.4, boughs: 5, cell: 0.13 },
  mast: { seed: 4409, R: 0.44, fork: 8, lean: 0.35, spread: 4.8, boughs: 5, cell: 0.16 },
  bole: { seed: 3307, R: 0.5, fork: 5.4, lean: 0.8, spread: 6, boughs: 5, cell: 0.14 },
}

export const riverOak = defineBuilder(
  z.object({
    as: held, land, form: z.enum(["great", "mid", "other", "arch", "crook", "bole", "mast"]).default("bole"), scale: num(0.4, 2.5).default(1),
    // 2 beside the camera, 1 across the clearing, 0 in the mist. How much of the moss and the leaf it has follows.
    detail: z.number().int().min(0).max(2).default(0), leafy: num(0, 2).default(1), tone: num(0.2, 2).default(1),
    // Rings [x, z, r] that no leaf hangs into below `clear`.
    open: z.array(ring).max(40).default([]), clear: num(0, 20).default(4.4), ivy: z.boolean().default(false),
  }).strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    const l = lieOf(p.land)
    const here = new THREE.Vector3().setFromMatrixPosition(ctx.frame)
    const e = ctx.frame.elements
    const yaw = Math.atan2(-e[2], e[0])
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
    const world = (x: number, zed: number): P2 => [here.x + x * c + zed * s, here.z - x * s + zed * c]
    const K = p.scale
    const hill = (x: number, zed: number) => l.height(...world(x, zed)) - here.y
    const free = (q: P3) => { const [a, b] = world(q[0], q[2]); return q[1] + here.y > p.clear || p.open.every(([x, zed, w]) => Math.hypot(a - x, b - zed) > w) }
    const r = ctx.rand.fork("oak")
    const isGreat = p.form === "great"
    const oak = isGreat ? great(hill, free) : keep(`${p.form}${p.detail ? "" : "-far"}`, () => grow(p.detail ? FORMS[p.form] : { ...FORMS[p.form], cell: 0.43, far: true }))
    const base = isGreat ? 0 : hill(0, 0) - 0.05
    // The others are worked out on level ground, and their roots then follow the ground they stand on.
    const home = (q: P3): P3 => [q[0] * K, q[1] * K + base + (isGreat || q[1] > 2.2 ? 0 : (hill(q[0] * K, q[2] * K) - hill(0, 0)) * (1 - ss(0.2, 2.2, q[1]))), q[2] * K]
    const n = noise3(r.fork("n"))
    const y = new Yard({ ...ctx, rand: r })
    const soft = new Yard({ ...seen(ctx), rand: r })
    const wood = ["riverBarkFar", "riverBarkMid", "riverBark"][p.detail]
    const [bark, twig] = [y.of(wood), soft.of(wood)]
    const pile = soft.of("riverPile")
    const ground0 = hill(0, 0)
    // Moss lies on whatever faces up, climbs the foot, and keeps to the side the sun never reaches.
    const mossy = (q: P3, m: P3, dark = 1) => {
      const h = q[1] - ground0
      const patch = n(q[0] * 0.9 + 7, q[1] * 0.7, q[2] * 0.9) * 0.62 + n(q[0] * 2.9, q[1] * 1.1, q[2] * 2.9 + 5) * 0.38
      const up = isGreat && h > 2.6 ? ss(0.1, 0.7, m[1]) : ss(0.42, 0.9, m[1])
      const low = 1 - ss(0.5, 3.4, h)
      const lee = clamp01(0.5 - 0.5 * m[0] - 0.25 * m[2])
      const fray = (n(q[0] * 9, q[1] * 3.5, q[2] * 9) - 0.5) * 0.52
      const a = ss(0.24, 0.46, fray * 0.8 + (patch - 0.5) * 1.15 + up * 0.62 + low * (0.02 + 0.25 * lee + 0.16 * ss(0.95, 0.72, dark)) + (isGreat ? 0.015 : 0.05))
      if (!isGreat) return a
      const foot = ss(1.15, 1.6, Math.hypot(q[0], q[2])) * (1 - ss(0.9, 1.6, h))
      return foot > 0 ? lerp(a, ss(0.34, 0.56, m[1] - 0.42 * m[0] + fray * 0.9 + (patch - 0.5) * 0.9), foot) : a
    }
    const barkTone = (q: P3, k: number, m: number): P3 => {
      const h = q[1] - ground0
      const g = k * p.tone * lerp(isGreat ? 0.82 : 0.62, 1, ss(-0.1, 1.3, h)) * (0.8 + 0.42 * n(q[0] * 1.6, q[1] * 0.8 + 3, q[2] * 1.6)) * lerp(1, 0.6, ss(6, 11, h))
      const lich = ss(0.6, 0.78, n(q[0] * 4.2, q[1] * 3.1, q[2] * 4.2 + 9)) * 0.14
      return lerp3([g * (1 + lich), g * (1 + lich * 1.1), g * (1 + lich)], [g * 0.42, g * 0.56, g * 0.26], m)
    }
    const mossTone = (q: P3, k: number): P3 => { const hue = n(q[0] * 0.8, q[1] * 0.8 + 20, q[2] * 0.8); const g = k * p.tone * lerp(0.78, 1.22, n(q[0] * 2.3, q[1] * 2.3, q[2] * 2.3 + 30)); return [g * lerp(1.1, 1.5, hue), g * lerp(1.18, 1.38, hue), g * lerp(1, 0.84, hue)] }
    const layers = p.detail === 2 ? 14 : 0
    const every = 3
    const fur: [P3, P3, P2, P3, number][][] = []
    const spots = oak.net.spots.map(({ p: q, n: m }, i) => { const h = home(q); const a = mossy(h, m, oak.net.dark[i]); return { p: h, n: m, a, c: barkTone(h, isGreat ? oak.net.dark[i] : oak.net.dark[i] ** 2.2 * 1.12, p.detail ? a : a * 0.85), f: mossTone(h, lerp(0.7, 1.08, oak.net.dark[i])) } })
    for (const { v, t: wound } of oak.net.quads) {
      const q = v.map((i) => spots[i])
      const t = unstretched(q.map((w) => w.p), wound, q[0].n)
      const cut = len(sub(q[0].p, q[2].p)) < len(sub(q[1].p, q[3].p)) ? [0, 1, 2, 0, 2, 3] : [0, 1, 3, 1, 2, 3]
      for (const i of cut) bark.vertex(q[i].p, q[i].n, t[i], q[i].c)
      if (layers && Math.max(...q.map((w) => w.a)) > 0.3) {
        // On whatever faces up it is the floor's own, and not wound round the limb.
        if (q[0].n[1] > 0.45) { for (const tri of [cut.slice(0, 3), cut.slice(3)]) fur.push(tri.map((i) => [q[i].p, q[i].n, [q[i].p[0] / TILE + 32, q[i].p[2] / TILE], q[i].f, q[i].a])); continue }
        const u = Math.floor(Math.min(...t.map((w) => w[0])) * 0.7) - 8
        for (const tri of [cut.slice(0, 3), cut.slice(3)]) fur.push(tri.map((i) => [q[i].p, q[i].n, [t[i][0] * 0.7 - u, t[i][1] * 0.7], q[i].f, q[i].a]))
      }
    }
    // Past the net each bough goes on as a tube of the same girth and the same furrows.
    for (const b of oak.limbs) {
      if (b.cut >= b.L) continue
      const from = b.cut - 0.2
      const rows = Math.max(3, Math.round((b.L - from) / (p.detail === 2 ? 0.16 : p.detail ? 0.4 : 1.1)))
      const sides = p.detail === 2 ? 18 : p.detail === 1 ? 9 : 4
      const row = Array.from({ length: rows + 1 }, (_, i) => { const g = lerp(from, b.L, i / rows); const k = Math.max(1, b.far.findIndex((f) => f >= g - 1e-6)); const t = clamp01((g - b.far[k - 1]) / (b.far[k] - b.far[k - 1])); return { g, c: lerp3(b.way[k - 1], b.way[k], t), X: lerp3(b.X[k - 1], b.X[k], t), Y: lerp3(b.Y[k - 1], b.Y[k], t), R: lerp(b.R[k - 1], b.R[k], t) } })
      const at = (i: number, j: number) => { const { g, c: o, X, Y, R } = row[j]; const a = (i / sides) * TAU; const q = barkOf(b, R, a, g); return add(add(o, X, Math.cos(a) * q), Y, Math.sin(a) * q) }
      const pts = row.map((_, j) => Array.from({ length: sides + 1 }, (_, i) => at(i % sides, j)))
      const cell = row.map(({ g }, j) => Array.from({ length: sides + 1 }, (_, i) => {
        const [du, dv] = [sub(at((i + 1) % sides, j), at((i + sides - 1) % sides, j)), sub(pts[Math.min(rows, j + 1)][i], pts[Math.max(0, j - 1)][i])]
        const m = unit(cross(du, dv))
        const h = home(pts[j][i])
        const a = mossy(h, m)
        const k = 1.05 - 0.36 * furrow(b, (i / sides) * TAU, g)
        return { p: h, n: m, t: [(i / sides) * b.tiles * 1.1 + b.k, along(b, g)] as P2, a, c: barkTone(h, k, a), f: mossTone(h, 1) }
      }))
      const s1 = p.detail === 2 ? bark : twig
      for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) {
        const q = [cell[j][i], cell[j][i + 1], cell[j + 1][i + 1], cell[j + 1][i]]
        for (const k of [0, 1, 2, 0, 2, 3]) s1.vertex(q[k].p, q[k].n, q[k].t, q[k].c)
        if (p.detail === 2 && Math.max(...q.map((w) => w.a)) > 0.18) { const u = Math.floor(q[0].t[0] * 0.7) - 8; for (const tri of [[0, 1, 2], [0, 2, 3]]) fur.push(tri.map((k) => [q[k].p, q[k].n, [q[k].t[0] * 0.7 - u, q[k].t[1] * 0.7], q[k].f, q[k].a * 0.8])) }
      }
    }
    for (let k = layers; k > 0; k -= every) for (const tri of fur) for (const [q, m, t, f, a] of tri) pile.vertex(add(q, m, 0.05 * (k / layers) * a - 0.02 * (1 - a)), m, [t[0] + k * STACK, t[1]], f)
    // And its stems, on the roots' tops and wherever else it lies thick.
    const g = r.fork("stems")
    if (layers) for (const tri of fur) { const [q, m, , f, a] = tri[0]; if (a > 0.5 && m[1] > 0.05 && q[1] < ground0 + 2.4 && g() < 0.62) clump(soft.of("riverStems"), g, q, m, g(0.05, 0.075), g(0.045, 0.07), mul(f, g(0.95, 1.3) * lerp(0.62, 1.2, ss(0, 0.8, m[1]))), false) }
    const bare = (o: P3) => n(o[0] * 0.5 + 50, o[1] * 0.62, o[2] * 0.5) < (p.detail ? 0.44 : 0.41)
    for (const b of oak.rods) if (p.detail === 2 || ((p.detail || b.R0 > 0.04) && (b.R0 > 0.05 || !bare(b.pts[b.pts.length - 1])))) tube(twig, b.pts.map(home), (f) => lerp(b.R0, b.R1, f ** 0.7) * (1 + 0.5 * Math.exp(-f * 10)) * K, (f, a, q) => mul(barkTone(q, 0.8, Math.sin(a) > 0.5 ? 0.4 : 0), 1), { sides: p.detail === 2 ? b.sides : p.detail ? Math.max(3, b.sides - 2) : 3, caps: false })
    // Leaves. A spray near the eye is two cards, crossed.
    const names = p.detail === 2 ? ["riverLeaf", "riverLeafLow"] : p.detail === 1 ? ["riverLeafMid", "riverLeafMidLow"] : ["riverLeafFar", "riverLeafFarLow"]
    const grand = [1.25, 0.64, 0.85][p.detail]
    const heart = mul(oak.sprays.reduce((t, q) => add(t, q.o), [0, 0, 0] as P3), 1 / Math.max(1, oak.sprays.length))
    for (const q of oak.sprays) {
      if (r() > p.leafy / (p.detail === 0 ? 2 : 1)) continue
      // A crown holds its leaves in clumps, with the sky between them.
      if (p.detail < 2 && bare(q.o)) continue
      if (p.detail === 2) {
        const at = home(q.o)
        if (at[1] < 8.2) bunch(soft.of("riverLeafOne"), twig, r, at, q.d, q.k * K, barkTone(at, 0.6, 0))
        else leaves(soft.of(names[q.dark < 0.62 ? 0 : 1]), r, at, q.d, q.n, q.k * K * grand, true)
        continue
      }
      // Farther off, a fistful of smaller ones at every angle. A crown is lit from outside and dark within.
      const out = sub(q.o, heart)
      const puff = (h: number) => n(q.o[0] * 0.62 + 50, (q.o[1] + h) * 0.74, q.o[2] * 0.62)
      const deep = len(out) < r(1, 3.4) || puff(0.6) - puff(-0.6) > r(-0.22, 0.26)
      for (let i = p.detail ? 11 : 2; i > 0; i--) {
        const face = unit(add(unit(out), [r(-0.8, 0.8), r(-0.1, 1), r(-0.8, 0.8)]))
        whorls(soft.of(names[deep ? 1 : 0]), r, home(add(add(q.o, q.d, r(0, 0.8) * q.k * (p.detail && i < 3 ? 1.2 : 1)), [r(-0.42, 0.42), r(-0.34, 0.34), r(-0.42, 0.42)])), face, grand * r(0.75, 1.3) * K, !p.detail, unit(add(face, UP, 0.35)))
      }
    }
    if (isGreat) fittings(y, soft, r, oak, home, ground0, p.ivy)
    y.pour()
    soft.pour()
  }
)
// Where two limbs run together the bark that is wound round one can be drawn out to a smear on the other. There it is laid
// on flat instead.
function unstretched(q: P3[], t: P2[], n: P3): P2[] {
  for (const [a, b] of [[0, 2], [1, 3], [0, 1], [1, 2]]) {
    const k = len(sub(q[a], q[b])) / (Math.hypot(t[a][0] - t[b][0], t[a][1] - t[b][1]) + 1e-5)
    if (k > 2.1 || k < 0.45) return q.map((p): P2 => (Math.abs(n[1]) > 0.75 ? [p[0], p[2]] : Math.abs(n[0]) > Math.abs(n[2]) ? [p[2], p[1]] : [p[0], p[1]]))
  }
  return t
}
// The end of a bough close to the eye: a twig that forks, and round each tip a whorl of leaves, every one its own.
function bunch(s: Soup, wood: Soup, r: Rand, o: P3, d: P3, k: number, tone: P3) {
  const across = unit(cross(d, UP))
  const tips: [P3, P3][] = []
  const fork = add(o, d, k * 0.34)
  const way = [d, unit(add(add(d, across, r(0.6, 1)), UP, r(-0.35, 0.4))), unit(add(add(d, across, -r(0.6, 1)), UP, r(-0.35, 0.4)))]
  for (const [i, w] of way.entries()) { const end = add(fork, w, k * (i ? r(0.28, 0.46) : r(0.42, 0.6))); tips.push([end, w]); tube(wood, [i ? fork : o, end], (f) => lerp(i ? 0.006 : 0.011, 0.004, f), tone, { sides: 3, caps: false }) }
  for (const [end, w] of tips) {
    const [X, a0] = [unit(cross(w, Math.abs(w[1]) > 0.9 ? [1, 0, 0] : UP)), r(0, TAU)]
    const Y = cross(X, w)
    const many = Math.round(r(10, 14))
    for (let i = 0; i < many; i++) {
      const a = a0 + (i / many) * TAU + r(-0.3, 0.3)
      // Every leaf turns its face to the light, so a whorl is flatter above than below.
      const e = unit(add(add(add(mul(X, Math.cos(a)), Y, Math.sin(a) * 0.72), w, r(0.15, 0.75)), UP, r(-0.3, 0.12)))
      const side = unit(add(cross(e, UP), [r(-0.35, 0.35), r(-0.35, 0.35), r(-0.35, 0.35)]))
      const m = unit(cross(side, e))
      const face: P3 = m[1] < 0 ? mul(m, -1) : m
      const L = r(0.1, 0.17)
      const c = Math.floor(r(0, 7.99))
      const [u, v] = [(c % 4) * 0.25, c < 4 ? 0.5 : 0]
      const at = (x: number, h: number): P3 => add(add(add(add(end, w, -0.02 * (i % 3)), side, x * L * 0.5), e, h * L), UP, -0.16 * L * h * h)
      for (const [x, h] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) s.vertex(at(x * 1.22, h), unit(add(face, UP, 0.25)), [u + 0.125 + x * 0.124, v + 0.004 + h * 0.49], UP)
    }
  }
}
// Whorls of leaves on one card, seen from outside the crown: one of the four on the sheet, or all of them.
function whorls(s: Soup, r: Rand, o: P3, n: P3, wide: number, all: boolean, light: P3) {
  const a = r(0, TAU)
  const X = unit(add(mul(unit(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : UP)), Math.cos(a)), unit(cross(n, unit(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : UP)))), Math.sin(a)))
  const Y = cross(n, X)
  const q = Math.floor(r(0, 3.99))
  const [u, v, w] = all ? [0, 0, 1] : [(q % 2) * 0.5, (q >> 1) * 0.5, 0.5]
  for (const [x, h] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) s.vertex(add(add(o, X, x * wide * 0.5), Y, h * wide * 0.5), light, [u + w * (0.5 + x * 0.5), v + w * (0.5 + h * 0.5)], UP)
}
// A spray held out from `o` along `d`, from one of the four on the sheet.
function leaves(s: Soup, r: Rand, o: P3, d: P3, n: P3, long: number, two: boolean, tip = 0.5) {
  const q = Math.floor(r(0, 3.999))
  const [u, v] = [(q % 2) * 0.5, (q >> 1) * 0.5]
  const flip = r() < 0.5 ? -1 : 1
  let e = unit(cross(d, n))
  if (!(len(e) > 0.5)) e = [1, 0, 0]
  const f = cross(e, d)
  const roll = r(-tip, tip)
  const light = unit(add(add(mul(n, 0.8), d, 0.5), UP, 0.3))
  for (const turn of two ? [roll, roll + 1.3] : [roll]) {
    const w = add(mul(e, Math.cos(turn)), f, Math.sin(turn))
    const b = cross(w, d)
    // It droops toward its tip.
    const at = (x: number, k: number): P3 => add(add(add(o, w, x * long * 0.5), d, k * long - 0.02), b, -0.12 * long * k * k)
    const uv = (x: number, k: number): P2 => [u + 0.25 + flip * x * 0.247, v + 0.003 + k * 0.494]
    for (const [k0, k1] of two ? [[0, 0.5], [0.5, 1]] : [[0, 1]]) for (const [x, k] of [[-1, k0], [1, k0], [1, k1], [-1, k0], [1, k1], [-1, k1]]) s.vertex(at(x, k), light, uv(x, k), UP)
  }
}
// What the great oak has gathered: ivy up the front of it, beards of lichen under its arm, and the two limbs it has lost.
function fittings(y: Yard, soft: Yard, r: Rand, oak: Oak, home: (p: P3) => P3, foot: number, ivy: boolean) {
  const wood = y.of("riverDead")
  const pale = (k: number) => (f: number, a: number): P3 => mul([1, 0.9, 0.78], k * (0.72 + 0.3 * Math.sin(a * 5 + f * 9) * 0.5 + 0.2 * f))
  // Broken short, its end split.
  const stub: P3[] = curve([[0.05, 2.95, 0.5], [0.16, 3.35, 0.95], [0.3, 3.75, 1.35], [0.5, 4.15, 1.75]], 12).map(home)
  tube(y.of("riverBark"), stub, (f, a = 0) => lerp(0.34, 0.12, f ** 0.8) * (1 + 0.06 * Math.sin(a * 6 + f * 5)), (_f, a) => grey(0.8 + 0.16 * Math.sin(a * 7)), { sides: 16 })
  const end = stub[stub.length - 1]
  const way = unit(sub(end, stub[stub.length - 3]))
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const o = add(end, [Math.cos(a) * 0.07, Math.sin(a * 1.3) * 0.05, Math.sin(a) * 0.07]); tube(wood, [add(o, way, -0.1), add(o, way, r(0.05, 0.14)), add(add(o, way, r(0.16, 0.4)), [r(-0.03, 0.03), r(-0.02, 0.05), r(-0.03, 0.03)])], (f) => lerp(0.05, 0.004, f), pale(1.15), { sides: 4 }) }
  // A dead branch, long bare.
  const dead: P3[][] = [[[-0.8, 2.75, 0.35], [-1.35, 2.95, 0.5], [-1.95, 2.9, 0.62], [-2.5, 3.1, 0.7], [-3.1, 3, 0.75], [-3.65, 2.75, 0.9]], [[-1.95, 2.9, 0.62], [-2.3, 3.2, 0.85], [-2.75, 3.3, 0.95]], [[-2.5, 3.1, 0.7], [-2.85, 2.82, 0.6], [-3.2, 2.5, 0.62]], [[-3.1, 3, 0.75], [-3.4, 3.2, 0.7], [-3.75, 3.25, 0.62]]]
  dead.forEach((q, i) => tube(y.of("riverBark"), curve(q, 14).map(home), (f) => lerp(i ? 0.05 : 0.13, 0.008, f ** 0.8) * (i ? 1 : 1 + 0.6 * Math.exp(-f * 8)) * (1 + 0.08 * Math.sin(f * 41)), (f, a) => mul([1.02, 0.98, 0.92], 0.85 + 0.35 * f + 0.15 * Math.sin(a * 3 + f * 6)), { sides: i ? 6 : 10 }))
  const arm = oak.limbs[1]
  for (const [g, k, m] of [[4.2, 0.85, 4], [4.9, 0.55, 3], [5.9, 0.75, 5], [7.7, 0.42, 3], [8.8, 0.6, 3], [10.9, 0.36, 3], [12.4, 0.42, 3]] as [number, number, number][]) for (let j = 0; j < m; j++) {
    const i = Math.min(arm.way.length - 1, Math.max(1, arm.far.findIndex((f) => f >= g + j * 0.13)))
    const o = add(home(arm.way[i]), UP, -arm.R[i] * 0.8)
    beard(soft.of("riverBeard"), r, add(o, [r(-0.08, 0.08), 0, r(-0.1, 0.1)]), k * r(0.45, 1.25))
  }
  if (!ivy) return
  // It climbs by the nearest bark there is, two runners that cross and part.
  const front = oak.net.spots.filter(({ p: q, n: m }) => q[1] > foot - 0.4 && q[1] < 8 && Math.hypot(q[0], q[2]) < 2.6 && m[2] > -0.5)
  const leaf = soft.of("riverIvy")
  let vine: P3 | null = null
  const held: P3[] = []
  for (const [a0, a1, top, count] of [[1.95, 1.72, 6.9, 230], [2.35, 1.5, 4.6, 90], [-1.9, -2.5, 6.4, 190]] as number[][]) for (let i = 0; i < count; i++) {
    const t = i / count
    const h = lerp(foot + 0.1, top, t)
    const a = lerp(a0, a1, t) + 0.2 * Math.sin(t * 9 + a0) + r(-0.1, 0.1) * (1 + 1.4 * Math.sin(t * 17) ** 2)
    const want: P3 = [Math.cos(a) * 1.3, h, Math.sin(a) * 1.3]
    const pool = a0 < 0 ? oak.net.spots : front
    let [best, at] = [1e9, pool[0]]
    for (let k = Math.floor(r(0, 3)); k < pool.length; k += 3) { const q = pool[k].p; const dy = q[1] - h; if (dy > 0.25 || dy < -0.25) continue; const d = Math.hypot(q[0] - want[0], dy, q[2] - want[2]) - 0.5 * Math.hypot(q[0], q[2]); if (d < best) { best = d; at = pool[k] } }
    // No leaf lies on another.
    const seat = add(home(at.p), at.n, r(0.05, 0.1))
    if (!held.some((q) => len(sub(q, seat)) < 0.13)) { held.push(seat); ivyLeaf(leaf, r, seat, at.n, r(0.17, 0.26)) }
    if (i % 8 === 0) { const q = add(home(at.p), at.n, 0.012); if (vine && len(sub(q, vine)) < 0.9) tube(y.of("riverBark"), [vine, add(lerp3(vine, q, 0.5), at.n, 0.02), q], 0.013, grey(0.7), { sides: 4, caps: false }); vine = i + 8 > count ? null : q }
  }
}
function beard(s: Soup, r: Rand, o: P3, L: number) {
  const k = Math.floor(r(0, 4.99)) * 0.2
  const a = r(0, TAU)
  for (const b of [a, a + 1.5]) {
    const [x, zed] = [Math.cos(b) * L * 0.2, Math.sin(b) * L * 0.2]
    const q: [P3, P2][] = [[[o[0] - x, o[1] - L, o[2] - zed], [k + 0.01, 0.02]], [[o[0] + x, o[1] - L, o[2] + zed], [k + 0.19, 0.02]], [[o[0] + x, o[1], o[2] + zed], [k + 0.19, 0.99]], [[o[0] - x, o[1], o[2] - zed], [k + 0.01, 0.99]]]
    for (const i of [0, 1, 2, 0, 2, 3]) s.vertex(q[i][0], unit([0.2, 0.9, 0.3]), q[i][1], UP)
  }
}
// Its tip hangs, and it stands a little off the bark, dished along its middle.
function ivyLeaf(s: Soup, r: Rand, o: P3, n: P3, k: number) {
  const m = unit(add(add(n, UP, r(0.1, 0.45)), [r(-0.2, 0.2), 0, r(-0.2, 0.2)]))
  const side = unit(cross(unit([r(-0.4, 0.4), 1, r(-0.4, 0.4)]), m))
  const up = cross(m, side)
  const u = r() < 0.5 ? 0 : 0.5
  const at = (x: number, h: number): P3 => add(add(add(o, side, x * k * 0.5), up, (h - 0.7) * k), m, 0.09 * k * Math.abs(x))
  for (const [x0, x1] of [[-1, 0], [0, 1]]) for (const [x, h] of [[x0, 0], [x1, 0], [x1, 1], [x0, 0], [x1, 1], [x0, 1]]) s.vertex(at(x, h), unit(add(m, side, x * 0.35)), [u + 0.25 + x * 0.248, 0.004 + h * 0.992], UP)
}

// ── What grows ───────────────────────────────────────────────────────────────
const inside = (rings: number[][], x: number, zed: number, more = 0) => rings.some(([a, b, q]) => Math.hypot(x - a, zed - b) < q + more)
export const riverGrowth = defineBuilder(
  z.object({
    land, area: z.tuple([num(-200, 0), num(-200, 0), num(0, 200), num(0, 200)]), eyes: z.array(vec2).min(1).max(8),
    // Rings [x, z, r] kept low, rings where herbs and ferns gather, and ferns and parsley set by hand as [x, z, size].
    open: z.array(ring).max(60).default([]), lush: z.array(ring).max(60).default([]), fern: z.array(ring).max(80).default([]), parsley: z.array(ring).max(60).default([]), broad: z.array(ring).max(80).default([]),
    herbs: z.number().int().min(0).max(6000).default(1500), ferns: z.number().int().min(0).max(800).default(150), leaves: z.number().int().min(0).max(4000).default(360), sprigs: z.number().int().min(0).max(9000).default(6400),
  }).strict(),
  (ctx, p) => {
    const l = lieOf(p.land)
    const r = ctx.rand.fork("growth")
    const n = noise3(r.fork("n"))
    const soft = new Yard({ ...seen(ctx), rand: r })
    const [x0, z0, x1, z1] = p.area
    const away = (x: number, zed: number) => Math.min(...p.eyes.map(([a, b]) => Math.hypot(x - a, zed - b)))
    // Woodland herbs: stems of nettle and mercury in a clump, a rosette or two at its foot.
    const herb = (x: number, zed: number, k: number, near: boolean) => {
      const o: P3 = [x, l.height(x, zed), zed]
      if (near && away(x, zed) < (l.inland(x, zed) < 3 ? 10 : 7)) return leafy(x, zed, k)
      const tone = n(x * 0.4, 3, zed * 0.4)
      const s = soft.of(tone < 0.5 ? "riverHerb" : "riverHerbDark")
      for (let i = 0, m = near ? Math.round(r(6, 10)) : 4; i < m; i++) {
        const [a, q] = [r(0, TAU), Math.sqrt(r()) * 0.26 * k]
        const b: P3 = [x + Math.cos(a) * q, 0, zed + Math.sin(a) * q]
        b[1] = l.height(b[0], b[2]) - 0.02
        const h = k * r(0.28, 0.58) * (near ? 1 : 1.25)
        const lean: P3 = [Math.cos(a) * q * 0.9 + r(-0.06, 0.06), h, Math.sin(a) * q * 0.9 + r(-0.06, 0.06)]
        const c = Math.floor(r(0, 3.99)) * 0.25
        for (const f of near ? [r(0, TAU)] : [r(0, TAU), r(0, TAU)]) {
          const w: P3 = [Math.cos(f) * h * 0.3, 0, Math.sin(f) * h * 0.3]
          const top = add(b, lean)
          const m2 = unit(add(unit(lean), [Math.cos(a), 0, Math.sin(a)], 0.35))
          for (const [e, u, v] of [[add(b, w, -1), 0.004, 0.504], [add(b, w), 0.246, 0.504], [add(top, w), 0.246, 0.992], [add(b, w, -1), 0.004, 0.504], [add(top, w), 0.246, 0.992], [add(top, w, -1), 0.004, 0.992]] as [P3, number, number][]) s.vertex(e, m2, [c + u, v], UP)
        }
        // Its head seen from above.
        if (i % 2 === 0) disc(s, r, add(add(b, lean, 0.9), UP, 0.01), h * 0.36, 1 + Math.floor(r(0, 1.99)))
      }
      if (near && r() < 0.5) disc(s, r, add(o, [r(-0.2, 0.2), 0.05, r(-0.2, 0.2)]), 0.15, 3)
    }
    // The same close to the eye: each stem with its own pairs of leaves, every pair set across the one below.
    const leafy = (x: number, zed: number, k: number) => {
      const [s, stem] = [soft.of(n(x * 0.5, 3, zed * 0.5) < 0.5 ? "riverBlade" : "riverBladeDark"), soft.of("riverStem")]
      const kind = Math.floor(n(x * 0.9 + 7, 5, zed * 0.9) * 5.5) % 4
      for (let i = 0, m = Math.round(away(x, zed) > 7 ? r(4, 6) : r(5, 8)); i < m; i++) {
        const [a, q] = [r(0, TAU), Math.sqrt(r()) * 0.3 * k]
        const b: P3 = [x + Math.cos(a) * q, 0, zed + Math.sin(a) * q]
        b[1] = l.height(b[0], b[2]) - 0.02
        const h = k * r(0.26, 0.6)
        const top = add(b, [Math.cos(a) * q * 0.7 + r(-0.07, 0.07), h, Math.sin(a) * q * 0.7 + r(-0.07, 0.07)])
        tube(stem, [b, top], 0.0036, [0.2, 0.26, 0.11], { sides: 3, caps: false })
        const pairs = Math.max(2, Math.round(h / 0.11))
        for (let j = 0; j < pairs; j++) {
          const t = (j + 0.9) / (pairs - 0.1)
          const turn = a + j * 1.57 + r(-0.3, 0.3)
          for (const e of [0, Math.PI, ...(j === pairs - 1 ? [1.6, 4.7] : [])]) {
            const d: P3 = [Math.cos(turn + e), 0, Math.sin(turn + e)]
            const side: P3 = [-d[2], 0, d[0]]
            const [L, dip] = [r(0.11, 0.17) * k * lerp(1.15, 0.72, t), r(0.05, 0.6)]
            const o = lerp3(b, top, Math.min(1, t))
            const way = [unit(add(d, UP, 0.5 - dip * 0.5)), unit(add(d, UP, -dip))]
            const mid = add(o, way[0], L * 0.5)
            const row: P3[] = [o, mid, add(mid, way[1], L * 0.5)]
            const [u, w] = [((kind + (r() < 0.15 ? 1 : 0)) % 4) * 0.25, L * 0.5]
            for (let g = 0; g < 2; g++) {
              const m2 = unit(add(cross(side, way[g]), UP, 0.4))
              const up: P3 = m2[1] < 0 ? mul(m2, -1) : m2
              for (const [c, f] of [[-1, g], [1, g], [1, g + 1], [-1, g], [1, g + 1], [-1, g + 1]]) s.vertex(add(row[f], side, c * w), up, [u + 0.125 + c * 0.122, 0.01 + f * 0.49], UP)
            }
          }
        }
      }
    }
    const disc = (s: Soup, r1: Rand, o: P3, k: number, cell: number) => {
      const a = r1(0, TAU)
      const m = unit([r1(-0.35, 0.35), 1, r1(-0.35, 0.35)])
      const e = unit(cross(m, [Math.cos(a), 0, Math.sin(a)]))
      const f = cross(e, m)
      const q = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as P2[]).map(([x, h]): [P3, P2] => [add(add(o, e, x * k), f, h * k), [cell * 0.25 + 0.125 + x * 0.122, 0.25 + h * 0.122]])
      for (const i of [0, 1, 2, 0, 2, 3]) s.vertex(q[i][0], m, q[i][1], UP)
    }
    // Lady ferns: a crown of fronds that rise, arch over and hang their tips.
    const fern = (x: number, zed: number, L: number, count: number, parts: number) => {
      const o: P3 = [x, l.height(x, zed) - 0.03, zed]
      const s = soft.of(n(x * 0.7, 9, zed * 0.7) < 0.52 ? "riverFern" : "riverFernDark")
      const a0 = r(0, TAU)
      for (let i = 0; i < count; i++) {
        const a = a0 + (i / count) * TAU + r(-0.3, 0.3)
        const [d, e]: [P3, P3] = [[Math.cos(a), 0, Math.sin(a)], [-Math.sin(a), 0, Math.cos(a)]]
        const [q, rise, turn] = [L * r(0.8, 1.18), r(0.5, 0.95), r(-0.3, 0.3)]
        const k = r() < 0.5 ? 0 : 0.5
        const at = (t: number): P3 => add(add(add(o, d, q * (0.36 * t + 0.6 * t * t)), UP, q * rise * (1.5 * t - 1.06 * t * t)), e, turn * q * t * t * 0.35)
        const w = q * 0.165
        for (let j = 0; j < parts; j++) {
          const [t0, t1] = [j / parts, (j + 1) / parts]
          const [b0, b1] = [at(t0), at(t1)]
          const m = unit(add(cross(e, unit(sub(b1, b0))), UP, 0.5))
          const up: P3 = m[1] < 0 ? mul(m, -1) : m
          for (const [x2, x3] of [[-1, 0], [0, 1]]) for (const [b, c, t] of [[b0, x2, t0], [b0, x3, t0], [b1, x3, t1], [b0, x2, t0], [b1, x3, t1], [b1, x2, t1]] as [P3, number, number][]) s.vertex(add(add(b, e, c * w), up, -Math.abs(c) * w * 0.2), unit(add(up, e, c * 0.35)), [k + 0.25 + c * 0.246, 0.004 + t * 0.992], UP)
        }
      }
    }
    // Cow parsley: a ribbed stem that forks, each fork an umbel of small white heads.
    const parsley = (x: number, zed: number, H: number) => {
      const [stem, bloom] = [soft.of("riverStem"), soft.of("riverBloom")]
      const o: P3 = [x, l.height(x, zed) - 0.03, zed]
      const green: P3 = [0.42, 0.55, 0.28]
      const head = (q: P3, k: number) => {
        for (let i = 0; i < 9; i++) {
          const [a, u] = [i * 2.4, Math.sqrt((i + 0.5) / 9) * k]
          const t: P3 = [q[0] + Math.cos(a) * u, q[1] + k * 0.55 - u * u * 2.2, q[2] + Math.sin(a) * u]
          tube(stem, [q, t], 0.0026, mul(green, 1.2), { sides: 3, caps: false })
          for (let j = 0; j < 17; j++) {
            const [b, v] = [j * 2.4 + i, Math.sqrt((j + 0.5) / 17) * k * 0.3]
            const c: P3 = [t[0] + Math.cos(b) * v, t[1] + 0.012 - (v * v * 1.1) / k, t[2] + Math.sin(b) * v]
            const w = k * r(0.1, 0.16)
            for (const f of [0, 4.2, 2.1]) bloom.vertex([c[0] + Math.cos(f + b) * w, c[1] + r(-0.3, 0.3) * w, c[2] + Math.sin(f + b) * w], unit([Math.cos(b) * 0.3, 1, Math.sin(b) * 0.3]), [f, v], mul([1, 0.98, 0.94], r(1.3, 1.9)))
          }
        }
      }
      const lean = r(0, TAU)
      const top: P3 = add(o, [Math.cos(lean) * H * 0.1, H, Math.sin(lean) * H * 0.1])
      const way = curve([o, add(lerp3(o, top, 0.5), [r(-0.03, 0.03), 0, r(-0.03, 0.03)]), top], 6)
      tube(stem, way, (f) => lerp(0.0085, 0.005, f), (f) => mul(green, 0.5 + 0.5 * f), { sides: 5, caps: false })
      head(top, H * r(0.1, 0.13))
      for (let i = 0, m = Math.round(r(2, 4)); i < m; i++) {
        const f = 2 + Math.floor(r(0, 3))
        const a = lean + 2 + i * 2.2 + r(-0.4, 0.4)
        const t = add(way[f], [Math.cos(a) * H * r(0.12, 0.24), H * r(0.18, 0.34), Math.sin(a) * H * r(0.12, 0.24)])
        tube(stem, curve([way[f], add(lerp3(way[f], t, 0.5), UP, -0.02), t], 4), (q) => lerp(0.0055, 0.0036, q), mul(green, 0.95), { sides: 4, caps: false })
        head(t, H * r(0.07, 0.1))
      }
      for (let i = 0; i < 3; i++) herbLeaf(add(way[1], UP, i * 0.05), lean + i * 2.1, H * 0.3)
    }
    const herbLeaf = (o: P3, a: number, k: number) => {
      const s = soft.of("riverFern")
      const d: P3 = [Math.cos(a), 0.35, Math.sin(a)]
      const e: P3 = [-Math.sin(a), 0, Math.cos(a)]
      const q: [P3, P2][] = [[add(o, e, -k * 0.22), [0.02, 0.1]], [add(o, e, k * 0.22), [0.48, 0.1]], [add(add(o, d, k), e, k * 0.22), [0.48, 0.99]], [add(add(o, d, k), e, -k * 0.22), [0.02, 0.99]]]
      for (const i of [0, 1, 2, 0, 2, 3]) s.vertex(q[i][0], UP, q[i][1], UP)
    }
    const spot = (near: number): P2 => r() < near ? (() => { const [a, b] = p.eyes[Math.floor(r(0, p.eyes.length - 0.001))]; const [q, w] = [r(0, TAU), Math.sqrt(r()) * 13]; return [a + Math.cos(q) * w, b + Math.sin(q) * w] })() : [r(x0, x1), r(z0, z1)]
    for (const [x, zed, k] of p.fern) fern(x, zed, k, Math.round(r(9, 13)), away(x, zed) < 9 ? 7 : 4)
    for (const [x, zed, k] of p.parsley) parsley(x, zed, k)
    for (const [x, zed, k] of p.broad) leafy(x, zed, k)
    for (let i = 0, tries = 0; i < p.herbs && tries < p.herbs * 20; tries++) {
      const [x, zed] = spot(0.5)
      const d = l.inland(x, zed)
      if (d < 0.15 || x < x0 || ctx.blocked(x, zed) || inside(p.open, x, zed)) continue
      const off = l.offWalk(x, zed)
      const want = Math.max((1 - ss(1.2, 3.4, d)) * 0.95, inside(p.lush, x, zed) ? 1 : 0, ss(2.6, 5.5, off) * 0.62) * ss(1.3, 2.4, off)
      if (want * (0.45 + 0.9 * n(x * 0.55, 14, zed * 0.55)) < 0.4 + r(0, 0.25)) continue
      i++
      const w = away(x, zed)
      herb(x, zed, r(0.62, 1.15) * (w > 12 ? 1.35 : 1), w < 12)
    }
    for (let i = 0, tries = 0; i < p.ferns && tries < p.ferns * 30; tries++) {
      const [x, zed] = spot(0.3)
      if (l.inland(x, zed) < 0.7 || x < x0 || ctx.blocked(x, zed) || inside(p.open, x, zed, 0.3) || l.offWalk(x, zed) < 2.4 || n(x * 0.45 + 30, 5, zed * 0.45) < 0.5) continue
      i++
      const w = away(x, zed)
      fern(x, zed, r(0.45, 0.95), w < 9 ? 10 : 7, w < 9 ? 6 : 3)
    }
    // Haircap moss stands out of the rest in tufts, and here and there lifts its red stalks.
    const sprig = soft.of("riverSprig")
    for (let i = 0, tries = 0; i < p.sprigs && tries < p.sprigs * 20; tries++) {
      const e = p.eyes[i % p.eyes.length]
      const [q, w] = [r(0, TAU), 1.4 + r() * 8]
      const [x, zed] = [e[0] + Math.cos(q) * w, e[1] + Math.sin(q) * w]
      if (l.inland(x, zed) < 0.8 || l.mound(x, zed) < r(0.2, 0.75) || n(x * 0.7, 61, zed * 0.7) < 0.4) continue
      i++
      const o: P3 = [x, l.height(x, zed) + 0.012, zed]
      const m = l.slope(x, zed)
      const f = r(0, TAU)
      const [k, h] = [r(0.055, 0.1), r(0.055, 0.095)]
      const c = Math.floor(r(0, 3.99)) * 0.25
      const at = (s: number, v: number): [P3, P2] => [add(add(o, [Math.cos(f), 0, Math.sin(f)], s * k), m, v * h), [c + 0.125 + s * 0.122, 0.505 + v * 0.49]]
      for (const [s, v] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { const [b, t] = at(s, v); sprig.vertex(b, unit(add(m, UP, 0.5)), t, UP) }
      if (r() > 0.62) continue
      // Its stalks stand over it, each with a brown capsule.
      const [k1, h1, c1, f1] = [r(0.05, 0.085), r(0.08, 0.14), Math.floor(r(0, 3.99)) * 0.25, f + r(-0.6, 0.6)]
      for (const [s, v] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) sprig.vertex(add(add(o, [Math.cos(f1), 0, Math.sin(f1)], s * k1), unit(add(m, UP)), v * h1), unit(add(m, UP, 0.5)), [c1 + 0.125 + s * 0.122, 0.005 + v * 0.49], UP)
    }
    // Last autumn's oak leaves, curled, lying on the pile.
    const dead = soft.of("riverFallen")
    for (let i = 0, tries = 0; i < p.leaves && tries < p.leaves * 20; tries++) {
      const [x, zed] = spot(0.9)
      if (l.inland(x, zed) < 0.3 || n(x * 0.8, 23, zed * 0.8) < 0.42) continue
      i++
      const [L, a] = [r(0.075, 0.115), r(0, TAU)]
      // Each is propped on the stems, toward whoever looks.
      const e0 = p.eyes[Math.hypot(x - p.eyes[0][0], zed - p.eyes[0][1]) < Math.hypot(x - p.eyes[p.eyes.length - 1][0], zed - p.eyes[p.eyes.length - 1][1]) ? 0 : p.eyes.length - 1]
      const m = unit(add(add(l.slope(x, zed), [r(-0.16, 0.16), 0, r(-0.16, 0.16)]), unit([e0[0] - x, 0, e0[1] - zed]), r(0, 0.14)))
      const d = unit(cross(m, [Math.cos(a), 0, Math.sin(a)]))
      const e = cross(d, m)
      const o: P3 = [x, l.height(x, zed) + 0.066, zed]
      const cell = Math.floor(r(0, 7.99))
      const [u, v] = [(cell % 4) * 0.25, cell < 4 ? 0.5 : 0]
      const [fold, curl] = [r(0.05, 0.5), r(-0.1, 0.45)]
      const at = (q: number, t: number): [P3, P2] => [add(add(add(o, e, q * L * 0.95), d, (t - 0.5) * L * 2), m, (Math.abs(q) * fold + (t - 0.5) ** 2 * curl * 3) * L), [u + 0.125 + q * 0.122, v + 0.01 + t * 0.48]]
      for (const [q0, q1] of [[-1, 0], [0, 1]]) for (const [t0, t1] of [[0, 0.5], [0.5, 1]]) for (const [q, t] of [[q0, t0], [q1, t0], [q1, t1], [q0, t0], [q1, t1], [q0, t1]]) { const [b, w] = at(q, t); dead.vertex(b, m, w, UP) }
    }
    soft.pour()
  }
)

// Reeds in the shallows, [x, z, how far they spread, how many]: green stems that lean from the wind, their last year's
// plumes still on a few of them.
export const riverReeds = defineBuilder(z.object({ stands: z.array(z.tuple([num(-90, 90), num(-90, 90), num(0, 6), z.number().int().min(1).max(300)])).max(60), water: num(-5, 1), tall: num(0.3, 3).default(1.5) }).strict(), (ctx, p) => {
  const soft = new Yard({ ...seen(ctx), rand: ctx.rand })
  const r = ctx.rand
  const [stem, plume] = [soft.of("riverReed"), soft.of("riverPlume")]
  const blade = (o: P3, a: number, L: number, w: number, lean: number, tone: P3) => {
    const d: P3 = [Math.cos(a), 0, Math.sin(a)]
    const b = a + r(0.6, 2.4)
    const s: P3 = [Math.cos(b), 0, Math.sin(b)]
    const at = (t: number): P3 => add(add(o, d, lean * t * t * L), UP, L * (t - lean * 0.55 * t * t * t))
    const m = unit(add(UP, d, 0.6))
    for (let k = 0; k < 3; k++) {
      const [t0, t1] = [k / 3, (k + 1) / 3]
      const [w0, w1] = [w * (1 - t0 ** 2.4), w * (1 - t1 ** 2.4)]
      const [c0, c1] = [mul(tone, 0.4 + 0.7 * t0), mul(tone, 0.4 + 0.7 * t1)]
      const q = [[add(at(t0), s, -w0), c0], [add(at(t0), s, w0), c0], [add(at(t1), s, w1), c1], [add(at(t1), s, -w1), c1]] as [P3, P3][]
      // Both its sides are drawn, so that neither is lit as if it faced the ground.
      for (const i of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) stem.vertex(q[i][0], m, [0, 0], q[i][1])
    }
  }
  for (const [cx, cz, spread, count] of p.stands) for (let i = 0; i < count; i++) {
    const [a, q] = [r(0, TAU), Math.sqrt(r()) * spread]
    const o: P3 = [cx + Math.cos(a) * q, p.water - 0.06, cz + Math.sin(a) * q]
    const L = p.tall * r(0.55, 1.1)
    const dry = r()
    const tone: P3 = mul(dry < 0.2 ? [0.5, 0.42, 0.24] : [0.24, 0.34, 0.17], r(0.8, 1.35))
    for (let k = 0, m = Math.round(r(5, 8)); k < m; k++) blade(o, r(0, TAU), L * r(k > 2 ? 0.3 : 0.6, k > 2 ? 0.65 : 1), r(0.007, 0.014), r(0.08, 0.5), mul(tone, r(0.75, 1.2)))
    if (r() > 0.25) continue
    const lean = r(0, TAU)
    const top: P3 = [o[0] + Math.cos(lean) * L * 0.14, o[1] + L * 1.16, o[2] + Math.sin(lean) * L * 0.14]
    tube(stem, [o, lerp3(o, top, 0.5), top], 0.0045, mul(tone, 1.1), { sides: 3, caps: false })
    for (let k = 0; k < 9; k++) {
      const b = lean + r(-1, 1)
      const f: P3 = add(top, UP, -0.032 * k)
      const e: P3 = add(f, [Math.cos(b) * r(0.02, 0.06), r(0.05, 0.13), Math.sin(b) * r(0.02, 0.06)])
      tube(plume, [f, lerp3(f, e, 0.55), e], (t) => 0.003 + 0.012 * Math.sin(Math.PI * clamp01(t * 0.9 + 0.05)), mul([0.5, 0.36, 0.23], r(0.8, 1.35)), { sides: 3, caps: false })
    }
  }
  soft.pour()
})

// A willow on the far bank, `tall` metres high. Its boughs arch over, and each lets down a tress of its own, so the crown
// falls in tiers with dark between them.
export const riverWillow = defineBuilder(z.object({ land, tall: num(2, 14).default(6.5), lean: num(-360, 360).default(0) }).strict(), (ctx, p) => {
  const r = ctx.rand.fork("withy")
  const here = new THREE.Vector3().setFromMatrixPosition(ctx.frame)
  const o: P3 = [0, lieOf(p.land).height(here.x, here.z) - 0.25 - here.y, 0]
  const y = new Yard({ ...seen(ctx), rand: r })
  const wood = y.of("berthBark")
  const H = p.tall
  const a0 = (p.lean * Math.PI) / 180
  const fork: P3 = add(o, [Math.cos(a0) * H * 0.12, H * 0.34, Math.sin(a0) * H * 0.12])
  tube(wood, curve([o, lerp3(o, fork, 0.5), fork], 6), (f) => H * (0.05 - 0.016 * f + 0.035 * Math.exp(-f * 9)), grey(0.5), { sides: 9, caps: false })
  // A tress leaves the crown outward, bends over, and hangs.
  const tress = (from: P3, out: P3, L: number, w: number, drift: number, dark: boolean) => {
    const s = y.of(dark ? "riverWithyDark" : "riverWithy")
    const col = Math.floor(r(0, 2.99)) / 3
    const a = Math.atan2(out[2], out[0]) + Math.PI / 2 + r(-0.45, 0.45)
    const e: P3 = [Math.cos(a), 0, Math.sin(a)]
    const at = (x: number, v: number): [P3, P2] => [add(add(add(from, out, drift * (1 - (1 - Math.min(1, v * 2)) ** 2)), UP, -L * v * v * (1.9 - 0.9 * v)), e, x * w * (0.5 + 0.5 * Math.min(1, v * 3))), [col + (x * 0.5 + 0.5) / 3, 1 - v]]
    const V = [0, 0.2, 0.5, 1]
    for (let k = 0; k < 3; k++) { const m = unit(add(out, UP, lerp(1.6, 0.25, V[k]))); const q = [at(-1, V[k]), at(1, V[k]), at(1, V[k + 1]), at(-1, V[k + 1])]; for (const i of [0, 3, 2, 0, 2, 1]) s.vertex(q[i][0], m, q[i][1], UP) }
  }
  // The crown is a dome, a little lumpy, thick with them outside and dark within.
  const heart: P3 = [fork[0], o[1] + H * 0.56, fork[2]]
  for (const [count, k, dark] of [[190, 1, false], [80, 0.72, true]] as [number, number, boolean][]) for (let i = 0; i < count; i++) {
    const [a, t] = [i * 2.39996 + r(-0.2, 0.2), (i + 0.5) / count]
    const [up, flat] = [1 - t, Math.sqrt(1 - (1 - t) ** 2)]
    const lump = k * (1 + 0.13 * Math.sin(a * 3 + p.lean) + 0.07 * Math.sin(a * 7)) * r(0.92, 1.06)
    const d: P3 = [Math.cos(a), 0, Math.sin(a)]
    const from = add(add(heart, d, H * 0.44 * flat * lump), UP, H * 0.44 * up * lump)
    tress(from, d, Math.max(0.7, (from[1] - o[1] - 0.25) * (up > 0.45 ? r(0.3, 0.55) : r(0.72, 1.02))), r(0.34, 0.5), lerp(0.25, 0.9, up), dark)
  }
  for (let i = 0; i < 7; i++) { const a = i * 2.4; tube(wood, curve([fork, [fork[0] + Math.cos(a) * H * 0.16, fork[1] + H * 0.26, fork[2] + Math.sin(a) * H * 0.16], [fork[0] + Math.cos(a) * H * 0.34, fork[1] + H * 0.36, fork[2] + Math.sin(a) * H * 0.34]], 5), (f) => lerp(H * 0.016, 0.02, f), grey(0.5), { sides: 4, caps: false }) }
  y.pour()
})

// `boles` are bare trunks [x, z, how thick] that stand in the mist and go up out of sight.
// Whole broad trees on crossed cards, for the far bank, each [x, z, height].
export const riverFar = defineBuilder(z.object({ land, trees: z.array(z.tuple([num(-400, 400), num(-400, 400), num(1, 60)])).max(900), boles: z.array(z.tuple([num(-400, 400), num(-400, 400), num(0.05, 2)])).max(400).default([]), crowns: z.array(z.tuple([num(-400, 400), num(-400, 400), num(1, 60)])).max(200).default([]), fringe: z.array(num(-200, 200)).length(2).optional() }).strict(), (ctx, p) => {
  const l = lieOf(p.land)
  const soft = new Yard({ ...seen(ctx), rand: ctx.rand })
  const r = ctx.rand
  for (const [x, zed, H] of p.trees) {
    const kind = Math.floor(r(0, 3.99))
    const W = H * 0.62
    const [u, v, dv] = [0.5 + (kind % 2) * 0.25, kind < 2 ? 0.5 : 0, 0.5]
    const o = Math.max(l.height(x, zed), p.land.water) - H * 0.22
    const s = soft.of("riverFarTree")
    const a = r(0, TAU)
    for (const b of [a, a + Math.PI / 2]) {
      const [c, d] = [Math.cos(b) * W, Math.sin(b) * W]
      const q: [P3, P2][] = [[[x - c, o, zed - d], [u + 0.002, v + 0.004]], [[x + c, o, zed + d], [u + 0.248, v + 0.004]], [[x + c, o + H, zed + d], [u + 0.248, v + dv - 0.004]], [[x - c, o + H, zed - d], [u + 0.002, v + dv - 0.004]]]
      for (const k of [0, 1, 2, 0, 2, 3]) s.vertex(q[k][0], unit([0.25, 0.9, 0.1]), q[k][1], UP)
    }
  }
  // The first of them, by the water, have crowns with a near and a far side: puffs of leaves on a trunk.
  for (const [x, zed, H] of p.crowns) {
    const o = Math.max(l.height(x, zed), p.land.water) - 0.2
    const top: P3 = [x + r(-0.06, 0.06) * H, o + H * 0.5, zed + r(-0.06, 0.06) * H]
    tube(soft.of("riverBarkFar"), [[x, o, zed], top], (f) => H * lerp(0.034, 0.02, f), grey(0.6), { sides: 5, caps: false })
    const many = Math.round(r(10, 14))
    for (let i = 0; i < many; i++) {
      const [a, t] = [i * 2.4 + r(-0.4, 0.4), (i + 0.5) / many]
      const q = H * 0.33 * Math.sqrt(t) * r(0.85, 1.15)
      const c: P3 = [top[0] + Math.cos(a) * q, o + H * lerp(0.82, 0.24, t ** 1.2) * r(0.94, 1.06), top[2] + Math.sin(a) * q]
      const R = H * r(0.14, 0.2)
      for (let j = 0; j < 24; j++) {
        const [b, h] = [r(0, TAU), r(-0.55, 1)]
        const e = Math.sqrt(1 - h * h)
        const d: P3 = [Math.cos(b) * e, h, Math.sin(b) * e]
        whorls(soft.of(h < r(-0.3, 0.3) ? "riverCrownLow" : "riverCrown"), r, add(c, d, R * r(0.7, 1.05)), unit(add(d, [r(-0.5, 0.5), r(-0.2, 0.5), r(-0.5, 0.5)])), H * r(0.13, 0.2), true, unit(add(d, UP, 0.4)))
      }
    }
  }
  // Sedge and bushes along the far water's edge, leaning over it.
  if (p.fringe) for (let zed = p.fringe[0]; zed < p.fringe[1]; zed += r(0.25, 0.6)) {
    let x = -60
    while (x < 0 && l.inland(x + 0.25, zed) > 0.1) x += 0.25
    const [h, w, c, s] = [r(0.5, 1.5) * r(0.6, 1), r(0.5, 1), Math.floor(r(0, 3.99)) * 0.25, soft.of("riverHerbDark")]
    const a = Math.PI / 2 + r(-0.6, 0.6)
    const b: P3 = [x - r(0, 0.7), p.land.water - 0.05, zed]
    const e: P3 = [Math.cos(a) * w, 0, Math.sin(a) * w]
    for (const [q, u, v] of [[add(b, e, -1), 0.004, 0.504], [add(b, e), 0.246, 0.504], [add(add(b, e), [0.2, h, 0]), 0.246, 0.992], [add(b, e, -1), 0.004, 0.504], [add(add(b, e), [0.2, h, 0]), 0.246, 0.992], [add(add(b, e, -1), [0.2, h, 0]), 0.004, 0.992]] as [P3, number, number][]) s.vertex(q, unit([0.5, 0.8, 0]), [c + u, v], UP)
  }
  for (const [x, zed, R] of p.boles) {
    const o = l.height(x, zed) - 0.3
    const [a, lean] = [r(0, TAU), r(0.2, 1.4)]
    const at = (h: number): P3 => [x + Math.cos(a) * lean * (h / 14) ** 1.4 + r(-0.12, 0.12), o + h, zed + Math.sin(a) * lean * (h / 14) ** 1.4 + r(-0.12, 0.12)]
    tube(soft.of("riverBarkFar"), [at(0), at(0.9), at(3), at(6), at(10), at(15)], (f) => R * (lerp(1, 0.55, f) + 0.7 * Math.exp(-f * 22)), grey(r(0.55, 0.8)), { sides: 7, caps: false })
  }
  soft.pour()
})

export const RIVERWOOD = { riverFloor, riverOn, riverOak, riverGrowth, riverReeds, riverWillow, riverFar }
