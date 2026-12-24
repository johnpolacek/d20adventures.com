import * as THREE from "three"
import { z } from "zod"
import type { Rand } from "../kit/rng"
import { add, lerp, lerp3, mul, type P2, type P3, unit, UP } from "./fair"
import { bracken, shelf } from "./greenwood"
import { type Land, land, lie, middle } from "./highroad"
import { defineBuilder, num, size, vec2 } from "./types"
import { held, hold, offTrail, seen, skin, through } from "./wild"
import { noise3 } from "./wilds"
import { cross, lump, type Soup, step as ss, Yard } from "./wyrmhall-kit"

// The oldest wood in the Valkarr, as Opus 5.6 grows it: squat oaks with burled trunks that swell where they part, limbs that
// turn back on themselves, and great mossed roots that arch out of the trunk and run over the ground and across the path.
// A tree stands in for one of the set's (`as`), which keeps its own footprint. Dressed by
// asset-library/alternatives/elder-path.ts. Textures: scripts/stage-textures-road.mjs.

const TAU = Math.PI * 2
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ring = z.tuple([num(-300, 300), num(-300, 300), num(0, 120)])
const within = (rings: number[][], x: number, zed: number, more = 0) => rings.some(([a, b, q]) => Math.hypot(x - a, zed - b) < q + more)
const LEAF: P2[] = [[0, 0.5], [0.5, 0.5], [0, 0], [0.5, 0]]

// ── The ground ───────────────────────────────────────────────────────────────
// The old trail lies a little sunk, and the moss heaps up from it to the feet of the trees. `knolls` are those heaps
// [x, z, r, h]. Where someone stands (`still`) it is level.
const earth = z.object({ land, knolls: z.array(z.tuple([num(-300, 300), num(-300, 300), num(0.2, 20), num(0, 3)])).max(60).default([]), still: z.array(ring).max(20).default([]) }).strict()
type Earth = z.output<typeof earth>
// How far off the trail, measured across it and smoothed, so the ground has no crease on the inside of a bend.
const aside = (road: P2[]) => (x: number, zed: number) => Math.abs(x - (middle(road, zed - 2.4) + middle(road, zed - 1.2) + middle(road, zed) + middle(road, zed + 1.2) + middle(road, zed + 2.4)) / 5)
const heap = (e: Earth) => {
  const lay = lie(e.land as Land)
  const off = aside(e.land.road as P2[])
  return (x: number, zed: number) => {
    const d = off(x, zed)
    let calm = 1
    for (const [a, b, q] of e.still) calm = Math.min(calm, ss(q * 0.8, q + 0.7, Math.hypot(x - a, zed - b)))
    if (!calm) return lay(x, zed)
    let k = 0
    for (const [a, b, q, h] of e.knolls) { const t = ((x - a) ** 2 + (zed - b) ** 2) / (q * q); if (t < 4) k = Math.max(k, h * Math.exp(-t * 1.6)) }
    const rough = (lump(x * 0.8 + 40, zed * 0.8) - 0.5) * 0.22 + (lump(x * 2.3, zed * 2.3 + 17) - 0.5) * 0.24 + (lump(x * 5.3 + 7, zed * 5.3) - 0.5) * 0.11
    return lay(x, zed) + calm * (0.13 * ss(0.6, 2.8, d) + k * ss(0.5, 2, d) + rough * lerp(0.3, 1, ss(0.4, 1.6, d)) - 0.07 * (1 - ss(0.2, 1, d)))
  }
}
// How far the moss stands over the ground it grows on.
const MOSS = 0.045
// A tuft on a strip of four, rooted at `o` and pointing along `d`.
function tuft(s: Soup, r: Rand, o: P3, d: P3, n: P3, L: number, wide: number, tone: P3) {
  const e = unit(add(cross(d, n), [r(-1, 1), r(-0.4, 0.4), r(-1, 1)], 0.3))
  const k = Math.floor(r(0, 3.99)) * 0.25
  const [u0, u1] = r() < 0.5 ? [k + 0.004, k + 0.246] : [k + 0.246, k + 0.004]
  const q: [P3, P2][] = [[add(o, e, -wide / 2), [u0, 0.02]], [add(o, e, wide / 2), [u1, 0.02]], [add(add(o, e, wide / 2), d, L), [u1, 0.98]], [add(add(o, e, -wide / 2), d, L), [u0, 0.98]]]
  for (const i of [0, 1, 2, 0, 2, 3]) s.vertex(q[i][0], n, q[i][1], tone)
}

// Takes a tuft and draws nothing, for the ones that are gone but whose rolls every later limb still counts on.
const NOWHERE = { vertex() {} } as unknown as Soup

// A line that wanders as it grows: it holds a turn for a while and then takes another. `rise` pulls it up, or down.
function wander(r: Rand, o: P3, d0: P3, L: number, curl: number, rise: number, parts = 7): P3[] {
  const out: P3[] = [o]
  let d = unit(d0)
  let twist: P3 = unit([r(-1, 1), r(-0.6, 0.6), r(-1, 1)])
  for (let i = 0; i < parts; i++) {
    if (r() < 0.42) twist = unit([r(-1, 1), r(-0.6, 0.6), r(-1, 1)])
    d = unit(add(add(d, twist, curl * r(0.6, 1.3)), UP, rise))
    out.push(add(out[i], d, L / parts))
  }
  return out
}

