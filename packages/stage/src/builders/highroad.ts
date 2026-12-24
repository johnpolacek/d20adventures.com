import * as THREE from "three"
import { z } from "zod"
import { add, grey, lerp, lerp3, mul, type P2, type P3, turned, unit, UP } from "./fair"
import { bracken, shelf } from "./greenwood"
import { type BuildCtx, defineBuilder, num, size, vec2 } from "./types"
import { blade, held, hold, offTrail, seen, skin, through } from "./wild"
import { noise3 } from "./wilds"
import { cross, lump, lumps, type Soup, step as ss, Yard } from "./wyrmhall-kit"

// The Marquis Road as Opus 5.6 builds it: the old Asterian highway along the hillside, its kerbs and paving half lost under
// a cart road, with a wooded bank on one side and the ground falling away to the river on the other. Everything that grows
// stands on the same rises, which `Land` describes. Textures: scripts/stage-textures-road.mjs. Dressed by
// asset-library/alternatives/high-road.ts.

const TAU = Math.PI * 2
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ring = z.tuple([num(-400, 400), num(-400, 400), num(0, 120)])
const within = (rings: number[][], x: number, zed: number, more = 0) => rings.some(([a, b, q]) => Math.hypot(x - a, zed - b) < q + more)

// ── The lie of the land ──────────────────────────────────────────────────────
// Level by the road, out to `flat` metres on its right (+x) and its left. Beyond that the right climbs `bank` metres and
// the left falls `fall`. Ahead (-z) it all drops by `dip`, and behind it rises by `rise`.
export const land = z.object({ road: z.array(vec2).min(2).max(32), flat: z.tuple([num(0, 60), num(0, 60)]).default([6, 8.5]), bank: num(0, 60).default(0), fall: num(0, 80).default(0), dip: num(0, 60).default(0), rise: num(0, 60).default(0) }).strict()
export type Land = z.output<typeof land>
export const middle = (road: P2[], zed: number) => {
  for (let i = 0; i + 1 < road.length; i++) {
    const [[ax, az], [bx, bz]] = [road[i], road[i + 1]]
    if (zed <= az && zed >= bz) return lerp(ax, bx, (zed - az) / (bz - az || 1))
  }
  return zed > road[0][1] ? road[0][0] : road[road.length - 1][0]
}
export const lie = (l: Land) => {
  const road = l.road as P2[]
  return (x: number, zed: number) => {
    const d = x - middle(road, zed)
    const along = -l.dip * ss(-60, -240, zed) + l.rise * ss(46, 190, zed)
    if (d > 0) {
      const out = d - l.flat[0] - lump(zed * 0.16, 4) * 1.4
      if (out <= 0) return along
      return along + l.bank * (0.2 * ss(0, 4.2, out) + 0.8 * ss(1.5, 64, out)) + (lump(x * 0.13 + 5, zed * 0.13) - 0.5) * 1.3 * ss(1, 12, out)
    }
    const out = -d - l.flat[1] - lump(zed * 0.14, 9) * 1.6
    if (out <= 0) return along
    return along - l.fall * (0.09 * ss(0, 7, out) + 0.91 * ss(3, 96, out)) + (lump(x * 0.12 + 8, zed * 0.12) - 0.5) * 1.5 * ss(2, 14, out)
  }
}

// One of the set's own things, kept for what it blocks, with `child` drawn in its place where the land puts it. Inside the
// rings of `low` it is `stub` that is drawn, so a view stays open over the trees that stand there.
export const roadOn = defineBuilder(
  z.object({ land, as: held, height: size(60).optional(), size: size(12).optional(), girth: size(3).optional(), child: z.looseObject({ type: z.string() }), low: z.array(ring).max(40).default([]), stub: z.looseObject({ type: z.string() }).optional(), sink: num(-2, 3).default(0) }).strict(),
  (ctx, p) => {
    const given = { ...(p.height ? { height: p.height } : {}), ...(p.size ? { size: p.size } : {}) }
    // The set measures a trunk at its roots. A grown tree is measured above them.
    hold(ctx, p.as && { ...p.as, ...given, ...(p.girth ? { girth: p.girth } : {}) })
    const here = new THREE.Vector3().setFromMatrixPosition(ctx.frame)
    const h = lie(p.land)(here.x, here.z)
    const stub = p.stub && within(p.low, here.x, here.z)
    const lift = new THREE.Matrix4().makeTranslation(0, h - p.sink - here.y, 0)
    ctx.place(stub ? { ...p.stub! } : { ...p.child, ...given, ...(p.girth ? { girth: p.girth * 0.62 } : {}) }, lift, ctx.rand.fork("on"), "on")
  }
)

// ── Firs ─────────────────────────────────────────────────────────────────────
const FAN: P2[] = [[0, 0.5], [0.5, 0.5]]
const [HANG, SPIRE]: [P2, P2] = [[0, 0], [0.5, 0]]
// A strip of a picture two by two, laid along `at` and folded down either side of its middle.
function strip(s: Soup, at: (t: number) => P3, across: P3, wide: number, tent: number, cell: P2, parts: number, n: P3, tone: (t: number) => P3) {
  const put = (t: number, x: number) => s.vertex(add(add(at(t), across, x * wide), UP, -Math.abs(x) * tent), n, [cell[0] + 0.25 + x * 0.246, cell[1] + 0.004 + t * 0.492], tone(t))
  for (let j = 0; j < parts; j++) {
    const [a, b] = [j / parts, (j + 1) / parts]
    if (tent) for (const [x0, x1] of [[-1, 0], [0, 1]]) { put(a, x0); put(a, x1); put(b, x1); put(a, x0); put(b, x1); put(b, x0) }
    else { put(a, -1); put(a, 1); put(b, 1); put(a, -1); put(b, 1); put(b, -1) }
  }
}
// A whole tree on two crossed cards, for the far side of a valley. `kind` 0 and 1 are firs, 2 to 5 oaks.
function faraway(s: Soup, o: P3, H: number, kind: number, a: number, tone: P3) {
  const oak = kind > 1
  const W = H * (oak ? 0.56 : 0.25)
  const [u, v, dv] = oak ? [0.5 + ((kind - 2) % 2) * 0.25, kind < 4 ? 0.5 : 0, 0.5] : [kind * 0.25, 0, 1]
  for (const b of [a, a + Math.PI / 2]) {
    const [c, d] = [Math.cos(b) * W, Math.sin(b) * W]
    const q: [P3, P2][] = [[[o[0] - c, o[1], o[2] - d], [u + 0.002, v + 0.004]], [[o[0] + c, o[1], o[2] + d], [u + 0.248, v + 0.004]], [[o[0] + c, o[1] + H, o[2] + d], [u + 0.248, v + dv - 0.004]], [[o[0] - c, o[1] + H, o[2] - d], [u + 0.002, v + dv - 0.004]]]
    for (const k of [0, 1, 2, 0, 2, 3]) s.vertex(q[k][0], unit([0.25, 0.9, 0.1]), q[k][1], tone)
  }
}

