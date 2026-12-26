import * as THREE from "three"
import { z } from "zod"
import { TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { boss, courses, plate, squared } from "./cell"
import { add, grey, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP } from "./fair"
import { type Arch, type Face, gapOf, on } from "./quayside"
import { layNet, oakLeaf, sapling, standOak } from "./temple-oaks"
import { type BuildCtx, defineBuilder, num, vec3 } from "./types"
import { seen } from "./wild"
import { clamp01, cross, curve, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// The Forgotten Temple as Opus 5.6 builds it: a grove of white marble oaks whose boughs carry a vault painted with the old
// heavens, sheets of alabaster lit from behind them, and an altar ringed with silver runes. It is made for one hall, eighteen
// metres across and thirty deep, running from its door at the origin toward -z. `as` keeps the solids of the part a piece
// stands in for. The trees are temple-oaks.ts. Dressed by asset-library/alternatives/temple.ts.

const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const WHITE: P3 = [1, 1, 1]
const poured = (ctx: BuildCtx, make: (y: Yard) => void) => { const y = new Yard(ctx); make(y); y.pour() }
const cut = (a: number, b: number, every: number, make: (a: number, b: number) => void) => { const n = Math.max(1, Math.round((b - a) / every)); for (let i = 0; i < n; i++) make(lerp(a, b, i / n), lerp(a, b, (i + 1) / n)) }

// ── The hall ─────────────────────────────────────────────────────────────────
const SPAN = 9
const DEEP = 30
const SPRING = 9
const ROWS = [-5, -11, -17, -23]
const MIDS = [-2, -8, -14, -20, -26]
// Dust in the low corners, and a cold shade in whatever lies deep.
const aged = (k = 1) => (p: P3): P3 => mul(lerp3([0.74, 0.8, 0.84], [1.04, 1.02, 0.98], lumps(p[0] * 0.7 + 3, p[1] * 0.6, p[2] * 0.7)), k * lerp(0.6, 1, step(-0.1, 1.1, p[1] + 0.4 * lumps(p[0] * 2, p[2] * 2))) * lerp(0.86, 1.05, lumps(p[0] * 5, p[1] * 5, p[2] * 5)))
// A leaf too small or too high for anyone to count its lobes.
const leaf = (s: Soup, o: P3, d: P3, n: P3, k: number, tone: P3) => oakLeaf(s, o, d, n, k, tone, true)

// ── The oaks ─────────────────────────────────────────────────────────────────
// All eight are one tree (temple-oaks.ts), turned about so that no two side by side are alike.
const tplOak = defineBuilder(z.object({ x: num(-9, 9), z: num(-30, 0) }).strict(), (ctx, p) => {
  const e = Math.sign(p.x)
  const g = (Math.round((p.z + 5) / 6) % 2 ? -1 : 1) * e
  const home = (q: P3): P3 => [-e * q[0], q[1], g * q[2]]
  const own = ctx.rand(0.92, 1.06)
  const tone = (q: P3) => aged(own)([q[0] + p.x, q[1], q[2] + p.z])
  const bole = new Yard(ctx)
  const past = new Yard(seen(ctx))
  standOak(bole.of("tplBark"), past.of("tplBark"), past.of("tplLeaf"), home, -e * g < 0, ctx.rand, tone)
  bole.pour()
  past.pour()
})

// ── The heavens ──────────────────────────────────────────────────────────────
// A clustered shaft, cut across: one great roll between two lesser, each as [along the wall, out from it]. The shafts on the
// walls and the ribs they carry over the vault are the same stone.
const CLUSTER: P2[] = [[-0.29, -0.03], [-0.295, 0.05], [-0.25, 0.1], [-0.19, 0.105], [-0.145, 0.06], [-0.15, 0.13], [-0.13, 0.2], [-0.075, 0.255], [0, 0.275], [0.075, 0.255], [0.13, 0.2], [0.15, 0.13], [0.145, 0.06], [0.19, 0.105], [0.25, 0.1], [0.295, 0.05], [0.29, -0.03]]
const hollow = CLUSTER.map(([, q]) => lerp(0.42, 1.08, step(0.02, 0.22, q)))
// Where a point of the vault is: `a` round it from the foot of its left side, `d` along the hall, `up` off the plaster.
const over = (a: number, d: number, up = 0): P3 => [-Math.cos(a) * (SPAN - up), SPRING + Math.sin(a) * (SPAN - up), d]
// A carved boss where boughs meet, two rounds of leaves about an acorn cup.
function rose(s: Soup, o: P3, n: P3, k: number, tone = WHITE) {
  const x = unit(cross(Math.abs(n[1]) > 0.9 ? Z : UP, n))
  const y = cross(n, x)
  for (let i = 0; i < 15; i++) { const low = i > 8; const q = low ? ((i - 9) / 6) * TAU + 0.4 : (i / 9) * TAU; const out = add(mul(x, Math.cos(q)), y, Math.sin(q)); oakLeaf(s, add(o, n, low ? 0.07 * k : 0), unit(add(out, n, low ? 0.75 : 0.18)), unit(add(n, out, -0.3)), k * (low ? 0.62 : 1), mul(tone, low ? 1.08 : 0.9), !low) }
  boss(s, add(o, n, 0.05 * k), n, [[0.3 * k, 0], [0.31 * k, 0.1 * k], [0.24 * k, 0.2 * k], [0.12 * k, 0.27 * k], [0, 0.29 * k]], (t, a) => mul(tone, 0.7 + 0.4 * Math.abs(Math.sin(a * TAU * 5 + t * 6))), 16)
}
// Painted plaster from wall to wall between carved ribs, gilded like a missal: rows of stars, borders, a wheel at the crown of
// each bay, and the six signs on its two slopes. `bright` and `lines` are the constellations, each point where it was first
// set down.
const tplHeaven = defineBuilder(z.object({ bright: z.array(vec3).max(80).default([]), lines: z.array(z.tuple([vec3, vec3])).max(80).default([]) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const of = ([x, h, d]: P3): P2 => [Math.atan2(Math.max(0.05, h - SPRING), -x), Math.min(-0.3, Math.max(-DEEP + 0.4, d))]
  const PURLIN = (54 * Math.PI) / 180
  poured(ctx, (y) => {
    // Smoke has gathered along every rib and low down on either side.
    const soot = (a: number, d: number) => { const by = Math.min(...ROWS.map((q) => Math.abs(q - d)), 9); const along = Math.min(Math.abs(a - PURLIN), Math.abs(Math.PI - a - PURLIN), Math.abs(a - Math.PI / 2)) * SPAN; return lerp(0.42, 1, step(0.1, 1.3, by + 0.5 * lumps(a * 6, d))) * lerp(0.55, 1, step(0.05, 0.9, along + 0.3 * lumps(a * 9, d * 1.4))) * lerp(0.6, 1, step(0, 0.5, Math.sin(a))) }
    y.of("tplSky").sheet(56, 60, (u, v) => { const a = lerp(-0.02, Math.PI + 0.02, u); const d = lerp(-DEEP, 0.02, v); return over(a, d, 0.07 * (lumps(a * 3, d * 0.5) - 0.5)) }, (u, v) => [(u * Math.PI * SPAN) / 12 + (u > 0.5 ? 0.31 : 0), (v * DEEP) / 12], (u, v) => grey(soot(u * Math.PI, lerp(-DEEP, 0, v)) * lerp(0.86, 1.1, lumps(u * 17, v * 19))))
  })
  poured(seen(ctx), (y) => {
    const bark = y.of("tplMarble")
    const rib = (at: (t: number, along: number, up: number) => P3, n: number, k: number, long: number) => { const m = CLUSTER.length - 1; bark.sheet(m, n, (u, v) => { const [c, q] = CLUSTER[Math.round(u * m)]; return at(v, c * k, q * k) }, (u, v) => [u * 1.3 * k, v * long], (u, v) => { const i = Math.round(u * m); return mul(aged(1)(at(v, 0, 0)), hollow[i] * (0.8 + 0.3 * lumps(v * long * 0.8, i * 0.4, k))) }) }
    // From the head of each shaft over to the one across from it, lighter ones between, one down the crown and one to a side.
    for (const d of ROWS) rib((t, c, q) => { const a = t * Math.PI; return over(a, d - c, q + 0.28 * (1 - step(0, 0.22, Math.sin(a)))) }, 48, 1, Math.PI * SPAN)
    for (const d of [-0.2, -DEEP + 0.45]) rib((t, c, q) => over(t * Math.PI, d - c, q), 40, 0.7, Math.PI * SPAN)
    for (const [a, k] of [[PURLIN, 0.55], [Math.PI / 2, 0.7], [Math.PI - PURLIN, 0.55]]) rib((t, c, q) => over(a - c / SPAN, lerp(-0.1, -DEEP + 0.35, t), q), 40, k, DEEP)
    const roses = y.of("tplLeaf")
    const inward = (a: number): P3 => [Math.cos(a), -Math.sin(a), 0]
    for (const d of [...ROWS, ...MIDS]) rose(roses, over(Math.PI / 2, d, 0.2), inward(Math.PI / 2), 0.52)
    for (const d of MIDS) for (const a of [PURLIN, Math.PI - PURLIN]) rose(roses, over(a, d, 0.15), inward(a), 0.4)

    const star = y.of("tplStar")
    const gold = y.of("tplLine")
    // Gold leaf thins where the damp has been at it, and never all of it goes.
    const leafed = (a: number, d: number, k = 1): P3 => grey(k * lerp(0.4, 1.1, step(0.3, 0.6, lumps(a * 11, d * 1.3))))
    const put = ([a, d]: P2, R: number, rays: number, turn = r(0, 1), k = 1) => {
      const o = over(a, d, 0.02)
      const [n, t]: P3[] = [inward(a), [Math.sin(a), Math.cos(a), 0]]
      const tip = (i: number): P3 => { const q = ((i + turn) / (rays * 2)) * TAU; const l = i % 2 ? R * 0.36 : rays > 6 && i % 4 ? R * 0.7 : R; return add(add(o, t, Math.cos(q) * l), Z, Math.sin(q) * l) }
      const peak = add(o, n, R * 0.16)
      const c = leafed(a, d, k)
      const [s0, t0] = [a * SPAN + turn, d]
      for (let i = 0; i < rays * 2; i++) star.tri(peak, tip(i), tip(i + 1), [s0, t0], [s0 + R, t0], [s0, t0 + R], c, mul(c, i % 2 ? 0.86 : 0.5), mul(c, 0.5))
    }
    // A flat line of gold laid along the plaster.
    const line = (way: P2[], w: number, k = 1) => { for (let i = 0; i < way.length - 1; i++) { const [[a0, d0], [a1, d1]] = [way[i], way[i + 1]]; const [s, t] = [(a1 - a0) * SPAN, d1 - d0]; const l = Math.hypot(s, t) || 1; const [ea, ed] = [((-t / l) * w) / SPAN, (s / l) * w]; const P = (a: number, d: number, e: number) => over(a + ea * e, d + ed * e, 0.022); const [A, B] = [leafed(a0, d0, k), leafed(a1, d1, k)]; const U = (a: number, d: number, e: number): P2 => [a * SPAN - (t / l) * w * e, d + (s / l) * w * e]; gold.quad(P(a0, d0, -1), P(a1, d1, -1), P(a1, d1, 1), P(a0, d0, 1), U(a0, d0, -1), U(a1, d1, -1), U(a1, d1, 1), U(a0, d0, 1), A, B, B, A) } }
    const lay = (a0: number, d0: number, a1: number, d1: number, w: number, k = 1) => { const n = Math.max(1, Math.round(Math.hypot((a1 - a0) * SPAN, d1 - d0) / 0.55)); line(Array.from({ length: n + 1 }, (_, i): P2 => [lerp(a0, a1, i / n), lerp(d0, d1, i / n)]), w, k) }
    const ring = (a: number, d: number, R: number, w: number, k = 1, n = 48) => line(Array.from({ length: n + 1 }, (_, i): P2 => { const q = (i / n) * TAU; return [a + (Math.cos(q) * R) / SPAN, d + Math.sin(q) * R] }), w, k)
    const bays: P2[] = [[-0.2, -5], [-5, -11], [-11, -17], [-17, -23], [-23, -DEEP + 0.45]]
    const kept: [number, number, number, number][] = []
    for (const [i, [d0, d1]] of bays.entries()) for (const side of [0, 1]) {
      const A = (a: number) => (side ? Math.PI - a : a)
      const [lo, hi, e0, e1] = [0.13, PURLIN - 0.055, d0 - 0.46, d1 + 0.46]
      // A border round each slope: a broad line, a fine one inside it, and a star at each corner.
      for (const [g, w] of [[0, 0.05], [0.19, 0.02]]) { const h = g / SPAN; for (const [a, b, c, d] of [[lo + h, e0 - g, hi - h, e0 - g], [hi - h, e0 - g, hi - h, e1 + g], [hi - h, e1 + g, lo + h, e1 + g], [lo + h, e1 + g, lo + h, e0 - g]]) lay(A(a), b, A(c), d, w) }
      for (const a of [lo + 0.055, hi - 0.055]) for (const d of [e0 - 0.48, e1 + 0.48]) put([A(a), d], 0.17, 4, 0)
      // One of the six signs, taller than a man, or a moon in its courses at either end of the hall.
      const [a, d] = [(lo + hi) / 2, (d0 + d1) / 2]
      if (i % 4) {
        const is = (side ? ["ship", "star", "serpent"] : ["oak", "stag", "sheaf"])[i - 1] as Sign
        const from = gold.p.length
        const K = 2.05
        sign(gold, { o: [0, 0, 0], right: side ? [0, 0, 1] : [0, 0, -1], out: side ? [-1, 0, 0] : X }, 0, 0, K, is, 0, WHITE, 5)
        for (let q = from; q < gold.p.length; q += 3) {
          const [ox, oy, oz] = [gold.p[q], gold.p[q + 1], gold.p[q + 2]]
          const b = A(a + (oy + 0.05 * K) / SPAN)
          const w = over(b, d + oz, 0.016 + 0.085 * Math.max(-0.02, side ? -ox : ox))
          const n = inward(b)
          const t: P3 = side ? [-Math.sin(b), -Math.cos(b), 0] : [Math.sin(b), Math.cos(b), 0]
          const [nx, ny, nz] = [gold.n[q] * (side ? -1 : 1) * 11, gold.n[q + 1], gold.n[q + 2]]
          const m = unit(add(add(mul(n, nx), t, ny), Z, nz))
          const c = leafed(b, d + oz)
          for (let k = 0; k < 3; k++) { gold.p[q + k] = w[k]; gold.n[q + k] = m[k]; gold.c[q + k] *= c[k] }
        }
        kept.push([A(a), d, 2.25, 2.35])
      } else {
        for (const [R, w] of [[1.35, 0.04], [1.2, 0.02], [0.62, 0.028]]) ring(A(a), d, R, w)
        for (let q = 0; q < 24; q++) { const t = (q / 24) * TAU; const [m, l] = [0.68, q % 2 ? 0.9 : 1.14]; lay(A(a) + (Math.cos(t) * m) / SPAN, d + Math.sin(t) * m, A(a) + (Math.cos(t) * l) / SPAN, d + Math.sin(t) * l, 0.022) }
        put([A(a), d], 0.5, 8, 0)
        kept.push([A(a), d, 1.6, 1.6])
      }
    }
    // A wheel round the crown of each bay, its rays long and short, and a ring about the boss over every pair of trees.
    for (const [i, d] of MIDS.entries()) {
      const R = i === 0 ? 1.5 : 2.3
      for (const [q, w] of [[R, 0.045], [R - 0.17, 0.02], [0.86, 0.03]]) ring(Math.PI / 2, d, q, w, 1, 60)
      for (let k = 0; k < 32; k++) { const t = ((k + 0.5) / 32) * TAU; const l = k % 2 ? R - 0.6 : R - 0.24; lay(Math.PI / 2 + (Math.cos(t) * 0.94) / SPAN, d + Math.sin(t) * 0.94, Math.PI / 2 + (Math.cos(t) * l) / SPAN, d + Math.sin(t) * l, k % 2 ? 0.02 : 0.028) }
      kept.push([Math.PI / 2, d, R + 0.1, R + 0.1])
    }
    for (const d of ROWS) for (const [q, w] of [[1.02, 0.032], [0.88, 0.02]]) ring(Math.PI / 2, d, q, w, 1, 32)
    // The constellations, over all of it.
    for (const b of p.bright) put(of(b as P3), r(0.2, 0.28), 8)
    for (const [a, b] of p.lines) { const [[a0, d0], [a1, d1]] = [of(a as P3), of(b as P3)]; const m = (t: number): P2 => [lerp(a0, a1, t), lerp(d0, d1, t)]; const [u, v] = [m(0.12), m(0.88)]; lay(...u, ...v, 0.026) }
    // And in rows between, as a painter lays them with a stamp, the small stars.
    const gap = 0.82
    for (let j = 0; j * gap < DEEP - 1; j++) for (let i = 0; i < 36; i++) {
      const [a, d] = [((i + (j % 2 ? 0.75 : 0.25) + r(-0.07, 0.07)) * gap) / SPAN, -0.6 - j * gap + r(-0.06, 0.06)]
      if (a > Math.PI - 0.06 || a < 0.06) continue
      const by = Math.min(...[...ROWS, -0.2, -DEEP + 0.45].map((q) => Math.abs(q - d)))
      const near = Math.min(Math.abs(a - PURLIN), Math.abs(Math.PI - a - PURLIN), Math.abs(a - Math.PI / 2)) * SPAN
      if (by < 0.62 || near < 0.5 || r() < 0.05) continue
      if (kept.some(([ka, kd, R, W]) => ((a - ka) * SPAN / R) ** 2 + ((d - kd) / W) ** 2 < 1)) continue
      put([a, d], r() < 0.16 ? 0.105 : 0.066, r() < 0.5 ? 5 : 6, undefined, 0.92)
    }
  })
})

// ── The six signs ────────────────────────────────────────────────────────────
const SIGNS = ["oak", "stag", "sheaf", "star", "ship", "serpent", "knot"] as const
type Sign = (typeof SIGNS)[number]
// Each clan's sign, about two units across, cut proud of the face it is on. `K` is its half height in metres.
function sign(s: Soup, f: Face, u: number, v: number, K: number, is: Sign, q: number, tone: P3, sides = 7) {
  const P = (x: number, h: number, z = 0): P3 => on(f, u + x * K, v + h * K, q + z * K)
  const rod = (pts: [number, number, number?][], a: number, b: number, n = 12) => tube(s, curve(pts.map(([x, h, z]) => P(x, h, z ?? 0)), n), (t) => lerp(a, b, t) * K, tone, { sides })
  const lay = (x: number, h: number, dx: number, dh: number, k: number) => leaf(s, P(x, h, 0.03), unit(sub(P(x + dx, h + dh, 0.04), P(x, h, 0.03))), f.out, k * K, tone)
  if (is === "oak") {
    rod([[0, -0.9], [0.03, -0.4], [-0.02, 0.1], [0, 0.5]], 0.11, 0.06)
    for (const e of [-1, 1]) {
      rod([[0, -0.72], [e * 0.2, -0.88], [e * 0.5, -0.86], [e * 0.72, -0.96]], 0.06, 0.02)
      for (const [h0, x1, h1, x2, h2] of [[-0.12, 0.36, 0.1, 0.82, 0.12], [0.12, 0.34, 0.42, 0.66, 0.6], [0.36, 0.16, 0.66, 0.3, 0.94]]) { rod([[0, h0], [e * x1, h1], [e * x2, h2]], 0.05, 0.02); for (const [t, a, b] of [[1, 0.6, 0.3], [1, 0.2, 0.8], [1, 0.7, -0.4], [0.7, -0.1, 0.8], [0.7, 0.4, -0.7]]) lay(e * lerp(x1, x2, t), lerp(h1, h2, t), e * a, b, 0.27) }
    }
    lay(0, 0.55, 0, 1, 0.34)
  } else if (is === "stag") {
    plate(s, { o: P(0, 0), x: f.right, y: UP, n: f.out }, ([[0, -0.92], [0.07, -0.9], [0.115, -0.8], [0.11, -0.66], [0.095, -0.5], [0.13, -0.3], [0.19, -0.12], [0.2, 0.02], [0.14, 0.12], [0.06, 0.17], [-0.06, 0.17], [-0.14, 0.12], [-0.2, 0.02], [-0.19, -0.12], [-0.13, -0.3], [-0.095, -0.5], [-0.11, -0.66], [-0.115, -0.8], [-0.07, -0.9]] as P2[]).map(([a, b]): P2 => [a * K, b * K]), 0.09 * K, tone, 0.05 * K, [0, -0.3 * K])
    rod([[0, 0.12, 0.08], [0, -0.3, 0.12], [0, -0.78, 0.09]], 0.035, 0.05)
    // Its neck, going away behind it.
    for (const e of [-1, 1]) rod([[e * 0.1, 0.06, -0.02], [e * 0.2, -0.3, -0.04], [e * 0.36, -0.7, -0.05], [e * 0.5, -0.92, -0.05]], 0.05, 0.02)
    for (const e of [-1, 1]) {
      tube(s, curve([P(e * 0.16, 0.06, 0.04), P(e * 0.3, 0.1, 0.05), P(e * 0.46, 0.06, 0.04)], 8), (t) => [K * 0.062 * Math.sin(0.25 + t * 2.75), K * 0.022], tone, { sides: 7, across: UP })
      rod([[e * 0.08, 0.13, 0.05], [e * 0.17, 0.32, 0.05], [e * 0.44, 0.44, 0.04], [e * 0.62, 0.66, 0.03], [e * 0.6, 0.92, 0.02], [e * 0.46, 1.06, 0.02]], 0.042, 0.014, 26)
      for (const [a, b, c, d] of [[0.15, 0.27, 0.05, 0.5], [0.3, 0.39, 0.22, 0.68], [0.46, 0.455, 0.36, 0.8], [0.59, 0.6, 0.78, 0.74], [0.62, 0.78, 0.8, 0.96]]) rod([[e * a, b, 0.045], [e * (a + c) * 0.5 + e * 0.02, (b + d) / 2, 0.05], [e * c, d, 0.03]], 0.027, 0.008, 8)
      boss(s, P(e * 0.13, -0.08, 0.09), f.out, [[0.04 * K, 0], [0.03 * K, 0.02 * K], [0, 0.028 * K]], mul(tone, 0.5), 9)
    }
  } else if (is === "sheaf") {
    for (let i = -5; i <= 5; i++) {
      const t = i / 5
      rod([[t * 0.52, -0.92, 0], [t * 0.2, -0.3, 0.05 * (1 - Math.abs(t))], [t * 0.17, -0.04, 0.06 * (1 - Math.abs(t))], [t * 0.5, 0.45, 0.03], [t * 0.86, 0.72 + 0.16 * (1 - t * t), 0]], 0.03, 0.022, 16)
      for (let j = 0; j < 5; j++) for (const e of [-1, 1]) { const h = 0.42 + j * 0.1; const x = t * lerp(0.48, 0.92, j / 4); boss(s, P(x + e * 0.035, h + 0.1 * (1 - t * t), 0.03), unit(add(f.out, f.right, e * 0.4)), [[0.034 * K, 0], [0.026 * K, 0.02 * K], [0, 0.032 * K]], tone, 6) }
    }
    for (const h of [-0.2, -0.12]) rod([[-0.25, h, 0], [-0.12, h - 0.02, 0.09], [0.12, h - 0.02, 0.09], [0.25, h, 0]], 0.032, 0.032, 10)
  } else if (is === "star") {
    const o = P(0, 0, 0.14)
    const tip = (i: number): P3 => { const a = (i / 16) * TAU + Math.PI / 2; const l = i % 2 ? 0.34 : i % 4 ? 0.62 : 0.98; return P(Math.cos(a) * l, Math.sin(a) * l, 0) }
    for (let i = 0; i < 16; i++) s.tri(o, tip(i), tip(i + 1), [0, 0], [0.4, 0], [0.4, 0.3], mul(tone, 1.1), mul(tone, i % 2 ? 0.6 : 1), mul(tone, i % 2 ? 1 : 0.6))
    boss(s, P(0, 0, 0.1), f.out, [[0.14 * K, 0], [0.13 * K, 0.05 * K], [0.06 * K, 0.09 * K], [0, 0.1 * K]], tone, 16)
  } else if (is === "ship") {
    rod([[-0.92, 0.12], [-0.7, -0.3], [-0.2, -0.52], [0.3, -0.5], [0.74, -0.26], [0.96, 0.2]], 0.05, 0.05, 20)
    for (const h of [0.12, 0.24, 0.34]) rod([[-0.84 + h * 0.2, 0.04 - h * 0.62], [-0.2, -0.36 - h * 0.12 + 0.1], [0.3, -0.34 - h * 0.12 + 0.1], [0.84 - h * 0.2, 0.06 - h * 0.62]], 0.022, 0.022, 14)
    for (const [e, x] of [[-1, -0.92], [1, 0.96]]) rod([[x, 0.14], [x + e * 0.06, 0.4], [x - e * 0.08, 0.5], [x - e * 0.14, 0.36]], 0.045, 0.02, 12)
    rod([[0, -0.4], [0, 0.98]], 0.034, 0.024, 4)
    plate(s, { o: P(0, 0, 0.02), x: f.right, y: UP, n: f.out }, ([[-0.56, 0.78], [-0.62, 0.42], [-0.5, 0.02], [0.5, 0.02], [0.62, 0.42], [0.56, 0.78]] as P2[]).map(([a, b]): P2 => [a * K, b * K]), 0.06 * K, mul(tone, 0.9), 0.05 * K, [0, 0.4 * K])
    for (const x of [-0.3, 0, 0.3]) rod([[x, 0.76, 0.08], [x * 1.1, 0.4, 0.11], [x, 0.04, 0.08]], 0.014, 0.014, 6)
    for (const h of [-0.72, -0.88]) rod(Array.from({ length: 9 }, (_, i): [number, number, number] => [-0.8 + i * 0.2, h + (i % 2 ? 0.05 : -0.04), 0]), 0.024, 0.024, 26)
  } else if (is === "serpent") {
    rod(Array.from({ length: 34 }, (_, i): [number, number, number] => { const t = i / 33; const a = t * TAU * 2.1 - 1.2; const l = lerp(0.92, 0.14, t); return [Math.cos(a) * l, Math.sin(a) * l, 0.03 * Math.sin(a * 2)] }), 0.035, 0.12, 80)
    boss(s, P(0.03, 0.1, 0.06), f.out, [[0.16 * K, 0], [0.14 * K, 0.06 * K], [0.06 * K, 0.11 * K], [0, 0.12 * K]], tone, 12)
  } else {
    rod(Array.from({ length: 43 }, (_, i): [number, number, number] => { const a = (i / 42) * TAU; return [0.42 * (Math.sin(a) + 1.12 * Math.sin(2 * a)), 0.42 * (Math.cos(a) - 1.12 * Math.cos(2 * a)), 0.05 * Math.sin(3 * a)] }), 0.06, 0.06, 90)
  }
}
// The temple's own signs: bows, eyes, branches and waves strung on staves. None of them belongs to any alphabet.
const arc = (x: number, h: number, R: number, a: number, b: number, n = 7): P2[] => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(a, b, i / n) * TAU; return [x + Math.cos(t) * R, h + Math.sin(t) * R] })
const ringed = (x: number, h: number, R: number, n = 9) => arc(x, h, R, 0, 1, n)
const RUNES: P2[][][] = [
  // A bough with its leaves, under a moon.
  [[[0, 0], [0, 0.62]], [[-0.27, 0.42], [-0.12, 0.2], [0, 0.12]], [[0.27, 0.42], [0.12, 0.2], [0, 0.12]], [[-0.22, 0.66], [-0.1, 0.48], [0, 0.4]], [[0.22, 0.66], [0.1, 0.48], [0, 0.4]], ringed(0, 0.86, 0.14)],
  // An eye on a barbed staff.
  [arc(0, 0.46, 0.36, 0.13, 0.37, 7), arc(0, 0.96, 0.36, 0.63, 0.87, 7), ringed(0, 0.71, 0.085, 7), [[0, 0.56], [0, 0]], [[-0.16, 0.12], [0, 0.26], [0.16, 0.12]]],
  // Three waves between two stars.
  [[[-0.28, 0.34], [-0.14, 0.44], [0, 0.34], [0.14, 0.24], [0.28, 0.34]], [[-0.28, 0.54], [-0.14, 0.64], [0, 0.54], [0.14, 0.44], [0.28, 0.54]], [[-0.28, 0.74], [-0.14, 0.84], [0, 0.74], [0.14, 0.64], [0.28, 0.74]], ringed(0, 0.96, 0.05, 6), ringed(0, 0.1, 0.05, 6)],
  // A stone in a stone, rooted.
  [[[0, 1], [0.24, 0.68], [0, 0.36], [-0.24, 0.68], [0, 1]], [[0, 0.82], [0.11, 0.68], [0, 0.54], [-0.11, 0.68], [0, 0.82]], [[0, 0.36], [0, 0.12]], [[-0.24, 0], [0, 0.18], [0.24, 0]]],
  // A coil with four seeds about it.
  [Array.from({ length: 19 }, (_, i): P2 => { const t = i / 18; const a = t * TAU * 2 + 0.6; const l = lerp(0.27, 0.05, t); return [Math.cos(a) * l, 0.5 + Math.sin(a) * l] }), ringed(-0.24, 0.9, 0.05, 6), ringed(0.24, 0.9, 0.05, 6), ringed(-0.24, 0.1, 0.05, 6), ringed(0.24, 0.1, 0.05, 6)],
  // Two bows back to back, a seed between.
  [arc(-0.4, 0.5, 0.42, -0.16, 0.16, 7), arc(0.4, 0.5, 0.42, 0.34, 0.66, 7), ringed(0, 0.86, 0.075, 7), ringed(0, 0.14, 0.075, 7), [[-0.12, 0.5], [0.12, 0.5]]],
  // The sun on its stalk.
  [ringed(0, 0.7, 0.13, 9), ...[0, 1, 2, 3, 4, 5, 6].map((i): P2[] => { const a = (i / 7) * TAU + TAU / 4; return [[Math.cos(a) * 0.19, 0.7 + Math.sin(a) * 0.19], [Math.cos(a) * 0.3, 0.7 + Math.sin(a) * 0.3]] }), [[0, 0.34], [0, 0.04]], arc(0, 0.2, 0.2, 0.58, 0.92, 6)],
  // A cup of three seeds.
  [arc(0, 0.76, 0.28, 0.52, 0.98, 9), ringed(-0.13, 0.86, 0.05, 6), ringed(0.13, 0.86, 0.05, 6), ringed(0, 0.96, 0.05, 6), [[0, 0.48], [0, 0]], arc(0, 0.06, 0.2, 0.1, 0.4, 6)],
  // A gate with a flame in it.
  [arc(0, 0.62, 0.27, 0, 0.5, 9), [[-0.27, 0.62], [-0.27, 0.1], [-0.16, 0]], [[0.27, 0.62], [0.27, 0.1], [0.16, 0]], [[0, 0.68], [0.1, 0.44], [0, 0.22], [-0.1, 0.44], [0, 0.68]]],
  // Antlers.
  [[[0, 0], [0, 0.4]], arc(-0.22, 0.42, 0.22, 0.5, 1, 6), arc(0.22, 0.42, 0.22, 0.5, 1, 6), [[-0.44, 0.42], [-0.34, 0.78]], [[0.44, 0.42], [0.34, 0.78]], [[-0.22, 0.2], [-0.16, 0.62]], [[0.22, 0.2], [0.16, 0.62]], ringed(0, 0.88, 0.09, 7)].map((l) => l.map(([x, h]): P2 => [x * 0.75, h])),
  // A knot of three rings.
  [ringed(-0.13, 0.42, 0.16, 10), ringed(0.13, 0.42, 0.16, 10), ringed(0, 0.66, 0.16, 10), [[0, 0.26], [0, 0]], [[-0.14, 0.06], [0.14, 0.06]], [[0, 0.84], [0, 1]]],
  // Ladder of thorns.
  [[[-0.08, 0], [0.08, 0.34], [-0.08, 0.66], [0.08, 1]], [[-0.26, 0.24], [0.02, 0.22]], [[-0.02, 0.5], [0.26, 0.5]], [[-0.26, 0.78], [0, 0.8]], ringed(0.2, 0.2, 0.05, 6), ringed(-0.2, 0.52, 0.05, 6)],
]
// A place on some stone: along it, up it, and off its face.
type At = (x: number, h: number, q: number) => P3
// A groove cut along `pts` with a chisel: its two sides slope in to a floor `w` to either side, and it is drawn to a point at
// its ends. The sides are drawn first and the floors over them, so where two grooves cross they run into one another.
function groove(side: Soup, floor: Soup, at: At, pts: P2[], w: number, lit: number) {
  const n = pts.length - 1
  const ring = Math.hypot(pts[0][0] - pts[n][0], pts[0][1] - pts[n][1]) < 1e-4
  const lie = pts.map((_, i): P2 => { const [a, b] = [pts[ring && !i ? n - 1 : Math.max(0, i - 1)], pts[ring && i === n ? 1 : Math.min(n, i + 1)]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] })
  const [x0, h0] = pts[0]
  const [o, r, u, t] = [at(x0, h0, 0), at(x0 + 0.01, h0, 0), at(x0, h0 + 0.01, 0), at(x0, h0, 0.01)]
  const [ex, eh, out] = [unit(sub(r, o)), unit(sub(u, o)), unit(sub(t, o))]
  const P = (i: number, e: number, q: number) => { const end = !ring && (i === 0 || i === n); const k = w * e * (end ? 0.4 : 1); return at(pts[i][0] + lie[i][0] * k, pts[i][1] + lie[i][1] * k, q) }
  const uv = (p: P3): P2 => [p[0] + p[2] * 0.7, p[1] + p[2] * 0.7]
  for (let i = 0; i < n; i++) {
    for (const e of [-1, 1]) {
      // A side faces across the groove, so the one under it takes the light from above and the one over it is in shade.
      const turn = (j: number): P3 => unit(add(add(mul(out, 0.7), ex, -lie[j][0] * e * 0.8), eh, -lie[j][1] * e * 0.8))
      const shade = (j: number, k: number) => grey(k * lerp(0.05, 0.5, clamp01(0.5 - 0.5 * lie[j][1] * e - 0.12 * lie[j][0] * e)))
      const V = [[i, 1.85, 0.0011, 1], [i + 1, 1.85, 0.0011, 1], [i + 1, 0.8, 0.0014, 0.72], [i, 0.8, 0.0014, 0.72]].map(([j, k, q, c]) => ({ p: P(j, e * k, q), n: turn(j), c: shade(j, c) }))
      for (const k of e > 0 ? [2, 1, 0, 3, 2, 0] : [0, 1, 2, 0, 2, 3]) side.vertex(V[k].p, V[k].n, uv(V[k].p), V[k].c)
    }
    // The silver has gone dull, darkest under the upper side of the cut.
    const tone = (j: number, e: number) => grey(lit * lerp(0.5, 1.05, clamp01(0.6 - 0.55 * lie[j][1] * e)) * (0.72 + 0.5 * lumps(P(j, e, 0)[0] * 21, P(j, e, 0)[1] * 21, P(j, e, 0)[2] * 21)))
    const [A, B, C, D] = [P(i, -0.86, 0.0022), P(i + 1, -0.86, 0.0022), P(i + 1, 0.86, 0.0022), P(i, 0.86, 0.0022)]
    floor.quad(A, B, C, D, uv(A), uv(B), uv(C), uv(D), tone(i, -1), tone(i + 1, -1), tone(i + 1, 1), tone(i, 1))
  }
}
// One sign cut in the stone and run with silver. `at` takes a place in the sign's own heights to the hall. `i` says which, so
// none follows itself.
function rune(y: Yard, at: At, i: number, w = 0.036, lit = 1) {
  for (const way of RUNES[(i * 5 + Math.floor(i / 12)) % RUNES.length]) groove(y.of("tplMarble"), y.of("tplRune"), at, way, w, lit)
}

// ── The walls ────────────────────────────────────────────────────────────────
// The brow of a side wall keeps the light off what is under it.
const under = (h: number) => lerp(0.36, 1, step(7.7, 5.4, h)) * lerp(0.5, 1, step(0.2, 1.7, h))
// Light from the glass lies on the stone near it. Each arch as [along the wall, half as wide, where it springs].
const glow = (arches: P3[], u: number, h: number) => 1 + 0.75 * Math.exp(-Math.min(...arches.map(([c, R, top]) => Math.max(0, (h > top ? Math.hypot(u - c, h - top) : Math.abs(u - c)) - R - 0.3) + 3 * Math.max(0, 1.7 - h))) / 0.55)
// A band of plaited knotwork along a wall, bent a little forward so it takes the light.
const band = (y: Yard, f: Face, u0: number, u1: number, v: number, h: number, q: number, tone: P3) => cut(u0, u1, 0.5, (a, b) => y.of("tplKnot").quad(on(f, a, v, q), on(f, b, v, q), on(f, b, v + h, q + 0.02), on(f, a, v + h, q + 0.02), [a / (h * 4), 0], [b / (h * 4), 0], [b / (h * 4), 1], [a / (h * 4), 1], tone))
const roll = (s: Soup, f: Face, u0: number, u1: number, v: number, R: number, q: number, tone: P3) => { const n = Math.max(1, Math.round((u1 - u0) / 1.2)); tube(s, Array.from({ length: n + 1 }, (_, i) => on(f, lerp(u0, u1, i / n), v, q)), R, (_, a) => mul(tone, 0.72 + 0.4 * Math.max(0, Math.sin(a * TAU))), { sides: 8, caps: false }) }
// A step of stone that stands `q` out from the wall, square, its upper edge worn.
const ledge = (s: Soup, f: Face, u0: number, u1: number, v0: number, v1: number, q: number, r: Rand, k = 1) => cut(u0, u1, 1.6, (a, b) => squared(s, on(f, a + 0.004, (v0 + v1) / 2, q / 2 - 0.02), on(f, b - 0.004, (v0 + v1) / 2, q / 2 - 0.02), v1 - v0, q + 0.04, UP, r, aged(k), { chamfer: 0.02, seg: 0.8 }))
// A moulding run along a wall in lengths of stone, `prof` its section from the bottom up as [height, out]. A corner sharper
// than a right angle's half stays a corner, and a soft one is rounded.
function mould(s: Soup, f: Face, u0: number, u1: number, prof: P2[], k = 1, every = 1.7) {
  const m = prof.length - 1
  const dir = prof.slice(1).map(([v, q], i): P2 => { const [a, b] = [v - prof[i][0], q - prof[i][1]]; const l = Math.hypot(a, b) || 1; return [a / l, b / l] })
  const flat = dir.map(([a, b]) => unit(add(mul(f.out, a), UP, -b)))
  const soft = (i: number, j: number) => (j >= 0 && j < m && dir[i][0] * dir[j][0] + dir[i][1] * dir[j][1] > 0.6 ? unit(add(flat[i], flat[j])) : flat[i])
  const [lo, hi] = [Math.min(...prof.map((q) => q[1])), Math.max(...prof.map((q) => q[1]))]
  let far = 0
  for (let i = 0; i < m; i++) {
    const [[v0, q0], [v1, q1]] = [prof[i], prof[i + 1]]
    const w = Math.hypot(v1 - v0, q1 - q0)
    const [n0, n1] = [soft(i, i - 1), soft(i, i + 1)]
    const deep = (q: number, n: P3) => lerp(0.5, 1.06, step(lo, hi, q)) * lerp(0.72, 1, step(-1, 0.1, n[1]))
    cut(u0, u1, every, (a, b) => {
      const own = 0.86 + 0.24 * lumps(a * 3.1, v0 * 0.2, f.o[0] + f.o[2])
      const put = (u: number, v: number, q: number, n: P3, g: number) => s.vertex(on(f, u, v, q), n, [u, g], mul(aged(k)(on(f, u, v, q)), own * deep(q, n)))
      const [A, B] = [a + 0.004, b - 0.004]
      for (const [u, end] of [[A, 0], [B, 0], [B, 1], [A, 0], [B, 1], [A, 1]]) put(u, end ? v1 : v0, end ? q1 : q0, end ? n1 : n0, far + (end ? w : 0))
    })
    far += w
  }
  // Its two ends are closed, for wherever it stops short of a corner.
  for (const [u, e] of [[u0 + 0.004, -1], [u1 - 0.004, 1]]) for (let i = 0; i < m; i++) {
    const at = (v: number, q: number) => on(f, u, v, q)
    const [[v0, q0], [v1, q1]] = [prof[i], prof[i + 1]]
    const P = [at(v0, -0.01), at(v0, q0), at(v1, q1), at(v1, -0.01)]
    if (e > 0) P.reverse()
    s.quad(P[0], P[1], P[2], P[3], [0, v0], [q0, v0], [q1, v1], [0, v1], grey(0.7 * k))
  }
  // Behind the joints it is dark.
  s.quad(on(f, u0, prof[0][0], -0.01), on(f, u1, prof[0][0], -0.01), on(f, u1, prof[m][0], -0.01), on(f, u0, prof[m][0], -0.01), [0, 0], [1, 0], [1, 1], [0, 1], grey(0.2))
}
// The cornice: a bead, a deep hollow with leaves standing in it, and a square brow with a roll over.
const BROW: P2[] = [[0, 0], [0.005, 0.06], [0.03, 0.085], [0.065, 0.085], [0.09, 0.06], [0.1, 0.035], [0.13, 0.03], [0.24, 0.05], [0.35, 0.1], [0.43, 0.17], [0.47, 0.235], [0.475, 0.3], [0.54, 0.305], [0.545, 0.35], [0.74, 0.355], [0.76, 0.385], [0.8, 0.4], [0.84, 0.385], [0.86, 0.34], [0.87, 0]]
function cornice(y: Yard, f: Face, u0: number, u1: number, v: number) {
  mould(y.of("tplWall"), f, u0, u1, BROW.map(([h, q]): P2 => [v + h, q]), 1.06)
  const s = y.of("tplLeaf")
  // No two are cut alike, and some have been knocked off.
  cut(u0, u1, 0.36, (a, b) => { const [p, q, h] = [lumps(a * 5, v), lumps(a * 7.3, 4), lumps(a * 11, 9)]; if (h > 0.71) return; oakLeaf(s, on(f, (a + b) / 2 + (q - 0.47) * 0.09, v + 0.095, 0.04), unit(add(add(UP, f.out, 0.14 + 0.3 * p), f.right, (q - 0.47) * 0.9)), unit(add(f.out, UP, -0.2)), 0.37 + 0.13 * h, grey(0.5 + 0.45 * p), h < 0.4, -0.22 - 0.4 * p, 0.05) })
}
// A clustered shaft up a wall from its plinth to a capital of oak leaves, for a rib of the vault to stand on.
function shaft(y: Yard, f: Face, u: number, v0: number, v1: number, r: Rand) {
  const s = y.of("tplWall")
  const m = CLUSTER.length - 1
  const drums = Math.round((v1 - v0 - 0.4) / 1.35)
  const rows: [number, number, number][] = [[v0, 1.42, 0.8], [v0 + 0.1, 1.42, 1], [v0 + 0.13, 1.34, 0.6], [v0 + 0.17, 1.42, 0.9], [v0 + 0.22, 1.42, 1.05], [v0 + 0.27, 1.32, 0.8], [v0 + 0.3, 1.14, 0.6], [v0 + 0.36, 1.12, 0.8], [v0 + 0.4, 1, 0.9]]
  for (let i = 1; i <= drums; i++) { const v = lerp(v0 + 0.4, v1, i / drums); if (i < drums) rows.push([v - 0.012, 1, 1], [v - 0.004, 0.975, 0.4], [v + 0.004, 0.975, 0.4], [v + 0.012, 1, 1]) }
  rows.push([v1, 1, 1], [v1 + 0.03, 1.13, 0.9], [v1 + 0.08, 1.15, 1.05], [v1 + 0.12, 1.04, 0.7], [v1 + 0.2, 1.02, 0.7], [v1 + 0.45, 1.16, 0.62], [v1 + 0.68, 1.46, 0.8], [v1 + 0.74, 1.6, 0.9])
  const n = rows.length - 1
  s.sheet(m, n, (t, w) => { const [c, q] = CLUSTER[Math.round(t * m)]; const [v, k] = rows[Math.round(w * n)]; return on(f, u + c * k, v, q * k) }, (t, w) => [t * 1.3 + u, rows[Math.round(w * n)][0]], (t, w) => { const [v, , k] = rows[Math.round(w * n)]; const i = Math.round(t * m); return mul(aged(1)(on(f, u, v, 0)), k * lerp(0.62, 1, step(v1 + 0.2, v1 - 1.9, v)) * hollow[i] * (0.86 + 0.24 * lumps(v * 1.1, i * 0.3, u))) })
  // Two rounds of leaves, the lower standing up against the bell and the upper curling out under the slab.
  const leaves = y.of("tplLeaf")
  for (const [h, long, count, turn, curl] of [[0.13, 0.4, 5, 0, 0.5], [0.3, 0.52, 6, 0.5, 0.62]]) for (let i = 0; i < count; i++) {
    const a = ((i + turn + 0.5) / (count + turn * 0)) * Math.PI
    if (a > Math.PI) continue
    const out = add(mul(f.right, -Math.cos(a)), f.out, Math.sin(a))
    const o = on(f, u - Math.cos(a) * 0.27, v1 + h, Math.sin(a) * 0.25)
    oakLeaf(leaves, o, unit(add(UP, out, 0.28)), unit(add(out, UP, -0.25)), long, grey(r(0.92, 1.12)), false, curl)
  }
  squared(s, on(f, u - 0.52, v1 + 0.79, 0.22), on(f, u + 0.52, v1 + 0.79, 0.22), 0.12, 0.54, UP, r, aged(1.1), { chamfer: 0.025, seg: 0.6 })
}
// The ring of an arch, its orders stepping back into the wall: rolls and hollows drawn round it, scored where one stone of it
// meets the next. Behind it the wall is made good, since a course stops short of the curve.
// `keep` holds that making good to its own side, where two arches stand close.
function rings(s: Soup, f: Face, a: Arch, prof: P2[], k = 1, keep = (u: number) => u) {
  const R = a.w / 2
  const jamb = Math.max(0, a.spring - a.foot)
  const L = Math.PI * R + jamb * 2
  const lies = (g: number, d: number): P2 => {
    if (g < jamb) return [a.u - R - d, a.foot + g]
    if (g > L - jamb) return [a.u + R + d, a.foot + L - g]
    const w = (g - jamb) / R
    return [a.u - Math.cos(w) * (R + d), a.spring + Math.sin(w) * (R + d)]
  }
  const at = (g: number, d: number, q: number) => on(f, ...lies(g, d), q)
  const stones = Math.round(L / 0.62)
  const long = L / stones
  const own = Array.from({ length: stones }, (_, i) => 0.88 + 0.22 * lumps(i * 7.3 + a.u, 3))
  const spots = Array.from({ length: stones }, (_, i) => [[i * long, 0], [i * long + 0.008, 1], [(i + 0.34) * long, 1], [(i + 0.67) * long, 1], [(i + 1) * long - 0.008, 1]]).flat().concat([[L, 0]])
  const n = spots.length - 1
  const m = prof.length - 1
  const far = prof.reduce((t: number[], q, i) => [...t, i ? t[i - 1] + Math.hypot(q[0] - prof[i - 1][0], q[1] - prof[i - 1][1]) : 0], [])
  const [lo, hi] = [Math.min(...prof.map((x) => x[1])), Math.max(...prof.map((x) => x[1]))]
  const w = Math.max(...prof.map((x) => x[0]))
  s.sheet(n, m, (u, v) => {
    const [g, whole] = spots[Math.round(u * n)]
    const [d, q] = prof[Math.round(v * m)]
    // Here and there a roll has lost a piece.
    const gone = q > lerp(lo, hi, 0.55) ? 0.03 * step(0.64, 0.76, lumps(g * 2.1 + a.u * 3, d * 5, f.o[0])) : 0
    return at(g, d, q - (whole ? 0 : 0.012) - gone)
  }, (u, v) => { const i = Math.min(stones - 1, Math.floor(Math.round(u * n) / 5)); return [spots[Math.round(u * n)][0] + i * 0.73, far[Math.round(v * m)] + i * 1.31] }, (u, v) => {
    const [g, whole] = spots[Math.round(u * n)]
    const [, q] = prof[Math.round(v * m)]
    // What the glass lets in spills over the inmost edge of the stone.
    const lit = 1 + 1.3 * step(0.32, 0, prof[Math.round(v * m)][0] * (0.46 / w))
    return mul(lerp3([0.46, 0.53, 0.57], [1.1, 1.08, 1.04], step(lo, hi, q)), lit * k * (whole ? own[Math.min(stones - 1, Math.floor(g / long))] : 0.34) * (0.82 + 0.28 * lumps(g * 1.7, v * 3)))
  })
  s.sheet(Math.max(40, Math.round(L / 0.2)), 3, (u, v) => { const [x, h] = lies(u * L, w - 0.05 + v * 1.15); return on(f, keep(x), h, -0.0215) }, (u, v) => { const [x, h] = lies(u * L, w + v * 1.15); return [keep(x), h] }, (u, v) => mul(aged(1)(at(u * L, w + v * 1.15, 0)), 0.9))
}
// Three rolls with a hollow between each, and a hood over them.
const ORDERS: P2[] = [[0, -0.3], [0, -0.21], [0.02, -0.165], [0.055, -0.15], [0.085, -0.17], [0.1, -0.225], [0.125, -0.2], [0.14, -0.12], [0.17, -0.065], [0.2, -0.055], [0.235, -0.075], [0.255, -0.13], [0.275, -0.155], [0.295, -0.12], [0.305, -0.02], [0.33, 0.045], [0.38, 0.07], [0.425, 0.045], [0.45, 0], [0.46, -0.022]]
// Alabaster filling an arch, bright in the middle of it and thickening into the stone about it. Its picture is four metres across.
function pane(y: Yard, f: Face, a: Arch, q: number, k = 1) {
  const s = y.of("tplPane")
  const [R, high] = [a.w / 2 + 0.05, a.spring + a.w / 2 - a.foot]
  // Its strips crowd toward the sides, where the arch falls away steeply.
  const [nu, nv] = [18, Math.max(5, Math.round(high / 0.5))]
  const across = (u: number) => -Math.cos(u * Math.PI) * R
  const top = (x: number) => a.spring + Math.sqrt(Math.max(0, R * R - x * x))
  const at = (u: number, v: number): P3 => { const x = across(u); return on(f, a.u + x, lerp(a.foot - 0.02, top(x), v), q) }
  s.sheet(nu, nv, at, (u, v) => { const x = across(u); return [(x + a.u * 0.37) / 4, (lerp(a.foot, top(x), v) - a.foot * 0.3) / 4] }, (u, v) => { const x = across(u); const h = lerp(a.foot, top(x), v); const mid = lerp(a.foot, a.spring + R, 0.58); return mul(lerp3([0.13, 0.19, 0.23], [1.62, 1.56, 1.4], step(1.16, 0, Math.hypot(x / R, (h - mid) / (high * 0.56)))), k) }, (u, v) => on(f, u, v, q))
}
const LEFT: Face = { o: [-SPAN + 0.3, 0, 0], right: [0, 0, -1], out: X }
const RIGHT: Face = { o: [SPAN - 0.3, 0, -DEEP], right: Z, out: [-1, 0, 0] }
const WINDOWS: [number, Sign, number][] = [[-2.55, "knot", 3], [-8, "oak", 3.9], [-14, "stag", 3.9], [-20, "sheaf", 3.9], [-26.5, "knot", 3.9]]
const archOf = ([d, , w]: [number, Sign, number], e: number): Arch => ({ u: e < 0 ? -d : DEEP + d, w, foot: 1.75, spring: 4.75 - (w < 3.5 ? 0 : 0.15) })
const tplWalls = defineBuilder(z.object({}).strict(), (ctx) => {
  const r = ctx.rand
  poured(ctx, (y) => {
    const s = y.of("tplWall")
    const near = WINDOWS.map((w): P3 => [w[0], w[2] / 2, archOf(w, -1).spring])
    const cold = (c: P3) => { const own = 0.8 + 0.24 * c[1]; return (p: P3): P3 => mul(aged(1)(p), own * under(p[1]) * glow(near, p[2], p[1])) }
    for (const [f, e] of [[LEFT, -1], [RIGHT, 1]] as [Face, number][]) {
      const arches = WINDOWS.map((w) => archOf(w, e))
      courses(y, "tplWall", f, 0, DEEP, 0, 7.45, r, { gaps: arches.map((a) => gapOf({ ...a, w: a.w + 0.8 })), stops: [1.75], high: [0.62, 0.95], long: [1.4, 2.6], tone: cold })
      mould(s, f, 0, DEEP, [[0, 0.24], [0.26, 0.24], [0.3, 0.2], [0.34, 0.135], [0.4, 0.15], [0.44, 0.12], [0.45, 0]], 0.95)
      band(y, f, 0, DEEP, 1.12, 0.42, 0.012, [0.95, 0.97, 1])
      mould(s, f, 0, DEEP, [[1.56, 0], [1.565, 0.07], [1.6, 0.13], [1.63, 0.165], [1.7, 0.17], [1.73, 0.15], [1.745, 0]], 1.08)
      mould(s, f, 0, DEEP, [[7.36, 0], [7.365, 0.05], [7.395, 0.085], [7.43, 0.085], [7.46, 0.05], [7.47, 0]], 0.62)
      band(y, f, 0, DEEP, 7.48, 0.62, 0.03, grey(0.5))
      cornice(y, f, 0, DEEP, 8.12)
      for (const d of ROWS) shaft(y, f, e < 0 ? -d : DEEP + d, 0.44, 8.24, r)
      for (const [i, a] of arches.entries()) {
        const [, sort, w] = WINDOWS[i]
        const is: Sign = sort !== "knot" && e > 0 ? ({ oak: "ship", stag: "star", sheaf: "serpent" } as const)[sort as "oak" | "stag" | "sheaf"] : sort
        rings(s, f, a, ORDERS)
        // Daylight, or whatever passes for it down here, is stronger on the left.
        pane(y, f, a, -0.27, e < 0 ? 1.12 : 0.74)
        // A wheel stands in it, held off by four arms, and in the wheel is a clan's sign. What light gets by them falls on the floor.
        const iron = y.of("tplMarble")
        const [v, K] = [a.spring + 0.02, w * 0.245]
        for (const [q, R] of [[1.28, 0.055], [1.12, 0.03]]) tube(iron, Array.from({ length: 41 }, (_, k): P3 => on(f, a.u + Math.cos((k / 40) * TAU) * K * q, v + Math.sin((k / 40) * TAU) * K * q, -0.18)), R, (_, b) => mul(WHITE, 0.7 + 0.35 * Math.sin(b * TAU)), { sides: 8, caps: false })
        for (let k = 0; k < 32; k++) { const t = (k / 32) * TAU; boss(iron, on(f, a.u + Math.cos(t) * K * 1.2, v + Math.sin(t) * K * 1.2, -0.16), f.out, [[0.026, 0], [0.018, 0.018], [0, 0.024]], WHITE, 6) }
        for (const t of [0, 1, 2, 3]) { const c = (t / 4) * TAU; const long = t === 3 ? v - a.foot : w / 2 + 0.02; tube(iron, [on(f, a.u + Math.cos(c) * K * 1.28, v + Math.sin(c) * K * 1.28, -0.19), on(f, a.u + Math.cos(c) * long, v + Math.sin(c) * long, -0.19)], [0.055, 0.05], mul(WHITE, 0.9), { sides: 8, caps: false }) }
        for (const g of [-1, 1]) { const x = a.u + g * w * 0.25; tube(iron, [on(f, x, a.foot, -0.19), on(f, x, v - Math.sqrt(Math.max(0, (K * 1.28) ** 2 - (w * 0.25) ** 2)), -0.19)], [0.045, 0.045], mul(WHITE, 0.88), { sides: 8, caps: false }) }
        sign(y.of("tplSilver"), f, a.u, v, K * 0.94, is, -0.2, WHITE, 6)
      }
    }
  })
})
// What stands behind the walls and the vault, never seen: it keeps the light out everywhere but at the windows of the left wall.
const tplShell = defineBuilder(z.object({}).strict(), (ctx) => {
  poured(seen(ctx), (y) => {
    const s = y.of("tplShell")
    const [z0, z1, x] = [0.45, -31.9, -9.24]
    const pane = (a: P3, b: P3, c: P3, d: P3) => s.quad(a, b, c, d, [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    let d = z0
    const solid = (a: number, b: number, v0: number, v1: number, w0 = v0, w1 = v1) => pane([x, v0, a], [x, w0, b], [x, w1, b], [x, v1, a])
    for (const w of WINDOWS) {
      const [R, foot, spring] = [w[2] / 2, 1.75, archOf(w, -1).spring]
      solid(d, w[0] + R, -0.2, 9.3)
      for (let i = 0; i < 20; i++) { const [a, b] = [i / 20, (i + 1) / 20].map((t) => -Math.cos(t * Math.PI) * R); const up = (q: number) => spring + Math.sqrt(Math.max(0, R * R - q * q)); solid(w[0] - a, w[0] - b, -0.2, foot); solid(w[0] - a, w[0] - b, up(a), 9.3, up(b), 9.3) }
      d = w[0] - R
    }
    solid(d, z1, -0.2, 9.3)
    for (let i = 0; i < 24; i++) { const [a, b] = [i / 24, (i + 1) / 24].map((t) => t * Math.PI); const P = (t: number, q: number): P3 => [-Math.cos(t) * 9.24, 9 + Math.sin(t) * 9.24, q]; pane(P(a, z0), P(a, z1), P(b, z1), P(b, z0)) }
    for (const q of [z0, z1]) pane([-9.3, -0.2, q], [9.3, -0.2, q], [9.3, 18.4, q], [-9.3, 18.4, q])
  })
})

// The far wall: a dark low way out of it, and over that one great arch of light with an oak grown across it.
const END: Face = { o: [0, 0, -DEEP + 0.3], right: X, out: Z }
const tplEnd = defineBuilder(z.object({}).strict(), (ctx) => {
  const r = ctx.rand
  const great: Arch = { u: 0, w: 8.2, foot: 4.3, spring: 11.4 }
  const sides: Arch[] = [-6.55, 6.55].map((u) => ({ u, w: 1.8, foot: 4.35, spring: 8.4 }))
  const way: Arch = { u: 0, w: 1.24, foot: 0, spring: 2.36 }
  poured(ctx, (y) => {
    const s = y.of("tplWall")
    const cold = (c: P3) => { const own = 0.8 + 0.24 * c[1]; return (p: P3): P3 => mul(aged(1)(p), own) }
    courses(y, "tplWall", END, -SPAN + 0.2, SPAN - 0.2, 0, 17.9, r, { gaps: [{ ...great, w: great.w + 1.36 }, ...sides.map((a) => ({ ...a, w: a.w + 0.8 })), { ...way, w: way.w + 0.64 }].map(gapOf), stops: [2.2, 4.3], high: [0.62, 0.95], long: [1.3, 2.4], tone: cold })
    rings(s, END, great, ORDERS.map(([d, q]): P2 => [d * 1.7, q * 1.15]), 1.05, (u) => Math.max(-5.22, Math.min(5.22, u)))
    pane(y, END, great, -0.28, 0.98)
    for (const a of sides) { rings(s, END, a, ORDERS, 1, (u) => Math.sign(a.u) * Math.max(4.86, Math.abs(u))); pane(y, END, a, -0.27, 0.85); for (const v of [5.8, 7.3]) tube(s, [on(END, a.u - 0.9, v, -0.2), on(END, a.u + 0.9, v, -0.2)], 0.04, WHITE, { sides: 7, caps: false }); tube(s, [on(END, a.u, a.foot, -0.2), on(END, a.u, a.spring + 0.9, -0.2)], 0.045, WHITE, { sides: 7, caps: false }) }
    // Bars across the great light, for the slabs of it to sit on.
    for (const v of [6.6, 8.9, 11.2, 13.4]) { const half = v < great.spring ? great.w / 2 : Math.sqrt(Math.max(0, (great.w / 2) ** 2 - (v - great.spring) ** 2)); tube(s, [on(END, -half, v, -0.24), on(END, half, v, -0.24)], 0.035, grey(0.8), { sides: 6, caps: false }) }
    for (const u of [-2.05, 2.05]) tube(s, [on(END, u, great.foot, -0.24), on(END, u, great.spring + 3.5, -0.24)], 0.035, grey(0.8), { sides: 6, caps: false })
    rings(s, END, way, ORDERS.map(([d, q]): P2 => [d * 0.8, q * 0.9]))
    // It goes in a stride and a half, and no light goes with it.
    y.of("tplVoid").sheet(28, 8, (u, v) => { const [K, h] = [0.67, way.spring]; const L = h * 2 + Math.PI * K; const g = u * L; const q = lerp(-0.2, -1.6, v); if (g < h) return on(END, K, g, q); if (g > L - h) return on(END, -K, L - g, q); const a = (g - h) / K; return on(END, Math.cos(a) * K, h + Math.sin(a) * K, q) }, (u, v) => [u * 3.5, v * 1.4], (_, v) => grey((1 - v) ** 2.6))
    y.of("tplVoid").quad(on(END, -1, 0, -1.58), on(END, 1, 0, -1.58), on(END, 1, 3.2, -1.58), on(END, -1, 3.2, -1.58), [0, 0], [1, 0], [1, 1], [0, 1], grey(0))
    for (const [a, b] of [[-8.7, -1.74], [1.74, 8.7]]) mould(s, END, a, b, [[0, 0.22], [0.26, 0.22], [0.3, 0.19], [0.34, 0.125], [0.38, 0.12], [0.4, 0]], 0.95)
    ledge(s, END, -0.9, 0.9, 0, 0.11, 0.42, r, 1.15)
    ledge(s, END, -0.62, 0.62, 0.1, 0.2, 0.02, r, 0.8)
    // It is a small gate in its own right: a square pier to either side with the temple's signs down it, and the plait laid
    // over both from wall to wall.
    for (const e of [-1, 1]) {
      const [c, w] = [e * 1.42, 0.27]
      const face = (a: number, b: number, v0: number, v1: number, q: number, k: number) => cut(v0, v1, 0.7, (g, h) => s.quad(on(END, a, g, q), on(END, b, g, q), on(END, b, h, q), on(END, a, h, q), [a, g], [b, g], [b, h], [a, h], mul(aged(1)(on(END, a, g)), k)))
      mould(s, END, c - w - 0.07, c + w + 0.07, [[0, 0.24], [0.28, 0.24], [0.31, 0.215], [0.35, 0.225], [0.39, 0.2], [0.4, 0.13]], 1, 9)
      for (const g of [-1, 1]) { const u = c + g * w; const [a, b] = g > 0 ? [0.13, -0.02] : [-0.02, 0.13]; cut(0.38, 2.96, 0.9, (v0, v1) => s.quad(on(END, u, v0, a), on(END, u, v0, b), on(END, u, v1, b), on(END, u, v1, a), [0, v0], [0.15, v0], [0.15, v1], [0, v1], grey(0.8))) }
      face(c - w, c + w, 0.38, 2.96, 0.13, 1.04)
      // A raised border, with the signs in the field of it.
      for (const [a, b] of [[c - w + 0.05, c - w + 0.05], [c + w - 0.05, c + w - 0.05]]) tube(s, [on(END, a, 0.5, 0.13), on(END, b, 2.86, 0.13)], 0.018, WHITE, { sides: 6, caps: false })
      for (const v of [0.5, 2.86]) tube(s, [on(END, c - w + 0.05, v, 0.13), on(END, c + w - 0.05, v, 0.13)], 0.018, WHITE, { sides: 6, caps: false })
      for (let i = 0; i < 5; i++) rune(y, (a, k, q) => on(END, c + a * 0.38, 0.58 + i * 0.455 + k * 0.38, 0.13 + q), i * 2 + (e > 0 ? 5 : 0), 0.05)
      mould(s, END, c - w - 0.08, c + w + 0.08, [[2.95, 0.13], [2.97, 0.18], [3.0, 0.19], [3.03, 0.15], [3.1, 0.16], [3.2, 0.2], [3.26, 0.24], [3.27, 0.27], [3.34, 0.27], [3.345, 0]], 1.08, 9)
      for (const g of [-0.17, 0, 0.17]) oakLeaf(y.of("tplLeaf"), on(END, c + g, 3.03, 0.155), unit([g, 1, 0.25]), unit([0, -0.25, 1]), 0.23, WHITE, true, 0.5)
      // Two leaves in the corner between pier and arch.
      for (const [a, k] of [[2.45, 0.34], [2.9, 0.3], [2.0, 0.26]]) oakLeaf(y.of("tplLeaf"), on(END, e * 1.1, 3.08, 0.02), unit([-e * Math.cos(a - 1.1), -Math.sin(a - 1.1) * 0.9, 0.12]), Z, k, grey(0.95), true, 0.15)
    }
    band(y, END, -8.7, 8.7, 3.35, 0.6, 0.05, WHITE)
    mould(s, END, -8.7, 8.7, [[3.94, 0.03], [3.95, 0.1], [3.99, 0.15], [4.03, 0.15], [4.06, 0.2], [4.1, 0.28], [4.2, 0.29], [4.24, 0.27], [4.26, 0]], 1.08)
  })
  poured(seen(ctx), (y) => {
    // The first oak: its roots on the sill, its boughs held inside the arch.
    const s = y.of("tplBark")
    const leaves = y.of("tplLeaf")
    const R = great.w / 2 - 0.12
    const inside = (x: number, h: number) => (h < great.spring ? Math.abs(x) < R : Math.hypot(x, h - great.spring) < R)
    const grow = (x: number, h: number, a: number, w: number, long: number, depth: number) => {
      const n = 5
      const pts: P2[] = [[x, h]]
      let b = a
      for (let i = 0; i < n; i++) { b += r(-0.34, 0.34) + 0.05 * Math.sign(Math.cos(b)) * (depth > 1 ? -1 : 0.4); const [p, q] = pts[pts.length - 1]; const next: P2 = [p + (Math.cos(b) * long) / n, q + (Math.sin(b) * long) / n]; if (!inside(...next)) break; pts.push(next) }
      if (pts.length < 2) return
      const end = pts[pts.length - 1]
      const q = -0.17 + 0.02 * depth * r(-1, 1)
      tube(s, curve(pts.map(([p, g]) => on(END, p, g, q)), Math.max(4, pts.length)), (t) => w * lerp(1, 0.62, t) * (depth ? 1 : 1 + 0.22 * Math.exp(-t * 7)), (f, c) => mul(WHITE, 0.6 + 0.5 * lumps(c * 7 + x, f * 3 + h)), { sides: depth < 2 ? 12 : 6, caps: false })
      if (w < 0.028 || depth > 6) { for (let i = 0; i < 2; i++) { const t = b + r(-1.1, 1.1); leaf(leaves, on(END, end[0], end[1], q + 0.02), unit([Math.cos(t), Math.sin(t), r(-0.05, 0.3)]), Z, r(0.28, 0.4), grey(r(0.8, 1.15))) } return }
      const forks = depth === 0 ? 5 : r() < 0.4 ? 3 : 2
      for (let i = 0; i < forks; i++) { const t = i / (forks - 1) - 0.5; grow(end[0], end[1], b + t * (depth === 0 ? 2.5 : 1.25) + r(-0.12, 0.12), w * (forks > 2 ? 0.56 : 0.66), long * r(0.68, 0.88), depth + 1) }
    }
    grow(0, great.foot - 0.03, Math.PI / 2, 0.35, 2.78, 0)
    for (const e of [-1, 1]) for (const [x, v, w] of [[1.5, 0.12, 0.17], [2.6, 0.04, 0.13], [0.9, 0.3, 0.15]]) tube(s, curve([on(END, e * 0.12, great.foot + 0.75, -0.15), on(END, e * x * 0.4, great.foot + 0.3 + v, -0.12), on(END, e * x, great.foot + 0.06 + v * 0.3, -0.1)], 12), (t) => 0.01 + lerp(w, 0.03, t) * step(0, 0.2, t), mul(WHITE, 0.9), { sides: 9, caps: false })
  })
})

// The wall with the door in it, as it is seen by whoever has just come through.
const FRONT: Face = { o: [0, 0, -0.03], right: [-1, 0, 0], out: [0, 0, -1] }
const tplFront = defineBuilder(z.object({}).strict(), (ctx) => {
  const r = ctx.rand
  const door: Arch = { u: 0, w: 1.7, foot: 0, spring: 1.85 }
  poured(ctx, (y) => {
    const s = y.of("tplWall")
    const cold = (c: P3) => { const own = 0.8 + 0.24 * c[1]; return (p: P3): P3 => mul(aged(1)(p), own) }
    courses(y, "tplWall", FRONT, -SPAN + 0.2, SPAN - 0.2, 0, 17.9, r, { gaps: [gapOf({ ...door, w: 2.42 })], stops: [1.85, 3.3], high: [0.8, 1.2], long: [1.7, 3], tone: cold })
    rings(s, FRONT, door, ORDERS.map(([d, q]): P2 => [d * 0.9, q * 0.8 + 0.06]))
    band(y, FRONT, -8.6, 8.6, 3.3, 0.5, 0.03, WHITE)
    mould(s, FRONT, -8.7, 8.7, [[3.8, 0.03], [3.81, 0.1], [3.86, 0.15], [3.9, 0.2], [3.98, 0.2], [4, 0]], 1.08)
    for (const [a, b] of [[-8.6, -1.3], [1.3, 8.6]]) mould(s, FRONT, a, b, [[0, 0.2], [0.26, 0.2], [0.3, 0.16], [0.34, 0.1], [0.35, 0]], 0.95)
    // The stag over the door, in a wheel of leaves.
    const [v, K] = [6.5, 1.5]
    for (const [q, w] of [[1.3, 0.08], [1.1, 0.04]]) tube(s, Array.from({ length: 49 }, (_, k): P3 => on(FRONT, Math.cos((k / 48) * TAU) * K * q, v + Math.sin((k / 48) * TAU) * K * q, 0.03)), w, WHITE, { sides: 8, caps: false })
    for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU; const o = on(FRONT, Math.cos(a) * K * 1.2, v + Math.sin(a) * K * 1.2, 0.06); leaf(y.of("tplLeaf"), o, unit(add(add(mul(FRONT.right, -Math.sin(a)), UP, Math.cos(a)), FRONT.out, 0.2)), FRONT.out, 0.3, WHITE) }
    sign(s, FRONT, 0, v, K, "stag", 0.02, WHITE, 9)
    // The rough tunnel they came by, seen back through it. Its sides stand on the floor, and it begins behind the deepest of the
    // door's mouldings so that none of it comes through them.
    const rock = y.of("tplRock")
    rock.sheet(30, 10, (u, w) => { const a = Math.max(0, Math.min(1, (u - 0.2) / 0.6)) * Math.PI; const k = 1 + 0.16 * (lumps(u * 9, w * 6) - 0.5); return [Math.cos(a) * 0.95 * k, 1.55 * Math.min(1, u / 0.2, (1 - u) / 0.2) + Math.sin(a) * 1.25 * k, lerp(2.05, 0.16, w)] }, (u, w) => [u * 4, w * 2], (u, w) => grey((0.1 + 0.6 * w ** 1.6) * (0.5 + 0.8 * lumps(u * 14, w * 9))))
    y.of("tplVoid").quad([1.1, 0, 2.04], [-1.1, 0, 2.04], [-1.1, 3, 2.04], [1.1, 3, 2.04], [0, 0], [1, 0], [1, 1], [0, 1], grey(0))
  })
})

// ── Underfoot ────────────────────────────────────────────────────────────────
// Great slabs rubbed smooth, with silver let into them: a border down each side of the way, and the eight-rayed star.
// It is dark close in about the foot of whatever stands on it.
const stands = (x: number, d: number) => lerp(0.4, 1, step(0.62, 2, Math.min(...ROWS.map((q) => Math.hypot(Math.abs(x) - 5.4, d - q))))) * lerp(0.42, 1, step(3.35, 4.3, Math.hypot(x, d + 18)))
const tplFloor = defineBuilder(z.object({}).strict(), (ctx) => {
  const r = ctx.rand
  poured(ctx, (y) => {
    const s = y.of("tplFloor")
    const [W, D] = [1.22, 1.22]
    // Each slab has its own height, its edges trodden round and here and there a corner gone. Down the middle they are palest.
    const S = [0, 0.004, 0.018, 0.1, 0.5, 0.9, 0.982, 0.996, 1]
    for (let j = 0; j * D < 30.4; j++) for (let i = -8; i < 8; i++) {
      const [x0, x1] = [i * W + 0.0025, (i + 1) * W - 0.0025]
      const [z1, z0] = [0.2 - j * D - 0.0025, 0.2 - (j + 1) * D + 0.0025]
      const [k, own] = [r(0, 60), r(0.78, 1.04) * ((i + j) % 2 ? 1 : 0.9)]
      const [tip, tilt, high] = [r(-0.0035, 0.0035), r(-0.0035, 0.0035), r(-0.0035, 0.0025)]
      const lost = r() < 0.32 ? [r.pick([x0, x1]), r.pick([z0, z1]), r(0.07, 0.17)] : [99, 99, 0.1]
      const at = (u: number, v: number): P3 => {
        const [x, d] = [lerp(x0, x1, S[Math.round(u * 8)]), lerp(z1, z0, S[Math.round(v * 8)])]
        const edge = Math.min(x - x0, x1 - x, d - z0, z1 - d)
        const rough = edge < 0.03 ? 0.007 * step(0.52, 0.66, lumps(x * 9 + k, d * 9)) : 0
        return [x, 0.0125 + high + tip * (x - x0) + tilt * (d - z0) - (edge < 0.002 ? 0.011 : edge < 0.01 ? 0.0012 : 0) - rough - 0.007 * step(lost[2], lost[2] * 0.4, Math.hypot(x - lost[0], d - lost[1])), d]
      }
      s.sheet(8, 8, at, (u, v) => { const [x, , d] = at(u, v); return [x + k, d] }, (u, v) => { const [x, , d] = at(u, v); const edge = Math.min(x - x0, x1 - x, d - z0, z1 - d); const way = 1 + 0.18 * step(3, 0.8, Math.abs(x)); return mul(lerp3([0.7, 0.8, 0.84], [1.02, 1.01, 0.98], lumps(x * 0.8 + k, d * 0.8)), own * way * (edge < 0.002 ? 0.3 : edge < 0.01 ? 0.8 : 1) * (Math.hypot(x - lost[0], d - lost[1]) < lost[2] ? 0.55 : 1) * lerp(0.35, 1, step(8.7, 6.4, Math.abs(x))) * stands(x, d) * (0.84 + 0.24 * lumps(x * 4, d * 4))) })
    }
    const silver = y.of("tplSilver")
    const strip = (a: P2, b: P2, w: number) => { const d = unit([b[0] - a[0], 0, b[1] - a[1]]); const n: P3 = [-d[2], 0, d[0]]; const P = (p: P2, e: number): P3 => [p[0] + n[0] * w * e, 0.0155, p[1] + n[2] * w * e]; if (r() < 0.93) silver.quad(P(a, 1), P(b, 1), P(b, -1), P(a, -1), [a[0], a[1]], [b[0], b[1]], [b[0] + 0.04, b[1] + 0.04], [a[0] + 0.04, a[1] + 0.04], mul([0.86, 0.95, 1], r(0.22, 0.42))) }
    for (const e of [-1, 1]) for (const [x, w] of [[2.88, 0.02], [3.02, 0.011]]) cut(1.2, 13.9, 0.7, (a, b) => strip([e * x, -a], [e * x, -b], w))
    const C: P2 = [0, -9.4]
    const at = (a: number, R: number): P2 => [C[0] + Math.cos(a) * R, C[1] + Math.sin(a) * R]
    for (const [R, w] of [[2.5, 0.042], [2.3, 0.02], [0.62, 0.026]]) for (let i = 0; i < 48; i++) strip(at((i / 48) * TAU, R), at(((i + 1) / 48) * TAU, R), w)
    for (let i = 0; i < 16; i++) { const long = i % 2 ? 0.62 : i % 4 ? 1.55 : 2.32; const next = (i + 1) % 2 ? 0.62 : (i + 1) % 4 ? 1.55 : 2.32; strip(at((i / 16) * TAU, long), at(((i + 1) / 16) * TAU, next), 0.024) }
    for (let i = 0; i < 8; i++) strip(at((i / 8) * TAU, 0.62), at((i / 8) * TAU, i % 2 ? 1.55 : 2.32), 0.017)
  })
  // What has come down in all this time: marble leaves under the trees, and chips and crumbs along the walls. The way up the
  // middle is clear of it.
  poured(seen(ctx), (y) => {
    const chip = (o: P3, k: number) => {
      const s = y.of("tplMarble")
      const turn = r(0, TAU)
      const [c, n] = [Math.cos(turn), Math.sin(turn)]
      const [w, h, d] = [k * r(0.7, 1.3), k * r(0.35, 0.75), k * r(0.5, 1)]
      const P = [0, 1, 2, 3, 4, 5, 6, 7].map((i): P3 => { const up = i > 3; const t = up ? r(0.45, 0.9) : 1; const [a, b] = [(i % 4 === 1 || i % 4 === 2 ? 1 : -1) * w * t * r(0.8, 1.1), (i % 4 > 1 ? 1 : -1) * d * t * r(0.8, 1.1)]; return [o[0] + a * c - b * n, o[1] + (up ? h * r(0.75, 1.15) : -0.01), o[2] + a * n + b * c] })
      const own = r(0.7, 1.05)
      for (const [a, b, e, f, g] of [[4, 7, 6, 5, 1.05], [0, 4, 5, 1, 0.85], [1, 5, 6, 2, 0.8], [2, 6, 7, 3, 0.85], [3, 7, 4, 0, 0.8]]) s.quad(P[a], P[b], P[e], P[f], [0, 0], [0, k], [k, k], [k, 0], grey(own * g))
    }
    for (const x of [-5.4, 5.4]) for (const d of ROWS) for (let i = 0; i < 9; i++) {
      const [a, R] = [r(0, TAU), r(1.3, 2.7)]
      const o: P3 = [x + Math.cos(a) * R, 0.03, d + Math.sin(a) * R * 1.2]
      if (Math.abs(o[0]) < 3.3 || Math.abs(o[0]) > 8.2) continue
      const way = r(0, TAU)
      if (i < 6) oakLeaf(y.of("tplLeaf"), o, unit([Math.cos(way), 0.05, Math.sin(way)]), unit([r(-0.3, 0.3), 1, r(-0.3, 0.3)]), r(0.3, 0.5), grey(r(0.7, 1)), i > 2, r(-0.15, 0.25))
      else chip([o[0], 0.012, o[2]], r(0.03, 0.09))
    }
    for (let i = 0; i < 90; i++) { const e = r() < 0.5 ? -1 : 1; chip([e * (8.4 - 1.5 * r() ** 2.4), 0.012, r(-29, -0.8)], 0.02 + 0.11 * r() ** 3) }
  })
})

// ── The altar ────────────────────────────────────────────────────────────────
// The same laid on a face, about a sunk panel.
function frame(s: Soup, at: (d: number, q: number, i: number) => P3, runs: P2[][]) {
  girdle(s, (i, d, q) => at(d, q, i), runs.map((q) => [...q].reverse()), (p) => mul(aged(1.06)([p[0] + 3, 2, p[2]]), 1), 0.35, 1)
}
// A moulding carried round something square, `corner` giving the four corners of it for each place on its section. Every run of
// `runs` is one smooth piece of the section, sharp against the next, and `by` says which way it stands proud. Its edges have been
// knocked, a chip here and a longer piece there.
function girdle(s: Soup, corner: (i: number, d: number, v: number) => P3, runs: P2[][], tone: (p: P3) => P3, wear = 1, by = 0) {
  const all = runs.flat()
  const [lo, hi] = [Math.min(...all.map((q) => q[by])), Math.max(...all.map((q) => q[by]))]
  let far = 0
  for (const run of runs) {
    const m = run.length - 1
    const w = Math.hypot(run[m][0] - run[0][0], run[m][1] - run[0][1])
    for (let i = 0; i < 4; i++) {
      const long = Math.hypot(...sub(corner(i + 1, 0, 0), corner(i, 0, 0)))
      const n = Math.max(4, Math.round(long / 0.035))
      const at = (u: number, v: number): P3 => {
        const [d, h] = run[Math.round(v * m)]
        const p = lerp3(corner(i, d, h), corner(i + 1, d, h), u)
        // The parts that stand out are the parts that get hit.
        const proud = step(lerp(lo, hi, 0.45), hi, by ? h : d)
        const c = wear * proud * (0.004 * step(0.45, 0.7, lumps(p[0] * 17, p[1] * 17, p[2] * 17)) + 0.022 * step(0.66, 0.74, lumps(p[0] * 6 + 3, p[1] * 6, p[2] * 6)))
        return !c ? p : by ? lerp3(corner(i, d, h - c), corner(i + 1, d, h - c), u) : lerp3(corner(i, d - c, h), corner(i + 1, d - c, h), u)
      }
      s.sheet(n, m, at, (u, v) => [u * long + i * 0.7, far + v * w], (u, v) => { return mul(tone(at(u, v)), lerp(0.42, 1.08, step(lo, hi, run[Math.round(v * m)][by]))) })
    }
    far += w
  }
}
// Three round steps, a ring of runes let into the lowest, and the altar on the third with nothing on it.
const tplAltar = defineBuilder(z.object({}).strict(), (ctx) => {
  const r = ctx.rand
  poured(ctx, (y) => {
    const s = y.of("tplMarble")
    const G = [0, 0.22, 0.44, 0.66]
    for (const [i, R] of [3.4, 2.7, 2].entries()) {
      const [v0, v1] = [G[i], G[i + 1]]
      // The rise, a rolled nosing over it, and the tread in to the foot of the next. Each step is laid in curved stones.
      const inner = i < 2 ? [2.7, 2][i] - 0.1 : 0.02
      const prof: P2[] = [[R - 0.07, v0], [R - 0.07, v0 + 0.12], [R - 0.05, v0 + 0.14], [R - 0.012, v0 + 0.155], [R, v0 + 0.18], [R - 0.008, v0 + 0.205], [R - 0.032, v0 + 0.217], [R - 0.07, v1], ...[0.25, 0.5, 0.75].map((t): P2 => [lerp(R - 0.07, inner, t), v1 - 0.002]), [inner, v1 - 0.002]]
      const stones = Math.round(R * 4.2)
      const cuts = Array.from({ length: stones }, (_, q) => [0, 0.008, 0.1, 0.2, 0.31, 0.42, 0.53, 0.64, 0.75, 0.86, 0.992].map((t) => (q + t) / stones)).flat().concat([1])
      const own = Array.from({ length: stones + 1 }, () => r(0.84, 1.04))
      const n = cuts.length - 1
      const seam = (u: number) => Math.round(u * n) % 11 === 0
      const turn = i * 0.21
      // Knocked at the lip here and there, and hollowed at the front and the back, where feet have gone up.
      const at = (g: number, k: number, joint: boolean): P3 => {
        const a = -g * TAU - turn
        const [q, h] = prof[k]
        const lip = k > 1 && k < 8 ? 1 : 0
        const broke = lip * (0.012 * step(0.45, 0.7, lumps(Math.cos(a) * 14 + i * 4, Math.sin(a) * 14, k * 0.3)) + 0.05 * step(0.7, 0.78, lumps(Math.cos(a) * 5 + i * 9, Math.sin(a) * 5)))
        const trod = k > 4 && k < 9 ? 0.012 * Math.exp(-((Math.cos(a) * R / 0.9) ** 2)) : 0
        const c = broke + (joint ? 0.009 : 0)
        return [Math.cos(a) * (q - (k < 8 ? c : 0)), h - (lip ? c * 0.7 : joint ? 0.006 : 0) - trod, Math.sin(a) * (q - (k < 8 ? c : 0))]
      }
      const m = prof.length - 1
      for (const [k0, k1] of [[0, 7], [7, m]]) s.sheet(n, k1 - k0, (u, v) => at(cuts[Math.round(u * n)], k0 + Math.round(v * (k1 - k0)), seam(u)), (u, v) => {
        const [q, h] = prof[k0 + Math.round(v * (k1 - k0))]
        const g = cuts[Math.round(u * n)]
        const a = -g * TAU - turn
        const far = Math.floor(g * stones + 1e-6) * 1.7
        return k0 ? [Math.cos(a) * q + far, Math.sin(a) * q + far * 0.37] : [g * TAU * R + far, h + (R - q)]
      }, (u, v) => {
        const k = k0 + Math.round(v * (k1 - k0))
        const g = cuts[Math.round(u * n)]
        const a = -g * TAU - turn
        const p: P3 = [Math.cos(a) * prof[k][0], 2, Math.sin(a) * prof[k][0]]
        // Worn pale where it is walked on and grey in the angle under the next.
        const foot = k > 7 && i < 2 ? lerp(1, 0.5, step(0.5, 1, (k - 7) / (m - 7))) : 1
        const walked = k > 6 ? lerp(0.78, 1, Math.exp(-((p[0] / 1.1) ** 2)) * 0.7 + 0.5 * lumps(p[0] * 2.3, p[2] * 2.3, i)) : 1
        return mul(aged(1)(p), (seam(u) ? 0.36 : own[Math.floor(g * stones + 1e-6)]) * (k < 1 ? 0.42 : k < 2 ? 0.8 : k < 3 ? 0.6 : 1.02) * foot * walked)
      })
    }
    // The ring: a silver band to either side of it and the signs between, all cut into the tread.
    for (const R of [3.235, 2.845]) groove(s, y.of("tplRune"), (x, h, q) => { const a = x / 3; return [Math.cos(a) * (R + h), 0.2205 + q, Math.sin(a) * (R + h)] }, Array.from({ length: 121 }, (_, i): P2 => [(i / 120) * TAU * 3, 0]), 0.0125, 1.1)
    for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; const [c, n] = [Math.cos(a), Math.sin(a)]; const h = 0.27; rune(y, (u, k, q) => [c * (2.905 + k * h) - n * u * h, 0.2205 + q, n * (2.905 + k * h) + c * u * h], i, 0.044, 1) }

    // The block. Its corners are four young oaks, rooted on the step and bent under the slab.
    const [W, D, v0, v1] = [1.22, 0.57, 0.66, 1.66]
    const faces: [Face, number][] = [[{ o: [0, 0, D], right: X, out: Z }, W], [{ o: [0, 0, -D], right: [-1, 0, 0], out: [0, 0, -1] }, W], [{ o: [W, 0, 0], right: [0, 0, -1], out: X }, D], [{ o: [-W, 0, 0], right: Z, out: [-1, 0, 0] }, D]]
    for (const [f, w] of faces) mould(s, f, -w - 0.06, w + 0.06, [[v0, 0.09], [v0 + 0.09, 0.09], [v0 + 0.105, 0.065], [v0 + 0.13, 0.055], [v0 + 0.14, 0.02], [v0 + 0.145, 0]], 1, 2.6)
    for (const [f, w] of faces) cut(-w, w, 0.12, (a, b) => cut(v0, v1, 0.1, (c, d) => { const t = (u: number, v: number) => mul(aged(1.04)([u + 3, 2, v]), lerp(0.6, 1, step(0, 0.2, Math.min(u + w, w - u, v - v0, v1 - v)))); s.quad(on(f, a, c, 0), on(f, b, c, 0), on(f, b, d, 0), on(f, a, d, 0), [a, c], [b, c], [b, d], [a, d], t(a, c), t(b, c), t(b, d), t(a, d)) }))
    const bark = y.of("tplTwig")
    const leaves = y.of("tplLeaf")
    for (const e of [-1, 1]) for (const g of [-1, 1]) {
      const o: P3 = [e * (W + 0.03), 0.66, g * (D + 0.03)]
      const home = (q: P3): P3 => [o[0] + e * q[0], o[1] + q[1], o[2] + g * q[2]]
      layNet(sapling(), () => bark, home, e * g < 0, () => WHITE)
      // Leaves crowd under the edge of the slab where its boughs go up into the stone, and a few hang down the corner.
      for (const [p, d, n, k] of [
        [[-0.2, 0.93, 0.05], [-1, 0.1, 0.1], [0, 0.1, 1], 0.14], [[-0.12, 0.9, 0.07], [-0.7, -0.55, 0.25], [0.1, 0.2, 1], 0.12], [[-0.1, 0.9, 0.06], [-0.5, 0.75, 0.15], [0, -0.2, 1], 0.12], [[-0.03, 0.86, 0.07], [-0.35, -0.8, 0.2], [0, 0.2, 1], 0.12],
        [[0.05, 0.92, -0.24], [0.1, 0.1, -1], [1, 0.1, 0], 0.14], [[0.07, 0.9, -0.16], [0.25, -0.6, -0.7], [1, 0.2, 0.1], 0.12], [[0.06, 0.9, -0.14], [0.1, 0.8, -0.5], [1, -0.2, 0], 0.12], [[0.07, 0.86, -0.05], [0.2, -0.85, -0.3], [1, 0.2, 0], 0.11],
        [[0.11, 0.95, 0.1], [0.72, -0.35, 0.7], [0.5, 0.75, 0.5], 0.15], [[0.1, 0.94, 0.08], [1, 0.05, 0.1], [0.2, 0.85, 0.45], 0.13], [[0.09, 0.94, 0.1], [0.1, 0.05, 1], [0.45, 0.85, 0.2], 0.13], [[0.08, 0.88, 0.08], [0.45, -0.8, 0.4], [0.7, 0.35, 0.7], 0.12], [[0.07, 0.8, 0.07], [0.7, -0.5, 0.1], [0.5, 0.4, 0.8], 0.09], [[0.06, 0.74, 0.07], [0, -0.6, 0.75], [0.8, 0.5, 0.4], 0.09],
      ] as [P3, P3, P3, number][]) oakLeaf(leaves, home(p), unit([d[0] * e, d[1], d[2] * g]), unit([n[0] * e, n[1], n[2] * g]), k * r(0.95, 1.12), grey(r(0.78, 1)), false, r(0.1, 0.35), 0.045)
    }
    // On the front, the six signs in silver over the runes. Of the last line nothing is left but the chisel's work.
    const silver = y.of("tplSilver")
    for (const [side, [f]] of faces.slice(0, 2).entries()) {
      for (const [i, is] of (["oak", "stag", "sheaf", "ship", "star", "serpent"] as Sign[]).entries()) {
        const u = -0.9 + i * 0.36
        // Each lies in a round sunk in the stone, dark at its edge.
        boss(y.of("tplMarble"), on(f, u, 1.42, 0.0015), f.out, [[0.158, 0], [0.14, 0.0005], [0, 0.0008]], (t) => grey(lerp(0.34, 0.74, step(0, 0.7, t))), 28)
        for (const [R, w] of [[0.158, 0.012], [0.138, 0.005]]) tube(silver, Array.from({ length: 29 }, (_, k) => on(f, u + Math.cos((k / 28) * TAU) * R, 1.42 + Math.sin((k / 28) * TAU) * R, 0.004)), w, WHITE, { sides: 6, caps: false })
        sign(silver, f, u, 1.42, 0.112, is, 0.008, WHITE, side ? 4 : 5)
      }
      // A stepped moulding round the panel, and a lesser one between the signs and the letters.
      const [M, N] = [1.075, [0.872, 1.6]]
      const inset = (d: number, v: number, i: number): P3 => { const k = i % 4; return on(f, k === 1 || k === 2 ? M + d : -M - d, k > 1 ? N[1] + d : N[0] - d, v) }
      // Its section runs from the field out over the moulding to the face: a fillet, a hollow, a round and a square back.
      const FRAME: P2[][] = [[[0, 0.001], [0.0005, 0.007]], [[0.0005, 0.007], [0.008, 0.0075], [0.013, 0.01], [0.016, 0.016]], [[0.016, 0.016], [0.021, 0.0205], [0.028, 0.0215], [0.034, 0.0185]], [[0.034, 0.0185], [0.0345, 0.009], [0.044, 0.008]], [[0.044, 0.008], [0.0445, 0]]]
      frame(s, inset, FRAME)
      mould(s, f, -M, M, [[1.214, 0], [1.2145, 0.006], [1.222, 0.0065], [1.226, 0.013], [1.233, 0.0145], [1.24, 0.013], [1.244, 0.0065], [1.2515, 0.006], [1.252, 0]], 1, 0.72)
      for (let i = 0; i < 8; i++) { const [u, h] = [((i + 0.5) / 8 - 0.5) * 2.04, 0.155]; rune(y, (a, k, q) => on(f, u + a * h, 1.04 + k * h, q), i + side * 5 + 2, 0.048, 1.1) }
      for (let i = 0; i < 9; i++) { if (i % 4 === 1 || i === 6 || i === 3) continue; const [u, h] = [((i + 0.5) / 9 - 0.5) * 2, 0.115]; rune(y, (a, k, q) => on(f, u + a * h, 0.893 + k * h, q), i + side * 3 + 5, 0.042, 0.4) }
      // Someone has gone along the last line with a chisel and a maul, all from the one side, blow over blow. Each has a steep
      // dark wall above and a long pale floor of fresh stone below, and what is left of a sign shows between.
      const blows = 76
      for (let i = 0; i < blows; i++) {
        const deep = r() ** 1.5
        const [u, v] = [lerp(-1.02, 1.02, (i + r(-0.9, 1.9)) / blows), 0.945 + r(-0.042, 0.042)]
        const a = -0.75 + r(-0.55, 0.6) + (r() < 0.2 ? r(-0.9, 1.3) : 0)
        // Most are strokes. Now and then the edge has skidded, or the point has gone straight in.
        const sort = r()
        const [long, wide] = sort < 0.14 ? [r(0.07, 0.11), r(0.006, 0.01)] : sort < 0.34 ? [r(0.012, 0.02), r(0.012, 0.02)] : [lerp(0.02, 0.058, deep) * r(0.85, 1.2), lerp(0.011, 0.026, deep) * r(0.8, 1.25)]
        const [c, n] = [Math.cos(a), Math.sin(a)]
        const Q = 0.0028 + i * 0.00005
        const P = (l: number, w: number, q = 0) => on(f, u + c * l - n * w, v + n * l + c * w, Q + q)
        // The crease is where the edge of the chisel went in, nearer the upper lip. About it the lip has broken as it liked.
        const K = 7
        const crease = Array.from({ length: K + 1 }, (_, j) => { const t = j / K; return [lerp(-0.86, 0.8, t) * long, wide * (0.3 + 0.16 * Math.sin(t * 9 + i))] as P2 })
        const lip = (e: number) => crease.map(([l], j) => { const t = j / K; const full = Math.sin(clamp01(0.06 + t * 0.9) * Math.PI) ** 0.6; return [l + (j === 0 ? -0.12 : j === K ? 0.16 : r(-0.05, 0.05)) * long, e > 0 ? wide * (0.36 + 0.34 * full * r(0.6, 1.3)) : wide * (0.2 - 1.05 * full * r(0.65, 1.2))] as P2 })
        const up: P3 = add(mul(f.right, -n), UP, c)
        for (const e of [1, -1]) {
          const edge = lip(e)
          const steep = unit(add(mul(f.out, e > 0 ? 0.42 : 0.86), up, e > 0 ? -0.9 : 0.34))
          const [low, high] = e > 0 ? [0.12, 0.42] : [0.5, 1.02]
          const tone = (p: P3, k: number) => grey(k * (0.8 + 0.4 * lumps(p[0] * 60, p[1] * 60, p[2] * 60)))
          for (let j = 0; j < K; j++) {
            const [A, B, C, D] = [P(...crease[j]), P(...crease[j + 1]), P(...edge[j + 1]), P(...edge[j])]
            const V = [[A, low], [B, low], [C, high], [D, high]] as [P3, number][]
            for (const k of e > 0 ? [0, 1, 2, 0, 2, 3] : [2, 1, 0, 3, 2, 0]) s.vertex(V[k][0], steep, [V[k][0][0] + V[k][0][2], V[k][0][1]], tone(V[k][0], V[k][1]))
          }
        }
      }
      band(y, f, -W + 0.1, W - 0.1, 0.802, 0.05, 0.004, grey(0.9))
    }
    // The slab over it, its edge plaited, its top hollowed by hands.
    const [w, d, h0, h1] = [1.45, 0.8, 1.66, 1.8]
    const slab: [Face, number][] = [[{ o: [0, 0, d], right: X, out: Z }, w], [{ o: [0, 0, -d], right: [-1, 0, 0], out: [0, 0, -1] }, w], [{ o: [w, 0, 0], right: [0, 0, -1], out: X }, d], [{ o: [-w, 0, 0], right: Z, out: [-1, 0, 0] }, d]]
    // Its edge from underneath up: a square lip, a hollow, the plait in its own bed, and a square brow broken along the top.
    const corner = (i: number, q: number, h: number): P3 => { const k = i % 4; return [(k === 1 || k === 2 ? 1 : -1) * (w + q), h, (k > 1 ? -1 : 1) * (d + q)] }
    const pale = (p: P3) => aged(1.08)([p[0] + 5, 2, p[2]])
    girdle(s, corner, [[[-0.03, h0], [-0.012, h0]], [[-0.012, h0], [-0.0115, h0 + 0.011]], [[-0.0115, h0 + 0.011], [-0.019, h0 + 0.014], [-0.022, h0 + 0.022]], [[-0.022, h0 + 0.106], [-0.018, h0 + 0.111], [-0.004, h0 + 0.114]], [[-0.004, h0 + 0.114], [0, h0 + 0.118], [0, h0 + 0.134], [-0.005, h1 - 0.001], [-0.02, h1]]], pale)
    for (const [f, q] of slab) cut(0.0215 - q, q - 0.0215, 0.5, (a, b) => y.of("tplKnot").quad(on(f, a, h0 + 0.02, -0.0215), on(f, b, h0 + 0.02, -0.0215), on(f, b, h0 + 0.108, -0.0215), on(f, a, h0 + 0.108, -0.0215), [a / 0.36, 0], [b / 0.36, 0], [b / 0.36, 1], [a / 0.36, 1], grey(0.94)))
    const [uw, ud] = [w - 0.028, d - 0.028]
    s.quad([-uw, h0, -ud], [uw, h0, -ud], [uw, h0, ud], [-uw, h0, ud], [0, 0], [2.9, 0], [2.9, 1.6], [0, 1.6], grey(0.35))
    // Worn into the top of it is a round hollow, where something was set down and taken up for longer than anyone knows.
    const top = (x: number, q: number): P3 => [x, h1 - 0.014 * step(1, 0.2, Math.hypot(x / w, q / d)) - 0.034 * step(0.25, 0.06, Math.hypot(x, q + 0.1)), q]
    const [tw, td] = [w - 0.019, d - 0.019]
    s.sheet(58, 32, (u, v) => top(lerp(-tw, tw, u), lerp(td, -td, v)), (u, v) => [u * w * 2, v * d * 2], (u, v) => { const q: P2 = [lerp(-w, w, u), lerp(d, -d, v)]; return mul(aged(1.02)([q[0] + 5, 2, q[1]]), lerp(0.62, 1, step(0.05, 0.25, Math.hypot(q[0], q[1] + 0.1)))) })
  })
})

// ── Light in the dust ─────────────────────────────────────────────────────────
// From each of the three far windows of the left wall two thin sheets of it lie along the way the light falls, turned either way from square to
// whoever has just come in. One seen on its edge would be a bright line.
const tplShafts = defineBuilder(z.object({ way: vec3, eye: vec3.default([0.6, 1.8, -1]), long: num(1, 30).default(11) }).strict(), (ctx, p) => {
  poured(seen(ctx), (y) => {
    const s = y.of("tplShaft")
    const way = unit(p.way as P3)
    for (const [d, , w] of WINDOWS.slice(2)) for (const [turn, dim] of [[-0.55, 1], [0.55, 1]]) {
      const o: P3 = [-SPAN + 0.35, 4.5, d]
      const a = unit(cross(way, sub(p.eye as P3, add(o, way, p.long * 0.45))))
      const side = add(mul(a, Math.cos(turn)), cross(way, a), Math.sin(turn))
      // It thins to nothing all round, so no edge of it is ever seen. The picture on it is clear at its foot and thickens
      // upward, so how thick the light is sets how far up the picture each corner looks.
      const thick = (u: number, v: number) => 0.53 * dim * step(0, 0.26, u) * step(1, 0.74, u) * step(0, 0.3, v) * step(1, 0.35, v) * (0.7 + 0.3 * lumps(u * 6 + d, turn * 3))
      const upTo = (k: number) => (k < 0.4 ? k * 0.75 : 0.3 + (k - 0.4) * 3)
      s.sheet(26, 16, (u, v) => add(add(o, side, (u - 0.5) * w * (1.25 + v * 0.25)), way, v * p.long), (u, v) => [u, upTo(thick(u, v))], () => grey(1))
    }
  })
})

export const TEMPLE = { tplShafts, tplShell, tplOak, tplHeaven, tplWalls, tplEnd, tplFront, tplFloor, tplAltar }
