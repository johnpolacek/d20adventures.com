import * as THREE from "three"
import { z } from "zod"
import type { Sink } from "../kit/geometry"
import { taperedSweepGeometry } from "../kit/geometry"
import { createRand, hashSeed, type Rand } from "../kit/rng"
import { add, ball, dye, grey, lerp, lerp3, mul, type P2, type P3, pole, timber, turned, unit, UP, Yard as Heap } from "./fair"
import { BUILDERS } from "./index"
import { type BuildCtx, defineBuilder, matName, num, size, vec3 } from "./types"

// Covert Cargo's river pier as Opus 5.6 builds it: old willows over a mossy gangway, and House Blackthorn's tarred oak
// tug. Each piece can stand in for a part of the set (`as`): that part's own builder runs unseen, so its footprints and
// anchors are kept to the centimetre, and only what is drawn changes. Dressed by asset-library/alternatives/willow-berth.ts.

const TAU = Math.PI * 2
const held = z.looseObject({ type: z.string() }).optional()
const mute: Sink = { add: () => null }
// Nothing unseen needs a material of its own.
const blank = new THREE.MeshBasicMaterial()
const blanks = new Proxy({} as Record<string, THREE.Material>, { get: () => blank })
function hold(ctx: BuildCtx, as: z.output<typeof held>) {
  if (!as) return
  const { type, ...rest } = as
  const def = BUILDERS[type]
  def.build({ ...ctx, b: mute, M: blanks, mat: () => blank, addObject: () => {}, place: () => {} }, def.params.parse(rest))
}
// Soft or thin things the eye sees past: rope, leaves, reeds.
const seen = (ctx: BuildCtx): BuildCtx => ({ ...ctx, b: { add: (g, m, x, o) => ctx.b.add(g, m, x, { ...o, skipSight: true }) } })
const X: P3 = [1, 0, 0]
const Z: P3 = [0, 0, 1]
const OUT = (a: P3, k = 1): P3 => mul(a, k)

// A lathe closes to a point at its ends, where a sheet has no slope to take a normal from. A normal of nothing lights as
// nothing and blacks out the frame, so such a corner takes its triangle's own, or points up.
function sound(g: THREE.BufferGeometry) {
  const [p, n] = [g.attributes.position as THREE.BufferAttribute, g.attributes.normal as THREE.BufferAttribute]
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let i = 0; i < n.count; i++) {
    if (n.getX(i) ** 2 + n.getY(i) ** 2 + n.getZ(i) ** 2 > 0.5) continue
    const t = i - (i % 3)
    a.fromBufferAttribute(p, t); b.fromBufferAttribute(p, t + 1).sub(a); c.fromBufferAttribute(p, t + 2).sub(a)
    b.cross(c)
    if (b.lengthSq() < 1e-16) b.set(0, 1, 0)
    b.normalize()
    n.setXYZ(i, b.x, b.y, b.z)
  }
  return g
}
class Yard extends Heap {
  constructor(ctx: BuildCtx) {
    super({ ...ctx, b: { add: (g, m, x, o) => ctx.b.add(sound(g), m, x, o) } })
  }
}

// A rope between two points, hanging by `sag`.
const line = (y: Yard, a: P3, b: P3, r: number, sag: number, rand: Rand, tone = 1) => pole(y.of("berthRope"), a, b, r, r, grey(tone), rand, { sides: 7, crook: 0.006, knots: false, sag })
// Turns of rope lying round a post or flat in a coil.
function turns(y: Yard, o: P3, r: number, t: number, n: number, rise: number, tone = 1) {
  const s = y.of("berthRope")
  const steps = n * 16
  const ring = (i: number) => {
    const a = (i / 16) * TAU
    const c: P3 = [o[0] + Math.cos(a) * r, o[1] + (i / 16) * rise, o[2] + Math.sin(a) * r]
    return Array.from({ length: 7 }, (_, k) => {
      const q = (k / 6) * TAU
      const d = add(mul([Math.cos(a), 0, Math.sin(a)], Math.cos(q)), UP, Math.sin(q))
      return { p: add(c, d, t), n: d }
    })
  }
  let prev = ring(0)
  for (let i = 1; i <= steps; i++) {
    const next = ring(i)
    const [v0, v1] = [((i - 1) / 16) * TAU * r, (i / 16) * TAU * r]
    for (let k = 0; k < 6; k++) {
      const [u0, u1] = [(k / 6) * TAU * t, ((k + 1) / 6) * TAU * t]
      for (const [q, uv] of [[prev[k], [u0, v0]], [prev[k + 1], [u1, v0]], [next[k + 1], [u1, v1]], [prev[k], [u0, v0]], [next[k + 1], [u1, v1]], [next[k], [u0, v1]]] as [{ p: P3; n: P3 }, P2][]) s.vertex(q.p, q.n, uv, grey(tone))
    }
    prev = next
  }
}
// A flat coil, wound from the middle out in two layers.
function coil(y: Yard, x: number, h: number, zed: number, r: number, t: number) {
  for (let k = 0; k < 3; k++) turns(y, [x, h + t, zed], r - k * t * 2, t, 1, 0, 0.95 - k * 0.12)
  for (let k = 0; k < 2; k++) turns(y, [x, h + t * 2.8, zed], r - t - k * t * 2, t, 1, 0, 1.05)
}
const bar = (y: Yard, a: P3, b: P3, r: number, rand: Rand) => pole(y.of("berthIron"), a, b, r, r, grey(1), rand, { sides: 6, crook: 0, knots: false })

// ── The tug ──────────────────────────────────────────────────────────────────
// Local to the hull: bow toward +z, deck at 0. The half breadth at the rail and the rail's height, from stern to stem.
const BEAM: P2[] = [[-8.38, 2.18], [-7.65, 2.35], [-6.64, 2.57], [-5.62, 2.7], [-4.6, 2.73], [1.48, 2.728], [2.49, 2.684], [3.51, 2.546], [4.52, 2.301], [5.54, 1.947], [6.55, 1.476], [7.57, 0.845], [8.1, 0.44], [8.42, 0.07]]
const RAIL: P2[] = [[-8.38, 1.1], [-6.64, 1.004], [-4.6, 0.95], [-0.55, 0.959], [1.48, 1.007], [3.51, 1.097], [5.54, 1.229], [7.57, 1.403], [8.42, 1.5]]
function table(t: P2[], x: number) {
  if (x <= t[0][0]) return t[0][1]
  for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return lerp(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0]))
  return t[t.length - 1][1]
}
const [STERN, STEM] = [-8.38, 8.42]
// A point on the hull's skin: `f` from stern to stem, `h` the height. It narrows below the water and rakes at the stem.
function skin(f: number, h: number, side: number, off = 0): P3 {
  const top = lerp(STERN, STEM, f)
  const rake = f > 0.8 ? ((f - 0.8) / 0.2) ** 2 * (h - 1.5) * 0.3 : f < 0.1 ? (1 - f / 0.1) * (1.1 - h) * 0.16 : 0
  const fine = f > 0.7 ? 1 - ((f - 0.7) / 0.3) * Math.max(0, 1.2 - h) * 0.2 : 1
  const full = h > 0 ? 1 : 1 - 0.05 * -h - 0.055 * h * h
  return [side * (table(BEAM, top) * fine * full + 0.06 + off), h, top + rake]
}
const nose = (f: number, side: number) => (side < 0 ? THREE.MathUtils.smoothstep(lerp(STERN, STEM, f), 6.1, 7.4) : 1)
// The port rail is open from the cabin's shoulder to the bow, where the gangway lands.
const railAt = (f: number, side: number) => {
  const at = lerp(STERN, STEM, f)
  const full = table(RAIL, at)
  return side < 0 && at > 4.02 ? lerp(0.13, full, nose(f, side)) : full
}
const STATIONS = Array.from({ length: 49 }, (_, i) => i / 48)

// A band run along the hull in one piece, `out` proud of the points it follows and `tall` high, squared off all round.
function band(y: Yard, name: string, pts: P3[], side: number, out: number, tall: number, tone: (i: number) => P3) {
  const s = y.of(name)
  let run = 0
  for (let i = 0; i + 1 < pts.length; i++) {
    const [p, q] = [pts[i], pts[i + 1]]
    const L = Math.hypot(q[0] - p[0], q[2] - p[2])
    const ring = (o: P3): P3[] => [add(o, UP, -tall / 2), add(add(o, UP, -tall / 2), X, side * out), add(add(o, UP, tall / 2 - (tall > 0.1 ? out * 0.3 : 0.004)), X, side * out), add(o, UP, tall / 2)]
    const [a, b] = [ring(p), ring(q)]
    let g = 0
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4
      const w = k % 2 ? tall : out
      const [c, d] = [mul(tone(i), k === 2 ? 1.1 : 1), mul(tone(i), k === 0 ? 0.6 : 1)]
      if (side < 0) s.quad(a[k], b[k], b[m], a[m], [g, run], [g, run + L], [g + w, run + L], [g + w, run], d, d, c, c)
      else s.quad(b[k], a[k], a[m], b[m], [g, run + L], [g, run], [g + w, run], [g + w, run + L], d, d, c, c)
      g += w
    }
    run += L
  }
}

