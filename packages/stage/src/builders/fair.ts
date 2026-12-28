import * as THREE from "three"
import { z } from "zod"
import type { Sink } from "../kit/geometry"
import { TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { CURTAIN, VALANCE } from "./fair-folds"
import { type BuildCtx, defineBuilder, num, size, vec3 } from "./types"

// Harvest Square as Opus 5.6 builds it: hewn frames over crumbling plaster, roofs laid tile by tile, stalls of sewn
// canvas on peeled poles, and the goods on them. Every solid keeps the footprint of the set's own part, so the plan,
// the crowd and the cameras stand. The surfaces are finished in asset-library/alternatives/harvest-fair.ts.
//
// What a vertex colour means depends on the material. On plaster it is the panel's own number and the point's place
// across and up the panel, with one added to the number where the wall is a tall blank one. On everything else it is the
// colour.

export type P3 = [number, number, number]
export type P2 = [number, number]
export const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k]
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a: P3) => Math.hypot(a[0], a[1], a[2])
export const unit = (a: P3): P3 => mul(a, 1 / (len(a) || 1))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const lerp3 = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
export const UP: P3 = [0, 1, 0]
const WHITE: P3 = [1, 1, 1]
export const dye = (hex: string, k = 1): P3 => {
  const c = new THREE.Color(hex)
  return [c.r * k, c.g * k, c.b * k]
}
export const grey = (v: number): P3 => [v, v, v]
// A smooth wander, so a pole or a hem is never ruled straight.
const wave = (x: number, s: number) => Math.sin(x * 1.7 + s) * 0.5 + Math.sin(x * 3.9 + s * 2.3) * 0.3 + Math.sin(x * 8.3 + s * 4.1) * 0.2

class Soup {
  p: number[] = []
  n: number[] = []
  t: number[] = []
  c: number[] = []
  // Rounds are cut with fewer sides, for what is only seen from a distance.
  constructor(readonly coarse = false) {}
  vertex(p: P3, n: P3, t: P2, c: P3) {
    this.p.push(p[0], p[1], p[2])
    this.n.push(n[0], n[1], n[2])
    this.t.push(t[0], t[1])
    this.c.push(c[0], c[1], c[2])
  }
  tri(a: P3, b: P3, c: P3, ta: P2, tb: P2, tc: P2, ca: P3, cb = ca, cc = ca) {
    const n = unit(cross(sub(b, a), sub(c, a)))
    this.vertex(a, n, ta, ca)
    this.vertex(b, n, tb, cb)
    this.vertex(c, n, tc, cc)
  }
  // Corners anticlockwise, seen from the front.
  quad(a: P3, b: P3, c: P3, d: P3, ta: P2, tb: P2, tc: P2, td: P2, ca: P3, cb = ca, cc = ca, cd = ca) {
    this.tri(a, b, c, ta, tb, tc, ca, cb, cc)
    this.tri(a, c, d, ta, tc, td, ca, cc, cd)
  }
  // A sheet of nu by nv cells with smooth normals. u runs along the first axis and v along the second, the front is du x dv.
  // `rest` is the sheet without the folds its picture already holds, for the normals.
  sheet(nu: number, nv: number, at: (u: number, v: number) => P3, uv: (u: number, v: number) => P2, colour: (u: number, v: number) => P3, rest = at) {
    const lay = (of: typeof at) => { const q: P3[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) q.push(of(i / nu, j / nv)); return q }
    const pts = lay(at)
    const flat = rest === at ? pts : lay(rest)
    const w = nu + 1
    const normals = flat.map((_, k) => {
      const i = k % w
      const j = (k / w) | 0
      return unit(cross(sub(flat[j * w + Math.min(nu, i + 1)], flat[j * w + Math.max(0, i - 1)]), sub(flat[Math.min(nv, j + 1) * w + i], flat[Math.max(0, j - 1) * w + i])))
    })
    const put = (i: number, j: number) => this.vertex(pts[j * w + i], normals[j * w + i], uv(i / nu, j / nv), colour(i / nu, j / nv))
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        put(i, j)
        put(i + 1, j)
        put(i + 1, j + 1)
        put(i, j)
        put(i + 1, j + 1)
        put(i, j + 1)
      }
  }
  flush(b: Sink, m: THREE.Material) {
    if (!this.p.length) return
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.p), 3))
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(this.n), 3))
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(this.t), 2))
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.c), 3))
    b.add(g, m, null, { uv: "keep" })
    g.dispose()
  }
}

// One soup for each material a builder touches, poured out when it is done.
export class Yard {
  private soups = new Map<string, Soup>()
  rand: Rand
  constructor(private ctx: BuildCtx, private coarse = false) { this.rand = ctx.rand }
  of(name: string) {
    let s = this.soups.get(name)
    if (!s) this.soups.set(name, (s = new Soup(this.coarse)))
    return s
  }
  pour() {
    for (const [name, s] of this.soups) s.flush(this.ctx.b, this.ctx.mat(name))
  }
}

// A box between two ends, `w` across and `t` deep, its front toward `face`. Its grain runs along it. `hewn` breaks it
// into lengths that wander a little and takes its corners off.
export function timber(s: Soup, a: P3, b: P3, w: number, t: number, face: P3, colour: P3, r: Rand, { hewn = false, back = false, ends = true, wander = 0.012 } = {}) {
  const L = len(sub(b, a))
  if (L < 1e-4) return
  const along = unit(sub(b, a))
  const side = unit(cross(face, along))
  const front = unit(cross(along, side))
  const c = hewn ? Math.min(w, t) * 0.16 : 0
  const [x, y] = [w / 2, t / 2]
  const ring: P2[] = hewn
    ? [[-x, -y], [-x, y - c], [-x + c, y], [x - c, y], [x, y - c], [x, -y]]
    : [[-x, -y], [-x, y], [x, y], [x, -y]]
  if (back) ring.push(ring[0])
  const n = hewn ? Math.max(1, Math.min(8, Math.round(L / 1.1))) : 1
  const [ou, ov] = [r(0, 7), r(0, 7)]
  const at = (k: number, q: P2): P3 => {
    const f = k / n
    const j = hewn && k > 0 && k < n ? wander : 0
    const bend = [Math.sin(k * 2.1 + ou * 5) * j, Math.sin(k * 1.7 + ov * 5) * j]
    const o = lerp3(a, b, f)
    return add(add(o, side, q[0] + bend[0]), front, q[1] + bend[1] * 0.6)
  }
  let g = 0
  for (let i = 0; i + 1 < ring.length; i++) {
    const [p, q] = [ring[i], ring[i + 1]]
    const step = Math.hypot(q[0] - p[0], q[1] - p[1])
    // The arrises catch the light and the wear.
    const edge = hewn && step < w * 0.4 && step < t * 0.6 ? mul(colour, 1.35) : colour
    for (let k = 0; k < n; k++) {
      const [v0, v1] = [(L * k) / n + ov, (L * (k + 1)) / n + ov]
      s.quad(at(k, q), at(k, p), at(k + 1, p), at(k + 1, q), [ou + g + step, v0], [ou + g, v0], [ou + g, v1], [ou + g + step, v1], edge)
    }
    g += step
  }
  if (!ends) return
  for (const [k, flip] of [[0, true], [n, false]] as const) {
    const pts = (back ? ring.slice(0, -1) : ring).map((q) => at(k, q))
    for (let i = 1; i + 1 < pts.length; i++) {
      const tri = flip ? [pts[0], pts[i], pts[i + 1]] : [pts[0], pts[i + 1], pts[i]]
      s.tri(tri[0], tri[1], tri[2], [ou, ov], [ou + w, ov], [ou + w, ov + t], mul(colour, 0.8))
    }
  }
}
const block = (s: Soup, x: number, y: number, z: number, w: number, h: number, d: number, colour: P3, r: Rand, yaw = 0) => {
  // Its grain runs the longest way.
  const [c, k] = [Math.cos(yaw), Math.sin(yaw)]
  const X: P3 = [c, 0, -k]
  const Z: P3 = [k, 0, c]
  const o: P3 = [x, y, z]
  if (h >= w && h >= d) timber(s, add(o, UP, -h / 2), add(o, UP, h / 2), w, d, Z, colour, r, { back: true })
  else if (w >= d) timber(s, add(o, X, -w / 2), add(o, X, w / 2), d, h, UP, colour, r, { back: true })
  else timber(s, add(o, Z, -d / 2), add(o, Z, d / 2), w, h, UP, colour, r, { back: true })
}

// A round pole through stations, knotted and out of true.
export function pole(s: Soup, a: P3, b: P3, r0: number, r1: number, colour: P3, r: Rand, { sides = 8, crook = 0.03, knots = true, sag = 0 } = {}) {
  const L = len(sub(b, a))
  const along = unit(sub(b, a))
  const side = unit(cross(Math.abs(along[1]) > 0.9 ? [1, 0, 0] : UP, along))
  const out = cross(along, side)
  if (s.coarse) sides = Math.max(5, Math.round(sides * 0.7))
  const n = Math.max(s.coarse ? 1 : 2, Math.round(L / (s.coarse ? 1.1 : 0.45)))
  const [s1, s2] = [r(0, 20), r(0, 20)]
  const off = r(0, 5)
  const lumps = Array.from({ length: knots ? Math.max(1, Math.round(L / 1.1)) : 0 }, () => [r(0.05, 0.95), r(0, TAU), r(0.12, 0.3)])
  const ring = (k: number) => {
    const f = k / n
    const ease = Math.min(1, f * 6, (1 - f) * 6)
    const o = add(add(add(lerp3(a, b, f), side, wave(f * L * 0.8, s1) * crook * ease), out, wave(f * L * 0.8, s2) * crook * ease), UP, -sag * 4 * f * (1 - f))
    const rad = lerp(r0, r1, f) * (1 + 0.09 * wave(f * L * 2.4, s1))
    return Array.from({ length: sides + 1 }, (_, i) => {
      const t = (i / sides) * TAU
      let q = rad
      for (const [kf, ka, kh] of lumps) q += rad * kh * Math.exp(-(((f - kf) * L) ** 2) / 0.004) * Math.max(0, Math.cos(t - ka)) ** 2
      const d = add(mul(side, Math.cos(t)), out, Math.sin(t))
      return { p: add(o, d, q), n: d }
    })
  }
  let prev = ring(0)
  for (let k = 1; k <= n; k++) {
    const next = ring(k)
    const [v0, v1] = [(L * (k - 1)) / n + off, (L * k) / n + off]
    for (let i = 0; i < sides; i++) {
      const [u0, u1] = [(i / sides) * TAU * r0 * 1.2, ((i + 1) / sides) * TAU * r0 * 1.2]
      const put = (q: { p: P3; n: P3 }, t: P2) => s.vertex(q.p, q.n, t, colour)
      put(prev[i], [u0, v0])
      put(prev[i + 1], [u1, v0])
      put(next[i + 1], [u1, v1])
      put(prev[i], [u0, v0])
      put(next[i + 1], [u1, v1])
      put(next[i], [u0, v1])
    }
    prev = next
  }
  for (const [cap, k] of [[ring(0), -1], [prev, 1]] as const) {
    const o = mul(cap.slice(0, sides).reduce((t, q) => add(t, q.p), [0, 0, 0] as P3), 1 / sides)
    for (let i = 0; i < sides; i++) {
      const [p, q] = k > 0 ? [cap[i], cap[i + 1]] : [cap[i + 1], cap[i]]
      s.tri(o, p.p, q.p, [0, 0], [r0, 0], [r0, r0], mul(colour, 1.25))
    }
  }
}

// A body of revolution about the upright, or about `axis`, with `lobes` pressed into it.
export function turned(s: Soup, o: P3, profile: P2[], colour: P3 | ((f: number, a: number) => P3), { sides = 14, axis = UP, lobes = 0, depth = 0, phase = 0, squash = 1 } = {}) {
  if (s.coarse) sides = Math.max(7, Math.round(sides * 0.55))
  const X = unit(cross(Math.abs(axis[1]) > 0.9 ? [0, 0, 1] : UP, axis))
  const Z = cross(axis, X)
  const m = profile.length - 1
  const tone = typeof colour === "function" ? colour : () => colour
  const reach = Math.max(...profile.map((q) => q[0]))
  s.sheet(
    sides,
    m,
    (u, v) => {
      const [r, y] = profile[Math.round(v * m)]
      const a = u * TAU + phase
      const q = r * (1 - depth * (lobes ? Math.abs(Math.sin((a * lobes) / 2)) ** 0.6 * -1 + 1 : 0))
      return add(add(add(o, X, Math.cos(a) * q), Z, Math.sin(a) * q * squash), axis, y)
    },
    (u, v) => [u * TAU * reach, profile[Math.round(v * m)][1]],
    (u, v) => tone(v, u)
  )
}
export const ball = (r: number, h = r, n = 6): P2[] => Array.from({ length: n + 1 }, (_, i) => [Math.sin((i / n) * Math.PI) * r, h - Math.cos((i / n) * Math.PI) * h])

const PUMPKIN = ["#c45604", "#cc6404", "#b34d04", "#c76c06", "#bf5a04", "#cf7a0a", "#bd8f4e", "#5e6126", "#c46a08"]
function pumpkin(y: Yard, x: number, h: number, zed: number, r: number, rand: Rand, fine = true, colour?: string) {
  const tone = dye(colour ?? rand.pick(PUMPKIN), rand(0.8, 1.1))
  const tall = r * rand(0.62, 0.82)
  const lobes = Math.round(rand(8, 11))
  const n = fine ? 8 : 5
  const s = y.of("fairProduce")
  const profile = ball(r, tall, n).map(([q, v], i): P2 => [q, v - (i === n ? tall * 0.16 : i === 0 ? -tall * 0.08 : 0)])
  turned(s, [x, h, zed], profile, (f, a) => mul(tone, 0.72 + 0.36 * Math.abs(Math.sin((-a * TAU * lobes) / 2)) ** 0.7 - (f < 0.15 ? 0.2 : 0)), { sides: fine ? lobes * 4 : 12, lobes, depth: fine ? 0.13 : 0, phase: 0 })
  const lean = rand(0, TAU)
  pole(s, [x, h + tall * 1.72, zed], [x + Math.cos(lean) * r * 0.22, h + tall * 1.8 + r * 0.42, zed + Math.sin(lean) * r * 0.22], r * 0.1, r * 0.06, dye("#6d6a35"), rand, { sides: 5, crook: 0.004, knots: false })
}
function heap(y: Yard, x: number, h: number, zed: number, count: number, spread: number, r: P2, rand: Rand, fine = true) {
  const put: [number, number, number][] = []
  for (let i = 0; i < count; i++) {
    const q = rand(r[0], r[1])
    for (let t = 0; t < 24; t++) {
      const [px, pz] = [x + rand(-spread, spread), zed + rand(-spread, spread) * 0.7]
      if (put.some(([a, b, c]) => Math.hypot(a - px, b - pz) < (c + q) * 1.1)) continue
      put.push([px, pz, q])
      pumpkin(y, px, h, pz, q, rand, fine)
      break
    }
  }
}

// ── Houses ───────────────────────────────────────────────────────────────────
interface Face {
  o: P3
  right: P3
  out: P3
}
const on = (f: Face, u: number, v: number, q = 0): P3 => add(add(add(f.o, f.right, u), UP, v), f.out, q)

