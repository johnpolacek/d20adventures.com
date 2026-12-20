import * as THREE from "three"
import { z } from "zod"
import { archOutline, beam, Frame, G, M4, TAU } from "../kit/geometry"
import { barrel, crate, sack } from "./market"
import { defineBuilder, num, size } from "./types"

// The road kit's dressing: a merchant's covered wagon, a wayside shrine, a
// fortune teller's table and the lantern on a pole that stands by it.

// A spoked wheel at (x, y, z) turning about x: a wooden felloe in an iron tyre, twelve spokes and a hub. `side` is the
// way out from the wagon.
function wheel(F: Frame, M: Record<string, THREE.Material>, x: number, y: number, z: number, r: number, side: number) {
  const ring = (rr: number, t: number) => G(`wagon-ring-${rr.toFixed(3)}-${t}`, () => new THREE.TorusGeometry(rr, t, 5, 28))
  F.geo(M.wood, ring(r - 0.05, 0.045), M4(x, y, z, Math.PI / 2), { uv: "keep" })
  F.geo(M.iron, ring(r - 0.005, 0.03), M4(x, y, z, Math.PI / 2), { uv: "keep" })
  F.cyl(M.wood, x + side * 0.02, y - 0.1, z, 0.1, 0.09, 0.2, 10, 0, Math.PI / 2)
  F.cyl(M.iron, x + side * 0.1, y - 0.04, z, 0.06, 0.05, 0.08, 8, 0, Math.PI / 2)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU
    const s = Math.sin(a)
    const c = Math.cos(a)
    beam(F.b, M.wood, [x, y + s * 0.08, z + c * 0.08], [x, y + s * (r - 0.08), z + c * (r - 0.08)], 0.022, 5)
  }
}

