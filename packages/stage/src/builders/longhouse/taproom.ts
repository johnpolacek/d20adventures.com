import { z } from "zod"
import { TAU, M4 } from "../../kit/geometry"
import { defineBuilder } from "../types"
import { Joinery } from "./craft"

function ale(f: Joinery, x: number, z: number, y = 0, angle = 0) {
  const cup = f.local(x, y, z, angle)
  const { M, rand } = cup
  cup.lathe(
    M.oak,
    0,
    0,
    0,
    [
      [0, 0],
      [0.065, 0],
      [0.068, 0.067],
      [0.059, 0.151],
      [0.055, 0.153],
      [0.051, 0.139],
    ],
    14
  )
  for (const h of [0.017, 0.041, 0.135]) cup.cyl(M.pewter, 0, h, 0, h > 0.1 ? 0.064 : 0.07, h > 0.1 ? 0.063 : 0.07, 0.012, 16)
  cup.sweep(
    M.pewter,
    [
      [0.053, 0.125, 0],
      [0.104, 0.126, 0],
      [0.116, 0.078, 0],
      [0.101, 0.034, 0],
      [0.052, 0.029, 0],
    ],
    0.011
  )
  cup.cyl(M.foam, 0, 0.144, 0, 0.057, 0.053, 0.011)
  for (let i = 0; i < 9; i++) {
    const a = rand(0, TAU)
    cup.sphere(M.foam, 0.042 * Math.cos(a), 0.153, 0.042 * Math.sin(a), 0.018, rand(0.007, 0.017), 0.021, 6)
  }
}
function wine(f: Joinery, x: number, y: number, z: number, h: number, index: number) {
  const { M } = f
  const r = h * 0.139
  const glaze = [M.bottleGreen, M.bottleBrown, M.cobalt, M.bottleGreen, M.pottery][index % 5]
  f.lathe(
    glaze,
    x,
    y,
    z,
    [
      [0, 0],
      [r * 0.94, 0.003],
      [r, h * 0.13],
      [r, h * 0.58],
      [r * 0.91, h * 0.674],
      [r * 0.4, h * 0.77],
      [r * 0.35, h * 0.93],
      [r * 0.49, h * 0.94],
      [r * 0.48, h],
      [0, h],
    ],
    12
  )
  f.cyl(M.honey, x, y + h, z, r * 0.32, r * 0.29, 0.015, 7)
  if (index % 3 !== 1) f.cyl(index % 3 ? M.wineRed : M.brass, x, y + h * 0.261, z, r * 1.014, r * 1.014, h * 0.223, 12)
}
function supper(f: Joinery, x: number, z: number) {
  const { M, rand } = f
  f.lathe(
    M.pottery,
    x,
    0,
    z,
    [
      [0.067, 0],
      [0.103, 0.023],
      [0.135, 0.092],
      [0.141, 0.096],
      [0.14, 0.103],
      [0.132, 0.104],
      [0.114, 0.076],
      [0, 0.074],
    ],
    16
  )
  f.cyl(M.stew, x, 0.071, z, 0.111, 0.119, 0.014)
  for (let j = 0; j < 16; j++) {
    const a = rand(0, TAU),
      r = rand(0.011, 0.095)
    f.box([M.leaf, M.roast, M.bread, M.cheese][j % 4], x + r * Math.cos(a), 0.085, z + r * Math.sin(a), rand(0.013, 0.026), rand(0.007, 0.024), 0.022, a)
  }
  f.line(M.pewter, [x + 0.043, 0.09, z], [x + 0.178, 0.159, z - 0.022], 0.006)
  f.ring(M.brass, x, 0.096, z, 0.14, 0.004, Math.PI / 2)
}
function apples(f: Joinery, x: number, z: number) {
  const { M } = f
  f.lathe(
    M.oakDark,
    x,
    0,
    z,
    [
      [0, 0],
      [0.08, 0],
      [0.163, 0.071],
      [0.161, 0.084],
      [0.143, 0.08],
      [0.101, 0.059],
      [0, 0.036],
    ],
    18
  )
  for (let j = 0; j < 7; j++) {
    const a = (j * TAU) / 6,
      d = j === 6 ? 0 : 0.088
    const u = x + d * Math.cos(a),
      v = z + d * Math.sin(a),
      h = j === 6 ? 0.152 : 0.104
    f.sphere(j % 3 ? M.berry : M.cheese, u, h, v, 0.048, 0.043, 0.047, 9)
    f.line(M.timber, [u, h + 0.025, v], [u + 0.007, h + 0.059, v], 0.004)
    f.sphere(M.leaf, u + 0.023, h + 0.046, v, 0.022, 0.005, 0.013, 6)
  }
}
function bakery(f: Joinery, x: number, z: number) {
  const { M } = f
  f.cyl(M.oakDark, x, 0.001, z, 0.208, 0.215, 0.019, 24)
  f.sphere(M.crust, x, 0.064, z, 0.167, 0.072, 0.105, 16)
  for (const d of [-0.082, 0, 0.082]) f.sphere(M.bread, x + d, d === 0 ? 0.129 : 0.119, z, 0.012, 0.01, 0.064, 8)
}
function dice(f: Joinery, x: number, z: number) {
  for (let i = 0; i < 3; i++) {
    const die = f.local(x + i * 0.051, 0, z + Math.sin(i * 4) * 0.045, i * 2.7)
    die.block(f.M.wax, 0, 0.019, 0, 0.037, 0.037, 0.037, 0.003)
    for (let j = 0; j <= i; j++) die.cyl(f.M.soot, (j - i * 0.5) * 0.01, 0.037, (j - i * 0.5) * 0.01, 0.003, 0.003, 0.001, 7)
  }
}