export const roadFir = defineBuilder(
  z.object({
    height: size(60).default(18), detail: num(-1, 3).optional(), eyes: z.array(vec2).max(12).default([]),
    girth: size(3).optional(), full: num(0.3, 2).default(1),
    // How far up its lowest boughs hang, 0 to 1, and the rings [x, z, r] that no bough reaches into under `clear` metres.
    skirt: num(0, 0.8).default(0.05), wide: num(0.05, 0.4).default(0.168), open: z.array(ring).max(60).default([]), clear: num(1, 20).default(4),
  }).strict(),
  (ctx, p) => {
    const r = ctx.rand.fork("fir")
    const n3 = noise3(r.fork("n"))
    const here = new THREE.Vector3().setFromMatrixPosition(ctx.frame)
    const away = p.eyes.length ? Math.min(...p.eyes.map(([x, zed]) => Math.hypot(x - here.x, zed - here.z))) : 12
    const level = Math.round(p.detail ?? (away < 11 ? 3 : away < 24 ? 2 : away < 48 ? 1 : away < 80 ? 0 : -1))
    const soft = new Yard({ ...seen(ctx), rand: r })
    const H = p.height
    const own = r(0.8, 1.14)
    const cast: P3 = [r(0.86, 1.1), 1, r(0.8, 1.12)]
    if (level < 0) {
      faraway(soft.of("roadFar"), [0, -0.3, 0], H * 1.04, r() < 0.5 ? 0 : 1, r(0, TAU), mul(cast, own))
      soft.pour()
      return
    }
    const y = new Yard({ ...ctx, rand: r })
    const R = p.girth ?? H * r(0.0125, 0.017)
    const [la, lean] = [r(0, TAU), H * r(0, 0.018)]
    const mid = (h: number): P3 => { const k = clamp(h / H); return [Math.cos(la) * lean * k * k, h, Math.sin(la) * lean * k * k] }
    const wet = r(0, TAU)
    skin(y, "roadBark", [5, 7, 12, 20][level], [3, 5, 12, 22][level], {
      at: (t) => mid(lerp(-0.5, H * 0.95, t)),
      r: (a, t) => { const h = lerp(-0.5, H * 0.95, t); return R * (1 - 0.93 * clamp(h / (H * 0.95)) ** 0.9) * (1 + 0.5 * Math.exp(-Math.max(0, h) / (R * 2)) * (1 + 0.5 * Math.cos(a * 5 + wet)) + (n3(Math.cos(a) * 2, h * 0.7, Math.sin(a) * 2) - 0.5) * 0.16) + 0.01 },
      colour: (a, t) => { const h = lerp(-0.5, H * 0.95, t); const g = (0.72 + 0.5 * n3(Math.cos(a) * 3, h * 0.8, Math.sin(a) * 3)) * lerp(0.6, 1, ss(0, 0.8, h)) * lerp(1, 0.42, ss(H * 0.2, H * 0.5, h)); const m = clamp((0.4 + 0.6 * Math.cos(a - wet)) * (1 - ss(0.5, 2.6, h)) * 1.3 * ss(0.4, 0.62, n3(Math.cos(a) * 3 + 9, h * 2, Math.sin(a) * 3))); return [lerp(g, 0.55, m), lerp(g, 0.68, m), lerp(g, 0.26, m)] },
      tile: [0.9, 1.1], round: Math.max(1, Math.round((TAU * R) / 0.9)),
    }, (k) => k ** 1.3)

    const shut = (q: P3) => { const w = new THREE.Vector3(...q).applyMatrix4(ctx.frame); return w.y < p.clear && within(p.open, w.x, w.z, 0.2) }
    // Cool in the dark of the tree and warm where the sun is on it.
    const dyed = (k: number): P3 => { const f = clamp(k / 1.2); return [cast[0] * k * lerp(0.74, 1.1, f), k * lerp(0.94, 1.02, f), cast[2] * k * lerp(1.12, 0.84, f)] }
    const from = H * p.skirt * r(0.8, 1.3) + (level > 1 ? 0.6 : 0)
    const gap = [1.5, 1, 0.74, 0.56][level] * (H / 20) ** 0.6 / p.full
    const each = [4, 6, 8, 10][level]
    const cards = soft.of("roadFir")
    const dark = soft.of("roadFirDark")
    const tiers = soft.of("roadTier")
    const look = facing(ctx, p.eyes as P2[])
    let turn = r(0, TAU)
    // Some springs were good and some lean, so one tier stands out past the next.
    const spring = (h: number) => (level < 1 ? 0.36 + 0.95 * n3(h * 0.62, 2, 5) : 0.68 + 0.6 * n3(h * 0.75, 2, 5))
    for (let h = from; h < H * 0.95; h += gap * lerp(1.12, 0.55, h / H)) {
      const k = (h - from) / (H - from)
      const reach = (H * p.wide * (1 - k) ** 0.82 * lerp(0.72, 1, ss(0, 0.1, k)) + 0.12) * spring(h)
      turn += 2.4
      const n = Math.max(3, Math.round(each * lerp(1, 0.62, k)))
      // The dark of the tree: twigs hanging close about the stem, so it never shows as a bare pole.
      const stem = R * (1 - 0.93 * clamp(h / (H * 0.95)) ** 0.9)
      for (let i = 0, m = level > 2 ? 6 : level > 0 ? 2 : 3; i < m; i++) {
        const a = turn + (i / m) * TAU + r(-0.3, 0.3)
        const c: P3 = [Math.cos(a), 0, Math.sin(a)]
        if (shut(add(mid(h), UP, -gap * 0.6))) continue
        const low = gap * lerp(r(1.7, 2.5), r(0.7, 1.3), k)
        strip(dark, (t) => add(add(mid(h), c, stem + 0.05 + reach * 0.3 * t), UP, gap * 0.5 - low * t), [-Math.sin(a), 0, Math.cos(a)], reach * lerp(level < 1 ? 0.24 : 0.34, 0.15, k) + stem * 0.8, level > 2 ? reach * 0.06 : 0, FAN[i % 2], 1, unit(add(c, UP, 0.3)), (t) => dyed(own * lerp(0.3, 0.62, t)))
      }
      // Seen from any way off, a tier is boughs that reach out to both sides of the stem and droop, turned toward whoever
      // looks, with the sky between it and the next. Nearer, one stands behind the boughs, fills the
      // dark between them and throws the shade of them all.
      for (let i = 0, m = [2, 1, 1, 1][level]; i < m; i++) {
        const see = look(mid(h))
        const a = p.eyes.length ? Math.atan2(see[2], see[0]) + (i - (m - 1) / 2) * r(0.5, 0.95) : turn + (i / m) * Math.PI
        const c: P3 = [Math.cos(a), 0, Math.sin(a)]
        const face = c
        const w = reach * (level > 0 ? r(0.4, 0.66) : r() < 0.3 ? r(1.05, 1.36) : r(0.56, 0.98)) + 0.05
        const tall = gap * lerp(1, 0.62, k) * r(0.86, 1.2) + w * lerp(0.12, 0.3, k)
        const out = reach * 0.3
        const top = add(add(add(mid(h), UP, gap * r(0.05, 0.42)), c, stem + out * r(-0.4, 0.9)), [-c[2], 0, c[0]], reach * r(-0.28, 0.28))
        if (shut(add(add(top, UP, -tall), c, out))) continue
        const deep = lerp(0.8, 1.06, k) * own * r(0.8, 1.2) * (level > 0 ? 0.72 : 1)
        const tip = r(-0.12, 0.12)
        strip(tiers, (t) => add(add(top, UP, -tall * (1 - t)), c, out * (1 - t) ** 0.8), [-face[2], tip, face[0]], w, level > 0 ? w * 0.16 : 0, QUADS[Math.floor(r(0, 3.99))], 1, unit(add(add(mul(c, 0.7), UP, 0.7), face, 0.3)), (t) => dyed(deep * lerp(1.16, 0.5, t)))
      }
      // High up, where whorls are thin, short boughs fill in between one and the next.
      const fill = level > 2 && k > 0.4 ? 4 : 0
      for (let i = 0; i < (level > 0 ? n + fill : 0); i++) {
        const a = turn + (i / n) * TAU + r(-0.34, 0.34) + (i < n ? 0 : 0.5)
        const L = reach * r(0.62, 1.22) * (level < 1 ? 1.1 : 1) * (i < n ? 1 : 0.62)
        const [d, e]: [P3, P3] = [[Math.cos(a), 0, Math.sin(a)], [-Math.sin(a), 0, Math.cos(a)]]
        // Low boughs hang under their own weight and turn up at the tip. High ones still reach for the light.
        const [rise, drop, curl] = [lerp(-0.34, 0.5, k ** 1.5) + r(-0.12, 0.1), lerp(0.62, 0.2, k) * r(0.7, 1.25), r(0.2, 0.42)]
        const o = add(mid(h), UP, (i < n ? r(-0.3, 0.3) : r(0.3, 0.7)) * gap)
        const at = (t: number): P3 => add(add(o, d, L * t), UP, L * (rise * t - drop * t * t + curl * t ** 4))
        if (shut(at(0.7))) continue
        const deep = lerp(0.66, 1, k) * own * r(0.8, 1.16)
        const tone = (t: number): P3 => dyed(deep * lerp(0.34, 1.3, t ** 0.9))
        const up = unit(add(add(mul(d, 0.5), UP, 0.8), e, r(-0.18, 0.18)))
        // Under each bough its twigs hang, and shade the bough below.
        if (level > 2 || (level > 0 && r() < 0.55)) strip(dark, (t) => add(at(t * 0.94), UP, -0.03), UP, L * 0.22, 0, HANG, level > 2 ? 3 : 1, unit(add(d, UP, 0.4)), (t) => dyed(deep * lerp(0.34, 0.8, t)))
        strip(level > 0 && r() < 0.26 ? dark : cards, at, unit(add(e, UP, r(-0.42, 0.42))), L * (level < 1 ? 0.52 : r(0.26, 0.38)), L * r(0.1, 0.24), FAN[r() < 0.5 ? 0 : 1], [1, 2, 2, 5][level], up, tone)
        // Close to, a bough parts into lesser fans that stand off it.
        if (level > 2 || (level > 1 && r() < 0.25)) for (const side of [-1, 1]) {
          const t0 = r(0.22, 0.52)
          const [b, M] = [a + side * r(0.42, 0.8), L * (1 - t0) * r(0.72, 1.05)]
          const [f, g]: [P3, P3] = [[Math.cos(b), 0, Math.sin(b)], [-Math.sin(b), 0, Math.cos(b)]]
          const c = at(t0)
          const slope = rise - 2 * drop * t0
          strip(cards, (t) => add(add(c, f, M * t), UP, M * (slope * t - drop * 0.7 * t * t + curl * t ** 4) + 0.03), g, M * 0.42, M * r(0.1, 0.22), FAN[r() < 0.5 ? 0 : 1], level > 2 ? 4 : 2, up, (t) => dyed(deep * lerp(0.5, 1.32, t)))
        }
      }
    }
    const tip = H * 0.13
    const q = mid(H * 0.9)
    for (let i = 0; i < (level > 0 ? 3 : 2); i++) { const a = turn + (i * Math.PI) / (level > 0 ? 3 : 2); strip(cards, (t) => add(q, UP, tip * t), [Math.cos(a), 0, Math.sin(a)], tip * 0.17, 0, SPIRE, 1, unit([0.2, 1, 0.1]), (t) => mul(cast, own * lerp(0.8, 1.1, t))) }
    y.pour()
    soft.pour()
  }
)

// The way from a place in a tree to the nearest eye, in the tree's own turn, so its cards can lean toward whoever looks.
function facing(ctx: BuildCtx, eyes: P2[]) {
  const back = new THREE.Matrix4().extractRotation(ctx.frame).invert()
  const here = new THREE.Vector3().setFromMatrixPosition(ctx.frame)
  const eye = eyes.reduce<P2 | null>((b, e) => (!b || Math.hypot(e[0] - here.x, e[1] - here.z) < Math.hypot(b[0] - here.x, b[1] - here.z) ? e : b), null)
  return (q: P3): P3 => {
    if (!eye) return [0, 0, 0]
    const w = new THREE.Vector3(...q).applyMatrix4(ctx.frame)
    return new THREE.Vector3(eye[0] - w.x, 1.6 - w.y, eye[1] - w.z).normalize().applyMatrix4(back).toArray() as P3
  }
}

