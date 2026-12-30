import { type BufferGeometry, PlaneGeometry } from "three"
import { z } from "zod"
import { M4 } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { add, ball, dye, grey, lerp, lerp3, mul, type P2, type P3, plasterPanel, sub, timber, turned, unit, UP } from "./fair"
import { type Arch, archway, ashlar, block, type Face, gapOf, moulding, on } from "./quayside"
import { cord } from "./quayships"
import { sill } from "./nightmarket"
import { defineBuilder, num, size, vec2, vec3 } from "./types"
import { held, hold, seen } from "./wild"
import { cross, curve, lump, lumps, type Soup, step, tube, Yard } from "./wyrmhall-kit"

// The old lanes of Kordavos as Opus 5.6 builds them: rough stone ground floors, black oak storeys jettied over the street,
// leaded lights, slate, ivy, lamps on brackets and washing overhead. `as` keeps the solids of the part a piece stands in
// for. Its cut stone is the quay's (quayside.ts). Dressed by asset-library/alternatives/lanes.ts.

const TAU = Math.PI * 2
const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const WHITE: P3 = [1, 1, 1]
const hexed = z.string().regex(/^#[0-9a-fA-F]{6}$/)

// ── Leaves ───────────────────────────────────────────────────────────────────
const GREENS = ["#4c5a2c", "#5d6a34", "#3c4a28", "#6d6f3a", "#50502e"].map((c) => dye(c, 1.1))
// One folded leaf at `o`, its face toward `d`. Its lobes are only cut where the eye comes near.
function leafAt(s: Soup, o: P3, d: P3, k: number, tone: P3, r: Rand, shape = IVY) {
  const side = unit(cross(Math.abs(d[1]) > 0.9 ? X : UP, d))
  const down = unit(add(mul(cross(side, d), -1), [r(-0.7, 0.7), 0, r(-0.7, 0.7)], 0.6))
  const across = unit(cross(down, d))
  // Three lobes and a heart-shaped foot, folded along the spine and curling a little at the edge.
  const at = ([x, h]: P2): P3 => add(add(add(o, down, h * k), across, x * k), d, -k * (0.1 + 0.16 * Math.abs(x)) + (h > 0.8 ? -k * 0.12 : 0))
  const mid = add(add(o, down, k * 0.42), d, k * 0.03)
  for (let i = 0; i + 1 < shape.length; i++) {
    s.tri(at(shape[i]), mid, at(shape[i + 1]), [shape[i][0] * 0.1, shape[i][1] * 0.1], [0, 0.04], [shape[i + 1][0] * 0.1, shape[i + 1][1] * 0.1], tone)
    const [p, q] = [shape[i], shape[i + 1]].map(([x, h]): P2 => [-x, h])
    s.tri(at(p), at(q), mid, [p[0] * 0.1, p[1] * 0.1], [q[0] * 0.1, q[1] * 0.1], [0, 0.04], mul(tone, 0.82))
  }
}
const IVY: P2[] = [[0, 0.1], [0.24, -0.04], [0.52, 0.2], [0.26, 0.46], [0.27, 0.62], [0, 1.02]]
const FAR_IVY: P2[] = [[0, 0], [0.5, 0.18], [0.27, 0.56], [0, 1.02]]
// A drift of them over a wall: `n` leaves through a patch from u0,v0 to u1,v1, thickest at the top and trailing off.
function trailing(y: Yard, f: Face, u0: number, u1: number, v: number, drop: number, deep: number, n: number, r: Rand, thin = false) {
  // `thin`: two leaves in three, and those cut plainer, for a wall never seen from nearer than across a street.
  const s = y.of("laneLeaf")
  const seed = r(0, 40)
  for (let i = 0; i < n; i++) {
    const u = lerp(u0, u1, r())
    const long = drop * (0.25 + 1.1 * lumps(u * 1.9 + seed, 3)) * r() ** 1.5
    const q = deep * (1 - long / (drop * 1.6)) * r(0.2, 1)
    const d = unit(add(add(f.out, UP, r(-0.2, 0.9)), f.right, r(-0.7, 0.7)))
    const [o, k, tone] = [on(f, u, v + r(-0.02, 0.1) - long, q), r(0.06, 0.13), mul(r.pick(GREENS), r(0.5, 1.2) * lerp(1, 0.55, long / drop))]
    // The two draws a leaf makes, so the rest fall where they would.
    if (thin && i % 3 === 2) { r(); r(); continue }
    leafAt(s, o, d, k * (thin ? 1.18 : 1), tone, r, thin ? FAR_IVY : IVY)
  }
}

// ── Windows and doors ────────────────────────────────────────────────────────
const BLOOMS = ["#c0202a", "#d8485e", "#b01c3c", "#e6d8c8"].map((c) => dye(c, 1.2))
interface Hole { u: number; v: number; w: number; h: number; arch?: Arch }
const gaps = (holes: Hole[]) => holes.map((q) => (q.arch ? gapOf(q.arch) : (v: number): P2 | null => (v < q.v - 0.01 || v >= q.v + q.h - 0.03 ? null : [q.u - q.w / 2, q.u + q.w / 2])))
// A flat wall with openings cut in it, side by side.
const SPLIT = ["#bdb3a0", "#9d9f9b", "#cdc2ac", "#868a89", "#b8a78d", "#a8a69c"].map((c) => dye(c, 1.5))
// One stone of a rubble wall, split and not cut: its corners gone, its face a little out of true.
function splitStone(s: Soup, f: Face, u0: number, v0: number, u1: number, v1: number, q: number, tone: P3, r: Rand) {
  const [w, h] = [u1 - u0, v1 - v0]
  if (w < 0.04 || h < 0.04) return
  const g = Math.min(0.01, w * 0.08, h * 0.08)
  const [x0, x1, y0, y1] = [u0 + g * r(0.4, 1.9), u1 - g * r(0.4, 1.9), v0 + g * r(0.4, 1.9), v1 - g * r(0.4, 1.9)]
  const cut = () => r(0.06, 0.27) * Math.min(w, h, 0.3)
  const c = [cut(), cut(), cut(), cut()]
  const k = () => r(0.7, 1.7)
  const ring: P2[] = [[x0 + c[0] * k(), y0], [x1 - c[1] * k(), y0], [x1, y0 + c[1]], [x1, y1 - c[2]], [x1 - c[2] * k(), y1], [x0 + c[3] * k(), y1], [x0, y1 - c[3]], [x0, y0 + c[0]]]
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2]
  const [ou, ov] = [r(0, 5) - u0, r(0, 5) - v0]
  const edge = Math.min(0.02, w * 0.12, h * 0.12)
  const face = ring.map(([a, b]) => { const e = unit([a - cx, b - cy, 0]); const p: P2 = [a - e[0] * edge * r(0.6, 1.5), b - e[1] * edge * r(0.6, 1.5)]; return { p: on(f, p[0], p[1], q + r(-0.005, 0.007)), t: [ou + p[0], ov + p[1]] as P2, foot: on(f, a, b, q - 0.036), at: [ou + a + e[0] * 0.03, ov + b + e[1] * 0.03] as P2, e } })
  for (let i = 0; i < 8; i++) {
    const [a, b] = [face[i], face[(i + 1) % 8]]
    const lie = (a.e[1] + b.e[1]) / 2
    // Dirt lies in the joint and thins toward the face, thickest on the edges that face up, so no lit edge draws a bright line.
    const [low, high] = [mul(tone, 0.34), mul(tone, lerp(0.86, 0.5, lie * 0.5 + 0.5))]
    s.quad(a.foot, b.foot, b.p, a.p, a.at, b.at, b.t, a.t, low, low, high, high)
    if (i > 0 && i < 7) s.tri(face[0].p, a.p, b.p, face[0].t, a.t, b.t, tone)
  }
}
// The same stone where the eye comes close to it: one lumpy piece, its edges rounded by weather and its foot in the joint.
// `put` lays a point of the wall: along it, up it, and out of it.
function softStone(s: Soup, put: (u: number, v: number, q: number) => P3, u0: number, v0: number, u1: number, v1: number, q: number, tone: P3, r: Rand, cell = 0.21) {
  const [w, h] = [u1 - u0, v1 - v0]
  if (w < 0.05 || h < 0.05) return
  const small = Math.min(w, h, 0.34)
  const c = small * r(0.06, 0.105)
  const cuts = (L: number) => Math.max(1, Math.round((L - 2 * c) / cell)) + 4
  const [nu, nv] = [cuts(w), cuts(h)]
  const along = (i: number, n: number) => (i === 0 ? 0 : i === 1 ? 0.3 : i === 2 ? 1 : 0) || 0
  const place = (t: number, n: number, L: number) => { const i = Math.round(t * n); const j = n - i; return i < 3 ? along(i, n) * c : j < 3 ? L - along(j, n) * c : c + ((L - 2 * c) * (i - 2)) / (n - 4) }
  const drop = (t: number, n: number) => [1, 0.34, 0][Math.min(2, Math.round(t * n), n - Math.round(t * n))]
  // Each corner is somewhere short of true, so no two stones are the same shape.
  const corner = Array.from({ length: 4 }, (): P2 => [r(0.004, 0.05) + (r() < 0.25 ? small * 0.2 : 0), r(0.004, 0.04)])
  const [k, ou, ov, lu, lv] = [r(0, 60), r(0, 5), r(0, 5), r(-0.007, 0.007), r(-0.007, 0.007)]
  const spot = (tu: number, tv: number): P3 => {
    const [a, b] = [place(tu, nu, w), place(tv, nv, h)]
    const [fu, fv] = [a / w, b / h]
    const left = lerp(corner[0][0], corner[3][0], fv), right = lerp(corner[1][0], corner[2][0], fv)
    const foot = lerp(corner[0][1], corner[1][1], fu), head = lerp(corner[3][1], corner[2][1], fu)
    const out = Math.max(drop(tu, nu), drop(tv, nv)) + (drop(tu, nu) > 0 && drop(tv, nv) > 0 ? 0.35 : 0)
    const wave = (lumps(a * 4.2 + k, b * 4.2 + k * 0.6) - 0.5) * 0.026 + lu * (fu - 0.5) * 2 + lv * (fv - 0.5) * 2
    return put(u0 + left + a * (1 - (left + right) / w), v0 + foot + b * (1 - (foot + head) / h), q + wave - out * (c * 0.72 + 0.009))
  }
  const moss = r() < 0.3 ? r(0.3, 0.8) : 0
  s.sheet(nu, nv, spot, (u, v) => [ou + place(u, nu, w), ov + place(v, nv, h)], (u, v) => {
    const edge = Math.max(drop(u, nu), drop(v, nv))
    const stained = mul(tone, (edge > 0.9 ? 0.32 : edge > 0.2 ? 0.66 : 1) * (0.86 + 0.28 * lumps(u * w * 5 + k, v * h * 5)))
    return moss ? lerp3(stained, [0.13, 0.17, 0.06], moss * step(0.42, 0.75, lumps(u * w * 6 + k, v * h * 6 + 3) + 0.25 * edge)) : stained
  })
}
// Rubble brought to courses, broken round its openings as `ashlar` is, two thin stones now and then in the height of one.
function rubble(s: Soup, f: Face, u0: number, u1: number, v0: number, v1: number, r: Rand, gaps: ((v: number) => P2 | null)[] = [], { high = [0.2, 0.37] as P2, long = [0.3, 0.8] as P2, q = 0, shade = 1, stops = [] as number[], soft = false } = {}) {
  let v = v0
  while (v < v1 - 0.05) {
    let top = v + r(high[0], high[1])
    if (v1 - top < high[0] * 0.7) top = v1
    const stop = stops.find((e) => e > v + 0.12 && e < top + high[0] * 0.6)
    if (stop) top = stop
    const runs: P2[] = []
    let from = u0
    for (const [a, b] of gaps.map((g) => g(v + 0.02)).filter((g): g is P2 => !!g).sort((a, b) => a[0] - b[0])) { if (a > from) runs.push([from, a]); from = Math.max(from, b) }
    if (from < u1) runs.push([from, u1])
    for (const [a, b] of runs) for (let u = a; u < b - 0.02; ) {
      let end = u + r(long[0], long[1])
      if (b - end < long[0] * 0.6) end = b
      const halved = top - v > 0.22 && r() < 0.13 ? lerp(v, top, r(0.38, 0.62)) : 0
      for (const [lo, hi] of halved ? [[v, halved], [halved, top]] : [[v, top]]) {
        const [x, y, zed] = on(f, (u + end) / 2, lo)
        const drip = 1 - step(0, 0.9, v1 - (lo + hi) / 2) * (0.6 + 0.4 * lump(x * 2.3 + zed * 2.3, 7))
        const stain = lerp(0.54, 1.1, lumps(x * 0.7 + 3, y * 0.55, zed * 0.7)) * (y < 1.1 ? lerp(0.46, 1, step(0, 1.1, y + 0.3 * lumps(x * 1.7, 5, zed * 1.7))) : 1) * (1 - 0.3 * Math.max(0, drip))
        const [out, tone] = [q + r(-0.014, 0.02), mul(r.pick(SPLIT), stain * shade * (r() < 0.14 ? r(0.55, 0.75) : r(0.8, 1.16)))]
        if (soft) softStone(s, (a, b, c) => on(f, a, b, c), u, lo, end, hi, out, tone, r)
        else splitStone(s, f, u, lo, end, hi, out, tone, r)
      }
      u = end
    }
    v = top
  }
}
// Stone with mortar behind it, so no light shows between the stones.
const laid = (...a: Parameters<typeof rubble>) => { rubble(...a); mortar(a[8]?.soft ? 0.026 : 0.018, 0.46, ...a) }
const coursed = (...a: Parameters<typeof rubble>) => { ashlar(...a); mortar(0.035, 0.3, ...a) }
function mortar(deep: number, dark: number, ...a: Parameters<typeof rubble>) {
  const [s, f, u0, u1, v0, v1, , cuts = [], o = {}] = a
  const back = (o.q ?? 0) - deep
  const tone = grey((o.shade ?? 1) * dark)
  const quad = (p: number, q: number, v: number, top: number) => { if (q > p + 0.005) s.quad(on(f, p, v, back), on(f, q, v, back), on(f, q, top, back), on(f, p, top, back), [p, v], [q, v], [q, top], [p, top], tone) }
  const runs = (v: number) => {
    const out: P2[] = []
    let from = u0
    for (const [p, q] of cuts.map((g) => g(v)).filter((g): g is P2 => !!g).sort((x, z) => x[0] - z[0])) { out.push([from, p]); from = Math.max(from, q) }
    return [...out, [from, u1] as P2]
  }
  if (!cuts.length) return quad(u0, u1, v0, v1)
  let [start, was] = [v0, runs(v0 + 0.05)]
  for (let v = v0; v < v1 - 0.01; v += 0.1) {
    const now = runs(v + 0.05)
    if (JSON.stringify(now) === JSON.stringify(was)) continue
    for (const [p, q] of was) quad(p, q, start, v)
    ;[start, was] = [v, now]
  }
  for (const [p, q] of was) quad(p, q, start, v1)
}
function pierced(f: Face, u0: number, u1: number, v0: number, v1: number, holes: Hole[], put: (a: number, b: number, c: number, e: number) => void) {
  let from = u0
  for (const q of [...holes].sort((a, b) => a.u - b.u)) {
    const [a, b] = [q.u - q.w / 2, q.u + q.w / 2]
    if (a > from + 0.01) put(from, v0, a, v1)
    if (q.v > v0 + 0.01) put(a, v0, b, q.v)
    if (q.v + q.h < v1 - 0.01) put(a, q.v + q.h, b, v1)
    from = b
  }
  if (u1 > from + 0.01) put(from, v0, u1, v1)
}
// Leaded lights in an oak frame: `lights` tall panes between mullions, a transom across them, set back into the wall.
function lightAt(y: Yard, f: Face, q: Hole, r: Rand, fine: number, o: { lit: boolean; stone?: boolean; shutter?: P3; box?: boolean; sill?: boolean; bloom?: boolean; thin?: boolean }) {
  const { u, v, w, h } = q
  const deep = o.stone ? -0.24 : -0.12
  const [a, b] = [u - w / 2, u + w / 2]
  const pane = y.of(o.lit ? "laneLit" : "fairGlass")
  const seed: P3 = [r(0, 1), r(0, 1), r(0, 1)]
  const back = fine ? deep : 0.012
  pane.quad(on(f, a, v, back), on(f, b, v, back), on(f, b, v + h, back), on(f, a, v + h, back), [0, 0], [w, 0], [w, h], [0, h], seed)
  const oak = y.of("fairTimber")
  const tone = grey(r(0.75, 1.05))
  if (!fine) {
    timber(oak, on(f, a - 0.08, v - 0.04, 0.02), on(f, b + 0.08, v - 0.04, 0.02), 0.09, 0.08, f.out, tone, r, { ends: false })
    timber(oak, on(f, u, v, 0.02), on(f, u, v + h, 0.02), 0.05, 0.03, f.out, tone, r, { ends: false })
    return
  }
  if (o.stone) {
    // The reveal, cut through the thickness of the wall.
    const s = y.of("laneStone")
    for (const e of [-1, 1]) {
      const x = u + e * (w / 2)
      const p = [on(f, x, v, 0.03), on(f, x, v, deep), on(f, x, v + h, deep), on(f, x, v + h, 0.03)] as const
      const c = grey(0.95)
      if (e < 0) s.quad(...p, [0, 0], [0.27, 0], [0.27, h], [0, h], c, mul(c, 0.4), mul(c, 0.4), c)
      else s.quad(p[1], p[0], p[3], p[2], [0.27, 0], [0, 0], [0, h], [0.27, h], mul(c, 0.4), c, c, mul(c, 0.4))
      if (fine > 1) block(s, f, Math.min(x, x + e * 0.2), v - 0.02, Math.max(x, x + e * 0.2), v + h, 0.035, grey(r(1.1, 1.4)), r)
    }
    block(s, f, a - 0.24, v + h, b + 0.24, v + h + 0.24, 0.05, grey(r(1.1, 1.5)), r)
    s.quad(on(f, a, v + h, deep), on(f, b, v + h, deep), on(f, b, v + h, 0.04), on(f, a, v + h, 0.04), [0, 0], [w, 0], [w, 0.27], [0, 0.27], grey(0.2), grey(0.2), grey(0.5), grey(0.5))
    moulding(s, f, a - 0.18, b + 0.18, v - 0.14, 0.14, 0.12, grey(1.2))
  } else {
    for (const x of [a - 0.05, b + 0.05]) timber(oak, on(f, x, v - 0.08, -0.02), on(f, x, v + h + 0.08, -0.02), 0.13, 0.24, f.out, tone, r)
    timber(oak, on(f, a - 0.12, v + h + 0.05, 0.01), on(f, b + 0.12, v + h + 0.05, 0.01), 0.13, 0.26, f.out, tone, r)
    timber(oak, on(f, a - 0.16, v - 0.05, 0.06), on(f, b + 0.16, v - 0.05, 0.06), 0.1, 0.36, f.out, mul(tone, 1.2), r)
  }
  const n = Math.max(1, Math.round(w / 0.42))
  for (let i = 1; i < n; i++) timber(oak, on(f, lerp(a, b, i / n), v, deep + 0.04), on(f, lerp(a, b, i / n), v + h, deep + 0.04), 0.055, 0.08, f.out, mul(tone, 1.2), r, { ends: false })
  if (h > 0.95) timber(oak, on(f, a, v + h * 0.66, deep + 0.045), on(f, b, v + h * 0.66, deep + 0.045), 0.055, 0.08, f.out, mul(tone, 1.2), r, { ends: false })
  if (o.shutter) {
    const board = y.of("fairBoards")
    const leaf = Math.min(0.52, w / 2)
    for (const e of [-1, 1]) {
      const open = r() < 0.7 ? r(0.05, 0.3) : r(0.6, 1.3)
      const hinge = on(f, u + e * (w / 2 + 0.12), v - 0.02, 0.1)
      const dir = unit(add(mul(f.right, e * Math.cos(open)), f.out, Math.sin(open)))
      const flat = unit(add(mul(f.right, -e * Math.sin(open)), f.out, Math.cos(open)))
      const k = fine > 1 ? 3 : 1
      for (let i = 0; i < k; i++) { const c = add(hinge, dir, (leaf * (i + 0.5)) / k); timber(board, c, add(c, UP, h + 0.04), leaf / k - 0.008, 0.035, flat, mul(o.shutter, r(0.7, 1.1)), r, { back: true }) }
      if (fine > 1) for (const t of [0.16, 0.82]) timber(board, add(add(hinge, UP, h * t), flat, 0.03), add(add(add(hinge, UP, h * t), flat, 0.03), dir, leaf), 0.08, 0.03, flat, mul(o.shutter, 0.75), r)
    }
  }
  if (o.box && fine > 1) {
    // Herbs in a trough on the sill.
    const t = y.of("fairTimber")
    timber(t, on(f, a + 0.04, v + 0.06, 0.27), on(f, b - 0.04, v + 0.06, 0.27), 0.17, 0.04, f.out, grey(1.3), r, { back: true })
    for (const x of [a + 0.06, b - 0.06]) timber(t, on(f, x, v + 0.06, 0.1), on(f, x, v + 0.06, 0.28), 0.17, 0.03, f.right, grey(1.1), r, { back: true })
    trailing(y, { ...f, o: add(f.o, f.out, 0.12) }, a, b, v + 0.2, 0.42, 0.22, Math.round(w * 130), r, o.thin)
    if (o.bloom) for (let i = 0; i < w * 74; i++) leafAt(y.of("laneLeaf"), on(f, r(a, b), v + 0.2 + r(-0.1, 0.16), r(0.2, 0.42)), unit(add(add(f.out, UP, r(0.2, 1.4)), f.right, r(-0.8, 0.8))), r(0.05, 0.085), mul(BLOOMS[i % 11 ? (i >> 3) % 3 : 3], r(0.8, 1.4)), r, FAR_IVY)
  }
}
const RUST: P3 = [1.35, 1.2, 1.16]
// A planked door under a round head, on long iron straps, a ring to pull it by. `leaves` meet in the middle.
function doorAt(y: Yard, f: Face, a: Arch, r: Rand, fine: number, tone: P3, leaves = 1, deep = 0.3, forged = false) {
  const R = a.w / 2
  const board = y.of("fairBoards")
  const n = Math.max(3, Math.round(a.w / (fine > 1 ? 0.19 : 0.34)))
  for (let i = 0; i < n; i++) {
    const x = -R + ((i + 0.5) * a.w) / n
    const top = a.spring + Math.sqrt(Math.max(0, R * R - x * x))
    const hue = mul(tone, r(0.65, 1.1))
    if (fine < 2) { timber(board, on(f, a.u + x, a.foot + 0.02, -deep), on(f, a.u + x, top, -deep), a.w / n - 0.01, 0.07, f.out, hue, r); continue }
    // Each plank is sawn to the curve.
    const half = a.w / n / 2 - 0.005
    const reach = (e: number) => a.spring + Math.sqrt(Math.max(0, R * R - e * e))
    const low = Math.min(reach(x - half), reach(x + half))
    timber(board, on(f, a.u + x, a.foot + 0.02, -deep), on(f, a.u + x, low, -deep), a.w / n - 0.01, 0.07, f.out, hue, r)
    for (let k = 0; k < 5; k++) { const [e0, e1] = [x - half + (2 * half * k) / 5, x - half + (2 * half * (k + 1)) / 5]; board.quad(on(f, a.u + e0, low - 0.002, -deep + 0.0345), on(f, a.u + e1, low - 0.002, -deep + 0.0345), on(f, a.u + e1, Math.max(low, reach(e1)), -deep + 0.0345), on(f, a.u + e0, Math.max(low, reach(e0)), -deep + 0.0345), [e0, low], [e1, low], [e1, reach(e1)], [e0, reach(e0)], hue) }
  }
  y.of("fairVoid").quad(on(f, a.u - R, a.foot, -deep - 0.04), on(f, a.u + R, a.foot, -deep - 0.04), on(f, a.u + R, a.spring + R, -deep - 0.04), on(f, a.u - R, a.spring + R, -deep - 0.04), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
  if (!fine) return
  const iron = y.of(fine > 2 || forged ? "laneStrap" : "quayIron")
  for (let k = 0; k < leaves; k++) {
    const [hinge, dir] = leaves > 1 ? [a.u + (k ? R : -R), k ? -1 : 1] : [a.u - R, 1]
    const long = (a.w / leaves) * 0.8
    for (const v of [a.foot + 0.32, a.spring * 0.52 + a.foot * 0.48, a.spring - 0.06]) {
      timber(iron, on(f, hinge, v, -deep + 0.045), on(f, hinge + dir * long, v, -deep + 0.045), fine > 2 ? 0.092 : forged ? 0.1 : 0.075, 0.018, f.out, fine > 2 || forged ? RUST : grey(1.1), r)
      if (forged) for (let i = 0; i < 6; i++) turned(iron, on(f, hinge + dir * long * (0.07 + i * 0.172), v, -deep + 0.052), [[0.025, 0], [0.023, 0.009], [0.014, 0.018], [0.001, 0.023]], grey(3.2), { sides: 9, axis: f.out })
      else if (fine === 2) for (const t of [0.1, 0.35, 0.6, 0.85]) turned(iron, on(f, hinge + dir * long * t, v, -deep + 0.054), [[0.022, 0], [0.016, 0.012], [0.001, 0.016]], grey(1.4), { sides: 6, axis: f.out })
    }
    const hand = on(f, hinge + dir * (a.w / leaves - 0.16), a.foot + 1.05, -deep + 0.06)
    if (forged) {
      const boss = on(f, hinge + dir * (a.w / leaves - 0.2), a.foot + 1.05, -deep + 0.036)
      turned(iron, boss, [[0.066, 0], [0.064, 0.007], [0.048, 0.011], [0.026, 0.014], [0.022, 0.03], [0.001, 0.038]], mul(RUST, 1.1), { sides: 16, axis: f.out })
      tube(iron, Array.from({ length: 27 }, (_, i): P3 => { const q = (i / 26) * TAU; return add(add(add(boss, f.right, Math.sin(q) * 0.082), UP, Math.cos(q) * 0.088 - 0.085), f.out, 0.028 + 0.012 * (1 - Math.cos(q))) }), 0.0118, mul(RUST, 1.5), { sides: 8, caps: false })
    } else if (fine < 3) tube(iron, Array.from({ length: 13 }, (_, i): P3 => add(add(hand, f.right, Math.sin((i / 12) * TAU) * 0.075), UP, Math.cos((i / 12) * TAU) * 0.075 - 0.07)), 0.011, grey(1.6), { sides: 5, caps: false })
  }
  if (fine > 2) {
    // Dark behind the seams, so no light stands in them.
    y.of("fairVoid").quad(on(f, a.u - R, a.foot, -deep + 0.012), on(f, a.u + R, a.foot, -deep + 0.012), on(f, a.u + R, a.spring + R * 0.2, -deep + 0.012), on(f, a.u - R, a.spring + R * 0.2, -deep + 0.012), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    // Seen from a stride away: a staple and a stout ring, and nails in the rusted straps, three with great round heads.
    const dir = leaves > 1 ? -1 : 1
    const hand = on(f, a.u - dir * R + dir * (a.w / leaves - 0.16), a.foot + 1.05, -deep + 0.036)
    turned(iron, hand, [[0.046, 0], [0.044, 0.007], [0.03, 0.01], [0.02, 0.014], [0.018, 0.03], [0.001, 0.036]], grey(1.8), { sides: 14, axis: f.out })
    tube(iron, Array.from({ length: 29 }, (_, i): P3 => { const q = (i / 28) * TAU; return add(add(add(hand, f.right, Math.sin(q) * 0.074), UP, Math.cos(q) * 0.08 - 0.08), f.out, 0.024 + 0.012 * (1 - Math.cos(q))) }), 0.0105, grey(3.6), { sides: 9, caps: false })
    for (const v of [a.foot + 0.32, a.spring * 0.52 + a.foot * 0.48, a.spring - 0.06]) for (const [t, k] of [[0.16, 1.1], [0.33, 0.45], [0.52, 1.15], [0.7, 0.45], [0.86, 1.1], [0.96, 0.45]]) turned(iron, on(f, a.u - dir * R + dir * (a.w / leaves) * 0.8 * t, v + r(-0.006, 0.006), -deep + 0.052), [[0.019, 0], [0.0175, 0.007], [0.011, 0.014], [0.001, 0.018]].map(([x, h]): P2 => [x * k, h * k]), grey(r(4, 5.5)), { sides: 12, axis: f.out })
  }
  if (leaves > 1) timber(board, on(f, a.u, a.foot + 0.02, -deep + 0.05), on(f, a.u, a.spring + R - 0.02, -deep + 0.05), 0.1, 0.05, f.out, mul(tone, 0.7), r)
}

// ── Slates ───────────────────────────────────────────────────────────────────
// Course over course, each slate its own thickness and none quite straight.
function slates(s: Soup, ridge: P3, along: P3, down: P3, width: number, length: number, r: Rand, fine: number, tone: number) {
  const face = unit(cross(down, along))
  const rows = Math.max(3, Math.round(length / (fine > 1 ? 0.25 : fine ? 0.29 : 0.42)))
  const gap = length / rows
  const [s1, s2] = [r(0, 30), r(0, 30)]
  const at = (u: number, v: number, q: number) => add(add(add(ridge, along, u), down, v), face, q)
  const dip = (u: number, v: number) => -0.07 * Math.sin((v / length) * Math.PI) * lumps(u * 0.35 + s1, 1.3)
  s.quad(at(width / 2, length, -0.1), at(-width / 2, length, -0.1), at(-width / 2, 0, -0.1), at(width / 2, 0, -0.1), [0, 0], [1, 0], [1, 1], [0, 1], grey(0.12))
  // The boards under them, from above as well as below, so no sky shows between two slates.
  s.quad(at(-width / 2, length - 0.03, -0.09), at(width / 2, length - 0.03, -0.09), at(width / 2, 0, -0.09), at(-width / 2, 0, -0.09), [0, 0], [1, 0], [1, 1], [0, 1], grey(0.16 * tone))
  for (let j = 0; j < rows; j++) {
    const v1 = gap * (j + 1)
    const v0 = Math.max(0, v1 - gap - 0.06)
    let u = -width / 2 - (j % 2 ? 0.12 : 0)
    while (u < width / 2 - 0.02) {
      const w = fine > 1 ? r(0.2, 0.42) : fine ? r(0.32, 0.7) : r(0.6, 1.3)
      const [a, b] = [Math.max(-width / 2, u) + 0.004, Math.min(width / 2, u + w) - 0.004]
      u += w
      if (b - a < 0.03) continue
      const mid = (a + b) / 2
      const slip = fine > 1 ? (r() < 0.04 ? r(0.04, 0.1) : r(-0.015, 0.02)) : r(-0.02, 0.02)
      const lift = 0.03 + r(0, 0.018)
      const moss = step(0.52, 0.78, lumps(mid * 0.5 + s1, v1 * 0.6 + s2) + 0.12 * (v1 / length))
      const k = tone * (fine ? r(0.6, 1.15) : r(0.4, 1.35)) * (0.75 + 0.5 * lumps(mid * 0.7 + s2, v1 * 0.4))
      const c = lerp3([k, k * r(0.97, 1.03), k * r(0.98, 1.08)], [k * 0.6, k * 0.72, k * 0.36], moss * 0.75)
      const [d, tilt] = [dip(mid, v1), r(-0.008, 0.008)]
      const [o, p] = [r(0, 4), r(0, 4)]
      const q = [at(a, v1 + slip, lift + d - tilt), at(b, v1 + slip, lift + d + tilt), at(b, v0, 0.004 + d), at(a, v0, 0.004 + d)] as const
      // Rain polishes the foot of each, and the one above it shades its head.
      const [foot, head] = [mul(c, 1.16), mul(c, fine > 1 ? 0.8 : 0.52)]
      s.quad(q[0], q[1], q[2], q[3], [o, p], [o + b - a, p], [o + b - a, p + gap], [o, p + gap], foot, foot, head, head)
      s.quad(add(q[0], face, -lift), add(q[1], face, -lift), q[1], q[0], [o, p], [o + b - a, p], [o + b - a, p + 0.03], [o, p + 0.03], mul(c, 0.5), mul(c, 0.5), mul(c, 1.2), mul(c, 1.2))
    }
  }
}
// Slates hung close to the eye: thick, split by hand, each with a foot of its own shape that rain has polished.
function hungSlates(s: Soup, f: Face, wide: number, top: number, tall: number, lean: number, r: Rand, tone: number) {
  const down = unit(add(mul(UP, -1), f.out, lean))
  const face = unit(cross(down, f.right))
  const at = (u: number, v: number, q: number) => add(add(on(f, u, top, 0.08), down, v), face, q)
  s.quad(at(-wide / 2, tall, -0.02), at(wide / 2, tall, -0.02), at(wide / 2, 0, -0.02), at(-wide / 2, 0, -0.02), [0, 0], [wide, 0], [wide, tall], [0, tall], grey(tone * 0.12))
  const rows = Math.round(tall / 0.21)
  const seed = r(0, 30)
  for (let j = 0; j < rows; j++) {
    const foot = ((j + 1) * tall) / rows
    let u = -wide / 2 - r(0, 0.2)
    while (u < wide / 2 - 0.05) {
      const w = r(0.24, 0.44)
      const [a, b] = [Math.max(-wide / 2, u) + 0.007, Math.min(wide / 2, u + w) - 0.007]
      u += w
      if (b - a < 0.06) continue
      const [slip, lift, tilt] = [j === rows - 1 ? r(-0.01, 0.01) : r(-0.014, 0.02) + (r() < 0.03 ? r(0.03, 0.07) : 0), r(0.045, 0.066), r(-0.006, 0.006)]
      const moss = step(0.62, 0.84, lumps((a + b) * 0.4 + seed, foot * 0.9)) * 0.4
      const k = tone * r(0.78, 1.06) * (0.62 + 0.45 * lumps(a * 0.8 + seed, foot * 0.7, 4))
      // Where the wet lies thickest the sky shows in them.
      const wet = 1 + 1.1 * step(0.56, 0.74, lumps(a * 0.9 + seed * 2, foot * 1.3, 9)) * lerp(1, 0.35, foot / tall)
      const c = mul(lerp3([k * r(0.94, 1.04), k, k * r(1, 1.12)], [k * 0.5, k * 0.62, k * 0.36], moss), wet)
      const [o, g] = [r(0, 4), r(0, 4)]
      // Its foot is five points of a broken line, and its corners are knocked off.
      const n = 5
      const edge = Array.from({ length: n + 1 }, (_, i): P3 => { const t = i / n; const corner = i === 0 || i === n ? r(-0.026, 0) : 0; return at(lerp(a, b, t), foot + slip + corner + r(-0.007, 0.007), lift + tilt * (t - 0.5) * 2 + r(-0.004, 0.004)) })
      const head = Array.from({ length: n + 1 }, (_, i): P3 => at(lerp(a, b, i / n), Math.max(0, foot - tall / rows - 0.05), 0.006))
      for (let i = 0; i < n; i++) {
        const t = (q: number, v: number): P2 => [o + (b - a) * q, g + v]
        const [q0, q1] = [i / n, (i + 1) / n]
        s.quad(edge[i], edge[i + 1], head[i + 1], head[i], t(q0, 0), t(q1, 0), t(q1, 0.3), t(q0, 0.3), mul(c, 1.3), mul(c, 1.3), mul(c, 0.55), mul(c, 0.55))
        s.quad(add(edge[i], face, -lift - 0.01), add(edge[i + 1], face, -lift - 0.01), edge[i + 1], edge[i], t(q0, 0), t(q1, 0), t(q1, 0.03), t(q0, 0.03), mul(c, 0.3), mul(c, 0.3), mul(c, 2.4), mul(c, 2.4))
      }
    }
  }
}
// Clay tiles in rows, half round, each lapped over the one below it, with the hollows between them in shade.
function pantiles(s: Soup, ridge: P3, along: P3, down: P3, width: number, length: number, r: Rand, fine: number, tone: number, thin = false) {
  const face = unit(cross(down, along))
  const [s1, s2] = [r(0, 30), r(0, 30)]
  const at = (u: number, v: number, q: number) => add(add(add(ridge, along, u), down, v), face, q)
  s.quad(at(width / 2, length, -0.1), at(-width / 2, length, -0.1), at(-width / 2, 0, -0.1), at(width / 2, 0, -0.1), [0, 0], [1, 0], [1, 1], [0, 1], grey(0.12))
  s.quad(at(-width / 2, length - 0.03, -0.05), at(width / 2, length - 0.03, -0.05), at(width / 2, 0, -0.05), at(-width / 2, 0, -0.05), [0, 0], [width, 0], [width, length], [0, length], grey(0.24 * tone))
  const [n, m, cuts] = [Math.max(2, Math.round(width / (fine < 2 ? 0.36 : thin ? 0.3 : 0.26))), Math.max(2, Math.round(length / (fine < 2 ? 0.56 : thin ? 0.42 : 0.38))), fine > 1 && !thin ? 4 : 3]
  const [dw, dl] = [width / n, length / m]
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
    const [u, v] = [-width / 2 + (i + 0.5) * dw + r(-0.013, 0.013), Math.min(length + 0.03, (k + 1) * dl + r(-0.025, 0.025))]
    const sag = -0.07 * Math.sin((v / length) * Math.PI) * lumps(u * 0.35 + s1, 1.3)
    const moss = step(0.56, 0.8, lumps(u * 0.5 + s1, v * 0.6 + s2) + 0.12 * (v / length))
    const q = tone * r(0.62, 1.2) * (0.78 + 0.44 * lumps(u * 0.7 + s2, v * 0.4)) * (r() < 0.1 ? 1.35 : 1)
    const c = lerp3([q, q * r(0.9, 1.05), q * r(0.82, 1.04)], [q * 0.6, q * 0.74, q * 0.42], moss * 0.7)
    const arc = (d: number, R: number, lift: number) => Array.from({ length: cuts + 1 }, (_, j) => { const a = (j / cuts - 0.5) * Math.PI; return at(u + Math.sin(a) * R, d, sag + lift + Math.cos(a) * R * 0.8 - 0.03) })
    const [low, high] = [arc(v, dw * 0.46, 0.022), arc(Math.max(0, v - dl - 0.05), dw * 0.38, 0)]
    const [o, g] = [r(0, 4), r(0, 4)]
    const heart = at(u, v, sag - 0.04)
    for (let j = 0; j < cuts; j++) {
      const [a, b] = [0.6 + 0.4 * Math.sin((j / cuts) * Math.PI), 0.6 + 0.4 * Math.sin(((j + 1) / cuts) * Math.PI)]
      s.quad(low[j], low[j + 1], high[j + 1], high[j], [o + j * 0.08, g], [o + j * 0.08 + 0.08, g], [o + j * 0.08 + 0.08, g + dl], [o + j * 0.08, g + dl], mul(c, a), mul(c, b), mul(c, b * 0.7), mul(c, a * 0.7))
      s.tri(heart, low[j + 1], low[j], [o, g], [o + 0.08, g], [o, g + 0.08], mul(c, 0.16))
    }
  }
}
// A wooden gutter under the eaves of a tiled roof, so its shadow falls in one clean line.
function gutter(y: Yard, ridge: P3, along: P3, down: P3, width: number, length: number, r: Rand) {
  const o = add(add(ridge, down, length - 0.05), UP, -0.12)
  timber(y.of("fairTimber"), add(o, along, -width / 2 - 0.05), add(o, along, width / 2 + 0.05), 0.29, 0.12, UP, grey(0.9), r, { back: true })
}
// Half-round tiles of lead or clay along a ridge.
function crest(s: Soup, a: P3, b: P3, r: Rand, tone: number) {
  const n = Math.max(1, Math.round(Math.hypot(...sub(b, a)) / 0.5))
  const along = unit(sub(b, a))
  for (let i = 0; i < n; i++) tube(s, [lerp3(a, b, i / n), lerp3(a, b, (i + 1.05) / n)], [0.13 + (i % 2) * 0.012, 0.1], grey(tone * r(0.7, 1.15)), { sides: 7, across: unit(cross(UP, along)), caps: i === 0 || i === n - 1 })
}

// ── Houses ───────────────────────────────────────────────────────────────────
const DOORS = ["#5b4030", "#4a3a30", "#6a4a34", "#3f4a46", "#5a3a34"]
const POTS = ["#8a5a3c", "#a3763f", "#6e4c3a", "#9a8a70", "#4f5a5a"]
export const laneHouse = defineBuilder(
  z
    .object({
      as: held,
      w: size(20).default(5.5),
      d: size(20).default(8),
      storeys: z.number().int().min(1).max(6).default(3),
      ground: size(6).default(3),
      storey: size(5).default(2.7),
      jetty: num(0, 1.2).default(0.35),
      lean: num(-0.6, 0.6).default(0),
      gable: z.boolean().default(true),
      front: z.enum(["door", "shop", "arch", "passage", "plain"]).default("door"),
      // How wide a passage is cut, where it bridges the whole street.
      span: size(20).optional(),
      lit: num(0, 1).default(0.35),
      balcony: z.boolean().default(false),
      sides: z.boolean().default(false),
      // 2 for the fronts a player walks past, 1 for the far end of the street, 0 for what is seen over the roofs.
      fine: z.number().int().min(0).max(2).default(1),
      // The storeys above in stone too, not oak and plaster.
      stone: z.boolean().default(false),
      ivy: num(0, 1).default(0),
      // Whose goods lie on a shop's let-down shelf.
      wares: z.enum(["street", "night"]).default("street"),
      // Red and pink flowers in the window boxes.
      bloom: z.boolean().default(false),
      // Roofed in clay tiles, not slate.
      clay: z.boolean().default(false),
      shutters: hexed.optional(),
      tone: num(0.2, 2).default(1),
      // Close enough to touch: its stones are worn round.
      soft: z.boolean().default(false),
      // Never nearer than across a square: plainer leaves in its boxes and bigger tiles on its roof.
      thin: z.boolean().default(false),
      // Its gate or door is hung on rusted, nailed straps.
      forged: z.boolean().default(false),
    })
    .strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    const y = new Yard(ctx)
    const web = new Yard(seen(ctx))
    const r = ctx.rand
    const { w, d, ground: G, storey: SH, fine, tone } = p
    const s = y.of("laneStone")
    const flat = y.of("laneAshlar")
    const oak = y.of("fairTimber")
    const front: Face = { o: [0, 0, d / 2], right: X, out: Z }
    const rear: Face = { o: [0, 0, -d / 2], right: [-1, 0, 0], out: [0, 0, -1] }
    const plain = (f: Face, k = 1) => (a: number, b: number, c: number, e: number) => { const t = (v: number) => grey(tone * k * lerp(0.6, 1, step(0, 1.2, v))); flat.quad(on(f, a, b), on(f, c, b), on(f, c, e), on(f, a, e), [a, b], [c, b], [c, e], [a, e], t(b), t(b), t(e), t(e)) }
    // A stretch of stone wall with its openings, coursed block by block where it is looked at.
    const stoned = (f: Face, u0: number, u1: number, v0: number, v1: number, holes: Hole[], close = fine > 1) => {
      if (close) laid(s, f, u0, u1, v0, v1, r, gaps(holes), { high: [0.2, 0.37], long: [0.3, 0.8], shade: tone, soft: p.soft, stops: holes.flatMap((q) => (q.arch ? [q.arch.spring] : [q.v, q.v + q.h])).sort((a, b) => a - b) })
      else pierced(f, u0, u1, v0, v1, fine ? holes : [], plain(f))
    }
    const shut = p.shutters ? dye(p.shutters, 1.1) : undefined
    const hue = dye(r.pick(DOORS), 1.25)
    const side = (e: number, x: number, z1: number): Face => (e > 0 ? { o: [x + w / 2, 0, (z1 - d / 2) / 2], right: [0, 0, -1], out: X } : { o: [x - w / 2, 0, (z1 - d / 2) / 2], right: Z, out: [-1, 0, 0] })

    // The ground floor, in rubble brought to courses.
    let first = 0
    if (p.front === "passage") {
      const pier = p.span ? (w - p.span) / 2 : Math.max(0.7, (w - 4.2) / 2)
      const span = w - 2 * pier
      const [spring, rise] = p.span ? [Math.min(2.5, G - 0.9), Math.min(span / 2, G + SH - Math.min(2.5, G - 0.9) - 0.7)] : [Math.min(2, G - 0.9), Math.min(span / 2, 2.05)]
      const top = G + SH
      first = 1
      const N = 18
      const arc = (k: number, m = 1): P2 => [-Math.cos((k / N) * Math.PI) * (span / 2) * m, spring + Math.sin((k / N) * Math.PI) * rise * m]
      for (const f of [front, rear]) {
        const L = w / 2
        const gap = (v: number): P2 | null => (v < spring ? [-span / 2, span / 2] : v < spring + rise - 0.05 ? [-(span / 2) * Math.sqrt(1 - ((v - spring) / rise) ** 2), (span / 2) * Math.sqrt(1 - ((v - spring) / rise) ** 2)] : null)
        if (fine > 1) laid(s, f, -L, L, 0, top, r, [gap], { high: [0.24, 0.4], long: [0.35, 0.9], shade: tone, stops: [spring] })
        else {
          const put = plain(f)
          put(-L, 0, -span / 2, top)
          put(span / 2, 0, L, top)
          for (let k = 0; k < N; k++) { const [a, b] = [arc(k), arc(k + 1)]; flat.quad(on(f, a[0], a[1]), on(f, b[0], b[1]), on(f, b[0], top), on(f, a[0], top), a, b, [b[0], top], [a[0], top], grey(tone)) }
        }
        // The ring, in two orders, the outer one proud.
        for (const [m0, m1, q, count] of [[1, 1.13, 0.05, 15], [1.13, 1.24, 0.12, 21]] as const) for (let k = 0; k < count; k++) {
          const [k0, k1] = [((k + 0.03) / count) * N, ((k + 0.97) / count) * N]
          const c = grey(tone * r(0.95, 1.4))
          const [a, b, e, g] = [arc(k0, m0), arc(k1, m0), arc(k1, m1), arc(k0, m1)]
          const [o1, o2] = [r(0, 3), r(0, 3)]
          s.quad(on(f, a[0], a[1], q), on(f, b[0], b[1], q), on(f, e[0], e[1], q), on(f, g[0], g[1], q), [o1, o2], [o1 + 0.4, o2], [o1 + 0.4, o2 + 0.25], [o1, o2 + 0.25], c)
          s.quad(on(f, g[0], g[1], q), on(f, e[0], e[1], q), on(f, e[0], e[1], -0.03), on(f, g[0], g[1], -0.03), [o1, o2], [o1 + 0.4, o2], [o1 + 0.4, o2 + 0.1], [o1, o2 + 0.1], mul(c, 1.1))
          s.quad(on(f, a[0], a[1], -0.05), on(f, b[0], b[1], -0.05), on(f, b[0], b[1], q), on(f, a[0], a[1], q), [o1, o2], [o1 + 0.4, o2], [o1 + 0.4, o2 + 0.1], [o1, o2 + 0.1], mul(c, 0.5))
        }
        for (const e of [-1, 1]) moulding(s, f, Math.min(e * span / 2 - e * 0.06, e * L), Math.max(e * span / 2 - e * 0.06, e * L), spring - 0.12, 0.2, 0.12, grey(tone * 1.2))
        moulding(s, f, -L, L, top - 0.16, 0.2, 0.14, grey(tone * 1.2))
      }
      // The vault over the way through, ribbed.
      const ribs = Math.max(2, Math.round(d / 1.9))
      const rows = Math.round(d / 0.5)
      for (let j = 0; j < rows; j++) for (let k = 0; k < N; k++) {
        const [z0, z1] = [d / 2 - (j / rows) * d, d / 2 - ((j + 1) / rows) * d]
        const [a, b] = [arc(k), arc(k + 1)]
        const c = grey(tone * (0.45 + 0.5 * Math.abs(j / rows - 0.5)) * r(0.85, 1.1))
        flat.quad([a[0], a[1], z0], [a[0], a[1], z1], [b[0], b[1], z1], [b[0], b[1], z0], [z0, k * 0.36], [z1, k * 0.36], [z1, k * 0.36 + 0.36], [z0, k * 0.36 + 0.36], c)
      }
      for (let i = 0; i <= ribs && fine; i++) tube(s, Array.from({ length: N + 1 }, (_, k): P3 => { const a = arc(k, 0.985); return [a[0], a[1], lerp(d / 2 - 0.2, -d / 2 + 0.2, i / ribs)] }), [0.13, 0.1], grey(tone * 0.8), { sides: 6, across: Z })
      for (const e of [-1, 1]) {
        const inner: Face = { o: [e * (span / 2), 0, 0], right: [0, 0, e], out: [-e, 0, 0] }
        stoned(inner, -d / 2, d / 2, 0, spring, [])
        stoned(side(e, 0, d / 2), -d / 2, d / 2, 0, top, [], false)
      }
    } else {
      const dx = r(-w * 0.18, w * 0.18)
      const holes: Hole[] = []
      const arched = (u: number, wide: number, spring: number): Hole => ({ u, v: 0, w: wide, h: spring + wide / 2, arch: { u, w: wide, foot: 0, spring } })
      const barred = (u: number): Hole => ({ u, v: 1.25, w: 0.72, h: 0.86 })
      if (p.front === "door") { holes.push(arched(dx, 1.12, Math.min(1.72, G - 0.95))); for (const u of [dx + 1.75, dx - 1.75]) if (Math.abs(u) < w / 2 - 0.65) holes.push(barred(u)) }
      else if (p.front === "arch") { const wide = Math.min(w - 1.5, 2.35); const u = lerp(-1, 1, r()) * Math.max(0, (w - wide) / 2 - 0.75); holes.push(arched(u, wide, G - 0.42 - wide / 2)); for (const e of [-1, 1]) { const q = u + e * (wide / 2 + 1.15); if (Math.abs(q) < w / 2 - 0.6) holes.push(barred(q)) } }
      else if (p.front === "plain") for (let i = 0; i < Math.max(1, Math.floor(w / 3)); i++) holes.push(barred(-w / 2 + (w * (i + 0.5)) / Math.max(1, Math.floor(w / 3))))
      else { const wide = Math.min(w - 0.8, 4.6); holes.push({ u: 0, v: 0, w: wide, h: G - 0.42 }) }
      stoned(front, -w / 2, w / 2, 0, G - 0.06, holes)
      for (const e of [-1, 1]) stoned(side(e, 0, d / 2), -d / 2, d / 2, 0, G, [], fine > 1 && p.sides)
      plain(rear)(-w / 2, 0, w / 2, G)
      // Big stones at the corners, worn as round as the wall where the eye comes close to them.
      const big = (f: Face, a: number, b: number, c: number, g: number) => { const t = tone * r(0.9, 1.3); if (p.soft) softStone(s, (u, v, q) => on(f, u, v, q), a, b, c, g, 0.03, mul(r.pick(SPLIT), t * 0.8), r); else block(s, f, a, b, c, g, 0.045, grey(t), r) }
      if (fine) for (const e of [-1, 1]) for (let v = 0, i = 0; v < G - 0.2; v += 0.36, i++) { const L = i % 2 ? 0.52 : 0.32; const x = e * (w / 2); big(front, Math.min(x, x - e * L), v, Math.max(x, x - e * L), Math.min(G - 0.05, v + 0.36)); big(side(e, 0, d / 2), e > 0 ? -d / 2 : d / 2 - (0.84 - L), v, e > 0 ? -d / 2 + (0.84 - L) : d / 2, Math.min(G - 0.05, v + 0.36)) }
      for (const q of holes) {
        if (q.arch) {
          if (fine) archway(s, front, q.arch, r, { deep: 0.34, ring: q.w > 1.5 ? 0.34 : 0.26, stones: q.w > 1.5 ? 13 : 9, proud: 0.06, tone: tone * 1.1 })
          doorAt(y, front, q.arch, r, fine, p.forged ? dye("#6b523a", 0.68) : hue, q.w > 1.5 ? 2 : 1, 0.3, p.forged && fine > 1)
          block(s, front, q.u - q.w / 2 - 0.2, -0.05, q.u + q.w / 2 + 0.2, 0.1, 0.34, grey(tone * 1.05), r, 0.03)
          s.quad(on(front, q.u - q.w / 2 - 0.2, 0.1, 0.32), on(front, q.u + q.w / 2 + 0.2, 0.1, 0.32), on(front, q.u + q.w / 2 + 0.2, 0.1, -0.35), on(front, q.u - q.w / 2 - 0.2, 0.1, -0.35), [0, 0], [q.w, 0], [q.w, 0.7], [0, 0.7], grey(tone * 1.2))
        } else if (p.front === "shop") shopfront(y, web, front, q, r, fine, p.lit > 0, hue, p.wares === "night" ? new Yard(ctx) : undefined)
        else {
          lightAt(y, front, q, r, fine, { lit: r() < p.lit, stone: true })
          if (fine) for (let i = 0; i < 4; i++) turned(y.of("quayIron"), on(front, q.u - q.w / 2 + (q.w * (i + 0.5)) / 4, q.v, -0.06), [[0.012, 0], [0.012, q.h]], grey(1), { sides: 5 })
        }
      }
      if (p.front === "shop" && fine) pentice(y, front, G - 0.3, Math.min(w - 0.3, 5), 0.95, r, fine, tone, p.ivy > 0)
    }

    // The storeys, each further over the street and leaning a little further.
    let was = d / 2
    for (let k = 0; k < p.storeys; k++) {
      const v0 = G + k * SH
      const v1 = v0 + SH
      const lx = p.lean * (k + 1) * 0.3
      const nf = d / 2 + p.jetty * (k + 1)
      if (k < first) { was = d / 2; continue }
      const f: Face = { o: [lx, 0, nf], right: X, out: Z }
      const n = Math.max(1, Math.floor((w - 0.5) / 2.1))
      const wide = Math.min(1.55, w / n - 0.85)
      const [sill, high] = [v0 + 0.98, Math.min(1.3, SH - 1.4)]
      const holes: Hole[] = Array.from({ length: n }, (_, i) => ({ u: -w / 2 + (w * (i + 0.5)) / n, v: sill, w: n === 1 ? Math.min(2.1, w - 1.2) : wide, h: high })).filter(() => n < 3 || r() < 0.86)
      const reach = nf + d / 2
      // A floor to each storey, so no sky shows between a leaning house's walls.
      y.of("fairBoards").quad([lx - w / 2, v0 - 0.012, -d / 2], [lx + w / 2, v0 - 0.012, -d / 2], [lx + w / 2, v0 - 0.012, was], [lx - w / 2, v0 - 0.012, was], [0, 0], [w, 0], [w, d], [0, d], dye("#3a2c22", 0.5))
      // Under the jetty: joists, a carved beam along their ends, and a bracket at each corner.
      if (nf - was > 0.05) {
        y.of("fairBoards").quad([lx - w / 2, v0 - 0.01, was - 0.05], [lx + w / 2, v0 - 0.01, was - 0.05], [lx + w / 2, v0 - 0.01, nf], [lx - w / 2, v0 - 0.01, nf], [0, 0], [w, 0], [w, 0.5], [0, 0.5], dye("#3a2c22", 0.8))
        if (fine) {
          const m = Math.max(3, Math.round(w / (fine > 1 ? 0.42 : 0.7)))
          for (let i = 0; i <= m; i++) { const x = lx - w / 2 + 0.09 + (i * (w - 0.18)) / m; timber(oak, [x, v0 - 0.09, was - 0.1], [x, v0 - 0.09, nf + 0.05], 0.13, 0.15, UP, grey(r(0.7, 1.1)), r, { back: true }) }
          for (const e of [-1, 1]) { const x = lx + e * (w / 2 - 0.12); tube(oak, curve([[x, v0 - 1, was + 0.02], [x, v0 - 0.72, was + 0.06], [x, v0 - 0.36, lerp(was, nf, 0.55)], [x, v0 - 0.12, nf - 0.02]], 7), [0.08, 0.1], grey(1), { sides: 6 }) }
        }
      }
      if (fine) timber(oak, [lx - w / 2 - 0.04, v0 + 0.1, nf], [lx + w / 2 + 0.04, v0 + 0.1, nf], 0.26, 0.24, Z, grey(r(0.85, 1.1)), r, { hewn: fine > 1, back: true })
      if (p.stone) {
        stoned(f, -w / 2, w / 2, v0, v1, holes)
        moulding(s, f, -w / 2, w / 2, v1 - 0.16, 0.18, 0.13, grey(tone * 1.15))
      } else {
        // Plaster, a panel to each bay, and oak over it.
        const wall = y.of("fairPlaster")
        const bay = w / Math.max(1, holes.length)
        const cells: [number, number, Hole | undefined][] = holes.length ? [...holes].sort((a, b) => a.u - b.u).map((q, i, all) => [i ? (all[i - 1].u + q.u) / 2 : -w / 2, i < all.length - 1 ? (all[i + 1].u + q.u) / 2 : w / 2, q]) : [[-w / 2, w / 2, undefined]]
        for (const [a, b, q] of cells) plasterPanel(wall, f, a, v0, b, v1, r(0, 1), q && fine ? [q.u - q.w / 2, q.v, q.u + q.w / 2, q.v + q.h] : undefined)
        if (fine) {
          const beam = (a: P3, b: P3, wide1: number) => timber(oak, a, b, wide1, 0.12, Z, grey(r(0.7, 1.15)), r, { hewn: fine > 1, ends: false, wander: 0.014 })
          timber(oak, on(f, -w / 2 - 0.02, v1 - 0.1, 0.03), on(f, w / 2 + 0.02, v1 - 0.1, 0.03), 0.18, 0.16, Z, grey(0.9), r)
          for (const e of [-1, 1]) timber(oak, on(f, e * (w / 2 - 0.09), v0, 0.03), on(f, e * (w / 2 - 0.09), v1, 0.03), 0.2, 0.18, Z, grey(0.95), r, { hewn: fine > 1 })
          // Studs close together, stopped by the lights.
          const studs = Math.max(3, Math.round(w / (fine > 1 ? 0.46 : 0.8)))
          for (let i = 1; i < studs; i++) {
            const u = -w / 2 + (i * w) / studs + r(-0.03, 0.03)
            const q = holes.find((h) => Math.abs(u - h.u) < h.w / 2 + 0.12)
            if (q) { beam(on(f, u, v0 + 0.2, 0.02), on(f, u, q.v - 0.1, 0.02), 0.12); if (q.v + q.h + 0.12 < v1 - 0.2) beam(on(f, u, q.v + q.h + 0.1, 0.02), on(f, u, v1 - 0.18, 0.02), 0.12) }
            else beam(on(f, u, v0 + 0.2, 0.02), on(f, u, v1 - 0.18, 0.02), 0.13)
          }
          // A rail at the sills, and braces curving down from the posts.
          beam(on(f, -w / 2 + 0.1, sill - 0.07, 0.035), on(f, w / 2 - 0.1, sill - 0.07, 0.035), 0.13)
          for (const e of [-1, 1]) if (bay > 1.4) { const u = e * (w / 2 - 0.18); const L = Math.min(0.75, bay / 2 - wide / 2); if (L > 0.3) { beam(on(f, u, sill + high * 0.9, 0.04), on(f, u - e * L * 0.6, sill + 0.3, 0.04), 0.14); beam(on(f, u - e * L * 0.55, sill + 0.35, 0.04), on(f, u - e * L, sill - 0.02, 0.04), 0.14) } }
        }
      }
      for (const [i, q] of holes.entries()) lightAt(y, f, q, r, fine, { lit: r() < p.lit, stone: p.stone, shutter: shut && r() < 0.7 ? shut : undefined, box: fine > 1 && r() < p.ivy * (i % 2 ? 0.6 : 0.9), bloom: p.bloom, thin: p.thin })
      // The sides and the back, plain unless they stand open to an alley.
      for (const e of [-1, 1]) {
        const g = side(e, lx, nf)
        if (p.stone) {
          stoned(g, -reach / 2, reach / 2, v0, v1, [], fine > 1 && p.sides)
          // Behind the seam, for a leaning storey steps in from the one under it.
          if (fine > 1 && p.sides) flat.quad(on(g, -reach / 2, v0 - 0.2, -0.07), on(g, reach / 2, v0 - 0.2, -0.07), on(g, reach / 2, v0 + 0.2, -0.07), on(g, -reach / 2, v0 + 0.2, -0.07), [0, 0], [reach, 0], [reach, 0.4], [0, 0.4], grey(tone * 0.12))
          continue
        }
        const light = p.sides && fine ? [-0.25, 0.22].map((t): Hole => ({ u: t * reach, v: sill, w: 0.8, h: high * 0.85 })).filter(() => r() < 0.75) : []
        const cells = light.length ? light.map((q, i): [number, number, Hole] => [i ? 0 : -reach / 2, i === light.length - 1 ? reach / 2 : 0, q]) : [[-reach / 2, reach / 2, undefined] as [number, number, undefined]]
        for (const [a, b, q] of cells) plasterPanel(y.of("fairPlaster"), g, a, v0, b, v1, r(0, 1), q && [q.u - q.w / 2, q.v, q.u + q.w / 2, q.v + q.h])
        if (fine) {
          for (const v of [v0 + 0.1, v1 - 0.09]) timber(oak, on(g, -reach / 2, v, 0.03), on(g, reach / 2, v, 0.03), 0.18, 0.14, g.out, grey(r(0.8, 1)), r, { ends: false })
          const m = Math.max(2, Math.round(reach / (p.sides ? 0.62 : 1.9)))
          for (let i = 0; i <= m; i++) { const u = lerp(-reach / 2 + 0.08, reach / 2 - 0.08, i / m); if (light.some((q) => Math.abs(q.u - u) < q.w / 2 + 0.1)) continue; timber(oak, on(g, u, v0 + 0.18, 0.02), on(g, u, v1 - 0.16, 0.02), i === 0 || i === m ? 0.19 : 0.13, 0.12, g.out, grey(r(0.75, 1.1)), r, { ends: false }) }
        }
        for (const q of light) lightAt(y, g, q, r, Math.min(1, fine), { lit: r() < p.lit })
      }
      if (p.stone) plain({ ...rear, o: [lx, 0, -d / 2] })(-w / 2, v0, w / 2, v1)
      else plasterPanel(y.of("fairPlaster"), { ...rear, o: [lx, 0, -d / 2] }, -w / 2, v0, w / 2, v1, r(0, 1) + 1)
      if (p.balcony && k === first && fine) gallery(y, web, f, v0, Math.min(w * 0.7, 4), r, fine, p.ivy)
      was = nf
    }

    // The roof, steep and slated: its gable to the street, or its eaves.
    const lx = p.lean * p.storeys * 0.3
    const top = G + p.storeys * SH
    const [face, back] = [d / 2 + p.jetty * p.storeys, -d / 2]
    const [reach, cz] = [face - back, (face + back) / 2]
    const over = 0.38
    const roof = y.of("laneSlate")
    const verge = (a: P3, b: P3, out: P3) => { timber(oak, a, b, 0.26, 0.07, out, grey(0.95), r, { back: true, hewn: fine > 1 }); if (fine > 1) timber(oak, add(a, out, 0.05), add(b, out, 0.05), 0.09, 0.05, out, grey(1.2), r) }
    const gableWall = (f: Face, half: number, rise: number, close: boolean) => {
      const seed = r(0, 1)
      const at = (u: number, v: number): P3 => [seed, u / (half * 2) + 0.5, (v - top) / rise]
      if (p.stone) flat.tri(on(f, -half, top), on(f, half, top), on(f, 0, top + rise), [-half, 0], [half, 0], [0, rise], grey(tone))
      else y.of("fairPlaster").tri(on(f, -half, top), on(f, half, top), on(f, 0, top + rise), [-half, top], [half, top], [0, top + rise], at(-half, top), at(half, top), at(0, top + rise))
      if (!close) return
      const q: Hole = { u: 0, v: top + rise * 0.2, w: Math.min(0.95, half * 0.5), h: Math.min(1.05, rise * 0.3) }
      if (!p.stone) {
        for (const u of [-half * 0.62, -half * 0.36, half * 0.36, half * 0.62]) timber(oak, on(f, u, top, 0.03), on(f, u, top + rise * (1 - Math.abs(u) / half) - 0.12, 0.03), 0.14, 0.12, f.out, grey(r(0.8, 1.1)), r, { ends: false })
        timber(oak, on(f, -half * 0.42, top + rise * 0.56, 0.05), on(f, half * 0.42, top + rise * 0.56, 0.05), 0.17, 0.14, f.out, grey(0.95), r)
        timber(oak, on(f, 0, top + rise * 0.56, 0.03), on(f, 0, top + rise - 0.1, 0.03), 0.15, 0.12, f.out, grey(0.95), r)
      }
      timber(oak, on(f, -half, top + 0.05, 0.04), on(f, half, top + 0.05, 0.04), 0.22, 0.18, f.out, grey(0.95), r, { hewn: fine > 1 })
      lightAt(y, { ...f, o: add(f.o, f.out, 0.13) }, q, r, fine, { lit: r() < p.lit })
    }
    const rise = p.gable ? w * 0.85 : reach * 0.55
    const half = p.gable ? w / 2 : reach / 2
    const run = Math.hypot(half + over, (rise * (half + over)) / half)
    const fall = ((rise * (half + over)) / half) / run
    const slant = (half + over) / run
    const peak: P3 = [lx, top + rise + 0.06, cz]
    const long = (p.gable ? reach : w) + over * 2
    const axis: P3 = p.gable ? Z : X
    const lean1: P3 = p.gable ? X : [0, 0, -1]
    const cover = (...a: Parameters<typeof slates>) => (p.clay && fine ? pantiles(...a, p.thin) : slates(...a))
    for (const e of [1, -1]) { const down = add(mul(lean1, e * slant), UP, -fall); cover(roof, peak, mul(axis, -e), down, long, run, r.fork(`roof${e}`), fine, 0.95 * tone); if (p.clay && fine > 1) gutter(y, peak, axis, down, long, run, r.fork(`gutter${e}`)) }
    crest(roof, add(add(peak, axis, -long / 2), UP, 0.03), add(add(peak, axis, long / 2), UP, 0.03), r, 0.8 * tone)
    const ends: Face[] = p.gable ? [{ o: [lx, 0, face], right: X, out: Z }, { o: [lx, 0, back], right: [-1, 0, 0], out: [0, 0, -1] }] : [{ o: [lx + w / 2, 0, cz], right: [0, 0, -1], out: X }, { o: [lx - w / 2, 0, cz], right: Z, out: [-1, 0, 0] }]
    ends.forEach((f, i) => {
      gableWall(f, half, rise, fine > 0 && ((p.gable && i === 0) || (!p.gable && p.sides)))
      if (fine) for (const e of [-1, 1]) verge(on(f, 0, top + rise + 0.02, over - 0.03), on(f, e * (half + over), top - (rise * over) / half + 0.02, over - 0.03), f.out)
    })
    if (p.gable && fine > 1) turned(oak, on(ends[0], 0, top + rise - 0.55, over), [[0.01, 0], [0.05, 0.06], [0.04, 0.16], [0.07, 0.5], [0.05, 0.9], [0.09, 0.98], [0.02, 1.25], [0.001, 1.4]], grey(1), { sides: 8 })
    if (!p.gable) {
      if (fine) for (let x = -w / 2 + 0.2; x < w / 2; x += fine > 1 ? 0.5 : 1) timber(oak, [lx + x, top + 0.02, face - 0.1], [lx + x, top - (rise * over) / half + 0.02, face + over - 0.05], 0.11, 0.14, X, grey(0.8), r, { back: true })
      // Dormers over the street.
      const m = w > 6.2 ? 2 : w > 3.8 ? 1 : 0
      for (let i = 0; i < m && fine; i++) {
        const [x, h] = [lx + (m > 1 ? (i - 0.5) * w * 0.46 : 0), 1.15]
        const z1 = face - half * 0.32
        const y0 = top + rise * 0.32
        const f: Face = { o: [x, 0, z1], right: X, out: Z }
        const q: Hole = { u: 0, v: y0 + 0.18, w: 0.74, h: 0.82 }
        plasterPanel(y.of("fairPlaster"), f, -0.62, y0 - 0.1, 0.62, y0 + h, r(0, 1), [q.u - q.w / 2, q.v, q.u + q.w / 2, q.v + q.h])
        y.of("fairPlaster").tri(on(f, -0.62, y0 + h), on(f, 0.62, y0 + h), on(f, 0, y0 + h + 0.75), [0, 0], [1.2, 0], [0.6, 0.7], [0.3, 0.2, 0.9], [0.3, 0.8, 0.9], [0.3, 0.5, 1])
        for (const e of [-1, 1]) {
          const g: Face = e > 0 ? { o: [x + 0.62, 0, z1 - 0.7], right: [0, 0, -1], out: X } : { o: [x - 0.62, 0, z1 - 0.7], right: Z, out: [-1, 0, 0] }
          y.of("fairPlaster").quad(on(g, -0.7, y0 - 0.1), on(g, 0.7, y0 - 0.1), on(g, 0.7, y0 + h), on(g, -0.7, y0 + h), [0, 0], [1.4, 0], [1.4, 1.2], [0, 1.2], [0.6, 0.1, 0.1], [0.6, 0.9, 0.1], [0.6, 0.9, 0.9], [0.6, 0.1, 0.9])
          timber(oak, on(f, e * 0.6, y0 - 0.1, 0.03), on(f, e * 0.6, y0 + h, 0.03), 0.14, 0.14, Z, grey(1), r)
          const down = unit([e * 0.82, -0.95, 0])
          cover(roof, [x, y0 + h + 0.86, z1 - 0.55], [0, 0, -e], down, 1.8, 1.25, r, fine, 0.95 * tone)
          verge(on(f, 0, y0 + h + 0.84, 0.32), on(f, e * 0.84, y0 + h - 0.13, 0.32), Z)
        }
        lightAt(y, f, q, r, fine, { lit: r() < p.lit })
      }
    }

    // Chimneys, crooked, with clay pots.
    const stacks = r() < 0.45 ? 2 : 1
    for (let i = 0; i < stacks; i++) {
      const [cx, zed] = [lx + (i ? 1 : -1) * w * 0.27, back + d * r(0.2, 0.42)]
      const tall = rise + r(0.7, 1.3)
      const [hw, hd] = [r(0.32, 0.42), r(0.28, 0.36)]
      const foot = top + (p.gable ? rise * 0.25 : 0.2)
      for (const [f, L] of [[{ o: [cx, 0, zed + hd], right: X, out: Z }, hw], [{ o: [cx, 0, zed - hd], right: [-1, 0, 0], out: [0, 0, -1] }, hw], [{ o: [cx + hw, 0, zed], right: [0, 0, -1], out: X }, hd], [{ o: [cx - hw, 0, zed], right: Z, out: [-1, 0, 0] }, hd]] as [Face, number][]) {
        flat.quad(on(f, -L, foot), on(f, L, foot), on(f, L, top + tall), on(f, -L, top + tall), [0, 0], [L * 2, 0], [L * 2, tall], [0, tall], grey(0.8 * tone))
        if (fine) for (const [v, q] of [[top + tall - 0.34, 0.05], [top + tall - 0.16, 0.1]]) moulding(s, f, -L, L, v, 0.17, q, grey(tone))
      }
      s.quad([cx - hw - 0.1, top + tall, zed + hd + 0.1], [cx + hw + 0.1, top + tall, zed + hd + 0.1], [cx + hw + 0.1, top + tall, zed - hd - 0.1], [cx - hw - 0.1, top + tall, zed - hd - 0.1], [0, 0], [1, 0], [1, 1], [0, 1], grey(0.7 * tone))
      for (const e of fine ? [-1, 1] : [0]) turned(y.of("fairPot"), [cx + e * hw * 0.5, top + tall, zed], [[0.14, 0], [0.12, 0.1], [0.1, 0.42], [0.13, 0.5], [0.12, 0.56], [0.08, 0.56], [0.08, 0.3]], dye(r.pick(POTS), 0.9), { sides: fine > 1 ? 10 : 6 })
    }
    // Ivy up one corner of it.
    if (fine > 1 && p.ivy > 0.3 && p.front !== "passage") {
      const e = r() < 0.5 ? -1 : 1
      const tall = G + SH * r(0.2, p.ivy * 1.2)
      const leafy = y.of("laneLeaf")
      const stem = Array.from({ length: 12 }, (_, i): P3 => on(front, e * (w / 2 - 0.25 - 0.18 * Math.sin(i * 0.9 + w)), (i / 11) * Math.min(tall, G - 0.1), 0.06))
      tube(oak, stem, (t) => 0.035 * (1 - 0.7 * t), dye("#5a4a3a"), { sides: 5 })
      for (let i = 0; i < (p.soft ? 1700 : 1350) * p.ivy; i++) {
        const v = tall * r() ** 0.8
        const spread = 0.22 + 0.75 * lumps(v * 0.9 + w, 4)
        const u = e * (w / 2 - 0.25 - 0.18 * Math.sin((v / Math.min(tall, G)) * 9.9 + w) - (r() ** 1.6) * spread * r.pick([1, 1, -0.35]))
        if (Math.abs(u) > w / 2 + 0.05) continue
        const out = v > G ? p.jetty : 0
        leafAt(leafy, on(front, u, v, out + r(0.05, 0.16)), unit(add(add(Z, UP, r(0, 0.7)), X, r(-0.6, 0.6))), r(0.04, 0.09) * (p.soft ? 1 : 1.14), mul(r.pick(GREENS), r(0.45, 1.1)), r, p.soft ? IVY : FAR_IVY)
      }
    }
    y.pour()
    web.pour()
  }
)