export const oakTap = defineBuilder(z.object({}).strict(), (ctx) => {
  const f = new Joinery(ctx),
    { M, rand } = ctx
  // Keep the gap into the kitchen west of the counter.
  const left = -5.8 / 2 + 0.85, right = 5.8 / 2
  const center = (left + right) / 2
  ctx.footprint(center, -0.25, (right - left) / 2 + 0.06, 0.38, 0, 1.08)
  ctx.footprint(0, -1.7, 2.9, 0.27, 0, undefined, 2.88)
  const counter = f.local(center, 0, 0)
  counter.block(M.timber, 0, 0.502, -0.313, 4.96, 1, 0.558)
  for (let i = 0; i < 5; i++) {
    const section = counter.local((i - 2) * 0.968, 0, 0)
    section.block(M.panel, 0, 0.489, -0.019, 0.881, 0.667, 0.058)
    for (const s of [-1, 1]) {
      section.block(M.oakDark, s * 0.399, 0.506, 0.013, 0.047, 0.659, 0.045)
      section.block(M.oakDark, 0, 0.506 + s * 0.316, 0.013, 0.817, 0.045, 0.05)
    }
    for (const d of [-1, 1]) section.block(M.honey, d * 0.111, 0.502, 0.029, 0.027, 0.33, 0.037, 0.004, d * 0.756)
    section.ring(M.brass, 0, 0.51, 0.041, 0.08, 0.009)
    section.sphere(M.brass, 0, 0.51, 0.044, 0.045, 0.045, 0.021, 9)
    section.line(M.iron, [0, 0.162, 0], [0, 0.184, 0.18], 0.019)
  }
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.968
    counter.lathe(
      M.oakDark,
      x,
      0.073,
      0.021,
      [
        [0.092, 0],
        [0.092, 0.107],
        [0.062, 0.126],
        [0.056, 0.31],
        [0.071, 0.612],
        [0.093, 0.68],
        [0.072, 0.721],
        [0.111, 0.83],
        [0.1, 0.924],
      ],
      10
    )
    for (const y of [0.205, 0.776, 0.915]) counter.cyl(M.brass, x, y, 0.021, 0.084, 0.083, 0.019, 12)
  }
  counter.line(M.brass, [-2.423, 0.184, 0.183], [2.423, 0.184, 0.183], 0.022)
  counter.block(M.oak, 0, 0.894, 0.024, 4.973, 0.108, 0.065)
  counter.braid(0, 0.899, 0.066, 4.853, 0.085, 15)
  counter.block(M.oak, 0, 1.026, -0.232, 5.076, 0.108, 0.817, 0.02)
  counter.box(M.brass, 0, 1.038, 0.178, 5.031, 0.009, 0.009)
  const top = counter.local(0, 1.08, -0.174)
  for (const x of [-2.31, -2.19, 2.26, 2.109]) top.candle(x, 0, -0.068, rand(0.096, 0.246), 0.048)
  for (const x of [-1.44, -0.77, 0.288, 1.17, 1.41]) ale(top, x, 0.054, 0, x * 3)
  apples(top, 0.77, -0.05)
  bakery(top, -0.212, -0.047)
  for (let i = 0; i < 3; i++) wine(top, -2.03 + i * 0.132, 0, -0.123, rand(0.26, 0.38), i)
  supper(top, 1.813, -0.115)
  const rack = f.local(0, 0, -1.93)
  rack.box(M.panel, 0, 0.446, 0.246, 5.794, 0.89, 0.499)
  rack.block(M.oak, 0, 0.939, 0.242, 5.854, 0.105, 0.575)
  rack.box(M.timber, 0, 1.818, 0.012, 5.794, 1.746, 0.068)
  rack.block(M.oakDark, 0, 2.779, 0.174, 5.984, 0.22, 0.463)
  rack.block(M.oak, 0, 2.918, 0.171, 6.117, 0.079, 0.508)
  rack.braid(0, 2.791, 0.416, 5.682, 0.165, 14)
  for (let i = 0; i <= 5; i++) {
    const x = (i - 2.5) * 1.14
    rack.block(M.oakDark, x, 1.826, 0.253, 0.112, 1.694, 0.223)
    for (let h of [1.094, 2.472, 2.58]) rack.block(M.brass, x, h, 0.255, 0.131, 0.033, 0.247, 0.005)
    rack.ivy(x - 0.012, 2.956, 0.454, rand(-0.152, 0.192), rand(-0.513, -0.282), 10)
  }
  for (let i = 0; i < 5; i++) {
    const bay = rack.local((i - 2) * 1.14, 0, 0)
    for (const s of [-1, 1])
      bay.shape(
        M.timber,
        [
          [s * 0.527, 2.302],
          [s * 0.421, 2.48],
          [s * 0.287, 2.575],
          [0, 2.648],
          [0, 2.7],
          [s * 0.531, 2.7],
        ],
        0.056,
        M4(0, 0, 0.279),
        0.006
      )
    const y0 = i % 2 === 0 ? 1.763 : 1.482
    const shelves = i % 2 === 0 ? [y0, 2.194] : [0.994, y0, 1.972, 2.391]
    for (const [row, y] of shelves.entries()) {
      bay.block(M.oak, 0, y - 0.027, 0.18, 1.057, 0.05, 0.33, 0.008)
      if (y > 2.32) {
        bay.ivy(-0.47, y, 0.374, 1.01, -0.018, 22)
        continue
      }
      for (let j = 0; j < 7; j++) {
        const x = (j - 3) * 0.132
        if (j === 2 && row === 0) bay.candle(x, y, 0.229, 0.168, 0.043)
        else if ((j === 4 && row === 1) || (j === 1 && row === 0)) ale(bay, x, 0.21, y, Math.PI / 2)
        else wine(bay, x, y, rand(0.126, 0.232), rand(0.232, 0.374), i + j + row)
      }
    }
    if (i % 2 === 0) {
      bay.block(M.timber, 0, 1.056, 0.246, 0.833, 0.122, 0.485)
      const cask = bay.local(0, 1.393, 0.279, 0, Math.PI / 2)
      cask.lathe(
        M.barrel,
        0,
        -0.197,
        0,
        [
          [0.281, 0],
          [0.318, 0.136],
          [0.32, 0.28],
          [0.288, 0.485],
          [0, 0.485],
        ],
        24
      )
      for (const z of [0.014, 0.253]) cask.cyl(M.iron, 0, z, 0, 0.326, 0.325, 0.045, 24)
      bay.ring(M.brass, 0, 1.393, 0.571, 0.247, 0.013)
      bay.line(M.brass, [0, 1.316, 0.561], [0, 1.316, 0.753], 0.029)
      bay.line(M.brass, [0, 1.409, 0.716], [0, 1.23, 0.716], 0.022)
      bay.sphere(M.brass, 0, 1.405, 0.716, 0.035)
    }
  }
})

