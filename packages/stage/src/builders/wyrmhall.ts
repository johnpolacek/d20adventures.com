import * as THREE from "three"
import { z } from "zod"
import { M4, TAU } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { surfaceGeometry } from "../kit/surface"
import { innHearth } from "./dragonbone"
import { add, grey, lerp, lerp3, mul, type P2, type P3, sub, timber, turned, unit, UP } from "./fair"
import { wall as setWall } from "./tavern"
import { type BuildCtx, coord, defineBuilder, num, vec3 } from "./types"
import { FITTINGS } from "./wyrmhall-fittings"
import { asBefore, band, BEAM, board, bunch, candle, clamp01, cross, curve, gourd, inFrame, jug, len, lump, lumps, OAK, SMOKED, type Soup, step, tankard, tube, WORN, Yard } from "./wyrmhall-kit"

// The Dragonbone Inn as Opus 5.6 builds it, a hall under a wyrm's ribs. The beast's own bones arch from an iron-hung
// spine over the hearth end, and its neck runs down the chimney to the skull. Around them stand worn boards laid one by
// one, limewash gone brown with smoke between hewn posts, a painted band of knotwork and a fieldstone hearth.
//
// Every solid keeps the plan of the set's own part, which `as` describes (see `asBefore`). The finishes are in
// asset-library/alternatives/wyrm-hall.ts.

const shape = z.record(z.string(), z.unknown())
const rect = z.tuple([coord, coord, coord, coord])

// ── Floor and ceiling ────────────────────────────────────────────────────────

const floor = defineBuilder(
  z.object({
    area: rect,
    // Where people walk, as [x, z, x, z, half width]: the boards there are scoured pale.
    paths: z.array(z.tuple([coord, coord, coord, coord, num(0.1, 4)])).max(24).default([]),
    // Where things stand over the boards, as [x, z, radius, how dark].
    under: z.array(z.tuple([coord, coord, num(0.05, 5), num(0, 1)])).max(80).default([]),
    // The hearth's side, where sparks and ash have blackened them.
    soot: z.tuple([coord, coord, num(0.1, 5)]).optional(),
  }).strict(),
  (ctx, p) => {
    const y = new Yard(ctx)
    const r = ctx.rand
    const [x0, z0, x1, z1] = p.area
    const tread = (x: number, w: number) => {
      let k = 0
      for (const [ax, az, bx, bz, h] of p.paths) {
        const [dx, dz] = [bx - ax, bz - az]
        const t = clamp01(((x - ax) * dx + (w - az) * dz) / (dx * dx + dz * dz || 1))
        k = Math.max(k, 1 - step(h * 0.35, h * 1.5, Math.hypot(x - ax - dx * t, w - az - dz * t)))
      }
      return k
    }
    const tone = (q: P3): P3 => {
      const [x, , w] = q
      const n = lumps(x * 0.9, w * 0.9, 3)
      let k = 0.62 + 0.36 * n
      const worn = tread(x, w) * (0.55 + 0.6 * lumps(x * 1.7 + 9, w * 1.7))
      k += worn * 0.3
      k *= 0.6 + 0.4 * step(0, 0.6, Math.min(x - x0, x1 - x, w - z0, z1 - w) - 0.18)
      for (const [ux, uz, ur, deep] of p.under) k *= 1 - deep * (1 - step(ur * 0.55, ur * 1.25, Math.hypot(x - ux, w - uz)))
      let c = lerp3([0.94, 0.76, 0.58], [1.26, 1.0, 0.74], clamp01(worn))
      if (p.soot) c = lerp3(c, [0.5, 0.42, 0.36], (1 - step(p.soot[2] * 0.3, p.soot[2], Math.hypot(x - p.soot[0], w - p.soot[1]))) * (0.5 + 0.5 * n))
      return mul(c, k)
    }
    ctx.b.add(new THREE.BoxGeometry(1, 1, 1), ctx.mat("wyrmDark"), M4((x0 + x1) / 2, -0.018, (z0 + z1) / 2, 0, x1 - x0, 0.01, z1 - z0), { skipSight: true })
    const s = y.of("wyrmFloor")
    const nail = y.of("wyrmIron")
    for (let w = z0; w < z1 - 0.02; ) {
      const wide = Math.min(z1 - w, r(0.19, 0.3))
      let x = x0 - r(0, 2.4)
      while (x < x1) {
        const end = x + r(2, 4.1)
        const [a, b] = [Math.max(x, x0), Math.min(end, x1)]
        if (b - a > 0.05) {
          const drop = 0
          const mid = w + wide / 2
          const own = r(0.8, 1.16)
          board(s, [a + 0.002, -0.02 - drop, mid], [b - 0.002, -0.02 - drop, mid], wide - r(0.005, 0.009), 0.04, UP, (q) => mul(tone(q), own), r, { seg: 0.5, chamfer: 0.007, arris: 0.5, level: true, sides: [0.1, 0.1] })
          for (const e of [a + 0.06, b - 0.06])
            for (const f of [-0.28, 0.28]) {
              const [nx, nz] = [e + r(-0.012, 0.012), mid + f * wide]
              for (let i = 0; i < 6; i++) {
                const [t, u] = [(i / 6) * TAU, ((i + 1) / 6) * TAU]
                nail.tri([nx, 0.0008 - drop, nz], [nx + Math.cos(u) * 0.0065, 0.0004 - drop, nz + Math.sin(u) * 0.0065], [nx + Math.cos(t) * 0.0065, 0.0004 - drop, nz + Math.sin(t) * 0.0065], [0, 0], [0.01, 0], [0, 0.01], [0.55, 0.45, 0.4])
              }
            }
        }
        x = end
      }
      w += wide
    }
    y.pour()
  }
)

// Boards over the beams, seen from under, black with smoke toward the hearth.
const ceiling = defineBuilder(
  z.object({ area: rect, y: num(1, 12), soot: z.tuple([coord, coord, num(0.1, 12)]).optional() }).strict(),
  (ctx, p) => {
    const y = new Yard(ctx)
    const r = ctx.rand
    const [x0, z0, x1, z1] = p.area
    const s = y.of("wyrmLoft")
    for (let w = z0; w < z1 - 0.02; ) {
      const wide = Math.min(z1 - w, r(0.2, 0.3))
      const own = r(0.75, 1.15)
      for (let x = x0; x < x1 - 0.02; ) {
        const end = Math.min(x1, x + r(2.4, 4.4))
        board(s, [x + 0.002, p.y + 0.02, w + wide / 2], [end - 0.002, p.y + 0.02, w + wide / 2], wide - r(0.007, 0.013), 0.04, [0, -1, 0], (q) => {
          const smoke = p.soot ? 1 - 0.55 * (1 - step(p.soot[2] * 0.25, p.soot[2], Math.hypot(q[0] - p.soot[0], q[2] - p.soot[1]))) : 1
          return mul([0.5, 0.37, 0.25] as P3, own * smoke * (0.4 + 0.42 * lumps(q[0], q[2])))
        }, r, { seg: 0.9, level: true, chamfer: 0.009, arris: 0.45, sides: [0.08, 0.08] })
        x = end
      }
      w += wide
    }
    y.pour()
    ctx.b.add(new THREE.BoxGeometry(1, 1, 1), ctx.mat("wyrmDark"), M4((x0 + x1) / 2, p.y + 0.1, (z0 + z1) / 2, 0, x1 - x0, 0.09, z1 - z0))
  }
)

// ── Beams ────────────────────────────────────────────────────────────────────

// Hewn beams on arched braces, with joists let in across them.
const beams = defineBuilder(
  z.object({
    // Each beam as [x, z0, z1], its underside at `y`, with a brace to the wall at either end where asked.
    main: z.array(z.object({ x: coord, z: z.tuple([coord, coord]), foot: z.boolean().default(false), head: z.boolean().default(false) }).strict()).max(16),
    y: num(1, 12),
    size: z.tuple([num(0.05, 1), num(0.05, 1)]).default([0.28, 0.3]),
    joists: z.array(z.tuple([coord, coord, coord])).max(16).default([]),
    joistY: num(1, 12).default(3.36),
    joistSize: z.tuple([num(0.02, 1), num(0.02, 1)]).default([0.12, 0.14]),
  }).strict(),
  (ctx, p) => {
    const y = new Yard(ctx)
    const r = ctx.rand
    const s = y.of("wyrmHewn")
    const iron = y.of("wyrmIron")
    const [w, h] = p.size
    for (const b of p.main) {
      const [z0, z1] = b.z
      const tone = mul(BEAM, r(0.85, 1.12))
      timber(s, [b.x, p.y + h / 2, z0], [b.x, p.y + h / 2, z1], w, h, [0, -1, 0], tone, r, { hewn: true, ends: false, wander: 0.004 })
      for (const [on, end, way] of [[b.foot, z0, 1], [b.head, z1, -1]] as const) {
        if (!on) continue
        // A brace grown to the curve, tenoned into the post and pegged under the beam.
        const pts = curve([[b.x, p.y - 0.78, end + way * 0.1], [b.x, p.y - 0.42, end + way * 0.17], [b.x, p.y - 0.14, end + way * 0.42], [b.x, p.y + 0.03, end + way * 0.86]], 6)
        for (let i = 0; i < 6; i++) {
          const [a, c] = [pts[i], pts[i + 1]]
          const d = unit(sub(c, a))
          timber(s, add(a, d, -0.012), add(c, d, 0.012), 0.13, 0.15 + 0.03 * Math.sin((i / 5) * Math.PI), [0, -d[2] * way, d[1] * way], tone, r, { hewn: true, back: true, ends: i === 0 })
        }
        for (const q of [pts[1], pts[5]]) for (const k of [-1, 1]) turned(s, [q[0] + k * 0.062, q[1], q[2]], [[0.013, 0], [0.012, 0.009], [0, 0.011]], mul(tone, 1.5), { axis: [k, 0, 0], sides: 8 })
      }
      // Straps where the grain has opened.
      for (let q = z0 + r(1.2, 2.4); q < z1 - 0.8; q += r(2.6, 4)) {
        // The strap turns the beam's worn corners with it.
        const [a, c] = [w / 2 + 0.003, Math.min(w, h) * 0.16 + 0.002]
        const round: P2[] = [[-a, h], [-a, c], [-a + c, -0.003], [a - c, -0.003], [a, c], [a, h]]
        for (let i = 0; i + 1 < round.length; i++) {
          const [[x0, y0], [x1, y1]] = [round[i], round[i + 1]]
          timber(iron, [b.x + x0, p.y + y0, q], [b.x + x1, p.y + y1, q], 0.05, 0.008, unit([y1 - y0, x0 - x1, 0]), grey(1), r, { ends: false })
        }
      }
    }
    for (const [zed, x0, x1] of p.joists) timber(s, [x0, p.joistY + p.joistSize[1] / 2, zed], [x1, p.joistY + p.joistSize[1] / 2, zed], p.joistSize[0], p.joistSize[1], [0, -1, 0], mul(BEAM, r(0.8, 1.05)), r, { hewn: true, ends: false, wander: 0.006 })
    y.pour()
  }
)