export function plasterPanel(s: Soup, f: Face, u0: number, v0: number, u1: number, v1: number, seed: number, hole?: [number, number, number, number]) {
  const part = (a: number, b: number, c: number, d: number) => {
    const colour = (u: number, v: number): P3 => [seed, (u - u0) / (u1 - u0), (v - v0) / (v1 - v0)]
    s.quad(on(f, a, b), on(f, c, b), on(f, c, d), on(f, a, d), [a, b], [c, b], [c, d], [a, d], colour(a, b), colour(c, b), colour(c, d), colour(a, d))
  }
  if (!hole) return part(u0, v0, u1, v1)
  const [a, b, c, d] = hole
  part(u0, v0, a, v1)
  part(c, v0, u1, v1)
  part(a, v0, c, b)
  part(a, d, c, v1)
}

function windowAt(y: Yard, f: Face, u: number, v: number, w: number, h: number, r: Rand, shutters: string | null, fine: boolean) {
  const wood = y.of("fairTimber")
  const tone = grey(r(0.75, 1.1))
  const deep = -0.16
  // The leaded light, then the reveal about it.
  y.of("fairGlass").quad(on(f, u - w / 2, v, deep), on(f, u + w / 2, v, deep), on(f, u + w / 2, v + h, deep), on(f, u - w / 2, v + h, deep), [0, 0], [w, 0], [w, h], [0, h], [r(0, 1), r(0, 1), r(0, 1)])
  const x = 0.065
  // The jambs run back past the light and out under the shutters, so no wall shows between them.
  for (const k of [-1, 1]) timber(wood, on(f, u + k * (w / 2 + 0.035), v - 0.04, -0.03), on(f, u + k * (w / 2 + 0.035), v + h + 0.04, -0.03), 0.13, 0.27, f.out, tone, r)
  timber(wood, on(f, u - w / 2 - x * 1.6, v + h + 0.03, 0.02), on(f, u + w / 2 + x * 1.6, v + h + 0.03, 0.02), 0.1, 0.27, f.out, tone, r)
  timber(wood, on(f, u - w / 2 - x * 2, v - 0.04, 0.04), on(f, u + w / 2 + x * 2, v - 0.04, 0.04), 0.085, 0.33, f.out, mul(tone, 1.15), r)
  if (fine) {
    timber(wood, on(f, u, v, deep + 0.03), on(f, u, v + h, deep + 0.03), 0.055, 0.05, f.out, mul(tone, 1.5), r, { ends: false })
    timber(wood, on(f, u - w / 2, v + h * 0.52, deep + 0.03), on(f, u + w / 2, v + h * 0.52, deep + 0.03), 0.05, 0.05, f.out, mul(tone, 1.5), r, { ends: false })
  }
  if (!shutters) return
  const leaf = 0.34
  for (const k of [-1, 1]) {
    // Both leaves lie back against the wall.
    const open = r(0.02, 0.09)
    const hinge = on(f, u + k * (w / 2 + 0.075), v - 0.03, 0.09)
    const dir = unit(add(mul(f.right, k * Math.cos(open)), f.out, Math.sin(open)))
    const flat = unit(add(mul(f.right, -k * Math.sin(open)), f.out, Math.cos(open)))
    const s = y.of("fairBoards")
    const shade = dye(shutters, r(0.8, 1.15))
    const boards = fine ? 3 : 1
    for (let i = 0; i < boards; i++) {
      const c = add(hinge, dir, (leaf * (i + 0.5)) / boards)
      timber(s, c, add(c, UP, h + 0.06), leaf / boards - 0.008, 0.035, flat, mul(shade, r(0.85, 1.15)), r)
    }
    if (fine)
      for (const q of [0.16, 0.82]) {
        const a = add(add(hinge, UP, h * q), flat, 0.028)
        timber(s, add(a, dir, 0.02), add(a, dir, leaf - 0.02), 0.075, 0.03, flat, mul(shade, 0.8), r)
        timber(y.of("fairIron"), add(add(a, dir, -0.03), flat, 0.02), add(add(a, dir, leaf * 0.7), flat, 0.02), 0.03, 0.012, flat, WHITE, r, { ends: false })
      }
  }
}

// A light shut behind boards painted in broad slanting stripes, orange on near black.
function stripedShutter(y: Yard, f: Face, u: number, v: number, w: number, h: number, r: Rand) {
  const s = y.of("fairBoards")
  const paints = [dye("#b9552a"), dye("#30241d")]
  const [wide, slant] = [0.2, 0.85]
  // The part of the opening on one side of a slanting line.
  const clip = (pts: P2[], at: number, keep: number): P2[] => {
    const d = (p: P2) => keep * (p[0] + p[1] * slant - at)
    return pts.flatMap((p, i) => {
      const q = pts[(i + 1) % pts.length]
      const [a, b] = [d(p), d(q)]
      const mid: P2 = [lerp(p[0], q[0], a / (a - b)), lerp(p[1], q[1], a / (a - b))]
      return a >= 0 ? (b >= 0 ? [p] : [p, mid]) : b >= 0 ? [mid] : []
    })
  }
  const boards = 4
  for (let i = 0; i < boards; i++) {
    const [a, b] = [-w / 2 + (w * i) / boards + 0.005, -w / 2 + (w * (i + 1)) / boards - 0.005]
    const [q, worn] = [r(0.015, 0.035), r(0.75, 1.15)]
    for (let k = -4; k < 14; k++) {
      const part = clip(clip([[a, 0], [b, 0], [b, h], [a, h]], k * wide, 1), (k + 1) * wide, -1)
      for (let j = 1; j + 1 < part.length; j++) {
        const [p0, p1, p2] = [part[0], part[j], part[j + 1]]
        s.tri(on(f, u + p0[0], v + p0[1], q), on(f, u + p1[0], v + p1[1], q), on(f, u + p2[0], v + p2[1], q), p0, p1, p2, mul(paints[((k % 2) + 2) % 2], worn))
      }
    }
  }
  const wood = y.of("fairTimber")
  const tone = grey(r(0.85, 1.1))
  for (const k of [-1, 1]) timber(wood, on(f, u + k * (w / 2 + 0.03), v - 0.05, 0.02), on(f, u + k * (w / 2 + 0.03), v + h + 0.05, 0.02), 0.1, 0.2, f.out, tone, r)
  for (const q of [0, h]) timber(wood, on(f, u - w / 2 - 0.08, v + q, 0.03), on(f, u + w / 2 + 0.08, v + q, 0.03), 0.09, 0.22, f.out, tone, r)
  for (const q of [0.2, 0.8]) timber(y.of("fairIron"), on(f, u - w / 2, v + h * q, 0.05), on(f, u + w * 0.42, v + h * q, 0.05), 0.045, 0.014, f.out, WHITE, r)
}

function doorAt(y: Yard, f: Face, u: number, v: number, w: number, h: number, r: Rand) {
  const wood = y.of("fairTimber")
  const tone = grey(r(0.8, 1.05))
  for (const k of [-1, 1]) timber(wood, on(f, u + k * (w / 2 + 0.09), v, 0.02), on(f, u + k * (w / 2 + 0.09), v + h, 0.02), 0.2, 0.3, f.out, tone, r, { hewn: true })
  timber(wood, on(f, u - w / 2 - 0.22, v + h + 0.1, 0.03), on(f, u + w / 2 + 0.22, v + h + 0.1, 0.03), 0.24, 0.34, f.out, tone, r, { hewn: true })
  const boards = 5
  const shade = dye("#6d4a31", r(0.7, 1.1))
  for (let i = 0; i < boards; i++) {
    const q = u - w / 2 + (w * (i + 0.5)) / boards
    timber(y.of("fairBoards"), on(f, q, v, -0.06), on(f, q, v + h, -0.06), w / boards - 0.012, 0.06, f.out, mul(shade, r(0.85, 1.15)), r)
  }
  for (const q of [0.18, 0.8]) timber(y.of("fairIron"), on(f, u - w / 2, v + h * q, -0.02), on(f, u + w * 0.3, v + h * q, -0.02), 0.07, 0.02, f.out, WHITE, r)
  block(y.of("fairStone"), ...on(f, u, v - 0.1, 0.3), w + 0.5, 0.2, 0.6, grey(0.9), r, Math.atan2(f.out[0], f.out[2]))
}

interface WallOptions {
  fine: number
  windows: number
  boards?: boolean
  door?: boolean
  shutters: string
  bay: number
  storey: number
  mid: boolean
  bare?: boolean
  // Close studs from floor to floor, with a broad light set straight between two of them.
  tall?: boolean
  striped?: boolean
}
function wallFace(y: Yard, f: Face, W: number, H: number, r: Rand, o: WallOptions) {
  const wood = y.of("fairTimber")
  const wall = y.of("fairPlaster")
  const hewn = o.fine >= 2
  const foot = 0.8
  const proud = 0.05
  const tone = r(0.8, 1.1)
  const beam = (a: P3, b: P3, w: number, t = 0.26) => timber(wood, a, b, w * 0.84, t, f.out, grey(tone * r(0.7, 1.2)), r, { hewn, ends: o.fine > 0, wander: 0.018 })
  // A plinth of blocks, wider than the wall.
  const s = y.of("fairStone")
  const [a, b] = [-W / 2 - 0.08, W / 2 + 0.08]
  const damp = grey(0.72)
  const lit = grey(0.95)
  s.quad(on(f, a, 0, 0.14), on(f, b, 0, 0.14), on(f, b, foot, 0.1), on(f, a, foot, 0.1), [a, 0], [b, 0], [b, foot], [a, foot], damp, damp, lit, lit)
  s.quad(on(f, a, foot, 0.1), on(f, b, foot, 0.1), on(f, b, foot + 0.02, -0.1), on(f, a, foot + 0.02, -0.1), [a, 0], [b, 0], [b, 0.2], [a, 0.2], lit)
  const floors = o.bare ? 1 : Math.max(2, Math.round((H - foot) / o.storey))
  const rise = (H - foot) / floors
  const bays = o.bare ? 1 : Math.max(2, Math.round(W / o.bay))
  const wide = W / bays
  const doorBay = o.door ? Math.floor(r(0, bays)) : -1
  for (let k = 0; k < floors; k++) {
    const [v0, v1] = [foot + rise * k, foot + rise * (k + 1)]
    const boarded = o.boards && k === 0
    const mid = o.mid && o.fine > 0
    for (let i = 0; i < bays; i++) {
      const [u0, u1] = [-W / 2 + wide * i, -W / 2 + wide * (i + 1)]
      const c = (u0 + u1) / 2
      const door = k === 0 && i === doorBay
      const glazed = !door && r() < o.windows
      const [w, h] = o.tall ? [Math.min(0.95, wide - 0.42), Math.min(1.7, rise * 0.42)] : [Math.min(0.78, wide - 0.98), Math.min(1.2, rise * 0.31)]
      const sill = v0 + (rise - h) * (o.tall ? 0.9 : mid ? 0.56 : 0.48)
      const hole: [number, number, number, number] | undefined = glazed && w > 0.35 ? [c - w / 2, sill, c + w / 2, sill + h] : undefined
      if (boarded && !door) {
        const n = Math.max(2, Math.round(wide / 0.26))
        for (let q = 0; q < n; q++) {
          const x = u0 + (wide * (q + 0.5)) / n
          const parts: P2[] = hole && x > hole[0] - 0.1 && x < hole[2] + 0.1 ? [[v0, hole[1]], [hole[3], v1]] : [[v0, v1]]
          for (const [p0, p1] of parts) timber(y.of("fairBoards"), on(f, x, p0, r(-0.02, 0.01)), on(f, x, p1, r(-0.02, 0.01)), wide / n - 0.01, 0.05, f.out, dye("#5c4433", r(0.7, 1.15)), r, { ends: false })
        }
      } else if (mid && !door) {
        const cut = hole ? sill - 0.12 : v0 + rise * 0.5
        plasterPanel(wall, f, u0, v0, u1, cut, r(0, 1))
        plasterPanel(wall, f, u0, cut, u1, v1, r(0, 1), hole)
        if (r() < 0.5) beam(on(f, u0, cut, proud - 0.02), on(f, u1, cut, proud - 0.02), 0.2, 0.2)
      } else plasterPanel(wall, f, u0, v0, u1, v1, r(0, 1) + (o.bare ? 1 : 0), hole)
      if (hole && o.striped && hewn && (i + k) % 4 === 1) stripedShutter(y, f, c, sill, w, h, r)
      else if (hole) windowAt(y, f, c, sill, w, h, r, o.fine > 0 && !o.tall ? o.shutters : null, hewn)
      if (door) doorAt(y, f, c, 0.12, 1.15, 2.35, r)
    }
    if (k) beam(on(f, -W / 2, v0, proud + 0.03), on(f, W / 2, v0, proud + 0.03), 0.32, 0.3)
  }
  beam(on(f, -W / 2, foot + 0.12, proud + 0.03), on(f, W / 2, foot + 0.12, proud + 0.03), 0.28, 0.3)
  beam(on(f, -W / 2, H - 0.14, proud + 0.02), on(f, W / 2, H - 0.14, proud + 0.02), 0.3, 0.3)
  for (let i = 0; i <= bays; i++) {
    const edge = i === 0 || i === bays
    if (o.bare && !edge) continue
    const u = -W / 2 + wide * i + (edge ? (i ? -0.16 : 0.16) : r(-0.05, 0.05))
    beam(on(f, u, foot, proud), on(f, u + r(-0.05, 0.05), H, proud), edge ? 0.34 : r(0.17, 0.26))
    // Oak pegs where the posts cross the rails.
    if (hewn) for (let k = 0; k <= floors; k++) for (const e of [-1, 1]) turned(wood, on(f, u + e * 0.045, Math.min(H - 0.14, foot + rise * k + (k ? 0 : 0.12)) + e * 0.03, proud + 0.16), [[0.024, 0], [0.02, 0.035], [0, 0.04]], grey(1.7), { sides: 6, axis: f.out })
  }
}

