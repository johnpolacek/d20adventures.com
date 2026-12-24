import * as THREE from "three"
import { z } from "zod"
import type { Sink } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { add, grey, lerp, lerp3, mul, type P2, type P3, pole, unit, UP, Yard } from "./fair"
import { BUILDERS } from "./index"
import { type BuildCtx, defineBuilder, matName, num, size, vec2 } from "./types"
import { noise3 } from "./wilds"

// The Valkarr Forest as Opus 5.6 grows it: trunks in one skin from the roots up, boughs that carry sprays of leaves, and
// a floor of moss, sedge, fern and fallen leaves over real rises and hollows. A tree stands in for one of the set's
// (`as`): that tree's own builder runs unseen, so its footprint and its random stream are kept, and only what is drawn
// changes. Dressed by asset-library/alternatives/wild-wood.ts.

const TAU = Math.PI * 2
export const held = z.looseObject({ type: z.string() }).optional()
const mute: Sink = { add: () => null }
const blank = new THREE.MeshBasicMaterial()
const blanks = new Proxy({} as Record<string, THREE.Material>, { get: () => blank })
export function hold(ctx: BuildCtx, as: z.output<typeof held>) {
  if (!as) return
  const { type, ...rest } = as
  const def = BUILDERS[type]
  def.build({ ...ctx, b: mute, M: blanks, mat: () => blank, addObject: () => {}, place: (child, local, r, label) => {
    // A row's houses stand where they stood, unseen too.
    const { id, at, yaw, materials: _, ...inner } = child
    ctx.place({ type: "woodHeld", ...(id === undefined ? {} : { id }), ...(at === undefined ? {} : { at }), ...(yaw === undefined ? {} : { yaw }), as: inner }, local, r, label)
  } }, def.params.parse(rest))
}
// Leaves, blades and litter, which the eye sees past.
export const seen = (ctx: BuildCtx): BuildCtx => ({ ...ctx, b: { add: (g, m, x, o) => ctx.b.add(g, m, x, { ...o, skipSight: true }) } })
const ss = THREE.MathUtils.smoothstep
const clamp = THREE.MathUtils.clamp

// How far a point is from a trail, on the ground.
export function offTrail(path: P2[], x: number, z0: number) {
  let best = Infinity
  for (let i = 0; i + 1 < path.length; i++) {
    const [[ax, az], [bx, bz]] = [path[i], path[i + 1]]
    const [ux, uz] = [bx - ax, bz - az]
    const t = clamp(((x - ax) * ux + (z0 - az) * uz) / (ux * ux + uz * uz || 1), 0, 1)
    best = Math.min(best, Math.hypot(x - ax - ux * t, z0 - az - uz * t))
  }
  return best
}

// ── Trees ────────────────────────────────────────────────────────────────────
export type Skin = { at: (t: number) => P3; r: (a: number, t: number) => number; colour: (a: number, t: number, n: P3) => P3; tile: P2; round: number; fit?: boolean }
// A skin round a middle line. The bark keeps its size: whole tiles round, metres along. With `fit` the metres are measured
// down each side by itself, for a foot that flares.
export function skin(y: Yard, name: string, sides: number, rows: number, s: Skin, rowAt: (k: number) => number = (k) => k) {
  const soup = y.of(name)
  const mids = Array.from({ length: rows + 1 }, (_, j) => s.at(rowAt(j / rows)))
  const pts: P3[] = []
  let side: P3 = [1, 0, 0]
  for (let j = 0; j <= rows; j++) {
    const along = unit(add(mids[Math.min(rows, j + 1)], mids[Math.max(0, j - 1)], -1))
    // The frame is carried along the line, so a bent limb never twists.
    const d = side[0] * along[0] + side[1] * along[1] + side[2] * along[2]
    side = unit(add(side, along, -d))
    const over: P3 = [along[1] * side[2] - along[2] * side[1], along[2] * side[0] - along[0] * side[2], along[0] * side[1] - along[1] * side[0]]
    for (let i = 0; i <= sides; i++) {
      const a = ((i % sides) / sides) * TAU
      const r = s.r(a, rowAt(j / rows))
      pts.push(add(add(mids[j], side, Math.cos(a) * r), over, Math.sin(a) * r))
    }
  }
  const w = sides + 1
  const at = (i: number, j: number) => pts[j * w + i]
  const normal = (i: number, j: number): P3 => {
    const [e, f] = [add(at((i + 1) % sides, j), at((i - 1 + sides) % sides, j), -1), add(at(i % sides, Math.min(rows, j + 1)), at(i % sides, Math.max(0, j - 1)), -1)]
    const n = unit([f[1] * e[2] - f[2] * e[1], f[2] * e[0] - f[0] * e[2], f[0] * e[1] - f[1] * e[0]])
    const out = add(at(i % sides, j), mids[j], -1)
    const good = n[0] * out[0] + n[1] * out[1] + n[2] * out[2]
    return Number.isFinite(n[0]) && n[0] ** 2 + n[1] ** 2 + n[2] ** 2 > 0.5 ? (good < 0 ? mul(n, -1) : n) : UP
  }
  const run: number[] = [0]
  for (let j = 1; j <= rows; j++) run.push(run[j - 1] + Math.hypot(...add(at(0, j), at(0, j - 1), -1)))
  const down = s.fit ? pts.map(() => 0) : []
  if (s.fit) for (let k = w; k < pts.length; k++) down[k] = down[k - w] + Math.hypot(...add(pts[k], pts[k - w], -1))
  const cells = pts.map((p, k) => {
    const [i, j] = [k % w, Math.floor(k / w)]
    const n = normal(i, j)
    return { p, n, t: [(i / sides) * s.round, (s.fit ? down[k] - down[(rows * w) + i] : run[j]) / s.tile[1]] as P2, c: s.colour(((i % sides) / sides) * TAU, rowAt(j / rows), n) }
  })
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++)
    for (const k of [j * w + i, j * w + i + 1, (j + 1) * w + i + 1, j * w + i, (j + 1) * w + i + 1, (j + 1) * w + i]) soup.vertex(cells[k].p, cells[k].n, cells[k].t, cells[k].c)
}
export const through = (pts: P3[]) => {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "centripetal")
  return (t: number): P3 => { const v = c.getPoint(clamp(t, 0, 1)); return [v.x, v.y, v.z] }
}