// A merchant's covered wagon along local z, its tongue reaching toward +z for the horse. A plank bed on two axles with
// spoked wheels, a canvas bonnet on hoops with the house mark on both sides, a driver's bench, and goods at the open tail.
// `cover: false` leaves the bed open with its load piled high. Solid.
export const wagon = defineBuilder(
  z
    .object({
      length: size(6).default(3.4),
      width: size(3).default(1.5),
      cover: z.boolean().default(true),
      mark: z.boolean().default(true),
    })
    .strict(),
  (ctx, p) => {
    const { b, M, rand } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const L = p.length
    const W = p.width
    const deck = 1.0
    const front = L / 2
    const rearR = 0.68
    const frontR = 0.52
    // Undercarriage: two axles and the reach pole between them.
    F.box(M.wood, 0, rearR, -front + 0.6, W + 0.3, 0.12, 0.14)
    F.box(M.wood, 0, frontR, front - 0.55, W + 0.3, 0.12, 0.14)
    F.box(M.wood, 0, (rearR + frontR) / 2 + 0.06, 0, 0.12, 0.1, L - 0.6)
    for (const s of [-1, 1]) {
      wheel(F, M, s * (W / 2 + 0.16), rearR, -front + 0.6, rearR, s)
      wheel(F, M, s * (W / 2 + 0.16), frontR, front - 0.55, frontR, s)
      F.box(M.wood, s * (W / 2 - 0.1), deck - 0.18, 0, 0.12, 0.16, L)
    }
    // The bed and its boards.
    F.box(M.wood, 0, deck - 0.05, 0, W, 0.1, L)
    for (const s of [-1, 1]) {
      F.box(M.wood, s * (W / 2 - 0.03), deck + 0.24, 0, 0.06, 0.48, L)
      F.box(M.wood, s * (W / 2 + 0.005), deck + 0.47, 0, 0.08, 0.06, L + 0.04)
      for (let i = 0; i <= 4; i++) F.box(M.iron, s * (W / 2 + 0.01), deck + 0.24, -front + 0.1 + (i * (L - 0.2)) / 4, 0.03, 0.46, 0.05)
    }
    F.box(M.wood, 0, deck + 0.24, front - 0.03, W, 0.48, 0.06)
    F.box(M.wood, 0, deck + 0.14, -front + 0.03, W, 0.28, 0.06)
    // The driver's bench over the front, its footboard sloping down ahead.
    F.box(M.wood, 0, deck + 0.75, front - 0.25, W - 0.1, 0.08, 0.36)
    F.box(M.wood, 0, deck + 0.95, front - 0.43, W - 0.1, 0.32, 0.05)
    for (const s of [-1, 1]) F.box(M.wood, s * (W / 2 - 0.12), deck + 0.6, front - 0.25, 0.06, 0.3, 0.3)
    F.box(M.wood, 0, deck + 0.15, front + 0.22, W - 0.1, 0.04, 0.5, 0, -0.5)
    // The tongue for the horse, with a crossbar at its end.
    beam(b, M.wood, [0, frontR + 0.05, front - 0.3], [0, 0.75, front + 2.5], 0.05, 6)
    F.box(M.wood, 0, 0.75, front + 2.5, 1.0, 0.07, 0.07)
    if (p.cover) {
      // Hoops over the bed and the canvas bonnet on them, taller than it is wide, drawn in at the ends.
      const R = W / 2 + 0.02
      const top = deck + 0.48
      const span = L - 0.3
      const bow = G(`wagon-bow-${R.toFixed(2)}`, () => new THREE.TorusGeometry(R, 0.03, 4, 16, Math.PI))
      for (let i = 0; i < 5; i++) F.geo(M.wood, bow, M4(0, top, -span / 2 + (i * span) / 4, 0, 1, 1.3, 1), { uv: "keep" })
      const hood = G("wagon-hood", () => new THREE.CylinderGeometry(1, 1, 1, 18, 1, true, Math.PI / 2, Math.PI))
      F.geo(M.canvas, hood, M4(0, top, 0, 0, R + 0.02, span + 0.2, (R + 0.02) * 1.3, Math.PI / 2), { uv: "keep" })
      if (p.mark) {
        // The house mark on each side: a painted roundel laid on the canvas a third of the way up its curve, tilted to
        // face out along the bonnet's normal there.
        const disc = G("wagon-mark", () => new THREE.CircleGeometry(0.27, 24))
        const phi = 0.6
        const H = (R + 0.02) * 1.3
        const tilt = Math.atan2(Math.sin(phi) / 1.3, Math.cos(phi))
        for (const s of [-1, 1]) F.geo(M.mark, disc, M4(s * ((R + 0.02) * Math.cos(phi) + 0.01), top + H * Math.sin(phi), 0, (s * Math.PI) / 2, 1, 1, 1, -tilt), { uv: "keep" })
      }
      // Goods inside, showing at the open tail.
      crate(b, M, -0.35, deck, -front + 0.5, 0.55, 0.1)
      barrel(b, M, 0.35, deck, -front + 0.45, 0.26, 0.7)
      sack(b, M, rand, 0, deck + 0.55, -front + 0.55, 0.5)
      crate(b, M, 0.1, deck, -front + 1.15, 0.7)
    } else {
      crate(b, M, -0.35, deck, -0.8, 0.6)
      crate(b, M, 0.35, deck, -0.7, 0.55, 0.2)
      crate(b, M, 0, deck + 0.6, -0.75, 0.5, -0.1)
      barrel(b, M, -0.35, deck, 0.4, 0.28, 0.75)
      barrel(b, M, 0.35, deck, 0.45, 0.28, 0.75)
      sack(b, M, rand, 0, deck, 1.1, 0.6)
    }
    // A water barrel lashed to the side.
    barrel(b, M, -(W / 2 + 0.2), deck - 0.3, -0.4, 0.2, 0.55)
    ctx.footprint(0, 0, W / 2 + 0.35, L / 2 + 0.3, 0, undefined, p.cover ? deck + 0.48 + (W / 2 + 0.04) * 1.3 : deck + 1.1)
  },
  { wood: "wagonWood", canvas: "wagonCanvas", mark: "wagonMark", iron: "iron" }
)

