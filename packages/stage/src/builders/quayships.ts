import { z } from "zod"
import type { Rand } from "../kit/rng"
import { add, dye, grey, lerp, lerp3, mul, type P2, type P3, pole, sub, timber, turned, unit, UP } from "./fair"
import { defineBuilder, num, size, vec3 } from "./types"
import { held, hold, seen } from "./wild"
import { clamp01, cross, curve, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// The ships of Kordavos as Opus 5.6 builds them: gilded merchant galleons with carved sterns, high-prowed river boats, a
// lamplit barge and skiffs. Every hull is lofted from the same few lines. Local to a hull: bow toward +z, deck at 0.
// `as` keeps the solids of the part a hull stands in for. Dressed by asset-library/alternatives/quayside.ts.

const TAU = Math.PI * 2
const [X, Z]: P3[] = [[1, 0, 0], [0, 0, 1]]
const WHITE: P3 = [1, 1, 1]
const table = (t: P2[], x: number) => {
  if (x <= t[0][0]) return t[0][1]
  for (let i = 1; i < t.length; i++) if (x <= t[i][0]) { const f = (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return lerp(t[i - 1][1], t[i][1], f * f * (3 - 2 * f)) }
  return t[t.length - 1][1]
}
// A thin line with three sides: rigging is mostly this, and there is a great deal of it.
export function cord(s: Soup, a: P3, b: P3, r: number, sag = 0, tone: P3 = grey(1), parts = sag > 0.02 ? 8 : 1) {
  const along = unit(sub(b, a))
  const side = unit(cross(Math.abs(along[1]) > 0.95 ? X : UP, along))
  const out = cross(along, side)
  const at = (k: number) => add(lerp3(a, b, k / parts), UP, -sag * 4 * (k / parts) * (1 - k / parts))
  const L = Math.hypot(...sub(b, a))
  for (let k = 0; k < parts; k++) {
    const [p, q] = [at(k), at(k + 1)]
    for (let i = 0; i < 3; i++) {
      const [d, e] = [i, i + 1].map((j) => add(mul(side, Math.cos((j / 3) * TAU)), out, Math.sin((j / 3) * TAU)))
      const [v0, v1] = [(L * k) / parts, (L * (k + 1)) / parts]
      for (const [o, n, t] of [[p, d, [i * r * 2, v0]], [p, e, [(i + 1) * r * 2, v0]], [q, e, [(i + 1) * r * 2, v1]], [p, d, [i * r * 2, v0]], [q, e, [(i + 1) * r * 2, v1]], [q, d, [i * r * 2, v1]]] as [P3, P3, P2][]) s.vertex(add(o, n, r), n, t, tone)
    }
  }
}

// ── Hulls ────────────────────────────────────────────────────────────────────
interface Lines {
  // Half the length at the deck, the breadth at the deck from stern to stem, and the height of the rail.
  half: number
  beam: P2[]
  rail: P2[]
  // How far the stern leans out and the stem runs forward for each metre up, and how much more the higher it goes.
  stern: number
  stem: P2
  foot: number
  // How much the sides draw in above the deck.
  tumble: number
  // A bow that comes right round to the stem, so what is laid on it stands off it squarely all the way.
  round?: boolean
}
function lofted(l: Lines) {
  const z0 = (h: number) => -l.half - l.stern * Math.max(0, h) + 0.35 * Math.min(0.8, Math.max(0, -h))
  const z1 = (h: number) => l.half + l.stem[0] * h + (h > 0 ? l.stem[1] * h * h : 0)
  const rail = (t: number) => table(l.rail, t)
  const at = (t: number, h: number, side: number, off = 0): P3 => {
    const bow = step(0.66, 1, t)
    const full = h < -0.5 ? 1.05 - 0.055 * (-0.5 - h) ** 1.4 * (1 + bow * 2) : 1.05 - (h + 0.5) * lerp(l.tumble, -0.05, bow)
    if (l.round && off && t > 0.7) {
      const [dx, dz] = [((table(l.beam, t) - table(l.beam, t - 0.0008)) / 0.0008) * full, z1(h) - z0(h)]
      const k = off / Math.hypot(dx, dz)
      return [side * Math.max(0, table(l.beam, t) * full + dz * k), h, lerp(z0(h), z1(h), t) - dx * k]
    }
    return [side * Math.max(0, table(l.beam, t) * full + off), h, lerp(z0(h), z1(h), t)]
  }
  // Lines that sweep up at both ends, the way planks run: 0 at the foot, 1 at the rail.
  const high = (t: number, v: number) => lerp(l.foot + 0.75 * ((t - 0.42) / 0.58) ** 2 * (t > 0.42 ? 1 : 0.4), rail(t), v)
  return { at, rail, high, z0, z1, round: !!l.round }
}
type Hull = ReturnType<typeof lofted>
const stations = (n: number) => Array.from({ length: n + 1 }, (_, i) => { const f = i / n; return f < 0.72 ? f : lerp(0.72, 1, ((f - 0.72) / 0.28) ** 0.86) })

// Lapped planks from the foot to the rail, taking their colours from `paint` by the height they run at.
function planking(y: Yard, h: Hull, ts: number[], rows: number, r: Rand, paint: (v: number) => [string, P3], proud = 0.035, water = -1.58, gap?: (t: number, v: number, side: number) => boolean) {
  for (let n = 0; n < rows; n++) {
    const [v0, v1] = [n / rows, (n + 1) / rows]
    const [name, tone] = paint((v0 + v1) / 2)
    const s = y.of(name)
    const base = r(0.82, 1.16)
    const shift = r(0, 9)
    for (const side of [-1, 1]) {
      const lot = r(0, 9)
      for (let i = 0; i + 1 < ts.length; i++) {
        const [a, b] = [ts[i], ts[i + 1]]
        if (gap?.((a + b) / 2, (v0 + v1) / 2, side)) continue
        const [p, q, m, o] = [h.at(a, h.high(a, v0), side, proud * (h.round || a < 0.985 ? 1 : 0)), h.at(b, h.high(b, v0), side, proud * (h.round || b < 0.985 ? 1 : 0)), h.at(b, h.high(b, v1), side), h.at(a, h.high(a, v1), side)]
        const k = base * (0.9 + 0.2 * (Math.sin(Math.floor((i + lot) / 6) * 7.3 + n * 3) * 0.5 + 0.5))
        // Weed and wet at the waterline, bleached toward the rail.
        const wet = (z: number) => mul(tone, k * (z < water + 0.38 ? 0.45 : z < water + 0.68 ? 0.75 : 1))
        const [w0, w1] = [Math.hypot(...sub(o, p)), Math.hypot(...sub(m, q))]
        if (side > 0) s.quad(q, p, o, m, [0, q[2] + shift], [0, p[2] + shift], [w0, o[2] + shift], [w1, m[2] + shift], wet(q[1]), wet(p[1]), wet(o[1]), wet(m[1]))
        else s.quad(p, q, m, o, [0, p[2] + shift], [0, q[2] + shift], [w1, m[2] + shift], [w0, o[2] + shift], wet(p[1]), wet(q[1]), wet(m[1]), wet(o[1]))
        const [u, w] = [h.at(a, h.high(a, v0), side), h.at(b, h.high(b, v0), side)]
        if (side > 0) s.quad(w, u, p, q, [0, 0], [0, 0.3], [0.04, 0.3], [0.04, 0], mul(tone, 0.25))
        else s.quad(u, w, q, p, [0, 0], [0, 0.3], [0.04, 0.3], [0.04, 0], mul(tone, 0.25))
      }
    }
  }
}
// A strip laid on the hull along one of its lines: a wale, a moulding, or a painted or carved band `tall` high.
function strip(s: Soup, h: Hull, ts: number[], line: (t: number) => number, tall: number, out: number, tone: P3, flat = false) {
  for (const side of [-1, 1]) {
    let run = 0
    for (let i = 0; i + 1 < ts.length; i++) {
      const [a, b] = [ts[i], ts[i + 1]]
      const ring = (t: number): P3[] => { const m = line(t); const k = t > 0.985 && !h.round ? 0.012 : out; return [h.at(t, m, side, 0.01), h.at(t, m, side, k), h.at(t, m + tall, side, k), h.at(t, m + tall, side, 0.01)] }
      const [p, q] = [ring(a), ring(b)]
      const L = Math.hypot(...sub(q[1], p[1]))
      for (let k = 0; k < 3; k++) {
        const [u0, u1] = flat ? (k === 1 ? [0, 1] : [0, 0.03]) : [[0, out], [out, out + tall], [out + tall, 2 * out + tall]][k]
        const c = mul(tone, k === 0 ? 0.45 : k === 2 ? 1.15 : 1)
        // A picture runs along the strip with its height across it. Grain runs along v.
        const uv = (u: number, v: number): P2 => (flat ? [(side > 0 ? -v : v) / (2 * tall), u] : [u, v])
        if (side > 0) s.quad(q[k], p[k], p[k + 1], q[k + 1], uv(u0, run + L), uv(u0, run), uv(u1, run), uv(u1, run + L), c)
        else s.quad(p[k], q[k], q[k + 1], p[k + 1], uv(u0, run), uv(u0, run + L), uv(u1, run + L), uv(u1, run), c)
      }
      run += L
    }
  }
}
// The inside of the bulwark and the cap along it.
function bulwark(y: Yard, h: Hull, ts: number[], floor: (t: number) => number, r: Rand, tone: P3, cap: string, gap?: (t: number, v: number, side: number) => boolean) {
  const s = y.of("quayPlank")
  for (const side of [-1, 1])
    for (let i = 0; i + 1 < ts.length; i++) {
      const [a, b] = [ts[i], ts[i + 1]]
      if (gap?.((a + b) / 2, 1, side)) continue
      const [p, q, m, o] = [h.at(a, floor(a), side, -0.13), h.at(b, floor(b), side, -0.13), h.at(b, h.rail(b), side, -0.13), h.at(a, h.rail(a), side, -0.13)]
      if (side < 0) s.quad(q, p, o, m, [0, q[2]], [0, p[2]], [1, o[2]], [1, m[2]], mul(tone, 0.6), mul(tone, 0.6), tone, tone)
      else s.quad(p, q, m, o, [0, p[2]], [0, q[2]], [1, m[2]], [1, o[2]], mul(tone, 0.6), mul(tone, 0.6), tone, tone)
      const c = y.of(cap)
      const lift = (t: number, off: number): P3 => add(h.at(t, h.rail(t), side, off), UP, 0.07)
      const [e, f, g, k] = [lift(a, 0.09), lift(b, 0.09), lift(b, -0.2), lift(a, -0.2)]
      const w = mul(WHITE, r(0.9, 1.05))
      if (side < 0) c.quad(k, g, f, e, [0, k[2]], [0, g[2]], [0.3, f[2]], [0.3, e[2]], w)
      else c.quad(e, f, g, k, [0, e[2]], [0, f[2]], [0.3, g[2]], [0.3, k[2]], w)
      for (const [m1, m2, d] of [[e, f, 1], [k, g, -1]] as const) {
        const [n1, n2] = [add(m1, UP, -0.11), add(m2, UP, -0.11)]
        if (side * d > 0) c.quad(n2, n1, m1, m2, [0, n2[2]], [0, n1[2]], [0.11, m1[2]], [0.11, m2[2]], mul(w, 0.8))
        else c.quad(n1, n2, m2, m1, [0, n1[2]], [0, n2[2]], [0.11, m2[2]], [0.11, m1[2]], mul(w, 0.8))
      }
    }
}
// Boards fore and aft at one height, each cut where the side of the hull meets it.
function decking(s: Soup, h: Hull, level: number, t0: number, t1: number, r: Rand, wide = 0.26) {
  let most = 0
  for (let t = t0; t <= t1; t += 0.02) most = Math.max(most, h.at(t, level, 1, -0.1)[0])
  for (let x = -most + wide / 2; x < most; x += wide) {
    let [a, b] = [t0, t1]
    const reach = Math.abs(x) + wide * 0.3
    while (a < b && h.at(a, level, 1, -0.1)[0] < reach) a += 0.01
    while (b > a && h.at(b, level, 1, -0.1)[0] < reach) b -= h.round ? 0.002 : 0.01
    if (b - a < 0.03) continue
    const [p, q] = [h.at(a, level, 1)[2], h.at(b, level, 1)[2]]
    timber(s, [x, level - 0.03, p], [x, level - 0.03, q], wide - 0.012, 0.06, UP, grey(r(0.78, 1.14)), r)
  }
}

// ── What stands on them ──────────────────────────────────────────────────────
// A sail that hangs from its yard and bellies toward +z. `slack` lets its foot lift between the sheets.
function sail(y: Yard, o: P3, wide: P2, tall: number, belly: number, slack: number, tone: P3, seed: number, fine: number, spin: (d: P3) => P3, rent = false) {
  const [nu, nv] = fine > 1 ? (wide[1] > 13 ? [34, 22] : [22, 14]) : [10, 6]
  const at = (u: number, v: number): P3 => {
    const d = 1 - v
    const w = lerp(wide[1], wide[0], v)
    const x = (u - 0.5) * w
    const arch = slack * (1 - (2 * u - 1) ** 2) ** 0.8 * d ** 2.6
    const full = Math.sin(Math.min(1, d * 0.86 + 0.06) * Math.PI) ** 0.8 * (1 - Math.abs(2 * u - 1) ** 3 * 0.8)
    const ripple = 0.05 * Math.sin(u * 23 + seed) * (1 - v * 0.4) + 0.06 * Math.sin(d * 9 + u * 5 + seed)
    return add(o, spin([x * (1 - 0.13 * Math.sin(d * Math.PI)), -tall * d + arch, belly * full + ripple * d]))
  }
  const lot = (u: number, v: number): P2 => [(u - 0.5) * wide[1] + seed, v * tall]
  const hue = (u: number, v: number) => mul(tone, 0.94 + 0.08 * v + 0.03 * Math.sin(u * 30 + seed))
  if (rent) {
    // Ripped from the foot up along its seams, each cloth to its own height, its loose end narrowed and blown out.
    const cloths = Math.max(5, Math.round(wide[1] / 1.5))
    const cut = (i: number) => (i < 0 || i >= cloths ? 1 : 0.36 + 0.62 * Math.abs(Math.sin(i * 2.7 + seed)))
    for (let i = 0; i < cloths; i++) {
      const [own, whole] = [cut(i), Math.min(cut(i), cut(i - 1), cut(i + 1))]
      const mid = (i + 0.5) / cloths
      const torn = (u: number, v: number) => {
        const x = (i + u) / cloths
        const d = (1 - v) * own * (1 - 0.1 * Math.abs(Math.sin(u * 7 + i * 1.9)) - 0.05 * Math.abs(Math.sin(u * 19 + i)))
        const free = own - whole > 0.02 ? clamp01((d - whole) / (own - whole)) : 0
        return { x: lerp(x, mid + 0.25 * (Math.sin(i * 5 + seed) / cloths), 0.72 * free ** 1.6), d, free }
      }
      y.of("fairCanvas").sheet(fine > 1 ? 5 : 2, Math.max(4, Math.round(nv * own * 1.1)), (u, v) => { const q = torn(u, v); return add(at(q.x, 1 - q.d), spin([0, 0, 1]), q.free ** 1.5 * (0.5 + 0.35 * Math.sin(i * 3 + seed) + 0.2 * Math.sin(q.d * 14 + i))) }, (u, v) => lot((i + u) / cloths, 1 - torn(u, v).d), (u, v) => mul(hue((i + u) / cloths, v), 1 - 0.28 * (1 - v) ** 5))
    }
  } else y.of("fairCanvas").sheet(nu, nv, at, lot, hue)
  if (fine < 2 || rent) return
  // A hem of rope down each side and along the foot.
  for (const u of [0.004, 0.996]) tube(y.of("quayRope"), Array.from({ length: 13 }, (_, i) => at(u, i / 12)), 0.026, grey(0.9), { sides: 5 })
  tube(y.of("quayRope"), Array.from({ length: 21 }, (_, i) => at(i / 20, 0.003)), 0.026, grey(0.9), { sides: 5 })
}
// A sail gathered up to its yard in soft bundles.
function furled(y: Yard, o: P3, wide: number, girth: number, tone: P3, fine: number, spin: (d: P3) => P3) {
  const n = fine > 1 ? 40 : 14
  const pts = Array.from({ length: n + 1 }, (_, i): P3 => { const u = i / n - 0.5; return add(o, spin([u * wide, -girth * 0.75 - 0.12 * Math.cos(u * Math.PI) - 0.05 * Math.abs(Math.sin(u * 19)), 0.12])) })
  tube(y.of("fairCanvas"), pts, (f) => { const k = girth * (0.35 + 0.65 * Math.sin(f * Math.PI) ** 0.5) * (0.72 + 0.28 * Math.abs(Math.sin(f * 31))); return [k, k * 1.25] }, (f, a) => mul(tone, 0.8 + 0.2 * Math.sin(a * 3 + f * 40)), { sides: fine > 1 ? 10 : 6 })
  for (let i = 1; i < 10; i++) { const u = i / 10 - 0.5; turned(y.of("quayRope"), add(o, spin([u * wide, -girth * 0.7, 0.12])), [[girth * 1.0, -0.02], [girth * 1.08, 0], [girth, 0.02]], grey(0.8), { axis: unit(spin(X)), sides: fine > 1 ? 9 : 5, squash: 1.2 }) }
}
const spar = (y: Yard, a: P3, b: P3, thick: number, r: Rand, fine: number) => {
  const mid = lerp3(a, b, 0.5)
  for (const e of [a, b]) pole(y.of("quaySpar"), mid, e, thick, thick * 0.5, grey(r(0.85, 1.05)), r, { sides: fine > 1 ? 8 : 5, crook: 0, knots: false })
}
function pennon(y: Yard, o: P3, long: number, tall: number, colours: [P3, P3], seed: number) {
  y.of("fairDrape").sheet(26, 3, (u, v) => {
    const h = tall * (1 - 0.72 * u)
    return add(o, [0.1 * Math.sin(u * 11 + seed) * u * long * 0.35, (v - 0.5) * h - u * u * long * 0.16 + 0.12 * Math.sin(u * 8 + seed) * u, u * long * 0.94])
  }, (u, v) => [u * long, v * tall], (_u, v) => (v > 0.34 && v < 0.67 ? colours[1] : colours[0]))
}
// Ropes from a masthead down to the ship's side, with a ladder of thin line across them.
function shrouds(s: Soup, top: P3, feet: P3[], fine: number, tone = 1, thin = 1) {
  for (const f of feet) cord(s, top, f, 0.018 * thin, 0, grey(tone))
  if (fine < 2) return
  const L = top[1] - feet[0][1]
  for (let k = 1; k * 0.42 < L * 0.9; k++) { const f = 1 - (k * 0.42) / L; for (let i = 0; i + 1 < feet.length; i++) cord(s, lerp3(top, feet[i], f), lerp3(top, feet[i + 1], f), 0.008 * thin, 0, grey(tone * 0.9)) }
}

// A big ship's lantern: six panes under a gilded crown.
function sternLight(y: Yard, o: P3, k: number, lit: number, r: Rand, foot?: P3, fine = 2) {
  const g = y.of("quayGilt")
  if (foot) {
    const [a, b] = [add(foot, UP, -0.12), add(o, UP, -0.1 * k)]
    tube(g, curve([a, [a[0], lerp(a[1], b[1], 0.35), a[2] - 0.05], [b[0], lerp(a[1], b[1], 0.6), b[2] - 0.12 * k], b], 14), (f) => 0.075 * k * (1 - 0.45 * f), grey(0.9), { sides: fine ? 8 : 5 })
    if (fine) for (const e of [-1, 1]) volute(g, add(a, [e * 0.16 * k, 0.2 * k, -0.03]), [e, 0, 0], UP, [0, 0, -1], 0.15 * k, 0.035 * k)
    turned(g, a, [[0.17 * k, 0], [0.2 * k, 0.06], [0.1 * k, 0.16], [0.12 * k, 0.22]], grey(1), { sides: 10 })
  } else tube(y.of("quayIron"), curve([add(o, [0, -0.75 * k, 0.55 * k]), add(o, [0, -0.6 * k, 0.05 * k]), add(o, [0, -0.1 * k, 0])], 8), 0.035 * k, grey(1), { sides: 6 })
  turned(g, o, [[0.05 * k, -0.12 * k], [0.12 * k, -0.06 * k], [0.24 * k, 0], [0.27 * k, 0.04 * k], [0.22 * k, 0.07 * k]], grey(1), { sides: 12 })
  turned(y.of(lit ? "quayLit" : "quayHorn"), o, [[0.2 * k, 0.07 * k], [0.3 * k, 0.62 * k]], grey(1), { sides: 6 })
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; timber(g, add(o, [Math.cos(a) * 0.205 * k, 0.05 * k, Math.sin(a) * 0.205 * k]), add(o, [Math.cos(a) * 0.31 * k, 0.64 * k, Math.sin(a) * 0.31 * k]), 0.04 * k, 0.04 * k, [Math.cos(a), 0, Math.sin(a)], grey(1), r, { back: true }) }
  turned(g, add(o, UP, 0.62 * k), [[0.35 * k, 0], [0.37 * k, 0.04 * k], [0.3 * k, 0.09 * k], [0.27 * k, 0.2 * k], [0.12 * k, 0.34 * k], [0.07 * k, 0.4 * k], [0.09 * k, 0.45 * k], [0.02 * k, 0.56 * k]], (f, a) => grey(0.85 + 0.2 * Math.sin(a * TAU * 6) + f * 0.1), { sides: 12 })
  if (lit) turned(y.of("quayFlame"), add(o, UP, 0.2 * k), [[0.001, 0], [0.08 * k, 0.1 * k], [0.05 * k, 0.24 * k], [0.001, 0.38 * k]], grey(1), { sides: 8 })
}
// A round-headed light in a carved frame. `right` runs along the wall it sits in and `up` leans with it.
function lightAt(y: Yard, o: P3, right: P3, out: P3, w: number, tall: number, r: Rand, fine: number, lit = false, up: P3 = UP) {
  const at = (u: number, v: number, q = 0): P3 => add(add(add(o, right, u), up, v), out, q)
  const n = fine > 1 ? 8 : 4
  const rim: P2[] = [[-w / 2, 0], [w / 2, 0], ...Array.from({ length: n + 1 }, (_, i): P2 => [Math.cos((i / n) * Math.PI) * (w / 2), tall - w / 2 + Math.sin((i / n) * Math.PI) * (w / 2)])]
  const g = y.of(lit ? "quayLit" : "fairGlass")
  const seed: P3 = lit ? WHITE : [r(0, 1), r(0, 1), r(0, 1)]
  for (let i = 1; i + 1 < rim.length; i++) g.tri(at(...rim[0], 0.02), at(...rim[i], 0.02), at(...rim[i + 1], 0.02), [rim[0][0] + w / 2, rim[0][1]], [rim[i][0] + w / 2, rim[i][1]], [rim[i + 1][0] + w / 2, rim[i + 1][1]], seed)
  const gilt = y.of("quayGilt")
  for (let i = 1; i < rim.length; i++) { const [a, b] = [rim[i], rim[(i + 1) % rim.length]]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.01) timber(gilt, at(...a, 0.06), at(...b, 0.06), 0.09, 0.12, out, grey(r(0.85, 1.05)), r, { back: true }) }
  timber(gilt, at(-w / 2 - 0.1, -0.05, 0.08), at(w / 2 + 0.1, -0.05, 0.08), 0.1, 0.2, out, grey(1), r, { back: true })
  if (fine < 2) return
  timber(y.of("quayOak"), at(0, 0, 0.05), at(0, tall, 0.05), 0.04, 0.05, out, grey(0.7), r, { ends: false })
  for (let v = 0.36; v < tall - 0.2; v += 0.36) timber(y.of("quayOak"), at(-w / 2, v, 0.05), at(w / 2, v, 0.05), 0.03, 0.05, out, grey(0.7), r, { ends: false })
}
// A volute: a scroll that winds in on itself, standing proud of what it is fixed to.
function volute(s: Soup, o: P3, right: P3, up: P3, out: P3, R: number, thick: number, turns = 1.6, tone: P3 = WHITE) {
  const n = 34
  const pts = Array.from({ length: n + 1 }, (_, i): P3 => { const f = i / n; const a = f * turns * TAU; const q = R * (1 - f) ** 1.1 + thick * 0.3; return add(add(add(o, right, Math.cos(a) * q), up, Math.sin(a) * q), out, thick * 0.8 * f) })
  tube(s, pts, (f) => thick * (1 - 0.45 * f), tone, { sides: 7 })
  turned(s, add(o, out, thick * 0.8), [[thick * 1.1, -thick * 0.5], [thick * 1.2, thick * 0.4], [thick * 0.7, thick * 1.1], [0.002, thick * 1.3]], tone, { axis: out, sides: 9 })
}

