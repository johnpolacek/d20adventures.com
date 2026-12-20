import * as THREE from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import { z } from "zod"
import { Batch, beam, box, cyl, G, lathe, M4, shape, type Sink } from "../kit/geometry"
import { lantern } from "./market"
import { defineBuilder } from "./types"

// The grille blocks walking across the full room. Like a cage, its spaced rods
// do not form an opaque wall in the camera grid. Keep the posts and lock solid.
export const cellBars = defineBuilder(z.object({ fitted: z.boolean().default(false) }).strict(), ({ b, M, rand, footprint }, { fitted }) => {
  if (fitted) for (let i = 0; i < 430; i++) {
    const x = (i % 2 ? 1 : -1) * (3.42 - rand(0, 1.22) ** 2)
    const z = rand(0.08, 5.65)
    beam(b, i % 4 ? M.straw : M.rush, [x, 0.005, z], [x + rand(-0.15, 0.15), rand(0.005, 0.026), z + rand(-0.21, 0.21)], 0.004, 3, 0.002)
  }
  const rods: Sink = { add: (g, m, frame, opts) => b.add(g, m, frame, { ...opts, skipSight: true }) }
  footprint(0, 0, 3.6, 0.075, 0, 3.45)
  const rivet = (x: number, y: number, z: number) =>
    b.add(G("watchStud", () => new THREE.SphereGeometry(1, 8, 6)), M.steel, M4(x, y, z, 0, 0.023, 0.023, 0.012))
  for (const x of [-1.6, -0.1]) {
    box(b, M.iron, x, 1.72, 0, 0.11, 3.44, 0.14)
    for (const y of [0.12, 2.52, 3.24]) box(b, M.steel, x, y, 0, 0.14, 0.11, 0.17)
  }
  for (const [left, right, n, door] of [[-3.6, -1.6, 9, false], [-1.6, -0.1, 6, true], [-0.1, 3.6, 16, false]] as const) {
    const mid = (left + right) / 2
    const width = right - left
    for (const y of [0.1, 0.74, 2.32, 3.25]) {
      box(b, M.iron, mid, y, 0, width - (door ? 0.15 : 0), 0.086, 0.082)
      for (let i = 1; i < n; i++) {
        const x = left + width * i / n
        if (y === 0.1) cyl(rods, M.iron, x, door ? 0.09 : 0, 0, 0.026, 0.025, door ? 2.23 : 3.44, 16)
        if (door && y === 2.32) cyl(rods, M.iron, x, 2.38, 0, 0.026, 0.026, 1.06, 16)
        box(rods, M.steel, x, y, 0, 0.069, 0.112, 0.096)
        rivet(x, y, 0.048)
      }
    }
  }
  for (const x of [-1.48, -0.22]) box(b, M.iron, x, 1.21, 0, 0.08, 2.31, 0.09)
  for (const y of [0.39, 1.98]) {
    cyl(b, M.steel, -1.55, y - 0.12, 0.09, 0.048, 0.048, 0.24, 12)
    box(b, M.iron, -1.33, y, 0.052, 0.48, 0.079, 0.034)
    for (const x of [-1.46, -1.33, -1.16]) rivet(x, y, 0.069)
  }
  // Chamfered keeper, raised escutcheon, brass plug and warded keyway.
  box(b, M.iron, -0.32, 1.09, 0, 0.4, 0.37, 0.13)
  box(b, M.steel, -0.15, 1.09, 0, 0.32, 0.064, 0.09)
  shape(b, M.brass, [[-0.14, -0.12], [-0.1, -0.16], [0.1, -0.16], [0.14, -0.12],
    [0.14, 0.12], [0.1, 0.16], [-0.1, 0.16], [-0.14, 0.12]], 0.022, M4(-0.32, 1.09, 0.065), 0.007)
  for (const x of [-0.423, -0.217]) for (const y of [0.98, 1.2]) rivet(x, y, 0.092)
  for (const [r, z, mat] of [[0.09, 0.098, M.bronze], [0.073, 0.109, M.brass], [0.022, 0.118, M.void]] as const)
    beam(b, mat, [-0.32, 1.1, z - 0.018], [-0.32, 1.1, z], r, 24)
  box(b, M.void, -0.32, 1.074, 0.114, 0.023, 0.052, 0.009)
  if (fitted) {
    b.add(G("lockCollar", () => new THREE.TorusGeometry(0.072, 0.008, 8, 32)), M.brass, M4(-0.32, 1.1, 0.111))
    for (const x of [-0.423, -0.217]) for (const y of [0.98, 1.2])
      b.add(G("lockWasher", () => new THREE.TorusGeometry(0.022, 0.004, 6, 16)), M.bronze, M4(x, y, 0.094))
  }
})