export const houseSupper = defineBuilder(z.object({}).strict(), (ctx) => {
  const f = new Joinery(ctx),
    { M } = ctx
  // Bram's first tray is on the house.
  const party = f.local(5.825, 0.76, 3.269)
  party.cyl(M.oakDark, 0, 0.001, 0, 0.287, 0.29, 0.029, 32)
  party.ring(M.brass, 0, 0.029, 0, 0.283, 0.008, Math.PI / 2)
  for (const x of [-0.119, 0.119]) for (const z of [-0.105, 0.105]) ale(party, x, z, 0.031, x < 0 ? Math.PI : 0)
  party.candle(0.287, 0, 0.224, 0.122, 0.038)
  party.candle(0.321, 0, 0.129, 0.076, 0.032)
  bakery(party, -0.935, -0.194)

  supper(party, -0.545, -0.184)
  dice(party, -0.98, 0.237)
  const corner = f.local(-5.4, 0.76, -4)
  ale(corner, -0.332, 0.028, 0, 1.7)
  ale(corner, 0.236, -0.171)
  corner.candle(0.401, 0, 0.158, 0.099, 0.029)
  dice(corner, -0.174, -0.081)
  for (let i = 0; i < 19; i++) corner.cyl(M.brass, 0.11 + 0.108 * Math.sin(i * 23), (i % 6) * 0.003, 0.112 + 0.073 * Math.cos(i * 23), 0.018, 0.018, 0.004, 10)
  const long = f.local(-2.6, 0.76, 0.4)
  for (const x of [-0.98, -0.48, 0.47, 0.962]) {
    ale(long, x, 0.194)
    supper(long, x, -0.169)
  }
  bakery(long, -0.028, 0.13)
  long.candle(0.032, 0, -0.221, 0.192)
  for (const [x, z] of [
    [0.8, 1.8],
    [-2.6, 3.4],
  ]) {
    const table = f.local(x, 0.76, z)
    apples(table, -0.047, -0.055)
    for (const a of [0.47, 2.45, 4.53]) ale(table, 0.347 * Math.sin(a), 0.347 * Math.cos(a), 0, a)
    table.candle(-0.282, 0.002, 0.131, 0.164, 0.04)
    supper(table, 0.244, -0.213)
  }
  for (const [x, z] of [
    [3.4, -1.4],
    [-1.2, -1.6],
  ]) {
    ale(f, x - 0.161, z, 1.05)
    ale(f, x + 0.115, z - 0.122, 1.05, 2.32)
    dice(f.local(0, 1.05, 0), x + 0.037, z + 0.138)
  }
  // The quiet room. A shipping chart, tally books and a sealed roll left at supper.
  const room = f.local(5, 0.76, -7)
  room.sheet(M.chart, 0, 0.005, 0, 0.826, 0.527, 0.139, -Math.PI / 2)
  for (const x of [-0.727, 0.659]) {
    ale(room, x, -0.172)
    room.candle(x, 0, 0.111, 0.223, 0.052)
    room.candle(x + 0.098, 0, 0.166, 0.104, 0.033)
  }
  room.line(M.cloth, [-0.5, 0.042, 0.289], [0.127, 0.042, 0.364], 0.041)
  room.sphere(M.berry, -0.194, 0.09, 0.331, 0.036, 0.009, 0.034)
  for (const [x, z] of [
    [0.227, 0.074],
    [0.04, 0.152],
    [-0.238, -0.092],
  ])
    room.lathe(
      M.brass,
      x,
      0.006,
      z,
      [
        [0.04, 0],
        [0.04, 0.017],
        [0.02, 0.021],
        [0.014, 0.056],
        [0.026, 0.078],
        [0, 0.093],
      ],
      12
    )
  const back = f.local(6.809, 0, -6.961, -Math.PI / 2)
  back.box(M.timber, 0, 1.716, 0, 2.193, 1.621, 0.109)
  for (const y of [0.99, 1.464, 1.943, 2.42]) back.block(M.oak, 0, y, 0.117, 2.223, 0.076, 0.314)
  for (const x of [-1.06, 1.06]) back.box(M.oakDark, x, 1.677, 0.13, 0.09, 1.451, 0.279)
  for (let j = 0; j < 3; j++) {
    const h = 1.028 + j * 0.477
    for (let k = 0; k < 16; k++) {
      const x = -0.956 + k * 0.127
      if (j === 1 ? k < 6 : k > 9) {
        wine(back, x, h, 0.142, ctx.rand(0.234, 0.34), k + j)
        continue
      }
      const size = ctx.rand(0.221, 0.389)
      back.block([M.timber, M.moss, M.oakDark, M.wineRed][Math.floor(ctx.rand(0, 3.99))], x, h + size / 2, 0.119, 0.119, size, 0.21, 0.009)
      for (let i of [0.048, size - 0.063]) back.box(M.brass, x, h + i, 0.228, 0.118, 0.011, 0.009)
    }
  }
  back.ivy(0.863, 2.494, 0.328, -0.527, -0.054, 12)
  back.ivy(1.003, 2.465, 0.327, 0.012, -0.581, 14)
  f.local(4.844, 0, -8.447).banner(0, 2.594, 0, 0.956, 1.351, 2)
})
