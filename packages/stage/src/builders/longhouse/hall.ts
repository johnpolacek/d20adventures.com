import * as T from "three"
import { z } from "zod"
import { M4, TAU } from "../../kit/geometry"
import { defineBuilder } from "../types"
import { Joinery } from "./craft"

function windowLight(f: Joinery, w: number, h: number, u: number) {
  const { M } = f
  const pane = new T.PlaneGeometry(w, h)
  const uv = pane.attributes.uv
  for (let i = 0; i < 4; i++) uv.setXY(i, u + 0.26 * uv.getX(i), 0.21 + 0.62 * uv.getY(i))
  f.geo(M.dusk, pane, M4(0, h / 2, 0.048), { uv: "keep" })
  pane.dispose()
  // Diamond lattice clipped to the reveal, with a heavy centre mullion.
  for (const s of [-1, 1]) {
    for (let j = -7; j <= 7; j++) {
      const a = j * 0.245 + h / 2,
        lo = Math.max(-w / 2, -a / 1.5),
        hi = Math.min(w / 2, (h - a) / 1.5)
      if (hi > lo) f.line(M.lead, [s * lo, a + 1.5 * lo, 0.062], [s * hi, a + 1.5 * hi, 0.062], 0.0065)
    }
    const x = (s * w) / 2
    f.block(M.timber, x, h / 2, 0.091, 0.077, h + 0.06, 0.105)
    f.block(M.brass, x - s * 0.034, h / 2, 0.129, 0.013, h, 0.024, 0.004)
  }
  f.block(M.timber, 0, h / 2, 0.103, 0.052, h, 0.103)
  f.box(M.timber, 0, h * 0.73, 0.1, w, 0.045, 0.097)
  f.block(M.oak, 0, 0.017, 0.171, w + 0.245, 0.072, 0.348)
  for (let i = 0; i < 2; i++) f.candle((i ? 0.32 : 0.21) * w, 0.054, 0.277, 0.118 + i * 0.107, 0.036)
  // Gather the curtains above the sill. The gold cord and hem follow the folds.
  const top = h + 0.191
  f.line(M.brass, [-w * 0.5 - 0.218, top, 0.32], [w * 0.5 + 0.218, top, 0.32], 0.016)
  for (const side of [-1, 1]) {
    const u = side * (w * 0.5 + 0.111)
    f.sphere(M.brass, u + side * 0.13, top, 0.32, 0.036)
    f.line(M.iron, [u, top, 0.081], [u, top, 0.321], 0.017)
    const panel = new T.PlaneGeometry(1, 1, 24, 22),
      p = panel.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = panel.attributes.uv.getY(i),
        k = panel.attributes.uv.getX(i)
      const bell = Math.abs(t - 0.319)
      const pleat = Math.sin(k * TAU * 3.6 + Math.sin(t * 4) * 0.45)
      p.setXYZ(
        i,
        u - side * bell * 0.212 + (k - 0.5) * (0.115 + 0.463 * bell),
        top - (1 - t) * (h + 0.27 + 0.06 * Math.cos(k * TAU)),
        0.323 + pleat * (0.017 + bell * 0.039) + 0.044 * Math.cos(t * 5.17)
      )
    }
    panel.computeVertexNormals()
    f.geo(M.brocade, panel, M4(), { uv: "keep" })
    panel.dispose()
    f.cyl(M.brass, u, 0.387, 0.319, 0.076, 0.078, 0.056, 12)
    f.line(M.honey, [u, 0.396, 0.386], [u - side * 0.045, 0.236, 0.392], 0.008)
    f.sphere(M.brass, u - side * 0.045, 0.231, 0.392, 0.024)
    f.cyl(M.honey, u - side * 0.045, 0.146, 0.392, 0.037, 0.018, 0.137)
  }
  f.ivy(-0.43, 0.072, 0.264, 0.39, -0.04, 9)
  f.ivy(-0.41, 0.058, 0.26, 0.051, -0.38, 7)
}

