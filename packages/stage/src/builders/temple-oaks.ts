import { TAU } from "../kit/geometry"
import { createRand, type Rand } from "../kit/rng"
import { add, lerp, lerp3, mul, type P2, type P3, sub, unit, UP } from "./fair"
import { clamp01, cross, curve, len, lumps, type Soup, step } from "./wyrmhall-kit"

// The marble oaks of the Forgotten Temple (temple.ts). Trunk, roots and the foot of every bough are one body: a field that
// says how far a point is from the stone, with each limb run softly into the next, and a net drawn over its surface. Higher
// up, where nothing joins, a bough goes on as a plain tube of the same girth and the same furrows. One tree is worked out
// once and stands eight times, turned about.
//
// It stands at the origin in its own measure: x toward the nave, z along the hall.

const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// ── Limbs ────────────────────────────────────────────────────────────────────
// `cut` is how far along it the net gives way to the tube. `knees` are where it has turned and thrown a side branch, each a
// little swollen. Its bark goes a whole number of times round it, and is finer the thinner the limb: `up` is how much.
export type Limb = { way: P3[]; X: P3[]; Y: P3[]; far: number[]; R: number[]; L: number; tiles: number; up: number; ribs: number; deep: number; k: number; cut: number; blend: number; knees: number[]; scars: P3[]; quick?: boolean }
// `cutAt` gives the cut as a height, and `cut` as metres along it, for a limb that runs level.
export function limbOf(pts: P3[], girth: (f: number, far: number, L: number) => number, k: number, o: { ribs?: number; deep?: number; every?: number; cutAt?: number; cut?: number; blend?: number; sway?: number; knee?: number; scars?: P3[]; quick?: boolean } = {}): Limb {
  const rough = curve(pts, 60)
  const long = rough.slice(1).reduce((t, p, i) => t + len(sub(p, rough[i])), 0)
  const n = Math.max(6, Math.round(long / (o.every ?? 0.2)))
  const w = o.sway ?? 0
  // It wanders a little on its way and holds its course at either end.
  const knees: number[] = []
  if (o.knee) for (let g = long * 0.36 + (k % 3) * 0.3, i = 0; g < long - 0.9; i++) { knees.push(g); g += o.knee * (0.75 + 0.5 * lumps(i * 1.7, k)) }
  // From knee to knee it runs nearly straight, and turns another way at each.
  const veer = (g: number): P2 => { const i = knees.findIndex((q) => q > g); const at = (j: number): P2 => { if (j < 0 || j >= knees.length) return [0, 0]; const a = j * 2.4 + k; const s = 0.17 * lerp(1.15, 0.6, j / knees.length); return [Math.cos(a) * s, Math.sin(a) * s] }; const j = i < 0 ? knees.length : i; const [g0, g1] = [j ? knees[j - 1] : long * 0.2, j < knees.length ? knees[j] : long]; const t = clamp01((g - g0) / (g1 - g0)); const [a, b] = [at(j - 1), at(j)]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)] }
  const way = curve(pts, n).map((p, i): P3 => { const [vx, vz] = knees.length ? veer((i / n) * long) : [0, 0]; p = [p[0] + vx, p[1], p[2] + vz]; const f = i / n; const g = f * long * 0.55; const s = w * step(0.12, 0.4, f) * step(1, 0.8, f); return add(p, [(lumps(g + k, 1) - 0.47) * 2 * s, (lumps(g, k) - 0.47) * s, (lumps(2, g + k) - 0.47) * 2 * s]) })
  const T = way.map((_, i) => unit(sub(way[Math.min(n, i + 1)], way[Math.max(0, i - 1)])))
  let x: P3 = unit(cross(Math.abs(T[0][2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], T[0]))
  const X: P3[] = []
  const Y: P3[] = []
  for (const t of T) { x = unit(sub(x, mul(t, dot(x, t)))); X.push(x); Y.push(cross(t, x)) }
  const far = [0]
  for (let i = 1; i <= n; i++) far.push(far[i - 1] + len(sub(way[i], way[i - 1])))
  const L = far[n]
  const R = far.map((g) => girth(g / L, g, L) * (1 + knees.reduce((t, q) => t + 0.26 * Math.exp(-(((g - q * (L / long)) / 0.17) ** 2)), 0)))
  const over = o.cutAt === undefined ? -1 : way.findIndex((p) => p[1] > o.cutAt!)
  const tiles = Math.max(1, Math.round((TAU * R[Math.floor(n / 3)]) / 1.15))
  return { way, X, Y, far, R, L, tiles, up: Math.max(1, (tiles * 1.1) / (TAU * R[Math.floor(n * 0.6)])) ** 0.7, knees: knees.map((g) => g * (L / long)), ribs: o.ribs ?? 7, deep: o.deep ?? 0.12, k, cut: o.cut !== undefined && o.cut < L ? o.cut : over < 0 ? L + 9 : far[over], blend: o.blend ?? 0.14, scars: o.scars ?? [], quick: o.quick }
}
// How far along its bark a place is. A bough wears the trunk's own at its foot, and finer the farther it has gone.
export const along = (l: Limb, g: number) => { const q = Math.max(0, g - (l.L > 6 ? 2.6 : 0)); return g + ((l.up - 1) * q * q) / (q + 1.6) }
// The same lumps by whole numbers, several times as fast, for a wood of them (`quick`). The temple keeps the grain it has.
const chance = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
function grain1(x: number, y: number, z: number) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  let [u, v, w] = [x - i, y - j, z - k]
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w)
  const a = (chance(i, j, k) * (1 - u) + chance(i + 1, j, k) * u) * (1 - v) + (chance(i, j + 1, k) * (1 - u) + chance(i + 1, j + 1, k) * u) * v
  const b = (chance(i, j, k + 1) * (1 - u) + chance(i + 1, j, k + 1) * u) * (1 - v) + (chance(i, j + 1, k + 1) * (1 - u) + chance(i + 1, j + 1, k + 1) * u) * v
  return a * (1 - w) + b * w
}
const grain = (l: Limb, x: number, y: number, z: number) => (l.quick ? grain1(x, y, z) * 0.68 + grain1(x * 2.3 + 7, y * 2.3, z * 2.3) * 0.32 : lumps(x, y, z))
// How deep the furrow is `a` round a limb and `g` along it, 0 on a ridge and 1 in the bottom. They run together and part.
export const furrow = (l: Limb, a: number, g: number) => {
  const w = a * l.ribs + 0.8 * Math.sin(g * 0.6 + l.k) + 1.7 * grain(l, Math.cos(a) * 1.5 + l.k, g * 0.4, Math.sin(a) * 1.5)
  // A ridge breaks off here and there, and another starts beside it.
  return Math.max(1 - Math.abs(Math.sin(w * 0.5)) ** 0.62, 0.85 * step(0.6, 0.7, grain(l, Math.cos(a) * 2.6 + l.k, g * 0.9, Math.sin(a) * 2.6)))
}
// Where a bough was lost long ago the wood has closed over in a ring. Each is [round the limb, along it, how wide].
const healed = (l: Limb, R: number, a: number, g: number) => l.scars.reduce((t, [b, h, w]) => { let q = a - b; q -= Math.round(q / TAU) * TAU; const d = Math.hypot(q * R, (g - h) * 0.8) / w; return d > 2.2 ? t : t + w * (0.62 * Math.exp(-(((d - 0.72) / 0.42) ** 2)) - 0.34 * Math.exp(-((d / 0.42) ** 2))) }, 0)
export const skin = (l: Limb, R: number, a: number, g: number) => healed(l, R, a, g) + R * (1 - l.deep * furrow(l, a, g) + 0.13 * (grain(l, Math.cos(a) + l.k, g * 1.3, Math.sin(a)) - 0.5))