// A picture of four sprays: oak, ash, pine, bare twigs.
const CELL: Record<string, P2> = { oak: [0, 0.5], ash: [0.5, 0.5], pine: [0, 0], bare: [0.5, 0] }
// A spray held out from `o` along `d`, `long` from its stem to its tip. Two of them cross when it is close.
export function spray(y: Yard, r: Rand, name: string, cell: string, o: P3, d: P3, long: number, n: P3, cross: boolean, wide = 0.85) {
  const s = y.of(name)
  const [u, v] = CELL[cell]
  let e = unit([d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]])
  if (Math.hypot(...e) < 0.5) e = [1, 0, 0]
  const f = unit([e[1] * d[2] - e[2] * d[1], e[2] * d[0] - e[0] * d[2], e[0] * d[1] - e[1] * d[0]])
  const roll = r(-0.6, 0.6)
  for (const turn of cross ? [roll, roll + 1.45] : [roll]) {
    const w = add(mul(e, Math.cos(turn)), f, Math.sin(turn))
    const at = (x: number, k: number): P3 => add(add(o, w, x * long * wide * 0.5), d, k * long)
    const uv = (x: number, k: number): P2 => [u + 0.006 + (x * 0.5 + 0.5) * 0.488, v + 0.006 + k * 0.488]
    const [a, b, c, q] = [at(-1, 0), at(1, 0), at(1, 1), at(-1, 1)]
    const [ta, tb, tc, tq] = [uv(-1, 0), uv(1, 0), uv(1, 1), uv(-1, 1)]
    for (const [p, t] of [[a, ta], [b, tb], [c, tc], [a, ta], [c, tc], [q, tq]] as [P3, P2][]) s.vertex(p, n, t, UP)
  }
}