// Tile by tile on the slopes that are looked at, course by course on the rest. The texture is 11 tiles by 6, so a tile
// here is one of its tiles.
const TILE_U = 1 / 11
const TILE_V = 1 / 6
const [TILE_U0, TILE_V0] = [0.0575, 0.056]
export function slope(s: Soup, ridge: P3, along: P3, down: P3, width: number, length: number, r: Rand, fine: number, tone: number, hip = 0, aged = 0) {
  const face = unit(cross(down, along))
  const tw = fine > 1 ? 0.31 : 0.36
  const course = 0.37
  const rows = Math.max(3, Math.round(length / course))
  const step = length / rows
  const cols = Math.max(4, Math.round(width / tw))
  const cell = width / cols
  const [s1, s2, s3] = [r(0, 30), r(0, 30), r(0, 30)]
  const at = (u: number, v: number, q: number) => add(add(add(ridge, along, u), down, v), face, q)
  const colour = (u: number, v: number): P3 => {
    const patch = wave(u * 0.55 + v * 0.3, s1) + wave(v * 0.8 - u * 0.2, s2)
    const moss = Math.max(0, Math.min(1, patch * (1.3 + aged * 0.5) - 0.52 + aged * 0.42 + (v / length) ** 2 * 0.9 + r(-0.25, 0.25)))
    const k = tone * r(0.5, 1.2)
    // Old tiles have gone brown and grey, with a red one here and there.
    const old = aged * (r() < 0.14 ? 0.25 : r(0.75, 1.05))
    const c = lerp3([k * r(0.96, 1.12), k * r(0.84, 1), k * r(0.76, 0.96)], [k * 0.74, k * 0.92, k * 1.02], old)
    return lerp3(c, [k * 0.6, k * 0.82, k * 0.36], moss * 0.78)
  }
  // The roof dips where its purlins have given.
  const dip = (u: number, v: number) => -0.05 * Math.sin((v / length) * Math.PI) * (0.6 + 0.4 * wave(u * 0.4, s3))
  // Boards under the tiles, so no daylight comes between them, seen from below too where the eaves stand out.
  {
    const under: P3[] = [at(-width / 2, length, -0.1), at(width / 2, length, -0.1), at(width / 2 - hip, 0, -0.1), at(-width / 2 + hip, 0, -0.1)]
    s.quad(under[0], under[1], under[2], under[3], [0.1, 0.1], [0.12, 0.1], [0.12, 0.12], [0.1, 0.12], grey(0.12))
    s.quad(under[1], under[0], under[3], under[2], [0.1, 0.1], [0.12, 0.1], [0.12, 0.12], [0.1, 0.12], grey(0.3))
  }
  for (let j = 0; j < rows; j++) {
    const v1 = step * (j + 1)
    const v0 = v1 - step - 0.07
    const cut = hip * Math.max(0, 1 - (v1 - step * 0.5) / length)
    const edge = width / 2 - cut
    if (edge < 0.1) continue
    if (fine > 1) {
      for (let i = 0; i < cols; i++) {
        const c = -width / 2 + cell * (i + 0.5)
        if (Math.abs(c) > edge) continue
        const slip = r() < 0.05 ? r(0.05, 0.14) : r(-0.02, 0.03)
        const lift = 0.05 + r(0, 0.032)
        const turn = r(-0.018, 0.018)
        const k = colour(c, v1)
        const [cu, cv] = [Math.floor(r(0, 11)), Math.floor(r(0, 6))]
        const u0 = TILE_U0 + cu * TILE_U
        const top = 1 - (TILE_V0 + cv * TILE_V)
        const hw = cell * 0.53
        const d = dip(c, v1)
        const top3 = [-1, 0, 1].map((q) => at(c + q * hw - turn, v0, 0.005 + (q ? 0 : 0.05) + d))
        const low3 = [-1, 0, 1].map((q) => at(c + q * hw + turn, v1 + slip, lift + (q ? 0 : 0.05) + d))
        const tilt = [-1, 0, 1].map((q) => unit(add(face, along, q * 0.75)))
        const uv = (q: number, low: boolean): P2 => [u0 + TILE_U * (0.03 + 0.47 * q), low ? top - TILE_V * 0.985 : top - TILE_V * 0.02]
        for (let q = 0; q < 2; q++) {
          s.vertex(low3[q], tilt[q], uv(q, true), k)
          s.vertex(low3[q + 1], tilt[q + 1], uv(q + 1, true), k)
          s.vertex(top3[q + 1], tilt[q + 1], uv(q + 1, false), k)
          s.vertex(low3[q], tilt[q], uv(q, true), k)
          s.vertex(top3[q + 1], tilt[q + 1], uv(q + 1, false), k)
          s.vertex(top3[q], tilt[q], uv(q, false), k)
          // The broken front edge, dark under the lip.
          const under = [low3[q], low3[q + 1]].map((p) => add(p, face, -0.045))
          s.quad(under[0], under[1], low3[q + 1], low3[q], uv(q, true), uv(q + 1, true), uv(q + 1, true), uv(q, true), mul(k, 0.42), mul(k, 0.42), mul(k, 0.8), mul(k, 0.8))
        }
      }
    } else {
      const parts = Math.max(1, Math.round((edge * 2) / 1.3))
      const cv = Math.floor(r(0, 6))
      const top = 1 - (TILE_V0 + cv * TILE_V)
      const shift = Math.floor(r(0, 11)) * TILE_U
      for (let i = 0; i < parts; i++) {
        const [a, b] = [-edge + (edge * 2 * i) / parts, -edge + (edge * 2 * (i + 1)) / parts]
        const k = colour((a + b) / 2, v1)
        const d = dip((a + b) / 2, v1)
        const U = (x: number) => TILE_U0 + shift + (x / tw) * TILE_U
        const p = [at(a, v1, 0.07 + d), at(b, v1, 0.07 + d), at(b, v0, 0.01 + d), at(a, v0, 0.01 + d)]
        s.quad(p[0], p[1], p[2], p[3], [U(a), top - TILE_V * 0.985], [U(b), top - TILE_V * 0.985], [U(b), top], [U(a), top], k)
        s.quad(add(p[0], face, -0.07), add(p[1], face, -0.07), p[1], p[0], [U(a), top - TILE_V], [U(b), top - TILE_V], [U(b), top - TILE_V * 0.95], [U(a), top - TILE_V * 0.95], mul(k, 0.4))
      }
    }
  }
}
export function ridgeCaps(s: Soup, a: P3, b: P3, r: Rand, tone: number, aged = 0) {
  const L = len(sub(b, a))
  const n = Math.max(1, Math.round(L / 0.42))
  const along = unit(sub(b, a))
  const side = unit(cross(UP, along))
  const up = cross(along, side)
  for (let i = 0; i < n; i++) {
    const [p, q] = [lerp3(a, b, i / n), lerp3(a, b, (i + 1.12) / n)]
    const k = mul(lerp3([1, 0.92, 0.84], [0.76, 0.9, 0.94], aged), tone * r(0.65, 1.1))
    const lift = r(0, 0.02)
    const ring = (o: P3, rad: number) => [0, 1, 2, 3, 4].map((j) => { const t = Math.PI * (1.08 - (j / 4) * 1.16); const d = add(mul(side, -Math.cos(t)), up, Math.sin(t)); return { p: add(add(o, d, rad), up, lift - 0.03), n: d } })
    const [A, B] = [ring(p, 0.15), ring(q, 0.165)]
    const cu = Math.floor(r(0, 11)) * TILE_U + TILE_U0
    for (let j = 0; j < 4; j++) {
      const put = (v: { p: P3; n: P3 }, t: P2) => s.vertex(v.p, v.n, t, k)
      const [t0, t1] = [cu + (TILE_U * j) / 4, cu + (TILE_U * (j + 1)) / 4]
      put(A[j + 1], [t1, 0.92]); put(A[j], [t0, 0.92]); put(B[j], [t0, 0.8])
      put(A[j + 1], [t1, 0.92]); put(B[j], [t0, 0.8]); put(B[j + 1], [t1, 0.8])
    }
  }
}

export const fairHouse = defineBuilder(
  z
    .object({
      w: size(40),
      d: size(40),
      h: size(60),
      // 2 for the fronts round the square, 1 for the streets, 0 for what only a high view sees.
      fine: z.number().int().min(0).max(2).default(1),
      sides: z.number().int().min(0).max(2).default(1),
      windows: num(0, 1).default(0.85),
      sideWindows: num(0, 1).default(0.12),
      boards: z.boolean().default(false),
      door: z.boolean().default(false),
      mid: z.boolean().default(false),
      tall: z.boolean().default(false),
      striped: z.boolean().default(false),
      pitch: num(0.6, 2).default(1),
      hip: z.boolean().default(false),
      bareEnds: z.boolean().default(false),
      shutters: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#5e4937"),
      tone: num(0.3, 1.5).default(0.9),
      // How far the tiles have gone from red to brown and moss.
      aged: num(0, 1).default(0.85),
      bay: num(1.2, 4).default(2.15),
      storey: num(2.4, 7).default(4.4),
      chimney: z.boolean().default(false),
    })
    .strict(),
  (ctx, p) => {
    const y = new Yard(ctx)
    const r = ctx.rand
    const { w, d, h } = p
    const rise = (d / 2) * p.pitch
    ctx.footprint(0, 0, w / 2 + 0.5, d / 2 + 0.5, 0, undefined, h)
    const front: Face = { o: [0, 0, d / 2], right: [1, 0, 0], out: [0, 0, 1] }
    const rear: Face = { o: [0, 0, -d / 2], right: [-1, 0, 0], out: [0, 0, -1] }
    const ends: Face[] = [
      { o: [w / 2, 0, 0], right: [0, 0, -1], out: [1, 0, 0] },
      { o: [-w / 2, 0, 0], right: [0, 0, 1], out: [-1, 0, 0] },
    ]
    const wall = { shutters: p.shutters, bay: p.bay, storey: p.storey, mid: p.mid, tall: p.tall }
    wallFace(y, front, w, h, r.fork("front"), { ...wall, striped: p.striped, fine: p.fine, windows: p.windows, boards: p.boards, door: p.door })
    wallFace(y, rear, w, h, r.fork("rear"), { ...wall, fine: 0, windows: 0.3 })
    ends.forEach((f, i) => wallFace(y, f, d, h, r.fork(`end${i}`), { ...wall, fine: Math.min(p.fine, p.sides), windows: p.sideWindows, bay: p.tall ? p.bay : d / 2.6, mid: false, bare: p.bareEnds }))

    // A dark core, so no sun finds its way round the wall to the window frames.
    block(y.of("fairVoid"), 0, h / 2, 0, w - 1.2, h - 0.6, d - 1.2, WHITE, r)

    const s = y.of("fairTiles")
    const over = 0.6
    const half0 = d / 2 + over
    const reach = Math.hypot(half0, half0 * p.pitch)
    const verge = p.hip ? over : 0.42
    const [top, eave] = [h + rise, h - over * p.pitch]
    const wide = w + verge * 2
    const cut = p.hip ? half0 : 0
    const [q, fallen] = [half0 / reach, (half0 * p.pitch) / reach]
    slope(s, [0, top, 0], [1, 0, 0], [0, -fallen, q], wide, reach, r.fork("roof-front"), p.fine, p.tone, cut, p.aged)
    slope(s, [0, top, 0], [-1, 0, 0], [0, -fallen, -q], wide, reach, r.fork("roof-rear"), Math.min(1, p.fine), p.tone, cut, p.aged)
    const wood = y.of("fairTimber")
    const dark = grey(0.8)
    if (p.hip) {
      const half = w / 2 - d / 2
      // Timber under the hips, so no sky shows between the tiles and the caps.
      const under = y.of("fairTimber")
      timber(under, [-half, top - 0.1, 0], [half, top - 0.1, 0], 0.3, 0.3, UP, grey(0.4), r, { back: true })
      for (const k of [1, -1]) {
        slope(s, [k * half, top, 0], [0, 0, -k], [k * q, -fallen, 0], d + over * 2, reach, r.fork(`hip${k}`), p.fine, p.tone, d / 2 + over, p.aged)
        for (const e of [1, -1]) {
          const [a, b]: P3[] = [[k * half, top, 0], [k * (w / 2 + over), eave, e * (d / 2 + over)]]
          ridgeCaps(s, add(a, UP, 0.06), add(b, UP, 0.06), r, p.tone, p.aged)
          timber(under, add(a, UP, -0.12), add(b, UP, -0.12), 0.3, 0.26, UP, grey(0.4), r, { back: true })
        }
      }
      if (half > 0.1) ridgeCaps(s, [-half, top + 0.08, 0], [half, top + 0.08, 0], r, p.tone, p.aged)
    } else {
      ridgeCaps(s, [-wide / 2, top + 0.07, 0], [wide / 2, top + 0.07, 0], r, p.tone, p.aged)
      ends.forEach((f, i) => {
        const k = i ? -1 : 1
        const seed = r(0, 1)
        const at = (u: number, v: number): P3 => [seed, u / d + 0.5, (v - h) / rise]
        y.of("fairPlaster").tri(on(f, -d / 2, h), on(f, d / 2, h), on(f, 0, top), [-d / 2, h], [d / 2, h], [0, top], at(-d / 2, h), at(d / 2, h), at(0, top))
        if (p.fine > 0) {
          for (const u of [-d * 0.22, 0, d * 0.22]) timber(wood, on(f, u, h, 0.05), on(f, u, h + rise * (1 - (2 * Math.abs(u)) / d) - 0.1, 0.05), 0.24, 0.2, f.out, grey(r(0.8, 1.1)), r, { hewn: p.fine > 1 })
          timber(wood, on(f, -d * 0.27, h + rise * 0.45, 0.07), on(f, d * 0.27, h + rise * 0.45, 0.07), 0.24, 0.22, f.out, dark, r)
        }
        // Barge boards on the verge.
        for (const e of [-1, 1]) timber(wood, [k * (wide / 2 - 0.02), top - 0.12, 0], [k * (wide / 2 - 0.02), eave - 0.1, e * (d / 2 + over)], 0.3, 0.07, [k, 0, 0], dark, r, { back: true })
      })
    }
    // The boarded underside, the rafters' feet and a board along the eaves.
    for (const e of [1, -1]) {
      const [a, b]: P3[] = [[-wide / 2, eave - 0.06, e * (d / 2 + over)], [wide / 2, eave - 0.06, e * (d / 2 + over)]]
      const [c, g]: P3[] = [[wide / 2, h - 0.02, e * (d / 2 - 0.02)], [-wide / 2, h - 0.02, e * (d / 2 - 0.02)]]
      const board = y.of("fairBoards")
      const k = dye("#4a3626")
      if (e > 0) board.quad(b, a, g, c, [wide, 0], [0, 0], [0, 0.9], [wide, 0.9], k)
      else board.quad(a, b, c, g, [0, 0], [wide, 0], [wide, 0.9], [0, 0.9], k)
      timber(wood, add(a, UP, 0.02), add(b, UP, 0.02), 0.16, 0.06, [0, 0, e], dark, r)
      if (p.fine > 0 && e > 0)
        for (let x = -w / 2 + 0.3; x < w / 2; x += 0.72) timber(wood, [x, h - 0.2, d / 2 - 0.05], [x, eave - 0.14, d / 2 + over - 0.06], 0.13, 0.16, [1, 0, 0], dark, r, { back: true })
    }
    if (p.hip)
      for (const k of [1, -1]) {
        const board = y.of("fairBoards")
        const [a, b]: P3[] = [[k * (w / 2 + over), eave - 0.06, -(d / 2 + over)], [k * (w / 2 + over), eave - 0.06, d / 2 + over]]
        const [c, g]: P3[] = [[k * (w / 2 - 0.02), h - 0.02, d / 2], [k * (w / 2 - 0.02), h - 0.02, -d / 2]]
        const wideD = d + over * 2
        const tone = dye("#4a3626")
        if (k > 0) board.quad(a, b, c, g, [0, 0], [wideD, 0], [wideD, 0.9], [0, 0.9], tone)
        else board.quad(b, a, g, c, [wideD, 0], [0, 0], [0, 0.9], [wideD, 0.9], tone)
        timber(wood, add(a, UP, 0.02), add(b, UP, 0.02), 0.16, 0.06, [k, 0, 0], dark, r)
        if (p.fine > 0) for (let x = -d / 2 + 0.3; x < d / 2; x += 0.72) timber(wood, [k * (w / 2 - 0.05), h - 0.2, x], [k * (w / 2 + over - 0.06), eave - 0.14, x], 0.13, 0.16, [0, 0, 1], dark, r, { back: true })
      }
    if (p.chimney) {
      const [x, zed] = [w * r(-0.3, 0.3), -d * 0.16]
      const tall = top + 1.1
      const brick = y.of("fairBrick")
      for (const f of [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]] as P3[]) {
        const right = cross(UP, f)
        const g: Face = { o: [x, h + rise * 0.4, zed], right, out: f }
        const t = tall - g.o[1]
        brick.quad(on(g, -0.48, 0, 0.48), on(g, 0.48, 0, 0.48), on(g, 0.48, t, 0.48), on(g, -0.48, t, 0.48), [0, 0], [0.96, 0], [0.96, t], [0, t], grey(0.8))
      }
      block(y.of("fairStone"), x, tall + 0.08, zed, 1.2, 0.18, 1.2, grey(0.7), r)
      for (const k of [-0.22, 0.22]) turned(y.of("fairProduce"), [x + k, tall + 0.16, zed], [[0.14, 0], [0.12, 0.3], [0.16, 0.44], [0.1, 0.44]], dye("#8a4a2e"), { sides: 9 })
    }
    y.pour()
  }
)

