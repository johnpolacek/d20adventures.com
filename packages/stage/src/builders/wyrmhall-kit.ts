import * as THREE from "three"
import type { Sink } from "../kit/geometry"
import { M4, TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { add, lerp, lerp3, mul, type P2, type P3, sub, turned, unit, UP, Yard as OpenYard } from "./fair"
import type { BuildCtx, BuilderDef } from "./types"

// What the Dragonbone Inn's wood, bone and crockery are cut from (wyrmhall.ts and wyrmhall-fittings.ts). Textures are
// laid in surface metres with the grain along v. Vertex colours multiply them, so a tone may pass 1.

export type Soup = ReturnType<OpenYard["of"]>
export type Tone = P3 | ((p: P3) => P3)
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
export const step = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: P3) => Math.hypot(a[0], a[1], a[2])

function hash(x: number, y: number, z: number) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return h - Math.floor(h)
}
// Smooth lumps from 0 to 1. Written out flat: a room asks it a few million times.
export function lump(x: number, y: number, z = 0) {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const k = Math.floor(z)
  let u = x - i
  let v = y - j
  let w = z - k
  u = u * u * (3 - 2 * u)
  v = v * v * (3 - 2 * v)
  w = w * w * (3 - 2 * w)
  const near = hash(i, j, k) * (1 - u) + hash(i + 1, j, k) * u
  const over = hash(i, j + 1, k) * (1 - u) + hash(i + 1, j + 1, k) * u
  const low = near * (1 - v) + over * v
  if (w === 0) return low
  const far = hash(i, j, k + 1) * (1 - u) + hash(i + 1, j, k + 1) * u
  const last = hash(i, j + 1, k + 1) * (1 - u) + hash(i + 1, j + 1, k + 1) * u
  return low * (1 - w) + (far * (1 - v) + last * v) * w
}
export const lumps = (x: number, y: number, z = 0) => lump(x, y, z) * 0.6 + lump(x * 2.3 + 7, y * 2.3, z * 2.3) * 0.28 + lump(x * 5.3, y * 5.3 + 3, z * 5.3) * 0.12

// Where a sheet closes to a point its slope is lost. A point with no slope lights as a black speck that bloom and the
// room's probe spread, so it takes its triangle's, and a triangle with no area is left out.
function mend(s: Soup) {
  const { p, n, t, c } = s
  let to = 0
  for (let i = 0; i < p.length; i += 9) {
    const [ax, ay, az] = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]]
    const [bx, by, bz] = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]]
    const [fx, fy, fz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]
    const area = Math.sqrt(fx * fx + fy * fy + fz * fz)
    if (!(area > 1e-10)) continue
    for (let k = 0; k < 9; k += 3) {
      const a = i + k
      const b = to + k
      const slope = n[a] * n[a] + n[a + 1] * n[a + 1] + n[a + 2] * n[a + 2]
      const flat = !(slope >= 0.25)
      n[b] = flat ? fx / area : n[a]
      n[b + 1] = flat ? fy / area : n[a + 1]
      n[b + 2] = flat ? fz / area : n[a + 2]
    }
    if (to !== i) {
      for (let k = 0; k < 9; k++) {
        p[to + k] = p[i + k]
        c[to + k] = c[i + k]
      }
      for (let k = 0; k < 6; k++) t[(to / 3) * 2 + k] = t[(i / 3) * 2 + k]
    }
    to += 9
  }
  p.length = n.length = c.length = to
  t.length = (to / 3) * 2
}
export class Yard extends OpenYard {
  private poured = new Set<Soup>()
  of(name: string) {
    const s = super.of(name)
    this.poured.add(s)
    return s
  }
  pour() {
    this.poured.forEach(mend)
    super.pour()
  }
}

// ── Tones ────────────────────────────────────────────────────────────────────
// Over the planks' grey brown, the hewn oak's grey and the neutral cloth weave the crockery is dyed on.
export const OAK: P3 = [0.92, 0.8, 0.63]
export const WORN: P3 = [1.36, 1.19, 0.95]
export const SMOKED: P3 = [0.52, 0.4, 0.28]
export const BEAM: P3 = [0.6, 0.48, 0.36]

// ── The set's own parts, for their plan ───────────────────────────────────────

// Builds one of the set's own parts and keeps none of its shape: what it blocks, where it can burn and where its door
// stands are the set's, so the plan, the crowd and the cameras hold. `keep` names the roles whose shapes are wanted.
export function asBefore(ctx: BuildCtx, def: BuilderDef, params: object, keep: Record<string, string> = {}) {
  const spare = new THREE.MeshBasicMaterial()
  const kept = new Map(Object.entries(keep).map(([role, name]) => [role, ctx.mat(name)]))
  const M = new Proxy({} as Record<string, THREE.Material>, { get: (_, role) => kept.get(String(role)) ?? spare })
  const b: Sink = { add: (geo, mat, m, o) => (mat === spare ? null : ctx.b.add(geo, mat, m, o)) }
  def.build({ ...ctx, b, M, mat: () => spare, addObject: () => {}, rand: ctx.rand.fork("as-before") }, def.params.parse(params))
  spare.dispose()
}

// The same yard seen through a frame: a door on its hinge, a cask on its side.
export function framed(ctx: BuildCtx, m: THREE.Matrix4): BuildCtx {
  return { ...ctx, b: { add: (geo, mat, x, o) => ctx.b.add(geo, mat, x ? m.clone().multiply(x) : m, o) } }
}
export function inFrame(ctx: BuildCtx, m: THREE.Matrix4, make: (y: Yard) => void) {
  const y = new Yard(framed(ctx, m))
  make(y)
  y.pour()
}
export const at = (x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0) => M4(x, y, z, yaw, 1, 1, 1, pitch, roll)