// The carved stern: a gallery over the counter, two tiers of lights, and a crest with the sun of Kordavos on it.
function sternwork(y: Yard, h: Hull, top: number, r: Rand, fine: number, lit: boolean) {
  const gilt = y.of("quayGilt")
  // Drawn for a stern six metres high. A taller one has the same work, stretched.
  const K = Math.max(1, top / 6)
  top /= K
  const half = (v: number) => h.at(0, v * K, 1)[0]
  const z0 = (v: number) => h.z0(v * K)
  // The face itself, bowed out a little across.
  const face = (u: number, v: number, q = 0): P3 => [u * half(v), v * K, z0(v) - 0.3 * (1 - u * u) - q]
  const crest = (u: number) => top + 0.95 * Math.cos(u * 1.25) - 0.3
  // The stern leans out over the water, and all that is set in it leans the same.
  const lean = unit([0, 1, z0(3) - z0(2)])
  const levels = [h.high(0, 0) / K, -1, -0.4, 0.1, 0.55, 1.25, 1.75]
  for (let i = 0; i + 1 < levels.length; i++)
    for (let k = 0; k < 8; k++) {
      const [u0, u1] = [1 - k / 4, 1 - (k + 1) / 4]
      const [a, b] = [levels[i], levels[i + 1]]
      y.of(i > 4 ? "quayBand" : "quayHull").quad(face(u0, a), face(u1, a), face(u1, b), face(u0, b), [a, u0 * 3], [a, u1 * 3], [b, u1 * 3], [b, u0 * 3], grey(a < -0.9 ? 0.5 : r(0.8, 1.1)))
    }
  const panel = y.of("quayPaint")
  for (let k = 0; k < 10; k++) {
    const [u0, u1] = [1 - k / 5, 1 - (k + 1) / 5]
    for (const [a, b] of [[1.75, 3.1], [3.1, 4.5]]) panel.quad(face(u0, a), face(u1, a), face(u1, b), face(u0, b), [a, u0 * 3], [a, u1 * 3], [b, u1 * 3], [b, u0 * 3], grey(r(0.9, 1.05)))
    panel.quad(face(u0, 4.5), face(u1, 4.5), face(u1, crest(u1)), face(u0, crest(u0)), [4.5, u0 * 3], [4.5, u1 * 3], [crest(u1), u1 * 3], [crest(u0), u0 * 3], WHITE)
  }
  // Acanthus in the crest over the upper lights, and under the gallery.
  const leafy = y.of("quayRelief")
  for (let k = 0; k < 16; k++) {
    const [u0, u1] = [1 - k / 8, 1 - (k + 1) / 8]
    const at = (u: number, f: number): [P3, P2] => { const v = lerp(5.62, crest(u), f); return [face(u, v, 0.045), [((1 - u) * half(5)) / 2.2, f * 0.98 + 0.01]] }
    const c = [at(u0, 0), at(u1, 0), at(u1, 1), at(u0, 1)]
    leafy.quad(c[0][0], c[1][0], c[2][0], c[3][0], c[0][1], c[1][1], c[2][1], c[3][1], WHITE)
  }
  // Bands of carving right across, with a moulding above and below each.
  const carved = (v: number, tall: number, q: number) => {
    const s = y.of("quayCarving")
    for (let k = 0; k < 10; k++) {
      const [u0, u1] = [1 - k / 5, 1 - (k + 1) / 5]
      const run = (u: number) => ((1 - u) * half(v)) / (2 * tall)
      s.quad(face(u0, v, q), face(u1, v, q), face(u1, v + tall, q), face(u0, v + tall, q), [run(u0), 0], [run(u1), 0], [run(u1), 1], [run(u0), 1], WHITE)
      for (const e of [v, v + tall]) timber(gilt, face(u0, e, q + 0.02), face(u1, e, q + 0.02), 0.09, 0.14, [0, 0, -1], grey(1), r, { back: true, ends: false })
    }
  }
  carved(0.55, 0.62, 0.08)
  carved(3.72, 0.55, 0.12)
  // The gallery: a floor on carved brackets, turned balusters and a gilded rail.
  const deep = 0.72
  const lip = (u: number, v: number): P3 => { const p = face(u, 1.75); return [p[0] * 1.08, v * K, p[2] - deep * (0.55 + 0.45 * (1 - u * u))] }
  const N = fine > 1 ? 24 : 10
  for (let k = 0; k < N; k++) {
    const [u0, u1] = [1 - (2 * k) / N, 1 - (2 * (k + 1)) / N]
    const [a, b] = [face(u0, 1.75), face(u1, 1.75)]
    const [c, d] = [lip(u1, 1.75), lip(u0, 1.75)]
    y.of("quayPlank").quad(add(a, UP, 0.05), add(d, UP, 0.05), add(c, UP, 0.05), add(b, UP, 0.05), [0, a[0]], [1, a[0]], [1, b[0]], [0, b[0]], grey(1))
    y.of("quayPlank").quad(add(b, UP, -0.09), add(c, UP, -0.09), add(d, UP, -0.09), add(a, UP, -0.09), [0, b[0]], [1, b[0]], [1, a[0]], [0, a[0]], grey(0.5))
    timber(gilt, lip(u0, 1.73), lip(u1, 1.73), 0.2, 0.1, [0, 0, -1], grey(1), r, { back: true, ends: false })
    timber(gilt, lip(u0, 2.55), lip(u1, 2.55), 0.09, 0.13, [0, 0, -1], grey(1.05), r, { back: true, ends: false })
    turned(gilt, lip((u0 + u1) / 2, 1.83), [[0.05, 0], [0.05, 0.05], [0.028, 0.09], [0.065, 0.26], [0.03, 0.44], [0.05, 0.6], [0.045, 0.68]], grey(1), { sides: fine > 1 ? 8 : 5 })
  }
  for (const u of [-0.92, -0.46, 0, 0.46, 0.92]) {
    const a = face(u, 0.62, 0.05)
    tube(gilt, curve([add(a, UP, 0), add(a, [0, 0.3, -0.18]), add(a, [0, 0.72, -0.28]), add(lip(u, 1.62), [0, 0, 0.12])], 10), (f) => [(0.13 + 0.05 * f) * (1 - step(0.8, 1, f) * 0.7), (0.09 + 0.12 * f) * (1 - step(0.8, 1, f) * 0.8)], grey(0.95), { sides: fine ? 8 : 5, across: X })
    if (fine) turned(gilt, add(a, [0, 0.72, -0.4]), [[0.02, -0.16], [0.12, -0.08], [0.15, 0.02], [0.1, 0.14], [0.02, 0.18]], grey(1.1), { sides: 9 })
  }
  // Lights on both floors between half columns.
  for (const [v, tall, count] of [[1.98, 1.42, 5], [4.42, 1.05, 3]] as const) {
    const wide = (half(v) * 2 * (count === 5 ? 0.92 : 0.66)) / count
    for (let i = 0; i < count; i++) {
      const u = ((i + 0.5) / count - 0.5) * 2 * (count === 5 ? 0.92 : 0.66)
      lightAt(y, face(-u, v, 0.06), [-1, 0, 0], [0, 0, -1], wide * 0.62, tall, r, fine, lit, lean)
    }
    for (let i = 0; i <= count; i++) {
      const u = (i / count - 0.5) * 2 * (count === 5 ? 0.92 : 0.66)
      const foot = face(u, v - 0.18, 0.1)
      turned(gilt, foot, [[0.12, 0], [0.12, 0.08], [0.075, 0.13], [0.09, tall * 0.4], [0.07, tall + 0.05], [0.12, tall + 0.12], [0.13, tall + 0.22]], (f, a) => grey(0.86 + 0.16 * Math.sin(a * TAU * 7) + 0.06 * f), { axis: lean, sides: fine > 1 ? 12 : 6 })
    }
  }
  // Figures at the corners, holding up the crest.
  for (const k of [-1, 1]) {
    const o = face(k, 1.8, 0.05)
    turned(gilt, o, [[0.2, 0], [0.2, 0.12], [0.12, 0.2], [0.17, 0.55], [0.2, 0.95], [0.13, 1.25], [0.23, 1.55], [0.21, 1.85], [0.08, 2.02], [0.14, 2.14], [0.15, 2.3], [0.07, 2.42], [0.2, 2.52], [0.23, 2.7]], (f, a) => grey(0.8 + 0.25 * Math.sin(a * TAU * 5 + f * 9)), { axis: lean, sides: fine ? 12 : 6, lobes: 5, depth: 0.16 })
    if (fine) volute(gilt, face(k * 0.84, crest(k * 0.84) - 0.52, 0.1), [k, 0, 0], UP, [0, 0, -1], 0.5, 0.075)
  }
  for (let k = 0; k < 16; k++) { const [u0, u1] = [1 - k / 8, 1 - (k + 1) / 8]; timber(gilt, face(u0, crest(u0), 0.04), face(u1, crest(u1), 0.04), 0.17, 0.3, UP, grey(1), r, { back: true, ends: false }) }
  // The sun over the city, its rays long and short.
  const sun = face(0, crest(0) - 0.5, 0.14)
  turned(gilt, sun, [[0.36, 0], [0.38, 0.06], [0.3, 0.1], [0.26, 0.15], [0.002, 0.22]], grey(1.15), { axis: [0, 0, -1], sides: 20 })
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU
    const long = i % 2 ? 0.56 : 0.82
    const d: P3 = [Math.cos(a), Math.sin(a), 0]
    const w: P3 = [-Math.sin(a) * 0.075, Math.cos(a) * 0.075, 0]
    const [p, q, t, m] = [add(add(sun, d, 0.36), w), sub(add(sun, d, 0.36), w), add(sun, d, long), add(add(sun, d, 0.4), Z, -0.09)]
    gilt.tri(q, p, m, [0, 0], [0.1, 0], [0, 0.1], grey(1)); gilt.tri(p, t, m, [0, 0], [0.1, 0], [0, 0.1], grey(1.1)); gilt.tri(t, q, m, [0, 0], [0.1, 0], [0, 0.1], grey(0.9))
  }
  for (const [u, k] of [[0, 1.5], [-0.72, 1.15], [0.72, 1.15]]) sternLight(y, add(face(u, crest(u)), [0, 0.95 * k, -0.35]), k, lit ? 1 : 0, r, face(u, crest(u)), fine)
  // The rudder on its irons.
  const post = y.of("quayHull")
  timber(post, [0, -2.4, z0(-1) - 0.75], [0, 0.5, z0(0) - 0.72], 0.16, 0.62, X, grey(0.7), r, { back: true })
  for (const v of [-0.75, -0.1]) timber(y.of("quayIron"), [0, v, z0(v) - 0.05], [0, v, z0(v) - 1], 0.09, 0.24, UP, grey(1), r, { back: true })
}

