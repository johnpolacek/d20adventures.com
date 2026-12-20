import * as THREE from "three"
import { z } from "zod"
import { beam, box, cyl, Frame, G, lathe, M4, type Sink, TAU, V } from "../kit/geometry"
import type { Rand } from "../kit/rng"
import { pennant } from "./parts"
import { type BuildCtx, coord, defineBuilder, matName, num, size, vec3 } from "./types"

// Market, town and harvest-festival dressing, ported from the Kordavos plaza.

const lerp3 = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t)

// A cloth sheet stretched between four corners, sagging where it is unsupported.
function sheet(b: Sink, mat: THREE.Material, c00: THREE.Vector3, c10: THREE.Vector3, c01: THREE.Vector3, c11: THREE.Vector3, sag: number, nu = 12, nv = 8) {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv)
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i)
    const v = uv.getY(i)
    const q = lerp3(lerp3(c00, c10, u), lerp3(c01, c11, u), v)
    q.y -= sag * Math.sin(Math.PI * u) * (0.35 + 0.65 * Math.sin(Math.PI * v))
    p.setXYZ(i, q.x, q.y, q.z)
  }
  g.computeVertexNormals()
  b.add(g, mat, null, { uv: "keep", extra: (geo, i) => Math.sin(Math.PI * geo.attributes.uv.getX(i)) * Math.sin(Math.PI * geo.attributes.uv.getY(i)) * 0.5 })
  g.dispose()
}
// A frayed valance hanging from an edge.
function valance(b: Sink, mat: THREE.Material, a: THREE.Vector3, c: THREE.Vector3, drop: number, sag?: number) {
  const g = new THREE.PlaneGeometry(1, 1, sag !== undefined ? 64 : 10, sag !== undefined ? 12 : 3)
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i)
    const v = uv.getY(i)
    const q = lerp3(a, c, u)
    q.y -= (1 - v) * drop * (sag === undefined ? 1 : 0.76)
    if (sag !== undefined) {
      // The top edge follows the sag of the sheet. Diagonal creases fan
      // out from the ties and relax toward the middle of the hanging hem.
      const loose = 1 - v
      const span = Math.sin(Math.PI * u)
      const folds = Math.sin(19 * u + loose * (u - 0.5) * 6) + 0.35 * Math.sin(48 * u - 2 * loose)
      q.y -= span * (0.35 * sag + loose * (0.07 + 0.018 * folds))
      q.z += loose * (0.095 * folds + 0.055 * span)
    }
    p.setXYZ(i, q.x, q.y, q.z)
  }
  g.computeVertexNormals()
  b.add(g, mat, null, { uv: "keep", extra: (geo, i) => (1 - geo.attributes.uv.getY(i)) * 0.9 })
  g.dispose()
}
function sheetWall(b: Sink, mat: THREE.Material, a: THREE.Vector3, c: THREE.Vector3, h: number, gathered: boolean) {
  const g = new THREE.PlaneGeometry(1, 1, gathered ? 56 : 8, gathered ? 10 : 3)
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i)
    const v = uv.getY(i)
    const q = lerp3(a, c, u)
    q.y = v * h
    if (gathered) {
      const fold = Math.sin(25 * u + 2 * v) + 0.48 * Math.sin(47 * u - 3 * v)
      q.z += 0.12 * fold * Math.sin(Math.PI * u) * (1 - v)
    }
    p.setXYZ(i, q.x, q.y, q.z)
  }
  g.computeVertexNormals()
  b.add(g, mat, null, { uv: "keep", extra: (geo, i) => geo.attributes.uv.getY(i) * 0.25 })
  g.dispose()
}