// ── Cloth ────────────────────────────────────────────────────────────────────
// A cloth's uv is in metres of canvas. A whole number in u is a seam, so a panel is a metre wide.
// How far cloth that has been let settle lies from flat, at `x` metres along it and `t` of the way down.
const settled = (c: typeof VALANCE) => {
  const raw = Uint8Array.from(atob(c.data), (q) => q.charCodeAt(0))
  const at = (i: number, j: number, q: number) => (((raw[(j * c.nu + (((i % c.nu) + c.nu) % c.nu)) * 3 + q] << 24) >> 24) / 127) * 0.3
  return (x: number, t: number): P3 => {
    const [a, b] = [(x / c.span) * c.nu, Math.min(0.9999, Math.max(0, t)) * (c.nv - 1)]
    const [i, j] = [Math.floor(a), Math.floor(b)]
    const mix = (q: number) => lerp(lerp(at(i, j, q), at(i + 1, j, q), a - i), lerp(at(i, j + 1, q), at(i + 1, j + 1, q), a - i), b - j)
    return [mix(0), mix(1), mix(2)]
  }
}
const front1 = settled(VALANCE)
const curtain1 = settled(CURTAIN)
const ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
// It lies over its rails and bellies between them, wrinkles run out of the corners, and its front and ends fall past the rails.
function awningCloth(y: Yard, o: { w: number; front: number; back: number; zf: number; zb: number; sag: number; drop: number; slant: number; colour: P3; hem: P3; seed: number; nu: number; nv: number; end?: number; ridge?: { z: number; y: number }; top?: P3; patch?: boolean }) {
  const { w, seed } = o
  const L = Math.hypot(o.zf - o.zb, o.back - o.front)
  const ties = Math.max(2, Math.round(w / 1.8))
  const rays = (dx: number, dy: number, k: number, reach: number, n = 9) => {
    const d = Math.hypot(dx, dy)
    return Math.exp(-d / reach) * Math.min(1, d / 0.35) * Math.sin(Math.atan2(dy, dx) * n + k)
  }
  // The front edge dips between the places it is tied.
  const dips = (x: number) => { let d = 1; for (let i = 0; i <= ties; i++) d *= 1 - Math.exp(-(((x + w / 2 - (w * i) / ties) / 0.42) ** 2)); return 0.06 * d }
  const roof = (a: number, t: number): { p: P3; f: number } => {
    const x = -w / 2 + w * a
    const across = Math.sin(a * Math.PI) ** 0.6
    const zed = lerp(o.zb, o.zf, t)
    // With a ridge rail the cloth climbs to it from the back and falls from it to the front.
    const g = o.ridge
    const past = g ? ease(g.z - 0.06, g.z + 0.06, zed) : 0
    const lie = g ? lerp(lerp(o.back, g.y, Math.min(1, (zed - o.zb) / (g.z - o.zb))), lerp(g.y, o.front, Math.max(0, (zed - g.z) / (o.zf - g.z))), past) : lerp(o.back, o.front, t)
    const belly = across * (0.8 * Math.sin(t * 2 * Math.PI) ** 2 + 0.3 * Math.sin(t * Math.PI)) * (g ? 1 - ease(g.z - 0.7, g.z - 0.1, zed) : 1)
    let f = 0
    for (const [cx, cz, k] of [[-w / 2, o.zf, 1], [w / 2, o.zf, 2], [-w / 2, o.zb, 3], [w / 2, o.zb, 4], [0, o.zf, 5]]) f += rays(x - cx, zed - cz, k * 1.9 + seed, 1.5) * 0.035
    f += wave(x * 0.62 + t * 1.7, seed) * 0.05 + wave(t * 3.1 - x * 0.35, seed + 4) * 0.03
    return { p: [x, lie - dips(x) * ease(0.75, 1, t) - o.sag * belly + f * across * Math.sin(t * Math.PI) ** 0.4, zed], f }
  }
  // The fall off the front rail. Broad folds fan from the corners, and the settled cloth lies over them.
  const fall = (a: number, t: number, folded: boolean): { p: P3; f: number } => {
    const x = -w / 2 + w * a
    const down = o.drop * t
    let f = 0
    for (let i = 0; i <= ties; i++) {
      const c = -w / 2 + (w * i) / ties
      const corner = i === 0 || i === ties
      f += rays(x - c, down + 0.03, i * 2.3 + seed, corner ? 2.2 : 0.8, corner ? 11 : 8) * (corner ? 0.085 : 0.035)
    }
    f += 0.03 * Math.sin((x + down * 1.1) * 2.1 + 1.7 * wave(x * 0.34, seed + 6)) * t
    const nick = Math.max(0, Math.sin(x * 2.3 + seed * 5)) ** 60 * 0.05 + Math.max(0, Math.sin(x * 5.9 + seed * 2)) ** 90 * 0.03
    const hem = 1 + 0.035 * wave(x * 0.8, seed + 7) + 0.012 * wave(x * 6.3, seed) + 0.006 * wave(x * 17, seed + 1) - nick
    const [qx, qy, qz] = folded ? front1(x + seed * 3, t) : [0, 0, 0]
    const k = 0.42 * Math.min(1, t * 8)
    const at: P3 = [x + qx * Math.min(1, t * 6), o.front - dips(x) - down * hem + qy * t * 0.5, o.zf + 0.04 + o.slant * down * (1 - 0.22 * t) + f + qz * k]
    // It leaves the rail exactly where the roof ends.
    return { p: lerp3(roof(a, 1).p, at, ease(0, 0.14, t)), f: f * 0.75 + qz * k * 0.6 }
  }
  const depth = (f: number, k: number) => Math.min(1.12, Math.max(0.58, 1 + f * k))
  y.of("fairCanvas").sheet(o.nu, o.nv, (a, b) => roof(a, b).p, (a, b) => [w * a + seed * 3, L * b + seed], (a, b) => mul(o.top ? lerp3(o.top, o.colour, ease(0.8, 1, b)) : o.colour, depth(roof(a, b).f, 3.4)))
  const rows = Math.max(5, Math.round(o.drop * (o.nu > 100 ? 26 : 12)))
  const edge = 0.07 / o.drop
  const seam = (f: number) => (f < edge ? o.hem : o.colour)
  y.of("fairValance").sheet(o.nu, rows, (a, b) => fall(a, 1 - b, true).p, (a, b) => [w * a + seed * 3, -(1 - b) * Math.min(1, o.drop + 0.15)], (a, b) => mul(seam(b), depth(fall(a, 1 - b, true).f, 3)), (a, b) => fall(a, 1 - b, false).p)
  if (o.nu > 100) {
    // Threads have come away along the hem.
    const r = y.rand
    for (let x = 0; x < w; x += r(0.015, 0.05)) {
      const p = fall(x / w, 0.995, true).p
      const [long, lean] = [r(0.008, 0.045), r(-0.02, 0.02)]
      y.of("fairValance").tri([p[0] - 0.003, p[1] + 0.004, p[2]], [p[0] + lean, p[1] - long, p[2] + r(-0.006, 0.01)], [p[0] + 0.003, p[1] + 0.004, p[2]], [x, -0.9], [x, -0.92], [x + 0.01, -0.9], mul(o.hem, r(0.8, 1.2)))
    }
  }
  if (o.patch) {
    // A square of older cloth sewn over a tear.
    const [a0, a1, t0, t1] = [0.585, 0.64, 0.4, 0.72]
    const lap = (u: number, v: number, q: number): P3 => add(fall(lerp(a0, a1, u) + 0.002 * Math.sin(v * 9), lerp(t1, t0, v) + 0.006 * Math.sin(u * 7), true).p, [0, 0, 1], q)
    y.of("fairValance").sheet(12, 10, (u, v) => lap(u, v, 0.007), (u, v) => [u * 0.34 + 5.4, v * 0.3 - 0.8], (u, v) => mul(o.colour, 0.62 + 0.1 * Math.min(1, 8 * Math.min(u, 1 - u, v, 1 - v))))
    const thread = y.of("fairTimber")
    for (const [n, line] of [[11, (q: number) => [q, 0.05]], [11, (q: number) => [q, 0.95]], [10, (q: number) => [0.05, q]], [10, (q: number) => [0.95, q]]] as [number, (q: number) => P2][])
      for (let i = 0; i < n; i++) {
        const [p, q] = [line((i + 0.2) / n), line((i + 0.7) / n)]
        timber(thread, lap(p[0], p[1], 0.011), lap(q[0], q[1], 0.011), 0.004, 0.003, [0, 0, 1], grey(0.8), y.rand, { ends: false })
      }
  }
  // The ends turn the corner with the front and shorten toward the back.
  const end = o.end ?? 0.28
  for (const e of [-1, 1]) {
    const side = (q: number, t: number, folded: boolean): P3 => {
      const long = lerp(o.drop, end, ease(0, 0.4, q)) * (1 + 0.1 * wave(q * 9, seed + e))
      const down = long * t
      const [, , z] = folded ? front1(q * L + seed + e, t) : [0, 0, 0]
      const lie = roof(e > 0 ? 1 : 0, 1 - q).p
      const at: P3 = [lie[0] + e * (0.015 + 0.10 * t + z * 1.1), lie[1] - down, lie[2]]
      return lerp3(fall(e > 0 ? 1 : 0, down / o.drop, folded).p, at, ease(0, 0.16, q))
    }
    const q = (u: number) => (e > 0 ? u : 1 - u)
    y.of("fairValance").sheet(Math.max(16, Math.round(o.nu / 3)), 7, (u, v) => side(q(u), 1 - v, true), (u, v) => [q(u) * L + seed, -(1 - v) * 0.6], (u, v) => mul(v < 0.16 ? o.hem : o.colour, 0.82 + 0.16 * v), (u, v) => side(q(u), 1 - v, false))
  }
}
// A curtain from a rail, in the folds it settled into. `depth` is how deep they lie.
function hanging(s: Soup, a: P3, b: P3, h: number, colour: P3, seed: number, depth: number, nu = 40, nv = 8, out: P3 = [0, 0, 1]) {
  const L = len(sub(b, a))
  const along = unit(sub(b, a))
  const k = depth / 0.16
  const flat = (u: number, v: number) => add(lerp3(a, b, u), UP, -h * (1 - v) * (1 + 0.012 * wave(u * L * 2, seed)))
  s.sheet(
    nu,
    nv,
    (u, v) => { const [x, , z] = curtain1(u * L + seed, 1 - v); return add(add(flat(u, v), out, z * k), along, x * k) },
    (u, v) => [u * L + seed, (v - 1) * CURTAIN.tall],
    (u, v) => mul(colour, Math.min(1.2, Math.max(0.42, 0.88 + curtain1(u * L + seed, 1 - v)[2] * 1.5 + 0.09 * wave(u * L * 1.1 + v * 1.7, seed)))),
    flat
  )
}
function lashing(s: Soup, o: P3, axis: P3, r: number) {
  const X = unit(cross(Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : UP, axis))
  const Z = cross(axis, X)
  for (let k = 0; k < (s.coarse ? 2 : 4); k++) {
    const c = add(o, axis, (k - 1.5) * 0.022)
    s.sheet(s.coarse ? 6 : 10, 3, (u, v) => { const [a, t] = [u * TAU, v * TAU]; const q = r + 0.013 * Math.cos(t); return add(add(add(c, X, Math.cos(a) * q), Z, Math.sin(a) * q), axis, 0.013 * Math.sin(t)) }, (u, v) => [u, v], () => dye("#7d6746"))
  }
}