// ── Boards ───────────────────────────────────────────────────────────────────

const STRIPS = 13
// One board between two ends, `w` across and `t` thick, its face toward `face`. It takes one plank of the picture for
// itself, joints and all, or with `metric` lies anywhere on a picture that has none.
export function board(
  s: Soup, a: P3, b: P3, w: number, t: number, face: P3, tone: Tone, r: Rand,
  { ends = true, back = false, seg = 1.1, metric = false, chamfer = 0.006, tilt = 0, arris = 0.82, level = false, sides = [0.6, 0.6] }: { ends?: boolean; back?: boolean; seg?: number; metric?: boolean; chamfer?: number; tilt?: number; arris?: number; level?: boolean; sides?: P2 } = {}
) {
  const L = len(sub(b, a))
  if (L < 1e-3) return
  const along = unit(sub(b, a))
  const side = unit(cross(face, along))
  const front = unit(cross(along, side))
  const strip = Math.floor(r(0, STRIPS))
  const turn = r() < 0.5
  const [u0, v0] = [r(0, 3), r(0, 5)]
  const U = metric ? (f: number) => u0 + f * w : (f: number) => (strip + (level ? 0.07 + 0.86 * (turn ? 1 - f : f) : turn ? 1 - f : f)) / STRIPS
  const c = Math.min(chamfer, w * 0.12, t * 0.4)
  const [x, y] = [w / 2, t / 2]
  // `level` keeps the edge flat and only dark: a floor's thousand small bevels each catch the fire and glitter.
  const low = level ? y : y - c
  const ring: [number, number, number][] = [[-x, -y, 0.12], [-x, low, 0.07], [-x + c, y, 0.035], [x - c, y, 0.965], [x, low, 0.93], [x, -y, 0.88]]
  if (back) ring.push(ring[0])
  const n = Math.max(1, Math.round(L / seg))
  const put = (k: number, q: [number, number, number]): P3 => add(add(lerp3(a, b, k / n), side, q[0]), front, q[1] + q[0] * tilt)
  const shade = typeof tone === "function" ? tone : () => tone
  for (let i = 0; i + 1 < ring.length; i++) {
    const [p, q] = [ring[i], ring[i + 1]]
    const edge = i === 1 || i === 3 ? arris : i === 2 ? 1 : i === 0 ? sides[0] : i === 4 ? sides[1] : 0.6
    for (let k = 0; k < n; k++) {
      const [A, B, C, D] = [put(k, q), put(k, p), put(k + 1, p), put(k + 1, q)]
      const [va, vb] = [v0 + (L * k) / n, v0 + (L * (k + 1)) / n]
      s.quad(A, B, C, D, [U(q[2]), va], [U(p[2]), va], [U(p[2]), vb], [U(q[2]), vb], mul(shade(A), edge), mul(shade(B), edge), mul(shade(C), edge), mul(shade(D), edge))
    }
  }
  if (!ends) return
  for (const [k, flip] of [[0, true], [n, false]] as const) {
    const pts = (back ? ring.slice(0, -1) : ring).map((q) => put(k, q))
    const dark = mul(shade(pts[0]), 0.55)
    for (let i = 1; i + 1 < pts.length; i++) {
      const tri = flip ? [pts[0], pts[i], pts[i + 1]] : [pts[0], pts[i + 1], pts[i]]
      s.tri(tri[0], tri[1], tri[2], [U(0.2), v0], [U(0.8), v0], [U(0.8), v0 + t], dark)
    }
  }
}

// A round top cut from `count` boards, its rim worn. `o` is the middle of its upper face.
export function planked(s: Soup, o: P3, R: number, t: number, count: number, tone: Tone, r: Rand, metric = false) {
  const shade = typeof tone === "function" ? tone : () => tone
  const w = (R * 2) / count
  const spin = r(0, TAU)
  const [ca, sa] = [Math.cos(spin), Math.sin(spin)]
  const to = (x: number, z: number, y = 0): P3 => [o[0] + x * ca + z * sa, o[1] + y, o[2] - x * sa + z * ca]
  const cols = Math.max(4, Math.ceil(20 / count))
  for (let i = 0; i < count; i++) {
    const strip = Math.floor(r(0, STRIPS))
    const [u0, v0, k] = [r(0, 3), r(0, 5), r(0.86, 1.1)]
    const lift = r(-0.0015, 0.0015)
    const U = (f: number) => (metric ? u0 + f * w : (strip + 0.035 + f * 0.93) / STRIPS)
    for (let j = 0; j < cols; j++) {
      const [f0, f1] = [j / cols, (j + 1) / cols]
      const [x0, x1] = [-R + (i + f0) * w + (j === 0 && i ? 0.0015 : 0), -R + (i + f1) * w - (j === cols - 1 && i < count - 1 ? 0.0015 : 0)]
      const [z0, z1] = [x0, x1].map((x) => Math.sqrt(Math.max(0, (R - 0.006) ** 2 - x * x)))
      const [A, B, C, D] = [to(x0, z0, lift), to(x1, z1, lift), to(x1, -z1, lift), to(x0, -z0, lift)]
      const lit = (p: P3) => mul(shade(p), k)
      s.quad(A, B, C, D, [U(f0), v0 + z0], [U(f1), v0 + z1], [U(f1), v0 - z1], [U(f0), v0 - z0], lit(A), lit(B), lit(C), lit(D))
      s.quad(to(x0, -z0, -t), to(x1, -z1, -t), to(x1, z1, -t), to(x0, z0, -t), [U(f0), v0 - z0], [U(f1), v0 - z1], [U(f1), v0 + z1], [U(f0), v0 + z0], mul(shade(A), 0.35))
    }
  }
  turned(s, add(o, UP, -t), [[R - 0.004, 0], [R, 0.006], [R + 0.001, t * 0.6], [R - 0.0045, t - 0.0015], [R - 0.012, t]], (f) => mul(shade(o), f > 0.7 ? 0.9 : 0.7), { sides: 30 })
}