type M = Record<string, THREE.Material>
export function crate(b: Sink, M: M, x: number, y: number, z: number, s = 1, ry = 0) {
  const f = new Frame(b, M4(x, y, z, ry))
  f.box(M.crate, 0, s / 2, 0, s, s, s)
  for (const [dx, dz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    f.box(M.crateDark, dx * s * 0.47, s / 2, dz * s * 0.47, s * 0.1, s * 1.01, s * 0.1)
  for (const yy of [0.05, 0.95]) {
    f.box(M.crateDark, 0, s * yy, s * 0.47, s * 1.01, s * 0.1, s * 0.1)
    f.box(M.crateDark, 0, s * yy, -s * 0.47, s * 1.01, s * 0.1, s * 0.1)
  }
}
// `rough` is a pedlar's cask, one of hundreds seen from the road: a coarser turn and a hoop at each end.
export function barrel(b: Sink, M: M, x: number, y: number, z: number, r = 0.38, h = 1, rough = false) {
  lathe(
    b,
    M.barrel,
    x,
    y,
    z,
    [
      [0, 0],
      [r * 0.82, 0],
      [r * 0.95, h * 0.25],
      [r, h * 0.5],
      [r * 0.95, h * 0.75],
      [r * 0.82, h],
      [0, h],
    ],
    rough ? 10 : 16,
    { uv: "keep" }
  )
  for (const t of rough ? [0.16, 0.84] : [0.12, 0.35, 0.65, 0.88]) {
    const rr = r * (t < 0.5 ? 0.82 + t * 0.72 : 0.82 + (1 - t) * 0.72) + 0.012
    b.add(
      rough ? G(`hoopRough${rr.toFixed(2)}`, () => new THREE.TorusGeometry(rr, 0.022, 3, 10)) : G(`hoop${rr.toFixed(3)}`, () => new THREE.TorusGeometry(rr, 0.018, 4, 20)),
      M.iron,
      M4(x, y + h * t, z, 0, 1, 1, 1, Math.PI / 2),
      { uv: "keep" }
    )
  }
}
export function sack(b: Sink, M: M, rand: Rand, x: number, y: number, z: number, s = 0.6) {
  const f = new Frame(b, M4(x, y, z, rand(0, TAU)))
  f.sphere(rand.pick([M.sack, M.sackB]), 0, s * 0.42, 0, s * 0.45, s * 0.45, s * 0.38, 10)
  f.sphere(M.sack, 0, s * 0.88, 0, s * 0.12, s * 0.16, s * 0.12, 6)
}
export function pot(b: Sink, M: M, rand: Rand, x: number, y: number, z: number, s = 0.5) {
  lathe(
    b,
    rand.pick([M.pottery, M.potteryB]),
    x,
    y,
    z,
    [
      [0, 0],
      [s * 0.28, 0],
      [s * 0.5, s * 0.35],
      [s * 0.45, s * 0.72],
      [s * 0.2, s * 0.92],
      [s * 0.22, s],
    ],
    14,
    { uv: "keep" }
  )
}
function fruit(b: Sink, M: M, rand: Rand, x: number, y: number, z: number, s: number) {
  const g = new Frame(b, M4(x, y + s * 0.42, z))
  for (let i = 0; i < 5; i++) g.sphere(rand.pick([M.goodsRed, M.goodsGreen, M.goodsYellow]), rand(-s * 0.25, s * 0.25), rand(0, s * 0.1), rand(-s * 0.25, s * 0.25), s * 0.13, s * 0.13, s * 0.13, 8)
}
export function basket(b: Sink, M: M, rand: Rand, x: number, y: number, z: number, s = 0.5) {
  lathe(
    b,
    M.basket,
    x,
    y,
    z,
    [
      [0, 0],
      [s * 0.45, 0],
      [s * 0.55, s * 0.5],
      [s * 0.5, s * 0.52],
    ],
    14,
    { uv: "keep" }
  )
  fruit(b, M, rand, x, y, z, s)
}
export function lantern(b: Sink, M: M, x: number, y: number, z: number) {
  const f = new Frame(b, M4(x, y, z))
  f.box(M.iron, 0, 0.25, 0, 0.22, 0.04, 0.22)
  f.box(M.iron, 0, -0.05, 0, 0.2, 0.04, 0.2)
  f.box(M.flame, 0, 0.1, 0, 0.12, 0.22, 0.12)
  f.cyl(M.iron, 0, 0.27, 0, 0.15, 0.02, 0.15, 4)
}

const GOODS = ["pots", "baskets", "cloth", "sacks", "arms"] as const
// Chosen only by name, so `random` stalls keep the picks they had.
const NAMED_GOODS = ["jewels", "spices", "none"] as const
// A trader's stall: four poles, a pitched cloth roof, a ragged valance, a counter with goods, and stock behind.
function buildStall(
  ctx: BuildCtx,
  p: { w: number; d: number; cloth: string; goods: string; back: boolean; sides: boolean; frontHeight?: number; backRise?: number; sag: number; valance?: string; backCloth: string; pad: number; dress: boolean; trestle: boolean }
) {
  const { b, M, rand } = ctx
  const { w, d } = p
  const P = (lx: number, ly: number, lz: number) => V(lx, ly, lz)
  const cloth = ctx.mat(p.cloth)
  const val = p.valance ? ctx.mat(p.valance) : cloth
  const hf = p.frontHeight ?? rand(2.9, 3.4)
  const hb = hf + (p.backRise ?? rand(0.6, 1.3))
  const c = [P(-w / 2, hf, d / 2), P(w / 2, hf, d / 2), P(-w / 2, hb, -d / 2), P(w / 2, hb, -d / 2)]
  for (const q of c) beam(b, M.pole, [q.x, 0, q.z], [q.x + rand(-0.05, 0.05), q.y + 0.12, q.z + rand(-0.05, 0.05)], 0.07, 6, 0.06)
  beam(b, M.pole, c[0], c[1], 0.05, 5)
  beam(b, M.pole, c[2], c[3], 0.05, 5)
  const over = V(0, -0.28, 0.5)
  sheet(b, cloth, c[0].clone().add(over), c[1].clone().add(over), c[2], c[3], p.sag)
  valance(b, val, c[0].clone().add(over), c[1].clone().add(over), rand(0.5, 0.9), p.trestle ? p.sag : undefined)
  if (p.sides) {
    valance(b, val, c[2], c[0].clone().add(over), rand(0.3, 0.6))
    valance(b, val, c[1].clone().add(over), c[3], rand(0.3, 0.6))
  }
  if (p.back) sheetWall(b, ctx.mat(p.backCloth), c[2], c[3], hb, p.trestle)
  const F = new Frame(b, new THREE.Matrix4())
  F.box(M.table, 0, 0.92, d / 2 - 0.45, w - 0.4, 0.1, 0.8)
  if (!p.trestle) for (const s of [-1, 1]) F.box(M.table, s * (w / 2 - 0.35), 0.45, d / 2 - 0.45, 0.1, 0.9, 0.7)
  // Its own draws, so a dressed stall keeps every other part where the plain one has it.
  const dr = rand.fork("dress")
  if (p.trestle) {
    // Two splayed trestles, a pegged stretcher and a recessed apron.
    const z = d / 2 - 0.45
    F.box(M.table, 0, 0.28, z, w - 0.62, 0.1, 0.09)
    for (const side of [-1, 1]) {
      const x = side * (w / 2 - 0.45)
      for (const leg of [-1, 1]) F.box(M.table, x, 0.44, z + leg * 0.23, 0.12, 0.88, 0.1, 0, -leg * 0.22)
      F.box(M.table, x, 0.8, z, 0.16, 0.14, 0.75)
      F.box(M.table, x, 0.28, z, 0.11, 0.12, 0.6)
      F.box(M.pole, x + side * 0.1, 0.28, z, 0.04, 0.22, 0.05)
      F.box(M.pole, x, 0.61, z + 0.31, 0.12, 0.54, 0.09)
      for (const y of [0.47, 0.75]) F.sphere(M.iron, x, y, z + 0.36, 0.021, 0.021, 0.012, 6)
    }
    F.box(M.table, 0, 0.64, z + 0.23, w - 0.68, 0.47, 0.065)
    F.box(M.pole, 0, 0.4, z + 0.27, w - 0.76, 0.06, 0.055)
    // Consume the boarded front's stream so the jewels keep their places.
    for (let i = 0; i < 9; i++) dr()
  } else if (p.dress) {
    // A boarded front in place of the cloth skirt, on a rail, with a brace at each end.
    for (let i = 0; i < 3; i++) F.box(M.table, dr(-0.02, 0.02), 0.34 + i * 0.2, d / 2 - 0.09, w - 0.46 - dr(0, 0.08), 0.18, 0.035, 0, 0, dr(-0.006, 0.006))
    F.box(M.pole, 0, 0.2, d / 2 - 0.06, w - 0.3, 0.07, 0.06)
    for (const s of [-1, 1]) F.box(M.pole, s * (w / 2 - 0.5), 0.55, d / 2 - 0.06, 0.07, 0.75, 0.05, 0, 0, s * 0.5)
  } else F.box(M.clothDrab, 0, 0.6, d / 2 - 0.08, w - 0.5, 0.6, 0.03)
  const goods = p.goods === "random" ? rand.pick(GOODS) : p.goods
  for (let gx = -w / 2 + 0.6; goods !== "none" && gx < w / 2 - 0.4; gx += rand(0.55, 0.8)) {
    const zc = d / 2 - 0.45
    if (goods === "jewels" && p.dress) {
      // A velvet-lined tray tipped toward the buyer: rings in a row, a brooch or two and a chain laid out on it.
      // The plain casket's draws are still taken, so the stock behind the counter stands where it did.
      for (let i = 0; i < 6; i++) void [rand.pick([0, 1, 2, 3]), rand(-0.14, 0.14), rand(-0.08, 0.08)]
      const T = new Frame(b, M4(gx, 1.035, zc + 0.12, dr(-0.14, 0.14), 1, 1, 1, 0.2))
      const flat = (r: number, x: number, z: number, y = 0.036) => M4(x, y, z, 0, r, r, r, Math.PI / 2)
      const ring = G("jewel-ring", () => new THREE.TorusGeometry(1, 0.24, 5, 12))
      T.box(M.chest, 0, 0, 0, 0.46, 0.04, 0.32)
      for (const s of [-1, 1]) {
        T.box(M.chest, 0, 0.03, s * 0.152, 0.46, 0.05, 0.016)
        T.box(M.chest, s * 0.222, 0.03, 0, 0.016, 0.05, 0.32)
      }
      T.box(dr.pick([M.goodsRed, M.goodsTeal, M.tablecloth || M.goodsRed]), 0, 0.022, 0, 0.428, 0.012, 0.288)
      for (let i = 0; i < 5; i++) {
        const x = -0.16 + i * 0.08
        T.geo(M.coin, ring, flat(0.016, x, 0.09), { uv: "keep" })
        T.sphere(dr.pick([M.goodsRed, M.goodsTeal, M.goodsGreen, M.goodsYellow]), x, 0.046, 0.074, 0.011, 0.011, 0.011, 6)
      }
      for (let i = 0; i < 3; i++) {
        const [x, z] = [dr(-0.15, 0.15), dr(-0.02, 0.03)]
        T.sphere(M.coin, x, 0.036, z, 0.03, 0.008, 0.03, 8)
        T.sphere(dr.pick([M.goodsRed, M.goodsTeal, M.goodsGreen]), x, 0.044, z, 0.014, 0.01, 0.014, 6)
      }
      T.geo(M.coin, G("jewel-chain", () => new THREE.TorusGeometry(1, 0.06, 4, 20)), M4(dr(-0.1, 0.1), 0.034, -0.085, 0, 0.075, 0.04, 0.075, Math.PI / 2), { uv: "keep" })
    } else if (goods === "jewels") {
      // A shallow casket heaped with gold and stones.
      F.box(M.chest, gx, 1.02, zc, 0.4, 0.1, 0.28)
      for (let i = 0; i < 6; i++) F.sphere(rand.pick([M.coin, M.coin, M.goodsRed, M.goodsTeal]), gx + rand(-0.14, 0.14), 1.1, zc + rand(-0.08, 0.08), 0.035, 0.03, 0.035, 6)
    } else if (goods === "spices") {
      // Stoppered jars beside an open heap of chilli, saffron, paprika or herbs.
      pot(b, M, rand, gx - 0.12, 0.97, zc - 0.18, rand(0.18, 0.26))
      F.sphere(rand.pick([M.goodsRed, M.goodsYellow, M.gourd, M.goodsGreen]), gx + 0.12, 0.99, zc + 0.1, 0.15, 0.07, 0.15, 8)
    } else if (goods === "pots") pot(b, M, rand, gx, 0.97, zc, rand(0.3, 0.55))
    else if (goods === "baskets") basket(b, M, rand, gx, 0.97, zc, rand(0.35, 0.5))
    else if (goods === "cloth")
      F.geo(
        rand.pick([M.goodsRed, M.goodsTeal, M.goodsYellow, M.clothDrab, M.goodsGreen]),
        G("bolt", () => new THREE.CylinderGeometry(0.13, 0.13, 0.75, 10)),
        M4(gx, 1.1, zc + rand(-0.15, 0.15), rand(-0.3, 0.3), 1, 1, 1, 0, Math.PI / 2),
        { uv: "keep" }
      )
    else if (goods === "sacks") sack(b, M, rand, gx, 0.97, zc, rand(0.35, 0.5))
    else {
      F.box(M.iron, gx, 1.0, zc, 0.08, 0.08, 0.7, rand(-0.2, 0.2))
      F.geo(
        M.shield,
        G("shield", () => new THREE.CylinderGeometry(0.34, 0.34, 0.05, 16)),
        M4(gx, 1.3, d / 2 - 0.75, 0, 1, 1, 1, 1.2),
        { uv: "keep" }
      )
    }
  }
  if (p.dress && goods === "jewels") {
    // Rolled rugs along the back of the counter and a strongbox at its end.
    const roll = G("bolt", () => new THREE.CylinderGeometry(0.13, 0.13, 0.75, 10))
    F.geo(M.tablecloth || M.goodsRed, roll, M4(-w / 2 + 0.85, 1.1, d / 2 - 0.72, 0.06, 1, 1.25, 1, 0, Math.PI / 2), { uv: "keep" })
    F.geo(M.clothDrab, roll, M4(-w / 2 + 0.95, 1.31, d / 2 - 0.74, -0.05, 0.8, 1.1, 0.8, 0, Math.PI / 2), { uv: "keep" })
    F.box(M.chest, w / 2 - 0.7, 1.09, d / 2 - 0.72, 0.4, 0.24, 0.26, 0.2)
    for (const x of [-0.13, 0.13]) F.box(M.iron, w / 2 - 0.7 + x * Math.cos(0.2), 1.09, d / 2 - 0.72 - x * Math.sin(0.2), 0.03, 0.25, 0.27, 0.2)
  }
  // Stock stacked behind and beside the counter.
  const n = rand(2, 6)
  for (let i = 0; i < n; i++) {
    const x = rand(-w / 2 + 0.5, w / 2 - 0.5)
    const zz = rand(-d / 2 + 0.5, 0)
    const k = rand()
    if (k < 0.4) crate(b, M, x, 0, zz, rand(0.5, 0.8), rand(0, 1))
    else if (k < 0.7) barrel(b, M, x, 0, zz, rand(0.3, 0.4), rand(0.8, 1.1))
    else sack(b, M, rand, x, 0, zz, rand(0.5, 0.75))
  }
  if (rand() < 0.6) {
    beam(b, M.pole, [w / 2 - 0.2, 0, d / 2 + 0.1], [w / 2 - 0.2, hf + 1.8, d / 2 + 0.1], 0.05, 5)
    lantern(b, M, w / 2 - 0.2, hf + 0.6, d / 2 + 0.1)
  }
  ctx.footprint(0, 0, w / 2 + Math.min(0.6, p.pad), d / 2 + p.pad, 0, undefined, hb)
}
export const stall = defineBuilder(
  z
    .object({
      w: size(20).default(5),
      d: size(20).default(3.6),
      cloth: matName,
      goods: z.enum(["random", ...GOODS, ...NAMED_GOODS]).default("random"),
      back: z.boolean().default(true),
      sides: z.boolean().default(true),
      frontHeight: size(10).optional(),
      backRise: num(0, 5).optional(),
      sag: num(0, 3).default(0.22),
      valance: matName.optional(),
      backCloth: matName.default("clothDrab"),
      // Dressed to be stood beside: a boarded counter front in place of its cloth skirt, and a jeweller's goods laid
      // out on velvet trays, with rolled rugs and a strongbox.
      dress: z.boolean().default(false),
      trestle: z.boolean().default(false),
      // How far round the stall the crowd and walks keep clear, in metres in front and behind (a market street's stalls
      // stand close to the passers-by).
      pad: num(0, 2).default(0.9),
    })
    .strict(),
  buildStall
)

// A pedlar's pitch outside the walls, thrown up from what came on the cart: hedge poles, patched cloth, a plank on two
// barrels. `kind` is how it stands: a lean-to pegged down behind, a trestle under a sagging sheet, a low ridge tent
// with its goods laid out before it, a barrow under a rag of shade, or a blanket on the ground. Its front is +z.
const KIOSKS = ["leanTo", "trestle", "tent", "barrow", "blanket"] as const
export const kiosk = defineBuilder(
  z
    .object({
      kind: z.enum(["random", ...KIOSKS]).default("random"),
      w: size(10).default(3.2),
      cloth: matName.default("clothDrab"),
      // The rag that trims or mends the first cloth.
      patch: matName.default("clothDrab"),
      goods: z.enum(["random", ...GOODS]).default("random"),
      pad: num(0, 2).default(0.5),
    })
    .strict(),
  (ctx, p) => {
    const { b, M, rand } = ctx
    const kind = p.kind === "random" ? rand.pick(["leanTo", "leanTo", "leanTo", "trestle", "trestle", "trestle", "tent", "tent", "barrow", "barrow", "blanket"] as const) : p.kind
    const goods = p.goods === "random" ? rand.pick(GOODS) : p.goods
    const cloth = ctx.mat(p.cloth)
    const patch = ctx.mat(p.patch)
    const w = p.w
    const F = new Frame(b, new THREE.Matrix4())
    const bolt = G("bolt", () => new THREE.CylinderGeometry(0.13, 0.13, 0.75, 10))
    // One of what is sold, set down at a point.
    const put = (x: number, y: number, zz: number) => {
      if (goods === "pots") pot(b, M, rand, x, y, zz, rand(0.28, 0.5))
      else if (goods === "baskets") basket(b, M, rand, x, y, zz, rand(0.32, 0.48))
      else if (goods === "sacks") sack(b, M, rand, x, y, zz, rand(0.35, 0.5))
      else if (goods === "cloth")
        F.geo(rand.pick([M.goodsRed, M.goodsTeal, M.goodsYellow, M.clothDrab, M.goodsGreen]), bolt, M4(x, y + 0.13, zz, rand(-0.5, 0.5), 1, 1, 1, 0, Math.PI / 2), { uv: "keep" })
      else F.box(M.iron, x, y + 0.04, zz, 0.07, 0.07, 0.7, rand(-0.4, 0.4))
    }
    const laid = (x0: number, x1: number, y: number, zz: number, wobble = 0.1) => {
      for (let x = x0; x < x1; x += rand(0.5, 0.78)) put(x, y, zz + rand(-wobble, wobble))
    }
    // A pole cut from a hedge: never quite straight, never quite the height of its fellow. Returns its top.
    const pole = (x: number, zz: number, h: number, y0 = 0, r = 0.055) => {
      const top = V(x + rand(-0.1, 0.1), h, zz + rand(-0.1, 0.1))
      beam(b, M.pole, [x + rand(-0.05, 0.05), y0, zz + rand(-0.05, 0.05)], top, r, 5, r * 0.75)
      return top
    }
    // What has not been unpacked yet.
    const stock = (n: number, x0: number, x1: number, z0: number, z1: number, s = 1) => {
      for (let i = 0; i < n; i++) {
        const x = rand(x0, x1)
        const zz = rand(z0, z1)
        const k = rand()
        if (k < 0.4) crate(b, M, x, 0, zz, rand(0.42, 0.62) * s, rand(0, 1))
        else if (k < 0.65) barrel(b, M, x, 0, zz, rand(0.26, 0.34) * s, rand(0.6, 0.85) * s, true)
        else sack(b, M, rand, x, 0, zz, rand(0.45, 0.65) * s)
      }
    }
    if (kind === "leanTo") {
      // Two poles and a rail in front, and the cloth run from the rail down to pegs behind.
      const hf = rand(2.0, 2.4)
      const l = pole(-w / 2, 0.9, hf + 0.1)
      const r = pole(w / 2, 0.9, hf + 0.1)
      const a = V(l.x - 0.12, hf, 0.9)
      const c = V(r.x + 0.12, hf, 0.9)
      beam(b, M.pole, a, c, 0.045, 5)
      const back = -1.7
      const eave = V(0, -0.12, 0.4)
      sheet(b, cloth, a.clone().add(eave), c.clone().add(eave), V(-w / 2 - 0.1, 0.06, back), V(w / 2 + 0.1, 0.06, back), rand(0.15, 0.35))
      valance(b, patch, a.clone().add(eave), c.clone().add(eave), rand(0.25, 0.5))
      for (const s of [-1, 1]) F.box(M.pole, s * (w / 2 + 0.1), 0.1, back - 0.04, 0.05, 0.26, 0.05, 0, 0.35)
      const zc = 0.4
      for (const s of [-1, 1]) barrel(b, M, s * (w / 2 - 0.55), 0, zc, 0.3, 0.8, true)
      F.box(M.table, 0, 0.84, zc, w - 0.3, 0.07, 0.62, rand(-0.03, 0.03))
      laid(-w / 2 + 0.5, w / 2 - 0.35, 0.875, zc)
      stock(Math.floor(rand(1, 4)), -w / 2 + 0.9, w / 2 - 0.9, -0.45, -0.15, 0.85)
      ctx.footprint(0, -0.3, w / 2 + 0.3, 1.5 + p.pad, 0, undefined, hf)
    } else if (kind === "trestle") {
      // Four poles of four heights, a sheet that bellies between them and a plank on crossed legs.
      const d = 2.2
      const t = [pole(-w / 2, d / 2, rand(1.95, 2.25)), pole(w / 2, d / 2, rand(1.95, 2.25)), pole(-w / 2, -d / 2, rand(2.2, 2.6)), pole(w / 2, -d / 2, rand(2.2, 2.6))]
      const eave = V(0, -0.18, 0.4)
      sheet(b, cloth, t[0].clone().add(eave), t[1].clone().add(eave), t[2], t[3], rand(0.4, 0.7))
      valance(b, patch, t[0].clone().add(eave), t[1].clone().add(eave), rand(0.3, 0.6))
      // As often as not a rag hangs down the back, against the wind.
      if (rand() < 0.5) valance(b, patch, t[2], t[3], rand(0.9, 1.4))
      const zc = d / 2 - 0.5
      for (const s of [-1, 1]) {
        const x = s * (w / 2 - 0.6)
        beam(b, M.pole, [x, 0, zc - 0.32], [x, 0.83, zc + 0.06], 0.04, 5)
        beam(b, M.pole, [x, 0, zc + 0.32], [x, 0.83, zc - 0.06], 0.04, 5)
      }
      F.box(M.table, 0, 0.86, zc, w - 0.5, 0.06, 0.6, rand(-0.03, 0.03))
      laid(-w / 2 + 0.6, w / 2 - 0.45, 0.89, zc)
      stock(Math.floor(rand(2, 5)), -w / 2 + 0.5, w / 2 - 0.5, -d / 2 + 0.3, zc - 0.75)
      ctx.footprint(0, 0, w / 2 + 0.3, d / 2 + p.pad, 0, undefined, 2.4)
    } else if (kind === "tent") {
      // A low ridge tent on two crossed pairs of poles, open at the front, with the goods on a blanket before it.
      const tw = Math.min(w, 2.8)
      const hr = rand(1.7, 2.0)
      const zf = 0.1
      const zb = -2.3
      const ridge = [V(rand(-0.05, 0.05), hr, zf), V(rand(-0.05, 0.05), hr - rand(0, 0.15), zb)]
      for (const q of ridge) for (const s of [-1, 1]) beam(b, M.pole, [s * (tw / 2 - 0.05), 0, q.z], [q.x - s * 0.1, q.y + 0.18, q.z], 0.045, 5, 0.035)
      beam(b, M.pole, ridge[0].clone().add(V(0, 0.02, 0.15)), ridge[1].clone().add(V(0, 0.02, -0.15)), 0.04, 5)
      for (const s of [-1, 1]) sheet(b, cloth, ridge[0], ridge[1], V(s * tw * 0.5, 0.03, zf), V(s * tw * 0.5, 0.03, zb), rand(0.05, 0.14), 8, 6)
      sheet(b, patch, V(-tw / 2, 0.03, zb), V(tw / 2, 0.03, zb), ridge[1], ridge[1], 0, 4, 4)
      F.box(patch, 0, 0.02, 0.95, tw, 0.03, 1.25, rand(-0.1, 0.1))
      for (const zz of [0.65, 1.2]) laid(-tw / 2 + 0.4, tw / 2 - 0.3, 0.04, zz, 0.08)
      stock(Math.floor(rand(1, 3)), -tw / 2 + 0.7, tw / 2 - 0.7, -1.4, -0.5, 0.8)
      ctx.footprint(0, -0.4, tw / 2 + 0.2, 1.95 + p.pad * 0.5, 0, undefined, hr)
    } else if (kind === "barrow") {
      // A handcart sold from where it stopped, side on to the road, with a rag for shade lashed to its corners.
      const wheel = G("wheel", () => new THREE.CylinderGeometry(0.62, 0.62, 0.08, 18))
      const tyre = G("tyre", () => new THREE.TorusGeometry(0.62, 0.03, 4, 24))
      F.box(M.table, 0, 0.72, 0, 1.9, 0.07, 1.0)
      for (const s of [-1, 1]) {
        F.box(M.table, 0, 0.86, s * 0.5, 1.9, 0.24, 0.05)
        F.geo(M.table, wheel, M4(-0.1, 0.5, s * 0.58, 0, 0.8, 1, 0.8, Math.PI / 2), { uv: "keep" })
        F.geo(M.iron, tyre, M4(-0.1, 0.5, s * 0.62, 0, 0.8, 0.8, 1), { uv: "keep" })
        beam(b, M.table, [0.9, 0.72, s * 0.36], [1.95, 0.95, s * 0.42], 0.04, 5)
      }
      F.box(M.table, -0.95, 0.86, 0, 0.05, 0.24, 1.0)
      beam(b, M.pole, [0.85, 0.72, 0], [0.9, 0, 0], 0.04, 5)
      laid(-0.75, 0.8, 0.76, 0, 0.22)
      const hs = rand(1.95, 2.2)
      const t = [pole(-0.92, 0.48, hs - 0.25, 0.75, 0.035), pole(0.92, 0.48, hs - 0.25, 0.75, 0.035), pole(-0.92, -0.48, hs, 0.75, 0.035), pole(0.92, -0.48, hs, 0.75, 0.035)]
      const eave = V(0, -0.1, 0.3)
      sheet(b, cloth, t[0].clone().add(eave), t[1].clone().add(eave), t[2], t[3], rand(0.15, 0.3), 8, 6)
      valance(b, patch, t[0].clone().add(eave), t[1].clone().add(eave), rand(0.2, 0.4))
      stock(Math.floor(rand(1, 3)), -1.4, -1.1, -0.6, 0.6, 0.85)
      ctx.footprint(0.25, 0, 1.75, 0.75 + p.pad, 0, undefined, hs)
    } else {
      // A blanket on the ground, the goods in rows on it, and a staff with a rag to find it by.
      F.box(cloth, 0, 0.02, 0.3, w, 0.03, 1.5, rand(-0.12, 0.12))
      for (const zz of [-0.05, 0.6]) laid(-w / 2 + 0.4, w / 2 - 0.3, 0.04, zz, 0.08)
      crate(b, M, rand(-0.5, 0.5), 0, -0.9, 0.45, rand(0, 1))
      sack(b, M, rand, rand(-1.2, -0.7), 0, -1.0, 0.55)
      const top = pole(-w / 2 - 0.1, -0.8, rand(2.2, 2.7))
      valance(b, patch, top.clone().add(V(0, -0.05, 0)), top.clone().add(V(0.7, -0.12, 0.1)), rand(0.4, 0.7))
      ctx.footprint(0, -0.05, w / 2 + 0.2, 1.1 + p.pad * 0.5, 0, undefined, 0.5)
    }
  }
)

// A great awning sail, pitched from tall poles and guyed to the ground.
export const sail = defineBuilder(
  z
    .object({
      corners: z.tuple([vec3, vec3, vec3, vec3]),
      cloth: matName,
      sag: num(0, 5).default(0.8),
    })
    .strict(),
  (ctx, p) => {
    const { b, M, rand } = ctx
    const c = p.corners.map((q) => V(...q))
    const cloth = ctx.mat(p.cloth)
    for (const q of c) {
      beam(b, M.pole, [q.x, 0, q.z], [q.x, q.y + 0.3, q.z], 0.09, 6, 0.07)
      b.add(
        G("knob", () => new THREE.SphereGeometry(1, 8, 6)),
        M.pole,
        M4(q.x, q.y + 0.35, q.z, 0, 0.12, 0.12, 0.12),
        { uv: "keep" }
      )
    }
    sheet(b, cloth, c[0], c[1], c[2], c[3], p.sag, 16, 12)
    valance(b, cloth, c[0], c[1], rand(1, 1.6))
    valance(b, cloth, c[1], c[3], rand(0.6, 1.1))
    valance(b, cloth, c[2], c[0], rand(0.6, 1.1))
    for (const q of c) {
      const a = rand(0, TAU)
      beam(b, M.rope, q, [q.x + Math.cos(a) * 2.5, 0, q.z + Math.sin(a) * 2.5], 0.012, 3)
    }
    for (const q of c) ctx.footprint(q.x, q.z, 0.6, 0.6, 0, undefined, q.y + 0.35)
  }
)

// A rack of spears and poleaxes, the forest of shafts that fills the painting's corners.
export const spearRack = defineBuilder(
  z
    .object({
      count: num(1, 30).default(10),
      length: size(8).default(3.4),
    })
    .strict(),
  (ctx, p) => {
    const { b, M, rand } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const n = Math.floor(p.count)
    const w = n * 0.22
    for (const s of [-1, 1]) F.cyl(M.pole, (s * w) / 2, 0, 0, 0.06, 0.05, 1.6, 6)
    F.box(M.pole, 0, 1.45, 0, w + 0.3, 0.08, 0.08)
    for (let i = 0; i < n; i++) {
      const lx = -w / 2 + ((i + 0.5) * w) / n
      const lean = rand(0.18, 0.32)
      const l = p.length * rand(0.85, 1.1)
      const a = V(lx, 0, -0.45)
      const t = V(lx + rand(-0.1, 0.1), Math.cos(lean) * l, -0.45 + Math.sin(lean) * l)
      beam(b, M.pole, a, t, 0.025, 5)
      const dir = t.clone().sub(a).normalize()
      b.add(
        G("tip", () => new THREE.ConeGeometry(1, 1, 4)),
        M.steel,
        new THREE.Matrix4().compose(t.clone().addScaledVector(dir, 0.18), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), V(0.045, 0.4, 0.045)),
        { uv: "keep" }
      )
    }
    ctx.footprint(0, 0, w / 2 + 0.3, 0.8, 0, undefined, 1.6)
  }
)

// Tall poles lashed into a tripod, hung with a pennant.
export const standard = defineBuilder(
  z
    .object({
      height: size(30).default(9),
      pennant: matName.default("pennant"),
    })
    .strict(),
  (ctx, p) => {
    const { b, M, rand } = ctx
    const h = p.height
    const top = V(0, h, 0)
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + rand(0, 1)
      beam(b, M.pole, [Math.cos(a) * 1.3, 0, Math.sin(a) * 1.3], top.clone().add(V(rand(-0.2, 0.2), rand(0, 1.5), rand(-0.2, 0.2))), 0.06, 5)
    }
    pennant(b, ctx.mat(p.pennant), M.pole, 0, h - 2.5, 0, rand(2.5, 4), 0.9, 3, rand(-1, 1))
    ctx.footprint(0, 0, 1.5, 1.5, 0, undefined, h)
  }
)

