import * as THREE from "three"
import { z } from "zod"
import type { Rand } from "../kit/rng"
import { add, ball, grey, lerp, lerp3, mul, type P2, type P3, pole, sub, timber, turned, unit, UP } from "./fair"
import { bale } from "./quayside"
import { type BuildCtx, defineBuilder, num, size, vec2 } from "./types"
import { blade, held, hold } from "./wild"
import { at as frame, band, board, cask, cross, curve, flame, inFrame, leaf, lumps, type Soup, step as ss, tube, Yard } from "./wyrmhall-kit"

// What stands by the Marquis Road as Opus 5.6 makes it: Dmitri Volkov's covered wagons, the old Valkaran shrine with its
// spring, the milestone, and Borina's table. Each keeps the footprint of the set's own part (`as`). Dressed by
// asset-library/alternatives/high-road.ts.

const TAU = Math.PI * 2
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))

// A block of old stone: squared once, its arrises rubbed round, chipped and mossed from the top down. `o` is the middle of
// its foot and `size` its width, height and depth.
export function rough(s: Soup, o: P3, [w, h, d]: P3, r: Rand, { turn = 0, lean = 0, pitch = 0, square = 9, nu = 30, nv = 18, chip = 1, tone = [1, 1, 1] as P3, moss = 0.6, tile = 1.1, taper = 0, dent }: { turn?: number; lean?: number; pitch?: number; square?: number; nu?: number; nv?: number; chip?: number; tone?: P3; moss?: number; tile?: number; taper?: number; dent?: (p: P3) => number } = {}) {
  const k = r(0, 80)
  const [ou, ov] = [r(0, 5), r(0, 5)]
  const cast: P3 = r() < 0.5 ? [1.04, 0.98, 0.9] : [0.95, 0.97, 0.96]
  const own = r(0.84, 1.1)
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, turn, lean, "YXZ"))
  const spin = (q: P3): P3 => { const v = new THREE.Vector3(q[0], q[1], q[2]).applyMatrix4(m); return [v.x, v.y, v.z] }
  const [X, Y, Z] = [w / 2, h / 2, d / 2]
  const local: P3[] = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
    const [a, f] = [(i / nu) * TAU, (j / nv - 0.5) * Math.PI]
    // Even steps along each face, not even angles.
    const [p, q, t] = [Math.cos(a) * Math.cos(f), Math.sin(f), Math.sin(a) * Math.cos(f)]
    const [px, py, pz] = [p * X, q * Y, t * Z]
    const e = (Math.abs(px / X) ** square + Math.abs(py / Y) ** square + Math.abs(pz / Z) ** square) ** (-1 / square)
    let v: P3 = [px * e, py * e, pz * e]
    const n = unit([v[0] / X / X, v[1] / Y / Y, v[2] / Z / Z])
    const c = (lumps(v[0] * 3 + k, v[1] * 3, v[2] * 3) - 0.5) * 0.05 + (lumps(v[0] * 9 + k, v[1] * 9, v[2] * 9) - 0.5) * 0.026 - 0.05 * (1 - Math.abs(lumps(v[0] * 4 + k, v[1] * 4 + 9, v[2] * 4) * 2 - 1)) ** 6
    v = add(v, n, c * chip * Math.min(1, Math.min(w, h, d) / 0.3))
    if (dent) v = add(v, n, -dent([v[0], v[1] + Y, v[2]]))
    const slim = 1 - taper * (v[1] / h + 0.5)
    local.push([v[0] * slim, v[1], v[2] * slim])
  }
  const pts = local.map((q) => add(add(o, spin(q)), UP, Y))
  const at = (i: number, j: number) => pts[j * nu + ((i + nu) % nu)]
  const normal = (i: number, j: number): P3 => {
    if (j === 0) return spin([0, -1, 0])
    if (j === nv) return spin([0, 1, 0])
    const n = unit(cross(sub(at(i, j + 1), at(i, j - 1)), sub(at(i + 1, j), at(i - 1, j))))
    return Number.isFinite(n[0]) ? n : UP
  }
  const cells = pts.map((q, i) => {
    const [a, j] = [i % nu, Math.floor(i / nu)]
    const n = normal(a, j)
    const l = local[i]
    const green = clamp(ss(0.1, 0.8, n[1]) * 0.9 + 0.35 * (1 - ss(0, 0.5, q[1] - o[1])) + 0.2) * ss(0.42, 0.62, lumps(q[0] * 3 + k, q[1] * 3, q[2] * 3) * 0.8 + 0.2 * lumps(q[0] * 14, q[1] * 14, q[2] * 14)) * moss
    const g = own * (0.72 + 0.56 * lumps(l[0] * 6 + k, l[1] * 6, l[2] * 6)) * lerp(0.72, 1.06, ss(0, h, l[1] + Y))
    return { q, n, l, c: [lerp(tone[0] * cast[0] * g, 0.5 * g, green), lerp(tone[1] * cast[1] * g, 0.62 * g, green), lerp(tone[2] * cast[2] * g, 0.22 * g, green)] as P3 }
  })
  const uv = (l: P3, axis: number): P2 => (axis === 1 ? [ou + l[0] / tile, ov + l[2] / tile] : axis === 0 ? [ou + l[2] / tile, ov + l[1] / tile] : [ou + l[0] / tile, ov + l[1] / tile])
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const c = [cells[j * nu + i], cells[(j + 1) * nu + i], cells[(j + 1) * nu + ((i + 1) % nu)], cells[j * nu + ((i + 1) % nu)]]
    const e = cross(sub(c[2].l, c[0].l), sub(c[3].l, c[1].l)).map(Math.abs)
    const axis = e[1] > e[0] && e[1] > e[2] ? 1 : e[0] > e[2] ? 0 : 2
    for (const t of [0, 1, 2, 0, 2, 3]) s.vertex(c[t].q, c[t].n, uv(c[t].l, axis), c[t].c)
  }
}

// ── The wagon ────────────────────────────────────────────────────────────────
// A candle burnt down a way, its rim melted to a cup and wax run down its side.
function taper(y: Yard, ctx: BuildCtx, o: P3, r: Rand, high: number, thick: number, lit = true) {
  const k = r(0, 20)
  const drip = (a: number) => Math.max(0, lumps(Math.cos(a) * 2.2 + k, Math.sin(a) * 2.2) - 0.5) * 2.6
  y.of("wyrmWax").sheet(36, 16, (u, v) => {
    const a = -u * TAU
    const run = drip(a) * ss(0.2, 1, v) ** 0.5 + 0.7 * Math.exp(-((v / 0.07) ** 2))
    const lip = v > 0.94 ? 1 - ((v - 0.94) / 0.06) ** 2 * 0.3 : 1
    const g = thick * (1 + 0.34 * run) * lip
    return [o[0] + Math.cos(a) * g, o[1] + high * (v - 0.05 * ss(0.9, 1, v) * drip(a + 1.5)), o[2] + Math.sin(a) * g]
  }, (u, v) => [u * 0.1, v * high], (u, v) => (lit ? lerp3([0.66, 0.5, 0.3], [1.5, 1.05, 0.56], v ** 2.4) : [0.66, 0.54, 0.36]))
  turned(y.of("wyrmWax"), add(o, UP, high * 0.93), [[thick * 0.92, 0], [thick * 0.6, -0.003], [0, -0.004]], lit ? [1.7, 1.2, 0.6] : [0.6, 0.48, 0.3], { sides: 24 })
  tube(y.of("wyrmIron"), curve([add(o, UP, high * 0.9), add(o, UP, high * 0.93 + 0.008), add(o, [0.0025, high * 0.93 + 0.014, 0], 1)], 5), 0.0012, [0.15, 0.12, 0.1], { sides: 5 })
  if (lit) flame(ctx, add(o, UP, high * 0.93 + 0.008), 0.046, 0.2)
}