// ── Goods ────────────────────────────────────────────────────────────────────
const STONES = ["#2aa893", "#4fb7ac", "#38a99c", "#efe6cf", "#3aa88a", "#b3202c", "#e9f0ec", "#3f9fc0", "#5cc0b2"]
function jewel(y: Yard, o: P3, r: number, rand: Rand, up: P3, stone?: string) {
  const gold = y.of("fairGold")
  const tone = rand() < 0.82 ? dye("#e0b04c", rand(0.9, 1.1)) : dye("#cfd2d4")
  const gem = dye(stone ?? rand.pick(STONES))
  const kind = rand()
  const lean = unit(add(up, [rand(-1, 1), 0, rand(-0.2, 1)], 0.16))
  up = lean
  const X0 = unit(cross(Math.abs(up[1]) > 0.98 ? [0, 0, 1] : UP, up))
  const Z0 = cross(up, X0)
  const spin = rand(-0.7, 0.7)
  const X = add(mul(X0, Math.cos(spin)), Z0, Math.sin(spin))
  const Z = cross(up, X)
  const cut = (c: P3, q: number, k = gem) => {
    // A cut stone: a table, a crown and a girdle.
    const s = y.of("fairGem")
    const n = 7
    const at = (i: number, rad: number, h: number) => add(add(add(c, X, Math.cos((i / n) * TAU) * rad), Z, Math.sin((i / n) * TAU) * rad), up, h)
    for (let i = 0; i < n; i++) {
      const lit = mul(k, 0.55 + 0.9 * Math.abs(Math.sin(i * 1.9 + c[0] * 40)))
      s.quad(at(i + 1, q, 0), at(i, q, 0), at(i + 0.5, q * 0.62, q * 0.55), at(i + 1.5, q * 0.62, q * 0.55), [0, 0], [1, 0], [1, 1], [0, 1], lit)
      s.tri(add(c, up, q * 0.6), at(i + 1.5, q * 0.62, q * 0.55), at(i + 0.5, q * 0.62, q * 0.55), [0, 0], [1, 0], [1, 1], mul(k, 1.25))
    }
  }
  // A round stone, high and smooth, lit along its shoulder.
  const dome = (c: P3, q: number, k = gem) => turned(y.of("fairGem"), c, [[q, 0], [q * 0.94, q * 0.3], [q * 0.72, q * 0.56], [q * 0.4, q * 0.72], [0, q * 0.78]], (f, a) => mul(k, 0.7 + 0.5 * f + 1.1 * Math.max(0, Math.cos(a * TAU - 2)) ** 6 * (f > 0.3 && f < 0.8 ? 1 : 0)), { sides: 11, axis: up })
  // Its setting: a solid plate of gold with a raised collar.
  const plate = (c: P3, q: number) => turned(gold, c, [[q * 1.05, 0], [q, q * 0.14], [q * 0.8, q * 0.2], [q * 0.76, q * 0.34], [q * 0.62, q * 0.34], [0, q * 0.16]], (f) => mul(tone, 0.75 + 0.45 * f), { sides: 14, axis: up })
  const at = (a: number, b: number, h = 0) => add(add(add(o, X, a * r), Z, b * r), up, h * r)
  const bead = (c: P3, q: number) => turned(gold, c, ball(q, q * 0.8, 4), mul(tone, 1.1), { sides: 6, axis: up })
  if (kind < 0.55) {
    // A brooch: a great stone in a wreath of small ones.
    plate(o, r * 0.78)
    dome(at(0, 0, 0.22), r * 0.5)
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * TAU
      const c = at(Math.cos(t) * 0.84, Math.sin(t) * 0.84, 0.04)
      if (i % 3 === 0) dome(c, r * 0.13)
      else bead(c, r * 0.115)
    }
  } else if (kind < 0.75) {
    // A cross of stones on a pin.
    plate(o, r * 0.44)
    cut(at(0, 0, 0.12), r * 0.34)
    for (let i = 0; i < 4; i++) {
      const t = (i / 4) * TAU + 0.4
      const c = at(Math.cos(t) * 0.7, Math.sin(t) * 0.7)
      plate(c, r * 0.3)
      dome(add(c, up, r * 0.08), r * 0.2)
      bead(at(Math.cos(t + 0.78) * 0.62, Math.sin(t + 0.78) * 0.62), r * 0.11)
    }
  } else if (kind < 0.87) {
    // A ring stood in its roll.
    const c = add(o, up, r * 0.34)
    gold.sheet(14, 5, (u, v) => { const [a, t] = [u * TAU, v * TAU]; const q = r * 0.42 + r * 0.09 * Math.cos(t); return add(add(add(c, X, Math.cos(a) * q), up, Math.sin(a) * q), Z, r * 0.09 * Math.sin(t)) }, (u, v) => [u, v], () => tone)
    turned(gold, add(c, up, r * 0.36), [[r * 0.2, 0], [r * 0.34, r * 0.14], [r * 0.3, r * 0.2]], tone, { sides: 9, axis: up })
    dome(add(c, up, r * 0.5), r * 0.29)
  } else {
    // A drop hung from a smaller stone.
    plate(at(0, -0.55), r * 0.32)
    dome(at(0, -0.55, 0.1), r * 0.21)
    bead(at(0, -0.12, 0.05), r * 0.1)
    plate(at(0, 0.36), r * 0.52)
    dome(at(0, 0.36, 0.14), r * 0.36)
  }
}
function jewelTray(y: Yard, x: number, h: number, zed: number, w: number, d: number, lining: string, rand: Rand, tilt = 0.24, lid = false) {
  const wood = y.of("fairBoards")
  const [cs, sn] = [Math.cos(tilt), Math.sin(tilt)]
  const up: P3 = [0, cs, sn]
  const deep: P3 = [0, sn, -cs]
  const o: P3 = [x, h + (d / 2) * sn + 0.012, zed]
  const at = (a: number, b: number, c: number): P3 => add(add(add(o, [1, 0, 0], a), deep, b), up, c)
  const k = dye("#6a4226", rand(0.85, 1.15))
  for (const e of [-1, 1]) {
    timber(wood, at(-w / 2, (e * d) / 2, 0.035), at(w / 2, (e * d) / 2, 0.035), 0.022, 0.085, up, k, rand, { back: true })
    timber(wood, at((e * w) / 2, -d / 2, 0.035), at((e * w) / 2, d / 2, 0.035), 0.022, 0.085, up, k, rand, { back: true })
  }
  // A prop under the back edge.
  block(wood, x, h + (d * sn) / 2, zed - (d / 2) * cs, w * 0.9, d * sn, 0.03, mul(k, 0.6), rand)
  // Its lid stands open behind it.
  if (lid) for (let i = 0; i < 3; i++) timber(wood, [x - w / 2, h + d * sn + 0.05 + i * 0.075, zed - (d / 2) * cs - 0.035 - i * 0.012], [x + w / 2, h + d * sn + 0.05 + i * 0.075, zed - (d / 2) * cs - 0.035 - i * 0.012], 0.07, 0.02, unit([0, 0.2, 1]), mul(k, rand(0.8, 1.2)), rand, { back: true })
  // Padded rolls of velvet, the jewels in the valleys between them.
  const velvet = y.of("fairVelvet")
  const rolls = Math.max(2, Math.round(d / 0.15))
  const c = dye(lining)
  velvet.sheet(4, rolls * 6, (u, v) => at(lerp(-w / 2, w / 2, u) * 0.97, lerp(-d / 2, d / 2, v) * 0.97, 0.026 + 0.022 * Math.abs(Math.sin(v * rolls * Math.PI))), (u, v) => [u * w, v * d], (_, v) => mul(c, 0.55 + 0.75 * Math.abs(Math.sin(v * rolls * Math.PI))))
  const cols = Math.round(w / 0.128)
  for (let j = 0; j < rolls; j++)
    for (let i = 0; i < cols; i++) {
      if (rand() < 0.06) continue
      jewel(y, at(lerp(-w / 2, w / 2, (i + 0.5) / cols) + rand(-0.008, 0.008), lerp(-d / 2, d / 2, (j + 0.5) / rolls), 0.047), rand(0.043, 0.053), rand, up)
    }
}
// Carpets folded and laid flat, one on another. Each is a soft slab with its fold to the front.
function foldedAt(y: Yard, x: number, h: number, zed: number, w: number, d: number, colours: string[], r: Rand) {
  let up = h
  for (const c of colours) {
    const [thick, k, wide, seed] = [r(0.085, 0.115), dye(c), w * r(0.9, 1), r(0, 9)]
    const [x0, base] = [x + r(-0.04, 0.04), up]
    const turn = r(-0.03, 0.03)
    const ring = 16
    y.of("fairRug").sheet(26, ring, (u, v) => {
      const a = v * TAU
      const [cs, sn] = [Math.cos(a), Math.sin(a)]
      const slack = 1 + 0.16 * wave(u * 6, seed) - 0.5 * (2 * u - 1) ** 14
      const q = x0 + wide * (u - 0.5)
      const zq = zed + Math.sign(cs) * Math.abs(cs) ** 0.35 * d * 0.5 + 0.018 * wave(u * 5, seed + 2) + (u - 0.5) * turn
      return [q, base + thick * (0.5 + 0.5 * Math.sign(sn) * Math.abs(sn) ** 0.7) * slack - 0.015 * Math.sin(u * Math.PI), zq]
    }, (u, v) => [u * wide, v * d * 2.2], (_, v) => mul(k, 0.72 + 0.34 * Math.max(0, Math.sin(v * TAU))))
    up += thick * 0.93
  }
}
function basketAt(y: Yard, x: number, h: number, zed: number, r: number, tall: number, rand: Rand) {
  const s = y.of("fairWicker")
  const k = dye("#a9814d", rand(0.8, 1.1))
  turned(s, [x, h, zed], [[r * 0.72, 0], [r * 0.84, tall * 0.3], [r * 0.95, tall * 0.7], [r, tall], [r * 0.9, tall], [r * 0.8, tall * 0.35], [0, tall * 0.3]], k, { sides: 18 })
  s.sheet(20, 4, (u, v) => { const [a, t] = [u * TAU, v * TAU]; const q = r * 0.97 + 0.022 * Math.cos(t); return [x + Math.cos(a) * q, h + tall + 0.022 * Math.sin(t), zed + Math.sin(a) * q] }, (u, v) => [u * r * 6, v * 0.1], () => mul(k, 1.2))
}
function bowlAt(y: Yard, name: string, x: number, h: number, zed: number, r: number, colour: P3, fill: P3 | null, rand: Rand) {
  turned(y.of(name), [x, h, zed], [[r * 0.45, 0], [r * 0.5, r * 0.08], [r * 0.86, r * 0.36], [r, r * 0.62], [r * 0.93, r * 0.62], [r * 0.7, r * 0.34], [0, r * 0.2]], colour, { sides: 18 })
  if (fill) turned(y.of("fairProduce"), [x, h + r * 0.46, zed], [[r * 0.9, 0], [r * 0.6, r * 0.24 * rand(0.8, 1.3)], [r * 0.22, r * 0.5], [0, r * 0.56]], (f) => mul(fill, 0.8 + 0.35 * f), { sides: 16 })
}
function jarAt(y: Yard, x: number, h: number, zed: number, r: number, tall: number, colour: P3) {
  turned(y.of("fairPot"), [x, h, zed], [[r * 0.55, 0], [r * 0.9, tall * 0.28], [r, tall * 0.52], [r * 0.78, tall * 0.78], [r * 0.5, tall * 0.88], [r * 0.6, tall], [r * 0.46, tall], [r * 0.4, tall * 0.8], [0, tall * 0.7]], colour, { sides: 16 })
}
function crateAt(y: Yard, x: number, h: number, zed: number, w: number, tall: number, d: number, yaw: number, rand: Rand, colour = "#846a4e") {
  const s = y.of("fairBoards")
  const [c, k] = [Math.cos(yaw), Math.sin(yaw)]
  const X: P3 = [c, 0, -k]
  const Z: P3 = [k, 0, c]
  const o: P3 = [x, h, zed]
  const tone = dye(colour, rand(0.85, 1.1))
  const at = (a: number, b: number, e: number): P3 => add(add(add(o, X, a), UP, b), Z, e)
  const n = Math.max(3, Math.round(tall / 0.15))
  for (const [f, side, L, D] of [[Z, X, w, d], [mul(Z, -1), X, w, d], [X, Z, d, w], [mul(X, -1), Z, d, w]] as [P3, P3, number, number][]) {
    for (let i = 0; i < n; i++) {
      const m = add(add(o, f, D / 2 - 0.02), UP, (tall * (i + 0.5)) / n)
      timber(s, add(m, side, -L / 2), add(m, side, L / 2), tall / n - 0.012, 0.03, f, mul(tone, rand(0.75, 1.15)), rand)
    }
    for (const e of [-1, 1]) {
      const m = add(add(o, f, D / 2 + 0.008), side, e * (L / 2 - 0.045))
      timber(s, m, add(m, UP, tall), 0.085, 0.035, f, mul(tone, 0.85), rand)
    }
  }
  for (let i = 0; i < 4; i++) { const e = d * ((i + 0.5) / 4 - 0.5); timber(s, at(-w / 2, tall - 0.015, e), at(w / 2, tall - 0.015, e), d / 4 - 0.012, 0.03, UP, mul(tone, rand(0.85, 1.2)), rand) }
}
// A barrel stood on its end, its staves dark between the hoops.
function barrelAt(y: Yard, x: number, zed: number, R: number, tall: number, r: Rand) {
  const k = dye("#8f6c4c", r(0.85, 1.1))
  turned(y.of("fairBoards"), [x, 0, zed], [[R * 0.82, 0], [R * 0.94, tall * 0.22], [R, tall * 0.5], [R * 0.94, tall * 0.78], [R * 0.83, tall], [R * 0.76, tall], [R * 0.76, tall * 0.93], [0, tall * 0.93]], (f, a) => mul(k, 0.95 + 0.55 * Math.abs(Math.sin(a * TAU * 9)) ** 0.4 - (f > 0.8 ? 0.15 : 0)), { sides: 54 })
  for (const [f, q] of [[0.05, 0.85], [0.26, 0.955], [0.7, 0.965], [0.92, 0.87]]) turned(y.of("fairIron"), [x, tall * f, zed], [[R * q, 0], [R * (q + 0.035), 0.004], [R * (q + 0.035), 0.05], [R * q, 0.054]], WHITE, { sides: 26 })
}
// A counter of boards on legs. `skirt` is how far its boarded front comes down.
function counter(y: Yard, w: number, zf: number, zb: number, h: number, skirt: number, rand: Rand, colour: string, upright = false) {
  const s = y.of("fairBoards")
  const tone = dye(colour)
  const n = Math.max(3, Math.round((zf - zb) / 0.27))
  for (let i = 0; i < n; i++) {
    const c = lerp(zb, zf, (i + 0.5) / n)
    timber(s, [-w / 2 + rand(-0.04, 0.03), h - 0.03, c], [w / 2 + rand(-0.03, 0.04), h - 0.03, c], (zf - zb) / n - 0.006, upright ? 0.1 : 0.07, UP, mul(tone, rand(0.8, 1.2)), rand, { hewn: true, back: true, wander: 0.004 })
  }
  if (upright) for (const e of [-0.47, -0.16, 0.17, 0.47]) for (const c of [0.1, 0.36, 0.62]) turned(y.of("fairIron"), [w * e, h + 0.02, zf - c], [[0.013, 0], [0.01, 0.004], [0, 0.005]], WHITE, { sides: 6 })
  const [front, inset] = [zf - 0.12, 0.09]
  // Two broad boards, one over the other, or a few narrower ones. Each is butted from two lengths.
  const rows = upright ? 2 : Math.max(1, Math.round(skirt / 0.24))
  for (let i = 0; i < rows; i++) {
    const v = h - 0.07 - (skirt * (i + 0.5)) / rows
    const ends = upright ? [-w / 2 + inset, w * [0.21, -0.12][i % 2], w / 2 - inset] : [-w / 2 + inset, w / 2 - inset]
    for (let k = 0; k + 1 < ends.length; k++) {
      const [a, b] = [ends[k] + 0.002, ends[k + 1] - 0.002]
      timber(s, [a, v + rand(-0.004, 0.004), front], [b, v + rand(-0.004, 0.004), front + rand(-0.006, 0.006)], skirt / rows - (upright ? 0.004 : 0.008), 0.045, [0, 0, 1], mul(tone, upright ? rand(0.6, 0.78) : rand(0.7, 1.05)), rand, { back: true })
      if (upright) for (const x of [a + 0.06, b - 0.06]) for (const e of [-0.07, 0.07]) turned(y.of("fairIron"), [x, v + e, front + 0.022], [[0.012, 0], [0.009, 0.004], [0, 0.005]], WHITE, { sides: 6, axis: [0, 0, 1] })
    }
  }
  for (const e of [-1, 1]) {
    for (const c of [front, zb + 0.12]) timber(y.of("fairTimberWarm"), [e * (w / 2 - 0.12), 0, c + 0.03], [e * (w / 2 - 0.12), h - 0.06, c + 0.03], 0.15, 0.13, [0, 0, 1], grey(rand(0.8, 1)), rand, { hewn: true, back: true })
    const v = h - 0.07 - skirt / 2
    for (let i = 0; i < 3; i++) timber(s, [e * (w / 2 - 0.08), v + (i - 1) * (skirt / 3), zb + 0.08], [e * (w / 2 - 0.08), v + (i - 1) * (skirt / 3), front], skirt / 3 - 0.01, 0.03, [e, 0, 0], mul(tone, 0.75), rand)
  }
}