// ── Props ──
// `solid` stops walks at the crate or barrel, as at a stack people fight round.
export const crateProp = defineBuilder(z.object({ size: size(3).default(0.8), stack: z.boolean().default(false), solid: z.boolean().default(false) }).strict(), (ctx, p) => {
  crate(ctx.b, ctx.M, 0, 0, 0, p.size)
  if (p.stack) {
    const x = ctx.rand(-0.1, 0.1), top = p.size * ctx.rand(0.6, 0.8)
    crate(ctx.b, ctx.M, x, p.size * 0.95, 0, top, ctx.rand(0, 1))
    ctx.anchor("flammable", x, p.size * .95 + top, 0)
  } else ctx.anchor("flammable", 0, p.size, 0)
  if (p.solid) ctx.footprint(0, 0, p.size / 2, p.size / 2, 0, p.stack ? p.size * 1.7 : p.size)
})
export const barrelProp = defineBuilder(z.object({ r: size(2).default(0.38), h: size(3).default(1), solid: z.boolean().default(false) }).strict(), (ctx, p) => {
  ctx.anchor("flammable", 0, p.h, 0)
  barrel(ctx.b, ctx.M, 0, 0, 0, p.r, p.h)
  if (p.solid) ctx.circle(0, 0, p.r, p.h)
})
export const sackProp = defineBuilder(z.object({ size: size(3).default(0.6) }).strict(), (ctx, p) => {
  sack(ctx.b, ctx.M, ctx.rand, 0, 0, 0, p.size)
  ctx.anchor("flammable", 0, p.size * .86, 0)
})
export const potProp = defineBuilder(z.object({ size: size(3).default(0.5) }).strict(), (ctx, p) => pot(ctx.b, ctx.M, ctx.rand, 0, 0, 0, p.size))
export const basketProp = defineBuilder(z.object({ size: size(3).default(0.5) }).strict(), (ctx, p) => {
  basket(ctx.b, ctx.M, ctx.rand, 0, 0, 0, p.size)
  ctx.anchor("flammable", 0, p.size * .52, 0)
})
export const lanternProp = defineBuilder(z.object({ height: num(0, 20).default(0), post: z.boolean().default(false) }).strict(), (ctx, p) => {
  if (p.post) beam(ctx.b, ctx.M.pole, [0, 0, 0], [0, p.height + 0.3, 0], 0.06, 5)
  lantern(ctx.b, ctx.M, 0, p.height, 0)
})
// A wheel of chance on a post, facing +z: painted wedges in turn, a brass rim with a peg between wedges, a hub, and an
// iron pointer over the top.
export const prizeWheel = defineBuilder(
  z
    .object({
      radius: size(3).default(0.55),
      height: size(6).default(1.9),
      wedges: z.array(matName).min(2).max(6).default(["goodsRed", "tentCream", "goodsTeal", "goodsYellow"]),
      count: z.number().int().min(4).max(24).default(12),
    })
    .strict(),
  (ctx, p) => {
    const { b, M } = ctx
    const { radius: r, height: h, count: n } = p
    beam(b, M.pole, [0, 0, -0.08], [0, h + 0.05, -0.08], 0.05, 6)
    beam(b, M.pole, [-0.35, 0, -0.08], [0.35, 0, -0.08], 0.05, 5)
    const step = TAU / n
    for (let i = 0; i < n; i++) {
      const wedge = G(`wheel-wedge-${n}-${i}`, () => new THREE.CylinderGeometry(1, 1, 1, 4, 1, false, i * step, step))
      b.add(wedge, ctx.mat(p.wedges[i % p.wedges.length]), M4(0, h, 0, 0, r, 0.04, r, Math.PI / 2, 0), { uv: "keep" })
      const a = i * step
      beam(b, M.brass, [Math.sin(a) * r * 0.93, h - Math.cos(a) * r * 0.93, 0.02], [Math.sin(a) * r * 0.93, h - Math.cos(a) * r * 0.93, 0.09], 0.012, 5)
    }
    b.add(
      G("wheel-rim", () => new THREE.TorusGeometry(1, 0.04, 6, 56)),
      M.brass,
      M4(0, h, 0, 0, r, r, r),
      { uv: "keep" }
    )
    b.add(
      G("wheel-hub", () => new THREE.CylinderGeometry(1, 1, 1, 12)),
      M.brass,
      M4(0, h, 0.02, 0, 0.07, 0.1, 0.07, Math.PI / 2, 0),
      { uv: "keep" }
    )
    b.add(
      G("wheel-pointer", () => new THREE.ConeGeometry(1, 1, 4)),
      M.iron,
      M4(0, h + r + 0.06, 0.07, 0, 0.05, 0.16, 0.02, Math.PI, 0),
      { uv: "keep" }
    )
    ctx.circle(0, -0.08, 0.35, h + r)
  }
)
// A carter's heap: a crate (often another on top), a barrel and a sack.
export const goodsPile = defineBuilder(z.object({}).strict(), (ctx) => {
  const { b, M, rand } = ctx
  // Each draw in the order the arguments once drew it inline, so the stream is unchanged.
  const s0 = rand(0.7, 1)
  crate(b, M, 0, 0, 0, s0, rand(0, 1))
  let high = Math.max(s0, 1.05)
  if (rand() < 0.7) {
    const dx = rand(-0.1, 0.1)
    const s1 = rand(0.5, 0.7)
    crate(b, M, dx, 0.8, 0, s1, rand(0, 1))
    high = Math.max(high, 0.8 + s1)
  }
  barrel(b, M, 1.1, 0, 0.4, 0.4, 1.05)
  sack(b, M, rand, -0.9, 0, 0.6, 0.7)
  ctx.footprint(0.1, 0.2, 1.6, 1, 0, undefined, high)
})