function hull(y: Yard, r: Rand) {
  const inner = y.of("berthDeckside")
  const oak = y.of("berthOak")
  const strakes = [-2.3, -1.75, -1.42, -1.12, -0.84, -0.57, -0.31, -0.05]
  for (const side of [-1, 1]) {
    const face = (s: ReturnType<Yard["of"]>, a: P3, b: P3, c: P3, d: P3, u0: number, u1: number, v0: number, v1: number, tone: P3) =>
      side > 0 ? s.quad(b, a, d, c, [v0, u1], [v0, u0], [v1, u0], [v1, u1], mul(tone, 1.2), mul(tone, 1.2), mul(tone, 0.55), mul(tone, 0.55)) : s.quad(a, b, c, d, [v0, u0], [v0, u1], [v1, u1], [v1, u0], mul(tone, 1.2), mul(tone, 1.2), mul(tone, 0.55), mul(tone, 0.55))
    // Lapped strakes to the deck, then the bulwark's three following the sheer. Each stands proud of the one under it.
    const rows: ((f: number) => [number, number])[] = []
    for (let i = 0; i + 1 < strakes.length; i++) rows.push(() => [strakes[i], strakes[i + 1]])
    for (let k = 0; k < 4; k++) rows.push((f) => { const t = railAt(f, side); return [lerp(-0.05, t, k / 4), lerp(-0.05, t, (k + 1) / 4)] })
    rows.forEach((row, n) => {
      const s = y.of(n >= 7 ? "berthBand" : "berthTar")
      const base = (n >= 7 ? 0.95 : 1) + r(-0.2, 0.25)
      const ou = r(0, 6)
      // A strake is several lengths, butted.
      const butt = Math.floor(r(6, 16))
      for (let i = 0; i + 1 < STATIONS.length; i++) {
        const [f0, f1] = [STATIONS[i], STATIONS[i + 1]]
        const [[a0, b0], [a1, b1]] = [row(f0), row(f1)]
        const tone = grey(base * (0.9 + 0.2 * (Math.sin(Math.floor((i + butt) / 13) * 7.3 + n) * 0.5 + 0.5)))
        const [z0, z1] = [lerp(STERN, STEM, f0), lerp(STERN, STEM, f1)]
        const [l0, l1] = [f0, f1].map((f) => 0.045 * (1 - THREE.MathUtils.smoothstep(f, 0.93, 1)))
        const [p, q] = [skin(f0, a0, side, l0), skin(f1, a1, side, l1)]
        face(s, p, q, skin(f1, b1, side), skin(f0, b0, side), z0 + ou, z1 + ou, 0, b0 - a0, tone)
        face(s, skin(f0, a0, side), skin(f1, a1, side), q, p, z0, z1, 0, 0.04, grey(0.22))
      }
    })
    // Inside the bulwark: planking and ribs, a waterway along the deck, and the cap rail over all.
    for (let i = 0; i + 1 < STATIONS.length; i++) {
      const [f0, f1] = [STATIONS[i], STATIONS[i + 1]]
      const [t0, t1] = [railAt(f0, side), railAt(f1, side)]
      const [a, b] = [skin(f0, 0, side, -0.16), skin(f1, 0, side, -0.16)]
      const [c, d] = [skin(f1, t1, side, -0.16), skin(f0, t0, side, -0.16)]
      for (const p of [a, b, c, d]) p[0] = side * Math.max(0, side * p[0])
      const [z0, z1] = [a[2], b[2]]
      if (side > 0) inner.quad(a, b, c, d, [0, z0], [0, z1], [t1, z1], [t0, z0], grey(0.7), grey(0.7), grey(1), grey(1))
      else inner.quad(b, a, d, c, [0, z1], [0, z0], [t0, z0], [t1, z1], grey(0.7), grey(0.7), grey(1), grey(1))
      if (i % 3 === 1 && t0 > 0.5 && f0 < 0.94) {
        const foot = skin(f0, 0, side, -0.21)
        timber(oak, foot, add(skin(f0, t0, side, -0.21), UP, 0), 0.11, 0.1, OUT(X, -side), grey(0.85), r, { hewn: true })
      }
    }
    const along = STATIONS.filter((f) => f <= 0.99)
    band(y, "berthOak", along.map((f) => add(skin(f, railAt(f, side), side, -0.2), UP, 0.045)), side, 0.27, 0.095, () => grey(1.05))
    band(y, "berthOak", along.map((f) => skin(f, -0.06, side, -0.02)), side, 0.13, 0.16, () => grey(0.7))
// Rope fenders over the side where she lies alongside or passes a lock.
    for (const f of side > 0 ? [0.2, 0.38, 0.56, 0.72] : [0.3, 0.5]) {
      const [a, b] = [skin(f, railAt(f, side) - 0.02, side, 0.09), skin(f, -0.32, side, 0.13)]
      line(y, a, [b[0], b[1] + 0.3, b[2]], 0.017, 0, r)
      turned(y.of("berthRope"), b, [[0, -0.34], [0.07, -0.33], [0.105, -0.24], [0.115, 0], [0.105, 0.22], [0.05, 0.31], [0, 0.33]], (v: number) => grey(0.5 + 0.35 * (Math.sin(v * 40) * 0.5 + 0.5)), { sides: 12 })
    }
    // Hawse hole's iron lip and a chock on the bow, and fenders of old rope down the side to the pier.
    if (side < 0) for (const f of [0.18, 0.36, 0.55, 0.72]) {
      const p = skin(f, 0.02, side, 0.16)
      turned(y.of("berthRope"), add(p, UP, -0.72), [[0, 0], [0.07, 0.03], [0.1, 0.12], [0.105, 0.4], [0.08, 0.52], [0.03, 0.58], [0.02, 0.7]], grey(0.62), { sides: 10 })
      line(y, add(p, UP, -0.05), skin(f, railAt(f, side) + 0.05, side, -0.02), 0.016, 0, r)
    }
  }
  // Transom, planked across, with a carved cap and the house's board under it.
  const rows = [-2, -1.4, -0.9, -0.45, -0.05, 0.33, 0.71, 1.1]
  for (let i = 0; i + 1 < rows.length; i++) {
    const [a, b] = [skin(0, rows[i], 1, -0.02), skin(0, rows[i + 1], 1, -0.02)]
    const tone = grey(r(0.7, 1.05))
    y.of("berthTar").quad([a[0], a[1], a[2] - 0.03], [-a[0], a[1], a[2] - 0.03], [-b[0], b[1], b[2]], [b[0], b[1], b[2]], [0, a[0]], [0, -a[0]], [0.4, -b[0]], [0.4, b[0]], tone)
  }
  inner.quad([-2.1, 0, -8.24], [2.1, 0, -8.24], [2.1, 1.1, -8.24], [-2.1, 1.1, -8.24], [0, 0], [0, 4], [1, 4], [1, 0], grey(0.8))
  timber(oak, [-2.3, 1.14, -8.33], [2.3, 1.14, -8.33], 0.28, 0.09, UP, grey(1), r, { hewn: true, back: true })
  const board: P3 = [0, 0.52, -8.5]
  timber(oak, add(board, X, -0.72), add(board, X, 0.72), 0.74, 0.05, [0, 0, -1], grey(0.5), r, { back: true })
  y.of("berthArms").quad([0.66, 0.2, -8.53], [-0.66, 0.2, -8.53], [-0.66, 0.84, -8.53], [0.66, 0.84, -8.53], [0, 0], [1, 0], [1, 1], [0, 1], grey(1))
  // Rudder and its tiller head.
  timber(oak, [0, -2.2, -8.72], [0, 0.95, -8.6], 0.12, 0.5, X, grey(0.5), r, { hewn: true, back: true })
  for (const h of [-0.6, 0.1]) timber(y.of("berthIron"), [0, h, -8.98], [0, h, -8.42], 0.08, 0.16, UP, grey(1), r)
}

// A plain stem, standing a little over the rail under an iron cap.
function stem(y: Yard, r: Rand) {
  const oak = y.of("berthOak")
  const rise: P3[] = [[0, -2.3, 7.3], [0, -1.02, 7.8], [0, 0.2, 8.18], [0, 1.2, 8.46], [0, 1.72, 8.56]]
  for (let i = 0; i + 1 < rise.length; i++) timber(oak, rise[i], add(rise[i + 1], unit(add(rise[i + 1], rise[i], -1)), i < 3 ? 0.03 : 0), 0.2, 0.3, Z, grey(0.85), r, { back: true, ends: i === 3 })
  timber(y.of("berthIron"), [0, 1.7, 8.56], [0, 1.76, 8.575], 0.25, 0.35, Z, grey(1), r, { back: true })
  for (const h of [0.1, 0.75]) timber(y.of("berthIron"), [-0.12, h, 8.14 + h * 0.29], [0.12, h, 8.14 + h * 0.29], 0.07, 0.33, UP, grey(1), r, { back: true })
}

function decking(y: Yard, r: Rand) {
  // Boards run fore and aft. Inside the cabin the floor is its own, dry and worn.
  for (let x = -2.6; x < 2.62; x += 0.165) {
    const mid = x + 0.08
    // Each stops inside the skin, which draws in below the rail.
    let g = 1
    while (g > 0.5 && skin(g, 0, 1)[0] - 0.13 < Math.abs(mid) + 0.08) g -= 0.003
    const fore = skin(g, 0, 1)[2] - 0.05
    const aft = -8.24
    const breaks = [aft]
    for (let at = aft + r(1, 3.4); at < fore - 0.6; at += r(2.2, 3.8)) breaks.push(at)
    breaks.push(fore)
    for (let i = 0; i + 1 < breaks.length; i++) {
      const parts: [number, number, string][] = []
      const inside = Math.abs(mid) < 2.12
      const front = inside ? cabinFront(Math.abs(mid)) : -3.4
      const cuts = [breaks[i], -3.42, front, breaks[i + 1]].filter((v) => v >= breaks[i] && v <= breaks[i + 1]).sort((a, b) => a - b)
      for (let k = 0; k + 1 < cuts.length; k++) {
        const c = (cuts[k] + cuts[k + 1]) / 2
        if (cuts[k + 1] - cuts[k] > 0.03) parts.push([cuts[k], cuts[k + 1], inside && c > -3.42 && c < front ? "berthFloor" : "berthDeck"])
      }
      const h = r(-0.012, 0)
      const tone = grey(r(0.74, 1.12))
      for (const [a, b, name] of parts) timber(y.of(name), [mid, h - 0.03, a + 0.004], [mid, h - 0.03, b - 0.004], 0.156, 0.06, UP, tone, r)
    }
  }
  const dark = y.of("berthDark")
  // One sheet under the boards, facing up. It closes the gaps between them, and the floor plan reads it as a deck and
  // not as river (scripts/stage-water.ts).
  dark.quad([-2.66, -0.07, -8.2], [2.66, -0.07, -8.2], [2.66, -0.07, 4.2], [-2.66, -0.07, 4.2], [0, 0], [1, 0], [1, 1], [0, 1], grey(1))
  dark.quad([-2.3, -0.07, 4.2], [2.3, -0.07, 4.2], [0.3, -0.07, 8], [-0.3, -0.07, 8], [0, 0], [1, 0], [1, 1], [0, 1], grey(1))
}

// The cabin's plan from the starboard quarter round the bow to the door post, mirrored to port.
const PLAN: P2[] = [[2.144, -3.434], [2.144, 2.095], [1.935, 2.856], [1.342, 3.481], [0.45, 3.826]]
const cabinFront = (x: number) => {
  for (let i = 1; i + 1 < PLAN.length; i++) if (x <= PLAN[i][0] && x >= PLAN[i + 1][0]) return lerp(PLAN[i][1], PLAN[i + 1][1], (PLAN[i][0] - x) / (PLAN[i][0] - PLAN[i + 1][0]))
  return x < 0.45 ? 3.826 : 2.095
}
const [SILL, HEAD, EAVE] = [1.05, 2.25, 3]