// A wayside shrine, its niche open toward +z: a stepped plinth, a tapered square shaft and a collar, then a carved stone
// house with a round-arched niche under a pitched slate roof. In the niche a silver sun in relief, two candles on the
// floor and offered flowers on the projecting sill. Solid.
export const shrine = defineBuilder(
  z.object({ height: size(4).default(1.7) }).strict(),
  (ctx, p) => {
    const { b, M } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const y = p.height * 0.9 - 0.04
    // Plinth, step and shaft. The shaft is a four-sided frustum turned square to the niche.
    F.box(M.stone, 0, 0.1, 0, 0.66, 0.2, 0.66)
    F.box(M.stone, 0, 0.24, 0, 0.5, 0.08, 0.5)
    const shaftH = y - 0.36
    const shaft = G("shrine-shaft", () => new THREE.CylinderGeometry(0.2, 0.24, 1, 4))
    F.geo(M.stone, shaft, M4(0, 0.28 + shaftH / 2, 0, Math.PI / 4, 1, shaftH, 1), { flat: true })
    F.box(M.stone, 0, y - 0.05, 0, 0.44, 0.06, 0.44)
    // The house: a block with an arched opening through it, closed by a back slab, and a gable filling under the roof.
    const W = 0.58
    const H = 0.5
    const D = 0.36
    const opening = archOutline(0.38, 0.4).map(([x, yy]) => [x, yy + 0.06] as [number, number])
    F.shape(M.stone, [[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]], D, M4(0, y, -0.2), 0, [opening])
    F.box(M.stone, 0, y + H / 2, -0.23, W, H, 0.06)
    const pitch = 0.6
    const rise = (W / 2) * Math.tan(pitch)
    F.shape(M.stone, [[-W / 2, 0], [W / 2, 0], [0, rise]], D + 0.06, M4(0, y + H, -0.26))
    F.box(M.stone, 0, y + 0.025, 0.2, W + 0.06, 0.05, 0.1)
    // Slate roof slabs resting on the block's top edges, overhanging front, back and sides, with a ridge cap.
    const span = 0.42
    const slab = span / Math.cos(pitch)
    const cy = y + H + (W / 2 - span / 2) * Math.tan(pitch) + 0.025 / Math.cos(pitch)
    for (const s of [-1, 1]) F.box(M.roof, (s * span) / 2, cy, 0.02, slab, 0.05, 0.6, 0, 0, s * -pitch)
    F.box(M.roof, 0, y + H + rise + 0.065, 0.02, 0.07, 0.05, 0.62)
    // The sun of Valkara in relief on the back wall: a raised disc and twelve tapered rays, long and short in turn.
    const sy = y + 0.3
    F.cyl(M.silver, 0, sy - 0.01, -0.19, 0.06, 0.06, 0.02, 20, Math.PI / 2)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU
      const len = i % 2 ? 0.04 : 0.065
      const r = 0.07 + len / 2
      F.geo(M.silver, G("shrine-ray", () => new THREE.CylinderGeometry(0, 0.014, 1, 4)), M4(Math.cos(a) * r, sy + Math.sin(a) * r, -0.195, 0, 1, len, 0.6, 0, a - Math.PI / 2), { uv: "keep", flat: true })
    }
    for (const x of [-0.13, 0.13]) {
      F.cyl(M.candle, x, y + 0.06, 0.04, 0.022, 0.02, 0.1, 8)
      F.sphere(M.candleFlame, x, y + 0.18, 0.04, 0.011, 0.024, 0.011, 6)
    }
    for (let i = 0; i < 5; i++) F.sphere(i % 2 ? M.flowerA : M.flowerB, -0.1 + i * 0.05, y + 0.07, 0.2, 0.026, 0.02, 0.026, 6)
    ctx.footprint(0, 0, 0.4, 0.4, 0, undefined, y + H + rise + 0.09)
  },
  { stone: "shrineStone", roof: "shrineRoof" }
)