// ── Town ──
// A timber-framed house that closes the plaza and throws the foreground into shade.
// A town window on a front at z = face: dark leaded glass in a timber frame with a cross of glazing bars, a sill, and
// shutters, open against the wall or, now and then, closed.
function townWindow(F: Frame, M: BuildCtx["M"], rand: Rand, x: number, y: number, face: number, leaded: boolean) {
  const ww = 0.7
  const wh = 1.1
  F.box(M.void, x, y, face + 0.04, ww, wh, 0.1)
  for (const s of [-1, 1]) {
    F.box(M.timber, x + (s * (ww + 0.1)) / 2, y, face + 0.1, 0.1, wh + 0.2, 0.08)
    F.box(M.timber, x, y + (s * (wh + 0.1)) / 2, face + 0.1, ww + 0.2, 0.1, 0.08)
  }
  F.box(M.timber, x, y, face + 0.1, 0.04, wh, 0.04)
  F.box(M.timber, x, y + wh * 0.12, face + 0.1, ww, 0.04, 0.04)
  F.box(M.timber, x, y - wh / 2 - 0.1, face + 0.14, ww + 0.36, 0.07, 0.2)
  if (leaded) {
    for (const dx of [-0.175, 0.175]) F.box(M.iron, x + dx, y, face + 0.1, 0.022, wh, 0.02)
    for (const dy of [-0.32, -0.1, 0.34]) F.box(M.iron, x, y + dy, face + 0.1, ww, 0.022, 0.02)
  }
  function shutter(cx: number, z: number, width: number, yaw: number) {
    F.box(M.timber, cx, y, z, width, wh, width === ww ? 0.05 : 0.04, yaw)
    if (!leaded) return
    const leaf = new Frame(F.b, F.at(M4(cx, y, z, yaw)))
    for (const dy of [-0.36, 0.36]) leaf.box(M.pole, 0, dy, 0.035, width, 0.085, 0.035)
    leaf.box(M.void, 0, 0, 0.021, 0.014, wh, 0.006)
  }
  if (rand() < 0.18) shutter(x, face + 0.12, ww, 0)
  else if (rand() < 0.8) for (const s of [-1, 1]) shutter(x + s * (ww / 2 + 0.1 + ww / 4), face + 0.1, ww / 2, s * rand(0.1, 0.4))
}