type Hit = { d: number; g: number; a: number }
const hit: Hit = { d: 0, g: 0, a: 0 }
// Each limb's segments laid end to end as numbers, [from, along, its length squared], since a net asks for them millions
// of times.
const SEG = 7
const lines = new WeakMap<Limb, { line: Float64Array; most: number }>()
function lineOf(l: Limb) {
  const had = lines.get(l)
  if (had) return had
  const line = new Float64Array((l.way.length - 1) * SEG)
  for (let i = 0; i < l.way.length - 1; i++) { const [p, q] = [l.way[i], l.way[i + 1]]; const [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; line.set([p[0], p[1], p[2], dx, dy, dz, dx * dx + dy * dy + dz * dz], i * SEG) }
  // The most its healed wounds could stand out.
  const made = { line, most: l.scars.reduce((t, [, , w]) => t + 0.62 * w, 0) + 1e-6 }
  lines.set(l, made)
  return made
}
// The nearest place on a limb to a point: which segment, how far along it, and how far off. Segments `i0` to `i1` only.
let [bi, bt, off] = [0, 0, 0]
function nearest(line: Float64Array, x: number, y: number, z: number, i0: number, i1: number) {
  let best = 1e9
  bi = i0
  bt = 0
  for (let i = i0, k = i0 * SEG; i < i1; i++, k += SEG) {
    const [ax, ay, az, dx, dy, dz] = [x - line[k], y - line[k + 1], z - line[k + 2], line[k + 3], line[k + 4], line[k + 5]]
    let t = (ax * dx + ay * dy + az * dz) / line[k + 6]
    t = t < 0 ? 0 : t > 1 ? 1 : t
    const [ex, ey, ez] = [ax - dx * t, ay - dy * t, az - dz * t]
    const e = ex * ex + ey * ey + ez * ez
    if (e < best) { best = e; bi = i; bt = t }
  }
  off = Math.sqrt(best)
}
// Where along and round the limb that place is.
function around(l: Limb, x: number, y: number, z: number): Hit {
  const [p, q, X0, X1, Y0, Y1] = [l.way[bi], l.way[bi + 1], l.X[bi], l.X[bi + 1], l.Y[bi], l.Y[bi + 1]]
  const [vx, vy, vz] = [x - lerp(p[0], q[0], bt), y - lerp(p[1], q[1], bt), z - lerp(p[2], q[2], bt)]
  const cx = vx * lerp(X0[0], X1[0], bt) + vy * lerp(X0[1], X1[1], bt) + vz * lerp(X0[2], X1[2], bt)
  const cy = vx * lerp(Y0[0], Y1[0], bt) + vy * lerp(Y0[1], Y1[1], bt) + vz * lerp(Y0[2], Y1[2], bt)
  hit.a = Math.atan2(cy, cx)
  hit.g = lerp(l.far[bi], l.far[bi + 1], bt)
  return hit
}
const onLimb = (l: Limb, x: number, y: number, z: number, i0: number, i1: number): Hit => { nearest(lineOf(l).line, x, y, z, i0, i1); return around(l, x, y, z) }
// The distance from a point to one limb, with where along and round it the point lies. One that is sure to be farther off
// than `past` is not worked out: its distance is then only known to be more than that.
function reach(l: Limb, x: number, y: number, z: number, i0: number, i1: number, past: number): Hit {
  const { line, most } = lineOf(l)
  nearest(line, x, y, z, i0, i1)
  const thick = lerp(l.R[bi], l.R[bi + 1], bt)
  const least = off - thick * 1.07 - most
  if (least > past) { hit.d = least; return hit }
  around(l, x, y, z)
  // Past its cut it draws in under the tube that takes it on, and ends.
  const over = hit.g - l.cut
  const R = thick - 0.008 * clamp01((over + 0.2) / 0.4) * (l.cut < l.L ? 1 : 0)
  // Well clear of the bark its furrows make no odds.
  hit.d = off - (l.quick && Math.abs(off - R) > 0.25 + 0.35 * R ? R * (1 - 0.5 * l.deep) : skin(l, R, hit.a, hit.g))
  if (over > 0.3) { const e = over - 0.3; hit.d = Math.max(hit.d, e) }
  return hit
}

// ── The tree ─────────────────────────────────────────────────────────────────
const TOP = 9.6
type Spot = { p: P3; n: P3 }
export type Net = { spots: Spot[]; dark: Float32Array; quads: { v: [number, number, number, number]; t: [P2, P2, P2, P2]; m: P3 }[] }
export type Oak = { net: Net; tubes: Limb[]; sprays: { o: P3; d: P3; n: P3; k: number; few?: boolean }[]; twigs: { way: P3[]; R0: number; R1: number }[] }

function limbs(r: Rand): { all: Limb[]; boughs: Limb[]; low: Limb[] } {
  // Stout where it leaves the trunk, and thinner past every branch it throws.
  const stout = (R0: number, R1: number) => (f: number, g: number) => lerp(R0, R1, clamp01((f - 0.3) / 0.7) ** 0.75) * lerp(0.5, 1, step(0, 2.6, g))
  const all: Limb[] = []
  all.push(limbOf([[0, -0.4, 0], [0.03, 1.6, 0.02], [-0.02, 3.6, -0.03], [0.02, 5.6, 0.02], [0.06, 7.1, 0.03], [0.1, 7.9, 0]], (_f, g) => lerp(0.56, 0.4, step(0, 4.4, g)) * lerp(1, 0.46, step(5.4, 9, g)) + 0.13 * Math.exp(-g / 0.75), 3, { ribs: 9, deep: 0.24, blend: 0.2, scars: [[2.5, 2.75, 0.17], [-2.2, 3.7, 0.13], [0.5, 3.2, 0.15], [1.2, 2.1, 0.1], [-0.7, 4.4, 0.12]] }))
  // The boughs start inside the trunk, well under where they part from it, so the bole is fluted by them long before.
  const go: [number, number, P3[]][] = [
    [0.29, 0.092, [[0.2, 2.6, 0], [0.27, 5.4, 0.02], [0.6, 8, 0.06], [1.5, 10.8, -0.05], [3.1, 14.3, 0.08], [5.4, 17.72, 0]]],
    [0.245, 0.078, [[0.14, 3.2, 0.24], [0.21, 6, 0.34], [0.66, 8.7, 0.86], [1.8, 12, 1.72], [3.35, 15.1, 2.45], [5.4, 17.72, 3]]],
    [0.25, 0.078, [[0.14, 2.9, -0.24], [0.22, 5.8, -0.34], [0.72, 8.4, -0.82], [1.75, 11.8, -1.66], [3.3, 15, -2.4], [5.4, 17.72, -3]]],
    [0.215, 0.074, [[-0.12, 3.4, 0.27], [-0.15, 6.6, 0.42], [-0.1, 9.1, 1.12], [0.04, 11.9, 2.1], [0.1, 14.4, 2.74], [0.1, 16.1, 3]]],
    [0.22, 0.074, [[-0.14, 3.1, -0.26], [-0.17, 6.3, -0.4], [-0.12, 8.8, -1.04], [0.02, 11.7, -2.04], [0.1, 14.3, -2.72], [0.1, 16.1, -3]]],
    [0.225, 0.08, [[-0.26, 3.5, 0], [-0.4, 6.7, 0.02], [-0.98, 9.2, 0.04], [-1.9, 11.2, 0], [-2.78, 12.72, 0]]],
  ]
  const boughs = go.map(([R0, R1, pts], i) => limbOf(pts, stout(R0, R1), 11 + i * 7.3, { ribs: i ? 5 : 6, deep: 0.2, every: 0.17, cutAt: TOP - 0.5, blend: 0.13, sway: 0.16, knee: 1.25 }))
  all.push(...boughs)
  // Lesser ones low in the fork, which end in leaves.
  const low = ([
    [0.105, [[0.3, 6.5, -0.12], [0.72, 7.35, -0.4], [1.3, 7.95, -0.72], [1.85, 8.75, -0.86]]],
    [0.1, [[0.2, 6.1, 0.3], [0.5, 6.95, 0.75], [0.62, 7.5, 1.35], [0.98, 8.25, 1.8]]],
    [0.095, [[-0.3, 6.3, -0.22], [-0.72, 7.1, -0.62], [-1.06, 7.6, -1.16], [-1.2, 8.4, -1.6]]],
    [0.09, [[-0.28, 6.9, 0.2], [-0.82, 7.7, 0.55], [-1.3, 8.1, 1.02], [-1.42, 8.9, 1.42]]],
  ] as [number, P3[]][]).map(([R0, pts], i) => limbOf(pts, (f) => lerp(R0 * 1.3, 0.056, f ** 0.7), 71 + i * 5.1, { ribs: 5, deep: 0.1, every: 0.12, blend: 0.12, sway: 0.08 }))
  all.push(...low)
  // Roots: they leave the bole as ridges, lie along the floor, and go down between the slabs.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.3 + r(-0.2, 0.2)
    const long = r(0.75, 1.15)
    const w = r(0.16, 0.42) * (i % 2 ? -1 : 1)
    const at = (q: number, h: number, t: number): P3 => [Math.cos(a) * q - Math.sin(a) * t, h, Math.sin(a) * q + Math.cos(a) * t]
    all.push(limbOf([at(0.22, 2.3, 0), at(0.42, 0.95, 0), at(0.74, 0.3, w * 0.1), at(1.1, 0.075, w * 0.45), at(1.1 + long * 0.5, 0.012, w), at(1.1 + long, -0.17, w * 1.1)], (f, g) => lerp(0.27, 0.055, f ** 0.7) * lerp(0.3, 1, step(0, 1.5, g)), 101 + i * 3.7, { ribs: 5, deep: 0.17, every: 0.12, blend: 0.2, sway: 0.03 }))
    if (i % 2) all.push(limbOf([at(0.7, 0.26, w * 0.05), at(1, 0.055, -w * 0.5), at(1.34, 0.01, -w * 1.25), at(1.75, -0.16, -w * 1.5)], (f) => lerp(0.14, 0.055, f), 141 + i * 3.7, { ribs: 4, deep: 0.12, every: 0.12, blend: 0.16 }))
  }
  return { all, boughs, low }
}

