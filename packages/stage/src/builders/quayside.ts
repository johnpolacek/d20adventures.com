import { z } from "zod"
import type { Rand } from "../kit/rng"
import { add, dye, grey, lerp, lerp3, mul, type P2, type P3, pole, ridgeCaps, slope, sub, timber, turned, unit, UP } from "./fair"
import { coilOf, cord } from "./quayships"
import { defineBuilder, num, size, vec2, vec3 } from "./types"
import { held, hold, seen } from "./wild"
import { cross, curve, lump, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// The quays of Kordavos as Opus 5.6 builds them: worn flags laid along the river wall, arcaded warehouses of pale stone
// under limewash and tile, treadwheel cranes, and the city climbing to its castle behind. `as` keeps the solids of the part
// a piece stands in for. Shares its walls and roofs with fair.ts. Dressed by asset-library/alternatives/quayside.ts.

const TAU = Math.PI * 2
const X: P3 = [1, 0, 0]
const WHITE: P3 = [1, 1, 1]
export type Face = { o: P3; right: P3; out: P3 }
export const on = (f: Face, u: number, v: number, q = 0): P3 => add(add(add(f.o, f.right, u), UP, v), f.out, q)

// ── Cut stone ────────────────────────────────────────────────────────────────
const STONES = ["#c9b795", "#bba583", "#d3c4a4", "#a99778", "#c4ad86", "#b6a88e", "#d9c8a2"].map((c) => dye(c, 1.5))
// One dressed block in a wall, its arrises taken off. `uv` is laid in metres from a place of its own in the picture.
export function block(s: Soup, f: Face, u0: number, v0: number, u1: number, v1: number, q: number, tone: P3, r: Rand, chip = 0.022) {
  const [w, h] = [u1 - u0, v1 - v0]
  if (w < 0.05 || h < 0.05) return
  const c = Math.min(chip, w * 0.2, h * 0.2)
  const [ou, ov] = [r(0, 5), r(0, 5)]
  const j = () => r(-0.35, 0.35) * c
  const inner = ([[u0 + c, v0 + c], [u1 - c, v0 + c], [u1 - c, v1 - c], [u0 + c, v1 - c]] as P2[]).map(([a, b]) => ({ p: on(f, a + j(), b + j(), q + j() * 0.5), t: [ou + a - u0, ov + b - v0] as P2 }))
  const outer = ([[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as P2[]).map(([a, b]) => ({ p: on(f, a, b, q - c * 1.3), t: [ou + a - u0, ov + b - v0] as P2 }))
  s.quad(inner[0].p, inner[1].p, inner[2].p, inner[3].p, inner[0].t, inner[1].t, inner[2].t, inner[3].t, tone)
  for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; s.quad(outer[i].p, outer[k].p, inner[k].p, inner[i].p, outer[i].t, outer[k].t, inner[k].t, inner[i].t, mul(tone, [0.5, 0.8, 1.1, 0.8][i])) }
}
// Courses of them across a wall, broken round its openings: `gap` gives the stretch missing at a height, if any.
export function ashlar(s: Soup, f: Face, u0: number, u1: number, v0: number, v1: number, r: Rand, gaps: ((v: number) => P2 | null)[] = [], { high = [0.34, 0.5] as P2, long = [0.6, 1.25] as P2, q = 0, shade = 1, weed = -99, stops = [] as number[] } = {}) {
  let v = v0
  while (v < v1 - 0.05) {
    let top = v + r(high[0], high[1])
    if (v1 - top < high[0] * 0.7) top = v1
    // A course ends where an opening begins or ends.
    const stop = stops.find((e) => e > v + 0.12 && e < top + high[0] * 0.6)
    if (stop) top = stop
    const holes = gaps.map((g) => g(v + 0.02)).filter((g): g is P2 => !!g).sort((a, b) => a[0] - b[0])
    const runs: P2[] = []
    let from = u0
    for (const [a, b] of holes) { if (a > from) runs.push([from, a]); from = Math.max(from, b) }
    if (from < u1) runs.push([from, u1])
    for (const [a, b] of runs) {
      let u = a
      while (u < b - 0.02) {
        let end = u + r(long[0], long[1])
        if (b - end < long[0] * 0.6) end = b
        const [x, y, zed] = on(f, (u + end) / 2, v)
        // Damp climbs from the foot, and rain runs dark under the ledges.
        const drip = 1 - step(0, 0.9, v1 - (v + top) / 2) * (0.6 + 0.4 * lump(x * 2.3 + zed * 2.3, 7))
        const stain = lerp(0.54, 1.1, lumps(x * 0.7 + 3, y * 0.55, zed * 0.7)) * (y < 1.1 && weed < -9 ? lerp(0.46, 1, step(0, 1.1, y + 0.3 * lumps(x * 1.7, 5, zed * 1.7))) : 1) * (1 - 0.3 * Math.max(0, drip))
        const green = weed > -9 ? 1 - step(weed, weed + 0.6, y) : 0
        const tone = mul(r.pick(STONES), stain * shade * (r() < 0.12 ? r(0.62, 0.8) : r(0.84, 1.14)))
        block(s, f, u, v, end, top, q + r(-0.012, 0.016), green ? lerp3(tone, [tone[0] * 0.26, tone[1] * 0.36, tone[2] * 0.2], green) : tone, r)
        u = end
      }
    }
    v = top
  }
}
// A moulded string course or cornice along a face, returned a little round each end.
export function moulding(s: Soup, f: Face, u0: number, u1: number, v: number, tall: number, out: number, tone: P3) {
  const profile: P2[] = [[0, 0], [out * 0.35, tall * 0.12], [out * 0.45, tall * 0.45], [out, tall * 0.62], [out, tall * 0.95], [0, tall]]
  let g = 0
  const L = u1 - u0
  for (let i = 0; i + 1 < profile.length; i++) {
    const [[a, b], [c, d]] = [profile[i], profile[i + 1]]
    const w = Math.hypot(c - a, d - b)
    s.quad(on(f, u0 - a, v + b, a), on(f, u1 + a, v + b, a), on(f, u1 + c, v + d, c), on(f, u0 - c, v + d, c), [0, g], [L, g], [L, g + w], [0, g + w], mul(tone, i === 0 ? 0.45 : i === 4 ? 1.1 : 0.95))
    for (const [e, sign] of [[u0, -1], [u1, 1]] as const) {
      const [p, q, m, n] = [on(f, e + sign * a, v + b, a), on(f, e + sign * a, v + b, -0.3), on(f, e + sign * c, v + d, -0.3), on(f, e + sign * c, v + d, c)]
      if (sign > 0) s.quad(p, q, m, n, [0, g], [0.3, g], [0.3, g + w], [0, g + w], mul(tone, 0.9))
      else s.quad(q, p, n, m, [0, g], [0.3, g], [0.3, g + w], [0, g + w], mul(tone, 0.9))
    }
    g += w
  }
}
export interface Arch { u: number; w: number; foot: number; spring: number }
const archTop = (a: Arch) => a.spring + a.w / 2
export const gapOf = (a: Arch) => (v: number): P2 | null => {
  if (v < a.foot - 0.01 || v >= archTop(a) - 0.06) return null
  const half = v <= a.spring ? a.w / 2 : Math.sqrt(Math.max(0, (a.w / 2) ** 2 - (v - a.spring) ** 2))
  return [a.u - half, a.u + half]
}
// The ring of wedge stones, the jambs' capitals and feet, and the reveal behind it, `deep` into the wall.
export function archway(s: Soup, f: Face, a: Arch, r: Rand, { deep = 1, ring = 0.36, stones = 11, proud = 0.07, tone = 1, back = 0.42 } = {}) {
  const R = a.w / 2
  const p = (k: number, q: number, R1 = R): P3 => on(f, a.u - Math.cos((k / stones) * Math.PI) * R1, a.spring + Math.sin((k / stones) * Math.PI) * R1, q)
  for (let k = 0; k < stones; k++) {
    const key = k === (stones - 1) / 2
    const c = mul(r.pick(STONES), tone * r(0.92, 1.1))
    const far = R + ring * (key ? 1.35 : 1)
    const q = proud * (key ? 1.7 : 1)
    const [k0, k1] = [k + 0.035, k + 0.965]
    const [o, u] = [r(0, 4), r(0, 4)]
    s.quad(p(k0, q), p(k1, q), p(k1, q, far), p(k0, q, far), [o, u], [o + 0.4, u], [o + 0.4, u + ring], [o, u + ring], c)
    s.quad(p(k0, q, far), p(k1, q, far), p(k1, -0.02, far), p(k0, -0.02, far), [o, u], [o + 0.4, u], [o + 0.4, u + 0.1], [o, u + 0.1], mul(c, 1.05))
    s.quad(p(k0, q), p(k0, -deep), p(k1, -deep), p(k1, q), [o, u], [o, u + deep], [o + 0.4, u + deep], [o + 0.4, u], mul(c, 0.8), mul(c, 0.3), mul(c, 0.3), mul(c, 0.8))
    // Rubble and mortar behind, for wherever the coursed wall stops short of the ring.
    s.quad(p(k, -0.045), p(k + 1, -0.045), p(k + 1, -0.045, far + back), p(k, -0.045, far + back), [o, u], [o + 0.4, u], [o + 0.6, u + 0.8], [o, u + 0.8], mul(c, 0.7))
    const side = mul(c, 0.55)
    s.quad(p(k1, q), p(k1, -0.06), p(k1, -0.06, far), p(k1, q, far), [0, u], [0.1, u], [0.1, u + ring], [0, u + ring], side)
    s.quad(p(k0, -0.06), p(k0, q), p(k0, q, far), p(k0, -0.06, far), [0.1, u], [0, u], [0, u + ring], [0.1, u + ring], side)
    // Mortar in the joint under the arch too, or a bright line shows between two stones.
    s.quad(p(k + 0.95, q - 0.02, R + 0.012), p(k + 0.95, -deep, R + 0.012), p(k + 1.05, -deep, R + 0.012), p(k + 1.05, q - 0.02, R + 0.012), [0, u], [0, u + deep], [0.04, u + deep], [0.04, u], mul(STONES[3], 0.24 * tone), mul(STONES[3], 0.1 * tone), mul(STONES[3], 0.1 * tone), mul(STONES[3], 0.24 * tone))
    s.quad(p(k + 0.95, -0.05), p(k + 1.05, -0.05), p(k + 1.05, -0.05, R + ring), p(k + 0.95, -0.05, R + ring), [0, u], [0.04, u], [0.04, u + ring], [0, u + ring], mul(STONES[3], 0.28))
  }
  for (const e of [-1, 1]) {
    const u = a.u + e * R
    const n = Math.max(2, Math.round((a.spring - a.foot) / 0.4))
    for (let i = 0; i < n; i++) {
      const [v0, v1] = [lerp(a.foot, a.spring, i / n), lerp(a.foot, a.spring, (i + 1) / n)]
      const wide = i % 2 ? ring : ring * 1.45
      const c = mul(r.pick(STONES), tone * r(0.9, 1.08) * (i === 0 ? 0.75 : 1))
      block(s, f, Math.min(u, u + e * wide), v0, Math.max(u, u + e * wide), v1, proud, c, r)
      const [g, h, j, k] = [on(f, u, v0, proud), on(f, u, v0, -deep), on(f, u, v1, -deep), on(f, u, v1, proud)]
      if (e < 0) s.quad(g, h, j, k, [0, v0], [deep, v0], [deep, v1], [0, v1], mul(c, 0.8), mul(c, 0.3), mul(c, 0.3), mul(c, 0.8))
      else s.quad(h, g, k, j, [deep, v0], [0, v0], [0, v1], [deep, v1], mul(c, 0.3), mul(c, 0.8), mul(c, 0.8), mul(c, 0.3))
    }
    const [c0, c1] = [u - 0.05 * e, u + e * (ring + 0.12)]
    moulding(s, f, Math.min(c0, c1), Math.max(c0, c1), a.spring - 0.1, 0.2, proud + 0.07, mul(STONES[2], tone))
  }
}

// ── Cargo ────────────────────────────────────────────────────────────────────
const WOODS = ["#c79a68", "#b58a5a", "#d2a878", "#a47c52"]
export function barrel(y: Yard, o: P3, R: number, tall: number, r: Rand) {
  const hue = dye(r.pick(WOODS), r(0.95, 1.2))
  const belly: P2[] = Array.from({ length: 9 }, (_, i) => { const f = i / 8; return [R * (0.8 + 0.2 * Math.sin(f * Math.PI) ** 0.8), f * tall] })
  const lot = r(0, 90)
  turned(y.of("quayPlank"), o, [...belly, [R * 0.72, tall], [R * 0.72, tall - 0.05]], (f, a) => mul(hue, (0.78 + 0.34 * (Math.sin(Math.floor(a * 18) * 12.9 + lot) * 0.5 + 0.5)) * (f > 0.85 ? 0.8 : 1) * (0.75 + 0.25 * Math.min(1, f * 6))), { sides: 36 })
  // Its head: five boards let in under the rim.
  const q = r.fork("head")
  const turn = q(0, Math.PI)
  const [X1, Z1]: P3[] = [[Math.cos(turn), 0, -Math.sin(turn)], [Math.sin(turn), 0, Math.cos(turn)]]
  for (let i = -2; i <= 2; i++) { const reach = Math.sqrt(0.578 - (Math.abs(i) * 0.288 + 0.09) ** 2) * R; const c = add(add(o, UP, tall - 0.05), X1, i * 0.288 * R); timber(y.of("quayPlank"), add(c, Z1, -reach), add(c, Z1, reach), 0.288 * R - 0.005, 0.02, UP, mul(hue, q(0.62, 0.95)), q, { ends: false }) }
  for (const f of [0.06, 0.24, 0.76, 0.94]) { const q = R * (0.8 + 0.2 * Math.sin(f * Math.PI) ** 0.8); turned(y.of("quayIron"), add(o, UP, f * tall - 0.022), [[q - 0.004, 0], [q + 0.008, 0.002], [q + 0.008, 0.042], [q - 0.004, 0.044]], grey(1), { sides: 24 }) }
}
export function crate(y: Yard, o: P3, [w, h, d]: P3, yaw: number, r: Rand) {
  const [X1, Z1]: P3[] = [[Math.cos(yaw), 0, -Math.sin(yaw)], [Math.sin(yaw), 0, Math.cos(yaw)]]
  const s = y.of("quayPlank")
  const hue = dye(r.pick(WOODS), r(0.95, 1.25))
  const at = (a: number, b: number, c: number) => add(add(add(o, X1, a), UP, b), Z1, c)
  for (const [out, right, half, deep] of [[Z1, X1, w / 2, d / 2], [mul(Z1, -1), mul(X1, -1), w / 2, d / 2], [X1, mul(Z1, -1), d / 2, w / 2], [mul(X1, -1), Z1, d / 2, w / 2]] as [P3, P3, number, number][]) {
    const f: Face = { o: add(o, out, deep), right, out }
    const n = Math.max(3, Math.round(h / 0.17))
    for (let i = 0; i < n; i++) timber(s, on(f, -half, ((i + 0.5) * h) / n, -0.014), on(f, half, ((i + 0.5) * h) / n, -0.014), h / n - 0.008, 0.028, out, mul(hue, r(0.75, 1.1)), r, { ends: false })
    for (const e of [-1, 1]) timber(s, on(f, e * (half - 0.05), 0, 0.012), on(f, e * (half - 0.05), h, 0.012), 0.1, 0.03, out, mul(hue, r(0.9, 1.15)), r)
    timber(s, on(f, -half + 0.12, 0.06, 0.012), on(f, half - 0.12, h - 0.06, 0.012), 0.09, 0.026, out, mul(hue, r(0.85, 1.1)), r)
  }
  const n = Math.max(3, Math.round(d / 0.18))
  for (let i = 0; i < n; i++) timber(s, at(-w / 2, h, -d / 2 + ((i + 0.5) * d) / n), at(w / 2, h, -d / 2 + ((i + 0.5) * d) / n), d / n - 0.008, 0.03, UP, mul(hue, r(0.9, 1.2)), r)
}
export function sack(y: Yard, o: P3, R: number, r: Rand, tone = "#b89b6a") {
  const lean = r(0, TAU)
  turned(y.of("quaySack"), o, [[R * 0.82, 0], [R * 1.08, R * 0.2], [R * 1.02, R * 0.45], [R * 1.04, R * 0.6], [R * 0.9, R * 0.95], [R * 0.86, R * 1.05], [R * 0.56, R * 1.4], [R * 0.24, R * 1.6], [R * 0.2, R * 1.68], [R * 0.4, R * 1.95], [R * 0.1, R * 1.98]], (f, a) => dye(tone, (0.76 + 0.2 * lumps(a * 9 + lean, f * 4) + 0.14 * f) * (f > 0.55 && f < 0.8 ? 0.85 + 0.15 * Math.sin(a * TAU * 11) : 1)), { sides: 24, lobes: 4, depth: 0.07, phase: lean, squash: r(0.8, 0.95) })
  turned(y.of("quayRope"), add(o, UP, R * 1.64), [[R * 0.24, -0.016], [R * 0.29, 0], [R * 0.24, 0.016]], grey(0.9), { sides: 9 })
}
function amphora(y: Yard, o: P3, k: number, r: Rand) {
  const c = dye(r.pick(["#a85f38", "#b9764a", "#8e5233"]), r(0.9, 1.15))
  turned(y.of("fairPot"), o, ([[0.06, 0], [0.13, 0.12], [0.2, 0.36], [0.18, 0.52], [0.07, 0.66], [0.06, 0.78], [0.09, 0.82], [0.05, 0.82]] as P2[]).map(([a, b]): P2 => [a * k, b * k]), (f) => mul(c, 0.8 + 0.3 * f), { sides: 16 })
  for (const e of [-1, 1]) tube(y.of("fairPot"), curve([[e * 0.065, 0.76, 0], [e * 0.17, 0.74, 0], [e * 0.17, 0.56, 0]].map((p) => add(o, mul(p as P3, k))), 6), 0.016 * k, c, { sides: 5 })
}
function basket(y: Yard, o: P3, R: number, r: Rand, fill: string[]) {
  turned(y.of("fairWicker"), o, [[R * 0.75, 0], [R * 0.95, R * 0.5], [R, R * 0.9], [R * 1.04, R * 0.95], [R * 0.92, R * 0.92], [R * 0.85, R * 0.6]], () => dye("#a8803f"), { sides: 18 })
  for (let i = 0; i < 11; i++) { const [a, q] = [r(0, TAU), Math.sqrt(r()) * R * 0.75]; turned(y.of("fairProduce"), add(o, [Math.cos(a) * q, R * (0.72 + 0.22 * (1 - q / R)), Math.sin(a) * q]), [[0.001, 0], [R * 0.17, R * 0.1], [R * 0.16, R * 0.24], [0.001, R * 0.3]], dye(r.pick(fill), r(0.8, 1.15)), { sides: 7 }) }
}
// A bale of cloth or wool corded both ways. `seal` puts a pat of red wax over the knot, with a black thorn pressed in it.
export function bale(y: Yard, o: P3, [w, h, d]: P3, yaw: number, r: Rand, tone: string, seal = false) {
  const [X1, Z1]: P3[] = [[Math.cos(yaw), 0, -Math.sin(yaw)], [Math.sin(yaw), 0, Math.cos(yaw)]]
  const box = (k: number): [number, number][] => Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * TAU; const [c, s] = [Math.cos(a), Math.sin(a)]; const m = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** -0.2; return [(c * m * w * k) / 2, (h / 2) * (1 + s * m * k)] })
  const s = y.of("quaySack")
  const lot = r(0, 90)
  // Rows close together at the cords, wide apart between them.
  const ROWS = [0, 0.07, 0.15, 0.22, 0.29, 0.39, 0.5, 0.61, 0.71, 0.78, 0.85, 0.93, 1]
  s.sheet(20, 12, (u, k) => { const v = ROWS[Math.round(k * 12)]; const [a, b] = box(1 - 0.12 * Math.abs(2 * v - 1) ** 6 - 0.075 * Math.max(0, ...[0.22, 0.5, 0.78].map((m) => 1 - Math.abs(v - m) / 0.09)) ** 1.5 - 0.05 * lumps(u * 9 + lot, v * 5))[Math.round(u * 20)]; return add(add(add(o, X1, a), UP, Math.max(0.005, b)), Z1, (v - 0.5) * d) }, (u, k) => [u * 2 * (w + h), ROWS[Math.round(k * 12)] * d], (u, k) => { const v = ROWS[Math.round(k * 12)]; return dye(tone, (0.72 + 0.42 * lumps(u * 7 + lot, v * 4)) * (0.7 + 0.3 * Math.min(1, ...[0.22, 0.5, 0.78].map((m) => Math.abs(v - m) / 0.05)))) })
  // The cloth is gathered over each end and creases toward the middle of it.
  for (const e of [0, 1]) s.sheet(20, 7, (u, k) => {
    const w1 = e ? u : 1 - u
    const [a, b] = box(0.872 * Math.cos((k * Math.PI) / 2) ** 0.75)[Math.round(w1 * 20)]
    const fold = 0.022 * Math.sin(w1 * TAU * 7 + lot) * Math.sin(k * Math.PI) + 0.03 * (lumps(w1 * 6 + lot, k * 3) - 0.5) * Math.sin(k * Math.PI)
    return add(add(add(o, X1, a), UP, Math.max(0.006, b)), Z1, (e - 0.5) * (d + 0.24 * d * Math.sin((k * Math.PI) / 2) * 0.55) + (e ? fold : -fold))
  }, (u, k) => { const a = u * TAU; return [0.5 * w + (1 - k) * Math.cos(a) * w * 0.5, 0.5 * h + (1 - k) * Math.sin(a) * h * 0.5] }, (u, k) => { const w1 = e ? u : 1 - u; return dye(tone, (0.62 + 0.36 * k ** 0.6 + 0.2 * Math.sin(w1 * TAU * 7 + lot) * Math.sin(k * Math.PI)) * (0.85 + 0.3 * lumps(w1 * 5 + lot, k * 4))) })
  for (const v of [0.22, 0.5, 0.78]) tube(y.of("quayRope"), box(1.0).filter((_, i) => i % 2 === 0).map(([a, b]) => add(add(add(o, X1, a), UP, Math.max(0.01, b)), Z1, (v - 0.5) * d)), 0.014, grey(0.95), { sides: 4, caps: false })
  if (seal) {
    const at = add(add(o, UP, h * 0.55), Z1, d / 2 + 0.005)
    turned(y.of("quayWax"), at, [[0.09, 0], [0.1, 0.012], [0.075, 0.024], [0.07, 0.016], [0.001, 0.016]], (f, a) => grey(0.9 + 0.12 * Math.sin(a * 31)), { axis: Z1, sides: 20, lobes: 7, depth: 0.05 })
    const p = (u: number, v: number) => add(add(add(at, X1, u), UP, v), Z1, 0.024)
    y.of("quayThorn").tri(p(-0.02, -0.045), p(0.03, -0.035), p(-0.012, 0.055), [0, 0], [1, 0], [0, 1], WHITE)
    y.of("quayThorn").tri(p(-0.045, -0.015), p(0.0, -0.02), p(0.05, 0.02), [0, 0], [1, 0], [0, 1], WHITE)
  }
}
const FRUIT = [["#b3541f", "#c77a25", "#8f3a1c"], ["#7f8c3a", "#a7a14a", "#5c6b2a"], ["#8b8f94", "#a8adb0", "#6f747a"], ["#d8a53c", "#c98a26"]]
// What stands in one arch of a warehouse, or against its pier.
function cargo(y: Yard, o: P3, wide: number, r: Rand, kind: number) {
  const k = kind % 5
  if (k === 0) { barrel(y, add(o, X, -wide * 0.28), 0.32, 0.92, r); barrel(y, add(o, [wide * 0.02, 0, -0.1]), 0.32, 0.92, r); barrel(y, add(o, [-wide * 0.13, 0.92, -0.05]), 0.3, 0.86, r); sack(y, add(o, [wide * 0.3, 0, 0.1]), 0.24, r) }
  if (k === 1) { crate(y, add(o, X, -wide * 0.2), [0.8, 0.62, 0.62], 0.05, r); crate(y, add(o, [-wide * 0.18, 0.64, 0]), [0.6, 0.5, 0.5], -0.12, r); crate(y, add(o, [wide * 0.24, 0, 0.05]), [0.62, 0.5, 0.55], 0.18, r); basket(y, add(o, [wide * 0.24, 0.52, 0.05]), 0.24, r, FRUIT[0]) }
  if (k === 2) { for (let i = 0; i < 5; i++) sack(y, add(o, [(i % 3) * 0.44 - 0.5, i > 2 ? 0.36 : 0, r(-0.12, 0.12)]), 0.27, r, r.pick(["#b89b6a", "#a98a5a", "#c2ab7e"])); amphora(y, add(o, [wide * 0.34, 0, 0.1]), 1, r) }
  if (k === 3) { bale(y, add(o, X, -wide * 0.2), [0.85, 0.6, 0.6], 0.06, r, "#8f6b52"); bale(y, add(o, [-wide * 0.2, 0.6, 0]), [0.8, 0.5, 0.56], -0.05, r, "#6f7a4a"); bale(y, add(o, [wide * 0.26, 0, 0]), [0.7, 0.55, 0.6], 0.1, r, "#a15a38") }
  if (k === 4) { for (const [x, zed] of [[-0.55, 0], [-0.15, 0.12], [0.22, -0.05]]) amphora(y, add(o, [x, 0, zed]), r(0.95, 1.15), r); basket(y, add(o, [0.62, 0, 0.15]), 0.27, r, FRUIT[2]); basket(y, add(o, [0.18, 0, 0.42]), 0.24, r, FRUIT[1]) }
}

