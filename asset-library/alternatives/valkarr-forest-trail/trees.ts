import type { Footprint } from "@d20/stage/builders/types"
import { TAU, type Vec3 } from "@d20/stage/kit/geometry"
import { createRand, hashSeed } from "@d20/stage/kit/rng"
import type { Point, Surface, Tint } from "./mesh"
import { height, trail } from "./terrain"

const { sin, cos, abs, hypot } = Math

// The leading boughs start on existing trees. The lower sweep of the two southern sentinels
// crosses the return trail above head height. Keep the larger clearing open for the low reveal.
const arches: Point[][] = [
  [
    [6.5, 3.3, 22, 0.83],
    [5.62, 4.14, 21.8, 0.68],
    [4.4, 4.53, 21.6, 0.57],
    [3.21, 5.13, 21.1, 0.4],
    [1.7, 5.28, 20.1, 0.32],
    [0.25, 5.9, 20, 0.19],
    [-1.5, 6.51, 21, 0.02],
  ],
  [
    [-6.5, 2.91, 18, 0.72],
    [-5.76, 3.54, 18.2, 0.52],
    [-4.43, 3.85, 18.3, 0.35],
    [-3.47, 4.24, 18.7, 0.32],
    [-2.51, 4.37, 18.55, 0.24],
    [-1.2, 5.35, 19, 0.15],
    [1.3, 6.5, 20, 0.035],
  ],
  [
    [-7.4, 2.8, -2.8, 1.09],
    [-6.4, 4.46, -2.35, 0.8],
    [-4.85, 5.14, -1.8, 0.62],
    [-2.6, 5.45, -1.5, 0.46],
    [-1.08, 6.29, -1.6, 0.33],
    [0.4, 6.65, -2, 0.23],
    [3.8, 8.35, -3, 0.06],
  ],
  [
    [6, 3.9, 5.9, 0.66],
    [5.62, 4.85, 5.25, 0.55],
    [4.35, 5.26, 4.6, 0.4],
    [2.85, 6.24, 4.5, 0.34],
    [1.7, 6.34, 4, 0.25],
    [-1.5, 8, 3, 0.05],
  ],
  [
    [9.5, 3.85, -14, 0.75],
    [8.34, 4.87, -14.5, 0.63],
    [6.6, 5.1, -15.1, 0.41],
    [4.6, 6.27, -14.8, 0.31],
    [3.3, 6.42, -14, 0.27],
    [-1.85, 8.35, -13, 0.025],
  ],
]
export function grove(wood: Surface, leaf: Surface, solid: Footprint[]) {
  const rand = createRand(44)
  for (const arch of arches) {
    wood.limb(arch, 16, 32, undefined, 0.13)
    for (let j = 1; j < arch.length - 1; j++) {
      const [x, y, z, r] = arch[j]
      const d = rand(-1.2, 1.2)
      wood.limb(
        [
          [x, y, z, r * 0.56],
          [x + d, y + 0.59, z - 0.46, r * 0.34],
          [x + d * 1.7, y + 0.66, z - 1.03, r * 0.23],
          [x + d * 3, y + 1.66, z - 2.3, 0.01],
        ],
        8,
        10
      )
      for (let i = 0; i < 4; i++) {
        leaf.spray(2, [x + rand(-1, 1), y + rand(0.1, 0.67), z + rand(-1, 1)], rand(1.9, 3.5), rand(1.24, 2.3), rand(0, TAU), rand(-1.2, 1.2), rand(0.6, 1.6))
      }
      if (rand() < 0.85) leaf.spray(1, [x, y - rand(0.76, 1.76), z], rand(0.6, 1.56), 1.95, rand(-0.85, 0.85), rand(-0.22, 0.22), 1)
    }
  }
  for (const f of solid) {
    if (f.kind !== "circle" || !f.height || f.height < 7) continue
    const { x, z, height: h } = f
    const d = hypot(x, z * 0.68)
    if (d > 69) continue
    const rng = createRand(hashSeed(347, x, z))
    const hero = arches.some((a) => a[0][0] === x && a[0][2] === z)
    const near = d < 23
    const rad = hero ? Math.max(0.96, f.r) : f.r * rng(0.68, 1.28)
    const tint: Tint = x === -5.5 ? [2.5, 2.45, 2.4] : [1, 1, 1]
    const base = height(x, z)
    const phase = rng(0, TAU)
    function spine(y: number): Vec3 {
      const k = Math.min(y * 0.19, 1)
      return [x + k * (1.21 * sin(y * 0.55 + phase) + 0.12 * y * cos(phase)), base + y, z + k * (0.87 * cos(y * 0.74 + phase) + 0.14 * y * sin(phase))]
    }
    const path: Point[] = [
      [x, base - 0.33, z, rad * 1.6],
      [x, base + 0.36, z, rad * 1.3],
      [...spine(1.41), rad * 0.97],
      [...spine(3), rad * 0.82],
      [...spine(h * 0.43), rad * 0.71],
      [...spine(h * 0.72), rad * 0.49],
      [...spine(h), 0.09],
    ]
    // Root each branch in the rendered sweep. The bowed trunk interpolates
    // between stations and can miss the analytic spine by more than its radius.
    const centres: Vec3[] = []
    wood.limb(path, hero ? 35 : near ? 18 : 9, hero ? 32 : near ? 20 : 13, tint, near ? 0.125 : 0.06, { centres })
    function joint(y: number): Vec3 {
      const end = centres.findIndex((p) => p[1] >= y)
      if (end < 1) return centres.at(-1)!
      const a = centres[end - 1],
        b = centres[end]
      const t = (y - a[1]) / (b[1] - a[1])
      return [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]
    }
    if (near)
      for (let i = 0; i < (hero ? 13 : 6); i++) {
        const a = i * 2.4 + phase,
          len = rad * rng(1.95, hero ? 3.9 : 2.9)
        const at = (s: number, dy: number, w: number): Point => {
          const t = a + 0.22 * sin(s * 6 + phase),
            xx = x + cos(t) * s * len,
            zz = z + sin(t) * s * len
          return [xx, height(xx, zz) + dy * rad, zz, w * rad]
        }
        const p = at(0.18, 1.89, 0.25)
        wood.limb([p, at(0.31, 1.01, 0.41), at(0.43, 0.46, 0.39), at(0.66, 0.16, 0.21), at(0.83, 0.12, 0.13), at(1, -0.13, 0.04)], hero ? 11 : 6, hero ? 15 : 6, tint, 0.11)
        if (hero) {
          const q = at(0.61, 0.19, 0.1)
          leaf.spray(0, [q[0], q[1] - 0.1, q[2]], rng(0.36, 0.91), rng(0.38, 0.87), a, 0.27, 1)
          wood.limb([[...joint(base + 5), 0.08], at(0.2, 3.3, 0.18), p, at(0.39, 0.48, 0.19), q], 7, 15, tint, 0.08)
        }
      }
    const branches = near ? 10 : 6
    for (let j = 0; j < branches; j++) {
      const a = phase + j * 2.4
      const start = 3.15 + (h * 0.58 * j) / branches + rng(-0.25, 0.45)
      const [tx, ty, tz] = spine(start)
      const len = rng(3.55, 7.3),
        up = rng(1.56, 4.24)
      const branch = (s: number, shift: number, w: number): Point => [tx + cos(a + shift) * len * s, ty + s * up + rng(-0.25, 0.25), tz + sin(a + shift) * len * s, rad * w]
      const knot = branch(0.47, 0.16, 0.28),
        elbow = branch(0.72, 0.04, 0.2),
        end = branch(1, 0.16, 0.021)
      wood.limb([[...joint(ty), rad * 0.53], branch(0.23, 0.05, 0.39), knot, elbow, end], near ? 10 : 6, near ? 14 : 8, tint, 0.075)
      if (near) {
        wood.limb([knot, branch(0.6, 0.33, 0.18), branch(0.76, 0.45, 0.125), branch(1, 0.53, 0.02)], 6, 7, tint)
        if (rng() > 0.5) leaf.spray(1, [elbow[0], elbow[1] - 1.55, elbow[2]], rng(0.8, 2.15), 1.86, rng(0, TAU), 0.27, 0.75)
      }
      for (let i = 0; i < (near ? 5 : 3); i++) {
        const [bx, by, bz] = branch(rng(0.58, 1.12), rng(-0.05, 0.58), 0)
        leaf.spray(2, [bx, by - rng(0.3, 1.15), bz], rng(3.4, 6.45), rng(2.24, 4.3), rng(0, TAU), rng(-2.5, 2.5), rng(0.54, 1.43))
      }
    }
  }
  // Slim, forked coppice grows in the gaps beyond the playable clearing.
  // Vary the heights of the lower forks against the moonlight.
  const saplings = createRand(462)
  for (let i = 0; i < 350; i++) {
    const x = saplings(-54, 54),
      z = saplings(-60, 59)
    if ((abs(x) < 16 && abs(z) < 25) || abs(x - trail(z)) < 3.6) continue
    const h = saplings(6, 17),
      y = height(x, z),
      r = saplings(0.12, 0.59)
    const a = saplings(-0.96, 0.96),
      b = saplings(-1, 1),
      fork = saplings(2.1, 4.7)
    const knot: Point = [x + a, y + fork, z + b, r * 0.74]
    wood.limb(
      [
        [x, y - 0.18, z, r * 1.8],
        [x + a * 0.28, y + fork * 0.42, z + b * 0.24, r],
        knot,
        [x + a * 0.32, y + h * 0.74, z + 2 * b, r * 0.47],
        [x + a * 2, y + h, z + 2.7 * b, 0.02],
      ],
      7,
      12
    )
    for (let j = 0; j < 3; j++) {
      const dx = saplings(-4.1, 4.1),
        dz = saplings(-3, 3)
      wood.limb(
        [knot, [x + a + dx * 0.26, y + fork + 0.8, z + b + dz * 0.67, r * 0.41], [x + dx, y + fork + 1, z + dz, r * 0.28], [x + dx * 1.48, y + fork + 2.4, z + dz, 0.02]],
        6,
        9
      )
      leaf.spray(2, [x + dx, y + fork + 0.2, z + dz], saplings(2.1, 4.65), saplings(2, 4), saplings(0, TAU), 1.7, 0.94)
    }
  }
  // A staggered arcade on the rising trail. These trees grow beyond the last entrance.
  for (const sign of [-1, 1])
    for (const side of [-1, 1])
      for (let j = 0; j < 6; j++) {
        const z = sign * (29 + j * 3.6 + saplings(-1, 1)),
          x = trail(z) + side * saplings(1.94, 5.1)
        const y = height(x, z),
          r = saplings(0.46, 1.11),
          h = saplings(2.48, 4.37)
        const joint: Point = [x + side * 0.73, y + h, z + 0.49, r * 0.61]
        wood.limb(
          [
            [x, y - 0.33, z, r * 1.57],
            [x - side * 0.42, y + 0.73, z - 0.19, r],
            [x + side * 0.21, y + 1.79, z + 0.17, r * 0.82],
            joint,
            [x, y + 6, z + 1.1, r * 0.48],
            [x + side, y + 11, z + 2, 0.12],
          ],
          10,
          21,
          undefined,
          0.14
        )
        for (let k = 0; k < 3; k++) {
          const dz = saplings(-2, 2),
            dx = side * saplings(-0.86, 1.82)
          const twig: Point = [x - (dx + side) * 1.39, y + h + 1.36, z + dz, r * 0.16]
          wood.limb(
            [
              joint,
              [x - dx * 0.37, y + h + 0.38, z + 0.72, r * 0.4],
              [x - dx, y + h + 1.08, z + dz * 0.59, r * 0.31],
              twig,
              [x - dx * 2.48, y + h + 3.26, z + dz * 1.7, 0.016],
            ],
            6,
            13
          )
          leaf.spray(2, [twig[0], twig[1] - 0.82, twig[2]], 3.8, 2.36, saplings(-1, 1), 0.72, 1)
        }
      }
  // The old wood trails lichen and leafy garlands just below the vault.
  for (const arch of arches)
    for (let j = 0; j < arch.length - 2; j++) {
      const [x, y, z, r] = arch[j],
        next = arch[j + 1]
      for (let k = 0; k < 3; k++) {
        const t = k / 3,
          a = x + (next[0] - x) * t,
          b = y + (next[1] - y) * t,
          c = z + (next[2] - z) * t - r * 0.42
        const l = rand(0.53, Math.min(2.23, b - 1.9))
        leaf.spray(1, [a, b - l, c], rand(0.39, 1.15), l + 0.17, rand(-0.66, 0.66), 0.13, rand(1.12, 2.54))
        leaf.spray(2, [a - 0.25, b - r * 0.66, c - 0.23], rand(1.06, 2.06), 0.89, rand(-0.97, 0.97), 0.37, 1.39)
      }
    }
  // The crack in the opening comes from just inside the tree line.
  wood.limb(
    [
      [7.42, 0.02, -7.56, 0.059],
      [7.92, 0.074, -7.48, 0.049],
      [8.13, 0.061, -7.55, 0.04],
    ],
    7,
    5
  )
  wood.limb(
    [
      [8.17, 0.073, -7.59, 0.044],
      [8.44, 0.053, -7.75, 0.033],
      [8.68, 0.021, -8.22, 0.009],
    ],
    7,
    6
  )
  wood.limb(
    [
      [8.4, 0.051, -7.74, 0.021],
      [8.72, 0.062, -7.69, 0.012],
      [8.91, 0.016, -7.87, 0.002],
    ],
    5,
    4
  )
  // A windfall, six metres end to end on the original bearing.
  const a = (28 * Math.PI) / 180
  const log = (t: number, y: number, r: number): Point => [5.8 + t * cos(a), y, 8.2 - t * sin(a), r]
  wood.limb([log(-3, 0.41, 0.38), log(-1, 0.45, 0.46), log(1, 0.39, 0.44), log(3, 0.37, 0.32)], 22, 15, undefined, 0.08, { broken: true })
  wood.limb([log(-0.71, 0.55, 0.18), log(-0.91, 1, 0.13), log(-0.82, 1.32, 0.04)], 9, 7, undefined, 0.1, { broken: true })
  for (let j = 0; j < 8; j++) {
    const [x, y, z] = log(rand(-3, 3), 0.64, 0)
    leaf.spray(0, [x, y, z], rand(0.41, 0.92), rand(0.21, 0.41), rand(0, TAU), 0.4, 0.83)
  }
}