const GOODS = ["jewels", "spices", "produce", "pots", "cloth", "game", "baskets", "none"] as const
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)
export const fairStall = defineBuilder(
  z
    .object({
      w: size(20),
      d: size(20),
      front: size(8),
      rise: num(-2, 4),
      // The footprint's height, as the plan has it. Left out, the roof's own.
      tall: size(12).optional(),
      drop: num(0.1, 1.6).default(0.42),
      cloth: hex,
      hem: hex.optional(),
      // The roof's own colour, where the front was cut from another cloth.
      top: hex.optional(),
      rear: hex.default("#6b4a30"),
      goods: z.enum(GOODS).default("produce"),
      fine: z.boolean().default(false),
      // One of a long row, never stood beside.
      coarse: z.boolean().default(false),
      sag: num(0, 1).default(0.24),
      // How far the front falls forward for each metre it drops.
      slant: num(0, 1.5).default(0.28),
      barrels: z.boolean().default(false),
    })
    .strict(),
  (ctx, p) => {
    const y = new Yard(ctx, p.coarse)
    const r = ctx.rand
    const { w, d } = p
    ctx.footprint(0, 0, w / 2 + 0.6, d / 2 + 0.9, 0, undefined, p.tall ?? p.front + p.rise)
    const [zf, zb] = [d / 2 + 0.3, -d / 2 - 0.05]
    const rear = p.front + p.rise
    const log = y.of("fairLog")
    const bark = () => dye("#9a7650", r(0.7, 1.05))
    const seed = r(0, 9)
    // Four poles, taller than the beams they carry, and the beams lashed across them.
    const post = (x: number, zed: number, h: number) => pole(log, [x + r(-0.05, 0.05), -0.03, zed + r(-0.03, 0.03)], [x, h, zed], 0.088, 0.066, bark(), r, { crook: 0.035 })
    const ropes = y.of("fairRope")
    const jewels = p.goods === "jewels"
    // The jeweller's front posts stand back a little, under a ridge rail the cloth folds over.
    const ridge = jewels ? { z: zf - 0.34, y: p.front + 0.27 } : undefined
    for (const e of [-1, 1]) {
      const x = e * (w / 2 - 0.06)
      if (!ridge) {
        post(x, zf - 0.02, p.front - 0.06)
        lashing(ropes, [x, p.front - 0.14, zf - 0.02], UP, 0.095)
      }
      post(x, zb, rear - 0.05)
      lashing(ropes, [x, rear - 0.1, zb], UP, 0.09)
      pole(log, ridge ? [x - e * 0.16, ridge.y - 0.14, ridge.z] : [x + e * 0.02, p.front - 0.09, zf - 0.02], [x + e * 0.02 - (ridge ? e * 0.1 : 0), rear - 0.12, zb], 0.05, 0.045, bark(), r, { sides: 7, crook: 0.015 })
    }
    // The poles lie under the cloth, clear of it.
    pole(log, [-w / 2 - (ridge ? 0.02 : 0.12), p.front - (ridge ? 0.14 : 0.2), zf + 0.05], [w / 2 + (ridge ? 0.02 : 0.12), p.front - (ridge ? 0.14 : 0.2), zf + 0.05], 0.066, 0.056, bark(), r, { crook: 0.02 })
    pole(log, [-w / 2 - 0.12, rear - 0.12, zb - 0.02], [w / 2 + 0.12, rear - 0.12, zb - 0.02], 0.06, 0.055, bark(), r, { crook: 0.02 })
    pole(log, [-w / 2, (p.front + rear) / 2 - 0.16 - p.sag * 0.3, (zf + zb) / 2], [w / 2, (p.front + rear) / 2 - 0.16 - p.sag * 0.3, (zf + zb) / 2], 0.045, 0.04, bark(), r)
    if (ridge) {
      // The rail is a peeled log pegged through a stout post at each end, over the cloth, which is tied up to it.
      const peeled = dye("#b98a5c")
      const px = w / 2 - 0.04
      const over = ridge.y + 0.085
      pole(log, [-px - 0.3, over + 0.02, ridge.z + 0.01], [px + 0.3, over - 0.01, ridge.z + 0.01], 0.066, 0.056, peeled, r, { sides: 12, crook: 0.015 })
      for (const e of [-1, 1]) {
        pole(log, [e * (px + 0.02), -0.03, ridge.z - 0.03], [e * px, ridge.y + 0.36, ridge.z - 0.02], 0.112, 0.09, mul(peeled, 0.9), r, { sides: 12, crook: 0.014 })
        turned(y.of("fairTimberWarm"), [e * px, over + 0.005, ridge.z + 0.07], [[0.022, 0], [0.02, 0.05], [0, 0.055]], WHITE, { sides: 7, axis: [0, 0, 1] })
        lashing(ropes, [e * px, over - 0.1, ridge.z - 0.02], UP, 0.1)
      }
      for (const q of [-0.62, -0.2, 0.24, 0.66]) lashing(ropes, [q * px, over + 0.005 * q, ridge.z + 0.01], [1, 0, 0], 0.075)
    }

    const colour = dye(p.cloth)
    awningCloth(y, { w: w + 0.3, front: p.front + 0.02, back: rear + 0.08, zf: zf + 0.13, zb: zb - 0.1, sag: p.sag, drop: p.drop, slant: p.slant, colour, hem: p.hem ? dye(p.hem) : mul(colour, 0.86), seed, nu: p.fine ? 170 : p.coarse ? 40 : 72, nv: p.fine ? 34 : p.coarse ? 10 : 20, ridge, top: p.top ? dye(p.top) : undefined, patch: jewels })
    const back = dye(p.rear)
    const cloths = y.of("fairCurtain")
    hanging(cloths, [-w / 2 + 0.02, rear - 0.14, zb + 0.1], [w / 2 - 0.02, rear - 0.14, zb + 0.1], rear - 0.2, back, seed, 0.06, Math.round(w * (p.fine ? 26 : p.coarse ? 8 : 12)), p.fine ? 13 : p.coarse ? 4 : 6)
    // A pale post stands in the light before the jeweller's curtain.
    if (p.goods === "jewels") pole(log, [w * 0.16, 0, zb + 0.36], [w * 0.16, rear - 0.1, zb + 0.36], 0.085, 0.075, dye("#c59c6e"), r, { sides: 10 })
    for (const e of [-1, 1]) {
      const L = (zf - zb) * (p.goods === "none" ? 0.62 : 0.24)
      const [a, b]: P3[] = [[e * (w / 2 - 0.14), 0, zb + 0.05], [e * (w / 2 - 0.14), 0, zb + 0.05 + L]]
      const h = lerp(rear, p.front, L / (zf - zb)) - 0.22
      hanging(cloths, add(e > 0 ? b : a, UP, h), add(e > 0 ? a : b, UP, h), h - 0.1, mul(p.hem ? dye(p.hem) : colour, 0.8), seed + e, 0.05, p.fine ? 30 : 16, 6, [e, 0, 0])
    }

    if (p.barrels) for (const [q, zed, R] of [[-w / 2 - 0.1, -0.35, 0.33], [-w / 2 - 0.02, -1.12, 0.29]]) barrelAt(y, q, zed, R, R * 2.6, r)
    const top = 0.96
    const [cf, cb] = [zf - 0.42, zf - 1.32]
    const spread = (n: number, put: (x: number, i: number) => void) => { for (let i = 0; i < n; i++) put(lerp(-w / 2 + 0.45, w / 2 - 0.45, n === 1 ? 0.5 : i / (n - 1)), i) }
    if (p.goods !== "none") counter(y, w - 0.44, cf, cb, top, p.goods === "jewels" ? 0.5 : 0.78, r, p.goods === "jewels" ? "#b3805a" : "#7d5f45", p.goods === "jewels")
    if (p.goods === "jewels") {
      const red = "#6a0f18"
      const navy = "#0f1c38"
      const W = w - 0.44
      const at = (f: number) => -W / 2 + W * f
      const trays: [number, number, string][] = [[0.115, 0.6, red], [0.318, 0.6, red], [0.45, 0.52, red], [0.575, 0.66, navy], [0.7, 0.56, navy], [0.945, 0.5, red]]
      trays.forEach(([f, tw, lining], i) => jewelTray(y, at(f), top, cf - 0.3, tw, 0.42, lining, r, 0.46, i === 0 || i === 3 || i === 5))
      // A strongbox with its lid up, and the good things in it.
      const cx = at(0.822)
      crateAt(y, cx, top, cf - 0.34, 0.56, 0.15, 0.4, 0, r, "#6b3d22")
      for (let i = 0; i < 16; i++) jewel(y, [cx + r(-0.23, 0.23), top + 0.155, cf - 0.34 + r(-0.15, 0.15)], r(0.035, 0.05), r, UP)
      timber(y.of("fairBoards"), [cx - 0.28, top + 0.3, cf - 0.58], [cx + 0.28, top + 0.3, cf - 0.58], 0.36, 0.05, unit([0, 0.35, 1]), dye("#6b3d22"), r, { back: true })
      for (const e of [-0.2, 0.2]) timber(y.of("fairBrass"), [cx + e, top, cf - 0.125], [cx + e, top + 0.16, cf - 0.125], 0.035, 0.012, [0, 0, 1], WHITE, r)
      // A dish of chains, a brass bowl, a basket of rings.
      bowlAt(y, "fairBrass", at(0.215), top, cf - 0.22, 0.13, WHITE, null, r)
      for (let i = 0; i < 8; i++) jewel(y, [at(0.215) + r(-0.07, 0.07), top + 0.06, cf - 0.22 + r(-0.06, 0.06)], 0.04, r, UP)
      bowlAt(y, "fairBrass", at(0.46), top, cb + 0.16, 0.2, WHITE, null, r)
      bowlAt(y, "fairPewter", at(0.89), top, cb + 0.2, 0.2, WHITE, null, r)
      bowlAt(y, "fairWicker", at(0.885), top, cf - 0.14, 0.1, dye("#a9814d"), null, r)
      for (let i = 0; i < 5; i++) jewel(y, [at(0.885) + r(-0.05, 0.05), top + 0.05, cf - 0.14 + r(-0.04, 0.04)], 0.035, r, UP)
      // Rolled rugs on a box behind.
      crateAt(y, at(0.17), top, cb + 0.17, 0.62, 0.2, 0.32, 0.04, r)
      crateAt(y, at(0.33), top, cb + 0.17, 0.9, 0.2, 0.32, -0.03, r, "#6f4a2c")
      foldedAt(y, at(0.215), top + 0.2, cb + 0.2, 1.5, 0.4, ["#5b3238", "#80463a"], r)
      // Chains and beads on a stand at the end.
      const [sx, sz] = [at(0.86), cb + 0.02]
      const stand = y.of("fairTimberWarm")
      for (const e of [-0.42, 0.42]) timber(stand, [sx + e, top, sz], [sx + e, top + 0.82, sz], 0.035, 0.035, [0, 0, 1], WHITE, r, { back: true })
      timber(stand, [sx - 0.46, top + 0.82, sz], [sx + 0.46, top + 0.82, sz], 0.04, 0.04, [0, 0, 1], WHITE, r, { back: true })
      for (let i = 0; i < 9; i++) {
        const x = sx - 0.36 + i * 0.09
        const c = i % 3 === 0 ? "#b5202c" : i % 3 === 1 ? "#d3a440" : "#1c8a80"
        const [long, half] = [r(0.26, 0.5), 0.05]
        for (let k = 0; k <= 20; k++) {
          const t = (k / 20) * 2 - 1
          turned(i % 3 === 1 ? y.of("fairGold") : y.of("fairGem"), [x + t * half, top + 0.8 - long * (1 - t * t), sz + 0.03 + 0.012 * (i % 2)], ball(0.0185, 0.0185, 4), dye(c, r(0.7, 1.2)), { sides: 6 })
        }
      }
    } else if (p.goods === "spices") {
      const heaps = ["#b5311c", "#d08a1c", "#7a3b1a", "#c9a23a", "#c4581c", "#a34a16", "#e0b24a", "#5a2a1a"]
      spread(9, (x, i) => bowlAt(y, i % 3 ? "fairWicker" : "fairPot", x, top, cf - 0.22 + r(-0.03, 0.03), r(0.17, 0.22), dye(i % 3 ? "#a9814d" : "#96512f", r(0.8, 1.1)), dye(heaps[i % heaps.length]), r))
      spread(8, (x, i) => (i % 4 === 1 ? pumpkin(y, x, top, cb + 0.25, r(0.13, 0.19), r, p.fine) : jarAt(y, x + r(-0.1, 0.1), top, cb + 0.25, r(0.1, 0.14), r(0.28, 0.42), dye(r.pick(["#8d4a2b", "#9a5632", "#5f6b52", "#87502f"])))))
      spread(5, (x) => heap(y, x, 0, zf - 0.12, 2, 0.3, [0.14, 0.2], r, p.fine))
    } else if (p.goods === "baskets") {
      spread(4, (x) => { const [q, tall] = [r(0.2, 0.27), r(0.2, 0.3)]; basketAt(y, x, top, cf - 0.34, q, tall, r); heap(y, x, top + tall - 0.035, cf - 0.34, 7, q * 0.72 - 0.05, [0.05, 0.07], r, p.fine) })
      // A tub of wheat and a pumpkin stand at the near end.
      const [bx, bz] = [-w / 2 + 0.5, zf - 0.1]
      basketAt(y, bx, 0, bz, 0.34, 0.72, r)
      sheafAt(y, bx, bz, 1.5, r, p.fine)
      pumpkin(y, bx + 0.62, 0, bz + 0.12, 0.27, r, p.fine, "#cf6418")
    } else if (p.goods === "produce") {
      spread(Math.round(w / 0.36), (x) => pumpkin(y, x + r(-0.04, 0.04), top, cf - r(0.18, 0.26), r(0.13, 0.185), r, p.fine))
      spread(Math.round(w / 0.9), (x, i) => {
        if (i % 2) { basketAt(y, x, top, cb + 0.24, 0.24, 0.24, r); heap(y, x, top + 0.16, cb + 0.24, 5, 0.14, [0.07, 0.1], r, false) }
        else pumpkin(y, x, top, cb + 0.24, r(0.17, 0.24), r, p.fine)
      })
      heap(y, r(-w * 0.3, w * 0.3), 0, zf - 0.16, 3, 0.4, [0.16, 0.24], r, p.fine)
    } else if (p.goods === "pots") {
      spread(Math.round(w / 0.42), (x, i) => (i % 3 === 2 ? bowlAt(y, "fairPot", x, top, cf - 0.24, r(0.14, 0.2), dye("#a05a36", r(0.8, 1.1)), null, r) : jarAt(y, x, top, cf - 0.24 + r(-0.04, 0.04), r(0.11, 0.16), r(0.26, 0.42), dye(r.pick(["#9a5433", "#7c4a30", "#8f5a36", "#5d6a5c", "#a0683e"]), r(0.8, 1.1)))))
      spread(Math.round(w / 0.6), (x) => jarAt(y, x, top, cb + 0.22, r(0.13, 0.18), r(0.4, 0.58), dye(r.pick(["#8a4a2d", "#a86c42", "#6b5a48"]), r(0.8, 1.1))))
      for (const e of [-1, 1]) turned(y.of("fairBrass"), [e * w * 0.24, top + 0.3, cf - 0.42], [[0, 0], [0.1, 0.012], [0.19, 0.02], [0.28, 0.055], [0.3, 0.055]], WHITE, { axis: unit([0, 0.3, 1]), sides: 26 })
    } else if (p.goods === "cloth") {
      const bolts = ["#7d2a2a", "#2f5b57", "#b98a3c", "#3c4a6b", "#8a4a22", "#5d6b3a", "#c7b48c"]
      spread(Math.round(w / 0.62), (x, i) => { for (let k = 0; k < 3 - (i % 2); k++) turned(y.of("fairRug"), [x - 0.02 * k, top + 0.09 + k * 0.155, cb + 0.1], [[0, 0], [0.08, 0], [0.082, 0.66], [0, 0.68]], dye(bolts[(i * 3 + k) % 7], r(0.8, 1.1)), { axis: [0, 0, 1], sides: 12 }) })
      spread(3, (x, i) => hanging(cloths, [x - 0.42, p.front - 0.2, zf - 0.08], [x + 0.42, p.front - 0.2, zf - 0.08], 1.15, dye(bolts[(i * 2 + 1) % 7]), i * 3, 0.04, 18, 5))
    } else if (p.goods === "game") {
      // Prizes: carved beasts, ribbons, hoops.
      spread(Math.round(w / 0.5), (x, i) => pumpkin(y, x, top, cf - 0.22, r(0.13, 0.2), r, p.fine, i % 3 === 1 ? "#d9b98a" : undefined))
      spread(6, (x, i) => { const c = dye(["#b5311c", "#d08a1c", "#2a6a66"][i % 3]); turned(y.of("fairProduce"), [x, top, cb + 0.2], [[0.07, 0], [0.09, 0.05], [0.04, 0.12], [0.07, 0.2], [0.05, 0.28], [0, 0.31]], c, { sides: 10 }) })
      heap(y, -w * 0.2, 0, zf - 0.14, 4, 0.55, [0.18, 0.27], r, p.fine)
    }
    if (p.goods !== "none" && p.goods !== "jewels") {
      crateAt(y, -w * 0.28, 0, zb + 0.55, 0.7, 0.55, 0.55, 0.1, r)
      basketAt(y, w * 0.26, 0, zb + 0.6, 0.32, 0.42, r)
      heap(y, w * 0.26, 0.32, zb + 0.6, 7, 0.2, [0.08, 0.12], r, false)
    }
    y.pour()
  }
)