// A compressed mattress below the rushes keeps the iron invisible between strands.
export const strawPallet = defineBuilder(z.object({ tied: z.boolean().default(false) }).strict(), ({ b, M, rand, anchor }, { tied }) => {
  anchor("flammable", 0, .22, 0)
  const roll = G("rushRoll", () => new THREE.SphereGeometry(1, 18, 10))
  box(b, M.sacking, 0, 0.072, 0, 1.01, 0.143, 1.97)
  for (let i = -5; i <= 5; i++)
    b.add(roll, M.sacking, M4(0, 0.11, i * 0.18, rand(-0.04, 0.04), 0.59, rand(0.08, 0.12), 0.18))
  for (let i = 0; i < 1600; i++) {
    const x = rand(-0.55, 0.55)
    const z = rand(-0.96, 0.96)
    const y = 0.13 + Math.sqrt(1 - (x / 0.56) ** 2) * rand(0.06, 0.11)
    const dx = rand(-0.11, 0.11)
    const dz = rand(0.035, 0.185)
    const floor = i < 135
    const px = floor ? x * 1.48 : x
    const py = floor ? rand(0.004, 0.012) : y
    beam(b, i % 3 ? M.straw : M.rush, [px - dx, py, z - dz], [px + dx, py + rand(-0.004, 0.018), z + dz], rand(0.003, 0.008), 3, 0.002)
  }
  if (tied) {
    const bolster = G("bolster", () => new RoundedBoxGeometry(0.87, 0.21, 0.34, 3, 0.092))
    b.add(bolster, M.sacking, M4(0, 0.28, 0.8, 0.07, 1, 1, 1, -0.09))
    for (const x of [-0.31, 0.31])
      b.add(G("binding", () => new THREE.TorusGeometry(0.14, 0.009, 6, 24)), M.rush, M4(x, 0.28, 0.8 - 0.07 * x, Math.PI / 2, 1.3, 0.88, 1))
  } else b.add(roll, M.sacking, M4(0, 0.25, 0.8, 0.07, 0.46, 0.13, 0.17))
})

// Keep the chain and lantern in one moving group under the ceiling beam.
export const tallowLantern = defineBuilder(z.object({ glazed: z.boolean().default(false) }).strict(), ({ addObject, M }, { glazed }) => {
  const pivot = new THREE.Group()
  pivot.name = "watchhouse-lantern"
  const b = new Batch()
  if (glazed) {
    lathe(b, M.iron, 0, -0.69, 0, [[0.16, 0], [0.16, 0.019], [0.13, 0.03], [0.072, 0.123], [0.037, 0.14], [0.037, 0.18], [0.001, 0.18]], 8)
    cyl(b, M.brass, 0, -0.68, 0, 0.157, 0.159, 0.011, 8)
    cyl(b, M.iron, 0, -0.96, 0, 0.13, 0.14, 0.031, 8)
    cyl(b, M.brass, 0, -0.93, 0, 0.065, 0.049, 0.028, 12)
    cyl(b, M.parchment, 0, -0.908, 0, 0.031, 0.029, 0.082, 16)
    cyl(b, M.void, 0, -0.826, 0, 0.004, 0.003, 0.023, 8)
    lathe(b, M.flame, 0, -0.817, 0, [[0, 0], [0.014, 0.004], [0.021, 0.014], [0.022, 0.025], [0.016, 0.047], [0.009, 0.062], [0, 0.098]], 16)
    box(b, M.pane, 0, -0.808, 0, 0.17, 0.25, 0.17)
  } else lantern(b, M, 0, -0.89, 0)
  for (let i = 0; i < 9; i++)
    b.add(G("watchLink", () => new THREE.TorusGeometry(0.028, 0.007, 6, 14)), M.steel, M4(0, -i * 0.056, 0, i * Math.PI / 2, 1, 1.5, 1))
  for (const x of [-0.088, 0.088]) for (const z of [-0.088, 0.088])
    cyl(b, M.brass, x, -0.93, z, 0.009, 0.009, 0.3, 8)
  lathe(b, M.bronze, 0, -1.04, 0, [[0.001, 0], [0.032, 0.02], [0.019, 0.05], [0.12, 0.09]], 12)
  b.flush(pivot, { cast: false })
  addObject(pivot)
})

