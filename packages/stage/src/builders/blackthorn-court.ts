import { z } from "zod"
import { TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { foil, spray } from "./blackthorn-house"
import { acanthus, spandrel } from "./blackthorn-kit"
import { add, grey, lerp, lerp3, mul, type P2, type P3, sub, timber, turned, unit, UP } from "./fair"
import { type Arch, archway, type Face, gapOf, moulding, on } from "./quayside"
import { type BuildCtx, defineBuilder, num, size, vec2, vec3 } from "./types"
import { held, hold } from "./wild"
import { cross, curve, flame, len, lump, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// The Blackthorn mansion from outside, as Opus 5.6 builds it: a great front of pale cut stone with the ball in its windows,
// round towers under lead, wrought gates on the street, and a frosted garden with a grate in the far corner of it. Everything
// solid keeps the set's own footprint through `as`. Dressed by asset-library/alternatives/blackthorn-court.ts. Its arches and
// mouldings are the riverfront's (quayside.ts).

// ── Tones and measures ───────────────────────────────────────────────────────
const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const WHITE: P3 = [1, 1, 1]
const DOWN: P3 = [0, -1, 0]
const both = [-1, 1] as const
const CUT: P3[] = [[0.86, 0.79, 0.66], [0.74, 0.68, 0.57], [0.98, 0.9, 0.76], [0.64, 0.6, 0.53], [0.84, 0.74, 0.57], [0.7, 0.68, 0.63]]
const PAVE: P3[] = [[0.62, 0.64, 0.62], [0.52, 0.55, 0.55], [0.72, 0.72, 0.67], [0.58, 0.57, 0.53], [0.66, 0.68, 0.68]]
const TRIM: P3 = [0.94, 0.91, 0.85]
const BRONZE: P3 = [0.62, 0.46, 0.24]
const IRON: P3 = [0.8, 0.8, 0.8]
const FROST: P3 = [1.02, 1.14, 1.3]
const [HALF, FRONT, BAY] = [23, -18, 4.08]
const near = (d: number, reach: number) => Math.exp(-((d / reach) ** 2))
type Cell = [number, number, number, number]
// Where each view is in the picture of the ball (scripts/stage-textures-blackthorn.mjs, `ball`).
const ball = (i: number): Cell => [(i % 4) * 0.25 + 0.004, 0.502, (i % 4) * 0.25 + 0.246, 0.998]
const quiet = (i: number): Cell => [0.504 + (i % 2) * 0.25, 0.004, 0.746 + (i % 2) * 0.25, 0.498]
const HALL: Cell = [0.004, 0.004, 0.496, 0.498]

// ── Stone ────────────────────────────────────────────────────────────────────
// One dressed block, its edges cut back by `chip`.
function cut(s: Soup, f: Face, u0: number, v0: number, u1: number, v1: number, q: number, tone: P3, r: Rand, chip = 0.025) {
  if (u1 - u0 < 0.05 || v1 - v0 < 0.05) return
  const c = Math.min(chip, (u1 - u0) * 0.2, (v1 - v0) * 0.2)
  const [ou, ov] = [r(0, 5), r(0, 5)]
  const j = () => r(-0.3, 0.3) * Math.min(c, 0.03)
  const inner = ([[u0 + c, v0 + c], [u1 - c, v0 + c], [u1 - c, v1 - c], [u0 + c, v1 - c]] as P2[]).map(([a, b]) => ({ p: on(f, a + j(), b + j(), q + j()), t: [ou + a - u0, ov + b - v0] as P2 }))
  const outer = ([[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as P2[]).map(([a, b]) => ({ p: on(f, a, b, q - c * 1.2), t: [ou + a - u0, ov + b - v0] as P2 }))
  s.quad(inner[0].p, inner[1].p, inner[2].p, inner[3].p, inner[0].t, inner[1].t, inner[2].t, inner[3].t, tone)
  for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; s.quad(outer[i].p, outer[k].p, inner[k].p, inner[i].p, outer[i].t, outer[k].t, inner[k].t, inner[i].t, mul(tone, [0.45, 0.75, 1.15, 0.75][i])) }
}
// Courses of them, broken round the openings.
function wall(s: Soup, f: Face, u0: number, u1: number, v0: number, v1: number, r: Rand, holes: Arch[] = [], { high = [0.4, 0.52] as P2, long = [0.75, 1.4] as P2, q = 0, shade = 1, chip = 0.025, ivy = 0 } = {}) {
  const gaps = holes.map(gapOf)
  for (const a of holes) if (a.spring + a.w / 2 + 0.6 < v1 + 0.5) spandrel(s, on(f, a.u, a.spring, q - 0.06), f.right, UP, a.w + 1, a.w / 2 + 0.6, a.w / 2, mul(CUT[3], 0.4))
  const stops = holes.flatMap((a) => [a.foot, a.spring]).filter((v) => v > v0 && v < v1).sort((a, b) => a - b)
  for (let v = v0; v < v1 - 0.05; ) {
    let top = v + r(high[0], high[1])
    if (v1 - top < high[0] * 0.7) top = v1
    const stop = stops.find((e) => e > v + 0.12 && e < top + high[0] * 0.6)
    if (stop) top = stop
    const open = gaps.map((g) => g(v + 0.02)).filter((g): g is P2 => !!g).sort((a, b) => a[0] - b[0])
    let from = u0
    const runs: P2[] = []
    for (const [a, b] of open) { if (a > from) runs.push([from, a]); from = Math.max(from, b) }
    if (from < u1) runs.push([from, u1])
    // Mortar behind the joints, or the light of the rooms comes through them.
    for (const [a, b] of runs) s.quad(on(f, a, v - 0.03, q - 0.055), on(f, b, v - 0.03, q - 0.055), on(f, b, top + 0.03, q - 0.055), on(f, a, top + 0.03, q - 0.055), [a, v], [b, v], [b, top], [a, top], mul(CUT[3], 0.4))
    for (const [a, b] of runs) for (let u = a; u < b - 0.02; ) {
      let end = u + r(long[0], long[1])
      if (b - end < long[0] * 0.6) end = b
      const [x, y, zed] = on(f, (u + end) / 2, (v + top) / 2)
      // Damp climbs from the foot. Rain runs dark under every ledge.
      const damp = lerp(0.5, 1, step(0, 1.5, y + lumps(x, 3, zed) * 0.6))
      const rain = (1 - 0.34 * near(v1 - y, 0.7) * lumps(x * 1.9, 4, zed * 1.9) * 1.6) * (1 - 0.34 * step(0.52, 0.74, lumps(x * 1.3 + 9, y * 0.12, zed * 1.3)))
      const old = lerp(0.62, 1.12, lumps(x * 0.42 + 5, y * 0.4, zed * 0.42))
      const moss = ivy * step(0.5, 0.75, lumps(x * 0.6, y * 0.7 + 8, zed * 0.6) + 0.2 * step(1.6, 0, y))
      const tone = mul(r.pick(CUT), old * damp * rain * shade * (r() < 0.14 ? r(0.66, 0.82) : r(0.88, 1.12)))
      cut(s, f, u, v, end, top, q + r(-0.01, 0.014), lerp3(tone, [tone[0] * 0.5, tone[1] * 0.66, tone[2] * 0.5], moss), r, chip)
      u = end
    }
    v = top
  }
}
// A bar of stone, wood or iron between two points, square in section.
const bar = (s: Soup, a: P3, b: P3, w: number, t: number, face: P3, tone: P3, r: Rand) => timber(s, a, b, w, t, face, tone, r, { back: true, wander: 0 })
// A block standing on `o`, its faces dressed.
function pier(s: Soup, o: P3, w: number, h: number, d: number, tone: P3, r: Rand, chip = 0.02) {
  const faces: [Face, number][] = [[{ o: add(o, Z, d / 2), right: X, out: Z }, w], [{ o: add(o, Z, -d / 2), right: [-1, 0, 0], out: [0, 0, -1] }, w], [{ o: add(o, X, w / 2), right: [0, 0, -1], out: X }, d], [{ o: add(o, X, -w / 2), right: Z, out: [-1, 0, 0] }, d]]
  for (const [f, L] of faces) cut(s, f, -L / 2, 0, L / 2, h, 0, tone, r, chip)
  const c = chip
  const t = add(o, UP, h - 0.002)
  s.quad(add(t, [-w / 2 + c, 0, d / 2 - c]), add(t, [w / 2 - c, 0, d / 2 - c]), add(t, [w / 2 - c, 0, -d / 2 + c]), add(t, [-w / 2 + c, 0, -d / 2 + c]), [0, 0], [w, 0], [w, d], [0, d], mul(tone, 1.15))
  // Its underside, for what stands out over something else.
  if (o[1] > 0.4) s.quad(add(o, [-w / 2, 0, -d / 2]), add(o, [w / 2, 0, -d / 2]), add(o, [w / 2, 0, d / 2]), add(o, [-w / 2, 0, d / 2]), [0, 0], [w, 0], [w, d], [0, d], mul(tone, 0.35))
}
// Slabs under foot, from `a` to `b`, with their arrises worn.
function flags(s: Soup, x0: number, z0: number, x1: number, z1: number, h: number, each: number, tone: P3, r: Rand) {
  const rows = Math.max(1, Math.round((z1 - z0) / each))
  for (let j = 0; j < rows; j++) {
    const [a, b] = [lerp(z0, z1, j / rows), lerp(z0, z1, (j + 1) / rows)]
    for (let x = x0 - (j % 2 ? each * 0.5 : 0); x < x1; ) {
      const e = x + each * r(0.8, 1.3)
      const [p, q] = [Math.max(x0, x) + 0.006, Math.min(x1, e) - 0.006]
      x = e
      if (q - p < 0.06) continue
      const k = mul(tone, r(0.78, 1.14))
      const c = 0.018
      const [u, v] = [r(0, 4), r(0, 4)]
      const at = (m: number, n: number, d: number): P3 => [m, h - d, n]
      const [A, B, C, D] = [at(p + c, b - c - 0.006, 0), at(q - c, b - c - 0.006, 0), at(q - c, a + c + 0.006, 0), at(p + c, a + c + 0.006, 0)]
      const [E, F, G, H] = [at(p, b - 0.006, 0.03), at(q, b - 0.006, 0.03), at(q, a + 0.006, 0.03), at(p, a + 0.006, 0.03)]
      s.quad(A, B, C, D, [u, v], [u + q - p, v], [u + q - p, v + b - a], [u, v + b - a], k)
      for (const [m, n, o, w] of [[E, F, B, A], [F, G, C, B], [G, H, D, C], [H, E, A, D]]) s.quad(m, n, o, w, [u, v], [u + 0.5, v], [u + 0.5, v + 0.03], [u, v + 0.03], mul(k, 0.5))
    }
  }
}
// Snow left along a ledge: `v` up a face, from `q0` to `q1` out from it, thick in some places and gone in others.
function drift(s: Soup, f: Face, u0: number, u1: number, v: number, q0: number, q1: number, r: Rand, k = 1) {
  const seed = r(0, 60)
  const deep = (u: number, w: number) => 0.6 * k * (lumps(u * 0.7 + seed, w * 1.4, 2) + 0.35 * lumps(u * 3.1 + seed, w * 2, 5) - 0.6) * Math.sin(Math.PI * (0.12 + 0.76 * w)) ** 0.5
  s.sheet(Math.max(6, Math.round((u1 - u0) * 5)), 5, (a, b) => { const u = lerp(u0, u1, a); return on(f, u, v + Math.max(-0.03, deep(u, b)), lerp(q1 + 0.012, q0, b)) }, (a, b) => [a * (u1 - u0), b * (q1 - q0)], (a, b) => mul(FROST, 0.72 + 0.4 * step(0, 0.06, deep(lerp(u0, u1, a), b))))
}
// ── Rails of stone ───────────────────────────────────────────────────────────
const VASE: P2[] = [[0.075, 0], [0.075, 0.07], [0.05, 0.1], [0.042, 0.14], [0.072, 0.21], [0.094, 0.31], [0.09, 0.4], [0.062, 0.52], [0.042, 0.64], [0.038, 0.73], [0.058, 0.77], [0.058, 0.81], [0.044, 0.85], [0.072, 0.92], [0.075, 1]]
const FARVASE: P2[] = [[0.075, 0], [0.045, 0.12], [0.094, 0.34], [0.04, 0.7], [0.075, 1]]
// Fat turned balusters between a plinth and a coping, with a panelled pedestal at each of `posts`.
function balustrade(y: Yard, f: Face, u0: number, u1: number, v: number, tall: number, r: Rand, { posts = [] as number[], fine = 2, tone = TRIM, every = 0.29, deep = 0.3, wide = 0.56, carved = false, of = "bgTrim", snow = 0 } = {}) {
  const s = y.of(of)
  const [foot, cap] = [0.14, 0.15]
  const back: Face = { o: f.o, right: mul(f.right, -1), out: mul(f.out, -1) }
  const strip = (h0: number, h1: number, d: number, k: number) => {
    for (const [g, a, b] of [[f, u0, u1], [back, -u1, -u0]] as [Face, number, number][]) cut(s, g, a, h0, b, h1, d, mul(tone, k), r, 0.02)
    for (const [h, up] of [[h1, true], [h0, false]] as [number, boolean][]) { const q = [on(f, u0, h, d - 0.02), on(f, u1, h, d - 0.02), on(f, u1, h, 0.02 - d), on(f, u0, h, 0.02 - d)] as const; if (up) s.quad(...q, [0, 0], [u1 - u0, 0], [u1 - u0, d], [0, d], lerp3(mul(tone, k * 1.1), FROST, 0.25)); else s.quad(q[3], q[2], q[1], q[0], [0, 0], [u1 - u0, 0], [u1 - u0, d], [0, d], mul(tone, k * 0.35)) }
  }
  strip(v, v + foot, deep / 2, 0.9)
  strip(v + tall - cap, v + tall - 0.05, deep / 2, 0.95)
  strip(v + tall - 0.05, v + tall, deep / 2 + 0.035, 1.05)
  if (snow) drift(y.of("bgSnow"), f, u0 + 0.02, u1 - 0.02, v + tall - 0.012, -deep / 2 - 0.02, deep / 2 + 0.02, r, snow)
  const n = Math.max(1, Math.round((u1 - u0) / every))
  const H = tall - foot - cap
  for (let i = 0; i < n; i++) {
    const u = lerp(u0, u1, (i + 0.5) / n)
    if (posts.some((p) => Math.abs(p - u) < wide / 2 + 0.05)) continue
    const k = r(0.82, 1.08)
    turned(s, on(f, u, v + foot), (fine ? VASE : FARVASE).map(([a, b]): P2 => [a, b * H]), (q) => mul(tone, k * (0.6 + 0.5 * q)), { sides: fine > 1 ? 14 : fine ? 9 : 6 })
  }
  for (const p of posts) {
    const o = on(f, p, v)
    const d = deep + 0.12
    const along = Math.abs(f.right[0]) > 0.5
    pier(s, o, along ? wide : d, tall - 0.09, along ? d : wide, tone, r)
    pier(s, add(o, UP, tall - 0.09), along ? wide + 0.12 : d + 0.12, 0.11, along ? d + 0.12 : wide + 0.12, mul(tone, 1.06), r, 0.03)
    pier(s, o, along ? wide + 0.07 : d + 0.07, 0.17, along ? d + 0.07 : wide + 0.07, mul(tone, 0.9), r, 0.03)
    if (fine > 1 || carved) for (const g of [f, back]) panelled(s, g, g === f ? p : -p, v + 0.28, v + tall - 0.2, wide - 0.17, d / 2, tone)
  }
}
// A sunk panel with a raised lozenge in it.
function panelled(s: Soup, f: Face, u: number, v0: number, v1: number, w: number, q: number, tone: P3) {
  const [a, b, c, d] = [u - w / 2, v0, u + w / 2, v1]
  const ring = (k: number, e: number): P3[] => [on(f, a + k, b + k, q + e), on(f, c - k, b + k, q + e), on(f, c - k, d - k, q + e), on(f, a + k, d - k, q + e)]
  const rings = [ring(0, 0.004), ring(0.018, 0.022), ring(0.036, 0.004), ring(0.05, -0.022)]
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; s.quad(rings[i][k], rings[i][n], rings[i + 1][n], rings[i + 1][k], [0, 0], [w, 0], [w, 0.03], [0, 0.03], mul(tone, [0.7, 0.8, 1.1, 0.8][k] * (i === 2 ? 0.6 : 1))) }
  const last = rings[3]
  s.quad(last[0], last[1], last[2], last[3], [0, 0], [w, 0], [w, d - b], [0, d - b], mul(tone, 0.78))
  const m = on(f, u, (b + d) / 2, q + 0.026)
  const tips = [on(f, u, b + 0.09, q - 0.02), on(f, c - 0.09, (b + d) / 2, q - 0.02), on(f, u, d - 0.09, q - 0.02), on(f, a + 0.09, (b + d) / 2, q - 0.02)]
  for (let k = 0; k < 4; k++) s.tri(m, tips[k], tips[(k + 1) % 4], [0.5, 0.5], [0.4, 0.4], [0.6, 0.4], mul(tone, [0.7, 1.1, 1.1, 0.75][k]))
}
// A stone urn, lidded, with a gadrooned belly.
function urn(s: Soup, o: P3, k: number, tone: P3) {
  turned(s, o, ([[0.17, 0], [0.17, 0.05], [0.07, 0.1], [0.055, 0.16], [0.1, 0.22], [0.2, 0.36], [0.24, 0.5], [0.22, 0.58], [0.25, 0.61], [0.25, 0.65], [0.16, 0.7], [0.1, 0.78], [0.05, 0.83], [0.07, 0.88], [0.04, 0.94], [0, 0.96]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), (f, a) => mul(tone, 0.6 + 0.45 * f + 0.12 * Math.cos(a * TAU * 12) * near(f - 0.42, 0.12)), { sides: 18 })
}
// ── Windows ──────────────────────────────────────────────────────────────────
const crown = (a: Arch) => a.spring + a.w / 2
function pane(s: Soup, f: Face, a: Arch, cell: Cell, q: number, k = 1) {
  const R = a.w / 2
  const at = (x: number, v: number): P2 => { const u = (x - 0.5) * a.w; return [a.u + u, lerp(a.foot, a.spring + Math.sqrt(Math.max(0, R * R - u * u)), v)] }
  s.sheet(12, 4, (x, v) => { const [u, h] = at(x, v); return on(f, u, h, q) }, (x, v) => [lerp(cell[0], cell[2], x), lerp(cell[1], cell[3], (at(x, v)[1] - a.foot) / (crown(a) - a.foot))], () => grey(k))
}
// An arched window in its ring of stones, leaded and barred.
function light(y: Yard, f: Face, a: Arch, r: Rand, { of = "bgGlass", cell = ball(0), deep = 0.4, bars = [1, 3] as P2, ring = 0.27, tone = 1, hood = 0, sill = true, grille = false, stones = 9 }: { of?: string; cell?: Cell; deep?: number; bars?: P2; ring?: number; tone?: number; hood?: number; sill?: boolean; grille?: boolean; stones?: number } = {}) {
  const s = y.of("bgTrim")
  const R = a.w / 2
  archway(s, f, a, r, { deep, ring, stones, proud: 0.07, tone: tone * 0.72, back: 0.2 })
  pane(y.of(of), f, a, cell, -deep + 0.03)
  const lead = y.of("bgIron")
  const top = (u: number) => a.spring + Math.sqrt(Math.max(0, R * R - (u - a.u) ** 2))
  for (let i = 1; i <= bars[0]; i++) { const u = a.u - R + (a.w * i) / (bars[0] + 1); bar(lead, on(f, u, a.foot, -deep + 0.07), on(f, u, top(u), -deep + 0.07), i === (bars[0] + 1) / 2 ? 0.075 : 0.045, 0.06, f.out, grey(0.6), r) }
  for (let j = 1; j <= bars[1]; j++) { const v = lerp(a.foot, a.spring, j / bars[1]); bar(lead, on(f, a.u - R, v, -deep + 0.075), on(f, a.u + R, v, -deep + 0.075), j === bars[1] ? 0.08 : 0.04, 0.05, f.out, grey(0.6), r) }
  if (grille) {
    // Wrought bars outside the glass, with a boss where they cross.
    for (let i = 1; i < 5; i++) { const u = a.u - R + (a.w * i) / 5; tube(lead, [on(f, u, a.foot, -0.06), on(f, u, top(u), -0.06)], 0.016, IRON, { sides: 5, caps: false }) }
    for (let j = 1; j < 4; j++) { const v = lerp(a.foot, crown(a), j / 4); const w = v > a.spring ? Math.sqrt(Math.max(0, R * R - (v - a.spring) ** 2)) : R; tube(lead, [on(f, a.u - w, v, -0.045), on(f, a.u + w, v, -0.045)], 0.016, IRON, { sides: 5, caps: false, across: UP }) }
  }
  if (sill) moulding(s, f, a.u - R - ring - 0.06, a.u + R + ring + 0.06, a.foot - 0.24, 0.24, 0.24, mul(TRIM, tone))
  if (hood) {
    // A straight cornice on brackets, and over every other one a pediment.
    const [u0, u1, v] = [a.u - R - ring - 0.16, a.u + R + ring + 0.16, crown(a) + ring + 0.16]
    moulding(s, f, u0, u1, v, 0.26, 0.34, mul(TRIM, tone * 1.05))
    for (const i of both) { const u = a.u + i * (R + ring * 0.6); const g = y.of("bgTrim"); cut(g, f, u - 0.11, v - 0.42, u + 0.11, v, 0.16, mul(TRIM, tone), r, 0.03); cut(g, f, u - 0.08, v - 0.62, u + 0.08, v - 0.42, 0.1, mul(TRIM, tone * 0.85), r, 0.03) }
    if (hood > 1) {
      const [m, h] = [(u0 + u1) / 2, 0.62]
      const g = (u: number, b: number, q: number) => on(f, u, v + 0.26 + b, q)
      s.tri(g(u0 + 0.1, 0, 0.05), g(u1 - 0.1, 0, 0.05), g(m, h - 0.06, 0.05), [0, 0], [2, 0], [1, 0.6], mul(TRIM, tone * 0.8))
      for (const [a0, b0] of [[u0 - 0.24, m], [m, u1 + 0.24]] as P2[]) { const [ha, hb] = [a0 === m ? h : 0, b0 === m ? h : 0]; const q = [g(a0, ha, 0.36), g(b0, hb, 0.36), g(b0, hb + 0.17, 0.4), g(a0, ha + 0.17, 0.4)] as const; s.quad(...q, [0, 0], [1.3, 0], [1.3, 0.2], [0, 0.2], mul(TRIM, tone)); s.quad(q[3], q[2], g(b0, hb + 0.17, 0), g(a0, ha + 0.17, 0), [0, 0], [1.3, 0], [1.3, 0.4], [0, 0.4], mul(TRIM, tone * 1.3)); s.quad(g(a0, ha, 0), g(b0, hb, 0), q[1], q[0], [0, 0], [1.3, 0], [1.3, 0.3], [0, 0.3], mul(TRIM, tone * 0.35)) }
      turned(s, g(m, 0.24, 0.05), [[0.16, 0], [0.17, 0.03], [0.12, 0.05], [0.1, 0.04], [0.06, 0.09], [0, 0.1]], mul(TRIM, tone * 1.1), { sides: 14, axis: f.out })
    }
  }
}
// ── Roofs ────────────────────────────────────────────────────────────────────
// Slates in courses between a ridge and an eave, `across(v)` the reach to each side `v` of the way down. Frost lies on them.
function slates(s: Soup, ridge: P3, along: P3, down: P3, L: number, across: (v: number) => P2, r: Rand, { row = 0.42, long = [0.5, 0.95] as P2, tone = 1, frost = 0.5 } = {}) {
  const face = unit(cross(down, along))
  const at = (u: number, v: number, q: number) => add(add(add(ridge, along, u), down, v), face, q)
  const rows = Math.max(2, Math.round(L / row))
  const gap = L / rows
  const [s1, s2] = [r(0, 40), r(0, 40)]
  const [a0, a1, b0, b1] = [...across(0), ...across(1)]
  s.quad(at(b0, L, -0.02), at(b1, L, -0.02), at(a1, 0, -0.02), at(a0, 0, -0.02), [0, 0], [1, 0], [1, 1], [0, 1], grey(0.1))
  for (let j = 0; j < rows; j++) {
    const [v0, v1] = [Math.max(0, gap * j - 0.05), gap * (j + 1)]
    const [lo, hi] = across((j + 0.5) / rows)
    for (let u = lo - (j % 2 ? long[0] * 0.5 : 0); u < hi; ) {
      const w = r(long[0], long[1])
      const [a, b] = [Math.max(lo, u) + 0.006, Math.min(hi, u + w) - 0.006]
      u += w
      if (b - a < 0.05) continue
      const m = (a + b) / 2
      const white = Math.min(1, frost) * step(0.42 - 0.2 * Math.max(0, frost - 1), 0.68 - 0.2 * Math.max(0, frost - 1), lumps(m * 0.35 + s1, v1 * 0.5 + s2) + r(-0.1, 0.1))
      const c = lerp3(mul([0.82, 0.92, 1.06], tone * r(0.5, 1.15) * (0.75 + 0.5 * lumps(m * 0.5 + s2, v1 * 0.3))), mul(FROST, r(0.75, 1.1)), white)
      const [p, q] = [r(0, 4), r(0, 4)]
      const lift = 0.05 + r(0, 0.025)
      const k = [at(a, v1 + r(-0.02, 0.03), lift), at(b, v1 + r(-0.02, 0.03), lift), at(b, v0, 0.008), at(a, v0, 0.008)] as const
      s.quad(k[0], k[1], k[2], k[3], [p, q], [p + b - a, q], [p + b - a, q + gap], [p, q + gap], mul(c, 1.1), mul(c, 1.1), mul(c, 0.72), mul(c, 0.72))
      s.quad(add(k[0], face, -lift), add(k[1], face, -lift), k[1], k[0], [p, q], [p + b - a, q], [p + b - a, q + 0.04], [p, q + 0.04], mul(c, 0.45))
    }
  }
}
// Snow that has slid and settled on a slope: one sheet of it, thick where it lies and torn along its edges.
function mantle(s: Soup, ridge: P3, along: P3, down: P3, L: number, across: (v: number) => P2, r: Rand, { much = 0.5, thick = 0.16, cell = 0.36, eave = 0.1 } = {}) {
  const face = unit(cross(down, along))
  const [a, b] = [r(0, 50), r(0, 50)]
  const wide = Math.max(across(0)[1] - across(0)[0], across(1)[1] - across(1)[0])
  const lies = (u: number, v: number) => lumps(u * 0.34 + a, v * 0.42 + b) + 0.24 * (lumps(u * 1.5 + b, v * 1.1 + a) - 0.5) + eave * step(L * 0.72, L * (eave < 0 ? 0.86 : 1), v) - 0.05 - (1 - much)
  s.sheet(Math.min(170, Math.ceil(wide / cell)), Math.min(60, Math.ceil(L / cell)), (u, v) => {
    const [lo, hi] = across(1 - v)
    const [x, y] = [lerp(lo, hi, u), (1 - v) * L]
    const d = lies(x, y)
    return add(add(add(ridge, along, x), down, y + 0.05 * step(0, 0.1, d)), face, d > 0 ? 0.085 + thick * step(0, 0.2, d) * (0.7 + 0.5 * lumps(x * 2 + a, y * 2)) : -0.02)
  }, (u, v) => [u * wide, v * L], (u, v) => mul(FROST, 0.78 + 0.26 * lumps(u * wide * 0.8, v * L * 0.8, 3)))
}
// A run of moulding in the lengths it was cut in, sooted here and washed there.
function courses(s: Soup, f: Face, u0: number, u1: number, v: number, tall: number, out: number, tone: P3, r: Rand, long = 1.9) {
  const n = Math.max(1, Math.round((u1 - u0) / long))
  for (let i = 0; i < n; i++) { const [a, b] = [lerp(u0, u1, i / n), lerp(u0, u1, (i + 1) / n)]; moulding(s, f, a + 0.006, b - 0.006, v, tall, out, mul(tone, soot((a + b) / 2, v) * r(0.84, 1.1))) }
}
const soot = (u: number, v: number) => lerp(0.5, 1.12, step(0.3, 0.68, lumps(u * 0.42 + 4, v * 0.55, 6))) * (1 - 0.3 * step(0.56, 0.72, lumps(u * 1.7, v * 0.14, 9)))
// ── The front ────────────────────────────────────────────────────────────────
const LOWER = (k: number): Arch => ({ u: k * BAY, w: 1.45, foot: 1.35, spring: 2.65 })
const NOBLE = (k: number): Arch => ({ u: k * BAY, w: 1.75, foot: 5.35, spring: 7.05 })
const UPPER = (k: number): Arch => ({ u: k * BAY, w: 1.25, foot: 9.95, spring: 11.15 })
const DOOR: Arch = { u: 0, w: 3, foot: 1.6, spring: 3.95 }
const GRAND: Arch = { u: 0, w: 2.5, foot: 6.6, spring: 9.1 }
const TERRACE: Arch = { u: 15, w: 2.2, foot: 5.42, spring: 7.5 }
const KS = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5]
const bgFront = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const [y, r] = [new Yard(ctx), ctx.rand]
  const [s, t] = [y.of("bgStone"), y.of("bgTrim")]
  const f: Face = { o: [0, 0, FRONT], right: X, out: Z }
  const lower = KS.map(LOWER)
  const noble = KS.filter((k) => k !== 4).map(NOBLE)
  const upper = KS.map(UPPER)
  // The lowest storey is cut deep and rough, and the two over it smooth.
  wall(s, f, -HALF, HALF, 0, 0.95, r, [DOOR], { high: [0.45, 0.5], long: [1.1, 1.9], q: 0.14, chip: 0.05, shade: 0.8 })
  courses(t, f, -HALF, HALF, 0.95, 0.16, 0.2, mul(TRIM, 0.85), r)
  wall(s, f, -HALF, HALF, 1.05, 4.2, r, [...lower, DOOR], { high: [0.5, 0.56], long: [0.9, 1.6], q: 0.06, chip: 0.055, shade: 0.88 })
  wall(s, f, -HALF, HALF, 4.4, 8.95, r, [...noble, GRAND, TERRACE])
  wall(s, f, -HALF, HALF, 9.15, 12.7, r, [...upper, GRAND])
  for (const [v, tall, out, k] of [[4.15, 0.34, 0.3, 1.05], [8.9, 0.3, 0.26, 1], [12.65, 0.3, 0.22, 1]] as const) {
    courses(t, f, -HALF, HALF, v, tall, out, mul(TRIM, k), r)
    drift(y.of("bgSnow"), f, -HALF, HALF, v + tall, 0, out, r)
  }
  // The great cornice, on brackets with a shadow behind every one, and the parapet over it.
  cut(s, f, -HALF, 12.95, HALF, 13.5, 0.04, mul(TRIM, 0.7), r)
  for (let u = -HALF + 0.3; u < HALF; u += 0.68) { cut(t, f, u - 0.13, 13.0, u + 0.13, 13.46, 0.34, mul(TRIM, 0.85), r, 0.05); cut(t, f, u - 0.1, 12.88, u + 0.1, 13.06, 0.2, mul(TRIM, 0.7), r, 0.04) }
  courses(t, f, -HALF, HALF, 13.44, 0.62, 0.82, mul(TRIM, 1.05), r, 1.5)
  drift(y.of("bgSnow"), f, -HALF, HALF, 14.06, 0.4, 0.82, r, 1.8)
  drift(y.of("bgSnow"), f, -HALF, HALF, 15.36, 0.07, 0.37, r, 1.3)
  const posts = Array.from({ length: 12 }, (_, i) => (i - 5.5) * BAY).map((u) => Math.max(-HALF + 0.4, Math.min(HALF - 0.4, u)))
  balustrade(y, { ...f, o: [0, 0, FRONT + 0.22] }, -HALF, HALF, 14.06, 1.3, r, { posts, fine: 0, every: 0.36, wide: 0.8 })
  for (const u of posts) urn(t, [u, 15.38, FRONT + 0.22], 1.25, mul(TRIM, 0.95))
  // Flat piers from the first floor to the cornice, one to a bay.
  for (let k = -5.5; k <= 5.5; k++) {
    const u = Math.max(-HALF + 0.42, Math.min(HALF - 0.42, k * BAY))
    if (k === 3.5) continue
    for (let v = 4.48, i = 0; v < 12.2; v += 0.7, i++) cut(t, f, u - 0.33, v, u + 0.33, Math.min(12.2, v + 0.7), 0.17 + r(-0.008, 0.008), mul(TRIM, r(0.66, 0.96) * soot(u, v)), r, 0.026)
    moulding(t, f, u - 0.36, u + 0.36, 4.48, 0.42, 0.29, mul(TRIM, 0.95))
    moulding(t, f, u - 0.34, u + 0.34, 12.0, 0.18, 0.27, mul(TRIM, 0.95))
    for (const i of [-1, 0, 1]) acanthus(t, on(f, u + i * 0.22, 12.14, 0.17), Z, 0.5, 0.26, 0.1, mul(TRIM, 0.95), [4, 5])
  }
  // The windows. The ball is on the first floor.
  for (const [i, a] of lower.entries()) light(y, f, a, r, { of: r() < 0.4 ? "bgGlass" : "bgDim", cell: quiet(i), grille: true, tone: 0.95, bars: [1, 2] })
  for (const [i, a] of noble.entries()) {
    light(y, f, a, r, { cell: ball(i * 3 + 1), bars: [1, 4], hood: i % 2 ? 1 : 2, tone: 1.05, ring: 0.24 })
    // A shallow balcony of iron at the foot of each.
    const iron = y.of("bgIron")
    const [w, v] = [a.w / 2 + 0.24, a.foot - 0.02]
    for (const h of [0.03, 0.62]) tube(iron, curve([on(f, a.u - w, v + h, 0.08), on(f, a.u - w, v + h, 0.42), on(f, a.u, v + h, 0.52), on(f, a.u + w, v + h, 0.42), on(f, a.u + w, v + h, 0.08)], 14), 0.02, IRON, { sides: 5, across: UP })
    for (let j = 0; j <= 12; j++) { const q = (j / 12 - 0.5) * 2; const b = 0.42 + 0.1 * (1 - q * q); tube(iron, curve([on(f, a.u + q * w, v + 0.03, b), on(f, a.u + q * w, v + 0.2, b + 0.1), on(f, a.u + q * w, v + 0.62, b)], 5), 0.012, IRON, { sides: 4, caps: false }) }
  }
  for (const [i, a] of upper.entries()) light(y, f, a, r, { of: [0, 1, 1, 0, 1, 1, 0, 1, 0, 1][i] ? "bgGlass" : "bgDim", cell: quiet(i + 1), bars: [1, 2], ring: 0.22, tone: 0.95 })
  light(y, f, GRAND, r, { cell: ball(2), bars: [3, 5], ring: 0.42, stones: 13, deep: 0.6, tone: 1.15 })
  arms(y, on(f, 0, 11.55, 0.12), X, 0.95)
  light(y, f, TERRACE, r, { cell: ball(0), bars: [1, 4], ring: 0.3, sill: false, tone: 1.1 })
  // The doors, folded back, and the great hall beyond them.
  archway(t, f, DOOR, r, { deep: 1.5, ring: 0.5, stones: 13, proud: 0.12, tone: 0.8 })
  pane(y.of("bgGlass"), f, DOOR, HALL, -1.46)
  const leaf = y.of("bgDoor")
  for (const i of both) {
    const u = i * 1.4
    bar(leaf, on(f, u, 1.62, -0.9), on(f, u, 4.6, -0.9), 1.1, 0.09, [-i, 0, 0], [0.5, 0.36, 0.24], r)
    for (const v of [1.95, 3.0, 3.95]) for (const q of [-0.62, -1.18]) turned(y.of("bgBronze"), on(f, u - i * 0.05, v, q), [[0.05, 0], [0.04, 0.02], [0.012, 0.04], [0, 0.05]], BRONZE, { sides: 8, axis: [-i, 0, 0] })
  }
  for (let i = 1; i < 6; i++) { const a = (i / 6) * Math.PI; bar(leaf, on(f, 0, 3.97, -0.32), on(f, Math.cos(a) * 1.48, 3.97 + Math.sin(a) * 1.48, -0.32), 0.05, 0.05, Z, [0.3, 0.2, 0.13], r) }
  bar(leaf, on(f, -1.5, 3.97, -0.32), on(f, 1.5, 3.97, -0.32), 0.12, 0.1, Z, [0.4, 0.27, 0.17], r)
  // The ends, up to the towers.
  for (const i of both) {
    const g: Face = { o: [i * HALF, 0, FRONT - 1.6], right: [0, 0, -i], out: [i, 0, 0] }
    wall(s, g, -1.6, 1.6, 0, 14.6, r, [], { high: [0.5, 0.6], long: [1, 1.7] })
  }
  // The roof, hipped behind the towers, with a lead roll along its ridge.
  const [eave, ridge] = [15.0, 21.9]
  const back = 8
  const L = Math.hypot(back - 0.1, ridge - eave)
  const slate = y.of("bgSlate")
  const reach = (v: number): P2 => [-lerp(16.6, HALF + 0.2, v), lerp(16.6, HALF + 0.2, v)]
  slates(slate, [0, ridge, FRONT - back], X, unit([0, eave - ridge, back - 0.1]), L, reach, r, { frost: 0.7 })
  mantle(y.of("bgSnow"), [0, ridge, FRONT - back], X, unit([0, eave - ridge, back - 0.1]), L, reach, r, { much: 0.56 })
  for (const i of both) slates(slate, [i * 16.6, ridge, FRONT - back], [0, 0, -i], unit([i * (HALF + 0.2 - 16.6), eave - ridge, 0]), Math.hypot(6.6, ridge - eave), (v) => [-back * v - 0.02, back * v + 0.02], r, { frost: 0.7 })
  tube(y.of("bgLead"), [[-16.7, ridge + 0.05, FRONT - back], [16.7, ridge + 0.05, FRONT - back]], 0.17, grey(1), { sides: 8 })
  for (const i of both) tube(y.of("bgLead"), [[i * 16.6, ridge + 0.05, FRONT - back], [i * (HALF + 0.2), eave + 0.06, FRONT - 0.05]], 0.13, grey(0.9), { sides: 7 })
  for (let u = -16; u <= 16; u += 0.5) tube(y.of("bgIron"), [[u, ridge + 0.15, FRONT - back], [u, ridge + (Math.round(u * 2) % 4 ? 0.62 : 0.95), FRONT - back]], [0.03, 0.03], IRON, { sides: 4 })
  tube(y.of("bgIron"), [[-16, ridge + 0.5, FRONT - back], [16, ridge + 0.5, FRONT - back]], 0.025, IRON, { sides: 4 })
  // Dormers with someone's candle in them, and stacks.
  for (const [n, u] of [-4, -2.5, 2.5, 4].entries()) {
    const [x, w, v0] = [u * BAY, 0.95, 15.9]
    const g: Face = { o: [x, 0, FRONT - 1.35], right: X, out: Z }
    const a: Arch = { u: 0, w: 0.95, foot: v0 + 0.55, spring: v0 + 1.35 }
    wall(s, g, -w, w, v0 - 0.3, v0 + 2.1, r, [a], { high: [0.4, 0.5], long: [0.5, 0.8] })
    light(y, g, a, r, { of: n % 2 ? "bgGlass" : "bgDim", cell: quiet(n), bars: [1, 2], ring: 0.2, stones: 7, deep: 0.25 })
    s.tri(on(g, -w, v0 + 2.1), on(g, w, v0 + 2.1), on(g, 0, v0 + 3.0), [0, 0], [2, 0], [1, 1], mul(CUT[0], 0.75))
    for (const i of both) {
      const cheek = [on(g, i * w, v0 - 0.3), on(g, i * w, v0 - 0.3, -3.4), on(g, i * w, v0 + 2.1, -3.4), on(g, i * w, v0 + 2.1)] as [P3, P3, P3, P3]
      s.quad(...((i > 0 ? cheek : [cheek[1], cheek[0], cheek[3], cheek[2]]) as [P3, P3, P3, P3]), [0, 0], [3, 0], [3, 2], [0, 2], mul(CUT[3], 0.6))
      slates(slate, on(g, 0, v0 + 3.12, -1.6), [0, 0, -i], unit([i * (w + 0.2), -1.2, 0]), Math.hypot(w + 0.2, 1.2), () => [-1.95, 1.95], r, { row: 0.32, long: [0.35, 0.6], frost: 0.6 })
      mantle(y.of("bgSnow"), on(g, 0, v0 + 3.12, -1.6), [0, 0, -i], unit([i * (w + 0.2), -1.2, 0]), Math.hypot(w + 0.2, 1.2), () => [-1.95, 1.95], r, { much: 0.62, thick: 0.1, cell: 0.24 })
      moulding(t, g, i > 0 ? 0 : -w - 0.16, i > 0 ? w + 0.16 : 0, v0 + 2.0, 0.14, 0.16, mul(TRIM, 0.95))
    }
    turned(t, on(g, 0, v0 + 3.05, 0.02), [[0.09, 0], [0.12, 0.08], [0.05, 0.16], [0.09, 0.26], [0, 0.42]], TRIM, { sides: 8 })
  }
  for (const [x, zed, h] of [[-19, -27.4, 25.4], [-11, -25, 25.9], [11, -25, 25.9], [19, -27.4, 25.4]] as P3[]) {
    for (let v = 18.6; v < h; v += 0.55) pier(s, [x, v, zed], 1.9, Math.min(0.55, h - v), 1.05, mul(r.pick(CUT), r(0.6, 0.85)), r, 0.02)
    pier(t, [x, h - 0.05, zed], 2.2, 0.2, 1.35, mul(TRIM, 0.8), r, 0.03)
    pier(t, [x, h - 0.75, zed], 2.06, 0.14, 1.2, mul(TRIM, 0.7), r, 0.03)
    for (const i of [-0.6, 0, 0.6]) turned(y.of("bgLead"), [x + i, h + 0.14, zed], [[0.17, 0], [0.15, 0.5], [0.2, 0.56], [0.19, 0.66], [0.1, 0.62]], [1.1, 0.7, 0.5], { sides: 9 })
  }
  y.pour()
})
// The house's arms: a shield with a thorn branch up it, held in leaves.
function arms(y: Yard, o: P3, right: P3, k: number) {
  const out = cross(right, UP)
  const g = y.of("bgGilt")
  const s = y.of("bgTrim")
  const at = (a: number, b: number, q = 0) => add(add(add(o, right, a * k), UP, b * k), out, q * k)
  const ring: P2[] = [[-0.5, 0.62], [-0.54, 0.1], [-0.4, -0.34], [0, -0.74], [0.4, -0.34], [0.54, 0.1], [0.5, 0.62], [0.24, 0.54], [0, 0.64], [-0.24, 0.54]]
  for (const [m, q0, q1, of, tone] of [[1.14, 0, 0.09, g, BRONZE], [1, 0.09, 0.15, s, [0.12, 0.11, 0.12]]] as [number, number, number, Soup, P3][])
    for (let i = 0; i < ring.length; i++) {
      const [a, b] = [ring[i], ring[(i + 1) % ring.length]].map(([u, v]): P2 => [u * m, v * m])
      of.tri(at(0, 0, q1 + 0.05), at(a[0], a[1], q1), at(b[0], b[1], q1), [0.5, 0.5], [0.4, 0.4], [0.6, 0.4], tone)
      of.quad(at(a[0], a[1], q0), at(b[0], b[1], q0), at(b[0], b[1], q1), at(a[0], a[1], q1), [0, 0], [0.4, 0], [0.4, 0.1], [0, 0.1], mul(tone, 0.6))
    }
  tube(g, curve([at(-0.06, -0.52, 0.2), at(0.06, -0.2, 0.22), at(-0.04, 0.1, 0.22), at(0.05, 0.42, 0.2)], 10), 0.034 * k, BRONZE, { sides: 6 })
  for (const [x, h, i] of [[0.02, -0.34, 1], [0.05, -0.16, -1], [-0.01, 0.02, 1], [-0.02, 0.18, -1], [0.02, 0.3, 1]] as const) tube(g, curve([at(x, h, 0.22), at(x + i * 0.18, h + 0.08, 0.22), at(x + i * 0.25, h + 0.26, 0.2)], 6), (f) => 0.024 * k * (1.15 - f), BRONZE, { sides: 5 })
  for (const i of both) { for (const [a, b, w] of [[0.62, -0.3, 0.4], [0.66, 0.05, 0.9], [0.62, 0.42, 1.3]]) foil(g, at(i * a, b, 0.02), out, unit(add(mul(right, i * Math.sin(w)), UP, Math.cos(w) * 0.6)), 0.6 * k, 0.24 * k, BRONZE, i * 0.2, [5, 8]) }
  spray(g, at(0, 0.66, 0.06), out, UP, 0.42 * k, BRONZE, 1)
}
// ── The towers ───────────────────────────────────────────────────────────────
// Round, on the square the set gives them, with lancets that look out on every side and a bell of ribbed lead.
const bgTower = defineBuilder(z.object({ as: held, r: size(8).default(3.4), h: size(60).default(24), cap: size(20).default(7), east: z.boolean().default(false), roof: z.enum(["bell", "spire", "dome"]).default("bell"), coarse: z.boolean().default(false), look: num(-360, 360).default(90), flag: z.boolean().default(true) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const [y, r] = [new Yard(ctx), ctx.rand]
  const { r: R, h: H } = p
  const [s, t] = [y.of("bgStone"), y.of("bgTrim")]
  const face = (p.look / 360) * TAU
  const levels: P2[] = p.coarse ? ([[H - 4.6, 1.9], [H - 9.4, 1.6], [H - 14.4, 1.6]] as P2[]).filter(([v]) => v > 3) : [[2.4, 1.5], [6.2, 2.2], [10.6, 1.6], [16.6, 2.6]]
  const eyes = levels.flatMap(([v, tall], i) => [face, face + (p.east ? -1.05 : 1.05), face + (p.east ? 0.95 : -0.95)].slice(0, p.coarse && R < 2.4 ? 1 : 3).map((a, j) => ({ a, foot: v, spring: v + tall, w: Math.min(R * 0.42, i === 3 ? 1 : 0.8), lit: p.coarse ? r() < 0.62 : (i * 2 + j * 3) % 4 !== 0 })))
  turned(s, [0, 0, 0], [[R - 0.035, 0], [R - 0.035, H]], grey(0.18), { sides: 34 })
  const n = p.coarse ? Math.max(9, Math.round((R * TAU) / 1.2)) : 20
  for (let v = 0, j = 0; v < H - 0.1; j++) {
    const top = Math.min(H, v + (p.coarse ? r(0.6, 0.84) : r(0.48, 0.6)))
    const out = v < 0.95 ? 0.16 : 0
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [((i + (j % 2) * 0.5) / n) * TAU, ((i + 1 + (j % 2) * 0.5) / n) * TAU]
      const m = (a0 + a1) / 2
      if (eyes.some((e) => Math.abs(Math.atan2(Math.sin(m - e.a), Math.cos(m - e.a))) * R < e.w / 2 + 0.42 && v > e.foot - 0.35 && v < e.spring + e.w / 2 + 0.1)) {
        // The stones either side of a light are left out, and its own ring fills them.
        continue
      }
      const q = R + out + r(-0.01, 0.02)
      const c = mul(r.pick(CUT), lerp(0.62, 1.12, lumps(m * 2.4, v * 0.4, p.east ? 3 : 9)) * lerp(0.5, 1, step(0, 1.6, v)) * r(0.82, 1.1))
      const at = (a: number, h: number, g: number): P3 => [Math.cos(a) * g, h, Math.sin(a) * g]
      const [b, e] = [0.02 / R, 0.02]
      const [o, u] = [r(0, 4), r(0, 4)]
      const w = (a1 - a0) * R
      const k = [at(a1 - b, v + e, q), at(a0 + b, v + e, q), at(a0 + b, top - e, q), at(a1 - b, top - e, q)] as const
      s.quad(...k, [o, u], [o + w, u], [o + w, u + top - v], [o, u + top - v], c)
      s.quad(at(a1, v, q - 0.04), at(a0, v, q - 0.04), k[1], k[0], [o, u], [o + w, u], [o + w, u + 0.03], [o, u + 0.03], mul(c, 0.45))
      s.quad(k[3], k[2], at(a0, top, q - 0.04), at(a1, top, q - 0.04), [o, u], [o + w, u], [o + w, u + 0.03], [o, u + 0.03], mul(c, 0.62))
    }
    v = top
  }
  for (const e of eyes) {
    const out: P3 = [Math.cos(e.a), 0, Math.sin(e.a)]
    const f: Face = { o: mul(out, R - 0.02), right: [out[2], 0, -out[0]], out }
    const a: Arch = { u: 0, w: e.w, foot: e.foot, spring: e.spring }
    wall(s, f, -e.w / 2 - 0.62, e.w / 2 + 0.62, e.foot - 0.55, e.spring + e.w / 2 + 0.6, r, [a], { q: -0.03, long: [0.4, 0.7] })
    light(y, f, a, r, { of: e.lit ? "bgGlass" : "bgDim", cell: quiet(Math.abs(Math.round(e.a * 7 + e.foot))), bars: [1, 3], ring: 0.2, stones: 7, deep: 0.3 })
  }
  const ring = (v: number, tall: number, out: number, k: number) => turned(t, [0, v, 0], [[R - 0.05, 0], [R + out * 0.35, tall * 0.12], [R + out * 0.45, tall * 0.45], [R + out, tall * 0.62], [R + out, tall * 0.95], [R - 0.05, tall]], (f) => mul(TRIM, k * (0.5 + 0.6 * f)), { sides: 40 })
  if (p.coarse) for (let v = H - 6; v > 3; v -= 4.9) ring(v, 0.34, 0.26, 1)
  else { ring(0.95, 0.16, 0.2, 0.85); ring(4.15, 0.34, 0.3, 1); ring(8.9, 0.3, 0.26, 1); ring(14.4, 0.4, 0.34, 1) }
  ring(H - 1.7, 0.36, 0.3, 1)
  const teeth = Math.round(R * 7.6)
  for (let i = 0; i < teeth; i++) { const a = (i / teeth) * TAU; const out: P3 = [Math.cos(a), 0, Math.sin(a)]; const f: Face = { o: mul(out, R), right: [out[2], 0, -out[0]], out }; cut(t, f, -0.13, H - 1.15, 0.13, H - 0.6, 0.36, mul(TRIM, 0.8), r, 0.05) }
  ring(H - 0.62, 0.7, 0.72, 1.05)
  // The bell of lead: a drum, a swell, and a long neck up to a spike.
  const lead = y.of("bgLead")
  const c = p.cap
  if (p.roof === "spire") {
    // Slates round a cone, a little splayed at its foot, with snow left in patches.
    const slate = y.of("bgSlate")
    const at = (v: number) => (v < 0.12 ? lerp(R + 0.62, R * 0.92, v / 0.12) : R * 0.92 * (1 - (v - 0.12) / 0.88) + 0.04)
    const rows = Math.round(c / 0.46)
    turned(slate, [0, H + 0.02, 0], [[at(0) - 0.05, 0], [at(0.12) - 0.05, 0.12 * c], [0.02, c]], grey(0.1), { sides: 20 })
    const seed = r(0, 50)
    for (let j = 0; j < rows; j++) {
      const [v0, v1] = [j / rows, Math.min(1, (j + 1.12) / rows)]
      const m = Math.max(5, Math.round((at(v0) * TAU) / 0.52))
      for (let i = 0; i < m; i++) {
        const [a0, a1] = [((i + (j % 2) * 0.5 + 0.02) / m) * TAU, ((i + (j % 2) * 0.5 + 0.98) / m) * TAU]
        const white = step(0.5, 0.66, lumps(Math.cos(a0) * 1.4 + seed, v0 * c * 0.5, Math.sin(a0) * 1.4) + r(-0.05, 0.05)) * step(0.95, 0.5, v0)
        const k = lerp3(mul([0.82, 0.92, 1.06], r(0.5, 1.12)), mul(FROST, r(0.8, 1.05)), white)
        const o = (a: number, v: number, q: number): P3 => [Math.cos(a) * (at(v) + q), H + 0.02 + v * c + r(-0.012, 0.012), Math.sin(a) * (at(v) + q)]
        const [g, h, w] = [r(0, 4), r(0, 4), (a1 - a0) * at(v0)]
        slate.quad(o(a1, v0, 0.05 + white * 0.05), o(a0, v0, 0.05 + white * 0.05), o(a0, v1, 0), o(a1, v1, 0), [g, h], [g + w, h], [g + w, h + 0.5], [g, h + 0.5], mul(k, 1.1), mul(k, 1.1), mul(k, 0.74), mul(k, 0.74))
      }
    }
    // Gabled lights a third of the way up, on the four winds.
    if (R > 2) for (let i = 0; i < 4; i++) { const a = face + (i / 4) * TAU; const out: P3 = [Math.cos(a), 0, Math.sin(a)]; const f: Face = { o: [out[0] * at(0.2), H + 0.12 * c, out[2] * at(0.2)], right: [out[2], 0, -out[0]], out }; pane(y.of(i % 2 ? "bgGlass" : "bgDim"), f, { u: 0, w: 0.44, foot: 0.2, spring: 0.8 }, quiet(i), 0.2); for (const e of both) bar(t, on(f, e * 0.5, 0.95, 0.12), on(f, 0, 1.75, 0.12), 0.1, 0.5, unit(add(mul(f.right, e), UP, 0.6)), mul(TRIM, 0.9), r); for (const e of both) bar(t, on(f, e * 0.36, 0, 0.14), on(f, e * 0.36, 1, 0.14), 0.12, 0.3, out, mul(TRIM, 0.8), r) }
  } else if (p.roof === "dome") {
    const top: P2[] = [[R + 0.55, 0], [R + 0.4, 0.14], [R * 0.97, 0.3], [R * 0.97, 0.16 * c], [R * 0.95, 0.27 * c], [R * 0.86, 0.4 * c], [R * 0.7, 0.51 * c], [R * 0.48, 0.59 * c], [R * 0.26, 0.63 * c]]
    const swell = curve(top.slice(3).map(([a, b]): P3 => [a, b, 0]), 20).map((q): P2 => [q[0], q[1]])
    top.splice(3, top.length, ...swell)
    lead.sheet(64, (top.length - 1) * 2, (u, v) => { const g = v * (top.length - 1); const i = Math.min(top.length - 2, Math.floor(g)); const e = g - i; const q = lerp(top[i][0], top[i + 1][0], e) + 0.13 * Math.max(0, Math.cos(u * TAU * 16 + Math.PI)) ** 14; return [Math.cos(-u * TAU) * q, H + 0.05 + lerp(top[i][1], top[i + 1][1], e), Math.sin(-u * TAU) * q] }, (u, v) => [u * Math.round(R * 3.1) * 1.6, v * c], (u, v) => lerp3(mul([0.8, 0.98, 1], (0.5 + 0.6 * lumps(Math.cos(u * TAU) * 1.8 + 9, v * 5, Math.sin(u * TAU) * 1.8)) * (1 - 0.35 * step(0.6, 0.9, lumps(Math.cos(u * TAU) * 6.4 + 3, v * 1.5, Math.sin(u * TAU) * 6.4)))), FROST, 0.6 * step(0.46, 0.66, lumps(Math.cos(u * TAU) * 1.3 + 5, v * 4, Math.sin(u * TAU) * 1.3)) * step(0.9, 0.5, v)))
    // A lantern of eight lights on the crown of it, under a little dome of its own.
    const [w, h] = [R * 0.27, 0.63 * c]
    turned(t, [0, H + h, 0], [[w + 0.24, 0], [w + 0.24, 0.12], [w, 0.2]], mul(TRIM, 0.9), { sides: 16 })
    turned(y.of("bgEmber"), [0, H + h + 0.1, 0], [[w * 0.62, 0], [w * 0.62, 0.16 * c]], WHITE, { sides: 10 })
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; bar(t, [Math.cos(a) * w, H + h + 0.1, Math.sin(a) * w], [Math.cos(a) * w, H + h + 0.17 * c, Math.sin(a) * w], 0.16, 0.16, [Math.cos(a), 0, Math.sin(a)], mul(TRIM, 0.9), r) }
    turned(lead, [0, H + h + 0.16 * c, 0], [[w + 0.3, 0], [w + 0.26, 0.14], [w * 0.98, 0.2], [w * 0.8, 0.09 * c], [w * 0.36, 0.14 * c], [0.05, 0.21 * c]], [0.8, 0.98, 1], { sides: 18 })
  } else {
    const bell: P2[] = [[R + 0.55, 0], [R + 0.5, 0.12], [R * 0.98, 0.3], [R * 1.02, 0.12 * c], [R * 0.98, 0.24 * c], [R * 0.84, 0.36 * c], [R * 0.6, 0.47 * c], [R * 0.36, 0.56 * c], [R * 0.2, 0.68 * c], [R * 0.1, 0.84 * c], [0.05, c]]
    lead.sheet(72, bell.length * 3, (u, v) => { const g = v * (bell.length - 1); const i = Math.min(bell.length - 2, Math.floor(g)); const [a, b] = [bell[i], bell[i + 1]]; const e = g - i; const q = lerp(a[0], b[0], e) * (1 + 0.035 * Math.max(0, Math.cos(u * TAU * 12 + Math.PI)) ** 8); return [Math.cos(-u * TAU) * q, H + 0.05 + lerp(a[1], b[1], e), Math.sin(-u * TAU) * q] }, (u, v) => [u * 19.2, v * c], (u, v) => lerp3(mul([0.8, 0.95, 1], 0.6 + 0.5 * lumps(Math.cos(u * TAU) * 1.5 + 9, v * 5, Math.sin(u * TAU) * 1.5)), FROST, 0.55 * step(0.45, 0.7, lumps(Math.cos(u * TAU) * 1.2 + 5, v * 4, Math.sin(u * TAU) * 1.2)) * step(0.8, 0.4, v)))
    for (let i = 0; i < 6; i++) { const a = 0.5 * Math.PI + (i / 6) * TAU; const out: P3 = [Math.cos(a), 0, Math.sin(a)]; const f: Face = { o: [out[0] * R * 1.0, H + 0.6, out[2] * R * 1.0], right: [out[2], 0, -out[0]], out }; pane(y.of(i % 2 ? "bgDim" : "bgGlass"), f, { u: 0, w: 0.56, foot: 0, spring: 0.5 }, quiet(i), 0.09); tube(t, Array.from({ length: 13 }, (_, k): P3 => { const q = (k / 12) * Math.PI; return on(f, Math.cos(q) * 0.33, 0.5 + Math.sin(q) * 0.33, 0.08) }), 0.06, mul(TRIM, 0.9), { sides: 6 }) }
  }
  const tip: P3 = [0, H + c, 0]
  turned(y.of("bgGilt"), tip, [[0.05, 0], [0.18, 0.16], [0.2, 0.28], [0.1, 0.44], [0.04, 0.5], [0.12, 0.6], [0.03, 0.72], [0.02, 1.9], [0, 2.1]], BRONZE, { sides: 10 })
  // The house's pennant, black, streaming.
  if (p.flag) y.of("bgCloth").sheet(16, 4, (u, v) => add(tip, [0.03 + u * 2.4, 1.75 - 0.75 * v * (1 - u * 0.72) - 0.3 * u * u, 0.24 * Math.sin(u * 7) * u]), (u, v) => [u * 2, v], (u, v) => mul(Math.abs(v - 0.5) < 0.14 ? [0.7, 0.5, 0.2] : [0.05, 0.05, 0.06], 0.7 + 0.5 * Math.sin(u * 7 + 1)))
  y.pour()
})
// The old tower the house grew round: square, buttressed at its corners, corbelled out under its battlements.
const bgKeep = defineBuilder(z.object({ w: size(30).default(10), h: size(60).default(32), from: num(0, 50).default(0) }).strict(), (ctx, p) => {
  const [y, r] = [new Yard(ctx), ctx.rand]
  const [s, t, snow] = [y.of("bgStone"), y.of("bgTrim"), y.of("bgSnow")]
  const [R, H, low] = [p.w / 2, p.h, p.from]
  const faces: Face[] = [{ o: [0, 0, R], right: X, out: Z }, { o: [R, 0, 0], right: [0, 0, -1], out: X }, { o: [-R, 0, 0], right: Z, out: [-1, 0, 0] }, { o: [0, 0, -R], right: [-1, 0, 0], out: [0, 0, -1] }]
  for (const [i, f] of faces.entries()) {
    const eyes: Arch[] = i < 3 ? [{ u: -0.75, w: 1.05, foot: H - 7.6, spring: H - 5.9 }, { u: 0.75, w: 1.05, foot: H - 7.6, spring: H - 5.9 }, { u: R * 0.55, w: 0.6, foot: H - 3.6, spring: H - 2.8 }, { u: -R * 0.5, w: 0.6, foot: H - 11, spring: H - 9.8 }] : []
    wall(s, f, -R, R, low, H - 1.2, r, eyes, { high: [0.44, 0.6], long: [0.8, 1.5] })
    for (const [j, a] of eyes.entries()) light(y, f, a, r, { of: j < 2 || r() < 0.5 ? "bgGlass" : "bgDim", cell: quiet(i + j), bars: [1, 2], ring: 0.24, stones: 7, deep: 0.4 })
    // Buttresses at the corners, stepped back as they climb.
    for (const e of both) for (const [v0, v1, d, w] of [[low, H * 0.62, 0.62, 1.5], [H * 0.62, H - 3, 0.34, 1.2]] as [number, number, number, number][]) if (v1 > v0) {
      for (let v = v0; v < v1 - 0.05; v += 0.62) cut(s, f, e * R - (e > 0 ? w : 0), v, e * R + (e > 0 ? 0 : w), Math.min(v1, v + 0.62), d, mul(r.pick(CUT), r(0.66, 0.92)), r, 0.04)
      const [a, b] = [e * R - (e > 0 ? w : 0), e * R + (e > 0 ? 0 : w)]
      s.quad(on(f, a, v1, d), on(f, b, v1, d), on(f, b, v1 + 0.7, 0), on(f, a, v1 + 0.7, 0), [0, 0], [w, 0], [w, 0.9], [0, 0.9], mul(CUT[0], 0.9)); drift(snow, f, a, b, v1 + 0.04, 0, d, r, 1.2)
      for (const [q, g] of [[a, -1], [b, 1]]) { const k = [on(f, q, v0, 0), on(f, q, v0, d), on(f, q, v1, d), on(f, q, v1, 0)] as [P3, P3, P3, P3]; s.quad(...((g > 0 ? [k[1], k[0], k[3], k[2]] : k) as [P3, P3, P3, P3]), [0, 0], [d, 0], [d, v1 - v0], [0, v1 - v0], mul(CUT[1], 0.6)) }
    }
    moulding(t, f, -R, R, H - 8.6, 0.3, 0.24, mul(TRIM, 0.9)); drift(snow, f, -R, R, H - 8.3, 0, 0.24, r)
    // Corbels, a walk standing out on them, and the battlements.
    for (let u = -R + 0.3; u < R; u += 0.78) { cut(t, f, u - 0.17, H - 1.9, u + 0.17, H - 1.2, 0.26, mul(TRIM, 0.7), r, 0.05); cut(t, f, u - 0.17, H - 1.4, u + 0.17, H - 0.9, 0.52, mul(TRIM, 0.8), r, 0.05) }
    const e = R + 0.6
    const g: Face = { ...f, o: add(f.o, f.out, 0.6) }
    moulding(t, g, -e, e, H - 0.95, 0.26, 0.14, mul(TRIM, 0.95))
    wall(s, g, -e, e, H - 0.7, H + 0.5, r, [], { high: [0.36, 0.44], long: [0.6, 1] })
    s.quad(on(g, -e, H + 0.5, 0), on(g, e, H + 0.5, 0), on(g, e, H + 0.5, -0.5), on(g, -e, H + 0.5, -0.5), [0, 0], [e * 2, 0], [e * 2, 0.5], [0, 0.5], mul(TRIM, 0.8))
    const n = Math.round((e * 2) / 1.75)
    for (let k = 0; k <= n; k++) { const u = lerp(-e + 0.42, e - 0.42, k / n); const o = on(g, u, H + 0.5, -0.25); const along = Math.abs(f.right[0]) > 0.5; pier(s, o, along ? 0.84 : 0.5, 0.95, along ? 0.5 : 0.84, mul(r.pick(CUT), r(0.75, 0.95)), r, 0.04); pier(t, add(o, UP, 0.95), along ? 0.98 : 0.64, 0.14, along ? 0.64 : 0.98, mul(TRIM, 0.95), r, 0.03); drift(snow, g, u - 0.45, u + 0.45, H + 1.59, -0.5, 0.02, r, 1.4) }
  }
  s.quad([-R, H - 0.1, R], [R, H - 0.1, R], [R, H - 0.1, -R], [-R, H - 0.1, -R], [0, 0], [1, 0], [1, 1], [0, 1], mul(FROST, 0.6))
  y.pour()
})
// A range of rooms built on to the house: two tall storeys of arched lights under a steep roof, with gables where `gables`
// says, in bays along it. Its front is on z = 0 and it runs back from there.
const bgRange = defineBuilder(z.object({ as: held, long: size(90), deep: size(20).default(8), eave: size(30).default(9.4), pitch: size(14).default(5), bay: size(9).default(3.7), lit: num(0, 1).default(0.5), gables: z.array(num(0, 1)).max(6).default([]), dormers: z.array(num(0, 1)).max(10).default([]), stacks: z.array(num(0, 1)).max(6).default([]) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const [y, r] = [new Yard(ctx), ctx.rand]
  const [s, t, snow, slate] = [y.of("bgStone"), y.of("bgTrim"), y.of("bgSnow"), y.of("bgSlate")]
  const f: Face = { o: [0, 0, 0], right: X, out: Z }
  const [L, E] = [p.long / 2, p.eave]
  const n = Math.max(1, Math.round(p.long / p.bay))
  const us = Array.from({ length: n }, (_, i) => lerp(-L, L, (i + 0.5) / n))
  const low = us.map((u): Arch => ({ u, w: 1.7, foot: 1.25, spring: 2.75 }))
  const high = us.map((u, i): Arch => (i % 3 === 1 ? { u, w: 1.6, foot: 5.3, spring: 7 } : { u, w: 1.15, foot: 5.5, spring: 6.9 }))
  const open = { high: [0.5, 0.64] as P2, long: [0.9, 1.7] as P2 }
  wall(s, f, -L, L, 0, 0.9, r, [], { ...open, q: 0.12, shade: 0.8, chip: 0.05 })
  moulding(t, f, -L, L, 0.86, 0.18, 0.2, mul(TRIM, 0.85))
  wall(s, f, -L, L, 1.02, 4.3, r, low, { ...open, shade: 0.9 })
  moulding(t, f, -L, L, 4.25, 0.36, 0.3, TRIM); drift(snow, f, -L, L, 4.61, 0, 0.3, r)
  wall(s, f, -L, L, 4.6, E, r, high, open)
  for (const [i, a] of low.entries()) light(y, f, a, r, { of: r() < p.lit ? "bgGlass" : "bgDim", cell: r() < 0.5 ? ball(i) : quiet(i), bars: [1, 3], ring: 0.28, stones: 9, tone: 0.95 })
  for (const [i, a] of high.entries()) { light(y, f, a, r, { of: r() < p.lit * 0.8 ? "bgGlass" : "bgDim", cell: quiet(i + 1), bars: [1, 3], ring: 0.24, stones: 7, hood: i % 3 === 1 ? 2 : 0 }) }
  // Flat piers between the bays, up to a bracketed cornice and a parapet of balusters.
  for (let i = 0; i <= n; i++) { const u = Math.max(-L + 0.3, Math.min(L - 0.3, lerp(-L, L, i / n))); for (let v = 1.04; v < E - 0.7; v += 0.86) cut(t, f, u - 0.28, v, u + 0.28, Math.min(E - 0.66, v + 0.86), 0.15, mul(TRIM, r(0.6, 0.86) * soot(u, v)), r, 0.026) }
  for (let u = -L + 0.3; u < L; u += 0.86) cut(t, f, u - 0.13, E - 0.52, u + 0.13, E - 0.04, 0.32, mul(TRIM, 0.8), r, 0.05)
  moulding(t, f, -L, L, E - 0.06, 0.46, 0.6, mul(TRIM, 1.04)); drift(snow, f, -L, L, E + 0.4, 0.2, 0.6, r, 1.6)
  const posts = Array.from({ length: n + 1 }, (_, i) => Math.max(-L + 0.4, Math.min(L - 0.4, lerp(-L, L, i / n))))
  balustrade(y, { ...f, o: [0, 0, 0.18] }, -L, L, E + 0.4, 1, r, { posts, fine: 0, every: 0.5, wide: 0.64 })
  for (const [i, u] of posts.entries()) if (i % 2 === 0) urn(t, [u, E + 1.42, 0.18], 1, mul(TRIM, 0.95))
  // Its ends, and the roof with snow on it.
  for (const i of both) wall(s, { o: [i * L, 0, -p.deep / 2], right: [0, 0, -i], out: [i, 0, 0] }, -p.deep / 2, p.deep / 2, 0, E + 0.5, r, [], open)
  const [b, top] = [p.deep / 2, E + 0.5 + p.pitch]
  for (const g of [1, -1]) {
    const down = unit([0, -p.pitch, g * b])
    const reach = (v: number): P2 => [-lerp(L - p.pitch * 0.5, L + 0.1, v), lerp(L - p.pitch * 0.5, L + 0.1, v)]
    slates(slate, [0, top, -b], mul(X, g), down, Math.hypot(b, p.pitch), reach, r, { row: 0.52, long: [0.6, 1.2], frost: 0.6 })
    if (g > 0) mantle(snow, [0, top, -b], X, down, Math.hypot(b, p.pitch), reach, r, { much: 0.53, cell: 0.5 })
  }
  for (const i of both) slates(slate, [i * (L - p.pitch * 0.5), top, -b], [0, 0, -i], unit([i * (p.pitch * 0.5 + 0.1), -p.pitch, 0]), Math.hypot(p.pitch * 0.5, p.pitch), (v) => [-b * v - 0.02, b * v + 0.02], r, { row: 0.52, long: [0.6, 1.1], frost: 0.7 })
  tube(y.of("bgLead"), [[-L + p.pitch * 0.5, top + 0.05, -b], [L - p.pitch * 0.5, top + 0.05, -b]], 0.15, grey(1), { sides: 7 })
  // Steep gables that rise through the cornice, each with one light in it, a coping, and a stone thorn on its point.
  for (const [i, e] of p.gables.entries()) {
    const [u, w, v0, h] = [lerp(-L, L, e), 2.5, E + 0.2, 5.4]
    const g: Face = { ...f, o: [0, 0, 0.36] }
    s.tri(on(g, u - w, v0, 0), on(g, u + w, v0, 0), on(g, u, v0 + h, 0), [0, 0], [w * 2, 0], [w, h], mul(CUT[0], 0.7))
    for (let v = 0; v < h - 0.7; v += 0.6) { const q = w * (1 - (v + 0.6) / h); if (q > 0.35) for (let x = -q; x < q - 0.1; ) { const z1 = Math.min(q, x + r(0.6, 1.1)); if (!(v > 0.2 && v < 2.9 && z1 > -0.72 && x < 0.72)) cut(s, g, u + x, v0 + v, u + z1, v0 + v + 0.6, 0.04, mul(r.pick(CUT), r(0.7, 1)), r, 0.03); x = z1 } }
    light(y, g, { u, w: 1, foot: v0 + 0.75, spring: v0 + 1.95 }, r, { of: r() < p.lit + 0.15 ? "bgGlass" : "bgDim", cell: quiet(i), bars: [1, 2], ring: 0.24, stones: 7, deep: 0.2 })
    for (const j of both) {
      bar(t, on(g, u + j * (w + 0.14), v0, -0.02), on(g, u, v0 + h + 0.24, -0.02), 0.26, 0.5, unit(add(mul(X, j * h), UP, w)), mul(TRIM, 0.98), r)
      const down = unit([j * w, -h, 0])
      slates(slate, on(g, u, v0 + h, -1.9), [0, 0, -j], down, Math.hypot(w, h), () => [-1.7, 1.7], r, { row: 0.5, long: [0.5, 0.9], frost: 0.8 })
    }
    turned(t, on(g, u, v0 + h + 0.2, -0.02), [[0.14, 0], [0.17, 0.12], [0.07, 0.24], [0.13, 0.4], [0.05, 0.55], [0, 0.9]], TRIM, { sides: 9 })
  }
  for (const [i, e] of p.dormers.entries()) {
    const [u, w] = [lerp(-L, L, e), 0.72]
    const g: Face = { ...f, o: [0, 0, -b * 0.34] }
    const v0 = E + 0.7
    const a: Arch = { u, w: 0.74, foot: v0 + 0.7, spring: v0 + 1.4 }
    wall(s, g, u - w, u + w, v0, v0 + 2.05, r, [a], { high: [0.4, 0.5], long: [0.4, 0.7] })
    light(y, g, a, r, { of: r() < p.lit ? "bgGlass" : "bgDim", cell: quiet(i + 2), bars: [1, 2], ring: 0.18, stones: 7, deep: 0.2, sill: false })
    s.tri(on(g, u - w, v0 + 2.05), on(g, u + w, v0 + 2.05), on(g, u, v0 + 2.9), [0, 0], [2, 0], [1, 1], mul(CUT[0], 0.75))
    for (const j of both) {
      const c = [on(g, u + j * w, v0), on(g, u + j * w, v0, -2.4), on(g, u + j * w, v0 + 2.05, -2.4), on(g, u + j * w, v0 + 2.05)] as [P3, P3, P3, P3]
      s.quad(...((j > 0 ? c : [c[1], c[0], c[3], c[2]]) as [P3, P3, P3, P3]), [0, 0], [2, 0], [2, 2], [0, 2], mul(CUT[3], 0.6))
      slates(slate, on(g, u, v0 + 3, -1), [0, 0, -j], unit([j * (w + 0.2), -1.05, 0]), Math.hypot(w + 0.2, 1.05), () => [-1.4, 1.4], r, { row: 0.34, long: [0.35, 0.6], frost: 0.9 })
    }
  }
  for (const e of p.stacks) {
    const x = lerp(-L, L, e)
    for (let v = E + 1.4; v < top + 1.8; v += 0.6) pier(s, [x, v, -b * 1.1], 1.7, 0.6, 0.95, mul(r.pick(CUT), r(0.6, 0.85)), r, 0.03)
    pier(t, [x, top + 1.75, -b * 1.1], 1.96, 0.2, 1.2, mul(TRIM, 0.85), r, 0.03)
    for (const i of [-0.5, 0, 0.5]) turned(y.of("bgLead"), [x + i, top + 1.94, -b * 1.1], [[0.17, 0], [0.15, 0.5], [0.2, 0.56], [0.19, 0.66], [0.1, 0.62]], [1.1, 0.7, 0.5], { sides: 8 })
  }
  y.pour()
})
// ── The porch and its stair ──────────────────────────────────────────────────
const bgColumn = defineBuilder(z.object({ as: held, height: size(12), radius: size(2), foot: num(0, 4).default(1.6) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const [y, r] = [new Yard(ctx), ctx.rand]
  const s = y.of("bgTrim")
  const { height: H, radius: R, foot } = p
  pier(s, [0, foot, 0], R * 2.7, 0.18, R * 2.7, mul(TRIM, 0.9), r, 0.02)
  turned(s, [0, foot + 0.18, 0], [[R * 1.3, 0], [R * 1.38, 0.05], [R * 1.3, 0.11], [R * 1.12, 0.13], [R * 1.1, 0.17], [R * 1.22, 0.22], [R * 1.14, 0.27], [R * 1.02, 0.29]], (f) => mul(TRIM, 0.7 + 0.35 * f), { sides: 30 })
  const [a, b] = [foot + 0.46, H - 0.62]
  s.sheet(96, 8, (u, v) => { const g = Math.abs(((u * 20) % 1) - 0.5) * 2; const q = R * (1 - 0.13 * v ** 1.6) * (1 - 0.085 * Math.sqrt(Math.max(0, 1 - g ** 4))); return [Math.cos(-u * TAU) * q, lerp(a, b, v), Math.sin(-u * TAU) * q] }, (u, v) => [u * 2.2, v * (b - a)], (u, v) => mul(TRIM, (0.62 + 0.5 * (Math.abs(((u * 20) % 1) - 0.5) * 2) ** 2) * (0.82 + 0.24 * lumps(u * 6, v * 5))))
  turned(s, [0, b, 0], [[R * 0.88, 0], [R * 0.96, 0.03], [R * 0.88, 0.06], [R * 0.86, 0.2], [R * 1.1, 0.46], [R * 1.24, 0.5]], mul(TRIM, 0.85), { sides: 24 })
  for (let i = 0; i < 8; i++) for (const [h, q, w, off] of [[0.07, 0.86, 0.3, 0], [0.2, 0.92, 0.34, 0.5]]) { const g = ((i + off) / 8) * TAU; const d: P3 = [Math.cos(g), 0, Math.sin(g)]; acanthus(s, add(add([0, b, 0], d, R * q), UP, h), d, w, 0.24, 0.12, TRIM, [5, 6]) }
  for (const i of both) for (const j of both) { const d = unit([i, 0, j]); tube(s, Array.from({ length: 15 }, (_, k): P3 => { const g = (k / 14) * TAU * 1.3; const w = 0.09 * (1 - k / 20); return add(add([0, b + 0.45, 0], d, R * 1.36 + Math.cos(g) * w), UP, Math.sin(g) * w) }), 0.025, TRIM, { sides: 5 }) }
  pier(s, [0, H - 0.12, 0], R * 2.9, 0.12, R * 2.9, TRIM, r, 0.02)
  y.pour()
})
// The entablature over them, its terrace, and lamps under it. The set's own block is 9.2 by 3.6 metres.
const bgPorch = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const [y, r] = [new Yard(ctx), ctx.rand]
  const t = y.of("bgTrim")
  const [w, d] = [4.6, 1.8]
  const faces: [Face, number][] = [[{ o: [0, 0, d], right: X, out: Z }, w], [{ o: [w, 0, 0], right: [0, 0, -1], out: X }, d], [{ o: [-w, 0, 0], right: Z, out: [-1, 0, 0] }, d]]
  for (const [f, half] of faces) {
    cut(t, f, -half, 0, half, 0.26, 0, mul(TRIM, 0.85), r, 0.015)
    cut(t, f, -half, 0.26, half, 0.6, -0.03, mul(TRIM, 0.7), r, 0.01)
    moulding(t, f, -half, half, 0.58, 0.28, 0.34, mul(TRIM, 1.08))
    for (let u = -half + 0.2; u < half; u += 0.42) cut(t, f, u - 0.06, 0.52, u + 0.06, 0.62, 0.12, mul(TRIM, 0.95), r, 0.02)
    // Swags of leaf along the frieze.
    const n = Math.round((half * 2) / 0.92)
    for (let i = 0; i < n; i++) { const [a, b] = [lerp(-half, half, (i + 0.08) / n), lerp(-half, half, (i + 0.92) / n)]; tube(t, Array.from({ length: 9 }, (_, k) => on(f, lerp(a, b, k / 8), 0.53 - 0.17 * Math.sin((k / 8) * Math.PI), 0.0)), (q) => 0.02 + 0.022 * Math.sin(q * Math.PI), mul(TRIM, 1.05), { sides: 6 }) }
  }
  t.quad([-w, 0.002, -d], [w, 0.002, -d], [w, 0.002, d], [-w, 0.002, d], [0, 0], [w * 2, 0], [w * 2, d * 2], [0, d * 2], mul(TRIM, 0.42))
  t.quad([-w, 0.84, d], [w, 0.84, d], [w, 0.84, -d], [-w, 0.84, -d], [0, 0], [w * 2, 0], [w * 2, d * 2], [0, d * 2], mul(TRIM, 0.8))
  balustrade(y, { o: [0, 0, d - 0.05], right: X, out: Z }, -w + 0.05, w - 0.05, 0.84, 0.98, r, { posts: [-w + 0.3, -w / 3, w / 3, w - 0.3], fine: 1 })
  for (const i of both) balustrade(y, { o: [i * (w - 0.1), 0, 0], right: [0, 0, -i], out: [i, 0, 0] }, -d + 0.05, d - 0.2, 0.84, 0.98, r, { fine: 1 })
  for (const x of [-w + 0.3, -w / 3, w / 3, w - 0.3]) urn(t, [x, 1.82, d - 0.05], 0.95, TRIM)
  // One great lantern on a chain, over whoever is at the door.
  tube(y.of("bgIron"), [[0, 0, 0.4], [0, -0.62, 0.4]], 0.02, IRON, { sides: 5 })
  lantern(y, ctx, [0, -1.42, 0.4], 1.15)
  y.pour()
})
// A lantern of bronze and yellow glass, standing on `o`.
function lantern(y: Yard, ctx: BuildCtx, o: P3, k: number, halo = 1.7) {
  const g = y.of("bgBronze")
  const [n, w0, w1, h] = [6, 0.115, 0.165, 0.42]
  const at = (i: number, w: number, v: number): P3 => { const a = ((i + 0.5) / n) * TAU; return add(o, [Math.cos(a) * w * k, v * k, Math.sin(a) * w * k]) }
  turned(g, o, ([[0.03, 0], [0.06, 0.02], [0.03, 0.05], [0.13, 0.08], [0.14, 0.11], [0.11, 0.12]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), BRONZE, { sides: k > 1 ? 28 : 16 })
  for (let i = 0; i < n; i++) {
    y.of("bgLamp").quad(at(i + 1, w0, 0.12), at(i, w0, 0.12), at(i, w1, 0.12 + h), at(i + 1, w1, 0.12 + h), [0, 0], [0.1, 0], [0.1, 0.4], [0, 0.4], WHITE)
    tube(g, [at(i, w0 + 0.006, 0.11), at(i, w1 + 0.006, 0.13 + h)], 0.011 * k, BRONZE, { sides: 5 })
    for (const v of [0.13, 0.12 + h]) tube(g, [at(i, lerp(w0, w1, v > 0.3 ? 1 : 0) + 0.004, v), at(i + 1, lerp(w0, w1, v > 0.3 ? 1 : 0) + 0.004, v)], 0.013 * k, BRONZE, { sides: 5 })
    foil(g, at(i, w1 + 0.01, 0.12 + h), unit(sub(at(i, 1, 0), at(i, 0, 0))), UP, 0.13 * k, 0.07 * k, BRONZE, 0, [4, 5])
  }
  turned(g, add(o, UP, (0.12 + h) * k), ([[0.2, 0], [0.19, 0.03], [0.13, 0.09], [0.08, 0.13], [0.06, 0.2], [0.075, 0.23], [0.03, 0.27], [0.035, 0.31], [0, 0.36]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), BRONZE, { sides: k > 1 ? 28 : 16 })
  flame(ctx, add(o, UP, 0.22 * k), 0.17 * k, halo * k)
}
// A standard of cast bronze with a lantern on it and two on arms.
function standard(y: Yard, ctx: BuildCtx, o: P3, H: number, { arms: n = 2, turn = 0, halo = 1.7 } = {}) {
  const g = y.of("bgBronze")
  turned(g, o, [[0.2, 0], [0.2, 0.06], [0.15, 0.1], [0.16, 0.2], [0.09, 0.32], [0.075, 0.4], [0.11, 0.47], [0.07, 0.54], [0.05, 0.62], [0.044, H * 0.55], [0.075, H * 0.58], [0.05, H * 0.62], [0.036, H - 0.08], [0.07, H - 0.04], [0.05, H]], BRONZE, { sides: 14 })
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.785; const d: P3 = [Math.cos(a), 0, Math.sin(a)]; acanthus(g, add(add(o, d, 0.1), UP, 0.1), d, 0.3, 0.14, 0.08, BRONZE, [4, 6]) }
  lantern(y, ctx, add(o, UP, H - 0.02), 1, halo)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + turn
    const d: P3 = [Math.cos(a), 0, Math.sin(a)]
    const q = (e: number, v: number) => add(add(o, d, e), UP, H + v)
    tube(g, curve([q(0.03, -0.72), q(0.2, -0.78), q(0.36, -0.62), q(0.42, -0.42)], 14), 0.022, BRONZE, { sides: 6 })
    tube(g, curve([q(0.05, -0.52), q(0.17, -0.58), q(0.24, -0.66), q(0.2, -0.72), q(0.14, -0.68)], 12), 0.015, BRONZE, { sides: 5 })
    lantern(y, ctx, q(0.42, -0.42), 0.78, 0)
  }
}
// The grand stair, over the set's own eight steps, with a runner laid up it for the night.
const bgStair = defineBuilder(z.object({}).strict(), (ctx) => {
  const [y, r] = [new Yard(ctx), ctx.rand]
  const s = y.of("bgWorn")
  const run: P2[] = [[-9.3, 0.004]]
  for (let k = 0; k < 8; k++) {
    const [zed, h0, h1, half] = [-10.79 - k * 0.4, k * 0.2, (k + 1) * 0.2, 5 - k * 0.1]
    const ring: P2[] = [[zed - 0.025, h0 - 0.01], [zed - 0.025, h1 - 0.055], [zed + 0.012, h1 - 0.045], [zed + 0.014, h1 - 0.012], [zed - 0.012, h1 + 0.002], [zed - 0.43, h1 + 0.002]]
    const n = 6 + (k % 2)
    for (let i = 0; i < n; i++) {
      const [a, b] = [lerp(-half, half, i / n) + 0.004, lerp(-half, half, (i + 1) / n) - 0.004]
      const c = mul(TRIM, r(0.66, 0.86))
      const u0 = r(0, 4)
      // Feet have hollowed the middle of every tread.
      s.sheet(5, 1, () => [0, 0, 0], () => [0, 0], () => c)
      for (let j = 0; j + 1 < ring.length; j++) s.sheet(6, 1, (u, v) => { const x = lerp(a, b, u); const q = ring[j + Math.round(v)]; return [x, q[1] - (j + Math.round(v) > 1 ? 0.012 * near(x, 2.4) : 0), q[0]] }, (u, v) => [u0 + u * (b - a), j * 0.2 + v * (j === 4 ? 0.42 : 0.15)], () => mul(c, [0.62, 0.9, 1.15, 1.2, 1][j]))
    }
    for (const i of both) { const q: [P3, P3, P3, P3] = [[i * half, 0, zed], [i * half, 0, zed - 0.42], [i * half, h1, zed - 0.42], [i * half, h1, zed]]; s.quad(...((i > 0 ? q : [q[1], q[0], q[3], q[2]]) as [P3, P3, P3, P3]), [0, 0], [0.42, 0], [0.42, h1], [0, h1], mul(TRIM, 0.6)) }
    run.push([zed + 0.02, h0 + 0.006], [zed + 0.03, h1 - 0.02], [zed - 0.01, h1 + 0.012])
  }
  flags(s, -5, -17.98, 5, -14.0, 1.604, 0.85, mul(TRIM, 0.8), r)
  for (const i of both) wall(s, { o: [i * 5, 0, -15.6], right: [0, 0, -i], out: [i, 0, 0] }, -1.6, 1.6, 0, 1.58, r, [], { shade: 0.8 })
  run.push([-19.2, 1.614])
  // Dark red wool with a gold edge, a little rucked.
  const lens = run.reduce((t, q, i) => [...t, i ? t[i - 1] + Math.hypot(q[0] - run[i - 1][0], q[1] - run[i - 1][1]) : 0], [] as number[])
  y.of("bgWool").sheet(24, run.length - 1, (u, v) => { const q = run[Math.round(v * (run.length - 1))]; const x = (u - 0.5) * 2.5; return [x + 0.02 * Math.sin(q[0] * 2.3), q[1] + 0.006 * lumps(x * 4, q[0] * 4), q[0]] }, (u, v) => [u * 2.5, lens[Math.round(v * (run.length - 1))]], (u) => { const e = Math.abs(u - 0.5) * 2; return e > 0.95 ? [0.12, 0.012, 0.012] : e > 0.84 ? [0.62, 0.42, 0.14] : e > 0.8 ? [0.1, 0.01, 0.01] : [0.34, 0.022, 0.024] })
  for (const i of both) { pier(y.of("bgTrim"), [i * 4.5, 1.6, -14.5], 0.72, 0.5, 0.72, mul(TRIM, 0.85), r, 0.03); pier(y.of("bgTrim"), [i * 4.5, 2.1, -14.5], 0.84, 0.12, 0.84, TRIM, r, 0.03); standard(y, ctx, [i * 4.5, 2.22, -14.5], 1.75, { turn: 0 }) }
  y.pour()
})
// ── The balcony ──────────────────────────────────────────────────────────────
// Eight metres by three, five and a half up. `at` is the middle of its back edge on the wall.
const bgBalcony = defineBuilder(z.object({ as: held, length: size(20), depth: size(6), rail: size(2) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const [y, r] = [new Yard(ctx), ctx.rand]
  // The eye stands on this one, so its stone is cut finer.
  const t = y.of("bgNear")
  const [w, d] = [p.length / 2, p.depth]
  flags(y.of("bgWorn"), -w, 0.02, w, d + 0.06, 0.004, 0.75, mul(TRIM, 0.72), r)
  const faces: [Face, number, number][] = [[{ o: [0, 0, d], right: X, out: Z }, -w, w], [{ o: [w, 0, d / 2], right: [0, 0, -1], out: X }, -d / 2, d / 2], [{ o: [-w, 0, d / 2], right: Z, out: [-1, 0, 0] }, -d / 2, d / 2]]
  for (const [f, a, b] of faces) { moulding(t, f, a, b, -0.4, 0.4, 0.16, mul(TRIM, 0.95)); cut(t, f, a, -0.62, b, -0.38, -0.05, mul(TRIM, 0.7), r) }
  t.quad([-w, -0.6, 0], [w, -0.6, 0], [w, -0.6, d], [-w, -0.6, d], [0, 0], [w * 2, 0], [w * 2, d], [0, d], mul(TRIM, 0.4))
  balustrade(y, { o: [0, 0, d - 0.12], right: X, out: Z }, -w + 0.02, w - 0.02, 0, p.rail, r, { posts: [-w + 0.3, -0.62, 0.62, w - 0.3], fine: 2, of: "bgNear" })
  for (const i of both) balustrade(y, { o: [i * (w - 0.17), 0, d / 2], right: [0, 0, -i], out: [i, 0, 0] }, -d / 2 + 0.02, d / 2 - 0.3, 0, p.rail, r, { posts: [d / 2 - 1.62], fine: 2, of: "bgNear" })
  for (const x of [-w + 0.3, w - 0.3]) urn(t, [x, p.rail + 0.02, d - 0.12], 0.9, TRIM)
  // Great scrolled brackets under it, against the wall.
  for (const x of [-w + 0.5, -1.55, 1.55, w - 0.5]) {
    const side = Array.from({ length: 22 }, (_, k): P2 => { const f = k / 21; return [0.25 + (d * 0.72) * f ** 1.25, -2.1 + 1.45 * f ** 0.62] })
    t.sheet(21, 4, (u, v) => { const [q, h] = side[Math.round(u * 21)]; return [x + (v - 0.5) * 0.42, h, q] }, (u, v) => [u * 2.6, v * 0.42], (u, v) => mul(TRIM, 0.55 + 0.3 * Math.abs(v - 0.5) + 0.15 * u))
    for (const i of both) t.sheet(21, 1, (u, v) => { const [q, h] = side[Math.round((i > 0 ? 1 - u : u) * 21)]; return [x + i * 0.21, lerp(h, -0.6, v), v > 0.5 ? q : q] }, (u, v) => [u * 2.4, v], (_, v) => mul(TRIM, 0.6 + 0.2 * v))
    for (const [q, h, k] of [[0.34, -1.95, 0.16], [d * 0.72 + 0.12, -0.86, 0.13]]) for (const i of both) turned(t, [x + i * 0.2, h, q], [[k, 0], [k, 0.03], [k * 0.7, 0.045], [k * 0.6, 0.03], [k * 0.3, 0.06], [0, 0.065]], TRIM, { sides: 16, axis: [i, 0, 0] })
    acanthus(t, [x, -2.0, 0.42], unit([0, 0, 1]), 0.9, 0.4, 0.55, TRIM, [6, 9])
  }
  // Two clipped bays in tubs by the doors, and light on the flags.
  for (const i of both) { turned(t, [i * 1.75, 0, 0.42], [[0.2, 0], [0.26, 0.06], [0.3, 0.42], [0.33, 0.46], [0.3, 0.48], [0.27, 0.42], [0, 0.42]], mul(TRIM, 0.8), { sides: 18 }); topiary(y, [i * 1.75, 0.42, 0.42], 0.34, 1.15, "cone", r, 420) }
  y.pour()
})
// A square pier that carries a corner of it.
const bgPost = defineBuilder(z.object({ as: held, height: size(12), wide: size(2) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const [y, r] = [new Yard(ctx), ctx.rand]
  const [s, H, w] = [y.of("bgTrim"), p.height, p.wide]
  for (let v = 0; v < H - 0.7; v += 0.62) pier(s, [0, v, 0], w, Math.min(0.62, H - 0.7 - v), w, mul(TRIM, r(0.62, 0.85)), r, 0.022)
  for (const [v, h, k] of [[0, 0.34, 1.3], [0.34, 0.1, 1.18], [H - 0.72, 0.1, 1.16], [H - 0.6, 0.26, 1.06], [H - 0.34, 0.16, 1.3], [H - 0.18, 0.2, 1.46]]) pier(s, [0, v, 0], w * k, h, w * k, mul(TRIM, 0.92), r, 0.03)
  y.pour()
})
// ── Walls, gates and lamps ───────────────────────────────────────────────────
// A wall of the park, both its faces and its coping. `long` runs along x, or along z.
const bgWall = defineBuilder(z.object({ as: held, long: size(80), height: size(8), thick: size(3), along: z.enum(["x", "z"]).default("x"), spears: z.boolean().default(false), ivy: num(0, 3).default(0) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const [y, r] = [new Yard(ctx), ctx.rand]
  const [s, t] = [y.of("bgStone"), y.of("bgTrim")]
  const [L, H, d] = [p.long / 2, p.height, p.thick / 2]
  const [right, out]: [P3, P3] = p.along === "x" ? [X, Z] : [[0, 0, -1], X]
  const faces: Face[] = [{ o: mul(out, d), right, out }, { o: mul(out, -d), right: mul(right, -1), out: mul(out, -1) }]
  const every = L > 6 ? (L * 2) / Math.round((L * 2) / 4.4) : 99
  for (const f of faces) {
    wall(s, f, -L, L, 0, H - 0.16, r, [], { high: [0.36, 0.5], long: [0.6, 1.2], shade: 0.8, ivy: p.ivy ? 1 : 0.4 })
    for (let u = -L + every; u < L - 0.5; u += every) { for (let v = 0; v < H - 0.2; v += 0.5) cut(s, f, u - 0.34, v, u + 0.34, Math.min(H - 0.16, v + 0.5), 0.14, mul(r.pick(CUT), r(0.6, 0.8)), r, 0.03); moulding(t, f, u - 0.36, u + 0.36, H - 0.36, 0.18, 0.24, mul(TRIM, 0.8)) }
    moulding(t, f, -L, L, H - 0.2, 0.2, 0.13, mul(TRIM, 0.85))
    // The coping falls away to each side, and frost stays on it.
    const q = [on(f, -L, H, 0.13), on(f, L, H, 0.13), on(f, L, H + 0.13, -d), on(f, -L, H + 0.13, -d)] as const
    t.quad(...q, [0, 0], [L * 2, 0], [L * 2, 0.5], [0, 0.5], lerp3(mul(TRIM, 0.9), FROST, 0.35))
  }
  if (p.spears) {
    const iron = y.of("bgIron")
    const n = Math.round((L * 2) / 0.19)
    for (let i = 0; i <= n; i++) spear(iron, add(mul(right, lerp(-L + 0.06, L - 0.06, i / n)), UP, H + 0.08), i % 6 ? 0.86 : 1.12, i % 6 ? 0.013 : 0.02)
    for (const h of [0.18, 0.74]) tube(iron, [add(mul(right, -L), UP, H + h), add(mul(right, L), UP, H + h)], 0.016, IRON, { sides: 4, across: UP })
  }
  if (p.ivy) for (const f of faces.slice(1)) {
    const g = y.of("bgLeaf")
    const n = Math.round(L * 2 * p.ivy * 250)
    for (let i = 0; i < n; i++) {
      const u = r(-L, L)
      const top = H * (0.35 + 0.95 * lumps(u * 0.55 + 7, 2))
      const v = r(0.05, top)
      if (r() > step(0, 0.5, top - v) + 0.2) continue
      leaflet(g, on(f, u + 0.12 * Math.sin(v * 5), v, r(0.03, 0.16)), unit(add(add(f.out, UP, r(-0.7, 0.4)), f.right, r(-0.7, 0.7))), r(0.05, 0.095), mul([0.26, 0.37, 0.17], r(0.3, 1.25)), r)
    }
  }
  y.pour()
})
const spear = (s: Soup, o: P3, h: number, w: number) => { tube(s, [o, add(o, UP, h)], w, IRON, { sides: 4, caps: false }); turned(s, add(o, UP, h - 0.02), [[w, 0], [w * 2.1, 0.02], [w * 1.2, 0.04], [w * 2.3, 0.075], [0, 0.17]], IRON, { sides: 5 }) }
// A leaf of two folded halves.
function leaflet(s: Soup, o: P3, d: P3, k: number, tone: P3, r: Rand) {
  const side = unit(cross(Math.abs(d[1]) > 0.9 ? X : UP, d))
  const way = unit(add(cross(d, side), side, r(-1, 1)))
  const over = cross(way, d)
  const tip = add(add(o, way, k), d, -k * 0.12)
  const mid = add(o, way, k * 0.42)
  for (const i of both) { const e = add(add(mid, over, i * k * 0.36), d, k * 0.1); const [a, b] = i > 0 ? [e, tip] : [tip, e]; const n = unit(add(add(d, over, -i * 0.45), way, 0.2)); s.vertex(o, n, [0, 0], mul(tone, 0.6)); s.vertex(a, n, [0.05, 0.02], mul(tone, i > 0 ? 1.1 : 0.9)); s.vertex(b, n, [0.05, 0.08], mul(tone, i > 0 ? 0.9 : 1.1)) }
}
// A gate pier: rusticated, with the house's thorn on it and a lantern over.
const bgPier = defineBuilder(z.object({ as: held, wide: size(3), height: size(9) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const [y, r] = [new Yard(ctx), ctx.rand]
  const [s, H, w] = [y.of("bgStone"), p.height, p.wide]
  const t = y.of("bgTrim")
  pier(t, [0, 0, 0], w + 0.16, 0.42, w + 0.16, mul(TRIM, 0.75), r, 0.04)
  for (let v = 0.42; v < H - 0.52; v += 0.43) pier(s, [0, v, 0], w, Math.min(0.43, H - 0.5 - v), w, mul(r.pick(CUT), r(0.72, 0.92)), r, 0.05)
  for (const [v, h, k] of [[H - 0.52, 0.12, 0.1], [H - 0.4, 0.16, 0.24], [H - 0.24, 0.12, 0.38], [H - 0.12, 0.12, 0.16]]) pier(t, [0, v, 0], w + k, h, w + k, mul(TRIM, 0.95), r, 0.03)
  for (const out of [Z, [0, 0, -1] as P3]) arms(y, add([0, H * 0.56, 0], out, w / 2 + 0.01), cross(UP, out), 0.4)
  y.pour()
})
const bgLantern = defineBuilder(z.object({ as: held, height: num(0, 8).default(0), k: num(0.4, 3).default(1.3), reach: num(0, 3).default(0) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  if (p.reach) {
    // Out from a wall on an arm of scrolls.
    const g = y.of("bgIron")
    tube(g, curve([[0, 0.1, 0], [0, 0.34, 0.1], [0, 0.4, p.reach * 0.7], [0, 0.26, p.reach]], 14), 0.02, IRON, { sides: 6 })
    tube(g, curve([[0, -0.12, 0], [0, 0.0, 0.16], [0, 0.2, 0.22], [0, 0.3, 0.12], [0, 0.22, 0.07]], 14), 0.014, IRON, { sides: 5 })
    turned(g, [0, -0.2, 0], [[0.06, 0], [0.07, 0.2], [0.05, 0.42], [0, 0.46]], IRON, { sides: 10 })
    lantern(y, ctx, [0, -0.66 * p.k, p.reach], p.k * 0.9)
  } else if (p.height) standard(y, ctx, [0, 0, 0], p.height - 0.5)
  else lantern(y, ctx, [0, 0, 0], p.k, 2.1)
  y.pour()
})
// One leaf of the great gates, standing open: `from` its hinge `to` its free edge.
const curl = (s: Soup, at: (u: number, v: number) => P3, u: number, v: number, R: number, a0: number, way: number, turns: number, w: number) => {
  const n = Math.round(turns * 24) + 1
  const pts = Array.from({ length: n + 1 }, (_, i) => { const f = i / n; const a = a0 + way * f * turns * TAU; const q = R * (1 - f * 0.82); return at(u + Math.cos(a) * q, v + Math.sin(a) * q) })
  tube(s, pts, (f) => w * (1.1 - 0.45 * f), IRON, { sides: 5 })
  // It ends in a bud.
  s.sheet(5, 3, (a, b) => { const [m, n2] = [a * TAU, b * Math.PI]; return add(pts[n], [Math.cos(-m) * Math.sin(n2) * w * 1.7, -Math.cos(n2) * w * 1.7, Math.sin(-m) * Math.sin(n2) * w * 1.7]) }, (a, b) => [a * 0.05, b * 0.05], () => IRON)
}
const bgLeaf = defineBuilder(z.object({ from: vec2, to: vec2, low: num(1, 6).default(3.1), high: num(1, 8).default(3.9) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const s = y.of("bgIron")
  const g = y.of("bgGilt")
  const [a, b]: [P3, P3] = [[p.from[0], 0, p.from[1]], [p.to[0], 0, p.to[1]]]
  const [L, d] = [len(sub(b, a)), unit(sub(b, a))]
  const out = cross(d, UP)
  const at = (u: number, v: number, q = 0) => add(add(add(a, d, u), UP, v), out, q)
  // Its head sweeps up toward the middle of the gateway.
  const head = (u: number) => lerp(p.low, p.high, step(0, 1, u / L)) - 0.16 * Math.sin((u / L) * Math.PI)
  for (const u of [0.05, L - 0.05]) { tube(s, [at(u, 0.04), at(u, head(u) + 0.18)], 0.035, IRON, { sides: 6 }); turned(g, at(u, head(u) + 0.16), [[0.03, 0], [0.06, 0.04], [0.065, 0.08], [0.03, 0.13], [0.012, 0.16], [0, 0.3]], BRONZE, { sides: 9 }) }
  for (const v of [0.14, 1.02, 1.46, 2.5]) tube(s, [at(0, v), at(L, v)], [0.018, 0.026], IRON, { sides: 5, across: UP })
  tube(s, Array.from({ length: 21 }, (_, i) => at((i / 20) * L, head((i / 20) * L))), 0.028, IRON, { sides: 6, across: out })
  const n = 14
  for (let i = 1; i < n; i++) {
    const u = (i / n) * L
    tube(s, [at(u, 0.12), at(u, head(u))], 0.0135, IRON, { sides: 5, caps: false })
    if (i % 2) spear(s, at(u, head(u) - 0.02), 0.3 + 0.16 * Math.sin((i / n) * Math.PI), 0.0135)
    if (i % 2 === 0) spear(s, at(u, 0.1), 0.66, 0.011)
    turned(g, at(u, 1.92 + 0.05 * (i % 2)), [[0.0135, 0], [0.034, 0.03], [0.034, 0.05], [0.0135, 0.08]], BRONZE, { sides: 6 })
  }
  // Scrolls between the rails, in the head, and leaves on them.
  for (let i = 0; i < 6; i++) { const u = ((i + 0.5) / 6) * L; for (const e of both) { curl(s, (x, v) => at(x, v, 0.012), u + e * 0.095, 1.24, 0.092, e > 0 ? Math.PI : 0, e, 1.2, 0.013); foil(g, at(u, 1.24 + e * 0.04, 0.02), out, [0, e, 0], 0.15, 0.07, BRONZE, 0, [4, 5]) } }
  for (const [u, v, R, e] of [[0.36, 2.86, 0.2, 1], [0.8, 2.92, 0.24, -1], [1.3, 3.02, 0.26, 1], [1.82, 3.16, 0.27, -1], [2.12, 2.84, 0.17, 1], [0.6, 2.68, 0.12, -1], [1.06, 2.72, 0.13, 1], [1.58, 2.76, 0.14, -1]] as const) if (u < L - 0.1) { curl(s, (x, w) => at(x, w, 0.014), u, v, R, e > 0 ? -0.6 : Math.PI + 0.6, e, 1.45, 0.017); spray(g, at(u, v, 0.03), out, unit(add(mul(d, e * 0.7), UP, 0.8)), R * 0.8, BRONZE, 1) }
  // Pairs of thin scrolls back to back in the tall middle panel, held by collars, and a ring of them round a boss.
  for (const [i, u] of [0.2, 0.5, 0.8].entries()) for (const e of both) {
    const c = u * L
    for (const [v, way] of [[1.72, 1], [2.24, -1]] as const) curl(s, (x, w) => at(x, w, 0.012), c + e * 0.088, v, 0.086, e > 0 ? Math.PI : 0, e * way, 1.3, 0.0105)
    tube(s, curve([at(c + e * 0.012, 1.5, 0.01), at(c + e * 0.13, 1.6, 0.01), at(c + e * 0.03, 1.98, 0.01), at(c + e * 0.13, 2.36, 0.01), at(c + e * 0.012, 2.47, 0.01)], 18), 0.0105, IRON, { sides: 5 })
    foil(g, at(c + e * 0.03, 1.98, 0.02), out, unit(add(mul(d, e), UP, 0.3)), 0.13, 0.055, BRONZE, 0, [4, 5])
    if (e > 0) turned(g, at(c, 1.94 + 0.02 * i, 0), [[0.012, 0], [0.036, 0.03], [0.036, 0.05], [0.012, 0.08]], BRONZE, { sides: 7 })
  }
  // The spandrel over the top rail is filled with tendrils, down to the size of a hand.
  for (let i = 0; i < 9; i++) { const u = ((i + 0.5) / 9) * L; const v = head(u) - 0.12; curl(s, (x, w) => at(x, w, 0.01), u, v, 0.074, i % 2 ? 0 : Math.PI, i % 2 ? 1 : -1, 1.4, 0.009); if (v - 2.62 > 0.25) curl(s, (x, w) => at(x, w, 0.01), u + 0.05, v - 0.2, 0.06, i % 2 ? Math.PI : 0, i % 2 ? -1 : 1, 1.3, 0.008) }
  // Thorn stems wound up two of its bars.
  for (const u of [0.24, 0.78]) tube(s, Array.from({ length: 40 }, (_, i) => { const f = i / 39; const w = f * TAU * 5; return at(u * L + Math.cos(w) * 0.032, 0.2 + f * 2.2, Math.sin(w) * 0.032) }), 0.009, IRON, { sides: 4 })
  y.pour()
})
// The arch of iron over the gateway, with the arms in it and a lamp hung under them.
const bgOverthrow = defineBuilder(z.object({ span: size(12), foot: size(9), rise: size(4) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const [s, g] = [y.of("bgIron"), y.of("bgGilt")]
  // It stands on the piers, on a post at each side, and both its bars come home to them.
  const w = p.span / 2 + 0.17
  const arc = (lift: number) => (u: number): P3 => [u * w, p.foot + 0.06 + lift + p.rise * (1 - Math.abs(u) ** 2.2), 0]
  const [low, high] = [arc(0), arc(0.46)]
  for (const i of both) {
    tube(s, [[i * w, p.foot - 0.04, 0], [i * w, p.foot + 0.74, 0]], 0.036, IRON, { sides: 8 })
    turned(s, [i * w, p.foot - 0.04, 0], [[0.12, 0], [0.12, 0.03], [0.07, 0.06], [0.05, 0.14]], IRON, { sides: 12 })
    turned(g, [i * w, p.foot + 0.72, 0], [[0.036, 0], [0.075, 0.04], [0.08, 0.08], [0.036, 0.14], [0.05, 0.18], [0.02, 0.24], [0, 0.4]], BRONZE, { sides: 10 })
    // A great scroll braces each post from without.
    curl(s, (x, v) => [x, v, 0], i * (w + 0.19), p.foot + 0.3, 0.18, i > 0 ? Math.PI : 0, i > 0 ? -1 : 1, 1.6, 0.018)
  }
  for (const [f, q] of [[low, 0.032], [high, 0.032], [arc(0.4), 0.014], [arc(0.06), 0.014]] as [(u: number) => P3, number][]) tube(s, Array.from({ length: 61 }, (_, i) => f((i / 30) - 1)), q, IRON, { sides: 7, across: Z })
  const n = 18
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n) * 2 - 1
    const [a, b] = [low(u), high(u)]
    const e = u > 0 ? 1 : -1
    if (Math.abs(u) > 0.1) {
      // Scrolls head to tail between the bars, a leaf in the fork of each, and a crest of spikes and leaves above.
      const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      curl(s, (x, v) => [x, v, 0.012], mx - 0.075, my + 0.05, 0.112, i % 2 ? Math.PI : 0, i % 2 ? e : -e, 1.5, 0.0125)
      curl(s, (x, v) => [x, v, 0.012], mx + 0.085, my - 0.05, 0.1, i % 2 ? 0 : Math.PI, i % 2 ? e : -e, 1.4, 0.0115)
      foil(g, [mx, my, 0.02], Z, unit([e * 0.5, 1, 0]), 0.17, 0.08, BRONZE, 0, [4, 6])
      if (i % 2) spray(g, [b[0], b[1] + 0.02, 0.01], Z, UP, 0.24, BRONZE, 1)
      else spear(s, [b[0], b[1], 0], 0.26, 0.012)
    }
  }
  for (const i of both) for (const [u, v, R] of [[0.62, 0.78, 0.26], [0.4, 0.94, 0.24], [0.2, 0.98, 0.2]]) { const o = low(i * u); curl(s, (x, h) => [x, h, 0], o[0], o[1] + v, R, -Math.PI / 2, i, 1.7, 0.018) }
  for (const i of [-1, 1]) arms(y, [0, p.foot + p.rise + 0.62, i * 0.03], [i, 0, 0], 0.62)
  spear(s, [0, p.foot + p.rise + 1.05, 0], 0.5, 0.02)
  tube(s, [[0, p.foot + p.rise, 0], [0, p.foot + p.rise - 0.42, 0]], 0.014, IRON, { sides: 5 })
  lantern(y, ctx, [0, p.foot + p.rise - 1.32, 0], 1.15, 1.9)
  y.pour()
})
// The long balustrade between the court and the garden.
const bgRail = defineBuilder(z.object({ as: held, long: size(60), height: size(3) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const [y, r] = [new Yard(ctx), ctx.rand]
  const L = p.long / 2
  const n = Math.round(p.long / 4)
  const posts = Array.from({ length: n + 1 }, (_, i) => lerp(-L + 0.3, L - 0.3, i / n))
  balustrade(y, { o: [0, 0, 0], right: [0, 0, -1], out: X }, -L, L, 0, p.height, r, { posts, fine: 1, deep: 0.36, wide: 0.62, carved: true, snow: 0.7 })
  for (const [i, u] of posts.entries()) if (i % 2) urn(y.of("bgTrim"), [0, p.height + 0.02, -u], 1.05, TRIM)
  else turned(y.of("bgTrim"), [0, p.height + 0.02, -u], [[0.14, 0], [0.09, 0.06], [0.17, 0.16], [0.2, 0.28], [0.16, 0.4], [0.06, 0.47], [0, 0.48]], TRIM, { sides: 16 })
  // A thorn branch cut in relief on the end of it, where the ways meet.
  for (const e of both) { const f: Face = { o: [0, 0, e * L], right: [e, 0, 0], out: [0, 0, e] }; const t = y.of("bgTrim"); panelled(t, f, 0, 0.26, p.height - 0.2, 0.3, 0.0, TRIM); tube(t, curve([on(f, 0, 0.32, 0.03), on(f, 0.05, 0.55, 0.04), on(f, -0.04, 0.78, 0.04), on(f, 0.02, 0.95, 0.03)], 12), 0.014, TRIM, { sides: 5 }); for (const [u, v, i] of [[0.04, 0.48, 1], [0, 0.66, -1], [-0.03, 0.82, 1]] as const) foil(t, on(f, u, v, 0.03), f.out, unit([i * e * 0.8, 0.6, 0]), 0.13, 0.07, TRIM, 0, [4, 6]) }
  y.pour()
})
// ── The garden ───────────────────────────────────────────────────────────────
// Yew, clipped close: a dark heart, and its leaves standing out of it with frost on the upper ones.
function topiary(y: Yard, o: P3, R: number, H: number, shape: "cone" | "ball" | "tiers" | "box", r: Rand, leaves: number, bed = 0) {
  const prof: P2[] = shape === "cone" ? [[0.7, 0], [1, 0.06], [0.94, 0.2], [0.7, 0.48], [0.4, 0.76], [0.14, 0.95], [0, 1]] : shape === "ball" ? [[0.3, 0], [0.76, 0.12], [1, 0.42], [0.92, 0.7], [0.55, 0.93], [0, 1]] : shape === "box" ? [[0.86, 0], [1, 0.08], [1, 0.86], [0.9, 0.97], [0, 1]] : [[0.5, 0], [1, 0.06], [0.95, 0.2], [0.42, 0.28], [0.4, 0.33], [0.74, 0.38], [0.7, 0.52], [0.28, 0.6], [0.27, 0.64], [0.48, 0.69], [0.42, 0.84], [0.12, 0.96], [0, 1]]
  const s = y.of("bgLeaf")
  const seed = r(0, 40)
  const at = (f: number): P2 => { const g = f * (prof.length - 1); const i = Math.min(prof.length - 2, Math.floor(g)); const e = g - i; return [lerp(prof[i][0], prof[i + 1][0], e) * R, bed + lerp(prof[i][1], prof[i + 1][1], e) * H] }
  const run = prof.reduce((t, q, i) => t + (i ? Math.hypot((q[0] - prof[i - 1][0]) * R, (q[1] - prof[i - 1][1]) * H) : 0), 0)
  const round = Math.max(1, Math.round((R * TAU) / 0.5)) * 0.5
  y.of("bgYew").sheet(52, 32, (u, v) => { const [q, h] = at(v); const a = -u * TAU; const [c, e] = [Math.cos(a), Math.sin(a)]; const k = 0.95 + 0.09 * lumps(c * 2 + seed, h * 3, e * 2) + (0.05 / R) * (lumps(c * q * 9 + seed, h * 9, e * q * 9) - 0.5); return add(o, [c * q * k, h, e * q * k]) }, (u, v) => [u * round, v * run], (u, v) => { const a = -u * TAU; const [q, h] = at(v); const white = step(0.4, 0.62, lumps(Math.cos(a) * 3 + seed, h * 4, Math.sin(a) * 3)) * step(0.3, 0.85, v); return lerp3(mul([0.36, 0.5, 0.24], (0.34 + 0.8 * step(0, 0.7, v)) * (0.55 + 0.8 * lumps(Math.cos(a) * q * 4 + seed, h * 4, Math.sin(a) * q * 4))), FROST, white * 0.42) })
  for (let i = 0; i < leaves * 1.5; i++) {
    const f = r(0.02, 0.995)
    const [q, h] = at(f)
    if (r() > 0.35 + q / R) continue
    const a = r(0, TAU)
    const [q1, h1] = at(Math.min(1, f + 0.02))
    const d = unit([Math.cos(a) * (h1 - h), q - q1 + 0.0001, Math.sin(a) * (h1 - h)])
    const white = 0.8 * step(0.35, 0.9, d[1]) * step(0.35, 0.6, lumps(Math.cos(a) * 3 + seed, h * 4, Math.sin(a) * 3))
    leaflet(s, add(o, [Math.cos(a) * q * r(0.93, 1.06), h, Math.sin(a) * q * r(0.97, 1.05)]), unit(add(d, [r(-0.6, 0.6), r(-0.2, 0.7), r(-0.6, 0.6)])), r(0.02, 0.036), lerp3(mul([0.17, 0.27, 0.11], r(0.3, 1.35) * (0.5 + lumps(Math.cos(a) * 3 + seed, h * 5, Math.sin(a) * 3))), FROST, white * 0.3), r)
  }
}
// A garden rose past its best: rings of cupped petals about a tight heart.
function rose(s: Soup, o: P3, k: number, tone: P3, r: Rand) {
  const turn = r(0, TAU)
  for (const [n, q, up, wide, bend] of [[5, 0.35, 0.2, 1.3, 1.25], [5, 0.2, 0.45, 1.1, 0.75], [3, 0.06, 0.6, 0.8, 0.3]] as [number, number, number, number, number][]) for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * TAU + q * 3
    const [d, e]: [P3, P3] = [[Math.cos(a), 0, Math.sin(a)], [-Math.sin(a), 0, Math.cos(a)]]
    s.sheet(3, 2, (u, v) => { const w = (u - 0.5) * wide * Math.sin(Math.PI * (0.25 + 0.6 * v)); const out = q + bend * 0.62 * v - 0.5 * w * w; return add(add(add(o, d, out * k), e, w * k), UP, (up * 0.4 + 0.7 * v - bend * 0.42 * v * v) * k) }, (u, v) => [u * 0.1, v * 0.1], (_, v) => mul(tone, 0.5 + 0.8 * v))
  }
}
const bgYew = defineBuilder(z.object({ as: held, size: size(4), shape: z.enum(["cone", "ball", "tiers", "box"]).default("cone"), leaves: z.number().int().min(20).max(6000).default(900) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const k = p.size
  topiary(y, [0, 0, 0], k * (p.shape === "ball" ? 0.52 : 0.46), k * (p.shape === "ball" ? 0.95 : p.shape === "box" ? 0.9 : 1.75), p.shape, ctx.rand, p.leaves)
  y.pour()
})
// Lawn, soil, gravel and the low hedges that hold them. `beds` are x0, z0, x1, z1.
const bgGarden = defineBuilder(z.object({ beds: z.array(z.tuple([num(-60, 60), num(-60, 60), num(-60, 60), num(-60, 60)])).max(12), hedge: num(0.1, 1).default(0.42), roses: z.number().int().min(0).max(60).default(16) }).strict(), (ctx, p) => {
  const [y, r] = [new Yard(ctx), ctx.rand]
  const s = y.of("bgLeaf")
  const h = p.hedge
  const line = (a: P3, b: P3) => {
    const [L, d] = [len(sub(b, a)), unit(sub(b, a))]
    const side: P3 = [d[2], 0, -d[0]]
    const wide = 0.19
    const ring: P2[] = [[wide * 0.92, 0], [wide, h * 0.45], [wide * 0.95, h * 0.93], [wide * 0.78, h * 0.985], [-wide * 0.78, h * 0.985], [-wide * 0.95, h * 0.93], [-wide, h * 0.45], [-wide * 0.92, 0]]
    // Round its section by the metre, for the leaves to lie at their own size.
    const legs = ring.map((q, i) => (i ? Math.hypot(q[0] - ring[i - 1][0], q[1] - ring[i - 1][1]) : 0)).reduce((t, q, i) => [...t, (t[i - 1] ?? 0) + q], [] as number[])
    const skin = (v: number): [P2, number] => { const g = v * 7; const i = Math.min(6, Math.floor(g)); return [[lerp(ring[i][0], ring[i + 1][0], g - i), lerp(ring[i][1], ring[i + 1][1], g - i)], lerp(legs[i], legs[i + 1], g - i)] }
    const [ox, q0] = [r(0, 4), r(0, 40)]
    const frost = (o: P3) => step(0.36, 0.6, lumps(o[0] * 1.4, 3, o[2] * 1.4))
    y.of("bgHedge").sheet(Math.ceil(L / 0.11), 14, (u, v) => { const [q] = skin(1 - v); const o = add(a, d, u * L); const k = 0.93 + 0.22 * lumps(o[0] * 2.2, q[1] * 4, o[2] * 2.2) + 0.2 * (lumps(u * L * 9 + q0, v * 11, 2) - 0.5); return add(add(o, side, q[0] * k), UP, q[1] * lerp(1, k, step(0, 0.5, q[1] / h))) }, (u, v) => [ox + u * L, skin(1 - v)[1]], (u, v) => { const o = add(a, d, u * L); const up = skin(1 - v)[0][1] / h; return lerp3(mul([0.32, 0.45, 0.21], (0.3 + 0.8 * step(0, 0.75, up) - 0.62 * step(0.8, 1, up)) * (0.5 + 0.9 * lumps(o[0] * 2.6, up * 1.4, o[2] * 2.6))), FROST, 0.05 * step(0.7, 1, up) * frost(o)) })
    for (const e of both) y.of("bgHedge").sheet(5, 6, (u, v) => { const o = add(a, d, e > 0 ? L : 0); return add(add(add(o, side, e * lerp(-wide, wide, u) * lerp(0.94, 1.02, lumps(o[0] + v * 3, u * 3, o[2]))), UP, v * h * 1.02), d, e * (0.05 * Math.sin(u * Math.PI) * (1 - v ** 4) + 0.03 * lumps(u * 4 + o[0], v * 4, o[2]) - 0.02)) }, (u, v) => [ox + u * wide * 2, v * h], (u, v) => mul([0.32, 0.45, 0.21], (0.3 + 0.8 * step(0, 0.75, v) - 0.62 * step(0.8, 1, v)) * (0.5 + 0.9 * lumps(a[0] + u, v * 1.4, a[2] * 2.6))))
    for (let i = 0; i < L * 300; i++) { const e = r(0, h * 2 + wide * 2); const top = e > h * 2; const i0 = e < h ? 1 : -1; const q: P2 = top ? [e - h * 2 - wide, h + r(-0.01, 0.045)] : [i0 * (wide + r(-0.01, 0.035)), e % h]; const n: P3 = top ? UP : mul(side, i0); const o = add(add(add(a, d, r(-0.1, L + 0.1)), side, q[0]), UP, q[1]); leaflet(s, o, unit(add(n, [r(-0.6, 0.6), r(-0.1, 0.6), r(-0.6, 0.6)])), r(0.022, 0.042), lerp3(mul([0.2, 0.31, 0.13], r(0.2, 1.35) * (0.4 + 0.6 * (q[1] / h)) * (0.55 + 0.9 * lumps(o[0] * 2.6, q[1] * 3, o[2] * 2.6))), FROST, (top ? 1 : 0.4 * step(h * 0.5, h, q[1])) * frost(o) * (r() < 0.3 ? 0.62 : 0.1)), r) }
  }
  for (const [x0, z0, x1, z1] of p.beds) {
    const ring: P3[] = [[x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0]]
    ring.forEach((a, i) => line(a, ring[(i + 1) % 4]))
    const [mx, mz, hx, hz] = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2 - 0.5, (z1 - z0) / 2 - 0.5]
    // A lozenge laid inside each, and bare dark soil in it with the last roses of the year.
    const inner: P3[] = [[mx, 0, mz + hz], [mx + hx, 0, mz], [mx, 0, mz - hz], [mx - hx, 0, mz]]
    if (hx > 1 && hz > 1) inner.forEach((a, i) => line(lerp3(a, inner[(i + 1) % 4], 0.04), lerp3(a, inner[(i + 1) % 4], 0.96)))
    const clod = (x: number, zed: number) => 0.6 * lumps(x * 4.2, zed * 4.2, 2) + 0.4 * lumps(x * 10.5 + 3, zed * 10.5, 6)
    y.of("bgSoil").sheet(48, 64, (u, v) => { const [x, zed] = [lerp(x0 + 0.12, x1 - 0.12, u), lerp(z1 - 0.12, z0 + 0.12, v)]; return [x, 0.01 + 0.05 * lumps(x * 1.6, zed * 1.6, 2) + 0.085 * clod(x, zed) ** 1.6, zed] }, (u, v) => [u * (x1 - x0), v * (z1 - z0)], (u, v) => { const [x, zed] = [lerp(x0 + 0.12, x1 - 0.12, u), lerp(z1 - 0.12, z0 + 0.12, v)]; const k = clod(x, zed); return lerp3(mul([0.3, 0.25, 0.19], 0.3 + 1.3 * step(0.25, 0.75, k)), mul(FROST, 0.42), 0.6 * step(0.5, 0.72, lumps(u * 5 + x0, v * 6 + z0)) * step(0.45, 0.7, k)) })
    for (let i = 0; i < p.roses; i++) {
      const o: P3 = [r(x0 + 0.5, x1 - 0.5), 0.04, r(z0 + 0.5, z1 - 0.5)]
      for (let k = 0; k < 4; k++) { const a = r(0, TAU); const tip = add(o, [Math.cos(a) * r(0.08, 0.2), r(0.24, 0.5), Math.sin(a) * r(0.08, 0.2)]); tube(s, [o, lerp3(o, tip, 0.55), tip], 0.008, [0.12, 0.13, 0.07], { sides: 3, caps: false }); for (let j = 0; j < 5; j++) leaflet(s, lerp3(o, tip, r(0.3, 0.95)), unit([r(-1, 1), r(0.1, 1), r(-1, 1)]), r(0.05, 0.08), mul([0.22, 0.3, 0.12], r(0.5, 1.2)), r); if (k < 3) rose(s, tip, r(0.036, 0.052), mul([0.5, 0.03, 0.06], r(0.6, 1.4)), r) }
    }
    // What the beeches and the roses have let fall.
    for (let i = 0, n = (x1 - x0) * (z1 - z0) * 30; i < n; i++) leaflet(s, [r(x0 + 0.2, x1 - 0.2), 0.05 + 0.06 * r(), r(z0 + 0.2, z1 - 0.2)], unit([r(-0.4, 0.4), 1, r(-0.4, 0.4)]), r(0.04, 0.085), mul(r() < 0.12 ? [0.42, 0.04, 0.06] : r() < 0.5 ? [0.24, 0.14, 0.06] : [0.13, 0.11, 0.07], r(0.4, 1.2)), r)
  }
  y.pour()
})
// Everything flat: grass, gravel, and the wide paving. `runs` name a surface, a tone and a rectangle.
// The court's paving: long flags in courses of every depth, their arrises worn round and the joints full of dark.
const bgFlags = defineBuilder(z.object({ areas: z.array(z.tuple([num(-300, 300), num(-300, 300), num(-300, 300), num(-300, 300)])).min(1).max(8), lift: num(0, 0.3).default(0.03) }).strict(), (ctx, p) => {
  const [y, r] = [new Yard(ctx), ctx.rand]
  const [s, bed] = [y.of("bgPave"), y.of("bgSoil")]
  for (const [x0, z0, x1, z1] of p.areas) {
    bed.quad([x0, p.lift - 0.022, z1], [x1, p.lift - 0.022, z1], [x1, p.lift - 0.022, z0], [x0, p.lift - 0.022, z0], [x0, z1], [x1, z1], [x1, z0], [x0, z0], grey(0.3))
    for (let a = z0; a < z1; ) {
      let b = a + r(0.5, 0.98)
      if (z1 - b < 0.4) b = z1
      for (let x = x0 - r(0, 0.8); x < x1; ) {
        const e = x + (b - a) * r(0.9, 2)
        const [m, n] = [Math.max(x0, x) + 0.007, Math.min(x1, e) - 0.007]
        x = e
        if (n - m < 0.12) continue
        const [c, q0, q1] = [0.02, a + 0.007, b - 0.007]
        const [tx, tz, up] = [r(-0.006, 0.006), r(-0.006, 0.006), r(-0.005, 0.005)]
        const h = (u: number, v: number) => p.lift + up + (u - 0.5) * tx + (v - 0.5) * tz
        const k = mul(r.pick(PAVE), r(0.72, 1.1))
        const [ou, ov, turn] = [r(0, 4), r(0, 4), r() < 0.5]
        const uv = (g: number, w: number): P2 => (turn ? [ou + w, ov + g] : [ou + g, ov + w])
        const j = () => r(-0.4, 0.4) * c
        const inner = ([[0, 1], [1, 1], [1, 0], [0, 0]] as P2[]).map(([u, v]): P3 => [lerp(m + c, n - c, u) + j(), h(u, v), lerp(q0 + c, q1 - c, v) + j()])
        const outer = ([[0, 1], [1, 1], [1, 0], [0, 0]] as P2[]).map(([u, v]): P3 => [lerp(m, n, u), h(u, v) - 0.02, lerp(q0, q1, v)])
        const t = (o: P3) => uv(o[0], o[2])
        s.quad(inner[0], inner[1], inner[2], inner[3], t(inner[0]), t(inner[1]), t(inner[2]), t(inner[3]), k)
        for (let i = 0; i < 4; i++) { const w = (i + 1) % 4; s.quad(outer[i], outer[w], inner[w], inner[i], t(outer[i]), t(outer[w]), t(inner[w]), t(inner[i]), mul(k, 0.62)) }
      }
      a = b
    }
  }
  y.pour()
})
const bgGround = defineBuilder(z.object({ runs: z.array(z.tuple([z.enum(["bgTurf", "bgGravel", "laneGround"]), num(0, 3), num(-300, 300), num(-300, 300), num(-300, 300), num(-300, 300), num(-1, 1)])).max(20) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  for (const [of, k, x0, z0, x1, z1, h] of p.runs) {
    const [nx, nz] = [Math.min(80, Math.ceil((x1 - x0) / 0.8)), Math.min(80, Math.ceil((z1 - z0) / 0.8))]
    y.of(of).sheet(nx, nz, (u, v) => { const [x, zed] = [lerp(x0, x1, u), lerp(z1, z0, v)]; return [x, h + (of === "bgTurf" ? 0.028 * lumps(x * 0.7, zed * 0.7, 5) : 0), zed] }, (u, v) => [lerp(x0, x1, u), -lerp(z1, z0, v)], (u, v) => {
      const [x, zed] = [lerp(x0, x1, u), lerp(z1, z0, v)]
      if (of === "laneGround") return grey(k)
      const n = lumps(x * 0.5 + 3, zed * 0.5)
      const edge = of === "bgGravel" ? 0.75 + 0.25 * step(0, 0.3, Math.min(u, 1 - u) * (x1 - x0)) : 1
      return lerp3(grey(k * edge * (0.6 + 0.8 * n)), mul(FROST, k * (of === "bgTurf" ? 0.85 : 0.6)), (of === "bgTurf" ? 0.72 : 0.4) * step(0.36, 0.66, lumps(x * 0.9, zed * 0.9, 7)))
    })
  }
  y.pour()
})
// Blades over a lawn, thickest in clumps and gone from the ways and beds. `skip` are x0, z0, x1, z1.
const Rect = z.tuple([num(-300, 300), num(-300, 300), num(-300, 300), num(-300, 300)])
const bgGrass = defineBuilder(z.object({ areas: z.array(Rect).min(1).max(8), skip: z.array(Rect).max(20).default([]), each: num(1, 400).default(90), h: num(0, 1).default(0.02), tall: num(0.01, 1).default(0.09) }).strict(), (ctx, p) => {
  const [y, r] = [new Yard(ctx), ctx.rand]
  const s = y.of("bgBlade")
  for (const [x0, z0, x1, z1] of p.areas) for (let i = 0, n = (x1 - x0) * (z1 - z0) * p.each; i < n; i++) {
    const [x, zed] = [r(x0, x1), r(z0, z1)]
    // Longer where nobody can get a scythe to it, up against a bed or a kerb.
    let near = 9
    let on = false
    for (const [a, b, c, d] of p.skip) { const q = Math.max(a - x, x - c, b - zed, zed - d); if (q < 0) { on = true; break } near = Math.min(near, q) }
    if (on) continue
    const thick = lumps(x * 1.1, zed * 1.1, 4)
    if (r() > (near < 1.3 ? 0.62 : 0.24) + thick) continue
    const long = p.tall * (0.5 + 0.7 * thick) * (1 + 0.8 * Math.exp(-near * 9))
    const white = step(0.36, 0.66, lumps(x * 0.9, zed * 0.9, 7))
    const base = lerp3(mul([0.1, 0.165, 0.06], 0.5 + 0.9 * lumps(x * 0.5 + 3, zed * 0.5)), mul(FROST, 0.3), white * 0.22)
    for (let k = 0; k < 5; k++) {
      const a = r(0, TAU)
      const [c, d, w, l, lean] = [Math.cos(a), Math.sin(a), r(0.004, 0.0075), long * r(0.5, 1.2), r(0.35, 1.1)]
      const o: P3 = [x + c * r(0, 0.03), p.h - 0.006, zed + d * r(0, 0.03)]
      const mid = add(o, [c * l * lean * 0.3, l * 0.62, d * l * lean * 0.3])
      const tip = add(o, [c * l * lean, l * 0.9, d * l * lean])
      const tone = mul(base, r(0.6, 1.35))
      const n = unit([c * 0.35 + r(-0.2, 0.2), 1, d * 0.35 + r(-0.2, 0.2)])
      const end = lerp3(mul(tone, 1.25), FROST, white * 0.13)
      const [m0, m1, foot] = [add(mid, [d * w * 0.8, 0, -c * w * 0.8]), add(mid, [-d * w * 0.8, 0, c * w * 0.8]), mul(tone, 0.4)]
      // Near a way a blade has a bend in it. Further off it is one stroke.
      if (near < 1.3) { s.vertex(add(o, [d * w, 0, -c * w]), n, [0, 0], foot); s.vertex(add(o, [-d * w, 0, c * w]), n, [0.05, 0], foot); s.vertex(m0, n, [0, 0.06], tone); s.vertex(m0, n, [0, 0.06], tone); s.vertex(add(o, [-d * w, 0, c * w]), n, [0.05, 0], foot); s.vertex(m1, n, [0.05, 0.06], tone); s.vertex(m0, n, [0, 0.06], tone); s.vertex(m1, n, [0.05, 0.06], tone); s.vertex(tip, n, [0.02, 0.1], end) }
      else { s.vertex(add(o, [d * w * 1.3, 0, -c * w * 1.3]), n, [0, 0], foot); s.vertex(add(o, [-d * w * 1.3, 0, c * w * 1.3]), n, [0.05, 0], foot); s.vertex(tip, n, [0.02, 0.1], end) }
    }
  }
  y.pour()
})
// A low worn kerb along the ways, in lengths that have settled each by itself. `lines` are x0, z0, x1, z1.
const bgKerb = defineBuilder(z.object({ lines: z.array(Rect).min(1).max(40), wide: num(0.02, 1).default(0.13), high: num(0.01, 1).default(0.075) }).strict(), (ctx, p) => {
  const [y, r] = [new Yard(ctx), ctx.rand]
  const s = y.of("bgTrim")
  for (const [x0, z0, x1, z1] of p.lines) {
    const L = Math.hypot(x1 - x0, z1 - z0)
    const along = Math.abs(x1 - x0) > Math.abs(z1 - z0)
    for (let q = 0; q < L - 0.05; ) {
      const e = Math.min(L, q + r(0.5, 0.95))
      const f = (q + e) / 2 / L
      pier(s, [lerp(x0, x1, f) + r(-0.008, 0.008), r(-0.022, -0.006), lerp(z0, z1, f) + r(-0.008, 0.008)], along ? e - q - 0.012 : p.wide, p.high, along ? p.wide : e - q - 0.012, mul(TRIM, r(0.42, 0.72)), r, 0.022)
      q = e
    }
  }
  y.pour()
})
// ── Iron for the roses ───────────────────────────────────────────────────────
// A briar up `path`: a woody stem that wanders round it, with its leaves, thorns and the last flowers.
function briar(y: Yard, path: P3[], r: Rand, { leaves = 70, blooms = 5, wide = 0.09 } = {}) {
  const s = y.of("bgLeaf")
  const pts = curve(path, 26)
  const at = (f: number) => pts[Math.min(25, Math.round(f * 25))]
  const seed = r(0, 30)
  tube(s, pts.map((p, i) => add(p, [Math.cos(i * 0.9 + seed) * wide * 0.5, 0, Math.sin(i * 0.9 + seed) * wide * 0.5])), (f) => 0.017 * (1.15 - 0.8 * f), [0.16, 0.13, 0.08], { sides: 5 })
  for (let i = 0; i < leaves; i++) { const f = r(0.06, 1); leaflet(s, add(at(f), [r(-wide, wide), r(-wide, wide), r(-wide, wide)]), unit([r(-1, 1), r(-0.1, 1), r(-1, 1)]), r(0.05, 0.085), lerp3(mul([0.2, 0.29, 0.12], r(0.4, 1.3)), FROST, r() < 0.3 ? 0.35 : 0), r) }
  for (let i = 0; i < blooms; i++) rose(s, add(at(r(0.25, 1)), [r(-wide, wide), r(-0.02, 0.06), r(-wide, wide)]), r(0.04, 0.056), mul([0.5, 0.03, 0.06], r(0.6, 1.3)), r)
}
// Hoops over a way, `wide` across and running along z, tied by rails, with scrolls in the shoulders of the two end ones.
const bgArbour = defineBuilder(z.object({ wide: size(6).default(2.4), long: size(8).default(1.7), high: size(6).default(2.95) }).strict(), (ctx, p) => {
  const [y, r] = [new Yard(ctx), ctx.rand]
  const [s, g] = [y.of("bgIron"), y.of("bgGilt")]
  const [w, L] = [p.wide / 2, p.long / 2]
  const spring = p.high - w
  const hoop = (q: number, k: number): P3[] => [[-w * k, 0, q], [-w * k, spring * 0.5, q], ...Array.from({ length: 41 }, (_, i): P3 => { const a = Math.PI - (i / 40) * Math.PI; return [Math.cos(a) * w * k, spring + Math.sin(a) * w * k, q] }), [w * k, spring * 0.5, q], [w * k, 0, q]]
  for (const q of [-L, 0, L]) { tube(s, hoop(q, 1), 0.029, IRON, { sides: 9 }); if (q) tube(s, hoop(q, 0.87), 0.016, IRON, { sides: 7 }) }
  // Gilt collars up the end hoops, and a leaf of gilded iron on every joint between them.
  for (const q of [-L, L]) for (let k = 1; k < 12; k++) { const a = (k / 12) * Math.PI; const [c, d] = [Math.cos(a), Math.sin(a)]; const o: P3 = [c * w, spring + d * w, q]; turned(g, add(o, [d * 0.02, -c * 0.02, 0]), [[0.03, 0], [0.043, 0.012], [0.043, 0.03], [0.03, 0.042]], BRONZE, { sides: 8, axis: [-d, c, 0] }); foil(g, [c * w * 0.985, spring + d * w * 0.985, q + Math.sign(q) * 0.02], [0, 0, Math.sign(q)], [-c, -d, 0], 0.15, 0.075, BRONZE, 0, [4, 6]) }
  for (const e of both) for (const q of [-L, L]) for (const v of [0.02, 0.36, 1.06]) turned(g, [e * w, v, q], [[0.03, 0], [0.05, 0.015], [0.05, 0.045], [0.03, 0.06]], BRONZE, { sides: 10 })
  for (const e of both) {
    for (const v of [0.35, 1.05, spring]) tube(s, [[e * w, v, -L], [e * w, v, L]], 0.013, IRON, { sides: 6 })
    for (let i = 0; i < 6; i++) { const q = lerp(-L, L, (i + 0.5) / 6); tube(s, [[e * w, 0.35, q], [e * w, spring, q]], 0.008, IRON, { sides: 5, caps: false }); curl(s, (u, v) => [e * w, v, u], q, 0.7, 0.13, i % 2 ? 0 : Math.PI, i % 2 ? 1 : -1, 1.3, 0.009) }
    for (const q of [-L, L]) { for (let k = 0; k < 9; k++) { const a = (k + 0.5) / 9 * Math.PI; const m = w * 0.935; curl(s, (u, v) => [u, v, q], Math.cos(a) * m, spring + Math.sin(a) * m, 0.062, a, k % 2 ? 1 : -1, 1.2, 0.007) } turned(g, [e * w, spring, q], [[0.02, 0], [0.04, 0.02], [0.045, 0.05], [0.02, 0.08]], BRONZE, { sides: 8 }) }
  }
  for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI; tube(s, [[Math.cos(a) * w, spring + Math.sin(a) * w, -L], [Math.cos(a) * w, spring + Math.sin(a) * w, L]], 0.01, IRON, { sides: 5 }) }
  for (const q of [-L, L]) { turned(g, [0, p.high, q], [[0.03, 0], [0.06, 0.05], [0.065, 0.1], [0.03, 0.15], [0.045, 0.19], [0, 0.42]], BRONZE, { sides: 10 }); for (const e of both) curl(s, (u, v) => [u, v, q], e * 0.17, p.high + 0.14, 0.12, e > 0 ? Math.PI : 0, e, 1.4, 0.01) }
  for (const [e, q, top] of [[-1, -L, 0.95], [1, L, 1], [-1, L * 0.4, 0.62], [1, -L * 0.7, 0.7]] as P3[]) { const h = hoop(q, 1); const n = Math.round(top * 13); briar(y, (e < 0 ? h : [...h].reverse()).slice(0, 3 + n), r, { leaves: 120, blooms: 7, wide: 0.13 }) }
  y.pour()
})
// A tapering frame of iron, taller than a man, for one rose.
const bgFrame = defineBuilder(z.object({ high: size(6).default(2.5), wide: size(3).default(0.62) }).strict(), (ctx, p) => {
  const [y, r] = [new Yard(ctx), ctx.rand]
  const [s, g] = [y.of("bgIron"), y.of("bgGilt")]
  const [H, w] = [p.high, p.wide / 2]
  const at = (i: number, f: number): P3 => { const a = (i / 4) * TAU + 0.785; const q = w * 1.414 * (1 - 0.86 * f ** 1.25); return [Math.cos(a) * q, 0.03 + f * H * 0.86, Math.sin(a) * q] }
  for (let i = 0; i < 4; i++) {
    tube(s, Array.from({ length: 10 }, (_, k) => at(i, k / 9)), 0.014, IRON, { sides: 6 })
    for (const f of [0.14, 0.42, 0.68, 0.88]) tube(s, [at(i, f), at(i + 1, f)], 0.01, IRON, { sides: 5 })
    for (const [f0, f1] of [[0.14, 0.42], [0.42, 0.68]]) { const [a, b] = [at(i, (f0 + f1) / 2), at(i + 1, (f0 + f1) / 2)]; const m = lerp3(a, b, 0.5); const d = unit(sub(b, a)); const R = len(sub(b, a)) * 0.23; for (const e of both) curl(s, (u, v) => add(add(m, d, u), UP, v), e * R, 0, R * 0.95, e > 0 ? Math.PI : 0, e, 1.3, 0.008) }
  }
  turned(g, [0, H * 0.87, 0], [[0.05, 0], [0.09, 0.03], [0.04, 0.08], [0.1, 0.18], [0.11, 0.25], [0.05, 0.33], [0.02, 0.36], [0, 0.6]], BRONZE, { sides: 12 })
  for (let k = 0; k < 2; k++) briar(y, Array.from({ length: 9 }, (_, i): P3 => { const f = i / 9; const a = f * 5.4 + k * 3; const q = w * 1.2 * (1 - 0.8 * f); return [Math.cos(a) * q, f * H * 0.8, Math.sin(a) * q] }), r, { leaves: 90, blooms: 6, wide: 0.1 })
  y.pour()
})
// ── The grate ────────────────────────────────────────────────────────────────
// A drain in a ring of old stones, runes cut in them and burning, and a wet glow from below. `at` is its middle.
const bgGrate = defineBuilder(z.object({ w: size(4).default(1.2), d: size(4).default(0.9) }).strict(), (ctx, p) => {
  const [y, r] = [new Yard(ctx), ctx.rand]
  const [s, iron, rune] = [y.of("bgWorn"), y.of("bgIron"), y.of("bgRune")]
  const [w, d] = [p.w / 2, p.d / 2]
  flags(s, -2.5, -2.3, 1.6, -d - 0.32, 0.034, 0.62, mul(TRIM, 0.5), r)
  flags(s, -2.5, d + 0.32, 1.6, 2.4, 0.034, 0.62, mul(TRIM, 0.5), r)
  flags(s, -2.5, -d - 0.32, -w - 0.34, d + 0.32, 0.034, 0.62, mul(TRIM, 0.5), r)
  flags(s, w + 0.34, -d - 0.32, 1.6, d + 0.32, 0.034, 0.62, mul(TRIM, 0.5), r)
  // The curb, a hand high, of eight stones.
  const curb = (x: number, zed: number, a: number, b: number) => pier(s, [x, 0, zed], a, 0.075, b, mul(TRIM, r(0.5, 0.66)), r, 0.03)
  for (const i of both) { for (const j of [-1, 0, 1]) curb((j * (w * 2 + 0.6)) / 3, i * (d + 0.17), (w * 2 + 0.6) / 3 - 0.012, 0.3); for (const j of both) curb(i * (w + 0.17), j * d * 0.5, 0.3, d - 0.012) }
  // Its throat, running down out of the light.
  const wet = y.of("bgStone")
  for (const [a, b] of [[[-w, -d], [w, -d]], [[w, d], [-w, d]], [[-w, d], [-w, -d]], [[w, -d], [w, d]]] as [P2, P2][]) wet.quad([a[0], -1.4, a[1]], [b[0], -1.4, b[1]], [b[0], 0.02, b[1]], [a[0], 0.02, a[1]], [0, 0], [1, 0], [1, 1.4], [0, 1.4], [0.02, 0.03, 0.03], [0.02, 0.03, 0.03], [0.3, 0.32, 0.3], [0.3, 0.32, 0.3])
  y.of("bgDeep").quad([-w, -1.38, d], [w, -1.38, d], [w, -1.38, -d], [-w, -1.38, -d], [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
  for (let i = 0; i < 8; i++) { const x = lerp(-w + 0.06, w - 0.06, i / 7); bar(iron, [x, 0.052, -d - 0.05], [x, 0.052, d + 0.05], 0.05, 0.034, UP, [0.9, 0.72, 0.6], r) }
  for (const q of [-d * 0.62, 0, d * 0.62]) { bar(iron, [-w - 0.05, 0.078, q], [w + 0.05, 0.078, q], 0.055, 0.02, UP, [0.9, 0.7, 0.56], r); for (let i = 0; i < 8; i++) turned(iron, [lerp(-w + 0.06, w - 0.06, i / 7), 0.086, q], [[0.017, 0], [0.013, 0.01], [0, 0.013]], IRON, { sides: 7 }) }
  // A lock as big as a hand, and hinges.
  pier(iron, [w - 0.16, 0.05, 0], 0.2, 0.07, 0.16, [0.7, 0.6, 0.5], r, 0.012)
  for (const q of [-0.28, 0.28]) tube(iron, [[-w - 0.1, 0.09, q - 0.09], [-w - 0.1, 0.09, q + 0.09]], 0.03, IRON, { sides: 8 })
  // Runes round the curb, and a ring of them about the lock.
  const signs: P2[][] = [[[-1, -1], [0, 1], [1, -1], [0, -0.2]], [[-0.8, 1], [-0.8, -1], [0.8, 0.1], [-0.8, 0.5]], [[0, -1], [0, 1], [0.9, 0.3], [0, 0], [-0.9, 0.5]], [[-0.8, -1], [0.8, 1]], [[0.8, 1], [-0.7, 0.3], [0.7, -0.3], [-0.8, -1]], [[-0.8, 0], [0, 1], [0.8, 0], [0, -1], [-0.8, 0]]]
  const mark = (x: number, zed: number, turn: number, k: number, i: number) => tube(rune, signs[i % signs.length].map(([a, b]): P3 => { const [c, e] = [Math.cos(turn), Math.sin(turn)]; return [x + (a * c - b * e) * k * 0.6, 0.079, zed - (a * e + b * c) * k] }), 0.0055, WHITE, { sides: 4, across: UP })
  for (const i of both) { for (let k = 0; k < 9; k++) mark(lerp(-w - 0.15, w + 0.15, k / 8), i * (d + 0.17), i > 0 ? 0 : Math.PI, 0.075, k + (i > 0 ? 0 : 4)); for (let k = 0; k < 5; k++) mark(i * (w + 0.17), lerp(-d + 0.08, d - 0.08, k / 4), i * Math.PI * 0.5, 0.075, k * 2 + 1) }
  // Ivy over the edges, moss in the joints.
  const g = y.of("bgLeaf")
  for (let i = 0; i < 520; i++) { const a = r(0, TAU); const e = r(0, 1) ** 0.5; const x = w + 0.5 + Math.cos(a) * e * 0.9; const zed = -d - 0.5 + Math.sin(a) * e * 1.3; if (Math.abs(x) < w + 0.05 && Math.abs(zed) < d + 0.05) continue; leaflet(g, [x, 0.03 + r(0, 0.1) * (1 - e) * 2, zed], unit([r(-0.6, 0.6), 1, r(-0.6, 0.6)]), r(0.05, 0.1), mul([0.26, 0.38, 0.18], r(0.35, 1.2)), r) }
  y.pour()
})
// One black glove, dropped on the path, its fingertips stained green.
const bgGlove = defineBuilder(z.object({}).strict(), (ctx) => {
  const y = new Yard(ctx)
  const s = y.of("bgHide")
  const o: P3 = [0, 0.02, 0]
  s.sheet(14, 8, (u, v) => { const a = u * TAU; const [w, h] = [0.045 + 0.012 * Math.sin(v * Math.PI) + 0.02 * (1 - v) ** 3, 0.018 + 0.006 * Math.sin(v * 5)]; return add(o, [Math.cos(-a) * w, h * 0.6 + Math.sin(-a) * h, lerp(0.14, -0.05, v)]) }, (u, v) => [u, v], (_, v) => mul([0.05, 0.045, 0.05], 0.7 + 0.5 * v))
  for (const [i, L] of [0.075, 0.088, 0.082, 0.064].entries()) tube(s, curve([[-0.036 + i * 0.024, 0.026, -0.045], [-0.04 + i * 0.027, 0.034, -0.045 - L * 0.55], [-0.042 + i * 0.028, 0.018, -0.045 - L]], 8), (f) => 0.0125 - 0.003 * f, (f) => (f > 0.6 ? [0.1, 0.42, 0.12] : [0.05, 0.045, 0.05]), { sides: 8 })
  tube(s, curve([[0.045, 0.024, 0.02], [0.078, 0.03, -0.01], [0.09, 0.016, -0.05]], 7), 0.0135, [0.05, 0.045, 0.05], { sides: 8 })
  y.pour()
})
export const BLACKTHORN_COURT = { bgFlags, bgFront, bgTower, bgColumn, bgPorch, bgStair, bgBalcony, bgPost, bgWall, bgPier, bgLantern, bgLeaf, bgOverthrow, bgRail, bgYew, bgGarden, bgGround, bgGrass, bgKerb, bgGrate, bgGlove, bgKeep, bgRange, bgArbour, bgFrame }
