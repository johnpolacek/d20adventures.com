import * as THREE from "three"
import { z } from "zod"
import type { Rand } from "../kit/rng"
import { add, grey, lerp, lerp3, mul, type P2, type P3, unit, UP } from "./fair"
import { defineBuilder, num, size, vec2 } from "./types"
import { blade, held, hold, offTrail, seen, skin, through } from "./wild"
import { noise3 } from "./wilds"
import { cross, lump, step as ss, Yard } from "./wyrmhall-kit"

// A broadleaf wood by day, as Opus 5.6 grows it: trunks that fork into leaders you can follow, boughs that carry leaf in
// flat shelves the sun comes through, glossy undergrowth, bracken, and a floor of turf and leaf mould crossed by a path of
// great slabs. Textures: scripts/stage-textures-wood.mjs. A tree or a bush stands in for one of the set's (`as`), which
// keeps its own footprint.

type Soup = ReturnType<Yard["of"]>
const TAU = Math.PI * 2
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ring = z.tuple([num(-300, 300), num(-300, 300), num(0, 60)])
const within = (rings: number[][], x: number, zed: number, more = 0) => rings.some(([a, b, q]) => Math.hypot(x - a, zed - b) < q + more)

// One card of a picture cut two by two, held out from `o` along `d` and folded over its middle, so it hangs like a bough
// and never shows as a flat sheet. `lie` is the way its upper face looks.
export function shelf(s: Soup, o: P3, d: P3, lie: P3, long: number, wide: number, droop: number, cell: P2, n: P3, tone: P3 = UP) {
  let e = cross(d, lie)
  e = Math.hypot(...e) < 0.15 ? unit(cross(d, [0.3, 0.2, 1])) : unit(e)
  const up = unit(cross(e, d))
  const at = (x: number, k: number): P3 => add(add(add(o, e, x * wide * 0.5), d, k * long), up, -droop * long * k * k)
  const uv = (x: number, k: number): P2 => [cell[0] + 0.25 + x * 0.246, cell[1] + 0.004 + k * 0.492]
  for (const [k0, k1] of [[0, 0.5], [0.5, 1]])
    for (const [x, k] of [[-1, k0], [1, k0], [1, k1], [-1, k0], [1, k1], [-1, k1]]) s.vertex(at(x, k), n, uv(x, k), tone)
}
const FANS: P2[] = [[0, 0.5], [0.5, 0.5], [0, 0]]
const CLUMP: P2 = [0.5, 0]
const QUADS: P2[] = [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]]