export const wildTree = defineBuilder(
  z
    .object({
      as: held,
      kind: z.enum(["oak", "pine", "birch", "gnarled"]).default("oak"),
      height: size(40).default(13),
      // 3 stands beside the camera, 0 is a shape in the haze. Left out, it follows from how far off the trail it stands.
      detail: num(0, 3).optional(),
      // The finest it is ever drawn, however near the trail.
      most: num(0, 3).default(3),
      path: z.array(vec2).max(32).default([]),
      girth: size(3).optional(),
      taller: num(0.5, 2).default(1.3),
      // World circles [x, z, r]: `open` no leaves hang low over, and `bare` no root runs into.
      open: z.array(z.tuple([num(-200, 200), num(-200, 200), num(0, 30)])).max(80).default([]),
      bare: z.array(z.tuple([num(-200, 200), num(-200, 200), num(0, 30)])).max(60).default([]),
      great: z.boolean().default(false),
      // How full its crown is, and how far up its lowest bough leaves the trunk, 0 to 1. Left out, as its kind grows.
      leafy: num(0.3, 4).default(1),
      low: num(0.1, 0.8).optional(),
      // Other materials for its bark and leaves, by the name each would have had.
      suit: z.record(matName, matName).default({}),
      // A picture of round clumps of leaf, two by two, to build its crown from in place of sprays, as light and dark.
      clump: z.tuple([matName, matName]).optional(),
      // Where its clumps are seen from, on the ground, and how high over `open` they are kept off.
      seen: vec2.optional(), clear: num(2, 20).default(4.4),
    })
    .strict(),
  (ctx, p) => {
    // A scatter varies the height of what it places, and the footprint follows it.
    hold(ctx, p.as && { ...p.as, height: p.height })
    const r = ctx.rand.fork("wild")
    const n3 = noise3(r.fork("noise"))
    const here = new THREE.Vector3().setFromMatrixPosition(ctx.frame)
    const away = p.path.length ? offTrail(p.path as P2[], here.x, here.z) : 10
    const level = p.detail ?? Math.min(p.most, away < 8 ? 3 : away < 15 ? 2 : away < 30 ? 1 : 0)
    const suited: BuildCtx = Object.keys(p.suit).length ? { ...ctx, mat: (name) => ctx.mat(p.suit[name] ?? name) } : ctx
    const y = new Yard({ ...suited, rand: r })
    const leafy = new Yard({ ...seen(suited), rand: r })
    const pine = p.kind === "pine"
    const birch = p.kind === "birch"
    const old = p.kind === "gnarled"
    const H = p.height * p.taller * (pine ? 1.15 : 1)
    const R = p.girth ?? p.height * (old ? 0.036 : pine ? 0.023 : birch ? 0.013 : 0.034)
    const bark = birch ? "wildBirch" : pine ? "wildPine" : "wildBark"
    const tile: P2 = birch ? [0.8, 0.8] : pine ? [0.9, 0.9] : [1.25, 1.25]
    const [la, ll] = [r(0, TAU), H * r(0.01, old ? 0.075 : birch ? 0.09 : 0.03)]
    const top = H * (pine ? 0.97 : birch ? 0.9 : old ? 0.5 : 0.58)
    const kink = old ? 0.55 : birch ? 0.25 : pine ? 0.06 : 0.28
    const mid = (h: number): P3 => {
      const k = clamp(h / H, 0, 1)
      const bend = ss(h, 0.4, H * 0.4) * R * 3 * kink
      return [Math.cos(la) * ll * k ** 1.4 * 2 + (n3(h * 0.33, 3.1, 7.7) - 0.5) * bend, h, Math.sin(la) * ll * k ** 1.4 * 2 + (n3(8.8, h * 0.33, 1.3) - 0.5) * bend]
    }
    // Roots stand out of the foot as fins and fade up into the trunk's own flutes.
    const count = Math.round(p.great ? 8 : r(4, 7))
    const fins = Array.from({ length: count }, (_, i) => ({ a: (i / count) * TAU + r(-0.35, 0.35), out: r(0.5, 1) * (birch ? 0.4 : pine ? 0.8 : p.great ? 1.05 : 1.2), up: R * r(2, 4.2) * (p.great ? 1.5 : 1), rib: r(0.05, 0.15) }))
    const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
    const girth = (a: number, h: number) => {
      const k = clamp(h / H, 0, 1)
      let R1 = R * (pine ? 1 - 0.86 * k : 1 - 0.62 * k)
      R1 *= 1 + (n3(Math.cos(a) * 1.4 + 4, h * 0.6, Math.sin(a) * 1.4) - 0.5) * (old || p.great ? 0.42 : pine || birch ? 0.08 : 0.24)
      if (level > 1.5 && !birch) R1 *= 1 - 0.13 * (1 - Math.abs(n3(Math.cos(a) * 3.4 + 9, h * 0.22, Math.sin(a) * 3.4) * 2 - 1)) ** 2
      R1 *= 1 + (birch ? 0.2 : 0.46) * Math.exp(-Math.max(0, h) / (R * 1.5))
      for (const f of fins) {
        const d = turned(a - f.a) / lerp(0.24, 0.42, clamp(h / f.up, 0, 1))
        if (Math.abs(d) < 3) R1 += R * Math.exp(-d * d) * (f.out * (1 - clamp(h / f.up, 0, 1)) ** 2.4 + f.rib * (1 - ss(h, f.up, f.up * 4)))
      }
      return R1
    }
    // Moss climbs the side away from the moon and lies on what faces up. The foot is dark with damp.
    const mossA = 2.2 + r(-0.6, 0.6)
    const shade = (a: number, h: number, n: P3): P3 => {
      const patch = n3(Math.cos(a) * 2 + 13, h * 0.9, Math.sin(a) * 2)
      const climb = birch ? 1.1 : p.great ? 5 : pine ? 1.6 : 3.4
      const m = clamp(Math.max(ss(n[1], 0.1, 0.6) * 1.2, (0.4 + 0.6 * Math.cos(a - mossA)) * (1 - ss(h, climb * 0.35, climb)) * 1.5) * ss(patch, 0.3, 0.62), 0, 1)
      const damp = lerp(0.4, 1, ss(h, -0.05, R * 1.6))
      const lich = ss(n3(Math.cos(a) * 5 + 2, h * 1.7, Math.sin(a) * 5), 0.6, 0.8) * (1 - m) * 0.55
      // Under a full crown the light fails little by little up the trunk, not at one hard edge.
      const g = damp * (0.86 + lich) * (p.clump ? lerp(1, 0.16, ss(h, H * 0.16, H * 0.42)) : 1)
      return [lerp(g, 0.42, m), lerp(g, 0.56, m), lerp(g, 0.24, m)]
    }
    const [sides, rows] = [[6, 5], [9, 9], p.clump ? [14, 16] : [18, 22], [30, 44]][Math.round(clamp(level, 0, 3))]
    const n = p.great ? [52, 62] : [sides, rows]
    skin(y, bark, n[0], n[1], { at: (t) => mid(lerp(-0.45, top, t)), r: (a, t) => girth(a, lerp(-0.45, top, t)), colour: (a, t, q) => shade(a, lerp(-0.45, top, t), q), tile, round: Math.max(1, Math.round((TAU * R) / tile[0])) }, (k) => k ** 1.9)

    const world = (q: P3) => new THREE.Vector3(...q).applyMatrix4(ctx.frame)
    const rooted = (q: P3) => { const w = world(q); return p.bare.some(([x, zed, rad]) => Math.hypot(w.x - x, w.z - zed) < rad * 0.8) || (p.path.length > 1 && offTrail(p.path as P2[], w.x, w.z) < 0.8) }
    const shut = (q: P3, more = 0) => { const w = world(q); return p.open.some(([x, zed, rad]) => Math.hypot(w.x - x, w.z - zed) < rad + more) }
    const limb = (pts: P3[], r0: number, r1: number, fine: number, mossy = 0.4) => {
      const at = through(pts)
      const phase = r(0, 9)
      skin(y, bark, [3, 4, 6, 9][fine], [2, 4, 7, 11][fine], {
        at, tile, round: Math.max(1, Math.round((TAU * r0) / tile[0])),
        r: (a, t) => lerp(r0, r1, t ** 0.8) * (fine > 1 ? 1 + (n3(Math.cos(a) + phase, t * 5, Math.sin(a)) - 0.5) * 0.35 : 1),
        colour: (_, t, q) => { const m = ss(q[1], 0.2, 0.8) * mossy * ss(n3(t * 6, phase, 2), 0.3, 0.6); return [lerp(0.82, 0.42, m), lerp(0.82, 0.55, m), lerp(0.82, 0.24, m)] },
      })
      return at
    }
    // The roots run on past the fins, snake over the ground and dive.
    if (level > 1.4 && !birch) for (const f of fins) {
      if (f.out < 0.3 || (pine && r() < 0.3)) continue
      let L = R * r(1.6, 3.4) * (p.great ? 1.5 : 1)
      const at = (d: number, h: number, w = 0): P3 => [Math.cos(f.a + w) * d, h, Math.sin(f.a + w) * d]
      const from = R * (1.05 + f.out * 0.6)
      while (L > 0.3 && (rooted(at(from + L, 0)) || rooted(at(from + L * 0.6, 0)))) L *= 0.7
      if (L < 0.35) continue
      const [w1, w2] = [r(-0.16, 0.16), r(-0.3, 0.3)]
      const thick = R * r(0.2, 0.32) * (0.6 + f.out * 0.5)
      limb([at(from * 0.55, thick * 1.5), at(from, thick * 0.55), at(from + L * 0.35, thick * 0.7, w1), at(from + L * 0.7, thick * 0.45, w2 * 0.8), at(from + L, -thick * 0.9, w2)], thick, thick * 0.28, p.great ? 3 : 2, 1)
    }

    const leaf = pine ? "pine" : birch ? "ash" : "oak"
    const crown: P3 = add(mid(top), UP, H * 0.12)
    const cards = [0.2, 0.42, 0.8, 1][Math.round(clamp(level, 0, 3))] * p.leafy
    const big = [1.9, 1.45, 1.1, 1][Math.round(clamp(level, 0, 3))]
    // A clump's card is turned partway to whoever looks, so it is not caught edge on.
    const from = p.seen && new THREE.Vector3(p.seen[0], 0, p.seen[1]).applyMatrix4(ctx.frame.clone().invert()).setY(0).normalize()
    const toEye: P3 | null = from ? [from.x, 0.1, from.z] : null
    const toward = (f: P3): P3 => (toEye ? unit(add(mul(f, f[0] * toEye[0] + f[1] * toEye[1] + f[2] * toEye[2] < 0 ? -0.5 : 0.6), toEye, 0.7)) : f)
    const leaves = (o: P3, d: P3, long: number, cell = leaf) => {
      if (shut(o, 0.6) && world(o).y < Math.max(4.6, p.clump ? p.clear : 0)) return
      const nrm = unit(add(unit(add(o, crown, -1)), UP, 0.35))
      if (p.clump && cell === leaf && !pine) {
        if (level > 0.9 && r() < 0.45) return
        // One clump faces out from the crown's heart, top up. Half as many do the work of crossed sprays.
        if (r() < 0.4) return
        const L = long * big * 0.6
        const face = toward(unit(add(nrm, [r(-0.8, 0.8), r(-0.6, 0.3), r(-0.8, 0.8)])))
        let e: P3 = [face[2], 0, -face[0]]
        e = Math.hypot(...e) < 0.2 ? [1, 0, 0] : unit(e)
        const q: P3 = [face[1] * e[2] - face[2] * e[1], face[2] * e[0] - face[0] * e[2], face[0] * e[1] - face[1] * e[0]]
        const [cu, cv, flip] = [Math.floor(r(0, 1.999)) * 0.5, Math.floor(r(0, 1.999)) * 0.5, r() < 0.5 ? 1 : -1]
        const s = leafy.of(p.clump[nrm[1] < 0.1 || r() < 0.3 ? 1 : 0])
        const c = add(o, d, long * 0.25)
        const at = (u: number, v: number): [P3, P2] => [add(add(c, e, u * L * flip), q, v * L), [cu + 0.25 + u * 0.247, cv + 0.25 + v * 0.247]]
        for (const [v, t] of [at(-1, -1), at(1, -1), at(1, 1), at(-1, -1), at(1, 1), at(-1, 1)]) s.vertex(v, nrm, t, UP)
        return
      }
      spray(leafy, r, r() < 0.42 ? "wildLeavesDark" : "wildLeaves", cell, o, d, long * big, nrm, level > 1.5 && !pine)
    }
    // A round mass of leaf about a bough's end: clumps laid over it top up, light above and dark below.
    const mass = (o: P3, R1: number, n1: number, head = false) => {
      if (!p.clump || pine) return
      const phase = r(0, TAU)
      for (let i = 0; i < n1; i++) {
        const [h, a] = [1 - ((i + r(0.2, 0.8)) / n1) * 1.7, phase + i * 2.39996]
        const w = Math.sqrt(Math.max(0, 1 - h * h))
        const out: P3 = [Math.cos(a) * w, h, Math.sin(a) * w]
        const c = add(o, [out[0], out[1] * 0.75, out[2]], R1 * r(0.72, 0.96))
        const L = R1 * r(0.5, 0.7)
        if (!head && shut(c, L * 0.6) && world(c).y - L * 0.8 < p.clear) continue
        const nrm = unit(add(add(out, unit(add(c, crown, -1)), 0.5), UP, 0.55))
        const face = toward(unit(add(out, [r(-0.6, 0.6), r(-0.5, 0.35), r(-0.6, 0.6)])))
        let e: P3 = [face[2], 0, -face[0]]
        e = Math.hypot(...e) < 0.2 ? [1, 0, 0] : unit(e)
        const q: P3 = [face[1] * e[2] - face[2] * e[1], face[2] * e[0] - face[0] * e[2], face[0] * e[1] - face[1] * e[0]]
        const [cu, cv, flip] = [Math.floor(r(0, 1.999)) * 0.5, Math.floor(r(0, 1.999)) * 0.5, r() < 0.5 ? 1 : -1]
        const s = leafy.of(p.clump[h < -0.1 || r() < 0.25 ? 1 : 0])
        const at = (u: number, v: number): [P3, P2] => [add(add(c, e, u * L * flip), q, v * L), [cu + 0.25 + u * 0.247, cv + 0.25 + v * 0.247]]
        for (const [v, t] of [at(-1, -1), at(1, -1), at(1, 1), at(-1, -1), at(1, 1), at(-1, 1)]) s.vertex(v, nrm, t, UP)
      }
    }
    const beard = (o: P3) => {
      if (level < 1.5 || shut(o, 0.5)) return
      const L = Math.min(r(0.6, 2), world(o).y - 3.2)
      if (L < 0.4) return
      const [k, a] = [Math.floor(r(0, 4.99)) / 5, r(0, TAU)]
      const w = r(0.16, 0.3)
      for (const q of [a, a + Math.PI / 2]) {
        const e: P3 = [Math.cos(q) * w, 0, Math.sin(q) * w]
        const nm = unit([Math.cos(a), 0.4, Math.sin(a)])
        const c = [add(add(o, UP, -L), e, -1), add(add(o, UP, -L), e), add(o, e), add(o, e, -1)]
        const t: P2[] = [[k, 0], [k + 0.2, 0], [k + 0.2, 1], [k, 1]]
        for (const i of [0, 1, 2, 0, 2, 3]) leafy.of("wildBeard").vertex(c[i], nm, t[i], grey(1))
      }
    }

    if (pine) {
      // Dead snags low down, then boughs in whorls that droop, longest in the lower crown.
      const first = H * r(0.34, 0.46)
      if (level > 0.9) for (let i = 0, k = Math.round(r(5, 11) * (level > 1.5 ? 1 : 0.6)); i < k; i++) {
        const h = r(2.2, first)
        const [a, L] = [r(0, TAU), r(0.3, 1.5)]
        const o = add(mid(h), [Math.cos(a), 0, Math.sin(a)], R * 0.7)
        if (shut(add(o, [Math.cos(a), 0, Math.sin(a)], L)) && h < 4.5) continue
        limb([o, add(o, [Math.cos(a) * L * 0.6, r(-0.15, 0.2) * L, Math.sin(a) * L * 0.6]), add(o, [Math.cos(a + 0.2) * L, r(-0.35, 0.15) * L, Math.sin(a + 0.2) * L])], R * 0.13, 0.008, level > 2 ? 1 : 0, 0.2)
      }
      const whorls = Math.round(lerp(6, 13, level / 3))
      for (let i = 0; i < whorls; i++) {
        const t = (i + r(0.1, 0.9)) / whorls
        const h = lerp(first, H * 0.95, t)
        const reach = H * lerp(0.17, 0.035, t ** 0.9) * r(0.8, 1.15)
        const arms = level < 1 ? 3 : 5
        for (let k = 0; k < arms; k++) {
          const a = (k / arms) * TAU + i * 1.9 + r(-0.3, 0.3)
          const d: P3 = [Math.cos(a), 0, Math.sin(a)]
          const o = mid(h)
          const tip = add(add(o, d, reach), UP, reach * r(-0.4, 0.05))
          if (level > 0.9) limb([o, add(lerp3(o, tip, 0.5), UP, reach * 0.12), tip], R * 0.16 * (1.1 - t), 0.01, level > 2 ? 1 : 0, 0.3)
          const m = Math.max(2, Math.round((reach * 2.6 + 1) * cards * 1.6))
          for (let q = 0; q < m; q++) {
            const f = lerp(0.2, 0.95, (q + r()) / m)
            const c = add(lerp3(o, tip, f), UP, reach * 0.24 * f * (1 - f) - 0.05)
            const out = unit(add(add(d, [-d[2], 0, d[0]], r(-1, 1)), UP, r(-0.55, 0)))
            leaves(c, out, r(0.9, 1.5))
          }
        }
      }
    } else {
      // Boughs leave the trunk, rise and arch over. Each forks twice and ends in sprays.
      // A full crown billows out round its shoots, not in flat shelves.
      const billow = p.leafy > 1 ? 1 + Math.min(2.6, p.leafy - 1) * 1.5 : 1
      const limbs = Math.round(birch ? r(6, 9) : r(5, 7) + (p.great ? 2 : 0))
      const low = p.low ?? (birch ? 0.38 : old ? 0.3 : 0.36)
      for (let i = 0; i < limbs; i++) {
        const f = (i + r(0, 0.8)) / limbs
        const h0 = Math.max(H * lerp(low, top / H, f), p.low ? 2.8 : 3.4)
        const a = i * 2.4 + r(-0.5, 0.5)
        const reach = H * (birch ? 0.13 : p.great ? 0.36 : 0.29) * r(0.75, 1.1) * (1.1 - f * 0.35)
        const rise = H * (birch ? 0.2 : 0.21) * r(0.7, 1.2) * (0.8 + f * 0.6)
        const w = r(-0.5, 0.5)
        const o = mid(h0)
        const q = (d: number, h: number, t = 0): P3 => [o[0] + Math.cos(a + t) * reach * d, o[1] + rise * h, o[2] + Math.sin(a + t) * reach * d]
        const r0 = girth(a, h0) * (birch ? 0.4 : 0.52) * (1.05 - f * 0.3)
        const pts = old ? [o, q(0.22, 0.3, w * 0.4), q(0.45, 0.42, w), q(0.72, 0.85, w * 0.4), q(1, 0.95, w * 0.9)] : [o, q(0.25, 0.35, w * 0.2), q(0.6, 0.78, w * 0.5), q(1, 1, w)]
        const at = limb(pts, r0, r0 * 0.16, level > 2 ? 3 : level > 1 ? 2 : level > 0 ? 1 : 0, 0.8)
        if (p.clump) mass(at(1), reach * r(0.42, 0.56), level > 0.9 ? 20 : 9)
        if (p.clump && level > 0.9) mass(add(at(0.62), UP, reach * 0.2), reach * r(0.34, 0.44), 12)
        const shoots = birch ? 4 : level < 1 ? 3 : 6
        for (let k = 0; k < shoots; k++) {
          const t = lerp(0.35, 1, (k + r(0.2, 0.9)) / shoots)
          const s = at(t)
          const b = a + (k % 2 ? 1 : -1) * r(0.4, 1.2)
          const L = reach * r(0.28, 0.5) * (1.25 - t * 0.5)
          const e: P3 = add(s, [Math.cos(b) * L, L * r(birch ? -0.3 : 0, 0.75), Math.sin(b) * L])
          // Under round masses of leaf only the nearest trees show their twigs, so the rest go plain.
          const twig = level > (p.clump ? 1.5 : 0.9) ? limb([s, add(lerp3(s, e, 0.5), [r(-0.15, 0.15) * L, 0.1 * L, r(-0.15, 0.15) * L]), e], r0 * 0.2, 0.012, p.clump ? (level > 2 ? 1 : 0) : level > 2 ? 2 : 1, 0.4) : (f1: number) => lerp3(s, e, f1)
          const m = Math.max(2, Math.round((birch ? 5 : old ? 7 : 9) * cards))
          for (let g = 0; g < m; g++) {
            const c = twig(lerp(0.3, 1, (g + r()) / m))
            leaves(add(c, mul([r(-0.3, 0.3), r(-0.15, 0.3), r(-0.3, 0.3)], billow)), unit([Math.cos(b) + r(-1, 1), r(-0.4, 0.7), Math.sin(b) + r(-1, 1)]), r(0.75, 1.35))
          }
          if (!birch && r() < (old || p.great ? 0.45 : 0.2)) beard(twig(r(0.2, 0.8)))
        }
      }
      if (p.clump) {
        // The trunk runs on into the crown and forks there, so it never ends in the open.
        const o = mid(top * 0.94)
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(-0.4, 0.4); const d = H * (i ? 0.1 : 0.02); limb([o, add(mid(top), [Math.cos(a) * d * 0.3, H * 0.05, Math.sin(a) * d * 0.3]), add(mid(top), [Math.cos(a) * d, H * r(0.13, 0.2), Math.sin(a) * d])], girth(0, top) * (i ? 0.55 : 0.92), 0.04, level > 1.5 ? 2 : 1, 0.4) }
        mass(add(mid(top), UP, H * 0.01), H * r(0.1, 0.13), level > 0.9 ? 16 : 6, true)
        mass(add(mid(top), UP, H * 0.14), H * r(0.13, 0.17), level > 0.9 ? 26 : 10, true)
      }
      // A dead bough or two, bare to the twigs.
      if (level > 1.5 && !birch) for (let i = 0; i < (old ? 5 : 3); i++) {
        const [a, h, L] = [r(0, TAU), r(2.8, 6.5), r(1.2, 3.2)]
        const o = mid(h)
        const e = add(o, [Math.cos(a) * L, L * r(-0.1, 0.4), Math.sin(a) * L])
        if (shut(e, 0.4)) continue
        limb([o, add(lerp3(o, e, 0.55), UP, r(-0.25, 0.25)), e], R * 0.2, 0.015, 2, 0.5)
        for (let k = 0; k < 3; k++) spray(leafy, r, "wildLeaves", "bare", lerp3(o, e, r(0.5, 0.95)), unit([Math.cos(a) + r(-0.7, 0.7), r(-0.3, 0.5), Math.sin(a) + r(-0.7, 0.7)]), r(0.7, 1.2), UP, false)
      }
    }
    y.pour()
    leafy.pour()
  }
)