// ── Walls ────────────────────────────────────────────────────────────────────

interface Opening { at: number; width: number; height: number; sill?: number; kind?: string; leaf?: number; panes?: P2 }

const wall = defineBuilder(
  z.object({
    // The set's own wall.
    as: shape,
    // How far smoke has browned the limewash, 0 to 1, and which end of the wall is nearer the fire (-1, 0 or 1).
    smoke: num(0, 1).default(0.5),
    fire: num(-1, 1).default(0),
    // Things stood on the window sills.
    sills: z.boolean().default(true),
    // The painted street seen through the panes.
    dusk: z.boolean().default(false),
    // A room the band of knotwork does not reach.
    plain: z.boolean().default(false),
    // A plank door hung in an open doorway, by where it stands, and how far it is pushed back.
    ajar: z.object({ at: num(-20, 20), leaf: num(-120, 120) }).strict().optional(),
  }).strict(),
  (ctx, p) => {
    const spec = p.as as { length: number; height: number; thickness?: number; a?: { finish?: string }; openings?: Opening[] }
    asBefore(ctx, setWall, p.as, { glass: "wyrmGlass", quarry: "wyrmGlassOld", glassOut: "wyrmGlass", lead: "wyrmLead" })
    const y = new Yard(ctx)
    const r = ctx.rand
    const [L, H, T] = [spec.length, spec.height, spec.thickness ?? 0.3]
    const opens = [...(spec.openings ?? [])].map((o) => ({ sill: 0, kind: "window", ...o, ...(p.ajar?.at === o.at ? { kind: "door", leaf: p.ajar.leaf } : {}) })).sort((a, b) => a.at - b.at)
    const f = T / 2
    const on = (x: number, h: number, q = 0): P3 => [x, h, f + q]
    const OUT: P3 = [0, 0, 1]
    const hewn = y.of("wyrmHewn")
    const planks = y.of("wyrmPlanks")
    const cuts = [-L / 2, ...opens.flatMap((o) => [o.at - o.width / 2, o.at + o.width / 2]), L / 2]
    // What is wall: the whole height between openings, and what is under and over each of them.
    const solid: [number, number, number, number][] = []
    for (let j = 0; j + 1 < cuts.length; j++) {
      const o = j % 2 ? opens[(j - 1) / 2] : null
      const [a, b] = [cuts[j], cuts[j + 1]]
      if (b - a < 0.005) continue
      if (!o) solid.push([a, 0, b, H])
      else {
        if (o.sill > 0.005) solid.push([a, 0, b, o.sill])
        if (o.sill + o.height < H - 0.005) solid.push([a, o.sill + o.height, b, H])
      }
    }
    const core = new THREE.BoxGeometry(1, 1, 1)
    for (const [a, h0, b, h1] of solid) ctx.b.add(core, ctx.mat("wyrmDark"), M4((a + b) / 2, (h0 + h1) / 2, -0.012, 0, b - a, h1 - h0, T - 0.024))
    core.dispose()
    const clear = (x: number, pad: number) => !opens.some((o) => Math.abs(x - o.at) < o.width / 2 + pad)
    const frameTone = () => mul(BEAM, r(0.85, 1.15))

    if (spec.a?.finish === "boards") {
      // A store room: rough upright boards on posts.
      for (let x = -L / 2; x < L / 2 - 0.02; ) {
        const wide = Math.min(L / 2 - x, r(0.17, 0.27))
        const own = r(0.75, 1.15)
        board(planks, on(x + wide / 2, 0), on(x + wide / 2, H), wide - 0.004, 0.03, OUT, (q) => mul([0.9, 0.75, 0.6], own * (0.55 + 0.45 * step(0, 0.8, q[1])) * (0.7 + 0.5 * lumps(q[0], q[1]))), r, { seg: 0.8, ends: false })
        x += wide
      }
      for (const x of [-L / 2 + 0.12, 0, L / 2 - 0.12]) timber(hewn, on(x, 0, 0.06), on(x, H, 0.06), 0.17, 0.12, OUT, frameTone(), r, { hewn: true, ends: false })
      timber(hewn, on(-L / 2, H - 0.1, 0.07), on(L / 2, H - 0.1, 0.07), 0.2, 0.14, OUT, frameTone(), r, { hewn: true, ends: false })
      y.pour()
      return
    }

    const DADO = 1
    // Limewash over daub, trowelled by hand: never flat, browner the higher it goes, dirty where it meets the wood.
    const wash = y.of("wyrmPlaster")
    const plaster = (a: number, h0: number, b: number, h1: number) => {
      const [nu, nv] = [Math.max(1, Math.round((b - a) / 0.11)), Math.max(1, Math.round((h1 - h0) / 0.11))]
      const seat = (x: number, h: number) => (lumps(x * 1.6 + L, h * 1.6, 5) - 0.5) * 0.034 + (lump(x * 6, h * 6, L) - 0.5) * 0.007
      wash.sheet(nu, nv, (u, v) => on(lerp(a, b, u), lerp(h0, h1, v), 0.012 + seat(lerp(a, b, u), lerp(h0, h1, v))), (u, v) => [lerp(a, b, u) + L, lerp(h0, h1, v)], (u, v) => {
        const [x, h] = [lerp(a, b, u), lerp(h0, h1, v)]
        const near = 0.5 + (p.fire * x) / L
        const smoke = clamp01(p.smoke * (0.35 + 0.95 * step(1.3, 3.4, h)) * (0.55 + 0.9 * near) + (lumps(x * 0.8 + 3, h * 0.6, 11) - 0.5) * 0.35)
        // Old limewash, coat over coat: it has flaked to the brown daub in patches, and damp has drawn tide marks in it.
        const flake = step(0.6, 0.68, lumps(x * 1.15 + L * 3, h * 1.3, 21) + 0.16 * (lumps(x * 7, h * 7, 8) - 0.5))
        const damp = lumps(x * 0.9 + 9, h * 0.75, 31)
        const c = lerp3(mul(lerp3([0.9, 0.83, 0.7], [0.36, 0.275, 0.195], smoke), 0.72 + 0.4 * step(0.36, 0.56, damp) - 0.16 * Math.exp(-(((damp - 0.46) / 0.022) ** 2))), mul([0.46, 0.33, 0.21], 1 - 0.45 * smoke), flake * 0.72)
        // A tide of damp and boots along the dado, and grime against every post.
        const low = 0.78 + 0.22 * step(DADO, DADO + 0.5, h)
        return mul(c, low * (0.84 + 0.26 * lumps(x * 3, h * 3, 2)))
      })
    }
    for (const [a, h0, b, h1] of solid) if (h1 > DADO + 0.02) plaster(a, Math.max(h0, DADO), b, h1)

    // Oak dado: upright boards rubbed dark and glossy at the height of a shoulder on a bench.
    for (const [a, h0, b, h1] of solid) {
      if (h0 > DADO - 0.05) continue
      const top = Math.min(h1, DADO)
      for (let x = a; x < b - 0.01; ) {
        const wide = Math.min(b - x, r(0.15, 0.24))
        const own = r(0.8, 1.15)
        board(planks, on(x + wide / 2, h0, 0.016), on(x + wide / 2, top, 0.016), wide - 0.003, 0.03, OUT, (q) => mul(OAK, own * (0.42 + 0.42 * step(0.05, 0.7, q[1])) * (0.7 + 0.55 * lumps(q[0] * 2, q[1] * 1.4))), r, { seg: 0.5, ends: false })
        x += wide
      }
    }
    for (let j = 0; j + 1 < cuts.length; j++) {
      const o = j % 2 ? opens[(j - 1) / 2] : null
      const [a, b] = [cuts[j], cuts[j + 1]]
      if (b - a < 0.01) continue
      if (!o || o.sill > 0.005) timber(planks, on(a, 0.085, 0.045), on(b, 0.085, 0.045), 0.17, 0.045, OUT, mul(OAK, 0.5), r, { ends: false })
      if (!o || o.sill >= DADO) {
        timber(hewn, on(a, DADO, 0.052), on(b, DADO, 0.052), 0.075, 0.085, OUT, mul(BEAM, 1.35), r, { hewn: true, ends: false, wander: 0 })
        timber(hewn, on(a, DADO - 0.055, 0.04), on(b, DADO - 0.055, 0.04), 0.035, 0.05, OUT, mul(BEAM, 0.9), r, { ends: false })
      }
    }

    // The frame: posts from the dado to the plate, a rail, and curved braces in the panels that have room for them.
    const n = Math.max(1, Math.round(L / 1.4))
    const posts: number[] = []
    for (let i = 0; i <= n; i++) {
      const x = THREE.MathUtils.clamp(-L / 2 + (i * L) / n, -L / 2 + 0.1, L / 2 - 0.1)
      if (!clear(x, 0.12)) continue
      posts.push(x)
      timber(hewn, on(x, DADO, 0.055), on(x, H, 0.055), r(0.17, 0.21), 0.12, OUT, frameTone(), r, { hewn: true, ends: false, wander: 0.008 })
    }
    timber(hewn, on(-L / 2, H - 0.1, 0.07), on(L / 2, H - 0.1, 0.07), 0.2, 0.15, OUT, frameTone(), r, { hewn: true, ends: false })
    const RAIL = 2.45
    const spans: P2[] = []
    for (let j = 0; j + 1 < cuts.length; j++) {
      const o = j % 2 ? opens[(j - 1) / 2] : null
      if (o && o.sill < RAIL && o.sill + o.height > RAIL - 0.13) continue
      const last = spans[spans.length - 1]
      if (last && Math.abs(last[1] - cuts[j]) < 1e-6) last[1] = cuts[j + 1]
      else spans.push([cuts[j], cuts[j + 1]])
    }
    const paint = y.of(p.plain ? "wyrmHewn" : "wyrmFrieze")
    for (const [a, b] of spans) {
      // The painted band, between two mouldings. The picture is 1.28 m of plait, 20 cm high.
      const [lo, hi, q] = [RAIL - 0.1, RAIL + 0.1, 0.062]
      const cells = Math.max(1, Math.round((b - a) / 0.35))
      const c = (x: number): P3 => mul([1, 0.94, 0.84], (0.62 + 0.5 * lumps(x * 1.1, 4)) * (1 - 0.35 * p.smoke))
      for (let i = 0; i < cells; i++) {
        const [x0, x1] = [lerp(a, b, i / cells), lerp(a, b, (i + 1) / cells)]
        const u = (x: number) => (x + L) / 1.28
        if (p.plain) continue
        paint.quad(on(x0, lo, q), on(x1, lo, q), on(x1, hi, q), on(x0, hi, q), [u(x0), 0], [u(x1), 0], [u(x1), 1], [u(x0), 1], c(x0), c(x1), c(x1), c(x0))
      }
      if (p.plain) timber(hewn, on(a, RAIL, 0.045), on(b, RAIL, 0.045), 0.17, 0.09, OUT, frameTone(), r, { hewn: true, ends: false })
      else for (const h of [lo - 0.012, hi + 0.012]) timber(hewn, on(a, h, 0.05), on(b, h, 0.05), 0.036, 0.1, OUT, mul(BEAM, 1.15), r, { hewn: true, ends: false, wander: 0 })
    }
    for (let i = 0; i + 1 < posts.length; i++) {
      const [a, b] = [posts[i], posts[i + 1]]
      if (b - a > 1.8 || !clear((a + b) / 2, (b - a) / 2 - 0.1)) continue
      const way = i % 2 ? 1 : -1
      const [foot, head] = way > 0 ? [a + 0.08, b - 0.08] : [b - 0.08, a + 0.08]
      const pts = curve([on(foot, DADO + 0.12, 0.035), on(lerp(foot, head, 0.3), 1.42, 0.035), on(lerp(foot, head, 0.72), 1.82, 0.035), on(head, RAIL - 0.14, 0.035)], 5)
      const tone = frameTone()
      for (let k = 0; k < 5; k++) timber(hewn, pts[k], add(pts[k + 1], unit(sub(pts[k + 1], pts[k])), 0.012), 0.125, 0.07, OUT, tone, r, { hewn: true, ends: false })
    }

    for (const o of opens) {
      const [a, b, top] = [o.at - o.width / 2, o.at + o.width / 2, o.sill + o.height]
      const tone = frameTone()
      // The reveal is the wall's own thickness, plastered at a window and boarded at a door.
      const cheek = (x: number, way: number) => {
        const s = o.kind === "window" ? wash : planks
        const c = o.kind === "window" ? ([0.66, 0.58, 0.46] as P3) : mul(OAK, 0.6)
        const [p0, p1, p2, p3] = [[x, o.sill, -f], [x, o.sill, f], [x, top, f], [x, top, -f]] as P3[]
        const uv: P2[] = o.kind === "window" ? [[0, o.sill], [T, o.sill], [T, top], [0, top]] : [[0.01, o.sill], [0.07, o.sill], [0.07, top], [0.01, top]]
        if (way > 0) s.quad(p1, p0, p3, p2, uv[1], uv[0], uv[3], uv[2], c)
        else s.quad(p0, p1, p2, p3, uv[0], uv[1], uv[2], uv[3], c)
      }
      cheek(a, 1)
      cheek(b, -1)
      for (const x of [a - 0.055, b + 0.055]) timber(hewn, on(x, o.sill, 0.035), on(x, top + 0.02, 0.035), 0.15, 0.13, OUT, tone, r, { hewn: true, ends: false })
      timber(hewn, on(a - 0.19, top + 0.09, 0.045), on(b + 0.19, top + 0.09, 0.045), 0.2, 0.16, OUT, tone, r, { hewn: true })
      timber(hewn, [a, top + 0.02, -0.02], [b, top + 0.02, -0.02], T, 0.05, [0, -1, 0], mul(tone, 0.8), r, { ends: false })
      if (o.kind === "window") {
        timber(hewn, [a - 0.16, o.sill - 0.03, 0.09], [b + 0.16, o.sill - 0.03, 0.09], T + 0.02, 0.07, UP, mul(BEAM, 1.5), r, { hewn: true, back: true, wander: 0 })
        const [cols] = o.panes ?? [2, 3]
        if (p.dusk) {
          const [q, u0] = [-0.07, r(0, 1)]
          y.of("wyrmDusk").quad([a, o.sill, q], [b, o.sill, q], [b, top, q], [a, top, q], [u0, 0.02], [u0 + o.width / 1.5, 0.02], [u0 + o.width / 1.5, 0.98], [u0, 0.98], [1, 1, 1])
        }
        for (const [h, k] of [[o.sill + 0.035, 0.07], [top - 0.035, 0.07]]) timber(hewn, [a, h, 0], [b, h, 0], k, 0.11, OUT, tone, r, { ends: false, back: true })
        for (const x of [a + 0.03, b - 0.03]) timber(hewn, [x, o.sill, 0], [x, top, 0], 0.06, 0.11, OUT, tone, r, { ends: false, back: true })
        for (let i = 1; i < cols; i++) timber(hewn, [a + (i * o.width) / cols, o.sill, 0], [a + (i * o.width) / cols, top, 0], 0.075, 0.12, OUT, tone, r, { ends: false, back: true, hewn: true, wander: 0 })
        if (p.sills) SILL[Math.floor(r(0, SILL.length))](y, ctx, [o.at, o.sill + 0.005, f - 0.02], o.width, r)
        continue
      }
      timber(planks, [a, 0.012, 0], [b, 0.012, 0], T + 0.1, 0.05, UP, mul(WORN, 0.8), r, { ends: false })
      if (o.kind === "door" && o.leaf !== undefined) door(ctx, o, a, f, r)
    }
    y.pour()
  },
  {}
)