// ── The rest of the square ───────────────────────────────────────────────────
export const fairStage = defineBuilder(z.object({ w: size(30).default(11), d: size(20).default(5.2), h: size(3).default(0.75) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const { w, d, h } = p
  ctx.footprint(0, 0, w / 2, d / 2, 0, undefined, h)
  ctx.footprint(-4.3, 3.05, 0.8, 0.4, 0, undefined, 0.25)
  const [zf, zb] = [d / 2 + 0.1, -d / 2 - 0.1]
  const boards = y.of("fairBoards")
  const n = Math.round(w / 0.3)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / n
    timber(boards, [x, h - 0.03, zb], [x, h - 0.03, zf + r(0.02, 0.06)], w / n - 0.012, 0.06, UP, dye("#9a7350", r(0.72, 1.12)), r, { hewn: true, back: true, wander: 0.004 })
  }
  const orange = dye("#dd8644")
  // Its front is boarded, with a rail along the foot and pumpkins on the edge.
  for (let i = 0; i < 3; i++) {
    const v = (h - 0.08) * ((i + 0.5) / 3)
    timber(boards, [-w / 2, v, zf], [w / 2, v, zf], (h - 0.08) / 3 - 0.012, 0.05, [0, 0, 1], dye("#7a5638", r(0.8, 1.1)), r, { hewn: true, back: true, wander: 0.004 })
    for (const e of [-1, 1]) timber(boards, [e * (w / 2), v, zb], [e * (w / 2), v, zf], (h - 0.08) / 3 - 0.012, 0.05, [e, 0, 0], dye("#7a5638", r(0.8, 1.1)), r)
  }
  for (let i = 0; i <= 6; i++) timber(y.of("fairTimber"), [-w / 2 + (w * i) / 6, 0, zf + 0.04], [-w / 2 + (w * i) / 6, h - 0.05, zf + 0.04], 0.16, 0.1, [0, 0, 1], grey(r(0.8, 1.1)), r, { hewn: true })
  for (let x = -w / 2 + 0.35; x < w / 2 - 0.2; x += r(0.42, 0.75)) if (Math.abs(x + 3) > 1.1) pumpkin(y, x, h, zf - r(0.2, 0.3), r(0.13, 0.2), r, false)
  // Steps up from the square.
  for (const [zed, v] of [[3.05, 0.25], [2.86, 0.5]]) {
    block(boards, -4.3, v - 0.04, zed + 0.05, 1.7, 0.08, 0.5, dye("#8f6a48"), r)
    block(boards, -4.3, v / 2 - 0.04, zed + 0.26, 1.6, v - 0.08, 0.05, dye("#6f5036"), r)
  }
  // The canopy on four finialled poles.
  const [hf, hb] = [4.6, 5.6]
  const log = y.of("fairLog")
  const posts: P3[] = [[-5.7, hf, 2.7], [5.7, hf, 2.7], [-5.7, hb, -2.7], [5.7, hb, -2.7]]
  for (const [x, t, zed] of posts) {
    ctx.footprint(x, zed, 0.6, 0.6, 0, undefined, t + 0.35)
    pole(log, [x, -0.03, zed], [x, t + 0.35, zed], 0.105, 0.085, dye("#9a7450", r(0.8, 1.05)), r, { sides: 10 })
    turned(log, [x, t + 0.33, zed], ball(0.15, 0.15, 8), dye("#a5805a"), { sides: 14 })
    lashing(y.of("fairRope"), [x, t, zed], UP, 0.11)
  }
  for (const [a, b] of [[0, 1], [2, 3], [0, 2], [1, 3]]) pole(log, add(posts[a], UP, -0.09), add(posts[b], UP, -0.09), 0.06, 0.06, dye("#9a7450"), r, { crook: 0.02 })
  awningCloth(y, { w: 11.7, front: hf + 0.09, back: hb + 0.1, zf: 2.86, zb: -2.86, sag: 0.5, drop: 0.85, slant: 0.2, colour: orange, hem: mul(orange, 0.86), seed: 4.7, nu: 200, nv: 34, end: 0.6 })
  hanging(y.of("fairCurtain"), [-w / 2, h + 3.75, zb + 0.18], [w / 2, h + 3.75, zb + 0.18], 3.74, dye("#3a4822"), 2, 0.1, 200, 12)
  for (const e of [-1, 1]) hanging(y.of("fairCurtain"), [e * (w / 2 - 0.02), h + 3.55, e > 0 ? -0.4 : zb], [e * (w / 2 - 0.02), h + 3.55, e > 0 ? zb : -0.4], 3.54, dye("#2d381a"), 4, 0.08, 30, 8, [e, 0, 0])
  pole(log, [-w / 2 - 0.2, h + 3.78, zb + 0.14], [w / 2 + 0.2, h + 3.78, zb + 0.14], 0.05, 0.05, dye("#8a6848"), r)
  y.pour()
})

export const fairLamp = defineBuilder(z.object({ height: size(8).default(3.2) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  pole(y.of("fairTimberWarm"), [0, -0.02, 0], [0, p.height, 0], 0.08, 0.055, grey(0.62), r, { sides: 9, crook: 0.03 })
  turned(y.of("fairStone"), [0, 0, 0], [[0.2, 0], [0.19, 0.12], [0.11, 0.2], [0.08, 0.22]], grey(0.8), { sides: 10 })
  const iron = y.of("fairIron")
  const h = p.height
  turned(iron, [0, h - 0.02, 0], [[0.05, 0], [0.11, 0.05], [0.12, 0.08], [0, 0.08]], WHITE, { sides: 8 })
  turned(y.of("fairLight"), [0, h + 0.08, 0], [[0.075, 0], [0.105, 0.24]], WHITE, { sides: 6 })
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; timber(iron, [Math.cos(a) * 0.09, h + 0.06, Math.sin(a) * 0.09], [Math.cos(a) * 0.12, h + 0.33, Math.sin(a) * 0.12], 0.016, 0.016, [Math.cos(a), 0, Math.sin(a)], WHITE, r, { back: true }) }
  turned(iron, [0, h + 0.32, 0], [[0.165, 0], [0.13, 0.05], [0.06, 0.15], [0.025, 0.17], [0.03, 0.2], [0, 0.23]], WHITE, { sides: 6 })
  y.pour()
})