// Thin tally strokes on the open ledger. Follow each leaf's shallow incline.
export const watchTallies = defineBuilder(z.object({}).strict(), ({ b, M, rand }) => {
  for (const side of [-1, 1]) {
    const pageX = -0.55 + side * 0.19
    for (let i = 0; i < 5; i++)
      box(b, i % 2 ? M.parchment : M.paperEdge, pageX, 0.952 + i * 0.0038, 0.05,
        rand(0.361, 0.368), 0.0037, rand(0.483, 0.49), rand(-0.009, 0.009), 0, side * 0.06)
    const ink = (x: number, z: number): [number, number, number] => [pageX + x, 0.971 + side * x * Math.tan(0.06), z]
    for (let line = 0; line < 8; line++) {
      const z = -0.125 + line * 0.049
      for (let col = 0; col < 3; col++) {
        const n = Math.floor(rand(1, 7))
        const x = -0.135 + col * 0.097 + rand(-0.006, 0.006)
        for (let i = 0; i < Math.min(n, 4); i++) {
          const start = x + i * 0.013
          beam(b, M.leather, ink(start, z), ink(start + rand(-0.005, 0.004), z + rand(0.018, 0.029)), 0.0012, 4)
        }
        if (n >= 5) beam(b, M.leather, ink(x - 0.008, z + 0.019), ink(x + 0.046, z + 0.006), 0.0011, 4)
      }
    }
  }
  lathe(b, M.bronze, -0.05, 0.94, -0.12, [[0.054, 0], [0.056, 0.009], [0.042, 0.064], [0.046, 0.069], [0.046, 0.078], [0.03, 0.078]], 18)
  // Two tapered vanes around the quill shaft in the gate watch inkpot.
  for (const side of [-1, 1]) {
    const points: [number, number][] = [[0, 0], [0.022, 0.035], [0.031, 0.086], [0.029, 0.106],
      [0.018, 0.096], [0.028, 0.113], [0.021, 0.146], [0, 0.183]]
    shape(b, M.parchment, points.map(([x, y]) => [x * side, y]), 0.002, M4(-0.05, 1.032, -0.099, -0.32, 1, 1, 1, 0, -0.412))
  }
  beam(b, M.paperEdge, [-0.055, 1.019, -0.094], [0.021, 1.199, -0.094], 0.004, 7, 0.001)
})

// Courses of dressed stone against the watch hall wall, clear of the window.
export const watchAshlar = defineBuilder(z.object({}).strict(), ({ b, M, rand }) => {
  const block = G("watchAshlar", () => new RoundedBoxGeometry(0.78, 0.39, 0.12, 1, 0.022))
  for (let row = 0; row < 9; row++) {
    let left = -1.57
    while (left < 3.59) {
      const right = Math.min(3.6, left + rand(0.56, 0.88))
      const end = right > 3.26 ? 3.6 : right
      b.add(block, M.ashlar, M4((left + end) / 2, 0.196 + row * 0.393, rand(-0.041, -0.024),
        rand(-0.012, 0.012), (end - left - 0.006) / 0.78, 1, 1, 0, rand(-0.006, 0.006)))
      left = end
    }
  }
})