// ── Trees ────────────────────────────────────────────────────────────────────
export const woodTree = defineBuilder(
  z
    .object({
      as: held,
      height: size(40).default(16),
      // `fork` parts into two or three leaders low down, `column` runs straight up into the roof of the wood, and `pale` is
      // a slim grey ash or birch.
      form: z.enum(["fork", "column", "pale"]).default("fork"),
      detail: num(0, 3).optional(),
      // Where it is looked at from, [x, z]: how finely it is drawn follows from the nearest.
      eyes: z.array(vec2).max(12).default([]),
      girth: size(3).optional(),
      // Its trunk against the usual for its height.
      stout: num(0.3, 4).default(1),
      tall: num(0.4, 2).default(1.15),
      // How far up it parts, 0 to 1, and how many boughs hang below that.
      fork: num(0.1, 0.8).optional(),
      low: z.number().int().min(0).max(12).default(0),
      leafy: num(0, 3).default(1),
      // World circles [x, z, r] no leaf hangs under `clear` metres in.
      open: z.array(ring).max(60).default([]), clear: num(2, 20).default(4),
      great: z.boolean().default(false),
      // How much of a great tree its moss has taken.
      moss: num(0, 1).default(1),
      // How deep the long furrows between its plates run, for one seen from an arm's length.
      ridge: num(0, 1).default(0),
      // The way to the sun. Along the same rays in every tree the leaf is drawn but throws no shadow, so whole beams come
      // through a full wood and fall as pools of light. `glade` is the share of them left open.
      sun: z.tuple([num(-1, 1), num(-1, 1), num(-1, 1)]).optional(), glade: num(0, 1).default(0.45),
      // Rings where someone stands, kept clear of its roots.
      still: z.array(ring).max(20).default([]),
      // Where the sun has to land, [x, y, z, r]. Along those rays only the odd spray of leaf throws a shadow, for the dapple.
      pools: z.array(z.tuple([num(-60, 60), num(-2, 20), num(-60, 60), num(0, 12)])).max(12).default([]),
    })
    .strict(),
  (ctx, p) => {
    hold(ctx, p.as && { ...p.as, height: p.height })
    const r = ctx.rand.fork("greenwood")
    const n3 = noise3(r.fork("noise"))
    const here = new THREE.Vector3().setFromMatrixPosition(ctx.frame)
    const away = p.eyes.length ? Math.min(...p.eyes.map(([x, zed]) => Math.hypot(x - here.x, zed - here.z))) : 12
    const level = Math.round(p.detail ?? (away < 10 ? 3 : away < 20 ? 2 : away < 36 ? 1 : 0))
    const y = new Yard({ ...ctx, rand: r })
    const soft = new Yard({ ...seen(ctx), rand: r })
    const [column, pale] = [p.form === "column", p.form === "pale"]
    const H = p.height * p.tall * (column ? 1.12 : 1)
    const R = (p.girth ?? p.height * (pale ? 0.012 : column ? 0.024 : 0.03) * r(0.82, 1.2)) * p.stout
    const bark = pale ? "greenPale" : "greenBark"
    const tile: P2 = pale ? [0.8, 0.8] : p.stout > 1 ? [0.95 * p.stout ** 0.5, 1.8 * p.stout ** 0.5] : [0.95, 1.1]
    const part = H * (p.fork ?? (column ? r(0.5, 0.62) : pale ? r(0.3, 0.42) : r(0.27, 0.37)))
    const [la, lean] = [r(0, TAU), H * r(0.004, column ? 0.012 : 0.035)]
    const mid = (h: number): P3 => {
      const k = clamp(h / H)
      const bend = ss(0.5, H * 0.35, h) * R * (column ? 0.5 : 1.2)
      return [Math.cos(la) * lean * k * 2 + (n3(h * 0.3, 3.1, 7.7) - 0.5) * bend, h, Math.sin(la) * lean * k * 2 + (n3(8.8, h * 0.3, 1.3) - 0.5) * bend]
    }
    const spurs = p.great ? 8 : Math.round(r(4, 7))
    const fins = Array.from({ length: spurs }, (_, i) => ({ a: (i / spurs) * TAU + r(-0.35, 0.35), out: r(0.5, 1) * (pale ? 0.35 : p.great ? 1.25 : 0.95), up: R * r(2, 4) * (p.great ? 1.7 : 1) }))
    // On a furrowed tree each fin is a bundle of folds, that part as they come down.
    const folds = (a: number, h: number) => { const w = 0.3 * (n3(Math.cos(a) * 3 + 31, h * 0.5, Math.sin(a) * 3) - 0.5); return (1 - Math.abs(n3(Math.cos(a + w) * 7 + 41, h * 0.12, Math.sin(a + w) * 7) * 2 - 1)) ** 2 }
    // Long plates of bark with deep cracks between them, 1 in the crack.
    const furrow = (a: number, h: number) => (1 - Math.abs(n3(Math.cos(a) * 26 + 5, h * 0.8, Math.sin(a) * 26) * 2 - 1)) ** 4
    // Long ropes of bark that part and join again, 1 in the cleft between them.
    const cleft = (a: number, h: number) => { const w = 0.12 * (n3(Math.cos(a) * 5, h * 0.9, Math.sin(a) * 5) - 0.5); return (1 - Math.abs(n3(Math.cos(a + w) * 15 + 21, h * 0.24, Math.sin(a + w) * 15) * 2 - 1)) ** 2.6 }
    const girth = (a: number, h: number) => {
      let q = R * (1 - (column ? 0.42 : 0.24) * clamp(h / part))
      if (!pale && level > 1) q *= 1 - 0.12 * (1 - Math.abs(n3(Math.cos(a) * 3.2 + 9, h * 0.2, Math.sin(a) * 3.2) * 2 - 1)) ** 2
      q *= 1 + (n3(Math.cos(a) * 1.4 + 4, h * 0.6, Math.sin(a) * 1.4) - 0.5) * (p.great ? 0.24 : 0.14) + (pale ? 0.15 : 0.4) * Math.exp(-Math.max(0, h) / (R * 1.4))
      for (const f of fins) {
        const d = Math.atan2(Math.sin(a - f.a), Math.cos(a - f.a)) / lerp(0.24, 0.44, clamp(h / f.up))
        if (Math.abs(d) < 3) q += R * Math.exp(-d * d) * f.out * (1 - clamp(h / f.up)) ** 2.3
      }
      if (p.ridge) q *= 1 - p.ridge * clamp((q / R - 1.25) / 1.6) * (0.36 * folds(a, h) + 0.16 * (n3(Math.cos(a) * 2 + 51, h * 1.1, Math.sin(a) * 2) - 0.5))
      if (p.ridge) q -= p.ridge * (0.15 * cleft(a, h) + 0.022 * n3(Math.cos(a) * 30, h * 2.6, Math.sin(a) * 30))
      if (p.great) q *= 1 - 0.045 * furrow(a, h)
      // A stout one is fluted from its foot to its crown.
      if (p.stout > 1) q *= 1 - 0.17 * folds(a, h) * lerp(1.3, 0.7, clamp(h / 8))
      if (level > 2 && !pale) q *= 1 - (p.great ? 0.085 : 0.05) * (1 - Math.abs(n3(Math.cos(a) * 11 + 5, h * 0.55, Math.sin(a) * 11) * 2 - 1)) ** 3
      // It swells where it parts.
      return q * (1 + (column ? -0.3 * ss(part - R * 1.6, part, h) : 0.2 * ss(part * 0.75, part, h)))
    }
    const wet = r(0, TAU)
    const cast = r(0.72, 1.1)
    const mossy = (a: number, h: number, up: number) => clamp(Math.max(ss(0.1, 0.6, up) * 1.1, (0.35 + 0.65 * Math.cos(a - wet)) * (1 - ss(p.great ? 1 : 0.6, p.great ? 6 : 3, h)) * (p.great ? 1.5 : 1.4), p.great ? 1.5 * (1 - ss(0.1, 1.1, h)) : 0) * p.moss * ss(p.great ? 0.47 : 0.36, p.great ? 0.62 : 0.62, n3(Math.cos(a) * 2.2 + 13, h * 1.1, Math.sin(a) * 2.2) * (p.great ? 0.45 : 0.75) + n3(Math.cos(a) * 9 + 3, h * 3.4, Math.sin(a) * 9) * (p.great ? 0.35 : 0.25) + (p.great ? n3(Math.cos(a) * 24, h * 7, Math.sin(a) * 24) * 0.2 : 0)))
    const shade = (a: number, h: number, n: P3): P3 => {
      const m = mossy(a, h, n[1])
      const g = cast * (p.great ? (1 - 0.5 * furrow(a, h)) * lerp(0.75, 1.25, n3(Math.cos(a) * 7 + 3, h * 0.5, Math.sin(a) * 7)) : 1) * (p.ridge ? (1.12 - 0.86 * p.ridge * cleft(a, h) ** 0.7) * (1 - 0.5 * p.ridge * folds(a, h) * (1 - clamp(h / (R * 5)))) : 1) * lerp(0.62, 1, ss(-0.05, R * 1.6, h)) * (0.86 + 0.3 * n3(Math.cos(a) * 4, h * 1.3, Math.sin(a) * 4))
      const flute = p.stout > 1 ? 1.1 - 0.62 * folds(a, h) : 1
      const lich = ss(0.62, 0.78, n3(Math.cos(a) * 5 + 2, h * 1.9, Math.sin(a) * 5)) * (1 - m) * 0.35
      return mul([lerp(g + lich, 0.62, m), lerp(g + lich, 0.78, m), lerp(g + lich * 0.8, 0.26, m)], flute)
    }
    const [sides, rows] = p.ridge ? [360, 132] : p.great ? [176, 96] : ((p.stout > 1 ? [[9, 5], [22, 10], [34, 18], [48, 34]] : [[5, 4], [8, 8], [14, 16], [40, 34]]) as P2[])[level]
    const wraps = (g: number) => Math.max(1, Math.round((TAU * g) / tile[0]))
    skin(y, bark, sides, rows, { at: (t) => mid(lerp(-0.4, part, t)), r: (a, t) => girth(a, lerp(-0.4, part, t)), colour: (a, t, q) => shade(a, lerp(-0.4, part, t), q), tile, round: wraps(R) * (p.ridge ? 2 : 1), fit: p.ridge > 0 }, (k) => k ** 1.5)
    const limb = (pts: P3[], r0: number, r1: number, fine: number, stuff = bark) => {
      const at = through(pts)
      const phase = r(0, 9)
      if (fine >= 0) skin(y, stuff, [3, 5, 8, 14][fine], [2, 4, 8, 14][fine], {
        at, tile, round: wraps(r0), r: (a, t) => lerp(r0, r1, t ** 0.85) * (fine > 1 ? 1 + (n3(Math.cos(a) + phase, t * 5, Math.sin(a)) - 0.5) * 0.22 : 1),
        colour: (_, t, q) => { const m = ss(0.3, 0.9, q[1]) * 0.7 * ss(0.35, 0.6, n3(t * 6, phase, 2)); const g = cast * 0.92; return [lerp(g, 0.6, m), lerp(g, 0.76, m), lerp(g, 0.28, m)] },
      })
      return at
    }
    // Roots run on over the ground from the fins and dive.
    if (level > 1 && !pale) for (const f of fins) {
      if (f.out < 0.55) continue
      const [L, thick, w] = [R * r(1.2, 2.6) * (p.great ? 1.5 : 1), R * r(0.17, 0.27) * (p.great ? 1.35 : 1), r(-0.3, 0.3)]
      const at = (d: number, h: number, t = 0): P3 => [Math.cos(f.a + t) * d, h, Math.sin(f.a + t) * d]
      const from = R * (1.05 + f.out * 0.55)
      if (p.still.length && [0.3, 0.65, 1].some((k) => { const w = new THREE.Vector3(...at(from + L * k, 0)).applyMatrix4(ctx.frame); return within(p.still, w.x, w.z, thick + 0.1) })) continue
      limb([at(from * 0.5, thick * (p.great ? 2.6 : 1.6)), at(from, thick * (p.great ? 1 : 0.6)), at(from + L * 0.4, thick * 0.6, w * 0.4), at(from + L * 0.75, thick * 0.3, w * 0.8), at(from + L, -thick, w)], thick, thick * 0.3, p.great ? 2 : 1)
    }

    const world = (q: P3) => new THREE.Vector3(...q).applyMatrix4(ctx.frame)
    const shut = (q: P3, more: number) => { if (!p.open.length) return false; const w = world(q); return w.y < p.clear + more * 0.4 && within(p.open, w.x, w.z, more) }
    const toSun = p.sun && unit(p.sun as P3)
    const [s1, s2] = toSun ? [unit(cross(UP, toSun)), unit(cross(toSun, unit(cross(UP, toSun))))] : [UP, UP]
    const pooled = (q: P3) => {
      if (!toSun) return false
      const w = world(q)
      return p.pools.some(([x, h, zed, reach]) => {
        const from: P3 = [w.x - x, w.y - h, w.z - zed]
        const up = from[0] * toSun[0] + from[1] * toSun[1] + from[2] * toSun[2]
        return up > 0 && Math.hypot(...add(from, toSun, -up)) < reach
      })
    }
    const beam = (q: P3) => {
      if (!toSun) return false
      if (pooled(q)) return r() > 0.04
      const w = world(q)
      const [a, b] = [w.x * s1[0] + w.z * s1[2], w.x * s2[0] + w.y * s2[1] + w.z * s2[2]]
      // Broad gaps in the roof of the wood, with small sprays left standing in them.
      return lump(a * 0.62 + 40, b * 0.62 + 40) > 1 - p.glade && lump(a * 1.9 + 90, b * 1.9 + 70) > 0.3
    }
    const heart: P3 = add(mid(part), UP, (H - part) * 0.45)
    const long = [2.7, 1.9, 1.4, 1.12][level] * (pale ? 0.8 : 1)
    const many = [3, 6, 11, 17][level] * p.leafy
    const dim = r(0.05, 0.3)
    // A bough and what it carries: leaf in flat fans to either side, lower and longer toward its end.
    const bough = (o: P3, a: number, L: number, rise: number, r0: number, thin: number) => {
      const q = (d: number, h: number, t = 0): P3 => [o[0] + Math.cos(a + t) * L * d, o[1] + L * h, o[2] + Math.sin(a + t) * L * d]
      const w = r(-0.35, 0.35)
      // A bough that could carry no leaf is not there at all.
      if (shut(q(0.75, rise, w), 0.3)) return
      const at = limb([o, q(0.3, rise * 0.55, w * 0.2), q(0.65, rise * 0.95, w * 0.6), q(1, rise * 0.9, w)], r0, r0 * 0.14, level - thin, !pale && beam(q(0.6, rise)) ? "greenTwig" : bark)
      const m = Math.max(2, Math.round(many * clamp(L / 3.4, 0.6, 1.6)))
      for (let i = 0; i < m; i++) {
        const t = lerp(0.22, 1, (i + r(0, 0.8)) / m)
        const side = i % 2 ? 1 : -1
        const b = a + w * t + side * r(0.35, 1.25) * (1.15 - t * 0.7)
        const c = add(at(t), [r(-0.6, 0.6), r(-0.7, 0.6), r(-0.6, 0.6)], long * 0.55)
        const S = long * r(0.8, 1.2)
        if (shut(c, S * 0.7)) continue
        const lit = beam(c)
        // Sprays hang, their faces turned out as much as up, so they show to someone on the ground.
        const d = unit([Math.cos(b), r(-0.85, 0.05), Math.sin(b)])
        const lie = unit([Math.cos(b) * 0.55 + r(-0.55, 0.55), 1, Math.sin(b) * 0.55 + r(-0.55, 0.55)])
        const out = unit(add(c, heart, -1))
        // Deep in the crown it is dusk, and the outer sprays take the light.
        const g = lerp(0.42, 1.14, ss(0.12, 0.62, Math.hypot(...add(c, heart, -1)) / (H * 0.36))) * r(0.78, 1.18)
        const tone: P3 = [g * r(0.88, 1.12), g, g * r(0.7, 1.05)]
        const n = unit(add(add(mul(out, 0.55), UP, 0.75), lie, 0.4))
        const under = c[1] < heart[1] && r() < 0.35
        shelf(soft.of(level < 1 ? "greenFar" : lit ? "greenLeafLit" : under || r() < dim ? "greenLeafDark" : "greenLeaf"), c, d, lie, S, S * 0.98, r(0.08, 0.34), FANS[Math.floor(r(0, 2.99))], n, tone)
        // A round clump stands up through the shelf here and there, so it holds from the side too.
        if (r() < (level > 1 ? 0.46 : 0.7)) {
          const f = unit([r(-1, 1), r(-0.1, 0.5), r(-1, 1)])
          const e = unit(cross(UP, f))
          shelf(soft.of(level < 1 ? "greenFar" : lit ? "greenLeafLit" : r() < 0.4 ? "greenLeafDark" : "greenLeaf"), add(add(c, d, S * 0.4), UP, -S * 0.4), unit(cross(f, e)), f, S * 0.86, S * 0.86, 0.1, CLUMP, n, mul(tone, 0.86))
        }
      }
    }
    // The leaders, and the boughs off them.
    const n = column ? 1 : p.great ? 3 : r() < 0.6 ? 2 : 3
    const a0 = r(0, TAU)
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU + r(-0.35, 0.35)
      const spread = H * (column ? 0.015 : pale ? r(0.05, 0.1) : p.great ? r(0.2, 0.27) : r(0.13, 0.22))
      const top = H * r(0.88, 0.99) - part
      const at0 = (d: number, h: number, t = 0): P3 => add(mid(part), [Math.cos(a + t) * spread * d, top * h, Math.sin(a + t) * spread * d])
      const w = r(-0.4, 0.4)
      const r0 = R * (column ? 0.62 : n > 2 ? 0.58 : 0.66)
      const at = limb([add(mid(part - R * 1.5), [Math.cos(a), 0, Math.sin(a)], R * (column ? 0 : 0.22)), at0(0.18, 0.1), at0(0.5, 0.36, w * 0.4), at0(0.82, 0.68, w), at0(1, 1, w * 0.7)], r0, r0 * 0.12, level, !pale && !p.great && pooled(at0(0.5, 0.36, w * 0.4)) ? "greenTwig" : bark)
      const k = Math.round([3, 4, 6, 8][level] * (column ? 1.7 : pale ? 0.75 : 1))
      for (let j = 0; j < k; j++) {
        const t = lerp(column ? 0.12 : 0.24, 0.99, (j + r(0.1, 0.8)) / k)
        const L = H * r(0.13, 0.21) * (1.18 - t * 0.6) * (pale ? 0.7 : column ? 1.1 : 1)
        bough(at(t), a + (j % 2 ? 1 : -1) * r(0.3, 1.9) + (column ? j * 2.4 : 0), L, r(0.16, 0.55), r0 * lerp(0.42, 0.16, t), 1)
      }
    }
    for (let i = 0; i < p.low; i++) {
      const h = lerp(Math.max(2.1, part * 0.4), part * 0.96, (i + r(0, 0.8)) / p.low)
      bough(mid(h), a0 + 1 + i * 2.39996, H * r(0.15, 0.23), r(0.02, 0.25), R * r(0.16, 0.24), 1)
    }

    // Moss is a second skin on a great tree: it rises out of the bark where the damp holds, thickest on the roots.
    if (p.great && p.moss > 0) {
      const rough = (a: number, h: number) => 0.5 + 0.6 * n3(Math.cos(a) * 14 + 2, h * 5, Math.sin(a) * 14) + 0.5 * n3(Math.cos(a) * 34 + 2, h * 13, Math.sin(a) * 34)
      const over = (a: number, h: number) => girth(a, h) + (mossy(a, h, 0.12) - 0.5) * 0.07 * rough(a, h) * (1 - 0.7 * furrow(a, h))
      skin(y, "oathMoss", 144, 84, { at: (t) => mid(lerp(-0.3, 4.2, t)), r: (a, t) => over(a, lerp(-0.3, 4.2, t)), tile: [0.62, 0.62], round: Math.max(1, Math.round((TAU * R) / 0.62)), colour: (a, t) => { const h = lerp(-0.3, 4.2, t); const g = (0.5 + 0.75 * n3(Math.cos(a) * 9, h * 4 + 60, Math.sin(a) * 9)) * lerp(0.5, 1.05, ss(0, 0.5, h)); return [g * 1.05, g, g * 0.62] } }, (k) => k ** 1.4)
      for (let i = 0, left = p.moss < 1 ? 0 : 5200; i < 26000 && left; i++) {
        const [a, h] = [r(0, TAU), 3.6 * r() ** 1.8]
        if (mossy(a, h, 0.12) < 0.55) continue
        left--
        const [c, g, L] = [mid(h), over(a, h) - 0.003, r(0.008, 0.02)]
        const o: P3 = [c[0] + Math.cos(a) * g, h, c[2] + Math.sin(a) * g]
        const n = unit([Math.cos(a), 0.5, Math.sin(a)])
        const tip = add(add(o, n, L), [r(-0.5, 0.5), r(-0.6, 0.5), r(-0.5, 0.5)], L)
        const [e, tone] = [[-Math.sin(a), 0, Math.cos(a)] as P3, clamp(r(0.05, 0.95))]
        for (const [q, k] of [[add(o, e, -0.006), 0.2], [add(o, e, 0.006), 0.2], [tip, 0.8]] as [P3, number][]) soft.of("greenMoss").vertex(q, n, [tone, k], [1, 1, 1])
      }
    }
    y.pour()
    soft.pour()
  }
)