// ── Oaks ─────────────────────────────────────────────────────────────────────
// A broad old tree whose leaf stands in rounded masses, light on top and dark beneath, with the sky and its own limbs seen
// between them.
export const roadOak = defineBuilder(
  z.object({
    height: size(40).default(12), girth: size(3).optional(), detail: num(-1, 3).optional(), eyes: z.array(vec2).max(12).default([]),
    // The crown's breadth and where its underside hangs, as shares of the height, and how much leaf it carries.
    wide: num(0.3, 1.6).default(0.86), low: num(0, 0.7).default(0.26), full: num(0.3, 3).default(1),
    open: z.array(ring).max(60).default([]), clear: num(1, 20).default(4),
    // The way to the sun, and where it has to land [x, y, z, r]: leaf along those rays is drawn but throws no shadow.
    sun: z.tuple([num(-1, 1), num(-1, 1), num(-1, 1)]).optional(), pools: z.array(z.tuple([num(-60, 60), num(-2, 20), num(-60, 60), num(0, 12)])).max(12).default([]),
  }).strict(),
  (ctx, p) => {
    const r = ctx.rand.fork("oak")
    const n3 = noise3(r.fork("n"))
    const here = new THREE.Vector3().setFromMatrixPosition(ctx.frame)
    const away = p.eyes.length ? Math.min(...p.eyes.map(([x, zed]) => Math.hypot(x - here.x, zed - here.z))) : 12
    const level = Math.round(p.detail ?? (away < 11 ? 3 : away < 24 ? 2 : away < 44 ? 1 : away < 74 ? 0 : -1))
    const soft = new Yard({ ...seen(ctx), rand: r })
    const H = p.height
    const own = r(0.82, 1.12)
    const cast: P3 = [r(0.84, 1.08), 1, r(0.78, 1.16)]
    if (level < 0) {
      faraway(soft.of("roadFar"), [0, -0.3, 0], H * 1.05, 2 + Math.floor(r(0, 3.99)), r(0, TAU), mul(cast, own))
      soft.pour()
      return
    }
    const y = new Yard({ ...ctx, rand: r })
    const R = p.girth ?? H * r(0.026, 0.034)
    const [bw, base] = [H * p.wide * 0.5, H * p.low]
    const part = H * r(0.24, 0.32)
    const [la, lean] = [r(0, TAU), H * r(0.01, 0.04)]
    const mid = (h: number): P3 => { const k = clamp(h / H); return [Math.cos(la) * lean * k + (n3(h * 0.4, 3, 7) - 0.5) * R * ss(0.4, 2, h), h, Math.sin(la) * lean * k + (n3(8, h * 0.4, 1) - 0.5) * R * ss(0.4, 2, h)] }
    const wet = r(0, TAU)
    const furrow = (a: number, h: number) => (1 - Math.abs(n3(Math.cos(a) * 9 + 5, h * 0.7, Math.sin(a) * 9) * 2 - 1)) ** 3
    const spurs = Array.from({ length: 6 }, (_, i) => [(i / 6) * TAU + r(-0.4, 0.4), r(0.3, 0.9)])
    const girth = (a: number, h: number) => {
      let q = R * (1 - 0.2 * clamp(h / part)) * (1 + 0.3 * Math.exp(-Math.max(0, h) / (R * 1.6)) + 0.16 * (n3(Math.cos(a) * 1.4, h * 0.6, Math.sin(a) * 1.4) - 0.5) + 0.24 * ss(part * 0.7, part, h))
      for (const [b, out] of spurs) { const d = Math.atan2(Math.sin(a - b), Math.cos(a - b)) / 0.32; q += R * out * Math.exp(-d * d) * (1 - clamp(h / (R * 3.4))) ** 2.2 }
      return q * (level > 1 ? 1 - 0.07 * furrow(a, h) : 1)
    }
    const barked = (a: number, h: number, n: P3): P3 => { const g = own * (0.72 + 0.46 * n3(Math.cos(a) * 4, h * 1.4, Math.sin(a) * 4)) * lerp(0.6, 1, ss(-0.1, 0.8, h)) * (level > 1 ? 1 - 0.4 * furrow(a, h) : 1); const m = clamp((0.3 + 0.7 * Math.cos(a - wet)) * (1 - ss(0.8, 3.4, h)) * 1.4 + 0.8 * ss(0.3, 0.8, n[1])) * ss(0.4, 0.62, n3(Math.cos(a) * 3 + 9, h * 1.6, Math.sin(a) * 3)); return [lerp(g, 0.54, m), lerp(g, 0.7, m), lerp(g, 0.28, m)] }
    skin(y, "greenBark", [6, 9, 18, 34][level], [3, 6, 16, 30][level], { at: (t) => mid(lerp(-0.4, part, t)), r: (a, t) => girth(a, lerp(-0.4, part, t)), colour: (a, t, n) => barked(a, lerp(-0.4, part, t), n), tile: [0.95, 1.1], round: Math.max(1, Math.round((TAU * R) / 0.95)) }, (k) => k ** 1.4)

    // Where the masses of leaf stand: over a dome, ragged, with some gone. Those over the crown are smaller and closer.
    const shut = (q: P3, more: number) => { const w = new THREE.Vector3(...q).applyMatrix4(ctx.frame); return w.y - more * 0.7 < p.clear && within(p.open, w.x, w.z, more * 0.8) }
    const tall = H - base
    const many = Math.round([9, 14, 24, 32][level] * lerp(0.8, 1.2, p.full / 2))
    const masses: { c: P3; q: number }[] = []
    for (let i = 0; i < many; i++) {
      const f = (i + 0.5) / many
      const a = i * 2.39996 + r(-0.5, 0.5)
      const up = lerp(-0.86, 1, f ** 0.86)
      const ring = Math.sqrt(Math.max(0, 1 - up * up))
      const rag = 0.66 + 0.6 * n3(Math.cos(a) * 1.5 + 3, up * 1.6, Math.sin(a) * 1.5)
      const q = bw * r(0.18, 0.35) * lerp(1.12, 0.86, f) * [1.34, 1.14, 1, 0.92][level]
      const c: P3 = add(mid(base + tall * 0.46), [Math.cos(a) * ring * (bw - q * 0.6) * rag, up * (tall * 0.5 - q * 0.4), Math.sin(a) * ring * (bw - q * 0.6) * rag])
      if (shut(c, q)) continue
      masses.push({ c, q })
    }
    const heart = add(mid(base + tall * 0.42), UP, 0)
    const toSun = p.sun && unit(p.sun as P3)
    const pooled = (q: P3) => {
      if (!toSun || !p.pools.length) return false
      const w = new THREE.Vector3(...q).applyMatrix4(ctx.frame)
      return p.pools.some(([x, h, zed, reach]) => { const from: P3 = [w.x - x, w.y - h, w.z - zed]; const up = from[0] * toSun[0] + from[1] * toSun[1] + from[2] * toSun[2]; return up > 0 && Math.hypot(...add(from, toSun, -up)) < reach })
    }
    // Limbs run up from the fork, and each mass is borne on a bough off the nearest.
    const limb = (pts: P3[], r0: number, r1: number, fine: number) => {
      const at = through(pts)
      const s = r(0, 9)
      if (fine >= 0) skin(y, "greenBark", [4, 6, 8, 10][fine], [3, 4, 8, 14][fine], { at, tile: [0.9, 1], round: Math.max(1, Math.round((TAU * r0) / 0.9)), r: (a, t) => lerp(r0, r1, t ** 0.85) * (1 + (n3(Math.cos(a) + s, t * 6, Math.sin(a)) - 0.5) * 0.3 + (fine > 1 ? 0.16 * ss(0.6, 0.9, n3(Math.cos(a) * 0.9 + s, t * 11, Math.sin(a) * 0.9)) : 0)), colour: (_, t, n) => { const m = 0.7 * ss(0.3, 0.9, n[1]) * ss(0.36, 0.6, n3(t * 6, s, 2)); const g = own * (0.7 + 0.4 * n3(t * 9, s, 4)); return [lerp(g, 0.5, m), lerp(g, 0.64, m), lerp(g, 0.26, m)] } })
      return at
    }
    const arms = level > 1 ? 5 : 4
    const a0 = r(0, TAU)
    const lines = Array.from({ length: arms }, (_, i) => {
      const a = a0 + (i / arms) * TAU + r(-0.3, 0.3)
      const [reach, top] = [i ? bw * r(0.42, 0.66) : bw * 0.12, i ? base + tall * r(0.5, 0.78) : H * 0.88]
      const at = (d: number, k: number, w = 0): P3 => { const c = mid(lerp(part, top, k)); return [c[0] + Math.cos(a + w) * reach * d, c[1], c[2] + Math.sin(a + w) * reach * d] }
      const w = r(-0.35, 0.35)
      const from = add(mid(part - R * 1.7), [Math.cos(a), 0, Math.sin(a)], i ? R * 0.3 : 0)
      // It grew by turns, a little to one side and then the other.
      const kink = (q: P3, k: number): P3 => add(q, [r(-1, 1), r(-0.5, 0.5), r(-1, 1)], R * k)
      return limb([from, kink(at(0.3, 0.08), 0.4), kink(at(0.5, 0.24, w * 0.8), 0.7), kink(at(0.7, 0.44, w), 0.8), kink(at(0.88, 0.7, w * 0.4), 0.8), at(1, 1, w)], R * (i ? 0.56 : 0.62), R * 0.1, level)
    })
    const long = [2.6, 1.9, 1.35, 1.04][level]
    // The clusters turn half toward the nearest eye, so none is seen edge on.
    const toEye = facing(ctx, p.eyes as P2[])
    for (const { c, q } of masses) {
      // A mass the open lanes have cut away has no bough either.
      if (shut(add(c, UP, -q * 0.3), q * 0.4)) continue
      const look = toEye(c)
      if (level > 0) {
        let [best, from] = [1e9, c]
        for (const at of lines) for (const t of [0.3, 0.42, 0.54, 0.66, 0.78, 0.9]) { const o = at(t); const d = Math.hypot(...add(o, c, -1)) + (o[1] > c[1] ? (o[1] - c[1]) * 1.5 : 0); if (d < best) [best, from] = [d, o] }
        const m = lerp3(from, c, 0.5)
        limb([from, add(m, [r(-0.2, 0.2), r(0.05, 0.3), r(-0.2, 0.2)], best * 0.3), c], R * lerp(0.13, 0.24, clamp(best / bw)), R * 0.05, level - 2)
      }
      const out = unit(add(c, heart, -1))
      const count = Math.round(((q / long) ** 2) * [11, 13, 18, 26][level] * p.full) + 4
      for (let i = 0; i < count; i++) {
        const [a, h] = [i * 2.39996 + r(-0.4, 0.4), 1 - ((i + r()) / count) * 1.7]
        const w = Math.sqrt(Math.max(0, 1 - h * h))
        const f: P3 = [Math.cos(a) * w, h, Math.sin(a) * w]
        const lump0 = 0.74 + 0.46 * n3(f[0] * 1.8 + c[0], f[1] * 1.8 + c[1], f[2] * 1.8 + c[2])
        const L = long * r(0.5, 1.2)
        // Clusters stand upright round the mass, facing out. One in six stands off it, tipped, to break its edge.
        const loose = r() < 0.16
        const o = add(c, [f[0], f[1] * 0.78, f[2]], q * lump0 * (loose ? r(0.96, 1.2) : r(0.62, 0.92)))
        const face = unit(add(add([f[0] * 0.7, f[1] * 0.35, f[2] * 0.7], look, 1.5), [r(-1, 1), r(-0.4, 0.7), r(-1, 1)], 0.32))
        const side = unit(cross(UP, face))
        const d = unit(add(cross(face, side), side, loose ? r(-1.1, 1.1) : r(-0.42, 0.42)))
        const from = add(o, d, -L * 0.5)
        if (shut(add(o, d, -L * 0.2), L * 0.3)) continue
        // The top of each mass takes the sun. Its underside, and whatever stands within the crown, is in the dark.
        const deep = clamp(0.5 + 0.5 * (f[0] * out[0] + f[1] * out[1] + f[2] * out[2]))
        const light = lerp(0.24, 1.3, ss(-0.42, 0.7, h * 0.72 + (deep - 0.5) * 0.7)) * lerp(0.56, 1.08, clamp((c[1] - base) / tall + 0.15)) * r(0.84, 1.14)
        const warm = clamp((light - 0.3) / 0.9)
        const tone: P3 = [light * cast[0] * own * lerp(0.5, 1.14, warm) * r(0.92, 1.08), light * own * lerp(0.92, 1.02, warm), light * cast[2] * own * lerp(1.4, 0.78, warm)]
        const name = level < 1 ? "roadLeafFar" : light < 0.6 ? "roadLeafDark" : pooled(o) ? "roadLeafLit" : "roadLeaf"
        shelf(soft.of(name), from, d, face, L, L * (r() < 0.5 ? 1.04 : -1.04), r(0, 0.2), LEAF[Math.floor(r(0, 3.99))], unit(add(add(mul(f, 0.8), out, 0.3), UP, 0.42)), tone)
      }
    }
    y.pour()
    soft.pour()
  }
)
const LEAF: P2[] = [[0, 0.5], [0.5, 0.5], [0, 0], [0.5, 0]]