// What stands on a window sill: the end of a candle, a jug of wheat, gourds from the feast.
const SILL: ((y: Yard, ctx: BuildCtx, o: P3, w: number, r: Rand) => void)[] = [
  (y, ctx, o, w, r) => { FITTINGS_ON_SILL.gourds(y, o, w, r); candle(y, ctx, add(o, [1, 0, 0], w * 0.28), r, { high: 0.07, lit: false }) },
  (y, _ctx, o, w, r) => { FITTINGS_ON_SILL.jug(y, add(o, [1, 0, 0], -w * 0.2), r); FITTINGS_ON_SILL.gourds(y, add(o, [1, 0, 0], w * 0.22), w * 0.4, r) },
  (y, _ctx, o, w, r) => { FITTINGS_ON_SILL.jug(y, add(o, [1, 0, 0], w * 0.24), r); tankard(y, add(o, [1, 0, 0], -w * 0.18), r, { ale: false }) },
]
const FITTINGS_ON_SILL = {
  gourds(y: Yard, o: P3, w: number, r: Rand) { for (let i = -1; i <= 1; i++) if (r() < 0.8) gourd(y, [o[0] + i * w * 0.26 + r(-0.03, 0.03), o[1], o[2] + r(-0.03, 0.03)], r, r(0.05, 0.085)) },
  jug(y: Yard, o: P3, r: Rand) { jug(y, o, r, 0.9); bunch(y, add(o, UP, 0.06), r, { kind: "wheat", up: true, long: 0.42, wide: 0.1 }) },
}