// A fortune teller's table, its front toward +z: a small carved table under a patterned carpet that hangs over its
// edges, a crystal ball on a turned stand, the cards laid out in a spread with the deck beside them, and a little cup.
// Solid.
export const fortuneTable = defineBuilder(
  z.object({ width: size(2).default(0.95), depth: size(2).default(0.65), height: size(1.2).default(0.72) }).strict(),
  (ctx, p) => {
    const { b, M } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const w = p.width
    const d = p.depth
    const top = p.height
    // Turned legs and a carved apron.
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      F.lathe(
        M.wood,
        sx * (w / 2 - 0.07),
        0,
        sz * (d / 2 - 0.07),
        [
          [0, 0],
          [0.035, 0],
          [0.045, 0.06],
          [0.03, 0.2],
          [0.045, 0.34],
          [0.028, 0.5],
          [0.04, top - 0.1],
          [0.04, top - 0.04],
          [0, top - 0.04],
        ],
        10
      )
    F.box(M.wood, 0, top - 0.08, 0, w - 0.06, 0.1, d - 0.06)
    F.box(M.wood, 0, top - 0.02, 0, w, 0.04, d)
    // The carpet, laid over the table as cloth lies: flat on the top, falling from every edge in folds that deepen
    // toward an uneven hem, its corners hanging lowest, with a fringe of tassels along the hem. One sheet, so the
    // pattern runs over the edge and down unbroken.
    const drop = Math.min(top * 0.55, 0.34)
    const S = w + 2 * drop
    const T = d + 2 * drop
    const cell = 0.025
    const nx = Math.round(S / cell)
    const nz = Math.round(T / cell)
    const cloth = new THREE.PlaneGeometry(S, T, nx, nz).rotateX(-Math.PI / 2)
    const pos = cloth.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const s = pos.getX(i)
      const t = pos.getZ(i)
      const ex = Math.max(0, Math.abs(s) - w / 2)
      const ez = Math.max(0, Math.abs(t) - d / 2)
      const e = Math.hypot(ex, ez)
      if (e === 0) {
        pos.setXYZ(i, s, top + 0.008, t)
        continue
      }
      const k = e / drop
      // Folds: the cloth swings out and in along the hem, more the lower it hangs.
      const fold = (Math.sin(s * 23 + 1.3) + 0.6 * Math.sin(t * 29 + 0.4) + 0.5 * Math.sin((s + t) * 41)) / 2.1
      const out = 0.012 + 0.03 * Math.min(k, 1.5) * (0.6 + fold)
      const cx = THREE.MathUtils.clamp(s, -w / 2, w / 2)
      const cz = THREE.MathUtils.clamp(t, -d / 2, d / 2)
      // Over the edge it turns down in a short curve, not at a crease.
      const turn = Math.min(e / 0.03, 1)
      const fall = e - 0.03 * turn * 0.36
      const hem = 0.018 * Math.sin(s * 9 + t * 7 + 2) * k
      pos.setXYZ(i, cx + (Math.sign(s) * ex * out) / e, top + 0.008 - fall * turn - hem, cz + (Math.sign(t) * ez * out) / e)
    }
    cloth.computeVertexNormals()
    F.geo(M.carpet, cloth, M4(), { uv: "keep" })
    // A frayed fringe along the hem: short threads close together, thin as cord, of uneven length and a little off
    // plumb, with one missing here and there.
    const tassel = (i: number, j: number) => {
      for (const t of [0, 0.34, 0.67]) {
        const pick = Math.abs(Math.sin((i + t) * 78.233) * 43758.5453) % 1
        if (pick < 0.12) continue
        const x = THREE.MathUtils.lerp(pos.getX(i), pos.getX(j), t)
        const y = THREE.MathUtils.lerp(pos.getY(i), pos.getY(j), t)
        const zz = THREE.MathUtils.lerp(pos.getZ(i), pos.getZ(j), t)
        const lean = Math.sin((i + t) * 12.9898) * 0.16
        const len = 0.01 + pick * 0.018
        F.box(M.fringe, x, y - len / 2, zz, 0.004, len, 0.004, i + t, lean * 0.4, lean)
      }
    }
    for (let ix = 0; ix < nx; ix++) for (const iz of [0, nz]) tassel(iz * (nx + 1) + ix, iz * (nx + 1) + ix + 1)
    for (let iz = 0; iz < nz; iz++) for (const ix of [0, nx]) tassel(iz * (nx + 1) + ix, (iz + 1) * (nx + 1) + ix)
    cloth.dispose()
    // The crystal ball on its stand.
    F.lathe(
      M.brass,
      0,
      top + 0.01,
      0,
      [
        [0, 0],
        [0.075, 0],
        [0.08, 0.02],
        [0.055, 0.04],
        [0.065, 0.06],
        [0, 0.06],
      ],
      16
    )
    F.sphere(M.orb, 0, top + 0.17, 0, 0.11, 0.11, 0.11, 24)
    // A spread of five cards toward the sitter's guest, and the deck.
    for (let i = 0; i < 5; i++) F.box(M.cards, -0.3 + i * 0.075 + (i > 2 ? 0.34 : 0), top + 0.013, 0.18 - Math.abs(i - 2) * 0.012 + (i > 2 ? -0.06 : 0), 0.06, 0.004, 0.095, (i - 2) * 0.12)
    F.box(M.cardBack, 0.33, top + 0.02, -0.12, 0.062, 0.03, 0.097, 0.3)
    // A small copper cup.
    F.cyl(M.copper, -0.34, top + 0.01, -0.15, 0.035, 0.045, 0.1, 12)
    ctx.footprint(0, 0, w / 2 + 0.1, d / 2 + 0.1, 0, undefined, top)
  },
  { wood: "tableWood", brass: "brass", copper: "copper", fringe: "fringe" }
)