// A house finished on every side. Its own draws of chance, so a dressed house stands where and as tall as a plain one.
function dressHouse(F: Frame, M: BuildCtx["M"], rand: Rand, w: number, d: number, h: number, n: number, chimney: boolean, leaded: boolean) {
  const rails = [1.2, h * 0.52, h - 0.1]
  // A brace from a post's foot to the rail above, leaning `lean` (1 or -1).
  const brace = (f: Frame, x: number, y0: number, y1: number, run: number, lean: number, face: number) => {
    // Short knee braces below the rail leave the glazed bays clear.
    if (leaded) {
      y0 = y1 - Math.min(1.1, (y1 - y0) * 0.22)
      run = Math.min(run, 0.85)
    }
    const rise = y1 - y0
    f.box(M.timber, x + (lean * run) / 2, (y0 + y1) / 2, face + 0.05, 0.16, Math.hypot(rise, run), 0.1, 0, 0, -lean * Math.atan2(run, rise))
  }
  // The front: braces in its end panels, under the eaves and under the middle rail, and a door with a stone step.
  const bay = w / n
  for (const [x, lean] of [
    [-w / 2 + 0.1, 1],
    [w / 2 - 0.1, -1],
  ] as const) {
    brace(F, x, rails[1] + 0.1, rails[2] - 0.1, bay * 0.8, lean, d / 2 + 0.06)
    if (rand() < 0.6) brace(F, x, rails[0] + 0.1, rails[1] - 0.1, bay * 0.8, lean, d / 2 + 0.06)
  }
  const door = -w / 2 + (Math.floor(rand(0, n)) + 0.5) * bay
  F.box(M.void, door, 1.05, d / 2 + 0.11, 1.0, 2.1, 0.1)
  F.box(M.timber, door, 1.02, d / 2 + 0.15, 0.86, 1.96, 0.06)
  for (const s of [-1, 1]) F.box(M.timber, door + s * 0.56, 1.1, d / 2 + 0.16, 0.14, 2.2, 0.16)
  F.box(M.timber, door, 2.2, d / 2 + 0.16, 1.4, 0.16, 0.18)
  for (const y of [0.55, 1.5]) F.box(M.void, door, y, d / 2 + 0.185, 0.8, 0.05, 0.02)
  F.box(M.dark, door, 0.09, d / 2 + 0.45, 1.5, 0.18, 0.6)
  // The back and the two sides, framed as the front is, with fewer windows.
  for (const [yaw, width, depth] of [
    [Math.PI, w, d],
    [Math.PI / 2, d, w],
    [-Math.PI / 2, d, w],
  ] as const) {
    const f = new Frame(F.b, F.at(M4(0, 0, 0, yaw)))
    const face = depth / 2
    const m = Math.max(2, Math.round(width / 1.8))
    for (let i = 0; i <= m; i++) f.box(M.timber, -width / 2 + (i * width) / m, h / 2, face + 0.06, 0.2, h, 0.12)
    for (const y of rails) f.box(M.timber, 0, y, face + 0.06, width + 0.1, 0.2, 0.12)
    for (let i = 0; i < m; i++) {
      const cx = -width / 2 + ((i + 0.5) * width) / m
      if (rand() < 0.55) townWindow(f, M, rand, cx, h * 0.75, face, leaded)
      if (h > 7 && rand() < 0.3) townWindow(f, M, rand, cx, h * 0.3, face, leaded)
    }
    brace(f, -width / 2 + 0.1, rails[1] + 0.1, rails[2] - 0.1, (width / m) * 0.8, 1, face)
    brace(f, width / 2 - 0.1, rails[1] + 0.1, rails[2] - 0.1, (width / m) * 0.8, -1, face)
    if (yaw === Math.PI) continue
    // A gable: plaster under the roof's end, a tie beam, a king post, two struts and the barge boards along the slopes.
    const run = d / 2 + 0.7
    const rise = d * 0.5
    const out = w / 2 + 0.4
    const inset = 0.45
    const top = rise * (1 - inset / run)
    f.shape(
      M.plaster,
      [
        [-run + inset, 0],
        [run - inset, 0],
        [0, top],
      ],
      0.04,
      M4(0, h, out - 0.02)
    )
    f.box(M.timber, 0, h + 0.1, out + 0.05, 2 * (run - inset), 0.2, 0.1)
    f.box(M.timber, 0, h + top / 2, out + 0.05, 0.2, top, 0.1)
    const slope = Math.atan2(rise, run)
    for (const s of [-1, 1]) {
      const strut = run * 0.42
      f.box(M.timber, s * strut, h + (top * (1 - strut / (run - inset))) / 2, out + 0.05, 0.16, top * (1 - strut / (run - inset)), 0.1)
      f.box(M.timber, (s * run) / 2, h + rise / 2 - 0.12, out + 0.07, Math.hypot(run, rise) + 0.2, 0.24, 0.1, 0, 0, -s * slope)
    }
    if (rand() < 0.5) townWindow(f, M, rand, run * 0.2 * (rand() < 0.5 ? 1 : -1), h + top * 0.32, out, leaded)
  }
  // A cap and two pots on the chimney, and a second stack on a wide house.
  const stacks: [number, number][] = chimney ? [[w * 0.25, 0]] : []
  if (w > 8.6 || !chimney) stacks.push([-w * 0.28, rand(-0.2, 0.2) * d])
  for (const [x, z] of stacks) {
    const y = h + d * 0.3 + 1.1
    if (x < 0) F.box(M.dark, x, y - 1.1, z, 0.8, 2.2, 0.8)
    F.box(M.dark, x, y + 0.08, z, 1.0, 0.16, 1.0)
    for (const s of [-1, 1]) F.cyl(M.roof, x + s * 0.2, y + 0.16, z, 0.13, 0.1, 0.34, 8)
  }
}