// The leaf hangs where the set's does: heavy oak on wrought straps, a ring to pull it by.
function door(ctx: BuildCtx, o: Opening, x0: number, f: number, r: Rand) {
  const [w, h] = [o.width - 0.03, o.height - 0.03]
  inFrame(ctx, M4(x0 + 0.02, 0, f - 0.04, (-(o.leaf ?? 0) * Math.PI) / 180), (y) => {
    const s = y.of("wyrmPlanks")
    const iron = y.of("wyrmIron")
    const out: P3 = [0, 0, 1]
    for (let x = 0; x < w - 0.01; ) {
      const wide = w - x < 0.32 ? w - x : r(0.17, 0.24)
      const own = r(0.85, 1.12)
      board(s, [x + wide / 2, 0.01, -0.03], [x + wide / 2, h, -0.03], wide - 0.004, 0.055, out, (q) => mul(OAK, own * (0.5 + 0.45 * step(0, 0.9, q[1])) * (0.75 + 0.5 * lumps(q[0] * 2, q[1]))), r, { back: true, seg: 0.6 })
      x += wide
    }
    for (const q of [0.34, 1.12, h - 0.34]) board(s, [0.03, q, 0.012], [w - 0.03, q, 0.012], 0.15, 0.034, out, mul(OAK, 0.72), r)
    for (const q of [0.34, h - 0.34]) {
      tube(iron, [[0, q, 0.036], [w * 0.5, q, 0.036], [w * 0.74, q, 0.036]], (k) => [0.006, 0.03 - 0.014 * k] as P2, [1, 1, 1], { sides: 6, across: [0, 0, 1] })
      for (const k of [-1, 1]) tube(iron, curve([[w * 0.7, q, 0.036], [w * 0.8, q + k * 0.02, 0.036], [w * 0.85, q + k * 0.07, 0.036], [w * 0.78, q + k * 0.1, 0.036]], 8), (k2) => 0.009 * (1 - k2 * 0.5), [1, 1, 1], { sides: 6 })
      for (let x = 0.07; x < w * 0.7; x += 0.15) turned(iron, [x, q, 0.04], [[0.014, 0], [0.011, 0.007], [0, 0.01]], [1.3, 1.3, 1.3], { axis: out, sides: 8 })
    }
    const c: P3 = [w - 0.13, 1.03, 0.045]
    turned(iron, [w - 0.13, 1.1, 0.03], [[0.045, 0], [0.04, 0.008], [0.016, 0.012], [0.014, 0.026], [0, 0.028]], [1, 1, 1], { axis: out, sides: 14 })
    tube(iron, Array.from({ length: 19 }, (_, i): P3 => [c[0] + Math.sin((i / 18) * TAU) * 0.062, c[1] + Math.cos((i / 18) * TAU) * 0.062, c[2]]), 0.0085, [1.2, 1.2, 1.2], { sides: 7, caps: false })
  })
}

// ── The wyrm ─────────────────────────────────────────────────────────────────

const bone = (p: P3, up = 0): P3 => {
  const n = lumps(p[0] * 3, p[1] * 3, p[2] * 3)
  // A century over a fire: brown everywhere, black on top where soot lies, pale where it has flaked.
  return mul(lerp3([0.88, 0.79, 0.64], [0.4, 0.28, 0.18], clamp01(step(0.38, 0.72, n) * 0.72 + up * 0.55)), 0.8 + 0.34 * lump(p[0] * 9, p[1] * 9, p[2] * 9))
}

// One rib of a pair, its head at `o`, swept out `half` and down to `drop` below, its tip curling back in.
function rib(s: Soup, o: P3, side: number, half: number, drop: number, girth: number, r: Rand, broken = 1) {
  const sway = r(-0.05, 0.05)
  const lean = r(-0.04, 0.05)
  const at = (z0: number, y0: number, f: number): P3 => [o[0] + sway * f + lean * f * f, o[1] + y0, o[2] + side * z0]
  const pts = curve([at(0.06, -0.03, 0), at(half * 0.3, 0.075, 0.2), at(half * 0.66, -drop * 0.05, 0.45), at(half * 0.93, -drop * 0.34, 0.65), at(half, -drop * 0.7, 0.85), at(half * 0.9, -drop, 1)], 42).slice(0, Math.round(42 * broken) + 1)
  const own = r(0.88, 1.08)
  tube(s, pts, (f) => {
    const g = f * broken
    const head = 1 + 0.75 * Math.exp(-((g / 0.035) ** 2)) + 0.25 * Math.exp(-(((g - 0.11) / 0.03) ** 2))
    const k = girth * head * (1 - 0.62 * g ** 1.6) * (broken === 1 ? 1 - 0.75 * step(0.93, 1, g) : 1) * Math.sqrt(clamp01(g / 0.02 + 0.04)) * (1 + 0.05 * Math.sin(g * 31 + o[0]))
    return [k * 0.62, k * 1.18]
  }, (f, a, p) => {
    const up = clamp01(Math.sin(a) * -side * 0.9) * (1 - f * 0.7)
    return mul(bone(p, up), own * (f * broken > 0.86 ? 1.12 : 1))
  }, { sides: 12, across: [1, 0, 0] })
  return pts
}

// A backbone's block: a waisted drum along x, a blade on top, and the two wings the ribs hang from.
const vertebra = (() => {
  let made: THREE.BufferGeometry | null = null
  return () => {
    if (made) return made
    const rod = (p: P3, a: P3, b: P3, ra: number, rb: number, flat: P3 = [1, 1, 1]) => {
      const d = sub(b, a)
      const t = clamp01(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))
      const q = sub(p, add(a, d, t))
      return Math.hypot(q[0] / flat[0], q[1] / flat[1], q[2] / flat[2]) - lerp(ra, rb, t)
    }
    const blend = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
    const field = (x: number, yy: number, zed: number) => {
      const p: P3 = [x, yy, Math.abs(zed)]
      const drum = Math.max(Math.hypot(yy, zed) - (0.062 + 0.034 * Math.min(1, Math.abs(x) / 0.085) ** 2.4), Math.abs(x) - 0.092)
      let d = drum
      d = blend(d, rod(p, [-0.01, 0.06, 0], [0.07, 0.135, 0], 0.024, 0.015, [1.9, 1, 0.75]) * 0.7, 0.04)
      d = blend(d, rod(p, [0, 0.03, 0.05], [0.028, 0.065, 0.165], 0.032, 0.02, [1.35, 0.9, 1]) * 0.8, 0.05)
      d = blend(d, rod(p, [-0.05, 0.05, 0.03], [-0.115, 0.075, 0.04], 0.02, 0.013), 0.03)
      d = blend(d, rod(p, [0, -0.06, 0], [0.03, -0.1, 0], 0.018, 0.009, [1.6, 1, 0.8]) * 0.75, 0.04)
      return d + (lumps(x * 26, yy * 26, zed * 26) - 0.5) * 0.008
    }
    made = surfaceGeometry(field, [-0.15, -0.13, -0.21], [0.15, 0.19, 0.21], 0.0135)
    const g = made.index ? made.toNonIndexed() : made
    const [P, N] = [g.attributes.position, g.attributes.normal]
    const uv = new Float32Array(P.count * 2)
    const c = new Float32Array(P.count * 3)
    for (let i = 0; i < P.count; i++) {
      const p: P3 = [P.getX(i), P.getY(i), P.getZ(i)]
      const [nx, ny, nz] = [N.getX(i), N.getY(i), N.getZ(i)].map(Math.abs)
      uv.set(ny > nx && ny > nz ? [p[2], p[0]] : nx > nz ? [p[2], p[1]] : [p[1], p[0]], i * 2)
      const k = bone(mul(p, 2.5), clamp01(N.getY(i)) * 0.6)
      c.set(mul(k, 0.55 + 0.45 * step(0.05, 0.11, Math.hypot(p[1], p[2]))), i * 3)
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
    g.setAttribute("color", new THREE.BufferAttribute(c, 3))
    return (made = g)
  }
})()