// A little closed balcony on the quarter, with a dome on it.
function quarter(y: Yard, h: Hull, side: number, r: Rand, fine: number, lit: boolean) {
  const o: P3 = [side * (h.at(0.055, 2.2, 1)[0] - 0.12), 0, h.at(0.055, 2.2, 1)[2]]
  const gilt = y.of("quayGilt")
  turned(gilt, add(o, UP, 0.55), [[0.02, 0], [0.12, 0.05], [0.2, 0.3], [0.5, 0.75], [0.76, 1.05], [0.8, 1.15], [0.74, 1.22]], (f, a) => grey(0.82 + 0.2 * Math.sin(a * TAU * 8) + 0.05 * f), { sides: 16 })
  turned(y.of("quayPaint"), add(o, UP, 1.75), [[0.72, 0], [0.7, 1.75]], grey(1), { sides: 16 })
  for (const a of [-0.75, 0, 0.75]) { const d: P3 = [side * Math.cos(a), 0, Math.sin(a)]; lightAt(y, add(add(o, UP, 2.05), d, 0.7), unit(cross(UP, d)), d, 0.38, 1.15, r, Math.min(fine, 1), lit) }
  turned(gilt, add(o, UP, 3.45), [[0.72, 0], [0.86, 0.06], [0.86, 0.14], [0.76, 0.2], [0.68, 0.5], [0.42, 0.85], [0.14, 1.05], [0.08, 1.2], [0.12, 1.3], [0.02, 1.48]], (f, a) => grey(0.82 + 0.2 * Math.sin(a * TAU * 8) + 0.05 * f), { sides: 16 })
}
// The prow: a tall stem that leans out over the water and curls back on itself, gilded, with rails sweeping up to it.
function prow(y: Yard, h: Hull, from: number, tall: number, reach: number, fine: number, deep = -2.2) {
  const gilt = y.of("quayGilt")
  const high = deep < -3
  const base: P3[] = (high ? [deep, deep * 0.6, deep * 0.25, 0, from * 0.35, from * 0.7, from] : [-2.2, -1, 0, from * 0.5, from]).map((v): P3 => [0, v, h.z1(v) - 0.02])
  tube(y.of("quayOak"), curve(base, high ? 24 : 12), (f) => (high ? [0.2, 0.36] : [0.13, 0.24 - f * 0.05]), grey(0.85), { sides: 8, across: X })
  if (high) {
    // A great carved stem over the oak, with leaves up its cheeks.
    const stem = curve([-1.6, 0, from * 0.35, from * 0.7, from].map((v): P3 => [0, v, h.z1(v) + 0.1]), 30)
    if (h.round) {
      tube(y.of("quayOak"), stem, (f) => [0.17, 0.3 + 0.08 * f], grey(0.8), { sides: 10, across: X })
      // Gilded cords down both edges of it, and beads between.
      for (const side of [-1, 1]) tube(gilt, stem.map((o) => add(o, [side * 0.15, 0.02, 0.16])), 0.05, (f) => grey(0.8 + 0.2 * Math.sin(f * 420)), { sides: 7 })
      for (let i = 1; i < 30; i++) { const o = lerp3(stem[i - 1], stem[i], 0.5); turned(gilt, add(o, [0, 0, 0.28 + 0.08 * (i / 30)]), [[0.07, 0], [0.055, 0.04], [0.001, 0.06]], grey(0.9), { axis: unit([0, -0.35, 1]), sides: 9 }) }
    } else tube(gilt, stem, (f) => [0.23 + 0.05 * Math.sin(f * 40) ** 2, 0.34 + 0.1 * f], (f, a) => grey(0.72 + 0.2 * Math.sin(a * 3) + 0.14 * Math.sin(f * 90)), { sides: 10, across: X })
    for (const side of [-1, 1]) for (let i = 3; i < 29; i += 2) { const [p, q] = [stem[i], stem[i + 1]]; const t = unit(sub(q, p)); const back = unit(cross(X, t)); const o = add(p, [side * 0.2, 0, 0]); tube(gilt, curve([o, add(add(o, back, -0.3), t, 0.16), add(add(add(o, back, -0.62), t, 0.5), X, side * 0.1), add(add(add(o, back, -0.6), t, 0.78), X, side * 0.05)], 7), (f) => [0.1 * (1 - f) + 0.015, 0.075 * (1 - f) + 0.012], (f) => grey(0.8 + 0.3 * f), { sides: 6, across: X }) }
  }
  const root = base[base.length - 1]
  const at = (dz: number, dy: number): P3 => add(root, [0, dy, dz])
  const R = reach * 0.3
  const neck = curve([add(root, [0, -0.5, -0.25]), root, at(reach * 0.42, tall * 0.34), at(reach * 0.78, tall * 0.7), at(reach, tall * 0.98)], 18)
  if (h.round) {
    // Her neck runs up to a point and carries the star she is named for.
    tube(gilt, neck, (f) => [lerp(0.19, 0.07, f), lerp(0.36, 0.09, f ** 0.8)], (f, a) => grey(0.84 + 0.16 * Math.sin(a * 2) + 0.08 * Math.sin(f * 60)), { sides: 10, across: X })
    for (const f of [5, 9, 13, 17]) { const q = lerp(0.3, 0.15, f / 18); turned(gilt, neck[f], [[q * 0.6, -0.07], [q, -0.03], [q, 0.03], [q * 0.6, 0.07]], grey(1.05), { axis: unit(sub(neck[f + 1], neck[f - 1])), sides: 12 }) }
    const star = add(neck[18], unit(sub(neck[18], neck[16])), 0.5)
    turned(gilt, add(star, UP, -0.13), [[0.001, 0], [0.1, 0.03], [0.14, 0.13], [0.1, 0.23], [0.001, 0.26]], grey(1.1), { sides: 12 })
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU
      const long = i % 4 === 0 ? 0.92 : i % 2 === 0 ? 0.62 : 0.34
      tube(gilt, [star, add(star, [Math.sin(a) * 0.5 * long, Math.cos(a) * long, -Math.sin(a) * 0.866 * long])], (f) => 0.085 * (1 - f) + 0.003, (f) => grey(0.85 + 0.35 * f), { sides: 4 })
    }
  }
  const hub: P3 = [0, neck[18][1] + R * 0.12, neck[18][2] - R]
  const curl = Array.from({ length: 26 }, (_, i): P3 => { const f = (i + 1) / 26; const a = 0.05 + f * 1.55 * TAU; const q = R * (1 - f * 0.86); return [0, hub[1] + Math.sin(a) * q, hub[2] + Math.cos(a) * q] })
  if (!h.round) tube(gilt, [...neck, ...curl], (f) => [lerp(0.17, 0.075, f), lerp(0.3, 0.07, f ** 0.8)], (f, a) => grey(0.84 + 0.16 * Math.sin(a * 2) + 0.08 * Math.sin(f * 60)), { sides: fine > 1 ? 10 : 7, across: X })
  if (!h.round) turned(gilt, hub, [[0.02, -0.14], [0.12, -0.08], [0.14, 0.08], [0.02, 0.14]], grey(1.1), { axis: X, sides: 10 })
  // Leaves standing along the back of the neck.
  if (fine > 0 && !h.round) for (let i = 2; i < 17; i += 2) { const [p, q] = [neck[i], neck[i + 1]]; const t = unit(sub(q, p)); const back = unit(cross(X, t)); tube(gilt, curve([p, add(add(p, back, 0.42), t, 0.12), add(add(p, back, 0.62), t, 0.5)], 5), (f) => [0.085 * (1 - f) + 0.012, 0.05 * (1 - f) + 0.01], grey(1), { sides: 5, across: X }) }
  if (h.round) {
    // Rails that hug the bow and sweep up into the neck, with a turned drop where each begins.
    for (const side of [-1, 1]) for (const [v0, v1, top, thick] of [[0.62, 0.9, 0.12, 0.09], [0.84, 0.985, 0.4, 0.075]]) {
      const on = Array.from({ length: 12 }, (_, i): P3 => { const f = i / 11; const t = 0.7 + 0.3 * Math.sin((0.5 + 0.46 * f) * (Math.PI / 2)) ** (1 / 1.3); return h.at(t, h.high(t, lerp(v0, v1, f ** 1.6)), side, 0.06) })
      tube(gilt, curve([...on, add(lerp3(root, at(reach * 0.42, tall * 0.34), top), X, side * 0.14)], 34), (f) => thick * (0.55 + 0.45 * Math.min(1, f * 5)), (f, a) => grey(0.84 + 0.16 * Math.sin(a * 2) + 0.08 * Math.sin(f * 110)), { sides: 8 })
      turned(gilt, on[0], [[0.02, -0.08], [0.1, -0.03], [0.125, 0.03], [0.08, 0.08], [0.02, 0.11]], grey(1), { axis: [side, 0, 0.2], sides: 12 })
    }
    return
  }
  for (const side of [-1, 1]) for (const [t, v, top] of [[0.86, 0.62, 0.3], [0.88, 0.84, 0.72]]) {
    const a = h.at(t, h.high(t, v), side, 0.06)
    const b = h.at(0.96, h.high(0.96, v), side, 0.08)
    tube(gilt, curve([a, b, add(lerp3(root, at(reach * 0.5, tall * 0.4), top), X, side * 0.12)], 12), 0.075, grey(0.95), { sides: 6 })
  }
}