// One wall between two posts: lapped tarred boards outside, dry panelling inside, and open lights cut through both.
function wall(y: Yard, r: Rand, a: P2, b: P2, lights: { at: number; w: number }[], flip: boolean, skinned = "berthPaint") {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  const u: P3 = [(b[0] - a[0]) / L, 0, (b[1] - a[1]) / L]
  const out: P3 = flip ? [-u[2], 0, u[0]] : [u[2], 0, -u[0]]
  const p = (t: number, h: number, q: number): P3 => add(add([a[0], h, a[1]], u, t), out, q)
  const oak = y.of("berthOak")
  const span = (h0: number, h1: number, t0: number, t1: number) => {
    if (t1 - t0 < 0.02) return
    const n = Math.max(1, Math.round((h1 - h0) / 0.2))
    for (let k = 0; k < n; k++) {
      const [g0, g1] = [lerp(h0, h1, k / n), lerp(h0, h1, (k + 1) / n)]
      const c = (g0 + g1) / 2
      timber(y.of(skinned), p(t0, c, 0.058 + r(0, 0.012)), p(t1, c, 0.058 + r(0, 0.012)), g1 - g0 - 0.006, 0.05, add(out, UP, 0.16), grey(r(0.78, 1.2)), r, { ends: false })
      timber(y.of("berthPanel"), p(t0, c, -0.052), p(t1, c, -0.052), g1 - g0 - 0.008, 0.034, OUT(out, -1), grey(r(0.72, 1.12)), r, { ends: false })
    }
    y.of("berthDark").quad(p(t0, h0, 0.02), p(t1, h0, 0.02), p(t1, h1, 0.02), p(t0, h1, 0.02), [0, 0], [1, 0], [1, 1], [0, 1], grey(1))
    y.of("berthDark").quad(p(t1, h0, 0.015), p(t0, h0, 0.015), p(t0, h1, 0.015), p(t1, h1, 0.015), [0, 0], [1, 0], [1, 1], [0, 1], grey(1))
  }
  span(0, SILL, 0, L)
  span(HEAD, EAVE, 0, L)
  let from = 0
  for (const { at, w } of lights) {
    span(SILL, HEAD, from, at - w / 2)
    from = at + w / 2
    const tone = grey(r(0.85, 1.05))
    for (const k of [-1, 1]) timber(oak, p(at + (k * w) / 2, SILL - 0.02, 0.008), p(at + (k * w) / 2, HEAD + 0.02, 0.008), 0.085, 0.24, out, tone, r, { back: true })
    timber(oak, p(at - w / 2 - 0.09, SILL - 0.03, 0.03), p(at + w / 2 + 0.09, SILL - 0.03, 0.03), 0.075, 0.33, out, mul(tone, 1.15), r, { back: true })
    timber(oak, p(at - w / 2 - 0.09, HEAD + 0.035, 0.02), p(at + w / 2 + 0.09, HEAD + 0.035, 0.02), 0.09, 0.28, out, tone, r, { back: true })
    // Oiled canvas rolled up under the head and tied.
    pole(y.of("berthCanvas"), p(at - w / 2 + 0.05, HEAD - 0.055, 0.05), p(at + w / 2 - 0.05, HEAD - 0.055, 0.05), 0.045, 0.045, grey(r(0.8, 1)), r, { sides: 8, crook: 0.008, knots: false })
    for (const k of [-0.28, 0.28]) turned(y.of("berthRope"), p(at + k * w, HEAD - 0.055, 0.05), [[0.05, -0.012], [0.056, 0], [0.05, 0.012]], grey(0.8), { sides: 8, axis: u })
  }
  span(SILL, HEAD, from, L)
}

// A small window in one frame: horn panes lit from behind, crossed by bars. `o` is the middle of its sill.
function litPane(y: Yard, o: P3, right: P3, out: P3, w: number, h: number, r: Rand, bars = 1) {
  const at = (u: number, v: number, q = 0): P3 => add(add(add(o, right, u), UP, v), out, q)
  const [l, k] = [-w / 2, w / 2]
  y.of("berthPane").quad(at(l, 0), at(k, 0), at(k, h), at(l, h), [0, 0], [1, 0], [1, 1], [0, 1], grey(1))
  const oak = y.of("berthRed")
  for (const u of [l, k]) timber(oak, at(u, -0.06, 0.02), at(u, h + 0.06, 0.02), 0.075, 0.09, out, grey(r(0.8, 1.1)), r, { back: true })
  for (const [v, t] of [[-0.03, 0.14], [h + 0.03, 0.1]]) timber(oak, at(l - 0.07, v, 0.03), at(k + 0.07, v, 0.03), 0.07, t, out, grey(r(0.8, 1.1)), r, { back: true })
  for (let i = 1; i <= bars; i++) timber(oak, at(l + (w * i) / (bars + 1), 0, 0.015), at(l + (w * i) / (bars + 1), h, 0.015), 0.028, 0.03, out, grey(0.8), r, { ends: false })
  timber(oak, at(l, h * 0.55, 0.015), at(k, h * 0.55, 0.015), 0.028, 0.03, out, grey(0.8), r, { ends: false })
}

// The wheelhouse on the cabin roof, its lookout rail and the two stove pipes. All of it over everyone's heads.
function wheelhouse(y: Yard, r: Rand) {
  const [red, oak, iron] = [y.of("berthRed"), y.of("berthOak"), y.of("berthIron")]
  const [w, a, b, foot, sill, head, eave] = [1.28, -1.9, 1.5, 3.12, 3.95, 4.85, 5.12]
  const sides: { o: P3; right: P3; out: P3; L: number; n: number }[] = [
    { o: [0, 0, b], right: X, out: Z, L: w * 2, n: 3 }, { o: [0, 0, a], right: [-1, 0, 0], out: [0, 0, -1], L: w * 2, n: 2 },
    { o: [w, 0, (a + b) / 2], right: [0, 0, -1], out: X, L: b - a, n: 3 }, { o: [-w, 0, (a + b) / 2], right: Z, out: [-1, 0, 0], L: b - a, n: 3 },
  ]
  for (const { o, right, out, L, n } of sides) {
    const at = (u: number, h: number, q = 0): P3 => add(add([o[0], h, o[2]], right, u), out, q)
    y.of("berthDark").quad(at(-L / 2, foot, -0.03), at(L / 2, foot, -0.03), at(L / 2, eave, -0.03), at(-L / 2, eave, -0.03), [0, 0], [1, 0], [1, 1], [0, 1], grey(1))
    // Upright boards below the lights, a plate above them.
    const boards = Math.round(L / 0.19)
    for (let i = 0; i < boards; i++) timber(red, at(-L / 2 + (L * (i + 0.5)) / boards, foot), at(-L / 2 + (L * (i + 0.5)) / boards, sill), L / boards - 0.008, 0.04, out, grey(r(0.75, 1.15)), r, { ends: false })
    timber(red, at(-L / 2, (head + eave) / 2), at(L / 2, (head + eave) / 2), eave - head, 0.05, out, grey(0.9), r)
    const pane = L / n
    for (let i = 0; i < n; i++) litPane(y, at(-L / 2 + pane * (i + 0.5), sill + 0.05, 0), right, out, pane - 0.2, head - sill - 0.1, r)
    for (let i = 0; i <= n; i++) timber(red, at(-L / 2 + pane * i, foot), at(-L / 2 + pane * i, eave), 0.14, 0.1, out, grey(r(0.85, 1.1)), r, { back: true })
  }
  // Its roof: a low camber with a deep eave.
  const N = 12
  const top = (x: number) => eave + 0.06 + 0.2 * (1 - (x / 1.55) ** 2)
  for (let k = 0; k < N; k++) {
    const x = lerp(-1.55, 1.55, (k + 0.5) / N)
    timber(y.of("berthRoof"), [x, top(x), a - 0.28], [x, top(x), b + 0.36], 3.1 / N - 0.005, 0.05, unit([x * 0.17, 1, 0]), grey(r(0.75, 1.2)), r, { back: true })
  }
  for (const q of [a - 0.29, b + 0.37]) for (let k = 0; k < 6; k++) { const [x0, x1] = [lerp(-1.56, 1.56, k / 6), lerp(-1.56, 1.56, (k + 1) / 6)]; timber(red, [x0, top(x0) - 0.03, q], [x1, top(x1) - 0.03, q], 0.13, 0.05, q < 0 ? [0, 0, -1] : Z, grey(0.8), r, { back: true }) }
  for (const x of [-1.56, 1.56]) timber(red, [x, top(x) - 0.03, a - 0.29], [x, top(x) - 0.03, b + 0.37], 0.13, 0.05, [Math.sign(x), 0, 0], grey(0.8), r, { back: true })
  // The lookout's rail, following the cabin roof.
  const edge: P2[] = [[-6.35, 2.2], [-4.9, 2.22], [-3.4, 2.22], [-1.9, 2.22], [-0.4, 2.22], [1.1, 2.22], [2.2, 2.2], [2.95, 1.95], [3.55, 1.3], [3.86, 0.45]]
  for (const side of [-1, 1]) edge.forEach(([q, x], i) => {
    const base: P3 = [side * x, roofY(x, 2.4), q]
    timber(red, base, add(base, UP, 0.78), 0.06, 0.06, Z, grey(r(0.8, 1.1)), r, { back: true })
    const [q1, x1] = edge[i + 1] ?? [3.86, -0.45]
    if (!edge[i + 1] && side < 0) return
    const next: P3 = [side * x1, roofY(Math.abs(x1), 2.4), q1]
    for (const [h, t] of [[0.79, 0.07], [0.42, 0.035]]) timber(red, add(base, UP, h), add(next, UP, h), t, t * 0.8, UP, grey(r(0.85, 1.1)), r, { back: true })
  })
  for (const h of [0.79, 0.42]) timber(red, [-2.2, 3.05 + h, -6.35], [2.2, 3.05 + h, -6.35], h > 0.5 ? 0.07 : 0.035, 0.05, UP, grey(1), r, { back: true })
  // A stove pipe and a taller galley pipe with a cowl turned from the wind.
  const pipe = (x: number, q: number, t: number, to: number) => {
    turned(iron, [x, 3.2, q], [[t * 1.8, 0], [t * 1.8, 0.05], [t, 0.09], [t, to * 0.45], [t * 1.13, to * 0.455], [t * 1.13, to * 0.49], [t, to * 0.495], [t, to]], grey(1), { sides: 14 })
  }
  pipe(0.62, -2.6, 0.13, 2.95)
  turned(iron, [0.62, 6.22, -2.6], [[0.22, 0], [0.15, 0.1], [0.012, 0.18]], grey(1), { sides: 14 })
  for (let k = 0; k < 3; k++) bar(y, [0.62 + Math.cos(k * 2.1) * 0.12, 6.1, -2.6 + Math.sin(k * 2.1) * 0.12], [0.62 + Math.cos(k * 2.1) * 0.16, 6.25, -2.6 + Math.sin(k * 2.1) * 0.16], 0.01, r)
  pipe(-0.5, -4.7, 0.1, 1.9)
  pole(iron, [-0.5, 5.05, -4.7], [-0.5, 5.3, -4.42], 0.1, 0.14, grey(1), r, { sides: 12, crook: 0, knots: false })
  timber(oak, [0, eave + 0.24, -1.2], [0, eave + 1.5, -1.25], 0.07, 0.07, Z, grey(1), r, { back: true })
}