// ── Rounds ───────────────────────────────────────────────────────────────────

// A smooth curve through points, cut into n lengths.
export function curve(points: P3[], n: number): P3[] {
  const m = points.length - 1
  return Array.from({ length: n + 1 }, (_, k) => {
    const g = (k / n) * m
    const i = Math.min(m - 1, Math.floor(g))
    const f = g - i
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((d) => points[Math.max(0, Math.min(m, i + d))])
    return [0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * f + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * f * f + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * f ** 3)) as P3
  })
}

// A rod along points, its girth given at each share of its length as [across, deep], carried without a twist.
export function tube(s: Soup, pts: P3[], girth: number | P2 | ((f: number) => number | P2), tone: P3 | ((f: number, a: number, p: P3) => P3), { sides = 8, across, caps = true }: { sides?: number; across?: P3; caps?: boolean } = {}) {
  const n = pts.length - 1
  const shade = typeof tone === "function" ? tone : () => tone
  let X: P3 = across ?? unit(cross(Math.abs(unit(sub(pts[1], pts[0]))[1]) > 0.9 ? [1, 0, 0] : UP, unit(sub(pts[1], pts[0]))))
  let v = 0
  type Ring = { p: P3; n: P3; t: P2; c: P3 }[]
  let prev: Ring | null = null
  const rings: Ring[] = []
  for (let k = 0; k <= n; k++) {
    const T = unit(sub(pts[Math.min(n, k + 1)], pts[Math.max(0, k - 1)]))
    X = unit(sub(X, mul(T, X[0] * T[0] + X[1] * T[1] + X[2] * T[2])))
    const Y = cross(T, X)
    const g = typeof girth === "function" ? girth(k / n) : girth
    const [rx, ry] = typeof g === "number" ? [g, g] : g
    if (k) v += len(sub(pts[k], pts[k - 1]))
    const ring: Ring = Array.from({ length: sides + 1 }, (_, i) => {
      const a = (i / sides) * TAU
      const p = add(add(pts[k], X, Math.cos(a) * rx), Y, Math.sin(a) * ry)
      return { p, n: unit(add(mul(X, Math.cos(a) * ry), Y, Math.sin(a) * rx)), t: [(i / sides) * TAU * Math.max(rx, ry), v], c: shade(k / n, a, p) }
    })
    if (prev)
      for (let i = 0; i < sides; i++)
        for (const q of [prev[i], prev[i + 1], ring[i + 1], prev[i], ring[i + 1], ring[i]]) s.vertex(q.p, q.n, q.t, q.c)
    prev = ring
    rings.push(ring)
  }
  if (!caps) return
  for (const [ring, k, flip] of [[rings[0], 0, true], [rings[n], n, false]] as const)
    for (let i = 0; i < sides; i++) {
      const [p, q] = flip ? [ring[i + 1], ring[i]] : [ring[i], ring[i + 1]]
      s.tri(pts[k], p.p, q.p, [0, 0], [0.02, 0], [0.02, 0.02], p.c)
    }
}

// A band of iron round a rod or a cask.
export const band = (s: Soup, o: P3, r: number, high: number, axis: P3 = UP, colour: P3 = [1, 1, 1], sides = 22, deep = 0.004) =>
  turned(s, add(o, axis, -high / 2), [[r - 0.004, 0], [r + deep, 0.0015], [r + deep, high - 0.0015], [r - 0.004, high]], colour, { axis, sides })