export const house = defineBuilder(
  z
    .object({
      w: size(40).default(8),
      d: size(40).default(9),
      h: size(60).default(12),
      leaded: z.boolean().default(false),
      // Finished on every side, for a house seen from all round: framing and windows on its sides and back, plastered
      // gables under the roof, braces, a door and a capped chimney. Without it only the front is framed, which is all
      // a painting over it needs.
      dress: z.boolean().default(false),
    })
    .strict(),
  (ctx, p) => {
    const { b, M, rand } = ctx
    const { w, d, h } = p
    const F = new Frame(b, new THREE.Matrix4())
    F.box(rand.pick([M.plaster, M.plasterB]), 0, h / 2, 0, w, h, d)
    F.box(M.dark, 0, 0.6, 0, w + 0.2, 1.2, d + 0.2)
    const n = Math.max(2, Math.round(w / 1.8))
    for (let i = 0; i <= n; i++) F.box(M.timber, -w / 2 + (i * w) / n, h / 2, d / 2 + 0.06, 0.2, h, 0.12)
    for (const y of [1.2, h * 0.52, h - 0.1]) F.box(M.timber, 0, y, d / 2 + 0.06, w + 0.1, 0.2, 0.12)
    for (let i = 0; i < n; i++) {
      const cx = -w / 2 + ((i + 0.5) * w) / n
      for (const y of [h * 0.3, h * 0.75]) if (h > 7 || y < h * 0.5) townWindow(F, M, rand, cx, y, d / 2, p.leaded)
    }
    F.shape(
      M.roof,
      [
        [-d / 2 - 0.7, 0],
        [d / 2 + 0.7, 0],
        [0, d * 0.5],
      ],
      w + 0.8,
      M4(-(w + 0.8) / 2, h, 0, Math.PI / 2)
    )
    const chimney = rand() < 0.5
    if (chimney) F.box(M.dark, w * 0.25, h + d * 0.3, 0, 0.8, 2.2, 0.8)
    if (p.dress) dressHouse(F, M, rand.fork("dress"), w, d, h, n, chimney, p.leaded)
    ctx.footprint(0, 0, w / 2 + 0.5, d / 2 + 0.5, 0, undefined, h)
  }
)