// ── Undergrowth ──────────────────────────────────────────────────────────────
// A dense, glossy bush: sprigs set all over a low dome with a dark heart, so nothing shows through it.
export const woodShrub = defineBuilder(z.object({ as: held, size: size(6).default(1.2), tall: num(0.3, 2).default(0.86), eyes: z.array(vec2).max(12).default([]), full: num(0.2, 3).default(1),
  // For the many in a wide view: one well off is a few broad sprigs.
  spare: z.boolean().default(false) }).strict(), (ctx, p) => {
  hold(ctx, p.as && { ...p.as, size: p.size })
  const r = ctx.rand.fork("wood-shrub")
  const n3 = noise3(r.fork("n"))
  const y = new Yard({ ...seen(ctx), rand: r })
  const here = new THREE.Vector3().setFromMatrixPosition(ctx.frame)
  const away = p.eyes.length ? Math.min(...p.eyes.map(([x, zed]) => Math.hypot(x - here.x, zed - here.z))) : 8
  const fine = clamp(1.25 - away / 22, 0.22, 1)
  const S = p.size * 0.62
  const far = p.spare && away > 20
  const count = Math.round(lerp(26, 230, fine) * clamp(p.size, 0.7, 1.8) * p.full * (far ? 0.55 : 1))
  const lob = (a: number, h: number) => 0.62 + 0.76 * n3(Math.cos(a) * 1.5 + 3, h * 2.1, Math.sin(a) * 1.5)
  y.of("greenHeart").sheet(far ? 7 : 12, far ? 2 : 5, (u, v) => { const [a, f] = [-u * TAU, v * Math.PI * 0.5]; const g = S * lob(a, Math.sin(f)) * 0.72; return [Math.cos(a) * Math.cos(f) * g, Math.sin(f) * g * p.tall * 1.05 - 0.05, Math.sin(a) * Math.cos(f) * g] }, (u, v) => [u, v], () => UP)
  const long = S * lerp(0.95, 0.46, fine) * (far ? 1.3 : 1)
  for (let i = 0; i < count; i++) {
    const [a, h] = [i * 2.39996 + r(-0.3, 0.3), ((i + r()) / count) ** 0.85]
    const w = Math.sqrt(Math.max(0, 1 - h * h))
    const out: P3 = [Math.cos(a) * w, h, Math.sin(a) * w]
    const g = S * lob(a, h) * r(0.58, 0.88)
    const o: P3 = [out[0] * g, h * g * p.tall * 1.12 + 0.02, out[2] * g]
    // Most sprigs lie along the dome with their faces out, so it closes over. The rest stand out of it and break its edge.
    const flat = r() < 0.68
    const along = unit(cross(out, [0.02, 1, 0.01]))
    const d = flat ? unit(add(add(add(mul(out, 0.42), cross(along, out), r(0.4, 1)), along, r(-0.8, 0.8)), UP, 0.2)) : unit(add(add(out, UP, 0.5), [r(-0.5, 0.5), r(-0.3, 0.4), r(-0.5, 0.5)]))
    const deep = n3(Math.cos(a) * 3 + 8, h * 4, Math.sin(a) * 3)
    const s = y.of(h < 0.22 || deep < 0.38 ? "greenBushDark" : "greenBush")
    const L = long * r(0.75, 1.2)
    shelf(s, add(o, d, -L * (flat ? 0.42 : 0.15)), d, unit(add(out, [r(-0.6, 0.6), r(-0.2, 0.6), r(-0.6, 0.6)], flat ? 0.5 : 1)), L, L * 0.98, r(-0.06, 0.2), QUADS[Math.floor(r(0, 3.99))], unit(add(out, UP, 0.55)), grey(lerp(0.62, 1.1, clamp(h * 0.7 + deep * 0.5)) * r(0.85, 1.12)))
  }
  y.pour()
})