export const elderTree = defineBuilder(
  z.object({
    as: held,
    height: size(40).default(22), girth: size(3).optional(), detail: num(-1, 3).optional(), most: num(0, 3).default(3), eyes: z.array(vec2).max(12).default([]),
    // One of the giants by the path, or one of the many behind them, slimmer and with less root.
    grand: z.boolean().default(true), stout: num(0.3, 4).default(1),
    // How far up it parts, 0 to 1, how much leaf it carries, and how far its roots run.
    fork: num(0.1, 0.8).optional(), leafy: num(0, 4).default(1), tufts: num(0, 3).default(1),
    // How light its wood is, under 1 for one that stands dark against the mist.
    tone: num(0.1, 3).default(1), reach: num(0, 3).default(1),
    // The trail, where roots lie low enough to step over, and rings where someone stands, kept clear of them.
    ground: earth.optional(), path: z.array(vec2).max(32).default([]), still: z.array(ring).max(20).default([]),
    // Rings [x, z, r] no leaf hangs under `clear` metres in.
    open: z.array(ring).max(60).default([]), clear: num(1, 20).default(4),
    // How far the mist lets any of the eyes see. A tree past it blocks what it did and is not drawn.
    sight: num(10, 400).default(400),
    // The way to the sun, and where it has to land [x, y, z, r]: leaf along those rays is drawn but throws no shadow.
    sun: z.tuple([num(-1, 1), num(-1, 1), num(-1, 1)]).optional(), pools: z.array(z.tuple([num(-60, 60), num(-2, 20), num(-90, 60), num(0, 12)])).max(16).default([]),
  }).strict(),
  (ctx, p) => {
    hold(ctx, p.as)
    const r = ctx.rand.fork("elder")
    const n3 = noise3(r.fork("n"))
    const here = new THREE.Vector3().setFromMatrixPosition(ctx.frame)
    const away = p.eyes.length ? Math.min(...p.eyes.map(([x, zed]) => Math.hypot(x - here.x, zed - here.z))) : 12
    if (away > p.sight) return
    const level = Math.round(p.detail ?? (away < 8 ? Math.min(3, p.most) : away < 19 ? Math.min(2, p.most) : away < (p.most < 2 ? 24 : 34) ? 1 : away < 62 ? 0 : -1))
    const fine = Math.max(0, level)
    const y = new Yard({ ...ctx, rand: r })
    const soft = new Yard({ ...seen(ctx), rand: r })
    const H = p.height
    const R = (p.girth ?? 1) * p.stout * (p.grand ? r(0.68, 0.8) : r(0.42, 0.6))
    const part = H * (p.fork ?? (p.grand ? r(0.19, 0.26) : r(0.24, 0.4)))
    const [la, lean, wave] = [r(0, TAU), r(0.1, 0.55) * R, r(0, TAU)]
    const mid = (h: number): P3 => {
      const k = clamp(h / part, 0, 1.3)
      const bend = R * 0.24 * Math.sin(k * 3.6 + wave) * ss(0.3, 2.4, h)
      return [Math.cos(la) * lean * k * k + Math.sin(la) * bend, h, Math.sin(la) * lean * k * k - Math.cos(la) * bend]
    }
    const spurs = p.grand ? Math.round(r(6.6, 9.4)) : Math.round(r(4, 6.4))
    const fins = Array.from({ length: spurs }, (_, i) => ({ a: (i / spurs) * TAU + r(-0.3, 0.3), out: r(0.7, 1.1), up: R * r(1, 2) }))
    const burls = Array.from({ length: p.grand ? 9 : 4 }, () => ({ a: r(0, TAU), h: part * r(0.24, 1.02), q: r(0.1, 0.27), w: r(0.2, 0.5), t: R * r(0.3, 0.7) }))
    const turn = r(-0.24, 0.24) / R
    // The muscle of the trunk: long folds that wind a little as they climb.
    const folds = (a: number, h: number) => { const q = a + h * turn * 0.5 + 0.35 * (n3(Math.cos(a) * 2, h * 0.5, Math.sin(a) * 2) - 0.5); return (1 - Math.abs(n3(Math.cos(q) * 3.6 + 21, h * 0.16, Math.sin(q) * 3.6) * 2 - 1)) ** 2 }
    const crack = (a: number, h: number) => { const q = a + h * turn * 0.5; return (1 - Math.abs(n3(Math.cos(q) * 15 + 5, h * 1.1, Math.sin(q) * 15) * 2 - 1)) ** 3 }
    const girth = (a: number, h: number) => {
      const k = clamp(h / part)
      let q = R * (1 - 0.16 * ss(0, 0.6, k) + 0.24 * ss(0.68, 1, k))
      q *= 1 + 0.3 * (n3(Math.cos(a) * 1.3 + 4, h * 0.55, Math.sin(a) * 1.3) - 0.5) - (level > 0 ? 0.2 * folds(a, h) : 0) + 0.16 * Math.exp(-Math.max(0, h) / (R * 0.5))
      for (const b of burls) { const d = Math.atan2(Math.sin(a - b.a), Math.cos(a - b.a)) / b.w; const e = (h - b.h) / b.t; if (d * d + e * e < 6) q += R * b.q * Math.exp(-d * d - e * e) }
      // Between its roots it draws in, so they stand out over dark hollows.
      if (level > 0 && p.reach > 0) q *= lerp(0.66, 1, ss(R * 0.1, R * 1.7, h))
      // Over each root the trunk swells to meet it.
      for (const f of fins) { const d = Math.atan2(Math.sin(a - f.a), Math.cos(a - f.a)) / lerp(0.2, 0.34, clamp(h / f.up)); if (Math.abs(d) < 3) q += R * 0.3 * Math.exp(-d * d) * f.out * (1 - clamp((h - f.up * 0.7) / (f.up * 1.5))) ** 1.5 }
      if (level > 1) q -= R * 0.075 * crack(a, h) + R * 0.05 * (n3(Math.cos(a) * 22, h * 4, Math.sin(a) * 22) - 0.5)
      return q
    }
    const wet = r(0, TAU)
    const cast = r(0.78, 1.1) * p.tone
    // Moss lies on whatever looks up, thickest low down, and climbs the damp side.
    const mossy = (a: number, h: number, up: number) => {
      const low = 1 - ss(R * 1.2, part * 1.05, h)
      const k = 0.95 * ss(-0.05, 0.5, up) + 0.62 * low + 0.34 * Math.cos(a - wet) * (0.4 + 0.6 * low)
      const n = 0.5 * n3(Math.cos(a) * 2.3 + 13, h * 1.1, Math.sin(a) * 2.3) + 0.32 * n3(Math.cos(a) * 7 + 3, h * 3, Math.sin(a) * 7) + 0.18 * n3(Math.cos(a) * 21, h * 8, Math.sin(a) * 21)
      return ss(0.34, 0.62, n * 0.8 + k * 0.42 - 0.12)
    }
    // Bark is near black in its cracks, grey where it is bare and dusted olive all over.
    const barked = (g: number, m: number, lich: number): P3 => lerp3([g * 0.96 + lich, g * 0.98 + lich * 1.05, g * 0.88 + lich * 0.8], [0.6 * g + 0.16, 0.66 * g + 0.17, 0.16 * g + 0.03], m)
    // Under the arch of the roots it is nearly black.
    const deep = (h: number) => lerp(p.reach > 0 && level > 0 ? 0.2 : 0.6, 1, ss(R * 0.2, R * 1.5, h))
    const shade = (a: number, h: number, n: P3): P3 => {
      const g = cast * (0.62 + 0.62 * n3(Math.cos(a) * 4, h * 1.2, Math.sin(a) * 4)) * (level > 1 ? 1 - 0.62 * crack(a, h) : 0.8) * (1.06 - 0.5 * folds(a, h)) * deep(h)
      return barked(g, mossy(a, h, n[1]), (1 - mossy(a, h, n[1])) * 0.3 * ss(0.6, 0.78, n3(Math.cos(a) * 5 + 2, h * 1.7, Math.sin(a) * 5)))
    }
    const tile: P2 = [1.1, 1.5]
    const hide: P2 = [1.7, 1.7]
    const pelt: P2 = [1, 1]
    // Far off, moss and bark are one picture.
    const rind = level > 1 ? "elderBark" : "elderHide"
    const [sides, rows] = ([[9, 5], [20, 12], [60, 34], [76, 44]] as P2[])[fine]
    const foot = -0.3
    const top = part + R * 0.62
    skin(y, rind, sides, rows, { at: (t) => mid(lerp(foot, top, t)), r: (a, t) => { const h = lerp(foot, top, t); return girth(a, h) * Math.sqrt(Math.max(0.01, 1 - clamp((h - part + R * 0.35) / (R * 0.98)) ** 2.4)) }, colour: (a, t, n) => shade(a, lerp(foot, top, t), n), tile, round: Math.max(1, Math.round((TAU * R) / tile[0])), fit: level > 1 }, (k) => k ** 1.35)
    // The moss itself stands off the bark, ragged at its edges, and hangs in tufts.
    if (level > 1) {
      const cushion = (a: number, h: number) => 0.6 * (1 - Math.abs(n3(Math.cos(a) * 5 * R + 2, h * 2.6, Math.sin(a) * 5 * R) * 2 - 1)) + 0.4 * (1 - Math.abs(n3(Math.cos(a) * 13 * R + 2, h * 6.4, Math.sin(a) * 13 * R) * 2 - 1))
      const rough = (a: number, h: number) => 0.2 + 1.5 * cushion(a, h) ** 1.4
      skin(y, "elderPelt", level > 2 ? 104 : 60, level > 2 ? 72 : 38, {
        at: (t) => mid(lerp(foot, part * 1.02, t)), tile: pelt, round: Math.max(1, Math.round((TAU * R) / pelt[0])), fit: true,
        r: (a, t) => { const h = lerp(foot, part * 1.02, t); return girth(a, h) + (mossy(a, h, 0.34) - 0.56) * 0.12 * rough(a, h) },
        colour: (a, t, n) => { const h = lerp(foot, part * 1.02, t); return mul(lerp3([0.62, 0.84, 0.94], [1.12, 1.03, 0.58], ss(-0.05, 0.6, n[1])), (0.5 + 0.8 * cushion(a, h) ** 1.3) * lerp(0.62, 1.24, ss(-0.4, 0.5, n[1])) * deep(h) * p.tone * lerp(0.62, 1.2, n3(Math.cos(a) * 1.7 + 30, h * 0.6, Math.sin(a) * 1.7)) * (1.05 - 0.4 * folds(a, h))) },
      }, (k) => k ** 1.35)
    }

    // ── Roots ──
    const world = (q: P3) => new THREE.Vector3(...q).applyMatrix4(ctx.frame)
    const lay = p.ground && heap(p.ground)
    const ground = (x: number, zed: number) => { if (!lay) return 0; const w = world([x, 0, zed]); return lay(w.x, w.z) - here.y + MOSS }
    // A tube of wood with moss along its back. `up` finds the side that looks at the sky.
    const wood = (at: (t: number) => P3, thick: (t: number) => number, s: number, n: number, moss: number, k = 1) => {
      const [phase, ends] = [r(0, 9), [at(0.35), at(0.65)]]
      const away = add(ends[1], ends[0], -1)
      const sign = away[2] < 0 ? -1 : 1
      const g = (a: number, t: number) => thick(t) * (1 + 0.42 * (n3(Math.cos(a) * 1.2 + phase, t * 7, Math.sin(a) * 1.2) - 0.5) - (s > 8 ? 0.13 * (1 - Math.abs(n3(Math.cos(a) * 3 + phase, t * 2.4, Math.sin(a) * 3) * 2 - 1)) ** 2 : 0))
      const lies = (a: number, t: number, up: number) => ss(0.34, 0.6, moss * (0.5 * up + 0.34) + 0.62 * n3(Math.cos(a) * 1.6 + phase, t * 11, Math.sin(a) * 1.6) - 0.06)
      // What lies along the ground is moss with a little bark showing, and a limb is bark with moss on its back.
      const lain = moss > 0.9
      const over = !lain && moss > 0.5 && s > 8
      const own = lain && level > 1 ? pelt : hide
      skin(y, lain && level > 1 ? "elderPelt" : "elderHide", s, n, {
        at, r: lain && level > 2 ? (a, t) => g(a, t) + Math.min(0.045, thick(t) * 0.3) * (1 - Math.abs(n3(Math.cos(a) * 2 + phase, t * 30, Math.sin(a) * 2) * 2 - 1)) ** 1.4 : g, tile: own, round: Math.max(1, Math.round((TAU * thick(0)) / own[0])),
        colour: (a, t, q) => { const b = k * cast * (0.56 + 0.66 * n3(Math.cos(a) * 2 + phase, t * 14, Math.sin(a) * 2)) * lerp(0.42, 1.05, ss(-0.7, 0.4, q[1])); if (lain) { const m = level > 1 ? ss(0.2, 0.75, 0.62 * q[1] + 0.9 * n3(Math.cos(a) * 1.8 + phase, t * 13, Math.sin(a) * 1.8) - 0.08) : 1; return lerp3(mul([0.5, 0.52, 0.6], b * 0.5), mul(lerp3([0.62, 0.84, 0.94], [1.14, 1.04, 0.58], ss(-0.1, 0.8, q[1])), b * lerp(0.55, 1.45, ss(-0.2, 0.9, q[1]))), m) }; return mul(lerp3([0.92, 0.9, 0.84], [1.02, 1.06, 0.6], lies(a, t, q[1])), b * 1.15) },
      })
      if (level > 1 && (lain || over)) {
        const L = Math.hypot(...away) * 3.4
        for (let i = 0, m = Math.round(L * (lain ? (level > 2 ? 16 : 7) : level > 2 ? 3 : 0) * p.tufts); i < m; i++) {
          const t = r(0.01, 0.97)
          const [o, o1] = [at(t), at(t + 0.02)]
          const d = unit(add(o1, o, -1))
          const side = unit(cross(d, UP))
          const top = unit(cross(side, d))
          const hangs = !lain
          const b = hangs ? r(2.3, 3.98) : r(-1.6, 1.6)
          const n: P3 = add(mul(side, Math.sin(b)), top, Math.cos(b))
          const g = thick(t)
          // It drapes from the ridge down both sides, and hangs in beards under a limb.
          const fall = add(mul(side, Math.cos(b)), top, -Math.sin(b))
          const down = hangs ? unit([r(-0.25, 0.25), -1, r(-0.25, 0.25)]) : unit(add(add(mul(fall, Math.sign(b) || 1), n, r(0.1, 0.35)), d, r(-0.45, 0.45)))
          const l = hangs ? r(0.1, 0.34) : Math.min(0.06, 0.03 + g * r(0.1, 0.25)) * (level > 2 ? 1 : 1.4)
          const gold = clamp(0.9 * Math.cos(b * 0.8) + 0.9 * (n3(o[0] * 0.8, 71, o[2] * 0.8) - 0.6))
          tuft(hangs ? NOWHERE : soft.of(r() < gold ? "elderShag" : "elderShagDark"), r, add(o, n, g * 0.94), down, unit(add(n, UP, hangs ? 1.2 : 0.45)), l, l * r(1.1, 1.8), mul([0.92, 1, 0.86], r(0.5, 0.95) * lerp(0.5, 1.08, ss(1.6, 0.3, Math.abs(b))) * k))
        }
      }
      if (over && level > 1) skin(y, "elderPelt", s, n, {
        at, tile: pelt, round: Math.max(1, Math.round((TAU * thick(0)) / pelt[0])),
        r: (a, t) => { const up = Math.sin(a) * sign; return g(a, t) + (lies(a, t, up) - 0.5) * Math.min(0.06, thick(t) * 0.34) * (0.5 + 0.9 * n3(Math.cos(a) * 5 + phase, t * 34, Math.sin(a) * 5)) - 0.05 * ss(0.9, 1, t) },
        colour: (a, t, q) => mul(lerp3([0.76, 0.95, 0.84], [1.04, 1.06, 0.6], ss(-0.1, 0.8, q[1])), k * (0.5 + 0.8 * n3(Math.cos(a) * 4 + phase, t * 26, Math.sin(a) * 4)) * lerp(0.42, 1.16, ss(-0.4, 0.7, q[1]))),
      })
    }
    if (level > 0 && p.reach > 0) {
      // The way to the trail, which the longest of them make for.
      const [px, pz] = p.path.length ? (() => { const [w, q] = [new THREE.Vector3(middle(p.path as P2[], here.z), 0, here.z), new THREE.Matrix4().copy(ctx.frame).invert()]; w.applyMatrix4(q); const l = Math.hypot(w.x, w.z) || 1; return [w.x / l, w.z / l] })() : [0, 0]
      const low = (x: number, zed: number) => { const q = world([x, 0, zed]); return p.path.length ? lerp(0.42, 1, ss(0.4, 1.7, offTrail(p.path as P2[], q.x, q.z))) : 1 }
      const shod = (x: number, zed: number, more: number) => { if (!p.still.length) return false; const q = world([x, 0, zed]); return within(p.still, q.x, q.z, more) }
      // One root: down off the trunk from `h0` up it, then away over the ground, turning as it goes, and under at its end.
      const run = (climb: P3[], x0: number, z0: number, a0: number, L: number, g0: number, curl: number, rides: number) => {
        const n = level > 1 ? 9 : 5
        const pts: P3[] = [...climb]
        let [x, zed, a, turn1] = [x0, z0, a0, r(-1, 1)]
        const lift = r(0, 9)
        let far = 0
        const spots: P2[] = []
        for (let k = 0; k <= n; k++) {
          if (shod(x, zed, 0.18)) break
          spots.push([x, zed])
          far = k
          if (r() < 0.4) turn1 = r(-1, 1)
          a += (turn1 * curl + r(-0.2, 0.2) * curl) * (level > 1 ? 1 : 1.6)
          x += (Math.cos(a) * L) / n
          zed += (Math.sin(a) * L) / n
        }
        if (far < (level > 1 ? 5 : 3)) return null
        const ends = clamp(climb.length / (climb.length + far), 0.001, 0.9)
        const thick = (t: number) => { const q = clamp((t - ends * 0.5) / (1 - ends * 0.5)); return g0 * lerp(1.06, 0.05, q ** 0.95) }
        spots.forEach(([u, v], k) => {
          const t = k / far
          const g = thick(ends + (1 - ends) * t)
          // It rides up over what it meets and sinks again.
          pts.push([u, ground(u, v) + g * low(u, v) * (0.5 + 0.5 * Math.exp(-t * 9) + rides * Math.sin(k * 1.4 + lift) * ss(0.12, 0.45, t)) - (g * 2 + 0.09) * ss(0.7, 1, t), v])
        })
        // Its corners are eased twice, so it bends as wood does.
        let eased = pts
        for (let k = 0; k < 2; k++) eased = eased.map((q, i) => (i && i < eased.length - 1 ? add(mul(q, 0.5), add(eased[i - 1], eased[i + 1]), 0.25) : q))
        const at = through(eased)
        return { at, thick: (t: number) => { const [u, , v] = at(t); return thick(t) * lerp(1, low(u, v), ss(ends, ends + 0.2, t)) }, L, ends }
      }
      const forks = (o: { at: (t: number) => P3; thick: (t: number) => number; L: number; ends: number }, many: number, deep: number) => {
        for (let i = 0; i < many; i++) {
          const t0 = lerp(o.ends + 0.05, 0.86, (i + r(0.1, 0.9)) / many)
          const [q0, q1] = [o.at(t0), o.at(t0 + 0.05)]
          const a = Math.atan2(q1[2] - q0[2], q1[0] - q0[0]) + (i % 2 ? 1 : -1) * r(0.3, 0.85)
          const g = o.thick(t0) * r(0.6, 0.85)
          const l = o.L * r(0.3, 0.62) * (1.15 - t0 * 0.6)
          const rise = Math.max(0, q0[1] - ground(q0[0], q0[2]) - g)
          const step1 = 0.08 * l + rise * 0.8
          const [x1, z1] = [q0[0] + Math.cos(a) * step1, q0[2] + Math.sin(a) * step1]
          const kid = run(rise > 0.08 ? [[q0[0], q0[1] - g * 0.1, q0[2]], [lerp(q0[0], x1, 0.55), q0[1] - rise * 0.5, lerp(q0[2], z1, 0.55)]] : [[q0[0], q0[1] - g * 0.1, q0[2]]], x1, z1, a, l, g, 0.42, 0.3)
          if (!kid) continue
          wood(kid.at, kid.thick, level > 2 ? 8 : 5, level > 2 ? 16 : 8, 1)
          if (deep > 1) forks(kid, 1, deep - 1)
        }
      }
      // Fine roots, no thicker than a thumb, that leave its sides and lose themselves in the moss.
      const threads = (o: { at: (t: number) => P3; thick: (t: number) => number; ends: number }, many: number) => {
        for (let i = 0; i < many; i++) {
          const t0 = r(o.ends + 0.02, 0.94)
          const [q0, q1] = [o.at(t0), o.at(t0 + 0.05)]
          let a = Math.atan2(q1[2] - q0[2], q1[0] - q0[0]) + (r() < 0.5 ? 1 : -1) * r(0.4, 1.2)
          const [g, l] = [r(0.014, 0.036), r(0.5, 1.5)]
          let [x, zed] = [q0[0], q0[2]]
          const pts: P3[] = [[x, q0[1] - o.thick(t0) * 0.3, zed]]
          for (let k = 1; k <= 6; k++) { a += r(-0.6, 0.6); x += (Math.cos(a) * l) / 6; zed += (Math.sin(a) * l) / 6; pts.push([x, ground(x, zed) + (k < 5 ? g * r(-0.2, 0.7) : k < 6 ? -g * 0.8 : -0.05), zed]) }
          if (pts.some(([u, , v]) => shod(u, v, 0.05))) continue
          skin(y, "elderHide", 5, 9, { at: through(pts), r: (_, t) => lerp(g, 0.004, t), tile: [0.4, 0.4], round: 1, colour: (_, t, q) => mul([1, 1.02, 0.7], cast * lerp(0.4, 1.1, ss(-0.4, 0.8, q[1]))) })
        }
      }
      for (const f of fins) {
        // A leg: out of the side of the trunk, down over a hollow, and away along the ground.
        const leg = (a: number, up: number, g0: number, out: number, L: number, main: boolean) => {
          const wind = r(-0.22, 0.22)
          const knee = r(0.42, 0.68)
          const spot = (h: number, q: number, b: number): P3 => { const c = mid(h); return [c[0] + Math.cos(b) * q, h, c[2] + Math.sin(b) * q] }
          const land1 = R * (1.15 + out)
          const [lx, lz] = [Math.cos(a + wind) * land1, Math.sin(a + wind) * land1]
          if (shod(lx, lz, 0.3)) return
          const climb = [spot(up * 1.5, girth(a, up * 1.5) * 0.45, a), spot(up, girth(a, up) - g0 * 0.35, a), spot(up * knee, lerp(girth(a, up * knee) + g0 * 0.4, land1, 0.42), a + wind * 0.5), spot(up * knee * 0.36 + g0 * 0.3, lerp(girth(a, 0), land1, 0.8), a + wind * 0.8)]
          const root = run(climb, lx, lz, a + wind, L, g0, 0.3, main ? 0.28 : 0.4)
          if (!root) return
          wood(root.at, root.thick, [0, 5, main ? 10 : 7, main ? 16 : 10][level], [0, 9, 22, main ? 48 : 32][level], 1)
          if (level > 1) forks(root, level > 2 ? (main ? 3 : 2) : 1, level > 2 && main ? 2 : 1)
          if (level > 2) threads(root, main ? 8 : 4)
        }
        const facing = Math.cos(f.a) * px + Math.sin(f.a) * pz
        const far = f.out * p.reach * (p.grand ? 1 : 0.7) * (1 + 0.4 * ss(0.3, 0.9, facing))
        const small = p.grand ? 1 : 0.85
        leg(f.a, f.up, R * r(0.3, 0.42) * (0.7 + 0.4 * f.out) * small, r(0.7, 1.2) * f.out, R * r(3, 5.2) * far, true)
        for (let j = 0, m = [0, 1, 1, 2][level]; j < m; j++) leg(f.a + (j % 2 ? -1 : 1) * r(0.22, 0.44), f.up * r(0.4, 0.85), R * r(0.16, 0.26) * small, r(0.5, 1) * f.out, R * r(2, 3.8) * far, false)
      }
    }

    // ── Limbs ──
    const shut = (q: P3, more: number) => { if (!p.open.length) return false; const w = world(q); return w.y - more * 0.5 < p.clear && within(p.open, w.x, w.z, more * 0.7) }
    const toSun = p.sun && unit(p.sun as P3)
    const pooled = (q: P3) => {
      if (!toSun || !p.pools.length) return false
      const w = world(q)
      return p.pools.some(([x, h, zed, reach]) => { const from: P3 = [w.x - x, w.y - h, w.z - zed]; const up = from[0] * toSun[0] + from[1] * toSun[1] + from[2] * toSun[2]; return up > 0 && Math.hypot(...add(from, toSun, -up)) < reach })
    }
    const eye = p.eyes.reduce<P2 | null>((b, e) => (!b || Math.hypot(e[0] - here.x, e[1] - here.z) < Math.hypot(b[0] - here.x, b[1] - here.z) ? (e as P2) : b), null)
    const back = new THREE.Matrix4().extractRotation(ctx.frame).invert()
    const look = (q: P3): P3 => { if (!eye) return [0, 0, 0]; const w = world(q); return new THREE.Vector3(eye[0] - w.x, 1.6 - w.y, eye[1] - w.z).normalize().applyMatrix4(back).toArray() as P3 }
    const heart = add(mid(part), UP, H * 0.2)
    const long = [2.6, 1.8, 1.15, 0.86][fine]
    // Leaf stands in small clusters about the ends of the twigs, thin enough for the limbs and the sky to show.
    const leaf = (o: P3, wide: number, many: number) => {
      for (let i = 0; i < many; i++) {
        const f = unit([r(-1, 1), r(-0.7, 0.9), r(-1, 1)])
        const c = add(o, [f[0], f[1] * 0.6, f[2]], wide * r(0.25, 1))
        const L = long * r(0.6, 1.15)
        if (shut(c, L * 0.5)) continue
        const face = unit(add(add(f, look(c), 1.2), [r(-1, 1), r(-0.3, 0.6), r(-1, 1)], 0.35))
        const side = unit(cross(UP, face))
        const d = unit(add(cross(face, side), side, r(-0.7, 0.7)))
        const out = unit(add(c, heart, -1))
        const light = lerp(0.42, 1.24, ss(-0.4, 0.9, f[1] * 0.8 + out[1] * 0.4)) * r(0.8, 1.16)
        const warm = clamp((light - 0.4) / 0.8)
        const name = fine < 1 ? "elderLeafFar" : light < 0.66 ? "elderLeafDark" : pooled(c) ? "elderLeafLit" : "elderLeaf"
        shelf(soft.of(name), add(c, d, -L * 0.5), d, face, L, L * (r() < 0.5 ? 1 : -1), r(0, 0.2), LEAF[Math.floor(r(0, 3.99))], unit(add(add(mul(out, 0.6), UP, 0.6), f, 0.3)), [light * lerp(0.8, 1.14, warm), light, light * lerp(1.1, 0.72, warm)])
      }
    }
    const leaders = p.grand ? Math.round(r(3.6, 5.4)) : Math.round(r(2.6, 4.4))
    const a0 = r(0, TAU)
    for (let i = 0; i < leaders; i++) {
      let a = a0 + (i / leaders) * TAU + r(-0.35, 0.35)
      const L = H * r(0.3, 0.44) * (i ? 1 : 1.2)
      const g0 = R * (i < 2 ? r(0.58, 0.72) : r(0.42, 0.56)) * (leaders > 4 ? 0.92 : 1)
      let at: ((t: number) => P3) | undefined
      for (let k = 0; k < 7 && !at; k++) {
        const start = add(mid(part - R * 0.62), [Math.cos(a), 0, Math.sin(a)], R * (i < 2 ? 0.26 : 0.14))
        const way = through(wander(r, start, [Math.cos(a), (i === 0 ? 1.5 : r(0.35, 1)) + k * 0.2, Math.sin(a)], L, 0.64, 0.1, 9))
        if ([0.35, 0.6, 0.85].some((t) => shut(way(t), 0.4))) a += k % 2 ? -0.5 * (k + 1) : 0.5 * (k + 1)
        else at = way
      }
      if (!at) continue
      // It swells where it leaves the trunk.
      wood(at, (t) => lerp(g0, g0 * 0.16, t ** 0.8) * (1 + 0.3 * Math.exp(-((t * 11 - 1.1) ** 2))), [4, 6, 11, 14][fine], [5, 9, 20, 28][fine], 0.88, 0.9)
      const kids = [2, 3, 5, 6][fine]
      for (let j = 0; j < kids; j++) {
        const t = lerp(0.24, 0.98, (j + r(0.1, 0.9)) / kids)
        const o = at(t)
        const b = a + (j % 2 ? 1 : -1) * r(0.4, 1.8)
        const l = H * r(0.12, 0.22) * (1.15 - 0.4 * t)
        const g1 = g0 * lerp(1, 0.16, t ** 0.8) * r(0.5, 0.72)
        const twig = through(wander(r, o, [Math.cos(b), r(-0.15, 0.7), Math.sin(b)], l, 0.72, 0.05, 6))
        if (shut(twig(0.8), 0.2)) continue
        wood(twig, (q) => lerp(g1, g1 * 0.14, q ** 0.8), [3, 4, 7, 9][fine], [3, 6, 11, 16][fine], 0.6, 0.8)
        leaf(twig(0.96), H * 0.055, Math.round([5, 7, 11, 15][fine] * p.leafy))
        if (fine > 0) leaf(twig(0.62), H * 0.045, Math.round([0, 3, 5, 7][fine] * p.leafy))
        // Bare twigs, crooked and fine, that stand out against the light.
        for (let k = 0, m = [0, 1, 6, 10][fine]; k < m; k++) {
          const q = r(0.25, 0.95)
          const g2 = Math.max(0.012, g1 * lerp(1, 0.14, q ** 0.8) * 0.5)
          const c = r(0, TAU)
          const tip = through(wander(r, twig(q), [Math.cos(c), r(-0.4, 0.8), Math.sin(c)], l * r(0.3, 0.6), 0.8, 0, 5))
          if (shut(tip(1), 0.1)) continue
          skin(y, "elderHide", 4, 6, { at: tip, r: (_, t2) => lerp(g2, 0.004, t2), tile, round: 1, colour: () => mul([0.6, 0.62, 0.5], cast) })
        }
      }
    }
    y.pour()
    soft.pour()
  }
)