// The beast's back and ribs, hung under the beams along x with its neck down the chimney to the skull.
const ribs = defineBuilder(
  z.object({
    // The spine from the chimney out into the room, and the points its neck takes down to the skull.
    spine: z.tuple([vec3, vec3]),
    neck: z.array(vec3).min(2).max(8),
    // Each pair of ribs: how far along the spine in metres, its half span, its drop, and how much of each side is left.
    pairs: z.array(z.object({ at: num(0, 12), half: num(0.3, 4), drop: num(0.2, 3), girth: num(0.02, 0.2).default(0.06), left: num(0.3, 1).default(1), right: num(0.3, 1).default(1) }).strict()).max(12),
    // The beams that carry it, by x, with their undersides at `under`.
    hung: z.array(coord).max(8).default([]),
    under: num(1, 12).default(3.2),
    wreath: z.boolean().default(true),
  }).strict(),
  (ctx, p) => {
    const y = new Yard(ctx)
    const r = ctx.rand
    const [a, b] = p.spine as [P3, P3]
    const L = len(sub(b, a))
    const along = unit(sub(b, a))
    const sag = (d: number): P3 => add(add(a, along, d), UP, -0.035 * Math.sin((d / L) * Math.PI))
    const place = (o: P3, dir: P3, k: number) => {
      const X = unit(dir)
      const Z = unit(cross(X, Math.abs(X[1]) > 0.9 ? [1, 0, 0] : UP))
      const Y = cross(Z, X)
      const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...X), new THREE.Vector3(...Y), new THREE.Vector3(...Z)).scale(new THREE.Vector3(k, k, k)).setPosition(...o)
      ctx.b.add(vertebra(), ctx.mat("wyrmBone"), m, { uv: "keep" })
    }
    const gap = 0.215
    const count = Math.floor(L / gap)
    for (let i = 0; i <= count; i++) {
      const d = (i / count) * L
      // It tapers to the tail end, where the last few hang bare.
      place(sag(d), add(along, [0, r(-0.05, 0.05), r(-0.05, 0.05)]), lerp(1.08, 0.74, (d / L) ** 1.4) * r(0.97, 1.03))
    }
    const neck = curve(p.neck as P3[], 40)
    const N = neck.reduce((t, q, i) => t + (i ? len(sub(q, neck[i - 1])) : 0), 0)
    const m = Math.max(2, Math.round(N / 0.17))
    for (let i = 0; i < m; i++) {
      const f = ((i + 0.5) / m) * 40
      const [q, n] = [neck[Math.floor(f)], neck[Math.min(40, Math.floor(f) + 1)]]
      place(q, sub(n, q), lerp(0.95, 0.8, i / m))
    }
    const s = y.of("wyrmBone")
    const iron = y.of("wyrmIron")
    const tips: P3[][] = []
    for (const q of p.pairs) {
      const o = sag(q.at)
      const pair = [-1, 1].map((k) => rib(s, [o[0], o[1] + 0.02, o[2] + k * 0.055], k, q.half, q.drop, q.girth, r, k < 0 ? q.left : q.right))
      tips.push(pair.map((t) => t[Math.round(t.length * 0.8)]))
      // Each rib is stapled up where it has cracked.
      for (const pts of pair) {
        const f = Math.round(pts.length * r(0.3, 0.55))
        const d = unit(sub(pts[f + 1], pts[f]))
        const g = q.girth * (1 - 0.62 * (f / 42) ** 1.6)
        tube(iron, [add(pts[f], d, -0.02), add(pts[f], d, 0.02)], [g * 0.62 + 0.004, g * 1.18 + 0.004], [1, 1, 1], { sides: 12, across: [1, 0, 0] })
      }
    }
    // Wrought stirrups from the beams, and rods from the beams to the outer ribs.
    for (const x of p.hung) {
      const o = sag(clamp01((x - a[0]) / (b[0] - a[0] || 1)) * L)
      const R = 0.118
      const hoop = Array.from({ length: 15 }, (_, i): P3 => { const t = Math.PI + (i / 14) * Math.PI; return [x, o[1] + Math.sin(t) * R, o[2] + Math.cos(t) * R] })
      tube(iron, [[x, p.under + 0.02, o[2] - R], ...hoop, [x, p.under + 0.02, o[2] + R]], [0.026, 0.006], [1, 1, 1], { sides: 6, across: [1, 0, 0] })
      for (const k of [-1, 1]) turned(iron, [x, p.under - 0.004, o[2] + k * R], [[0.03, 0], [0.026, -0.008], [0, -0.012]].map(([q, h]) => [q, h] as P2), [1.2, 1.2, 1.2], { sides: 8, axis: [0, 1, 0] })
    }
    for (const q of p.pairs) {
      const x = sag(q.at)[0]
      for (const k of [-1, 1]) {
        const top: P3 = [x, p.under + 0.16, a[2] + k * q.half * 0.62]
        const foot: P3 = [x, sag(q.at)[1] + 0.075, a[2] + k * (q.half * 0.6 + 0.13)]
        if (top[1] - foot[1] > 0.05) tube(iron, [top, foot], 0.0075, [0.9, 0.9, 0.9], { sides: 6 })
      }
    }
    // Ears of the harvest tied where the spine meets the first ribs, for luck.
    if (p.wreath) for (const q of p.pairs.slice(-1)) bunch(y, add(sag(q.at), UP, -0.08), r, { kind: "wheat", long: 0.36, wide: 0.11 })
    y.pour()
  }
)

// The skull on its iron bracket, its back to the breast and its jaw to the room. asset-library/props/wyrm-skull stands in
// for this shape once it has loaded (asset-library/hero-props.ts), and this holds its place until then.
const skull = defineBuilder(
  z.object({ width: num(0.2, 4).default(1.11), height: num(0.2, 4).default(1.18), depth: num(0.2, 4).default(1.12) }).strict(),
  (ctx, p) => {
    const y = new Yard(ctx)
    const s = y.of("wyrmSkullBone")
    const horn = y.of("wyrmSkullHorn")
    const [w, h, d] = [p.width, p.height, p.depth]
    const v = (x: number, u: number, q: number): P3 => [x * w, u * h, q * d]
    const c = (p2: P3): P3 => bone(p2)
    tube(s, curve([v(0, 0.36, -0.36), v(0, 0.42, -0.12), v(0, 0.37, 0.1), v(0, 0.3, 0.34), v(0, 0.265, 0.48)], 16), (f) => [w * lerp(0.2, 0.075, f ** 0.8), h * lerp(0.13, 0.06, f)], (_, __, q) => c(q), { sides: 14, across: [1, 0, 0] })
    for (const k of [-1, 1]) {
      tube(s, curve([v(k * 0.17, 0.2, -0.34), v(k * 0.15, 0.13, -0.05), v(k * 0.07, 0.04, 0.34), v(k * 0.01, 0.03, 0.42)], 12), (f) => 0.045 - 0.012 * f, (_, __, q) => c(q), { sides: 8 })
      tube(s, curve([v(k * 0.07, 0.5, 0.06), v(k * 0.17, 0.55, -0.08), v(k * 0.2, 0.55, -0.24)], 8), 0.05, (_, __, q) => c(q), { sides: 8 })
      tube(horn, curve([v(k * 0.18, 0.55, -0.25), v(k * 0.27, 0.64, -0.37), v(k * 0.39, 0.76, -0.42), v(k * 0.47, 0.88, -0.38), v(k * 0.48, 1, -0.28)], 22), (f) => 0.07 * (1 - f) ** 0.8 + 0.005, (f) => mul([0.3, 0.21, 0.14], 0.8 + 0.3 * Math.sin(f * 60) ** 2), { sides: 10 })
      for (let i = 0; i < 9; i++) {
        const q = 0.44 - i * 0.055
        const x = lerp(0.045, 0.13, i / 9)
        for (const [from, way] of [[0.25, -1], [0.1 + i * 0.012, 1]]) tube(s, [v(k * x, from, q), v(k * x, from + way * 0.05, q + 0.01), v(k * x, from + way * 0.085, q - 0.01)], (f) => 0.014 * (1 - f) + 0.001, [1, 0.88, 0.66], { sides: 5 })
      }
    }
    y.pour()
    // What holds it up stays when the finished skull takes over: a wrought cradle bolted to the stone.
    const rest = new Yard(ctx)
    const iron = rest.of("wyrmIron")
    for (const k of [-1, 1]) tube(iron, curve([v(k * 0.1, 0.3, -0.5), v(k * 0.14, 0.17, -0.42), v(k * 0.13, 0.11, -0.2), v(k * 0.12, 0.19, -0.13)], 10), [0.018, 0.008], [1, 1, 1], { sides: 6 })
    timber(iron, v(0, 0.12, -0.49), v(0, 0.55, -0.49), 0.09, 0.02, [0, 0, 1], grey(1), ctx.rand, {})
    rest.pour()
  }
)

// ── The hearth ───────────────────────────────────────────────────────────────

// Fieldstones packed over a face, `x0`–`x1` by `h0`–`h1`. Boulders are dropped big first and each is cut back by its
// neighbours, so they sit in one another's hollows and the mortar shows where they part. `put` stands a point `q` proud.
type Face = (x: number, h: number, q: number) => P3
function fieldstones(s: Soup, put: Face, [x0, x1, h0, h1]: [number, number, number, number], size: number, tone: (x: number, h: number) => P3, r: Rand, proud = 0.1) {
  const set: [number, number, number][] = []
  for (const [k, tries] of [[1, 90], [0.76, 220], [0.52, 480], [0.34, 900]] as const)
    for (let i = 0; i < tries; i++) {
      const R = size * k * r(0.88, 1.12)
      const [x, h] = [r(x0, x1), r(h0, h1)]
      if (set.every(([a, b, q]) => Math.hypot((a - x) * 0.86, b - h) > (q + R) * 0.86)) set.push([x, h, R])
    }
  for (const [cx, cy, R] of set) {
    // The sides its neighbours and the face's own edges leave it, as a direction and how far off each stands.
    const sides: P3[] = [[1, 0, x1 - cx + 0.012], [-1, 0, cx - x0 + 0.012], [0, 1, h1 - cy + 0.008], [0, -1, cy - h0 + 0.008]]
    for (const [a, b, q] of set) {
      const D = Math.hypot(a - cx, b - cy)
      if (D > 1e-6 && D < size * 3) sides.push([(a - cx) / D, (b - cy) / D, (D * D + R * R - q * q) / (2 * D) - 0.005])
    }
    const k = r(0, 60)
    const [ou, ov, spin] = [r(0, 3), r(0, 3), r(0, TAU)]
    const own = r(0.66, 1.2)
    const kind = r()
    const cast: P3 = kind < 0.4 ? [1.04, 0.98, 0.9] : kind < 0.74 ? [0.88, 0.93, 0.97] : kind < 0.88 ? [0.66, 0.67, 0.68] : [1.12, 0.92, 0.76]
    const reach = (a: number) => {
      const [c, t] = [Math.cos(a), Math.sin(a)]
      let sum = 0
      for (const [nx, ny, d] of sides) sum += (Math.max(0, c * nx + t * ny) / Math.max(0.02, d)) ** 9
      return Math.min(R * 1.8, sum ** (-1 / 9)) * (0.95 + 0.1 * lumps(c * 1.6 + k, t * 1.6))
    }
    const deep = proud * r(0.72, 1.2) * Math.min(1, 0.55 + (R / size) * 0.5)
    const lean = [r(-0.16, 0.16), r(-0.16, 0.16)]
    s.sheet(16, 6, (u, v) => {
      const a = u * TAU
      const [c, t] = [Math.cos(a), Math.sin(a)]
      const f = 1 - v
      const at = reach(a) * f
      const dome = Math.max(0, 1 - f ** 3.4) ** 0.62 * (1 + (lean[0] * c + lean[1] * t) * f)
      const knock = (lumps(c * f * 2.1 + k, t * f * 2.1, 3) - 0.5) * 0.34 + (lumps(c * f * 5.5 + k, t * f * 5.5, 5) - 0.5) * 0.13
      return put(cx + c * at, cy + t * at, dome * deep * (0.9 + knock) - f ** 8 * 0.03)
    }, (u, v) => { const [a, f] = [u * TAU + spin, (1 - v) * R * 1.12]; return [ou + Math.cos(a) * f, ov + Math.sin(a) * f] }, (u, v) => {
      const [a, f] = [u * TAU, 1 - v]
      const [x, h] = [cx + Math.cos(a) * f * R, cy + Math.sin(a) * f * R]
      const grain = 0.76 + 0.48 * lumps(x * 9 + k, h * 9, 4)
      // Grime where stone goes into mortar, and a little more under its belly.
      const k2 = own * grain * (1 - 0.62 * step(0.7, 1, f)) * (1 - 0.2 * step(0.2, 0.9, -Math.sin(a) * f))
      return tone(x, h).map((e, i) => e * cast[i] * k2) as P3
    })
  }
}