export const fairBannerPole = defineBuilder(z.object({ height: size(12), w: size(5).default(0.9), h: size(8).default(2.5), banner: z.string().max(40) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const log = y.of("fairTimberWarm")
  pole(log, [0, -0.03, 0], [0, p.height, 0], 0.1, 0.075, grey(0.8), r, { sides: 10, crook: 0.04 })
  const bar = p.height - 0.35
  pole(log, [-1.15, bar, 0.02], [1.15, bar, 0.02], 0.08, 0.08, grey(0.85), r, { sides: 9, crook: 0.02 })
  for (const e of [-1, 1]) turned(log, [e * 1.24, bar - 0.21, 0.02], ball(0.21, 0.21, 8), grey(0.7), { sides: 14 })
  for (const e of [-1, 1]) lashing(y.of("fairRope"), [e * p.w * 0.45, bar, 0.02], [1, 0, 0], 0.085)
  // The painted cloth hangs clear of the pole and stirs at its foot.
  bannerCloth(y, p.banner, [0, bar + 0.02, 0.17], p.w, p.h)
  y.pour()
})
// A banner that hangs from its rail with a notch cut in its foot. Its emblem is one half of the cloths' texture.
function bannerCloth(y: Yard, emblem: string, o: P3, W: number, H: number) {
  const half = emblem === "banner" ? 0 : 0.5
  const fold = (u: number, v: number) => (1 - v) * 0.05 * Math.sin(u * 7 + v * 5) + 0.022 * Math.sin(u * 13 + v)
  const foot = (u: number) => 1 - 0.13 * (1 - Math.abs(2 * u - 1))
  y.of("fairBanner").sheet(22, 24, (u, v) => add(o, [W * (u - 0.5), -H * (1 - v) * foot(u), fold(u, v)]), (u, v) => [half + 0.004 + u * 0.492, 1 - (1 - v) * foot(u)], (u, v) => grey(1 + fold(u, v) * 4))
  // Tassels along the foot.
  for (let i = 0; i <= 14; i++) { const u = i / 14; turned(y.of("fairFlag"), add(o, [W * (u - 0.5) * 0.98, -H * foot(u) - 0.1, fold(u, 0)]), [[0.018, 0], [0.012, 0.07], [0.006, 0.11]], dye(half ? "#4c5a2c" : "#c99a37"), { sides: 5 }) }
}
// A banner on a wall, hung from its top at `at`.
export const fairBanner = defineBuilder(z.object({ w: size(5), h: size(8), banner: z.string().max(40) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  bannerCloth(y, p.banner, [0, 0, 0.06], p.w, p.h)
  pole(y.of("fairLog"), [-p.w / 2 - 0.14, 0.03, 0.03], [p.w / 2 + 0.14, 0.03, 0.03], 0.04, 0.04, dye("#8a6848"), ctx.rand)
  y.pour()
})

export const fairStandard = defineBuilder(z.object({ height: size(14), colour: hex }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  ctx.footprint(0, 0, 1.5, 1.5, 0, undefined, p.height)
  const log = y.of("fairLog")
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5; pole(log, [Math.cos(a) * 1.15, -0.02, Math.sin(a) * 1.15], [-Math.cos(a) * 0.13, p.height + r(0.2, 0.9), -Math.sin(a) * 0.13], 0.075, 0.045, dye("#8f6a48", r(0.8, 1.05)), r, { crook: 0.06 }) }
  lashing(y.of("fairRope"), [0, p.height * 0.92, 0], UP, 0.14)
  const L = 3.2
  y.of("fairCanvas").sheet(24, 6, (u, v) => [0.1 + u * L, p.height + 0.1 - 0.5 * u - (1 - v) * 1.05 * (1 - u * 0.93) + 0.06 * Math.sin(u * 8), 0.16 * Math.sin(u * 6.5) * u], (u, v) => [u * L + 0.2, v], () => dye(p.colour))
  y.pour()
})

const FLAGS = ["#d2691f", "#4f6128", "#dccba4"]
export const fairBunting = defineBuilder(z.object({ from: vec3, to: vec3, sag: num(0, 6).default(1.6), spacing: num(0.2, 3).default(0.55), hooks: z.boolean().default(false) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const [a, b] = [p.from as P3, p.to as P3]
  const L = len(sub(b, a))
  const at = (f: number): P3 => add(lerp3(a, b, f), UP, -p.sag * 4 * f * (1 - f))
  const n = Math.max(6, Math.round(L / 1.4))
  for (let i = 0; i < n; i++) pole(y.of("fairRope"), at(i / n), at((i + 1) / n), 0.013, 0.013, dye("#b8a274"), r, { sides: 4, crook: 0, knots: false })
  // An iron hook and a turn of cord hold each end that meets a wall.
  if (p.hooks) for (const q of [a, b]) { block(y.of("fairTimber"), q[0], q[1], q[2], 0.16, 0.3, 0.16, grey(0.9), r); lashing(y.of("fairRope"), q, UP, 0.1) }
  const s = y.of("fairFlag")
  const m = Math.floor(L / p.spacing)
  const dir = unit(sub(b, a))
  const out = unit(cross(dir, UP))
  for (let i = 0; i < m; i++) {
    const f = (i + 0.5) / m
    const half = 0.23 / L
    const [q0, q1] = [at(f - half), at(f + half)]
    const h = r(0.5, 0.58)
    const swing = r(-0.35, 0.35)
    const curl = r(-0.09, 0.09)
    const k = dye(FLAGS[i % 3], r(0.85, 1.1))
    const cell = (u: number, v: number): P3 => {
      const top = lerp3(q0, q1, 0.5 + (u - 0.5) * (1 - v * 0.96))
      return add(add(add(top, UP, -h * v), out, swing * h * v * v + curl * Math.sin(u * 4.2 + v * 2.4) * (0.35 + v)), dir, 0.05 * swing * v)
    }
    s.sheet(4, 5, (u, v) => cell(u, 1 - v), (u, v) => [i * 0.37 + u * 0.45, v], (u, v) => mul(k, 0.9 + 0.2 * Math.sin(u * 4.2 + (1 - v) * 2.4)))
  }
  y.pour()
})

function sheafAt(y: Yard, x: number, zed: number, tall: number, r: Rand, fine: boolean) {
  const s = y.of("fairStraw")
  const n = fine ? 120 : 70
  const waist = tall * 0.44
  for (let i = 0; i < n; i++) {
    const a = r(0, TAU)
    const q = Math.sqrt(r())
    const k = dye(r.pick(["#c79c50", "#b88a40", "#d8b36a", "#a97c38"]), r(0.75, 1.15))
    const at = (h: number, rad: number, twist = 0): P3 => [x + Math.cos(a + twist) * rad, h, zed + Math.sin(a + twist) * rad]
    const h = tall * r(0.84, 1.04)
    const pts = [at(0, 0.05 + q * 0.17), at(waist, 0.02 + q * 0.085, 0.25), at(h * 0.8, 0.03 + q * 0.17, 0.4), at(h, 0.04 + q * 0.28, 0.45)]
    const side: P3 = [-Math.sin(a), 0, Math.cos(a)]
    for (let j = 0; j < 3; j++) {
      const w = j === 2 ? 0 : 0.0075
      if (w) s.quad(add(pts[j], side, w), add(pts[j], side, -w), add(pts[j + 1], side, -w), add(pts[j + 1], side, w), [0, 0], [0.02, 0], [0.02, 0.5], [0, 0.5], mul(k, j ? 1 : 0.8))
    }
    // The ear, fat and bristled.
    const d = unit(sub(pts[3], pts[2]))
    for (const v of [side, unit(cross(side, d))]) {
      const [m, e] = [lerp3(pts[2], pts[3], 0.45), pts[3]]
      s.quad(pts[2], add(m, v, 0.021), e, add(m, v, -0.021), [0, 0], [0.04, 0.1], [0.02, 0.2], [0, 0.1], mul(k, 1.12))
    }
  }
  turned(y.of("fairRope"), [x, waist - 0.05, zed], [[0.1, 0], [0.122, 0.025], [0.122, 0.07], [0.1, 0.095]], dye("#8a3b22"), { sides: 12 })
}
export const fairSheaf = defineBuilder(z.object({ size: num(0.4, 3).default(1), pair: z.boolean().default(false), fine: z.boolean().default(true) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const tall = p.size * 1.22
  sheafAt(y, 0, 0, tall, ctx.rand, p.fine)
  if (p.pair) sheafAt(y, 0.5, 0.3, tall * 0.93, ctx.rand, p.fine)
  y.pour()
})
export const fairGourds = defineBuilder(z.object({ count: z.number().int().min(1).max(40).default(8), fine: z.boolean().default(true) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  heap(y, 0, -0.012, 0, p.count, 0.55, [0.12, 0.25], ctx.rand, p.fine)
  y.pour()
})
export const fairCrates = defineBuilder(z.object({ size: num(0.2, 3).default(0.7), stack: z.boolean().default(false) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  crateAt(y, 0, 0, 0, p.size * 1.25, p.size, p.size * 0.95, 0, ctx.rand)
  if (p.stack) crateAt(y, 0.02, p.size, 0, p.size * 0.66, p.size * 0.57, p.size * 0.6, 0.2, ctx.rand, "#9a7048")
  y.pour()
})
export const fairSack = defineBuilder(z.object({ size: num(0.2, 2).default(0.7) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const [q, c] = [p.size * 0.46, dye("#a48356", ctx.rand(0.75, 1.05))]
  turned(y.of("fairDrape"), [0, 0, 0], [[q * 0.6, 0], [q, q * 0.3], [q * 1.02, q * 0.9], [q * 0.78, q * 1.5], [q * 0.4, q * 1.75], [q * 0.3, q * 1.85], [q * 0.52, q * 2.05], [q * 0.2, q * 2]], (f, a) => mul(c, 0.7 + 0.42 * Math.abs(Math.sin(a * TAU * 4.5)) ** 0.6 - 0.25 * Math.max(0, f - 0.6)), { sides: 36, lobes: 9, depth: 0.16 })
  lashing(y.of("fairRope"), [0, q * 1.84, 0], UP, q * 0.33)
  y.pour()
})
export const fairJar = defineBuilder(z.object({ size: num(0.2, 2).default(0.5) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  jarAt(y, 0, 0, 0, p.size * 0.46, p.size, dye(ctx.rand.pick(["#8a4a2d", "#a86c42", "#6b5a48", "#87502f"]), ctx.rand(0.75, 1.05)))
  y.pour()
})
export const fairBasket = defineBuilder(z.object({ size: num(0.2, 2).default(0.5) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  basketAt(y, 0, 0, 0, p.size * 0.55, p.size * 0.6, ctx.rand)
  heap(y, 0, p.size * 0.44, 0, 5, p.size * 0.3, [0.07, 0.1], ctx.rand, false)
  y.pour()
})
// What a carter has set down: `cask` is a barrel on its side with crates behind it, `crates` a stack of boxes.
export const fairCargo = defineBuilder(z.object({ kind: z.enum(["cask", "crates"]), hx: size(4), hz: size(4), ox: num(-3, 3).default(0), oz: num(-3, 3).default(0), tall: size(4) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  ctx.footprint(p.ox, p.oz, p.hx, p.hz, 0, undefined, p.tall)
  const [x, zed] = [p.ox, p.oz]
  if (p.kind === "cask") {
    const s = y.of("fairBoards")
    const R = 0.66
    const L = 1.5
    const profile: P2[] = [[0, 0.04], [R * 0.78, 0.04], [R * 0.8, 0], [R * 0.86, 0.02], [R * 0.95, L * 0.25], [R, L * 0.5], [R * 0.95, L * 0.75], [R * 0.86, L - 0.02], [R * 0.8, L], [R * 0.78, L - 0.04], [0, L - 0.04]]
    // Its head is to the square.
    const lie: P3 = unit([-0.89, 0, 0.45])
    const from: P3 = [x + 0.95, R, zed - 1.1]
    turned(s, from, profile, (f, a) => mul(dye("#7d5b3f"), 0.75 + 0.4 * Math.abs(Math.sin(a * 40))), { axis: lie, sides: 26 })
    for (const f of [0.08, 0.28, 0.72, 0.92]) turned(y.of("fairIron"), add(from, lie, L * f - 0.03), [[R * (1.012 - 0.6 * (f - 0.5) ** 2), 0], [R * (1.015 - 0.6 * (f - 0.5) ** 2), 0.065]], WHITE, { axis: lie, sides: 26 })
    crateAt(y, x - 0.85, 0, zed + 0.55, 1, 0.95, 0.9, 0.05, r, "#6f4c30")
    crateAt(y, x + 0.45, 0, zed + 0.6, 1.2, 0.8, 0.9, -0.06, r)
    crateAt(y, x - 0.75, 0.95, zed + 0.55, 0.85, 0.42, 0.7, 0.12, r)
    crateAt(y, x + 0.4, 0.8, zed + 0.6, 0.8, 0.5, 0.66, -0.2, r, "#7b5535")
    crateAt(y, x - 0.9, 0, zed - 1.2, 0.7, 0.6, 0.6, 0.35, r)
  } else {
    crateAt(y, x + 0.35, 0, zed, 1.35, 1, 1, 0.03, r, "#7a5536")
    crateAt(y, x + 0.45, 1, zed, 0.8, 0.44, 0.7, -0.1, r)
    crateAt(y, x - 0.75, 0, zed + 0.1, 0.8, 0.62, 0.8, 0.12, r)
  }
  y.pour()
})

// A round tower over the roofs, far off.
export const fairTower = defineBuilder(z.object({ r: size(30), h: size(120), cap: size(60), slate: z.boolean().default(false) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const s = y.of("fairAshlar")
  turned(s, [0, 0, 0], [[p.r * 1.05, 0], [p.r, 6], [p.r, p.h - 1.3], [p.r * 1.04, p.h - 1], [p.r * 1.04, p.h]], (f) => grey(0.8 + 0.25 * f), { sides: 28 })
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; block(y.of("fairVoid"), Math.cos(a) * p.r * 1.0, p.h - 1.9, Math.sin(a) * p.r * 1.0, 0.42, 0.7, 0.16, WHITE, ctx.rand, Math.PI / 2 - a) }
  turned(y.of(p.slate ? "fairSlate" : "fairFarTiles"), [0, p.h, 0], [[p.r * 0.98, -0.43], [p.r * 1.24, -0.42], [p.r * 1.3, -0.34], [p.r * 0.92, p.cap * 0.3], [p.r * 0.45, p.cap * 0.67], [0.04, p.cap]], (f) => grey(f < 0.3 ? 0.55 : 0.8 + 0.25 * f), { sides: 28 })
  turned(y.of("fairIron"), [0, p.h + p.cap - 0.2, 0], [[0.09, 0], [0.03, 1.8], [0, 1.9]], WHITE, { sides: 6 })
  y.pour()
})

// The Church of Valkara, over the roofs to the north: a drum of old stone with saints' windows in coloured glass, a
// tiled dome on stone ribs, and the Church's compass star over its lantern.
const SAINTS = ["#a8501a", "#3f6a2c", "#b08428", "#8a2420", "#23587a"]
export const fairTemple = defineBuilder(z.object({ r: size(80), drum: num(0.5, 4).default(2.1) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = p.r
  const H = r * p.drum
  const stone = y.of("fairAshlar")
  const bays = 16
  // A ring of stone: how high it starts and ends, and how far it stands out.
  const course = (from: number, to: number, out: number): P2[] => [[r, from], [r + out, from + (to - from) * 0.35], [r + out, to - 0.1], [r, to]]
  turned(stone, [0, 0, 0], [[r * 1.08, 0], [r * 1.07, r * 0.14], [r, r * 0.17], ...course(H * 0.47, H * 0.51, 0.7), ...course(H - 2.4, H, 1.7)], (f) => grey(0.78 + 0.26 * f), { sides: 64 })
  for (let i = 0; i < bays; i++) {
    const a = (i / bays) * TAU
    const [px, pz] = [Math.sin(a), Math.cos(a)]
    // A buttress between each pair of windows, stepped in where the upper tier starts.
    block(stone, px * (r + 0.5), H * 0.245, pz * (r + 0.5), 2.7, H * 0.49, 2.4, grey(0.98), ctx.rand, a)
    block(stone, px * (r + 0.2), H * 0.73, pz * (r + 0.2), 2, H * 0.44, 1.7, grey(1.04), ctx.rand, a)
    // Windows on both tiers: a round-headed frame, dark behind, with panes of coloured glass between stone bars.
    const w = a + TAU / bays / 2
    const [out, side]: [P3, P3] = [[Math.sin(w), 0, Math.cos(w)], [Math.cos(w), 0, -Math.sin(w)]]
    const put = (u: number, v: number, q: number): P3 => add(add(mul(out, r * Math.cos(TAU / bays / 8) + q), side, u), UP, v)
    for (const [sill, tall, wide] of [[H * 0.17, H * 0.19, 3], [H * 0.57, H * 0.26, 3.6]]) {
      const arch = (R0: number, q: number) => Array.from({ length: 9 }, (_, k): P3 => put(-Math.cos((k / 8) * Math.PI) * R0, sill + tall + Math.sin((k / 8) * Math.PI) * R0, q))
      const half = wide / 2
      const head = arch(half + 0.35, 0.3)
      for (let k = 0; k < 8; k++) timber(stone, head[k], head[k + 1], 0.75, 0.8, out, grey(1.16), ctx.rand)
      for (const s of [-1, 1]) timber(stone, put(s * (half + 0.35), sill, 0.3), put(s * (half + 0.35), sill + tall, 0.3), 0.75, 0.8, out, grey(1.12), ctx.rand)
      timber(stone, put(-half - 0.9, sill - 0.25, 0.45), put(half + 0.9, sill - 0.25, 0.45), 0.55, 1.1, out, grey(1.2), ctx.rand)
      const glass = y.of("fairPot")
      const rows = 11
      const top = (u: number) => sill + tall + Math.sqrt(Math.max(0, half * half - u * u))
      for (let c = 0; c < 3; c++) for (let k = 0; k < rows; k++) {
        const [u0, u1] = [-half + (c / 3) * wide, -half + ((c + 1) / 3) * wide]
        const span = (u: number, v: number) => sill + (top(u) - sill) * v
        const hue = mul(dye(ctx.rand.pick(SAINTS)), 0.16 + 0.24 * ctx.rand())
        glass.sheet(1, 1, (u, v) => { const x = lerp(u0, u1, u); return put(x, span(x, (k + v) / rows), 0.12) }, (u, v) => [u, v], () => hue)
      }
      for (const u of [-half / 3, half / 3]) timber(stone, put(u, sill, 0.2), put(u, top(u), 0.2), 0.2, 0.3, out, grey(0.95), ctx.rand)
    }
  }
  // The dome, a little taller than round, its ribs, and the lantern on its crown.
  const rise = r * 1.06
  const at = (t: number, k = 1): P2 => [Math.cos(t) * r * 0.985 * k, H + Math.sin(t) * rise * k]
  turned(y.of("fairFarTiles"), [0, 0, 0], Array.from({ length: 17 }, (_, i) => at((i / 16) * (Math.PI / 2) * 0.95)), (f) => grey(0.72 + 0.34 * f), { sides: 64 })
  for (let i = 0; i < bays; i++) {
    const a = (i / bays) * TAU
    const spot = (k: number): P3 => { const [q, h] = at((k / 10) * (Math.PI / 2) * 0.95, 1.008); return [Math.sin(a) * q, h, Math.cos(a) * q] }
    for (let k = 0; k < 10; k++) timber(stone, spot(k), spot(k + 1), lerp(1.15, 0.5, k / 10), 0.7, [Math.sin(a), 0.6, Math.cos(a)], grey(1.05), ctx.rand)
  }
  const crown = H + rise * 0.985
  turned(stone, [0, crown, 0], [[3.9, 0], [3.9, 0.9], [3, 1.1], [3, 5.6], [3.7, 6], [3.7, 6.6]], grey(1.08), { sides: 24 })
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; block(y.of("fairVoid"), Math.sin(a) * 3, crown + 3.3, Math.cos(a) * 3, 1.1, 3.4, 0.3, WHITE, ctx.rand, a) }
  turned(y.of("fairFarTiles"), [0, crown + 6.6, 0], [[3.8, 0], [3.3, 1.7], [2, 3.2], [0.3, 4.1]], grey(0.9), { sides: 24 })
  // The compass star, gilded, its four long points and four short.
  const heart: P3 = [0, crown + 16.4, 0]
  const gilt = y.of("fairGold")
  timber(y.of("fairIron"), [0, crown + 10.4, 0], heart, 0.4, 0.4, [0, 0, 1], WHITE, ctx.rand)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU
    const long = i % 2 ? 1.9 : 4
    const tip: P3 = [Math.sin(a) * long, Math.cos(a) * long, 0]
    const hip = (s: number): P3 => [Math.sin(a + s * 0.4) * 0.95, Math.cos(a + s * 0.4) * 0.95, 0]
    for (const s of [-1, 1]) for (const face of [-1, 1]) gilt.sheet(1, 1, (u, v) => add(heart, v ? tip : u ? hip(s) : [0, 0, face * 0.45]), (u, v) => [u, v], () => dye("#d9a441", s > 0 ? 1.1 : 0.8))
  }
  y.pour()
})

// The watch's barrier: hewn rails on trestles, their lengths butted together and plated over with iron. Solid just as the
// set's own barrier is.
export const fairBarrier = defineBuilder(z.object({ length: size(60) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const [oak, iron] = [y.of("fairBoards"), y.of("cellIron")]
  const Z: P3 = [0, 0, 1]
  const n = Math.max(1, Math.round(p.length / 2.2))
  const at = (i: number) => -p.length / 2 + (p.length * i) / n
  const worn = () => mul(dye("#7c6854"), r(0.75, 1.12))
  for (let i = 0; i <= n; i++) {
    const x = at(i)
    for (const s of [-1, 1]) timber(oak, [x + s * (0.35 + r(-0.02, 0.02)), 0, s * 0.035], [x + s * 0.02, 1.09, s * 0.035], 0.095, 0.07, Z, worn(), r, { hewn: true, back: true, wander: 0.005 })
  }
  // A rivet stops short of a point, whose normal would be nothing and black out the frame.
  const plate = (x: number, w: number) => {
    const face = 0.073
    const rust: P3 = mul(r() < 0.45 ? [1.5, 0.95, 0.7] : [1.1, 1.05, 1], r(0.8, 1.1))
    timber(iron, [x - w / 2, 1.1, face], [x + w / 2, 1.1, face], 0.108, 0.012, Z, rust, r, { back: true })
    for (const u of [-1, 1]) for (const v of [-1, 1]) turned(iron, [x + u * (w / 2 - 0.022), 1.1 + v * 0.034, face + 0.005], [[0.0105, 0], [0.009, 0.005], [0.005, 0.008], [0.001, 0.009]], mul(rust, 1.4), { sides: 7, axis: Z })
  }
  for (let i = 0; i < n; i++) {
    const [a, b] = [at(i) - (i ? 0 : 0.15), at(i + 1) + (i === n - 1 ? 0.15 : 0)]
    const lift = r(-0.006, 0.006)
    timber(oak, [a + 0.003, 1.1 + lift, 0], [b - 0.003, 1.1 - lift, 0], 0.14, 0.14, Z, worn(), r, { hewn: true, back: true, wander: 0.004 })
    timber(oak, [a + 0.003, 0.6 - lift, 0], [b - 0.003, 0.6 + lift, 0], 0.1, 0.09, Z, worn(), r, { hewn: true, back: true, wander: 0.005 })
    if (i) plate(at(i), 0.44)
    plate((at(i) + at(i + 1)) / 2 + r(-0.12, 0.12), r(0.24, 0.32))
  }
  y.pour()
  ctx.footprint(0, 0, p.length / 2 + 0.2, 0.5, 0, undefined, 1.17)
})

export const FAIR = { fairHouse, fairStall, fairStage, fairLamp, fairBanner, fairBannerPole, fairStandard, fairBarrier, fairJar, fairBunting, fairSheaf, fairGourds, fairCrates, fairCargo, fairSack, fairBasket, fairTower, fairTemple }