// A cask standing on `o`: staves that take a plank each, bellied, with a sunk head and iron hoops.
export function cask(y: Yard, o: P3, R: number, H: number, r: Rand, { axis = UP, tone = OAK as P3, staves = 16, heads = 1 }: { axis?: P3; tone?: P3; staves?: number; heads?: 1 | 2 } = {}) {
  const wood = y.of("wyrmPlanks")
  const X = unit(cross(Math.abs(axis[1]) > 0.9 ? [0, 0, 1] : UP, axis))
  const Z = cross(axis, X)
  const belly = (f: number) => R * (0.83 + 0.17 * Math.sin(f * Math.PI) ** 0.85)
  const cuts = 7
  const spot = (a: number, f: number, k = 1): P3 => add(add(add(o, X, Math.cos(a) * belly(f) * k), Z, Math.sin(a) * belly(f) * k), axis, H * f)
  const spin = r(0, TAU)
  for (let i = 0; i < staves; i++) {
    const [a0, a1] = [spin + (i / staves) * TAU, spin + ((i + 1) / staves) * TAU]
    const strip = Math.floor(r(0, STRIPS))
    const [v0, k] = [r(0, 4), r(0.82, 1.14)]
    const parts = 2
    for (let q = 0; q < parts; q++)
      for (let j = 0; j < cuts; j++) {
        const [f0, f1] = [j / cuts, (j + 1) / cuts]
        const [b0, b1] = [lerp(a0, a1, q / parts), lerp(a0, a1, (q + 1) / parts)]
        const [ua, ub] = [(strip + 0.03 + 0.94 * (q / parts)) / STRIPS, (strip + 0.03 + 0.94 * ((q + 1) / parts)) / STRIPS]
        const c = (f: number): P3 => mul(tone, k * (0.72 + 0.32 * Math.sin(f * Math.PI)))
        const [A, B, C, D] = [spot(b1, f0), spot(b0, f0), spot(b0, f1), spot(b1, f1)]
        const nrm = (b: number) => unit(add(mul(X, Math.cos(b)), Z, Math.sin(b)))
        const [n0, n1] = [nrm(b0), nrm(b1)]
        const V = (f: number) => v0 + f * H
        for (const [p, n, t, l] of [[B, n0, [ua, V(f0)], c(f0)], [A, n1, [ub, V(f0)], c(f0)], [D, n1, [ub, V(f1)], c(f1)], [B, n0, [ua, V(f0)], c(f0)], [D, n1, [ub, V(f1)], c(f1)], [C, n0, [ua, V(f1)], c(f1)]] as [P3, P3, P2, P3][]) wood.vertex(p, n, t, l)
      }
  }
  // The heads sit a finger down inside the staves.
  const lid = (f: number, out: P3) => {
    const rr = belly(f) * 0.95
    const c = add(o, axis, H * f)
    const [strip, v] = [Math.floor(r(0, STRIPS - 3)), r(0, 4)]
    for (let i = 0; i < 20; i++) {
      const [a, b] = [(i / 20) * TAU, ((i + 1) / 20) * TAU]
      const p = (q: number): P3 => add(add(c, X, Math.cos(q) * rr), Z, Math.sin(q) * rr)
      const uv = (q: number): P2 => [(strip + 1.5 + Math.cos(q) * 1.45) / STRIPS, v + Math.sin(q) * rr]
      const right = cross(X, Z)
      const flip = right[0] * out[0] + right[1] * out[1] + right[2] * out[2] > 0
      const [m, n] = flip ? [a, b] : [b, a]
      wood.tri(c, p(m), p(n), [(strip + 1.5) / STRIPS, v], uv(m), uv(n), mul(tone, 0.8), mul(tone, 0.45), mul(tone, 0.45))
      const w = (q: number, k: number): P3 => add(add(add(o, axis, k ? H * f : H * (f > 0.5 ? 1 : 0)), X, Math.cos(q) * belly(f)), Z, Math.sin(q) * belly(f))
      const [e0, e1, e2, e3] = flip ? [w(b, 1), w(a, 1), w(a, 0), w(b, 0)] : [w(a, 1), w(b, 1), w(b, 0), w(a, 0)]
      wood.quad(e0, e1, e2, e3, [0.01, 0], [0.03, 0], [0.03, 0.03], [0.01, 0.03], mul(tone, 0.6))
    }
  }
  lid(0.955, axis)
  if (heads === 2) lid(0.045, mul(axis, -1))
  const iron = y.of("wyrmIron")
  for (const f of [0.045, 0.2, 0.8, 0.955]) band(iron, add(o, axis, H * f), belly(f) + 0.001, H * 0.05, axis, [1, 1, 1], 24)
}

// ── Table ware and stores ────────────────────────────────────────────────────