// Draws a net of cells `H` across over limbs run together, inside a box.
// `hold` says by how much, at a height, the first of the limbs keeps its own bark over what grows out of it. Where one bark
// meets another there is a deep cleft, and the seam lies in the bottom of it.
export function netOf(all: Limb[], [x0, y0, z0]: P3, [x1, y1, z1]: P3, H: number, dirt = 0.04, hold = (_y: number) => 0, cleft = 0.05): Net {
  const [nx, ny, nz] = [Math.ceil((x1 - x0) / H), Math.ceil((y1 - y0) / H), Math.ceil((z1 - z0) / H)]
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  // Which stretches of which limbs come near each block of eight cells. Nothing else is asked about a point in it.
  const B = 8
  const size = B * H
  const [bx, by, bz] = [Math.ceil(nx / B), Math.ceil(ny / B), Math.ceil(nz / B)]
  const near = new Map<number, number[]>()
  for (const [q, l] of all.entries()) for (let i = 0; i < l.way.length - 1; i++) {
    if (l.far[i] > l.cut + 0.5) break
    const [p, w] = [l.way[i], l.way[i + 1]]
    const R = Math.max(l.R[i], l.R[i + 1]) * 1.15 + l.blend + 2 * H
    const span = [0, 1, 2].map((c) => [Math.floor((Math.min(p[c], w[c]) - R - [x0, y0, z0][c]) / size), Math.floor((Math.max(p[c], w[c]) + R - [x0, y0, z0][c]) / size)])
    for (let c = Math.max(0, span[2][0]); c <= Math.min(bz - 1, span[2][1]); c++) for (let b = Math.max(0, span[1][0]); b <= Math.min(by - 1, span[1][1]); b++) for (let a = Math.max(0, span[0][0]); a <= Math.min(bx - 1, span[0][1]); a++) {
      const key = a + bx * (b + by * c)
      const list = near.get(key) ?? near.set(key, []).get(key)!
      const n = list.length
      if (n && list[n - 3] === q) list[n - 1] = i + 1
      else list.push(q, i, i + 1)
    }
  }
  const listAt = (x: number, y: number, z: number) => near.get(Math.min(bx - 1, Math.floor((x - x0) / size)) + bx * (Math.min(by - 1, Math.floor((y - y0) / size)) + by * Math.min(bz - 1, Math.floor((z - z0) / size))))
  // Each limb is run into what stands already, and how much was filled in between them is kept for the dirt.
  let filled = 0
  const field = (x: number, y: number, z: number, list: number[] | undefined) => {
    if (!list) return 1
    let d = 1e9
    let raw = 1e9
    for (let q = 0; q < list.length; q += 3) {
      const l = all[list[q]]
      const e = reach(l, x, y, z, list[q + 1], list[q + 2], Math.max(raw, d + l.blend)).d
      raw = Math.min(raw, e)
      const h = Math.max(0, l.blend - Math.abs(d - e)) / l.blend
      d = Math.min(d, e) - h * h * h * l.blend / 6
    }
    filled = raw - d
    return d
  }
  // The few stretches of limb that have a say within a cell of a point, out of all that come near its block.
  const closeTo = (x: number, y: number, z: number, list: number[] | undefined) => {
    if (!list) return list
    const to = Math.abs(field(x, y, z, list)) + H * 4
    const out: number[] = []
    for (let q = 0; q < list.length; q += 3) {
      const l = all[list[q]]
      const { line, most } = lineOf(l)
      const [i0, i1] = [list[q + 1], list[q + 2]]
      nearest(line, x, y, z, i0, i1)
      if (off - lerp(l.R[bi], l.R[bi + 1], bt) * 1.07 - most - l.blend > to + l.deep * l.R[bi]) continue
      // Of its segments, those nearly as close as the closest.
      const reachOf = off + H * 3
      let [a, b] = [bi, bi + 1]
      for (let i = i0; i < i1; i++) { const k = i * SEG; const [dx, dy, dz] = [line[k + 3], line[k + 4], line[k + 5]]; const half = Math.sqrt(line[k + 6]) / 2; if (Math.hypot(x - line[k] - dx / 2, y - line[k + 1] - dy / 2, z - line[k + 2] - dz / 2) - half < reachOf) { a = Math.min(a, i); b = Math.max(b, i + 1) } }
      out.push(list[q], a, b)
    }
    return out
  }
  // How deep in a furrow a point lies, of the limb it is on.
  const worn = (p: P3, list: number[] | undefined): P2 => { let [best, next, deep, on] = [1e9, 1e9, 0, -1]; if (list) for (let q = 0; q < list.length; q += 3) { const l = all[list[q]]; const held = list[q] ? 0 : hold(p[1]); const e = reach(l, p[0], p[1], p[2], list[q + 1], list[q + 2], best + cleft + held); const d = e.d - held; if (d < best) { if (on !== list[q]) next = best; best = d; on = list[q]; deep = furrow(l, e.a, e.g) } else if (d < next && on !== list[q]) next = d } return [deep, step(cleft, 0, next - best)] }
  const V = new Float32Array(nx * ny * nz).fill(1)
  // A block that the bark does not pass through is all in or all out, and so is half a block, and half of that. `rough` is
  // how deep its furrows could be.
  const fill = (i0: number, j0: number, k0: number, n: number, list: number[], rough: number) => {
    const mid = field(x0 + (i0 + n / 2) * H, y0 + (j0 + n / 2) * H, z0 + (k0 + n / 2) * H, list)
    if (Math.abs(mid) > (n === B ? size : (0.87 * n + 1.2) * H + rough)) { if (mid < 0) for (let k = k0; k < Math.min(nz, k0 + n); k++) for (let j = j0; j < Math.min(ny, j0 + n); j++) for (let i = i0; i < Math.min(nx, i0 + n); i++) V[id(i, j, k)] = -1; return }
    if (n > 2) { const h = n / 2; for (let q = 0; q < 8; q++) { const [i, j, k] = [i0 + (q & 1) * h, j0 + ((q >> 1) & 1) * h, k0 + (q >> 2) * h]; if (i < nx && j < ny && k < nz) fill(i, j, k, h, list, rough) } return }
    for (let k = k0; k < Math.min(nz, k0 + n); k++) for (let j = j0; j < Math.min(ny, j0 + n); j++) for (let i = i0; i < Math.min(nx, i0 + n); i++) V[id(i, j, k)] = field(x0 + i * H, y0 + j * H, z0 + k * H, list)
  }
  for (const [key, list] of near) fill((key % bx) * B, (Math.floor(key / bx) % by) * B, Math.floor(key / (bx * by)) * B, B, list, list.reduce((t, q, i) => (i % 3 ? t : Math.max(t, all[q].deep * Math.max(...all[q].R))), 0))
  const spots: Spot[] = []
  const dark: number[] = []
  const at = new Map<number, number>()
  const spot = (i: number, j: number, k: number) => {
    const key = id(i, j, k)
    const old = at.get(key)
    if (old !== undefined) return old
    let [sx, sy, sz, n] = [0, 0, 0, 0]
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => V[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))])
    for (const [a, b] of EDGES) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); sx += lerp(a & 1, b & 1, t); sy += lerp((a >> 1) & 1, (b >> 1) & 1, t); sz += lerp(a >> 2, b >> 2, t); n++ }
    let p: P3 = [x0 + (i + sx / n) * H, y0 + (j + sy / n) * H, z0 + (k + sz / n) * H]
    const list = closeTo(p[0], p[1], p[2], listAt(p[0], p[1], p[2]))
    const slope = (q: P3): P3 => { const e = H * 0.16; return unit([field(q[0] + e, q[1], q[2], list) - field(q[0] - e, q[1], q[2], list), field(q[0], q[1] + e, q[2], list) - field(q[0], q[1] - e, q[2], list), field(q[0], q[1], q[2] + e, list) - field(q[0], q[1], q[2] - e, list)]) }
    let g = slope(p)
    // Drawn onto the true surface, but never out of its own cell.
    const d = Math.max(-0.5 * H, Math.min(0.5 * H, field(p[0], p[1], p[2], list)))
    p = add(p, g, -0.9 * d)
    g = slope(p)
    field(p[0], p[1], p[2], list)
    const run = filled
    spots.push({ p, n: g })
    const [deep, seam] = worn(p, list)
    dark.push((1 - 0.3 * step(0.25, 1, run / dirt)) * (1.08 - 0.5 * deep) * (1 - 0.4 * seam))
    at.set(key, spots.length - 1)
    return spots.length - 1
  }
  // The bark of whichever limb a face lies on is laid over all four of its corners, unbroken round the back.
  const quads: Net["quads"] = []
  const face = (a: number, b: number, c: number, d: number, out: boolean) => {
    const v = (out ? [a, b, c, d] : [d, c, b, a]) as [number, number, number, number]
    const m = mul(v.reduce((t, q) => add(t, spots[q].p), [0, 0, 0] as P3), 0.25)
    const list = listAt(m[0], m[1], m[2]) ?? []
    let [on, best, mid] = [0, 1e9, 0]
    for (let q = 0; q < list.length; q += 3) { const held = list[q] ? 0 : hold(m[1]); const e = reach(all[list[q]], m[0], m[1], m[2], list[q + 1], list[q + 2], best + held); const d = e.d - held; if (d < best) { best = d; on = q; mid = e.a } }
    const l = all[list[on]]
    const t = v.map((q): P2 => { const [x, y, z] = spots[q].p; const e = onLimb(l, x, y, z, Math.max(0, list[on + 1] - 1), Math.min(l.way.length - 1, list[on + 2] + 1)); let turn = e.a - mid; turn -= Math.round(turn / TAU) * TAU; return [((mid + turn) / TAU) * l.tiles * 1.1 + l.k, along(l, e.g)] }) as [P2, P2, P2, P2]
    quads.push({ v, t, m })
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = V[id(i, j, k)] < 0
    if (i < nx - 2 && o !== V[id(i + 1, j, k)] < 0) face(spot(i, j - 1, k - 1), spot(i, j, k - 1), spot(i, j, k), spot(i, j - 1, k), o)
    if (j < ny - 2 && o !== V[id(i, j + 1, k)] < 0) face(spot(i - 1, j, k - 1), spot(i - 1, j, k), spot(i, j, k), spot(i, j, k - 1), o)
    if (k < nz - 2 && o !== V[id(i, j, k + 1)] < 0) face(spot(i - 1, j - 1, k), spot(i, j - 1, k), spot(i, j, k), spot(i - 1, j, k), o)
  }
  return { spots, dark: Float32Array.from(dark), quads }
}
function grow(): Oak {
  const r = createRand(90417)
  const { all, boughs, low } = limbs(r)
  const net = netOf(all, [-2.4, -0.13, -2.5], [2.5, TOP + 0.45, 2.5], 0.064, 0.04, (y) => step(0.5, 1.1, y) * lerp(0.03, lerp(0.17, 0.4, step(5, 3, y)), step(7.6, 6.2, y)))
  // Leaves: at each knee a slim branch leaves the bough, forks, and carries a spray at every end.
  const twigs: Oak["twigs"] = []
  const sprays: Oak["sprays"] = []
  const on = (l: Limb, f: number) => { const g = f * (l.way.length - 1); const i = Math.min(l.way.length - 2, Math.floor(g)); return { p: lerp3(l.way[i], l.way[i + 1], g - i), d: unit(sub(l.way[i + 1], l.way[i])), R: lerp(l.R[i], l.R[i + 1], g - i) } }
  const inside = (p: P3) => p[0] > -2.9 && Math.hypot(5.4 - p[0], Math.max(0, p[1] - 9)) < 8.3
  for (const [q, l] of boughs.entries()) {
    let turn = q * 1.3
    for (const g of l.knees) {
      const f = g / l.L
      const { p, d, R } = on(l, f)
      turn += 2.4 + r(-0.4, 0.4)
      const a = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : UP))
      const out = unit(add(add(mul(a, Math.cos(turn)), cross(a, d), Math.sin(turn)), [0, 0.3, 0]))
      const long = lerp(2, 0.95, f) * r(0.8, 1.15)
      // It leaves at a slant, turns up at its own knee, and forks there.
      const bent = unit(add(cross(d, out), d, r(-0.2, 0.4)))
      const knee = add(add(p, out, long * 0.44), d, long * 0.3)
      const end = add(add(add(p, out, long * 0.78), d, long * 0.86), bent, long * r(-0.2, 0.2))
      if (!inside(end)) continue
      const R0 = Math.min(0.085, R * 0.58)
      twigs.push({ way: curve([p, add(add(p, out, long * 0.2), d, long * 0.2), knee, add(lerp3(knee, end, 0.55), out, long * 0.05), end], 10), R0, R1: 0.02 })
      const side = add(add(add(knee, out, long * 0.36), bent, long * 0.42), d, long * 0.12)
      twigs.push({ way: curve([lerp3(knee, end, 0.06), add(lerp3(knee, side, 0.5), UP, -0.03), side], 5), R0: R0 * 0.5, R1: 0.016 })
      sprays.push({ o: end, d: unit(sub(end, knee)), n: out, k: r(0.42, 0.56) }, { o: side, d: unit(sub(side, knee)), n: unit(add(out, UP, 0.4)), k: r(0.38, 0.5) })
    }
  }
  for (const l of low) for (const f of [0.62, 0.99]) { const { p, d } = on(l, f); sprays.push({ o: p, d, n: unit(add(UP, d, -0.3)), k: r(0.4, 0.52) }) }
  return { net, tubes: boughs, twigs, sprays }
}
const EDGES: P2[] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
let grown: Oak | undefined
export const oak = () => (grown ??= grow())