// A trader's crate, its front toward +z: upright boards on every side with a gap between them, a batten round the
// foot and another under the lid, a lid of boards that overhangs a little, and an iron strap folded round each corner
// at the foot and the top, riveted. Each board is its own piece, so no two share a face. Solid.
export const plankCrate = defineBuilder(
  z.object({ width: size(3).default(0.55), height: size(3).default(0.5), depth: size(3).default(0.5) }).strict(),
  (ctx, p) => {
    ctx.anchor("flammable", 0, p.height, 0)
    const { b, M, rand } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const W = p.width
    const D = p.depth
    const t = 0.02
    const gap = 0.009
    const lid = 0.03
    const body = p.height - lid
    F.box(M.inner, 0, body / 2, 0, W - 2 * t, body - 0.01, D - 2 * t)
    // The sides: the front and back boards run the whole width, and the ends fit between them.
    for (const s of [-1, 1]) {
      for (const [len, front] of [
        [W, true],
        [D - 2 * t, false],
      ] as const) {
        const n = Math.max(3, Math.round(len / 0.12))
        for (let i = 0; i < n; i++) {
          const u = -len / 2 + ((i + 0.5) * len) / n
          const proud = rand(-0.002, 0.003)
          const tall = body - rand(0, 0.008)
          if (front) F.box(M.wood, u, tall / 2, s * (D / 2 - t / 2 + proud), len / n - gap, tall, t)
          else F.box(M.wood, s * (W / 2 - t / 2 + proud), tall / 2, u, t, tall, len / n - gap)
        }
      }
    }
    // Battens round the foot and under the lid, proud of the boards.
    const bt = 0.014
    const bh = 0.05
    const rails = [bh / 2 + 0.015, body - bh / 2 - 0.012]
    for (const y of rails)
      for (const s of [-1, 1]) {
        F.box(M.wood, 0, y, s * (D / 2 + bt / 2 + 0.003), W + 2 * bt + 0.006, bh, bt)
        F.box(M.wood, s * (W / 2 + bt / 2 + 0.003), y, 0, bt, bh, D)
      }
    // The lid: boards along the width, a little over the edge all round.
    const n = Math.max(3, Math.round(D / 0.13))
    for (let i = 0; i < n; i++) {
      const w = (D + 0.04) / n
      F.box(M.wood, rand(-0.003, 0.003), body + lid / 2 + rand(-0.002, 0.002), -D / 2 - 0.02 + (i + 0.5) * w, W + 0.04, lid, w - gap)
    }
    // Iron folded round each corner over the battens, two rivets to a face.
    const it = 0.004
    const reach = 0.075
    const out = bt + 0.003 + it / 2
    const rivet = (x: number, y: number, zz: number) =>
      F.geo(
        M.iron,
        G("crate-rivet", () => new THREE.SphereGeometry(1, 6, 4)),
        M4(x, y, zz, 0, 0.007, 0.007, 0.007),
        { uv: "keep" }
      )
    for (const y of rails)
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          F.box(M.iron, sx * (W / 2 + out - reach / 2), y, sz * (D / 2 + out), reach, bh + 0.016, it)
          F.box(M.iron, sx * (W / 2 + out), y, sz * (D / 2 + out - reach / 2), it, bh + 0.016, reach)
          for (const k of [0.022, 0.056]) {
            rivet(sx * (W / 2 + out - k), y, sz * (D / 2 + out + it / 2))
            rivet(sx * (W / 2 + out + it / 2), y, sz * (D / 2 + out - k))
          }
        }
    ctx.footprint(0, 0, W / 2 + 0.03, D / 2 + 0.03, 0, p.height)
  },
  { wood: "crate", inner: "crateDark", iron: "iron" }
)