function cabin(y: Yard, r: Rand) {
  const oak = y.of("berthOak")
  const SIDE = [-2.883, -1.781, -0.679, 0.423, 1.524]
  for (const side of [-1, 1]) {
    const at = (p: P2): P2 => [p[0] * side, p[1]]
    wall(y, r, at(PLAN[0]), at(PLAN[1]), SIDE.map((q) => ({ at: q + 3.434, w: 0.72 })), side < 0)
    for (let i = 1; i < 4; i++) {
      const [a, b] = [PLAN[i], PLAN[i + 1]]
      wall(y, r, at(a), at(b), [{ at: Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, w: 0.62 }], side < 0)
    }
    for (const q of PLAN) timber(oak, [q[0] * side, 0, q[1]], [q[0] * side, EAVE + 0.02, q[1]], 0.17, 0.17, unit([side, 0, 0.6]), grey(0.95), r, { hewn: true, back: true })
    // Ribs up the inside between the lights, kneed into the deck beams.
    for (const q of [-2.332, -1.23, -0.128, 0.974]) {
      timber(oak, [side * 2.03, 0, q], [side * 2.03, 2.86, q], 0.12, 0.1, [-side, 0, 0], grey(0.9), r, { hewn: true })
      timber(oak, [side * 2.0, 2.3, q], [side * 1.55, 2.8, q], 0.1, 0.12, Z, grey(0.85), r, { hewn: true, back: true })
    }
    // The dark block aft: bunks and stores, its lights curtained.
    wall(y, r, at([2.184, -6.29]), at([2.184, -3.434]), [], side < 0)
    for (const q of [-5.5, -4.3]) {
      // A curtained light, with someone's candle behind it.
      const o: P3 = [side * 2.262, 1.2, q]
      litPane(y, o, [0, 0, -side], [side, 0, 0], 0.5, 0.92, r)
    }
    timber(oak, [side * 2.184, 0, -6.29], [side * 2.184, 3, -6.29], 0.18, 0.18, [side, 0, -1], grey(0.95), r, { hewn: true, back: true })
  }
  wall(y, r, [2.184, -6.29], [-2.184, -6.29], [], true)
  // The stern door, shut, with strap hinges.
  for (let k = 0; k < 4; k++) timber(y.of("berthPlank"), [0.55 + k * 0.2, 0.04, -6.4], [0.55 + k * 0.2, 2, -6.4], 0.19, 0.05, [0, 0, -1], grey(r(0.55, 0.8)), r, { back: true })
  for (const h of [0.4, 1.65]) timber(y.of("berthIron"), [0.46, h, -6.44], [1.2, h, -6.44], 0.06, 0.02, [0, 0, -1], grey(1), r)
  // Between the two rooms.
  for (let k = 0; k < 15; k++) timber(y.of("berthPanel"), [-2.05, 0.1 + k * 0.2, -3.42], [2.05, 0.1 + k * 0.2, -3.42], 0.192, 0.04, Z, grey(r(0.7, 1.1)), r)
  // Door head and its leaf, hooked open along the deck.
  timber(oak, [-0.5, 2.1, 3.83], [0.5, 2.1, 3.83], 0.16, 0.2, Z, grey(1), r, { hewn: true, back: true })
  for (let k = 0; k < 5; k++) {
    timber(y.of("berthPaint"), [-0.4, 2.27 + k * 0.17, 3.88], [0.4, 2.27 + k * 0.17, 3.88], 0.165, 0.05, Z, grey(r(0.8, 1.2)), r, { back: true })
  }
  timber(oak, [-0.42, 0.03, 3.83], [0.42, 0.03, 3.83], 0.2, 0.07, UP, grey(1.1), r)
  for (let k = 0; k < 4; k++) timber(y.of("berthPlank"), [-0.476, 0.05, 3.99 + k * 0.19], [-0.476, 1.98, 3.99 + k * 0.19], 0.183, 0.05, [-1, 0, 0], grey(r(0.6, 0.9)), r, { back: true })
  for (const h of [0.35, 1.6]) {
    timber(oak, [-0.44, h, 3.92], [-0.44, h, 4.62], 0.12, 0.035, X, grey(0.7), r)
    timber(y.of("berthIron"), [-0.512, h, 3.88], [-0.512, h, 4.5], 0.05, 0.016, [-1, 0, 0], grey(1), r)
  }
}

// The roof: tarred boards over deck beams, cambered, with a long eave.
const ROOF: P2[] = [[-6.55, 2.4], [2.15, 2.4], [3.02, 2.18], [3.74, 1.5], [4.1, 0.62], [4.16, 0.05]]
const roofY = (x: number, w: number) => 3.03 + 0.3 * (1 - (x / 2.4) ** 2) - (w < 2.4 ? 0.02 : 0)
function roof(y: Yard, r: Rand) {
  const tar = y.of("berthRoof")
  const oak = y.of("berthOak")
  const steps = 32
  const zs = Array.from({ length: steps + 1 }, (_, i) => (i <= 20 ? lerp(-6.55, 2.15, i / 20) : lerp(2.15, 4.16, (i - 20) / 12)))
  const N = 22
  const edge = (x: number) => { let f = 4.16; while (f > 2 && table(ROOF, f) < Math.abs(x) - 0.001) f -= 0.02; return f }
  // Boards fore and aft, each a little proud or shy of the next.
  for (let k = 0; k < N; k++) {
    const x = lerp(-2.4, 2.4, (k + 0.5) / N)
    const h = roofY(x, 2.4) + r(-0.006, 0.01)
    const slope = unit([x * 0.105, 1, 0])
    const end = edge(x)
    const cut = r(-3.5, 0.5)
    for (const [a, b] of [[-6.55, cut - 0.004], [cut, end]]) timber(tar, [x, h, a], [x, h, b], 4.8 / N - 0.006, 0.05, slope, grey(r(0.75, 1.2)), r)
    // Pitch between the two skins, so no day shows at a seam.
    const [w, d] = [2.4 / N + 0.004, y.of("berthDark")]
    const flat = (e: number, q: number): P3 => [x + e, roofY(x + e, 2.4) - 0.05, q]
    d.quad(flat(-w, -6.5), flat(w, -6.5), flat(w, end - 0.05), flat(-w, end - 0.05), [0, 0], [1, 0], [1, 1], [0, 1], grey(1))
    d.quad(flat(w, -6.5), flat(-w, -6.5), flat(-w, end - 0.05), flat(w, end - 0.05), [0, 0], [1, 0], [1, 1], [0, 1], grey(1))
    timber(y.of("berthPanel"), [x, h - 0.09, -3.4], [x, h - 0.09, Math.min(end, 3.8)], 4.8 / N - 0.004, 0.03, [0, -1, 0], grey(r(0.5, 0.75)), r, { ends: false })
  }
  for (const side of [-1, 1])
    for (let i = 0; i < steps; i++) {
      const [w0, w1] = [table(ROOF, zs[i]), table(ROOF, zs[i + 1])]
      const put = (w: number, q: number): P3 => [side * w, roofY(w, w) - 0.03, q]
      timber(oak, put(w0, zs[i]), put(w1, zs[i + 1]), 0.15, 0.06, unit([side * (zs[i + 1] - zs[i]), 0, w0 - w1]), grey(0.75), r, { back: true, ends: i === 0 })
    }
  timber(oak, [-2.4, 3.05, -6.56], [2.4, 3.05, -6.56], 0.16, 0.06, [0, 0, -1], grey(0.75), r, { back: true })
  // Carlins under the boards, that the lamp hangs from.
  for (const q of [-2.9, -2.332, -1.23, -0.3, 0.974, 1.95, 2.8]) {
    const w = Math.min(2.05, q > 2.09 ? table([[2.09, 2.05], [2.86, 1.85], [3.48, 1.2]], q) : 2.05)
    timber(oak, [-w, 2.87, q], [w, 2.87, q], 0.16, 0.2, Z, grey(0.85), r, { hewn: true, back: true })
  }
}

export const berthTug = defineBuilder(z.object({ as: held }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand.fork("berth")
  const y = new Yard({ ...ctx, rand: r })
  hull(y, r)
  stem(y, r)
  decking(y, r)
  cabin(y, r)
  roof(y, r)
  wheelhouse(y, r)
  const oak = y.of("berthOak")
  const iron = y.of("berthIron")
  // On the roof: two long sweeps lashed down, and a coil.
  for (const [x, h] of [[-1.9, 3.27], [-1.68, 3.3]] as P2[]) {
    pole(oak, [x, h, -6], [x + 0.05, h + 0.02, 1.9], 0.045, 0.035, grey(1.1), r, { crook: 0.02 })
    timber(oak, [x - 0.02, h, -7.3], [x, h, -5.9], 0.2, 0.03, UP, grey(1.05), r, { back: true })
  }
  for (const q of [-4.9, -0.6]) {
    timber(oak, [-2.05, 3.17, q], [-1.5, 3.25, q], 0.1, 0.1, UP, grey(0.7), r, { back: true })
    line(y, [-2.05, 3.24, q], [-1.5, 3.32, q], 0.016, -0.03, r)
  }
  coil(y, 1.55, 3.18, -3.6, 0.34, 0.026)
  // Towing bitts forward and aft, worn by the hawser, and iron cleats on the rail.
  for (const [x, q, h] of [[-0.26, 7.35, 0.95], [0.26, 7.35, 0.95], [-0.7, -7.75, 0.8], [0.7, -7.75, 0.8]]) {
    timber(oak, [x, 0, q], [x, h, q], 0.2, 0.2, Z, grey(0.9), r, { hewn: true, back: true })
    timber(iron, [x - 0.11, h - 0.06, q], [x + 0.11, h - 0.06, q], 0.05, 0.225, UP, grey(1), r)
  }
  timber(oak, [-0.55, 0.6, 7.35], [0.55, 0.6, 7.35], 0.16, 0.14, UP, grey(1), r, { hewn: true, back: true })
  timber(oak, [-1.05, 0.52, -7.75], [1.05, 0.52, -7.75], 0.16, 0.14, UP, grey(1), r, { hewn: true, back: true })
  turns(y, [0.26, 0.66, 7.35], 0.135, 0.022, 4, 0.045)
  turns(y, [-0.7, 0.62, -7.75], 0.135, 0.022, 3, 0.045)
  coil(y, -0.75, 0, 5.95, 0.3, 0.028)
  coil(y, -1.5, 0, -7.4, 0.32, 0.028)
  // Water casks by the cabin's shoulder.
  for (const [x, q, w, h] of [[1.577, 4.75, 0.32, 0.82], [1.477, 5.42, 0.29, 0.75]]) cask(y, x, 0, q, w, h, r)
  // The house's colours on a short staff at the stern.
  pole(oak, [0, 0.2, -8.2], [0, 4.7, -8.75], 0.045, 0.028, grey(1), r, { crook: 0.01, knots: false })
  turned(y.of("berthGilt"), [0, 4.68, -8.75], ball(0.055), grey(1), { sides: 10 })
  const flag = new THREE.PlaneGeometry(1.7, 0.8, 20, 6)
  const at = flag.attributes.position as THREE.BufferAttribute
  const uv = flag.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < at.count; i++) {
    const f = uv.getX(i)
    at.setXYZ(i, 0.05 + Math.sin(f * 7) * 0.09 * f, 4.12 + at.getY(i) * (1 - f * 0.42) - f * f * 0.5, -8.7 - f * 1.55)
  }
  flag.computeVertexNormals()
  ctx.b.add(flag, ctx.mat("berthFlag"), null, { uv: "keep", skipSight: true, extra: (g, i) => (g.attributes.uv as THREE.BufferAttribute).getX(i) })
  flag.dispose()
  y.pour()
})

function cask(y: Yard, x: number, h: number, q: number, w: number, tall: number, r: Rand) {
  const s = y.of("berthPlank")
  const stave = Array.from({ length: 16 }, () => r(0.62, 0.95))
  const belly = (f: number) => w * (0.86 + 0.14 * Math.sin(f * Math.PI))
  s.sheet(32, 6, (u, v) => [x - Math.cos(u * TAU) * belly(v), h + v * tall, q + Math.sin(u * TAU) * belly(v)], (u, v) => [u * TAU * w, v * tall], (u) => grey(stave[Math.floor(u * 15.99)] * (Math.abs(((u * 16) % 1) - 0.5) > 0.42 ? 0.5 : 1)))
  for (let k = 0; k < 6; k++) timber(s, [x - w * 0.8 + (k + 0.5) * w * 0.267, h + tall - 0.03, q - w * 0.55], [x - w * 0.8 + (k + 0.5) * w * 0.267, h + tall - 0.03, q + w * 0.55], w * 0.26, 0.02, UP, grey(0.8), r)
  turned(s, [x, h, q], [[0, tall - 0.045], [w * 0.84, tall - 0.045]].reverse() as P2[], grey(0.6), { sides: 24 })
  for (const f of [0.06, 0.27, 0.73, 0.94]) turned(y.of("berthIron"), [x, h + f * tall, q], [[belly(f), -0.022], [belly(f) + 0.007, -0.02], [belly(f) + 0.007, 0.02], [belly(f), 0.022]], grey(1), { sides: 28 })
}