// ── Blades and fronds ────────────────────────────────────────────────────────
// One long blade that arches and lies over. `tuft` shades it, 0 to 1.
export function blade(g: ReturnType<Yard["of"]>, o: P3, a: number, L: number, w: number, lean: number, tuft: number, parts = 3) {
  const d: P3 = [Math.cos(a), 0, Math.sin(a)]
  const s: P3 = [-d[2], 0, d[0]]
  const at = (t: number): P3 => add(add(o, d, L * lean * t ** 1.7), UP, L * (t * (1 - 0.35 * lean) - lean * 0.42 * t * t * t))
  let [l0, r0]: P3[] = [add(o, s, -w), add(o, s, w)]
  for (let k = 1; k <= parts; k++) {
    const t = k / parts
    const w1 = w * (1 - t ** 2.2)
    const [l1, r1] = [add(at(t), s, -w1), add(at(t), s, w1)]
    const u = (k - 1) / parts
    for (const [v, h] of (k < parts ? [[l0, u], [r0, u], [r1, t], [l0, u], [r1, t], [l1, t]] : [[l0, u], [r0, u], [at(1), 1]]) as [P3, number][]) g.vertex(v, UP, [tuft, h], grey(1))
    ;[l0, r0] = [l1, r1]
  }
}
// One fern frond: a rib that rises and arches, with leaflets that shorten to the tip.
export function frond(g: ReturnType<Yard["of"]>, r: Rand, o: P3, a: number, L: number, rise: number, tone: number, N: number) {
  const d: P3 = [Math.cos(a), 0, Math.sin(a)]
  const s: P3 = [-d[2], 0, d[0]]
  const at = (t: number): P3 => add(add(o, d, L * (0.35 * t + 0.62 * t * t)), UP, L * rise * (1.55 * t - 1.05 * t * t))
  for (let k = 0; k < N; k++) {
    const [t0, t1] = [k / N, (k + 1) / N]
    const [a0, a1] = [at(t0), at(t1)]
    const nrm = unit(add(UP, d, 0.35))
    const w = L * 0.008 * (1 - t0)
    for (const [v, h] of [[add(a0, s, -w), t0], [add(a0, s, w), t0], [a1, t1]] as [P3, number][]) g.vertex(v, nrm, [tone, h * 0.5], grey(1))
    if (t0 < 0.14) continue
    const half = L * 0.24 * Math.sin(Math.PI * clamp((t0 - 0.1) / 0.92, 0, 1) ** 0.62) ** 0.85 + 0.01
    const lead = unit(add(a1, a0, -1))
    for (const m of [-1, 1]) {
      const out = unit(add(add(mul(s, m), lead, 0.42), UP, -0.3))
      const tip = add(a0, out, half * r(0.9, 1.08))
      const bw = (L / N) * 0.62
      const mid0 = add(add(a0, out, half * 0.55), lead, bw * 0.72)
      const mid1 = add(add(a0, out, half * 0.55), lead, -bw * 0.4)
      const [b0, b1] = [add(a0, lead, -bw * 0.62), add(a0, lead, bw * 0.62)]
      const nl = unit(add(UP, s, m * 0.35))
      for (const [v, h] of [[b0, t0], [mid1, t0 + 0.2], [mid0, t0 + 0.2], [b0, t0], [mid0, t0 + 0.2], [b1, t0], [mid1, t0 + 0.2], [tip, t0 + 0.45], [mid0, t0 + 0.2]] as [P3, number][]) g.vertex(v, nl, [tone, clamp(0.3 + h * 0.6, 0, 1)], grey(1))
    }
  }
}