const CLAY: P3[] = [[0.86, 0.36, 0.15], [0.62, 0.27, 0.12], [0.82, 0.5, 0.26], [0.3, 0.36, 0.22], [0.36, 0.2, 0.12], [0.94, 0.44, 0.2]]
// A curl of clay or iron off the side of a pot, toward angle `a`.
const grip = (s: Soup, o: P3, a: number, r0: number, y0: number, y1: number, out: number, thick: number, colour: P3) => {
  const d: P3 = [Math.cos(a), 0, Math.sin(a)]
  const p = (q: number, h: number): P3 => add(add(o, d, q), UP, h)
  tube(s, curve([p(r0 - 0.004, y1), p(r0 + out * 0.8, y1 + 0.004), p(r0 + out, lerp(y0, y1, 0.55)), p(r0 + out * 0.5, y0 + 0.006), p(r0 - 0.004, y0)], 9), [thick, thick * 0.7], colour, { sides: 6, caps: false })
}
export function tankard(y: Yard, o: P3, r: Rand, { ale = true, scale = 1 }: { ale?: boolean; scale?: number } = {}) {
  const k = scale * r(0.94, 1.06)
  const a = r(0, TAU)
  const pewter = r() < 0.45
  const [R, H] = [0.047 * k, 0.142 * k]
  if (pewter) {
    const s = y.of("wyrmPewter")
    turned(s, o, [[0, 0.002], [R * 1.08, 0], [R * 1.1, 0.01], [R * 0.98, 0.018], [R * 0.92, H * 0.5], [R * 0.9, H * 0.94], [R * 0.95, H], [R * 0.86, H], [R * 0.84, H * 0.86]], [1, 1, 1], { sides: 18 })
    grip(s, o, a, R * 0.92, H * 0.2, H * 0.82, 0.034 * k, 0.006 * k, [1, 1, 1])
  } else {
    const s = y.of("wyrmPlanks")
    const tone = mul(OAK, r(1.25, 1.7))
    turned(s, o, [[0, 0.002], [R * 1.08, 0], [R * 1.02, H * 0.5], [R * 0.94, H], [R * 0.82, H], [R * 0.82, H * 0.86]], (_, f) => mul(tone, 0.75 + 0.4 * Math.abs(Math.sin(f * 11 * Math.PI))), { sides: 22 })
    for (const f of [0.14, 0.8]) band(y.of("wyrmIron"), add(o, UP, H * f), R * (1.07 - 0.12 * f), H * 0.09, UP, [1, 1, 1], 18, 0.0015)
    grip(s, o, a, R * 0.98, H * 0.16, H * 0.84, 0.036 * k, 0.008 * k, tone)
  }
  if (ale) turned(y.of("wyrmGoods"), add(o, UP, H * 0.86), [[R * 0.86, 0], [R * 0.8, 0.012], [R * 0.45, 0.017], [0, 0.015]], [1.55, 1.32, 0.95], { sides: 14 })
}
export function mug(y: Yard, o: P3, r: Rand, k = 1) {
  const s = y.of("wyrmGlaze")
  const tone = r.pick(CLAY)
  const [R, H] = [0.043 * k, 0.088 * k]
  turned(s, o, [[0, 0.002], [R * 0.86, 0], [R * 1.04, H * 0.3], [R * 0.98, H * 0.75], [R * 1.02, H], [R * 0.9, H], [R * 0.86, H * 0.72], [0, H * 0.7]], (f) => mul(tone, f > 0.7 ? 0.45 : 0.8 + 0.5 * f), { sides: 16 })
  grip(s, o, r(0, TAU), R, H * 0.22, H * 0.8, 0.026 * k, 0.0055 * k, tone)
}
export function jug(y: Yard, o: P3, r: Rand, k = 1) {
  const s = y.of("wyrmGlaze")
  const tone = r.pick(CLAY)
  const [R, H] = [0.075 * k * r(0.85, 1.12), 0.21 * k * r(0.88, 1.15)]
  const dip = r(0.35, 0.6)
  turned(s, o, [[0, 0.002], [R * 0.62, 0], [R * 0.86, H * 0.16], [R, H * 0.4], [R * 0.84, H * 0.66], [R * 0.46, H * 0.83], [R * 0.44, H * 0.93], [R * 0.56, H], [R * 0.42, H], [R * 0.34, H * 0.9]], (f, a) => { const run = dip + 0.12 * (lumps(Math.cos(a * TAU) * 2, Math.sin(a * TAU) * 2, dip * 20) - 0.5); return mul(tone, (f > run ? 0.92 : 1.4) * (0.82 + 0.16 * Math.sin(f * 70) + 0.3 * (lumps(a * 9, f * 7, dip * 9) - 0.4)) * (f < 0.06 ? 0.7 : 1)) }, { sides: 24 })
  grip(s, o, r(0, TAU), R * 0.5, H * 0.45, H * 0.92, R * 0.62, 0.008 * k, tone)
}
const GLASS: P3[] = [[0.1, 0.2, 0.08], [0.24, 0.12, 0.04], [0.06, 0.15, 0.1], [0.3, 0.16, 0.05], [0.12, 0.22, 0.07]]
export function bottle(y: Yard, o: P3, r: Rand, k = 1) {
  const s = y.of("wyrmGlaze")
  const tone = r.pick(GLASS)
  const [R, H] = [0.036 * k * r(0.85, 1.3), 0.25 * k * r(0.8, 1.15)]
  const fat = r() < 0.35
  turned(s, o, [[0, 0.004], [R * 0.95, 0], [R * (fat ? 1.35 : 1), H * 0.16], [R * (fat ? 1.1 : 1), H * 0.54], [R * 0.42, H * 0.7], [R * 0.36, H * 0.93], [R * 0.48, H * 0.95], [R * 0.44, H], [0, H]], tone, { sides: 14 })
  turned(y.of("wyrmGoods"), add(o, UP, H * 0.985), [[R * 0.33, 0], [R * 0.36, 0.014], [0, 0.017]], [0.85, 0.6, 0.38], { sides: 8 })
}
export function dish(y: Yard, o: P3, r: Rand, R = 0.115) {
  const pewter = r() < 0.5
  turned(y.of(pewter ? "wyrmPewter" : "wyrmGlaze"), o, [[0, 0.004], [R * 0.6, 0.002], [R * 0.74, 0.013], [R, 0.021], [R * 0.985, 0.026], [R * 0.72, 0.018], [R * 0.6, 0.009], [0, 0.009]], pewter ? [1, 1, 1] : r.pick(CLAY), { sides: 24 })
}
const lumpy = (s: Soup, o: P3, R: number, H: number, long: number, yaw: number, tone: (f: number, a: number) => P3, r: Rand, bumps = 0.1, sides = 16) => {
  const k = r(0, 40)
  const [c, q] = [Math.cos(yaw), Math.sin(yaw)]
  s.sheet(sides, 9, (u, v) => {
    const [a, b] = [-u * TAU, v * Math.PI]
    const w = 1 + (lumps(Math.cos(a) * 2 + k, Math.cos(b) * 2, Math.sin(a) * 2) - 0.5) * bumps * 2
    const [x, z] = [Math.cos(a) * Math.sin(b) * R * long * w, Math.sin(a) * Math.sin(b) * R * w]
    return [o[0] + x * c + z * q, o[1] + Math.max(0, H * (0.42 - 0.58 * Math.cos(b)) * w + H * 0.12), o[2] - x * q + z * c]
  }, (u, v) => [u * R * 6, v * R * 3], (u, v) => tone(v, u))
}
export function loaf(y: Yard, o: P3, r: Rand, R = 0.075) {
  lumpy(y.of("wyrmGoods"), o, R, R * 0.95, r(1.2, 1.7), r(0, TAU), (f, a) => mul([1.15, 0.62, 0.26], (0.55 + 0.6 * f) * (Math.abs(Math.sin(a * TAU * 2)) > 0.9 && f > 0.6 ? 1.6 : 1)), r, 0.12)
}
export function cheese(y: Yard, o: P3, r: Rand, R = 0.1) {
  const s = y.of("wyrmGoods")
  const [a0, a1, H] = [r(0, TAU), 0, R * 0.72]
  const end = a0 + TAU * 0.8 + a1
  const rim = (a: number, h: number): P3 => [o[0] + Math.cos(a) * R, o[1] + h, o[2] + Math.sin(a) * R]
  const rind: P2[] = [[0.95, 0], [1, 0.12], [1.02, 0.5], [1, 0.86], [0.96, 0.97], [0.88, 1], [0.45, 1.01], [0, 1.01]]
  s.sheet(30, rind.length - 1, (u, v) => {
    const [w, h] = rind[Math.round(v * (rind.length - 1))]
    const a = lerp(end, a0, u)
    const dent = 1 + (lumps(a * 2.2, h * 3, 5) - 0.5) * 0.05
    return [o[0] + Math.cos(a) * R * w * dent, o[1] + H * h, o[2] + Math.sin(a) * R * w * dent]
  }, (u, v) => [u * R * 5, v * R * 2], (u, v) => mul(v > 0.62 ? [1.12, 0.76, 0.34] : [0.92, 0.56, 0.2], 0.72 + 0.5 * lumps(u * 14, v * 6, 2)))
  for (const [a, flip] of [[a0, true], [end, false]] as const) {
    const [A, B] = flip ? [rim(a, 0), o] : [o, rim(a, 0)]
    s.quad(A, B, add(B, UP, H), add(A, UP, H), [0, 0], [R, 0], [R, H], [0, H], [1.7, 1.35, 0.72])
  }
}
export const fruit = (y: Yard, o: P3, r: Rand, R = 0.034) => lumpy(y.of("wyrmGoods"), o, R, R * 1.6, 1, r(0, TAU), (f) => mul(r.pick([[0.95, 0.2, 0.1], [0.75, 0.55, 0.16], [0.9, 0.3, 0.12]] as P3[]), 0.7 + 0.4 * f), r, 0.05, 10)
export function gourd(y: Yard, o: P3, r: Rand, R = 0.1) {
  const s = y.of("wyrmGoods")
  const tone = r.pick([[1.35, 0.5, 0.09], [1.2, 0.62, 0.14], [0.95, 0.7, 0.34], [0.4, 0.42, 0.16]] as P3[])
  const lobes = Math.round(r(8, 11))
  const H = R * r(0.6, 0.85)
  turned(s, o, Array.from({ length: 9 }, (_, i): P2 => { const f = (i / 8) * Math.PI; return [Math.sin(f) * R, H * (1 - Math.cos(f)) - (i === 8 ? H * 0.2 : 0)] }), (f, a) => mul(tone, 0.62 + 0.42 * Math.abs(Math.sin((a * TAU * lobes) / 2)) ** 0.7 - (f < 0.15 ? 0.2 : 0)), { sides: lobes * 3, lobes, depth: 0.12 })
  const lean = r(0, TAU)
  tube(s, curve([add(o, UP, H * 1.7), add(o, UP, H * 2.05), [o[0] + Math.cos(lean) * R * 0.22, o[1] + H * 2.35, o[2] + Math.sin(lean) * R * 0.22]], 5), (f) => R * (0.12 - 0.05 * f), [0.42, 0.4, 0.18], { sides: 6 })
}
export function onion(y: Yard, o: P3, R: number, r: Rand) {
  turned(y.of("wyrmGlaze"), o, [[0, 0], [R * 0.7, R * 0.2], [R, R * 0.75], [R * 0.75, R * 1.35], [R * 0.25, R * 1.75], [R * 0.1, R * 2.3], [0, R * 2.35]], mul([0.85, 0.42, 0.17], r(0.75, 1.2)), { sides: 10 })
}