// ── The road and its verges ──────────────────────────────────────────────────
const QUADS: P2[] = [[0, 0.5], [0.5, 0.5], [0, 0], [0.5, 0]]
export const roadFloor = defineBuilder(
  z.object({
    land, width: size(8).default(4.4), area: z.tuple([num(-60, 0), num(-60, 0), num(0, 60), num(0, 60)]),
    eyes: z.array(vec2).min(1).max(12),
    // How much of the old paving still shows, and of the kerb along it.
    paved: num(0, 1).default(0.5), kerb: num(0, 1).default(0.8),
    // Rings [x, z, r]: where someone stands or a camera looks through, so growth stays low, feet that growth gathers at,
    // and ground trodden bare.
    low: z.array(ring).max(60).default([]), feet: z.array(ring).max(60).default([]), worn: z.array(ring).max(40).default([]),
    tall: z.array(ring).max(60).default([]), fern: z.array(ring).max(80).default([]),
    // How far the wood's leaf mould comes in from the trees, 0 for an open road and 1 for one under great trees.
    shade: num(0, 1).default(0),
    sward: z.number().int().min(0).max(120000).default(70000), blades: z.number().int().min(0).max(20000).default(1300), ferns: z.number().int().min(0).max(2000).default(260), flowers: z.number().int().min(0).max(4000).default(700), broad: z.number().int().min(0).max(2000).default(190), leaves: z.number().int().min(0).max(20000).default(1200),
  }).strict(),
  (ctx, p) => {
    const r = ctx.rand
    const [nA, nB] = [noise3(r.fork("a")), noise3(r.fork("b"))]
    const y = new Yard(ctx)
    const soft = new Yard({ ...seen(ctx), rand: r })
    const road = p.land.road as P2[]
    const lay = lie(p.land)
    const W = p.width / 2
    const [x0, z0, x1, z1] = p.area
    const off = (x: number, zed: number) => { const d = offTrail(road, x, zed); return x < middle(road, zed) ? -d : d }
    // 1 on the road, 0 on the verge, with a ragged edge.
    const bed = (x: number, zed: number, d = Math.abs(off(x, zed))) => {
      let k = 1 - ss(W - 0.3, W + 0.42, d + (nB(x * 1.1, 6, zed * 1.1) - 0.5) * lerp(1.7, 0.9, p.shade) + (nA(x * 0.33, 2, zed * 0.33) - 0.5) * 0.7)
      // Out in the open, trodden ground is the road's own dust.
      if (!p.shade) for (const [a, b, q] of p.worn) k = Math.max(k, 0.86 * (1 - ss(q * 0.5, q * 1.1, Math.hypot(x - a, zed - b) + (nB(x * 1.7, 16, zed * 1.7) - 0.5) * 1.1)))
      return k
    }
    const wheel = (d: number) => Math.exp(-(((Math.abs(d) - 0.86) / 0.19) ** 2)) + 0.45 * Math.exp(-(((d - 1.5) / 0.16) ** 2)) + 0.4 * Math.exp(-(((d + 0.42) / 0.14) ** 2))
    const calm = (x: number, zed: number) => { let k = 1; for (const [a, b, q] of p.low) k = Math.min(k, ss(q * 0.7, q + 1.2, Math.hypot(x - a, zed - b))); return k }
    const height = (x: number, zed: number) => {
      const d = off(x, zed)
      const m = Math.abs(d)
      const on = 1 - ss(W - 0.2, W + 0.5, m)
      const rough = (nB(x * 2.3, 3, zed * 2.3) - 0.5) * 0.035 + (nB(x * 6.1, 5, zed * 6.1) - 0.5) * 0.014
      const way = 0.03 + 0.05 * (1 - (d / W) ** 2) * on - 0.1 * wheel(d) * (0.4 + 0.9 * nA(x * 0.5, 8, zed * 0.22)) * on + rough
      const swell = ((nA(x * 0.2, 1, zed * 0.2) - 0.35) * 0.32 + (nA(x * 0.7, 5, zed * 0.7) - 0.5) * 0.12) * ss(W + 0.6, W + 2.6, m) * lerp(0.25, 1, calm(x, zed)) - 0.07 * Math.exp(-(((m - W - 0.8) / 0.34) ** 2))
      return lay(x, zed) + lerp(swell + rough * 0.6, way, on)
    }
    const bare = (x: number, zed: number) => {
      let k = ss(0.53, 0.7, nA(x * 0.26 + 7, 9, zed * 0.26) * 0.62 + nB(x * 1.3, 2, zed * 1.3) * 0.38) * lerp(0.56, 0.8, p.shade)
      if (p.shade) k = Math.max(k, p.shade * ss(W + 1.2, W + 4.5, Math.abs(off(x, zed)) + (nB(x * 0.9, 31, zed * 0.9) - 0.5) * 2.4))
      if (p.shade) for (const [a, b, q] of p.worn) k = Math.max(k, 1 - ss(q * 0.55, q, Math.hypot(x - a, zed - b) + (nB(x * 1.7, 16, zed * 1.7) - 0.5) * 0.8))
      return k
    }

    // Three skins, each rising through the others where its ground takes over: turf, leaf mould and the stony bed.
    const step = 0.3
    const [nx, nz] = [Math.round((x1 - x0) / step), Math.round((z1 - z0) / step)]
    const w = nx + 1
    const N = w * (nz + 1)
    const [jx, jz] = [0, 1].map(() => { const q = r.fork("shake"); return Float32Array.from({ length: N }, () => q(-0.32, 0.32) * step) })
    const gx = (i: number, j: number) => lerp(x0, x1, i / nx) + (i && i < nx ? jx[j * w + i] : 0)
    const gz = (i: number, j: number) => lerp(z0, z1, j / nz) + (j && j < nz ? jz[j * w + i] : 0)
    const [base, stony, mould, dist] = [new Float32Array(N), new Float32Array(N), new Float32Array(N), new Float32Array(N)]
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const [x, zed, k] = [gx(i, j), gz(i, j), j * w + i]; dist[k] = off(x, zed); base[k] = height(x, zed); stony[k] = bed(x, zed, Math.abs(dist[k])); mould[k] = bare(x, zed) }
    const pave = (name: string, over: (k: number) => number, tile: number, tone: (x: number, zed: number, k: number) => P3) => {
      const s = y.of(name)
      const H = (i: number, j: number) => { const k = clamp(j, 0, nz) * w + clamp(i, 0, nx); return base[k] + over(k) }
      const cell = (i: number, j: number) => ({ p: [gx(i, j), H(i, j), gz(i, j)] as P3, n: unit([H(i - 1, j) - H(i + 1, j), step * 2, H(i, j - 1) - H(i, j + 1)]), t: [gx(i, j) / tile, gz(i, j) / tile] as P2, c: tone(gx(i, j), gz(i, j), j * w + i) })
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        if ([j * w + i, j * w + i + 1, (j + 1) * w + i, (j + 1) * w + i + 1].every((k) => over(k) < -0.004)) continue
        const q = [cell(i, j), cell(i, j + 1), cell(i + 1, j + 1), cell(i + 1, j)]
        for (const k of [0, 1, 2, 0, 2, 3]) s.vertex(q[k].p, q[k].n, q[k].t, q[k].c)
      }
    }
    const patch = (x: number, zed: number) => 0.74 + 0.5 * nB(x * 0.7, 4, zed * 0.7)
    const grass = (k: number) => Math.min(0.5 - mould[k], 0.5 - stony[k]) * 0.06
    pave("roadSward", grass, 1.5, (x, zed) => { const g = patch(x, zed); return [g * 0.98, g, g * 0.66] })
    if (mould.some((k) => k > 0.45)) pave("roadMould", (k) => Math.min(mould[k] - 0.5, 0.5 - stony[k]) * 0.06, 1.6, (x, zed) => mul([1, 0.92, 0.8], patch(x, zed)))
    pave("roadBed", (k) => (stony[k] - 0.5) * 0.07, 1.9, (x, zed, k) => {
      // Dust on the crown, damp in the ruts, and earth creeping in from the sides.
      const d = dist[k]
      const damp = clamp(wheel(d) * (0.5 + 0.7 * nA(x * 0.5, 8, zed * 0.22)))
      const g = lerp(1.04, 0.46, damp) * (0.74 + 0.52 * nB(x * 0.9, 14, zed * 0.9)) * lerp(1, 0.8, ss(W * 0.6, W, Math.abs(d)))
      // Pale dust here and red or grey earth there, as the cuttings and the stone beneath it change.
      const [red, ash] = [ss(0.5, 0.72, nA(x * 0.55 + 3, 23, zed * 0.4)), ss(0.52, 0.7, nB(x * 0.5, 24, zed * 0.36))]
      const green = 0.3 * ss(0.5, 0.75, nB(x * 0.8, 21, zed * 0.8)) * ss(0.3, 1, Math.abs(d) / W)
      return [g * lerp(1.02, 0.8, green) * (1 + 0.1 * red - 0.16 * ash), g * lerp(0.94, 0.94, green) * (1 - 0.1 * red - 0.08 * ash), g * lerp(0.8, 0.5, green) * (1 - 0.24 * red + 0.06 * ash)]
    })
    // Beyond it the same land runs out, coarser the farther it goes.
    const plain = (step1: number, [a0, b0, a1, b1]: number[], [i0, j0, i1, j1]: number[]) => {
      const s = y.of("roadSward")
      const bedded = y.of("roadBed")
      const spot = (x: number, zed: number): P3 => [x, lay(x, zed) + (nA(x * 0.2, 1, zed * 0.2) - 0.35) * 0.3 * ss(4, 8, Math.abs(off(x, zed))) - 0.05, zed]
      for (let x = a0; x < a1 - 1e-6; x += step1) for (let zed = b0; zed < b1 - 1e-6; zed += step1) {
        if (x >= i0 - 1e-6 && x + step1 <= i1 + 1e-6 && zed >= j0 - 1e-6 && zed + step1 <= j1 + 1e-6) continue
        const q = [spot(x, zed), spot(x, zed + step1), spot(x + step1, zed + step1), spot(x + step1, zed)]
        const flat = unit(cross(add(q[2], q[0], -1), add(q[3], q[1], -1)))
        const n = flat[1] < 0 ? mul(flat, -1) : flat
        const soup = Math.abs(off(x + step1 / 2, zed + step1 / 2)) < W + 0.2 ? bedded : s
        for (const k of [0, 1, 2, 0, 2, 3]) { const g = patch(q[k][0], q[k][2]) * (0.62 + 0.6 * lump(q[k][0] * 0.11, q[k][2] * 0.11 + 5)); soup.vertex(q[k], n, [q[k][0] / 2.1, q[k][2] / 2.1], soup === s ? [g * 0.94, g, g * 0.62] : [g, g * 0.94, g * 0.8]) }
      }
    }
    const [m0, n0, m1, n1] = [x0 - 24, z0 - 60, x1 + 24, z1 + 24]
    plain(1.5, [m0, n0, m1, n1], [x0 + 0.01, z0 + 0.01, x1 - 0.01, z1 - 0.01])
    plain(6, [m0 - 96, n0 - 156, m1 + 96, n1 + 120], [m0, n0, m1, n1])

    // ── Old stone ──
    // One stone set in the ground: worn round at its edges, tipped a little, cracked and mossed.
    const flag = (rim: P2[], lift: number, tone: number, moss: number, deep = 0.09) => {
      const s = y.of("roadStone")
      const m = rim.length
      const c: P2 = [rim.reduce((a, q) => a + q[0], 0) / m, rim.reduce((a, q) => a + q[1], 0) / m]
      const [tipX, tipZ, spin] = [r(-0.05, 0.05), r(-0.05, 0.05), r(0, TAU)]
      const cast: P3 = r() < 0.5 ? [1.05, 0.98, 0.88] : [0.95, 0.97, 0.95]
      const h0 = height(c[0], c[1])
      const ks = [0, 0.42, 0.74, 0.92, 0.99, 1.01]
      const g = ks.map((k, j) => rim.map((q): P3 => {
        const [x, zed] = [lerp(c[0], q[0], k), lerp(c[1], q[1], k)]
        return [x, h0 + lift + (x - c[0]) * tipX + (zed - c[1]) * tipZ + (nB(x * 3, 71, zed * 3) - 0.5) * 0.03 + (nB(x * 10, 73, zed * 10) - 0.5) * 0.01 - [0, 0, 0.002, 0.009, 0.03, deep][j], zed]
      }))
      const run = [0]
      for (let i = 0; i < m; i++) run.push(run[i] + Math.hypot(rim[(i + 1) % m][0] - rim[i][0], rim[(i + 1) % m][1] - rim[i][1]))
      const put = (i: number, j: number, side: boolean) => {
        const q = g[j][i % m]
        let n = unit(cross(add(g[j][(i + 1) % m], g[j][(i + m - 1) % m], -1), add(g[Math.min(ks.length - 1, j + 1)][i % m], g[Math.max(0, j - 1)][i % m], -1)))
        if (j === 0 || !Number.isFinite(n[0])) n = UP
        if (n[1] < 0) n = mul(n, -1)
        const green = clamp(ss(0.5, 0.7, nB(q[0] * 2 + 5, 74, q[2] * 2) * 0.7 + nB(q[0] * 7, 75, q[2] * 7) * 0.3 + (j > 2 ? 0.16 : 0)) * moss)
        const k = tone * (0.76 + 0.48 * nB(q[0] * 2.4, 76, q[2] * 2.4)) * [1, 1, 1, 0.9, 0.62, 0.42][j]
        // Dirt has washed over its edges, and lies in its hollows.
        const dirt = clamp((j > 3 ? 0.8 : ss(0.5, 1, ks[j]) * 0.75) * ss(0.3, 0.6, nB(q[0] * 3 + 9, 77, q[2] * 3)) + 0.5 * ss(0.62, 0.76, nB(q[0] * 1.6, 78, q[2] * 1.6)))
        const [a, b] = [Math.cos(spin), Math.sin(spin)]
        // The picture lies flat on top, and turns the arris to run round the side.
        const uv: P2 = side ? [run[i] / 1.1 + c[0], (q[1] - h0) / 1.1 + spin] : [(q[0] * a - q[2] * b) / 1.1 + c[0], (q[0] * b + q[2] * a) / 1.1]
        s.vertex(q, n, uv, lerp3([lerp(k * cast[0], k * 0.58, green), lerp(k * cast[1], k * 0.72, green), lerp(k * cast[2], k * 0.26, green)], [0.5 * k, 0.39 * k, 0.27 * k], dirt * (1 - green)))
      }
      // Well off, two of its rings are left out.
      const js = Math.min(...p.eyes.map(([a, b]) => Math.hypot(c[0] - a, c[1] - b))) > 8 ? [0, 2, 4, 5] : [0, 1, 2, 3, 4, 5]
      for (let q = 0; q + 1 < js.length; q++) for (let i = 0; i < m; i++) { const [j, k] = [js[q], js[q + 1]]; const side = j > 3; put(i, j, side); put(i + 1, k, side); put(i + 1, j, side); put(i, j, side); put(i, k, side); put(i + 1, k, side) }
    }
    // A rim from corners, knocked off twice so it reads as worn.
    const worn = (raw: P2[], bite = 0.16) => { let q = raw; const by = Math.min(...p.eyes.map(([a, b]) => Math.hypot(raw[0][0] - a, raw[0][1] - b))); for (let k = 0; k < (raw.length > 6 && by > 8 ? 1 : 2); k++) q = q.flatMap((a, i) => { const b = q[(i + 1) % q.length]; return [[lerp(a[0], b[0], bite), lerp(a[1], b[1], bite)], [lerp(a[0], b[0], 1 - bite), lerp(a[1], b[1], 1 - bite)]] as P2[] }); return q }
    const way = (zed: number, o: number): P2 => { const [a, b] = [middle(road, zed + 0.5), middle(road, zed - 0.5)]; const t = unit([b - a, 0, -1]); return [middle(road, zed) - t[2] * o, zed + t[0] * o] }
    const stones: [number, number, number][] = []
    const set = (corners: P2[], lift: number, tone: number, moss: number, deep?: number) => {
      const rim = worn(corners.map(([zed, o]) => way(zed, o)))
      const c = way(corners.reduce((a, q) => a + q[0], 0) / corners.length, corners.reduce((a, q) => a + q[1], 0) / corners.length)
      if (c[0] < x0 + 1 || c[0] > x1 - 1 || c[1] < z0 + 1 || c[1] > z1 - 1) return
      stones.push([c[0], c[1], Math.max(...rim.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1])))])
      flag(rim, lift, tone, moss, deep)
    }
    // The kerb: long blocks end to end down both sides, some sunk, some gone.
    if (p.kerb) for (const side of [-1, 1]) for (let zed = z1 - 1; zed > z0 + 1; ) {
      const L = r(0.42, 0.95)
      const o = side * (W + 0.02 + r(-0.05, 0.05))
      const [there, sunk, skew] = [r() < p.kerb * lerp(0.6, 1.25, nA(zed * 0.2, 40, side * 3)), r(-0.03, 0.05), r(-0.05, 0.05)]
      if (there && !within(p.worn, ...way(zed - L / 2, o), 0.2)) set([[zed - 0.015, o - 0.16], [zed - 0.015, o + 0.16], [zed - L / 2, o + 0.17], [zed - L + 0.015, o + 0.16 + skew], [zed - L + 0.015, o - 0.16 + skew], [zed - L / 2, o - 0.15]], 0.07 + sunk, r(0.8, 1.12), 1.1, 0.2)
      zed -= L
    }
    // The paving: squared stones in courses across the road. Carts have broken it up, and it shows in patches.
    if (p.paved) for (let zed = z1 - 1, row = 0; zed > z0 + 1; row++) {
      const L = r(0.5, 0.78)
      for (let o = -W + 0.2 + (row % 2) * 0.24; o < W - 0.3; ) {
        const wide = r(0.42, 0.82)
        const m = o + wide / 2
        const [a, b] = way(zed - L / 2, m)
        const much = nA(a * 0.3 + 11, 50, b * 0.3) * 0.62 + nB(a * 1.1, 51, b * 1.1) * 0.38 + 0.12 * ss(0.5, 1, Math.abs(m) / W) - 0.14 * clamp(wheel(m))
        const [q0, q1, q2, q3] = [r(-0.04, 0.04), r(-0.04, 0.04), r(-0.04, 0.04), r(-0.04, 0.04)]
        const deep = r(-0.012, 0.022)
        const shade = r(0.74, 1.08)
        if (much > lerp(0.72, 0.36, p.paved)) set([[zed - 0.02 + q0, o + 0.02], [zed - 0.02 + q1, m], [zed - 0.02 + q2, o + wide - 0.02], [zed - L / 2, o + wide - 0.01], [zed - L + 0.02 + q3, o + wide - 0.02], [zed - L + 0.02 - q0, m], [zed - L + 0.02 - q1, o + 0.02], [zed - L / 2, o + 0.01]], 0.017 + deep, shade, 0.5)
        o += wide
      }
      zed -= L
    }
    const cells = new Map<string, [number, number, number][]>()
    for (const q of stones) { const k = `${Math.floor(q[0])},${Math.floor(q[1])}`; cells.set(k, [...(cells.get(k) ?? []), q]) }
    const onStone = (x: number, zed: number) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [a, b, q] of cells.get(`${Math.floor(x) + i},${Math.floor(zed) + j}`) ?? []) if (Math.hypot(x - a, zed - b) < q * 0.74) return true; return false }

    // ── Growth ──
    const inside = (x: number, zed: number) => x > x0 + 0.3 && x < x1 - 0.3 && zed > z0 + 0.3 && zed < z1 - 0.3
    const foot = (x: number, zed: number) => { let k = 0; for (const [a, b, q] of p.feet) k = Math.max(k, 1 - ss(q, q + 0.7, Math.hypot(x - a, zed - b))); return k }
    // Thickest about the places it is looked at from.
    const near = (reach: number): P2 => { const [ex, ez] = p.eyes[Math.floor(r(0, p.eyes.length - 0.001))]; const [a, q] = [r(0, TAU), r() ** 0.62 * reach]; return [ex + Math.cos(a) * q, ez + Math.sin(a) * q] }
    for (let i = 0, tries = 0; i < p.sward && tries < p.sward * 5; tries++) {
      const [x, zed] = near(26)
      const [spare, pick, tall1, wide, turn, lean1, lean2, cell, flip, kind] = [r(), r(-0.25, 0.25), r(0.7, 1.3), r(1.05, 1.8), r(0, TAU), r(0.1, 0.8), r(0.1, 0.8), r(0, 3.99), r() < 0.5, r()]
      if (!inside(x, zed)) continue
      const d = Math.abs(off(x, zed))
      // Where the turf wears thin it is only shorter. It gives out where the mould shows.
      const thin = Math.max(p.shade ? bare(x, zed) * (kind < 0.4 ? 0.5 : 0.92) : 0.4 * ss(0.42, 0.62, bare(x, zed)), bed(x, zed, d) ** 1.5)
      // A strip of it runs down the crown of the road between the wheels.
      const crown = d < W ? 0.36 * Math.exp(-(((d - 0.12) / 0.3) ** 2)) * ss(0.42, 0.6, nA(x * 0.4, 60, zed * 0.4)) : 0
      if (spare > 1.04 - thin * 1.12 + crown || onStone(x, zed)) continue
      const by = foot(x, zed)
      if (ctx.blocked(x, zed) && by < 0.4) continue
      i++
      const drift = nA(x * 0.45 + 3, 12, zed * 0.45) * 0.6 + nB(x * 1.7, 13, zed * 1.7) * 0.4
      let L = lerp(0.1, 0.42, ss(0.34, 0.68, drift)) * tall1 * lerp(1, 0.42, ss(0.2, 0.55, bare(x, zed))) * lerp(0.42, 1, ss(W, W + 1.4, d))
      L = within(p.low, x, zed) ? Math.min(L, 0.13) : Math.max(L, by * 0.3 * tall1)
      if (!p.shade) L = Math.max(L, 0.1 * tall1)
      const broad = wide * lerp(p.shade ? 1 : 2, 1, ss(0.1, 0.2, L))
      const [c, e] = [Math.cos(turn) * L * broad * 0.5, Math.sin(turn) * L * broad * 0.5]
      const h = height(x, zed) - 0.015
      const lying = nA(x * 0.28, 18, zed * 0.28) * 12
      const [lx, lz] = [Math.cos(lying) * lean1 * L, Math.sin(lying) * lean2 * L]
      const k0 = Math.floor(cell) * 0.25
      const [u0, u1] = flip ? [k0 + 0.004, k0 + 0.246] : [k0 + 0.246, k0 + 0.004]
      const q: [P3, P2][] = [[[x - c, h, zed - e], [u0, 0.02]], [[x + c, h, zed + e], [u1, 0.02]], [[x + c + lx, h + L, zed + e + lz], [u1, 0.98]], [[x - c + lx, h + L, zed - e + lz], [u0, 0.98]]]
      const g = soft.of(drift + pick > 0.5 ? "roadTurf" : "roadTurfDark")
      const tone = grey(lerp(0.8, 1.12, kind))
      for (const k of [0, 1, 2, 0, 2, 3]) g.vertex(q[k][0], UP, q[k][1], tone)
    }
    // Tufts root in the joints between one stone and the next.
    for (const [cx, cz, q] of stones) {
      if (r() > 0.5 || Math.min(...p.eyes.map(([a, b]) => Math.hypot(cx - a, cz - b))) > 15) continue
      const a0 = r(0, TAU)
      const o: P2 = [cx + Math.cos(a0) * q * 0.86, cz + Math.sin(a0) * q * 0.86]
      if (!inside(...o) || onStone(...o) || ctx.blocked(...o) || within(p.worn, ...o, -0.3)) continue
      const h = height(...o) - 0.012
      for (let k = 0, m = Math.round(r(8, 26)); k < m; k++) blade(soft.of("roadBlade"), [o[0] + r(-0.09, 0.09), h, o[1] + r(-0.09, 0.09)], r(0, TAU), r(0.03, 0.13), r(0.003, 0.005), r(0.2, 1.1), r(0, 0.8), 2)
    }
    // Tussocks of long blades over it, and tall grass gone to seed.
    for (let i = 0, tries = 0; i < p.blades && tries < p.blades * 9; tries++) {
      const [x, zed] = near(13)
      if (!inside(x, zed)) continue
      const d = Math.abs(off(x, zed))
      if (r() < Math.max(bare(x, zed) * 0.9, bed(x, zed, d) * 1.2) || onStone(x, zed)) continue
      const by = foot(x, zed)
      if (ctx.blocked(x, zed) && by < 0.4) continue
      const drift = nA(x * 0.45 + 3, 12, zed * 0.45) * 0.6 + nB(x * 1.7, 13, zed * 1.7) * 0.4
      if (drift < 0.42 && by < 0.3) continue
      i++
      let L = lerp(0.16, 0.46, ss(0.42, 0.68, drift)) * r(0.7, 1.25) * lerp(0.5, 1, ss(W, W + 1.2, d))
      L = within(p.low, x, zed) ? Math.min(L, 0.14) : Math.max(L, by * r(0.2, 0.42))
      const h = height(x, zed) - 0.02
      const tuft = r()
      for (let k = 0, m = Math.round(r(13, 24)); k < m; k++) blade(soft.of("roadBlade"), [x + r(-0.09, 0.09), h, zed + r(-0.09, 0.09)], r(0, TAU), L * r(0.5, 1.25), r(0.0036, 0.0062), r(0.25, 1.15), clamp(tuft + r(-0.2, 0.2)), L > 0.24 ? 3 : 2)
    }
    for (const [cx, cz, R] of p.tall) for (let i = 0, m = Math.round(4 + R * R * 13); i < m; i++) {
      const [a0, q0] = [r(0, TAU), Math.sqrt(r()) * R]
      const [x, zed] = [cx + Math.cos(a0) * q0, cz + Math.sin(a0) * q0]
      if (ctx.blocked(x, zed) || onStone(x, zed) || bed(x, zed) > 0.5) continue
      const h = height(x, zed) - 0.02
      for (let k = 0, stems = Math.round(r(9, 15)); k < stems; k++) {
        const [a, L, l] = [r(0, TAU), r(0.34, 0.86), r(0.2, 0.9)]
        const o: P3 = [x + r(-0.07, 0.07), h, zed + r(-0.07, 0.07)]
        const seed = r() < 0.24
        blade(soft.of(seed ? "roadStraw" : "roadBlade"), o, a, L, seed ? 0.0034 : r(0.004, 0.0068), l, r(0.1, 0.9), 5)
        if (!seed) continue
        for (let e = 0; e < 11; e++) {
          const t = lerp(0.74, 1.02, e / 10)
          const c0 = add([o[0] + Math.cos(a) * L * l * t ** 1.7, h + L * (t * (1 - 0.35 * l) - l * 0.42 * t * t * t), o[2] + Math.sin(a) * L * l * t ** 1.7], [r(-1, 1), r(-0.3, 0.6), r(-1, 1)], 0.014 * (1.15 - t) + 0.002)
          const [spin, B] = [r(0, TAU), r(0.011, 0.015)]
          for (const [u, up] of [[0, -1.3], [2.1, 0], [4.2, 1.7]]) soft.of("roadBits").vertex([c0[0] + Math.cos(spin + u) * B * 0.6, c0[1] + up * B, c0[2] + Math.sin(spin + u) * B * 0.6], UP, [u, e], [0.42, 0.33, 0.17])
        }
      }
    }
    // Docks, plantains and burdock: a low crown of broad leaves, each folded along its rib.
    for (let i = 0, tries = 0; i < p.broad && tries < p.broad * 30; tries++) {
      const [x, zed] = near(11)
      if (!inside(x, zed) || ctx.blocked(x, zed) || onStone(x, zed) || bed(x, zed) > 0.4) continue
      if (nB(x * 0.6 + 50, 90, zed * 0.6) < 0.5) continue
      i++
      const small = within(p.low, x, zed)
      const [L0, n, fat, hue] = [r(0.09, small ? 0.12 : 0.27), Math.round(r(6, 11)), r(0.2, 0.4), r()]
      const h = height(x, zed) - 0.012
      const s = soft.of("roadBroad")
      for (let k = 0; k < n; k++) {
        const [a, L, rise] = [(k / n) * TAU + r(-0.3, 0.3), L0 * r(0.6, 1.15), r(0.25, 0.95)]
        const [d, e]: [P3, P3] = [[Math.cos(a), 0, Math.sin(a)], [-Math.sin(a), 0, Math.cos(a)]]
        const at = (t: number, w: number): P3 => { const q = L * fat * Math.sin(Math.min(1, t * 1.02) ** 0.72 * Math.PI) ** 0.8; return add(add(add([x, h, zed], d, L * t * (0.72 + 0.2 * t)), UP, L * (rise * t * 1.5 - rise * 1.1 * t * t) + Math.abs(w) * q * 0.4 + 0.006 * Math.sin(t * 24) * Math.abs(w)), e, w * q) }
        const g = lerp(0.7, 1.15, r())
        const tone = (t: number, w: number): P3 => { const l = g * (w ? 1 : 1.35) * lerp(0.6, 1.05, t); return mul(lerp3([0.075 * l, 0.125 * l, 0.03 * l], [0.045 * l, 0.1 * l, 0.045 * l], hue), p.shade ? 1 : 1.7) }
        const m = 5
        for (let j = 0; j < m; j++) for (const w of [-1, 1]) { const [t0, t1] = [j / m, (j + 1) / m]; const nn = unit(add(add(UP, e, -w * 0.45), d, 0.3)); for (const [t, v] of w > 0 ? [[t0, 0], [t1, 0], [t1, 1], [t0, 0], [t1, 1], [t0, 1]] : [[t0, 0], [t1, 1], [t1, 0], [t0, 0], [t0, 1], [t1, 1]]) s.vertex(at(t, v * w), nn, [v * 0.1, t * 0.2], tone(t, v)) }
      }
    }
    // Wild flowers in drifts: ox-eyes, buttercups and knapweed, each petals round a heart on a stem.
    for (let i = 0, tries = 0; i < p.flowers && tries < p.flowers * 30; tries++) {
      const [x, zed] = near(12)
      if (!inside(x, zed) || ctx.blocked(x, zed) || onStone(x, zed) || bed(x, zed) > 0.35 || within(p.low, x, zed)) continue
      const drift = nA(x * 0.5 + 33, 80, zed * 0.5)
      if (drift < 0.54) continue
      i++
      const kind = nB(x * 0.35, 81, zed * 0.35) + r(-0.12, 0.12)
      const [petals, R, L]: [number, number, number] = kind < 0.44 ? [5, 0.015, r(0.18, 0.34)] : kind < 0.6 ? [11, 0.024, r(0.26, 0.48)] : [9, 0.018, r(0.3, 0.55)]
      const colour: P3 = kind < 0.44 ? [0.9, 0.6, 0.05] : kind < 0.6 ? [0.8, 0.77, 0.68] : [0.4, 0.15, 0.4]
      const [a, l, h] = [r(0, TAU), r(0.05, 0.4), height(x, zed) - 0.02]
      blade(soft.of("roadBlade"), [x, h, zed], a, L, 0.002, l, 0.4, 3)
      const o: P3 = [x + Math.cos(a) * L * l, h + L * (1 - 0.77 * l), zed + Math.sin(a) * L * l]
      const face = unit([r(-0.6, 0.6), 1, r(-0.6, 0.6)])
      const [u, v] = [unit(cross(face, [0.3, 0.1, 1])), [0, 0, 0] as P3]
      const e = add(v, unit(cross(u, face)))
      const at = (b: number, q: number, up = 0): P3 => add(add(add(o, u, Math.cos(b) * q), e, Math.sin(b) * q), face, up)
      const s = soft.of("roadBits")
      for (let k = 0; k < petals; k++) { const b = (k / petals) * TAU; for (const q of [at(b, R * 0.2), at(b - 0.32, R, -R * 0.12), at(b + 0.32, R, -R * 0.12)]) s.vertex(q, face, [b, 0], mul(colour, r(0.86, 1.08))) }
      if (kind >= 0.44 && kind < 0.6) for (let k = 0; k < 5; k++) for (const q of [at(0, 0, R * 0.2), at((k / 5) * TAU, R * 0.36, R * 0.06), at(((k + 1) / 5) * TAU, R * 0.36, R * 0.06)]) s.vertex(q, face, [k, 0], [1.4, 0.9, 0.1])
    }
    for (const [x, zed, L] of p.fern) bracken(soft.of("greenFern"), r, [x, height(x, zed) - 0.02, zed], L, Math.round(r(8, 13)), 6)
    for (let i = 0, tries = 0; i < p.ferns && tries < p.ferns * 40; tries++) {
      const [x, zed] = near(24)
      if (!inside(x, zed) || ctx.blocked(x, zed) || within(p.low, x, zed, 0.6) || Math.abs(off(x, zed)) < W + lerp(2.6, 0.9, p.shade)) continue
      if (foot(x, zed) < 0.05 && nB(x * 0.3 + 20, 3, zed * 0.3) < lerp(0.56, 0.44, p.shade)) continue
      i++
      bracken(soft.of(r() < 0.35 ? "greenFernDark" : "greenFern"), r, [x, height(x, zed) - 0.02, zed], r(0.4, 0.95), Math.round(r(6, 11)), Math.min(...p.eyes.map(([a, b]) => Math.hypot(x - a, zed - b))) < 9 ? 5 : 3)
    }
    // Stones the carts have thrown out, and leaves blown along the road.
    for (let i = 0; i < 1500; i++) {
      const [x, zed] = near(10)
      const q = 0.01 + 0.058 * r() ** 2.6
      const [spin, tone, squash] = [r(0, TAU), r(0.7, 1.25), r(0.6, 1)]
      if (!inside(x, zed) || ctx.blocked(x, zed) || bed(x, zed) < 0.4 || onStone(x, zed) || r() < 0.8 * clamp(wheel(off(x, zed)))) continue
      turned(y.of("roadStone"), [x, height(x, zed) + q * 0.12, zed], [[q, 0], [q * 0.8, q * 0.7 * squash], [0, q * squash]], grey(tone), { sides: 5, phase: spin, squash: r(0.6, 1) })
    }
    for (let i = 0, tries = 0; i < p.leaves && tries < p.leaves * 8; tries++) {
      const [x, zed] = near(12)
      const [spare, L, a, cell, t1, t2, tone] = [r(), r(0.028, 0.05), r(0, TAU), QUADS[Math.floor(r(0, 3.99))], r(0, 0.7), r(0, 0.7), grey(r(0.55, 1.15))]
      if (!inside(x, zed) || ctx.blocked(x, zed)) continue
      if (spare > 0.2 + Math.max(1.3 * bare(x, zed), 0.5 * bed(x, zed))) continue
      i++
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const h = height(x, zed) + (onStone(x, zed) ? 0.05 : 0.018)
      const at = (u: number, v: number, k: number): [P3, P2] => [[x + (u * c - v * s) * L, h + k * L, zed + (u * s + v * c) * L], [cell[0] + 0.25 + v * 0.23, cell[1] + 0.25 + u * 0.23]]
      const q = [at(-1, -1, t1), at(-1, 0, 0), at(-1, 1, t2), at(1, 1, t2), at(1, 0, 0.1), at(1, -1, t1)]
      for (const k of [0, 5, 4, 0, 4, 1, 1, 4, 3, 1, 3, 2]) soft.of("greenLitter").vertex(q[k][0], UP, q[k][1], tone)
    }
    y.pour()
    soft.pour()
  }
)