// A dye as it is seen, in the light it is lit by.
const dyed = (c: P3): P3 => [c[0] ** 2.1, c[1] ** 2.1, c[2] ** 2.1]
const OAK: P3 = [0.98, 0.84, 0.66]
const WORN: P3 = [1.2, 1.06, 0.86]
export const roadWagon = defineBuilder(z.object({ as: held, length: size(6).default(3.4), width: size(3).default(1.5), load: z.enum(["spice", "cloth", "wool"]).default("spice") }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand.fork("wagon")
  const y = new Yard({ ...ctx, rand: r })
  const [wood, beam] = [y.of("wyrmPlanks"), y.of("wyrmHewn")]
  const iron = y.of("wyrmIron")
  const rope = y.of("roadRope")
  const [L, W, deck] = [p.length, p.width, 1.0]
  const front = L / 2
  const X: P3 = [1, 0, 0]
  const Z: P3 = [0, 0, 1]
  const mud = (q: P3, k = 1): P3 => { const m = ss(1.0, 0.15, q[1]) * 0.75 * (0.5 + lumps(q[0] * 7, q[1] * 7, q[2] * 7)); return lerp3(mul(OAK, k), [0.42, 0.35, 0.26], clamp(m)) }

  // Wheels: six felloes under an iron tyre, twelve spokes let into a banded hub.
  const wheel = (x: number, h: number, zed: number, R: number, side: number) => {
    const o: P3 = [x, h, zed]
    const [t, deep] = [0.036, 0.095]
    const phase = r(0, TAU)
    turned(beam, add(o, X, -t), [[R - deep, 0], [R - 0.012, 0], [R - 0.012, t * 2], [R - deep, t * 2], [R - deep, 0]].map(([q, k]) => [q, k] as P2), (_, a) => mul(mud([x, h + Math.sin(a) * R, zed]), 0.8 + 0.3 * lumps(Math.cos(a) * 4 + phase, Math.sin(a) * 4)), { axis: X, sides: 44, phase })
    turned(iron, add(o, X, -t - 0.006), [[R - 0.014, 0], [R + 0.006, 0], [R + 0.008, t], [R + 0.006, t * 2 + 0.012], [R - 0.014, t * 2 + 0.012]], (_, a) => lerp3([1.15, 1.05, 0.95], [0.8, 0.62, 0.45], lumps(Math.cos(a) * 5, Math.sin(a) * 5 + phase)), { axis: X, sides: 44 })
    // Where one felloe meets the next, strapped.
    for (let i = 0; i < 6; i++) { const a = phase + (i / 6) * TAU; const d: P3 = [0, Math.sin(a), Math.cos(a)]; const e: P3 = [0, Math.cos(a), -Math.sin(a)]; for (const k of [-1, 1]) timber(iron, add(add(add(o, X, k * (t + 0.004)), d, R - deep * 0.55), e, -0.05), add(add(add(o, X, k * (t + 0.004)), d, R - deep * 0.55), e, 0.05), 0.03, 0.006, [k, 0, 0], [0.8, 0.7, 0.6], r, { back: true }) }
    for (let i = 0; i < 12; i++) {
      const a = phase + ((i + 0.5) / 12) * TAU
      const d: P3 = [0, Math.sin(a), Math.cos(a)]
      pole(beam, add(o, d, 0.07), add(o, d, R - deep + 0.01), 0.027, 0.02, mul(mud([x, h + d[1] * R * 0.6, zed]), r(0.86, 1.1)), r, { sides: 7, crook: 0.002, knots: false })
    }
    turned(beam, add(o, X, -0.11 * side), [[0, 0], [0.07, 0], [0.082, 0.03], [0.1, 0.07], [0.105, 0.11], [0.1, 0.15], [0.076, 0.2], [0.066, 0.235], [0, 0.235]], mul(mud(o), 0.9), { axis: [side, 0, 0], sides: 18 })
    for (const [k, q] of [[0.03, 0.085], [0.19, 0.082]]) band(iron, add(o, X, (-0.11 + k) * side), q, 0.026, [side, 0, 0], [0.95, 0.84, 0.74], 18)
    turned(iron, add(o, X, 0.12 * side), [[0.034, 0], [0.034, 0.05], [0.022, 0.058], [0, 0.058]], [0.9, 0.8, 0.7], { axis: [side, 0, 0], sides: 10 })
  }
  const [rearR, foreR] = [0.68, 0.52]
  const [rz, fz] = [-front + 0.6, front - 0.55]
  for (const s of [-1, 1]) { wheel(s * (W / 2 + 0.16), rearR, rz, rearR, s); wheel(s * (W / 2 + 0.16), foreR, fz, foreR, s) }

  // The running gear: axles, bolsters and the reach between them.
  for (const [h, zed] of [[rearR, rz], [foreR, fz]]) {
    timber(beam, [-W / 2 - 0.1, h, zed], [W / 2 + 0.1, h, zed], 0.13, 0.13, UP, mul(mud([0, h, zed]), 0.8), r, { hewn: true, back: true })
    timber(beam, [-W / 2 + 0.06, (h + deck - 0.2) / 2 + 0.05, zed], [W / 2 - 0.06, (h + deck - 0.2) / 2 + 0.05, zed], 0.16, Math.max(0.06, deck - 0.26 - h), UP, mul(OAK, 0.7), r, { back: true })
  }
  timber(beam, [0, rearR + 0.02, rz], [0, foreR + 0.08, fz], 0.1, 0.1, UP, mul(OAK, 0.7), r, { back: true })
  for (const s of [-1, 1]) timber(beam, [s * (W / 2 - 0.12), deck - 0.15, -front], [s * (W / 2 - 0.12), deck - 0.15, front], 0.11, 0.13, UP, mul(OAK, 0.82), r, { hewn: true, back: true })
  for (let i = 0; i < 6; i++) { const x = lerp(-W / 2, W / 2, (i + 0.5) / 6); board(wood, [x, deck - 0.05, -front], [x, deck - 0.05, front], W / 6 - 0.006, 0.05, UP, mul(OAK, r(0.8, 1)), r, { back: true }) }
  // The sides: three boards behind iron-shod stakes, and a rail rubbed pale by hands and ropes.
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.02)
    for (let i = 0; i < 3; i++) board(wood, [x, deck + 0.075 + i * 0.152, -front], [x, deck + 0.075 + i * 0.152, front], 0.144, 0.034, [s, 0, 0], (q) => mul(OAK, 0.86 + 0.3 * lumps(q[2] * 2 + i * 3, q[1] * 9, s)), r, { back: true, seg: 0.4 })
    timber(beam, [s * (W / 2 + 0.01), deck + 0.485, -front - 0.05], [s * (W / 2 + 0.01), deck + 0.485, front + 0.05], 0.075, 0.055, UP, WORN, r, { hewn: true, back: true, wander: 0.004 })
    for (let i = 0; i < 5; i++) {
      const zed = lerp(-front + 0.12, front - 0.12, i / 4)
      timber(beam, [s * (W / 2 + 0.032), deck - 0.2, zed], [s * (W / 2 + 0.032), deck + 0.45, zed], 0.07, 0.045, [s, 0, 0], mul(OAK, r(0.86, 1.08)), r, { hewn: true })
      for (const h of [0.02, 0.36]) {
        timber(iron, [s * (W / 2 + 0.056), deck + h, zed - 0.055], [s * (W / 2 + 0.056), deck + h, zed + 0.055], 0.036, 0.006, [s, 0, 0], [0.9, 0.78, 0.66], r, { back: true })
        for (const k of [-0.036, 0.036]) turned(iron, [s * (W / 2 + 0.058), deck + h, zed + k], [[0.009, 0], [0.007, 0.005], [0, 0.007]], [1.3, 1.15, 1], { axis: [s, 0, 0], sides: 7 })
      }
    }
  }
  for (let i = 0; i < 3; i++) board(wood, [-W / 2, deck + 0.075 + i * 0.152, front - 0.02], [W / 2, deck + 0.075 + i * 0.152, front - 0.02], 0.144, 0.034, Z, mul(OAK, r(0.86, 1.06)), r, { back: true })
  // The tail board let down on its chains.
  board(wood, [-W / 2 + 0.04, deck - 0.1, -front - 0.03], [W / 2 - 0.04, deck - 0.1, -front - 0.03], 0.26, 0.034, [0, 0.12, -1], mul(OAK, 0.92), r, { back: true })
  for (const s of [-1, 1]) for (let i = 0, a: P3 = [s * (W / 2 - 0.06), deck + 0.42, -front], b: P3 = [s * (W / 2 - 0.1), deck - 0.02, -front - 0.06]; i < 13; i++) { const o = lerp3(a, b, (i + 0.5) / 13); const e = add(o, [0, 0, -Math.sin(((i + 0.5) / 13) * Math.PI) * 0.09]); turned(iron, add(e, i % 2 ? X : Z, -0.004), [[0.011, 0], [0.019, 0], [0.019, 0.008], [0.011, 0.008], [0.011, 0]], [0.9, 0.8, 0.7], { axis: i % 2 ? X : Z, sides: 8 }) }
  // The driver's box: a bench with a folded blanket, its back, and a board for the feet.
  board(wood, [-W / 2 + 0.05, deck + 0.75, front - 0.25], [W / 2 - 0.05, deck + 0.75, front - 0.25], 0.36, 0.045, UP, WORN, r, { back: true, chamfer: 0.012 })
  board(wood, [-W / 2 + 0.05, deck + 0.95, front - 0.44], [W / 2 - 0.05, deck + 0.95, front - 0.44], 0.24, 0.035, Z, OAK, r, { back: true })
  for (const s of [-1, 1]) { timber(beam, [s * (W / 2 - 0.12), deck + 0.4, front - 0.25], [s * (W / 2 - 0.12), deck + 0.73, front - 0.25], 0.07, 0.28, X, mul(OAK, 0.8), r, { back: true }); timber(beam, [s * (W / 2 - 0.12), deck + 0.7, front - 0.43], [s * (W / 2 - 0.12), deck + 1.08, front - 0.47], 0.06, 0.04, Z, OAK, r, { back: true }) }
  board(wood, [-W / 2 + 0.08, deck + 0.12, front + 0.24], [W / 2 - 0.08, deck + 0.12, front + 0.24], 0.42, 0.04, [0, 0.86, 0.5], mul(WORN, 0.9), r, { back: true })
  const cloth = y.of("roadCloth")
  for (let i = 0; i < 3; i++) cloth.sheet(14, 8, (u, v) => { const [a, b] = [(u - 0.5) * 0.52, (v - 0.5) * 0.34]; const edge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2; return [0.16 + a + i * 0.008, deck + 0.775 + i * 0.022 + 0.018 * (1 - edge ** 6) + (lumps(a * 9 + i, b * 9) - 0.5) * 0.012, front - 0.25 - b] }, (u, v) => [u * 0.5, v * 0.34], (u, v) => mul(Math.abs(((v * 5) % 1) - 0.5) < 0.16 ? [0.5, 0.36, 0.17] : [0.2, 0.03, 0.022], 0.8 + 0.3 * lumps(u * 9, v * 9)))

  // Shafts either side of the horse, sprung out and up from the fore axle, with their bar and traces.
  for (const s of [-1, 1]) {
    const line = curve([[s * 0.5, foreR + 0.1, fz - 0.1], [s * 0.52, foreR + 0.24, front + 0.35], [s * 0.47, 0.98, front + 1.3], [s * 0.42, 1.12, front + 2.35], [s * 0.36, 1.1, front + 2.75]], 18)
    tube(beam, line, (f) => [0.036 - 0.012 * f, 0.044 - 0.016 * f], (f, a) => mul(mud([0, 1, 0]), 0.86 + 0.24 * lumps(f * 14, Math.cos(a) * 2)), { sides: 9 })
    turned(iron, add(line[18], Z, -0.1), [[0.03, 0], [0.032, 0.07], [0.022, 0.115], [0, 0.125]], [0.9, 0.8, 0.7], { axis: Z, sides: 10 })
    for (const k of [4, 9, 14]) band(iron, line[k], 0.038 - k * 0.0009, 0.03, unit(sub(line[k + 1], line[k - 1])), [0.95, 0.84, 0.74], 10)
    tube(rope, curve([line[4], [s * 0.5, 0.88, front + 0.95], [s * 0.45, 1.02, front + 1.7]], 12), 0.013, (f) => grey(0.7 + 0.2 * Math.sin(f * 160)), { sides: 6 })
  }
  timber(beam, [-0.62, foreR + 0.2, front + 0.18], [0.62, foreR + 0.2, front + 0.18], 0.075, 0.075, UP, mul(OAK, 0.9), r, { hewn: true, back: true })

  if (p.load === "wool") {
    // No tilt over it: corded bales stand on the bed, each with its owner's seal.
    const w = (W - 0.16) / 2
    for (const [x, h, zed, yaw] of [[-w / 2, 0, -front + 0.42, 0], [w / 2, 0, -front + 0.42, Math.PI], [-w / 2, 0, -front + 1.2, 0], [w / 2, 0, -front + 1.2, 0], [0, 0.56, -front + 0.55, Math.PI], [0.08, 0.56, -front + 1.22, Math.PI]]) bale(y, [x, deck + h, zed], [w - 0.04, 0.55, 0.74], yaw, r, r.pick(["#a88f63", "#977c52", "#b29a70"]), true)
    y.pour()
    return
  }
  // Ash bows and the canvas over them: it sags from bow to bow, is drawn in round the ends, and is lashed to the rail.
  const R = W / 2 + 0.075
  const high = R * 1.3
  const top = deck + 0.46
  const [span, mid] = [L - 0.86, -0.28]
  const over = (phi: number, zed: number, out = 0): P3 => [Math.cos(phi) * (R + out), top + Math.sin(phi) * (high + out), zed + mid]
  for (let i = 0; i < 5; i++) tube(beam, Array.from({ length: 17 }, (_, k) => over((k / 16) * Math.PI, -span / 2 + (i * span) / 4, -0.03)), [0.026, 0.014], mul(WORN, 0.9), { sides: 6, across: Z, caps: false })
  const seed = r(0, 40)
  const canvas = y.of("roadCanvas")
  const drape = (u: number, v: number): P3 => {
    const phi = lerp(-0.2, Math.PI + 0.2, u)
    const e = v * 2 - 1
    const zed = e * (span / 2 + 0.24)
    const bay = ((zed + span / 2) / span) * 4
    const past = ss(span / 2 - 0.02, span / 2 + 0.24, Math.abs(zed))
    const sag = Math.abs(zed) < span / 2 ? Math.sin(bay * Math.PI) ** 2 : 0
    const crown = Math.max(0, Math.sin(phi))
    const crease = (lumps(phi * 3 + seed, zed * 2.4) - 0.5) * 0.035 + (lumps(phi * 11 + seed, zed * 3) - 0.5) * 0.016 + (lumps(phi * 26, zed * 7 + seed) - 0.5) * 0.005
    const pucker = past * (Math.sin(phi * 15 + seed) * 0.026 + Math.sin(phi * 8) * 0.012)
    const low = phi < 0 || phi > Math.PI ? 1 : 0
    const out = 0.018 - sag * (0.02 + 0.05 * crown) + crease - past * past * R * 0.27 + pucker + low * 0.035 * Math.sin(zed * 19 + seed)
    const q = over(clamp(phi, 0, Math.PI), zed, out)
    if (low) { const d = phi < 0 ? -phi : phi - Math.PI; q[1] -= d * R * 1.05; q[0] += Math.sign(q[0]) * 0.035 * Math.min(1, d * 8) }
    return q
  }
  canvas.sheet(120, 110, drape, (u, v) => [u * 3.1 / 0.5, (v * (span + 0.48)) / 0.5], (u, v) => {
    const phi = lerp(-0.2, Math.PI + 0.2, u)
    const zed = (v * 2 - 1) * (span / 2 + 0.24)
    const bay = ((zed + span / 2) / span) * 4
    const bow = Math.exp(-(((bay - Math.round(bay)) / 0.05) ** 2)) * (Math.abs(bay - 2) < 2.2 ? 1 : 0)
    const stain = ss(0.46, 0.74, lumps(phi * 2 + seed, zed * 1.6 + 7)) * 0.2 + 0.42 * (1 - ss(0, 0.5, Math.sin(clamp(phi, 0, Math.PI))))* (0.6 + 0.6 * lumps(phi * 5, zed * 6)) + 0.12 * ss(0.5, 0.8, lumps(phi * 1.2 + 3, zed * 13 + seed))
    const g = (1 - 0.1 * bow) * (0.92 + 0.16 * lumps(phi * 6, zed * 6 + seed))
    // Seams every bay and a half, and the hem.
    const seam = Math.abs(((zed + 5) / 0.62) % 1 - 0.5) < 0.014 ? 0.72 : 1
    // Rain has run down from the crown, and two squares have been let in where it tore.
    const run = 0.3 * ss(0.5, 0.72, lumps(zed * 5 + seed, phi * 0.7 + 3)) * (1 - Math.sin(clamp(phi, 0, Math.PI)) * 0.8)
    const patch = [[0.86, -0.72, 0.2], [2.2, 0.3, 0.24]].some(([a, b, q]) => Math.abs(phi - a) < q && Math.abs(zed - b) < q * 0.8)
    const stitch = [[0.86, -0.72, 0.2], [2.2, 0.3, 0.24]].some(([a, b, q]) => { const e = Math.max(Math.abs(phi - a) - q, Math.abs(zed - b) - q * 0.8); return Math.abs(e) < 0.012 })
    return lerp3(mul(patch ? [0.58, 0.46, 0.3] : [0.62, 0.53, 0.385], g * seam * (stitch ? 0.6 : 1)), [0.2, 0.145, 0.08], clamp(stain * 1.5 + run))
  })
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const [z0, z1] = [lerp(-span / 2, span / 2, i / 9) + mid, lerp(-span / 2, span / 2, (i + 0.5) / 9) + mid]
    const [x, h] = [s * (R + 0.06), top - 0.15]
    tube(rope, curve([[x, h, z0], [s * (W / 2 + 0.115), deck + 0.34, z1], [x, h, z0 + span / 9]], 8), 0.007, [0.8, 0.8, 0.8], { sides: 5, caps: false })
    turned(beam, [s * (W / 2 + 0.03), deck + 0.36, z1], [[0.011, 0], [0.013, 0.05], [0.009, 0.06], [0, 0.06]], WORN, { axis: [s, 0.2, 0], sides: 7 })
  }
  // The black wolf of the house, painted on both sides.
  const sign = y.of("roadMark")
  for (const s of [-1, 1]) sign.sheet(30, 9, (u, v) => {
    const [a, q] = [(s > 0 ? 1 : -1) * u * TAU, (1 - v) * 0.33]
    const phi = 0.62 + (Math.sin(a) * q) / (R * 1.16)
    const zed = -s * Math.cos(a) * q
    const c = drape((s > 0 ? phi + 0.2 : Math.PI - phi + 0.2) / (Math.PI + 0.4), (zed / (span / 2 + 0.24) + 1) / 2)
    return add(c, unit([s * Math.cos(phi) / R, Math.sin(phi) / high, 0]), 0.011)
  }, (u, v) => { const [a, q] = [(s > 0 ? 1 : -1) * u * TAU, (1 - v) * 0.5]; return [0.5 + Math.cos(a) * q, 0.5 + Math.sin(a) * q] }, (u, v) => { const [a, q] = [u * TAU, 1 - v]; return grey(0.82 + 0.3 * lumps(Math.cos(a) * q * 5 + seed, Math.sin(a) * q * 5)) })

  // What it carries, showing at the open tail.
  const goods = y.of("roadCloth")
  const chest = (x: number, h: number, zed: number, w: number, tall: number, d: number, turn: number, tone: P3) => inFrame({ ...ctx, rand: r }, frame(x, h, zed, turn), (q) => {
    const [b, k] = [q.of("wyrmPlanks"), q.of("wyrmIron")]
    for (const [f, a] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (let i = 0; i < 3; i++) {
      const hh = tall * ((i + 0.5) / 3)
      if (a) board(b, [a * w * 0.5, hh, -d / 2], [a * w * 0.5, hh, d / 2], tall / 3 - 0.004, 0.02, [a, 0, 0], mul(tone, r(0.86, 1.1)), r)
      else board(b, [-w / 2, hh, f * d * 0.5], [w / 2, hh, f * d * 0.5], tall / 3 - 0.004, 0.02, [0, 0, f], mul(tone, r(0.86, 1.1)), r)
    }
    for (let i = 0; i < 3; i++) { const zz = lerp(-d / 2, d / 2, (i + 0.5) / 3); board(b, [-w / 2 - 0.02, tall + 0.012, zz], [w / 2 + 0.02, tall + 0.012, zz], d / 3 + 0.004, 0.026, UP, mul(tone, r(0.9, 1.14)), r, { back: true }) }
    for (const c of [-1, 1]) for (const f of [-1, 1]) { timber(k, [c * w * 0.34, 0, f * (d / 2 + 0.013)], [c * w * 0.34, tall, f * (d / 2 + 0.013)], 0.04, 0.005, [0, 0, f], [0.9, 0.78, 0.66], r); timber(k, [c * w * 0.34, tall + 0.029, 0], [c * w * 0.34, tall + 0.029, f * d * 0.52], 0.04, 0.005, UP, [0.9, 0.78, 0.66], r) }
    turned(k, [0, tall * 0.74, -d / 2 - 0.012], [[0.034, 0], [0.034, 0.01], [0.02, 0.018], [0, 0.018]], [1.1, 0.95, 0.8], { axis: [0, 0, -1], sides: 12 })
  })
  const bolt = (x: number, h: number, zed: number, R0: number, long: number, yaw: number, tone: P3) => {
    const d: P3 = [Math.sin(yaw), 0, Math.cos(yaw)]
    const o = add([x, h + R0, zed], d, -long / 2)
    const k = r(0, 9)
    goods.sheet(22, 10, (u, v) => { const a = -u * TAU; const e = cross(UP, d); const q = R0 * (1 + 0.05 * Math.sin(a * 2 + k) + (lumps(Math.cos(a) * 3 + k, v * 7) - 0.5) * 0.09); return add(add(add(o, d, v * long), e, Math.cos(a) * q), UP, Math.sin(a) * q) }, (u, v) => [u * R0 * 6, v * long], (u, v) => mul(dyed(tone), (0.82 + 0.34 * lumps(u * 9 + k, v * 3)) * (Math.abs(v - 0.08) < 0.02 || Math.abs(v - 0.92) < 0.02 ? 0.55 : 1)))
    for (const f of [0, 1]) turned(goods, add(o, d, f * long), Array.from({ length: 9 }, (_, i): P2 => [R0 * (1 - i / 8), (i % 2) * 0.006]), (q, a) => mul(dyed(tone), 0.6 + 0.35 * Math.abs(Math.sin(q * 26 + a))), { axis: f ? d : mul(d, -1), sides: 18 })
  }
  const sack = (x: number, h: number, zed: number, k: number, tone: P3) => {
    const q = r(0, 30)
    goods.sheet(20, 14, (u, v) => { const a = -u * TAU; const f = v < 0.72 ? Math.sin(((v / 0.72) * 0.86 + 0.07) * Math.PI) ** 0.6 : lerp(Math.sin(0.93 * Math.PI) ** 0.6, 0.2, ss(0.72, 0.8, v)) + 0.5 * ss(0.82, 1, v) * 0.5; const g = 0.27 * k * f * (1 + 0.14 * (lumps(Math.cos(a) * 2 + q, v * 5, Math.sin(a) * 2) - 0.5) + (v > 0.7 ? 0.1 * Math.sin(a * 9) : 0)); return [x + Math.cos(a) * g, h + v * 0.68 * k, zed + Math.sin(a) * g * 0.86] }, (u, v) => [u * 1.6 * k, v * 0.7 * k], (u, v) => mul(dyed(tone), (0.66 + 0.5 * lumps(u * 8 + q, v * 8)) * (v > 0.74 && v < 0.82 ? 0.6 : 1)))
    tube(rope, Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * TAU; return [x + Math.cos(a) * 0.062 * k, h + 0.53 * k, zed + Math.sin(a) * 0.056 * k] as P3 }), 0.008, [0.7, 0.7, 0.7], { sides: 5, caps: false })
  }
  const back = -front
  chest(-0.4, deck, back + 0.36, 0.58, 0.42, 0.46, 0.05, [0.78, 0.6, 0.44])
  chest(0.3, deck, back + 0.95, 0.72, 0.5, 0.5, -0.06, [0.94, 0.78, 0.58])
  if (p.load === "spice") {
    cask(y, [0.36, deck, back + 0.38], 0.24, 0.62, r, { tone: [0.9, 0.72, 0.54] })
    sack(-0.38, deck + 0.44, back + 0.38, 0.86, [0.62, 0.5, 0.34])
    sack(-0.02, deck, back + 0.3, 0.72, [0.72, 0.58, 0.4])
    bolt(-0.1, deck + 0.52, back + 1.0, 0.1, 0.95, 1.4, [0.5, 0.1, 0.08])
  } else {
    for (const [x, h, tone] of [[0.1, 0, [0.5, 0.09, 0.08]], [0.33, 0, [0.12, 0.2, 0.36]], [0.56, 0, [0.62, 0.42, 0.14]], [0.21, 0.19, [0.2, 0.3, 0.2]], [0.45, 0.19, [0.56, 0.14, 0.1]], [0.33, 0.37, [0.7, 0.62, 0.48]]] as [number, number, P3][]) bolt(x, deck + h, back + 0.5, 0.105, 0.96, 0, tone)
    sack(-0.4, deck + 0.44, back + 0.36, 0.8, [0.66, 0.52, 0.36])
  }
  // Lashed to the sides: the water cask on its shelf, a bucket, a coil of rope and a lantern by the box.
  const shelf: P3 = [-(W / 2 + 0.2), deck - 0.3, -0.4]
  board(wood, add(shelf, [0, -0.02, -0.26]), add(shelf, [0, -0.02, 0.26]), 0.34, 0.035, UP, OAK, r, { back: true })
  cask(y, shelf, 0.17, 0.52, r, { tone: [0.86, 0.7, 0.52] })
  for (const h of [0.14, 0.4]) tube(rope, curve([[-(W / 2 + 0.02), shelf[1] + h + 0.02, -0.62], [-(W / 2 + 0.3), shelf[1] + h, -0.56], [-(W / 2 + 0.385), shelf[1] + h, -0.4], [-(W / 2 + 0.3), shelf[1] + h, -0.24], [-(W / 2 + 0.02), shelf[1] + h + 0.02, -0.18]], 14), 0.009, [0.75, 0.75, 0.75], { sides: 6 })
  for (let i = 0; i < 5; i++) tube(rope, Array.from({ length: 21 }, (_, k) => { const a = (k / 20) * TAU; const q = 0.15 + 0.02 * Math.sin(i * 2 + a); return [W / 2 + 0.085 + i * 0.013, deck + 0.2 + Math.sin(a) * q * 1.12, 0.36 + Math.cos(a) * q] as P3 }), 0.012, (f) => grey(0.72 + 0.2 * Math.sin(f * 150)), { sides: 6, caps: false })
  const hook: P3 = [0.3, deck - 0.24, -front - 0.02]
  turned(beam, add(hook, UP, -0.32), [[0.1, 0.012], [0.105, 0], [0.13, 0.22], [0.118, 0.22], [0.1, 0.03], [0, 0.03]], (_, a) => mul(OAK, Math.floor((a / TAU) * 12) % 2 ? 0.86 : 1), { sides: 24 })
  for (const h of [0.04, 0.17]) band(iron, add(hook, UP, -0.32 + h), 0.107 + h * 0.1, 0.018, UP, [0.9, 0.8, 0.7], 22)
  tube(iron, curve([add(hook, [-0.125, -0.1, 0]), add(hook, [-0.07, 0.03, 0]), add(hook, [0.07, 0.03, 0]), add(hook, [0.125, -0.1, 0])], 10), 0.005, [0.9, 0.8, 0.7], { sides: 5 })
  const lamp: P3 = [W / 2 + 0.02, top + 0.34, span / 2 + mid + 0.2]
  tube(iron, curve([[W / 2 - 0.02, top + 0.2, span / 2 + mid], [W / 2 + 0.02, top + 0.4, span / 2 + mid + 0.08], lamp], 8), 0.007, [0.8, 0.7, 0.6], { sides: 6 })
  turned(iron, add(lamp, UP, -0.24), [[0.05, 0], [0.056, 0.012], [0.05, 0.02], [0, 0.02]], [0.9, 0.8, 0.7], { sides: 10 })
  turned(iron, add(lamp, UP, -0.09), [[0.058, 0], [0.05, 0.02], [0.02, 0.07], [0.008, 0.09], [0, 0.09]], [0.9, 0.8, 0.7], { sides: 10 })
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; tube(iron, [add(lamp, [Math.cos(a) * 0.046, -0.225, Math.sin(a) * 0.046]), add(lamp, [Math.cos(a) * 0.046, -0.085, Math.sin(a) * 0.046])], 0.004, [0.9, 0.8, 0.7], { sides: 5 }) }
  turned(y.of("roadHorn"), add(lamp, UP, -0.222), [[0.038, 0], [0.041, 0.07], [0.038, 0.135]], grey(1), { sides: 12 })
  y.pour()
})