// The outer town: plain blocks of houses along lanes, fading into the haze, with a few landmark towers above the roofs.
export const farTown = defineBuilder(
  z
    .object({
      area: z.tuple([coord, coord, coord, coord]).default([-230, -20, 230, 300]),
      spacing: z.tuple([size(60), size(60)]).default([14, 13]),
      center: z.tuple([coord, coord]).default([0, 60]),
      radius: size(1000).default(260),
      exclude: z
        .array(z.tuple([coord, coord, coord, coord]))
        .max(8)
        .default([]),
      skip: num(0, 1).default(0.18),
      height: z.tuple([size(60), size(60)]).default([7, 15]),
      landmarks: z
        .array(z.tuple([coord, coord, size(120)]))
        .max(12)
        .default([]),
    })
    .strict(),
  (ctx, p) => {
    const { b, M, rand } = ctx
    const [x0, z0, x1, z1] = p.area
    const [cx, cz] = p.center
    const excluded = (x: number, zz: number) => p.exclude.some(([a, c, d, e]) => x > Math.min(a, d) && x < Math.max(a, d) && zz > Math.min(c, e) && zz < Math.max(c, e))
    let count = 0
    for (let x = x0; x <= x1; x += p.spacing[0])
      for (let zz = z0; zz <= z1; zz += p.spacing[1]) {
        if (excluded(x, zz) || rand() < p.skip) continue
        const d = Math.hypot(x - cx, zz - cz)
        if (d > p.radius + rand(-40, 20)) continue
        if (++count > 1200) return
        const rows = Math.abs(x - cx) > Math.abs(zz - cz) ? 1 : 0
        const w = rand(7, 11)
        const dd = rand(7, 10)
        const h = rand(p.height[0], p.height[1])
        const F = new Frame(b, M4(x + rand(-2, 2), 0, zz + rand(-2, 2), rows ? Math.PI / 2 : 0))
        F.box(rand.pick([M.plaster, M.plasterB, M.far]), 0, h / 2, 0, w, h, dd)
        F.shape(
          M.roofFar,
          [
            [-dd / 2 - 0.5, 0],
            [dd / 2 + 0.5, 0],
            [0, dd * 0.45],
          ],
          w + 0.6,
          M4(-(w + 0.6) / 2, h, 0, Math.PI / 2)
        )
        if (rand() < 0.4) F.box(M.dark, w * 0.3, h + dd * 0.3, 0, 0.7, 2, 0.7)
      }
    for (const [x, zz, h] of p.landmarks) {
      box(b, M.far, x, h / 2, zz, 8, h, 8)
      cyl(b, M.roofFar, x, h, zz, 6.2, 0.2, 9, 4, { uv: "planar", ry: Math.PI / 4 })
    }
  }
)