// A candle that has burnt a while, wax run down its side, standing on `o`. Returns the height of its flame.
export function candle(y: Yard, ctx: BuildCtx, o: P3, r: Rand, { high = 0.12, thick = 0.017, lit = true, halo = 0.34 }: { high?: number; thick?: number; lit?: boolean; halo?: number } = {}) {
  const s = y.of("wyrmWax")
  const k = r(0, 20)
  s.sheet(18, 7, (u, v) => {
    const a = -u * TAU
    const run = Math.max(0, lumps(Math.cos(a) * 1.7 + k, Math.sin(a) * 1.7) - 0.52) * 2.4
    const h = high * (v > 0.99 ? 0.985 : v)
    const w = thick * (v > 0.99 ? 0.55 : 1 + run * (1 - v * 0.4) + (v < 0.1 ? 0.5 : 0))
    return [o[0] + Math.cos(a) * w, o[1] + h, o[2] + Math.sin(a) * w]
  }, (u, v) => [u, v], (_, v) => (lit ? lerp3([0.8, 0.66, 0.46], [1.25, 1.02, 0.7], v ** 2) : [0.8, 0.7, 0.54]))
  turned(s, add(o, UP, high * 0.985), [[thick * 0.6, 0], [0, -0.002]], [0.9, 0.75, 0.5], { sides: 10 })
  tube(y.of("wyrmIron"), [add(o, UP, high * 0.98), add(o, UP, high + 0.009)], 0.0016, [0.2, 0.2, 0.2], { sides: 4 })
  if (lit) flame(ctx, add(o, UP, high + 0.006), 0.05, halo)
  return o[1] + high + 0.03
}
const cards = new Map<string, THREE.BufferGeometry>()
// A teardrop of light, and the soft glow about it.
export function flame(ctx: BuildCtx, o: P3, size: number, halo = 0.34) {
  let drop = cards.get("drop")
  if (!drop) cards.set("drop", (drop = new THREE.LatheGeometry([[0, 0], [0.11, 0.07], [0.17, 0.25], [0.15, 0.48], [0.07, 0.76], [0, 1]].map(([x, h]) => new THREE.Vector2(x, h)), 10)))
  ctx.b.add(drop, ctx.mat("wyrmFlame"), M4(o[0], o[1], o[2], 0, size, size, size), { uv: "keep", skipSight: true })
  if (!halo) return
  let card = cards.get("card")
  if (!card) cards.set("card", (card = new THREE.PlaneGeometry(1, 1)))
  for (let i = 0; i < 3; i++) ctx.b.add(card, ctx.mat("wyrmHalo"), M4(o[0], o[1] + size * 0.5 - halo * 0.17, o[2], (i * Math.PI) / 3, halo * 0.85, halo, 1), { uv: "keep", skipSight: true })
}