// ── A fallen trunk ───────────────────────────────────────────────────────────
// Down for years by the verge, its bark sloughing, moss along its back and its broken end gone to splinters.
export const roadLog = defineBuilder(z.object({ from: vec2, to: vec2, girth: size(1).default(0.32) }).strict(), (ctx, p) => {
  const r = ctx.rand.fork("log")
  const n3 = noise3(r.fork("n"))
  const y = new Yard({ ...ctx, rand: r })
  const soft = new Yard({ ...seen(ctx), rand: r })
  const R = p.girth
  const [a, b]: [P3, P3] = [[p.from[0], R * 0.74, p.from[1]], [p.to[0], R * 0.7, p.to[1]]]
  const L = Math.hypot(b[0] - a[0], b[2] - a[2])
  const mid = (t: number): P3 => add(lerp3(a, b, t), [0, 0.03 * Math.sin(t * 7), 0.05 * Math.sin(t * 4 + 1)])
  const split = (q: number, t: number) => (1 - Math.abs(n3(Math.cos(q) * 2.4, t * L * 0.5, Math.sin(q) * 2.4) * 2 - 1)) ** 4
  const girth = (q: number, t: number) => R * (1.06 - 0.16 * t) * (1 + 0.16 * (n3(Math.cos(q) * 1.6, t * L * 0.8, Math.sin(q) * 1.6) - 0.5)) - 0.03 * split(q, t)
  // The way up, found from each point's own normal, tells where the moss lies.
  const mossy = (q: number, t: number, n: P3) => clamp(ss(0.1, 0.75, n[1]) * ss(0.36, 0.6, n3(Math.cos(q) * 3 + 9, t * L * 1.3, Math.sin(q) * 3)))
  skin(y, "roadBark", 40, 64, { at: mid, r: girth, tile: [0.9, 1.1], round: 2, colour: (q, t, n) => { const g = (0.62 + 0.6 * n3(Math.cos(q) * 4, t * L * 2, Math.sin(q) * 4)) * lerp(0.55, 1.05, ss(-0.6, 0.5, n[1])) * (1 - 0.5 * split(q, t)); const m = mossy(q, t, n); return [lerp(g * 1.05, 0.5, m), lerp(g, 0.62, m), lerp(g * 0.94, 0.22, m)] } })
  skin(y, "roadMoss", 40, 64, { at: mid, r: (q, t) => girth(q, t) - 0.016 + 0.045 * ss(0.4, 0.62, n3(Math.cos(q) * 3 + 9, t * L * 1.3, Math.sin(q) * 3)) * ss(0.02, 0.1, t) * (1 - ss(0.9, 0.98, t)), tile: [0.6, 0.6], round: 3, colour: (q, t, n) => mul([0.95, 1, 0.62], (0.6 + 0.6 * n3(Math.cos(q) * 8, t * L * 5, Math.sin(q) * 8)) * lerp(0.5, 1, ss(-0.2, 0.6, n[1]))) })
  const axis = unit(add(b, a, -1))
  // One end sawn long ago and silvered, the other torn.
  for (const [o, d, end] of [[mid(0), mul(axis, -1), 0], [mid(1), axis, 1]] as [P3, P3, number][]) {
    const g = R * (end ? 0.9 : 1.05)
    turned(y.of("greenCut"), add(o, d, -0.03), [[g, 0], [g * 0.94, 0.028], ...Array.from({ length: 12 }, (_, i): P2 => [g * 0.92 * (1 - i / 12), 0.03 + (i % 2) * 0.003 - (end ? 0.12 * Math.sin((i / 12) * Math.PI) : 0)]), [0, 0.03]], (f, q) => mul([1.6, 1.36, 1.02], (0.55 + 0.14 * Math.sin(f * 60)) * (1 - 0.6 * (1 - Math.abs(lumps(Math.cos(q) * 5, Math.sin(q) * 5, end) * 2 - 1)) ** 6) * (f < 0.1 ? 0.4 : 1)), { axis: d, sides: 26 })
    if (end) for (let i = 0; i < 26; i++) { const q = r(0, TAU); const side = unit(cross(d, UP)); const c = add(add(o, side, Math.cos(q) * g * 0.86), UP, Math.sin(q) * g * 0.86); const t = r(0.06, 0.24); const e = unit(cross(d, [Math.cos(q), Math.sin(q), 0.3])); y.of("greenCut").tri(add(c, e, 0.02), add(c, e, -0.02), add(add(c, d, t), UP, r(-0.02, 0.02)), [0, 0], [0.04, 0], [0.02, t], mul([1.5, 1.24, 0.9], r(0.5, 1))) }
  }
  // Bracket fungus in tiers on its road side.
  const out = unit(cross(axis, UP))
  const face = out[0] < 0 ? mul(out, -1) : out
  for (let i = 0; i < 11; i++) {
    const t = 0.3 + 0.045 * i + r(-0.015, 0.015)
    const h = r(-0.35, 0.5)
    const o = add(add(mid(t), face, girth(0, t) * Math.cos(h) * 0.96), UP, girth(0, t) * Math.sin(h))
    const w = r(0.04, 0.085)
    turned(y.of("greenCut"), o, [[0, 0], [w * 0.8, 0.004], [w, 0.012], [w * 0.7, 0.022], [0, 0.026]], (f) => mul(f > 0.4 ? [1.5, 1.05, 0.62] : [2.1, 1.9, 1.5], f > 0.6 ? 0.8 + 0.3 * Math.sin(f * 40) : 1), { sides: 16, squash: 0.75 })
  }
  for (let i = 0; i < 5; i++) { const t = 0.12 + i * 0.19; bracken(soft.of("greenFern"), r, add(add(mid(t), face, (i % 2 ? 1 : -1) * R * 1.1), UP, -R * 0.74), r(0.3, 0.5), 7, 5) }
  y.pour()
  soft.pour()
})