const hearth = defineBuilder(
  z.object({ as: shape, embers: z.boolean().default(false) }).strict(),
  (ctx, p) => {
    asBefore(ctx, innHearth, p.as)
    const spec = innHearth.params.parse(p.as) as { width: number; depth: number; height: number; opening: P2; fire: string; wood: string }
    const y = new Yard(ctx)
    const r = ctx.rand
    const { width: W, depth: D, height: H } = spec
    const [ow, oh] = spec.opening
    const od = D - 0.18
    const beamH = 0.42
    const top = oh + beamH
    const rock = y.of("wyrmStone")
    const iron = y.of("wyrmIron")
    const hewn = y.of("wyrmHewn")
    const dark = y.of("wyrmSoot")
    // Soot climbs the face from the mouth, wide at the mantel and thinning up the breast.
    const soot = (x: number, h: number) => {
      const rise = h > oh ? Math.exp(-((x / (0.52 + (h - oh) * 0.22)) ** 2)) * (1 - 0.62 * step(oh, H, h)) : Math.exp(-(((Math.abs(x) - ow / 2) / 0.17) ** 2)) * 0.85
      return clamp01(rise * (0.72 + 0.5 * lumps(x * 3, h * 2, 6)))
    }
    const tone = (x: number, h: number): P3 => mul(lerp3([1.12, 1.02, 0.9], [0.2, 0.165, 0.14], soot(x, h) * 0.92), 0.8 + 0.34 * lumps(x * 2, h * 2, 9))
    // The stack narrows over the mantel by the set's own share, so the skull has a wall behind it.
    const [sw, back] = [W * 0.84, D * 0.2]
    const joint = (x0: number, h0: number, x1: number, h1: number, q: number) => {
      mortar((x, h) => [x, h, q], x0, h0, x1, h1)
    }
    // Gritty lime between the stones, pushed out here and raked back there, and black where the smoke has been.
    const mortar = (put: (x: number, h: number, q: number) => P3, x0: number, h0: number, x1: number, h1: number, shade = tone) => {
      const at = (u: number, v: number): P2 => [lerp(x0, x1, u), lerp(h0, h1, v)]
      const bulge = (x: number, h: number) => 0.006 + 0.026 * lumps(x * 7 + 3, h * 7, 7)
      y.of("wyrmPlaster").sheet(Math.max(2, Math.ceil(Math.abs(x1 - x0) / 0.09)), Math.max(2, Math.ceil((h1 - h0) / 0.09)), (u, v) => { const [x, h] = at(u, v); return put(x, h, bulge(x, h)) }, (u, v) => at(u, v), (u, v) => { const [x, h] = at(u, v); return mul(shade(x, h), 0.2 + 0.26 * lumps(x * 5, h * 5, 8)) })
    }
    const stones = (x0: number, x1: number, h0: number, h1: number, put: Face, size: number, shade = tone, proud = 0.1) => fieldstones(rock, put, [x0, x1, h0, h1], size, shade, r, proud)
    const face = (x: number, h: number, q: number): P3 => [x, h, -0.055 + q]
    // The jambs, whose stones lap round both their corners.
    for (const k of [-1, 1]) {
      stones(k > 0 ? ow / 2 - 0.03 : -W / 2 - 0.03, k > 0 ? W / 2 + 0.03 : -ow / 2 + 0.03, 0, oh, face, 0.15, tone, 0.085)
      joint(k > 0 ? ow / 2 : -W / 2, 0, k > 0 ? W / 2 : -ow / 2, oh, -0.056)
      // The cheek of the jamb, running back into the firebox, and the breast's own flank.
      const cheek = (q: number) => (x: number, h2: number, out: number): P3 => [k * (q - out * (q < W / 2 ? 1 : -1)), h2, k * (q < W / 2 ? 1 : -1) * x]
      const sides: [number, number, number, number, (x: number, h: number, q: number) => P3, number, typeof tone][] = [
        [-od, -0.04, 0, oh, (x, h2, out) => { const c = cheek(ow / 2)(0, h2, out); return [c[0], h2, k > 0 ? x : -od - 0.04 - x] }, 0.12, (x, h2) => mul(tone(ow / 2, h2), 1.1 + 0.5 * step(-od, 0, x))],
        [-D, -0.03, 0, top, (x, h2, out) => [k * (W / 2 - 0.045 + out), h2, k > 0 ? -D - 0.03 - x : x], 0.15, tone],
        [-D, -back - 0.035, top, H, (x, h2, out) => [k * (sw / 2 - 0.045 + out), h2, k > 0 ? -D - back - 0.035 - x : x], 0.14, tone],
      ]
      for (const [x0, x1, h0, h1, put, size, shade] of sides) {
        stones(x0, x1, h0, h1, put, size, shade, 0.085)
        mortar((x, h2, q) => put(x, h2, q - 0.006), x0, h0, x1, h1, shade)
      }
    }
    // The breast over the mantel, set back, and the shoulders the mantel's ends lie on.
    stones(-sw / 2 - 0.03, sw / 2 + 0.03, top + 0.01, H, (x, h, q) => [x, h, -back - 0.05 + q], 0.19, tone, 0.12)
    joint(-sw / 2, top, sw / 2, H, -back - 0.056)
    stones(-W / 2, W / 2, 0, back + 0.1, (x, h, q) => [x, top - 0.01 + q * 0.16, -h], 0.15, () => [0.7, 0.62, 0.54])
    const solid = new THREE.BoxGeometry(1, 1, 1)
    for (const [x, h, q, w, t, d] of [[0, (H + oh) / 2, -(back + 0.1 + D - 0.1) / 2, sw - 0.14, H - oh, D - 0.2 - back], [-(W + ow) / 4, oh / 2, -D / 2 - 0.05, (W - ow) / 2 - 0.12, oh, D - 0.14], [(W + ow) / 4, oh / 2, -D / 2 - 0.05, (W - ow) / 2 - 0.12, oh, D - 0.14]]) ctx.b.add(solid, ctx.mat("wyrmDark"), M4(x, h, q, 0, w, t, d))

    // The firebox: courses of burnt brick on the back, an iron fireback, ash on the floor.
    const box = (a: P3, b: P3, c: P3, d: P3, k: number) => dark.quad(a, b, c, d, [0, 0], [1, 0], [1, 1], [0, 1], grey(k))
    box([-ow / 2, 0, -od], [ow / 2, 0, -od], [ow / 2, oh, -od], [-ow / 2, oh, -od], 0.32)
    box([-ow / 2, oh, -od], [ow / 2, oh, -od], [ow / 2, oh, 0], [-ow / 2, oh, 0], 0.12)
    for (let c = 0, h = 0; h < oh; c++) {
      const tall = r(0.085, 0.125)
      for (let x = -ow / 2 - r(0, 0.2), wide = 0; x < ow / 2; x += wide) {
        wide = r(0.17, 0.33)
        const [a, b] = [Math.max(-ow / 2, x), Math.min(ow / 2, x + wide - 0.012)]
        if (b - a < 0.03) continue
        // Soot stands over the fire like its shadow. Low down the brick burns clean.
        const black = Math.exp(-((((a + b) / 2) / 0.46) ** 2)) * step(0.3, 0.8, h)
        const k = r(0.3, 0.72) * (1 - 0.72 * black)
        const red = r(0.62, 0.86)
        const [q, dip] = [-od + 0.01 + r(-0.006, 0.012), r(-0.007, 0.007)]
        timber(rock, [a, h + tall / 2 + dip, q], [b, h + tall / 2 - dip, q], tall - 0.012, 0.035, [0, 0, 1], [k * 1.05, k * red, k * red * 0.8], r, { ends: false, hewn: true, wander: 0.004 })
      }
      h += tall
    }
    y.of("wyrmStone").sheet(18, 8, (u, v) => [lerp(-ow / 2, ow / 2, u), 0.03 + 0.055 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) + (lumps(u * 9, v * 5) - 0.5) * 0.035, lerp(0, -od, v)], (u, v) => [u * 1.4, v * 0.6], (u, v) => mul([0.36, 0.33, 0.31], (0.3 + 0.6 * lumps(u * 7, v * 4, 4)) * (0.5 + 0.5 * Math.sin(u * Math.PI))))

    // The mantel: a ship's worth of oak on stone corbels, charred underneath and checked along its face.
    const LONG = W + 0.3
    const check = (x: number, h: number) => { const n = Math.abs(lumps(x * 0.9 + 4, h * 19, 12) - 0.5); return 1 - step(0.004, 0.03, n) }
    const SEAM = beamH * 0.52
    const seam = (h: number) => Math.exp(-(((h - SEAM) / 0.011) ** 2))
    hewn.sheet(110, 44, (u, v) => {
      // Round the four sides of the beam's section, starting under it at the back.
      const ring: P2[] = [[-0.09, 0], [0.26, 0], [0.292, 0.03], [0.3, SEAM - 0.05], [0.292, SEAM], [0.318, SEAM + 0.04], [0.312, beamH - 0.045], [0.27, beamH], [-0.09, beamH]]
      const m = v * (ring.length - 1)
      const i = Math.min(ring.length - 2, Math.floor(m))
      const [q, h] = [lerp(ring[i][0], ring[i + 1][0], m - i), lerp(ring[i][1], ring[i + 1][1], m - i)]
      const x = lerp(-LONG / 2, LONG / 2, u)
      const adze = (lumps(x * 2.4, h * 7, q * 7) - 0.5) * 0.05 + (lumps(x * 9, h * 5, 3) - 0.5) * 0.02 - seam(h) * 0.034 - check(x, h) * 0.013
      const bow = 0.02 * Math.cos((x / LONG) * Math.PI)
      return [x, oh + h - bow + (h > beamH * 0.9 || h < 0.02 ? adze * 0.4 : 0), q + (q > 0.2 ? adze : 0)]
    }, (u, v) => [v * 1.25, u * LONG * 0.92], (u, v) => {
      const x = (u - 0.5) * LONG
      const char = clamp01(Math.exp(-((x / 0.78) ** 2)) * (1.15 - v * 0.95) + (v < 0.2 ? 0.45 : 0))
      const ringH = [0, 0, 0.03, SEAM - 0.05, SEAM, SEAM + 0.04, beamH - 0.045, beamH, beamH]
      const m = v * (ringH.length - 1)
      const h = lerp(ringH[Math.min(7, Math.floor(m))], ringH[Math.min(8, Math.floor(m) + 1)], m % 1)
      return mul(lerp3([0.82, 0.62, 0.44], [0.13, 0.105, 0.09], char), (0.7 + 0.5 * lumps(x * 3, v * 8)) * (v > 0.8 ? 1.15 : 1) * (1 - 0.72 * Math.max(seam(h), check(x, h) * 0.8)))
    })
    for (const k of [-1, 1]) {
      timber(hewn, [k * (LONG / 2 - 0.02), oh, 0.105], [k * (LONG / 2 - 0.02), oh + beamH - 0.012, 0.105], 0.36, 0.05, [k, 0, 0], [0.6, 0.45, 0.32], r, { ends: false })
      // A corbel of one long stone under each end.
      fieldstones(rock, (x, h, q) => [k * (W / 2 - 0.2) + x, oh - 0.16 + h, 0.03 + q * 1.6], [-0.17, 0.17, -0.15, 0.15], 0.3, () => [0.92, 0.84, 0.74], r, 0.12)
      // Straps that tie the beam back into the breast.
      timber(iron, [k * 1.12, oh + 0.02, 0.312], [k * 1.12, oh + beamH, 0.312], 0.055, 0.012, [0, 0, 1], grey(1), r, {})
      for (const h of [0.1, 0.32]) turned(iron, [k * 1.12, oh + h, 0.318], [[0.018, 0], [0.014, 0.01], [0, 0.014]], grey(1.3), { axis: [0, 0, 1], sides: 8 })
    }

    // Candles crowd the shelf either side of the jaw, their wax run together, with what people leave for luck.
    const shelf = top - 0.012
    const lit = !p.embers
    for (const [x, q, high, thick] of [[-1.38, 0.1, 0.2, 0.024], [-1.29, 0.17, 0.12, 0.021], [-1.2, 0.08, 0.16, 0.02], [-0.76, 0.17, 0.09, 0.023], [0.74, 0.16, 0.13, 0.022], [0.84, 0.08, 0.2, 0.021], [1.17, 0.18, 0.085, 0.024], [1.27, 0.09, 0.17, 0.021]] as const)
      candle(y, ctx, [x, shelf, q], r, { high: lit ? high : high * 0.5, thick, lit })
    tankard(y, [-1.0, shelf, 0.12], r)
    jug(y, [1.02, shelf, 0.1], r, 0.95)
    gourd(y, [1.45, shelf, 0.1], r, 0.075)
    for (const x of [-0.92, 0.6]) bunch(y, [x, shelf + 0.02, -0.06], r, { kind: "wheat", up: true, long: 0.34, wide: 0.08 })

    // Flags before the fire: big worn slabs with rounded lips, black nearest the ash.
    const flags = (x: number, w: number): P3 => mul([1.05, 0.96, 0.85], (1 - 0.55 * Math.exp(-((x / 0.75) ** 2)) * step(0.75, 0, w)) * (0.7 + 0.45 * lumps(x * 3, w * 3)))
    for (const [z0, z1, cutsAt] of [[0, 0.49, [-1.58, -0.62, 0.38, 1.58]], [0.49, 0.95, [-1.58, -1.02, 0.02, 0.92, 1.58]]] as [number, number, number[]][])
      for (let i = 0; i + 1 < cutsAt.length; i++) {
        const [a, b] = [cutsAt[i], cutsAt[i + 1]]
        const k = r(0, 30)
        const [ou, ov, sink] = [r(0, 3), r(0, 3), r(0, 0.012)]
        rock.sheet(10, 7, (u, v) => {
          const [e, f] = [u * 2 - 1, v * 2 - 1]
          const edge = Math.max(Math.abs(e), Math.abs(f))
          const lip = 1 - step(0.86, 1, edge)
          const corner = 1 - 0.035 * (Math.abs(e) * Math.abs(f)) ** 6
          return [lerp(a, b, 0.5 + (e / 2) * corner * 0.985) + (lump(v * 3 + k, 1) - 0.5) * 0.02, 0.062 - sink + (lip - 1) * 0.05 + (lumps(u * 3 + k, v * 3) - 0.5) * 0.011, lerp(z1, z0, 0.5 + (f / 2) * corner * 0.97)]
        }, (u, v) => [ou + u * (b - a), ov + v * (z1 - z0)], (u, v) => mul(flags(lerp(a, b, u), lerp(z1, z0, v)), 1 - 0.5 * step(0.88, 1, Math.max(Math.abs(u * 2 - 1), Math.abs(v * 2 - 1)))))
      }
    y.of("wyrmStone").quad([-1.6, 0.022, 0.96], [1.6, 0.022, 0.96], [1.6, 0.022, -0.02], [-1.6, 0.022, -0.02], [0, 0], [3, 0], [3, 1], [0, 1], [0.2, 0.17, 0.14])

    fire(ctx, y, [0, 0, -od / 2 + 0.02], ow, od, p.embers, r)

    // The crane swings from the left cheek with the pot on its hook.
    const [px, ay, cz] = [-ow / 2 + 0.12, oh - 0.2, -od / 2 + 0.1]
    tube(iron, [[px, 0.05, cz], [px, oh - 0.06, cz]], 0.022, grey(1), { sides: 8 })
    tube(iron, curve([[px, ay, cz], [-0.4, ay + 0.012, cz], [0.0, ay, cz], [0.1, ay + 0.03, cz], [0.085, ay + 0.062, cz]], 14), [0.011, 0.02], grey(1), { sides: 6, across: [0, 0, 1] })
    tube(iron, curve([[px, ay - 0.42, cz], [-0.55, ay - 0.27, cz], [-0.34, ay - 0.02, cz]], 10), 0.012, grey(1), { sides: 6 })
    const pot = 0.52
    for (let i = 0; i < 4; i++) {
      const h = ay - 0.02 - i * 0.055
      const turn = i % 2
      tube(iron, Array.from({ length: 11 }, (_, j): P3 => { const t = (j / 10) * TAU; return [Math.sin(t) * 0.018 * (turn ? 1 : 0), h - 0.02 + Math.cos(t) * 0.034, cz + Math.sin(t) * 0.018 * (turn ? 0 : 1)] }), 0.0055, grey(1), { sides: 5, caps: false })
    }
    const kettle = y.of("wyrmKettle")
    turned(kettle, [0, pot, cz], [[0, 0], [0.1, 0.006], [0.18, 0.045], [0.228, 0.12], [0.232, 0.2], [0.196, 0.275], [0.184, 0.292], [0.212, 0.318], [0.206, 0.33], [0.178, 0.312], [0.17, 0.27], [0, 0.265]], (f) => mul([1, 0.94, 0.9], (f < 0.35 ? 0.5 : 0.95) * 0.9), { sides: 44 })
    band(kettle, [0, pot + 0.2, cz], 0.231, 0.016, UP, grey(1.15), 30, 0.005)
    tube(iron, Array.from({ length: 17 }, (_, i): P3 => { const t = (i / 16) * Math.PI; return [Math.cos(t) * 0.2, pot + 0.29 + Math.sin(t) * 0.185, cz] }), 0.008, grey(1), { sides: 6 })
    turned(y.of("wyrmGoods"), [0, pot + 0.268, cz], [[0.17, 0], [0.1, 0.004], [0, 0.003]], [0.85, 0.42, 0.16], { sides: 16 })
    for (const k of [0, 1, 2]) turned(kettle, [Math.cos(k * 2.1 + 0.5) * 0.13, pot - 0.045, cz + Math.sin(k * 2.1 + 0.5) * 0.13], [[0, 0], [0.012, 0.002], [0.02, 0.055], [0.024, 0.075]], grey(0.7), { sides: 7 })

    if (spec.wood !== "none") {
      const k = spec.wood === "left" ? -1 : 1
      const x0 = k * (W / 2 + 0.45)
      // Cleft logs stacked end on, resin still wet on some.
      for (let row = 0; row < 5; row++)
        for (let i = 0; i < 4 - (row >> 1); i++) {
          const x = x0 + (i - (3 - (row >> 1)) / 2) * 0.17 + (row % 2) * 0.05 + r(-0.012, 0.012)
          log(y, [x, 0.075 + row * 0.128, -0.06 + r(-0.03, 0.03)], [x + r(-0.02, 0.02), 0.075 + row * 0.128, 0.54 + r(-0.04, 0.04)], r(0.062, 0.078), 0, r)
        }
      // Irons and a bellows on the other side.
      const ix = -k * (W / 2 + 0.16)
      for (const [dx, h, foot] of [[-0.09, 1.02, "hook"], [0.02, 0.92, "pan"], [0.11, 0.98, ""]] as const) {
        const [a, b]: [P3, P3] = [[ix + dx, 0.03, 0.24], [ix + dx * 0.5, h, 0.03]]
        tube(iron, [a, b], 0.0085, grey(1), { sides: 7 })
        turned(iron, b, [[0.009, 0], [0.02, 0.014], [0.013, 0.034], [0, 0.04]], grey(1.2), { sides: 8 })
        if (foot === "pan") timber(iron, add(a, [0, 0, 1], -0.01), add(a, [0, 0, 1], 0.13), 0.13, 0.008, UP, grey(0.9), r, {})
        if (foot === "hook") tube(iron, curve([a, add(a, [0, -0.005, 0.03]), add(a, [0, 0.03, 0.06])], 6), 0.008, grey(1), { sides: 6 })
      }
    }
    y.pour()
  }
)