// ── A sea-going ship ─────────────────────────────────────────────────────────
const mast = z.object({ z: num(-20, 20), tall: size(40), sails: z.enum(["square", "torn", "lateen", "furled", "bare"]).default("square"), yard: num(1, 12).default(4.6), low: num(1, 12).default(3.6) }).strict()
export const quayShip = defineBuilder(
  z
    .object({
      as: held,
      length: size(60),
      beam: size(14),
      // How high the side stands at the waist, over the after cabin and at the bow, above a deck at 0.
      waist: num(0.3, 3).default(1.1),
      aft: num(0.5, 8).default(4.9),
      aftLong: num(0, 0.5).default(0.215),
      fore: num(0.5, 6).default(3.2),
      prow: z.tuple([num(0, 8), num(0, 8)]).default([3.4, 2.6]),
      // How far the yards are swung round, in degrees.
      brace: num(-60, 60).default(0),
      carved: z.boolean().default(true),
      masts: z.array(mast).max(4).default([]),
      fine: z.number().int().min(0).max(2).default(2),
      hull: z.string().max(12).default("#ffffff"),
      sail: z.string().max(12).default("#ecd6a8"),
      flag: z.tuple([z.string(), z.string()]).default(["#b4571c", "#dcc79c"]),
      foot: num(-10, -0.5).default(-2.6),
      lit: z.boolean().default(false),
      // Where the water stands on her side, below the deck.
      water: num(-9, 0).default(-1.58),
      // How far the bowsprit runs on past the bow and how high, in shares of her length.
      sprit: z.tuple([num(0, 0.5), num(0, 0.5)]).default([0.27, 0.17]),
      // How much higher her side sweeps at the very stem.
      sheer: num(0, 8).default(0),
      // A gap in the rail on the +x side, from one z to another, and boards left out of the deck between two others.
      gangway: z.tuple([num(-30, 30), num(-30, 30)]).optional(),
      open: z.tuple([num(-30, 30), num(-30, 30)]).optional(),
    })
    .strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    const y = new Yard(ctx)
    const web = new Yard(seen(ctx))
    const r = ctx.rand
    const H = p.length / 2
    const B = p.beam / 2
    const { fine } = p
    // A ship half as big again as the river's traders carries more planks, more carving and finer sails.
    const big = Math.max(1, (p.waist - p.foot) / 3.9)
    // Seen from close under her bow, she comes round to the stem in an even curve.
    const round = big > 1.3 && fine > 1
    const bend = (n: number) => Array.from({ length: n }, (_, i) => { const a = ((i + 1) / n) * (Math.PI / 2); return [0.7 + 0.3 * Math.sin(a) ** (1 / 1.3), Math.cos(a) ** 1.4] as P2 })
    const bluff: P2[] = [[0, 0.86], [0.05, 0.98], [0.11, 1], [0.7, 1], ...(round ? [...bend(24).slice(0, -1), [1, 0] as P2] : ([[0.77, 0.985], [0.837, 0.935], [0.888, 0.845], [0.931, 0.71], [0.965, 0.545], [0.987, 0.345], [0.997, 0.12], [1, 0]] as P2[]))]
    const along = round ? [...stations(60).filter((t) => t < 0.7), ...bend(24).map(([t]) => t)] : stations([16, 30, 60][fine])
    const cut = p.aftLong
    // Her side rises to a great bow in one line, slowly along the waist and steeply at the stem.
    const rise = (t: number) => p.waist + (p.fore + p.sheer - p.waist) * (0.55 * Math.max(0, (t - 0.55) / 0.45) ** 2.2 + 0.45 * (t > 0.7 ? Math.asin(Math.min(1, ((t - 0.7) / 0.3) ** 1.3)) / (Math.PI / 2) : 0) ** 3)
    const h = lofted({
      half: H, beam: bluff.map(([t, k]): P2 => [t, k * B]), stern: 0.2, stem: [0.42, 0.05], foot: p.foot, tumble: 0.036, round,
      rail: [[0, p.aft + 1.1], [cut, p.aft], [cut + 0.03, p.waist + 1.2], [cut + 0.13, p.waist], ...(round ? [0.55, 0.6, 0.65, 0.7, ...bend(24).slice(0, -1).map(([t]) => t), 1].map((t): P2 => [t, rise(t)]) : ([[0.7, p.waist], [0.84, lerp(p.waist, p.fore, 0.55)], ...(p.sheer ? [[0.925, p.fore + p.sheer * 0.3]] : []), [1, p.fore + p.sheer]] as P2[]))],
    })
    const gate = p.gangway && p.gangway.map((v) => (v + H) / (2 * H))
    const ts = gate ? [...along.filter((t) => gate.every((g) => Math.abs(t - g) > 0.004)), ...gate].sort((a, b) => a - b) : along
    const gap = gate && ((t: number, v: number, side: number) => side > 0 && t > gate[0] && t < gate[1] && h.high(t, v) > 0)
    const tone = dye(p.hull)
    planking(y, h, ts, Math.round([7, 11, 19][fine] * Math.min(2, big)), r, (v) => (v < 0.3 ? ["quayTar", grey(1)] : v > 0.86 && p.carved ? ["quayPaint", WHITE] : ["quayHull", tone]), fine ? 0.035 : 0.02, p.water, gap)
    const oak = y.of("quayOak")
    if (round) {
      // Three heavy wales, each with a gilded edge above it.
      for (const [v, tall, out] of [[0.36, 0.36, 0.24], [0.475, 0.32, 0.21], [0.585, 0.28, 0.18]]) {
        strip(oak, h, ts, (t) => h.high(t, v), tall, out, grey(0.62))
        strip(y.of("quayGilt"), h, ts, (t) => h.high(t, v) + tall - 0.02, 0.07, out + 0.03, grey(0.9))
      }
    } else {
      strip(oak, h, ts, (t) => h.high(t, 0.36), 0.17, 0.13, grey(0.75))
      strip(oak, h, ts, (t) => h.high(t, 0.55), 0.14, 0.11, grey(0.85))
    }
    if (p.carved) {
      const [belt, wide] = big > 1.3 ? [0.71, 0.85] : [0.62, 0.5]
      strip(y.of("quayCarving"), h, ts, (t) => h.high(t, belt), wide, 0.055, WHITE, true)
      strip(y.of("quayGilt"), h, ts, (t) => h.high(t, belt) - 0.05, 0.07, 0.1, grey(1))
      strip(y.of("quayGilt"), h, ts, (t) => h.high(t, belt) + wide - 0.02, 0.07, 0.1, grey(1))
      // Leaves and stems over the whole of the upper works, aft and at the bow.
      if (fine) for (const run of [ts.filter((t) => t <= cut + 0.02), ts.filter((t) => t >= 0.74 && (round || t < 0.99))]) {
        const foot = (t: number) => Math.max(h.high(t, belt) + wide + 0.08, h.rail(t) - (t < 0.5 ? 2.2 : 1.5) * Math.min(1.7, big))
        const tall = (t: number) => Math.max(0.05, h.rail(t) - 0.1 - foot(t))
        const tiers = big > 1.3 ? 2 : 1
        // Measured round the bow, where going forward along the keel gets nowhere.
        const gone = new Map<number, number>()
        run.reduce((sum, t, i) => { const d = i ? sum + Math.hypot(...sub(h.at(t, foot(t), 1), h.at(run[i - 1], foot(t), 1))) : 0; gone.set(t, d); return d }, 0)
        for (let i = 0; i + 1 < run.length; i++) for (const side of [-1, 1]) {
          const at = (t: number, f: number, k: number): [P3, P2] => { const q = h.at(t, foot(t) + tall(t) * f, side, 0.05); const row = Math.floor(k / 3); const s = round ? gone.get(t)! : q[2]; return [q, [(side > 0 ? -s : s) / (tiers > 1 ? 3.1 : 4 * Math.min(1.7, big)) + row * 0.37, 0.01 + 0.98 * (f * tiers - row)]] }
          for (let k = 0; k < 3 * tiers; k++) {
            const m = 3 * tiers
            const c = [at(run[i], k / m, k), at(run[i + 1], k / m, k), at(run[i + 1], (k + 1) / m, k), at(run[i], (k + 1) / m, k)]
            const o = side > 0 ? [c[1], c[0], c[3], c[2]] : c
            y.of("quayRelief").quad(o[0][0], o[1][0], o[2][0], o[3][0], o[0][1], o[1][1], o[2][1], o[3][1], WHITE)
          }
        }
      }
      // Where the bow's carving begins, a turned and gilded post closes it off.
      if (round) for (const side of [-1, 1]) {
        const t = ts.find((q) => q >= 0.74)!
        const [v0, v1] = [h.high(t, belt) + wide, h.rail(t) - 0.02]
        tube(y.of("quayGilt"), Array.from({ length: 49 }, (_, i) => h.at(t, lerp(v0, v1, i / 48), side, 0.07)), (f) => [0.075 + 0.04 * Math.abs(Math.sin(f * Math.PI * 6)), 0.07 + 0.02 * Math.abs(Math.sin(f * Math.PI * 6))], (f, a) => grey(0.84 + 0.16 * Math.sin(a * 2) + 0.1 * Math.sin(f * 60)), { sides: 14 })
      }
      // A carved cheek either side of the stem, narrowing to the water, under a gilded edge.
      if (round) for (const side of [-1, 1]) {
        const edge = (v: number) => 0.7 + 0.3 * Math.sin((Math.PI / 2) * (1 - 0.12 - 0.3 * v ** 1.5)) ** (1 / 1.3)
        const [low, top] = [0.3, belt - 0.02]
        const spot = (u: number, v: number) => { const a = Math.asin(((edge(v) - 0.7) / 0.3) ** 1.3); const t = 0.7 + 0.3 * Math.sin(lerp(a, Math.PI / 2, u)) ** (1 / 1.3); return h.at(t, h.high(t, lerp(low, top, v)), side, 0.05) }
        const across = (u: number, v: number) => { const [a, b] = [spot(u, v), spot(1, v)]; return Math.hypot(a[0] - b[0], a[2] - b[2]) }
        const skin = (u: number, v: number): P2 => [(side > 0 ? 1 : -1) * (across(u, v) / 3.1) + 0.2, (v * (h.high(1, top) - h.high(1, low))) / 3.1]
        for (let i = 0; i < 6; i++) for (let j = 0; j < 16; j++) {
          const c = ([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as P2[]).map(([a, b]): [P3, P2] => [spot(a / 6, b / 16), skin(a / 6, b / 16)])
          const o = side > 0 ? [c[1], c[0], c[3], c[2]] : c
          y.of("quayRelief").quad(o[0][0], o[1][0], o[2][0], o[3][0], o[0][1], o[1][1], o[2][1], o[3][1], WHITE)
        }
        tube(y.of("quayGilt"), Array.from({ length: 21 }, (_, i) => spot(0, i / 20)), 0.075, (f, a) => grey(0.86 + 0.14 * Math.sin(a * 2) + 0.1 * Math.sin(f * 120)), { sides: 7 })
      }
    } else strip(oak, h, ts, (t) => h.high(t, 0.78), 0.1, 0.09, grey(1))
    const level = (t: number) => (t < cut ? p.aft - 0.75 : t > 0.845 ? Math.min(h.rail(t) - 0.5, p.fore - 1) : 0)
    bulwark(y, h, ts, level, r, grey(0.95), p.carved ? "quayGilt" : "quayOak", gap)
    if (fine) {
      if (p.open) { decking(y.of("quayPlank"), h, 0, cut - 0.02, (p.open[0] + H) / (2 * H), r); decking(y.of("quayPlank"), h, 0, (p.open[1] + H) / (2 * H), 0.98, r) }
      else decking(y.of("quayPlank"), h, 0, cut - 0.02, 0.98, r)
      decking(y.of("quayPlank"), h, p.aft - 0.75, 0.005, cut, r)
      decking(y.of("quayPlank"), h, p.fore - 1.15, 0.845, round ? 0.998 : 0.985, r)
      // The cabin's front, with its door and two lights, and the forecastle's.
      for (const [t, top, d] of [[cut, p.aft - 0.75, 1], [0.845, p.fore - 1.15, -1]] as const) {
        const w = h.at(t, 0, 1, -0.12)[0]
        const zed = h.at(t, 0, 1)[2]
        const n = Math.round((w * 2) / 0.3)
        for (let i = 0; i < n; i++) timber(y.of("quayPaint"), [-w + ((i + 0.5) * w * 2) / n, 0, zed], [-w + ((i + 0.5) * w * 2) / n, top, zed], (w * 2) / n - 0.01, 0.07, [0, 0, d], grey(r(0.85, 1.1)), r)
        timber(oak, [-w, top, zed + d * 0.05], [w, top, zed + d * 0.05], 0.22, 0.22, [0, 0, d], grey(0.9), r, { back: true })
        if (d < 0) continue
        timber(y.of("quayHull"), [0, 0.05, zed + 0.05], [0, 2, zed + 0.05], 0.95, 0.09, Z, grey(0.7), r)
        for (const x of [-w * 0.6, w * 0.6]) lightAt(y, [x, 1.1, zed + 0.04], X, Z, 0.6, 1.1, r, fine, p.lit)
        for (let i = 0; i < 11; i++) { const x = lerp(-w, w, i / 10); turned(y.of("quayGilt"), [x, top + 0.1, zed], [[0.05, 0], [0.03, 0.1], [0.07, 0.35], [0.03, 0.6], [0.05, 0.75]], grey(1), { sides: 7 }) }
        timber(y.of("quayGilt"), [-w, top + 0.88, zed], [w, top + 0.88, zed], 0.1, 0.13, Z, grey(1), r, { back: true })
        if (top < 4) continue
        // Two storeys of cabin: lights over a carved string, half columns between them, and carving under the rail.
        const mid = top * 0.47
        const band = (v: number, high: number, q: number) => { for (let i = 0; i < 6; i++) { const [a, b] = [lerp(-w, w, i / 6), lerp(-w, w, (i + 1) / 6)]; y.of("quayCarving").quad([a, v, zed + q], [b, v, zed + q], [b, v + high, zed + q], [a, v + high, zed + q], [a / (2 * high), 0], [b / (2 * high), 0], [b / (2 * high), 1], [a / (2 * high), 1], WHITE) } }
        band(mid - 0.3, 0.6, 0.09)
        band(top - 0.78, 0.66, 0.07)
        for (const v of [mid - 0.34, mid + 0.32, top - 0.82]) timber(y.of("quayGilt"), [-w, v, zed + 0.08], [w, v, zed + 0.08], 0.09, 0.14, Z, grey(1), r, { back: true })
        for (const x of [-0.76, -0.38, 0, 0.38, 0.76]) lightAt(y, [x * w, mid + 0.62, zed + 0.05], X, Z, 0.8, 1.35, r, fine, p.lit)
        for (const x of [-0.97, -0.57, -0.19, 0.19, 0.57, 0.97]) for (const [v0, v1] of [[0.05, mid - 0.36], [mid + 0.36, top - 0.84]]) turned(y.of("quayGilt"), [x * w, v0, zed + 0.04], ([[0.15, 0], [0.15, 0.08], [0.09, 0.13], [0.1, 0.4], [0.085, 0.86], [0.12, 0.9], [0.17, 0.97], [0.17, 1]] as P2[]).map(([q, f]): P2 => [q, f * (v1 - v0)]), (_f, a) => grey(0.86 + 0.14 * Math.sin(a * TAU * 8)), { sides: 14 })
      }
      // The hold's grating, the ladder up to the poop, and stores along the waist.
      if (!p.open) timber(oak, [-1.35, 0.2, 0], [1.35, 0.2, 0], 2.6, 0.42, UP, grey(0.7), r)
      if (!p.open) for (let i = 0; i < 7; i++) timber(y.of("quayPlank"), [-1.2 + i * 0.4, 0.43, -1.25], [-1.2 + i * 0.4, 0.43, 1.25], 0.14, 0.05, UP, grey(1.1), r)
    }
    if (p.carved) {
      sternwork(y, h, p.aft + 1.1, r, fine, p.lit)
      if (fine) for (const side of [-1, 1]) {
        quarter(y, h, side, r, fine, p.lit)
        for (const t of [0.12, 0.17]) { const a = h.at(t, 2.6, side, 0.02); lightAt(y, a, [0, 0, -side], [side, 0.05, 0], 0.55, 0.95, r, fine, p.lit) }
        // Painted shields along the waist.
        for (let i = 0; i < Math.round(7 * Math.min(1.5, big)); i++) { const t = lerp(0.3, 0.68, i / (Math.round(7 * Math.min(1.5, big)) - 1)); const a = big > 1.3 ? h.at(t, 0.42, side, 0.06) : h.at(t, h.high(t, 0.9) - 0.06, side, 0.06); turned(y.of("quayShield"), a, [[0.3, 0], [0.3, 0.05], [0.22, 0.08], [0.1, 0.09], [0.08, 0.16], [0.002, 0.18]], (f) => (f > 0.55 ? dye("#d8a64a") : dye(i % 2 ? "#a24c1d" : "#d9c39a")), { axis: [side, 0.1, 0], sides: 16 }) }
      }
      prow(y, h, p.sheer ? (p.fore + p.sheer) * 0.97 : p.fore * 0.9, p.prow[0], p.prow[1], fine, p.sheer ? Math.max(-6, p.foot) : -2.2)
    } else {
      // A plain transom.
      const s = y.of("quayHull")
      for (let k = 0; k < 9; k++) { const [a, b] = [lerp(p.foot, h.rail(0), k / 9), lerp(p.foot, h.rail(0), (k + 1) / 9)]; const [c, d] = [h.at(0, a, 1, 0.02), h.at(0, b, 1, 0.02)]; s.quad([c[0], a, c[2]], [-c[0], a, c[2]], [-d[0], b, d[2]], [d[0], b, d[2]], [0, c[0]], [0, -c[0]], [0.4, -d[0]], [0.4, d[0]], mul(tone, a < -1 ? 0.5 : r(0.8, 1.1))) }
      timber(oak, [0, -2.4, -H - 0.3], [0, 1.4, -H - 0.45], 0.12, 0.5, X, grey(0.8), r, { back: true })
      prow(y, h, p.fore * 0.9, p.prow[0], p.prow[1], Math.min(fine, 1))
    }

    // Masts, yards, sails and all that holds them.
    const rope = web.of("quayRope")
    // Rigging drawn at its true width breaks into dashes across a harbour.
    const thin = fine > 1 ? (big > 1.3 ? 1.5 : 1) : 2
    const tie = (s: Soup, a: P3, b: P3, q: number, ...more: [number?]) => cord(s, a, b, q * thin, ...more)
    const cloth = dye(p.sail)
    const heads: P3[] = []
    for (const m of p.masts) {
      const top: P3 = [0, m.tall, m.z - m.tall * 0.02]
      heads.push(top)
      const thick = 0.14 + m.tall * 0.0115
      pole(y.of("quaySpar"), [0, -0.2, m.z], top, thick, thick * 0.42, grey(1), r, { sides: fine > 1 ? 14 : 7, crook: 0, knots: false })
      const crow = m.tall * 0.62
      if (fine && m.sails !== "lateen") {
        for (let k = 1; k < 5; k++) turned(y.of("quayIron"), [0, k * 1.4, m.z - k * 0.028], [[thick * 1.04, 0], [thick * 1.1, 0.02], [thick * 1.1, 0.1], [thick * 1.04, 0.12]], grey(1), { sides: 12 })
        turned(y.of("quayOak"), [0, crow - 0.5, m.z - crow * 0.02], [[thick * 0.9, 0], [0.5, 0.35], [0.95, 0.45], [1, 0.52], [1, 1.2], [1.04, 1.24], [1.04, 1.32], [0.94, 1.34], [0.92, 0.56], [0.05, 0.54]], (_f, a) => grey(0.8 + 0.2 * Math.sin(Math.floor(a * 18) * 5)), { sides: 18 })
      }
      const at = (v: number): P3 => [0, v, m.z - v * 0.02 + 0.32]
      const w = m.yard
      const [bc, bs] = [Math.cos((p.brace * Math.PI) / 180), Math.sin((p.brace * Math.PI) / 180)]
      const spin = (d: P3): P3 => [d[0] * bc + d[2] * bs, d[1], d[2] * bc - d[0] * bs]
      if (m.sails === "lateen") {
        const [a, b]: P3[] = [[0.25, Math.max(m.tall * 0.28, m.low + 1.2), m.z + w * 0.95], [0.25, m.tall * 1.02, m.z - w * 0.75]]
        spar(y, a, b, 0.11, r, fine)
        const tack: P3 = [0.3, Math.max(m.tall * 0.22, m.low), m.z - w * 0.95]
        y.of("fairCanvas").sheet(12, 12, (u, v) => { const e = lerp3(a, b, u); const q = lerp3(tack, e, 1 - (1 - v) * (1 - 0.02)); return add(q, X, 0.75 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI)) }, (u, v) => [u * w * 2, v * m.tall * 0.6], () => cloth)
      } else if (m.sails !== "bare") {
        const [low, high] = [m.tall * 0.55, m.tall * 0.88]
        for (const [v, k] of [[low, 1], [high, 0.66]]) {
          const o = at(v)
          for (const e of [-1, 1]) {
            pole(y.of("quaySpar"), o, add(o, spin([e * w * k, 0.06, 0])), 0.115 * k + 0.02, 0.055, grey(0.95), r, { sides: fine > 1 ? 8 : 5, crook: 0, knots: false })
            tie(rope, add(o, spin([e * w * k * 0.92, 0, 0])), add(at(v), [0, m.tall * 0.1, -0.3]), 0.014)
            if (fine > 1) {
              // Foot ropes for the hands who take in sail, and a block at the yardarm.
              for (const f of [0, 0.5]) tie(rope, add(o, spin([e * w * k * (f + 0.02), -0.05, -0.16])), add(o, spin([e * w * k * (f + 0.48), 0, -0.14])), 0.012, 0.5)
              turned(y.of("quayOak"), add(o, spin([e * w * k * 0.9, -0.34, 0])), [[0.02, 0], [0.08, 0.05], [0.09, 0.14], [0.02, 0.24]], grey(1), { sides: 7, squash: 0.6 })
            }
            tie(rope, add(o, spin([e * w * k * 0.96, 0, 0])), [e * B * 0.8, h.rail(0.3) + 0.1, m.z - 4.2], 0.012, 0.25)
          }
        }
        if (m.sails === "square" || m.sails === "torn") {
          const rent = m.sails === "torn"
          sail(y, add(at(low), spin([0, -0.12, 0.06])), [w * 1.86, w * 2.02], low - m.low, 2 * (w / 5), 1.5, cloth, r(0, 9), fine, spin, rent)
          sail(y, add(at(high), spin([0, -0.1, 0.06])), [w * 1.2, w * 1.8], high - low - 0.25, 1.35 * (w / 5), 0.7, mul(cloth, 0.97), r(0, 9), fine, spin, rent)
          for (const e of [-1, 1]) tie(rope, add(at(low), spin([e * w * 1.01, m.low - low, 0.3])), h.at(clamp01((m.z + H + 2.6) / (2 * H)), 1, e, 0.1), 0.014, 0.1)
        } else {
          furled(y, at(low), w * 1.84, 0.27, cloth, fine, spin)
          furled(y, at(high), w * 1.2, 0.2, cloth, fine, spin)
        }
      }
      const foot = clamp01((m.z + H) / (2 * H))
      for (const side of [-1, 1]) shrouds(rope, [0, m.sails === "lateen" ? m.tall * 0.8 : crow - 0.15, m.z - 0.2], Array.from({ length: fine > 1 ? 6 : 4 }, (_, i) => { const t = foot - 0.012 - i * (0.55 / (2 * H)) * (fine > 1 ? 1 : 1.5); return add(h.at(t, Math.min(h.rail(t) + 0.05, 5.4), side, 0.14), UP, 0) }), fine, 1, thin)
      if (fine) for (const side of [-1, 1]) shrouds(rope, [0, m.tall * 0.95, top[2]], [0, 1, 2].map((i): P3 => [side * 0.92, crow + 0.4, m.z - 0.5 + i * 0.4]), Math.min(fine, 1))
      if (fine) pennon(web, add(top, [0, -0.3, 0.05]), 3.4 + m.tall * 0.09, 0.62, [dye(p.flag[0]), dye(p.flag[1])], r(0, 9))
    }
    const tip: P3 = [0, p.fore + p.length * p.sprit[1], H + p.length * p.sprit[0]]
    if (p.masts.length > 1 || p.carved) {
      pole(y.of("quaySpar"), [0, p.fore - 0.5, H * 0.72], tip, 0.19, 0.09, grey(0.95), r, { sides: 9, crook: 0, knots: false })
      if (heads.length) { tie(rope, heads[heads.length - 1], tip, 0.016, 0.1); tie(rope, add(heads[heads.length - 1], UP, -3), lerp3([0, p.fore - 0.5, H * 0.72], tip, p.sheer ? 0.72 : 0.55), 0.02, 0.05) }
      // A great ship carries a small square sail furled under her bowsprit, with stays from its end back to her stem.
      if (p.sheer && fine > 1) {
        const at = lerp3([0, p.fore - 0.5, H * 0.72], tip, 0.74)
        const level = (d: P3): P3 => d
        spar(y, add(at, [-3.3, -0.3, 0.1]), add(at, [3.3, -0.3, 0.1]), 0.09, r, fine)
        furled(y, add(at, [0, -0.3, 0.12]), 5.4, 0.2, cloth, fine, level)
        for (const e of [-1, 1]) { tie(rope, add(at, [e * 3.2, -0.3, 0.1]), tip, 0.014, 0.05); tie(rope, add(at, [e * 3.2, -0.3, 0.1]), h.at(0.86, h.rail(0.86) - 0.2, e, 0.1), 0.014, 0.3); tie(rope, tip, h.at(0.93, 1.2, e, 0.1), 0.018, 0.25) }
        for (const f of [0.35, 0.5, 0.62]) turned(y.of("quayRope"), add(lerp3([0, p.fore - 0.5, H * 0.72], tip, f), UP, -0.02), [[0.17, 0], [0.19, 0.03], [0.19, 0.2], [0.17, 0.23]], grey(0.8), { axis: unit(sub(tip, [0, p.fore - 0.5, H * 0.72])), sides: 12 })
      }
    }
    for (let i = 0; i + 1 < heads.length; i++) { tie(rope, heads[i], add(heads[i + 1], UP, -heads[i + 1][1] * 0.35), 0.016, 0.25); tie(rope, add(heads[i + 1], UP, -0.3), [0, 1.2, p.masts[i].z + 0.4], 0.016, 0.1) }
    y.pour()
    web.pour()
  }
)