// Fronds off one crown, each a strip of the picture that rises, arches and hangs.
export function bracken(s: Soup, r: Rand, o: P3, L: number, count: number, parts = 5) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + r(-0.35, 0.35)
    const [d, e]: [P3, P3] = [[Math.cos(a), 0, Math.sin(a)], [-Math.sin(a), 0, Math.cos(a)]]
    const [l, rise, turn] = [L * r(0.72, 1.15), r(0.5, 0.95), r(-0.35, 0.35)]
    const k = Math.floor(r(0, 3.99)) * 0.25
    const at = (t: number): P3 => add(add(add(o, d, l * (0.3 * t + 0.62 * t * t)), UP, l * rise * (1.6 * t - 1.12 * t * t)), e, turn * l * t * t * 0.3)
    const tone = grey(r(0.72, 1.12))
    const w = l * 0.14
    for (let j = 0; j < parts; j++) {
      const [t0, t1] = [j / parts, (j + 1) / parts]
      const [a0, a1] = [at(t0), at(t1)]
      const n = unit(add(UP, d, 0.4))
      for (const [q, x, t] of [[a0, -1, t0], [a0, 1, t0], [a1, 1, t1], [a0, -1, t0], [a1, 1, t1], [a1, -1, t1]] as [P3, number, number][]) s.vertex(add(add(q, e, x * w), UP, -Math.abs(x) * w * 0.12), n, [k + 0.125 + x * 0.12, 0.005 + t * 0.99], tone)
    }
  }
}