// A shop's front in oak: a stallboard, a broad leaded light with the wares behind and before it, and a door beside.
// `spare` is a yard that is never poured: it takes the street's own goods when others lie there, so the rest of the house
// comes out the same.
function shopfront(y: Yard, web: Yard, f: Face, q: Hole, r: Rand, fine: number, lit: boolean, hue: P3, spare?: Yard) {
  const oak = y.of("fairTimber")
  const board = y.of("fairBoards")
  const [a, b, top] = [q.u - q.w / 2, q.u + q.w / 2, q.h]
  const flip = r() < 0.5 ? -1 : 1
  const doorW = 0.95
  const post = flip > 0 ? b - doorW - 0.16 : a + doorW + 0.16
  const [s0, s1] = flip > 0 ? [a + 0.1, post - 0.08] : [post + 0.08, b - 0.1]
  const [d0, d1] = flip > 0 ? [post + 0.08, b - 0.1] : [a + 0.1, post - 0.08]
  const deep = -0.14
  y.of("fairVoid").quad(on(f, a, 0, -0.5), on(f, b, 0, -0.5), on(f, b, top, -0.5), on(f, a, top, -0.5), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
  for (const u of [a + 0.04, post, b - 0.04]) timber(oak, on(f, u, 0, deep + 0.08), on(f, u, top, deep + 0.08), 0.17, 0.3, f.out, grey(r(0.85, 1.1)), r, { hewn: fine > 1 })
  timber(oak, on(f, a - 0.12, top + 0.08, 0), on(f, b + 0.12, top + 0.08, 0), 0.3, 0.4, f.out, grey(0.95), r, { hewn: fine > 1 })
  const foot = 0.82
  lightAt(y, f, { u: (s0 + s1) / 2, v: foot + 0.08, w: s1 - s0 - 0.1, h: top - foot - 0.2 }, r, fine, { lit })
  // Panels under the light, and a shelf before it that lets down.
  const m = Math.max(2, Math.round((s1 - s0) / 0.5))
  board.quad(on(f, s0, 0, deep + 0.03), on(f, s1, 0, deep + 0.03), on(f, s1, foot, deep + 0.03), on(f, s0, foot, deep + 0.03), [0, 0], [s1 - s0, 0], [s1 - s0, foot], [0, foot], mul(hue, 0.7))
  if (!fine) return
  for (let i = 0; i <= m; i++) timber(oak, on(f, lerp(s0, s1, i / m), 0, deep + 0.05), on(f, lerp(s0, s1, i / m), foot, deep + 0.05), 0.08, 0.06, f.out, mul(hue, 1.1), r, { ends: false })
  for (const v of [0.05, foot - 0.05]) timber(oak, on(f, s0, v, deep + 0.05), on(f, s1, v, deep + 0.05), 0.09, 0.07, f.out, mul(hue, 1.1), r, { ends: false })
  timber(board, on(f, s0 - 0.05, foot + 0.02, 0.22), on(f, s1 + 0.05, foot + 0.02, 0.22), 0.44, 0.05, UP, dye("#6d5540", r(0.8, 1.1)), r, { back: true })
  for (const u of [s0 + 0.2, s1 - 0.2]) timber(oak, on(f, u, foot - 0.42, 0.02), on(f, u, foot - 0.02, 0.36), 0.06, 0.06, f.right, grey(1), r, { back: true })
  if (fine > 1) {
    if (spare) sill(y, f, [s0, s1], foot + 0.045, top - 0.02, r.fork("night"))
    const [own, line] = spare ? [spare, spare] : [y, web]
    const kind = Math.floor(r(0, 4))
    for (let u = s0 + 0.18; u < s1 - 0.12; u += r(0.2, 0.32)) {
      const o = on(f, u, foot + 0.045, r(0.12, 0.32))
      if (kind === 0) { const k = r(0.7, 1.15); turned(own.of("fairPot"), o, [[0.05 * k, 0], [0.1 * k, 0.08 * k], [0.09 * k, 0.18 * k], [0.045 * k, 0.25 * k], [0.06 * k, 0.29 * k], [0.04 * k, 0.28 * k]], dye(r.pick(POTS), r(0.8, 1.3)), { sides: 12 }) }
      else if (kind === 1) for (let j = 0; j < 3; j++) turned(own.of("fairProduce"), add(o, [r(-0.07, 0.07), j * 0.05, r(-0.06, 0.06)]), ball(r(0.04, 0.065)), dye(r.pick(["#8f3a22", "#b07a2e", "#76802f", "#6f2f2a"]), r(0.8, 1.2)), { sides: 9 })
      else if (kind === 2) turned(own.of("fairWicker"), o, [[0.09, 0], [0.13, 0.06], [0.14, 0.13], [0.12, 0.13], [0.09, 0.04]], dye("#8a6a42", r(0.8, 1.2)), { sides: 12 })
      else turned(own.of("fairTimber"), o, [[0.07, 0], [0.08, 0.02], [0.02, 0.05], [0.018, 0.16], [0.03, 0.19]], grey(r(1.4, 2.2)), { sides: 10 })
    }
    // Things hung in the opening: hams, herbs, tin.
    for (let i = 0; i < 4; i++) { const u = lerp(s0 + 0.2, s1 - 0.2, (i + r(0.2, 0.8)) / 4); const o = on(f, u, top - 0.02, 0.24); const L = r(0.12, 0.3); cord(line.of("quayRope"), o, add(o, UP, -L), 0.008); turned(own.of(i % 2 ? "fairPewter" : "fairPot"), add(o, UP, -L - 0.2), [[0.001, 0], [0.05, 0.03], [0.07, 0.1], [0.04, 0.17], [0.012, 0.21]], i % 2 ? grey(0.9) : dye(r.pick(POTS)), { sides: 10 }) }
  }
  // The door, its upper half glazed.
  const n = 5
  for (let i = 0; i < n; i++) { const u = lerp(d0, d1, (i + 0.5) / n); timber(board, on(f, u, 0.04, deep), on(f, u, 1.12, deep), (d1 - d0) / n - 0.008, 0.06, f.out, mul(hue, r(0.75, 1.15)), r) }
  lightAt(y, f, { u: (d0 + d1) / 2, v: 1.2, w: d1 - d0 - 0.22, h: Math.min(0.85, top - 1.45) }, r, 1, { lit })
  if (top > 2.4) board.quad(on(f, d0, 2.12, deep + 0.02), on(f, d1, 2.12, deep + 0.02), on(f, d1, top, deep + 0.02), on(f, d0, top, deep + 0.02), [0, 0], [1, 0], [1, 0.4], [0, 0.4], mul(hue, 0.8))
  for (const v of [0.25, 0.95]) timber(y.of("quayIron"), on(f, d0, v, deep + 0.04), on(f, d1 - 0.15, v, deep + 0.04), 0.06, 0.016, f.out, grey(1.1), r)
}

// A little slated roof over a shop, on brackets, with ivy let grow along it.
function pentice(y: Yard, f: Face, v: number, wide: number, deep: number, r: Rand, fine: number, tone: number, green: boolean) {
  const oak = y.of("fairTimber")
  const drop = 0.46
  const down = unit(add(mul(f.out, deep), UP, -drop))
  slates(y.of("laneSlate"), on(f, 0, v + 0.3, 0.02), mul(f.right, -1), down, wide, Math.hypot(deep, drop) + 0.12, r, fine, tone * 0.9)
  const m = Math.max(2, Math.round(wide / 1.5))
  for (let i = 0; i <= m; i++) {
    const u = lerp(-wide / 2 + 0.12, wide / 2 - 0.12, i / m)
    timber(oak, on(f, u, v + 0.17, 0), on(f, u, v + 0.17 - drop, deep), 0.1, 0.11, f.right, grey(1), r, { back: true })
    tube(oak, curve([on(f, u, v - 0.62, 0.03), on(f, u, v - 0.4, 0.12), on(f, u, v - 0.32, 0.45), on(f, u, v + 0.12 - drop * 0.85, deep * 0.85)], 7), [0.05, 0.06], grey(1), { sides: 5 })
  }
  timber(oak, on(f, -wide / 2, v + 0.14 - drop, deep + 0.02), on(f, wide / 2, v + 0.14 - drop, deep + 0.02), 0.13, 0.08, f.out, grey(1.05), r, { back: true })
  if (green && fine > 1) trailing(y, { ...f, o: add(f.o, f.out, deep - 0.1) }, -wide / 2, wide / 2, v + 0.42 - drop, 0.7, 0.3, Math.round(wide * 190), r)
}

// A balcony of oak on brackets: turned rail, pots, and a rug hung out to air.
function gallery(y: Yard, web: Yard, f: Face, v: number, wide: number, r: Rand, fine: number, ivy: number) {
  const oak = y.of("fairTimber")
  const deep = 0.85
  const n = Math.round(deep / 0.17)
  for (let i = 0; i < n; i++) { const q = ((i + 0.5) * deep) / n; timber(y.of("fairBoards"), on(f, -wide / 2, v + 0.06, q), on(f, wide / 2, v + 0.06, q), deep / n - 0.008, 0.05, UP, dye("#5b4838", r(0.7, 1.1)), r, { back: true }) }
  for (const e of [-1, 0, 1]) { const u = e * (wide / 2 - 0.12); timber(oak, on(f, u, v - 0.02, -0.1), on(f, u, v - 0.02, deep + 0.03), 0.13, 0.15, UP, grey(1), r, { back: true }); tube(oak, curve([on(f, u, v - 0.8, 0.03), on(f, u, v - 0.5, 0.1), on(f, u, v - 0.22, 0.4), on(f, u, v - 0.08, deep * 0.85)], 7), [0.055, 0.065], grey(1), { sides: 5 }) }
  const rail = (a: P3, b: P3, out: P3) => {
    for (const h of [0.2, 1]) timber(oak, add(a, UP, h), add(b, UP, h), 0.09, 0.08, out, grey(1.1), r, { back: true })
    const m = Math.max(2, Math.round(Math.hypot(...sub(b, a)) / (fine > 1 ? 0.17 : 0.34)))
    for (let i = 0; i <= m; i++) turned(oak, add(lerp3(a, b, i / m), UP, 0.22), [[0.022, 0], [0.034, 0.12], [0.02, 0.24], [0.036, 0.48], [0.02, 0.68], [0.024, 0.78]], grey(1.1), { sides: fine > 1 ? 7 : 4 })
  }
  rail(on(f, -wide / 2, v, deep), on(f, wide / 2, v, deep), f.out)
  for (const e of [-1, 1]) { rail(on(f, e * (wide / 2), v, 0.05), on(f, e * (wide / 2), v, deep), mul(f.right, e)); timber(oak, on(f, e * (wide / 2), v, deep), on(f, e * (wide / 2), v + 1.14, deep), 0.11, 0.11, f.out, grey(1), r, { back: true }) }
  if (fine < 2) return
  const u0 = r(-wide / 2 + 0.3, wide / 2 - 1.3)
  const cloth = dye(r.pick(["#6e2f2a", "#40525a", "#7a6236", "#5a4a5c"]), 1)
  const seed = r(0, 9)
  y.of("fairDrape").sheet(14, 14, (u, t) => { const h = 1.05 - Math.abs(t - 0.22) * 1.15; return on(f, u0 + u * 0.95, v + h, deep + (t < 0.22 ? -0.07 : 0.075) + 0.018 * Math.sin(u * 17 + seed) * Math.abs(t - 0.22) * 2) }, (u, t) => [u, t * 1.2], (_u, t) => mul(cloth, t < 0.08 || t > 0.92 ? 1.6 : 0.95))
  if (ivy > 0) trailing(y, { ...f, o: add(f.o, f.out, deep) }, -wide / 2, wide / 2, v + 0.3, 0.8, 0.12, Math.round(wide * 110), r)
}

// ── What hangs over the street ───────────────────────────────────────────────
let card: BufferGeometry | null = null
// A lamp on a scrolled iron arm, a candle alight behind horn, and the light it hangs in wet air.
export const laneLantern = defineBuilder(z.object({ as: held, reach: size(2).default(0.5), k: num(0.4, 2).default(1), lit: z.boolean().default(true), halo: num(0, 8).default(0), clear: z.boolean().default(false), wrought: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const iron = y.of(p.wrought ? "laneWrought" : "quayIron")
  const { reach: L, k } = p
  timber(iron, [0, -0.26 * k, 0.012], [0, 0.2 * k, 0.012], 0.07, 0.024, Z, grey(1), r)
  for (const v of [-0.2, 0.14]) turned(iron, [0, v * k, 0.024], [[0.02, 0], [0.014, 0.014], [0.001, 0.018]], grey(1.4), { sides: 6, axis: Z })
  tube(iron, curve([[0, -0.2 * k, 0.03], [0, 0.0, 0.06], [0, 0.14 * k, L * 0.45], [0, 0.12 * k, L * 0.95], [0, 0.05 * k, L * 1.06], [0, 0.0, L]], 18), 0.015, grey(1.1), { sides: 6 })
  tube(iron, Array.from({ length: 22 }, (_, i): P3 => { const a = (i / 21) * 9; const q = 0.085 * k * (1 - i / 26); return [0, 0.02 + Math.cos(a) * q, L * 0.42 + Math.sin(a) * q] }), 0.009, grey(1.1), { sides: 5 })
  const o: P3 = [0, -0.42 * k, L]
  tube(iron, Array.from({ length: 11 }, (_, i): P3 => { const a = (i / 10) * TAU; return [Math.sin(a) * 0.025, 0.0 - 0.03 + Math.cos(a) * 0.03, L] }), 0.006, grey(1), { sides: 5, caps: false })
  turned(y.of(p.clear ? "laneClear" : p.lit ? "laneLamp" : "quayHorn"), o, [[0.075 * k, 0], [0.115 * k, 0.26 * k]], WHITE, { sides: 6 })
  if (p.clear) {
    // Glass you can see into: a stub of candle in its pan, a flame drawn to a point, and the glare close about it.
    turned(y.of("quayWax"), add(o, UP, -0.004), [[0.03 * k, 0], [0.028 * k, 0.05 * k], [0.02 * k, 0.062 * k], [0.001, 0.058 * k]], WHITE, { sides: 12 })
    turned(y.of("quayFlame"), add(o, UP, 0.066 * k), Array.from({ length: 11 }, (_, i): P2 => { const t = i / 10; return [Math.max(0.0008, 0.0165 * k * Math.sin(Math.PI * Math.min(1, t ** 0.62)) ** 0.9 * (1 - 0.35 * t)), t * 0.115 * k] }), WHITE, { sides: 12 })
    card ??= new PlaneGeometry(1, 1)
    for (let i = 0; i < 3; i++) ctx.b.add(card, ctx.mat("laneHalo"), M4(o[0], o[1] + 0.12 * k, o[2], (i * Math.PI) / 3 + 0.4, 0.42 * k, 0.4 * k, 1), { uv: "keep", skipSight: true })
  } else if (p.lit) turned(y.of("quayFlame"), add(o, UP, 0.03), [[0.001, 0], [0.028 * k, 0.05], [0.018 * k, 0.1 * k], [0.001, 0.16 * k]], WHITE, { sides: 7 })
  if (p.lit && p.halo) {
    card ??= new PlaneGeometry(1, 1)
    for (let i = 0; i < 3; i++) ctx.b.add(card, ctx.mat("laneHalo"), M4(o[0], o[1] + 0.12 * k, o[2], (i * Math.PI) / 3, p.halo, p.halo * 0.8, 1), { uv: "keep", skipSight: true })
  }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; timber(iron, add(o, [Math.cos(a) * 0.08 * k, -0.01, Math.sin(a) * 0.08 * k]), add(o, [Math.cos(a) * 0.12 * k, 0.27 * k, Math.sin(a) * 0.12 * k]), 0.014, 0.014, [Math.cos(a), 0, Math.sin(a)], WHITE, r, { back: true }) }
  if (p.wrought) {
    // A smith's lamp: pierced bands of scrollwork over and under the glass, drops at the eaves, and a finial at each end.
    const rim = (t: number) => lerp(0.082, 0.121, t) * k
    const wall = (i: number, u: number, t: number): P3 => { const [a, b] = [(i / 6) * TAU, ((i + 1) / 6) * TAU]; const q = rim(t); return add(o, [lerp(Math.cos(a), Math.cos(b), u) * q, lerp(-0.005, 0.27, t) * k, lerp(Math.sin(a), Math.sin(b), u) * q]) }
    const bent = (i: number, f: (t: number) => P2, n = 9) => tube(iron, Array.from({ length: n }, (_, j) => wall(i, ...f(j / (n - 1)))), 0.0042 * k, WHITE, { sides: 4, caps: false })
    for (let i = 0; i < 6; i++) {
      for (const e of [0, 1]) bent(i, (t) => [e * 0.5 + 0.25 - 0.25 * Math.cos(t * Math.PI), 0.98 - 0.23 * Math.sin(t * Math.PI)])
      bent(i, (t) => [0.25 + 0.25 - 0.25 * Math.cos(t * Math.PI), 0.98 - 0.15 * Math.sin(t * Math.PI)])
      for (const e of [0, 1]) bent(i, (t) => [e * 0.5 + 0.25 - 0.25 * Math.cos(t * Math.PI), 0.03 + 0.2 * Math.sin(t * Math.PI)])
      bent(i, (t) => [0.5 - 0.5 * Math.cos(t * TAU) * 0.2, 0.2 + 0.055 * Math.sin(t * TAU)], 10)
      timber(iron, wall(i, 0, 0.73), wall(i, 1, 0.73), 0.008 * k, 0.008 * k, Z, WHITE, r, { ends: false })
      timber(iron, wall(i, 0, 0.27), wall(i, 1, 0.27), 0.008 * k, 0.008 * k, Z, WHITE, r, { ends: false })
      const a = (i / 6) * TAU
      turned(iron, add(o, [Math.cos(a) * 0.155 * k, 0.235 * k, Math.sin(a) * 0.155 * k]), [[0.001, 0], [0.011 * k, 0.012 * k], [0.006 * k, 0.026 * k], [0.004 * k, 0.03 * k]], grey(1.3), { sides: 6 })
      tube(iron, curve([add(o, [Math.cos(a) * 0.16 * k, 0.262 * k, Math.sin(a) * 0.16 * k]), add(o, [Math.cos(a) * 0.12 * k, 0.315 * k, Math.sin(a) * 0.12 * k]), add(o, [Math.cos(a) * 0.05 * k, 0.385 * k, Math.sin(a) * 0.05 * k])], 6), 0.007 * k, grey(1.5), { sides: 4 })
    }
    turned(iron, add(o, UP, -0.14 * k), [[0.001, 0], [0.012 * k, 0.01 * k], [0.016 * k, 0.024 * k], [0.008 * k, 0.038 * k], [0.028 * k, 0.055 * k], [0.05 * k, 0.07 * k], [0.094 * k, 0.085 * k], [0.1 * k, 0.1 * k], [0.092 * k, 0.135 * k]], grey(1.2), { sides: 12 })
    turned(iron, add(o, UP, 0.4 * k), [[0.034 * k, 0], [0.018 * k, 0.012 * k], [0.026 * k, 0.026 * k], [0.022 * k, 0.04 * k], [0.008 * k, 0.05 * k], [0.001, 0.056 * k]], grey(1.3), { sides: 10 })
  }
  turned(iron, add(o, UP, 0.26 * k), [[0.155 * k, 0], [0.13 * k, 0.045 * k], [0.05 * k, 0.12 * k], [0.03 * k, 0.15 * k], [0.02 * k, 0.17 * k]], WHITE, { sides: 6 })
  turned(iron, add(o, UP, -0.07 * k), [[0.001, 0], [0.03 * k, 0.02 * k], [0.09 * k, 0.04 * k], [0.092 * k, 0.075 * k]], WHITE, { sides: 6 })
  y.pour()
})

// A painted board on an iron arm, its trade cut out and gilded on both faces.
const EMBLEMS: Record<string, P2[]> = {
  boot: [[-0.3, -0.34], [0.36, -0.34], [0.38, -0.18], [0.08, -0.08], [0.02, 0.36], [-0.3, 0.36], [-0.24, 0]],
  mug: [[-0.24, -0.32], [0.2, -0.32], [0.24, 0.3], [-0.28, 0.3], [-0.29, 0.18], [-0.42, 0.16], [-0.4, -0.16], [-0.26, -0.18]],
  key: [[-0.42, -0.05], [0.02, -0.05], [0.12, -0.16], [0.3, -0.16], [0.4, 0], [0.3, 0.16], [0.12, 0.16], [0.02, 0.05], [-0.24, 0.05], [-0.24, 0.17], [-0.31, 0.17], [-0.31, 0.05], [-0.36, 0.05], [-0.36, 0.13], [-0.42, 0.13]],
  fish: [[-0.42, 0], [-0.2, -0.17], [0.1, -0.13], [0.26, -0.03], [0.42, -0.18], [0.37, 0], [0.42, 0.18], [0.26, 0.03], [0.1, 0.13], [-0.2, 0.17]],
  scissors: [[-0.4, 0.02], [0.02, 0.02], [0.14, 0.14], [0.32, 0.18], [0.36, 0.06], [0.16, 0], [0.36, -0.06], [0.32, -0.18], [0.14, -0.14], [0.02, -0.02], [-0.4, -0.06]],
  moon: [[0.12, 0.36], [-0.14, 0.3], [-0.31, 0.1], [-0.31, -0.12], [-0.14, -0.31], [0.12, -0.36], [-0.03, -0.2], [-0.08, 0], [-0.03, 0.2]],
}
export const laneSign = defineBuilder(z.object({ as: held, reach: size(3).default(1.1), width: size(2).default(0.8), height: size(2).default(0.55), emblem: z.enum(["boot", "mug", "key", "fish", "scissors", "moon", "none"]).default("none"), colour: hexed.default("#3a4a52"), carved: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const iron = y.of("quayIron")
  const L = p.reach
  timber(iron, [0, -0.55, 0.012], [0, 0.16, 0.012], 0.08, 0.024, Z, grey(1), r)
  tube(iron, [[0, 0.02, 0.02], [0, 0.03, L * 0.5], [0, 0.02, L + 0.08]], 0.018, grey(1.1), { sides: 6 })
  tube(iron, curve([[0, -0.5, 0.03], [0, -0.3, L * 0.12], [0, -0.06, L * 0.3], [0, 0.02, L * 0.6]], 12), 0.013, grey(1.1), { sides: 5 })
  tube(iron, Array.from({ length: 22 }, (_, i): P3 => { const a = (i / 21) * 9; const q = 0.1 * (1 - i / 26); return [0, 0.13 + Math.cos(a) * q, 0.14 + Math.sin(a) * q] }), 0.009, grey(1.1), { sides: 5 })
  turned(iron, [0, 0.02, L + 0.08], [[0.02, 0], [0.034, 0.03], [0.001, 0.09]], grey(1.2), { sides: 7, axis: Z })
  const [W, H] = [p.width / 2, p.height / 2]
  const mid = L * 0.55
  const top = -0.17
  const cy = top - H
  for (const e of [-1, 1]) for (let i = 0; i < 4; i++) tube(iron, Array.from({ length: 8 }, (_, j): P3 => { const a = (j / 7) * TAU; const [m, q] = [Math.cos(a) * 0.022, Math.sin(a) * 0.012]; return i % 2 ? [q, 0.0 - i * 0.04 + m - 0.02, mid + e * W * 0.7] : [0, 0.0 - i * 0.04 + m - 0.02, mid + e * W * 0.7 + q] }), 0.005, grey(1), { sides: 4, caps: false })
  // The board's top is cut to an ogee.
  const edge: P2[] = [[-W, -H], [W, -H], [W, H * 0.7], ...Array.from({ length: 13 }, (_, i): P2 => { const t = lerp(1, -1, i / 12); return [t * W * 0.94, H * (0.72 + 0.3 * Math.cos(t * Math.PI * 0.5) ** 1.4)] }), [-W, H * 0.7]]
  const hue = dye(p.colour, 1.1)
  const board = y.of("fairBoards")
  for (const e of [1, -1]) {
    const f: Face = { o: [e * 0.028, cy, mid], right: [0, 0, -e], out: [e, 0, 0] }
    const c = on(f, 0, 0)
    const fan = (s: Soup, pts: P2[], q: number, tone: (u: P2) => P3) => { for (let i = 0; i < pts.length; i++) { const [a, b] = [pts[i], pts[(i + 1) % pts.length]]; s.tri(add(c, e > 0 ? X : [-1, 0, 0], q), on(f, a[0], a[1], q), on(f, b[0], b[1], q), [0.4, 0.4], [a[0] + 0.4, a[1] + 0.4], [b[0] + 0.4, b[1] + 0.4], tone([0, 0]), tone(a), tone(b)) } }
    fan(board, edge, 0, (u) => mul(hue, 0.7 + 0.5 * lumps(u[0] * 5 + W, u[1] * 5)))
    for (let i = 0; i < edge.length; i++) { const [a, b] = [edge[i], edge[(i + 1) % edge.length]]; timber(y.of("fairTimber"), on(f, a[0], a[1], 0.004), on(f, b[0], b[1], 0.004), 0.045, 0.03, f.out, grey(1.3), r, { ends: false }) }
    if (p.carved) {
      // Cut in the oak and never gilded again: a bead round the edge, a scroll in each corner.
      const relief = (pts: P2[], q: number, tone: number) => tube(y.of("fairTimber"), pts.map(([u, v]) => on(f, u, v, 0.006)), q, grey(tone), { sides: 5, caps: false })
      const [a, b] = [W * 0.84, H * 0.76]
      relief([[-a, -b], [a, -b], [a, b * 0.86], [a * 0.5, b], [-a * 0.5, b], [-a, b * 0.86], [-a, -b]], 0.011, 1.6)
      for (const g of [-1, 1]) for (const h of [-1, 1]) {
        const spiral = (cu: number, cv: number, size: number, turn: number) => relief(Array.from({ length: 17 }, (_, i): P2 => { const t = i / 16; const q = size * (1 - t * 0.8); const w = turn + t * 8.4; return [g * (cu + Math.cos(w) * q), h * (cv + Math.sin(w) * q) - (h > 0 ? H * 0.05 : 0)] }), 0.0075, 1.5)
        spiral(a - 0.075, b - 0.07, 0.05, 0.4)
        spiral(a - 0.165, b - 0.055, 0.032, 2)
        spiral(a - 0.06, b - 0.155, 0.03, 3.4)
      }
    }
    if (p.emblem === "mug") {
      // The near one is read across the street, so it is a tankard in bent rod: staves, hoops, a handle and the head on it.
      const k = Math.min(p.width, p.height * 1.4) * 0.86
      const gilt = y.of("fairGold")
      const rod = (pts: P2[], q = 0.0085) => tube(gilt, pts.map(([u, v]) => on(f, u * k + 0.03, v * k * 0.95 - 0.02, 0.012)), q, dye("#6d5526", 0.8), { sides: 6 })
      const wide = (v: number) => lerp(0.215, 0.25, (v + 0.34) / 0.5)
      rod([[-wide(-0.34), -0.34], [wide(-0.34), -0.34], [wide(0.16), 0.16], [-wide(0.16), 0.16], [-wide(-0.34), -0.34]], 0.0115)
      for (const v of [-0.24, 0.05]) rod([[-wide(v), v], [wide(v), v]], 0.011)
      for (const u of [-0.12, 0, 0.12]) rod([[u * 0.88, -0.34], [u, 0.16]], 0.0055)
      for (const [u, q] of [[-0.19, 0.085], [-0.045, 0.1], [0.12, 0.11], [0.235, 0.06]]) rod(Array.from({ length: 11 }, (_, i): P2 => { const a = Math.PI * (1 - i / 10); return [u + Math.cos(a) * q, 0.165 + Math.sin(a) * q * 1.05] }))
      for (const [a, b] of [[0.17, 0.0115], [0.11, 0.0075]]) rod(Array.from({ length: 13 }, (_, i): P2 => { const t = Math.PI * (0.5 + i / 12); return [-0.235 + Math.cos(t) * a, -0.09 + Math.sin(t) * a * 1.05] }), b)
    } else if (p.emblem !== "none") {
      const k = Math.min(p.width, p.height * 1.4) * 0.86
      const pts = EMBLEMS[p.emblem].map(([u, v]): P2 => [u * k, v * k * 0.95])
      const gilt = y.of("fairGold")
      // Cut by its own middle, which every one of these shapes can be seen from but the moon and the key.
      const mean: P2 = p.emblem === "moon" ? [-0.18 * k, 0] : [0, 0]
      for (let i = 0; i < pts.length; i++) { const [a, b] = [pts[i], pts[(i + 1) % pts.length]]; gilt.tri(on(f, mean[0], mean[1], 0.016), on(f, a[0], a[1], 0.012), on(f, b[0], b[1], 0.012), [0, 0], [0.1, 0], [0, 0.1], dye(p.carved ? "#786440" : "#c9a24a", p.carved ? 0.55 : 0.95)); gilt.quad(on(f, b[0], b[1], 0), on(f, a[0], a[1], 0), on(f, a[0], a[1], 0.012), on(f, b[0], b[1], 0.012), [0, 0], [0.1, 0], [0.1, 0.01], [0, 0.01], dye("#8a6a2c")) }
    }
  }
  y.pour()
})

// Washing on a line from house to house: shirts, sheets and rags, each blown its own way.
export const laneLine = defineBuilder(z.object({ from: vec3, to: vec3, sag: num(0, 3).default(0.5), items: z.number().int().min(0).max(24).default(6), cloths: z.array(hexed).min(1).max(10) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const web = new Yard(seen(ctx))
  const r = ctx.rand
  const [A, B] = [p.from as P3, p.to as P3]
  const at = (t: number): P3 => add(lerp3(A, B, t), UP, -p.sag * 4 * t * (1 - t))
  tube(web.of("quayRope"), Array.from({ length: 17 }, (_, i) => at(i / 16)), 0.009, grey(0.8), { sides: 4 })
  const L = Math.hypot(...sub(B, A))
  const run = unit([B[0] - A[0], 0, B[2] - A[2]])
  const out: P3 = [-run[2], 0, run[0]]
  const s = y.of("fairDrape")
  let u = 0.35
  for (let i = 0; i < p.items && u < L - 0.6; i++) {
    const tone = dye(r.pick(p.cloths), r(0.8, 1.1))
    const kind = r()
    const w = kind < 0.35 ? r(0.7, 1.15) : r(0.4, 0.62)
    const h = kind < 0.35 ? r(0.8, 1.35) : r(0.45, 0.8)
    const [seed, blow] = [r(0, 9), r(0.03, 0.16)]
    const cloth = (x0: number, x1: number, y0: number, y1: number, taper = 0) => s.sheet(9, 9, (a, b) => {
      const x = lerp(x0, x1, a)
      const t = (u + x) / L
      const down = lerp(y1, y0, b)
      const fold = 0.035 * Math.sin(a * 11 + seed) * Math.min(1, down * 3) + blow * down * down * 1.6
      return add(add(add(at(Math.min(1, Math.max(0, t))), UP, -down - 0.03 * Math.sin(a * Math.PI * 3) ** 2 * (1 - b)), out, fold), run, taper * down * (a - 0.5))
    }, (a, b) => [lerp(x0, x1, a) + seed, lerp(-y1, -y0, b)], (_a, b) => mul(tone, 0.8 + 0.25 * b))
    if (kind < 0.35 || kind > 0.85) cloth(0, w, 0, h)
    else { cloth(w * 0.24, w * 0.76, 0, h, 0.12); cloth(0, w * 0.25, 0.01, h * 0.42); cloth(w * 0.75, w, 0.01, h * 0.42) }
    for (const x of [0.04, w - 0.04]) timber(y.of("fairTimberWarm"), add(at(Math.min(1, (u + x) / L)), UP, -0.05), add(at(Math.min(1, (u + x) / L)), UP, 0.03), 0.018, 0.02, out, grey(1.2), r, { back: true })
    u += w + r(0.08, 0.4)
  }
  y.pour()
  web.pour()
})

// ── Underfoot ────────────────────────────────────────────────────────────────
// The runnel down the middle of the way: long stones either side of a wet channel. `from` and `to` are its two ends.
export const laneRunnel = defineBuilder(z.object({ from: vec2, to: vec2, wide: num(0.1, 1).default(0.34), full: z.boolean().default(false), running: z.boolean().default(false) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const [a, b]: P3[] = [[p.from[0], 0, p.from[1]], [p.to[0], 0, p.to[1]]]
  const L = Math.hypot(...sub(b, a))
  const along = unit(sub(b, a))
  const side: P3 = [along[2], 0, -along[0]]
  const s = y.of("laneFlag")
  const wander = (t: number) => 0.09 * Math.sin(t * 0.35) + 0.05 * Math.sin(t * 0.9 + 2)
  const at = (t: number, q: number, h: number): P3 => add(add(add(a, along, t), side, q + wander(t)), UP, h)
  // Long stones down each side, worn round, their inner edge falling to the water.
  for (const e of [-1, 1]) for (let t = 0; t < L; ) {
    const long = Math.min(r(0.3, 0.8), L - t)
    const [q0, q1] = [e * (p.wide / 2 + r(-0.03, 0.03)), e * (p.wide / 2 + r(0.17, 0.3))]
    const lift = 0.014 + r(-0.006, 0.01)
    softStone(s, (u, v, h) => at(u, v, h + lift - 0.05 * Math.max(0, 1 - Math.abs(Math.abs(v) - p.wide / 2) / 0.07)), t, Math.min(q0, q1), t + long, Math.max(q0, q1), 0, grey(r(0.3, 0.56)), r, 0.2)
    t += long
  }
  // Its bed is small setts sunk side by side in black mud, and down them runs what is left of the rain.
  y.of("laneWet").sheet(Math.max(2, Math.round(L / 0.4)), 2, (u, v) => at(u * L, (v - 0.5) * p.wide * 1.1, 0.001), (u, v) => [u * L, v * p.wide], () => grey(0.3))
  const bed = r.fork("bed")
  for (let t = 0; t < L - 0.05; ) {
    const long = Math.min(bed(0.13, 0.27), L - t)
    const split = bed(-0.05, 0.05)
    for (const [q0, q1] of bed() < 0.2 ? [[-p.wide / 2, p.wide / 2]] : [[-p.wide / 2, split], [split, p.wide / 2]]) softStone(s, (u, v, h) => at(u, v, h + 0.006), t, q0, t + long, q1, bed(-0.004, 0.004), grey(bed(0.2, 0.42) * (p.running ? 1.5 : 1)), bed, 0.3)
    t += long
  }
  // `running` keeps a thread of water down it, broken by the setts, so each lamp lies along it in pieces.
  if (p.running) {
    const mid = (t: number) => p.wide * 0.16 * Math.sin(t * 0.8) + p.wide * 0.07 * Math.sin(t * 2.3 + 1)
    const reach = (t: number) => p.wide * (0.07 + 0.14 * lumps(t * 1.1, 5) + 0.09 * lumps(t * 6, 9))
    y.of("laneRill").sheet(Math.round(L / 0.05), 5, (u, v) => at(u * L, mid(u * L) + (v - 0.5) * 2 * reach(u * L), 0.012 + 0.009 * lumps(u * L * 7, v * 2.6 + 3) + 0.004 * lumps(u * L * 19, v * 5)), (u, v) => [u * L, v * p.wide * 0.6], (u, v) => grey(0.4 + 0.5 * lumps(u * L * 5, v * 3 + 7)))
    return y.pour()
  }
  // After rain it runs `full`, out over its stones in places, and shows light and dark along its length.
  const thin = (t: number) => p.wide * (p.full ? 0.1 + 0.42 * lumps(t * 0.8, 5) ** 2 + 0.16 * (lumps(t * 4, 9) - 0.3) : 0.05 + 0.2 * lumps(t * 0.8, 5) + 0.08 * lumps(t * 4, 9))
  y.of("lanePool").sheet(Math.max(2, Math.round(L / 0.12)), 1, (u, v) => at(u * L, 0.03 * Math.sin(u * L * 1.3) + (v - 0.5) * 2 * thin(u * L + v * 9), 0.0135), (u, v) => [u * L, v], (u, v) => (p.full ? grey(0.35 + 1.5 * lumps(u * L * 1.7 + v, 13) ** 2) : WHITE))
  y.pour()
})
// Rain standing in a low place: a ragged skin of water with a wet edge. `w` along x, `d` along z.
export const lanePool = defineBuilder(z.object({ w: size(12).default(1.6), d: size(12).default(1) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const seed = ctx.rand(0, 40)
  const rim = (a: number) => 0.62 + 0.62 * (lumps(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4 + seed) - 0.3) + 0.14 * lumps(Math.cos(a) * 5 + seed, Math.sin(a) * 5)
  y.of("lanePool").sheet(56, 3, (u, v) => { const a = u * TAU; const q = v * rim(a) * 0.5; return [Math.cos(a) * q * p.w, 0.013, Math.sin(a) * q * p.d] }, (u, v) => [u, v], () => WHITE)
  y.pour()
})
// Broad worn flags along the foot of the houses, one course deep, broken here and there. Runs along +x, the houses at -z.
export const laneKerb = defineBuilder(z.object({ length: size(200), deep: size(4).default(0.7), eyes: z.array(vec2).max(8).default([]) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("laneFlag")
  for (let x = -p.length / 2; x < p.length / 2; ) {
    const w = Math.min(r(0.5, 1.15), p.length / 2 - x)
    if (w > 0.12) {
      const [x0, x1, z1] = [x + 0.008, x + w - 0.01, p.deep * r(0.86, 1.05)]
      const h = 0.026 + r(-0.008, 0.012)
      const [t0, t1] = [r(-0.006, 0.006), r(-0.006, 0.006)]
      const c = grey(r(0.4, 0.86) * (0.7 + 0.5 * lumps(x * 0.5, 2)))
      const [o, u] = [r(0, 4), r(0, 4)]
      const k = 0.03
      const [a, b, e, g]: P3[] = [[x0 + k, h + t0, z1 - k], [x1 - k, h + t1, z1 - k], [x1 - k, h + t1, 0], [x0 + k, h + t0, 0]]
      s.quad(a, b, e, g, [o, u], [o + w, u], [o + w, u + z1], [o, u + z1], c)
      s.quad([x0, -0.03, z1], [x1, -0.03, z1], b, a, [o, u], [o + w, u], [o + w, u + 0.05], [o, u + 0.05], mul(c, 0.45), mul(c, 0.45), mul(c, 1.1), mul(c, 1.1))
      s.quad([x1, -0.03, z1], [x1, -0.03, 0], e, b, [o, u], [o + 0.5, u], [o + 0.5, u + 0.05], [o, u + 0.05], mul(c, 0.4), mul(c, 0.4), c, c)
      s.quad([x0, -0.03, 0], [x0, -0.03, z1], a, g, [o, u], [o + 0.5, u], [o + 0.5, u + 0.05], [o, u + 0.05], mul(c, 0.4), mul(c, 0.4), c, c)
    }
    x += w
  }
  y.pour()
})

// ── The waterfront ───────────────────────────────────────────────────────────
// A dead merchant's house on the quay: two storeys of stained stone under a slate roof, a moulded door standing ajar, one
// window with its glass out, and every light above boarded over. Its front is toward +z. `door`, `window` and `upper` say
// where each stands along it.
export const laneHideout = defineBuilder(z.object({ as: held, w: size(30).default(13), d: size(20).default(8), ground: size(6).default(3.4), h: size(20).default(7.2), door: num(-15, 15).default(1.2), window: num(-15, 15).default(-3.4), upper: z.array(num(-15, 15)).max(6).default([-4.4, 0.8, 4.4]), broken: num(0, 8).default(0), ajar: num(0, 90).default(38), tone: num(0.2, 2).default(1), roots: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const web = new Yard(seen(ctx))
  const r = ctx.rand
  const { w, d, ground: G, h: H, tone } = p
  const s = y.of("laneStone")
  const flat = y.of("laneAshlar")
  const oak = y.of("fairTimber")
  const iron = y.of("quayIron")
  const front: Face = { o: [0, 0, d / 2], right: X, out: Z }
  const door: Arch = { u: p.door, w: 1.6, foot: 0, spring: 1.75 }
  const low: Hole[] = [{ u: door.u, v: 0, w: door.w, h: 2.55, arch: door }, { u: p.window, v: 0.95, w: 1.5, h: 1.5 }]
  const high: Hole[] = p.upper.map((u) => ({ u, v: 0, w: 1.02, h: 0, arch: { u, w: 1.02, foot: 4.25, spring: 5.65 } }))
  const stops = (holes: Hole[]) => holes.flatMap((q) => (q.arch ? [q.arch.foot, q.arch.spring] : [q.v, q.v + q.h])).filter((v) => v > 0.1).sort((a, b) => a - b)
  laid(s, front, -w / 2, w / 2, 0, G, r, gaps(low), { high: [0.17, 0.34], long: [0.28, 0.8], shade: tone, soft: true, stops: stops(low) })
  // `broken` metres of the upper storey have come down at the -x end, in a ragged slope.
  const lost = p.broken
  const sound = -w / 2 + lost
  laid(s, { ...front, o: [0, 0, d / 2 - 0.06] }, sound, w / 2, G, H, r, gaps(high), { high: [0.17, 0.32], long: [0.28, 0.78], shade: tone * 0.94, soft: true, stops: stops(high) })
  // The sides and back, and big stones up the corners.
  for (const [f, L] of [[{ o: [w / 2, 0, 0], right: [0, 0, -1], out: X }, d / 2], [{ o: [-w / 2, 0, 0], right: Z, out: [-1, 0, 0] }, d / 2]] as [Face, number][]) laid(s, f, -L, L, 0, lost && f.out[0] < 0 ? G + 0.3 : H, r, [], { high: [0.2, 0.4], long: [0.35, 0.9], shade: tone * 0.9 })
  flat.quad([w / 2, 0, -d / 2], [sound, 0, -d / 2], [sound, H, -d / 2], [w / 2, H, -d / 2], [0, 0], [w, 0], [w, H], [0, H], grey(tone * 0.8))
  if (lost) {
    const q = r.fork("broken")
    const upper: Face = { ...front, o: [0, 0, d / 2 - 0.06] }
    // What still stands of the wall, a stone or two higher at each step toward the sound part.
    const ragged = Array.from({ length: 40 }, () => q(-0.42, 0.42) + (q() < 0.3 ? q(-0.5, 0.7) : 0))
    // No course hangs far out over the one below it.
    const cut: number[] = []
    for (const [i, off] of ragged.entries()) { const v = i * 0.21 + 0.1; cut.push(Math.max(-w / 2 + lost * Math.max(0, (v - 0.25) / (H - G - 0.3)) ** 0.62 + off * Math.min(1, v * 1.4), (cut[i - 1] ?? -w) - 0.09)) }
    const edge = (v: number) => cut[Math.min(39, Math.max(0, Math.floor((v - G) / 0.21)))]
    laid(s, upper, -w / 2, sound, G, H - 0.1, q, [(v) => (v < G + 0.25 ? null : [-w, Math.min(sound - 0.02, edge(v))])], { high: [0.16, 0.27], long: [0.2, 0.46], shade: tone * 0.92 })
    flat.quad([-w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], [-w / 2, G, -d / 2], [sound, G, -d / 2], [0, 0], [1, 0], [1, G], [0, G], grey(tone * 0.8))
    // The broken end of the sound part, the floor laid open, and rafters left leaning against the sky.
    laid(s, { o: [sound, 0, 0], right: Z, out: [-1, 0, 0] }, -d / 2, d / 2, G, H, q, [], { high: [0.2, 0.4], long: [0.35, 0.9], shade: tone * 0.7 })
    timber(flat, [sound + 0.14, G, d / 2 - 0.24], [sound + 0.14, H, d / 2 - 0.24], 0.26, 0.26, Z, grey(tone * 0.5), q, { back: true })
    flat.quad(on(upper, sound - 0.09, G, -0.04), on(upper, sound + 0.3, G, -0.04), on(upper, sound + 0.3, H - 0.12, -0.04), on(upper, sound - 0.09, H - 0.12, -0.04), [0, 0], [0.4, 0], [0.4, H - G], [0, H - G], grey(tone * 0.3))
    y.of("fairBoards").quad([-w / 2, G + 0.06, d / 2 - 0.1], [sound, G + 0.06, d / 2 - 0.1], [sound, G + 0.06, -d / 2], [-w / 2, G + 0.06, -d / 2], [0, 0], [lost, 0], [lost, d], [0, d], dye("#4a4038", 0.7))
    for (let i = 0; i < 7; i++) { const x = lerp(-w / 2 + 0.4, sound + 0.3, i / 6); const zed = q(-d / 2 + 0.6, d / 2 - 0.5); const tall = q(1.2, 4.2) * (0.5 + 0.5 * (i / 6)); timber(oak, [x, G - 0.1, zed], [x + q(-0.5, 0.9), G + tall, zed + q(-1.2, 0.8)], 0.13, 0.15, Z, grey(q(0.7, 1.1)), q, { back: true, hewn: true }) }
    for (let i = 0; i < 16; i++) { const [x, zed] = [q(-w / 2 + 0.2, sound), d / 2 - q(0.1, 0.9)]; const k = q(0.14, 0.34); block(s, { o: [x, 0, zed], right: unit([1, q(-0.2, 0.2), 0]), out: Z }, -k, G + 0.05, k, G + 0.05 + k * q(0.8, 1.5), k * 0.8, grey(tone * q(0.8, 1.2)), q, 0.03) }
  }
  for (const e of [-1, 1]) for (let v = 0, i = 0; v < (lost && e < 0 ? G + 0.1 : H - 0.2); v += 0.37, i++) { const L = i % 2 ? 0.6 : 0.36; const x = e * (w / 2 + 0.01); softStone(s, (a, b, q) => on(front, a, b, q), Math.min(x, x - e * L), v, Math.max(x, x - e * L), Math.min(H, v + 0.37), 0.032, mul(r.pick(SPLIT), tone * r(0.75, 1.1)), r) }
  // A stone course between the storeys that steps up over the window, a plinth, and a cornice under the eaves.
  moulding(s, front, -w / 2 - 0.05, w / 2 + 0.05, G - 0.1, 0.24, 0.17, grey(tone * 1.3))
  moulding(s, front, sound - 0.05, w / 2 + 0.05, H - 0.26, 0.3, 0.22, grey(tone * 1.2))
  for (const [a, b] of [[-w / 2, door.u - 1.25], [door.u + 1.25, w / 2]]) moulding(s, front, a, b, 0, 0.42, 0.12, grey(tone * 0.85))

  // The door: a ring of stones, a moulded inner order on shafts, and a hood over it on two stops.
  archway(s, front, door, r, { deep: 0.5, ring: 0.36, stones: 13, proud: 0.09, tone: tone * 1.25 })
  // Mortar behind the joints under the arch, or the sky shows through them.
  const soffit = (k: number, q: number): P3 => on(front, door.u - Math.cos((k / 13) * Math.PI) * 0.815, door.spring + Math.sin((k / 13) * Math.PI) * 0.815, q)
  for (let k = 0; k < 13; k++) flat.quad(soffit(k, -0.03), soffit(k, -0.5), soffit(k + 1, -0.5), soffit(k + 1, -0.03), [0, 0], [0, 0.5], [0.2, 0.5], [0.2, 0], grey(tone * 0.25))
  const round = (m: number, q: number) => Array.from({ length: 19 }, (_, k): P3 => { const a = (k / 18) * Math.PI; return on(front, door.u - Math.cos(a) * m, door.spring + Math.sin(a) * m, q) })
  for (const [m, q, thick, k] of [[0.8, -0.06, 0.065, 1.35], [0.72, -0.2, 0.05, 1.1], [1.24, 0.1, 0.075, 1.4]]) tube(s, round(m, q), thick, grey(tone * k), { sides: 7, across: Z })
  for (const e of [-1, 1]) {
    for (const [m, q, thick] of [[0.96, 0.13, 0.085], [0.72, -0.2, 0.05]]) turned(s, on(front, door.u + e * m, 0.1, q), [[thick * 1.7, 0], [thick * 1.7, 0.1], [thick * 1.15, 0.16], [thick * 1.4, 0.2], [thick, 0.25], [thick * 0.94, door.spring - 0.38], [thick * 1.3, door.spring - 0.34], [thick * 1.1, door.spring - 0.3], [thick * 1.9, door.spring - 0.12], [thick * 2, door.spring - 0.1]], (f) => grey(tone * (f < 0.2 ? 0.8 : 1.25)), { sides: 12 })
    block(s, front, door.u + e * 0.96 - 0.25, door.spring + 0.01, door.u + e * 0.96 + 0.25, door.spring + 0.09, 0.31, grey(tone * 1.35), r, 0.03)
    turned(s, on(front, door.u + e * 0.96, door.spring - 0.2, 0.13), [[0.1, 0], [0.125, 0.02], [0.1, 0.045], [0.11, 0.08], [0.16, 0.15], [0.215, 0.205], [0.2, 0.22]], grey(tone * 1.3), { sides: 14 })
    for (let k = 0; k < 7; k++) { const a = -0.5 + (k / 6) * (Math.PI + 1); const o: P3 = [Math.cos(a), 0, Math.sin(a)]; const c = on(front, door.u + e * 0.96, door.spring - 0.16, 0.13); tube(s, curve([add(c, o, 0.11), add(add(c, o, 0.15), UP, 0.09), add(add(c, o, 0.215), UP, 0.145), add(add(c, o, 0.22), UP, 0.1)], 8), [0.026, 0.02], grey(tone * r(1.3, 1.6)), { sides: 5 }) }
    block(s, front, door.u + e * 0.98 - 0.22, -0.05, door.u + e * 0.98 + 0.22, 0.12, 0.3, grey(tone), r)
    turned(s, on(front, door.u + e * 1.26, door.spring - 0.02, 0.12), ball(0.11), grey(tone * 1.3), { sides: 8 })
  }
  block(s, front, door.u - 1.05, -0.05, door.u + 1.05, 0.09, 0.42, grey(tone * 1.1), r, 0.03)
  s.quad(on(front, door.u - 1.05, 0.09, 0.4), on(front, door.u + 1.05, 0.09, 0.4), on(front, door.u + 1.05, 0.09, -1.2), on(front, door.u - 1.05, 0.09, -1.2), [0, 0], [2.1, 0], [2.1, 1.6], [0, 1.6], grey(tone * 1.2), grey(tone * 1.2), grey(0.2), grey(0.2))
  // What can be seen past it: a black passage, and the least light at its end.
  const hall = y.of("fairVoid")
  hall.quad(on(front, door.u - 0.85, 0, -1.6), on(front, door.u + 0.85, 0, -1.6), on(front, door.u + 0.85, 2.7, -1.6), on(front, door.u - 0.85, 2.7, -1.6), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
  for (const e of [-1, 1]) { const q = [on(front, door.u + e * 0.82, 0, -0.45), on(front, door.u + e * 0.82, 0, -1.6), on(front, door.u + e * 0.82, 2.7, -1.6), on(front, door.u + e * 0.82, 2.7, -0.45)]; const v = e < 0 ? q : [q[1], q[0], q[3], q[2]]; flat.quad(v[0], v[1], v[2], v[3], [0, 0], [1.2, 0], [1.2, 2.7], [0, 2.7], grey(0.25)) }
  const swing = (p.ajar * Math.PI) / 180
  const hinge = on(front, door.u + door.w / 2 - 0.03, 0, -0.42)
  const leaf: Face = { o: hinge, right: [Math.cos(swing), 0, Math.sin(swing)], out: [-Math.sin(swing), 0, Math.cos(swing)] }
  doorAt(y, leaf, { u: -door.w / 2, w: door.w - 0.05, foot: 0.08, spring: door.spring }, r, 2, dye(p.roots ? "#35281d" : "#2f262c", 1.1), 1, 0)
  // Its iron: two scrolls back to back about the keyhole, on a plate, and a ring under them.
  for (const e of [-1, 1]) for (const f of [-1, 1]) tube(iron, Array.from({ length: 24 }, (_, i): P3 => { const a = (i / 23) * 7.6; const q = 0.15 * (1 - i / 30); return on(leaf, -door.w / 2 + e * (0.13 + Math.sin(a) * q - 0.02), 1.52 + f * (0.17 + Math.cos(a) * q * 1.2), 0.062) }), 0.016, grey(1.5), { sides: 6 })
  timber(iron, on(leaf, -door.w / 2, 1.24, 0.05), on(leaf, -door.w / 2, 1.8, 0.05), 0.09, 0.02, leaf.out, grey(1.2), r)
  turned(iron, on(leaf, -door.w / 2, 1.52, 0.06), [[0.05, 0], [0.04, 0.03], [0.001, 0.045]], grey(1.6), { sides: 10, axis: leaf.out })

  // The window below: a cross of oak, one light still glazed, the rest black, under a slab of a lintel.
  const win = low[1]
  const [a, b] = [win.u - win.w / 2, win.u + win.w / 2]
  hall.quad(on(front, a, win.v, -0.5), on(front, b, win.v, -0.5), on(front, b, win.v + win.h, -0.5), on(front, a, win.v + win.h, -0.5), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
  for (const e of [-1, 1]) { const x = e < 0 ? a : b; const q = [on(front, x, win.v, 0.02), on(front, x, win.v, -0.5), on(front, x, win.v + win.h, -0.5), on(front, x, win.v + win.h, 0.02)]; const v = e < 0 ? q : [q[1], q[0], q[3], q[2]]; const [near, far] = [grey(tone), grey(tone * 0.3)]; s.quad(v[0], v[1], v[2], v[3], [0, 0], [0.5, 0], [0.5, win.h], [0, win.h], e < 0 ? near : far, e < 0 ? far : near, e < 0 ? far : near, e < 0 ? near : far) }
  s.quad(on(front, a, win.v, 0.02), on(front, b, win.v, 0.02), on(front, b, win.v, -0.5), on(front, a, win.v, -0.5), [0, 0], [win.w, 0], [win.w, 0.5], [0, 0.5], grey(tone * 1.2), grey(tone * 1.2), grey(tone * 0.4), grey(tone * 0.4))
  for (const x of [a + 0.05, win.u + 0.12, b - 0.05]) timber(oak, on(front, x, win.v, -0.18), on(front, x, win.v + win.h, -0.18), 0.1, 0.1, Z, grey(r(1.2, 1.6)), r, { hewn: true })
  for (const v of [win.v + 0.05, win.v + 0.92, win.v + win.h - 0.05]) timber(oak, on(front, a, v, -0.17), on(front, b, v, -0.17), 0.09, 0.09, Z, grey(r(1.2, 1.6)), r, { hewn: true })
  y.of("fairGlass").quad(on(front, a + 0.08, win.v + 0.97, -0.19), on(front, win.u + 0.08, win.v + 0.97, -0.19), on(front, win.u + 0.08, win.v + win.h - 0.08, -0.19), on(front, a + 0.08, win.v + win.h - 0.08, -0.19), [0, 0], [0.7, 0], [0.7, 0.45], [0, 0.45], [0.3, 0.7, 0.2])
  // A board let go at one end, and a rag of curtain.
  timber(y.of("fairBoards"), on(front, a - 0.15, win.v + 0.5, 0.06), on(front, b + 0.1, win.v + 0.1, 0.06), 0.17, 0.03, Z, dye("#5a4c40"), r)
  y.of("fairDrape").sheet(8, 8, (u, t) => on(front, win.u + 0.2 + u * 0.34 * (0.6 + 0.4 * t), win.v + win.h - 0.1 - (1 - t) * (0.8 + 0.25 * Math.sin(u * 9)), -0.3 + 0.03 * Math.sin(u * 14)), (u, t) => [u * 0.4, t], () => dye("#55504a", 0.8))
  block(s, front, a - 0.34, win.v + win.h, b + 0.34, win.v + win.h + 0.26, 0.14, grey(tone * 1.35), r, 0.04)
  moulding(s, front, a - 0.22, b + 0.22, win.v - 0.17, 0.17, 0.17, grey(tone * 1.2))

  // Above: round-headed lights long since boarded, each under a hood.
  for (const q of high) {
    const e = q.arch as Arch
    const up: Face = { ...front, o: [0, 0, d / 2 - 0.06] }
    archway(s, up, e, r, { deep: 0.3, ring: 0.24, stones: 9, proud: 0.06, tone: tone * 1.2 })
    tube(s, Array.from({ length: 13 }, (_, k): P3 => { const t = (k / 12) * Math.PI; return on(up, e.u - Math.cos(t) * 0.82, e.spring + Math.sin(t) * 0.86, 0.07) }), 0.06, grey(tone * 1.3), { sides: 6, across: Z })
    moulding(s, up, e.u - 0.75, e.u + 0.75, e.foot - 0.16, 0.16, 0.16, grey(tone * 1.2))
    hall.quad(on(up, e.u - 0.95, e.foot - 0.1, -0.28), on(up, e.u + 0.95, e.foot - 0.1, -0.28), on(up, e.u + 0.95, Math.min(H - 0.1, e.spring + 1), -0.28), on(up, e.u - 0.95, Math.min(H - 0.1, e.spring + 1), -0.28), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    for (let i = 0; i < 5; i++) { const x = -0.41 + i * 0.205; if (r() < 0.14) continue; const top = e.spring + Math.sqrt(Math.max(0, 0.26 - x * x)); timber(y.of("fairBoards"), on(up, e.u + x, e.foot + (r() < 0.3 ? r(0.1, 0.5) : 0), -0.16), on(up, e.u + x + r(-0.02, 0.02), top - (r() < 0.3 ? r(0.1, 0.4) : 0), -0.16), 0.185, 0.03, Z, dye("#5c5148", r(0.7, 1.2)), r) }
    for (const v of [0.4, 1.25]) timber(y.of("fairBoards"), on(up, e.u - 0.62, e.foot + v + r(-0.1, 0.1), 0.03), on(up, e.u + 0.62, e.foot + v + r(-0.1, 0.1), 0.03), 0.15, 0.03, Z, dye("#665a4e", r(0.7, 1.1)), r)
  }

  // Slates, their eaves over the front, and what is left of a gutter hanging across it.
  const [over, rise] = [0.45, 2.6]
  const run = Math.hypot(d / 2 + over, (rise * (d / 2 + over)) / (d / 2))
  const [slant, fall] = [(d / 2 + over) / run, (rise * (d / 2 + over)) / (d / 2) / run]
  for (const e of [1, -1]) slates(y.of("laneSlate"), [lost / 2, H + rise + 0.05, 0], [-e, 0, 0], [0, -fall, e * slant], w - lost + 0.5, run, r, e > 0 ? 2 : 0, 0.95 * tone)
  crest(y.of("laneSlate"), [sound - 0.25, H + rise + 0.08, 0], [w / 2 + 0.25, H + rise + 0.08, 0], r, 0.8 * tone)
  for (const e of [-1, 1]) { const x = e < 0 ? sound : w / 2; flat.tri([x, H, e * d / 2], [x, H, -e * d / 2], [x, H + rise, 0], [0, 0], [d, 0], [d / 2, rise], grey(tone * 0.9)) }
  for (let x = sound + 0.2; x < w / 2; x += 0.55) timber(oak, [x, H + 0.02, d / 2 - 0.1], [x, H - 0.25, d / 2 + over - 0.05], 0.11, 0.14, X, grey(0.9), r, { back: true })
  for (const x of lost ? [w * 0.24] : [-w * 0.32, w * 0.24]) { block(s, { o: [x, 0, -0.55], right: X, out: Z }, -0.45, H + 1.2, 0.45, H + rise + 1.15, 0.05, grey(tone), r); timber(flat, [x, H + 0.8, -0.9], [x, H + rise + 1.15, -0.9], 0.9, 0.7, Z, grey(tone * 0.9), r, { back: true }); for (const e of [-1, 1]) turned(y.of("fairPot"), [x + e * 0.22, H + rise + 1.15, -0.85], [[0.14, 0], [0.12, 0.1], [0.1, 0.42], [0.13, 0.5], [0.08, 0.5]], dye("#6e4c3a", 0.8), { sides: 9 }) }
  tube(iron, [on(front, w / 2 - 0.5, H - 0.1, 0.3), on(front, w / 2 - 0.62, H - 0.9, 0.24), on(front, p.window + 1.9, 3.75, 0.2), on(front, p.window + 1.6, 2.8, 0.16)].reverse(), 0.035, grey(1.5), { sides: 7 })
  // Wet weather has fed a fringe of weed from the ledges.
  for (const [u0, u1, v] of [[-w / 2, -w / 2 + 2.4, G + 0.16], [door.u + 1.5, door.u + 3.4, G + 0.14], [-2.2, -0.4, G + 0.14]]) trailing(y, front, u0, u1, v, 0.5, 0.2, 150, r)
  // And from the ivy a few roots have crept down the stones below it, thin and curling, a tangle here and one alone there.
  if (p.roots) {
    const q = r.fork("roots")
    const twig = web.of("laneTwig")
    const creep = (u: number, v: number, long: number, thick: number, depth: number) => {
      const path: P3[] = []
      let [x, h, a] = [u, v, q(-0.5, 0.5)]
      const [k, swing] = [q(0, 90), q(0.7, 1.5)]
      const n = Math.max(6, Math.round(long / 0.035))
      for (let i = 0; i < n; i++) {
        path.push(on(front, x, h, 0.012 + 0.1 * Math.exp(-i * 0.35) + 0.018 * lump(i * 0.31 + k, 5)))
        a = a * 0.86 + (lump(i * 0.42 + k, 3) - 0.5) * swing
        x += Math.sin(a) * 0.035
        h -= Math.cos(a) * 0.035
        if (depth < 2 && i > 3 && q() < 0.09) creep(x, h, long * q(0.25, 0.55), thick * 0.65, depth + 1)
      }
      tube(twig, path, (g) => thick * (1 - 0.75 * g), grey(q(0.5, 1.5)), { sides: 4, caps: false })
    }
    for (const [u, v, n, long] of [[door.u + 1.75, G - 0.06, 7, 1.15], [door.u + 2.25, G - 0.06, 5, 0.8], [door.u + 3.6, G - 0.06, 2, 0.5], [-w / 2 + 1.5, G - 0.06, 4, 0.7], [door.u + 2.9, H - 0.3, 4, 0.8]]) for (let i = 0; i < n; i++) creep(u + q(-0.24, 0.24), v, long * q(0.4, 1), q(0.0035, 0.0065), 0)
  }
  y.pour()
  web.pour()
})

// An old harbour tower: a tall drum with a corbelled head, broken battlements and bare flagstaffs, a lower wall beside it.
export const laneTower = defineBuilder(z.object({ as: held, r: size(12).default(3.4), h: size(60).default(21), staffs: num(0, 8).default(5), flag: hexed.optional(), wall: z.boolean().default(true), tone: num(0.2, 2).default(1), cut: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const { r: R, h: H, tone } = p
  const flat = y.of("laneAshlar")
  const s = y.of("laneStone")
  const head = H * 0.78
  turned(flat, [0, 0, 0], [[R * 1.12, 0], [R * 1.04, H * 0.1], [R, H * 0.14], [R, H * 0.44], [R * 1.05, H * 0.445], [R * 1.05, H * 0.46], [R * 0.97, H * 0.47], [R * 0.95, head], [R * 1.2, head + H * 0.05], [R * 1.22, H - 0.9], [R * 1.27, H - 0.85], [R * 1.27, H - 0.6], [R * 1.2, H - 0.55], [R * 1.2, H], [R * 1.05, H], [R * 1.05, H - 1]], (f) => grey(tone * (p.cut ? 0.22 : 0.7 + 0.35 * f)), { sides: 36 })
  const box = (a: number, q: number, v: number, w: number, h: number, t: number, k = 1) => { const out: P3 = [Math.cos(a), 0, Math.sin(a)]; const o: P3 = [out[0] * q, v, out[2] * q]; timber(s, o, add(o, UP, h), w, t, out, grey(tone * k * r(0.8, 1.2)), r, { back: true }) }
  const n = 14
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const down = i > 3 && i < 7; if (r() < 0.86) box(a, R * 1.13, H - 0.02, R * r(0.32, 0.42), down ? r(0.15, 0.6) : r(0.8, 1.7), R * 0.16); box(a + 0.1, R * 1.06, head - 0.35, 0.34, 0.9, R * 0.28, 0.8) }
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.5; const v = H * [0.24, 0.56, 0.86][i % 3]; const out: P3 = [Math.cos(a), 0, Math.sin(a)]; const q = R * [1, 0.95, 1.2][i % 3] + (p.cut ? 0.1 : 0.03); const f: Face = { o: mul(out, q), right: [out[2], 0, -out[0]], out }; const w = i % 3 === 2 ? 1.1 : 0.85; y.of("fairVoid").quad(on(f, -w / 2, v - 0.8), on(f, w / 2, v - 0.8), on(f, w / 2, v + 1.7), on(f, -w / 2, v + 1.7), [0, 0], [1, 0], [1, 1], [0, 1], WHITE); for (let k = 0; k < 7; k++) { const t = ((k + 0.5) / 7) * Math.PI; const c = on(f, -Math.cos(t) * (w / 2 + 0.1), v + 1.55 + Math.sin(t) * (w / 2 + 0.05)); timber(s, c, add(c, UP, 0.24), 0.26, 0.2, out, grey(tone * 1.2), r, { back: true }) } }
  for (let i = 0; i < p.staffs; i++) { const a = i * 2.3 + 0.4; const o: P3 = [Math.cos(a) * R * 1.12, H + 0.6, Math.sin(a) * R * 1.12]; const tall = r(2.4, 5); tube(y.of("quayIron"), [o, add(o, [0.05, tall, 0.04])], [0.05, 0.02], grey(1), { sides: 5 }); if (p.flag) { const cloth = dye(p.flag, 1.2); y.of("laneLeaf").sheet(10, 3, (u, v) => add(o, [0.05 + u * 1.9, tall - 0.95 + v * 0.95 * (1 - 0.55 * u) - 0.2 * u, 0.16 * Math.sin(u * 7) * u]), (u, v) => [u, v], (u) => mul(cloth, 0.85 + 0.3 * Math.sin(u * 7 + 1))) } }
  if (p.wall) {
    const f: Face = { o: [R + 3.4, 0, R * 0.4], right: X, out: Z }
    for (const [g, u0, u1] of [[f, -4, 4], [{ o: [R + 3.4, 0, -R * 0.4], right: [-1, 0, 0], out: [0, 0, -1] }, -4, 4], [{ o: [R + 7.4, 0, 0], right: [0, 0, -1], out: X }, -R * 0.4, R * 0.4]] as [Face, number, number][]) flat.quad(on(g, u0, 0), on(g, u1, 0), on(g, u1, H * 0.46), on(g, u0, H * 0.46), [0, 0], [u1 - u0, 0], [u1 - u0, H * 0.46], [0, H * 0.46], grey(tone * (p.cut ? 0.22 : 0.8)))
    for (let u = -3.6; u < 4; u += 1.2) { const o = on(f, u, H * 0.46, -0.3); timber(s, o, add(o, UP, r(0.7, 1.1)), 0.7, 0.5, Z, grey(tone * r(0.7, 1.1)), r, { back: true }) }
  }
  // Its courses, so it reads as cut stone from down the street: every block its own tone and a dark joint about it, loops
  // for bowmen, and a light or two where the watch sits.
  if (p.cut) {
    const q = r.fork("cut")
    const dark = y.of("fairVoid")
    const lamp = y.of("laneSlit")
    const PROFILE: P2[] = [[1.12, 0], [1.04, 0.1], [1, 0.14], [1, 0.44], [1.05, 0.445], [1.05, 0.46], [0.97, 0.47], [0.95, 0.78], [1.2, 0.83], [1.22, 1]]
    const girth = (v: number) => { const i = Math.max(1, PROFILE.findIndex(([, at]) => at >= v / H)); const [[a, from], [b, to]] = [PROFILE[i - 1], PROFILE[i]]; return R * lerp(a, b, Math.min(1, (v / H - from) / Math.max(1e-4, to - from))) + 0.035 }
    const wash = (x: number, v: number) => 0.62 + 0.75 * lumps(x * 0.5 + 3, v * 0.28, 7)
    for (let v = 0; v < H - 1.1; v += 0.31) {
      const n = Math.round((TAU * girth(v)) / 0.62)
      const turn = q(0, 1)
      for (let i = 0; i < n; i++) {
        const [a0, a1] = [((i + turn + 0.035) / n) * TAU, ((i + turn + 0.965) / n) * TAU]
        const at = (a: number, h: number): P3 => [Math.cos(a) * girth(h), h, Math.sin(a) * girth(h)]
        s.quad(at(a1, v + 0.03), at(a0, v + 0.03), at(a0, v + 0.285), at(a1, v + 0.285), [0, v], [0.9, v], [0.9, v + 0.41], [0, v + 0.41], grey(tone * q(1, 3.2) * wash(a0 * R, v)))
      }
    }
    const loop = (f: Face, u: number, v: number, w: number, h: number, lit: boolean) => {
      dark.quad(on(f, u - w / 2, v), on(f, u + w / 2, v), on(f, u + w / 2, v + h), on(f, u - w / 2, v + h), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
      // The light sits back in a tall slot, low and uneven, and lies a little on the stones about.
      if (lit) {
        const [lo, hi, m] = [v + h * 0.6, v + h - 0.2, w * 0.27]
        lamp.quad(on(f, u - m, lo, 0.012), on(f, u + m, lo, 0.012), on(f, u + m, hi, 0.012), on(f, u - m, hi, 0.012), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
        for (let k = 0; k < 6; k++) { const [a, c] = [(k / 6) * Math.PI, ((k + 1) / 6) * Math.PI]; lamp.tri(on(f, u, hi, 0.012), on(f, u + Math.cos(a) * m, hi + Math.sin(a) * m, 0.012), on(f, u + Math.cos(c) * m, hi + Math.sin(c) * m, 0.012), [0, 0], [1, 0], [1, 1], WHITE) }
        for (const g of [0.3, 0.62]) tube(y.of("quayIron"), [on(f, u - m, lerp(lo, hi, g), 0.02), on(f, u + m, lerp(lo, hi, g) + 0.02, 0.02)], () => 0.018, grey(0.6), { sides: 4, caps: false })
        card ??= new PlaneGeometry(1, 1)
        const c = on(f, u, (lo + hi) / 2, 0.2)
        ctx.b.add(card, ctx.mat("laneHalo"), M4(c[0], c[1], c[2], Math.atan2(f.out[0], f.out[2]), 1.3, 1.5, 1), { uv: "keep", skipSight: true })
      }
      for (const e of [-1, 1]) for (let k = 0; k < Math.round(h / 0.34); k++) { const o = on(f, u + e * (w / 2 + 0.11), v + k * 0.34, 0.01); timber(s, o, add(o, UP, 0.31), k % 2 ? 0.2 : 0.27, 0.1, f.out, grey(tone * q(0.95, 1.4)), q, { back: true }) }
      const o = on(f, u - w / 2 - 0.2, v + h + 0.09, 0.02)
      timber(s, o, add(o, f.right, w + 0.4), 0.2, 0.12, f.out, grey(tone * 1.4), q, { back: true })
    }
    for (const [a, v, lit] of [[1.12, 0.6, true], [1.44, 0.5, false], [1.9, 0.52, false], [1.5, 0.7, false], [0.5, 0.56, false], [2.6, 0.66, false], [4.2, 0.55, false]] as [number, number, boolean][]) { const out: P3 = [Math.cos(a), 0, Math.sin(a)]; loop({ o: mul(out, girth(v * H) + 0.04), right: [out[2], 0, -out[0]], out }, 0, v * H, lit ? 0.4 : 0.26, lit ? 2.4 : 1.7, lit) }
    if (p.wall) {
      const f: Face = { o: [R + 3.4, 0, R * 0.4], right: X, out: Z }
      const T = H * 0.46
      for (let v = 0; v < T - 0.1; v += 0.29) for (let u = -4 - q(0, 0.5); u < 4; ) { const to = u + q(0.38, 0.78); const [a, b] = [Math.max(-4, u + 0.025), Math.min(4, to - 0.025)]; if (b > a) s.quad(on(f, a, v + 0.025, 0.03), on(f, b, v + 0.025, 0.03), on(f, b, Math.min(T, v + 0.27), 0.03), on(f, a, Math.min(T, v + 0.27), 0.03), [a, v], [b, v], [b, v + 0.4], [a, v + 0.4], grey(tone * q(0.9, 3) * wash(u + 9, v))); u = to }
      // The walk along the top stands out on a row of little arches.
      timber(flat, on(f, -4, T - 0.45, 0.1), on(f, 4, T - 0.45, 0.1), 0.86, 0.34, Z, grey(tone * 0.3), q, { back: true })
      for (let v = T - 0.86; v < T - 0.05; v += 0.29) for (let u = -4 - q(0, 0.4); u < 4; ) { const to = u + q(0.34, 0.7); const [a, b] = [Math.max(-4, u + 0.02), Math.min(4, to - 0.02)]; if (b > a) s.quad(on(f, a, v + 0.02, 0.285), on(f, b, v + 0.02, 0.285), on(f, b, v + 0.27, 0.285), on(f, a, v + 0.27, 0.285), [a, v], [b, v], [b, v + 0.27], [a, v + 0.27], grey(tone * q(1, 2.8))); u = to }
      for (let i = 0; i < 9; i++) {
        const u = -3.56 + i * 0.89
        dark.quad(on(f, u - 0.27, T - 2.1, 0.045), on(f, u + 0.27, T - 2.1, 0.045), on(f, u + 0.27, T - 1.14, 0.045), on(f, u - 0.27, T - 1.14, 0.045), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
        for (let k = 0; k < 8; k++) { const [a, b] = [(k / 8) * Math.PI, ((k + 1) / 8) * Math.PI]; dark.tri(on(f, u, T - 1.15, 0.045), on(f, u + Math.cos(a) * 0.27, T - 1.15 + Math.sin(a) * 0.25, 0.045), on(f, u + Math.cos(b) * 0.27, T - 1.15 + Math.sin(b) * 0.25, 0.045), [0, 0], [1, 0], [1, 1], WHITE) }
        const o = on(f, u + 0.445, T - 2.2, 0.12)
        timber(s, o, add(o, UP, 1.35), 0.3, 0.2, Z, grey(tone * q(1.5, 2.6)), q, { back: true })
      }
      for (let u = -3.6; u < 4; u += 1.2) for (let k = 0; k < 2; k++) for (const e of [-1, 1]) { const [a, b, v] = [u + (e < 0 ? -0.33 : 0.03 + q(-0.08, 0.08)), u + (e < 0 ? -0.02 : 0.33), T + 0.03 + k * 0.3]; s.quad(on(f, a, v, -0.035), on(f, b, v, -0.035), on(f, b, v + 0.27, -0.035), on(f, a, v + 0.27, -0.035), [a, v], [b, v], [b, v + 0.27], [a, v + 0.27], grey(tone * q(1, 2.6))) }
      for (let u = -3.6; u < 4; u += 1.2) dark.quad(on(f, u - 0.09, T + 0.1, -0.025), on(f, u + 0.09, T + 0.1, -0.025), on(f, u + 0.09, T + 0.62, -0.025), on(f, u - 0.09, T + 0.62, -0.025), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
      for (const [u, v, w, h, lit] of [[-2.9, 3.4, 0.36, 3, false], [-0.6, 3.3, 0.36, 3.1, false], [2.05, 3.3, 0.4, 3, true], [3.2, 3.2, 0.28, 2.2, false]] as [number, number, number, number, boolean][]) loop({ ...f, o: add(f.o, Z, 0.05) }, u, v, w, h, lit)
    }
  }
  y.pour()
})

// How wide a pointed light stands open at a height.
const pointed = (e: Arch) => (v: number): P2 | null => {
  if (v < e.foot - 0.01 || v > e.spring + e.w * 0.866) return null
  const a = v <= e.spring ? e.w / 2 : Math.sqrt(Math.max(0, e.w * e.w - (v - e.spring) ** 2)) - e.w / 2
  return [e.u - a, e.u + a]
}
// Where stones go that are only drawn for their chances, so every one after them comes out as it did before.
const NOWHERE = new Proxy({}, { get: () => () => undefined }) as unknown as Soup
// A tall pointed light: two leaves of slanting stone boards either side of a mullion, in a moulded surround with a hood.
function louvres(y: Yard, s: Soup, f: Face, e: Arch, tone: number, r: Rand) {
  const wide = e.w
  // Two arcs, each struck from the other side's foot, meet at the head.
  const edge = (q: number, more = 0): P2 => { const a = q * (Math.PI / 3); return [wide / 2 - (wide + more) * (1 - Math.cos(a)) + more, (wide + more) * Math.sin(a)] }
  const half = (v: number) => (v <= e.spring ? wide / 2 : Math.max(0, Math.sqrt(Math.max(0, wide * wide - (v - e.spring) ** 2)) - wide / 2))
  const top = e.spring + wide * 0.866
  const dark = y.of("fairVoid")
  dark.quad(on(f, e.u - wide, e.foot, -0.62), on(f, e.u + wide, e.foot, -0.62), on(f, e.u + wide, top, -0.62), on(f, e.u - wide, top, -0.62), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
  // What the square hole leaves beside the arcs is walled up.
  for (const g of [-1, 1]) for (let i = 0; i < 8; i++) {
    const [[a0, b0], [a1, b1]] = [edge(i / 8), edge((i + 1) / 8)]
    s.quad(on(f, e.u + g * a0, e.spring + b0, 0.02), on(f, e.u + g * (wide / 2 + 0.1), e.spring + b0, 0.02), on(f, e.u + g * (wide / 2 + 0.1), e.spring + b1, 0.02), on(f, e.u + g * a1, e.spring + b1, 0.02), [a0, b0], [wide, b0], [wide, b1], [a1, b1], grey(tone * 0.95))
  }
  for (const g of [-1, 1]) {
    for (let v = e.foot + 0.16; v < top - 0.3; v += 0.42) { const a = half(v + 0.2); if (a > 0.3) timber(s, on(f, e.u + g * 0.12, v, -0.2), on(f, e.u + g * (a - 0.06), v, -0.2), 0.3, 0.07, unit(add(f.out, UP, 0.9)), grey(tone * r(0.5, 0.68)), r, { back: true }) }
    timber(s, on(f, e.u + g * (wide / 2 - 0.05), e.foot, 0), on(f, e.u + g * (wide / 2 - 0.05), e.spring, 0), 0.16, 0.34, f.out, grey(tone * 1.35), r, { back: true })
    for (const [more, q, k, thick] of [[0.02, 0, 1.35, 0.16], [0.3, 0.2, 2.1, 0.26]] as const) for (let i = 0; i < 7; i++) { const [[a0, b0], [a1, b1]] = [edge(i / 7, more), edge((i + 1) / 7, more)]; timber(s, on(f, e.u + g * a0, e.spring + b0, q), on(f, e.u + g * a1, e.spring + b1, q), thick, 0.3, f.out, grey(tone * k * r(0.85, 1.12)), r, { back: true }) }
    for (let v = e.foot; v < e.spring - 0.1; v += 0.62) block(s, f, Math.min(e.u + g * (wide / 2 + 0.02), e.u + g * (wide / 2 + 0.42)), v, Math.max(e.u + g * (wide / 2 + 0.02), e.u + g * (wide / 2 + 0.42)), Math.min(e.spring, v + 0.61), 0.16, grey(tone * r(1.05, 1.5)), r, 0.04)
  }
  timber(s, on(f, e.u, e.foot, -0.08), on(f, e.u, top - 0.2, -0.08), 0.2, 0.28, f.out, grey(tone * 1.4), r, { back: true })
  block(s, f, e.u - wide / 2 - 0.55, e.foot - 0.4, e.u + wide / 2 + 0.55, e.foot, 0.38, grey(tone * 1.4), r)
}
// An old square keep standing over the roofs: rough courses, tall belfry lights, and a crown that has lost half its teeth.
// `louvred` gives it a belfry’s pointed lights, and small arches under its crown.
export const laneKeep = defineBuilder(z.object({ as: held, w: size(30).default(9), h: size(80).default(27), teeth: z.number().int().min(3).max(16).default(6), tone: num(0.1, 2).default(1), recess: z.boolean().default(false), louvred: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const { w, h: H, tone } = p
  const [stone, flat, half] = [y.of("laneStone"), y.of("laneAshlar"), w / 2]
  const s = stone
  const faces: Face[] = [{ o: [0, 0, half], right: X, out: Z }, { o: [half, 0, 0], right: [0, 0, -1], out: X }, { o: [-half, 0, 0], right: Z, out: [-1, 0, 0] }, { o: [0, 0, -half], right: [-1, 0, 0], out: [0, 0, -1] }]
  const [low, foot, spring, wide] = [H * 0.32, H * 0.6, H * 0.78, w * 0.17]
  // Its crown stands out over the walls on corbels.
  const [crown, out, proud] = [H - 2.3, 0.55, 0.24]
  for (const [i, f] of faces.entries()) {
    // `recess`: one deep arch up the middle of the wall, as over a gate, and a pair of small lights either side of it.
    const holes: Hole[] = p.recess
      ? [{ u: -w * 0.16, v: H * 0.4, w: w * 0.27, h: H * 0.38, arch: { u: -w * 0.16, w: w * 0.27, foot: H * 0.4, spring: H * 0.7 } }, { u: w * 0.24, v: H * 0.62, w: wide * 0.6, h: H * 0.13, arch: { u: w * 0.24, w: wide * 0.6, foot: H * 0.62, spring: H * 0.72 } }]
      : [-1, 1].map((e) => ({ u: e * w * 0.19, v: foot, w: wide, h: spring + (p.louvred ? wide * 0.87 : wide / 2) - foot, arch: { u: e * w * 0.19, w: wide, foot, spring } }))
    flat.quad(on(f, -half, 0), on(f, half, 0), on(f, half, low), on(f, -half, low), [0, 0], [w, 0], [w, low], [0, low], grey(tone * 0.7))
    const courses = { high: [0.45, 0.75], long: [0.7, 1.7], shade: tone, stops: holes.flatMap((q) => [q.v, (q.arch as Arch).spring]).sort((a, b) => a - b) } as const satisfies Parameters<typeof laid>[8]
    laid(p.louvred ? NOWHERE : s, f, -half, half, low, H, r, gaps(holes), courses)
    if (p.louvred) laid(s, f, -half, half, low, H, r.fork(`courses-${i}`), holes.map((q) => pointed(q.arch as Arch)), courses)
    for (const q of holes) {
      const e = q.arch as Arch
      const deep = p.recess && q.w > wide ? 1.3 : 0.7
      const back = p.recess && q.w > wide ? flat : y.of("fairVoid")
      const dim = p.recess && q.w > wide ? grey(tone * 0.36) : WHITE
      back.quad(on(f, q.u - q.w, e.foot, -deep), on(f, q.u + q.w, e.foot, -deep), on(f, q.u + q.w, e.spring + q.w, -deep), on(f, q.u - q.w, e.spring + q.w, -deep), [0, 0], [q.w * 2, 0], [q.w * 2, H * 0.4], [0, H * 0.4], dim)
      if (p.louvred) louvres(y, stone, f, e, tone, r.fork(`louvres-${i}-${e.u > 0}`))
      const s = p.louvred ? NOWHERE : stone
      archway(s, f, e, r, { deep, ring: 0.42, stones: 11, proud: 0.16, tone: tone * 1.25 })
      if (p.recess && q.w > wide) {
        // A shaft up the back of it with a carved figure's niche at its head, and a hood over the arch.
        timber(s, on(f, e.u, e.foot, -deep + 0.3), on(f, e.u, e.spring - 0.6, -deep + 0.3), 0.9, 0.6, f.out, grey(tone * 0.95), r, { back: true })
        turned(s, on(f, e.u, e.spring - 0.6, -deep + 0.5), [[0.62, 0], [0.5, 0.3], [0.34, 1.1], [0.4, 1.7], [0.2, 2], [0.24, 2.3], [0.001, 2.6]], grey(tone * 1.15), { sides: 9 })
      } else {
        timber(s, on(f, q.u, e.foot, -0.3), on(f, q.u, e.spring + q.w * 0.4, -0.3), 0.24, 0.3, f.out, grey(tone * 1.1), r, { back: true })
        for (let k = 1; k < 5; k++) timber(s, on(f, q.u - q.w / 2, lerp(e.foot, e.spring, k / 5), -0.35), on(f, q.u + q.w / 2, lerp(e.foot, e.spring, k / 5), -0.35), 0.2, 0.2, f.out, grey(tone * 0.8), r, { back: true })
      }
      block(s, f, q.u - q.w / 2 - 0.5, e.foot - 0.4, q.u + q.w / 2 + 0.5, e.foot, 0.35, grey(tone * 1.2), r)
    }
    // Clasping piers at the corners. Those of the front and the back run on round them, so no corner is left open.
    const end = half + (i === 0 || i === 3 ? proud : 0)
    for (const e of [-1, 1]) for (let v = low, k = 0; v < crown; v += 0.7, k++) { const inner = half - (k % 2 ? 1.25 : 0.95); block(s, f, Math.min(e * end, e * inner), v, Math.max(e * end, e * inner), Math.min(crown, v + 0.7), proud, grey(tone * r(0.8, 1.25)), r, 0.05) }
    for (const v of [low, H * (p.recess ? 0.36 : 0.55)]) moulding(s, f, -half - 0.25, half + 0.25, v, 0.55, 0.45, grey(tone * 1.2))
    // Corbels, two courses of parapet on them, and teeth, some gone.
    const over = half + (i === 0 || i === 3 ? out : 0)
    const corbels = Math.round(w / 1.15)
    for (let k = 0; k <= corbels; k++) { const u = -half + 0.2 + (k * (w - 0.4)) / corbels; block(s, f, u - 0.2, crown - 0.95, u + 0.2, crown - 0.4, out * 0.55, grey(tone * r(0.8, 1.1)), r, 0.04); block(s, f, u - 0.24, crown - 0.42, u + 0.24, crown + 0.02, out * 0.95, grey(tone * r(0.9, 1.2)), r, 0.04) }
    // Small arches spring from corbel to corbel, black beneath.
    if (p.louvred) for (let k = 0; k < corbels; k++) {
      const [u0, u1] = [-half + 0.44 + (k * (w - 0.4)) / corbels, -half - 0.04 + ((k + 1) * (w - 0.4)) / corbels]
      const [mid, wing] = [(u0 + u1) / 2, (u1 - u0) / 2]
      for (let i = 0; i < 6; i++) {
        const [a0, a1] = [(i / 6) * Math.PI, ((i + 1) / 6) * Math.PI]
        const under = (a: number, q: number) => on(f, mid - Math.cos(a) * wing, crown - 0.42 + Math.sin(a) * wing * 0.9, q)
        const over = (a: number, q: number) => on(f, mid - Math.cos(a) * wing, crown + 0.06, q)
        s.quad(under(a0, out), under(a1, out), over(a1, out), over(a0, out), [0, 0], [0.2, 0], [0.2, 0.3], [0, 0.3], grey(tone * 1.15))
        s.quad(under(a0, 0), under(a1, 0), under(a1, out), under(a0, out), [0, 0], [0.2, 0], [0.2, 0.5], [0, 0.5], grey(tone * 0.25))
      }
    }
    for (const [v, tall] of [[crown, 1.2], [crown + 1.2, 1.1]]) for (let u = -over; u < over - 0.1; ) { const long = over - u < 2.4 ? over - u : r(1.1, 1.9); block(s, f, u, v, u + long, v + tall, out, grey(tone * r(0.75, 1.2)), r, 0.06); u += long }
    s.quad(on(f, -over, crown, 0), on(f, over, crown, 0), on(f, over, crown, out), on(f, -over, crown, out), [0, 0], [2 * over, 0], [2 * over, out], [0, out], grey(tone * 0.3))
    s.quad(on(f, -over, H, out), on(f, over, H, out), on(f, over, H, -0.4), on(f, -over, H, -0.4), [0, 0], [2 * over, 0], [2 * over, 1], [0, 1], grey(tone * 1.05))
    const n = p.teeth
    const pitch = (2 * over) / n
    for (let k = 0; k < n; k++) {
      const lost = r() < 0.13
      const o = on(f, -over + pitch * (k + 0.5), H - 0.05, out - 0.42)
      const tall = lost ? r(0.3, 0.7) : p.recess ? r(1.5, 1.85) : r(1.15, 1.6)
      timber(s, o, add(o, UP, tall), pitch * (p.recess ? r(0.58, 0.66) : r(0.68, 0.78)), 0.72, f.out, grey(tone * r(0.8, 1.2)), r, { back: true, hewn: true })
      if (!lost) timber(s, on(f, -over + pitch * (k + 0.5) - pitch * 0.35, H + tall - 0.02, out - 0.42), on(f, -over + pitch * (k + 0.5) + pitch * 0.35, H + tall - 0.02, out - 0.42), 0.18, 0.9, f.out, grey(tone * r(1, 1.3)), r, { back: true, hewn: true })
    }
  }
  flat.quad([-half, H - 0.3, half], [half, H - 0.3, half], [half, H - 0.3, -half], [-half, H - 0.3, -half], [0, 0], [w, 0], [w, w], [0, w], grey(tone * 0.5))
  y.pour()
})

// What lies about a dead quay: `stones` a heap of fallen blocks, `scrap` boards stacked and slid, `weeds` dry stalks in the
// joints, `twigs` a bare bush.
export const laneScrap = defineBuilder(z.object({ as: held, kind: z.enum(["stones", "scrap", "weeds", "twigs", "litter", "leaves"]).default("stones"), size: num(0.1, 4).default(1), count: z.number().int().min(1).max(400).optional() }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const k = p.size
  if (p.kind === "stones") for (let i = 0; i < (p.count ?? 16); i++) {
    const [a, q] = [r(0, TAU), r(0, 1) ** 0.7 * k]
    const h = r(0.1, 0.24) * Math.sqrt(k)
    const tall = Math.max(0, 1 - q / k) * k * 0.42 * r(0.3, 1)
    const t = r(0, TAU)
    const L = r(0.16, 0.42) * Math.sqrt(k)
    const o: P3 = [Math.cos(a) * q, tall + h * 0.45, Math.sin(a) * q]
    const d: P3 = [Math.cos(t) * L, r(-0.3, 0.3) * L, Math.sin(t) * L]
    timber(y.of("laneStone"), sub(o, d), add(o, d), r(0.16, 0.36) * Math.sqrt(k), h, unit([r(-0.25, 0.25), 1, r(-0.25, 0.25)]), grey(r(0.55, 1.15)), r, { back: true, hewn: true })
  }
  if (p.kind === "scrap") for (let i = 0; i < (p.count ?? 14); i++) {
    const L = k * r(0.7, 1.5)
    const t = i < 9 ? r(-0.12, 0.12) : r(-0.8, 0.8)
    const [x, h] = [r(-0.18, 0.18) * k, 0.03 + Math.floor(i / 3) * 0.062]
    const zed = ((i % 3) - 1) * 0.27 * k + r(-0.05, 0.05)
    const [c, e] = [Math.cos(t) * L, Math.sin(t) * L]
    timber(y.of(i % 4 ? "quayBoard" : "fairBoards"), [x - c, h + (i < 9 ? 0 : r(0, 0.1)), zed - e], [x + c, h + (i < 9 ? 0 : r(-0.05, 0.25)), zed + e], r(0.16, 0.25), 0.05, UP, dye("#6f655a", r(0.6, 1.2)), r, { back: true })
  }
  if (p.kind === "weeds") for (let i = 0; i < (p.count ?? 60); i++) {
    const [a, q] = [r(0, TAU), r(0, 1) ** 0.6 * k]
    const o: P3 = [Math.cos(a) * q, 0, Math.sin(a) * q * 0.5]
    const small = k < 0.5 ? k * 1.4 : 1
    const [L, t, bend] = [r(0.12, 0.42) * small, r(0, TAU), r(0.1, 0.5) / Math.sqrt(small)]
    const d: P3 = [Math.cos(t), 0, Math.sin(t)]
    const tone = dye(r.pick(["#5a5436", "#6e6440", "#4a4a2e", "#7a6c4a"]), r(0.5, 1.1))
    const s = y.of("laneLeaf")
    const side: P3 = [-d[2] * 0.007 * Math.sqrt(small), 0, d[0] * 0.007 * Math.sqrt(small)]
    const [m, e] = [add(add(o, UP, L * 0.55), d, L * bend * 0.3), add(add(o, UP, L), d, L * bend)]
    s.quad(sub(o, side), add(o, side), add(m, side, 0.8), sub(m, side), [0, 0], [0.02, 0], [0.02, 0.2], [0, 0.2], mul(tone, 0.5), mul(tone, 0.5), tone, tone)
    s.tri(sub(m, side), add(m, side, 0.8), e, [0, 0], [0.02, 0], [0.01, 0.2], tone)
  }
  // Straw off the carts and last year's leaves, blown flat along a wall.
  if (p.kind === "litter" || p.kind === "leaves") for (let i = 0; i < (p.count ?? 160); i++) {
    const s = y.of("laneLeaf")
    const [a, t] = [r(0, TAU), r(0, TAU)]
    // It lies in drifts, thickest in the middle of each.
    const g = Math.floor(r(0, 9))
    const heart: P2 = [(lump(g * 3.1, k * 7) - 0.5) * 1.8 * k, (lump(g * 5.7, k * 3) - 0.5) * 0.5 * k]
    const q = r(0, 1) ** 1.3 * 0.42 * k
    const o: P3 = [heart[0] + Math.cos(a) * q, r(0.013, 0.026), heart[1] + Math.sin(a) * q * 0.45]
    const d: P3 = [Math.cos(t), 0, Math.sin(t)]
    const w: P3 = [-d[2], 0, d[0]]
    if (p.kind === "leaves" ? i % 5 !== 3 : i % 110 === 7) {
      // One dry leaf, curled up at its edges.
      const [L, hue] = [p.kind === "leaves" ? r(0.03, 0.075) : r(0.07, 0.13), dye(r.pick(["#c08a4c", "#b07a3e", "#cfa262", "#94693c"]), r(0.9, 1.5))]
      const rim: [number, number, number][] = [[0, 0, 0.004], [0.3, 0.34, 0.03], [0.62, 0.26, 0.022], [1, 0, 0.034], [0.62, -0.26, 0.03], [0.3, -0.34, 0.018]]
      const pt = ([x, z0, h]: [number, number, number]): P3 => add(add(add(o, d, x * L), w, z0 * L * 1.3), UP, h * r(0.4, 1.2))
      const [ring, heart] = [rim.map(pt), add(o, d, L * 0.5)]
      for (let j = 0; j < 6; j++) s.tri(heart, ring[(j + 1) % 6], ring[j], [0.02, 0.02], [0.04, 0], [0, 0], mul(hue, j < 3 ? 1 : 0.8))
      continue
    }
    const [L, thin, hue] = [r(0.07, 0.26), r(0.0016, 0.0034), dye(r.pick(["#8a6d42", "#a3834f", "#bd9d68", "#5f4a2e"]), r(0.55, 1.2))]
    const e = add(add(o, d, L), UP, r(-0.006, 0.02))
    s.quad(sub(o, mul(w, thin)), add(o, w, thin), add(e, w, thin), sub(e, mul(w, thin)), [0, 0], [0.01, 0], [0.01, 0.1], [0, 0.1], hue)
  }
  if (p.kind === "twigs") {
    const s = y.of("laneTwig")
    const grow = (o: P3, d: P3, L: number, thick: number, left: number) => {
      const pts = [o]
      let [at, way] = [o, d]
      for (let i = 0; i < 4; i++) { way = unit(add(way, [r(-0.35, 0.35), r(-0.12, 0.2), r(-0.35, 0.35)])); at = add(at, way, L / 4); pts.push(at); if (left > 0 && i > 0 && r() < 0.75) grow(at, unit(add(way, [r(-0.9, 0.9), r(-0.1, 0.5), r(-0.9, 0.9)])), L * r(0.4, 0.65), thick * 0.55, left - 1) }
      tube(s, pts, [thick, thick * 0.35], grey(r(0.6, 1.1)), { sides: 4, caps: false })
    }
    for (let i = 0; i < (p.count ?? 7); i++) { const a = r(0, TAU); grow([Math.cos(a) * 0.12 * k, 0, Math.sin(a) * 0.12 * k], unit([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]), r(0.6, 1.2) * k, 0.014, 2) }
  }
  y.pour()
})

// ── The great square ─────────────────────────────────────────────────────────
// Mortar behind an arch's stones, all the way in, so no daylight shows between two of them.
function lined(y: Yard, f: Face, a: Arch, deep: number) {
  const s = y.of("laneStone")
  const at = (k: number, q: number): P3 => on(f, a.u - Math.cos((k / 24) * Math.PI) * (a.w / 2 + 0.06), a.spring + Math.sin((k / 24) * Math.PI) * (a.w / 2 + 0.06), q)
  for (let k = 0; k < 24; k++) {
    const [c, e, g, h] = [at(k, 0.02), at(k, -deep - 0.06), at(k + 1, -deep - 0.06), at(k + 1, 0.02)]
    s.quad(c, e, g, h, [0, 0], [deep, 0], [deep, 0.1], [0, 0.1], grey(0.14))
    s.quad(h, g, e, c, [0, 0], [deep, 0], [deep, 0.1], [0, 0.1], grey(0.05))
  }
  // A lining under the arch, stone by stone, over the ends of the wall's courses where they stand proud of the curve. They
  // reach furthest at its crown.
  const R = a.w / 2
  const under = (k: number, q: number, d: number): P3 => { const g = (k / 13) * Math.PI; const D = d ? d + 0.05 * Math.sin(g) ** 8 : 0; return on(f, a.u - Math.cos(g) * (R - D), a.spring + Math.sin(g) * (R - D), q) }
  for (let k = 0; k < 13; k++) {
    const g = 0.94 + 0.1 * Math.sin(k * 5.3)
    const c = (m: number): P3 => [g * m, g * m * 0.88, g * m * 0.7]
    const [k0, k1] = [k + 0.03, k + 0.97]
    s.quad(under(k0, 0.1, 0.045), under(k0, -deep, 0.045), under(k1, -deep, 0.045), under(k1, 0.1, 0.045), [k, 0], [k, deep], [k + 0.4, deep], [k + 0.4, 0], c(0.6), c(0.3), c(0.3), c(0.6))
    s.quad(under(k0, 0.1, 0.045), under(k1, 0.1, 0.045), under(k1, 0.1, 0), under(k0, 0.1, 0), [k, 0], [k + 0.4, 0], [k + 0.4, 0.05], [k, 0.05], c(0.86))
    s.quad(under(k + 0.95, 0.09, 0.04), under(k + 0.95, -deep, 0.04), under(k + 1.05, -deep, 0.04), under(k + 1.05, 0.09, 0.04), [0, 0], [0, deep], [0.04, deep], [0.04, 0], grey(0.14))
  }
}
// Nails in rows down a great door, and a frame round its head.
function studded(y: Yard, f: Face, a: Arch, deep: number, shine = 1) {
  lined(y, f, a, deep)
  const [R, iron, wood] = [a.w / 2, y.of("quayIron"), y.of("fairBoards")]
  const rim = (k: number, d: number): P3 => on(f, a.u - Math.cos((k / 24) * Math.PI) * (R - d), a.spring + Math.sin((k / 24) * Math.PI) * (R - d), -deep + 0.075)
  for (let k = 0; k < 24; k++) wood.quad(rim(k, 0.085), rim(k + 1, 0.085), rim(k + 1, -0.02), rim(k, -0.02), [0, k * 0.1], [0, k * 0.1 + 0.1], [0.1, k * 0.1 + 0.1], [0.1, k * 0.1], dye("#3a271b", 1.1))
  const n = Math.max(3, Math.round(a.w / 0.19))
  for (let i = 0; i < n; i++) for (let v = a.foot + 0.22; v < a.spring + R; v += 0.31) {
    const x = -R + ((i + 0.5) * a.w) / n
    if (v > a.spring + Math.sqrt(Math.max(0, R * R - x * x)) - 0.14) continue
    turned(iron, on(f, a.u + x + 0.014 * Math.sin(i * 7.1 + v * 31), v + 0.018 * Math.sin(i * 3.7 + v * 17), -deep + 0.034), [[0.021, 0], [0.017, 0.01], [0.001, 0.016]], grey(shine * (1.9 + 0.7 * Math.sin(i * 5 + v * 9))), { sides: 7, axis: f.out })
  }
}
// The great house's old balcony, its front `q` out from the middle of the house: a thick moulded slab on four square-cut
// scroll brackets, and turned stone balusters between panelled posts, a ball on each of the end ones.
function oldBalcony(y: Yard, G: number, q: number, tone: number, r: Rand, scrolled: boolean) {
  const s = y.of("laneCarved")
  const [B, out] = [5.6, 1.28]
  const hue = (k: number) => grey(tone * (k > 0.8 ? k * k : k * 0.9))
  // The wall below the rail, where the rain splashes.
  for (const e of [-1, 1]) { const [a, b] = [Math.min(e * 1.24, (e * B) / 2), Math.max(e * 1.24, (e * B) / 2)]; s.quad([a, G, q + 0.034], [b, G, q + 0.034], [b, G + 0.62, q + 0.034], [a, G + 0.62, q + 0.034], [0, 0], [1.6, 0], [1.6, 0.62], [0, 0.62], hue(0.16), hue(0.16), hue(0.34), hue(0.34)) }
  moulding(s, { o: [0, G - 0.26, q + out], right: X, out: Z }, -B / 2, B / 2, 0, 0.26, 0.07, hue(1.12))
  for (const e of [-1, 1]) moulding(s, { o: [e * (B / 2), G - 0.26, q + out / 2], right: e > 0 ? [0, 0, -1] : Z, out: [e, 0, 0] }, -out / 2, out / 2, 0, 0.26, 0.07, hue(1.06))
  s.quad([-B / 2, G, q + out], [B / 2, G, q + out], [B / 2, G, q - 0.4], [-B / 2, G, q - 0.4], [0, 0], [B, 0], [B, out], [0, out], hue(0.9))
  s.quad([-B / 2 - 0.01, G - 0.264, q - 0.02], [B / 2 + 0.01, G - 0.264, q - 0.02], [B / 2 + 0.01, G - 0.264, q + out + 0.02], [-B / 2 - 0.01, G - 0.264, q + out + 0.02], [0, 0], [B, 0], [B, out], [0, out], hue(0.3))
  const warm = (k: number): P3 => { const c = hue(k); return [c[0] * 1.3, c[1] * 1.17, c[2] * 1] }
  // A bracket is one block, cut square and scooped down its face, with a cap on its head. A `scrolled` one is worked round,
  // and curls over at the top.
  if (scrolled) for (const x of [-2.45, -1.62, 1.62, 2.45]) {
    const high = G - 0.26
    tube(s, [[x, high - 0.96, q - 0.08], [x, high - 0.92, q + 0.1], [x, high - 0.77, q + 0.33], [x, high - 0.57, q + 0.57], [x, high - 0.37, q + 0.8], [x, high - 0.21, q + 0.96], [x, high - 0.12, q + 1.06]], (f): P2 => [lerp(0.122, 0.182, f ** 1.15), lerp(0.122, 0.142, f)], (f, a) => warm((0.52 + 0.24 * f) * (0.84 + 0.16 * Math.cos(a))), { sides: 22, across: X })
    // Its curl. `ear` is how far a ring of it reaches for the point of its shell.
    const curl: [number, number, number, number][] = [[0.001, -0.206, 0, 0.62], [0.05, -0.2, 0.1, 0.56], [0.1, -0.194, 0.5, 0.66], [0.15, -0.206, 1, 0.84], [0.152, -0.188, 0.8, 0.82], [0.145, -0.155, 0.25, 0.6], [0.142, -0.1, 0, 0.72], [0.142, 0.1, 0, 0.72], [0.145, 0.155, 0.25, 0.6], [0.152, 0.188, 0.8, 0.82], [0.15, 0.206, 1, 0.84], [0.1, 0.194, 0.5, 0.66], [0.05, 0.2, 0.1, 0.56], [0.001, 0.206, 0, 0.62]]
    s.sheet(30, 13, (u, v) => { const [r0, dx, ear] = curl[Math.round(v * 13)]; const a = u * Math.PI * 2; const R = r0 + ear * 0.085 * Math.max(0, Math.sin(a - 0.2)) ** 5; return [x + dx * 0.93, high - 0.12 + Math.sin(a) * R, q + 1.05 - Math.cos(a) * R] }, (u, v) => [u, v * 0.6], (u, v) => { const [, , ear, k] = curl[Math.round(v * 13)]; return warm(k * (1 - 0.22 * Math.min(1, ear * 1.6) * (0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 13)))) })
  }
  else for (const x of [-2.45, -1.62, 1.62, 2.45]) {
    const [w, high] = [0.135, G - 0.26]
    const line: P2[] = [[1.09, -0.17], [1.08, -0.25], [1.0, -0.34], [0.85, -0.47], [0.69, -0.61], [0.54, -0.75], [0.42, -0.87], [0.34, -0.96], [0.31, -1.04], [0.25, -1.1], [0.02, -1.12]]
    let run = 0
    for (let i = 0; i + 1 < line.length; i++) {
      const [[a, b], [c, e]] = [line[i], line[i + 1]]
      const L = Math.hypot(c - a, e - b)
      const k = 1.5 - 0.3 * (i / line.length)
      for (const [u0, u1, dip, m] of [[-w, -w + 0.034, 0, 1.16], [-w + 0.034, w - 0.034, 0.024, 0.8], [w - 0.034, w, 0, 1.16]]) s.quad([x + u0, high + e, q + c - dip], [x + u1, high + e, q + c - dip], [x + u1, high + b, q + a - dip], [x + u0, high + b, q + a - dip], [u0, run + L], [u1, run + L], [u1, run], [u0, run], hue(k * m))
      for (const g of [-1, 1]) {
        const v: [P3, P3, P3, P3] = [[x + g * w, high + e, q], [x + g * w, high + e, q + c], [x + g * w, high + b, q + a], [x + g * w, high + b, q]]
        const uv: [P2, P2, P2, P2] = [[0, e], [c, e], [a, b], [0, b]]
        if (g < 0) s.quad(v[0], v[1], v[2], v[3], uv[0], uv[1], uv[2], uv[3], hue(k * 0.74))
        else s.quad(v[1], v[0], v[3], v[2], uv[1], uv[0], uv[3], uv[2], hue(k * 0.74))
      }
      run += L
    }
    timber(s, [x - w - 0.035, high - 0.055, q + 0.6], [x + w + 0.035, high - 0.055, q + 0.6], 1.2, 0.11, UP, hue(1.5), r, { back: true, wander: 0 })
    timber(s, [x - w - 0.012, high - 0.145, q + 0.572], [x + w + 0.012, high - 0.145, q + 0.572], 1.144, 0.07, UP, hue(1.3), r, { back: true, wander: 0 })
  }
  const turning: P2[] = [[0.052, 0], [0.066, 0.012], [0.066, 0.026], [0.042, 0.042], [0.045, 0.058], [0.064, 0.1], [0.078, 0.155], [0.081, 0.2], [0.073, 0.265], [0.056, 0.34], [0.041, 0.42], [0.037, 0.475], [0.056, 0.492], [0.058, 0.51], [0.04, 0.524], [0.054, 0.552]]
  const groove = [0.8, 1, 0.9, 0.56, 0.7, 0.96, 1.02, 1.04, 1.03, 1, 0.92, 0.74, 1, 0.96, 0.6, 0.9]
  const rail = (a: P3, b: P3) => {
    const n = Math.max(2, Math.round(Math.hypot(...sub(b, a)) / 0.25))
    for (let i = 0; i < n; i++) {
      const [o, k] = [lerp3(a, b, (i + 0.5) / n), r(1, 1.14)]
      timber(s, add(o, UP, 0.045), add(o, UP, 0.105), 0.145, 0.145, Z, hue(k), r, { back: true })
      turned(s, add(o, UP, 0.1), turning, (f) => hue(k * groove[Math.round(f * (turning.length - 1))]), { sides: 14 })
      timber(s, add(o, UP, 0.65), add(o, UP, 0.71), 0.14, 0.14, Z, hue(k), r, { back: true })
    }
    timber(s, add(a, UP, 0.02), add(b, UP, 0.02), 0.2, 0.055, UP, hue(1.02), r, { back: true, wander: 0 })
    timber(s, add(a, UP, 0.735), add(b, UP, 0.735), 0.17, 0.05, UP, hue(0.7), r, { back: true, wander: 0 })
    timber(s, add(a, UP, 0.805), add(b, UP, 0.805), 0.25, 0.092, UP, hue(1.12), r, { back: true, wander: 0 })
  }
  const [zed, half] = [q + out - 0.17, B / 2 - 0.17]
  const posts: P3[] = [[-half, G, zed], [-half / 3, G, zed], [half / 3, G, zed], [half, G, zed]]
  for (const c of posts) {
    timber(s, c, add(c, UP, 0.9), 0.24, 0.24, Z, hue(0.74), r, { back: true, wander: 0 })
    // The panel in its face is sunk, so the frame stands out round it.
    const f: Face = { o: [c[0], G, zed + 0.128], right: X, out: Z }
    for (const e of [-1, 1]) timber(s, on(f, e * 0.105, 0, 0), on(f, e * 0.105, 0.9, 0), 0.05, 0.035, Z, hue(1.08), r, { wander: 0 })
    for (const [v, k] of [[0.055, 0.11], [0.845, 0.11]]) timber(s, on(f, -0.08, v, 0), on(f, 0.08, v, 0), k, 0.034, Z, hue(1.06), r, { wander: 0 })
    timber(s, add(c, UP, 0.885), add(c, UP, 0.925), 0.29, 0.29, Z, hue(0.86), r, { back: true, wander: 0 })
    timber(s, add(c, UP, 0.92), add(c, UP, 0.985), 0.34, 0.34, Z, hue(1.16), r, { back: true, wander: 0 })
    if (Math.abs(c[0]) > 1) turned(s, add(c, UP, 0.98), [[0.09, 0], [0.095, 0.022], [0.056, 0.05], [0.056, 0.066], [0.1, 0.09], [0.138, 0.135], [0.156, 0.195], [0.156, 0.245], [0.137, 0.305], [0.098, 0.352], [0.045, 0.38], [0.001, 0.386]], (g) => hue([0.9, 1, 0.6, 0.66, 0.84, 0.92, 0.98, 1.02, 1.06, 1.1, 1.12, 1.12][Math.round(g * 11)]), { sides: 22 })
  }
  for (let i = 0; i < 3; i++) rail(add(posts[i], X, 0.13), add(posts[i + 1], X, -0.13))
  for (const e of [-1, 1]) rail([e * half, G, q], [e * half, G, zed - 0.13])
}
// The house at the head of the square: rusticated below, smooth above, a carved door up three steps with a balcony over it
// on great corbels, tall windows under hoods, a cornice, and dormers in a hipped roof. `h` is its eaves, `floor` the
// balcony's. Its front is toward +z.
export const laneHall = defineBuilder(z.object({ as: held, w: size(40).default(12), d: size(20).default(10), h: size(30).default(11.2), floor: size(10).default(4.24), middle: z.boolean().default(true), steps: z.array(vec2).max(5).default([]), tone: num(0.2, 2).default(1), aged: z.boolean().default(false), velvet: hexed.default("#8c1d1d"), scrolled: z.boolean().default(false)}).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const web = new Yard(seen(ctx))
  const r = ctx.rand
  const { w, d, h: H, floor: G, tone } = p
  const s = y.of("laneStone")
  const flat = y.of("laneAshlar")
  // `aged`: its trim has gone the colour of the wall, and the balcony is older and browner than either.
  const pale = (k: number): P3 => (p.aged ? mul([0.8, 0.755, 0.68], tone * k) : grey(tone * k))
  const front: Face = { o: [0, 0, d / 2], right: X, out: Z }
  const bays = Math.max(3, Math.round(w / 2.4) | 1)
  const bay = w / bays
  const mids = Array.from({ length: bays }, (_, i) => -w / 2 + bay * (i + 0.5))
  const door: Arch = { u: 0, w: 1.9, foot: 0.48, spring: 2.45 }
  const inMiddle = (u: number) => p.middle && Math.abs(u) < bay * 0.6
  const low: Hole[] = mids.map((u) => (inMiddle(u) ? { u: 0, v: 0, w: door.w, h: 3.4, arch: door } : { u, v: 1.35, w: 1, h: 1.55 }))
  const upper = (v: number, tall: number) => mids.map((u): Hole => (inMiddle(u) && v < G + 1.5 ? { u: 0, v: G, w: 1.7, h: 2.75, arch: { u: 0, w: 1.7, foot: G, spring: G + 1.95 } } : { u, v, w: 1.12, h: tall }))
  const mid = G + (H - G) * 0.54
  const [first, second] = [upper(G + 0.75, 1.95), upper(mid + 0.6, 1.5)]
  const stops = (holes: Hole[]) => holes.flatMap((q) => (q.arch ? [q.arch.foot, q.arch.spring] : [q.v, q.v + q.h])).filter((v) => v > 0.1).sort((a, b) => a - b)
  // Below, big blocks with deep joints. Above, fine ones.
  coursed(s, front, -w / 2, w / 2, 0, G - 0.24, r, gaps(low), { high: [0.38, 0.5], long: [0.7, 1.3], shade: tone * (p.scrolled ? 0.76 : 0.92), stops: stops(low) })
  const back: Face = { ...front, o: [0, 0, d / 2 - 0.08] }
  coursed(s, back, -w / 2, w / 2, G - 0.24, mid, r, gaps(first), { high: [0.26, 0.36], long: [0.45, 0.95], shade: tone * 1.06, stops: stops(first) })
  coursed(s, back, -w / 2, w / 2, mid, H, r, gaps(second), { high: [0.26, 0.36], long: [0.45, 0.95], shade: tone * 1.06, stops: stops(second) })
  for (const [f, L] of [[{ o: [w / 2, 0, 0], right: [0, 0, -1], out: X }, d / 2], [{ o: [-w / 2, 0, 0], right: Z, out: [-1, 0, 0] }, d / 2], [{ o: [0, 0, -d / 2], right: [-1, 0, 0], out: [0, 0, -1] }, w / 2]] as [Face, number][]) flat.quad(on(f, -L, 0), on(f, L, 0), on(f, L, H), on(f, -L, H), [0, 0], [2 * L, 0], [2 * L, H], [0, H], grey(tone * 0.8), grey(tone * 0.8), grey(tone), grey(tone))
  moulding(s, front, -w / 2 - 0.1, w / 2 + 0.1, 0, 0.46, 0.14, grey(tone * 0.9))
  moulding(s, front, -w / 2 - 0.08, w / 2 + 0.08, G - 0.3, 0.32, 0.24, pale(1.3))
  moulding(s, front, -w / 2 - 0.08, w / 2 + 0.08, mid - 0.1, 0.24, 0.16, pale(1.25))
  for (const e of [-1, 1]) for (let v = 0.46, i = 0; v < H - 0.5; v += 0.42, i++) { const L = i % 2 ? 0.75 : 0.48; const x = e * (w / 2 + 0.01); block(s, front, Math.min(x, x - e * L), v + 0.012, Math.max(x, x - e * L), Math.min(H - 0.5, v + 0.42) - 0.012, 0.06, pale(r(1.05, 1.35)), r, 0.04) }
  // A deep cornice on small brackets.
  moulding(s, front, -w / 2 - 0.3, w / 2 + 0.3, H - 0.4, 0.5, 0.55, pale(1.3))
  for (let u = -w / 2 + 0.2; u < w / 2; u += 0.62) block(s, back, u, H - 0.72, u + 0.24, H - 0.36, 0.42, pale(r(1, 1.25)), r)
  // Windows: a moulded frame, a sill, and a hood that is pointed or curved by turns.
  const dressed = (q: Hole, i: number, hood: boolean) => {
    lightAt(y, back, q, r, 2, { lit: false, stone: true })
    block(s, back, q.u - q.w / 2 - 0.34, q.v - 0.3, q.u + q.w / 2 + 0.34, q.v - 0.14, 0.26, pale(1.3), r)
    for (const e of [-1, 1]) block(s, back, q.u + e * (q.w / 2 + 0.2) - 0.1, q.v - 0.62, q.u + e * (q.w / 2 + 0.2) + 0.1, q.v - 0.3, 0.2, pale(1.2), r)
    if (!hood) return
    const v = q.v + q.h + 0.24
    moulding(s, back, q.u - q.w / 2 - 0.36, q.u + q.w / 2 + 0.36, v, 0.16, 0.26, pale(1.3))
    const top = Array.from({ length: 13 }, (_, k): P2 => { const t = k / 12; const u = lerp(-1, 1, t) * (q.w / 2 + 0.34); return [q.u + u, v + 0.17 + (i % 2 ? 0.42 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) : 0.44 * (1 - Math.abs(2 * t - 1)))] })
    for (let k = 0; k < 12; k++) s.quad(on(back, top[k][0], v + 0.15, 0.1), on(back, top[k + 1][0], v + 0.15, 0.1), on(back, ...top[k + 1], 0.1), on(back, ...top[k], 0.1), [k * 0.12, 0], [k * 0.12 + 0.12, 0], [k * 0.12 + 0.12, 0.4], [k * 0.12, 0.4], grey(tone * 0.9))
    tube(s, top.map(([a, b]) => on(back, a, b, 0.17)), 0.085, pale(1.35), { sides: 6 })
  }
  low.forEach((q) => { if (!q.arch) { lightAt(y, front, q, r, 2, { lit: false, stone: true }); for (let i = 0; i < 5; i++) turned(y.of("quayIron"), on(front, q.u - q.w / 2 + (q.w * (i + 0.5)) / 5, q.v, 0.02), [[0.014, 0], [0.014, q.h]], grey(1), { sides: 5 }) } })
  first.forEach((q, i) => { if (!q.arch) dressed(q, i, true) })
  second.forEach((q, i) => dressed(q, i, false))
  if (p.middle) {
    // The door, its ring of stones between half columns, and a shield over it.
    archway(s, front, door, r, { deep: 0.6, ring: 0.42, stones: 13, proud: 0.12, tone: tone * 1.2 })
    doorAt(y, front, door, r, 2, p.scrolled ? dye("#5e3f2b", 1.52) : dye("#5b3c28", 1.4), 2, 0.55, p.scrolled)
    if (p.aged) studded(y, front, door, 0.55, p.scrolled ? 0.62 : 1)
    s.quad(on(front, -1.05, 0.48, 0.3), on(front, 1.05, 0.48, 0.3), on(front, 1.05, 0.48, -0.7), on(front, -1.05, 0.48, -0.7), [0, 0], [2.1, 0], [2.1, 1], [0, 1], grey(tone * 1.1))
    for (const e of [-1, 1]) turned(s, on(front, e * 1.62, 0.46, 0.2), [[0.24, 0], [0.24, 0.16], [0.19, 0.22], [0.21, 0.28], [0.165, 0.36], [0.17, 1.4], [0.145, 2.5], [0.18, 2.56], [0.15, 2.62], [0.24, 2.86], [0.26, 2.96]], (_f, a) => grey(tone * (1.2 + 0.12 * Math.sin(a * TAU * 12))), { sides: 24 })
    // Three steps up to it, worn in the middle.
    p.steps.forEach(([wide, deep], i) => {
      const v = i * 0.16
      const n = Math.round(wide / 0.9)
      for (let k = 0; k < n; k++) { const [a, b] = [-wide / 2 + (k / n) * wide, -wide / 2 + ((k + 1) / n) * wide]; const c = grey(tone * r(0.95, 1.25)); block(s, { o: [0, v, d / 2 + deep], right: X, out: Z }, a + 0.004, -0.02, b - 0.004, 0.155, 0, c, r); const wear = 0.012 * Math.max(0, 1 - ((a + b) / wide) ** 2); s.quad(on(front, a, v + 0.16, deep), on(front, b, v + 0.16, deep), on(front, b, v + 0.16 - wear * 0.2, 0), on(front, a, v + 0.16 - wear * 0.2, 0), [a, 0], [b, 0], [b, deep], [a, deep], c) }
      for (const e of [-1, 1]) block(s, { o: [e * (wide / 2), v, d / 2 + deep / 2], right: e > 0 ? [0, 0, -1] : Z, out: [e, 0, 0] }, -deep / 2, -0.02, deep / 2, 0.155, 0, grey(tone), r)
    })
    // The balcony: a moulded slab on four scrolled corbels, a balustrade between square posts, and the tall window behind.
    if (p.aged) oldBalcony(y, G, d / 2, tone, r, p.scrolled)
    else {
      const [B, out] = [5.6, 1.28]
      const slab: Face = { o: [0, G - 0.26, d / 2 + out], right: X, out: Z }
      moulding(s, slab, -B / 2, B / 2, 0, 0.26, 0.07, grey(tone * 1.35))
      for (const e of [-1, 1]) moulding(s, { o: [e * (B / 2), G - 0.26, d / 2 + out / 2], right: e > 0 ? [0, 0, -1] : Z, out: [e, 0, 0] }, -out / 2, out / 2, 0, 0.26, 0.07, grey(tone * 1.3))
      s.quad([-B / 2, G, d / 2 + out], [B / 2, G, d / 2 + out], [B / 2, G, d / 2 - 0.4], [-B / 2, G, d / 2 - 0.4], [0, 0], [B, 0], [B, out], [0, out], grey(tone * 1.1))
      s.quad([-B / 2, G - 0.26, d / 2], [B / 2, G - 0.26, d / 2], [B / 2, G - 0.26, d / 2 + out], [-B / 2, G - 0.26, d / 2 + out], [0, 0], [B, 0], [B, out], [0, out], grey(tone * 0.4))
      for (const x of [-2.45, -1.62, 1.62, 2.45]) {
        const roll = Array.from({ length: 15 }, (_, i): P3 => { const t = i / 14; return [x, G - 0.3 - 0.85 * t ** 0.8, d / 2 + (out - 0.16) * (1 - t) ** 1.3 + 0.12] })
        tube(s, roll, (t) => [0.15, 0.17 + 0.05 * Math.sin(t * 9)], (t) => grey(tone * (1.25 - 0.3 * t)), { sides: 10, across: X })
        turned(s, add(roll[0], [-0.17, -0.06, 0]), [[0.02, 0], [0.18, 0.01], [0.13, 0.05], [0.13, 0.29], [0.18, 0.33], [0.02, 0.34]], grey(tone * 1.3), { sides: 14, axis: X })
      }
      const rail = (a: P3, b: P3) => {
        const L = Math.hypot(...sub(b, a))
        const n = Math.max(2, Math.round(L / 0.24))
        const along = unit(sub(b, a))
        const over = unit(cross(along, UP))
        for (let i = 0; i < n; i++) turned(s, lerp3(a, b, (i + 0.5) / n), [[0.075, 0], [0.075, 0.06], [0.04, 0.1], [0.08, 0.26], [0.075, 0.36], [0.035, 0.56], [0.06, 0.62], [0.075, 0.66], [0.075, 0.72]], grey(tone * r(1.1, 1.3)), { sides: 9 })
        timber(s, add(a, UP, 0.8), add(b, UP, 0.8), 0.24, 0.15, UP, grey(tone * 1.35), r, { back: true })
        timber(s, add(a, UP, 0.7), add(b, UP, 0.7), 0.16, 0.06, UP, grey(tone * 1.1), r, { back: true })
        void over
      }
      const [zed, half] = [d / 2 + out - 0.17, B / 2 - 0.17]
      const posts: P3[] = [[-half, G, zed], [-half / 3, G, zed], [half / 3, G, zed], [half, G, zed]]
      for (const c of posts) { timber(s, c, add(c, UP, 0.9), 0.26, 0.26, Z, grey(tone * 1.25), r, { back: true }); timber(s, add(c, UP, 0.88), add(c, UP, 0.98), 0.34, 0.34, Z, grey(tone * 1.4), r, { back: true }); if (Math.abs(c[0]) > 1) turned(s, add(c, UP, 0.98), [[0.07, 0], [0.06, 0.05], [0.15, 0.14], [0.17, 0.24], [0.12, 0.36], [0.03, 0.44], [0.001, 0.46]], grey(tone * 1.3), { sides: 14 }) }
      for (let i = 0; i < 3; i++) rail(add(posts[i], X, 0.13), add(posts[i + 1], X, -0.13))
      for (const e of [-1, 1]) rail([e * half, G, d / 2], [e * half, G, zed - 0.13])
    }
    const tall: Arch = { u: 0, w: 1.7, foot: G, spring: G + 1.95 }
    archway(s, back, tall, r, { deep: 0.4, ring: 0.3, stones: 11, proud: 0.12, tone: tone * 1.25 })
    if (p.aged) lined(y, back, tall, 0.4)
    if (p.aged) y.of("laneBlack").quad(on(back, -2.2, G - 0.1, -1.7), on(back, 2.2, G - 0.1, -1.7), on(back, 2.2, G + 3.7, -1.7), on(back, -2.2, G + 3.7, -1.7), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    else y.of("fairVoid").quad(on(back, -0.85, G, -0.5), on(back, 0.85, G, -0.5), on(back, 0.85, G + 2.8, -0.5), on(back, -0.85, G + 2.8, -0.5), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
    // Heavy velvet, drawn back to either side in deep folds.
    if (p.aged) for (const e of [-1, 1]) { const pleat = (u: number, t: number) => (p.scrolled ? 0.78 : 1) * Math.sin(u * 21 + 1.7 * Math.sin(u * 7 + e) + t * 1.9 * e) + (p.scrolled ? 0.34 * Math.sin(u * 53 + 2.2 * Math.sin(u * 11) + t * 3) : 0); web.of("fairDrape").sheet(40, 16, (u, v) => { const t = 1 - v; const wide = p.scrolled ? lerp(0.84, 0.46 + 0.22 * t, Math.sin(t * Math.PI) ** 1.15) : lerp(0.8, 0.44 + 0.2 * t, Math.sin(t * Math.PI) ** 0.6); return on(back, e * (0.86 - u * wide), G + 0.04 + v * 2.72, -0.36 + 0.062 * pleat(u, t)) }, (u, v) => [u * 0.9, v * 2.5], (u, v) => dye(p.velvet, (p.scrolled ? 1.3 : 1) * (0.42 + 0.62 * Math.max(0, 0.5 + 0.5 * pleat(u, 1 - v)) ** 1.3) * (0.72 + 0.34 * v) * (0.8 + 0.4 * lumps(u * 7, v * 5)))) }
    else for (const e of [-1, 1]) web.of("fairDrape").sheet(12, 14, (u, v) => { const t = 1 - v; const wide = lerp(0.78, 0.42 + 0.2 * t, Math.sin(t * Math.PI) ** 0.6); return on(back, e * (0.84 - u * wide), G + 0.05 + v * 2.5, -0.34 + 0.05 * Math.sin(u * 22 + t * 2)) }, (u, v) => [u * 0.9, v * 2.5], (u) => dye("#7c2c26", 0.7 + 0.4 * Math.abs(Math.sin(u * 11))))
  }
  // A hipped roof with a flat top, dormers, and chimneys at its ends.
  const tiles = y.of("laneSlate")
  const [over, rise] = [0.45, 3.1]
  const run = d / 2 + over
  for (const e of [-1, 1]) {
    const L = Math.hypot(run, rise)
    const down: P3 = [0, -rise / L, (e * run) / L]
    pantiles(tiles, [0, H + 0.1 + rise, 0], [e, 0, 0], down, w + over * 2 - 0.05, L, r, e > 0 ? 2 : 1, tone)
  }
  crest(tiles, [-w / 2 - over, H + 0.16 + rise, 0], [w / 2 + over, H + 0.16 + rise, 0], r, tone)
  for (const e of [-1, 1]) flat.tri([e * (w / 2), H, e * (d / 2)], [e * (w / 2), H, -e * (d / 2)], [e * (w / 2), H + rise * 0.98, 0], [0, 0], [d, 0], [d / 2, rise], grey(tone))
  for (const u of w > 9 ? [-w * 0.3, 0, w * 0.3] : [0]) {
    const f: Face = { o: [u, H + 0.35, run - 1.05], right: X, out: Z }
    const q: Hole = { u: 0, v: 0.3, w: 0.8, h: 1.05 }
    for (const e of [-1, 1]) block(s, f, e * 0.58 - 0.17, 0, e * 0.58 + 0.17, 1.5, 0.02, pale(1.2), r)
    block(s, f, -0.42, 0, 0.42, 0.28, 0.02, grey(tone * 1.1), r)
    lightAt(y, f, q, r, 1, { lit: false })
    s.tri(on(f, -0.85, 1.48, 0.03), on(f, 0.85, 1.48, 0.03), on(f, 0, 2.15, 0.03), [0, 0], [1.7, 0], [0.85, 0.7], grey(tone * 1.1))
    for (const e of [-1, 1]) { flat.quad(...(e > 0 ? [on(f, 0.75, 0, 0), on(f, 0.75, 0, -1.6), on(f, 0.75, 1.5, -1.6), on(f, 0.75, 1.5, 0)] : [on(f, -0.75, 0, -1.6), on(f, -0.75, 0, 0), on(f, -0.75, 1.5, 0), on(f, -0.75, 1.5, -1.6)]) as [P3, P3, P3, P3], [0, 0], [1.6, 0], [1.6, 1.5], [0, 1.5], grey(tone * 0.9)); pantiles(tiles, on(f, 0, 2.2, -1.15), [0, 0, -e], unit([e * 0.95, -0.76, 0]), 2.7, 1.28, r, 1, tone) }
  }
  for (const e of [-1, 1]) {
    const o: P3 = [e * (w / 2 - 0.75), H + rise * 0.4, -0.6]
    for (const [g, L] of [[{ o: add(o, Z, 0.5), right: X, out: Z }, 0.42], [{ o: add(o, X, e * 0.42), right: e > 0 ? [0, 0, -1] : Z, out: [e, 0, 0] }, 0.5], [{ o: add(o, X, -e * 0.42), right: e > 0 ? Z : [0, 0, -1], out: [-e, 0, 0] }, 0.5]] as [Face, number][]) { laid(s, g, -L, L, 0, 3.4, r, [], { high: [0.2, 0.3], long: [0.3, 0.6], shade: tone }); moulding(s, g, -L - 0.1, L + 0.1, 3.2, 0.26, 0.14, pale(1.25)) }
    for (const q of [-0.22, 0.22]) turned(y.of("fairPot"), add(o, [0, 3.44, q]), [[0.16, 0], [0.12, 0.1], [0.11, 0.5], [0.15, 0.56], [0.09, 0.62], [0.08, 0.3]], dye("#8a5a3c"), { sides: 12 })
  }
  y.pour()
  web.pour()
})

// One step of a bier: rough-faced blocks under a proud course of slabs, every edge broken by feet and frost.
function wornStep(y: Yard, w: number, d: number, v: number, r: Rand) {
  const s = y.of("laneOld")
  const [rise, lip, out] = [0.3, 0.118, 0.06]
  const hues: P3[] = [[1.02, 0.97, 0.88], [0.92, 0.89, 0.84], [1.06, 0.99, 0.86], [0.86, 0.84, 0.8]]
  const front = 0.6
  const faces: [Face, number, boolean][] = [[{ o: [0, v, d / 2], right: X, out: Z }, w / 2, true], [{ o: [0, v, -d / 2], right: [-1, 0, 0], out: [0, 0, -1] }, w / 2, true], [{ o: [w / 2, v, 0], right: [0, 0, -1], out: X }, d / 2, false], [{ o: [-w / 2, v, 0], right: Z, out: [-1, 0, 0] }, d / 2, false]]
  // Dark behind every joint.
  s.quad([-w / 2 + 0.03, v + rise - 0.034, d / 2 - 0.03], [w / 2 - 0.03, v + rise - 0.034, d / 2 - 0.03], [w / 2 - 0.03, v + rise - 0.034, -d / 2 + 0.03], [-w / 2 + 0.03, v + rise - 0.034, -d / 2 + 0.03], [0, 0], [w, 0], [w, d], [0, d], grey(0.2))
  // A run of slabs along a face, from under their lip, up over its edge and back `deep` across the top.
  const slabs = (f: Face, u0: number, u1: number, deep: number, lift: number) => {
    // Up from the bed: a fillet, a hollow over it, the tread's proud edge, and its worn back.
    const line: P2[] = [[-0.06, rise - lip - 0.004], [0.004, rise - lip], [0.014, rise - lip + 0.007], [0.017, rise - lip + 0.042], [0.03, rise - 0.062], [out - 0.007, rise - 0.056], [out, rise - 0.044], [out + 0.001, rise - 0.017], [out - 0.009, rise - 0.004], [-Math.min(0.03, deep * 0.3), rise + 0.001], [-deep * 0.45, rise + 0.002], [-deep * 0.8, rise], [-deep, rise - 0.004]]
    const last = line.length - 1
    const shade = [0.2, 0.34, 0.74, 0.8, 0.4, 0.42, 0.98, 1.1, 1.24, 1.16, 1.1, 1.02, 0.6]
    for (let u = u0; u < u1 - 0.02; ) {
      let end = u + r(0.95, 1.7)
      if (u1 - end < 0.7) end = u1
      const [a, L, k, hue] = [u, end - u, r(0, 60), mul(r.pick(hues), r(0.86, 1.1))]
      const n = Math.max(3, Math.round(L / 0.062))
      const rim = (t: number) => Math.round(t * n) === 0 || Math.round(t * n) === n
      const spot = (t: number, q: number): P3 => {
        const j = Math.round(q * last)
        const [x, y0] = line[j]
        const at = a + 0.004 + t * (L - 0.008)
        // A corner knocked off here and there, and a hollow where feet have gone up.
        const chip = (j > 4 && j < 9 ? 1 : j > 1 && j < 5 ? 0.3 : 0) * step(0.62, 0.9, lumps(at * 6.5 + k, 3 + j * 0.3)) * 0.036
        const rough = (lumps(at * 9 + k, y0 * 14 + x * 9) - 0.5) * (j < 9 ? 0.01 : 0.006)
        const end1 = rim(t) ? 0.005 : 0
        const down = j > 6 ? chip * 0.8 + end1 + (j < 11 ? 0.009 * lumps(at * 2.1 + k, 1) : 0) - rough * 0.6 - lift : 0
        return on(f, at, y0 - down, x - (j < 9 ? chip + end1 - rough : 0))
      }
      s.sheet(n, last, spot, (t, q) => { const [x, y0] = line[Math.round(q * last)]; return [k + t * L, k * 0.7 + y0 - x] }, (t, q) => { const j = Math.round(q * last); return mul(hue, shade[j] * (rim(t) ? 0.6 : 1) * (0.84 + 0.3 * lumps((a + t * L) * 3.1 + k, j * 0.7))) })
      u = end
    }
  }
  for (const [f, L, wide] of faces) {
    // The blocks under it, split and never smoothed.
    for (let u = -L - 0.006; u < L - 0.02; ) {
      let end = u + r(0.5, 0.98)
      if (L - end < 0.4) end = L + 0.006
      const [a, W, H, k, q, hue] = [u, end - u, rise - lip + 0.006, r(0, 60), r(-0.022, -0.008), mul(r.pick(hues), r(0.66, 0.86))]
      const [m, n] = [Math.max(5, Math.round(W / 0.05)) + 2, 7]
      // The last cut each way is the arris, a finger wide and broken in places.
      const cut = (t: number, c: number, long: number) => { const j = Math.round(t * c); return j === 0 ? 0.003 : j === c ? long - 0.003 : 0.014 + ((long - 0.028) * (j - 1)) / (c - 2) }
      const rim = (t: number, c: number) => { const j = Math.round(t * c); return j === 0 || j === c }
      s.sheet(m, n, (t, v1) => { const [x, y0] = [cut(t, m, W), cut(v1, n, H)]; const e = rim(t, m) || rim(v1, n); return on(f, a + x, y0, q + 0.03 * (lumps(x * 7 + k, y0 * 8 + k) - 0.5) + 0.012 * (lumps(x * 19 + k, y0 * 21) - 0.5) - (e ? 0.02 : 0)) }, (t, v1) => [k + cut(t, m, W), k * 0.6 + cut(v1, n, H)], (t, v1) => { const y0 = cut(v1, n, H); return mul(hue, (rim(t, m) || rim(v1, n) ? 0.42 : 1) * lerp(0.62, 1, step(0, 0.09, y0)) * (0.84 + 0.3 * lumps(a * 3 + t * W * 5, y0 * 6 + k))) })
      u = end
    }
    s.quad(on(f, -L, 0, -0.05), on(f, L, 0, -0.05), on(f, L, rise - lip, -0.05), on(f, -L, rise - lip, -0.05), [0, 0], [2 * L, 0], [2 * L, 0.2], [0, 0.2], grey(0.16))
    if (wide) slabs(f, -L - out, L + out, front, 0)
    else { slabs(f, -L + front - out, L - front + out, front, 0); for (const e of [-1, 1]) slabs(f, e < 0 ? -L - out : L - front + out, e < 0 ? -L + front - out : L + out, 0.05, -0.003) }
  }
}
// Black wool over a trestle: it breaks over the edge, falls in slow folds that gather at the corners, and carries a band of
// gold work above its hem (the finish draws it, in metres up from the hem).
function pallOver(y: Yard, a: number, b: number, top: number, hem: number) {
  const cloth = y.of("squarePall")
  const R = 0.07
  const [la, lb, arc] = [2 * (a - R), 2 * (b - R), (Math.PI / 2) * R]
  const L = 2 * (la + lb) + 4 * arc
  const corners = [la, la + arc + lb, 2 * la + 2 * arc + lb, 2 * la + 3 * arc + 2 * lb].map((c) => c + arc / 2)
  const rim = (q: number): { p: P2; n: P2 } => {
    let s = q
    const legs: [number, P2, P2, P2][] = [[la, [-a + R, b], [1, 0], [0, 1]], [lb, [a, b - R], [0, -1], [1, 0]], [la, [a - R, -b], [-1, 0], [0, -1]], [lb, [-a, -b + R], [0, 1], [-1, 0]]]
    for (const [long, o, way, n] of legs) {
      if (s <= long) return { p: [o[0] + way[0] * s, o[1] + way[1] * s], n }
      s -= long
      if (s <= arc) { const g = s / R; const m: P2 = [n[0] * Math.cos(g) + way[0] * Math.sin(g), n[1] * Math.cos(g) + way[1] * Math.sin(g)]; const c: P2 = [o[0] + way[0] * long - n[0] * R, o[1] + way[1] * long - n[1] * R]; return { p: [c[0] + m[0] * R, c[1] + m[1] * R], n: m } }
      s -= arc
    }
    return { p: [-a + R, b], n: [0, 1] }
  }
  const TURN = TAU / L
  const near = (s: number) => corners.reduce((q, c) => Math.min(q, Math.abs(((s - c + 1.5 * L) % L) - L / 2)), 9)
  // Slow swells, with a stiffer fold at each corner. Whole turns only, so the ends meet.
  const swell = (s: number) => 0.5 + 0.5 * Math.sin(s * TURN * 17 + 1.7 * Math.sin(s * TURN * 3 + 1) + 0.9 * Math.sin(s * TURN * 7))
  const fine = (s: number, t: number) => Math.sin(s * TURN * 41 + 2.2 * Math.sin(s * TURN * 9) + t * 1.4)
  const corner = (s: number) => Math.exp(-((near(s) / 0.13) ** 2))
  const wide = (s: number, t: number) => 0.012 + t ** 1.2 * (0.008 + 0.115 * swell(s) ** 1.3 + 0.085 * corner(s) - 0.045 * Math.exp(-(((near(s) - 0.24) / 0.08) ** 2))) + 0.017 * Math.min(1, t * 2.5) * fine(s, t)
  const pulls = [0.35, 0.86, 1.3, 2.05, 2.6, 3.3, 3.9, 4.7, 5.2, 5.9, 6.5, 7.1, 7.7, 8.2].map((c, i) => ({ c, h: 0.016 + 0.016 * lump(i * 1.7, 2), w: 0.024 + 0.022 * lump(i * 2.3, 5) }))
  const pulled = (s: number) => pulls.reduce((q, { c, h, w }) => q + h * Math.exp(-(((s - c) / w) ** 2)), 0)
  const drop = top - hem
  const rows = [0, 0.045, 0.1, 0.17, 0.26, 0.36, 0.46, 0.56, 0.66, 0.75, 0.83, 0.9, 0.96, 1]
  const m = rows.length - 1
  cloth.sheet(232, m, (u, v) => {
    const t = rows[m - Math.round(v * m)]
    const s = Math.min(u, 0.999999) * L
    const { p, n } = rim(s)
    const turn = Math.min(1, t / 0.1)
    const k = wide(s, t) + pulled(s) * (0.5 + t) - 0.03 * (1 - Math.sqrt(Math.max(0, 1 - (1 - turn) ** 2)))
    return [p[0] + n[0] * k, top + 0.004 + pulled(s) * (1 - turn) - t * drop + 0.03 * t * (0.45 - swell(s)) - 0.02 * t * corner(s), p[1] + n[1] * k]
  }, (u, v) => [u * L, (1 - rows[m - Math.round(v * m)]) * drop], (u, v) => { const t = rows[m - Math.round(v * m)]; const s = u * L; return grey(0.62 + 0.72 * swell(s) ** 1.6 * Math.min(1, t * 2.2) + 0.3 * corner(s) * t + 0.13 * fine(s, t) * Math.min(1, t * 2) + 0.55 * Math.max(0, 1 - t * 9)) })
  // The top of it, dragged a little toward each corner.
  // Where a line from its heart through a point meets the rim, so each ridge runs on over the edge.
  const reach = (x: number, zed: number) => { const g = Math.min(a / Math.max(1e-3, Math.abs(x)), b / Math.max(1e-3, Math.abs(zed))); const [px, pz] = [Math.max(-a, Math.min(a, x * g)), Math.max(-b, Math.min(b, zed * g))]; return pz >= b - 1e-6 ? px + a - R : px >= a - 1e-6 ? la + arc + (b - R - pz) : pz <= -b + 1e-6 ? la + lb + 2 * arc + (a - R - px) : 2 * la + lb + 3 * arc + (pz + b - R) }
  cloth.sheet(34, 52, (u, v) => { const [x, zed] = [lerp(-a, a, u), lerp(b, -b, v)]; const e = Math.min(1, Math.min(a - Math.abs(x), b - Math.abs(zed)) / 0.1); return [x * (0.985 + 0.01 * e), top + 0.004 + 0.005 * e * (lumps(x * 3 + 3, zed * 2.5) - 0.35) + pulled(reach(x, zed)) + 0.003 * e * Math.sin((x + zed) * 17 + 3 * lumps(x * 3, zed * 3)), zed * (0.985 + 0.01 * e)] }, (u, v) => [u * 2 * a, 1.2 + v * 2 * b], (u, v) => { const [x, zed] = [lerp(-a, a, u), lerp(b, -b, v)]; return grey(0.82 + 14 * pulled(reach(x, zed))) })
}
// A wrought candle stand: three scrolled feet, a hammered shaft with a turned knop, a dished tray, and candles of yellow wax
// burnt to different heights. `foot` is the step it stands on.
export const laneCandles = defineBuilder(z.object({ as: held, height: size(4).default(1.6), foot: num(0, 2).default(0) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const iron = y.of("laneStand")
  const [low, H] = [p.foot, p.height]
  const spin = r(0, TAU)
  for (let i = 0; i < 3; i++) {
    const g = spin + (i / 3) * TAU
    const d: P3 = [Math.cos(g), 0, Math.sin(g)]
    const at = (q: number, h: number): P3 => add([0, low + h, 0], d, q)
    // Out from the shaft in a low arch, then curled back up on itself at the toe.
    tube(iron, curve([at(0.012, 0.118), at(0.05, 0.136), at(0.098, 0.112), at(0.134, 0.064), at(0.152, 0.024), at(0.168, 0.0095), at(0.188, 0.0095), at(0.2, 0.021), at(0.194, 0.03)], 20), (t) => [lerp(0.0155, 0.0105, t), lerp(0.0155, 0.0105, t)], (t) => grey(0.8 + 0.4 * lump(t * 13, i)), { sides: 6 })
    tube(iron, curve([at(0.012, 0.07), at(0.036, 0.048), at(0.068, 0.056), at(0.09, 0.08)], 7), 0.0065, grey(0.9), { sides: 5, caps: false })
  }
  // Worked under the hammer: no two hand's breadths the same thickness.
  tube(iron, Array.from({ length: 22 }, (_, i): P3 => [0.0025 * Math.sin(i * 0.9), lerp(low + 0.07, H - 0.03, i / 21), 0.0025 * Math.cos(i * 0.7)]), (t) => 0.0185 + 0.0105 * (lump(t * 27, 4) - 0.5) + 0.003 * (1 - t), (t, g) => mul(lerp3([0.9, 0.92, 1], [1.15, 0.86, 0.66], step(0.45, 0.75, lump(t * 17, 9))), 0.62 + 0.75 * lump(t * 31, g * 1.1)), { sides: 7, caps: false })
  turned(iron, [0, low + 0.13, 0], [[0.014, 0], [0.027, 0.008], [0.03, 0.022], [0.027, 0.038], [0.014, 0.046]], grey(1.1), { sides: 14 })
  const mid = lerp(low, H, 0.6)
  turned(iron, [0, mid - 0.05, 0], [[0.014, 0], [0.022, 0.008], [0.017, 0.02], [0.03, 0.036], [0.034, 0.05], [0.03, 0.064], [0.017, 0.08], [0.022, 0.092], [0.014, 0.1]], (f) => grey(0.8 + 0.6 * Math.sin(f * Math.PI)), { sides: 16 })
  // The tray: a shallow dish with a beaten rim, stayed from below.
  turned(iron, [0, H - 0.055, 0], [[0.015, 0], [0.034, 0.012], [0.05, 0.03], [0.142, 0.036], [0.162, 0.052], [0.165, 0.066], [0.157, 0.068], [0.148, 0.054], [0.02, 0.046], [0.001, 0.046]], (f, g) => grey(0.8 + 0.35 * lump(g * 4, f * 5)), { sides: 26 })
  for (let i = 0; i < 9; i++) { const g = (i / 9) * TAU; const d: P3 = [Math.cos(g), 0, Math.sin(g)]; tube(iron, [add([0, H + 0.004, 0], d, 0.158), add([0, H + 0.032, 0], d, 0.166)], (t) => 0.005 * (1 - 0.9 * t), grey(1), { sides: 4, caps: false }) }
  const brass = y.of("laneCup")
  const wax = y.of("laneWax")
  for (let i = 0; i < 3; i++) {
    const g = spin + 0.5 + (i / 3) * TAU
    const o: P3 = [Math.cos(g) * 0.094, H - 0.01, Math.sin(g) * 0.094]
    turned(brass, o, [[0.036, 0], [0.034, 0.006], [0.02, 0.012], [0.019, 0.022], [0.031, 0.034], [0.033, 0.046], [0.028, 0.047]], (f) => grey(0.7 + 0.5 * f), { sides: 14 })
    const tall = [0.205, 0.145, 0.265][i] * r(0.94, 1.06)
    // Wax that has run and set down one side.
    const run = r(0, TAU)
    const cuts = 6
    turned(wax, add(o, UP, 0.036), Array.from({ length: cuts + 1 }, (_, k): P2 => [0.0162 - 0.0018 * (k / cuts), (k / cuts) * tall]).concat([[0.012, tall + 0.002], [0.004, tall - 0.004]]), (f, a) => mul([1, 0.93, 0.72], (0.72 + 0.42 * f) * (0.86 + 0.22 * lump(a * 2.4 + i * 7, f * 9))), { sides: 14 })
    for (let k = 0; k < 7; k++) {
      const q = run + k * 0.88 + r(-0.25, 0.25)
      const long = tall * r(0.25, 0.95)
      const edge = (h: number): P3 => [o[0] + Math.cos(q) * (0.0146 + 0.002 * (1 - h)), o[1] + 0.036 + tall * h, o[2] + Math.sin(q) * 0.0154]
      tube(wax, Array.from({ length: 5 }, (_, j): P3 => edge(1 - (j / 4) * (long / tall))), (t) => 0.0036 + 0.0042 * t ** 2.5, (t) => mul([1.04, 0.95, 0.7], 0.95 + 0.15 * t), { sides: 5, caps: false })
    }
    turned(wax, add(o, UP, 0.036), [[0.03, 0], [0.028, 0.008], [0.022, 0.014]], [0.9, 0.8, 0.56], { sides: 12, lobes: 5, depth: 0.25 })
    const wick = add(o, UP, 0.036 + tall)
    turned(y.of("candleFlame"), add(wick, UP, 0.004), [[0.0015, 0], [0.0085, 0.01], [0.0098, 0.02], [0.007, 0.036], [0.003, 0.052], [0.0004, 0.064]], WHITE, { sides: 8 })
  }
  y.pour()
})
// A lord's coffin lying in state: two moulded steps, a trestle under a black pall edged in gold, the coffin on it with a
// ridged lid, gilt mouldings and rings, and on the lid a shield, a sword and a wreath. It lies along z, its head at -z.
export const laneBier = defineBuilder(z.object({ as: held, tone: num(0.2, 2).default(1), worn: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("laneStone")
  if (p.worn) for (const [w, d, v] of [[3.4, 4.6, 0], [2.8, 4, 0.3]]) wornStep(y, w, d, v, r)
  else for (const [w, d, v] of [[3.4, 4.6, 0], [2.8, 4, 0.3]]) {
    for (const [f, L] of [[{ o: [0, v, d / 2], right: X, out: Z }, w / 2], [{ o: [0, v, -d / 2], right: [-1, 0, 0], out: [0, 0, -1] }, w / 2], [{ o: [w / 2, v, 0], right: [0, 0, -1], out: X }, d / 2], [{ o: [-w / 2, v, 0], right: Z, out: [-1, 0, 0] }, d / 2]] as [Face, number][]) {
      for (let u = -L; u < L - 0.05; ) { const long = Math.min(r(0.6, 1.1), L - u); block(s, f, u, 0, u + long - 0.008, 0.22, -0.03, grey(p.tone * r(0.95, 1.2)), r); u += long }
      moulding(s, f, -L, L, 0.2, 0.1, 0.03, grey(p.tone * 1.3))
    }
    const n = 4
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const [x0, x1, z0, z1] = [-w / 2 + (i / n) * w, -w / 2 + ((i + 1) / n) * w, d / 2 - (j / 5) * d, d / 2 - ((j + 1) / 5) * d]; const c = grey(p.tone * r(0.95, 1.2)); s.quad([x0, v + 0.3, z0], [x1, v + 0.3, z0], [x1, v + 0.3, z1], [x0, v + 0.3, z1], [x0, z0], [x1, z0], [x1, z1], [x0, z1], c) }
  }
  // The pall: over the trestle and down it in folds, a gold band above its hem.
  const cloth = y.of("squarePall")
  const [a, b, top, hem] = [0.8, 1.4, 1.1, 0.63]
  if (p.worn) pallOver(y, a, b, top, hem)
  const black = dye("#17161a", 1.2)
  const gold = dye("#b98a34", 1.3)
  const L = 4 * (a + b)
  const rim = (t: number): [P2, P2] => { const u = t * L; if (u < 2 * a) return [[-a + u, b], [0, 1]]; if (u < 2 * a + 2 * b) return [[a, b - (u - 2 * a)], [1, 0]]; if (u < 4 * a + 2 * b) return [[a - (u - 2 * a - 2 * b), -b], [0, -1]]; return [[-a, -b + (u - 4 * a - 2 * b)], [-1, 0]] }
  if (!p.worn) cloth.sheet(168, 9, (u, v) => { const [[x, zed], [nx, nz]] = rim(Math.min(0.99999, u)); const t = 1 - v; const k = 0.02 + 0.09 * t * (0.5 + 0.5 * Math.sin(u * L * 9 + 1.3 * Math.sin(u * 23))) + 0.03 * t; return [x + nx * k, lerp(hem, top, v) - 0.03 * t * Math.sin(u * L * 9), zed + nz * k] }, (u, v) => [u * L, v * 0.5], (u, v) => mul(v > 0.1 && v < 0.24 ? gold : black, 0.75 + 0.5 * (0.5 + 0.5 * Math.sin(u * L * 9 + 1.3 * Math.sin(u * 23)))))
  if (!p.worn) cloth.quad([-a - 0.02, top, b + 0.02], [a + 0.02, top, b + 0.02], [a + 0.02, top, -b - 0.02], [-a - 0.02, top, -b - 0.02], [0, 0], [1.6, 0], [1.6, 2.8], [0, 2.8], black)
  // The coffin, widest at the shoulders.
  const wood = y.of("quayPaint")
  const gilt = y.of("quayGilt")
  // Old oiled oak, redder than the gold on it.
  const board = (k: number): P3 => (p.worn ? [k * 1.1, k * 0.94, k * 0.8] : grey(k))
  const plan = (k: number): P2[] => [[-0.24, 1.08], [0.24, 1.08], [0.4, -0.45], [0.27, -1.08], [-0.27, -1.08], [-0.4, -0.45]].map(([x, zed]): P2 => [x * k, zed * (0.98 + 0.02 * k)])
  const tiers: [number, number, number][] = [[1.1, 1.06, 0.4], [1.16, 1.06, 0.5], [1.18, 0.97, 0.42], [1.5, 1, 0.6], [1.52, 1.08, 0.7], [1.57, 1.08, 0.75], [1.6, 0.98, 0.6], [1.72, 0.52, 0.8]]
  for (let i = 0; i + 1 < tiers.length; i++) {
    const [[v0, k0, t0], [v1, k1, t1]] = [tiers[i], tiers[i + 1]]
    const [p0, p1] = [plan(k0), plan(k1)]
    for (let q = 0; q < 6; q++) { const [c, e, g, h] = [p0[q], p0[(q + 1) % 6], p1[(q + 1) % 6], p1[q]]; const w = Math.hypot(c[0] - e[0], c[1] - e[1]); wood.quad([c[0], v0, c[1]], [e[0], v0, e[1]], [g[0], v1, g[1]], [h[0], v1, h[1]], [0, 0], [0, w], [0.4, w], [0.4, 0], board(t0), board(t0), board(t1), board(t1)) }
  }
  const lid = plan(0.52)
  for (let q = 1; q < 5; q++) wood.tri([lid[0][0], 1.72, lid[0][1]], [lid[q][0], 1.72, lid[q][1]], [lid[q + 1][0], 1.72, lid[q + 1][1]], [0, 0], [0.2, 0.5], [0.4, 0.5], board(0.85))
  for (const [v, k, thick] of [[1.17, 1.05, 0.016], [1.55, 1.09, 0.018], [1.715, 0.53, 0.012]]) { const ring = plan(k); const rope = p.worn ? y.of("laneBead") : gilt; for (let q = 0; q < 6; q++) tube(rope, [[ring[q][0], v, ring[q][1]], [ring[(q + 1) % 6][0], v, ring[(q + 1) % 6][1]]], p.worn ? thick * 0.72 : thick, grey(p.worn ? 0.86 : 1.1), { sides: 6 }) }
  for (const e of [-1, 1]) for (const zed of [-0.62, 0, 0.6]) {
    const x = e * (zed > -0.45 ? lerp(0.4, 0.24, (zed + 0.45) / 1.53) : 0.37) * 1.0
    turned(gilt, [x, 1.36, zed], [[0.055, 0], [0.05, 0.015], [0.02, 0.03], [0.001, 0.034]], grey(1.1), { sides: 10, axis: [e, 0, 0] })
    tube(gilt, Array.from({ length: 13 }, (_, i): P3 => { const t = (i / 12) * TAU; return [x + e * 0.04, 1.31 + Math.cos(t) * 0.055, zed + Math.sin(t) * 0.055] }), 0.01, grey(1.1), { sides: 5, caps: false })
  }
  // On the lid: a sword, a shield over its hilt, and a wreath with a few white flowers.
  const iron = y.of("fairPewter")
  timber(iron, [0, 1.742, 0.86], [0, 1.742, -0.35], 0.055, 0.012, UP, grey(1.5), r)
  timber(gilt, [-0.14, 1.752, -0.36], [0.14, 1.752, -0.36], 0.035, 0.03, UP, grey(1.1), r, { back: true })
  tube(y.of("fairRope"), [[0, 1.755, -0.37], [0, 1.755, -0.56]], 0.017, dye("#3a2620"), { sides: 6 })
  turned(gilt, [0, 1.755, -0.585], ball(0.03), grey(1.1), { sides: 9 })
  const shield = Array.from({ length: 21 }, (_, i): P2 => { const t = i / 20; const w = 0.17 * Math.sqrt(Math.max(0, 1 - (t * 1.02) ** 2.6)); return [w, lerp(-0.25, 0.2, t)] })
  for (let i = 0; i < 20; i++) { const [[w0, z0], [w1, z1]] = [shield[i], shield[i + 1]]; for (const e of [-1, 1]) { const q: [P3, P3, P3, P3] = [[0, 1.812, z1], [e * w1, 1.785, z1], [e * w0, 1.785, z0], [0, 1.812, z0]]; const c = dye("#5c1c1c", 1.2); const v = e > 0 ? q : [q[1], q[0], q[3], q[2]] as typeof q; y.of("quayShield").quad(...v, [0, 0], [0.2, 0], [0.2, 0.1], [0, 0.1], c) } }
  for (const e of [-1, 1]) tube(gilt, shield.map(([w, zed]): P3 => [e * w, 1.787, zed]), 0.011, grey(1.1), { sides: 5 })
  const leaves = y.of("laneLeaf")
  for (let i = 0; i < 260; i++) { const t = r(0, TAU); const q = 0.23 + r(-0.045, 0.045); const o: P3 = [Math.cos(t) * q, 1.76 + r(0, 0.05), 0.52 + Math.sin(t) * q]; leafAt(leaves, o, unit([r(-0.6, 0.6), 1, r(-0.6, 0.6)]), r(0.05, 0.09), mul(r.pick(GREENS), r(0.4, 0.9)), r) }
  for (let i = 0; i < 11; i++) { const t = (i / 11) * TAU + r(-0.2, 0.2); const o: P3 = [Math.cos(t) * 0.23, 1.815, 0.52 + Math.sin(t) * 0.23]; for (let k = 0; k < 6; k++) { const g = (k / 6) * TAU; const d: P3 = unit([Math.cos(g), 0.35, Math.sin(g)]); const side: P3 = [-Math.sin(g) * 0.014, 0, Math.cos(g) * 0.014]; const tip = add(o, d, 0.045); leaves.quad(sub(o, side), add(o, side), add(tip, side, 0.8), add(tip, side, -0.8), [0, 0], [0.02, 0], [0.02, 0.05], [0, 0.05], [1.9, 1.85, 1.7]) } }
  y.pour()
})

// ── Farther off, and on the walls ────────────────────────────────────────────
// A church window by night: small leaded panes of many colours with a few candles behind them, two lights and a roundel cut in
// stone, and a deep splayed surround with a hood over it.
function stained(y: Yard, s: Soup, f: Face, e: Arch, tone: number, r: Rand, lit: boolean) {
  const half = (v: number) => (v <= e.spring ? e.w / 2 : Math.max(0, Math.sqrt(Math.max(0, e.w * e.w - (v - e.spring) ** 2)) - e.w / 2))
  const top = e.spring + e.w * 0.866
  const edge = (q: number, more = 0): P2 => { const a = q * (Math.PI / 3); return [e.w / 2 - (e.w + more) * (1 - Math.cos(a)) + more, (e.w + more) * Math.sin(a)] }
  const [across, up] = [16, Math.round((top - e.foot) / (e.w / 16) / 1.5)]
  const pool = lit ? ["laneGlassGold", "laneGlassPale", "laneGlassRose", "laneGlassBlue", "laneGlassAmber", "laneGlassGold", "laneGlassPale", "laneGlassRose", "laneGlassBlue", "laneGlassDark"] : ["laneGlassBlue", "laneGlassDark", "laneGlassDark"]
  for (let j = 0; j < up; j++) for (let i = 0; i < across; i++) {
    const [v0, v1] = [lerp(e.foot, top, j / up), lerp(e.foot, top, (j + 1) / up)]
    const at = (q: number, v: number): P3 => on(f, e.u + (q * 2 - 1) * half(v), v, 0.035)
    if (half(v0) < 0.05) continue
    y.of(r.pick(pool)).quad(at(i / across, v0), at((i + 1) / across, v0), at((i + 1) / across, v1), at(i / across, v1), [0, 0], [1, 0], [1, 1], [0, 1], WHITE)
  }
  const bar = grey(tone * 2)
  const line = (pts: P2[], q: number, out = 0, k = 1) => tube(s, pts.map(([a, b]) => on(f, e.u + a, b, out)), q, mul(bar, k), { sides: 5, caps: false })
  // Lead between the panes, then the stone that holds them.
  for (let j = 6; j < up; j += 6) { const v = lerp(e.foot, top, j / up); line([[-half(v), v], [half(v), v]], 0.045, 0.05, 0.9) }
  for (const g of [-0.375, -0.25, -0.125, 0.125, 0.25, 0.375]) line(Array.from({ length: 9 }, (_, i): P2 => { const v = lerp(e.foot, top - e.w * 0.12, i / 8); return [g * 2 * half(v), v] }), 0.016, 0.05, 0.3)
  line([[0, e.foot], [0, e.spring + e.w * 0.12]], 0.13, 0.09, 1.2)
  for (const g of [-1, 1]) line(Array.from({ length: 13 }, (_, i): P2 => { const a = (i / 12) * Math.PI; return [g * e.w * 0.25 - Math.cos(a) * e.w * 0.25, e.spring - e.w * 0.06 + Math.sin(a) * e.w * 0.36] }), 0.07, 0.09)
  line(Array.from({ length: 17 }, (_, i): P2 => { const a = (i / 16) * TAU; return [Math.cos(a) * e.w * 0.17, e.spring + e.w * 0.46 + Math.sin(a) * e.w * 0.17] }), 0.06, 0.09)
  for (const [more, out, q, k] of [[0.04, 0.12, 0.1, 1.1], [0.26, 0.24, 0.15, 1.7]] as const) {
    for (const g of [-1, 1]) { line([[g * (e.w / 2 + more), e.foot - 0.1], [g * (e.w / 2 + more), e.spring]], q, out, k); line(Array.from({ length: 10 }, (_, i): P2 => { const [a, b] = edge(i / 9, more); return [g * a, e.spring + b] }), q, out, k) }
  }
  block(s, f, e.u - e.w / 2 - 0.4, e.foot - 0.4, e.u + e.w / 2 + 0.4, e.foot - 0.05, 0.42, grey(tone * 1.7), r)
}

// The old cathedral over the roofs: a square tower with stepped buttresses, long paired lancets and an open gallery, and two
// needle spires side by side between their pinnacles. `lit` leaves a lamp burning high up. Its front is toward +z.
export const laneSpires = defineBuilder(z.object({ as: held, w: size(40).default(13), h: size(80).default(40), spire: size(60).default(26), twin: z.boolean().default(true), lit: z.boolean().default(true), tone: num(0.1, 2).default(1), glazed: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const { w, h: H, tone } = p
  const flat = y.of("laneAshlar")
  const s = y.of("laneStone")
  const half = w / 2
  const faces: Face[] = [{ o: [0, 0, half], right: X, out: Z }, { o: [half, 0, 0], right: [0, 0, -1], out: X }, { o: [-half, 0, 0], right: Z, out: [-1, 0, 0] }, { o: [0, 0, -half], right: [-1, 0, 0], out: [0, 0, -1] }]
  const tiers: P2[] = [[0, H * 0.36], [H * 0.36, H * 0.68], [H * 0.68, H]]
  for (const f of faces) {
    for (const [v0, v1] of tiers) {
      const k = tone * (p.glazed ? 0.62 : 0.72 + 0.3 * (v0 / H))
      if (p.glazed) for (const g of [-1, 1]) { timber(s, on(f, g * w * 0.31, v0, 0.12), on(f, g * w * 0.31, v1 - 0.6, 0.12), 0.42, 0.5, f.out, grey(tone * 1.7), r, { back: true }); timber(s, on(f, g * w * 0.4, v0 + 1, 0.05), on(f, g * w * 0.4, v1 - 1.6, 0.05), 0.2, 0.3, f.out, grey(tone * 1.35), r, { back: true }) }
      flat.quad(on(f, -half, v0), on(f, half, v0), on(f, half, v1), on(f, -half, v1), [0, v0], [w, v0], [w, v1], [0, v1], grey(k * 0.85), grey(k * 0.85), grey(k * 1.1), grey(k * 1.1))
      moulding(s, f, -half - 0.3, half + 0.3, v1 - 0.5, 0.7, 0.55, grey(tone * 1.25))
      // Two tall lancets under one arch, a slender shaft between them.
      const [foot, wide] = [v0 + (v1 - v0) * 0.2, w * 0.15]
      const spring = v0 + (v1 - v0) * 0.66
      for (const e of [-1, 1]) {
        const u = e * w * 0.13
        if (p.glazed && f === faces[0]) { stained(y, s, f, { u, w: wide * 1.12, foot, spring: spring - wide * 0.25 }, tone, r.fork(`glass-${v0}-${e}`), v0 > H * 0.6); continue }
        const pane = p.lit && f === faces[0] && v0 > H * 0.6 ? y.of("laneBelfry") : y.of("fairVoid")
        const top = Array.from({ length: 9 }, (_, i): P2 => { const a = (i / 8) * Math.PI; return [u - Math.cos(a) * (wide / 2), spring + Math.sin(a) * wide * 0.95] })
        pane.quad(on(f, u - wide / 2, foot, 0.04), on(f, u + wide / 2, foot, 0.04), on(f, u + wide / 2, spring, 0.04), on(f, u - wide / 2, spring, 0.04), [0, 0], [wide, 0], [wide, spring - foot], [0, spring - foot], WHITE)
        for (let i = 0; i < 8; i++) pane.tri(on(f, u, spring, 0.04), on(f, ...top[i + 1], 0.04), on(f, ...top[i], 0.04), [wide / 2, 2], [wide / 2 + 0.2, 2.4], [wide / 2 - 0.2, 2.4], WHITE)
        for (const q of [-1, 1]) tube(s, [on(f, u + q * (wide / 2 + 0.12), foot - 0.2, 0.14), on(f, u + q * (wide / 2 + 0.12), spring, 0.14)], 0.2, grey(tone * 1.3), { sides: 6 })
        tube(s, top.map(([a, b]) => on(f, u + (a - u) * 1.16, spring + (b - spring) * 1.12, 0.14)), 0.2, grey(tone * 1.35), { sides: 6 })
        for (let i = 1; i < 6; i++) timber(s, on(f, u - wide / 2, lerp(foot, spring, i / 6), 0.1), on(f, u + wide / 2, lerp(foot, spring, i / 6), 0.1), 0.16, 0.14, f.out, grey(tone * 0.9), r, { back: true })
      }
      block(s, f, -w * 0.13 - wide, foot - 0.6, w * 0.13 + wide, foot - 0.2, 0.5, grey(tone * 1.2), r)
    }
    // The gallery round its head.
    for (let u = -half; u < half - 0.1; u += w / 11) { const o = on(f, u + w / 22, H + 0.1, 0.25); timber(s, o, add(o, UP, 1.5), 0.34, 0.3, f.out, grey(tone * 1.1), r, { back: true }) }
    timber(s, on(f, -half - 0.4, H + 1.75, 0.25), on(f, half + 0.4, H + 1.75, 0.25), 0.4, 0.5, f.out, grey(tone * 1.25), r, { back: true })
  }
  // Stepped buttresses at the corners, a pinnacle on each.
  const needle = (o: P3, base: number, tall: number, sides: number, crockets: number, dark: number) => {
    turned(flat, o, [[base * 1.12, 0], [base * 1.12, tall * 0.02], [base, tall * 0.035], [base * 0.52, tall * 0.5], [base * 0.06, tall * 0.985], [0.001, tall]], (f, a) => grey(tone * dark * (0.75 + 0.3 * Math.sin(a * TAU + 0.6) + 0.2 * f)), { sides })
    for (let k = 0; k < sides; k++) { const a = (k / sides) * TAU; for (let i = 1; i < crockets; i++) { const f = i / crockets; const q = base * (1 - f) * 0.98 + 0.05; const c: P3 = add(o, [Math.cos(a) * q, tall * f, Math.sin(a) * q]); const out: P3 = [Math.cos(a), 0.5, Math.sin(a)]; timber(s, c, add(c, unit(out), base * 0.15), base * 0.09, base * 0.12, UP, grey(tone * dark * 1.3), r, { back: true }) } }
    turned(s, add(o, UP, tall * 0.97), [[0.02, 0], [base * 0.12, tall * 0.008], [base * 0.12, tall * 0.014], [0.03, tall * 0.022], [0.02, tall * 0.06], [0.001, tall * 0.062]], grey(tone * dark), { sides: 6 })
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    for (const [q, v0, v1] of [[1.5, 0, H * 0.36], [1.15, H * 0.36, H * 0.68], [0.85, H * 0.68, H + 1.2]]) turned(flat, [a * half, v0, b * half], [[q * 1.25, 0], [q * 1.2, (v1 - v0) * 0.9], [q * 0.75, v1 - v0], [0.01, v1 - v0]], (_f, t) => grey(tone * (0.8 + 0.25 * Math.sin(t * TAU))), { sides: 8 })
    needle([a * half, H + 1.2, b * half], 0.95, p.spire * 0.36, 8, 6, 1)
  }
  if (p.twin) for (const e of [-1, 1]) {
    const o: P3 = [e * w * 0.24, H, 0]
    turned(flat, o, [[w * 0.19, 0], [w * 0.19, p.spire * 0.14], [w * 0.21, p.spire * 0.15], [w * 0.21, p.spire * 0.17], [0.01, p.spire * 0.17]], (_f, a) => grey(tone * (0.8 + 0.25 * Math.sin(a * TAU))), { sides: 8 })
    needle(add(o, UP, p.spire * 0.165), w * 0.18, p.spire * (e < 0 ? 1 : 0.94), 8, 9, 0.9)
    for (let k = 0; k < 4; k++) { const a = ((k + 0.5) / 4) * TAU; needle(add(o, [Math.cos(a) * w * 0.2, p.spire * 0.16, Math.sin(a) * w * 0.2]), w * 0.035, p.spire * 0.24, 6, 4, 1) }
  } else needle([0, H, 0], w * 0.42, p.spire, 8, 11, 0.9)
  y.pour()
})
// A cloth hung out from the wall on a pole, or down it: heavy, creased and torn at the foot. `out` stands it square to the wall.
export const laneCloth = defineBuilder(z.object({ w: size(4).default(0.9), h: size(12).default(2.2), tone: hexed.default("#6e1f1c"), trim: hexed.default("#8a6a34"), out: z.boolean().default(true), torn: num(0, 1).default(0.6) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const run: P3 = p.out ? Z : X
  const face: P3 = p.out ? X : Z
  const o: P3 = p.out ? [0, 0, 0.25] : [-p.w / 2, 0, 0.16]
  const seed = r(0, 9)
  const [tone, trim] = [dye(p.tone, 1.1), dye(p.trim)]
  const foot = (u: number) => p.h * (1 - p.torn * (0.1 + 0.22 * lumps(u * 5 + seed, 2) + 0.05 * Math.abs(Math.sin(u * 31 + seed)))) - 0.18 * p.h * (1 - Math.abs(2 * u - 1)) * (1 - p.torn)
  y.of("fairDrape").sheet(18, 22, (u, v) => {
    const d = 1 - v
    return add(add(add(add(o, run, u * p.w), UP, -d * foot(u)), face, 0.05 * Math.sin(u * 9 + seed + d * 1.4) * Math.min(1, d * 4) + 0.09 * d * Math.sin(d * 3 + u * 2 + seed)), run, 0.03 * Math.sin(d * 7 + seed) * d)
  }, (u, v) => [u * p.w, v * p.h], (u, v) => mul(Math.abs(2 * u - 1) > 0.86 || (v > 0.955 && v < 0.985) ? trim : tone, 0.75 + 0.3 * v + 0.12 * Math.sin(u * 9 + seed + (1 - v) * 1.4)))
  const pole = p.out ? [add(o, run, -0.3), add(o, run, p.w + 0.12)] : [add(o, run, -0.12), add(o, run, p.w + 0.12)]
  tube(y.of("quayIron"), pole, 0.024, grey(1.1), { sides: 6 })
  turned(y.of("quayIron"), pole[1], [[0.02, 0], [0.045, 0.03], [0.045, 0.06], [0.001, 0.14]], grey(1.4), { sides: 7, axis: run })
  if (p.out) tube(y.of("quayIron"), [[0, -0.42, 0], [0, -0.1, 0.3], add(o, run, p.w * 0.55)], 0.016, grey(1), { sides: 5 })
  else for (const e of [0.06, 0.94]) tube(y.of("quayIron"), [add(o, run, e * p.w), add(add(o, run, e * p.w), Z, -0.17)], 0.018, grey(1), { sides: 5 })
  y.pour()
})
// The Silverhand mark: one pale flagstone in the paving, four daggers cut into it, point outward, about a common heart.
export const laneMark = defineBuilder(z.object({ size: size(4).default(1.24) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const k = p.size / 2
  // The cut is in the stone's own picture (scripts/stage-textures-lanes.mjs), its point toward +z. Here it is a low worn boss.
  const spot = (u: number, v: number): P2 => { const a = u * TAU; const q = v * (1 - 0.09 * lumps(Math.cos(a) * 1.7 + 4, Math.sin(a) * 1.7 + 4) - 0.05 * lumps(Math.cos(a) * 7, Math.sin(a) * 7) ** 2 - 0.03 * lump(Math.cos(a) * 19 + 3, Math.sin(a) * 19)); return [Math.cos(a) * q, Math.sin(a) * q] }
  y.of("laneMarkStone").sheet(96, 16, (u, v) => { const [x, z0] = spot(u, v); return [x * k, 0.012 - 0.003 * v ** 6 - 0.03 * step(0.985, 1, v) + 0.007 * (lumps(x * 3, z0 * 3) - 0.5), z0 * k] }, (u, v) => { const [x, z0] = spot(u, v); return [0.5 + x * 0.52, 0.5 - z0 * 0.52] }, (u, v) => { const [x, z0] = spot(u, v); return lerp3([1, 1, 1], [0.15, 0.15, 0.1], step(0.8, 0.97, v + 0.14 * (lumps(x * 5 + 3, z0 * 5) - 0.5))) })
  y.pour()
})
// The serpent and moon over the door: a stone plaque with a coiled snake standing off it inside a crescent.
export const laneSerpent = defineBuilder(z.object({ size: size(3).default(0.6) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("laneStone")
  const k = p.size / 2
  const f: Face = { o: [0, 0, 0], right: X, out: Z }
  block(s, f, -k * 1.15, -k * 1.15, k * 1.15, k * 1.15, 0.05, grey(0.85), r, 0.03)
  moulding(s, f, -k * 1.3, k * 1.3, k * 1.14, 0.06, 0.12, grey(1.2))
  moulding(s, f, -k * 1.2, k * 1.2, -k * 1.28, 0.05, 0.09, grey(1.1))
  const moon = Array.from({ length: 25 }, (_, i): P3 => { const a = lerp(0.62, TAU - 0.62, i / 24); return [Math.cos(a) * k * 0.82, Math.sin(a) * k * 0.82, 0.055] })
  tube(s, moon, (t) => [0.02 + 0.035 * Math.sin(t * Math.PI), 0.012 + k * 0.2 * Math.sin(t * Math.PI)], (t) => grey(1.7 + 0.2 * Math.sin(t * 40)), { sides: 8, across: Z })
  const snake = Array.from({ length: 49 }, (_, i): P3 => { const t = i / 48; const v = lerp(-0.86, 0.62, t); return [Math.sin(t * Math.PI * 3.3 + 0.4) * k * 0.38 * (1 - 0.35 * t) + k * 0.1, v * k, 0.085 + 0.02 * Math.cos(t * Math.PI * 6.6)] })
  tube(s, snake, (t) => { const q = 0.008 + 0.034 * Math.min(1, t * 2.6) * (t > 0.86 ? 0.8 : 1); return [q, q] }, (t, a) => grey((1.25 + 0.25 * Math.sin(a * 2)) * (0.85 + 0.3 * (Math.sin(t * 190) > 0 ? 1 : 0))), { sides: 10 })
  const head = snake[48]
  turned(s, add(head, [0, 0, 0]), [[0.02, -0.02], [0.05, 0.02], [0.042, 0.07], [0.014, 0.115], [0.001, 0.12]], grey(1.6), { sides: 9, axis: unit([0.7, 0.55, 0.25]) })
  y.pour()
})

// A stone store with a flat leaded roof behind a parapet, high over the lane: where the archers stand. `flip` puts its door
// on the other side of its middle. `hung` hangs the outside of its parapet with slates, against the weather, and cuts the
// iron of its door for an eye that comes close.
export const laneBastion = defineBuilder(z.object({ as: held, w: size(20).default(6), d: size(20).default(8), h: size(30).default(12), flip: z.boolean().default(false), hung: z.boolean().default(false), tone: num(0.2, 2).default(1) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const y = new Yard(ctx)
  const r = ctx.rand
  const { w, d, h: H, tone } = p
  const s = y.of("laneStone")
  const flat = y.of("laneAshlar")
  const turn = p.flip ? -1 : 1
  const front: Face = { o: [0, 0, d / 2], right: X, out: Z }
  const door: Arch = { u: turn * 0.6, w: 1.1, foot: 0, spring: 1.62 }
  const holes: Hole[] = [{ u: door.u, v: 0, w: 1.1, h: 2.17, arch: door }, ...[4.2, 6.4, 8.9].flatMap((v) => [2, -2, 0.6].map((u): Hole => ({ u: turn * u, v, w: 0.62, h: 1.1 })))]
  laid(s, front, -w / 2, w / 2, 0, H + 0.4, r, gaps(holes), { high: [0.2, 0.37], long: [0.3, 0.8], shade: tone, stops: holes.flatMap((q) => (q.arch ? [q.arch.spring] : [q.v, q.v + q.h])).sort((a, b) => a - b) })
  for (const [f, L, top] of [[{ o: [w / 2, 0, 0], right: [0, 0, -1], out: X }, d / 2, H + 0.9], [{ o: [-w / 2, 0, 0], right: Z, out: [-1, 0, 0] }, d / 2, H + 0.9], [{ o: [0, 0, -d / 2], right: [-1, 0, 0], out: [0, 0, -1] }, w / 2, H + 0.9]] as [Face, number, number][]) {
    if (L < d / 2) flat.quad(on(f, -L, 0), on(f, L, 0), on(f, L, H - 1.4), on(f, -L, H - 1.4), [0, 0], [2 * L, 0], [2 * L, H - 1.4], [0, H - 1.4], grey(tone * 0.7), grey(tone * 0.7), grey(tone), grey(tone))
    else {
      // Its flanks look down on the roofs beside it: the same coursed stone, small lights where the stair goes up, a lead pipe
      // from the gutter and ivy over the parapet.
      const side = r.fork(`flank-${f.out[0]}`)
      const lights = [5.2, 7.6].flatMap((v, i) => [-2.3, 0.3, 2.5].filter((_, j) => (i + j) % 3 < 2).map((u): Hole => ({ u, v, w: 0.6, h: 1.05 })))
      laid(s, f, -L, L, 0, H - 1.4, side, gaps(lights), { high: [0.3, 0.5], long: [0.5, 1.2], shade: tone, soft: true, stops: lights.flatMap((q) => [q.v, q.v + q.h]).filter((v, i, all) => all.indexOf(v) === i).sort((a, b) => a - b) })
      for (const [i, q] of lights.entries()) lightAt(y, f, q, side, 2, { lit: i % 3 === 1, stone: true })
      moulding(s, f, -L, L, H - 1.5, 0.24, 0.16, grey(tone * 1.15))
      tube(y.of("quayIron"), [on(f, -L + 0.9, H - 1.7, 0.12), on(f, -L + 0.9, 0, 0.12)], 0.065, grey(0.9), { sides: 8 })
      turned(y.of("quayIron"), on(f, -L + 0.9, H - 1.75, 0.14), [[0.07, 0], [0.17, 0.22], [0.17, 0.34], [0.12, 0.34]], grey(0.9), { sides: 8 })
      for (let v = 1.4; v < H - 2; v += 2.1) timber(y.of("quayIron"), on(f, -L + 0.74, v, 0.08), on(f, -L + 1.06, v, 0.08), 0.06, 0.1, f.out, grey(1), side)
      trailing(y, f, -L * 0.2, L, top - 0.1, 2.6, 0.2, 420, side)
    }
    laid(s, f, -L, L, H - 1.4, top, r, [], { high: [0.24, 0.42], long: [0.4, 1], shade: tone, soft: true })
    if (p.hung && L === d / 2) {
      // They stop short of the corner toward the lane, whose stones stand clear, and drip into a gutter.
      const g: Face = { ...f, o: add(f.o, f.right, f.out[0] * 0.3) }
      hungSlates(y.of("laneHung"), g, 2 * L - 0.66, top - 0.04, 2.4, 0.34, r.fork(`hung-${f.out[0]}`), tone * 0.95)
      tube(y.of("quayIron"), [on(g, -L + 0.3, top - 2.4, 0.92), on(g, L - 0.3, top - 2.44, 0.92)], 0.06, grey(1.1), { sides: 8 })
    }
    // The parapet from within.
    laid(s, { o: add(f.o, f.out, -0.32), right: mul(f.right, -1), out: mul(f.out, -1) }, -L + 0.3, L - 0.3, H, top, r, [], { high: [0.2, 0.36], long: [0.3, 0.8], shade: tone * 2.4 })
    for (let u = -L; u < L - 0.05; ) { const long = Math.min(r(0.55, 1.05), L - u); block(s, { o: add(add(f.o, UP, top), f.out, -0.17), right: f.right, out: UP }, u, -0.24, u + long - 0.012, 0.24, 0.1 + r(-0.015, 0.02), grey(tone * r(0.8, 1.35)), r, 0.05); u += long }
  }
  laid(s, { o: [0, 0, d / 2 - 0.32], right: [-1, 0, 0], out: [0, 0, -1] }, -w / 2 + 0.3, w / 2 - 0.3, H, H + 0.4, r, [], { high: [0.2, 0.36], long: [0.3, 0.8], shade: tone * 0.85 })
  // Its street side: a low kerb of long worn copings, wet and chipped.
  for (let u = -w / 2; u < w / 2 - 0.05; ) { const long = Math.min(r(0.6, 1.2), w / 2 - u); block(s, { o: [0, H + 0.4, d / 2 - 0.16], right: X, out: UP }, u, -0.27, u + long - 0.012, 0.27, 0.1 + r(-0.02, 0.02), grey(tone * r(0.8, 1.3)), r, 0.055); block(s, { o: [0, H + 0.4, d / 2 + 0.11], right: X, out: Z }, u, 0, u + long - 0.012, 0.1, 0.01, grey(tone * r(0.6, 1)), r); u += long }
  moulding(s, front, -w / 2, w / 2, H - 0.5, 0.26, 0.2, grey(tone * 1.2))
  moulding(s, front, -w / 2, w / 2, 3, 0.22, 0.15, grey(tone * 1.2))
  for (const e of [-1, 1]) for (let v = 0, i = 0; v < H - 0.5; v += 0.36, i++) { const L = i % 2 ? 0.52 : 0.32; const x = e * (w / 2); block(s, front, Math.min(x, x - e * L), v, Math.max(x, x - e * L), v + 0.36, 0.045, grey(tone * r(0.9, 1.3)), r) }
  // The leads: broad sheets lapped over rolls, falling to the street.
  const lead = y.of("laneSlate")
  const n = Math.round((w - 0.6) / 0.72)
  for (let i = 0; i < n; i++) {
    const [a, b] = [-w / 2 + 0.3 + (i / n) * (w - 0.6), -w / 2 + 0.3 + ((i + 1) / n) * (w - 0.6)]
    for (let j = 0; j < 4; j++) { const [z0, z1] = [d / 2 - 0.3 - (j / 4) * (d - 0.6), d / 2 - 0.3 - ((j + 1) / 4) * (d - 0.6)]; const c = grey(tone * r(0.46, 0.8)); lead.quad([a, H + 0.012 + j * 0.02, z0], [b, H + 0.012 + j * 0.02, z0], [b, H + 0.03 + j * 0.02, z1], [a, H + 0.03 + j * 0.02, z1], [a, z0], [b, z0], [b, z1], [a, z1], c) }
    if (i) tube(lead, [[a, H + 0.03, d / 2 - 0.32], [a, H + 0.11, -d / 2 + 0.32]], 0.034, grey(tone * 1.2), { sides: 6 })
  }
  // A chimney stack at the back, and a hatch.
  const stack: P3 = [turn * -1.7, H, -d / 2 + 1]
  for (const [g, L] of [[{ o: add(stack, [0, 0, 0.45]), right: X, out: Z }, 0.7], [{ o: add(stack, [0, 0, -0.45]), right: [-1, 0, 0], out: [0, 0, -1] }, 0.7], [{ o: add(stack, [0.7, 0, 0]), right: [0, 0, -1], out: X }, 0.45], [{ o: add(stack, [-0.7, 0, 0]), right: Z, out: [-1, 0, 0] }, 0.45]] as [Face, number][]) { laid(s, g, -L, L, 0, 2.1, r, [], { high: [0.16, 0.26], long: [0.24, 0.5], shade: tone * 0.9 }); moulding(s, g, -L - 0.08, L + 0.08, 2, 0.18, 0.1, grey(tone * 1.2)) }
  for (const x of [-0.32, 0.32]) turned(y.of("fairPot"), add(stack, [x, 2.15, 0]), [[0.17, 0], [0.13, 0.1], [0.12, 0.5], [0.16, 0.56], [0.15, 0.64], [0.09, 0.64], [0.08, 0.3]], dye("#7a5540"), { sides: 12 })
  // Every light, and the door.
  for (const q of holes) if (!q.arch) lightAt(y, front, q, r, 2, { lit: r() < 0.22, stone: true })
  archway(s, front, door, r, { deep: 0.34, ring: 0.26, stones: 9, proud: 0.06, tone: tone * 1.1 })
  // The underside of the ring in one piece, or the ends of the wall’s stones show through its joints.
  if (p.hung) for (let i = 0; i < 18; i++) {
    const [q0, q1] = [(i / 18) * Math.PI, ((i + 1) / 18) * Math.PI]
    const under = (q: number, out: number) => on(front, door.u + Math.cos(q) * (door.w / 2 - 0.022), door.spring + Math.sin(q) * (door.w / 2 - 0.022), out)
    // Two strips to a stone, the joint between one stone and the next a dark line.
    const c = grey(tone * 2.1 * [1.25, 1.05, 1.4, 0.95, 1.2, 1.35, 1, 1.3, 1.1][i >> 1])
    const [d0, d1] = i % 2 ? [c, mul(c, 0.22)] : [mul(c, 0.22), c]
    s.quad(under(q0, -0.33), under(q0, 0.02), under(q1, 0.02), under(q1, -0.33), [i >> 1, q0 * 0.55], [(i >> 1) + 0.35, q0 * 0.55], [(i >> 1) + 0.35, q1 * 0.55], [i >> 1, q1 * 0.55], mul(d0, 0.6), d0, d1, mul(d1, 0.6))
  }
  const paint = r.pick(DOORS)
  doorAt(y, front, door, r, p.hung ? 3 : 2, p.hung ? dye("#3c4843", 1.25) : dye(paint, 1.25))
  block(s, front, door.u - 0.75, -0.05, door.u + 0.75, 0.1, 0.34, grey(tone * 1.05), r, 0.03)
  trailing(y, front, -w / 2, w / 2, H + 0.3, 1.1, 0.18, 260, r)
  y.pour()
})

// An arrow standing in what it struck. `from` is where it went in and `to` its nock. `split` breaks the wood about it.
export const laneArrow = defineBuilder(z.object({ from: vec3, to: vec3, split: z.boolean().default(true), face: vec3.default([1, 0, 0]) }).strict(), (ctx, p) => {
  const y = new Yard(seen(ctx))
  const r = ctx.rand
  const [a, b] = [p.from as P3, p.to as P3]
  const along = unit(sub(b, a))
  const L = Math.hypot(...sub(b, a))
  const at = (t: number): P3 => add(a, along, t)
  const ash = WHITE
  tube(y.of("laneShaft"), Array.from({ length: 9 }, (_, i) => at(-0.05 + ((L + 0.05) * i) / 8)), 0.0105, ash, { sides: 9 })
  // Three vanes set round the shaft, cut long and low at the front, each barb a shade off the next.
  const side = unit(cross(UP, along))
  const over = unit(cross(along, side))
  const [v0, v1] = [L - 0.27, L - 0.03]
  const vane = y.of("laneStrap")
  for (let k = 0; k < 3; k++) {
    const q = (k / 3) * TAU + 0.5
    const out = add(mul(side, Math.cos(q)), over, Math.sin(q))
    const n = 26
    const tall = (t: number) => 0.008 + 0.05 * Math.min(1, t * 2.1) ** 0.75 * (t > 0.93 ? 1 - (t - 0.93) * 6 : 1)
    const barb = (t: number, h: number) => add(at(lerp(v0, v1, t) - h * 0.55), out, h)
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [i / n, (i + (r() < 0.12 ? 0.7 : 1)) / n]
      const tone = mul([0.42, 0.4, 0.42], r(0.7, 1.3))
      const [p0, p1, q1, q0] = [barb(t0, 0.005), barb(t1, 0.005), barb(t1, tall(t1)), barb(t0, tall(t0))]
      vane.quad(p0, p1, q1, q0, [t0, 0], [t1, 0], [t1, 0.1], [t0, 0.1], tone, tone, mul(tone, 1.7), mul(tone, 1.7))
      vane.quad(p1, p0, q0, q1, [t1, 0], [t0, 0], [t0, 0.1], [t1, 0.1], tone, tone, mul(tone, 1.7), mul(tone, 1.7))
    }
  }
  // Thread wound at either end of them, and a horn nock.
  for (const t of [v0 - 0.014, v1 + 0.004]) for (let i = 0; i < 4; i++) turned(y.of("quayRope"), at(t + i * 0.0036), [[0.0105, 0], [0.0132, 0.0018], [0.0105, 0.0036]], grey(1.2), { sides: 9, axis: along })
  turned(y.of("laneShaft"), at(L - 0.014), [[0.0106, 0], [0.012, 0.006], [0.0116, 0.02], [0.001, 0.022]], grey(0.12), { sides: 9, axis: along })
  if (p.split) {
    // Pale new wood round the wound, and splinters lifted out of it along the grain.
    const out = p.face as P3
    const wide = unit(cross(UP, out))
    const wood = y.of("fairBoards")
    for (let i = 0; i < 34; i++) {
      // Each is a sliver, broad at the wound and drawn out to nothing, lying almost flat on the plank.
      const sign = i % 5 < 2 ? 1 : -1
      const [u, v, long, half] = [r(-0.02, 0.02), sign * r(-0.01, 0.03), r(0.03, sign > 0 ? 0.075 : 0.105), r(0.0025, 0.006)]
      const lift = r(0.001, 0.009)
      const put = (x: number, up: number, q: number) => add(add(add(a, wide, x), UP, up), out, 0.003 + q)
      const [bl, br, tip]: P3[] = [put(u - half, v, 0.001), put(u + half, v, 0.001), put(u + r(-0.006, 0.006), v + sign * long, lift)]
      const [pale, deep] = [dye("#b08252", r(0.7, 1.5)), dye("#5a3a22", r(0.5, 1))]
      const at4: [P2, P2, P2, P2] = [[u, v], [u + 0.01, v], [u + 0.005, v + long], [u + 0.005, v + long]]
      wood.quad(bl, br, tip, tip, ...at4, deep, deep, pale, pale)
      wood.quad(br, bl, tip, tip, ...at4, deep, deep, pale, pale)
    }
    const spot = (u: number, v: number) => add(add(add(a, wide, u), UP, v), out, 0.002)
    wood.quad(spot(-0.011, -0.055), spot(0.011, -0.055), spot(0.009, 0.05), spot(-0.009, 0.05), [0, 0], [0.02, 0], [0.02, 0.1], [0, 0.1], dye("#3a2415", 0.6))
  }
  y.pour()
})

// Lanterns hung on a line from house to house, each in its own glow.
export const laneString = defineBuilder(z.object({ from: vec3, to: vec3, sag: num(0, 3).default(0.6), lamps: z.number().int().min(1).max(8).default(2), k: num(0.4, 2).default(1), halo: num(0, 8).default(2.6) }).strict(), (ctx, p) => {
  const web = new Yard(seen(ctx))
  const r = ctx.rand
  const at = (t: number): P3 => add(lerp3(p.from as P3, p.to as P3, t), UP, -p.sag * 4 * t * (1 - t))
  tube(web.of("quayRope"), Array.from({ length: 15 }, (_, i) => at(i / 14)), 0.011, grey(0.7), { sides: 4 })
  for (let i = 0; i < p.lamps; i++) {
    const k = p.k * r(0.85, 1.15)
    const o = add(at((i + 0.5 + r(-0.18, 0.18)) / p.lamps), UP, -0.52 * k)
    tube(web.of("quayIron"), [add(o, UP, 0.52 * k), add(o, UP, 0.36 * k)], 0.007, grey(1), { sides: 4 })
    turned(web.of("laneLamp"), o, [[0.08 * k, 0], [0.13 * k, 0.06 * k], [0.12 * k, 0.26 * k]], WHITE, { sides: 6 })
    turned(web.of("quayFlame"), add(o, UP, 0.03), [[0.001, 0], [0.028 * k, 0.05], [0.018 * k, 0.1 * k], [0.001, 0.16 * k]], WHITE, { sides: 6 })
    for (let j = 0; j < 6; j++) { const a = (j / 6) * TAU; timber(web.of("quayIron"), add(o, [Math.cos(a) * 0.135 * k, 0, Math.sin(a) * 0.135 * k]), add(o, [Math.cos(a) * 0.125 * k, 0.27 * k, Math.sin(a) * 0.125 * k]), 0.014, 0.014, [Math.cos(a), 0, Math.sin(a)], WHITE, r, { back: true }) }
    turned(web.of("quayIron"), add(o, UP, 0.25 * k), [[0.17 * k, 0], [0.13 * k, 0.05 * k], [0.03 * k, 0.12 * k]], WHITE, { sides: 6 })
    card ??= new PlaneGeometry(1, 1)
    for (let j = 0; j < 3; j++) ctx.b.add(card, ctx.mat("laneHalo"), M4(o[0], o[1] + 0.12 * k, o[2], (j * Math.PI) / 3, p.halo, p.halo * 0.8, 1), { uv: "keep", skipSight: true })
  }
  web.pour()
})
// A long banner under its own rod: a swallowtail with a gold border, and a branch of thorns in a ring for whoever wants one.
export const laneBanner = defineBuilder(z.object({ w: size(4).default(1.6), h: size(14).default(6), tone: hexed.default("#17151a"), trim: hexed.default("#b98a3a"), thorn: z.boolean().default(true), shield: z.boolean().default(false), mast: num(0, 14).optional() }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const { w, h } = p
  if (p.mast) {
    // It hangs from a yard on a mast of its own, stepped in a block of stone.
    const [x, foot] = [-w * 0.62, -p.mast]
    turned(y.of("quayOak"), [x, foot, 0.1], [[0.085, 0], [0.08, 0.5], [0.06, p.mast], [0.052, p.mast + 0.55]], (_f, a) => grey(0.8 + 0.3 * lump(Math.floor(a * 9) * 2.7, 4)), { sides: 12 })
    turned(y.of("fairGold"), [x, 0.55, 0.1], [[0.05, 0], [0.09, 0.03], [0.05, 0.08], [0.1, 0.17], [0.09, 0.25], [0.03, 0.34], [0.001, 0.52]], WHITE, { sides: 12 })
    turned(y.of("laneStone"), [x, foot, 0.1], [[0.36, 0], [0.36, 0.2], [0.3, 0.26], [0.2, 0.32], [0.2, 0.42], [0.09, 0.46]], grey(1), { sides: 8 })
    for (const v of [0.9, 1.5]) turned(y.of("quayIron"), [x, foot + v, 0.1], [[0.09, 0], [0.095, 0.05], [0.08, 0.055]], grey(1.2), { sides: 12 })
  }
  const seed = r(0, 9)
  const [tone, trim] = [dye(p.tone, 1.1), dye(p.trim, 1.2)]
  const foot = (u: number) => h * (1 - 0.17 * (1 - Math.abs(2 * u - 1)) ** 1.1)
  // It hangs in long folds that deepen toward the foot.
  const deep = (d: number) => 0.016 + 0.085 * Math.min(1, d * 1.4)
  const fold = (u: number, d: number) => (Math.sin(u * 13.2 + seed + 0.9 * Math.sin(d * 3 + seed)) + 0.42 * Math.sin(u * 29 + seed * 2.3 + d * 1.4)) * deep(d)
  const hang = (u: number, d: number): P3 => [(u - 0.5) * w * (1 - 0.06 * d) + 0.03 * d * Math.sin(d * 4 + seed), -d * foot(u), 0.16 + fold(u, d) + 0.09 * d * Math.sin(d * 2.6 + u * 1.2 + seed) + 0.16 * Math.max(0, d - 0.86) ** 1.2 * 7 * (0.6 + 0.4 * Math.sin(u * 5 + seed))]
  const s = y.of("laneBanner")
  // A dark hem, a gold band inside it, and rows and columns set where each begins, so its edge is clean.
  const [hem, band] = p.shield ? [0.07, 0.13] : [0.045, 0.115]
  const set = (edges: number[], n: number) => [...Array.from({ length: n + 1 }, (_, i) => i / n).filter((q) => edges.every((e) => Math.abs(q - e) > 0.35 / n)), ...edges.flatMap((e) => [e - 0.0012, e + 0.0012])].sort((a, b) => a - b)
  const [us, vs] = [set([hem / w, band / w, 1 - band / w, 1 - hem / w], 40), set([hem / h, band / h], 44)]
  const [U, V] = [(u: number) => us[Math.round(u * (us.length - 1))], (v: number) => vs[Math.round(v * (vs.length - 1))]]
  s.sheet(us.length - 1, vs.length - 1, (u, v) => hang(U(u), 1 - V(v)), (u, v) => [U(u) * w, V(v) * h], (u, v) => {
    const [a, b] = [U(u), V(v)]
    const e = Math.min(a * w, (1 - a) * w, b * h)
    return mul(e < hem ? mul(tone, 0.28) : e < band ? trim : tone, 0.8 + 0.2 * b + 0.24 * (fold(a, 1 - b) / deep(1 - b)))
  })
  // Gold work, laid a hair in front of the cloth and hanging as it hangs. Points are in halves of the width from its heart.
  const heart = 0.4
  let proud = 0.012
  const pin = (x: number, z0: number): P3 => add(hang(0.5 + x / 2, ((heart * h - (z0 * w) / 2) * 0.9) / foot(0.5 + x / 2)), Z, proud)
  const stroke = (path: P2[], k: number, thin = 1, hue: P3 = mul(trim, 1.15)) => {
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [path[i], path[i + 1]]
      const q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const [nx, nz] = [(-(b[1] - a[1]) / q) * k, ((b[0] - a[0]) / q) * k]
      const [f, g] = [lerp(1, thin, i / (path.length - 1)), lerp(1, thin, (i + 1) / (path.length - 1))]
      s.quad(pin(a[0] - nx * f, a[1] - nz * f), pin(b[0] - nx * g, b[1] - nz * g), pin(b[0] + nx * g, b[1] + nz * g), pin(a[0] + nx * f, a[1] + nz * f), [0, 0], [0.1, 0], [0.1, 0.05], [0, 0.05], hue)
    }
  }
  if (p.thorn) {
    for (const q of [0.62, 0.7]) stroke(Array.from({ length: 41 }, (_, i): P2 => [Math.cos((i / 40) * TAU) * q, Math.sin((i / 40) * TAU) * q]), q > 0.65 ? 0.022 : 0.01)
    const stem = (t: number): P2 => [0.07 * Math.sin(t * 5), lerp(-0.56, 0.54, t)]
    stroke(Array.from({ length: 15 }, (_, i) => stem(i / 14)), 0.04, 0.35)
    for (let i = 0; i < 9; i++) {
      const [x, z0] = stem(0.12 + i * 0.09)
      const e = i % 2 ? 1 : -1
      const long = 0.36 * (1 - 0.055 * i)
      const twig = (t: number): P2 => [x + e * long * t, z0 + long * (0.35 * t + 0.35 * t * t)]
      stroke(Array.from({ length: 6 }, (_, j) => twig(j / 5)), 0.024, 0.15)
      for (const t of [0.4, 0.72]) { const c = twig(t); stroke([c, [c[0] + e * 0.03, c[1] + 0.1]], 0.014, 0.1); stroke([c, [c[0] + e * 0.08, c[1] - 0.05]], 0.012, 0.1) }
    }
  }
  if (p.shield) {
    // The city's arms worked in gold thread: a shield quilted in lozenges, a dark red castle on it, and three lozenges over.
    const wide = (t: number) => 0.52 * Math.sqrt(Math.max(0, 1 - (t * 0.995) ** 2.6))
    const [head, tall] = [0.52, 1.24]
    s.sheet(26, 32, (u, v) => pin((2 * u - 1) * wide(1 - v), head - (1 - v) * tall), (u, v) => [u * w * 0.5, v * w * 0.6], (u, v) => {
      const [x, zed] = [(2 * u - 1) * wide(1 - v), (1 - v) * tall]
      const q = Math.abs(((x + zed + 9) * 7) % 1) < 0.2 || Math.abs(((x - zed + 9) * 7) % 1) < 0.2
      return mul(trim, q ? 0.66 : 0.95)
    })
    proud = 0.02
    const side = Array.from({ length: 21 }, (_, i): P2 => { const t = 1 - (1 - i / 20) ** 1.7; return [wide(t), head - t * tall] })
    for (const e of [-1, 1]) { stroke(side.map(([a, b]): P2 => [a * e, b]), 0.03, 1, mul(trim, 1.4)); stroke(side.map(([a, b]): P2 => [a * e * 0.87, head - 0.07 + (b - head) * 0.87]), 0.011, 1, mul(tone, 0.5)) }
    stroke([[-0.52, head], [0, head], [0.52, head]], 0.03, 1, mul(trim, 1.4))
    stroke([[-0.45, head - 0.07], [0.45, head - 0.07]], 0.011, 1, mul(tone, 0.5))
    const dark = mul(tone, 0.6)
    stroke([[-0.3, -0.2], [0.3, -0.2]], 0.045, 1, dark)
    for (const [a, b] of [[-0.23, 0.1], [0, 0.26], [0.23, 0.1]]) { stroke([[a, -0.18], [a, b]], 0.072, 1, dark); stroke([[a - 0.1, b], [a + 0.1, b]], 0.028, 1, dark); for (const e of [-0.08, 0, 0.08]) stroke([[a + e, b + 0.02], [a + e, b + 0.075]], 0.018, 1, dark) }
    stroke([[0, -0.2], [0, -0.06]], 0.033, 1, mul(trim, 1.2))
    stroke([[-0.24, -0.34], [-0.08, -0.29], [0.08, -0.34], [0.24, -0.29]], 0.018, 1, dark)
    for (const [x, zed, k] of [[0, 0.8, 0.075], [-0.2, 0.71, 0.05], [0.2, 0.71, 0.05]]) { const hue = mul(trim, 1.25); s.quad(pin(x - k, zed), pin(x, zed - k * 1.3), pin(x + k, zed), pin(x, zed + k * 1.3), [0, 0], [0.05, 0], [0.05, 0.05], [0, 0.05], hue, hue, hue, hue) }
  }
  tube(y.of("quayIron"), [[-w * 0.56, 0.02, 0.16], [w * 0.56, 0.02, 0.16]], 0.03, grey(1.1), { sides: 7 })
  for (const e of [-1, 1]) {
    turned(y.of("fairGold"), [e * w * 0.58, -0.04, 0.16], ball(0.06), WHITE, { sides: 10 })
    tube(y.of("quayIron"), [[e * w * 0.4, 0.02, 0.16], [e * w * 0.4, 0.02, 0]], 0.02, grey(1), { sides: 5 })
  }
  y.pour()
})
// The pole a great banner hangs from: a peeled trunk with a turned knob on either end, bound in studded iron.
export const lanePole = defineBuilder(z.object({ w: size(20) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const [wood, iron] = [y.of("quayOak"), y.of("quayIron")]
  const L = p.w / 2 + 0.36
  const grain = (a: number, t: number) => 0.62 + 0.7 * lump(Math.floor(a * 3.1) * 2.3, t * 2.2)
  tube(wood, Array.from({ length: 13 }, (_, i): P3 => [lerp(-L, L, i / 12), 0.1 + 0.007 * Math.sin(i * 1.7), 0.006 * Math.cos(i * 2.1)]), (t) => 0.1 + 0.014 * lump(t * 9, 2), (t, a) => mul([1.02, 0.98, 0.9], grain(a, t * 9)), { sides: 14 })
  for (const e of [-1, 1]) {
    const knob = (x: number): P3 => [e * (L + x), 0.1, 0]
    const axis: P3 = [e, 0, 0]
    turned(wood, knob(-0.03), [[0.1, 0], [0.145, 0.015], [0.21, 0.07], [0.255, 0.15], [0.272, 0.25], [0.256, 0.35], [0.206, 0.435], [0.13, 0.487], [0.05, 0.508], [0.001, 0.51]], (t, a) => mul([1.08, 1.02, 0.92], grain(a, t * 2)), { sides: 28, axis })
    for (const [x, R, wide] of [[-0.34, 0.11, 0.1], [0.12, 0.272, 0.085]]) {
      turned(iron, knob(x), [[R - 0.01, 0], [R + 0.012, 0.004], [R + 0.012, wide - 0.004], [R - 0.01, wide]], [1.0, 1.22, 1.5], { sides: 28, axis })
      for (let i = 0; i < 10; i++) { const g = (i / 10) * TAU; const d: P3 = [0, Math.cos(g), Math.sin(g)]; turned(iron, add(knob(x + wide / 2), d, R + 0.01), [[0.02, 0], [0.016, 0.01], [0.001, 0.016]], [2.3, 2.6, 3], { sides: 6, axis: d }) }
    }
    // An iron boss over its end.
    turned(iron, knob(0.466), [[0.085, 0], [0.08, 0.02], [0.05, 0.028], [0.001, 0.03]], [1.3, 1.55, 1.85], { sides: 18, axis })
  }
  y.pour()
})
// A half cask of flowers.
export const laneTub = defineBuilder(z.object({ k: num(0.3, 3).default(1), bloom: hexed.default("#b3231f"), count: z.number().int().min(0).max(200).default(46) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const { k } = p
  turned(y.of("quayOak"), [0, 0, 0], [[0.25 * k, 0], [0.34 * k, 0.4 * k], [0.35 * k, 0.44 * k], [0.31 * k, 0.44 * k], [0.3 * k, 0.36 * k], [0.01, 0.38 * k]], (_f, a) => grey(0.8 + 0.35 * lump(Math.floor(a * 15) * 3.1, 2)), { sides: 15 })
  for (const [v, q] of [[0.09, 0.275], [0.33, 0.33]]) turned(y.of("quayIron"), [0, v * k, 0], [[q * k, 0], [(q + 0.012) * k, 0.004], [(q + 0.02) * k, 0.045 * k], [q * k, 0.05 * k]], WHITE, { sides: 15 })
  const s = y.of("laneLeaf")
  const dome = (): [P3, P3] => { const a = r(0, TAU); const e = r(0.05, 1.45); const d: P3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; return [add([0, 0.4 * k, 0], [d[0], d[1] * 0.85, d[2]], 0.42 * k * r(0.75, 1.08)), d] }
  for (let i = 0; i < 120; i++) { const [o, d] = dome(); leafAt(s, o, d, r(0.09, 0.15) * k, mul(r.pick(GREENS), r(0.7, 1.4)), r) }
  const red = dye(p.bloom, 1.2)
  for (let i = 0; i < p.count; i++) {
    const [o, d] = dome()
    const side = unit(cross(Math.abs(d[1]) > 0.9 ? X : UP, d))
    const top = cross(d, side)
    const c = add(o, d, 0.05 * k)
    const q = r(0.035, 0.06) * k
    const tone = mul(red, r(0.75, 1.35))
    const spin = r(0, TAU)
    for (let j = 0; j < 5; j++) {
      const tip = (a: number, m: number): P3 => add(add(add(c, side, Math.cos(a) * q * m), top, Math.sin(a) * q * m), d, 0.012 * m)
      const a = spin + (j / 5) * TAU
      s.quad(c, tip(a - 0.5, 0.8), tip(a, 1.15), tip(a + 0.5, 0.8), [0, 0], [0.05, 0], [0.05, 0.05], [0, 0.05], mul(tone, 0.6), tone, mul(tone, 1.15), tone)
    }
    s.quad(add(c, d, 0.01), add(add(c, side, q * 0.25), d, 0.012), add(add(c, top, q * 0.25), d, 0.012), add(add(c, side, -q * 0.25), d, 0.012), [0, 0], [0.02, 0], [0.02, 0.02], [0, 0.02], [0.75, 0.5, 0.08])
  }
  y.pour()
})
// A climbing rose up a wall, `at` the foot of the wall and facing out of it.
export const laneVine = defineBuilder(z.object({ w: size(10).default(2.4), h: size(14).default(5), leaves: z.number().int().min(20).max(5000).default(1400), blooms: z.number().int().min(0).max(600).default(90), bloom: hexed.default("#c0304a"), green: hexed.default("#86a03a") }).strict(), (ctx, p) => {
  const y = new Yard(seen(ctx))
  const r = ctx.rand
  const s = y.of("laneLeaf")
  const stems = Array.from({ length: 7 }, (_, i) => {
    const [x0, x1, top] = [r(-0.12, 0.12) * p.w, (i / 6 - 0.5) * p.w * 0.9, p.h * r(0.7, 1)]
    return curve([[x0, -0.05, 0.05], [lerp(x0, x1, 0.4) + r(-0.15, 0.15), top * 0.35, 0.08], [x1 * 0.85 + r(-0.2, 0.2), top * 0.7, 0.06], [x1, top, 0.1]], 16)
  })
  for (const path of stems) tube(y.of("quayOak"), path, (t) => [lerp(0.034, 0.008, t), lerp(0.034, 0.008, t)], grey(0.55), { sides: 5, caps: false })
  const spray = (out: number): P3 => { const t = r() ** 0.6; const q = 0.12 + 0.34 * t; return add(stems[Math.floor(r() * stems.length)][Math.min(16, Math.floor(t * 17))], [r(-q, q), r(-q, q * 0.7), r(0.02, out)]) }
  const green = dye(p.green, 1.15)
  for (let i = 0; i < p.leaves; i++) { const o = spray(0.2); leafAt(s, o, unit([r(-0.7, 0.7), r(-0.1, 0.7), 1]), r(0.045, 0.1), mul(green, r(0.5, 1.45) * (0.55 + 2.4 * o[2])), r) }
  const red = dye(p.bloom, 1.2)
  for (let i = 0; i < p.blooms; i++) {
    const o = add(spray(0.12), Z, 0.12)
    const [q, tone, spin] = [r(0.03, 0.05), mul(red, r(0.75, 1.35)), r(0, TAU)]
    // Three whorls of round petals, the inner ones standing up.
    for (const [n, m, lift1, k] of [[5, 1.15, 0.004, 1], [5, 0.8, 0.018, 0.82], [3, 0.45, 0.03, 0.62]]) {
      const tip = (a: number, f: number): P3 => add(o, [Math.cos(a) * q * m * f, Math.sin(a) * q * m * f, lift1 + 0.012 * f])
      for (let j = 0; j < n; j++) { const a = spin + k * 2 + (j / n) * TAU; s.quad(add(o, Z, lift1), tip(a - 0.62, 0.86), tip(a, 1.08), tip(a + 0.62, 0.86), [0, 0], [0.05, 0], [0.05, 0.05], [0, 0.05], mul(tone, 0.45 * k), mul(tone, k), mul(tone, 1.2 * k), mul(tone, k)) }
    }
  }
  y.pour()
})
// A range of peaks a long way off, facing +z: great masses broken into ridges, with snow where it can lie.
export const lanePeaks = defineBuilder(z.object({ length: size(2500).default(1200), height: size(700).default(300), deep: size(600).default(200), cell: size(400).default(130), snow: num(0, 2).default(0.62), seed: num(0, 60).default(11) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const { cell, seed } = p
  const ridge = (x: number, zed: number) => {
    const [a, b] = [x / cell + 0.45 * lump((x / cell) * 1.3, (zed / cell) * 1.3, seed + 9), zed / cell + 0.45 * lump((x / cell) * 1.3 + 7, (zed / cell) * 1.3, seed + 4)]
    let [total, amp, f, w] = [0, 0.5, 1, 1]
    for (let o = 0; o < 7; o++) { const n = (1 - Math.abs(2 * lump(a * f + o * 17.3, b * f + o * 5.1, seed) - 1)) ** 1.25 * w; total += n * amp; w = Math.min(1, n * 1.7); amp *= 0.5; f *= 2.07 }
    return total
  }
  const tall = (u: number, v: number) => {
    const [x, zed] = [(u - 0.5) * p.length, -p.deep * v]
    return Math.sin(Math.PI * Math.min(1, Math.max(0, 0.04 + u * 0.92))) ** 0.35 * Math.min(1, v / 0.8) ** 0.9 * (0.16 + 0.3 * lump(x / (cell * 1.9) + 3, 1.7, seed + 2) + 0.8 * ridge(x, zed))
  }
  const [du, dv] = [0.0011, 0.0065]
  const sun = unit([-0.62, 0.42, 0.52])
  y.of("squarePeak").sheet(500, 80, (u, v) => [(u - 0.5) * p.length, p.height * tall(u, v), -p.deep * v], (u, v) => [u * p.length, v * p.height], (u, v) => {
    const h = tall(u, v)
    const [sx, sz] = [((tall(u + du, v) - tall(u - du, v)) * p.height) / (2 * du * p.length), (-(tall(u, v + dv) - tall(u, v - dv)) * p.height) / (2 * dv * p.deep)]
    const n = unit([-sx, 1, -sz])
    // Lit from one side, and blue on the other with a day's air between.
    const day = step(0.18, 0.72, n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2] + 0.12 * (lump((u * p.length) / 9, v * 15, seed + 8) - 0.5))
    // Snow lies on the shoulders and in the gullies and slides off the steep, so the rock shows through it in ribs.
    const lies = step(0, 0.1, (h - p.snow) * 1.1 + (lump((u * p.length) / 12, v * 18, seed + 5) - 0.5) * 0.5 - (Math.hypot(sx, sz) - 1.35) * 0.32)
    return lerp3(lerp3([0.1, 0.17, 0.31], [0.3, 0.38, 0.52], day), lerp3([0.34, 0.5, 0.8], [0.98, 1.04, 1.16], day), lies)
  })
  y.pour()
})
// A stone turret with a stone cone on it, for the corners of a keep.
export const laneTurret = defineBuilder(z.object({ r: size(6).default(1.5), h: size(80).default(30), cap: size(30).default(9) }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const s = y.of("laneAshlar")
  turned(s, [0, 0, 0], [[p.r, 0], [p.r, p.h - 1.4], [p.r * 1.22, p.h - 0.7], [p.r * 1.22, p.h], [p.r * 1.02, p.h + 0.1]], (f) => grey(0.8 + 0.25 * f), { sides: 10 })
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; block(s, { o: [Math.cos(a) * p.r * 1.12, 0, Math.sin(a) * p.r * 1.12], right: [Math.sin(a), 0, -Math.cos(a)], out: [Math.cos(a), 0, Math.sin(a)] }, -p.r * 0.2, p.h, p.r * 0.2, p.h + 0.75, 0.12, grey(1), ctx.rand) }
  turned(s, [0, p.h, 0], [[p.r * 1.0, 0], [p.r * 0.52, p.cap * 0.45], [p.r * 0.2, p.cap * 0.8], [0.03, p.cap]], (f, a) => grey((0.95 - 0.25 * f) * (0.85 + 0.25 * lump(Math.floor(a * 10) * 3.1, 2))), { sides: 10 })
  for (const v of [0.2, 0.42, 0.62]) turned(s, [0, p.h + p.cap * v, 0], [[p.r * (1 - v * 1.12) + 0.02, -0.12], [p.r * (1 - v * 1.12) + 0.12, 0], [p.r * (1 - v * 1.12), 0.14]], grey(1.1), { sides: 10 })
  turned(y.of("fairIron"), [0, p.h + p.cap - 0.2, 0], [[0.09, 0], [0.03, 1.4], [0, 1.5]], WHITE, { sides: 6 })
  y.pour()
})
// Worn paving in stones of every shape, laid over each area [x0, z0, x1, z1].
type Area = [number, number, number, number]
const side4 = num(-300, 300)
export const laneSlabs = defineBuilder(z.object({ areas: z.array(z.tuple([side4, side4, side4, side4])).min(1).max(8), size: num(0.25, 3).default(0.62), lift: num(0, 0.2).default(0), worn: z.boolean().default(false), round: z.tuple([side4, side4, num(0.1, 5)]).optional() }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const s = y.of("laneSlab")
  const grit = y.of("laneGrit")
  const TONES = ["#e6d3ae", "#c9b288", "#efe0c0", "#b39a74", "#d8c3a0", "#a39078", "#d9b98c", "#bfb3a0", "#cfa987"].map((c) => dye(c, 1.3))
  const half = (ring: P2[], m: P2, n: P2): P2[] => ring.flatMap((a, i): P2[] => {
    const b = ring[(i + 1) % ring.length]
    const [da, db] = [(a[0] - m[0]) * n[0] + (a[1] - m[1]) * n[1], (b[0] - m[0]) * n[0] + (b[1] - m[1]) * n[1]]
    const cross1: P2[] = da * db < 0 ? [[lerp(a[0], b[0], da / (da - db)), lerp(a[1], b[1], da / (da - db))]] : []
    return da <= 0 ? [a, ...cross1] : cross1
  })
  const stones: P2[][] = []
  const lay = (cut: P2[], tone: P3) => {
    if (cut.length < 3) return
    let area = 0
    for (let k = 0; k < cut.length; k++) { const [a, b] = [cut[k], cut[(k + 1) % cut.length]]; area += (a[0] * b[1] - b[0] * a[1]) / 2 }
    if (Math.abs(area) < 0.006) return
    // Rub the corners off, near enough to be seen.
    const near = p.worn || cut[0][1] > -22
    const ring = near ? cut.flatMap((a, k): P2[] => { const b = cut[(k + 1) % cut.length]; const t = p.worn ? r(0.03, 0.11) : r(0.05, 0.17); return [[lerp(a[0], b[0], t), lerp(a[1], b[1], t)], [lerp(a[0], b[0], 1 - t), lerp(a[1], b[1], 1 - t)]] }) : cut
    const [mx, mz] = [ring.reduce((q, a) => q + a[0], 0) / ring.length, ring.reduce((q, a) => q + a[1], 0) / ring.length]
    if (p.worn) {
      // Trodden round by centuries: a low lump of a stone, its edges down in the dirt.
      const sides = ring.map((a, k) => Math.hypot(ring[(k + 1) % ring.length][0] - a[0], ring[(k + 1) % ring.length][1] - a[1]))
      const all = sides.reduce((a, b) => a + b, 0)
      const loop = area < 0 ? [...ring].reverse() : ring
      stones.push(loop)
      const spans = area < 0 ? [...sides.slice(0, -1).reverse(), sides[sides.length - 1]] : sides
      const rim = (u: number): P2 => { let d = (u % 1) * all; for (let k = 0; k < loop.length; k++) { if (d <= spans[k] || k === loop.length - 1) { const t = Math.min(1, d / (spans[k] || 1)); const b = loop[(k + 1) % loop.length]; return [lerp(loop[k][0], b[0], t), lerp(loop[k][1], b[1], t)] } d -= spans[k] } return loop[0] }
      const n = Math.min(26, Math.max(12, Math.round(all / 0.075)))
      const [ou, ov, high, tx, tz] = [r(0, 6), r(0, 6), r(0, 0.018), r(-0.02, 0.02), r(-0.02, 0.02)]
      const levels = [0, 0.5, 0.88, 0.965, 1]
      const at = (u: number, v: number): P3 => {
        const q = levels[Math.round(v * 4)]
        const [a, b] = rim(u)
        const wobble = 1 - 0.07 * lumps(a * 9, b * 9) ** 2
        const [x, zed] = [lerp(mx, a, q * wobble), lerp(mz, b, q * wobble)]
        const fall = [0, 0.001, 0.003, 0.0125, 0.05][Math.round(v * 4)]
        return [x, p.lift + 0.012 + high + (x - mx) * tx + (zed - mz) * tz + (lumps(x * 5.5, zed * 5.5) - 0.5) * 0.02 * (q < 1 ? 1 : 0) - fall, zed]
      }
      s.sheet(n, 4, at, (u, v) => { const [x, , zed] = at(u, v); return [x + ou, zed + ov] }, (u, v) => { const [x, , zed] = at(u, v); const moss = v > 0.7 ? step(0.45, 0.7, lumps(x * 3.1 + 9, zed * 3.1)) * 0.55 : 0; return lerp3(mul(tone, [1, 1, 0.96, 0.7, 0.34][Math.round(v * 4)]), [0.16, 0.19, 0.07], moss) })
      return
    }
    // Trodden nearly flush: a finger's breadth is a lot.
    const [high, tx, tz, lip] = [r(0, 0.009), r(-0.009, 0.009), r(-0.009, 0.009), near ? 0.013 : 0.01]
    const [ou, ov] = [r(0, 6), r(0, 6)]
    const top = ring.map((a): P3 => { const e = unit([a[0] - mx, 0, a[1] - mz]); const q: P2 = [a[0] - e[0] * lip, a[1] - e[2] * lip]; return [q[0], p.lift + high + (q[0] - mx) * tx + (q[1] - mz) * tz, q[1]] })
    const mark = (a: P3 | P2, d = 0): P2 => [a[0] + ou, (a.length > 2 ? (a as P3)[2] : a[1]) + ov + d]
    for (let k = 0; k < ring.length; k++) {
      const g = (k + 1) % ring.length
      s.quad([ring[k][0], p.lift - 0.016, ring[k][1]], [ring[g][0], p.lift - 0.016, ring[g][1]], top[g], top[k], mark(ring[k], 0.02), mark(ring[g], 0.02), mark(top[g]), mark(top[k]), mul(tone, 0.5), mul(tone, 0.5), mul(tone, 0.97), mul(tone, 0.97))
      if (k > 0 && k < ring.length - 1) s.tri(top[0], top[k], top[k + 1], mark(top[0]), mark(top[k]), mark(top[k + 1]), tone)
    }
  }
  // A stone dressed to the edge of a round one: the part of its cell outside the round, laid in strips out from it.
  const dress = (cell: P2[], [hx, hz, R]: [number, number, number], c: P2, tone: P3) => {
    const d = Math.hypot(c[0] - hx, c[1] - hz)
    const e: P2 = [(c[0] - hx) / d, (c[1] - hz) / d]
    const ring = half(cell, [hx + e[0] * R * 0.75, hz + e[1] * R * 0.75], [-e[0], -e[1]])
    if (ring.length < 3) return
    const angles = ring.map((a) => Math.atan2((a[1] - hz) * e[0] - (a[0] - hx) * e[1], (a[0] - hx) * e[0] + (a[1] - hz) * e[1]))
    const [lo, hi] = [Math.min(...angles) + 0.002, Math.max(...angles) - 0.002]
    const n = Math.max(2, Math.ceil(((hi - lo) * R) / 0.08))
    const spans = Array.from({ length: n + 1 }, (_, i) => {
      const a = lerp(hi, lo, i / n)
      const w: P2 = [Math.cos(a) * e[0] - Math.sin(a) * e[1], Math.cos(a) * e[1] + Math.sin(a) * e[0]]
      const hits = ring.flatMap((p0, k) => {
        const p1 = ring[(k + 1) % ring.length]
        const [vx, vz, qx, qz] = [p1[0] - p0[0], p1[1] - p0[1], p0[0] - hx, p0[1] - hz]
        const det = w[0] * vz - w[1] * vx
        if (Math.abs(det) < 1e-9) return []
        const along = (qx * w[1] - qz * w[0]) / det
        return along < 0 || along > 1 ? [] : [(qx * vz - qz * vx) / det]
      })
      return { w, from: Math.max(R, Math.min(...hits)), to: Math.max(...hits) }
    }).filter((q) => Number.isFinite(q.to) && q.to > q.from + 0.03)
    if (spans.length < 2) return
    const [high, ou, ov, lip] = [p.lift + r(0, 0.007), r(0, 6), r(0, 6), 0.011]
    const at = (w: P2, t: number, y0: number): P3 => [hx + w[0] * t, y0, hz + w[1] * t]
    const mark = (a: P3, more = 0): P2 => [a[0] + ou, a[2] + ov + more]
    const rows = spans.map(({ w, from, to }) => ({ low: [at(w, from, p.lift - 0.016), at(w, to, p.lift - 0.016)], top: [at(w, from + lip, high), at(w, to - lip, high)] }))
    const side = (a: P3, b: P3, ta: P3, tb: P3) => s.quad(a, b, tb, ta, mark(a, 0.02), mark(b, 0.02), mark(tb), mark(ta), mul(tone, 0.5), mul(tone, 0.5), mul(tone, 0.97), mul(tone, 0.97))
    for (let i = 0; i < rows.length - 1; i++) {
      const [a, b] = [rows[i], rows[i + 1]]
      s.quad(a.top[1], b.top[1], b.top[0], a.top[0], mark(a.top[1]), mark(b.top[1]), mark(b.top[0]), mark(a.top[0]), tone)
      side(a.low[1], b.low[1], a.top[1], b.top[1])
      side(b.low[0], a.low[0], b.top[0], a.top[0])
    }
    const [a, z] = [rows[0], rows[rows.length - 1]]
    side(a.low[0], a.low[1], a.top[0], a.top[1])
    side(z.low[1], z.low[0], z.top[1], z.top[0])
  }
  for (const [x0, z0, x1, z1] of p.areas as Area[]) {
    // Grit and dirt between them.
    if (p.worn) {
      // Trodden dirt, lumpy, with moss where nobody walks and grass standing in it.
      const lie = (x: number, zed: number) => (p.round && Math.hypot(x - p.round[0], zed - p.round[1]) < p.round[2] + 0.02 ? 0.006 + 0.008 * lumps(x * 9, zed * 9) : Math.max(0.004, Math.min(p.lift - 0.006, p.lift - 0.034 + 0.05 * lumps(x * 3.7, zed * 3.7) + 0.012 * lumps(x * 17, zed * 17))))
      const [m, n] = [Math.round((x1 - x0) / 0.12), Math.round((z1 - z0) / 0.12)]
      grit.sheet(m, n, (u, v) => { const [x, zed] = [lerp(x0, x1, u), lerp(z1, z0, v)]; return [x, lie(x, zed), zed] }, (u, v) => [lerp(x0, x1, u), lerp(z1, z0, v)], (u, v) => { const [x, zed] = [lerp(x0, x1, u), lerp(z1, z0, v)]; const side = Math.abs(v - 0.5) * 2; return lerp3(grey(0.5 + 0.5 * lumps(x * 6, zed * 6)), [0.34, 0.42, 0.13], step(0.42, 0.72, lumps(x * 1.9 + 5, zed * 1.9) * 0.8 + side * 0.3) * 0.85) })
    }
    const [gx, gz] = p.worn ? [0, 0] : [Math.max(1, Math.round((x1 - x0) / 2)), Math.max(1, Math.round((z1 - z0) / 2))]
    for (let i = 0; i < gx; i++) for (let j = 0; j < gz; j++) { const [a, b, c, d] = [lerp(x0, x1, i / gx), lerp(x0, x1, (i + 1) / gx), lerp(z0, z1, j / gz), lerp(z0, z1, (j + 1) / gz)]; const h = p.lift - 0.012; grit.quad([a, h, d], [b, h, d], [b, h, c], [a, h, c], [a, -d], [b, -d], [b, -c], [a, -c], grey(p.lift ? 0.42 : 0.62)) }
    const [nx, nz] = [Math.max(1, Math.round((x1 - x0) / p.size)), Math.max(1, Math.round((z1 - z0) / (p.size * 0.84)))]
    const [dx, dz] = [(x1 - x0) / nx, (z1 - z0) / nz]
    // Big stones where a cell is left empty, small ones where it holds two.
    const spot = Array.from({ length: nz + 6 }, (_, j) => Array.from({ length: nx + 6 }, (_, i): P2[] => { const q = r(); return Array.from({ length: q < 0.2 ? 0 : q < 0.82 ? 1 : 2 }, (): P2 => [x0 + (i - 2.5 + (j % 2 ? 0.25 : -0.25) + r(-0.42, 0.42)) * dx, z0 + (j - 2.5 + r(-0.42, 0.42)) * dz]).filter((c) => !p.round || Math.hypot(c[0] - p.round[0], c[1] - p.round[1]) > p.round[2] + 0.1) }))
    for (let j = 1; j < nz + 5; j++) for (let i = 1; i < nx + 5; i++) for (const c of spot[j][i]) {
      const far = p.size * 1.9
      const [a0, a1, b0, b1] = [Math.max(x0, c[0] - far), Math.min(x1, c[0] + far), Math.max(z0, c[1] - far), Math.min(z1, c[1] + far)]
      if (a1 - a0 < 0.02 || b1 - b0 < 0.02) continue
      let ring: P2[] = [[a0, b0], [a0, b1], [a1, b1], [a1, b0]]
      for (let q = -3; q <= 3 && ring.length > 2; q++) for (let k = -3; k <= 3; k++) for (const o of spot[j + q]?.[i + k] ?? []) {
        if (o === c || ring.length < 3) continue
        const n: P2 = [o[0] - c[0], o[1] - c[1]]
        const d = Math.hypot(n[0], n[1]) || 1
        if (d > far * 1.6) continue
        const gap = p.worn ? 0.002 + 0.008 * lump(c[0] + o[0], c[1] + o[1]) : 0.004 + 0.008 * lump(c[0] + o[0], c[1] + o[1])
        ring = half(ring, [(c[0] + o[0]) / 2 - (n[0] / d) * gap, (c[1] + o[1]) / 2 - (n[1] / d) * gap], n)
      }
      if (ring.length < 3) continue
      const tone = mul(r.pick(TONES), r(0.66, 1.16) * (0.72 + 0.56 * lumps(c[0] * 0.35, c[1] * 0.35)))
      // One in ten has cracked across.
      const round = p.round
      // Those round a round stone are dressed to its edge.
      if (round && Math.hypot(c[0] - round[0], c[1] - round[1]) < round[2] + far) {
        const [hx, hz, R] = round
        const reach = ring.some((a, i) => { const b = ring[(i + 1) % ring.length]; const [vx, vz] = [b[0] - a[0], b[1] - a[1]]; const t = Math.min(1, Math.max(0, ((hx - a[0]) * vx + (hz - a[1]) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(a[0] + vx * t - hx, a[1] + vz * t - hz) < R })
        if (reach && !p.worn) { dress(ring, round, c, tone); continue }
        if (reach) { lay(half(ring, [hx + ((c[0] - hx) * R) / Math.hypot(c[0] - hx, c[1] - hz), hz + ((c[1] - hz) * R) / Math.hypot(c[0] - hx, c[1] - hz)], [hx - c[0], hz - c[1]]), tone); continue }
      }
      if (c[1] > -22 && r() < 0.1) { const a = r(0, TAU); const n: P2 = [Math.cos(a), Math.sin(a)]; lay(half(ring, [c[0] - n[0] * 0.003, c[1] - n[1] * 0.003], n), tone); lay(half(ring, [c[0] + n[0] * 0.003, c[1] + n[1] * 0.003], [-n[0], -n[1]]), mul(tone, r(0.9, 1.05))) }
      else lay(ring, tone)
    }
    if (p.worn) {
      const g = r.fork("grass")
      const leaf = y.of("laneLeaf")
      const inside = (x: number, zed: number) => stones.some((q) => { let odd = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > zed !== q[j][1] > zed && x < ((q[j][0] - q[i][0]) * (zed - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) odd = !odd; return odd })
      for (let i = 0; i < (x1 - x0) * (z1 - z0) * 70; i++) {
        const [x, zed] = [g(x0, x1), g(z0, z1)]
        const side = Math.abs((zed - z0) / (z1 - z0) - 0.5) * 2
        if (p.round && Math.hypot(x - p.round[0], zed - p.round[1]) < p.round[2] + 0.02) continue
        // Thickest where nobody walks, and only where no stone lies.
        if (lumps(x * 1.7 + 2, zed * 1.7) < 0.56 - side * 0.3 || inside(x, zed)) continue
        const hue = dye(g.pick(["#7d7440", "#6d7a3a", "#8c7a48", "#55632f"]), g(0.7, 1.3))
        const tuft = g() < 0.16
        for (let k = 0; k < (tuft ? 24 : 8); k++) { const [a, L, bend] = [g(0, TAU), (tuft ? g(0.06, 0.15) : g(0.03, 0.08)) * (1 + side * 0.5), g(0.3, 1)]; const o: P3 = [x + g(-0.03, 0.03), p.lift - 0.03, zed + g(-0.03, 0.03)]; const d: P3 = [Math.cos(a), 0, Math.sin(a)]; const w: P3 = [-d[2] * 0.0022, 0, d[0] * 0.0022]; const [mid, tip] = [add(add(o, UP, L * 0.6 + 0.02), d, L * bend * 0.3), add(add(o, UP, L * 0.95 + 0.02), d, L * bend)]; leaf.quad(sub(o, w), add(o, w), add(mid, w, 0.8), sub(mid, w), [0, 0], [0.01, 0], [0.01, 0.1], [0, 0.1], mul(hue, 0.45), mul(hue, 0.45), hue, hue); leaf.tri(sub(mid, w), add(mid, w, 0.8), tip, [0, 0], [0.01, 0], [0, 0.1], mul(hue, 1.15)) }
      }
    }
  }
  y.pour()
})
// A small broad tree, such as grows out of a square's paving: a forked trunk and clouds of leaves.
export const laneTree = defineBuilder(z.object({ h: size(20).default(6.4), spread: size(10).default(2.5), leaves: z.number().int().min(50).max(6000).default(2600), green: hexed.default("#7d9a34") }).strict(), (ctx, p) => {
  const y = new Yard(ctx)
  const r = ctx.rand
  const wood = y.of("quayOak")
  const s = y.of("laneLeaf")
  const fork: P3 = [0.12, p.h * 0.36, 0.05]
  tube(wood, curve([[0, -0.1, 0], [0.1, p.h * 0.16, 0.06], fork], 7), (t) => { const q = lerp(0.24, 0.15, t) + 0.12 * (1 - t) ** 6; return [q, q] }, grey(0.62), { sides: 10 })
  const crowns: [P3, number][] = [[[0.1, p.h * 0.86, 0], p.spread * 0.5]]
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + r(-0.3, 0.3)
    const q = p.spread * r(0.45, 0.8)
    const o: P3 = [Math.cos(a) * q, p.h * r(0.5, 0.82), Math.sin(a) * q]
    tube(wood, curve([fork, add(lerp3(fork, o, 0.5), UP, 0.25), o], 6), (t) => [lerp(0.1, 0.025, t), lerp(0.1, 0.025, t)], grey(0.6), { sides: 6, caps: false })
    crowns.push([o, p.spread * r(0.32, 0.46)])
  }
  const green = dye(p.green, 1.15)
  for (let i = 0; i < p.leaves; i++) {
    const [o, q] = crowns[i % crowns.length]
    const d = unit([r(-1, 1), r(-0.7, 1), r(-1, 1)])
    const at = add(o, [d[0], d[1] * 0.72, d[2]], q * r(0.62, 1.08))
    leafAt(s, at, unit(add(d, [r(-0.6, 0.6), 0.5, r(-0.6, 0.6)])), r(0.12, 0.23), mul(green, r(0.65, 1.35) * lerp(0.42, 1.15, (d[1] + 0.7) / 1.7)), r)
  }
  y.pour()
})
export const LANES = { laneArrow, lanePool, laneTurret, laneSlabs, laneTree, laneVine, laneKeep, laneBanner, laneTub, lanePeaks, laneString, laneHouse, laneLantern, laneSign, laneLine, laneRunnel, laneKerb, laneHideout, laneTower, laneScrap, laneSpires, laneCloth, laneMark, laneSerpent, laneBastion, laneHall, laneBier, laneCandles, lanePole }