// A round of firewood from a to b. `char` blackens it toward the middle, where the fire has it.
export function log(y: Yard, a: P3, b: P3, R: number, char: number, r: Rand) {
  const k = r(0, 50)
  const tone = mul([0.72, 0.56, 0.42], r(0.75, 1.15))
  const n = 7
  const pts = Array.from({ length: n + 1 }, (_, i) => add(add(lerp3(a, b, i / n), UP, (lump(i * 0.7 + k, 0) - 0.5) * R * 0.5), [1, 0, 0], (lump(i * 0.7, k) - 0.5) * R * 0.4))
  tube(y.of("wyrmHewn"), pts, (f) => R * (0.9 + 0.22 * lump(f * 4 + k, 3)), (f, t, p) => lerp3(mul(tone, 0.7 + 0.5 * lumps(p[0] * 9, p[1] * 9, p[2] * 9)), [0.07, 0.055, 0.05], clamp01(char * (0.75 + 0.8 * Math.sin(f * Math.PI)) * (0.72 + 0.5 * lumps(p[0] * 6, p[1] * 14, p[2] * 14)))), { sides: 11, caps: false })
  // Its cut ends show pale rings.
  const s = y.of("wyrmGoods")
  const d = unit(sub(b, a))
  for (const [o, axis] of [[pts[0], mul(d, -1)], [pts[n], d]] as [P3, P3][])
    turned(s, o, [[R * 1.02, 0], [R * 0.86, 0.003], [R * 0.6, 0.002], [R * 0.3, 0.003], [0, 0.002]], (f) => mul(lerp3([0.72, 0.53, 0.34], [0.1, 0.07, 0.05], char), f < 0.2 ? 0.35 : 0.72 + 0.25 * Math.sin(f * 26)), { axis, sides: 12 })
}