// ── The floor ────────────────────────────────────────────────────────────────
export const woodFloor = defineBuilder(
  z
    .object({
      area: z.tuple([num(-200, 0), num(-200, 0), num(0, 200), num(0, 200)]),
      path: z.array(vec2).min(2).max(32), width: size(4).default(1.45),
      // Rings [x, z, r]: kept level for those who stand there, kept low, and foot of a wall or a rock, where growth gathers.
      level: z.array(ring).max(60).default([]), open: z.array(ring).max(60).default([]), feet: z.array(ring).max(60).default([]),
      // Where the turf gives way to leaf mould, and tall grass gone to seed.
      worn: z.array(ring).max(40).default([]), tall: z.array(ring).max(40).default([]),
      // Bracken set by hand, [x, z, length].
      fern: z.array(ring).max(80).default([]),
      sward: z.number().int().min(0).max(80000).default(80000), blades: z.number().int().min(0).max(20000).default(3000), ferns: z.number().int().min(0).max(1200).default(330), leaves: z.number().int().min(0).max(20000).default(3600),
    })
    .strict(),
  (ctx, p) => {
    const r = ctx.rand
    const [nA, nB] = [noise3(r.fork("a")), noise3(r.fork("b"))]
    const y = new Yard(ctx)
    const soft = new Yard({ ...seen(ctx), rand: r })
    const path = p.path as P2[]
    const [x0, z0, x1, z1] = p.area
    const calm = (x: number, zed: number) => { let k = 1; for (const [a, b, q] of p.level) k = Math.min(k, ss(q, q + 1.8, Math.hypot(x - a, zed - b))); return k }
    const height = (x: number, zed: number) => {
      const swell = (nA(x * 0.17, 1, zed * 0.17) - 0.5) * 0.44 + (nA(x * 0.62, 5, zed * 0.62) - 0.5) * 0.16 + (nB(x * 2.1, 3, zed * 2.1) - 0.5) * 0.045
      const d = offTrail(path, x, zed)
      return Math.max(-0.06, swell + 0.03) * lerp(0.1, 1, Math.min(calm(x, zed), ss(0.7, 3.4, d))) + 0.05 * ss(p.width * 0.42, p.width * 0.66, d) - 0.05
    }
    // How much leaf mould shows through the turf, 0 to 1: along the slabs, about the trunks, and in drifts further off.
    const bare = (x: number, zed: number) => {
      let k = ss(0.5, 0.68, nA(x * 0.24 + 7, 9, zed * 0.24) * 0.62 + nB(x * 1.3, 2, zed * 1.3) * 0.38) * lerp(0.75, 1, ss(8, 20, Math.hypot(x, zed - 2)))
      const d = offTrail(path, x, zed)
      k = Math.max(k, 1 - ss(p.width * 0.5, p.width * 0.78, d + (nB(x * 2.2, 6, zed * 2.2) - 0.5) * 0.7))
      for (const [a, b, q] of p.worn) k = Math.max(k, 1 - ss(q * 0.6, q, Math.hypot(x - a, zed - b) + (nB(x * 1.7, 16, zed * 1.7) - 0.5) * 0.8))
      return k
    }
    // Pools of sun on the ground beyond where the shadows are cast, painted in.
    const pools = (x: number, zed: number) => { const far = lerp(0.5, 1, ss(17, 24, Math.max(Math.abs(x), Math.abs(zed + 2)))); return lerp(1, 0.46 + 0.84 * ss(0.52, 0.64, nA(x * 0.42, 40, zed * 0.42) * 0.7 + nB(x * 1.2, 41, zed * 1.2) * 0.3), far) }

    const step = 0.3
    const [nx, nz] = [Math.round((x1 - x0) / step), Math.round((z1 - z0) / step)]
    const w = nx + 1
    const [jx, jz] = [0, 1].map(() => { const q = r.fork("shake"); return Float32Array.from({ length: w * (nz + 1) }, () => q(-0.32, 0.32) * step) })
    const gx = (i: number, j: number) => lerp(x0, x1, i / nx) + jx[j * w + i]
    const gz = (i: number, j: number) => lerp(z0, z1, j / nz) + jz[j * w + i]
    const base = new Float32Array(w * (nz + 1))
    const over = new Float32Array(w * (nz + 1))
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const [x, zed, k] = [gx(i, j), gz(i, j), j * w + i]; base[k] = height(x, zed); over[k] = (0.52 - bare(x, zed)) * 0.05 }
    const pave = (name: string, sign: number, tile: number, tone: (x: number, zed: number) => P3) => {
      const s = y.of(name)
      const H = (i: number, j: number) => { const k = clamp(j, 0, nz) * w + clamp(i, 0, nx); return base[k] + sign * over[k] }
      const cell = (i: number, j: number) => {
        const [x, zed] = [gx(i, j), gz(i, j)]
        const edge = ss(0, 2, Math.min(x - x0, x1 - x, zed - z0, z1 - zed))
        return { p: [x, lerp(-0.12, H(i, j), edge), zed] as P3, n: unit([H(i - 1, j) - H(i + 1, j), step * 2, H(i, j - 1) - H(i, j + 1)]), t: [x / tile, zed / tile] as P2, c: tone(x, zed) }
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        if ([j * w + i, j * w + i + 1, (j + 1) * w + i, (j + 1) * w + i + 1].every((k) => sign * over[k] < -0.004)) continue
        const q = [cell(i, j), cell(i, j + 1), cell(i + 1, j + 1), cell(i + 1, j)]
        for (const k of [0, 1, 2, 0, 2, 3]) s.vertex(q[k].p, q[k].n, q[k].t, q[k].c)
      }
    }
    const patch = (x: number, zed: number) => (0.72 + 0.5 * nB(x * 0.7, 4, zed * 0.7)) * pools(x, zed)
    pave("greenSward", 1, 1.5, (x, zed) => { const g = patch(x, zed); return [g * 0.94, g, g * 0.7] })
    pave("greenMould", -1, 1.6, (x, zed) => mul([1, 0.92, 0.8], patch(x, zed)))
    // Beyond it, the same ground run out plain under the far trunks.
    for (let x = -112; x < 112; x += 4) for (let zed = -112; zed < 100; zed += 4) {
      if (x >= x0 + 1 && x + 4 <= x1 - 1 && zed >= z0 + 1 && zed + 4 <= z1 - 1) continue
      const n = Math.hypot(x, zed) < 56 ? 3 : 1
      const c = 4 / n
      const s = y.of("greenSward")
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const [u, v] = [x + i * c, zed + j * c]
        const q: P3[] = [[u, 0, v], [u, 0, v + c], [u + c, 0, v + c], [u + c, 0, v]].map(([a, , b]) => [a, -0.13 + (nA(a * 0.06, 62, b * 0.06) - 0.5) * 0.5 * ss(26, 40, Math.max(Math.abs(a), Math.abs(b))), b])
        const t = q.map((k) => { const g = patch(k[0], k[2]); return [g * 0.94, g, g * 0.66] as P3 })
        for (const k of [0, 1, 2, 0, 2, 3]) s.vertex(q[k], UP, [q[k][0] / 2.2, q[k][2] / 2.2], t[k])
      }
    }

    // The path: slabs laid across it in rows, one or two to a row, each fitted to its neighbours and worn at the edges.
    const runs = path.slice(1).map((b, i) => Math.hypot(b[0] - path[i][0], b[1] - path[i][1]))
    const total = runs.reduce((a, b) => a + b, 0)
    const on = (s: number, o: number): P2 => {
      let [i, q] = [0, clamp(s, 0, total - 1e-3)]
      while (q > runs[i]) q -= runs[i++]
      const [a, b] = [path[i], path[i + 1]]
      const [ux, uz] = [(b[0] - a[0]) / runs[i], (b[1] - a[1]) / runs[i]]
      return [a[0] + ux * q - uz * o, a[1] + uz * q + ux * o]
    }
    const slabs: { c: P2; r: number; rim: P2[] }[] = []
    {
      const W = p.width / 2
      let [s, last] = [0.1, [0, 0, 0]]
      while (s < total - 0.2) {
        const deep = r(0.5, 0.98)
        const next = [r(-0.09, 0.09), r(-0.09, 0.09), r(-0.09, 0.09)]
        const cuts = r() < 0.3 ? [-W * r(0.86, 1.08), W * r(0.86, 1.08)] : [-W * r(0.88, 1.14), r(-0.42, 0.42) * W, W * r(0.88, 1.14)]
        for (let i = 0; i + 1 < cuts.length; i++) {
          const g = 0.014
          const [l0, l1] = [cuts[i] + (i ? g : 0), cuts[i + 1] - (i + 2 < cuts.length ? g : 0)]
          const [near, far] = [(o: number) => s + g + last[Math.round(clamp((o + W) / W, 0, 2))], (o: number) => s + deep - g + next[Math.round(clamp((o + W) / W, 0, 2))]]
          const skew = r(-0.07, 0.07)
          const m = (l0 + l1) / 2
          const raw: P2[] = [[near(l0) + r(-0.03, 0.03), l0 + r(0, 0.05)], [near(m) + r(-0.03, 0.03), m], [near(l1) + r(-0.03, 0.03), l1 - r(0, 0.05)], [s + deep * 0.5, l1 + r(-0.05, 0.03)], [far(l1) + r(-0.03, 0.03), l1 + skew - r(0, 0.05)], [far(m), m + skew], [far(l0) + r(-0.03, 0.03), l0 + skew + r(0, 0.05)], [s + deep * 0.5, l0 + r(-0.03, 0.05)]]
          // Corners knocked off.
          let rim = raw
          for (let k = 0; k < 2; k++) rim = rim.flatMap((a, q) => { const b = rim[(q + 1) % rim.length]; return [[lerp(a[0], b[0], 0.13), lerp(a[1], b[1], 0.13)], [lerp(a[0], b[0], 0.87), lerp(a[1], b[1], 0.87)]] as P2[] })
          const out = rim.map(([a, b]) => { const q = on(a, b); return [q[0] + (nB(q[0] * 7, 80, q[1] * 7) - 0.5) * 0.03, q[1] + (nB(q[0] * 7, 81, q[1] * 7) - 0.5) * 0.03] as P2 })
          const c: P2 = [out.reduce((a, q) => a + q[0], 0) / out.length, out.reduce((a, q) => a + q[1], 0) / out.length]
          slabs.push({ c, r: Math.max(...out.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1]))), rim: out })
        }
        last = next
        s += deep
      }
    }
    // 0 at a slab's middle and 1 at its edge.
    const onSlab = (x: number, zed: number) => {
      let best = 9
      for (const f of slabs) {
        const [dx, dz] = [x - f.c[0], zed - f.c[1]]
        const D = Math.hypot(dx, dz)
        if (D > f.r + 0.4) continue
        for (let i = 0; i < f.rim.length; i++) {
          const [a, b] = [f.rim[i], f.rim[(i + 1) % f.rim.length]]
          const [ax, az, ex, ez] = [a[0] - f.c[0], a[1] - f.c[1], b[0] - a[0], b[1] - a[1]]
          const den = dx * ez - dz * ex
          if (Math.abs(den) < 1e-9) continue
          const [t, u] = [(ax * ez - az * ex) / den, (ax * dz - az * dx) / den]
          if (t > 0 && u >= 0 && u <= 1) { best = Math.min(best, 1 / t); break }
        }
      }
      return best
    }
    for (const f of slabs) {
      const s = y.of("greenSlab")
      const m = f.rim.length
      const [tipX, tipZ, lift, tone, spin] = [r(-0.022, 0.022), r(-0.022, 0.022), r(0.046, 0.066), r(0.8, 1.14), r(0, TAU)]
      const cast: P3 = r() < 0.5 ? [1.06, 0.98, 0.86] : [0.96, 0.97, 0.94]
      const h0 = height(f.c[0], f.c[1])
      const ks = [0, 0.34, 0.66, 0.86, 0.95, 0.99, 1.005]
      const at = (i: number, j: number): P3 => {
        const k = ks[j]
        const [x, zed] = [lerp(f.c[0], f.rim[i % m][0], k), lerp(f.c[1], f.rim[i % m][1], k)]
        const worn = (nB(x * 2.6, 71, zed * 2.6) - 0.5) * 0.035 + (ss(0.46, 0.53, nB(x * 1.7, 72, zed * 1.7)) - 0.5) * 0.014 + (nB(x * 9, 73, zed * 9) - 0.5) * 0.008
        return [x, h0 + lift + (x - f.c[0]) * tipX + (zed - f.c[1]) * tipZ + worn - [0, 0, 0, 0.002, 0.009, 0.026, 0.1][j], zed]
      }
      const g = ks.map((_, j) => Array.from({ length: m + 1 }, (_, i) => at(i, j)))
      const put = (i: number, j: number) => {
        const q = g[j][i]
        let n = unit(cross(add(g[j][(i + 1) % m], g[j][(i + m - 1) % m], -1), add(g[Math.min(ks.length - 1, j + 1)][i], g[Math.max(0, j - 1)][i], -1)))
        if (j === 0 || !Number.isFinite(n[0])) n = UP
        if (n[1] < 0) n = mul(n, -1)
        const moss = ss(0.52, 0.72, nB(q[0] * 2 + 5, 74, q[2] * 2) * 0.7 + nB(q[0] * 7, 75, q[2] * 7) * 0.3 + (j > 3 ? 0.18 : 0)) * 0.8
        const k = tone * (0.78 + 0.44 * nB(q[0] * 1.4, 76, q[2] * 1.4)) * [1, 1, 1, 1, 0.92, 0.6, 0.4][j]
        const [c, d] = [Math.cos(spin), Math.sin(spin)]
        s.vertex(q, n, [(q[0] * c - q[2] * d + q[1] * 0.8) / 1.3 + f.c[0], (q[0] * d + q[2] * c + q[1] * 0.8) / 1.3], [lerp(k * cast[0], k * 0.62, moss), lerp(k * cast[1], k * 0.76, moss), lerp(k * cast[2], k * 0.3, moss)])
      }
      for (let j = 0; j + 1 < ks.length; j++) for (let i = 0; i < m; i++) { put(i, j); put(i + 1, j + 1); put(i + 1, j); put(i, j); put(i, j + 1); put(i + 1, j + 1) }
    }

    const foot = (x: number, zed: number) => { let k = 0; for (const [a, b, q] of p.feet) k = Math.max(k, 1 - ss(q, q + 0.7, Math.hypot(x - a, zed - b))); return k }
    const near = (reach: number): P2 => { const [a, q] = [r(0, TAU), r() ** 0.62 * reach]; return [clamp(Math.cos(a) * q - 0.5, x0, x1), clamp(Math.sin(a) * q + 4, z0, z1)] }
    // Turf: tufts of meadow grass on cards, lying over in drifts.
    for (let i = 0, tries = 0; i < p.sward && tries < p.sward * 5; tries++) {
      const [x, zed] = near(24)
      const thin = bare(x, zed)
      if (r() < thin * 1.15 - 0.05 || onSlab(x, zed) < 0.99) continue
      const by = foot(x, zed)
      if (ctx.blocked(x, zed) && by < 0.4) continue
      i++
      const drift = nA(x * 0.45 + 3, 12, zed * 0.45) * 0.6 + nB(x * 1.7, 13, zed * 1.7) * 0.4
      const low = within(p.level, x, zed) || within(p.open, x, zed)
      let L = lerp(0.17, 0.34, ss(0.36, 0.66, drift)) * r(0.7, 1.3) * (1 - thin * 0.35)
      L = low ? Math.min(L, 0.12) : Math.max(L, by * r(0.14, 0.32))
      const [a, W] = [r(0, TAU), L * r(1.05, 1.8)]
      const [c, d] = [Math.cos(a) * W * 0.5, Math.sin(a) * W * 0.5]
      const h = height(x, zed) - 0.015
      const off = nA(x * 0.28, 18, zed * 0.28) * 12 + r(-1.3, 1.3)
      const [lx, lz] = [Math.cos(off) * r(0.1, 0.8) * L, Math.sin(off) * r(0.1, 0.8) * L]
      const k0 = Math.floor(r(0, 3.99)) * 0.25
      const [u0, u1] = r() < 0.5 ? [k0 + 0.004, k0 + 0.246] : [k0 + 0.246, k0 + 0.004]
      const q: [P3, P2][] = [[[x - c, h, zed - d], [u0, 0.02]], [[x + c, h, zed + d], [u1, 0.02]], [[x + c + lx, h + L, zed + d + lz], [u1, 0.98]], [[x - c + lx, h + L, zed - d + lz], [u0, 0.98]]]
      const g = soft.of(drift + r(-0.25, 0.25) > 0.5 ? "greenTurf" : "greenTurfDark")
      const tone = grey(pools(x, zed))
      for (const k of [0, 1, 2, 0, 2, 3]) g.vertex(q[k][0], UP, q[k][1], tone)
    }
    // Tussocks of long blades over it.
    for (let i = 0, tries = 0; i < p.blades && tries < p.blades * 8; tries++) {
      const [x, zed] = near(15)
      if (r() < bare(x, zed) * 0.9 || onSlab(x, zed) < 1.02) continue
      const by = foot(x, zed)
      if (ctx.blocked(x, zed) && by < 0.4) continue
      const drift = nA(x * 0.45 + 3, 12, zed * 0.45) * 0.6 + nB(x * 1.7, 13, zed * 1.7) * 0.4
      if (drift < 0.42 && by < 0.3) continue
      i++
      const low = within(p.level, x, zed) || within(p.open, x, zed)
      let L = lerp(0.14, 0.4, ss(0.42, 0.68, drift)) * r(0.7, 1.25)
      L = low ? Math.min(L, 0.13) : Math.max(L, by * r(0.2, 0.42))
      const h = height(x, zed) - 0.02
      const tuft = r()
      for (let k = 0, m = Math.round(r(13, 24)); k < m; k++) blade(soft.of("greenBlade"), [x + r(-0.09, 0.09), h, zed + r(-0.09, 0.09)], r(0, TAU), L * r(0.5, 1.25), r(0.0036, 0.0062), r(0.25, 1.15), clamp(tuft + r(-0.2, 0.2)), L > 0.24 ? 3 : 2)
    }
    // Tall grass gone to seed.
    for (const [cx, cz, R] of p.tall) for (let i = 0, m = Math.round(4 + R * R * 13); i < m; i++) {
      const [a0, q0] = [r(0, TAU), Math.sqrt(r()) * R]
      const [x, zed] = [cx + Math.cos(a0) * q0, cz + Math.sin(a0) * q0]
      if (ctx.blocked(x, zed) || onSlab(x, zed) < 1.1) continue
      const h = height(x, zed) - 0.02
      for (let k = 0, stems = Math.round(r(9, 15)); k < stems; k++) {
        const [a, L, l] = [r(0, TAU), r(0.34, 0.8), r(0.25, 1)]
        const o: P3 = [x + r(-0.07, 0.07), h, zed + r(-0.07, 0.07)]
        const seed = r() < 0.2
        blade(soft.of(seed ? "greenStraw" : "greenBlade"), o, a, L, seed ? 0.0034 : r(0.004, 0.0068), l, r(0.1, 0.9), 5)
        if (!seed) continue
        for (let e = 0; e < 18; e++) {
          const t = lerp(0.72, 1.02, e / 17)
          const c0 = add([o[0] + Math.cos(a) * L * l * t ** 1.7, h + L * (t * (1 - 0.35 * l) - l * 0.42 * t * t * t), o[2] + Math.sin(a) * L * l * t ** 1.7], [r(-1, 1), r(-0.3, 0.6), r(-1, 1)], 0.014 * (1.15 - t) + 0.002)
          const [spin, B] = [r(0, TAU), r(0.006, 0.009)]
          for (const [u, up] of [[0, -1.3], [2.1, 0], [4.2, 1.7]]) soft.of("greenBits").vertex([c0[0] + Math.cos(spin + u) * B * 0.6, c0[1] + up * B, c0[2] + Math.sin(spin + u) * B * 0.6], UP, [u, e], [0.95, 0.78, 0.48])
        }
      }
    }
    for (const [x, zed, L] of p.fern) bracken(soft.of("greenFern"), r, [x, height(x, zed) - 0.02, zed], L, Math.round(r(8, 13)), 6)
    for (let i = 0, tries = 0; i < p.ferns && tries < p.ferns * 40; tries++) {
      const [x, zed] = near(26)
      if (ctx.blocked(x, zed) || onSlab(x, zed) < 1.6 || within(p.level, x, zed, 0.5) || within(p.open, x, zed, 0.5) || offTrail(path, x, zed) < 1.3) continue
      if (foot(x, zed) < 0.05 && nB(x * 0.3 + 20, 3, zed * 0.3) < 0.52) continue
      i++
      bracken(soft.of(r() < 0.35 ? "greenFernDark" : "greenFern"), r, [x, height(x, zed) - 0.02, zed], r(0.4, 0.85), Math.round(r(6, 11)), Math.hypot(x, zed - 4) < 9 ? 5 : 3)
    }
    // Sprigs of the undergrowth creeping along the ground at the foot of things.
    for (const [a0, b0, q0] of p.feet) for (let i = 0, m = Math.round(q0 * 26); i < m; i++) {
      const [a, q] = [r(0, TAU), q0 + r(-0.1, 0.55)]
      const [x, zed] = [a0 + Math.cos(a) * q, b0 + Math.sin(a) * q]
      if (onSlab(x, zed) < 1.15 || within(p.level, x, zed, 0.1) || nB(x * 1.1, 90, zed * 1.1) < 0.46) continue
      const d = unit([r(-1, 1), r(0.35, 1.2), r(-1, 1)])
      const L = r(0.13, 0.26)
      shelf(soft.of("greenBush"), [x, height(x, zed) - 0.02, zed], d, unit([r(-0.5, 0.5), 1, r(-0.5, 0.5)]), L, L, 0.15, QUADS[Math.floor(r(0, 3.99))], UP, UP)
    }
    // Fallen leaves, on the slabs too, each folded a little down its rib.
    for (let i = 0, tries = 0; i < p.leaves && tries < p.leaves * 8; tries++) {
      const [x, zed] = near(13)
      if (ctx.blocked(x, zed)) continue
      const f = onSlab(x, zed)
      if (r() > 0.12 + bare(x, zed) * 0.9 - (f < 0.8 ? 0.62 : 0)) continue
      i++
      const [L, a, cell] = [r(0.03, 0.055), r(0, TAU), QUADS[Math.floor(r(0, 3.99))]]
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const h = height(x, zed) + (f < 1 ? 0.072 : 0.018)
      const [t1, t2] = [r(0, 0.7), r(0, 0.7)]
      const at = (u: number, v: number, k: number): [P3, P2] => [[x + (u * c - v * s) * L, h + k * L, zed + (u * s + v * c) * L], [cell[0] + 0.25 + v * 0.23, cell[1] + 0.25 + u * 0.23]]
      const q = [at(-1, -1, t1), at(-1, 0, 0), at(-1, 1, t2), at(1, 1, t2), at(1, 0, 0.1), at(1, -1, t1)]
      const tone = grey(r(0.55, 1.15))
      for (const k of [0, 5, 4, 0, 4, 1, 1, 4, 3, 1, 3, 2]) soft.of("greenLitter").vertex(q[k][0], UP, q[k][1], tone)
    }
    y.pour()
    soft.pour()
  }
)