// An iron lantern: a caged flame behind horn panes under a vented hood. `o` is the ring it hangs by.
function lamp(y: Yard, o: P3, k: number, r: Rand) {
  const iron = y.of("berthIron")
  const at = (h: number): P3 => add(o, UP, h * k)
  turned(iron, at(-0.62), [[0, 0], [0.13, 0], [0.145, 0.02], [0.145, 0.05], [0.12, 0.065], [0, 0.066]].map(([a, b]) => [a * k, b * k]), grey(1), { sides: 16 })
  turned(iron, at(-0.24), [[0.165, 0], [0.16, 0.025], [0.09, 0.1], [0.06, 0.115], [0.06, 0.16], [0.08, 0.165], [0.02, 0.21]].map(([a, b]) => [a * k, b * k]), grey(1), { sides: 16 })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    const d: P3 = [Math.cos(a) * 0.128 * k, 0, Math.sin(a) * 0.128 * k]
    bar(y, add(at(-0.56), d), add(at(-0.23), d), 0.0085 * k, r)
  }
  for (const h of [-0.47, -0.33]) turned(iron, at(h), [[0.126, -0.006], [0.136, 0], [0.126, 0.006]].map(([a, b]) => [a * k, b * k]), grey(1), { sides: 18 })
  turned(y.of("berthHorn"), at(-0.555), [[0.112, 0], [0.112, 0.32]].map(([a, b]) => [a * k, b * k]), grey(1), { sides: 16 })
  turned(y.of("berthFlame"), at(-0.53), [[0.002, 0], [0.026, 0.05], [0.03, 0.09], [0.016, 0.15], [0.001, 0.21]].map(([a, b]) => [a * k, b * k]), grey(1), { sides: 8 })
  turns(y, add(at(-0.012), [0, 0, 0]), 0.032 * k, 0.007 * k, 1, 0, 0.4)
}

// What the cabin holds: the lamp on its beam, the posts, helm, chart table, lockers and tackle. Local to the hull.
export const berthFittings = defineBuilder(z.object({}).strict(), (ctx) => {
  const r = ctx.rand
  const y = new Yard(ctx)
  const oak = y.of("berthOak")
  const plank = y.of("berthPlank")
  const iron = y.of("berthIron")
  // The ship's lamp, bolted to the beam over the crate.
  timber(iron, [-0.12, 2.76, -0.3], [0.12, 2.76, -0.3], 0.1, 0.02, [0, -1, 0], grey(1), r, { back: true })
  bar(y, [0, 2.77, -0.3], [0, 2.6, -0.3], 0.014, r)
  lamp(y, [0, 2.61, -0.3], 1.05, r)
  for (const x of [-1.7, 1.55]) {
    timber(oak, [x, 0, -1], [x, 2.78, -1], 0.36, 0.36, Z, grey(0.9), r, { hewn: true, back: true })
    for (const h of [0.2, 2.12]) timber(iron, [x - 0.19, h, -1], [x + 0.19, h, -1], 0.07, 0.385, UP, grey(1), r)
    timber(oak, [x, 2.05, -0.98], [x + (x < 0 ? 0.6 : -0.6), 2.72, -0.98], 0.16, 0.2, Z, grey(0.8), r, { hewn: true, back: true })
    turns(y, [x, 1.32, -1], 0.27, 0.02, 3, 0.042, 0.9)
  }
  timber(oak, [-2.03, 2.63, -1], [2.03, 2.63, -1], 0.3, 0.32, Z, grey(0.85), r, { hewn: true, back: true })
  // The purchase the crate came aboard on: two blocks on the beam, chain hooked back to the post.
  for (const [x, h] of [[0.9, 2.2], [0.9, 1.72]]) {
    turned(oak, [x, h, -0.98], ball(0.09, 0.12), grey(0.9), { sides: 12, squash: 0.6 })
    bar(y, [x, h + 0.02, -1.05], [x, h + 0.02, -0.91], 0.014, r)
  }
  for (const k of [-0.035, 0, 0.035]) line(y, [0.9 + k, 1.9, -0.98], [0.9 + k, 2.26, -0.98], 0.011, 0, r)
  line(y, [0.94, 2.3, -0.98], [1.42, 1.2, -0.8], 0.014, 0.12, r)
  bar(y, [0.9, 2.42, -0.98], [0.9, 2.5, -0.98], 0.016, r)
  // Helm.
  timber(oak, [1, 0, 2.78], [1, 1.12, 2.78], 0.2, 0.24, Z, grey(0.9), r, { hewn: true, back: true })
  const hub: P3 = [1, 1.25, 2.6]
  turned(oak, hub, [[0.36, -0.03], [0.4, -0.036], [0.445, -0.03], [0.45, 0], [0.445, 0.03], [0.4, 0.036], [0.36, 0.03], [0.355, 0], [0.36, -0.03]], grey(1.05), { sides: 32, axis: Z })
  turned(y.of("berthBrass"), add(hub, Z, -0.09), [[0.01, 0], [0.07, 0.01], [0.085, 0.04], [0.085, 0.13], [0.06, 0.2]], grey(1), { sides: 16, axis: Z })
  for (let i = 0; i < 8; i++) {
    const d: P3 = [Math.cos((i / 8) * TAU + 0.2), Math.sin((i / 8) * TAU + 0.2), 0]
    turned(oak, hub, [[0.022, 0.05], [0.026, 0.2], [0.018, 0.34], [0.018, 0.46], [0.024, 0.52], [0.02, 0.6], [0.002, 0.62]], grey(1), { sides: 8, axis: d })
  }
  // Chart table: legs, a drawer, a map held flat, a burnt-down candle that is out.
  for (const x of [1.54, 1.96]) for (const q of [1.08, 2.02]) timber(oak, [x, 0, q], [x, 0.86, q], 0.09, 0.09, Z, grey(0.9), r, { back: true })
  for (let k = 0; k < 3; k++) timber(plank, [1.55 + k * 0.2, 0.9, 0.97], [1.55 + k * 0.2, 0.9, 2.13], 0.195, 0.045, UP, grey(r(0.8, 1)), r, { back: true })
  timber(plank, [1.48, 0.76, 1.1], [1.48, 0.76, 2], 0.17, 0.03, [-1, 0, 0], grey(0.8), r)
  timber(plank, [1.75, 0.2, 1.05], [1.75, 0.2, 2.05], 0.46, 0.035, UP, grey(0.7), r, { back: true })
  y.of("berthChart").sheet(8, 6, (u, v) => [1.5 + v * 0.44, 0.928 + 0.02 * Math.abs(u - 0.5) ** 3 * 8, 1.22 + u * 0.62], (u, v) => [u, v], (u, v) => dye("#c9b184", 0.8 + 0.2 * Math.sin(u * 9 + v * 5)))
  turned(y.of("berthBrass"), [1.92, 0.923, 1.98], [[0.05, 0], [0.05, 0.02], [0.02, 0.03], [0.02, 0.08]], grey(1), { sides: 12 })
  // Lockers along the after bulkhead, one lid up, crowbars standing in it.
  for (const [a, b, open] of [[-1.95, -0.75, false], [0.35, 1.95, true]] as [number, number, boolean][]) {
    for (let k = 0; k < 4; k++) timber(plank, [a, 0.12 + k * 0.17, -2.86], [b, 0.12 + k * 0.17, -2.86], 0.165, 0.035, Z, grey(r(0.7, 0.95)), r, { back: true })
    for (const x of [a, b]) for (let k = 0; k < 4; k++) timber(plank, [x, 0.12 + k * 0.17, -3.38], [x, 0.12 + k * 0.17, -2.85], 0.165, 0.035, X, grey(r(0.7, 0.95)), r, { back: true })
    for (const x of [a + 0.03, b - 0.03]) timber(oak, [x, 0, -2.84], [x, 0.72, -2.84], 0.09, 0.05, Z, grey(0.9), r)
    const lid = (k: number): [P3, P3, P3] => (open ? [[a - 0.03, 0.78 + k * 0.17, -3.36 + k * 0.03], [b + 0.03, 0.78 + k * 0.17, -3.36 + k * 0.03], Z] : [[a - 0.03, 0.73, -3.29 + k * 0.17], [b + 0.03, 0.73, -3.29 + k * 0.17], UP])
    for (let k = 0; k < 3; k++) { const [p, q, f] = lid(k); timber(plank, p, q, 0.168, 0.035, f, grey(r(0.75, 1)), r, { back: true }) }
    for (const x of [a + 0.2, b - 0.2]) timber(iron, [x, 0.5, -2.83], [x, 0.68, -2.83], 0.045, 0.014, Z, grey(1), r)
  }
  for (const [x, t] of [[0.6, 0.1], [0.78, -0.06], [0.95, 0.04]]) {
    bar(y, [x, 0.25, -3.05], [x + t, 1.52, -3.22], 0.015, r)
    bar(y, [x + t, 1.52, -3.22], [x + t + 0.03, 1.58, -3.13], 0.015, r)
  }
  // Rollers stacked on the closed locker, more on the floor with chocks.
  for (const [x, h, q] of [[0, 0.82, -3.22], [0, 0.82, -3.07], [0, 0.95, -3.145]]) pole(oak, [-1.8, h, q], [-0.9, h, q], 0.07, 0.07, grey(1.05), r, { sides: 10, crook: 0.006 })
  for (const q of [-2.55, -2.38]) pole(oak, [-1.92, 0.075, q], [-1.02, 0.075, q + 0.04], 0.075, 0.072, grey(1), r, { sides: 10, crook: 0.008 })
  // Pegs on the bulkhead: block and tackle, a coil, an oilskin.
  timber(oak, [-1.9, 1.98, -3.38], [1.9, 1.98, -3.38], 0.11, 0.05, Z, grey(1), r)
  for (const x of [-1.6, -0.9, -0.2, 0.5, 1.2, 1.7]) pole(oak, [x, 1.98, -3.36], [x, 2.02, -3.24], 0.014, 0.018, grey(1.1), r, { sides: 6, crook: 0, knots: false })
  for (const [x, w] of [[-1.6, 0.15], [1.7, 0.13]]) for (let k = 0; k < 3; k++) {
    const s = y.of("berthRope")
    s.sheet(16, 5, (u, v) => { const a = u * TAU; const q = v * TAU; const R = w + k * 0.022 + Math.cos(q) * 0.013; return [x + Math.sin(a) * R * 0.8, 1.8 - w + 0.12 + Math.cos(a) * R * 1.35, -3.27 + k * 0.012 + Math.sin(q) * 0.013] }, (u, v) => [v * 0.08, u * 1.2], () => grey(0.9))
  }
  for (const [x, h] of [[-0.9, 1.75], [-0.9, 1.36]]) { turned(oak, [x, h - 0.1, -3.27], ball(0.075, 0.1), grey(0.95), { sides: 10, squash: 0.6 }); bar(y, [x, h, -3.33], [x, h, -3.21], 0.012, r) }
  for (const k of [-0.03, 0.03]) line(y, [-0.9 + k, 1.42, -3.27], [-0.9 + k, 1.95, -3.27], 0.01, 0, r)
  y.of("berthOilskin").sheet(14, 10, (u, v) => { const w = lerp(0.07, 0.3, Math.min(1, v * 1.7)); return [1.2 + (u - 0.5) * 2 * w, 2 - v * 1.12, -3.3 + 0.09 * Math.sin(u * Math.PI) + 0.022 * Math.sin(u * 19) * v] }, (u, v) => [u, v], (u) => grey(0.8 + 0.25 * Math.sin(u * 19)))
  coil(y, 1.55, 0, -2.15, 0.27, 0.026)
  y.pour()
})