export const harvestHall = defineBuilder(z.object({}).strict(), (ctx) => {
  const f = new Joinery(ctx)
  const { M, rand } = ctx
  for (const [x, u] of [
    [-5, 0.028],
    [-2.4, 0.319],
    [3.2, 0.468],
    [5.6, 0.718],
  ])
    windowLight(f.local(x, 0.95, 5.15, Math.PI), 1.1, 1.3, u)
  windowLight(f.local(7.15, 1, 3.5, -Math.PI / 2), 0.9, 1.2, 0.069)
  windowLight(f.local(-7.15, 1, 3.6, Math.PI / 2), 0.9, 1.2, 0.59)
  // Hammer braces, shouldered posts and pegged iron straps on each long wall.
  for (const z of [-4.82, 4.82])
    for (const x of [-6.68, -4.3, -0.9, 2.46, 4.38, 6.54]) {
      if (z < 0 && (x === -4.3 || x === 4.38 || x === 6.54)) continue
      const post = f.local(x, 0, z, z < 0 ? 0 : Math.PI)
      post.block(M.timber, 0, 1.61, 0, 0.203, 3.22, 0.263)
      for (const y of [0.21, 0.856, 2.31, 2.99]) {
        post.block(M.iron, 0, y, 0, 0.223, 0.076, 0.287, 0.006)
        for (const s of [-1, 1]) post.sphere(M.brass, s * 0.06, y, 0.15, 0.016)
      }
      for (const s of [-1, 1])
        post.shape(
          M.oakDark,
          [
            [0, 2.31],
            [s * 0.113, 2.4],
            [s * 0.21, 2.701],
            [s * 0.42, 2.93],
            [s * 0.704, 3.077],
            [s * 0.926, 3.129],
            [s * 0.962, 3.294],
            [0, 3.294],
          ],
          0.159,
          M4(0, 0, -0.081),
          0.012
        )
      post.shape(
        M.timber,
        [
          [0, 2.29],
          [0.132, 2.36],
          [0.216, 2.709],
          [0.463, 3.005],
          [0.806, 3.162],
          [0.806, 3.25],
          [0, 3.25],
        ],
        0.156,
        M4(-0.08, 0, 0, -Math.PI / 2),
        0.014
      )
    }
  // Lanterns and a far smaller wheel over each group, off the trophy sight line.
  for (const [x, y, z] of [
    [-1.6, 2.57, -3.18],
    [1.56, 2.59, -3.18],
    [3.13, 2.286, -4.62],
    [5.53, 2.42, -1.713],
    [6.64, 2.14, 4.23],
    [-6.48, 2.39, 3.95],
    [2.313, 2.28, 4.549],
    [-3.69, 2.319, 4.61],
    [4.988, 2.194, -7.02],
  ]) {
    f.line(M.iron, [x, y + 0.27, z], [x, z < -5 ? 2.92 : 3.5, z], 0.014)
    f.lamp(x, y, z)
  }
  for (const [x, z] of [
    [-2.58, 1.783],
    [1.67, 0.523],
  ]) {
    const wheel = f.local(x, 2.632, z)
    wheel.line(M.iron, [0, 0.263, 0], [0, 0.902, 0], 0.016)
    wheel.lathe(
      M.iron,
      0,
      0,
      0,
      [
        [0.47, 0],
        [0.493, 0.021],
        [0.49, 0.101],
        [0.47, 0.113],
        [0.449, 0.101],
        [0.449, 0],
        [0.47, 0],
      ],
      32
    )
    for (const y of [0.024, 0.094]) wheel.ring(M.brass, 0, y, 0, 0.487, 0.012, Math.PI / 2)
    for (let i = 0; i < 12; i++) {
      const arm = wheel.local(0, 0, 0, (TAU * i) / 12)
      if (i % 3 === 0) arm.line(M.iron, [0, 0.36, 0], [0, 0.061, 0.466], 0.012)
      arm.cyl(M.brass, 0, 0.071, 0.487, 0.023, 0.065, 0.052)
      arm.candle(0, 0.12, 0.487, rand(0.085, 0.168), 0.029)
      arm.sphere(M.brass, 0, 0.056, 0.497, 0.014)
    }
  }
  f.banner(-5.46, 2.98, -4.765, 0.827, 1.351, 1)
  f.banner(5.41, 3.055, -4.736, 0.846, 1.632, 2)
  f.local(6.77, 0, 0, -Math.PI / 2).banner(1.72, 3.029, 0, 0.873, 1.524, 0)
  f.local(-6.715, 0, 0, Math.PI / 2).banner(-2.732, 3.081, 0, 0.88, 1.544, 1)
  const entry = f.local(0.6, 0, 4.79, Math.PI)
  for (const s of [-1, 1]) {
    entry.block(M.oakDark, s * 0.697, 1.11, 0, 0.161, 2.22, 0.189)
    entry.block(M.oak, s * 0.69, 0.171, 0.039, 0.214, 0.342, 0.156)
    entry.banner(s * 1.35, 2.973, 0, 0.638, 1.565, s === 1 ? 0 : 2)
    for (let j = 0; j < 7; j++) entry.sphere(M.brass, s * 0.693, 0.43 + j * 0.264, 0.101, 0.022)
  }
  entry.block(M.timber, 0, 2.335, 0, 1.754, 0.241, 0.244)
  entry.braid(0, 2.335, 0.14, 1.46, 0.165, 4)
  entry.ring(M.brass, 0, 1.413, -0.067, 0.165, 0.022)
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12
    entry.box(M.brass, 0.223 * Math.sin(a), 1.413 + 0.223 * Math.cos(a), -0.07, 0.019, 0.103, 0.024, 0, 0, -a)
  }
  // A cast brass newel cap, a garland and ties on the stair rail.
  const stair = f.local(5.928, 0, 1.4, -Math.PI / 2)
  for (const y of [0.193, 0.915, 1.035]) stair.block(M.brass, 0, y, 0, 0.152, 0.041, 0.152, 0.006)
  stair.lathe(
    M.brass,
    0,
    1.078,
    0,
    [
      [0.099, 0],
      [0.099, 0.037],
      [0.061, 0.071],
      [0.083, 0.123],
      [0.076, 0.194],
      [0, 0.274],
    ],
    12
  )
  stair.ivy(0, 0.931, 0.085, -1.34, 0.932, 28)
  for (let k = 1; k <= 10; k++) {
    const x = (-(k - 0.3) * 4.8) / 18,
      y = ((k + 1) * 3.5) / 18
    stair.cyl(M.brass, x, y + 0.607, 0, 0.032, 0.033, 0.091, 10)
    stair.sphere(M.oakDark, x, y + 0.429, 0, 0.051, 0.132, 0.051, 8)
  }
  // Keep the lantern higher than eye level as guests come in from the street.
  entry.ivy(-0.813, 2.493, 0.162, 1.575, -0.055, 35)
  entry.ivy(0.814, 2.433, 0.162, 0.056, -0.683, 17)
  for (const side of [-1, 1]) {
    entry.block(M.brass, side * 0.697, 2.288, 0.145, 0.241, 0.072, 0.048)
    entry.sphere(M.brass, side * 0.697, 2.353, 0.157, 0.045)
  }
  for (const x of [-3.958, 4.091]) {
    const frame = f.local(x, 0, -4.809)
    frame.block(M.oakDark, 0, 2.226, 0, 1.553, 0.211, 0.169)
    frame.braid(0, 2.226, 0.112, 1.241, 0.151, 4)
    for (const s of [-1, 1]) {
      frame.block(M.brass, s * 0.621, 2.216, 0.088, 0.057, 0.246, 0.036)
      for (const y of [0.242, 1.827]) frame.block(M.iron, s * 0.565, y, 0.012, 0.162, 0.097, 0.067)
    }
  }
  f.sheet(M.rug, -4.811, 0.008, -0.464, 1.62, 3.144, -0.03, -Math.PI / 2)
  f.sheet(M.rug, 5.368, 0.009, 3.368, 2.98, 2.81, 0.025, -Math.PI / 2)
  f.sheet(M.rug, 4.93, 0.01, -7, 3.2, 2.748, 0.035, -Math.PI / 2)
})