// ── Harvest festival ──
// A line of triangular flags on a sagging cord, colours cycling through `flags`.
export const bunting = defineBuilder(
  z
    .object({
      from: vec3,
      to: vec3,
      sag: num(0, 10).default(1.2),
      spacing: num(0.2, 5).default(0.55),
      flags: z.array(matName).min(1).max(6).default(["flagOrange", "flagGreen", "flagCream"]),
    })
    .strict(),
  (ctx, p) => {
    const { b, M } = ctx
    const A = V(...p.from)
    const C = V(...p.to)
    const len = A.distanceTo(C)
    const n = Math.min(400, Math.floor(len / p.spacing))
    const at = (t: number) => {
      const q = A.clone().lerp(C, t)
      q.y -= Math.sin(Math.PI * t) * p.sag
      return q
    }
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 16; i++) pts.push(at(i / 16))
    const cord = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 3)
    b.add(cord, M.rope, null, { uv: "keep" })
    cord.dispose()
    const flags = p.flags.map((f) => ctx.mat(f))
    for (let i = 1; i < n; i++) {
      const a = at(i / n)
      const q = at((i + 0.7) / n)
      const g = new THREE.BufferGeometry()
      g.setAttribute("position", new THREE.Float32BufferAttribute([a.x, a.y, a.z, q.x, q.y, q.z, (a.x + q.x) / 2, a.y - 0.42, (a.z + q.z) / 2], 3))
      g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 0.5, 0], 2))
      g.computeVertexNormals()
      b.add(g, flags[i % flags.length], null, { uv: "keep", extra: (_, k) => (k === 2 ? 0.9 : 0) })
      g.dispose()
    }
  }
)
export const sheaf = defineBuilder(z.object({ size: size(3).default(1), pair: z.boolean().default(false) }).strict(), (ctx, p) => {
  const { b, M, rand } = ctx
  // A sheaf of wheat: a tight core with loose stalks around it, bound at the waist and fanning out into ears of grain.
  const one = (x: number, zz: number, s: number) => {
    ctx.anchor("flammable", x, s * .92, zz)
    lathe(
      b,
      M.straw,
      x,
      0,
      zz,
      [
        [0.14 * s, 0],
        [0.09 * s, 0.45 * s],
        [0.07 * s, 0.6 * s],
        [0.17 * s, 1.0 * s],
        [0.04 * s, 1.08 * s],
      ],
      14,
      { uv: "keep" }
    )
    const waist = 0.56 * s
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + rand(-0.1, 0.1)
      const foot = V(x + Math.cos(a) * rand(0.13, 0.19) * s, 0, zz + Math.sin(a) * rand(0.13, 0.19) * s)
      const bind = V(x + Math.cos(a) * 0.085 * s, waist, zz + Math.sin(a) * 0.085 * s)
      const out = rand(0.18, 0.3) * s
      const tip = V(x + Math.cos(a) * out, rand(1.02, 1.2) * s, zz + Math.sin(a) * out)
      beam(b, M.straw, foot, bind, 0.007 * s, 3)
      beam(b, M.straw, bind, tip, 0.007 * s, 3)
      // The ear: a plump seed head leaning out along the stalk.
      const dir = tip.clone().sub(bind).normalize()
      b.add(
        G("ear", () => new THREE.SphereGeometry(1, 4, 3)),
        M.straw,
        new THREE.Matrix4().compose(tip.clone().addScaledVector(dir, 0.04 * s), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), V(0.016 * s, 0.06 * s, 0.016 * s)),
        { uv: "keep" }
      )
    }
    b.add(
      G("band", () => new THREE.TorusGeometry(0.09, 0.02, 4, 12)),
      M.goodsRed,
      M4(x, waist, zz, 0, s, s, s, Math.PI / 2),
      { uv: "keep" }
    )
  }
  one(0, 0, p.size)
  if (p.pair) one(0.5, 0.3, p.size * rand(0.85, 1))
})
export const gourds = defineBuilder(z.object({ count: num(1, 30).default(7) }).strict(), (ctx, p) => {
  const F = new Frame(ctx.b, new THREE.Matrix4())
  const { M, rand } = ctx
  for (let i = 0; i < Math.floor(p.count); i++) {
    const r = rand(0.12, 0.24)
    F.sphere(rand.pick([M.gourd, M.gourd, M.goodsYellow, M.goodsGreen]), rand(-0.5, 0.5), r * 0.8, rand(-0.4, 0.4), r, r * 0.85, r, 10)
  }
})