// ── The gangway ──────────────────────────────────────────────────────────────
// Runs from the bank along local +z. The walked face stays level. What sags is everything holding it up.
export const berthPier = defineBuilder(z.object({ as: held, length: size(40), width: size(6), depth: size(10).default(3.4) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand.fork("berth")
  const y = new Yard({ ...ctx, rand: r })
  const plank = y.of("berthPlank")
  const moss = y.of("berthMoss")
  const half = p.width / 2
  let at = -0.35
  while (at < p.length) {
    const w = r(0.15, 0.24)
    const [l, k] = [half + r(-0.05, 0.13), half + r(-0.05, 0.13)]
    const skew = r(-0.035, 0.035)
    const [a, b]: P3[] = [[-l, r(-0.026, 0.004) - 0.03, at + w / 2 - skew], [k, r(-0.026, 0.004) - 0.03, at + w / 2 + skew]]
    timber(plank, a, b, w, 0.062, UP, grey(r(0.6, 1.1)), r, { hewn: true, back: true, wander: 0.004 })
    for (const q of [-1, 1]) for (const n of [-0.25, 0.25]) turned(y.of("berthIron"), [q * (half - 0.2), 0.0, at + w / 2 + n * w], [[0.011, 0], [0.008, 0.005], [0, 0.006]], grey(1), { sides: 6 })
    // Moss creeps in from the ends, thickest near the bank.
    for (const q of [-1, 1]) if (r() < lerp(0.9, 0.35, at / p.length)) {
      const reach = r(0.12, 0.45)
      const [e, f] = q < 0 ? [a, lerp3(a, b, reach / 1.5)] : [lerp3(b, a, reach / 1.5), b]
      timber(moss, add(e, UP, 0.012), add(f, UP, 0.012), w * r(0.7, 0.98), 0.062, UP, grey(r(0.6, 1)), r, { hewn: true, wander: 0.01 })
    }
    at += w + (r() < 0.08 ? 0.09 : r(0.008, 0.04))
  }
  // One dark sheet close under the boards, as wide as the walk. The floor plan reads the whole pier as boards by it, gaps
  // and all (scripts/stage-water.ts). It faces up, so it is not seen from the river.
  y.of("berthPile").quad([-half, -0.075, -0.35], [half, -0.075, -0.35], [half, -0.075, p.length], [-half, -0.075, p.length], [0, 0], [1, 0], [1, 4], [0, 4], grey(0.12))
  // Stringers, bowed between bents.
  for (const x of [-half * 0.72, half * 0.72]) for (let q = -0.6; q < p.length - 0.1; q += 1.95) {
    const e = Math.min(p.length + 0.05, q + 2.1)
    pole(y.of("berthPile"), [x + r(-0.04, 0.04), -0.19, q], [x + r(-0.04, 0.04), -0.19, e], 0.105, 0.095, grey(0.8), r, { sides: 9, crook: 0.03, sag: 0.05 })
  }
  // Bents: driven piles leaning out of true, a cap, a brace. Weed and wet below, moss at the head.
  const bents = Math.max(2, Math.round(p.length / 1.8))
  for (let i = 0; i <= bents; i++) {
    const q = lerp(0.35, p.length - 0.45, i / bents)
    timber(y.of("berthPile"), [-half - 0.2, -0.36, q + r(-0.05, 0.05)], [half + 0.2, -0.36 + r(-0.05, 0.05), q], 0.17, 0.17, Z, grey(0.75), r, { hewn: true, back: true })
    for (const s of [-1, 1]) {
      const stub = i === bents ? 0 : i % 2 === (s > 0 ? 0 : 1) ? r(0.55, 0.95) : r(-0.02, 0.12)
      const [foot, head]: P3[] = [[s * (half + 0.12 + r(0, 0.28)), -p.depth, q + r(-0.22, 0.22)], [s * (half + 0.14), stub, q + r(-0.03, 0.03)]]
      const cut = lerp3(foot, head, (p.depth - 0.72) / (p.depth + stub))
      pole(y.of("berthPile"), cut, head, 0.12, 0.108, grey(0.95), r, { sides: 10, crook: 0.02 })
      pole(moss, foot, cut, 0.14, 0.127, dye("#7f8768", 0.35), r, { sides: 10, crook: 0.03 })
      if (stub > 0.3) {
        turned(moss, add(head, UP, -0.05), [[0.121, 0], [0.13, 0.045], [0.07, 0.085], [0, 0.095]], grey(0.85), { sides: 10 })
        turns(y, add(head, UP, -0.24), 0.125, 0.017, 2, 0.036, 0.8)
      }
    }
    if (i % 2 === 0) timber(y.of("berthPile"), [-half - 0.15, -1.5, q + 0.12], [half + 0.12, -0.45, q + 0.12], 0.14, 0.05, Z, grey(0.6), r, { back: true })
  }
  y.pour()
})

// The smugglers' lantern on its crooked post, and a mooring post with what is made fast to it.
export const berthLantern = defineBuilder(z.object({ as: held, arm: num(-360, 360).default(0), foot: num(-6, 1).default(-3.2) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand.fork("berth")
  const y = new Yard({ ...ctx, rand: r })
  const a = (p.arm * Math.PI) / 180
  const d: P3 = [Math.sin(a), 0, Math.cos(a)]
  pole(y.of("berthPile"), [0.06, p.foot, 0.04], [0, 2.12, 0], 0.085, 0.065, grey(1), r, { sides: 10, crook: 0.045 })
  turned(y.of("berthMoss"), [0, 2.08, 0], [[0.074, 0], [0.08, 0.035], [0, 0.07]], grey(0.8), { sides: 10 })
  bar(y, add([0, 1.98, 0], d, -0.07), add([0, 2.03, 0], d, 0.46), 0.016, r)
  bar(y, [0, 1.68, 0], add([0, 2, 0], d, 0.3), 0.012, r)
  for (const h of [1.7, 1.98]) turned(y.of("berthIron"), [0, h, 0], [[0.074, -0.025], [0.081, -0.022], [0.081, 0.022], [0.074, 0.025]], grey(1), { sides: 12 })
  bar(y, add([0, 2.03, 0], d, 0.42), add([0, 1.96, 0], d, 0.42), 0.009, r)
  lamp(y, add([0, 1.97, 0], d, 0.42), 1, r)
  y.pour()
})
// `tied` winds the mooring rope about it. The rope from there to the boat is a `berthMooring`.
export const berthPost = defineBuilder(
  z.object({ as: held, top: size(6), at0: num(0, 6).default(1.4), tied: z.boolean().default(false) }).strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    const r = ctx.rand.fork("berth")
    const y = new Yard({ ...ctx, rand: r })
    pole(y.of("berthMoss"), [0.05, -3.4, 0], [0.03, -0.62, 0], 0.17, 0.155, dye("#7f8768", 0.35), r, { sides: 12, crook: 0.03 })
    pole(y.of("berthPile"), [0.03, -0.64, 0], [0, p.top, 0], 0.15, 0.128, grey(1), r, { sides: 12, crook: 0.03 })
    turned(y.of("berthMoss"), [0, p.top - 0.09, 0], [[0.142, 0], [0.152, 0.06], [0.1, 0.13], [0, 0.15]], grey(0.85), { sides: 12 })
    timber(y.of("berthIron"), [-0.14, p.top - 0.3, 0], [0.14, p.top - 0.3, 0], 0.06, 0.28, UP, grey(1), r)
    if (p.tied) turns(y, [0, p.at0 - 0.09, 0], 0.158, 0.022, 4, 0.045)
    y.pour()
  }
)

// A mooring rope from a post, taut to the boat at `to`. Without that it was cut through: an end left hanging, frayed.
export const berthMooring = defineBuilder(
  z.object({ to: vec3.optional(), at0: num(0, 6).default(1.4) }).strict(),
  (ctx, p) => {
    const r = ctx.rand.fork("berth")
    const soft = new Yard({ ...seen(ctx), rand: r })
    if (p.to) line(soft, [0.12, p.at0, 0.05], p.to, 0.024, 0.16, r)
    else {
      const e: P3 = [0.24, p.at0 - 0.95, 0.12]
      line(soft, [0.14, p.at0, 0.06], e, 0.024, -0.03, r)
      for (let k = 0; k < 6; k++) line(soft, e, add(e, [r(-0.06, 0.06), -r(0.08, 0.15), r(-0.06, 0.06)]), 0.006, 0, r, 1.2)
    }
    soft.pour()
  }
)

// ── Willows ──────────────────────────────────────────────────────────────────
// An old crack willow: a thick fluted bole, limbs that arch over and curtains of withies hanging from them. `clear` keeps
// the curtains off a view: within r of the line from a to b nothing hangs below `floor`.
export const berthWillow = defineBuilder(
  z
    .object({
      as: held, height: size(30).default(12), girth: size(3).default(0.5), reach: size(16).default(6),
      lean: num(-360, 360).default(0), tilt: num(0, 1.2).default(0.25), drop: num(-2, 8).default(1.4), full: num(0.1, 3).default(1),
      clear: z.array(z.tuple([num(-90, 90), num(-90, 90), num(-90, 90), num(-90, 90), num(0, 20), num(0, 20)])).max(24).default([]),
      // An oak holds sprays of leaves out along its limbs, with moss and vines hanging under them.
      kind: z.enum(["willow", "oak"]).default("willow"), ivy: num(0, 1).default(0),
      withy: matName.default("berthWithy"),
    })
    .strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    const r = ctx.rand.fork("willow")
    const bark = ctx.mat("berthBark")
    const a0 = (p.lean * Math.PI) / 180
    const d: P3 = [Math.cos(a0), 0, Math.sin(a0)]
    const H = p.height
    const fork: P3 = add([0, H * 0.36, 0], d, H * 0.36 * p.tilt)
    const limb = (pts: P3[], r0: number, r1: number, n: number, steps: number) => {
      const g = taperedSweepGeometry(pts.map((at, i) => ({ at, r: lerp(r0, r1, i / (pts.length - 1)) })), { radialSegments: n, curveSteps: steps })
      // Its bark in metres, and dark and green toward the ground.
      const uv = g.attributes.uv as THREE.BufferAttribute
      const pos = g.attributes.position as THREE.BufferAttribute
      const c = new Float32Array(pos.count * 3)
      for (let i = 0; i < pos.count; i++) {
        uv.setX(i, uv.getX(i) * Math.max(1, Math.round(r0 * TAU)))
        const k = THREE.MathUtils.smoothstep(pos.getY(i), -0.2, 2.2)
        c.set([lerp(0.34, 1, k), lerp(0.42, 1, k), lerp(0.26, 0.96, k)], i * 3)
      }
      g.setAttribute("color", new THREE.BufferAttribute(c, 3))
      const flat = g.toNonIndexed()
      ctx.b.add(flat, bark, null, { uv: "keep" })
      flat.dispose()
      g.dispose()
    }
    // The bole, burred, on roots that grip the bank.
    const wob = (k: number): P3 => [r(-0.1, 0.1) * k, 0, r(-0.1, 0.1) * k]
    limb([[0, -0.5, 0], add(mul(fork, 0.12), wob(1)), add(mul(fork, 0.45), wob(1.5)), add(mul(fork, 0.75), wob(1.5)), fork], p.girth * 1.35, p.girth * 0.8, 16, 12)
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + r(-0.3, 0.3)
      const L = p.girth * r(2, 3.6)
      const o = (f: number, h: number, t = 0): P3 => [Math.cos(a + t) * L * f, h, Math.sin(a + t) * L * f]
      limb([o(0.1, p.girth * 1.5), o(0.34, p.girth * 0.55), o(0.65, 0.05, r(-0.2, 0.2)), o(1, -0.35, r(-0.3, 0.3))], p.girth * 0.5, p.girth * 0.1, 7, 6)
    }
    const raise = (x: number, zed: number) => {
      const w = new THREE.Vector3(x, 0, zed).applyMatrix4(ctx.frame)
      let f = 0
      for (const [ax, az, bx, bz, rad, floor] of p.clear) {
        const [ux, uz] = [bx - ax, bz - az]
        const t = Math.min(1, Math.max(0, ((w.x - ax) * ux + (w.z - az) * uz) / (ux * ux + uz * uz || 1)))
        if (Math.hypot(w.x - ax - ux * t, w.z - az - uz * t) < rad) f = Math.max(f, floor)
      }
      return f
    }
    const [pos, nor, uvs]: number[][] = [[], [], []]
    const curtain = (o: P3) => {
      const low = Math.max(raise(o[0], o[2]), p.drop + r(-0.6, 1.4))
      const L = Math.min(o[1] - low, r(2.6, 5.4))
      if (L < 0.7) return
      const w = r(0.7, 1.15)
      const a = r(0, TAU)
      const col = Math.floor(r(0, 2.99)) / 3
      const [bx, bz] = [r(-0.28, 0.28), r(-0.28, 0.28)]
      const away = unit([o[0] - fork[0], 0.5, o[2] - fork[2]])
      for (const turn of [0, Math.PI / 2]) {
        const [cx, cz] = [Math.cos(a + turn) * w * 0.5, Math.sin(a + turn) * w * 0.5]
        const n = unit(add(away, [-cz, 0, cx], 0.7))
        // It springs up and out from the bough, turns over and falls.
        const at = (s: number, v: number): [P3, P2] => {
          const bend = Math.max(0, 1 - v * 5) ** 2
          const wide = s * (1 - bend * 0.8)
          return [[o[0] + cx * wide + bx * v * v - away[0] * bend * 0.55, o[1] - v * L + 0.3 - bend * 0.42, o[2] + cz * wide + bz * v * v - away[2] * bend * 0.55], [col + (s * 0.5 + 0.5) / 3, 1 - v]]
        }
        const V5 = [0, 0.09, 0.2, 0.6, 1]
        for (let k = 0; k < 4; k++) {
          const q = [at(-1, V5[k]), at(1, V5[k]), at(1, V5[k + 1]), at(-1, V5[k + 1])]
          for (const i of [0, 3, 2, 0, 2, 1]) { pos.push(...q[i][0]); nor.push(...n); uvs.push(...q[i][1]) }
        }
      }
    }
    type Cards = [number[], number[], number[]]
    const [sprays, beards, ivy]: Cards[] = [[[], [], []], [[], [], []], [[], [], []]]
    const card = (to: Cards, c: P3, n: P3, w: number, h: number, turn: THREE.Quaternion, u: P2 = [0, 1], v: P2 = [0, 1]) => {
      const at = (x: number, k: number) => new THREE.Vector3((x * w) / 2, (k * h) / 2, 0).applyQuaternion(turn).add(new THREE.Vector3(...c))
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, k]) => ({ p: at(x, k), t: [x < 0 ? u[0] : u[1], k < 0 ? v[0] : v[1]] }))
      for (const k of [0, 1, 2, 0, 2, 3]) { to[0].push(q[k].p.x, q[k].p.y, q[k].p.z); to[1].push(...n); to[2].push(...q[k].t) }
    }
    const tumble = (k: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(r(-k, k), r(0, TAU), r(-k, k)))
    const spray = (o: P3) => {
      if (o[1] < raise(o[0], o[2]) + 0.7 || (Math.hypot(o[0], o[2]) < 3.4 && o[1] < fork[1] + 2)) return
      for (let i = 0; i < 5; i++) {
        const c = add(o, [r(-0.75, 0.75), r(-0.35, 0.45), r(-0.75, 0.75)])
        card(sprays, c, unit(add(unit(add(c, [fork[0], fork[1], fork[2]], -1)), UP, 0.2)), r(0.85, 1.5), r(0.85, 1.4), tumble(0.8))
      }
    }
    const beard = (o: P3) => {
      const L = Math.min(r(0.8, 2.7), o[1] - Math.max(raise(o[0], o[2]), p.drop))
      if (L < 0.4) return
      const [k, turn] = [Math.floor(r(0, 4.99)) / 5, r(0, TAU)]
      const n = unit([o[0] - fork[0], 0.4, o[2] - fork[2]])
      for (const t of [0, Math.PI / 2]) card(beards, add(o, UP, -L / 2), n, r(0.3, 0.55), L, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn + t, 0)), [k, k + 0.2])
    }
    for (let i = 0; i < Math.round(p.ivy * 170); i++) {
      const [f, a] = [r() ** 1.3 * 1.05, r(0, TAU)]
      const R = p.girth * lerp(1.3, 0.85, f) + 0.06
      const c = add(mul(fork, f), [Math.cos(a) * R, 0, Math.sin(a) * R])
      card(ivy, c, unit([Math.cos(a), 0.3, Math.sin(a)]), r(0.45, 0.85), r(0.45, 0.85), new THREE.Quaternion().setFromEuler(new THREE.Euler(r(-0.5, 0.2), Math.PI / 2 - a + r(-0.4, 0.4), r(-0.6, 0.6), "YXZ")))
    }
    // Limbs rise, arch over and droop. Side shoots fill the crown between them.
    const limbs = Math.round(6 + p.reach * 0.35)
    for (let i = 0; i < limbs; i++) {
      const a = (i / limbs) * TAU + r(-0.35, 0.35)
      const with0 = 1 + 0.45 * Math.cos(a - a0)
      const R = p.reach * r(0.7, 1) * with0
      const rise = (H - fork[1]) * r(0.72, 1)
      const o = (f: number, h: number, t = 0): P3 => [fork[0] + Math.cos(a + t) * R * f, fork[1] + h * rise, fork[2] + Math.sin(a + t) * R * f]
      const t = r(-0.25, 0.25)
      const pts = [o(0, -0.06), o(0.16, 0.42, t * 0.3), o(0.42, 0.85, t * 0.6), o(0.74, 0.95, t), o(1, 0.72, t * 1.2)]
      limb(pts, p.girth * r(0.36, 0.5), 0.035, 7, 10)
      const bough = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)))
      const n = Math.round(R * (p.kind === "oak" ? 2.6 : 4.6) * p.full)
      for (let k = 0; k < n; k++) {
        const c = bough.getPoint(lerp(0.22, 1, (k + r()) / n))
        const wide = r(-1, 1) * 1.5
        if (p.kind === "oak") {
          spray([c.x - Math.sin(a) * wide, c.y + r(0, 0.9), c.z + Math.cos(a) * wide])
          if (r() < 0.6) beard([c.x + r(-0.4, 0.4), c.y + 0.05, c.z + r(-0.4, 0.4)])
          continue
        }
        curtain([c.x - Math.sin(a) * wide + r(-0.3, 0.3), c.y + r(-0.1, 0.4), c.z + Math.cos(a) * wide + r(-0.3, 0.3)])
      }
      for (let k = 0; k < 4; k++) {
        const c = bough.getPoint(r(0.3, 0.85))
        const b = a + r(-1.3, 1.3)
        const e: P3 = [c.x + Math.cos(b) * r(0.9, 1.8), c.y + r(0.2, 0.7), c.z + Math.sin(b) * r(0.9, 1.8)]
        limb([[c.x, c.y, c.z], add(lerp3([c.x, c.y, c.z], e, 0.6), UP, 0.25), e], 0.055, 0.015, 4, 3)
        if (p.kind === "oak") { spray(e); spray(add(e, UP, 0.7)); beard(e) } else for (let q = 0; q < 3 * p.full; q++) curtain(add(e, [r(-0.4, 0.4), 0.1, r(-0.4, 0.4)]))
      }
    }
    for (const [name, [at, n, t]] of [[p.withy, [pos, nor, uvs]], ["berthSpray", sprays], ["berthBeard", beards], ["berthIvy", ivy]] as [string, Cards][]) {
      if (!at.length) continue
      const g = new THREE.BufferGeometry()
      g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3))
      g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3))
      g.setAttribute("uv", new THREE.Float32BufferAttribute(t, 2))
      ctx.b.add(g, ctx.mat(name), null, { uv: "keep", skipSight: true })
      g.dispose()
    }
  }
)