// ── The country round it ─────────────────────────────────────────────────────
// What stands too far off to walk to: the wooded valley and the river, pale crags over the wood behind, and Kordavos on its
// rise at the end of the road. `town` and each crag are placed [x, z].
export const roadVale = defineBuilder(
  z.object({ land, river: num(-400, 0).default(-172), behind: num(0, 200).default(0), town: vec2.optional(), crags: z.array(z.tuple([num(-600, 600), num(-600, 600), num(10, 200), num(10, 200)])).max(8).default([]), trees: z.number().int().min(0).max(8000).default(2600) }).strict(),
  (ctx, p) => {
    const r = ctx.rand
    const y = new Yard({ ...seen(ctx), rand: r })
    const lay = lie(p.land)
    const stream = (zed: number) => p.river + 30 * Math.sin(zed * 0.011 + 0.6) + 14 * Math.sin(zed * 0.027)
    const deep = -p.land.fall - 1
    const height = (x: number, zed: number) => {
      const near = lay(x, zed)
      const back = p.behind * ss(96, 330, zed) * (0.5 + 0.7 * lump(x * 0.013 + 20, zed * 0.008))
      const hills = (lump(x * 0.011 + 3, zed * 0.011) * 0.7 + lump(x * 0.03, zed * 0.03 + 9) * 0.3)
      if (x < 0) {
        const q = stream(zed) - x
        const vale = lerp(near, deep, ss(80, 118, -x))
        const bed = -2.2 * (1 - ss(15, 26, Math.abs(q)))
        return vale + bed + back + hills * 105 * ss(34, 260, q) + 6 * hills * ss(24, 60, q)
      }
      return near + back + hills * 80 * ss(74, 300, x)
    }
    // The ground out to where the haze takes it.
    const s = y.of("roadFarLand")
    const cell = 15
    const spot = (x: number, zed: number): P3 => [x, height(x, zed) - 0.8, zed]
    for (let x = -480; x < 420; x += cell) for (let zed = -420; zed < 420; zed += cell) {
      if (x > -96 && x + cell < 96 && zed > -200 && zed + cell < 170) continue
      const q = [spot(x, zed), spot(x, zed + cell), spot(x + cell, zed + cell), spot(x + cell, zed)]
      const n = unit(cross(add(q[2], q[0], -1), add(q[3], q[1], -1)))
      const up = n[1] < 0 ? mul(n, -1) : n
      for (const k of [0, 1, 2, 0, 2, 3]) { const g = 0.7 + 0.5 * lump(q[k][0] * 0.05, q[k][2] * 0.05); s.vertex(q[k], up, [q[k][0] / 9, q[k][2] / 9], [g * 0.9, g, g * 0.56]) }
    }
    for (let zed = -420; zed < 420; zed += 12) {
      const [a, b] = [stream(zed), stream(zed + 12)]
      const q: P3[] = [[a - 23, deep - 0.75, zed], [b - 23, deep - 0.75, zed + 12], [b + 23, deep - 0.75, zed + 12], [a + 23, deep - 0.75, zed]]
      for (const k of [0, 1, 2, 0, 2, 3]) y.of("roadWater").vertex(q[k], UP, [q[k][0] / 9, q[k][2] / 9], UP)
    }
    // Its woods.
    const far = y.of("roadFar")
    for (let i = 0, tries = 0; i < p.trees && tries < p.trees * 6; tries++) {
      const [x, zed] = [r(-430, 330), r(-400, 380)]
      if (x > -104 && x < 104 && zed > -226 && zed < 118) continue
      if (Math.abs(x - stream(zed)) < 27) continue
      if (p.town && Math.hypot((x - p.town[0]) * 0.8, zed - p.town[1]) < 150) continue
      // Open on the plain, close on the hills.
      const plain = x < 0 && x > stream(zed) - 70
      if (lump(x * 0.028 + 60, zed * 0.028) < (plain ? 0.56 : 0.26)) continue
      i++
      const fir = r() < (plain ? 0.2 : 0.5)
      const g = r(0.78, 1.12)
      faraway(far, [x, height(x, zed) - 1.2, zed], fir ? r(17, 28) : r(12, 19), fir ? Math.floor(r(0, 1.99)) : 2 + Math.floor(r(0, 3.99)), r(0, TAU), [g * r(0.9, 1.1), g, g * r(0.8, 1.05)])
    }
    // Crags: pale stone standing out of the trees, split by gullies and stepped where it has fallen.
    for (const [cx, cz, wide, tall] of p.crags) {
      const k = r(0, 60)
      const foot = Math.min(...Array.from({ length: 12 }, (_, i) => height(cx + Math.cos(i * 0.524) * wide * 0.4, cz + Math.sin(i * 0.524) * wide * 0.34))) - 4
      const body = (a: number, v: number): P3 => {
        const [c, d] = [Math.cos(a), Math.sin(a)]
        const gully = (1 - Math.abs(lumps(c * 2.4 + k, d * 2.4, v * 0.5) * 2 - 1)) ** 3
        const ledge = Math.floor(v * 6 + lumps(c * 3 + k, d * 3) * 2) / 7
        const q = wide * 0.5 * (1 - 0.62 * lerp(v, ledge, 0.6) ** 1.3) * (0.72 + 0.6 * lumps(c * 1.3 + k, d * 1.3, 4)) * (1 - 0.22 * gully)
        return [cx + c * q, foot + tall * v * (0.72 + 0.5 * lumps(c * 1.1 + k, d * 1.1, 8)) - 3 * gully, cz + d * q * 0.8]
      }
      y.of("roadCrag").sheet(56, 26, (u, v) => (v > 0.97 ? lerp3(body(-u * TAU, v), [cx, foot + tall * 0.94, cz], 0.7) : body(-u * TAU, v)), (u, v) => [u * wide * 0.16, v * tall * 0.055], (u, v) => {
        const a = -u * TAU
        const m = 0.72 + 0.5 * lumps(Math.cos(a) * 7 + k, Math.sin(a) * 7, v * 9) - 0.22 * (1 - Math.abs(lumps(Math.cos(a) * 2.4 + k, Math.sin(a) * 2.4, v * 0.5) * 2 - 1)) ** 3
        return [m * 1.08, m * 0.98, m * 0.88]
      })
      for (let i = 0; i < 46; i++) { const [a, v] = [r(0, TAU), r(0.02, 0.6) ** 1.6]; const q = body(a, v); faraway(far, [q[0], q[1] - 0.8, q[2]], r(8, 15), r() < 0.8 ? Math.floor(r(0, 1.99)) : 2, r(0, TAU), grey(r(0.7, 1))) }
    }
    if (p.town) {
      // Kordavos: its wall, watchtowers under red caps, roofs up the hill, and the citadel over them.
      const [tx, tz] = p.town
      const [wall, roof] = [y.of("roadTown"), y.of("roadTown")]
      const ground = (x: number, zed: number) => lay(tx, tz) + 34 * (1 - ss(0, 150, Math.hypot((x - tx) * 0.72, zed - tz)))
      const pale = (): P3 => { const g = r(0.78, 1.02); return [g, g * 0.92, g * 0.76] }
      const red = (): P3 => { const g = r(0.7, 1.1); return [0.62 * g, 0.27 * g, 0.17 * g] }
      const tower = (x: number, zed: number, R: number, H: number, cap: number) => {
        const o: P3 = [x, ground(x, zed) - 6, zed]
        const c = pale()
        turned(wall, o, [[R * 1.08, 0], [R, 6], [R, H], [R * 1.18, H + 0.4], [R * 1.18, H + R * 0.62], [R * 0.9, H + R * 0.62]], c, { sides: 12 })
        turned(roof, add(o, UP, H + R * 0.5), [[R * 1.32, 0], [R * 0.7, cap * 0.45], [R * 0.22, cap * 0.84], [0, cap]], red(), { sides: 12 })
        for (let i = 0; i < 5; i++) { const a = r(0, TAU); const w: P3 = add(o, [Math.cos(a) * R * 1.01, H * r(0.5, 0.92), Math.sin(a) * R * 1.01]); const e: P3 = [-Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5]; wall.quad(add(w, e, 1), add(w, e, -1), add(add(w, e, -1), UP, 2.6), add(add(w, e, 1), UP, 2.6), [0, 0], [1, 0], [1, 1], [0, 1], [0.12, 0.1, 0.1]) }
      }
      const house = (x: number, zed: number, w: number, d: number, h: number, a: number) => {
        const [c, e] = [Math.cos(a), Math.sin(a)]
        const g = ground(x, zed) - 2
        const at = (u: number, up: number, v: number): P3 => [x + u * c - v * e, g + up, zed + u * e + v * c]
        const [tone, top] = [pale(), red()]
        const rise = d * 0.62
        for (const s of [-1, 1]) {
          const q = [at(-w * s, 0, d * s), at(w * s, 0, d * s), at(w * s, h, d * s), at(-w * s, h, d * s)]
          wall.quad(q[0], q[1], q[2], q[3], [0, 0], [1, 0], [1, 1], [0, 1], tone)
          const f = [at(w * s, 0, d * s), at(w * s, 0, -d * s), at(w * s, h, -d * s), at(w * s, h, d * s)]
          wall.quad(f[0], f[1], f[2], f[3], [0, 0], [1, 0], [1, 1], [0, 1], mul(tone, 0.9))
          wall.tri(at(w * s, h, d * s), at(w * s, h, -d * s), at(w * s, h + rise, 0), [0, 0], [1, 0], [0.5, 1], mul(tone, 0.94))
          roof.quad(at(-w * 1.1 * s, h - 0.4, d * 1.16 * s), at(w * 1.1 * s, h - 0.4, d * 1.16 * s), at(w * 1.1 * s, h + rise, 0), at(-w * 1.1 * s, h + rise, 0), [0, 0], [1, 0], [1, 1], [0, 1], top)
        }
      }
      const round = 15
      const at = (i: number): P2 => { const a = lerp(-0.12, Math.PI + 0.12, i / (round - 1)); return [tx + Math.cos(a) * 158, tz + Math.sin(a) * 62 + 24] }
      for (let i = 0; i < round; i++) {
        const [a, b] = at(i)
        tower(a, b, r(5, 6.4), r(26, 33), r(10, 15))
        if (i + 1 === round) continue
        const [c, d] = at(i + 1)
        const [g0, g1] = [ground(a, b) - 6, ground(c, d) - 6]
        wall.quad([c, g1, d], [a, g0, b], [a, g0 + 22, b], [c, g1 + 22, d], [0, 0], [1, 0], [1, 1], [0, 1], pale())
      }
      for (let i = 0; i < 230; i++) { const [a, q] = [r(0, TAU), Math.sqrt(r())]; const [x, zed] = [tx + Math.cos(a) * q * 142, tz + Math.sin(a) * q * 58 + 14]; house(x, zed, r(4, 7.5), r(3.2, 5), r(6, 12), r(-0.5, 0.5) + (r() < 0.5 ? 1.57 : 0)) }
      for (const [dx, dz, R, H, cap] of [[-4, 0, 12, 52, 21], [24, -8, 7, 47, 17], [-30, -6, 8, 38, 16], [44, 4, 6, 33, 14], [6, 14, 6.5, 40, 15], [-58, 6, 6, 28, 13], [78, 0, 6, 24, 13]]) tower(tx + dx, tz + dz, R, H, cap)
    }
    y.pour()
  }
)