// Logs on their dogs over a bed of coals, and the flames that stand on them.
function fire(ctx: BuildCtx, y: Yard, o: P3, ow: number, od: number, embers: boolean, r: Rand) {
  const iron = y.of("wyrmIron")
  const f = o[2]
  for (const k of [-1, 1]) {
    const x = k * 0.44
    tube(iron, curve([[x, 0.02, f + 0.36], [x, 0.13, f + 0.31], [x, 0.14, f + 0.1], [x, 0.12, f - 0.26], [x, 0.0, f - 0.29]], 14), [0.014, 0.018], grey(0.9), { sides: 6 })
    tube(iron, curve([[x, 0.12, f + 0.31], [x, 0.3, f + 0.33], [x, 0.46, f + 0.31], [x + k * 0.02, 0.52, f + 0.35], [x + k * 0.01, 0.5, f + 0.385]], 12), (q) => 0.02 - 0.006 * q, grey(1.1), { sides: 7 })
  }
  const logs: [P3, P3, number][] = embers
    ? [[[-0.5, 0.11, f - 0.1], [0.42, 0.12, f + 0.05], 0.06]]
    : [[[-0.62, 0.2, f + 0.1], [0.62, 0.21, f - 0.02], 0.082], [[-0.58, 0.21, f - 0.17], [0.55, 0.2, f - 0.13], 0.075], [[-0.38, 0.34, f - 0.1], [0.46, 0.32, f + 0.06], 0.068], [[-0.42, 0.3, f + 0.16], [0.2, 0.44, f - 0.12], 0.05]]
  for (const [a, b, R] of logs) log(y, a, b, R, 1, r)
  // Coals broken from the logs, not beads: each of three is a lump with its corners knocked about.
  const lumpsOf = [0, 1, 2].map((k) => { const g = new THREE.IcosahedronGeometry(1, 1); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const [a, b, c] = [P.getX(i), P.getY(i), P.getZ(i)]; const w = 0.68 + 0.62 * lumps(a * 2.1 + k * 7, b * 2.1, c * 2.1); P.setXYZ(i, a * w, b * w, c * w) } g.computeVertexNormals(); return g })
  const live = ctx.mat("wyrmEmber")
  const low = ctx.mat("wyrmCoal")
  const dead = ctx.mat("wyrmClinker")
  for (let i = 0; i < (embers ? 110 : 210); i++) {
    const [a, q] = [r(0, TAU), r() ** 0.42]
    const [x, w] = [Math.cos(a) * q * (ow / 2 - (embers ? 0.38 : 0.2)), f + 0.05 + Math.sin(a) * q * (od / 2 - 0.12)]
    const s = r(0.018, 0.044) * (1.25 - q * 0.45)
    const heat = r() + q * 0.3 + (embers ? 0.2 : 0)
    ctx.b.add(lumpsOf[i % 3], heat < 0.2 ? live : heat < 0.62 ? low : dead, M4(x, 0.055 + (1 - q) * 0.075 + r(0, 0.02), w, r(0, 3), s, s * 0.7, s, r(0, 2)), { uv: "keep", skipSight: true })
  }
  for (const g of lumpsOf) g.dispose()
  // The heart of the fire, seen between them.
  const [bx, bz] = [ow / 2 - (embers ? 0.42 : 0.24), od / 2 - 0.15]
  y.of("wyrmEmber").sheet(22, 5, (u, v) => {
    const a = u * TAU
    return [Math.cos(a) * v * bx, 0.052 + 0.07 * (1 - v * v) + 0.03 * (lumps(Math.cos(a) * v * 9, Math.sin(a) * v * 9, 1) - 0.5), f + 0.05 - Math.sin(a) * v * bz]
  }, (u, v) => { const a = u * TAU; return [Math.cos(a) * v * bx * 2.2, Math.sin(a) * v * bz * 2.2] }, () => grey(1))
  if (embers) return
  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  // Tall tongues at the back, broad ones lapping round the logs in front, and the heat that stands over the coals.
  const stand = (name: string, list: readonly (readonly [number, number, number, number])[], turns: number, foot: number) => {
    for (const [x, w, wide, high] of list) {
      const turn = r(-0.35, 0.35)
      for (let i = 0; i < turns; i++) ctx.b.add(card, ctx.mat(name), M4(x, foot, f + w, turn + (i * Math.PI) / turns, wide, high, 1), { uv: "keep", skipSight: true })
    }
  }
  for (const [x, w, wide, high, turn, foot] of [[0.03, -0.24, 1.36, 0.8, 0.02, 0.1], [-0.12, -0.15, 1.12, 0.66, 0.2, 0.16], [0.16, -0.09, 1.0, 0.58, -0.24, 0.2], [-0.3, 0.03, 0.62, 0.44, 0.5, 0.2], [0.33, 0.05, 0.56, 0.4, -0.45, 0.2], [-0.05, -0.16, 0.6, 0.6, 1.35, 0.14], [0.02, 0.27, 0.9, 0.17, 0.05, 0.05]] as const)
    ctx.b.add(card, ctx.mat("wyrmFire"), M4(x, foot, f + w, turn, wide, high, 1), { uv: "keep", skipSight: true })
  stand("wyrmHeat", [[-0.3, 0.3, 0.7, 0.34], [0.05, 0.33, 0.8, 0.36], [0.38, 0.3, 0.7, 0.34]], 1, -0.02)
  stand("wyrmHeat", [[0, -0.05, 1.5, 1.0]], 1, 0.0)
  card.dispose()
}

export const WYRM = { wyrmFloor: floor, wyrmCeiling: ceiling, wyrmBeams: beams, wyrmWall: wall, wyrmRibs: ribs, wyrmSkull: skull, wyrmHearth: hearth, ...FITTINGS }