// A lantern on a pole, its arm reaching toward +z: a round wooden pole shod and banded in iron, a curled iron bracket
// at its head, and hanging from that a six-sided lantern with a peaked hood, glazing bars over amber panes and a
// candle burning inside. `height` is the pole's. Not solid: it is a hand's width.
export const poleLantern = defineBuilder(
  z.object({ height: size(6).default(2.35), reach: num(0.15, 1).default(0.3) }).strict(),
  (ctx, p) => {
    const { b, M } = ctx
    const F = new Frame(b, new THREE.Matrix4())
    const h = p.height
    const r = p.reach
    // The pole, a little thicker at the foot, with an iron shoe, two bands and a cap.
    F.cyl(M.pole, 0, 0, 0, 0.036, 0.028, h, 10)
    F.cyl(M.iron, 0, 0, 0, 0.046, 0.042, 0.14, 10)
    for (const y of [h * 0.22, h * 0.42, h * 0.62, h - 0.34]) F.cyl(M.iron, 0, y, 0, 0.039, 0.038, 0.035, 10)
    F.cyl(M.iron, 0, h - 0.03, 0, 0.034, 0.012, 0.05, 10)
    // The bracket: a flat arm out from the pole, a brace curling up under it, and a scroll at its end.
    const ay = h - 0.14
    F.box(M.iron, 0, ay, r / 2 + 0.01, 0.014, 0.022, r + 0.02)
    const N = 10
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 0.5
      const a1 = ((i + 1) / N) * Math.PI * 0.5
      const at = (a: number): [number, number, number] => [0, ay - 0.26 + Math.sin(a) * 0.25, 0.03 + (1 - Math.cos(a)) * (r * 0.8)]
      beam(b, M.iron, at(a0), at(a1), 0.007, 5)
    }
    const scroll = new THREE.TorusGeometry(0.03, 0.006, 5, 14, Math.PI * 1.5)
    F.geo(M.iron, scroll, M4(0, ay + 0.03, r + 0.02, Math.PI / 2), { uv: "keep" })
    scroll.dispose()
    // The lantern hangs under the arm's end from a ring and a short link.
    const z0 = r
    const ring = new THREE.TorusGeometry(0.016, 0.004, 5, 12)
    F.geo(M.iron, ring, M4(0, ay - 0.03, z0, Math.PI / 2), { uv: "keep" })
    ring.dispose()
    const topY = ay - 0.05
    F.cyl(M.iron, 0, topY - 0.02, z0, 0.012, 0.008, 0.025, 6)
    // The hood: a peaked cap over a flared eave.
    F.cyl(M.iron, 0, topY - 0.115, z0, 0.125, 0.022, 0.1, 6)
    F.cyl(M.iron, 0, topY - 0.127, z0, 0.13, 0.126, 0.012, 6)
    // The cage: a top rail, six corner bars, a middle rail, and a tray under it.
    const cageTop = topY - 0.127
    const cageH = 0.24
    F.cyl(M.iron, 0, cageTop - 0.02, z0, 0.098, 0.098, 0.02, 6)
    F.cyl(M.iron, 0, cageTop - cageH - 0.02, z0, 0.1, 0.104, 0.024, 6)
    F.cyl(M.iron, 0, cageTop - cageH - 0.045, z0, 0.03, 0.06, 0.025, 6)
    const band = new THREE.CylinderGeometry(0.095, 0.095, 0.01, 6, 1, true)
    F.geo(M.iron, band, M4(0, cageTop - cageH * 0.42, z0), { uv: "keep" })
    band.dispose()
    for (let i = 0; i < 6; i++) {
      // A cylinder's first corner is toward +z, so the bars stand at its corners.
      const a = (i * TAU) / 6
      F.box(M.iron, Math.sin(a) * 0.092, cageTop - cageH / 2 - 0.01, z0 + Math.cos(a) * 0.092, 0.012, cageH, 0.012, a)
    }
    // Amber panes just inside the bars, and the candle and its flame within.
    const panes = new THREE.CylinderGeometry(0.086, 0.086, cageH - 0.01, 6, 1, true)
    F.geo(M.glass, panes, M4(0, cageTop - cageH / 2 - 0.01, z0), { uv: "keep", flat: true })
    panes.dispose()
    F.cyl(M.candle, 0, cageTop - cageH + 0.005, z0, 0.018, 0.016, 0.09, 8)
    F.sphere(M.flame, 0, cageTop - cageH + 0.125, z0, 0.014, 0.034, 0.014, 8)
  },
  { pole: "pole", iron: "iron", glass: "lanternGlass", flame: "flame", candle: "candle" }
)