// Grounded stands beyond the traversable trail. Each has its own depth, curvature and
// parallax. The approach from home and the northbound trail both remain clear.
export function distance(surface: Surface) {
  const rand = createRand(380)
  function clump(x: number, z: number, a: number, width: number, h: number) {
    const flip = rand() < 0.5
    for (let j = 0; j <= 9; j++) {
      const u = j / 9,
        t = (u - 0.5) * width
      const d = Math.sin(Math.PI * u) * 1.45
      const xx = x + t * cos(a) - d * sin(a),
        zz = z + t * sin(a) + d * cos(a)
      const y = height(xx, zz) - h * 0.18
      const i = surface.point(xx, y, zz, flip ? 1 - u : u, 0)
      surface.point(xx, y + h, zz, flip ? 1 - u : u, 1)
      if (j) surface.quad(i - 2, i, i - 1, i + 1)
    }
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 19; j++) {
      clump(side * rand(18, 39), rand(-45, 54), Math.PI / 2 + rand(-0.42, 0.42), rand(13, 27), rand(9, 19))
      clump(rand(-25, 25), side * rand(44, 65), rand(-0.29, 0.29), rand(13, 26), rand(8, 18))
    }
    clump(side * 10, 31, 0.16 * side, 13, 9.5)
    clump(side * 11, -22, -0.21 * side, 14, 10.5)
  }
}