// ── Leaves ───────────────────────────────────────────────────────────────────
// Half an oak leaf's outline: how far along it, how far out, and 1 at the crown of a lobe. Three round lobes to a side and
// one at the tip, the last pair the widest.
const LOBES: P3[] = [[0, 0.016, 0], [0.1, 0.03, 0], [0.17, 0.12, 0.6], [0.23, 0.165, 1], [0.3, 0.14, 0.5], [0.35, 0.075, 0], [0.41, 0.19, 0.6], [0.48, 0.265, 1], [0.55, 0.235, 0.5], [0.605, 0.115, 0], [0.67, 0.25, 0.6], [0.74, 0.315, 1], [0.81, 0.265, 0.5], [0.86, 0.15, 0], [0.91, 0.19, 0.7], [0.965, 0.14, 0.6], [1, 0.03, 0]]
const COLS = [-1, -0.55, 0, 0.55, 1]
const FEW = [0, 2, 3, 5, 7, 9, 11, 13, 15, 16].map((i) => LOBES[i])
// One marble leaf from `o` along `d`, its face toward `n`: cupped, each lobe a little hollow between its veins, the tip
// gone over. A leaf too small to have its lobes counted is cut with fewer.
export function oakLeaf(s: Soup, o: P3, d: P3, n: P3, k: number, tone: P3, few = false, curl = 0.3, thick = 0) {
  const cuts = few ? FEW : LOBES
  const cols = few ? [-1, 0, 1] : COLS
  const [rows, m] = [cuts.length - 1, cols.length - 1]
  const side = unit(cross(d, n))
  const up = unit(cross(side, d))
  const at = (u: number, t: number): P3 => {
    const q = cols[Math.round(u * m)]
    const [f, wide, lobe] = cuts[Math.round(t * rows)]
    const w = q * wide
    // Its lobes reach forward, and each is dished.
    const rise = 0.55 * Math.abs(w) - 0.07 * lobe * Math.abs(q) - curl * f * f + 0.14 * Math.sin(f * Math.PI)
    return add(add(add(o, d, (f + 0.09 * lobe * q * q) * k), side, w * k), up, rise * k)
  }
  const uv = (u: number, t: number): P2 => { const q = cols[Math.round(u * m)]; const [f, wide, lobe] = cuts[Math.round(t * rows)]; return [0.5 + q * wide * 1.4, f + 0.09 * lobe * q * q] }
  const shade = (u: number, t: number) => { const c = Math.abs(cols[Math.round(u * m)]); const [f, , lobe] = cuts[Math.round(t * rows)]; return mul(tone, (c < 1 ? 0.86 + 0.12 * lobe : 0.94 + 0.12 * lobe) * lerp(0.6, 1, step(0, 0.3, f))) }
  s.sheet(m, rows, at, uv, shade)
  if (!thick) return
  // Cut from the stone with some of it left behind: a back, and an edge all round for the light to catch.
  const back = (u: number, t: number) => add(at(u, t), up, -thick * k)
  s.sheet(m, rows, (u, t) => back(1 - u, t), (u, t) => uv(1 - u, t), (u, t) => mul(shade(1 - u, t), 0.6))
  for (const e of [0, 1]) for (let i = 0; i < rows; i++) { const [a, b] = e ? [(i + 1) / rows, i / rows] : [i / rows, (i + 1) / rows]; s.quad(at(e, a), at(e, b), back(e, b), back(e, a), uv(e, a), uv(e, b), uv(e, b), uv(e, a), mul(tone, 1.05)) }
}
// Six or seven of them round the end of a twig, and now and then an acorn.
export function spray(s: Soup, home: (p: P3) => P3, o: P3, d: P3, n: P3, k: number, r: Rand, tone: (p: P3) => P3, few = false) {
  const a = unit(cross(d, n))
  const b = cross(a, d)
  const turn = r(0, TAU)
  const O = home(o)
  const go = (p: P3) => unit(sub(home(add(o, p)), O))
  for (let i = 0; i < 5; i++) {
    const c = turn + (i / 5) * TAU + r(-0.25, 0.25)
    const out = add(mul(a, Math.cos(c)), b, Math.sin(c))
    oakLeaf(s, O, go(unit(add(mul(d, i % 2 ? 0.75 : 0.3), out))), go(unit(add(d, out, -0.35))), k * r(0.8, 1.1), mul(tone(O), r(0.86, 1.14)), few)
  }
  oakLeaf(s, O, go(unit(add(d, b, 0.2))), go(unit(add(b, d, -0.2))), k * r(0.75, 0.95), mul(tone(O), r(0.9, 1.15)), few)
}