// ── A river barge ────────────────────────────────────────────────────────────
// Low and long, a plank cabin over most of it, a lantern at each end and a sweep over the stern.
export const quayBarge = defineBuilder(z.object({ as: held, length: size(20).default(13.5), beam: size(7).default(4.2), lit: z.boolean().default(false), cabin: z.tuple([num(-8, 8), num(-8, 8), num(0.5, 3)]).default([-4.95, 2.4, 1.5]) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const web = new Yard(seen(ctx))
  const r = ctx.rand
  const H = p.length / 2
  const B = p.beam / 2
  const h = lofted({
    half: H, beam: ([[0, 0.66], [0.06, 0.84], [0.14, 0.94], [0.2, 0.975], [0.58, 0.975], [0.65, 0.95], [0.72, 0.89], [0.795, 0.77], [0.868, 0.585], [0.94, 0.32], [1, 0.02]] as P2[]).map(([t, k]): P2 => [t, k * B]),
    stern: 0.12, stem: [0.4, 0.12], foot: -1.7, tumble: 0.01, rail: [[0, 1.02], [0.12, 0.76], [0.5, 0.71], [0.8, 0.88], [1, 1.35]],
  })
  const ts = stations(40)
  planking(y, h, ts, 11, r, (v) => (v < 0.62 ? ["quayTar", grey(1.15)] : v < 0.8 ? ["quayHull", grey(1)] : ["quayPaint", WHITE]))
  strip(y.of("quayOak"), h, ts, (t) => h.high(t, 0.62), 0.14, 0.1, grey(0.8))
  strip(y.of("quayGilt"), h, ts, (t) => h.high(t, 0.8), 0.045, 0.06, grey(0.85))
  bulwark(y, h, ts, () => 0, r, grey(0.9), "quayOak")
  decking(y.of("quayPlank"), h, 0, 0.01, 0.97, r, 0.22)
  // The stem the planks run into, with a turned head.
  tube(y.of("quayOak"), curve([-1.75, -0.9, 0, 0.8, 1.5, 1.85].map((v): P3 => [0, v, h.z1(v) + 0.03]), 14), (f) => [0.12, lerp(0.24, 0.15, f)], grey(1.1), { sides: 8, across: X })
  turned(y.of("quayGilt"), [0, 1.82, h.z1(1.85) + 0.03], [[0.13, 0], [0.17, 0.05], [0.12, 0.12], [0.15, 0.24], [0.08, 0.36], [0.002, 0.4]], grey(1), { sides: 12 })
  const s = y.of("quayHull")
  for (let k = 0; k < 6; k++) { const [a, b] = [lerp(-1.7, 1.02, k / 6), lerp(-1.7, 1.02, (k + 1) / 6)]; const [c, d] = [h.at(0, a, 1, 0.02), h.at(0, b, 1, 0.02)]; s.quad([c[0], a, c[2]], [-c[0], a, c[2]], [-d[0], b, d[2]], [d[0], b, d[2]], [0, c[0]], [0, -c[0]], [0.4, -d[0]], [0.4, d[0]], grey(a < -1 ? 0.5 : r(0.8, 1.1))) }
  // The cabin: boarded sides between posts, shuttered lights, and a cambered roof with its boards running fore and aft.
  const [a, b, w] = p.cabin
  const tall = 2.05
  const oak = y.of("quayOak")
  for (const side of [-1, 1]) {
    const n = Math.round((b - a) / 0.24)
    for (let i = 0; i < n; i++) timber(y.of("quayPaint"), [side * w, 0, a + ((i + 0.5) * (b - a)) / n], [side * w, tall, a + ((i + 0.5) * (b - a)) / n], (b - a) / n - 0.012, 0.06, [side, 0, 0], grey(r(0.8, 1.12)), r)
    const lights = Math.round((b - a) / 1.75)
    for (let i = 0; i < lights; i++) {
      const zed = a + ((i + 0.5) * (b - a)) / lights
      lightAt(y, [side * (w + 0.035), 0.95, zed], [0, 0, -side], [side, 0, 0], 0.62, 0.78, r, 2, p.lit)
      for (const e of [-1, 1]) for (let k = 0; k < 2; k++) timber(y.of("quayBand"), [side * (w + 0.07), 0.93, zed + e * (0.45 + k * 0.17)], [side * (w + 0.07), 1.72, zed + e * (0.45 + k * 0.17)], 0.16, 0.035, [side, 0, 0], grey(r(0.85, 1.1)), r)
    }
    for (let i = 0; i <= 4; i++) timber(oak, [side * (w + 0.02), 0, lerp(a, b, i / 4)], [side * (w + 0.02), tall, lerp(a, b, i / 4)], 0.13, 0.13, [side, 0, 0], grey(0.9), r, { back: true })
    timber(oak, [side * (w + 0.22), tall + 0.02, a - 0.25], [side * (w + 0.22), tall + 0.02, b + 0.3], 0.13, 0.08, [side, 0, 0], grey(0.9), r, { back: true })
  }
  for (const [zed, d] of [[a, -1], [b, 1]] as const) {
    const n = 11
    for (let i = 0; i < n; i++) { const x = -w + ((i + 0.5) * 2 * w) / n; timber(y.of("quayPaint"), [x, 0, zed], [x, tall + 0.24 * (1 - (x / w) ** 2), zed], (2 * w) / n - 0.012, 0.06, [0, 0, d], grey(r(0.8, 1.12)), r) }
    timber(y.of("quayHull"), [d * 0.35, 0.04, zed + d * 0.05], [d * 0.35, 1.72, zed + d * 0.05], 0.78, 0.06, [0, 0, d], grey(0.75), r)
    timber(oak, [-0.18 * 1, 1.78, zed + d * 0.06], [0.9 * d, 1.78, zed + d * 0.06], 0.1, 0.12, [0, 0, d], grey(1), r, { back: true })
    lightAt(y, [-d * 0.75, 0.95, zed + d * 0.035], [d, 0, 0], [0, 0, d], 0.5, 0.72, r, 2, p.lit)
  }
  const N = 14
  const roof = (x: number) => tall + 0.08 + 0.28 * (1 - (x / (w + 0.25)) ** 2)
  for (let k = 0; k < N; k++) { const x = lerp(-w - 0.24, w + 0.24, (k + 0.5) / N); timber(y.of("quayPlank"), [x, roof(x), a - 0.3], [x, roof(x), b + 0.35], (2 * w + 0.48) / N - 0.006, 0.05, unit([x * 0.32, 1, 0]), grey(r(0.72, 1.05)), r, { back: true }) }
  // On the roof: a coil of line, a folded awning, two poles and a skylight.
  for (const x of [-1.05, -0.9]) pole(y.of("quaySpar"), [x, roof(x) + 0.09, a + 0.2], [x + 0.06, roof(x) + 0.09, b - 0.1], 0.045, 0.035, grey(0.95), r, { sides: 7, knots: false, crook: 0.01 })
  coilOf(y, [0.55, roof(0.55) + 0.03, b - 1.1], 0.3)
  turned(y.of("fairCanvas"), [0.7, roof(0.7) + 0.16, a + 0.6], [[0.02, 0], [0.16, 0.02], [0.18, 0.4], [0.16, 1.2], [0.18, 1.9], [0.15, 2.2], [0.02, 2.22]], (f) => dye("#9a5a2c", 0.9 + 0.1 * Math.sin(f * 60)), { axis: Z, sides: 10 })
  for (const t of [0.2, 0.7]) turned(y.of("quayRope"), [0.7, roof(0.7) + 0.16, a + 0.6 + t * 2.2], [[0.185, -0.02], [0.2, 0], [0.185, 0.02]], grey(0.9), { axis: Z, sides: 10 })
  turned(y.of("quayIron"), [-0.35, roof(0) - 0.05, b - 2.1], [[0.15, 0], [0.15, 0.06], [0.085, 0.1], [0.085, 0.8], [0.15, 0.84], [0.13, 0.95], [0.01, 1.02]], grey(1), { sides: 12 })
  // Posts for the lanterns, the sweep, and rope fenders over the side.
  for (const [zed, k] of [[-H + 0.35, 1], [H - 0.85, 0.85]] as const) {
    pole(y.of("quaySpar"), [0, 0, zed], [0, 2.5 * k, zed], 0.06, 0.045, grey(1), r, { sides: 8, knots: false, crook: 0 })
    sternLight(y, [0, 2.62 * k, zed], 0.62, p.lit ? 1 : 0, r)
  }
  pole(y.of("quaySpar"), [0.5, 1.15, -H + 1.3], [1.1, -1.1, -H - 3.2], 0.055, 0.045, grey(0.95), r, { sides: 7, knots: false, crook: 0 })
  timber(y.of("quayPlank"), [0.98, -0.62, -H - 2.4], [1.18, -1.45, -H - 3.9], 0.34, 0.05, unit([1, 0.3, 0]), grey(0.8), r, { back: true })
  for (const side of [-1, 1]) for (const t of [0.16, 0.36, 0.58, 0.76]) {
    const q = h.at(t, 0.05, side, 0.17)
    turned(y.of("quayRope"), add(q, UP, -0.5), [[0.01, 0], [0.08, 0.04], [0.11, 0.16], [0.11, 0.42], [0.07, 0.55], [0.02, 0.62]], grey(0.7), { sides: 9 })
    cord(web.of("quayRope"), add(q, UP, 0.1), h.at(t, h.rail(t) + 0.08, side, 0), 0.016)
  }
  y.pour()
  web.pour()
})

// Rope laid down in a flat coil, two turns high.
export function coilOf(y: Yard, o: P3, R: number, thick = 0.026) {
  const s = y.of("quayRope")
  for (let k = 0; k < 5; k++) {
    const q = R * (1 - k * 0.15)
    tube(s, Array.from({ length: 33 }, (_, i): P3 => add(o, [Math.cos((i / 32) * TAU) * q, thick + (k % 2) * 0.012, Math.sin((i / 32) * TAU) * q])), thick, grey(1 - k * 0.09), { sides: 7, caps: false })
  }
  for (const q of [0.9, 0.72]) tube(s, Array.from({ length: 33 }, (_, i): P3 => add(o, [Math.cos((i / 32) * TAU) * R * q + 0.03, thick * 2.9, Math.sin((i / 32) * TAU) * R * q])), thick, grey(1.05), { sides: 7, caps: false })
}

// ── A skiff ──────────────────────────────────────────────────────────────────
// Open and light, with a high curled prow, thwarts, oars and whatever it was carrying.
export const quaySkiff = defineBuilder(z.object({ length: size(12).default(5.2), beam: size(4).default(1.5), load: z.enum(["none", "nets", "casks", "sacks", "awning"]).default("none"), tone: z.string().max(12).default("#ffffff"), stripe: z.string().max(12).default("#a24c1d"), fine: z.number().int().min(0).max(2).default(1), lit: z.boolean().default(false) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const H = p.length / 2
  const B = p.beam / 2
  const h = lofted({
    half: H, beam: ([[0, 0.34], [0.08, 0.6], [0.22, 0.9], [0.42, 1], [0.62, 0.94], [0.8, 0.66], [0.93, 0.28], [1, 0.02]] as P2[]).map(([t, k]): P2 => [t, k * B]),
    stern: 0.55, stem: [0.75, 0.2], foot: -0.32, tumble: -0.18, rail: [[0, 0.95], [0.18, 0.55], [0.5, 0.42], [0.8, 0.62], [1, 1.25]],
  })
  const ts = stations(p.fine ? 22 : 12)
  const tone = dye(p.tone)
  planking(y, h, ts, 6, r, (v) => (v > 0.82 ? ["quayBand", dye(p.stripe, 1.4)] : ["quayHull", tone]), 0.02)
  bulwark(y, h, ts, () => -0.12, r, grey(0.8), "quayOak")
  decking(y.of("quayPlank"), h, -0.1, 0.03, 0.96, r, 0.2)
  const c = h.at(0, 0.95, 1)
  y.of("quayHull").quad([c[0], 0.95, c[2]], [h.at(0, -0.32, 1)[0], -0.32, h.at(0, -0.32, 1)[2]], [-h.at(0, -0.32, 1)[0], -0.32, h.at(0, -0.32, 1)[2]], [-c[0], 0.95, c[2]], [0, 0], [1, 0], [1, 1], [0, 1], grey(0.8))
  for (const t of [0.24, 0.45, 0.66]) { const w = h.at(t, 0.25, 1, -0.1)[0]; const zed = h.at(t, 0.25, 1)[2]; timber(y.of("quayPlank"), [-w, 0.25, zed], [w, 0.25, zed], 0.24, 0.045, UP, grey(r(0.85, 1.1)), r, { back: true }) }
  const root: P3 = [0, 1.15, h.z1(1.15)]
  const neck = curve([[0, -0.3, h.z1(-0.3)], [0, 0.45, h.z1(0.45)], root, add(root, [0, 0.55, 0.42]), add(root, [0, 0.95, 0.38]), add(root, [0, 0.98, 0.14])], 16)
  const stout = Math.min(2, p.length / 5)
  tube(y.of("quayOak"), neck, (f) => [lerp(0.075, 0.045, f) * stout, lerp(0.17, 0.045, f ** 0.7) * stout], (f) => grey(0.8 + 0.25 * f), { sides: 9, across: X })
  // Ribs up her sides, a rubbing strake along them, and a knee at the stern.
  if (p.fine) {
    for (let i = 1; i < 11; i++) for (const side of [-1, 1]) { const t = 0.06 + i * 0.078; tube(y.of("quayOak"), curve([0.02, 0.4, 0.75, 1].map((v): P3 => h.at(t, lerp(-0.1, h.rail(t) + 0.01, v), side, -0.035)), 6), [0.03 * stout, 0.026 * stout], grey(r.fork(`rib-${i}-${side}`)(0.55, 0.85)), { sides: 4 }) }
    strip(y.of("quayOak"), h, ts, (t) => h.rail(t) - 0.2, 0.07, 0.05, grey(0.7))
    tube(y.of("quayOak"), curve([[0, -0.3, h.z0(-0.3)], [0, 0.6, h.z0(0.6) - 0.02], [0, 1.18, h.z0(0.95) - 0.12]], 8), (f) => [0.05 * stout, lerp(0.1, 0.06, f) * stout], grey(0.75), { sides: 7, across: X })
  }
  for (const side of [-1, 1]) {
    const a: P3 = [side * B * 0.35, 0.38, -H * 0.55]
    pole(y.of("quaySpar"), a, add(a, [side * 0.1, 0.12, p.length * 0.62]), 0.026, 0.022, grey(1), r, { sides: 6, knots: false, crook: 0.004 })
    timber(y.of("quayPlank"), add(a, [side * 0.09, 0.115, p.length * 0.58]), add(a, [side * 0.12, 0.14, p.length * 0.75]), 0.15, 0.025, UP, grey(1), r, { back: true })
  }
  if (p.load === "nets") for (let k = 0; k < 3; k++) turned(y.of("quayNet"), [r(-0.15, 0.15), -0.06 + k * 0.1, -0.2 + k * 0.32], [[0.44, 0], [0.42, 0.14], [0.28, 0.3], [0.02, 0.36]], grey(r(0.7, 1)), { sides: 13, lobes: 5, depth: 0.2 })
  if (p.load === "casks") for (const [x, zed] of [[-0.24, -0.3], [0.24, -0.25], [0, 0.4]]) turned(y.of("quayPlank"), [x, -0.06, zed], [[0.17, 0], [0.21, 0.12], [0.23, 0.32], [0.21, 0.52], [0.17, 0.64], [0.02, 0.62]], (f, a) => dye("#a57a4c", (Math.abs(f - 0.3) < 0.05 || Math.abs(f - 0.7) < 0.05 ? 0.3 : 1) * (0.85 + 0.2 * Math.sin(Math.floor(a * 14) * 7))), { sides: 14 })
  if (p.load === "sacks") for (let k = 0; k < 5; k++) turned(y.of("fairCanvas"), [r(-0.3, 0.3), -0.06 + (k > 3 ? 0.3 : 0), -0.6 + k * 0.32], [[0.2, 0], [0.26, 0.1], [0.24, 0.26], [0.12, 0.38], [0.05, 0.42], [0.09, 0.5]], dye("#b79a6c", r(0.8, 1.05)), { sides: 10, lobes: 4, depth: 0.1 })
  if (p.load === "awning") {
    for (const zed of [-H * 0.5, H * 0.22]) tube(y.of("quaySpar"), Array.from({ length: 9 }, (_, i): P3 => { const a = (i / 8) * Math.PI; return [Math.cos(a) * B * 0.88, 0.35 + Math.sin(a) * 1.1, zed] }), 0.022, grey(1), { sides: 5 })
    y.of("fairCanvas").sheet(10, 6, (u, v) => { const a = (1 - u) * Math.PI; return [Math.cos(a) * B * 0.92, 0.45 + Math.sin(a) * 1.06 - 0.05 * Math.sin(v * Math.PI), lerp(H * 0.26, -H * 0.54, v)] }, (u, v) => [u * 2.6, v * 2.6], () => dye("#b9793e"))
  }
  if (p.lit) sternLight(y, [0, 1.6, h.z0(0.9) + 0.4], 0.45, 1, r)
  y.pour()
})

// Mooring lines and guys between fixed points, with a turn round whatever holds each end.
export const quayLines = defineBuilder(z.object({ lines: z.array(z.object({ a: vec3, b: vec3, sag: num(0, 6).default(0.6), r: num(0.004, 0.1).default(0.028) }).strict()).max(80) }).strict(), (ctx, p) => {
  const y = new Yard(seen(ctx))
  for (const l of p.lines) cord(y.of("quayRope"), l.a as P3, l.b as P3, l.r, l.sag, grey(1), 10)
  y.pour()
})

export { lofted, stations, decking, volute, sternLight, lightAt }
export const QUAYSHIPS = { quayShip, quayBarge, quaySkiff, quayLines }