// ── A bough ──────────────────────────────────────────────────────────────────
// One leafy branch reaching in from a tree out of sight. It blocks nothing and throws no shadow.
export const woodBough = defineBuilder(z.object({ from: z.tuple([num(-60, 60), num(0, 20), num(-60, 60)]), to: z.tuple([num(-60, 60), num(0, 20), num(-60, 60)]), leafy: num(0.2, 4).default(1), wide: num(0.2, 4).default(1.1) }).strict(), (ctx, p) => {
  const r = ctx.rand
  const y = new Yard({ ...seen(ctx), rand: r })
  const way = add(p.to as P3, p.from as P3, -1)
  const L = Math.hypot(...way)
  const d0 = unit(way)
  const e0 = unit(cross(d0, UP))
  const spine = through([p.from as P3, add(add(p.from as P3, way, 0.35), UP, L * 0.05), add(add(p.from as P3, way, 0.7), UP, L * 0.03), p.to as P3])
  const wood = (at: (t: number) => P3, r0: number) => skin(y, "greenTwig", 8, 12, { at, tile: [0.95, 1.1], round: 1, r: (_, t) => r0 * (1 - 0.8 * t), colour: () => [0.8, 0.78, 0.6] })
  wood(spine, L * 0.017)
  const n = Math.round(L * 5 * p.leafy)
  for (let i = 0; i < n; i++) {
    const t = lerp(0.12, 0.98, (i + r(0, 0.8)) / n)
    const [side, out] = [i % 2 ? 1 : -1, p.wide * r(0.35, 1) * (1.15 - t * 0.6)]
    const o = spine(t)
    const d = unit(add(add(mul(e0, side), d0, r(0.3, 1)), UP, r(-0.3, 0.05)))
    const twig = through([o, add(add(o, d, out * 0.5), UP, 0.03), add(add(o, d, out), UP, -out * 0.12)])
    if (r() < 0.7) wood(twig, 0.011)
    for (let k = 0, m = Math.max(2, Math.round(out * 5)); k < m; k++) {
      const c = add(twig(lerp(0.15, 0.9, k / Math.max(1, m - 1))), [r(-0.06, 0.06), r(-0.06, 0.05), r(-0.06, 0.06)])
      const S = r(0.42, 0.68)
      const g = unit(add(add(d, e0, r(-0.6, 0.6)), UP, r(-0.75, 0.05)))
      shelf(y.of("greenLeafLit"), c, g, unit([r(-1, 1), 0.75, r(-1, 1)]), S, S, r(0.1, 0.35), FANS[Math.floor(r(0, 2.99))], unit([r(-0.4, 0.4), 1, r(-0.4, 0.4)]), grey(r(0.6, 1.1)))
    }
  }
  y.pour()
})

export const GREENWOOD = { woodTree, woodShrub, woodFloor, woodBough }