// ── The floor of the old wood ────────────────────────────────────────────────
// Deep moss in heaps, gold where the light finds it, over a narrow sunk trail of pale grit that the moss keeps breaking
// into. Small plants, ferns, white stars and fallen leaf stand on it. `worn` [x, z, r] is trodden bare.
export const elderFloor = defineBuilder(
  z.object({
    ground: earth, area: z.tuple([num(-60, 0), num(-60, 0), num(0, 60), num(0, 60)]), eyes: z.array(vec2).min(1).max(12), width: size(6).default(1),
    worn: z.array(ring).max(20).default([]), ferns: z.array(ring).max(80).default([]),
    tufts: z.number().int().min(0).max(60000).default(44000), stars: z.number().int().min(0).max(8000).default(1100), litter: z.number().int().min(0).max(8000).default(2200),
    pebbles: z.number().int().min(0).max(4000).default(1100), rosettes: z.number().int().min(0).max(12000).default(6400),
  }).strict(),
  (ctx, p) => {
    const r = ctx.rand
    const [nA, nB] = [noise3(r.fork("a")), noise3(r.fork("b"))]
    const y = new Yard(ctx)
    const soft = new Yard({ ...seen(ctx), rand: r })
    const height = heap(p.ground)
    const off = aside(p.ground.land.road as P2[])
    const W = p.width / 2
    const [x0, z0, x1, z1] = p.area
    // 1 on bare grit and 0 on moss, which lies over it in tongues and islands.
    const bed = (x: number, zed: number) => {
      const d = off(x, zed)
      let k = 1 - ss(W - 0.5, W + 0.55, d + (nB(x * 1.3, 6, zed * 1.3) - 0.5) * 1.1 + (nB(x * 4.4, 7, zed * 4.4) - 0.5) * 0.95 + (nA(x * 0.4, 2, zed * 0.4) - 0.5) * 0.6)
      for (const [a, b, q] of p.worn) k = Math.max(k, 0.9 * (1 - ss(q * 0.4, q, Math.hypot(x - a, zed - b) + (nB(x * 1.7, 16, zed * 1.7) - 0.5) * 0.9)))
      return k * (1 - 0.3 * ss(0.54, 0.68, nB(x * 1.9 + 9, 27, zed * 1.9) * 0.7 + nB(x * 5, 28, zed * 5) * 0.3))
    }
    // Where it is gold, where green, and where it is dark and wet.
    const tint = (x: number, zed: number): P3 => {
      const gold = ss(0.36, 0.66, nA(x * 0.42 + 5, 31, zed * 0.42) * 0.66 + nB(x * 1.8, 32, zed * 1.8) * 0.34)
      const up = ss(0.3, 0.72, lump(x * 0.8 + 40, zed * 0.8) * 0.6 + lump(x * 2.1, zed * 2.1 + 17) * 0.4)
      return mul(lerp3([0.5, 0.58, 0.7], [1.04, 0.98, 0.42], gold), lerp(0.3, 1.18, up) * (0.7 + 0.56 * nB(x * 3.1, 33, zed * 3.1)))
    }
    // One sheet of it, fine by the trail and coarse behind the trees. A coarse one is left open where the fine one lies.
    const sheet = ([x0, z0, x1, z1]: number[], step: number, hole?: number[]) => {
    const [nx, nz] = [Math.round((x1 - x0) / step), Math.round((z1 - z0) / step)]
    const w = nx + 1
    const q0 = r.fork("shake")
    const pts = Array.from({ length: w * (nz + 1) }, (_, k): P3 => {
      const [i, j] = [k % w, Math.floor(k / w)]
      const [x, zed] = [lerp(x0, x1, i / nx) + (i && i < nx ? q0(-0.3, 0.3) * step : 0), lerp(z0, z1, j / nz) + (j && j < nz ? q0(-0.3, 0.3) * step : 0)]
      return [x, height(x, zed) - (hole ? 0.03 : 0), zed]
    })
    const grit = Float32Array.from(pts, ([x, , zed]) => bed(x, zed))
    const cover = (name: string, over: (k: number) => number, tile: number, tone: (x: number, zed: number, k: number) => P3) => {
      const s = y.of(name)
      const H = (i: number, j: number) => { const k = clamp(j, 0, nz) * w + clamp(i, 0, nx); return pts[k][1] + over(k) }
      const cell = (i: number, j: number) => { const [x, , zed] = pts[j * w + i]; return { p: [x, H(i, j), zed] as P3, n: unit([H(i - 1, j) - H(i + 1, j), step * 2, H(i, j - 1) - H(i, j + 1)]), t: [x / tile, zed / tile] as P2, c: tone(x, zed, j * w + i) } }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        if ([j * w + i, j * w + i + 1, (j + 1) * w + i, (j + 1) * w + i + 1].every((k) => over(k) < -0.004)) continue
        if (hole && [pts[j * w + i], pts[(j + 1) * w + i + 1]].every(([x, , zed]) => x > hole[0] + 0.5 && x < hole[2] - 0.5 && zed > hole[1] + 0.5 && zed < hole[3] - 0.5)) continue
        const q = [cell(i, j), cell(i, j + 1), cell(i + 1, j + 1), cell(i + 1, j)]
        for (const k of [0, 1, 2, 0, 2, 3]) s.vertex(q[k].p, q[k].n, q[k].t, q[k].c)
      }
    }
    cover("elderFloor", (k) => (0.5 - grit[k]) * 2 * MOSS, 0.95, (x, zed, k) => mul(tint(x, zed), lerp(1, 0.55, ss(0.1, 0.5, grit[k]))))
    cover("roadBed", (k) => (grit[k] - 0.5) * 0.05, 1.3, (x, zed, k) => { const g = (0.5 + 0.7 * nB(x * 1.1, 14, zed * 1.1)) * (0.66 + 0.6 * nB(x * 4, 15, zed * 4)); return lerp3(lerp3([g, g, g], [g * 0.8, g * 0.86, g * 0.56], ss(0.5, 0.8, nB(x * 0.9, 21, zed * 0.9))), [g * 0.42, g * 0.44, g * 0.2], 0.9 * ss(0.86, 0.5, grit[k])) })
    }
    const inner = [Math.max(x0, -7), Math.max(z0, -31), Math.min(x1, 7.4), Math.min(z1, 17)]
    sheet(p.area, 0.42, inner)
    sheet(inner, 0.165)
    // Beyond it the same moss runs out, coarser the farther it goes.
    const plain = (step1: number, [a0, b0, a1, b1]: number[], [i0, j0, i1, j1]: number[]) => {
      const s = y.of("elderFloor")
      const spot = (x: number, zed: number): P3 => [x, height(x, zed) - 0.05, zed]
      for (let x = a0; x < a1 - 1e-6; x += step1) for (let zed = b0; zed < b1 - 1e-6; zed += step1) {
        if (x >= i0 - 1e-6 && x + step1 <= i1 + 1e-6 && zed >= j0 - 1e-6 && zed + step1 <= j1 + 1e-6) continue
        const q = [spot(x, zed), spot(x, zed + step1), spot(x + step1, zed + step1), spot(x + step1, zed)]
        const flat = unit(cross(add(q[2], q[0], -1), add(q[3], q[1], -1)))
        const n = flat[1] < 0 ? mul(flat, -1) : flat
        for (const k of [0, 1, 2, 0, 2, 3]) s.vertex(q[k], n, [q[k][0] / 2.2, q[k][2] / 2.2], mul(tint(q[k][0], q[k][2]), 0.5))
      }
    }
    const [m0, n0, m1, n1] = [x0 - 24, z0 - 60, x1 + 24, z1 + 24]
    plain(1.5, [m0, n0, m1, n1], [x0 + 0.01, z0 + 0.01, x1 - 0.01, z1 - 0.01])
    plain(6, [m0 - 96, n0 - 156, m1 + 96, n1 + 120], [m0, n0, m1, n1])

    // ── What grows on it ──
    const inside = (x: number, zed: number) => x > x0 + 0.3 && x < x1 - 0.3 && zed > z0 + 0.3 && zed < z1 - 0.3
    const near = (reach: number): P2 => { const [ex, ez] = p.eyes[Math.floor(r(0, p.eyes.length - 0.001))]; const [a, q] = [r(0, TAU), r() ** 0.72 * reach]; return [ex + Math.cos(a) * q, ez + Math.sin(a) * q] }
    const sow = (many: number, reach: number, plant: (x: number, zed: number, h: number, g: number) => boolean) => {
      for (let i = 0, tries = 0; i < many && tries < many * 8; tries++) {
        const [x, zed] = near(reach)
        if (!inside(x, zed) || ctx.blocked(x, zed)) continue
        if (plant(x, zed, height(x, zed), bed(x, zed))) i++
      }
    }
    // The moss stands in short tufts, longer in the hollows.
    sow(p.tufts, 17, (x, zed, h, g) => {
      const lip = ss(0.16, 0.4, g) * (1 - ss(0.62, 0.86, g))
      if (r() < g * 1.3 * (1 - lip)) return false
      const drift = nA(x * 0.7, 41, zed * 0.7) * 0.6 + nB(x * 2.4, 42, zed * 2.4) * 0.4
      if (r() > ss(0.26, 0.56, drift) + 0.34 + lip) return false
      const L = lerp(0.05, 0.15, ss(0.35, 0.65, drift)) * r(0.7, 1.3) * (1 - 0.35 * lip)
      const c = tint(x, zed)
      const a = r(0, TAU)
      tuft(soft.of(c[0] > 0.6 ? "elderShag" : "elderShagDark"), r, [x, h + 0.02, zed], unit([Math.cos(a), r(0.35, 1.4), Math.sin(a)]), UP, L, L * r(1, 2), mul([1, 1, 1], lerp(0.55, 1.15, clamp(c[0])) * r(0.8, 1.15)))
      return true
    })
    // Small low plants, each a ring of real leaves, pale beside the trail and gold in the moss.
    sow(p.rosettes, 11, (x, zed, h, g) => {
      const drift = nA(x * 1.3 + 30, 57, zed * 1.3) * 0.5 + nB(x * 3.4, 58, zed * 3.4) * 0.5
      if (drift < 0.47 || g > 0.7) return false
      const pale = ss(0.4, 0.6, nB(x * 0.8, 55, zed * 0.8))
      const [n, L0, a0, rise] = [Math.round(r(5, 10)), r(0.022, 0.05), r(0, TAU), r(0.3, 1.1)]
      const s = soft.of("elderBits")
      const base = mul(lerp3([0.28, 0.25, 0.05], [0.24, 0.33, 0.24], pale), r(0.6, 1.2))
      for (let k = 0; k < n; k++) {
        const a = a0 + k * 2.4
        const [L, up] = [L0 * r(0.7, 1.2), rise * r(0.6, 1.3)]
        const [d, e]: [P3, P3] = [[Math.cos(a), 0, Math.sin(a)], [-Math.sin(a), 0, Math.cos(a)]]
        const o: P3 = [x + Math.cos(a) * L * 0.25, h + 0.012 + (k / n) * L0 * 0.9, zed + Math.sin(a) * L * 0.25]
        const mid1 = add(add(o, d, L * 0.55), UP, L * up * 0.6)
        const tip = add(add(o, d, L * 1.05), UP, L * up * 0.75)
        const nn = unit(add(UP, d, -0.35 * up))
        const tone = mul(base, r(0.75, 1.25))
        for (const w of [-1, 1]) { const side = add(add(mid1, e, w * L * 0.3), UP, L * 0.08); const [q1, q2]: [P3, P3] = w > 0 ? [side, tip] : [tip, side]; for (const [q, k1] of [[o, 0.55], [q1, 1], [q2, 1.1]] as [P3, number][]) s.vertex(q, UP, [q[0] * 9, q[2] * 9], mul(tone, k1)) }
      }
      return true
    })
    // White stars, five small petals in one bright fleck.
    sow(p.stars, 11, (x, zed, h, g) => {
      const drift = nA(x * 1.1 + 90, 61, zed * 1.1) * 0.5 + nB(x * 3, 62, zed * 3) * 0.5
      if (drift < 0.56 || g > 0.8) return false
      const [q, a, up] = [r(0.005, 0.01), r(0, TAU), r(0.03, 0.09)]
      const s = soft.of("roadBits")
      const c: P3 = [x, h + up, zed]
      const [t1, t2] = [r(-0.4, 0.4), r(-0.4, 0.4)]
      const tone = mul([0.72, 0.78, 0.74], r(0.6, 1.1))
      for (let k = 0; k < 5; k++) { const b = a + (k / 5) * TAU; const at = (e: number, l: number): P3 => [c[0] + Math.cos(b + e) * q * l, c[1] + (Math.cos(b + e) * t1 + Math.sin(b + e) * t2) * q * l, c[2] + Math.sin(b + e) * q * l]; s.vertex(c, UP, [0, 0], [0.6, 0.55, 0.2]); s.vertex(at(-0.5, 1), UP, [0, 1], tone); s.vertex(at(0.5, 1), UP, [1, 1], tone) }
      return true
    })
    // Small stones, pale and damp, along the trail and sunk in its sides.
    sow(p.pebbles, 15, (x, zed, h, g) => {
      if (g < 0.25 && r() > 0.07) return false
      const q = r(0.014, 0.042) * (r() < 0.13 ? 2.6 : 1)
      const [a, b, flat, lift] = [r(0, TAU), r(0.7, 1.4), r(0.4, 0.7), h + (g > 0.5 ? 0.012 : 0.04)]
      const s = y.of("roadStone")
      const tone = r(0.6, 1.15)
      const on = (i: number, j: number): P3 => { const [u, v] = [(i / 7) * TAU, (j / 3) * 1.5]; const e = 1 + 0.24 * Math.sin(u * 2 + a) + 0.14 * Math.sin(u * 3 + a * 3); return [Math.cos(u) * Math.cos(v) * e * b, Math.sin(v) * flat, Math.sin(u) * Math.cos(v) * e] }
      for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) for (const [e, f] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { const c = on(i + e, j + f); const [ca, sa] = [Math.cos(a), Math.sin(a)]; s.vertex([x + (c[0] * ca - c[2] * sa) * q, lift + (c[1] - 0.16) * q, zed + (c[0] * sa + c[2] * ca) * q], unit([c[0] * ca - c[2] * sa, c[1] / flat ** 2, c[0] * sa + c[2] * ca]), [x + c[0] * q, zed + c[2] * q], mul([0.92, 1, 1.04], tone * lerp(0.6, 1.1, (j + f) / 3))) }
      return true
    })
    // Last year's leaves, lying as they fell.
    sow(p.litter, 12, (x, zed, h, g) => {
      const [a, q, t1, t2, l] = [r(0, TAU), r(0.018, 0.042), r(-0.35, 0.35), r(-0.35, 0.35), r(0.5, 1.1)]
      const at = (u: number, v: number): P3 => [x + (Math.cos(a) * u - Math.sin(a) * v) * q, h + 0.045 - 0.035 * g + (u * t1 + v * t2) * q, zed + (Math.sin(a) * u + Math.cos(a) * v) * q]
      const tone = mul(lerp3([0.13, 0.07, 0.03], [0.24, 0.17, 0.05], r()), l)
      const s = soft.of("roadBits")
      for (const [u, v] of [[-1, 0], [0.1, 0.5], [1, 0], [-1, 0], [1, 0], [0.1, -0.5]]) s.vertex(at(u, v), UP, [u, v], tone)
      return true
    })
    for (const [cx, cz, R] of p.ferns) for (let i = 0, m = Math.round(2 + R * R * 4); i < m; i++) {
      const [a, q] = [r(0, TAU), Math.sqrt(r()) * R]
      const [x, zed] = [cx + Math.cos(a) * q, cz + Math.sin(a) * q]
      if (ctx.blocked(x, zed) || bed(x, zed) > 0.4) continue
      bracken(soft.of(r() < 0.5 ? "greenFern" : "greenFernDark"), r, [x, height(x, zed) - 0.01, zed], r(0.2, 0.46), Math.round(r(6, 10)), 5)
    }
    y.pour()
    soft.pour()
  }
)