// ── The shrine and its spring ────────────────────────────────────────────────
export const roadShrine = defineBuilder(z.object({ as: held, height: size(4).default(1.7) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand.fork("shrine")
  const y = new Yard({ ...ctx, rand: r })
  const s = y.of("roadStone")
  const F = p.height * 0.9 - 0.04
  const pale: P3 = [1.06, 1.02, 0.94]
  // Two worn steps, the lower broad enough to sit on, and a shaft of three stones with a rope moulding.
  rough(s, [0.05, -0.13, 0.26], [1.72, 0.27, 1.34], r, { turn: 0.05, square: 11, nu: 54, nv: 16, moss: 1, tone: mul(pale, 0.86) })
  rough(s, [0, 0.09, 0.02], [0.92, 0.21, 0.84], r, { turn: -0.03, square: 11, nu: 44, nv: 14, moss: 0.9, tone: mul(pale, 0.92) })
  let h = 0.28
  const shaft = F - 0.34
  for (const [k, w] of [[0.42, 0.44], [0.33, 0.4], [0.25, 0.37]]) { const tall = shaft * k; rough(s, [0, h, 0], [w, tall, w * 0.94], r, { turn: r(-0.03, 0.03), square: 12, nu: 40, nv: 18, moss: 0.55, tone: pale }); h += tall - 0.006 }
  tube(s, Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * TAU; const q = (Math.abs(Math.cos(a)) ** 6 + Math.abs(Math.sin(a)) ** 6) ** (-1 / 6) * 0.212; return [Math.cos(a) * q, h - 0.03, Math.sin(a) * q * 0.96] as P3 }), 0.026, (f) => mul(pale, 0.72 + 0.34 * Math.sin(f * 180)), { sides: 8, caps: false })
  rough(s, [0, F - 0.1, 0.02], [0.78, 0.12, 0.66], r, { square: 12, nu: 44, nv: 12, moss: 0.8, tone: pale })
  // The house: jambs, a round arch of cut stones, and the back wall the sun of Valkara is set in.
  const [W, D] = [0.64, 0.42]
  for (const x of [-1, 1]) for (const [a, b] of [[0, 0.17], [0.165, 0.16]]) rough(s, [x * (W / 2 - 0.065), F + a, -0.02], [0.135, b, D], r, { square: 12, nu: 26, nv: 10, moss: 0.4, tone: pale })
  const [arch, spring] = [0.19, F + 0.3]
  for (let i = 0; i < 7; i++) {
    const [a0, a1] = [(i / 7) * Math.PI, ((i + 1) / 7) * Math.PI]
    const tone = mul(pale, r(0.82, 1.06))
    const g = 0.012
    const at = (a: number, q: number, zed: number): P3 => [Math.cos(a) * q, spring + Math.sin(a) * q, zed]
    const [b0, b1, q0, q1, z0, z1] = [a0 + g, a1 - g, arch, arch + 0.115, -D / 2 - 0.02, D / 2 - 0.015 + r(-0.008, 0.008)]
    s.sheet(5, 4, (u, v) => { const e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2; return at(lerp(b1, b0, u), lerp(q0, q1, v), z1 - 0.014 * e ** 6 + (lumps(u * 3 + i, v * 3) - 0.5) * 0.01) }, (u, v) => [i * 0.3 + u * 0.14, v * 0.12], () => tone)
    s.sheet(4, 4, (u, v) => at(lerp(b0, b1, u), q0, lerp(z0, z1 - 0.006, v)), (u, v) => [i * 0.3 + u * 0.1, v * 0.4], (_, v) => mul(tone, lerp(0.4, 0.85, v)))
  }
  // The wall round the arch, up to the slope of the roof.
  const gable = (x: number) => F + 0.36 + (W / 2 + 0.02 - Math.abs(x)) * 0.98
  for (const zed of [D / 2 - 0.035]) s.sheet(28, 6, (u, v) => { const x = lerp(-W / 2, W / 2, u); const q = Math.abs(x) < arch + 0.1 ? spring + Math.sqrt(Math.max(0, (arch + 0.1) ** 2 - x * x)) : F + 0.3; return [x, lerp(Math.min(q, gable(x)), gable(x), v), zed + (lumps(x * 9, v * 4) - 0.5) * 0.02] }, (u, v) => [u * 0.6, v * 0.3], (u, v) => mul(pale, 0.7 + 0.4 * lumps(u * 7, v * 4)))
  s.sheet(16, 16, (u, v) => { const x = lerp(-W / 2 + 0.03, W / 2 - 0.03, u); return [x, lerp(F, gable(x), v), -D / 2 + 0.05 + (lumps(u * 6, v * 6) - 0.5) * 0.015] }, (u, v) => [u * 0.6, v * 0.7], (u, v) => mul(pale, (0.42 + 0.3 * lumps(u * 5, v * 6)) * lerp(0.7, 1, v)))
  s.sheet(10, 10, (u, v) => { const x = lerp(W / 2, -W / 2, u); return [x, lerp(F - 0.02, gable(x), v), -D / 2 - 0.03] }, (u, v) => [u * 0.6, v * 0.7], () => mul(pale, 0.8))
  const silver = y.of("roadSilver")
  const sun: P3 = [0, F + 0.29, -D / 2 + 0.066]
  turned(silver, sun, [[0.064, 0], [0.066, 0.008], [0.054, 0.013], [0.05, 0.01], [0.03, 0.019], [0, 0.022]], [0.95, 0.93, 0.88], { axis: [0, 0, 1], sides: 26 })
  for (let i = 0; i < 16; i++) {
    const [a, L] = [(i / 16) * TAU, i % 2 ? 0.045 : 0.08]
    const [d, e]: [P3, P3] = [[Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0]]
    const o = add(sun, d, 0.069)
    const [tip, up] = [add(o, d, L), add(add(o, d, L * 0.25), [0, 0, 1], 0.012)]
    silver.tri(add(o, e, 0.011), up, tip, [0, 0], [0.01, 0.01], [0, 0.05], [0.95, 0.93, 0.88])
    silver.tri(add(o, e, -0.011), tip, up, [0, 0], [0, 0.05], [0.01, 0.01], [0.7, 0.68, 0.64])
  }
  // A roof of two great slabs, sagging under their moss, and a ridge stone.
  const pitch = 0.78
  for (const side of [-1, 1]) {
    const run = 0.56
    const slab = (u: number, v: number, lift: number): P3 => {
      const [q, zed] = [u * run, lerp(-0.38, 0.4, v)]
      const edge = clamp(Math.min(u * run, (1 - u) * run, v * 0.78, (1 - v) * 0.78) / 0.03)
      const t = lift * (0.055 * edge ** 0.5 + (lumps(q * 7 + side, zed * 7) - 0.4) * 0.03)
      return [side * (Math.cos(pitch) * q + Math.sin(pitch) * t), F + 0.36 + W * 0.52 - Math.sin(pitch) * q + Math.cos(pitch) * t - 0.02 * Math.sin(v * Math.PI) * u, zed + (lumps(u * 4 + side * 3, v > 0.5 ? 9 : 2) - 0.5) * 0.03]
    }
    const lay = (name: string, lift: (u: number, v: number) => number, tone: (u: number, v: number) => P3) => y.of(name).sheet(26, 30, (a, b) => { const [u, v] = [side > 0 ? a : 1 - a, 1 - b]; return slab(u, v, lift(u, v)) }, (a, b) => [a * 0.5, b * 0.7], (a, b) => tone(side > 0 ? a : 1 - a, 1 - b))
    lay("roadStone", () => 1, (u, v) => mul([0.66, 0.68, 0.7], 0.7 + 0.5 * lumps(u * 6, v * 8, side)))
    const green = (u: number, v: number) => ss(0.4, 0.56, lumps(u * 3.4 + side * 7, v * 4) * 0.75 + 0.25 * lumps(u * 15, v * 17, side) + 0.12 * (1 - u))
    lay("roadMoss", (u, v) => 0.4 + 1.1 * green(u, v) * (0.8 + 0.5 * lumps(u * 18, v * 22)), (u, v) => { const g = 0.62 + 0.6 * lumps(u * 13, v * 15); return [g, g, g * 0.62] })
    y.of("roadStone").sheet(10, 10, (a, b) => slab(side > 0 ? 1 - a : a, 1 - b, -1.1), (a, b) => [a * 0.5, b * 0.7], () => [0.42, 0.42, 0.42])
    y.of("roadStone").sheet(24, 4, (a, b) => slab(side > 0 ? 1 : 1, side > 0 ? 1 - a : a, lerp(-1.1, 1, b)), (a, b) => [a * 0.7, b * 0.1], () => [0.5, 0.5, 0.5])
    y.of("roadStone").sheet(16, 4, (a, b) => slab(side > 0 ? a : 1 - a, 1, lerp(-1.1, 1, b)), (a, b) => [a * 0.5, b * 0.1], () => [0.56, 0.56, 0.56])
    for (let i = 0; i < 700; i++) { const [u, v] = [r(0.02, 0.98), r(0.02, 0.98)]; if (green(u, v) < 0.5) continue; blade(y.of("greenMoss"), slab(u, v, 1.35), r(0, TAU), r(0.012, 0.034), 0.0028, r(0.2, 0.9), r(0, 1), 1) }
  }
  rough(s, [0, F + 0.36 + W * 0.52 - 0.02, 0.01], [0.17, 0.11, 0.84], r, { square: 5, nu: 26, nv: 12, moss: 1, tone: mul(pale, 0.7) })
  // What people have left: candles, coins, a posy, and strips of cloth tied about the shaft.
  const pour = { ...ctx, rand: r }
  taper(y, pour, [-0.12, F + 0.02, 0.05], r, 0.13, 0.02)
  taper(y, pour, [0.13, F + 0.02, 0.0], r, 0.085, 0.022)
  taper(y, pour, [0.06, F + 0.02, 0.1], r, 0.04, 0.019, false)
  for (let i = 0; i < 9; i++) turned(silver, [r(-0.2, 0.2), F + 0.022 + (i % 3) * 0.003, r(0.1, 0.27)], [[0.011, 0], [0.011, 0.002], [0.009, 0.003], [0, 0.0025]], i % 3 ? [0.7, 0.5, 0.3] : [0.95, 0.93, 0.88], { sides: 10 })
  const posy = y.of("roadBits")
  for (let i = 0; i < 26; i++) {
    const o: P3 = [-0.17 + r(-0.02, 0.02), F + 0.035, 0.27]
    const d = unit([r(-0.5, 0.75), r(0.2, 0.75), r(-0.1, 0.7)])
    const tip = add(o, d, r(0.09, 0.17))
    tube(posy, [o, add(lerp3(o, tip, 0.5), UP, 0.006), tip], 0.0014, [0.24, 0.3, 0.1], { sides: 3, caps: false })
    if (i % 3 === 0) { leaf(posy, lerp3(o, tip, 0.5), unit(add(d, [r(-0.6, 0.6), 0.2, r(-0.6, 0.6)])), 0.05, 0.011, [0.26, 0.36, 0.12], r); continue }
    const tone: P3 = i % 3 === 1 ? [1.4, 1, 0.12] : [1.4, 1.34, 1.2]
    for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; const e = unit(cross(d, UP)); const f = cross(e, d); const q = (b: number, m: number) => add(add(tip, e, Math.cos(b) * m), f, Math.sin(b) * m); posy.tri(q(a, 0.002), q(a - 0.35, 0.015), q(a + 0.35, 0.015), [0, 0], [0.01, 0], [0, 0.01], tone) }
  }
  for (const [k, tone, a0] of [[0.52, [0.5, 0.12, 0.09], 0.4], [0.6, [0.16, 0.24, 0.38], 1.2], [0.56, [0.74, 0.66, 0.5], 2.1]] as [number, P3, number][]) {
    const hh = 0.28 + shaft * k
    const loop = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * TAU; const q = (Math.abs(Math.cos(a)) ** 7 + Math.abs(Math.sin(a)) ** 7) ** (-1 / 7) * 0.208; return [Math.cos(a) * q, hh + 0.012 * Math.sin(a * 2 + k * 9), Math.sin(a) * q * 0.96] as P3 })
    tube(goodsOf(y), loop, [0.004, 0.016], (f) => mul(dyed(tone), 0.8 + 0.3 * Math.sin(f * 50)), { sides: 6, across: [1, 0, 0], caps: false })
    for (const e of [-1, 1]) { const o: P3 = [Math.cos(a0) * 0.22, hh, Math.sin(a0) * 0.215]; const L = r(0.2, 0.32); goodsOf(y).sheet(3, 9, (u, v) => [o[0] + e * 0.03 * v + (u - 0.5) * 0.034 + 0.02 * Math.sin(v * 5 + e), o[1] - L * v, o[2] + 0.012 + 0.03 * Math.sin(v * 3 + e)], (u, v) => [u * 0.03, v * L], (_, v) => mul(dyed(tone), lerp(1, 0.75, v))) }
  }
  // The spring: a boulder at its side with a lip of stone, a hollowed basin under it, and the wet running off.
  const wet: P3 = [0.6, 0.62, 0.6]
  rough(s, [-1.02, -0.18, -0.5], [0.72, 0.98, 0.56], r, { turn: 0.4, square: 4, nu: 46, nv: 28, chip: 2.4, moss: 1.3, tone: mul(pale, 0.86) })
  rough(s, [-0.5, -0.1, -0.52], [0.5, 0.42, 0.42], r, { turn: -0.5, square: 4, nu: 32, nv: 18, chip: 2, moss: 1.2, tone: mul(pale, 0.8) })
  rough(s, [-1.0, 0.45, -0.2], [0.17, 0.075, 0.26], r, { square: 6, pitch: 0.16, nu: 24, nv: 10, moss: 0.4, tone: wet })
  const pool = (q: P3) => { const d = Math.hypot(q[0] / 0.27, q[2] / 0.19); return q[1] > 0.2 ? 0.17 * (1 - ss(0.78, 0.96, d)) : 0 }
  rough(s, [-1.0, -0.05, 0.12], [0.76, 0.35, 0.58], r, { turn: 0.06, square: 7, nu: 72, nv: 56, moss: 0.8, tone: mul(pale, 0.78), dent: pool })
  const water = y.of("roadSpring")
  turned(water, [-1.0, 0.245, 0.12], [[0.25, 0], [0.17, 0.0015], [0.08, 0.001], [0, 0]], grey(1), { sides: 22, squash: 0.72 })
  tube(water, curve([[-1.0, 0.498, -0.1], [-1.0, 0.492, -0.04], [-1.0, 0.42, 0.01], [-1.0, 0.245, 0.035]], 10), (f) => [0.02 - 0.008 * f, 0.007], grey(1.15), { sides: 8, caps: false })
  for (let i = 0; i < 3; i++) turned(water, [-1.0, 0.2475, 0.045], [[0.03 + i * 0.034, 0], [0.034 + i * 0.034, 0.003], [0.038 + i * 0.034, 0]], grey(1.2), { sides: 18 })
  y.pour()
})
const goodsOf = (y: Yard) => y.of("roadCloth")