// ── Standing one up ──────────────────────────────────────────────────────────
// `home` carries the tree's own measure to where it stands. `flip` says that it is mirrored, so faces are wound the other way.
// What stands in the way of the eye goes to `bole`, and what it sees past to `bark`.
export function layNet(net: Net, of: (m: P3) => Soup, home: (p: P3) => P3, flip: boolean, tone: (p: P3) => P3) {
  const o = home([0, 0, 0])
  const turn = (n: P3) => sub(home(n), o)
  const there = net.spots.map(({ p, n }, i) => { const h = home(p); return { p: h, n: turn(n), c: mul(tone(h), net.dark[i]) } })
  // Two triangles to a face, cut across its shorter way.
  for (const { v, t, m } of net.quads) {
    const s = of(m)
    const [A, B, C, D] = v.map((q) => there[q])
    const short = len(sub(A.p, C.p)) < len(sub(B.p, D.p))
    const cut = short ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]
    const c = [A, B, C, D]
    for (const f of cut) for (const q of flip ? [f[0], f[2], f[1]] : f) s.vertex(c[q].p, c[q].n, t[q], c[q].c)
  }
}
export function standOak(bole: Soup, bark: Soup, leaves: Soup, home: (p: P3) => P3, flip: boolean, r: Rand, tone: (p: P3) => P3) {
  const { net, tubes, twigs, sprays } = oak()
  layNet(net, (m) => (m[1] < 7 && Math.hypot(m[0], m[2]) < 0.8 ? bole : bark), home, flip, tone)
  for (const l of tubes) {
    const from = l.cut - 0.2
    const n = Math.round((l.L - from) / 0.17)
    const sides = 12
    const row = (v: number) => { const g = lerp(from, l.L, v); let i = l.far.findIndex((f) => f >= g); if (i < 1) i = i < 0 ? l.far.length - 1 : 1; const t = clamp01((g - l.far[i - 1]) / (l.far[i] - l.far[i - 1])); return { g, c: lerp3(l.way[i - 1], l.way[i], t), X: lerp3(l.X[i - 1], l.X[i], t), Y: lerp3(l.Y[i - 1], l.Y[i], t), R: lerp(l.R[i - 1], l.R[i], t) - 0.008 * (1 - clamp01((g - from) / 0.4)) } }
    const rows = Array.from({ length: n + 1 }, (_, i) => row(i / n))
    const at = (u: number, v: number): P3 => { const { g, c, X, Y, R } = rows[Math.round(v * n)]; const a = (flip ? 1 - u : u) * TAU; const q = skin(l, R, a, g); return home(add(add(c, X, Math.cos(a) * q), Y, Math.sin(a) * q)) }
    bark.sheet(sides, n, at, (u, v) => [(flip ? 1 - u : u) * l.tiles * 1.1 + l.k, along(l, rows[Math.round(v * n)].g)], (u, v) => mul(tone(at(u, v)), 1.05 - 0.3 * furrow(l, (flip ? 1 - u : u) * TAU, rows[Math.round(v * n)].g)))
  }
  for (const w of twigs) {
    const n = w.way.length - 1
    const T = w.way.map((_, i) => unit(sub(w.way[Math.min(n, i + 1)], w.way[Math.max(0, i - 1)])))
    let x: P3 = unit(cross(Math.abs(T[0][1]) > 0.9 ? [1, 0, 0] : UP, T[0]))
    const F = T.map((t): [P3, P3] => { x = unit(sub(x, mul(t, dot(x, t)))); return [x, cross(t, x)] })
    // Swollen where it leaves the bough, as a branch is.
    const R = (v: number) => lerp(w.R0, w.R1, v ** 0.7) * (1 + 0.7 * Math.exp(-v * 9))
    bark.sheet(8, n, (u, v) => { const i = Math.round(v * n); const a = (flip ? 1 - u : u) * TAU; return home(add(add(w.way[i], F[i][0], Math.cos(a) * R(v)), F[i][1], Math.sin(a) * R(v))) }, (u, v) => [u * 1.1, v * 3.2], (_u, v) => mul(tone(home(w.way[Math.round(v * n)])), 0.94))
  }
  for (const q of sprays) spray(leaves, home, q.o, q.d, q.n, q.k, r, tone, q.few)
}

