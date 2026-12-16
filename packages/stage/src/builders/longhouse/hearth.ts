import * as T from "three"
import { z } from "zod"
import { M4, TAU, type Vec2 } from "../../kit/geometry"
import { defineBuilder } from "../types"
import { Joinery } from "./craft"

export const greatHearth = defineBuilder(z.object({ roomEmbers: z.boolean().optional() }).strict(), (ctx, p) => {
  const { M, rand } = ctx
  const f = new Joinery(ctx)
  // Keep the log pile and hearth in the same order as the inn floor plan.
  ctx.footprint(1.95, 0.25, 0.38, 0.33, 0, 0.6)
  ctx.footprint(0, -0.45, 1.5, 0.45, 0, undefined, 3.5)
  // Deep firebox. The shallow segmental arch springs from the two jambs.
  f.box(M.soot, 0, 0.84, -0.785, 2.96, 1.68, 0.23)
  f.box(M.mortar, 0, 2.48, -0.53, 2.79, 1.93, 0.64)
  for (let i = 0; i < 8; i++) {
    const count = i % 2 === 0 ? 6 : 5
    const w = 2.86 / count
    for (let j = 0; j < count; j++)
      f.block(
        (j + 2 * i) % 4 === 0 ? M.slates : M.granite,
        (j - (count - 1) / 2) * w,
        1.639 + i * 0.249,
        -0.242 + rand(-0.025, 0.025),
        w - 0.012,
        0.239,
        0.32,
        0.031,
        rand(-0.022, 0.022)
      )
  }
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) f.block(M.scorch, (j - 3) * 0.35 + (i % 2) * 0.16, i * 0.208 + 0.104, -0.64, 0.343, 0.2, 0.105, 0.018)
  for (const s of [-1, 1]) {
    f.box(M.mortar, s * 1.266, 0.56, -0.42, 0.462, 1.12, 0.82)
    for (let j = 0; j < 4; j++)
      f.block(j % 2 ? M.slates : M.granite, s * 1.26, 0.136 + j * 0.277, -0.316 + rand(-0.02, 0.02), 0.483, 0.276, 0.837, 0.033, rand(-0.02, 0.02))
    f.block(M.granite, s * 1.26, 0.115, -0.18, 0.56, 0.23, 0.8, 0.025)
    f.block(M.granite, s * 1.26, 1.045, -0.267, 0.57, 0.132, 0.84, 0.024)
  }
  const arch = (i: number, outer: boolean): Vec2 => {
    const t = (i / 15 - 0.5) * 2
    return [((outer ? 1.481 : 1.018) * Math.sin(t * 1.27)) / Math.sin(1.27), 1.074 + ((outer ? 0.555 : 0.343) * (Math.cos(t * 1.27) - 0.296)) / 0.704]
  }
  for (let i = 0; i < 15; i++) {
    const a = i + 0.119,
      b = i + 0.881
    const p = arch(a, false),
      q = arch(b, false),
      r = arch(b, true),
      u = arch(a, true)
    const stone = i === 7
    f.shape(M.mortar, [arch(i, false), arch(i + 1, false), arch(i + 1, true), arch(i, true)], 0.617, M4(0, 0, -0.62))
    // Inset the bedding behind the voussoirs. Each wedge has a slightly different face.
    f.shape(M.mortar, [p, q, r, [r[0], 1.68], [u[0], 1.68], u], 0.616, M4(0, 0, -0.61))
    const x = (p[0] + q[0]) / 2,
      y = (p[1] + q[1]) / 2
    f.shape(
      i % 3 === 1 ? M.slates : M.granite,
      [p, [x, y + rand(-0.009, 0.009)], q, r, [r[0], 1.682], [u[0], 1.682], u],
      stone ? 0.907 : rand(0.797, 0.861),
      M4(0, 0, -0.63),
      0.009
    )
    if (i > 1 && i < 13) f.line(M.mortar, [p[0], p[1] + 0.014, 0.15], [u[0], u[1], 0.15], 0.009)
  }
  for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) f.block(M.granite, (i - 2.5) * 0.55, 0.051, -0.331 + j * 0.537, 0.545, 0.105, 0.535, 0.016)
  // Oak lintel with iron dogs and inset plait.
  f.block(M.carving, 0, 1.754, -0.028, 3.28, 0.289, 0.5, 0.024)
  f.block(M.carving, 0, 1.915, 0, 3.46, 0.095, 0.622)
  f.block(M.oakDark, 0, 1.61, 0.007, 3.31, 0.074, 0.538)
  f.braid(0, 1.754, 0.253, 2.43, 0.222, 6)
  for (const d of [-1, 1]) f.line(M.honey, [-1.254, 1.754 + d * 0.112, 0.23], [1.254, 1.754 + d * 0.112, 0.23], 0.009)
  f.lathe(
    M.pottery,
    -0.713,
    1.962,
    0.16,
    [
      [0.071, 0],
      [0.098, 0.06],
      [0.104, 0.137],
      [0.072, 0.195],
      [0.051, 0.201],
      [0.066, 0.224],
      [0.052, 0.236],
      [0.037, 0.222],
      [0, 0.101],
    ],
    16
  )
  f.ring(M.pottery, -0.815, 2.105, 0.16, 0.062, 0.012)
  for (const y of [2.042, 2.067]) f.ring(M.brass, -0.713, y, 0.16, 0.102, 0.006, Math.PI / 2)
  for (const x of [0.53, 0.714]) {
    f.lathe(
      M.pewter,
      x,
      1.966,
      0.153,
      [
        [0.082, 0],
        [0.059, 0.014],
        [0.066, 0.169],
        [0.072, 0.174],
        [0.067, 0.182],
        [0.059, 0.176],
        [0.048, 0.032],
        [0, 0.016],
      ],
      16
    )
    f.ring(M.pewter, x + 0.074, 2.056, 0.153, 0.042, 0.009)
  }
  f.ring(M.brass, 0, 1.754, 0.29, 0.129, 0.011)
  for (let j = 0; j < 3; j++) {
    const a = (j * TAU) / 3
    f.local(0, 1.754, 0.292, 0, 0, a).sweep(
      M.honey,
      [
        [-0.056, -0.045, 0],
        [0, 0.105, 0.004],
        [0.056, -0.045, 0.012],
      ],
      0.012,
      0.012,
      17
    )
  }
  for (const s of [-1, 1]) {
    f.block(M.iron, s * 1.355, 1.697, 0.287, 0.119, 0.511, 0.052)
    f.block(M.iron, s * 1.355, 1.76, 0.314, 0.332, 0.068, 0.026)
    for (const h of [1.63, 1.76, 1.876]) f.sphere(M.brass, s * 1.355, h, 0.331, 0.025)
    for (let i = 0; i < 5; i++)
      f.candle(s * (1.052 + i * 0.135), 1.963, 0.168 + rand(-0.076, 0.064), [0.104, 0.174, 0.282, 0.159, 0.08][i] + rand(0, 0.07), 0.054)
    for (let k = 0; k < 12; k++) {
      const x = s * rand(1.054, 1.531)
      f.sphere(M.wax, x, 1.964, 0.258, 0.076, 0.019, 0.076, 10)
      const h = rand(0.027, 0.156)
      f.sweep(
        M.wax,
        [
          [x, 1.975, 0.247],
          [x, 1.969, 0.313],
          [x + 0.004, 1.948, 0.326],
          [x - 0.007, 1.948 - h, 0.326],
        ],
        rand(0.012, 0.023),
        0.007
      )
      f.sphere(M.wax, x - 0.007, 1.948 - h, 0.326, 0.009, 0.016, 0.009, 6)
    }
    f.ivy(s * 1.548, 2.004, 0.353, -s * 0.731, -0.023, 22)
    f.ivy(s * 1.513, 1.976, 0.352, s * 0.104, -0.792, 22)
    f.banner(s * 2.035, 2.923, -0.53, 0.722, 1.26, s > 0 ? 1 : 0)
    f.line(M.iron, [s * 2.035, 2.95, -0.54], [s * 2.035, 2.95, -0.893], 0.024)
    // Twisted uprights supporting the spit.
    f.lathe(
      M.iron,
      s * 0.747,
      0.1,
      0.005,
      [
        [0.128, 0],
        [0.128, 0.054],
        [0.061, 0.095],
        [0.044, 0.157],
        [0.026, 0.205],
        [0.033, 0.246],
        [0.022, 0.594],
        [0.041, 0.625],
        [0.022, 0.792],
        [0.001, 0.864],
      ],
      12
    )
    f.sweep(
      M.iron,
      [
        [s * 0.748, 0.27, 0],
        [s * 0.58, 0.16, 0],
        [s * 0.548, 0.27, 0],
        [s * 0.61, 0.289, 0],
      ],
      0.024,
      0.011
    )
    f.ring(M.iron, s * 0.747, 0.783, 0, 0.066, 0.014)
    const dog = f.local(s * 0.747, 0.782, 0)
    dog.sweep(
      M.iron,
      [
        [0, -0.16, 0],
        [-s * 0.081, -0.072, 0],
        [-s * 0.044, 0.097, 0],
        [s * 0.004, 0.167, 0],
        [s * 0.129, 0.11, 0],
      ],
      0.036,
      0.019
    )
    dog.sphere(M.iron, s * 0.022, 0.161, 0, 0.066, 0.046, 0.041)
    dog.sphere(M.brass, s * 0.044, 0.167, 0.035, 0.011)
    for (let i = 0; i < 3; i++)
      dog.sweep(
        M.iron,
        [
          [-s * 0.047, 0.144 - i * 0.061, 0],
          [-s * 0.091, 0.173 - i * 0.071, 0],
          [-s * 0.164, 0.152 - i * 0.085, 0],
        ],
        0.03,
        0
      )
  }
  f.line(M.iron, [-0.95, 0.783, 0], [0.94, 0.783, 0], 0.022)
  // Dark crust, twine and a sprig of rosemary.
  const meat = f.local(0, 0.783, 0, 0, 0, -Math.PI / 2)
  // The cord bites into the roast. Vary its cross section, score the rind and
  // darken the bottom, leaving thin oily cracks to catch the light from below.
  const roast = new T.SphereGeometry(1, 48, 64)
  const skin = roast.attributes.position
  for (let i = 0; i < skin.count; i++) {
    const x = skin.getX(i),
      y = skin.getY(i),
      z = skin.getZ(i),
      a = Math.atan2(z, x)
    const rad = 0.199 * (1 + 0.114 * y + 0.053 * Math.sin(5 * a + 4 * y) + 0.024 * Math.sin(11 * a - 27 * y))
    const band = Math.pow(0.5 + 0.5 * Math.cos(y * 28 + 0.9), 8)
    const cut = Math.pow(0.5 + 0.5 * Math.cos(a * 7 + 16 * y), 14) + Math.pow(0.5 + 0.5 * Math.cos(a * 7 - 16 * y), 14)
    const r = rad - 0.013 * cut - 0.024 * band
    skin.setXYZ(i, x * r, 0.461 * y, z * r)
  }
  roast.computeVertexNormals()
  meat.geo(M.roast, roast, M4())
  roast.dispose()
  for (let j = -3; j <= 4; j++) {
    const t = (j * TAU - 0.9) / 28
    meat.ring(M.twine, 0, t * 0.461, 0, Math.sqrt(1 - t * t) * (0.192 + 0.024 * t), 0.004, Math.PI / 2)
  }
  for (let j = 0; j < 28; j++) f.sphere(j % 3 ? M.moss : M.leaf, rand(-0.23, 0.21), 0.954, rand(-0.048, 0.036), 0.04, 0.008, 0.012, 6)
  // A bed of live coals, split logs, rising flame and glowing points.
  const lining = new T.PlaneGeometry(2.12, 1.238, 24, 10)
  const face = lining.attributes.position
  for (let i = 0; i < face.count; i++) face.setZ(i, 0.206 * face.getX(i) ** 2 + 0.16 * (1 - lining.attributes.uv.getY(i)) ** 3)
  // Use a warmer black body colour for this dedicated emissive lining.
  if (M.embers instanceof T.MeshStandardMaterial) M.embers.emissive.set(0xffab3c)
  f.geo(M.embers, lining, M4(0, 0.774, -0.487), { uv: "keep" })
  lining.dispose()
  for (let i = 0; i < 118; i++) {
    const r = rand(0.019, 0.066)
    f.sphere(i % 3 ? M.soot : M.coal, rand(-0.91, 0.91), rand(0.124, 0.162), rand(-0.5, 0.034), r, 0.034, r, 6)
  }
  for (let i = 0; i < 5; i++) {
    const x = ((i % 2) - 0.5) * 0.718,
      z = -0.241 + Math.floor(i / 2) * 0.136
    const log = f.local(i === 4 ? 0.116 : x, i === 4 ? 0.331 : 0.22, z, rand(-0.16, 0.127), 0, rand(-0.12, 0.12))
    log.line(M.char, [-0.374, 0, 0], [0.38, 0, 0], 0.063)
    for (let k = 0; k < 25; k++) {
      const a = rand(0.215, 2.932),
        dx = rand(-0.341, 0.292)
      const bit = log.local(dx, 0.063 * Math.cos(a), 0.063 * Math.sin(a), 0, a, rand(-0.176, 0.134))
      bit.sphere(k % 4 === 2 ? M.coal : M.char, 0, 0, 0, rand(0.034, 0.114), rand(0.007, 0.021), k % 4 === 2 ? 0.006 : 0.027, 7)
    }
  }
  // Keep the live tongues low. Their tips intercept the glow of the taller fire behind.
  for (let j = 0; j < 9; j++) {
    const x = rand(-0.788, 0.788),
      h = rand(0.284, 0.693)
    f.sheet(M.fire, x, 0.276 + h / 2, rand(-0.282, -0.115), rand(0.211, 0.441), h, rand(-0.9, 0.9))
  }
  // The old sparks have a dedicated batch, visible only in Before. Keep
  // consuming their random stream so the woodpile stays exactly in place.
  // The played room has its own ember sources. The standalone comparison needs a local emitter.
  if (p.roomEmbers) ctx.anchor("fire", 0, 0.35, -0.36)
  else ctx.anchor("hearth-embers", 0, 0.26, -0.16)
  M.spark.userData.beforeVfxOnly = true
  for (let i = 0; i < 34; i++) f.sphere(M.spark, rand(-0.821, 0.689), rand(0.334, 1.302), rand(-0.297, -0.086), 0.003, rand(0.003, 0.009), 0.003, 5)

  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4 - j; i++) {
      const x = 1.643 + 0.174 * i + 0.081 * j,
        y = 0.091 + j * 0.151,
        z = rand(0.39, 0.565)
      f.line(M.bark, [x, y, -0.163], [x, y, z], 0.088)
      f.line(M.honey, [x, y, z], [x, y, z + 0.015], 0.074)
    }
  f.lathe(
    M.iron,
    -0.958,
    0.106,
    0.128,
    [
      [0.077, 0],
      [0.14, 0.062],
      [0.156, 0.174],
      [0.126, 0.238],
      [0.15, 0.265],
      [0.138, 0.28],
      [0.114, 0.247],
      [0, 0.2],
    ],
    24
  )
  for (const h of [0.183, 0.211]) f.line(M.iron, [-0.793, h, 0.057], [0.793, h, 0.057], 0.019)
  for (let i = 0; i < 10; i++) {
    const x = (i - 4.5) * 0.151
    f.line(M.iron, [x, 0.162, 0.055], [x, 0.277, 0.055], 0.012)
  }
  f.ring(M.iron, -0.958, 0.328, 0.118, 0.163, 0.011)
})