// A great trunk long down, gone to moss from end to end and rotted round where it broke.
export const elderLog = defineBuilder(z.object({ from: vec2, to: vec2, girth: size(2).default(0.5), ground: earth.optional() }).strict(), (ctx, p) => {
  const r = ctx.rand.fork("log")
  const n3 = noise3(r.fork("n"))
  const y = new Yard({ ...ctx, rand: r })
  const soft = new Yard({ ...seen(ctx), rand: r })
  const R = p.girth
  const lay = p.ground ? heap(p.ground) : () => 0
  const spot = ([x, zed]: number[], t: number): P3 => [x, lay(x, zed) + R * lerp(0.72, 0.62, t), zed]
  const [a, b] = [spot(p.from, 0), spot(p.to, 1)]
  const L = Math.hypot(b[0] - a[0], b[2] - a[2])
  const mid = (t: number): P3 => add(lerp3(a, b, t), [0, 0.04 * Math.sin(t * 7) - R * 1.3 * (ss(0.2, 0, t) + ss(0.8, 1, t)), 0.16 * Math.sin(t * 4 + 1)])
  const round = (t: number) => Math.sqrt(Math.max(0.0004, 1 - clamp((0.07 - t) / 0.07) ** 2.6)) * Math.sqrt(Math.max(0.0004, 1 - clamp((t - 0.94) / 0.06) ** 2.2))
  const girth = (q: number, t: number) => round(t) * R * (1.08 - 0.14 * t) * (1 + 0.3 * (n3(Math.cos(q) * 1.5, t * L * 0.7, Math.sin(q) * 1.5) - 0.5) - 0.1 * (1 - Math.abs(n3(Math.cos(q) * 3.4 + 7, t * L * 0.25, Math.sin(q) * 3.4) * 2 - 1)) ** 2) + 0.03 * (n3(Math.cos(q) * 9, t * L * 4, Math.sin(q) * 9) - 0.5)
  skin(y, "elderPelt", 44, 80, { at: mid, r: girth, tile: [1, 1], round: 3, colour: (q, t, n) => mul(lerp3([0.6, 0.62, 0.56], [1.2, 1.08, 0.8], ss(-0.1, 0.8, n[1])), (0.2 + 1.1 * n3(Math.cos(q) * 3, t * L * 1.6, Math.sin(q) * 3)) * lerp(0.4, 1.2, ss(-0.6, 0.8, n[1]))) })
  const axis = unit(add(b, a, -1))
  const side = unit(cross(axis, UP))
  for (let i = 0; i < 1100; i++) {
    const [t, q] = [r(0.02, 0.98), r(0.15, Math.PI - 0.15)]
    const n = add(mul(side, Math.cos(q)), UP, Math.sin(q))
    const l = r(0.04, 0.09)
    tuft(soft.of(r() < Math.sin(q) ? "elderShag" : "elderShagDark"), r, add(mid(t), n, R * round(t) * (1.02 - 0.14 * t)), unit(add(add(n, UP, -1.1 * Math.abs(Math.cos(q))), [r(-0.7, 0.7), 0, r(-0.7, 0.7)])), unit(add(n, UP, 0.4)), l, l * r(1.2, 2.2), mul([1, 1, 1], r(0.7, 1.15)))
  }
  for (let i = 0; i < 6; i++) { const t = 0.08 + i * 0.16; const o = add(mid(t), side, (i % 2 ? 1 : -1) * R * 1.15); bracken(soft.of("greenFern"), r, [o[0], lay(o[0], o[2]), o[2]], r(0.3, 0.5), 7, 5) }
  y.pour()
  soft.pour()
})

export const ELDERWOOD = { elderTree, elderFloor, elderLog }