// A thicket bush: cut-out sprigs set about a dome, lit as the dome is.
export const berthBush = defineBuilder(z.object({ size: size(5).default(1.2), fine: num(1, 4).default(1) }).strict(), (ctx, p) => {
  const { rand: r, M } = ctx
  // `fine` keeps a big-leaved picture to its own leaf size: smaller sprigs, and more of them.
  const n = Math.round((p.size > 1 ? 17 : 12) * p.fine)
  for (const [name, share] of [["leaves", 0.6], ["leavesDark", 0.4]] as const) {
    const [pos, nor, uv]: number[][] = [[], [], []]
    for (let i = 0; i < Math.round(n * share); i++) {
      const [a, e] = [r(0, TAU), Math.asin(r(0.05, 1))]
      const d: P3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]
      const c = add([0, p.size * 0.12, 0], [d[0], d[1] * 0.75, d[2]], p.size * r(0.18, 0.46))
      const w = (p.size * r(0.34, 0.52)) / Math.sqrt(p.fine)
      const f = new THREE.Quaternion().setFromEuler(new THREE.Euler(r(-0.5, 0.5), r(0, TAU), r(-0.9, 0.9)))
      const at = (x: number, h: number) => new THREE.Vector3(x * w, h * w, 0).applyQuaternion(f).add(new THREE.Vector3(...c))
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, h]) => ({ p: at(x, h), t: [(x + 1) / 2, (h + 1) / 2] }))
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(q[k].p.x, q[k].p.y, q[k].p.z); nor.push(...unit(add(d, UP, 0.12))); uv.push(...q[k].t) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3))
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
    ctx.b.add(g, M[name], null, { uv: "keep" })
    g.dispose()
  }
})