// ── A young one ──────────────────────────────────────────────────────────────
// At each corner of the altar, standing on its step with the slab on its boughs. x and z run out from the corner.
let young: Net | undefined
export const sapling = () => (young ??= (() => {
  const L = (pts: P3[], R0: number, R1: number, k: number, blend = 0.03) => limbOf(pts, (f, g) => lerp(R0, R1, f ** 0.8) * (k > 5 ? lerp(0.4, 1, step(0, 0.22, g)) : 1), k, { ribs: 5, deep: 0.16, every: 0.04, blend })
  const roots = [0.2, 1.15, 2.2, 3.5, 5.2].map((a, i) => { const at = (q: number, h: number, t: number): P3 => [Math.cos(a) * q - Math.sin(a) * t, h, Math.sin(a) * q + Math.cos(a) * t]; const w = i % 2 ? 0.03 : -0.035; return L([at(0.03, 0.34, 0), at(0.072, 0.12, 0), at(0.13, 0.035, w * 0.4), at(0.21, 0.006, w), at(0.29, -0.03, w * 0.8)], 0.045, 0.02, 30 + i * 3, 0.045) })
  const all = [
    L([[0.012, -0.05, 0.012], [0, 0.2, 0], [-0.012, 0.48, 0.006], [0, 0.74, 0]], 0.088, 0.05, 2),
    L([[-0.02, 0.4, 0.015], [-0.04, 0.68, 0.025], [-0.1, 0.87, 0.03], [-0.19, 0.955, 0.03], [-0.3, 1.02, 0.02]], 0.05, 0.015, 7),
    L([[0.01, 0.34, -0.02], [0.02, 0.6, -0.05], [0.028, 0.8, -0.13], [0.03, 0.93, -0.25], [0.02, 1.02, -0.33]], 0.046, 0.015, 11),
    L([[0.02, 0.4, 0.02], [0.045, 0.68, 0.04], [0.08, 0.86, 0.075], [0.12, 1.03, 0.11]], 0.046, 0.024, 17),
    L([[0, 0.45, 0], [-0.025, 0.76, -0.02], [-0.05, 1.01, -0.04]], 0.05, 0.042, 23),
    ...roots,
  ]
  return netOf(all, [-0.36, -0.03, -0.34], [0.36, 1.02, 0.36], 0.0135, 0.012)
})())