// ── Light through the leaves ─────────────────────────────────────────────────
// Where a deep wood lets the day in: small round lights hung in drifts among its far trunks, warm, of every size.
export const roadGlints = defineBuilder(
  z.object({ eye: vec2, from: num(4, 80), to: num(4, 90), turn: num(-360, 360), spread: num(1, 360), low: num(-10, 40), high: num(0, 60), count: z.number().int().min(1).max(3000), size: z.tuple([num(0.0005, 0.2), num(0.0005, 0.2)]) }).strict(),
  (ctx, p) => {
    const r = ctx.rand.fork("glints")
    const soft = new Yard({ ...seen(ctx), rand: r })
    const drifts = Array.from({ length: Math.max(3, Math.round(p.count / 14)) }, () => [((p.turn + r(-0.5, 0.5) * p.spread) * Math.PI) / 180, r(p.from, p.to), r(p.low, p.high), r(0.02, 0.11)] as const)
    for (let i = 0; i < p.count; i++) {
      const [a0, d0, h0, wide] = drifts[Math.floor(r(0, drifts.length - 0.001))]
      const [a, d] = [a0 + (r() + r() - 1) * wide, clamp(d0 + r(-3, 3), p.from, p.to)]
      const c: P3 = [p.eye[0] + Math.sin(a) * d, h0 + (r() + r() - 1) * d * wide * 1.5, p.eye[1] - Math.cos(a) * d]
      if (c[1] < p.low) continue
      // As wide as it looks from there, so far ones are no smaller.
      const large = r() ** 2.2
      const q = d * lerp(p.size[0], p.size[1], large)
      const back = unit([p.eye[0] - c[0], 1.1 - c[1], p.eye[1] - c[2]])
      const e = unit(cross(UP, back))
      const f = cross(back, e)
      // The broader the light, the fainter. A few are full on.
      const s = soft.of(r() < 0.16 ? "roadGlintPale" : large > 0.3 || r() < 0.5 ? "roadGlintDim" : "roadGlint")
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as P2[]) s.vertex(add(add(c, e, (u - 0.5) * 2 * q), f, (v - 0.5) * 2 * q), back, [u, v], grey(1))
    }
    soft.pour()
  }
)

export const HIGHROAD = { roadOn, roadFir, roadOak, roadFloor, roadLog, roadVale, roadGlints }