// ── Harvest greenery ─────────────────────────────────────────────────────────

const LEAF: P3[] = [[0.5, 0.2, 0.05], [0.6, 0.31, 0.06], [0.52, 0.4, 0.11], [0.24, 0.28, 0.1], [0.38, 0.12, 0.045], [0.3, 0.32, 0.12], [0.2, 0.25, 0.09]]
// One leaf, folded down its rib, from `o` along `d`.
export function leaf(s: Soup, o: P3, d: P3, long: number, wide: number, tone: P3, r: Rand) {
  const side = unit(cross(d, unit([r(-1, 1), r(0.2, 1), r(-1, 1)])))
  const up = cross(side, d)
  if (long < 0.032) {
    const tip = add(add(o, d, long), up, -long * 0.18)
    const [a, b] = [-1, 1].map((k) => add(add(add(o, d, long * 0.45), side, k * wide), up, wide * 0.45))
    s.tri(o, a, tip, [0, 0], [0.02, 0.03], [0, 0.07], mul(tone, 1.12))
    s.tri(o, tip, b, [0, 0], [0, 0.07], [0.02, 0.03], mul(tone, 0.82))
    return
  }
  // A leaf worth looking at has a belly, a waist and a tip that hangs.
  const rib = (f: number) => add(add(o, d, long * f), up, -long * 0.34 * f * f)
  const edge = (f: number, k: number, w: number) => add(add(rib(f), side, k * wide * w), up, wide * 0.4 * w)
  const [q0, q1, q2, tip] = [rib(0.12), rib(0.42), rib(0.72), rib(1)]
  for (const k of [-1, 1]) {
    const c = mul(tone, k < 0 ? 1.12 : 0.8)
    const [e0, e1] = [edge(0.34, k, 1), edge(0.66, k, 0.72)]
    const lay = (a: P3, b: P3, e: P3, dark = 1) => (k < 0 ? s.tri(a, b, e, [0, 0], [0.02, 0.03], [0, 0.07], mul(c, dark)) : s.tri(a, e, b, [0, 0], [0, 0.07], [0.02, 0.03], mul(c, dark)))
    lay(q0, e0, q1, 0.82)
    lay(q1, e0, e1)
    lay(q1, e1, q2)
    lay(q2, e1, tip, 1.1)
  }
}
export function ear(s: Soup, a: P3, d: P3, long: number, r: Rand) {
  const tone = mul([1.45, 1.02, 0.42], r(0.75, 1.15))
  const tip = add(a, d, long)
  tube(s, [a, tip], (f) => 0.0022 * (1 - f * 0.4), mul(tone, 0.8), { sides: 3, caps: false })
  const n = 6
  for (let i = 0; i < n; i++) {
    const p = add(a, d, long * (0.66 + (0.34 * i) / n))
    for (const k of [-1, 1]) leaf(s, p, unit(add(d, unit(cross(d, [0.3, 0.8 * k, 0.5])), 0.42 * k)), long * 0.13, long * 0.026, tone, r)
  }
}
// Leaves, ears and berries wound on a cord through points that sags between them.
export function garland(y: Yard, points: P3[], sag: number, r: Rand, { full = 1, thick = 0.055 }: { full?: number; thick?: number } = {}) {
  const s = y.of("wyrmDry")
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]]
    const L = len(sub(b, a))
    const n = Math.max(4, Math.round(L / 0.12))
    const line = Array.from({ length: n + 1 }, (_, k) => add(lerp3(a, b, k / n), UP, -sag * 4 * (k / n) * (1 - k / n)))
    tube(s, line, 0.009, [0.4, 0.3, 0.16], { sides: 5, caps: false })
    const count = Math.round(L * 105 * full)
    for (let k = 0; k < count; k++) {
      const f = r()
      const g = Math.min(n - 1, Math.floor(f * n))
      const o = lerp3(line[g], line[g + 1], f * n - g)
      const along = unit(sub(line[g + 1], line[g]))
      const out = unit(add([r(-1, 1), r(-1, 0.75), r(-1, 1)], along, r(-0.7, 0.7)))
      const p = add(o, out, thick * 0.25)
      const q = r()
      if (q < 0.84) leaf(s, p, out, r(0.05, 0.095), r(0.014, 0.026), mul(r.pick(LEAF), r(0.8, 1.35)), r)
      else if (q < 0.95) ear(s, p, out, r(0.11, 0.17), r)
      else turned(s, add(p, out, thick * 0.6), [[0, 0], [0.009, 0.007], [0, 0.015]], [0.85, 0.1, 0.05], { sides: 6 })
    }
  }
}
// Stalks tied at the neck: hung heads down, or with `up` stood as a sheaf.
export function bunch(y: Yard, o: P3, r: Rand, { long = 0.34, wide = 0.085, kind = "herb", up = false }: { long?: number; wide?: number; kind?: "herb" | "wheat"; up?: boolean } = {}) {
  const s = y.of("wyrmDry")
  const way = up ? 1 : -1
  const tone = kind === "wheat" ? ([1.3, 0.95, 0.42] as P3) : r.pick([[0.34, 0.36, 0.17], [0.42, 0.36, 0.2], [0.46, 0.3, 0.34]] as P3[])
  const n = kind === "wheat" ? 46 : 26
  const neck = up ? long * 0.42 : 0.05
  for (let i = 0; i < n; i++) {
    const a = r(0, TAU)
    const q = Math.sqrt(r())
    const foot: P3 = [o[0] + Math.cos(a) * q * (up ? wide * 0.8 : 0.018), o[1], o[2] + Math.sin(a) * q * (up ? wide * 0.8 : 0.018)]
    const tie: P3 = [o[0] + Math.cos(a) * q * 0.024, o[1] + way * neck, o[2] + Math.sin(a) * q * 0.024]
    const reach = long * r(0.82, 1.05)
    const head: P3 = [o[0] + Math.cos(a) * q * wide, o[1] + way * reach, o[2] + Math.sin(a) * q * wide]
    tube(s, [foot, tie, lerp3(tie, head, 0.6)], 0.002, mul(tone, r(0.6, 1)), { sides: 3, caps: false })
    if (kind === "wheat") ear(s, lerp3(tie, head, 0.5), unit(sub(head, tie)), reach * 0.5, r)
    else for (let k = 0; k < 7; k++) leaf(s, lerp3(tie, head, 0.25 + k * 0.12), unit(add(unit(sub(head, tie)), [r(-1, 1), r(-0.4, 0.4), r(-1, 1)], 0.9)), r(0.03, 0.06), r(0.008, 0.017), mul(tone, r(0.7, 1.4)), r)
  }
  turned(s, add(o, UP, way * neck - 0.012), [[0.027, 0], [0.031, 0.012], [0.027, 0.024]], [0.75, 0.55, 0.32], { sides: 9 })
}
export function ham(y: Yard, o: P3, r: Rand, k = 1) {
  const s = y.of("wyrmGoods")
  tube(y.of("wyrmDry"), [o, add(o, UP, -0.09 * k)], 0.004, [0.7, 0.55, 0.35], { sides: 4 })
  const spin = r(0, TAU)
  const profile: P2[] = [[0.012, 0], [0.022, -0.03], [0.03, -0.1], [0.062, -0.19], [0.085, -0.28], [0.07, -0.35], [0, -0.38]]
  // Smoked dark as a saddle, its fat side pale, bulging between the cords of its net.
  s.sheet(18, 18, (u, v) => {
    const g = v * 6
    const [lo, hi] = [profile[Math.floor(g)], profile[Math.min(6, Math.floor(g) + 1)]]
    const f = g - Math.floor(g)
    const a = u * TAU + spin
    const cord = Math.min(Math.abs(Math.sin(u * TAU * 2 + v * 13)), Math.abs(Math.sin(u * TAU * 2 - v * 13)))
    const q = lerp(lo[0], hi[0], f) * (0.95 + 0.07 * step(0, 0.5, cord) + 0.12 * (lumps(Math.cos(a) * 2 + k * 9, v * 4, Math.sin(a) * 2) - 0.5))
    const h = lerp(lo[1], hi[1], f)
    return [o[0] + Math.cos(a) * q * k, o[1] + (h - 0.08) * k, o[2] + Math.sin(a) * q * k * 0.72]
  }, (u, v) => [u * 0.4, v * 0.4], (u, v) => {
    const cord = Math.min(Math.abs(Math.sin(u * TAU * 2 + v * 13)), Math.abs(Math.sin(u * TAU * 2 - v * 13)))
    const flesh = lerp3([0.42, 0.2, 0.1], [0.88, 0.62, 0.36], step(0.35, 0.8, Math.sin(u * TAU) * 0.5 + 0.5) * 0.7)
    return cord < 0.14 ? [0.95, 0.78, 0.5] : mul(flesh, (0.6 + 0.4 * step(0.1, 0.6, cord)) * (0.75 + 0.5 * lumps(u * 6, v * 6, k * 9)))
  })
}
export const wheel = (s: Soup, o: P3, R: number, wide: number, thick: number, tone: Tone, r: Rand, parts = 8) => {
  for (let i = 0; i < parts; i++) {
    const [a, b] = [(i / parts) * TAU, ((i + 1) / parts) * TAU]
    const p = (q: number): P3 => [o[0] + Math.cos(q) * R, o[1], o[2] + Math.sin(q) * R]
    board(s, p(a), p(b), wide, thick, UP, tone, r, { back: true })
  }
}