// ── The floor ────────────────────────────────────────────────────────────────
// Everything on the ground at once, since all of it stands on the same rises: the earth, the trodden trail, moss, sedge,
// ferns, saplings, sticks, stones and leaves. It is level where people stand.
export const wildFloor = defineBuilder(
  z
    .object({
      path: z.array(vec2).min(2).max(32), width: size(5).default(1.5),
      area: z.tuple([num(-200, 0), num(-200, 0), num(0, 200), num(0, 200)]),
      // Circles [x, z, r] kept level and low, and circles kept clear of all but short growth.
      level: z.array(z.tuple([num(-200, 200), num(-200, 200), num(0, 30)])).max(60).default([]),
      open: z.array(z.tuple([num(-200, 200), num(-200, 200), num(0, 30)])).max(120).default([]),
      sedge: z.number().int().min(0).max(20000).default(13800), ferns: z.number().int().min(0).max(1200).default(760),
      leaves: z.number().int().min(0).max(20000).default(10500), scrub: z.number().int().min(0).max(600).default(210),
    })
    .strict(),
  (ctx, p) => {
    const r = ctx.rand
    const [nA, nB] = [noise3(r.fork("a")), noise3(r.fork("b"))]
    const y = new Yard(ctx)
    const soft = new Yard(seen(ctx))
    const path = p.path as P2[]
    const [x0, z0, x1, z1] = p.area
    const calm = (x: number, zed: number) => { let k = 1; for (const [a, b, q] of p.level) k = Math.min(k, ss(Math.hypot(x - a, zed - b), q, q + 2.5)); return k }
    const bumps = (x: number, zed: number) => (nA(x * 0.22, 1, zed * 0.22) - 0.5) * 0.5 + (nA(x * 0.7, 5, zed * 0.7) - 0.5) * 0.2 + (nB(x * 2.1, 3, zed * 2.1) - 0.5) * 0.06
    const height = (x: number, zed: number) => {
      const d = offTrail(path, x, zed)
      const k = ss(d, p.width * 0.4, 5)
      // The trail is worn a hand deep, with a soft bank either side.
      const bank = 0.05 * ss(d, p.width * 0.3, p.width * 0.75) - 0.04
      return bank + Math.max(-0.1, bumps(x, zed) + 0.03) * lerp(0.1, 1, k) * lerp(0.14, 1, calm(x, zed)) + (nB(x * 3.7, 8, zed * 3.7) - 0.5) * 0.025
    }
    // How mossy, 0 to 1, by place. Leaves lie where it is not.
    const mossy = (x1: number, z1: number) => {
      // Turned and bent, so its patches never square up with the grid.
      const [x, zed] = [x1 * 0.8 + z1 * 0.6 + (nB(x1 * 0.9, 31, z1 * 0.9) - 0.5) * 1.6, z1 * 0.8 - x1 * 0.6 + (nB(x1 * 0.9, 37, z1 * 0.9) - 0.5) * 1.6]
      return ss(nA(x * 0.33 + 7, 9, zed * 0.33) * 0.52 + nB(x * 1.1, 2, zed * 1.1) * 0.28 + nB(x * 1.9, 21, zed * 1.9) * 0.2, 0.42, 0.62)
    }
    const step = 0.26
    const [nx, nz] = [Math.round((x1 - x0) / step), Math.round((z1 - z0) / step)]
    // The grid is shaken, so no edge between two skins runs straight along it.
    const [jx, jz] = [0, 1].map(() => { const q = r.fork("shake"); return Float32Array.from({ length: (nx + 1) * (nz + 1) }, () => q(-0.34, 0.34) * step) })
    const px = (i: number, j: number) => lerp(x0, x1, i / nx) + jx[j * (nx + 1) + i]
    const pz = (i: number, j: number) => lerp(z0, z1, j / nz) + jz[j * (nx + 1) + i]
    const worn = (x: number, zed: number) => 1 - ss(offTrail(path, x, zed) + (nB(x * 1.9, 6, zed * 1.9) - 0.5) * 0.8, p.width * 0.3, p.width * 0.72)
    // Three skins over the same rises, each higher or lower than the next by where it belongs. They cross in a ragged
    // line, as moss creeps over leaves and leaves drift over a path.
    const offs = {
      wildDuff: (x: number, zed: number) => -0.045 * worn(x, zed),
      wildEarth: (x: number, zed: number) => (worn(x, zed) - 0.62) * 0.07,
      wildMoss: (x: number, zed: number) => (mossy(x, zed) * (1 - worn(x, zed)) * lerp(0.45, 1, calm(x, zed)) - 0.42) * 0.12,
    }
    const highest = new Float32Array((nx + 1) * (nz + 1)).fill(-9)
    for (const off of Object.values(offs)) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) highest[j * (nx + 1) + i] = Math.max(highest[j * (nx + 1) + i], off(px(i, j), pz(i, j)))
    const lay = (name: keyof typeof offs, tile: number) => {
      const off = offs[name]
      const w = nx + 1
      const hs = new Float32Array(w * (nz + 1))
      const up = new Float32Array(w * (nz + 1))
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const [x, zed] = [px(i, j), pz(i, j)]
        up[j * w + i] = off(x, zed)
        hs[j * w + i] = lerp(-0.4, height(x, zed) + up[j * w + i], ss(Math.min(x - x0, x1 - x, zed - z0, z1 - zed), 0, 2.5))
      }
      const soup = y.of(name)
      const H = (i: number, j: number) => hs[clamp(j, 0, nz) * w + clamp(i, 0, nx)]
      const cell = (i: number, j: number) => {
        const [x, zed] = [px(i, j), pz(i, j)]
        return { p: [x, H(i, j), zed] as P3, n: unit([H(i - 1, j) - H(i + 1, j), step * 2, H(i, j - 1) - H(i, j + 1)]), t: [x / tile, zed / tile] as P2, c: grey(0.7 + 0.6 * nB(x * 0.8, 4, zed * 0.8)) }
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        // Out of sight under the others.
        if ([j * w + i, j * w + i + 1, (j + 1) * w + i, (j + 1) * w + i + 1].every((k) => up[k] < highest[k] - 0.004)) continue
        const q = [cell(i, j), cell(i, j + 1), cell(i + 1, j + 1), cell(i + 1, j)]
        for (const k of [0, 1, 2, 0, 2, 3]) soup.vertex(q[k].p, q[k].n, q[k].t, q[k].c)
      }
    }
    lay("wildDuff", 1.9)
    lay("wildEarth", 2.2)
    lay("wildMoss", 2.4)

    const open = (x: number, zed: number, more = 0) => p.open.some(([a, b, q]) => Math.hypot(x - a, zed - b) < q + more)
    const level = (x: number, zed: number, q: number) => p.level.some(([a, b]) => Math.hypot(x - a, zed - b) < q)
    // A random place, thinning away from the trail.
    const spot = (reach: number): P2 => {
      const zed = r(Math.max(z0, -40), Math.min(z1, 40))
      let i = 0
      while (i + 2 < path.length && (path[i][1] - zed) * (path[i + 1][1] - zed) > 0) i++
      const [a, b] = [path[i], path[i + 1]]
      const x = lerp(a[0], b[0], clamp((zed - a[1]) / (b[1] - a[1] || 1), 0, 1))
      return [x + (r() + r() - 1) * reach, zed]
    }
    // Sedge and wood grass in tussocks: long blades that arch and lie over.
    for (let i = 0, tries = 0; i < p.sedge && tries < p.sedge * 12; tries++) {
      const [x, zed] = spot(13)
      const d = offTrail(path, x, zed)
      if (d < p.width * 0.42 || ctx.blocked(x, zed)) continue
      const thick = nA(x * 0.42 + 3, 12, zed * 0.42) * 0.6 + nB(x * 1.5, 13, zed * 1.5) * 0.4
      if (thick + 0.09 * mossy(x, zed) < 0.36 + (d < p.width * 0.75 ? 0.1 : 0)) continue
      i++
      const low = level(x, zed, 0.8) ? 0.45 : 1
      const tall = lerp(0.22, 0.66, ss(thick, 0.36, 0.64)) * r(0.7, 1.25) * low * (d < p.width * 0.8 ? 0.6 : 1)
      const g = soft.of(r() < 0.18 ? "wildSedgeDry" : "wildSedge")
      const tuft = r()
      for (let k = 0, n = Math.round(r(6, 12)); k < n; k++) {
        const [a, q] = [r(0, TAU), r(0, 0.13)]
        const [bx, bz] = [x + Math.cos(a) * q, zed + Math.sin(a) * q]
        blade(g, [bx, height(x, zed) - 0.03, bz], a + r(-0.5, 0.5), tall * r(0.6, 1.2), r(0.0045, 0.0095), r(0.25, 1), clamp(tuft + r(-0.12, 0.12), 0, 1), d < 7 ? 3 : 2)
      }
    }
    // Ferns in stands: fronds rise from one crown, arch, and carry leaflets that shorten to the tip.
    for (let i = 0, tries = 0; i < p.ferns && tries < p.ferns * 30; tries++) {
      const [x, zed] = spot(20)
      const d = offTrail(path, x, zed)
      if (d < 1.7 || ctx.blocked(x, zed) || level(x, zed, 1.5)) continue
      const near = [0, 1, 2, 3, 4, 5].some((k) => ctx.blocked(x + Math.cos(k * 1.05) * 0.8, zed + Math.sin(k * 1.05) * 0.8))
      if (!near && nB(x * 0.35 + 20, 3, zed * 0.35) < 0.54) continue
      i++
      const L = r(0.55, 1.15) * (d < 3 || open(x, zed) ? 0.7 : 1)
      const tone = r()
      const n = Math.round(r(6, 10))
      const o: P3 = [x, height(x, zed) - 0.02, zed]
      for (let k = 0; k < n; k++) frond(soft.of("wildFern"), r, o, (k / n) * TAU + r(-0.3, 0.3), L * r(0.75, 1.15), r(0.5, 0.95), clamp(tone + r(-0.1, 0.1), 0, 1), d < 5 ? 22 : d < 9 ? 15 : 10)
    }
    // Saplings, holly and bramble under the big trees, never on the trail or in front of an eye.
    for (let i = 0, tries = 0; i < p.scrub && tries < p.scrub * 30; tries++) {
      const [x, zed] = spot(30)
      const d = offTrail(path, x, zed)
      if (d < 4.6 || ctx.blocked(x, zed) || open(x, zed, 0.8) || nA(x * 0.2 + 40, 2, zed * 0.2) < 0.42) continue
      i++
      const kind = r() < 0.5 ? "ash" : r() < 0.75 ? "oak" : "bare"
      const S = r(0.8, 2.3)
      const o: P3 = [x, height(x, zed), zed]
      for (let k = 0, n = Math.round(r(20, 34)); k < n; k++) {
        const a = r(0, TAU)
        const up = r(0.05, 1) ** 1.2
        const c = add(o, [Math.cos(a) * S * 0.28 * r(0, 1), up * S * 0.62, Math.sin(a) * S * 0.28 * r(0, 1)])
        const d1 = unit([Math.cos(a), r(0.1, 1.1), Math.sin(a)])
        spray(soft, r, "wildScrub", kind, c, d1, S * r(0.17, 0.3), unit(add(d1, UP, 0.5)), d < 12)
      }
      if (d < 14) for (let k = 0; k < 3; k++) pole(y.of("wildBark"), add(o, UP, -0.1), add(o, [r(-0.3, 0.3) * S, S * r(0.5, 0.9), r(-0.3, 0.3) * S]), 0.016, 0.005, grey(0.6), r, { sides: 4, crook: 0.03, knots: false })
    }
    // Dead poles that fell against their neighbours and never reached the ground.
    const fallen: P2[] = []
    for (let i = 0, tries = 0; i < 26 && tries < 1500; tries++) {
      const [x, zed] = spot(24)
      if (offTrail(path, x, zed) < 5.5 || ctx.blocked(x, zed) || open(x, zed, 1)) continue
      const [a, L, lean] = [r(0, TAU), r(5, 11), r(0.18, 0.6)]
      const at = (t: number, up = 0): P3 => [x + Math.cos(a) * L * lean * t, height(x, zed) - 0.1 + L * t * (1 - lean * 0.3) + up, zed + Math.sin(a) * L * lean * t]
      if (offTrail(path, at(1)[0], at(1)[2]) < 4.5 || open(at(0.5)[0], at(0.5)[2], 0.5)) continue
      // Apart from each other, or they stand like tent poles.
      if (fallen.some(([a1, b1]) => Math.hypot(x - a1, zed - b1) < 6)) continue
      fallen.push([x, zed])
      i++
      const name = r() < 0.12 ? "wildBirch" : "wildBark"
      const t0 = r(0.05, 0.1)
      pole(soft.of(name), at(0), at(1), t0, t0 * 0.35, grey(r(0.9, 1.3)), r, { sides: 7, crook: 0.05, knots: false })
      for (let k = 0; k < 4; k++) {
        const [f, b, l] = [r(0.3, 0.95), r(0, TAU), r(0.4, 1.6)]
        pole(soft.of(name), at(f), add(at(f), [Math.cos(b) * l, r(-0.2, 0.6) * l, Math.sin(b) * l]), t0 * 0.3, 0.006, grey(0.7), r, { sides: 4, crook: 0.06, knots: false })
      }
    }
    // Fallen leaves, thick where the moss is not and along the edges of the trail, each folded a little down its rib.
    for (let i = 0, tries = 0; i < p.leaves && tries < p.leaves * 8; tries++) {
      const [x, zed] = spot(9)
      if (ctx.blocked(x, zed)) continue
      const d = offTrail(path, x, zed)
      const lie = (1 - mossy(x, zed)) * 0.8 + (d > p.width * 0.35 && d < p.width * 0.9 ? 0.5 : 0) + nB(x * 1.1, 17, zed * 1.1) * 0.4 - (d < p.width * 0.35 ? 0.3 : 0)
      if (r() > lie) continue
      i++
      const [L, a] = [r(0.026, 0.05), r(0, TAU)]
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const h = height(x, zed) + 0.012
      const [t1, t2, t3] = [r(-0.1, 0.9), r(-0.2, 0.8), r(0, 0.9)]
      const at = (u: number, v: number, k: number): P3 => [x + (u * c - v * s) * L, h + Math.max(0, k) * L, zed + (u * s + v * c) * L]
      const tone = r(0.45, 1.25)
      const hue: P3 = r() < 0.6 ? [0.95, 0.62, 0.34] : r() < 0.6 ? [0.8, 0.66, 0.44] : [0.55, 0.42, 0.32]
      const col = mul(hue, tone)
      const g = soft.of("wildLitter")
      const [stem, tip] = [at(-1, 0, 0), at(1.05, 0, t3)]
      const [l1, l2, r1, r2] = [at(-0.35, 0.5, t1), at(0.45, 0.42, t1 + 0.1), at(-0.35, -0.5, t2), at(0.45, -0.42, t2 + 0.1)]
      for (const [q, k] of [[stem, 0.7], [r1, 1], [r2, 1], [stem, 0.7], [r2, 1], [tip, 0.9], [stem, 0.7], [tip, 0.9], [l2, 1], [stem, 0.7], [l2, 1], [l1, 1]] as [P3, number][]) g.vertex(q, UP, [q[0] * 3, q[2] * 3], mul(col, k))
    }
    // Sticks and stones.
    for (let i = 0; i < 230; i++) {
      const [x, zed] = spot(10)
      if (ctx.blocked(x, zed) || level(x, zed, 0.7)) continue
      const d = offTrail(path, x, zed)
      const [a, L] = [r(0, TAU), r(0.2, 0.9) * (d < 1.2 ? 0.5 : 1.5)]
      const [bx, bz] = [x + Math.cos(a) * L, zed + Math.sin(a) * L]
      const t = r(0.008, 0.02) * (d < 1.2 ? 0.6 : 1.4)
      pole(soft.of("wildBark"), [x, height(x, zed) + t, zed], [bx, height(bx, bz) + t * r(1, 2.4), bz], t, t * 0.4, grey(r(0.5, 0.95)), r, { sides: 5, crook: 0.03, knots: false })
      if (L > 0.5) { const m = r(0.4, 0.7); const e = a + r(0.4, 0.9); const o: P3 = [lerp(x, bx, m), height(x, zed) + t, lerp(zed, bz, m)]; pole(soft.of("wildBark"), o, [o[0] + Math.cos(e) * L * 0.4, o[1] + r(0, 0.09), o[2] + Math.sin(e) * L * 0.4], t * 0.6, t * 0.25, grey(0.7), r, { sides: 4, crook: 0.02, knots: false }) }
    }
    for (let i = 0; i < 420; i++) {
      const [x, zed] = spot(i % 3 ? 1.5 : 8)
      if (ctx.blocked(x, zed)) continue
      const q = r() ** 2.5 * 0.085 + 0.012
      const g = new THREE.IcosahedronGeometry(q, 1)
      const at = g.attributes.position
      for (let k = 0; k < at.count; k++) { const f = 0.75 + 0.5 * nB(at.getX(k) / q + i, at.getY(k) / q, at.getZ(k) / q); at.setXYZ(k, at.getX(k) * f, at.getY(k) * f * 0.62, at.getZ(k) * f * 0.85) }
      g.computeVertexNormals()
      ctx.b.add(g, ctx.mat("stone"), new THREE.Matrix4().makeRotationY(r(0, TAU)).setPosition(x, height(x, zed) + q * 0.12, zed), { skipSight: true })
      g.dispose()
    }
    y.pour()
    soft.pour()
  }
)

export const WILD = { wildTree, wildFloor }