// A loose flag with coins left on it.
export const roadOffering = defineBuilder(z.object({ as: held, size: z.tuple([num(0.1, 3), num(0.02, 1), num(0.1, 3)]) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand.fork("offering")
  const y = new Yard({ ...ctx, rand: r })
  rough(y.of("roadStone"), [0, -0.05, 0], [p.size[0] * 1.1, p.size[1] + 0.06, p.size[2] * 1.1], r, { square: 9, nu: 40, nv: 12, moss: 1.1, tone: [0.94, 0.92, 0.86] })
  for (let i = 0; i < 5; i++) turned(y.of("roadSilver"), [r(-0.16, 0.16), p.size[1] + 0.012, r(-0.1, 0.1)], [[0.012, 0], [0.012, 0.002], [0, 0.003]], i % 2 ? [0.75, 0.52, 0.3] : [0.95, 0.93, 0.88], { sides: 10 })
  y.pour()
})

// ── The milestone ────────────────────────────────────────────────────────────
// Asterian work: a round-headed slab with a tower and III cut in its face, for three miles to Kordavos. `face` is the way
// it looks, in degrees.
const CUT: [P2, P2][] = [
  [[-0.1, 0.36], [-0.1, 0.56]], [[0, 0.36], [0, 0.56]], [[0.1, 0.36], [0.1, 0.56]], [[-0.15, 0.36], [0.15, 0.36]], [[-0.15, 0.56], [0.15, 0.56]],
  [[-0.05, 0.64], [-0.05, 0.78]], [[0.05, 0.64], [0.05, 0.78]], [[-0.08, 0.64], [0.08, 0.64]], [[-0.075, 0.78], [0.075, 0.78]], [[-0.075, 0.78], [0, 0.88]], [[0.075, 0.78], [0, 0.88]],
]
export const roadMilestone = defineBuilder(z.object({ as: held, height: size(3).default(1), width: size(2).default(0.5), depth: size(1).default(0.3), face: num(-360, 360).default(0) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand.fork("mile")
  inFrame({ ...ctx, rand: r }, frame(0, 0, 0, (p.face * Math.PI) / 180, -0.04, 0.035), (y) => {
    const s = y.of("roadStone")
    const [W, H, D] = [p.width / 2, p.height * 1.04, p.depth / 2]
    const cut = (x: number, h: number) => Math.max(...CUT.map(([a, b]) => { const [ux, uy] = [b[0] - a[0], b[1] - a[1]]; const t = clamp(((x - a[0]) * ux + (h - a[1]) * uy) / (ux * ux + uy * uy)); return 1 - ss(0.007, 0.017, Math.hypot(x - a[0] - ux * t, h - a[1] - uy * t)) }))
    const half = (h: number) => { const k = (h - (H - W)) / W; return W * (k > 0 ? Math.sqrt(Math.max(0, 1 - k * k)) : 1) * (1 + 0.04 * Math.sin(h * 5)) }
    const rag = (a: number, b: number, k: number) => (lumps(a * 6 + k, b * 6) - 0.5) * 0.03 + (lumps(a * 22 + k, b * 22) - 0.5) * 0.009
    const tone = (x: number, h: number, k: number): P3 => {
      const g = 0.72 + 0.5 * lumps(x * 6 + k, h * 6)
      const m = clamp(ss(0.46, 0.66, lumps(x * 4 + 9, h * 4 + k)) * (0.35 + 0.8 * (1 - ss(0, 0.45, h))) + 0.7 * ss(H - 0.16, H, h))
      const pale = ss(0.62, 0.74, lumps(x * 9 + 30, h * 9 + k)) * 0.4 * (1 - m)
      return [lerp(1.02 * g + pale, 0.5 * g, m), lerp(0.97 * g + pale, 0.62 * g, m), lerp(0.88 * g + pale * 0.7, 0.22 * g, m)]
    }
    for (const side of [1, -1]) s.sheet(side > 0 ? 58 : 16, side > 0 ? 86 : 22, (u, v) => {
      const h = lerp(-0.15, H * 0.999, v)
      const x = side * lerp(-1, 1, u) * half(h)
      const e = clamp((half(h) - Math.abs(x)) / 0.035, 0, 1)
      return [x, h, side * (D + rag(x, h, side) - 0.03 * (1 - e) ** 2 - (side > 0 ? 0.016 * cut(x, h) : 0))]
    }, (u, v) => [u * W * 1.8, v * H * 0.9], (u, v) => { const h = lerp(-0.15, H, v); const x = side * lerp(-1, 1, u) * half(h); return mul(tone(x, h, side * 3), side > 0 ? 1 - 0.55 * cut(x, h) : 1) })
    const rim = (t: number): P2 => { const n = H - W; const total = n * 2 + 0.3 + Math.PI * W; let d = t * total; if (d < n + 0.15) return [W * (1 + 0.04 * Math.sin((d - 0.15) * 5)), d - 0.15]; d -= n + 0.15; if (d < Math.PI * W) { const a = d / W; return [Math.cos(a) * W, n + Math.sin(a) * W] } d -= Math.PI * W; return [-W * (1 + 0.04 * Math.sin((n - d) * 5)), n - d] }
    s.sheet(90, 8, (u, v) => { const [x, h] = rim(u); const zed = lerp(D, -D, v); return [x + rag(zed, h, 5) * Math.sign(x || 1), h + (h > H - W ? rag(zed, x, 7) : 0), zed * (1 - 0.0 * v)] }, (u, v) => [u * 2.2, v * D * 2], (u, v) => { const [x, h] = rim(u); return tone(x + v, h, 11) })
    y.pour()
  })
})

// ── The fortune teller's table ───────────────────────────────────────────────
// Its front toward +z. A low table under a carpet, the crystal on its turned stand, her cup, and the cards laid out.
export const roadTable = defineBuilder(z.object({ as: held, width: size(2).default(0.95), depth: size(2).default(0.65), height: size(1.2).default(0.72), mat: vec2.default([1.9, 1.3]) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand.fork("fortune")
  const y = new Yard({ ...ctx, rand: r })
  const beam = y.of("wyrmHewn")
  const [w, d, top] = [p.width, p.depth, p.height]
  for (const a of [-1, 1]) for (const b of [-1, 1]) turned(beam, [a * (w / 2 - 0.08), 0, b * (d / 2 - 0.08)], [[0.05, 0], [0.056, 0.03], [0.034, 0.06], [0.046, 0.12], [0.03, 0.2], [0.05, 0.3], [0.034, 0.36], [0.05, top - 0.12], [0.05, top - 0.02]], [0.5, 0.34, 0.24], { sides: 14 })
  // The carpet over it: flat on top, breaking over the edge in folds that open toward the hem.
  const drop = Math.min(top * 0.66, 0.42)
  const [S, T] = [w + 2 * drop, d + 2 * drop]
  const k0 = r(0, 9)
  const cloth = y.of("roadCarpet")
  const drape = (s: number, t: number): P3 => {
    const [cx, cz] = [clamp(s, -w / 2, w / 2), clamp(t, -d / 2, d / 2)]
    const [ex, ez] = [Math.abs(s) - Math.abs(cx), Math.abs(t) - Math.abs(cz)]
    const e = Math.hypot(ex, ez)
    if (e < 1e-6) return [s, top + 0.009 + (lumps(s * 7 + k0, t * 7) - 0.5) * 0.005 + 0.014 * ss(0.95, 1.25, Math.hypot(s / 0.38, (t - 0.06) / 0.24)) * (1 - Math.abs(lumps(s * 2.3 + k0, t * 3.1 + 4) * 2 - 1)) ** 7, t]
    const k = e / drop
    const along = ex > ez ? t : s
    const fold = Math.sin(along * 19 + k0) * 0.6 + Math.sin(along * 33 + k0 * 2) * 0.4
    const out = 0.014 + Math.min(k, 1.3) * (0.034 + 0.03 * fold)
    const turn = Math.min(1, e / 0.035)
    return [cx + (Math.sign(s) * ex * out) / e, top + 0.008 - (e - 0.012 * turn) * turn - 0.016 * Math.sin(along * 9 + 2) * k, cz + (Math.sign(t) * ez * out) / e]
  }
  const weave = (u: number, v: number) => grey(0.86 + 0.24 * lumps(u * 11 + k0, v * 9))
  cloth.sheet(96, 80, (u, v) => drape((u - 0.5) * S, (0.5 - v) * T), (u, v) => [u, v], (u, v) => weave(u, v))
  const thread = y.of("roadFringe")
  const tassels = (at: (f: number) => P3, n: number, down: P3) => { for (let i = 0; i < n; i++) { const o = at((i + 0.5) / n); const c: P3 = i % 7 === 3 ? [0.62, 0.2, 0.14] : [0.92, 0.82, 0.62]; const tone = mul(c, r(0.7, 1.1)); const knot = add(o, down, 0.012); tube(thread, [o, knot], 0.0032, tone, { sides: 5, caps: false }); turned(thread, add(knot, UP, -0.004), ball(0.0052, 0.0052, 4), mul(tone, 0.8), { sides: 6 }); for (let j = 0; j < 4; j++) { const q = add(add(knot, down, r(0.028, 0.046)), [r(-0.008, 0.008), 0, r(-0.008, 0.008)]); tube(thread, [knot, add(lerp3(knot, q, 0.5), [r(-0.003, 0.003), 0, r(-0.003, 0.003)]), q], 0.0013, mul(tone, r(0.75, 1.1)), { sides: 3, caps: false }) } } }
  for (const s of [-1, 1]) { tassels((f) => drape((f - 0.5) * S, (s * T) / 2), Math.round(S / 0.021), [0, -1, 0]); tassels((f) => drape((s * S) / 2, (f - 0.5) * T), Math.round(T / 0.021), [0, -1, 0]) }
  // The mat she sits on.
  const [mw, md] = p.mat
  cloth.sheet(50, 36, (u, v) => { const [x, zed] = [(u - 0.5) * md, (0.5 - v) * mw - 0.25]; const e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2; return [x, 0.022 + 0.012 * (lumps(x * 4 + 3, zed * 4) - 0.3) - 0.014 * e ** 8 + 0.012 * Math.max(0, Math.sin(zed * 9 + x * 3)) * ss(0.7, 1, e), zed] }, (u, v) => [v, u], (u, v) => mul(weave(u, v), 0.8))
  for (const s of [-1, 1]) tassels((f) => [(f - 0.5) * md, 0.016, s * (mw / 2) - 0.25], Math.round(md / 0.03), [0, -0.05, s])
  // The crystal: a clear ball with weather in it, on a stand of ringed walnut.
  const q: P3 = [0, top + 0.012, 0.03]
  const bead = (from: number, to: number, out: number, belly: number, n = 9): P2[] => Array.from({ length: n + 1 }, (_, i): P2 => { const a = (i / n) * Math.PI; return [out + belly * Math.sin(a) ** 0.8, lerp(from, to, 0.5 - 0.5 * Math.cos(a))] })
  const rings: P2[] = [[0, 0], [0.092, 0], ...bead(0.001, 0.017, 0.094, 0.013), ...bead(0.0185, 0.03, 0.087, 0.01), ...bead(0.0315, 0.041, 0.079, 0.008), ...bead(0.0425, 0.055, 0.074, 0.011), [0.07, 0.057], [0.06, 0.054], [0.03, 0.046], [0, 0.044]]
  turned(y.of("roadWalnut"), q, rings, (f, a) => { const [, h] = rings[Math.round(f * (rings.length - 1))]; const groove = Math.min(1, Math.min(...[0.0177, 0.0308, 0.0418].map((g) => Math.abs(h - g))) / 0.0032); return mul([0.8, 0.54, 0.34], lerp(0.22, 1, groove) * (0.84 + 0.22 * lumps(a * 1.4 + 3, h * 260) + 0.1 * Math.sin(a * 2 + h * 500))) }, { sides: 72 })
  y.of("roadOrb").sheet(64, 40, (u, v) => { const [a, f] = [-u * TAU, (v - 0.5) * Math.PI]; return add(add(q, UP, 0.152), [Math.cos(a) * Math.cos(f), Math.sin(f), Math.sin(a) * Math.cos(f)], 0.112) }, (u, v) => [u, v], () => UP)
  // A beaten cup, its sides chased with leaves between beaded bands.
  const mug: P3 = [-0.33, top + 0.012, 0.11]
  const metal = y.of("roadPewter")
  const chase = (a: number, v: number) => {
    if (v < 0.2 || v > 0.78) return 0
    const t = (v - 0.2) / 0.58
    const cell = (a / TAU) * 6 + (t > 0.5 ? 0.5 : 0)
    const [x, h] = [(cell - Math.floor(cell) - 0.5) * 2, (t > 0.5 ? t - 0.5 : t) * 2]
    // A leaf in each cell, with its rib and the stem that runs on to the next.
    const edge = 0.78 * Math.sin(Math.PI * h) ** 0.8
    const blade = ss(0, 0.16, edge - Math.abs(x)) * (0.84 + 0.16 * Math.cos((Math.abs(x) * 0.8 - h) * 15))
    return Math.max(blade * (1 - 0.7 * Math.exp(-((x / 0.07) ** 2))), 0.6 * Math.exp(-(((Math.abs(x) - 0.92 + 0.2 * Math.sin(h * 9)) / 0.09) ** 2)))
  }
  const beads = (a: number, v: number, at: number) => Math.max(0, 1 - ((v - at) / 0.03) ** 2 - (Math.sin(a * 21) * 0.9) ** 2)
  metal.sheet(190, 78, (u, v) => {
    const a = -u * TAU
    const g = 0.041 + 0.006 * (v - 0.5) ** 2 * 4 + 0.0042 * chase(a, v) + 0.0032 * (beads(a, v, 0.15) + beads(a, v, 0.83)) + 0.003 * (Math.exp(-(((v - 0.96) / 0.03) ** 2)) + 1.5 * Math.exp(-((v / 0.05) ** 2)))
    return [mug[0] + Math.cos(a) * g, mug[1] + v * 0.108, mug[2] + Math.sin(a) * g]
  }, (u, v) => [u * 0.3, v * 0.11], (u, v) => {
    const a = -u * TAU
    const up = Math.max(chase(a, v), beads(a, v, 0.15), beads(a, v, 0.83), v > 0.92 ? 0.9 : 0)
    // Rubbed bright where hands reach, green in the hollows.
    return mul(lerp3([0.09, 0.092, 0.07], [0.62, 0.5, 0.33], up ** 1.6), 0.6 + 0.7 * lumps(a * 3, v * 6))
  })
  turned(metal, mug, [[0.047, 0.107], [0.045, 0.1105], [0.0415, 0.109], [0.04, 0.09], [0.04, 0.075], [0, 0.075]], (f) => (f < 0.35 ? [0.46, 0.38, 0.26] : [0.06, 0.05, 0.04]), { sides: 48 })
  tube(metal, curve([add(mug, [-0.044, 0.092, 0]), add(mug, [-0.07, 0.096, 0]), add(mug, [-0.084, 0.072, 0]), add(mug, [-0.078, 0.04, 0]), add(mug, [-0.058, 0.026, 0]), add(mug, [-0.044, 0.032, 0])], 26), (f) => [0.0045, 0.0085 - 0.003 * Math.sin(f * Math.PI)], (f) => mul([0.26, 0.215, 0.145], 0.7 + 0.5 * Math.sin(f * Math.PI)), { sides: 12 })
  // A green stone in a collar, toward whoever sits across from her.
  const gem: P3 = [0.32, 0, 0.947]
  const set = add(add(mug, UP, 0.052), gem, 0.0445)
  turned(metal, set, [[0.0135, -0.002], [0.0135, 0.003], [0.011, 0.0045], [0.0095, 0.003]], [0.5, 0.41, 0.28], { axis: gem, sides: 22 })
  turned(y.of("roadGem"), set, [[0.0098, 0.002], [0.0085, 0.005], [0.005, 0.0075], [0, 0.0083]], grey(1), { axis: gem, sides: 16 })
  // Cards, painted by hand: a cross of five face up, the deck, and one she has turned.
  const card = (x: number, zed: number, turn: number, face: number, h = 0, tip = 0) => {
    const [c, e] = [Math.cos(turn), Math.sin(turn)]
    const at = (u: number, v: number): P3 => { const [a, b] = [(u - 0.5) * 0.068, (0.5 - v) * 0.118]; return [x + a * c + b * e, top + 0.0155 + h + 0.004 * (Math.abs(v - 0.5) * 2) ** 2 + tip * (v - 0.5), zed - a * e + b * c] }
    const [cu, cv] = [(face % 4) * 0.25, face < 4 ? 0.5 : 0]
    y.of("roadCards").sheet(2, 4, at, (u, v) => [cu + 0.004 + u * 0.242, cv + 0.004 + v * 0.492], () => grey(1))
  }
  for (const [x, zed, turn, face] of [[-0.2, 0.2, 0.12, 0], [-0.12, 0.215, 0.03, 1], [-0.04, 0.22, -0.04, 2], [0.05, 0.215, -0.1, 3], [0.13, 0.2, -0.16, 4], [0.24, 0.02, 0.5, 5]] as [number, number, number, number][]) card(x, zed, turn, face)
  for (let i = 0; i < 16; i++) card(0.33 + r(-0.002, 0.002), -0.1 + r(-0.002, 0.002), 0.3 + r(-0.03, 0.03), 7, i * 0.0018)
  // A raven's feather, a few coins and a stub of candle.
  const quill = curve([[-0.35, top + 0.018, 0.235], [-0.29, top + 0.027, 0.272], [-0.2, top + 0.034, 0.292], [-0.105, top + 0.024, 0.27]], 14)
  tube(y.of("roadBits"), quill, (f) => 0.0017 * (1.15 - f), [0.95, 0.86, 0.68], { sides: 5 })
  // Its vane, barred and split where it has been handled, the broad side turned up to the light.
  for (const e of [-1, 1]) y.of("roadBits").sheet(120, 6, (u, v) => {
    const f = 0.24 + 0.76 * u
    const [i, k] = [Math.min(13, Math.floor(f * 14)), f * 14 - Math.min(13, Math.floor(f * 14))]
    const c = lerp3(quill[i], quill[i + 1], k)
    const wide = 0.026 * Math.min(1, ss(-0.04, 0.3, u)) * (1 - u ** 3.2) ** 0.6 * (e > 0 ? 0.52 : 1) * (1 - 0.5 * ss(0.8, 0.84, lumps(u * 17 + e * 3, 3)) * v ** 2 - 0.12 * lumps(u * 90, e))
    return [c[0] + 0.85 * wide * v, c[1] + 0.001 - e * 0.62 * wide * v + 0.004 * Math.sin(v * 3), c[2] + e * 0.78 * wide * v]
  }, (u, v) => [u * 0.2, v * 0.02], (u, v) => mul(lerp3([0.12, 0.08, 0.055], [0.62, 0.49, 0.34], Math.max(ss(0.35, 0.75, Math.sin(u * 30 - v * 2.4 + 1.5 * lumps(u * 7, e))), ss(0.1, 0.0, u))), 0.65 + 0.7 * lumps(u * 90 - v * 9, v * 1.2)))
  for (let i = 0; i < 7; i++) turned(y.of("roadSilver"), [0.36 + r(-0.04, 0.04), top + 0.013 + (i % 3) * 0.0025, 0.17 + r(-0.04, 0.04)], [[0.012, 0], [0.012, 0.0022], [0, 0.0026]], i % 3 ? [0.95, 0.93, 0.88] : [0.8, 0.56, 0.32], { sides: 12 })
  taper(y, { ...ctx, rand: r }, [0.4, top + 0.012, -0.2], r, 0.075, 0.019)
  y.pour()
})

// ── The lantern on its pole ──────────────────────────────────────────────────
// Hung on an iron crook: a tray, six ribs, panes of scraped horn smoked by the candle, and a pierced hood with a ring.
export const roadLantern = defineBuilder(z.object({ as: held, height: size(6).default(2.35), reach: num(0.15, 1).default(0.3) }).strict(), (ctx, p) => {
  hold(ctx, p.as)
  const r = ctx.rand.fork("lantern")
  const y = new Yard({ ...ctx, rand: r })
  const [iron, H, z0] = [y.of("wyrmIron"), p.height, p.reach]
  const rust = (k: number): P3 => mul([1.15, 0.92, 0.74], k)
  pole(y.of("wyrmHewn"), [0, 0, 0], [0.01, H, 0], 0.036, 0.027, OAK, r, { sides: 10, crook: 0.006 })
  for (const h of [0.03, H * 0.42, H - 0.3]) band(iron, [0, h, 0], 0.036, 0.034, UP, rust(1), 12)
  turned(iron, [0.01, H - 0.01, 0], [[0.034, 0], [0.036, 0.02], [0.02, 0.04], [0.024, 0.055], [0.012, 0.075], [0, 0.08]], rust(1), { sides: 12 })
  const arm = H - 0.12
  tube(iron, curve([[0, arm, 0], [0, arm + 0.02, z0 * 0.5], [0, arm - 0.004, z0], [0, arm - 0.03, z0 + 0.03], [0, arm - 0.03, z0 + 0.008]], 22), [0.007, 0.01], rust(1), { sides: 8 })
  tube(iron, curve([[0, arm - 0.26, 0.03], [0, arm - 0.18, z0 * 0.24], [0, arm - 0.06, z0 * 0.4], [0, arm - 0.02, z0 * 0.72]], 16), 0.0065, rust(0.9), { sides: 7 })
  const top = arm - 0.075
  for (let i = 0; i < 2; i++) tube(iron, Array.from({ length: 15 }, (_, k): P3 => { const a = (k / 14) * TAU; return i ? [Math.cos(a) * 0.014, top + 0.03 + Math.sin(a) * 0.016, z0] : [0, top + 0.006 + Math.sin(a) * 0.016, z0 + Math.cos(a) * 0.014] }), 0.0034, rust(1), { sides: 6, caps: false })
  const o: P3 = [0, 0, z0]
  const at = (h: number) => add(o, UP, h)
  // The hood: a smoke cap, a pierced throat and a fluted eave.
  turned(iron, at(top - 0.018), [[0, 0.012], [0.016, 0.01], [0.03, 0], [0.026, -0.008], [0.026, -0.034], [0.036, -0.038]].map(([a, b]): P2 => [a, b]).reverse(), rust(1), { sides: 18 })
  iron.sheet(48, 10, (u, v) => { const [a, t] = [-u * TAU, 1 - v]; const g = lerp(0.034, 0.132, t ** 1.35) * (1 + 0.03 * Math.cos(a * 6) * t); return [Math.cos(a) * g, top - 0.056 - 0.078 * t ** 0.8, z0 + Math.sin(a) * g] }, (u, v) => [u, v], (u, v) => mul(rust(1), 0.7 + 0.5 * lumps(u * 9, v * 4)))
  iron.sheet(48, 3, (u, v) => { const a = -u * TAU; const g = lerp(0.098, 0.132, v) * (1 + 0.03 * Math.cos(a * 6)); return [Math.cos(a) * g, top - 0.137 + 0.002 * v, z0 + Math.sin(a) * g] }, (u, v) => [u, v], () => rust(0.5))
  const [cage, tall] = [top - 0.137, 0.23]
  const foot = cage - tall
  const six = (i: number, g: number, h: number): P3 => { const a = (i / 6) * TAU; return [Math.sin(a) * g, h, z0 + Math.cos(a) * g] }
  for (let i = 0; i < 6; i++) {
    const [a, b] = [six(i, 0.094, foot), six(i, 0.094, cage)]
    tube(iron, [a, b], [0.0065, 0.0065], rust(r(0.8, 1.1)), { sides: 6 })
    for (const h of [foot + 0.006, foot + tall * 0.62, cage - 0.008]) tube(iron, [six(i, 0.094, h), six(i + 1, 0.094, h)], h > foot + 0.05 && h < cage - 0.05 ? 0.0036 : 0.0062, rust(0.95), { sides: 6, caps: false })
    y.of("roadPane").quad(six(i, 0.088, foot), six(i + 1, 0.088, foot), six(i + 1, 0.088, cage), six(i, 0.088, cage), [i * 0.5, 0], [i * 0.5 + 0.5, 0], [i * 0.5 + 0.5, 1], [i * 0.5, 1], [0.06, 0.04, 0.02])
    // A drop of iron under each corner.
    turned(iron, six(i, 0.098, foot - 0.03), [[0, 0], [0.007, 0.006], [0.0085, 0.014], [0.005, 0.022], [0.006, 0.032]], rust(1), { sides: 8 })
  }
  // Its tray, turned with rings, and the drip that hangs from the middle.
  turned(iron, at(foot - 0.068), [[0, 0], [0.007, 0.003], [0.01, 0.012], [0.006, 0.02], [0.012, 0.026], [0.03, 0.03], [0.05, 0.036], [0.054, 0.042], [0.076, 0.046], [0.098, 0.054], [0.108, 0.058], [0.108, 0.07], [0.098, 0.074]], (f, a) => mul(rust(1), 0.7 + 0.5 * lumps(Math.cos(a) * 4, f * 8, Math.sin(a) * 4)), { sides: 24 })
  y.pour()
})

export const ROADSIDE = { roadLantern, roadWagon, roadShrine, roadOffering, roadMilestone, roadTable }