// The shipment: a rough oak packing crate, boarded by hand, strapped in iron, chained and padlocked. Its front is +z.
export const berthCrate = defineBuilder(z.object({ as: held, width: size(3), height: size(3), depth: size(3) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand.fork("berth")
  const y = new Yard({ ...ctx, rand: r })
  const [w, h, d] = [p.width / 2 - 0.045, p.height, p.depth / 2 - 0.045]
  const [wood, iron, lidAt] = [y.of("berthCrateWood"), y.of("berthCrateIron"), h * 0.8]
  const tone = () => { const k = r(0.62, 1.12); return [k * r(0.97, 1.05), k, k * r(0.88, 1)] as P3 }
  for (const x of [-w * 0.62, w * 0.62]) timber(wood, [x, 0.035, -d], [x, 0.035, d], 0.13, 0.07, UP, grey(0.6), r, { hewn: true, back: true })
  const dark = y.of("berthDark")
  const sides: { o: P3; u: P3; n: P3; L: number }[] = [
    { o: [0, 0, d], u: X, n: Z, L: w }, { o: [0, 0, -d], u: [-1, 0, 0], n: [0, 0, -1], L: w },
    { o: [w, 0, 0], u: [0, 0, -1], n: X, L: d }, { o: [-w, 0, 0], u: Z, n: [-1, 0, 0], L: d },
  ]
  for (const { o, u, n, L } of sides) {
    const at = (s: number, v: number, q = 0): P3 => add(add(add(o, u, s), UP, v), n, q)
    dark.quad(at(-L, 0.07, -0.035), at(L, 0.07, -0.035), at(L, h - 0.05, -0.035), at(-L, h - 0.05, -0.035), [0, 0], [1, 0], [1, 1], [0, 1], grey(1))
    // Boards of odd widths, a finger's breadth apart in places, none quite level or flush.
    const cuts = [0.07, 0.07 + r(0.15, 0.2), 0.07 + r(0.35, 0.4), 0.07 + r(0.52, 0.57), lidAt - 0.012]
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [c, t, q] = [(cuts[i] + cuts[i + 1]) / 2, r(-0.006, 0.006), r(-0.012, 0.006)]
      timber(wood, at(-L, c - t, q), at(L, c + t, q), cuts[i + 1] - cuts[i] - r(0.006, 0.014), 0.045, n, tone(), r, { hewn: true, ends: false, wander: 0.004 })
    }
    timber(wood, at(-L, (lidAt + h) / 2 - 0.02, 0.004), at(L, (lidAt + h) / 2 - 0.02, 0.004), h - lidAt - 0.05, 0.05, n, tone(), r, { hewn: true, wander: 0.004 })
    // Battens at the corners and, on the long sides, two between.
    const posts = L === w ? [-L + 0.055, -L * 0.36, L * 0.36, L - 0.055] : [-L + 0.055, L - 0.055]
    for (const s of posts) timber(wood, at(s, 0.05, 0.035), at(s + r(-0.006, 0.006), lidAt - 0.015, 0.035), r(0.095, 0.12), 0.04, n, tone(), r, { hewn: true, back: true, wander: 0.004 })
    // Iron: a corner shoe top and bottom, nail heads down the battens.
    for (const s of [-L + 0.05, L - 0.05]) for (const v of [0.13, lidAt - 0.09]) timber(iron, at(s, v - 0.06, 0.06), at(s, v + 0.06, 0.06), 0.13, 0.012, n, grey(r(0.8, 1.1)), r, { back: true })
    for (const s of posts) for (let k = 0; k < 4; k++) turned(iron, at(s + r(-0.02, 0.02), 0.13 + (k * (lidAt - 0.22)) / 3, L === w && Math.abs(s) < L * 0.5 ? 0.053 : 0.063), [[0.013, 0], [0.011, 0.007], [0, 0.01]], grey(r(0.9, 1.3)), { sides: 7, axis: n })
  }
  // The lid: five boards and the straps that come over it.
  for (let i = 0; i < 5; i++) {
    const q = lerp(-d - 0.02, d + 0.02, (i + 0.5) / 5)
    const e = r(-0.012, 0.012)
    timber(wood, [-w - 0.03 + e, h - 0.03 + r(-0.004, 0.004), q], [w + 0.03 + e, h - 0.03 + r(-0.004, 0.004), q], (2 * d + 0.04) / 5 - r(0.005, 0.012), 0.05, UP, mul(tone(), 0.85), r, { hewn: true, back: true, wander: 0.007 })
  }
  for (const x of [-w * 0.66, w * 0.66]) {
    timber(iron, [x, h + 0.001, -d - 0.05], [x, h + 0.001, d + 0.05], 0.07, 0.012, UP, grey(1), r, { back: true })
    for (const side of [-1, 1]) timber(iron, [x, h + 0.004, side * (d + 0.052)], [x, lidAt - 0.2, side * (d + 0.052)], 0.07, 0.012, [0, 0, side], grey(1), r, { back: true })
    for (let k = 0; k < 5; k++) turned(iron, [x, h + 0.006, lerp(-d, d, k / 4)], [[0.014, 0], [0.011, 0.008], [0, 0.011]], grey(1.2), { sides: 7 })
  }
  // Hasp, staple and padlock.
  const face = d + 0.05
  timber(iron, [0, h - 0.03, face], [0, lidAt - 0.1, face], 0.085, 0.014, Z, grey(1), r, { back: true })
  timber(iron, [0, lidAt - 0.06, face - 0.004], [0, lidAt - 0.2, face - 0.004], 0.15, 0.012, Z, grey(0.85), r, { back: true })
  const lock: P3 = [0, lidAt - 0.2, face + 0.03]
  for (const x of [-0.034, 0.034]) bar(y, [x, lock[1], lock[2]], [x, lock[1] + 0.075, lock[2]], 0.009, r)
  bar(y, [-0.034, lock[1] + 0.075, lock[2]], [0.034, lock[1] + 0.075, lock[2]], 0.009, r)
  timber(iron, [0, lock[1] - 0.1, lock[2]], [0, lock[1] + 0.012, lock[2]], 0.115, 0.045, Z, grey(1.25), r, { back: true })
  turned(iron, [0, lock[1] - 0.035, lock[2] + 0.022], [[0.02, 0], [0.018, 0.006], [0.008, 0.007], [0.007, 0]], grey(0.5), { sides: 10, axis: Z })
  // A chain about its middle, drawn tight to the padlock from either side.
  const links = (a: P3, b: P3, sag: number) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const n = Math.round(L / 0.05)
    const pt = (f: number) => add(lerp3(a, b, f), UP, -sag * 4 * f * (1 - f))
    for (let i = 0; i < n; i++) {
      const [q0, q1] = [pt(i / n), pt((i + 1) / n)]
      const g = unit(add(q1, q0, -1))
      const out: P3 = Math.abs(a[2] - b[2]) > 0.1 ? X : Z
      const across = i % 2 ? out : unit([g[1] * out[2] - g[2] * out[1], g[2] * out[0] - g[0] * out[2], g[0] * out[1] - g[1] * out[0]])
      const [c0, c1] = [add(q0, g, -0.008), add(q1, g, 0.008)]
      for (const k of [-1, 1]) pole(iron, add(c0, across, k * 0.014), add(c1, across, k * 0.014), 0.0065, 0.0065, grey(1.15), r, { sides: 5, crook: 0, knots: false })
      for (const c of [c0, c1]) pole(iron, add(c, across, -0.015), add(c, across, 0.015), 0.0065, 0.0065, grey(1.15), r, { sides: 5, crook: 0, knots: false })
    }
  }
  const [level, off] = [lidAt - 0.16, 0.07]
  for (const side of [-1, 1]) links([side * 0.05, level - 0.02, d + off], [side * (w + 0.01), level + 0.02, d + off], 0.07)
  for (const side of [-1, 1]) links([side * (w + off), level + 0.02, d + 0.04], [side * (w + off), level + 0.02, -d - 0.04], 0.05)
  // Rope beckets to lift it by.
  const soft = new Yard({ ...seen(ctx), rand: r })
  for (const side of [-1, 1]) line(soft, [side * (w + 0.06), lidAt - 0.3, -0.14], [side * (w + 0.06), lidAt - 0.3, 0.14], 0.018, 0.12, r)
  soft.pour()
  y.pour()
})

// Bulrushes in stands: stiff stems with their brown heads, and long blades that fold over.
export const berthRushes = defineBuilder(z.object({ stands: z.array(z.tuple([num(-90, 90), num(-90, 90), num(0, 6), z.number().int().min(1).max(200)])).max(40), water: num(-5, 1).default(-1.02) }).strict(), (ctx, p) => {
  const y = new Yard(seen(ctx))
  const r = ctx.rand
  const stem = y.of("berthReed")
  const blade = (o: P3, a: number, L: number, w: number, lean: number, tone: P3) => {
    const d: P3 = [Math.cos(a), 0, Math.sin(a)]
    const s: P3 = [-d[2], 0, d[0]]
    const at = (t: number): P3 => add(add(o, d, lean * t * t * L), UP, L * (t - lean * 0.5 * t * t * t))
    for (let k = 0; k < 3; k++) {
      const [t0, t1] = [k / 3, (k + 1) / 3]
      const [w0, w1] = [w * (1 - t0 ** 3), w * (1 - t1 ** 3)]
      stem.quad(add(at(t0), s, -w0), add(at(t0), s, w0), add(at(t1), s, w1), add(at(t1), s, -w1), [0, t0], [1, t0], [1, t1], [0, t1], mul(tone, 0.45 + 0.55 * t0), mul(tone, 0.45 + 0.55 * t0), mul(tone, 0.45 + 0.55 * t1))
    }
  }
  for (const [cx, cz, spread, count] of p.stands) for (let i = 0; i < count; i++) {
    const [a, q] = [r(0, TAU), Math.sqrt(r()) * spread]
    const o: P3 = [cx + Math.cos(a) * q, p.water - 0.1, cz + Math.sin(a) * q]
    const L = r(1.7, 2.75)
    const tip: P3 = [o[0] + r(-0.16, 0.16), o[1] + L, o[2] + r(-0.16, 0.16)]
    const tone = dye(r() < 0.25 ? "#8b7b4d" : "#66703f", r(0.75, 1.1))
    pole(stem, o, tip, 0.009, 0.005, tone, r, { sides: 3, crook: 0.012, knots: false })
    if (r() < 0.6) turned(y.of("berthRushHead"), add(tip, UP, -0.24), [[0.004, 0], [0.02, 0.015], [0.022, 0.1], [0.018, 0.17], [0.004, 0.185]], grey(r(0.7, 1.1)), { sides: 7 })
    for (let k = 0; k < 4; k++) blade(o, r(0, TAU), L * r(0.6, 1), r(0.009, 0.016), r(0.15, 0.7), mul(tone, r(0.75, 1.15)))
  }
  y.pour()
})

// Holds a part's place. With `show` it is also drawn, shaped by that seed alone, so two sets that list their rocks in a
// different order show the same rock over footprints of their own.
const berthHold = defineBuilder(z.object({ as: held, show: z.string().max(80).optional() }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  if (!p.as || !p.show) return
  const { type, ...rest } = p.as
  const def = BUILDERS[type]
  def.build({ ...ctx, rand: createRand(hashSeed("berth", p.show)), footprint: () => {}, circle: () => {}, anchor: () => {} }, def.params.parse(rest))
})

export const BERTH = { berthHold, berthTug, berthFittings, berthPier, berthLantern, berthPost, berthMooring, berthWillow, berthBush, berthCrate, berthRushes }