// Long fingers of wood spiral out from the trunk and braid back into its roots.
// Each hanging runner has pairs of folded leaves along a bowed stem.
export function elders(wood: Surface, litter: Surface, leaf: Surface) {
  const rng = createRand(4297)
  function runner(x: number, y: number, z: number, h: number) {
    const phase = rng(0, TAU)
    const stem: Point[] = []
    for (let j = 0; j <= 14; j++) {
      const t = j / 14,
        px = x + 0.096 * sin(t * 6 + phase),
        py = y - t * h,
        pz = z + 0.094 * cos(t * 5)
      stem.push([px, py, pz, 0.013 * (1 - 0.92 * t)])
      if (j === 0) continue
      const a = phase + j * 2.8,
        dx = cos(a),
        dz = sin(a),
        l = rng(0.17, 0.31) * (1 - 0.46 * t)
      // Stagger the shoulders and crease the blade around the central vein.
      let prev = 0
      for (let k = 0; k <= 5; k++) {
        const u = k / 5,
          width = (j % 3 === 0 ? [0.03, 0.18, 0.31, 0.29, 0.18, 0.02] : [0.045, 0.36, 0.42, 0.31, 0.17, 0.008])[k] * (0.81 + 0.21 * sin(phase + j))
        const end = l * u
        const xx = px + dx * end * 0.71,
          zz = pz + dz * end * 0.71,
          yy = py - end * (0.27 + u * 0.38 + sin(j) * 0.21)
        const c: Tint = [0.018, 0.073, 0.037],
          edge: Tint = [0.052, 0.179, 0.112]
        const i = litter.point(xx - dz * l * width, yy + l * 0.06, zz + dx * l * width, u, 0, c)
        litter.point(xx, yy + 0.16 * end, zz, u, 0.5, edge)
        litter.point(xx + dz * l * width, yy - l * 0.1, zz - dx * l * width, u, 1, c)
        if (k) {
          litter.quad(prev, prev + 1, i, i + 1)
          litter.quad(prev + 1, prev + 2, i + 1, i + 2)
        }
        prev = i
      }
    }
    wood.limb(stem, 4, 0)
  }
  for (const arch of arches) {
    const [x, , z, r] = arch[0]
    const size = x === -7.4 ? 0.82 : Math.max(r, 0.96)
    const angle = Math.atan2(-z, -x)
    for (let i = 0; i < 13; i++) {
      const a = angle + rng(-1.68, 1.68)
      const offset = rng(0.78, 1.28)
      const ridge: Point[] = []
      for (let j = 0; j <= 10; j++) {
        const t = j / 10,
          b = a + sin(4 * t) * 0.36 + t * 0.54
        const distance = size * (offset + 0.31 * sin(t * 9) + 2.98 * t ** 5)
        const px = x + cos(b) * distance,
          pz = z + sin(b) * distance
        const yy = height(px, pz) + 5.1 * (1 - t) ** 1.59 - 0.12
        ridge.push([px, yy, pz, 0.027 + 0.212 * sin(Math.PI * t)])
        if (j === 2 || j === 3) runner(px, yy + 0.26, pz, rng(0.59, 1.92))
        if (j === 6) leaf.spray(0, [px, yy, pz], 0.88, 0.57, a, 0.19, 0.98)
      }
      wood.limb(ridge, 12, 25, [1.09, 1.16, 1.21], 0.196)
      // Secondary flutes travel with the buttress before diving under the leaf mould.
      for (const sign of [-1, 1]) {
        const strand = ridge.map(([u, v, w, r], j): Point => {
          const phase = a + sign * 1.27 + 0.82 * sin(j * 0.95)
          return [u + r * cos(phase), v + r * 0.52, w + r * sin(phase), r * 0.43]
        })
        wood.limb(strand, 6, 18, [1, 1.26, 1.31], 0.14)
      }
    }
    for (let j = 1; j < 5; j++) {
      const [u, v, w] = arch[j]
      for (let k = 0; k < 4; k++) runner(u + rng(-0.45, 0.45), v, w + rng(-0.28, 0.28), rng(0.74, Math.min(v - 2, 2.59)))
    }
    for (let j = 0; j < 7; j++) {
      const a = angle + sin(j * 2.5) * 1.14
      const px = x + cos(a) * 1.15,
        pz = z + sin(a) * 1.15
      leaf.spray(1, [px, 1.2 + sin(j) * 0.7, pz], 0.93, 2.7, a + 1.55, 0.07, 1.09)
    }
    const arm = arch.map(([px, py, pz, w], j): Point => [px, py + 0.56 * w * sin(j * 2), pz - w * 0.79, w * 0.42])
    wood.limb(arm, 10, 24, [0.82, 0.78, 0.74], 0.17)
  }
}