// ── The quay itself ──────────────────────────────────────────────────────────
const line = (pts: P2[], zed: number) => {
  for (let i = 0; i + 1 < pts.length; i++) { const [[a, b], [c, d]] = [pts[i], pts[i + 1]]; if ((zed - b) * (zed - d) <= 0 && b !== d) return lerp(a, c, (zed - b) / (d - b)) }
  return Math.abs(zed - pts[0][1]) < Math.abs(zed - pts[pts.length - 1][1]) ? pts[0][0] : pts[pts.length - 1][0]
}
// Flags in courses that run with the river, each tipped and worn its own way, dark earth in the joints. `edge` is the
// quay's lip as x, z. `back` is how far inland they are laid, at each z.
export const quayFlags = defineBuilder(z.object({ edge: z.array(vec2).min(2).max(64), back: z.array(vec2).min(2).max(16), from: num(-300, 300), to: num(-300, 300), eyes: z.array(vec2).max(8).default([]), wheels: z.array(num(0, 30)).max(6).default([]) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("quayFlag")
  const [a, b] = [Math.max(p.from, p.to), Math.min(p.from, p.to)]
  const [edge, back] = [p.edge as P2[], p.back as P2[]]
  const wide = Math.max(...Array.from({ length: 40 }, (_, i) => { const q = lerp(a, b, i / 39); return line(back, q) - line(edge, q) }))
  // Courses go back from the river, so no joint runs far along it.
  for (let q = a; q > b; ) {
    const L = r(0.34, 0.66)
    const mid = q - L / 2
    let v = 0.72 - r(0, 0.5)
    while (v < wide) {
      const w = r(0.42, 1.12)
      const from = Math.max(0.72, v)
      const [wide1, cx] = [v + w - from, line(edge, mid) + (from + v + w) / 2]
      const near = Math.min(40, ...p.eyes.map(([ex, ez]) => Math.hypot(ex - cx, ez - mid)))
      if (cx < line(back, mid) && wide1 > 0.12) {
        const g = 0.004 + r(0, 0.006)
        const lift = r(-0.004, 0.006)
        const [tx, tz] = [r(-0.005, 0.005), r(-0.005, 0.005)]
        const stain = lumps(cx * 0.35 + 9, mid * 0.35)
        const rut = p.wheels.reduce((m, c) => Math.max(m, 1 - step(0.1, 0.75, Math.abs(v + w / 2 - c + 0.5 * lump(mid * 0.12, c)))), 0)
        const damp = 1 - step(0.4, 3.2, v) * 0.75
        const k = lerp(0.66, 1.12, stain) * r(0.7, 1.18) * (1 - 0.22 * rut) * (1 - 0.2 * damp)
        const tone = lerp3(mul(r.pick(STONES), k), [0.66 * k, 0.62 * k, 0.55 * k], r(0.15, 0.6))
        const at = (u: number, m: number, h: number): P3 => { const zed = q - g - m * (L - 2 * g); return [line(edge, zed) + from + g + u * (wide1 - 2 * g), h + lift + (u - 0.5) * tx + (m - 0.5) * tz, zed] }
        const [ou, ov, flip] = [r(0, 4), r(0, 4), r() < 0.5]
        const t = (u: number, m: number): P2 => (flip ? [ou + m * L, ov + u * wide1] : [ou + u * wide1, ov + m * L])
        const c = near < 30 ? 0.018 : 0
        const [e, f] = [c / wide1, c / L]
        // Corners knocked off here and there, and no two sides quite straight.
        const nick = () => (r() < 0.16 ? r(1.5, 4) : r(0.7, 1.3))
        const top = ([[e, f], [1 - e, f], [1 - e, 1 - f], [e, 1 - f]] as P2[]).map(([m, n]): P2 => { const [i, j] = [nick(), nick()]; return [m < 0.5 ? m * i : 1 - (1 - m) * i, n < 0.5 ? n * j : 1 - (1 - n) * j] })
        const rim = [[0, 0], [1, 0], [1, 1], [0, 1]] as P2[]
        const flat = [0, 1, 2, 3].map((i) => at(...top[i], r(-0.002, 0.002)))
        // Its middle is worn hollow by feet, so it takes the light in two or three planes.
        if (near < 16) {
          const heart = at(r(0.35, 0.65), r(0.35, 0.65), -0.004)
          for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; s.tri(flat[i], flat[n], heart, t(...top[i]), t(...top[n]), t(0.5, 0.5), mul(tone, 1 + 0.03 * i)) }
        } else s.quad(flat[0], flat[1], flat[2], flat[3], t(...top[0]), t(...top[1]), t(...top[2]), t(...top[3]), tone)
        if (c) for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; s.quad(at(...rim[i], -0.024), at(...rim[n], -0.024), flat[n], flat[i], t(...rim[i]), t(...rim[n]), t(...top[n]), t(...top[i]), mul(tone, 0.72)) }
      }
      v += w
    }
    q -= L
  }
  // Grit trodden into the joints, green where nobody walks.
  const dirt = y.of("quayDirt")
  for (let i = 0; i < 60; i++) {
    const [z0, z1] = [lerp(a, b, i / 60), lerp(a, b, (i + 1) / 60)]
    const [e0, e1, k0, k1] = [line(edge, z0) + 0.1, line(edge, z1) + 0.1, line(back, z0), line(back, z1)]
    const tone = (x: number, z: number, f: number): P3 => { const moss = Math.min(1, Math.max(0, lumps(x * 0.5, z * 0.5) * 1.5 - 0.55 + 0.9 * step(0.62, 1, Math.abs(2 * f - 1)))); return lerp3(mul([1, 0.95, 0.86], lerp(0.7, 1.15, lumps(x * 0.9 + 4, z * 0.9))), [0.55, 0.62, 0.3], moss * 0.8) }
    for (let k = 0; k < 12; k++) { const [f, g] = [k / 12, (k + 1) / 12]; const at = (x0: number, x1: number, z: number, m: number): [P3, P2, P3] => { const x = lerp(x0, x1, m); return [[x, -0.0125, z], [x, z], tone(x, z, m)] }; const c = [at(e0, k0, z0, f), at(e0, k0, z0, g), at(e1, k1, z1, g), at(e1, k1, z1, f)]; dirt.quad(c[0][0], c[1][0], c[2][0], c[3][0], c[0][1], c[1][1], c[2][1], c[3][1], c[0][2], c[1][2], c[2][2], c[3][2]) }
  }
  y.pour()
})
// The river wall: great coping stones along its lip, courses going down green into the water, rings and ladders. `face` is
// which way the river lies, -1 for toward -x.
export const quayWall = defineBuilder(z.object({ edge: z.array(vec2).min(2).max(64), from: num(-400, 400), to: num(-400, 400), face: z.union([z.literal(-1), z.literal(1)]).default(-1), water: num(-9, 0).default(-1.58), fine: z.number().int().min(0).max(2).default(1), arches: num(0, 40).default(0) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("quayStone")
  const [a, b] = [Math.max(p.from, p.to), Math.min(p.from, p.to)]
  const edge = p.edge as P2[]
  const span = p.fine ? 6 : 14
  for (let q = a; q > b; q -= span) {
    const z1 = Math.max(b, q - span)
    const [A, B]: P3[] = [[line(edge, q), 0, q], [line(edge, z1), 0, z1]]
    const L = Math.hypot(...sub(B, A))
    // Seen from the water: the river on -x looks at a wall that runs toward +z on its right.
    const f: Face = p.face < 0 ? { o: B, right: mul(sub(A, B), 1 / L), out: unit(cross(mul(sub(A, B), 1 / L), UP)) } : { o: A, right: mul(sub(B, A), 1 / L), out: unit(cross(mul(sub(B, A), 1 / L), UP)) }
    let u = 0
    while (u < L - 0.02) {
      let end = u + r(1.1, 1.9)
      if (L - end < 0.7) end = L
      const c = mul(r.pick(STONES), r(0.72, 0.98) * lerp(0.8, 1.1, lump(u + q, 3)))
      const [w, lip, tall] = [0.74, 0.08, 0.34]
      const sec: P2[] = [[-w, 0.012], [lip - 0.07, 0.03], [lip, -0.035], [lip, -tall], [0, -tall]]
      let g = r(0, 5)
      for (let i = 0; i + 1 < sec.length; i++) { const [[q0, v0], [q1, v1]] = [sec[i], sec[i + 1]]; const d = Math.hypot(q1 - q0, v1 - v0); s.quad(on(f, u + 0.008, v1, q1), on(f, end - 0.008, v1, q1), on(f, end - 0.008, v0, q0), on(f, u + 0.008, v0, q0), [u, g + d], [end, g + d], [end, g], [u, g], mul(c, [1, 1.12, 0.95, 0.4][i])); g += d }
      u = end
    }
    const arch: Arch[] = []
    if (p.arches && p.fine) arch.push({ u: L / 2, w: 2.6, foot: p.water - 0.6, spring: p.water + 0.05 })
    if (p.fine) ashlar(s, f, 0, L, p.water - 0.5, -0.33, r, arch.map(gapOf), { weed: p.water + 0.12, high: [0.3, 0.42] })
    else s.quad(on(f, 0, p.water - 0.5), on(f, L, p.water - 0.5), on(f, L, -0.33), on(f, 0, -0.33), [0, 0], [L, 0], [L, 1.7], [0, 1.7], [0.2, 0.26, 0.15], [0.2, 0.26, 0.15], mul(STONES[1], 0.8), mul(STONES[1], 0.8))
    for (const e of arch) { archway(s, f, e, r, { deep: 1.2, ring: 0.3, stones: 9, tone: 0.75 }); y.of("fairVoid").quad(on(f, e.u - 1.3, e.foot, -1.2), on(f, e.u + 1.3, e.foot, -1.2), on(f, e.u + 1.3, 0, -1.2), on(f, e.u - 1.3, 0, -1.2), [0, 0], [1, 0], [1, 1], [0, 1], WHITE) }
    if (p.fine > 1) {
      const o = on(f, L * 0.5, -0.62, 0.05)
      tube(y.of("quayIron"), Array.from({ length: 15 }, (_, i): P3 => add(add(o, f.right, Math.sin((i / 14) * TAU) * 0.13), UP, -0.13 + Math.cos((i / 14) * TAU) * 0.13)), 0.016, grey(1), { sides: 6, caps: false })
    }
  }
  y.pour()
})

// ── Warehouses ───────────────────────────────────────────────────────────────
// Cloth from a wall out to a rail on two struts, sagging between its ribs, with a scalloped hem.
function awning(y: Yard, f: Face, u0: number, u1: number, v: number, deep: number, drop: number, tone: P3, r: Rand, fine: number, web: Yard) {
  const w = u1 - u0
  const ribs = Math.max(2, Math.round(w / 1.3))
  const seed = r(0, 9)
  const [nu, nv] = fine > 1 ? [ribs * 8, 9] : [ribs * 4, 4]
  const at = (u: number, t: number): P3 => { const sag = Math.abs(Math.sin(u * ribs * Math.PI)); return on(f, lerp(u0, u1, u), v - drop * t - (0.24 + 0.1 * Math.sin(u * 5 + seed)) * sag * Math.sin(Math.min(1, t * 1.05) * Math.PI * 0.62) - 0.1 * Math.sin(t * Math.PI) - 0.022 * Math.sin(u * 41 + t * 9 + seed) * t, 0.03 + deep * t) }
  const cloth = y.of("fairCanvas")
  // Two bands of colour, the way the city's stalls are dyed.
  const band = (u: number): P3 => (Math.floor(u * ribs * 2 + 0.001) % 2 ? mul(tone, 0.86) : tone)
  cloth.sheet(nu, nv, (u, t) => at(u, 1 - t), (u, t) => [u * w + seed, t * Math.hypot(deep, drop)], (u) => band(Math.min(0.999, u)))
  const scallops = Math.round(w / 0.34)
  cloth.sheet(scallops * (fine > 1 ? 4 : 2), 3, (u, t) => { const e = at(u, 1); const hem = 0.2 + 0.09 * Math.abs(Math.sin(u * scallops * Math.PI)); return add(add(e, UP, -(1 - t) * hem), f.out, 0.035 + 0.03 * Math.sin(u * 23 + seed) * (1 - t)) }, (u, t) => [u * w + seed, t * 0.3], (u) => mul(band(Math.min(0.999, u)), 0.9))
  const wood = y.of("quaySpar")
  pole(wood, on(f, u0 - 0.1, v - drop - 0.03, deep), on(f, u1 + 0.1, v - drop - 0.03, deep), 0.035, 0.035, grey(0.9), r, { sides: 6, crook: 0.012, knots: false })
  for (const u of [u0 + 0.12, u1 - 0.12]) { pole(wood, on(f, u, v - drop - 1.05, 0.04), on(f, u, v - drop - 0.05, deep - 0.02), 0.032, 0.028, grey(0.9), r, { sides: 6, crook: 0.01, knots: false }); cord(web.of("quayRope"), on(f, u, v + 0.35, 0.03), on(f, u, v - drop, deep), 0.012) }
}
// Turned stone balusters under a rail, between `u0` and `u1`, `q` out from the wall.
function balustrade(s: Soup, f: Face, u0: number, u1: number, v: number, tall: number, q: number, fine: number, tone: P3) {
  const L = u1 - u0
  for (const [a, b, t] of [[0, 0.12, 0.9], [tall - 0.14, tall, 1.06]]) {
    const w = 0.12
    s.quad(on(f, u0, v + a, q + w), on(f, u1, v + a, q + w), on(f, u1, v + b, q + w), on(f, u0, v + b, q + w), [u0, 0], [u1, 0], [u1, b - a], [u0, b - a], mul(tone, t * 0.95))
    s.quad(on(f, u0, v + b, q + w), on(f, u1, v + b, q + w), on(f, u1, v + b, q - w), on(f, u0, v + b, q - w), [u0, 0], [u1, 0], [u1, 0.24], [u0, 0.24], mul(tone, t * 1.1))
    s.quad(on(f, u1, v + a, q - w), on(f, u0, v + a, q - w), on(f, u0, v + b, q - w), on(f, u1, v + b, q - w), [u1, 0], [u0, 0], [u0, b - a], [u1, b - a], mul(tone, t * 0.7))
    s.quad(on(f, u0, v + a, q - w), on(f, u1, v + a, q - w), on(f, u1, v + a, q + w), on(f, u0, v + a, q + w), [u0, 0], [u1, 0], [u1, 0.24], [u0, 0.24], mul(tone, 0.4))
  }
  const n = Math.max(2, Math.round(L / [0.55, 0.36, 0.27][fine]))
  const k = tall - 0.26
  for (let i = 0; i < n; i++) turned(s, on(f, u0 + ((i + 0.5) * L) / n, v + 0.12, q), fine > 1 ? [[0.07, 0], [0.07, k * 0.08], [0.04, k * 0.14], [0.088, k * 0.36], [0.07, k * 0.52], [0.034, k * 0.8], [0.065, k * 0.9], [0.065, k]] : [[0.06, 0], [0.09, k * 0.36], [0.035, k * 0.8], [0.065, k]], mul(tone, 0.95), { sides: fine > 1 ? 8 : 5 })
}
const SHUTTERS = ["#4d6a5e", "#6b4a34", "#7b4030", "#455a68", "#6e6a45"]
// A window with a round or flat head in a stone surround, its shutters folded back.
function casement(y: Yard, f: Face, u: number, v: number, w: number, tall: number, r: Rand, fine: number, round: boolean, shutter: P3 | null, lit = false, ring = 0.17) {
  const s = y.of("quayStone")
  const deep = 0.2
  const g = y.of(lit ? "quayLit" : "fairGlass")
  const seed: P3 = lit ? WHITE : [r(0, 1), r(0, 1), r(0, 1)]
  const spring = round ? tall - w / 2 : tall
  g.quad(on(f, u - w / 2, v, -deep), on(f, u + w / 2, v, -deep), on(f, u + w / 2, v + spring, -deep), on(f, u - w / 2, v + spring, -deep), [0, 0], [w, 0], [w, spring], [0, spring], seed)
  if (round) {
    if (fine) archway(s, f, { u, w, foot: v, spring: v + spring }, r, { deep, ring, stones: 7, proud: 0.045, tone: 1.05 })
    const n = 6
    const p = (k: number) => [Math.cos((k / n) * Math.PI) * (w / 2), Math.sin((k / n) * Math.PI) * (w / 2)]
    for (let k = 0; k < n; k++) { const [a, b] = [p(k), p(k + 1)]; g.tri(on(f, u, v + spring, -deep), on(f, u + a[0], v + spring + a[1], -deep), on(f, u + b[0], v + spring + b[1], -deep), [w / 2, spring], [w / 2 + a[0], spring + a[1]], [w / 2 + b[0], spring + b[1]], seed) }
  } else if (fine) {
    for (const e of [-1, 1]) {
      const x = u + e * (w / 2)
      block(s, f, Math.min(x, x + e * 0.16), v, Math.max(x, x + e * 0.16), v + tall, 0.04, mul(STONES[2], r(0.85, 1)), r)
      const q = [on(f, x, v, 0.04), on(f, x, v, -deep), on(f, x, v + tall, -deep), on(f, x, v + tall, 0.04)] as const
      const c = mul(STONES[1], 0.75)
      if (e < 0) s.quad(...q, [0, 0], [deep, 0], [deep, tall], [0, tall], c, mul(c, 0.4), mul(c, 0.4), c)
      else s.quad(q[1], q[0], q[3], q[2], [deep, 0], [0, 0], [0, tall], [deep, tall], mul(c, 0.4), c, c, mul(c, 0.4))
    }
    block(s, f, u - w / 2 - 0.24, v + tall, u + w / 2 + 0.24, v + tall + 0.24, 0.06, mul(STONES[2], r(0.9, 1.05)), r)
    s.quad(on(f, u - w / 2, v + tall, -deep), on(f, u + w / 2, v + tall, -deep), on(f, u + w / 2, v + tall, 0.05), on(f, u - w / 2, v + tall, 0.05), [0, 0], [w, 0], [w, deep], [0, deep], mul(STONES[1], 0.2), mul(STONES[1], 0.2), mul(STONES[1], 0.4), mul(STONES[1], 0.4))
  }
  if (fine) {
    moulding(s, f, u - w / 2 - 0.2, u + w / 2 + 0.2, v - 0.13, 0.13, 0.12, mul(STONES[2], 1))
    const oak = y.of("quayOak")
    timber(oak, on(f, u, v, -deep + 0.03), on(f, u, v + spring, -deep + 0.03), 0.05, 0.05, f.out, grey(0.7), r, { ends: false })
    for (const k of [0.33, 0.66, 1]) timber(oak, on(f, u - w / 2, v + spring * k, -deep + 0.03), on(f, u + w / 2, v + spring * k, -deep + 0.03), 0.045, 0.05, f.out, grey(0.7), r, { ends: false })
  }
  if (!shutter) return
  const board = y.of("quayBoard")
  const wide = w / 2 + 0.03
  for (const e of [-1, 1]) {
    const open = r(0.03, 0.22)
    const hinge = on(f, u + e * (w / 2 + (fine ? 0.17 : 0.02)), v, 0.07)
    const dir = unit(add(mul(f.right, e * Math.cos(open)), f.out, Math.sin(open)))
    const flat = unit(add(mul(f.right, -e * Math.sin(open)), f.out, Math.cos(open)))
    const n = fine > 1 ? 3 : 1
    for (let i = 0; i < n; i++) { const c = add(hinge, dir, (wide * (i + 0.5)) / n); timber(board, c, add(c, UP, spring), wide / n - 0.006, 0.035, flat, mul(shutter, r(0.82, 1.12)), r, { ends: fine > 0 }) }
    if (fine > 1) for (const k of [0.18, 0.82]) timber(board, add(add(hinge, UP, spring * k), flat, 0.026), add(add(add(hinge, UP, spring * k), flat, 0.026), dir, wide), 0.08, 0.025, flat, mul(shutter, 0.8), r)
  }
}

export const quayHouse = defineBuilder(
  z
    .object({
      as: held,
      w: size(40),
      d: size(40),
      h: size(60),
      fine: z.number().int().min(0).max(2).default(1),
      // The storeys over the arcade: cut stone, or limewash over rubble with stone at the corners.
      stone: z.boolean().default(false),
      roof: z.enum(["gable", "hip", "terrace"]).default("gable"),
      // The top floor open to the air behind arches and a balustrade.
      loggia: z.boolean().default(false),
      awn: z.string().max(12).optional(),
      shutters: z.string().max(12).optional(),
      hoist: z.boolean().default(false),
      balcony: z.boolean().default(false),
      goods: z.boolean().default(true),
      tone: num(0.3, 2).default(1),
      lit: num(0, 1).default(0),
    })
    .strict(),
  (ctx, p) => {
    if (p.as) hold(ctx, p.as)
    const y = new Yard(ctx)
    const web = new Yard(seen(ctx))
    const r = ctx.rand
    const { w, d, h, fine } = p
    const front: Face = { o: [0, 0, d / 2], right: X, out: [0, 0, 1] }
    const others: [Face, number][] = [[{ o: [w / 2, 0, 0], right: [0, 0, -1], out: X }, d], [{ o: [-w / 2, 0, 0], right: [0, 0, 1], out: [-1, 0, 0] }, d], [{ o: [0, 0, -d / 2], right: [-1, 0, 0], out: [0, 0, -1] }, w]]
    const s = y.of("quayStone")
    const G = Math.min(h * 0.46, 4.35)
    const seed = r(0, 1)
    const shutter = dye(p.shutters ?? r.pick(SHUTTERS), 1.15)
    const bays = Math.max(2, Math.round(w / 2.75))
    const bay = w / bays
    const arches: Arch[] = Array.from({ length: bays }, (_, i) => ({ u: -w / 2 + bay * (i + 0.5), w: Math.min(bay * 0.68, 2.1), foot: 0, spring: G - 0.75 - Math.min(bay * 0.68, 2.1) / 2 }))
    const deep = 1.15
    // The arcade.
    if (fine > 1) ashlar(s, front, -w / 2, w / 2, 0, G - 0.12, r, arches.map(gapOf), { shade: p.tone })
    else {
      const flat = y.of("quayAshlar")
      const q = (a: number, b: number, c: number, e: number) => flat.quad(on(front, a, b), on(front, c, b), on(front, c, e), on(front, a, e), [a, b], [c, b], [c, e], [a, e], grey(p.tone * (b < 0.1 ? 0.78 : 1)), grey(p.tone * (b < 0.1 ? 0.78 : 1)), grey(p.tone), grey(p.tone))
      let from = -w / 2
      for (const a of arches) {
        q(from, 0, a.u - a.w / 2, G)
        for (let k = 0; k < 6; k++) { const [x0, x1] = [k, k + 1].map((j) => a.u - Math.cos((j / 6) * Math.PI) * (a.w / 2)); const [v0, v1] = [k, k + 1].map((j) => a.spring + Math.sin((j / 6) * Math.PI) * (a.w / 2)); flat.quad(on(front, x0, v0), on(front, x1, v1), on(front, x1, G), on(front, x0, G), [x0, v0], [x1, v1], [x1, G], [x0, G], grey(p.tone)) }
        from = a.u + a.w / 2
      }
      q(from, 0, w / 2, G)
    }
    arches.forEach((a, i) => {
      if (fine) archway(s, front, a, r, { deep, stones: fine > 1 ? 11 : 7, tone: p.tone })
      const back = on(front, a.u, 0, -deep)
      const [half, top] = [a.w / 2, archTop(a)]
      // Behind each arch: a door shut, boards half across, or the dark of the store.
      const kind = Math.floor(r(0, 5))
      const wall = y.of("quayAshlar")
      wall.quad(add(back, X, -half - 0.1), add(back, X, half + 0.1), add(add(back, X, half + 0.1), UP, top), add(add(back, X, -half - 0.1), UP, top), [-half, 0], [half, 0], [half, top], [-half, top], grey(0.3), grey(0.3), grey(0.16), grey(0.16))
      s.quad(on(front, a.u - half, 0.01, 0), on(front, a.u + half, 0.01, 0), on(front, a.u + half, 0.01, -deep), on(front, a.u - half, 0.01, -deep), [0, 0], [a.w, 0], [a.w, deep], [0, deep], mul(STONES[3], 0.6), mul(STONES[3], 0.6), mul(STONES[3], 0.25), mul(STONES[3], 0.25))
      if (!fine) { y.of("fairVoid").quad(on(front, a.u - half, 0, -0.5), on(front, a.u + half, 0, -0.5), on(front, a.u + half, top, -0.5), on(front, a.u - half, top, -0.5), [0, 0], [1, 0], [1, 1], [0, 1], WHITE); return }
      const boards = (x0: number, x1: number, v1: number, hue: P3) => { const n = Math.max(2, Math.round((x1 - x0) / 0.24)); for (let k = 0; k < n; k++) { const x = lerp(x0, x1, (k + 0.5) / n); timber(y.of("quayBoard"), add(back, [x, 0.04, 0.05]), add(back, [x, v1, 0.05]), (x1 - x0) / n - 0.008, 0.06, front.out, mul(hue, r(0.7, 1.1)), r) } }
      if (kind < 2) { boards(-half, half, a.spring + half * 0.5, shutter); for (const v of [0.5, 1.8]) for (const e of [-1, 1]) timber(y.of("quayIron"), add(back, [e * half, v, 0.1]), add(back, [e * half * 0.15, v, 0.1]), 0.07, 0.02, front.out, grey(1), r) }
      else if (kind === 2) boards(-half, -half * 0.05, a.spring + half * 0.6, shutter)
      else y.of("fairVoid").quad(add(back, [-half * 0.8, 0, 0.02]), add(back, [half * 0.8, 0, 0.02]), add(back, [half * 0.8, a.spring + 0.2, 0.02]), add(back, [-half * 0.8, a.spring + 0.2, 0.02]), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
      if (p.goods && kind !== 0) cargo(y, on(front, a.u, 0.01, -0.62), a.w, r.fork(`cargo${i}`), Math.floor(r(0, 5)))
    })
    // The other sides: stone to the same line, and what is over it.
    for (const [f, L] of others) {
      if (fine > 1 && f.out[2] === 0) { ashlar(s, f, -L / 2, L / 2, 0, G, r, [], { shade: p.tone * 0.95 }); continue }
      y.of("quayAshlar").quad(on(f, -L / 2, 0), on(f, L / 2, 0), on(f, L / 2, G), on(f, -L / 2, G), [0, 0], [L, 0], [L, G], [0, G], grey(0.72 * p.tone), grey(0.72 * p.tone), grey(p.tone), grey(p.tone))
    }
    const plain = (f: Face, a: number, b: number, c: number, e: number, stoneTone = 1) => {
      if (c - a < 0.02 || e - b < 0.02) return
      if (p.stone) y.of("quayAshlar").quad(on(f, a, b), on(f, c, b), on(f, c, e), on(f, a, e), [a, b], [c, b], [c, e], [a, e], grey(p.tone * stoneTone))
      else { const t = (u: number, v: number): P3 => [seed, (u + 20) / 40, (v - G) / (h - G)]; y.of("fairPlaster").quad(on(f, a, b), on(f, c, b), on(f, c, e), on(f, a, e), [a, b], [c, b], [c, e], [a, e], t(a, b), t(c, b), t(c, e), t(a, e)) }
    }
    const top = p.roof === "terrace" ? h + 1.05 : h
    const floors = Math.max(1, Math.round((h - G) / 3.15))
    const storey = (h - G) / floors
    moulding(s, front, -w / 2, w / 2, G - 0.14, 0.3, 0.2, mul(STONES[2], p.tone))
    const windows = Math.max(2, Math.round(w / 2.45))
    const cut = p.stone && fine > 1
    interface Hole { u: number; a: number; b: number; base: number; round: boolean; kind: "light" | "load" | "open" }
    // One storey of one side: its wall, and an opening cut for everything that stands in it.
    const wallOf = (f: Face, L: number, v0: number, v1: number, holes: Hole[], shade: number) => {
      if (cut) {
        const gaps = holes.map((q) => (q.round ? gapOf({ u: q.u, w: q.a, foot: q.base, spring: q.base + q.b - q.a / 2 }) : (v: number): P2 | null => (v < q.base - 0.01 || v >= q.base + q.b - 0.03 ? null : [q.u - q.a / 2, q.u + q.a / 2])))
        const at = holes[0]
        ashlar(s, f, -L / 2, L / 2, v0, v1, r, gaps, { shade: p.tone * shade, stops: at ? [at.base, at.round ? at.base + at.b - at.a / 2 : at.base + at.b] : [] })
        return
      }
      let from = -L / 2
      for (const q of holes) {
        const [x0, x1, head] = [q.u - q.a / 2, q.u + q.a / 2, q.base + q.b]
        plain(f, from, v0, x0, v1, shade)
        plain(f, x0, v0, x1, q.base, shade)
        if (q.round) {
          const R = q.a / 2
          for (let j = 0; j < 6; j++) { const [c0, c1] = [j, j + 1].map((m) => q.u - Math.cos((m / 6) * Math.PI) * R); const [h0, h1] = [j, j + 1].map((m) => head - R + Math.sin((m / 6) * Math.PI) * R); const S = y.of(p.stone ? "quayAshlar" : "fairPlaster"); const t = (m: number, v: number): P3 => (p.stone ? grey(p.tone * shade) : [seed, (m + 20) / 40, (v - G) / (h - G)]); S.quad(on(f, c0, h0), on(f, c1, h1), on(f, c1, v1), on(f, c0, v1), [c0, h0], [c1, h1], [c1, v1], [c0, v1], t(c0, h0), t(c1, h1), t(c1, v1), t(c0, v1)) }
        } else plain(f, x0, head, x1, v1, shade)
        from = x1
      }
      plain(f, from, v0, L / 2, v1, shade)
    }
    // An open arch of the top floor's gallery: columns, a balustrade, and the dark of the room behind.
    const gallery = (f: Face, q: Hole) => {
      const half = q.a / 2
      const deep = 0.7
      if (fine) archway(s, f, { u: q.u, w: q.a, foot: q.base, spring: q.base + q.b - half }, r, { deep, ring: 0.26, stones: 9, proud: 0.05, tone: p.tone * 1.05, back: 0.05 })
      y.of("quayAshlar").quad(on(f, q.u - half - 0.1, q.base, -deep), on(f, q.u + half + 0.1, q.base, -deep), on(f, q.u + half + 0.1, q.base + q.b, -deep), on(f, q.u - half - 0.1, q.base + q.b, -deep), [0, 0], [q.a, 0], [q.a, q.b], [0, q.b], grey(0.3), grey(0.3), grey(0.1), grey(0.1))
      s.quad(on(f, q.u - half, q.base, 0), on(f, q.u + half, q.base, 0), on(f, q.u + half, q.base, -deep), on(f, q.u - half, q.base, -deep), [0, 0], [q.a, 0], [q.a, deep], [0, deep], mul(STONES[2], 0.8), mul(STONES[2], 0.8), mul(STONES[2], 0.4), mul(STONES[2], 0.4))
      balustrade(s, f, q.u - half, q.u + half, q.base, 0.82, -0.12, fine, mul(STONES[2], p.tone))
      if (fine && r() < 0.35) { const hue = dye(r.pick(["#9c3f27", "#b98336", "#3f5d57", "#7c3a45"]), 1.1); y.of("fairRug").sheet(6, 8, (a, b) => on(f, q.u + (a - 0.5) * half * 1.1, q.base + 0.93 - (1 - b) * 0.75, 0.03 + 0.03 * Math.sin(a * 9)), (a, b) => [a * half * 1.1, b * 0.75], (_a, b) => (b < 0.12 || b > 0.9 ? mul(hue, 0.55) : hue)) }
    }
    for (let k = 0; k < floors; k++) {
      const v0 = G + 0.14 + k * storey
      const v1 = G + (k + 1) * storey + (k === floors - 1 ? (p.roof === "terrace" ? 0 : top - h) : 0.14)
      const open = p.loggia && k === floors - 1
      const round = open || (p.stone ? k !== 1 || cut : k === 0 && seed > 0.4)
      const [ww, tall] = [round ? 0.95 : 0.84, Math.min(storey - 1.3, round ? 1.75 : 1.5)]
      const sill = v0 + 0.72
      const row = (L: number, n: number, side: boolean): Hole[] => Array.from({ length: n }, (_, i): Hole => {
        const u = -L / 2 + (L * (i + 0.5)) / n
        if (open) return { u, a: L / n - 0.5, b: Math.min(storey - 0.62, 2.55), base: v0 + 0.1, round: true, kind: "open" }
        if (!side && p.hoist && i === Math.floor(n / 2)) return { u, a: 1.35, b: 2.15, base: v0 + 0.1, round: false, kind: "load" }
        return { u, a: ww, b: tall, base: sill, round, kind: "light" }
      })
      const fill = (f: Face, holes: Hole[], detail: number) => {
        for (const q of holes) {
          if (q.kind === "open") { gallery(f, q); continue }
          if (q.kind === "light") { casement(y, f, q.u, q.base, q.a, q.b, r, detail, q.round, r() < (cut ? 0.45 : 0.72) ? shutter : null, r() < p.lit, cut ? 0.3 : 0.17); continue }
          for (let j = 0; j < 6; j++) timber(y.of("quayBoard"), on(f, q.u - q.a / 2 + ((j + 0.5) * q.a) / 6, q.base, -0.1), on(f, q.u - q.a / 2 + ((j + 0.5) * q.a) / 6, q.base + q.b, -0.1), q.a / 6 - 0.006, 0.05, f.out, mul(shutter, r(0.7, 1.05)), r, { ends: false })
          for (const e of [-1, 1]) timber(y.of("quayOak"), on(f, q.u + e * (q.a / 2 + 0.06), q.base, 0), on(f, q.u + e * (q.a / 2 + 0.06), q.base + q.b, 0), 0.18, 0.3, f.out, grey(0.9), r, { back: true })
          timber(y.of("quayOak"), on(f, q.u - q.a / 2 - 0.2, q.base + q.b + 0.09, 0.02), on(f, q.u + q.a / 2 + 0.2, q.base + q.b + 0.09, 0.02), 0.2, 0.34, f.out, grey(0.95), r, { back: true })
        }
      }
      const main = row(w, open ? Math.max(2, Math.round(w / 1.95)) : windows, false)
      wallOf(front, w, v0, v1, main, 1)
      fill(front, main, fine)
      if (k + 1 < floors && fine) moulding(s, front, -w / 2, w / 2, v1 - 0.07, 0.15, 0.09, mul(STONES[2], p.tone))
      for (const [f, L] of others) {
        const seen = fine > 0 && f.out[2] === 0
        const holes = !seen ? [] : row(L, open ? Math.max(2, Math.round(L / 1.95)) : cut ? Math.round(L / 2.5) : 2, true).filter(() => open || cut || r() < 0.75)
        wallOf(f, L, v0 - 0.14, v1, holes, 0.95)
        fill(f, holes, cut ? 2 : 1)
        if (seen && k + 1 < floors) moulding(s, f, -L / 2, L / 2, v1 - 0.07, 0.15, 0.09, mul(STONES[2], p.tone))
      }
    }
    // Stone at the corners, long and short.
    if (!p.stone && fine) for (const e of [-1, 1]) for (let v = G + 0.16, i = 0; v < top - 0.2; v += 0.42, i++) {
      const long = i % 2 ? 0.34 : 0.58
      const c = mul(r.pick(STONES), p.tone * r(0.85, 1.05))
      const u = e * (w / 2)
      block(s, front, Math.min(u, u - e * long), v, Math.max(u, u - e * long), Math.min(v + 0.41, top), 0.035, c, r)
      const f = others[e > 0 ? 0 : 1][0]
      const m = e > 0 ? -d / 2 : d / 2
      const wide = i % 2 ? 0.58 : 0.34
      block(s, f, Math.min(m, m + e * wide), v, Math.max(m, m + e * wide), Math.min(v + 0.41, top), 0.035, c, r)
    }
    // A dark core, so no light finds its way through behind the glass.
    const core = y.of("fairVoid")
    const [cx, cz] = [w / 2 - 0.35, d / 2 - 0.35]
    core.quad([-cx, G, cz], [cx, G, cz], [cx, h, cz], [-cx, h, cz], [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    core.quad([-w / 2, G - 0.02, d / 2 - 0.02], [-w / 2, G - 0.02, -d / 2], [w / 2, G - 0.02, -d / 2], [w / 2, G - 0.02, d / 2 - 0.02], [0, 0], [1, 0], [1, 1], [0, 1], WHITE)

    // ── The roof ──
    if (p.roof === "terrace") {
      for (const [f, L] of [[front, w], ...others] as [Face, number][]) {
        moulding(s, f, -L / 2, L / 2, h - 0.1, 0.34, 0.26, mul(STONES[2], p.tone))
        balustrade(s, f, -L / 2, L / 2, h + 0.2, 0.84, -0.12, f.out[2] < 0 ? 0 : fine, mul(STONES[2], p.tone))
        s.quad(on(f, -L / 2, h, 0), on(f, L / 2, h, 0), on(f, L / 2, h + 0.24, 0), on(f, -L / 2, h + 0.24, 0), [0, 0], [L, 0], [L, 0.24], [0, 0.24], mul(STONES[1], p.tone))
      }
      for (const [x, z1] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) for (const f of [{ o: [x * (w / 2 - 0.2), h, z1 * (d / 2 - 0.2) + 0.21], right: X, out: [0, 0, 1] }, { o: [x * (w / 2 - 0.2) + 0.21, h, z1 * (d / 2 - 0.2)], right: [0, 0, -1], out: X }, { o: [x * (w / 2 - 0.2) - 0.21, h, z1 * (d / 2 - 0.2)], right: [0, 0, 1], out: [-1, 0, 0] }] as Face[]) block(s, f, -0.21, 0, 0.21, 1.16, 0, mul(STONES[0], p.tone), r)
      for (const [x, z1] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) turned(s, [x * (w / 2 - 0.2), h + 1.14, z1 * (d / 2 - 0.2)], [[0.29, 0], [0.31, 0.06], [0.2, 0.12], [0.1, 0.18], [0.22, 0.34], [0.24, 0.46], [0.16, 0.6], [0.04, 0.7], [0.001, 0.78]], mul(STONES[2], 1.05 * p.tone), { sides: 12 })
      y.of("quayFlag").quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], [0, 0], [w, 0], [w, d], [0, d], STONES[0])
      // Somebody keeps a shade up there.
      const shade = dye(p.awn ?? "#c98d4e")
      const [a, b, c]: P3[] = [[-w * 0.3, h + 2.9, d * 0.32], [w * 0.28, h + 2.7, d * 0.3], [0, h + 3.1, -d * 0.25]]
      for (const q of [a, b, [-w * 0.3, h + 3, -d * 0.25], [w * 0.28, h + 3, -d * 0.25]] as P3[]) pole(y.of("quaySpar"), [q[0], h, q[2]], q, 0.05, 0.035, grey(0.9), r, { sides: 5, knots: false, crook: 0.02 })
      y.of("fairCanvas").sheet(26, 18, (u, v) => { const slack = Math.sin(u * Math.PI) ** 0.7 * Math.sin(v * Math.PI) ** 0.7; return [lerp(a[0], b[0], u) + 0.25 * (u < 0.5 ? 1 : -1) * Math.sin(v * Math.PI) * (1 - Math.abs(2 * u - 1)) ** 0.2 * (Math.abs(2 * u - 1)), lerp(2.75, 3.05, 1 - v) + h - 0.95 * slack + 0.05 * Math.sin(u * 17 + v * 6), lerp(c[2], a[2], 1 - v) + 0.2 * Math.sin(u * Math.PI) * (v < 0.5 ? -1 : 1) * Math.abs(2 * v - 1) * -1] }, (u, v) => [u * w * 0.6, v * d * 0.6], (u, v) => mul(shade, (Math.floor(u * 8) % 2 ? 0.8 : 1) * (0.92 + 0.12 * Math.sin(u * 9 + v * 13))))
    } else {
      const over = 0.55
      const rise = (d / 2) * 0.72
      const half0 = d / 2 + over
      const reach = Math.hypot(half0, half0 * 0.72)
      const [q, fallen] = [half0 / reach, (half0 * 0.72) / reach]
      const peak = h + rise
      const verge = p.roof === "hip" ? over : 0.3
      const wide = w + verge * 2
      const cut = p.roof === "hip" ? half0 : 0
      const tiles = y.of("fairTiles")
      slope(tiles, [0, peak, 0], X, [0, -fallen, q], wide, reach, r.fork("front"), fine, 1.02 * p.tone, cut, 0.4)
      slope(tiles, [0, peak, 0], [-1, 0, 0], [0, -fallen, -q], wide, reach, r.fork("rear"), 0, 1.02 * p.tone, cut, 0.4)
      if (p.roof === "hip") {
        const half = w / 2 - d / 2
        for (const k of [1, -1]) {
          slope(tiles, [k * half, peak, 0], [0, 0, -k], [k * q, -fallen, 0], d + over * 2, reach, r.fork(`hip${k}`), Math.min(1, fine), 1.02 * p.tone, half0, 0.4)
          for (const e of [1, -1]) ridgeCaps(tiles, [k * half, peak + 0.06, 0], [k * (w / 2 + over), h - over * 0.72 + 0.06, e * half0], r, p.tone, 0.4)
        }
      } else for (const k of [1, -1]) {
        const f = others[k > 0 ? 0 : 1][0]
        plainTri(y, f, d, h, rise, p.stone, seed, p.tone)
        timber(y.of("quayOak"), [k * (wide / 2 - 0.02), peak - 0.13, 0], [k * (wide / 2 - 0.02), h - over * 0.72 - 0.1, half0], 0.26, 0.06, [k, 0, 0], grey(0.8), r, { back: true })
        timber(y.of("quayOak"), [k * (wide / 2 - 0.02), peak - 0.13, 0], [k * (wide / 2 - 0.02), h - over * 0.72 - 0.1, -half0], 0.26, 0.06, [k, 0, 0], grey(0.8), r, { back: true })
      }
      const ridge = Math.max(0.1, wide / 2 - (p.roof === "hip" ? half0 : 0))
      ridgeCaps(tiles, [-ridge, peak + 0.07, 0], [ridge, peak + 0.07, 0], r, p.tone, 0.4)
      // Under the eaves: boards, and brackets to carry them.
      y.of("quayBoard").quad(on(front, -wide / 2, h - over * 0.72 - 0.06, over), on(front, -wide / 2, h - 0.03, 0), on(front, wide / 2, h - 0.03, 0), on(front, wide / 2, h - over * 0.72 - 0.06, over), [0, 0], [0.6, 0], [0.6, wide], [0, wide], dye("#5a4230"))
      timber(y.of("quayOak"), on(front, -wide / 2, h - over * 0.72 - 0.05, over), on(front, wide / 2, h - over * 0.72 - 0.05, over), 0.16, 0.05, front.out, grey(0.85), r)
      if (fine) { moulding(s, front, -w / 2, w / 2, h - 0.42, 0.2, 0.1, mul(STONES[2], p.tone)); for (let u = -w / 2 + 0.4; u < w / 2; u += 0.8) timber(y.of("quayOak"), on(front, u, h - 0.16, -0.05), on(front, u, h - over * 0.72 - 0.1, over - 0.06), 0.13, 0.17, X, grey(0.9), r, { back: true }) }
      if (seed > 0.35) {
        const [u, zed] = [w * (seed - 0.6) * 0.8, -d * 0.12]
        const tall = peak + 0.9
        for (const f of [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]] as P3[]) { const g: Face = { o: add([u, h + rise * 0.4, zed], f, 0.42), right: cross(UP, f), out: f }; const t = tall - g.o[1]; y.of("fairBrick").quad(on(g, -0.42, 0), on(g, 0.42, 0), on(g, 0.42, t), on(g, -0.42, t), [0, 0], [0.84, 0], [0.84, t], [0, t], grey(0.9)) }
        turned(s, [u, tall - 0.02, zed], [[0.66, 0], [0.7, 0.1], [0.5, 0.16], [0.2, 0.18], [0.17, 0.62], [0.22, 0.66], [0.1, 0.66]], mul(STONES[1], 0.7), { sides: 8, phase: Math.PI / 8 })
      }
    }

    // ── What hangs on the front ──
    if (p.hoist) {
      const u = -w / 2 + (w * (Math.floor(windows / 2) + 0.5)) / windows
      const v = h - 0.75
      timber(y.of("quayOak"), on(front, u, v, -0.3), on(front, u, v, 1.75), 0.26, 0.3, UP, grey(0.95), r, { back: true, hewn: true })
      timber(y.of("quayOak"), on(front, u, v - 1.05, 0.02), on(front, u, v - 0.1, 1.05), 0.17, 0.17, X, grey(0.85), r, { back: true })
      turned(y.of("quayIron"), add(on(front, u, v - 0.32, 1.55), X, -0.06), [[0.03, 0], [0.15, 0.01], [0.12, 0.06], [0.15, 0.11], [0.03, 0.12]], grey(1), { axis: X, sides: 14 })
      cord(web.of("quayRope"), on(front, u, v - 0.3, 1.68), on(front, u, G + 1.6, 1.68), 0.02)
      cord(web.of("quayRope"), on(front, u, v - 0.3, 1.42), on(front, u + 0.3, 1.4, 0.4), 0.018, 0.2)
      if (fine) bale(y, on(front, u, G + 0.62, 1.68), [0.95, 0.68, 0.7], 0.3, r, "#a98a62")
      for (const e of [-1, 1]) cord(web.of("quayRope"), on(front, u, G + 1.65, 1.68), on(front, u + e * 0.36, G + 1.24, 1.68), 0.016)
    }
    if (p.balcony) {
      const [u0, u1] = [-w * 0.36, w * 0.36]
      const v = G + storey + 0.12
      const out = 1.05
      for (let u = u0; u <= u1 + 0.01; u += (u1 - u0) / 4) { timber(y.of("quayOak"), on(front, u, v - 0.1, -0.1), on(front, u, v - 0.1, out), 0.16, 0.18, UP, grey(0.9), r, { back: true }); timber(y.of("quayOak"), on(front, u, v - 0.85, 0.02), on(front, u, v - 0.18, out * 0.72), 0.13, 0.14, X, grey(0.85), r, { back: true }) }
      for (let k = 0; k < 4; k++) timber(y.of("quayPlank"), on(front, u0 - 0.1, v + 0.02, 0.13 + k * 0.26), on(front, u1 + 0.1, v + 0.02, 0.13 + k * 0.26), 0.25, 0.05, UP, grey(r(0.85, 1.1)), r)
      for (let u = u0; u <= u1 + 0.01; u += 0.17) timber(y.of("quayOak"), on(front, u, v + 0.05, out), on(front, u, v + 0.95, out), 0.035, 0.035, front.out, grey(0.95), r, { ends: false })
      timber(y.of("quayOak"), on(front, u0 - 0.06, v + 0.97, out), on(front, u1 + 0.06, v + 0.97, out), 0.09, 0.09, UP, grey(1.1), r, { back: true })
      for (const u of [u0, u1]) timber(y.of("quayOak"), on(front, u, v + 0.97, 0), on(front, u, v + 0.97, out), 0.08, 0.08, UP, grey(1), r, { back: true })
      // A carpet thrown over the rail to air.
      const hue = dye(r.pick(["#9c3f27", "#b98336", "#3f5d57", "#7c3a45"]))
      const m = lerp(u0, u1, r(0.2, 0.6))
      y.of("fairRug").sheet(8, 10, (a, b) => { const g = (1 - b) * 1.5; return on(front, m + a * 1.1, v + 1.03 - (g > 0.12 ? g - 0.12 : 0), out + (g > 0.12 ? 0.06 + 0.02 * Math.sin(a * 9) : 0.05 - (0.12 - g))) }, (a, b) => [a * 1.1, b * 1.5], (_a, b) => (b < 0.1 || b > 0.93 ? dye("#d9c08c") : hue))
    }
    if (p.awn) awning(y, front, -w * 0.46, w * 0.46, G - 0.22, 2.15, 0.95, dye(p.awn), r, fine, web)
    y.pour()
    web.pour()
  }
)
function plainTri(y: Yard, f: Face, d: number, h: number, rise: number, stone: boolean, seed: number, tone: number) {
  const [a, b, c] = [on(f, -d / 2, h), on(f, d / 2, h), on(f, 0, h + rise)]
  if (stone) y.of("quayAshlar").tri(a, b, c, [-d / 2, h], [d / 2, h], [0, h + rise], grey(0.9 * tone))
  else y.of("fairPlaster").tri(a, b, c, [-d / 2, h], [d / 2, h], [0, h + rise], [seed, 0.35, 0.8], [seed, 0.65, 0.8], [seed, 0.5, 1])
}

// ── The crane ────────────────────────────────────────────────────────────────
// A treadwheel crane on a stone footing. It swings its load toward +z.
export const quayCrane = defineBuilder(z.object({ as: held, height: size(30).default(12.8), reach: size(20).default(7.3), load: num(0, 20).default(4.5), bare: z.boolean().default(false), fine: z.boolean().default(true) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const web = new Yard(seen(ctx))
  const r = ctx.rand
  const oak = y.of("quayOak")
  const s = y.of("quayStone")
  for (const [f, L] of [[{ o: [0, 0, 1.6], right: X, out: [0, 0, 1] }, 3.2], [{ o: [1.6, 0, 0], right: [0, 0, -1], out: X }, 3.2], [{ o: [0, 0, -1.6], right: [-1, 0, 0], out: [0, 0, -1] }, 3.2], [{ o: [-1.6, 0, 0], right: [0, 0, 1], out: [-1, 0, 0] }, 3.2]] as [Face, number][]) ashlar(s, f, -L / 2, L / 2, 0, 0.78, r, [], { high: [0.36, 0.42], shade: 0.95 })
  y.of("quayFlag").quad([-1.6, 0.78, 1.6], [1.6, 0.78, 1.6], [1.6, 0.78, -1.6], [-1.6, 0.78, -1.6], [0, 0], [3.2, 0], [3.2, 3.2], [0, 3.2], mul(STONES[0], 0.9))
  // The king post, its cross and knees.
  const head = p.height * 0.62
  timber(oak, [0, 0.7, 0], [0, head, 0], 0.52, 0.52, [0, 0, 1], grey(0.95), r, { back: true, hewn: true })
  for (const [a, b] of [[[1.5, 0.95, 0], [0, 3.2, 0]], [[-1.5, 0.95, 0], [0, 3.2, 0]], [[0, 0.95, 1.5], [0, 3.2, 0]], [[0, 0.95, -1.5], [0, 3.2, 0]]] as [P3, P3][]) timber(oak, a, b, 0.24, 0.26, [0, 0.4, 0.2], grey(0.85), r, { back: true, hewn: true })
  for (const d of [X, [0, 0, 1] as P3]) timber(oak, mul(d, -1.55).map((q, i) => q + (i === 1 ? 0.95 : 0)) as P3, mul(d, 1.55).map((q, i) => q + (i === 1 ? 0.95 : 0)) as P3, 0.34, 0.32, UP, grey(0.9), r, { back: true, hewn: true })
  // The jib: two beams that meet at the sheave, tied back to the tail.
  const [tip, heel]: P3[] = [[0, p.height, p.reach], [0, head * 0.56, -0.2]]
  for (const e of [-1, 1]) timber(oak, add(heel, X, e * 0.36), add(tip, X, e * 0.1), 0.24, 0.3, X, grey(r(0.9, 1.05)), r, { back: true, hewn: true })
  for (const f of [0.22, 0.42, 0.62, 0.82]) { const q = lerp3(heel, tip, f); const w = lerp(0.36, 0.1, f) + 0.1; timber(oak, add(q, X, -w), add(q, X, w), 0.12, 0.12, UP, grey(0.9), r, { back: true }) }
  const tail: P3 = [0, head - 0.1, -3.5]
  for (const e of [-1, 1]) { timber(oak, [e * 0.34, head - 0.1, 0.9], add(tail, X, e * 0.34), 0.2, 0.26, X, grey(0.92), r, { back: true, hewn: true }); timber(oak, [e * 0.34, head * 0.5, 0], [e * 0.34, head - 0.2, -2.6], 0.16, 0.2, X, grey(0.85), r, { back: true }) }
  timber(oak, [0, head - 0.05, 0.3], lerp3(heel, tip, 0.6), 0.18, 0.22, X, grey(0.88), r, { back: true })
  for (const e of [-1, 1]) cord(web.of("quayRope"), add(tail, X, e * 0.34), add(tip, X, e * 0.1), 0.022)
  // The wheel a man walks in, on its axle, with a tiled hood over it.
  const [hub, R, wide]: [P3, number, number] = [[0, 2.55, -1.75], 1.72, 1.1]
  timber(oak, add(hub, X, -0.95), add(hub, X, 0.95), 0.24, 0.24, UP, grey(0.8), r, { back: true })
  for (const e of [-1, 1]) {
    const x = (e * wide) / 2
    const rim = (q: number, i: number, n: number): P3 => [x, hub[1] + Math.sin((i / n) * TAU) * q, hub[2] + Math.cos((i / n) * TAU) * q]
    const n = p.fine ? 24 : 12
    for (let i = 0; i < n; i++) timber(oak, rim(R, i, n), rim(R, i + 1, n), 0.2, 0.09, X, grey(r(0.85, 1.05)), r, { back: true, ends: false })
    for (let i = 0; i < 8; i++) timber(oak, rim(0.1, i, 8), rim(R - 0.05, i, 8), 0.1, 0.08, X, grey(0.9), r, { back: true, ends: false })
    timber(oak, [e * 0.86, 0.1, hub[2]], [e * 0.86, 4.7, hub[2]], 0.22, 0.24, [0, 0, 1], grey(0.9), r, { back: true, hewn: true })
  }
  const treads = p.fine ? 30 : 14
  for (let i = 0; i < treads; i++) { const a = (i / treads) * TAU; const o: P3 = [0, hub[1] + Math.sin(a) * (R - 0.06), hub[2] + Math.cos(a) * (R - 0.06)]; timber(y.of("quayPlank"), add(o, X, -wide / 2), add(o, X, wide / 2), ((TAU * R) / treads) * 0.82, 0.045, [0, Math.sin(a), Math.cos(a)], grey(r(0.8, 1.1)), r, { back: true, ends: false }) }
  slope(y.of("fairTiles"), [0, 5.45, hub[2]], [0, 0, -1], unit([1, -0.62, 0]), 4.3, 1.5, r, p.fine ? 1 : 0, 1, 0, 0.5)
  slope(y.of("fairTiles"), [0, 5.45, hub[2]], [0, 0, 1], unit([-1, -0.62, 0]), 4.3, 1.5, r, p.fine ? 1 : 0, 1, 0, 0.5)
  ridgeCaps(y.of("fairTiles"), [0, 5.52, hub[2] - 2.15], [0, 5.52, hub[2] + 2.15], r, 1, 0.5)
  for (const zed of [hub[2] - 2, hub[2] + 2]) timber(oak, [-1.15, 4.72, zed], [1.15, 4.72, zed], 0.18, 0.18, UP, grey(0.85), r, { back: true })
  for (const e of [-1, 1]) timber(oak, [e * 0.98, 4.7, hub[2] - 2.1], [e * 0.98, 4.7, hub[2] + 2.1], 0.18, 0.18, UP, grey(0.85), r, { back: true })
  // The fall: round the axle, up over both sheaves, and down to a net of casks.
  const sheave = (o: P3, q: number) => { for (const e of [-1, 1]) turned(y.of("quayIron"), add(o, X, e * 0.05 - 0.02), [[0.02, 0], [q, 0], [q, 0.035], [0.02, 0.04]], grey(1), { axis: X, sides: 18 }); turned(oak, add(o, X, -0.04), [[q * 0.85, 0], [q * 0.85, 0.08]], grey(0.8), { axis: X, sides: 18 }) }
  sheave(add(tip, UP, -0.1), 0.3)
  sheave([0, head + 0.05, 0.2], 0.24)
  const rope = web.of("quayRope")
  cord(rope, add(hub, [0, 0.15, 0.1]), [0, head + 0.28, 0.1], 0.026)
  cord(rope, [0, head + 0.3, 0.25], add(tip, UP, 0.2), 0.026)
  const hook: P3 = [0, p.load + 2.1, p.reach + 0.28]
  cord(rope, add(tip, [0, -0.1, 0.28]), hook, 0.026)
  turned(y.of("quayIron"), add(hook, UP, -0.28), [[0.03, 0], [0.13, 0.05], [0.14, 0.2], [0.05, 0.3]], grey(1), { sides: 10 })
  if (p.bare) { y.pour(); web.pour(); return }
  const base = add(hook, UP, -2.1)
  for (const [x, zed] of [[-0.3, -0.18], [0.3, -0.18], [0, 0.3]]) barrel(y, add(base, [x, 0, zed]), 0.27, 0.8, r)
  crate(y, add(base, [0, 0.82, 0]), [0.7, 0.5, 0.55], 0.4, r)
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; const at = (q: number, v: number): P3 => add(base, [Math.cos(a) * q, v, Math.sin(a) * q]); const b = ((i + 1) / 10) * TAU; const nx = (q: number, v: number): P3 => add(base, [Math.cos(b) * q, v, Math.sin(b) * q]); const ribs: [number, number][] = [[0.1, -0.12], [0.62, 0.02], [0.72, 0.5], [0.66, 1.0], [0.4, 1.45], [0.04, 1.82]]; for (let k = 0; k + 1 < ribs.length; k++) { cord(rope, at(...ribs[k]), nx(...ribs[k + 1]), 0.009); cord(rope, nx(...ribs[k]), at(...ribs[k + 1]), 0.009) } }
  y.pour()
  web.pour()
})

// ── Small things ─────────────────────────────────────────────────────────────
export const quayBollard = defineBuilder(z.object({ as: held, height: size(2).default(0.7), line: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const H = p.height
  turned(y.of("quayStone"), [0, -0.02, 0], [[0.27, 0], [0.27, 0.07], [0.22, 0.1]], mul(STONES[1], 0.8), { sides: 12 })
  turned(y.of("quayIron"), [0, 0.06, 0], [[0.2, 0], [0.185, 0.04], [0.14, H * 0.3], [0.125, H * 0.62], [0.16, H * 0.72], [0.215, H * 0.77], [0.225, H * 0.84], [0.19, H * 0.92], [0.09, H * 0.97], [0.001, H * 0.98]], (f) => grey(f > 0.55 && f < 0.95 ? 1.7 : 1), { sides: 20 })
  if (p.line) for (let k = 0; k < 4; k++) tube(y.of("quayRope"), Array.from({ length: 17 }, (_, i): P3 => [Math.cos((i / 16) * TAU) * 0.165, H * 0.34 + k * 0.05 + i * 0.002, Math.sin((i / 16) * TAU) * 0.165]), 0.027, grey(1 - k * 0.06), { sides: 6, caps: false })
  y.pour()
})
// Cargo standing on the quay, inside what the set already stands there: `kind` as above, or a single cask or crates.
export const quayCargo = defineBuilder(z.object({ as: held, kind: z.enum(["cask", "crates", "bales", "coil", "nets", "sacks", "fish", "pots", "straw", "planks"]).default("cask"), size: num(0.1, 3).default(0.9) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const k = p.size
  if (p.kind === "cask") barrel(y, [0, 0, 0], k * 0.4, k, r)
  if (p.kind === "crates") { crate(y, [0, 0, 0], [k, k * 0.8, k], 0, r); crate(y, [k * 0.02, k * 0.82, -k * 0.04], [k * 0.72, k * 0.6, k * 0.72], 0.32, r); coilOf(y, [-k * 0.05, k * 1.44, 0], 0.24) }
  if (p.kind === "bales") { bale(y, [0, 0, 0], [k, k * 0.62, k * 0.66], 0, r, "#a88f63", true); bale(y, [0, k * 0.62, 0], [k * 0.9, k * 0.55, k * 0.6], 0.14, r, "#977c52", true) }
  if (p.kind === "straw") for (let i = 0; i < 130; i++) { const [a, q, t, L] = [r(0, TAU), r(0, 1) ** 0.7 * k, r(0, TAU), r(0.09, 0.24)]; const o: P3 = [Math.cos(a) * q, 0.008 + r(0, 0.03), Math.sin(a) * q * 0.7]; const d: P3 = [Math.cos(t) * L, r(0, 0.02), Math.sin(t) * L]; const w: P3 = [-Math.sin(t) * 0.005, 0, Math.cos(t) * 0.005]; const c = dye("#c9a55c", r(0.65, 1.15)); y.of("fairStraw").quad(add(o, w, -1), add(o, w), add(add(o, d), w), add(add(o, d), w, -1), [0, 0], [0.02, 0], [0.02, L], [0, L], c) }
  if (p.kind === "planks") for (let i = 0; i < 5; i++) { const t = r(-0.08, 0.08); timber(y.of("quayPlank"), [-1.2 * k + r(-0.2, 0.2), 0.03 + Math.floor(i / 3) * 0.07, ((i % 3) - 1) * 0.24 + t], [1.2 * k + r(-0.2, 0.2), 0.03 + Math.floor(i / 3) * 0.07, ((i % 3) - 1) * 0.24 - t], 0.2, 0.06, UP, grey(r(0.7, 1.05)), r) }
  if (p.kind === "coil") coilOf(y, [0, 0, 0], k * 0.5, 0.032)
  if (p.kind === "nets") for (let i = 0; i < 3; i++) turned(y.of("quayNet"), [r(-0.2, 0.2) * k, i * 0.12 * k, r(-0.2, 0.2) * k], [[0.55 * k, 0], [0.5 * k, 0.12 * k], [0.32 * k, 0.24 * k], [0.02, 0.29 * k]], mul([1.75, 1.6, 1.3], r(0.8, 1.05)), { sides: 19, lobes: 6, depth: 0.2 })
  if (p.kind === "sacks") for (let i = 0; i < 6; i++) sack(y, [((i % 3) - 1) * 0.46 * k, i > 2 ? 0.34 * k : 0, r(-0.14, 0.14)], 0.28 * k, r)
  if (p.kind === "fish") for (let i = 0; i < 3; i++) basket(y, [(i - 1) * 0.5 * k, 0, (i % 2) * 0.24 * k], 0.25 * k, r, FRUIT[2])
  if (p.kind === "pots") for (let i = 0; i < 4; i++) amphora(y, [(i - 1.5) * 0.34 * k, 0, (i % 2) * 0.2], k, r)
  y.pour()
})
// Boards across a gap, cleated for the feet, with a rope to hold on either side.
export const quayPlank = defineBuilder(z.object({ from: vec3, to: vec3, width: size(4).default(1), rope: z.boolean().default(true), posts: z.boolean().default(false) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const web = new Yard(seen(ctx))
  const r = ctx.rand
  const [a, b] = [p.from as P3, p.to as P3]
  const along = unit(sub(b, a))
  const side = unit(cross(along, UP))
  const L = Math.hypot(...sub(b, a))
  const n = Math.max(3, Math.round(p.width / 0.24))
  for (let i = 0; i < n; i++) { const k = ((i + 0.5) / n - 0.5) * p.width; timber(y.of("quayPlank"), add(add(a, side, k), along, r(-0.08, 0.05)), add(add(b, side, k), along, r(-0.05, 0.08)), p.width / n - 0.012, 0.055, UP, grey(r(0.8, 1.12)), r, { back: true }) }
  for (let q = 0.35; q < L; q += 0.42) timber(y.of("quayOak"), add(add(add(a, along, q), side, -p.width * 0.44), UP, 0.045), add(add(add(a, along, q), side, p.width * 0.44), UP, 0.045), 0.05, 0.035, UP, grey(0.9), r)
  for (const e of [-1, 1]) {
    timber(y.of("quayOak"), add(add(a, side, e * p.width * 0.4), UP, -0.1), add(add(b, side, e * p.width * 0.4), UP, -0.1), 0.12, 0.16, side, grey(0.8), r, { back: true })
    if (p.posts) for (const f of [0, 0.5, 1]) { const o = add(lerp3(a, b, f), side, e * p.width * 0.48); pole(y.of("quayOak"), add(o, UP, -3), add(o, UP, 0.9), 0.11, 0.09, grey(0.85), r, { sides: 8, crook: 0.02 }) }
    if (!p.rope) continue
    const posts = [0.06, 0.5, 0.94].map((f) => add(lerp3(a, b, f), side, e * p.width * 0.47))
    if (!p.posts) for (const o of posts) pole(y.of("quaySpar"), o, add(o, UP, 0.92), 0.03, 0.026, grey(1), r, { sides: 6, knots: false, crook: 0 })
    for (let i = 0; i < 2; i++) cord(web.of("quayRope"), add(posts[i], UP, 0.88), add(posts[i + 1], UP, 0.88), 0.016, 0.12)
  }
  y.pour()
  web.pour()
})

// ── The sealed postern ───────────────────────────────────────────────────────
// A length of the old river wall with a small door in it, shut and sealed by House Blackthorn. Its face is toward +z.
export const quayPostern = defineBuilder(z.object({ as: held, width: size(20).default(9.6), depth: size(3).default(1.3), height: size(9).default(5.2), door: num(-8, 8).default(0), open: z.boolean().default(false), sealed: z.boolean().default(true), lit: z.boolean().default(false), plain: z.boolean().default(false), low: num(0, 2).default(0) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("quayStone")
  // `low` stops the top short, so the coping runs in under its neighbour's.
  const [W, D, H] = [p.width, p.depth, p.height - p.low]
  const front: Face = { o: [0, 0, D / 2], right: X, out: [0, 0, 1] }
  const arch: Arch = { u: p.door, w: 1.45, foot: 0.16, spring: 1.95 }
  ashlar(s, front, -W / 2, W / 2, 0, H - 0.34, r, p.plain ? [] : [gapOf(arch)], { high: [0.36, 0.52], long: [0.62, 1.4] })
  for (const [f, L] of [[{ o: [W / 2, 0, 0], right: [0, 0, -1], out: X }, D], [{ o: [-W / 2, 0, 0], right: [0, 0, 1], out: [-1, 0, 0] }, D], [{ o: [0, 0, -D / 2], right: [-1, 0, 0], out: [0, 0, -1] }, W]] as [Face, number][]) ashlar(s, f, -L / 2, L / 2, 0, H - 0.34, r, [], { high: [0.36, 0.52], long: [0.62, 1.4], shade: 0.92 })
  // Coping, weathered to throw the rain off.
  for (let u = -W / 2; u < W / 2 - 0.02; ) {
    let end = u + r(0.9, 1.5)
    if (W / 2 - end < 0.6) end = W / 2
    const c = mul(r.pick(STONES), r(0.72, 1.05))
    const [lift, out] = [r(-0.02, 0.025), r(-0.02, 0.03)]
    const sec: P2[] = [[D / 2 - 0.02, H - 0.34], [D / 2 + 0.12 + out, H - 0.3], [D / 2 + 0.12 + out, H - 0.16 + lift], [D / 2 + 0.07 + out, H - 0.12 + lift], [0, H + 0.06 + lift], [-D / 2 - 0.12, H - 0.16 + lift], [-D / 2 - 0.12, H - 0.3], [-D / 2 + 0.02, H - 0.34]]
    let g = r(0, 4)
    for (let i = 0; i + 1 < sec.length; i++) { const [[q0, v0], [q1, v1]] = [sec[i], sec[i + 1]]; const d = Math.hypot(q1 - q0, v1 - v0); s.quad([u + 0.012, v0, q0], [end - 0.012, v0, q0], [end - 0.012, v1, q1], [u + 0.012, v1, q1], [u, g], [end, g], [end, g + d], [u, g + d], mul(c, [0.45, 0.95, 1.2, 1.12, 1.05, 0.9, 0.45][i])); g += d }
    for (const [e, k] of [[u + 0.012, -1], [end - 0.012, 1]]) for (let i = 1; i + 1 < sec.length; i++) { const [a, b, m] = [[e, H - 0.3, 0], [e, sec[i][1], sec[i][0]], [e, sec[i + 1][1], sec[i + 1][0]]] as P3[]; if (k < 0) s.tri(a, b, m, [0, 0], [0.2, 0], [0.2, 0.2], mul(c, u < 0.01 - W / 2 ? 0.8 : 0.4)); else s.tri(a, m, b, [0, 0], [0.2, 0.2], [0.2, 0], mul(c, end > W / 2 - 0.01 ? 0.8 : 0.4)) }
    u = end
  }
  if (p.plain) { y.pour(); return }
  archway(s, front, arch, r, { deep: 0.72, ring: 0.42, stones: 11, proud: 0.1 })
  block(s, front, p.door - 1.05, 0, p.door + 1.05, 0.17, 0.42, mul(STONES[3], 0.95), r)
  s.quad(on(front, p.door - 1.05, 0.165, 0.4), on(front, p.door + 1.05, 0.165, 0.4), on(front, p.door + 0.75, 0.165, -0.72), on(front, p.door - 0.75, 0.165, -0.72), [0, 0], [2.1, 0], [2.1, 1.1], [0, 1.1], mul(STONES[0], 0.85))
  // The door: five oak planks to the head of the arch, two straps, studs and a ring.
  const half = arch.w / 2
  const head = (x: number) => arch.spring + Math.sqrt(Math.max(0, half ** 2 - x ** 2))
  const q = -0.5
  for (let i = 0; i < 6; i++) { const x = -half + ((i + 0.5) * arch.w) / 6; timber(y.of("quayHull"), on(front, p.door + x, 0.17, q), on(front, p.door + x, head(Math.abs(x) - 0.06), q), arch.w / 6 - 0.008, 0.09, front.out, grey(r(0.6, 0.95)), r) }
  y.of("fairVoid").quad(on(front, p.door - half, 0.16, q - 0.04), on(front, p.door + half, 0.16, q - 0.04), on(front, p.door + half, archTop(arch), q - 0.04), on(front, p.door - half, archTop(arch), q - 0.04), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
  const iron = y.of("quayIron")
  for (const v of [0.55, 1.35, 2.1]) {
    timber(iron, on(front, p.door - half, v, q + 0.055), on(front, p.door + half * (v > 2 ? 0.75 : 0.9), v, q + 0.055), 0.11, 0.025, front.out, grey(1), r)
    for (let i = 0; i < 7; i++) turned(iron, on(front, p.door - half + 0.12 + i * 0.2, v, q + 0.07), [[0.032, 0], [0.024, 0.016], [0.001, 0.024]], grey(1.4), { axis: front.out, sides: 8 })
  }
  tube(iron, Array.from({ length: 15 }, (_, i): P3 => on(front, p.door + 0.42 + Math.sin((i / 14) * TAU) * 0.09, 1.08 + Math.cos((i / 14) * TAU) * 0.09, q + 0.1)), 0.014, grey(1.3), { sides: 6, caps: false })
  if (p.sealed) {
    // A bar across it, a chain over that, and the house's seal in red wax as big as a plate.
    timber(y.of("quayOak"), on(front, p.door - half - 0.16, 1.62, 0.13), on(front, p.door + half + 0.16, 1.5, 0.13), 0.2, 0.1, front.out, grey(0.95), r, { back: true })
    for (const e of [-1, 1]) for (let i = 0; i < 16; i++) { const f = i / 15; const o = on(front, p.door + e * lerp(half + 0.1, 0.02, f), lerp(2.35, 1.3, f) - 0.12 * Math.sin(f * Math.PI), 0.16); const d = unit([e * -0.6, -0.8, 0]); const w: P3 = i % 2 ? [0, 0, 1] : unit(cross(d, [0, 0, 1])); tube(iron, Array.from({ length: 9 }, (_, k): P3 => add(add(o, d, Math.cos((k / 8) * TAU) * 0.052), w, Math.sin((k / 8) * TAU) * 0.028)), 0.0095, grey(1.5), { sides: 5, caps: false }) }
    const at = on(front, p.door, 1.27, 0.2)
    turned(y.of("quayWax"), at, [[0.15, 0], [0.17, 0.02], [0.13, 0.045], [0.122, 0.03], [0.001, 0.03]], (_f, a) => grey(0.9 + 0.12 * Math.sin(a * 29)), { axis: front.out, sides: 26, lobes: 8, depth: 0.06 })
    const t = (u: number, v: number) => add(add(add(at, X, u), UP, v), front.out, 0.036)
    for (const [a, b, c] of [[[-0.035, -0.08], [0.045, -0.062], [-0.02, 0.095]], [[-0.08, -0.03], [0, -0.035], [0.085, 0.04]]] as [P2, P2, P2][]) y.of("quayThorn").tri(t(...a), t(...b), t(...c), [0, 0], [1, 0], [0, 1], WHITE)
    for (const e of [-1, 1]) y.of("fairDrape").sheet(2, 6, (u, v) => add(add(at, [e * 0.05 + (u - 0.5) * 0.05, -0.12 - (1 - v) * 0.3, -0.01]), front.out, 0.02 * Math.sin(v * 7 + e)), (u, v) => [u, v], () => dye("#1b1714"))
  }
  // The arms of the house that built it, worn nearly smooth, over the arch.
  const o = on(front, p.door, 4.02, 0.02)
  const shield = [[-0.42, 0.42], [-0.42, -0.02], [-0.24, -0.38], [0, -0.56], [0.24, -0.38], [0.42, -0.02], [0.42, 0.42]] as P2[]
  for (let i = 0; i < shield.length; i++) { const [a, b] = [shield[i], shield[(i + 1) % shield.length]]; const c = mul(STONES[2], 0.9 + 0.05 * (i % 3)); s.tri(add(o, [0, 0, 0.13]), add(o, [a[0], a[1], 0.09]), add(o, [b[0], b[1], 0.09]), [0.5, 0.5], [0.5 + a[0], a[1]], [0.5 + b[0], b[1]], c); s.quad(add(o, [a[0], a[1], -0.05]), add(o, [b[0], b[1], -0.05]), add(o, [b[0], b[1], 0.09]), add(o, [a[0], a[1], 0.09]), [0, 0], [0.4, 0], [0.4, 0.1], [0, 0.1], mul(c, 0.8)) }
  // Set in a framed panel of darker stone, with a bramble carved across it, over a ledge that runs the length of the wall.
  block(s, front, p.door - 0.78, 3.28, p.door + 0.78, 4.6, 0.02, mul(STONES[3], 0.62), r)
  for (const [v, q] of [[3.24, 0.1], [4.56, 0.16]]) moulding(s, front, p.door - 0.94, p.door + 0.94, v, 0.13, q, mul(STONES[2], 1))
  for (const e of [-1, 1]) {
    block(s, front, p.door + e * 0.84 - 0.09, 3.3, p.door + e * 0.84 + 0.09, 4.56, 0.09, mul(STONES[2], 0.95), r)
    tube(s, curve([add(o, [e * 0.08, -0.4, 0.13]), add(o, [e * 0.24, -0.05, 0.15]), add(o, [-e * 0.02, 0.12, 0.16]), add(o, [e * 0.2, 0.3, 0.13]), add(o, [e * 0.32, 0.26, 0.11])], 18), 0.026, mul(STONES[3], 0.55), { sides: 6 })
    for (let i = 0; i < 6; i++) { const q = add(o, [e * (0.12 + 0.05 * (i % 3)), -0.32 + i * 0.11, 0.14]); const d = unit([e * (i % 2 ? 1 : -1), 0.6, 0.35]); s.tri(add(q, d, 0.1), add(q, UP, 0.03), add(q, UP, -0.03), [0, 0], [0.1, 0], [0.1, 0.1], mul(STONES[3], 0.6)) }
  }
  for (const e of [-1, 1]) moulding(s, front, e < 0 ? -W / 2 : p.door + 1.3, e < 0 ? p.door - 1.3 : W / 2, 2.94, 0.2, 0.13, mul(STONES[2], 0.95))
  // A lamp on a bracket each side.
  for (const e of [-1, 1]) {
    const m = on(front, p.door + e * 1.8, 2.62, 0)
    tube(iron, curve([m, add(m, [0, 0.16, 0.25]), add(m, [0, 0.12, 0.5])], 8), 0.02, grey(1), { sides: 6 })
    const c = add(m, [0, -0.32, 0.5])
    turned(y.of(p.lit ? "quayLit" : "quayHorn"), c, [[0.075, 0], [0.105, 0.26]], WHITE, { sides: 6 })
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; timber(iron, add(c, [Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08]), add(c, [Math.cos(a) * 0.11, 0.27, Math.sin(a) * 0.11]), 0.016, 0.016, [Math.cos(a), 0, Math.sin(a)], grey(1), r, { back: true }) }
    turned(iron, add(c, UP, 0.26), [[0.14, 0], [0.12, 0.05], [0.04, 0.13], [0.02, 0.2]], grey(1), { sides: 6 })
    turned(iron, add(c, UP, -0.04), [[0.03, 0], [0.09, 0.03], [0.09, 0.05]], grey(1), { sides: 6 })
  }
  y.pour()
})
export const quaySteps = defineBuilder(z.object({ as: held, width: size(12), run: size(2), height: size(6) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("quayStone")
  const f: Face = { o: [0, 0, p.run / 2], right: X, out: [0, 0, 1] }
  for (let u = -p.width / 2; u < p.width / 2 - 0.02; ) {
    let end = u + r(0.8, 1.5)
    if (p.width / 2 - end < 0.5) end = p.width / 2
    const c = mul(r.pick(STONES), r(0.8, 1))
    block(s, f, u, Math.max(0, p.height - 0.17), end, p.height, 0, c, r)
    s.quad([u + 0.01, p.height, p.run / 2 - 0.02], [end - 0.01, p.height, p.run / 2 - 0.02], [end - 0.01, p.height, -p.run / 2], [u + 0.01, p.height, -p.run / 2], [u, 0], [end, 0], [end, p.run], [u, p.run], mul(c, 1.08))
    u = end
  }
  for (const e of [-1, 1]) { const g: Face = { o: [(e * p.width) / 2, 0, 0], right: [0, 0, -e], out: [e, 0, 0] }; block(s, g, -p.run / 2, 0, p.run / 2, p.height, 0, mul(STONES[1], 0.85), r) }
  y.pour()
})

// ── The city beyond ──────────────────────────────────────────────────────────
// Houses by the hundred, small and hazy, climbing whatever `hill` they are given. Each is walls, a tiled roof and rows of
// windows, so a street reads as one from the river. They keep out of `gap` boxes.
const hill = z.object({ at: vec2, radius: num(1, 400), flat: num(0, 200), height: num(0, 120) }).strict()
const rises = (h: z.output<typeof hill> | undefined, x: number, zed: number) => (h ? h.height * (1 - step(h.flat, h.radius, Math.hypot(x - h.at[0], zed - h.at[1]))) * (0.94 + 0.12 * lump(x * 0.05, zed * 0.05)) : 0)
export const quayTown = defineBuilder(z.object({ area: z.tuple([num(-900, 900), num(-900, 900), num(-900, 900), num(-900, 900)]), count: z.number().int().min(1).max(900), height: vec2.default([6, 13]), wide: vec2.default([6, 11]), gap: z.array(z.tuple([num(-900, 900), num(-900, 900), num(-900, 900), num(-900, 900)])).max(24).default([]), hill: hill.optional(), face: vec2.default([0, 0]), spires: num(0, 1).default(0.04) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const walls = y.of("quayFarWall")
  const roofs = y.of("quayFarRoof")
  const panes = y.of("quayFarPane")
  const taken: [number, number, number][] = []
  const WALLS = ["#dccaa6", "#cdb68e", "#e2d4b8", "#c2a67c", "#d8bd94", "#b9a58a"].map((c) => dye(c, 1.25))
  const ROOFS = ["#a4532f", "#8f4a30", "#b26238", "#7d4a35", "#9b5a3a"].map((c) => dye(c, 1.3))
  for (let i = 0, tries = 0; i < p.count && tries < p.count * 14; tries++) {
    const [x, zed] = [r(p.area[0], p.area[2]), r(p.area[1], p.area[3])]
    const [w, d] = [r(p.wide[0], p.wide[1]), r(p.wide[0], p.wide[1]) * 0.85]
    const R = Math.hypot(w, d) / 2
    if (p.gap.some(([a, b, c, e]) => x > a && x < c && zed > b && zed < e)) continue
    if (taken.some(([a, b, q]) => Math.hypot(a - x, b - zed) < (q + R) * 0.72)) continue
    if (p.hill && Math.hypot(x - p.hill.at[0], zed - p.hill.at[1]) < p.hill.flat) continue
    taken.push([x, zed, R])
    i++
    const base = rises(p.hill, x, zed)
    const h = r(p.height[0], p.height[1])
    const yaw = Math.atan2(p.face[0] - x, p.face[1] - zed) + r.pick([0, 0, 0, Math.PI / 2]) + r(-0.12, 0.12)
    const [c, k] = [Math.cos(yaw), Math.sin(yaw)]
    const at = (a: number, b: number, e: number): P3 => [x + a * c + e * k, base + b, zed - a * k + e * c]
    const tone = mul(r.pick(WALLS), r(0.82, 1.1))
    const roof = mul(r.pick(ROOFS), r(0.75, 1.15))
    const spire = r() < p.spires
    const tall = spire ? h * r(1.7, 2.3) : h
    const [wide, high, sill] = [r(0.26, 0.5), r(0.95, 1.7), r(0.8, 1.4)]
    const [hw, hd] = spire ? [w * 0.28, w * 0.28] : [w / 2, d / 2]
    const foot = -6
    const ring: P2[] = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]]
    for (let q = 0; q < 4; q++) {
      const [[a, b], [e, g]] = [ring[q], ring[(q + 1) % 4]]
      const L = Math.hypot(e - a, g - b)
      walls.quad(at(a, foot, b), at(e, foot, g), at(e, tall, g), at(a, tall, b), [0, 0], [L, 0], [L, tall - foot], [0, tall - foot], mul(tone, 0.7), mul(tone, 0.7), tone, tone)
      if (q === 2) continue
      const [n, m] = [Math.max(1, Math.round(L / 2.2)), Math.max(1, Math.floor(tall / 3))]
      const out: P2 = [(g - b) / -L, (e - a) / L]
      for (let u = 0; u < n; u++) for (let v = 0; v < m; v++) {
        if (r() < 0.55) continue
        const f = (u + 0.5 + r(-0.16, 0.16)) / n
        const [px, pz] = [lerp(a, e, f) - out[0] * -0.05, lerp(b, g, f) + out[1] * 0.05]
        const [dx, dz] = [((e - a) / L) * wide, ((g - b) / L) * wide]
        const v0 = sill + v * (tall / m)
        panes.quad(at(px - dx, v0, pz - dz), at(px + dx, v0, pz + dz), at(px + dx, v0 + high, pz + dz), at(px - dx, v0 + high, pz - dz), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
      }
    }
    const over = 0.5
    const rise = spire ? hw * r(3.4, 5) : hd * r(0.7, 0.95)
    if (spire) for (let q = 0; q < 4; q++) { const [[a, b], [e, g]] = [ring[q], ring[(q + 1) % 4]]; roofs.tri(at(a * 1.15, tall, b * 1.15), at(e * 1.15, tall, g * 1.15), at(0, tall + rise, 0), [0, 0], [hw * 2, 0], [hw, rise], roof) }
    else {
      const L = hw + over
      const eave = tall - over * 0.8
      for (const e of [1, -1]) roofs.quad(at(-e * L, eave, e * (hd + over)), at(e * L, eave, e * (hd + over)), at(e * L, tall + rise, 0), at(-e * L, tall + rise, 0), [0, 0], [2 * L, 0], [2 * L, hd + over], [0, hd + over], roof)
      for (const e of [1, -1]) walls.tri(at(e * hw, tall, e * hd), at(e * hw, tall, -e * hd), at(e * hw, tall + rise, 0), [0, 0], [2 * hd, 0], [hd, rise], tone)
    }
  }
  if (p.hill) {
    // The ground they stand on.
    const g = y.of("quayHill")
    const { at: [hx, hz], radius } = p.hill
    g.sheet(48, 48, (u, v) => { const [x, zed] = [hx + (u - 0.5) * 2.1 * radius, hz + (0.5 - v) * 2.1 * radius]; return [x, rises(p.hill, x, zed) - 0.6, zed] }, (u, v) => [u * 60, v * 60], () => WHITE)
  }
  y.pour()
})
// The keep of the castle: a square tower stepped in twice, turrets at its corners and a steep red roof.
export const quayKeep = defineBuilder(z.object({ as: held, width: size(60), height: size(160), cap: num(0, 80).default(22) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("quayAshlar")
  const [W, H] = [p.width, p.height]
  const faces = (half: number): Face[] => [{ o: [0, 0, half], right: X, out: [0, 0, 1] }, { o: [half, 0, 0], right: [0, 0, -1], out: X }, { o: [0, 0, -half], right: [-1, 0, 0], out: [0, 0, -1] }, { o: [-half, 0, 0], right: [0, 0, 1], out: [-1, 0, 0] }]
  const k = W / 20
  const tiers = [[W / 2 + 0.6 * k, 0, H * 0.36], [W / 2, H * 0.36, H * 0.72], [W / 2 - 0.7 * k, H * 0.72, H]]
  for (const [half, a, b] of tiers) for (const f of faces(half)) {
    s.sheet(8, 8, (u, v) => on(f, lerp(-half, half, u), lerp(a, b, v)), (u, v) => [u * half * 1.1, lerp(a, b, v) * 0.55], (u, v) => grey(lerp(0.62, 1.16, lumps(u * 3 + f.out[0] * 5, v * 2.6 + a, f.out[2] * 3)) * (0.8 + 0.2 * Math.min(1, (1 - v) * 5))))
    moulding(s, f, -half, half, b - 0.6 * k, 0.9 * k, 0.7 * k, grey(1.15))
    for (const u of W > 12 ? [-half * 0.5, 0, half * 0.5] : [0]) for (let v = a + 3.5; v < b - 3; v += 7) { y.of("fairVoid").quad(on(f, u - 0.6, v, 0.05), on(f, u + 0.6, v, 0.05), on(f, u + 0.6, v + 2.6, 0.05), on(f, u - 0.6, v + 2.6, 0.05), [0, 0], [1, 0], [1, 1], [0, 1], WHITE); for (const [t, m] of [[0.4, 2.75], [0.3, -0.25]]) timber(s, on(f, u - 0.95, v + m, 0.1), on(f, u + 0.95, v + m, 0.1), t, 0.4, f.out, grey(1.2), r) }
  }
  const half = W / 2 - 0.7 * k
  for (const f of faces(half + 0.5 * k)) for (let i = 0; i < 7; i++) { const u = lerp(-half, half, i / 6); timber(s, on(f, u, H, -0.4 * k), on(f, u, H + 1.9 * k, -0.4 * k), 1.4 * k, 0.8 * k, f.out, grey(1.1), r, { back: true }) }
  const tiles = y.of("fairFarTiles")
  for (const f of faces(half - 0.6 * k)) tiles.tri(on(f, -half + 0.6 * k, H + 0.4), on(f, half - 0.6 * k, H + 0.4), [0, H + p.cap, 0], [0, 0], [half * 2, 0], [half, p.cap], grey(1))
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const o: P3 = [a * (W / 2 - 0.2 * k), H * 0.78, b * (W / 2 - 0.2 * k)]
    const top = H * 0.27
    turned(s, o, ([[0.3, -5], [2.3, -1.2], [2.3, 0], [2.3, 0], [2.7, 0.4], [2.7, 1.4], [2.3, 1.4]] as P2[]).map(([q, v], i): P2 => [q * k, v * k + (i > 2 ? top : 0)]), (f) => grey(0.92 + 0.2 * f), { sides: 14 })
    turned(tiles, add(o, UP, top + 1.2 * k), ([[2.5, 0], [2.9, -0.3], [1.3, 5], [0.05, 11]] as P2[]).map(([q, v]): P2 => [q * k, v * k]), grey(1), { sides: 14 })
    if (W > 12) turned(y.of("quayGilt"), add(o, UP, top + 12), [[0.1, 0], [0.1, 1.4], [0.3, 1.7], [0.1, 2], [0.001, 3.4]], grey(1), { sides: 6 })
  }
  if (W < 12) { y.pour(); return }
  pole(y.of("quaySpar"), [0, H + p.cap - 1, 0], [0, H + p.cap + 8, 0], 0.2, 0.1, grey(1), r, { sides: 5, knots: false, crook: 0 })
  y.of("fairDrape").sheet(16, 4, (u, v) => [u * 9, H + p.cap + 7.6 - (1 - v) * 3 - u * u * 1.4 + 0.4 * Math.sin(u * 9), 0.8 * Math.sin(u * 7) * u], (u, v) => [u * 9, v * 3], (_u, v) => (v > 0.4 && v < 0.6 ? dye("#e2cf9d") : dye("#b9551d")))
  y.pour()
})
// A length of curtain wall with its walk and merlons, `at` its front face's middle.
export const quayRampart = defineBuilder(z.object({ as: held, length: size(200), height: size(60), thick: size(20).default(5) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("quayAshlar")
  const [L, H] = [p.length, p.height]
  for (const [f, w] of [[{ o: [0, 0, 0], right: X, out: [0, 0, 1] }, L], [{ o: [0, 0, -p.thick], right: [-1, 0, 0], out: [0, 0, -1] }, L], [{ o: [L / 2, 0, -p.thick / 2], right: [0, 0, -1], out: X }, p.thick], [{ o: [-L / 2, 0, -p.thick / 2], right: [0, 0, 1], out: [-1, 0, 0] }, p.thick]] as [Face, number][]) {
    s.quad(on(f, -w / 2, 0), on(f, w / 2, 0), on(f, w / 2, H), on(f, -w / 2, H), [0, 0], [w, 0], [w, H], [0, H], grey(0.7), grey(0.7), grey(1), grey(1))
    moulding(s, f, -w / 2, w / 2, H - 0.7, 0.5, 0.35, grey(1.1))
    const n = Math.max(2, Math.round(w / 1.9))
    for (let i = 0; i < n; i++) timber(s, on(f, -w / 2 + ((i + 0.5) * w) / n, H - 0.2, -0.25), on(f, -w / 2 + ((i + 0.5) * w) / n, H + 1.4, -0.25), 1.15, 0.5, f.out, grey(r(0.92, 1.1)), r, { back: true })
    for (let u = -w / 2 + 4; u < w / 2 - 2; u += 7) y.of("fairVoid").quad(on(f, u - 0.12, H * 0.45, 0.03), on(f, u + 0.12, H * 0.45, 0.03), on(f, u + 0.12, H * 0.45 + 1.3, 0.03), on(f, u - 0.12, H * 0.45 + 1.3, 0.03), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
  }
  s.quad([-L / 2, H, 0], [L / 2, H, 0], [L / 2, H, -p.thick], [-L / 2, H, -p.thick], [0, 0], [L, 0], [L, p.thick], [0, p.thick], grey(1))
  y.pour()
})
// A shade of old canvas on poles, high at the back, over whatever is for sale. It stands where nobody walks.
export const quayTent = defineBuilder(z.object({ w: size(14).default(4.6), d: size(10).default(3.4), h: size(6).default(2.5), rise: num(0, 3).default(0.8), peak: num(0.1, 1).default(1), cloth: z.string().max(12).default("#cbb089"), goods: z.number().int().min(0).max(5).default(0), fine: z.boolean().default(false) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const web = new Yard(seen(ctx))
  const r = ctx.rand
  const { w, d, h } = p
  const bays = Math.max(1, Math.round(w / 2.4))
  const seed = r(0, 9)
  const hue = dye(p.cloth, r(0.92, 1.1))
  // `t` runs from the front rail over the peak to the back.
  const roof = (u: number, t: number): P3 => {
    const up = t < p.peak ? t / p.peak : 1 - ((t - p.peak) / Math.max(0.01, 1 - p.peak)) * 0.75
    const slack = 0.2 * Math.sin(Math.PI * ((u * bays) % 1)) * (0.5 + 0.5 * Math.sin(t * Math.PI)) + 0.12 * Math.sin(t * Math.PI)
    return [(u - 0.5) * w * (1 + 0.04 * Math.sin(t * 5)), h + p.rise * up - slack + 0.03 * Math.sin(u * 19 + seed), d * (0.56 - 1.1 * t)]
  }
  const [nu, nv] = p.fine ? [bays * 10, 10] : [bays * 6, 6]
  const cloth = y.of("fairCanvas")
  cloth.sheet(nu, nv, (u, v) => roof(Math.min(0.9999, u), v), (u, v) => [u * w + seed, v * d * 1.2], (u, v) => mul(hue, 0.9 + 0.1 * v + 0.05 * Math.sin(u * 40 + seed)))
  const tears = (u: number) => 0.32 + 0.1 * Math.sin(u * 13 + seed) + 0.07 * Math.sin(u * 47 + seed * 2)
  cloth.sheet(nu * 2, 2, (u, v) => add(roof(Math.min(0.9999, u), 0), [0, -(1 - v) * tears(u), 0.03 + 0.05 * Math.sin(u * 21 + seed) * (1 - v)]), (u, v) => [u * w + seed, v * 0.4], () => mul(hue, 0.86))
  for (const e of [0, 1]) cloth.sheet(4, 3, (u, v) => { const q = roof(e ? 0.9999 : 0, e ? u * 0.96 : (1 - u) * 0.96); return add(q, [(e ? 1 : -1) * 0.05 * (1 - v), -(1 - v) * (0.5 + 0.2 * Math.sin(u * 5 + seed)), 0]) }, (u, v) => [u * d, v * 0.6], () => mul(hue, 0.8))
  const wood = y.of("quaySpar")
  for (let i = 0; i <= bays; i++) {
    const u = Math.min(0.999, Math.max(0.001, i / bays))
    for (const t of p.peak < 0.95 ? [0.02, p.peak, 0.96] : [0.02, 0.96]) { const q = roof(u, t); pole(wood, [q[0] + r(-0.06, 0.06), 0, q[2]], [q[0], q[1] + 0.16, q[2]], 0.055, 0.04, grey(r(0.8, 1.05)), r, { sides: 6, crook: 0.03, knots: false }) }
    if (i === 0 || i === bays) { const q = roof(u, 0.02); cord(web.of("quayRope"), [q[0], q[1] + 0.05, q[2]], [q[0] + (i ? 0.7 : -0.7), 0, q[2] + 0.9], 0.012, 0.05) }
  }
  for (const t of [0.02, 0.96]) pole(wood, add(roof(0.001, t), UP, 0.02), add(roof(0.999, t), UP, 0.02), 0.04, 0.035, grey(0.9), r, { sides: 5, crook: 0.02, knots: false })
  // A board across trestles in front, with the wares behind it.
  if (p.goods < 5) {
    timber(y.of("quayPlank"), [-w * 0.38, 0.82, d * 0.24], [w * 0.38, 0.82, d * 0.24], 0.8, 0.05, UP, grey(r(0.8, 1.05)), r, { back: true })
    for (const e of [-1, 1]) for (const k of [-1, 1]) pole(wood, [e * w * 0.3 + k * 0.2, 0, d * 0.24 + k * 0.28], [e * w * 0.3, 0.82, d * 0.24], 0.04, 0.035, grey(0.85), r, { sides: 5, crook: 0, knots: false })
    for (let i = 0; i < 3; i++) basket(y, [(i - 1) * w * 0.24, 0.85, d * 0.24], 0.24, r, r.pick(FRUIT))
    cargo(y, [0, 0, -d * 0.2], w * 0.6, r, p.goods)
  }
  y.pour()
  web.pour()
})
// A lamp on an oak post at the river's edge, its iron arm toward +z.
export const quayLamp = defineBuilder(z.object({ as: held, height: size(6).default(3), lit: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const H = p.height
  const iron = y.of("quayIron")
  turned(y.of("quayStone"), [0, -0.02, 0], [[0.27, 0], [0.27, 0.16], [0.2, 0.24], [0.1, 0.26]], mul(STONES[1], 0.85), { sides: 8, phase: Math.PI / 8 })
  timber(y.of("quayOak"), [0, 0.1, 0], [0, H, 0], 0.15, 0.15, [0, 0, 1], grey(0.95), r, { back: true, hewn: true })
  turned(iron, [0, H - 0.02, 0], [[0.12, 0], [0.13, 0.05], [0.05, 0.12], [0.06, 0.16], [0.001, 0.26]], grey(1), { sides: 8 })
  tube(iron, curve([[0, H - 0.35, 0.06], [0, H - 0.05, 0.24], [0, H - 0.06, 0.5], [0, H - 0.2, 0.52]], 12), 0.02, grey(1), { sides: 6 })
  tube(iron, curve([[0, H - 0.75, 0.07], [0, H - 0.5, 0.12], [0, H - 0.22, 0.3]], 6), 0.014, grey(1), { sides: 5 })
  const o: P3 = [0, H - 0.62, 0.52]
  turned(y.of(p.lit ? "quayLit" : "quayHorn"), o, [[0.085, 0], [0.125, 0.3]], WHITE, { sides: 6 })
  if (p.lit) turned(y.of("quayFlame"), add(o, UP, 0.06), [[0.001, 0], [0.03, 0.05], [0.02, 0.11], [0.001, 0.17]], WHITE, { sides: 7 })
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; timber(iron, add(o, [Math.cos(a) * 0.09, -0.01, Math.sin(a) * 0.09]), add(o, [Math.cos(a) * 0.13, 0.31, Math.sin(a) * 0.13]), 0.018, 0.018, [Math.cos(a), 0, Math.sin(a)], WHITE, r, { back: true }) }
  turned(iron, add(o, UP, 0.3), [[0.17, 0], [0.145, 0.05], [0.06, 0.15], [0.03, 0.18], [0.02, 0.24]], WHITE, { sides: 6 })
  turned(iron, add(o, UP, -0.05), [[0.03, 0], [0.1, 0.03], [0.1, 0.055]], WHITE, { sides: 6 })
  y.pour()
})
// A stone bridge over the river, its arches low, with a gate tower standing on the middle of it.
export const quayBridge = defineBuilder(z.object({ from: vec2, to: vec2, arches: z.number().int().min(1).max(12).default(5), deck: num(1, 20).default(6), water: num(-9, 0).default(-1.58), wide: num(2, 12).default(6), tower: num(0, 40).default(15) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("quayAshlar")
  const [A, B]: P3[] = [[p.from[0], 0, p.from[1]], [p.to[0], 0, p.to[1]]]
  const L = Math.hypot(...sub(B, A))
  const right = mul(sub(B, A), 1 / L)
  const span = L / p.arches
  const rise = (u: number) => p.deck - 1.4 * (2 * (u / L) - 1) ** 2
  for (const e of [1, -1]) {
    const out = mul(cross(right, UP), e)
    const f: Face = { o: add(e > 0 ? A : B, out, p.wide / 2), right: mul(right, e), out }
    for (let i = 0; i < p.arches; i++) {
      const [u0, w] = [i * span, span * 0.78]
      const mid = u0 + span / 2
      const spring = p.water + 0.4
      const top = Math.min(rise(mid) - 1.1, spring + w / 2)
      const n = 10
      const at = (k: number): P2 => [mid - Math.cos((k / n) * Math.PI) * (w / 2), spring + Math.sin((k / n) * Math.PI) * (top - spring)]
      const face = (a: number, b: number, c: number, d: number) => s.quad(on(f, a, b), on(f, c, d), on(f, c, rise(c) + 1), on(f, a, rise(a) + 1), [a, b], [c, d], [c, rise(c)], [a, rise(a)], grey(0.95), grey(0.95), grey(1.1), grey(1.1))
      face(u0, p.water - 1, mid - w / 2, p.water - 1)
      face(mid + w / 2, p.water - 1, u0 + span, p.water - 1)
      for (let k = 0; k < n; k++) {
        const [[a, b], [c, d]] = [at(k), at(k + 1)]
        face(a, b, c, d)
        s.quad(on(f, c, d), on(f, a, b), on(f, a, b, -p.wide / 2), on(f, c, d, -p.wide / 2), [0, 0], [1, 0], [1, 3], [0, 3], grey(0.55), grey(0.55), grey(0.2), grey(0.2))
        timber(s, on(f, a, b + 0.3, 0.1), on(f, c, d + 0.3, 0.1), 0.7, 0.25, f.out, grey(1.2), r, { ends: false })
      }
      { const o = on(f, u0, 0); turned(s, [o[0], p.water - 1, o[2]], [[1.7, 0], [1.6, 3.4], [0.9, 4.6], [0.1, 5.4]], grey(0.95), { sides: 6 }) }
    }
    timber(s, on(f, 0, rise(0) + 1, 0.05), on(f, L / 2, rise(L / 2) + 1, 0.05), 0.4, 0.5, f.out, grey(1.2), r, { ends: false })
    timber(s, on(f, L / 2, rise(L / 2) + 1, 0.05), on(f, L, rise(L) + 1, 0.05), 0.4, 0.5, f.out, grey(1.2), r, { ends: false })
  }
  if (p.tower) {
    const o = add(add(A, right, L * 0.5), UP, p.deck)
    const half = p.wide / 2 + 0.6
    const D = cross(right, UP)
    for (const [out, rt] of [[D, right], [mul(D, -1), mul(right, -1)], [right, mul(D, -1)], [mul(right, -1), D]] as [P3, P3][]) {
      const f: Face = { o: add(o, out, half), right: rt, out }
      s.quad(on(f, -half, -1), on(f, half, -1), on(f, half, p.tower), on(f, -half, p.tower), [0, 0], [half * 2, 0], [half * 2, p.tower], [0, p.tower], grey(1))
      moulding(s, f, -half, half, p.tower - 0.6, 0.8, 0.5, grey(1.2))
      y.of("fairVoid").quad(on(f, -1.3, 0, 0.04), on(f, 1.3, 0, 0.04), on(f, 1.3, 4, 0.04), on(f, -1.3, 4, 0.04), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
      for (const v of [6.5, 10.2]) y.of("fairVoid").quad(on(f, -0.6, v, 0.04), on(f, 0.6, v, 0.04), on(f, 0.6, v + 1.9, 0.04), on(f, -0.6, v + 1.9, 0.04), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
      y.of("fairFarTiles").tri(on(f, -half - 0.5, p.tower + 0.1, 0.5), on(f, half + 0.5, p.tower + 0.1, 0.5), add(o, UP, p.tower + half * 2.6), [0, 0], [half * 2, 0], [half, half * 2.6], grey(1))
    }
  }
  y.pour()
})

export const QUAYSIDE = { quayFlags, quayWall, quayHouse, quayCrane, quayBollard, quayCargo, quayPlank, quayPostern, quaySteps, quayTown, quayKeep, quayRampart, quayTent, quayLamp, quayBridge }
