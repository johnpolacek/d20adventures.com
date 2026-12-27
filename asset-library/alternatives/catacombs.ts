import { reserveProp } from "../kordavos-props"
import { interiorLighting } from "@d20/stage/interior-lighting"
import type { ObjectSpec } from "@d20/stage/spec/set"
import type { LookSet } from "../play"

type P = [number, number, number]
type Room = "powder" | "labyrinth" | "seal" | "hall" | "temple"
const amber = "#ffb266",
  ice = "#8bceff"
const pool = (at: P, intensity: number, distance: number, color = amber) => ({ at, intensity, distance, color, decay: 1.65 })
const lamp = (at: P, target: P, intensity: number, distance: number, color = amber) => ({
  ...pool(at, intensity, distance, color),
  kind: "wall" as const,
  target,
})

function light(room: Room) {
  switch (room) {
    case "powder":
      return {
        box: [-7, -0.5, -24, 7, 6, 26],
        ...interiorLighting({
          fixtures: [
            lamp([-1.01, 2, 10], [0.5, 1, 8], 23, 9),
            lamp([-1.7, 0.66, -0.7], [-2.8, 1, 2.6], 12, 7),
            lamp([2.31, 0.64, -4.2], [0, 1, -2], 18, 8),
          ],
          lights: [
            pool([-1, 2.1, 21], 12, 7),
            pool([1, 2, 15.5], 12, 8),
            pool([0, 2, 9], 8, 6),
            pool([-1.6, 1.1, -0.6], 7, 8),
            pool([2.1, 1.1, -4], 7, 7),
            pool([1, 3.4, 2.9], 34, 11, "#b0d9e0"),
          ],
        }),
      }
    case "labyrinth":
    case "seal": {
      const iron = room === "seal"
      return {
        // Center the probe in the fork where the roof is high enough for six unobstructed faces.
        box: [-10, -0.5, -25, 10, 5, 25],
        ...interiorLighting({
          fixtures: [
            lamp([0.8, 0.7, 1.5], [-1.8, 1.4, -2], 15, 8),
            lamp([4, 1.78, 2.1], [2.5, 1.2, 1.1], 8, 5, ice),
            ...(iron ? [] : [lamp([-5, 2, -19.3], [-3.8, 1.1, -21], 8, 5, ice)]),
          ],
          lights: [
            ...(iron ? [pool([-4.28, 1.98, -20.22], 4, 4, ice)] : []),
            pool([0.8, 1, 1.6], 6, 7),
            iron ? pool([-6.02, 1.65, -17.19], 2.9, 6, "#ffeada") : pool([-2.35, 2.23, -3.2], 15, 9, "#bdddf7"),
            pool([-4, 1.6, -6.6], 8, 9, ice),
            iron ? pool([-5.54, 1.57, -16.96], 5, 5, "#c8ddff") : pool([4, 1.7, -7], 7, 9, ice),
            pool([-6.7, 1.9, -14.5], 6, 9, ice),
            iron ? pool([-4.95, 1.65, -19.07], 4, 6, amber) : pool([-5.5, 1.75, -19], 4, 7, ice),
          ],
        }),
      }
    }
    case "hall":
      return {
        box: [-10, -1.7, -24, 10, 11, 25],
        ...interiorLighting({
          fixtures: [lamp([0, 2.15, -15.2], [0, 0, -6], 72, 22, ice), lamp([0, 2.5, 14.1], [-3, 0, -4], 89, 26)],
          lights: [
            pool([0, 2, -17], 19, 8, ice),
            pool([0, 2, -11], 16, 11, ice),
            pool([-5, 3, -3], 22, 13, "#8daaca"),
            pool([4, 4, -4], 26, 15, ice),
            pool([0, 4, 5], 35, 16, "#bdd0eb"),
            pool([-0.5, 2.6, 12], 17, 10),
            pool([0, 1.8, 20], 8, 8),
          ],
        }),
      }
    case "temple":
      return {
        box: [-9, -0.5, -30, 9, 18, 6],
        ...interiorLighting({
          fixtures: [-4, -12, -19].map((z) => ({ ...pool([0, 11, z], 196, 22, "#c3d9ff"), target: [0, 0.6, z] as P, kind: "overhead" as const })),
          lights: [
            pool([0, 2.4, -2], 13, 10, ice),
            pool([0, 4, -8], 39, 15, "#cadaff"),
            pool([0, 3, -14], 21, 11, "#ffe1af"),
            pool([-3.8, 2, -17], 14, 8),
            pool([3.8, 2, -17], 14, 8),
            pool([0, 14, -15], 83, 22, "#b1ceff"),
          ],
          bounce: 0.38,
        }),
      }
  }
}

function kit(set: LookSet) {
  const parts = set.objects as ObjectSpec[]
  const block = (material: string, at: P, size: P, yaw = 0) => parts.push({ type: "box", material, at, size, yaw })
  const rod = (material: string, from: P, to: P, radius: number, radiusTo = radius) =>
    parts.push({ type: "beam", material, from, to, radius, radiusTo, segments: 9 })
  const ring = (material: string, at: P, radius: number, tube: number, yaw = 0, pitch = 0) =>
    parts.push({ type: "torus", material, at, radius, tube, yaw, pitch, segments: 48 })
  const sweep = (material: string, path: [number, number, number, number][]) =>
    parts.push({ type: "sweep", material, stations: path.map(([x, y, z, r]) => ({ at: [x, y, z], r })), curveSteps: 14, radialSegments: 10 })
  // The lintel, stone courses and archivolt share the same local axes at both ends of a cut.
  function arch(x: number, z: number, width: number, yaw = 0, spring = 1.52, infill = true) {
    const a = (yaw * Math.PI) / 180,
      r = width / 2
    const at = (u: number, y: number): P => [x + Math.cos(a) * u, y, z - Math.sin(a) * u]
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 5; i++) block("ashlar", at(sign * (r + 0.19), (i * spring) / 5), [0.38, spring / 5 - 0.007, 0.63], yaw)
      block("trim", at(sign * (r + 0.19), spring - 0.13), [0.49, 0.14, 0.78], yaw)
      block("trim", at(sign * (r + 0.19), 0), [0.46, 0.21, 0.74], yaw)
    }
    for (let i = 0; i < 17; i++) {
      const b = ((i + 0.5) * Math.PI) / 17
      parts.push({
        type: "box",
        at: at(r * Math.cos(b), spring + r * Math.sin(b)),
        material: i === 8 ? "trim" : "ashlar",
        size: [(r + 0.09) * 0.186, i === 8 ? 0.48 : 0.36, i === 8 ? 0.78 : 0.64],
        yaw,
        roll: (b * 180) / Math.PI - 90,
      })
    }
    // Fill the corners between the arch and the rough rectangular cut in the cave.
    if (spring < 2 && infill)
      for (let i = -12; i <= 12; i++) {
        const u = (i * r) / 11
        const y = spring + Math.sqrt(Math.max(0, r * r - u * u)) + 0.12
        block("ashlar", at(u, y), [r / 10, spring + r + 0.68 - y, 0.48], yaw)
      }
    for (const d of [-0.3, 0.3]) {
      parts.push({
        type: "torus",
        at: [x + Math.sin(a) * d, spring, z + Math.cos(a) * d],
        radius: r + 0.035,
        tube: 0.047,
        arc: 180,
        segments: 40,
        material: "trim",
        yaw,
      })
    }
  }
  return { parts, block, rod, ring, sweep, arch }
}

function stair(set: LookSet, z: number, width: number, up: boolean) {
  const { block } = kit(set)
  for (let i = 0; i < 10; i++) {
    const y = (up ? 1 : -1) * (i + 1) * 0.142
    const t = z + (up ? 1 : -1) * i * 0.3
    block("ashlar", [0, y - 0.32, t], [width, 0.319, 0.305])
    block("trim", [0, y - 0.05, t + (up ? -0.13 : 0.13)], [width, 0.049, 0.06])
  }
}

function powder(set: LookSet) {
  const { parts, block, rod, arch } = kit(set)
  stair(set, 23, 1.04, true)
  for (const x of [-0.96, 0.96]) block("ashlar", [x, 0, 24.5], [0.85, 3, 3.4])
  for (const z of [7, 13.2, 18.8, 22.5, -7.1, -11.6]) arch(0, z, z > 0 ? 2.68 : 2.48, 0, 1.52, z === 7 || z === -7.1)
  for (const x of [-3, 3])
    for (const z of [-2.8, 2.8]) {
      for (let i = 0; i < 13; i++) {
        const w = i === 0 || i === 10 ? 1.25 : 1.08
        block("ashlar", [x, i * 0.48, z], [w, 0.474, w], Math.sin(i * 17 + x + z) * 1.3)
      }
      for (const h of [0.45, 4.7, 5.1]) block("trim", [x, h, z], [1.25, 0.13, 1.25])
      for (const s of [-1, 1]) rod("trim", [x, 3.65, z], [x + s * 2.84, 5.81, z], 0.24, 0.17)
    }
  // Short leads fasten the powder train to each bung.
  for (const p of parts)
    if (p.type === "barrel" && p.at) {
      const [x, z] = p.at as number[],
        s = Math.sign(x)
      rod("fuse", [x, 0.86, z], [x - s * 0.34, 0.79, z], 0.018)
      rod("fuse", [x - s * 0.34, 0.79, z], [x - s * 0.35, 0.02, z], 0.018)
      rod("fuse", [x - s * 0.35, 0.02, z], Math.abs(x) > 2 ? [s * 2, 0.02, Math.sign(z) * 2] : [s === 1 ? 1 : -0.8, 0.02, s === 1 ? -5 : -4.9], 0.018)
    }
}

// Local X follows the short axis of the leaf. Its front is +Z, including when seen open from the hall.
function leaf(set: LookSet, open: boolean) {
  const { block, ring, rod, parts } = kit(set)
  const yaw = open ? 80 : -38,
    a = (yaw * Math.PI) / 180
  const at = (x: number, y: number, z: number): P => [
    (open ? 1.05 : -3.81) + x * Math.cos(a) + z * Math.sin(a),
    y,
    (open ? 21.6 : -21.11) + z * Math.cos(a) - x * Math.sin(a),
  ]
  for (const s of [-1, 1]) {
    for (const u of [-0.84, 0.84]) block("band", at(u, 0, s * 0.157), [0.12, 2.7, 0.052], yaw)
    for (const y of [0.13, 0.48, 2.12, 2.47]) {
      block("band", at(0, y, s * 0.168), [1.86, 0.098, 0.06], yaw)
      for (let i = -3; i <= 3; i++)
        parts.push({ type: "sphere", material: "brassEdge", at: at(i * 0.265, y + 0.049, s * 0.203), radius: 0.026, segments: 8 })
    }
    for (const r of [0.47, 0.61, 0.69]) ring("brassEdge", at(0, 1.36, s * 0.18), r, 0.027, yaw)
    for (let i = 0; i < 16; i++) {
      const pt = (n: number, r: number) => at(Math.sin((n * Math.PI) / 8) * r, 1.36 + Math.cos((n * Math.PI) / 8) * r, s * 0.201)
      for (const d of [-1, 1]) rod(open || s < 0 ? "brassEdge" : "sigil", pt(i, 0.57), pt(i + d * 0.44, i % 2 ? 0.43 : 0.23), 0.014)
    }
    // Recessed relief. The fork on the left is the secondary catch.
    for (let i = 0; i < 3; i++) rod("brassEdge", at(0, 1.2 + i * 0.095, s * 0.194), at(s * (0.28 - i * 0.065), 1.44 + i * 0.12, s * 0.194), 0.028, 0.012)
    rod("brassEdge", at(0, 0.94, s * 0.19), at(0, 1.7, s * 0.19), 0.045, 0.018)
  }
}

function fork(set: LookSet, iron: boolean) {
  const { parts, arch, rod, sweep } = kit(set)
  Object.assign(set, { seed: 4201 })
  const cavern = parts.find((p) => p.type === "cave")!
  ;(cavern.mouths as object[]).push({ at: 265, width: 2.75, height: 2.85 })
  parts.push({
    type: "bore",
    path: [
      [-4.65, -0.41],
      [-7.1, -0.62],
      [-9, -2.9],
    ],
    width: 2.35,
    walls: 1.45,
    rough: 0.28,
    caps: [false, true],
  })
  arch(-4.65, -0.41, 2.32, 85)
  for (const s of [-1, 1]) arch(s * 2.3, -3.98, 2.54, -s * 30)
  arch(0, 4.6, 2.58)
  arch(0, 10, 2.48, 0, 1.52, false)
  arch(-6.63, -12.8, 2.48, 5, 1.52, false)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const pt = (n: number): P => [s * (3.92 + 0.113 * n), 1.25 + 0.12 * Math.sin(n * 2) + n * 0.085, 2.7 - n * 0.28]
      rod("crystal", pt(i), pt(i + 1), 0.021)
    }
  }
  // Branching mineral seams embedded in the listening stones.
  for (let j = 0; j < 5; j++) {
    const y = 1.1 + j * 0.22
    sweep("crystal", [
      [4.11, y, 2.41, 0.014],
      [4.02, y + 0.11, 2.26, 0.035],
      [3.97, y + 0.19, 2.42, 0.012],
    ])
    ringCrystal(4.03, y, 2.24)
  }
  function ringCrystal(x: number, y: number, z: number) {
    parts.push({ type: "torus", material: "brassEdge", radius: 0.14, tube: 0.018, at: [x, y, z], yaw: -119, segments: 16 })
  }
  if (iron) {
    arch(-3.9, -20.97, 1.94, -38, 1.86)
    leaf(set, false)
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const x = s * 0.74,
          y = 0.3 + i * 0.33
        const point = (u: number, h: number): P => [-3.95 + u * 0.788, h, -20.93 + u * 0.616]
        for (const d of [-1, 1]) rod("sigil", point(x, y + 0.09), point(x + 0.05 * d, y - 0.04), 0.012)
      }
  }
}

// Beyond the narrow arch both approaches finish at the same silver threshold.
function landing(set: LookSet, z: number, y: number) {
  const { block, rod, parts } = kit(set)
  block("ashlar", [0, y - 0.25, z], [2.6, 0.25, 4.5])
  block("ashlar", [0, y + 2.7, z], [2.6, 0.3, 4.5])
  for (const s of [-1, 1]) {
    block("ashlar", [s * 1.14, y, z], [0.56, 2.7, 4.5])
    block("trim", [s * 0.85, y, z], [0.12, 0.22, 4.5])
    block("band", [s * 0.79, y + 1.22, z], [0.16, 0.41, 0.16])
    parts.push({ type: "sphere", material: "coldFlame", at: [s * 0.76, y + 1.72, z], radius: 0.12, segments: 12 })
    for (const d of [-1, 1]) rod("brassEdge", [s * 0.69, y + 1.3, z], [s * 0.69, y + 1.86, z + d * 0.15], 0.025, 0.011)
  }
  for (const d of [-0.18, 0, 0.18]) block("brassEdge", [0, y, z + d], [1.7, 0.012, 0.036])
}

function hall(set: LookSet) {
  const { parts, block, rod, arch } = kit(set)
  leaf(set, true)
  arch(0, 14.3, 2.6)
  arch(0, -14.54, 1.55, 0, 1.88)
  // Keep the existing wall footprints but drop the floor beyond the stone sill.
  const neck = parts.find((p) => p.type === "bore" && (p.path as number[][])[0][1] < 0)!
  neck.floor = false
  block("ashlar", [0, -0.26, -15.65], [1.56, 0.26, 2.6])
  stair(set, -17.05, 1.53, false)
  landing(set, -22, -1.42)
  block("ashlar", [0, -1.5, -23.52], [1.8, 3.3, 0.22])
  arch(0, -18.45, 1.46, 0, 1.45)
  for (const s of [-1, 1]) {
    block("trim", [s * 0.66, -1.44, -22.8], [0.22, 3.48, 0.28])
    rod("coldFlame", [s * 0.55, -1.35, -22.7], [s * 0.55, 1.32, -22.7], 0.026)
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) * 0.254
      block("ashlar", [s * 9.55 * Math.cos(a), 0, 14.5 * Math.sin(a)], [0.42, 6.8, 3.94], -s * a * 39)
    }
  for (let i = 0; i < 5; i++) {
    const z = (i - 2) * 4.15,
      x = -8.45 * Math.sqrt(1 - (z * z) / 225)
    const h = [2.9, 1.1, 0.64, 2.4, 4.5][i]
    block("ashlar", [x, 0, z], [1.16, 0.29, 1.16])
    block("trim", [x, 0.26, z], [1.04, 0.16, 1.04])
    for (const y of [0.44, 0.59]) parts.push({ type: "cylinder", material: "ashlar", at: [x, y, z], radius: 0.49, height: 0.085, segments: 16 })
    for (let j = 0; j < h; j += 0.57) parts.push({ type: "cylinder", material: "trim", at: [x, 0.28 + j, z], radius: 0.43, height: 0.56, segments: 14 })
    for (let j = 0; j < 3; j++) rod("ashlar", [x + 0.22, 0.22, z + 0.7 + j * 0.6], [x + 0.25, 0.23, z + 1.26 + j * 0.6], 0.32)
  }
  for (const [x, z] of [
    [-3.5, -4],
    [4.2, -5.4],
    [-0.8, -9],
  ]) {
    for (let j = 0; j < 15; j++) {
      const t = j * 1.67,
        r = 0.12 + 0.032 * j + 0.11 * Math.sin(j * 3.65)
      const at: P = [x + r * Math.cos(t), 0.003, z + r * Math.sin(t)]
      const angle = (((-t * 180) / Math.PI) % 180) + 90
      block("scrape", at, [0.18 + 0.13 * Math.sin(j), 0.011, 0.035], angle)
      block("silt", [at[0] + 0.04, 0.006, at[2] + 0.035], [0.12 + 0.09 * Math.sin(j), 0.011, 0.015], angle)
    }
  }
}

// Roots, flutes and ribs are carved from one stone. Boughs terminate on the barrel vault.
function temple(set: LookSet) {
  const { parts, block, rod, sweep, ring, arch } = kit(set)
  landing(set, 2.82, 0)
  arch(0, 0.29, 1.73, 0, 1.88)
  block("ashlar", [0, 0, 5], [2.6, 3, 0.32])
  for (const x of [-5.4, 5.4])
    for (const z of [-5, -11, -17, -23]) {
      for (const h of [0, 0.16, 6.8, 7.18]) {
        const radius = h < 0.1 ? 0.86 : 0.68
        parts.push({ type: "cylinder", at: [x, h, z], material: "marbleGlow", radius, height: 0.16, segments: 36 })
        ring("silver", [x, h + 0.14, z], radius, 0.035, 0, 90)
      }
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6,
          u = Math.cos(a),
          v = Math.sin(a)
        sweep("marbleGlow", [
          [x + u * 1.13, 0.035, z + v * 1.13, 0.035],
          [x + u * 0.67, 0.65, z + v * 0.67, 0.14],
          [x + u * 0.5, 2.6, z + v * 0.5, 0.095],
          [x + u * 0.54, 5.5, z + v * 0.54, 0.085],
          [x + u * 0.6, 7.48, z + v * 0.6, 0.14],
        ])
        if (i % 2) continue
        const end = x + u * 3.28,
          high = 9 + Math.sqrt(81 - end * end)
        sweep("marbleGlow", [
          [x + u * 0.29, 6.02, z + v * 0.29, 0.22],
          [x + u * 0.48, 7.72, z + v * 0.48, 0.39],
          [x + u * 1.67, 9.85, z + v * 1.67, 0.27],
          [end, high, z + v * 3.28, 0.09],
        ])
        for (const s of [-1, 1]) {
          const tip = end - s * v * 0.92
          sweep("marbleGlow", [
            [x + u * 1.67, 9.85, z + v * 1.67, 0.21],
            [x + u * 2.26 - s * v * 0.58, 11.25, z + v * 2.26 + s * u * 0.58, 0.13],
            [tip, 9 + Math.sqrt(81 - tip * tip), z + v * 3.28 + s * u * 0.92, 0.04],
          ])
        }
      }
    }
  // A silver rose painted on the curve of the ceiling.
  const sky = (a: number, r: number): P => {
    const angle = (Math.cos(a) * r) / 8.8
    return [8.78 * Math.sin(angle), 9 + 8.78 * Math.cos(angle), -17 + Math.sin(a) * r]
  }
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24,
      b = ((i + 1) * Math.PI) / 24
    for (const r of [1.25, 4.2, 4.42]) rod("starLine", sky(a, r), sky(b, r), 0.023)
    if (i % 3 === 0) for (const s of [-1, 1]) rod("silverGlow", sky(a, i % 6 ? 3.18 : 4.2), sky(a + s * 0.19, 1.25), 0.03)
    const t = (i * Math.PI) / 24
    const point = (n: number, r: number): P => [Math.cos(n) * r, 0.224, -18 + Math.sin(n) * r]
    for (const s of [-1, 1]) rod("silverGlow", point(t, 3.21), point(t + s * 0.05, i % 2 ? 3.02 : 2.84), 0.016)
  }
  for (const [h, r] of [
    [0.22, 3.32],
    [0.44, 2.63],
    [0.66, 1.93],
  ])
    ring("silver", [0, h, -18], r, 0.034, 0, 90)
  for (const y of [0.72, 1.56, 1.78]) block("silver", [0, y, -18], [2.83, 0.04, 1.48])
  for (const side of [-1, 1]) {
    for (let i = -5; i <= 5; i++) {
      const pt = (u: number, h: number): P => [i * 0.216 + u, h, -18 + side * 0.658]
      for (const d of [-1, 1]) {
        rod("silverGlow", pt(0, 1.36), pt(d * 0.07, 1.18), 0.011)
        rod("silverGlow", pt(d * 0.07, 1.18), pt(0, i % 2 ? 0.92 : 1.05), 0.011)
      }
    }
    const x = side * 4.45
    parts.push({ type: "cylinder", at: [x, 0, -17], material: "band", radius: [0.32, 0.14], height: 1.49 })
    parts.push({ type: "cylinder", at: [x, 1.48, -17], material: "brassEdge", radius: [0.12, 0.41], height: 0.29 })
    for (let k = -2; k <= 2; k++)
      parts.push({ type: "cone", at: [x + k * 0.11, 1.76, -17], radius: 0.115, height: 0.43 - 0.09 * Math.abs(k), material: "torchGold" })
  }
  // Silver tracery above the altar echoes the circular iron seal.
  for (const r of [1.8, 3.6, 3.87, 4.3]) ring("silver", [0, 8.6, -29.69], r, 0.09)
  for (let i = 0; i < 24; i++) {
    const p = (n: number, r: number): P => [Math.sin((n * Math.PI) / 12) * r, 8.6 + Math.cos((n * Math.PI) / 12) * r, -29.54]
    for (const d of [-1, 1]) {
      rod("silverGlow", p(i, 3.6), p(i + d * 0.68, i % 2 ? 2.54 : 1.8), 0.027)
      if (!(i % 2)) rod("silver", p(i, 1.8), p(i + d, 0.48), 0.055)
    }
  }
  for (const x of [-7.5, -5.4, -2.1, 2.1, 5.4, 7.5]) {
    block("marbleGlow", [x, 0, -29.78], [0.54, 12, 0.44])
    block("silver", [x, 0, -29.53], [0.045, 11.67, 0.05])
  }
  for (const s of [-1, 1])
    for (const r of [0.92, 1.04]) {
      ring("silver", [0, 0.018, -18 + s * 6], r, 0.02, 0, 90)
    }
  // A shallow apse and a blind return shield the recess from the nave.
  for (const x of [2.8, 6]) block("marbleGlow", [x, 0, -27.25], [0.55, 9, 5.5])
  block("nightVault", [4.4, 0, -29.52], [2.75, 7, 0.17])
  block("marbleGlow", [4.4, 4.1, -24.5], [3.7, 5, 0.55])
  arch(4.4, -24.22, 2.47, 0, 2.74)
  for (const x of [-8.92, 8.92])
    for (let i = 0; i < 5; i++) {
      const z = -3 - i * 6
      for (const h of [0.15, 0.59, 7.85, 8.56]) block("silver", [x, h, z], [0.23, 0.07, 6])
      arch(x, z, 4.1, 90, 5.1)
    }
}

export function undercity(set: LookSet, room: Room) {
  const sanctuary = room === "temple",
    maze = room === "seal" || room === "labyrinth"
  set.rooms = [{ ...light(room), ambient: 0, fill: 0, exposure: sanctuary ? 0.99 : 1.08 }]
  delete set.atmosphere!.lights
  const m = set.materials!
  if (room === "seal") Object.assign(m.sigil, { emissiveIntensity: 1.38 })
  if (!sanctuary) {
    Object.assign(m, { tunnelStone: m.ashlar, tunnelFloor: m.setts, arch: m.trim })
  } else {
    Object.assign(m.marbleFloor, { roughness: 0.24 })
    Object.assign(m.marbleGlow, { roughness: 0.32, grime: 0.05 })
  }
  set.objects = (set.objects as ObjectSpec[]).filter((p) => {
    if (sanctuary)
      return p.material !== "void" && p.material !== "silverGlow" && !(p.material === "marbleGlow" && (p.type === "beam" || p.type === "cone"))
    if (p.material === "archGlow" || p.material === "arch") return false
    if (room === "powder" && p.type === "cylinder") return false
    if (maze && p.material === "sigil") return false
    return true
  })
  if (room === "powder") powder(set)
  else if (maze) fork(set, room === "seal")
  else if (room === "hall") hall(set)
  else temple(set)
}

// The service flight lives behind the left return, never in the unexplored plan.
// The last few metres are rebuilt only after the destination has been chosen.
function priestStair(set: LookSet) {
  const { parts } = kit(set)
  const tunnel = parts.find((p) => (p.type === "bore" || p.type === "ctBore") && (p.path as number[][]).length === 4)!
  ;(tunnel.path as number[][]).pop()
  tunnel.caps = [false, false]
  const landingSet: LookSet = { objects: [] }
  const { block, arch, rod } = kit(landingSet)
  block("setts", [0, -0.15, 2.62], [2.72, 0.15, 5.66])
  block("ashlar", [1.37, 0, 2.65], [0.2, 2.84, 5.72])
  block("ashlar", [-1.37, 0, 0.11], [0.2, 2.84, 0.84])
  block("ashlar", [-1.37, 0, 3.83], [0.2, 2.84, 3.41])
  block("ashlar", [0, 2.65, 2.58], [3, 0.2, 5.64])
  block("ashlar", [0, 0, -0.32], [3, 3, 0.3])
  arch(-1.26, 1.32, 1.48, 90, 1.82)
  for (const side of [-1, 1]) {
    const z = 1.32 + side * 0.84
    block("ashlar", [-3.29, -1.55, z], [4.08, 4.19, 0.18])
    rod("brassEdge", [-1.33, 1.15, z - side * 0.13], [-4.43, -0.27, z - side * 0.13], 0.035)
  }
  block("ashlar", [-3.26, 2.52, 1.32], [4.17, 0.19, 1.8])
  block("ashlar", [-5.26, -1.58, 1.32], [0.2, 4.16, 1.9])
  block("ashlar", [-4.79, -1.58, 1.32], [1.02, 0.16, 1.75])
  const flight: LookSet = { objects: [] }
  stair(flight, -1.45, 1.55, false)
  landingSet.objects.push({ type: "group", yaw: 90, at: [0, 0, 1.32], children: flight.objects } as ObjectSpec)
  parts.push({ type: "group", id: "priestStair", yaw: -38, at: [-3.81, 0, -21.11], children: landingSet.objects })
  const light = set.rooms![0] as { lights: ReturnType<typeof pool>[] }
  light.lights[1] = pool([-7, 0.92, -22.02], 8, 5, ice)
  Object.assign(set, {
    shots: {
      ...(set as { shots?: object }).shots,
      stair: {
        position: [-5.36, 1.54, -20.66],
        target: [-7.93, -0.43, -22.64],
        fov: 67,
        label: "The priest's stair",
      },
    },
  })
}

export function visitUndercity(set: LookSet, room: Room, id: string | undefined, changes: readonly string[]) {
  const { parts, block, ring, rod } = kit(set)
  const changed = (event: string) => changes.includes(event)
  if (room === "powder" && (changed("unlit") || changed("fuse-out") || changed("powder-blast"))) {
    if (changed("powder-blast"))
      for (let i = 0; i < 26; i++)
        block("ashlar", [((i % 5) - 2) * 0.54, Math.floor(i / 5) * 0.35, 19 + Math.sin(i) * 0.47], [0.79, 0.68, 0.88], (i * 23) % 180)
    set.objects = parts.filter((p) => p.material !== "ember")
  }
  if (room === "labyrinth" && changed("shifting-tunnel-fork:solved")) {
    delete set.crowd
    return "wall"
  }
  if (room === "seal") {
    if (changed("priest-stair")) {
      priestStair(set)
      return "stair"
    }
    if (changed("ley-line-seal:solved") || changed("ley-line-seal:failed")) {
      Object.assign(set.materials!.sigil, { emissiveIntensity: changed("ley-line-seal:failed") ? 3.4 : 0.08 })
    }
  }
  if (room === "temple") {
    if (changed("priest-stair")) {
      Object.assign(set, {
        shots: {
          ...(set as { shots?: object }).shots,
          landing: {
            position: [0.12, 1.46, -1.93],
            target: [0, 1.16, 3.6],
            fov: 59,
            label: "The landing",
          },
        },
      })
      // The shared landing in reverse. The service passage closes behind the party.
      for (let i = 0; i < 5; i++) block("trim", [0, 0, 3.28 + i * 0.3], [1.64, 0.142 * (i + 1), 0.31])
    }
    if (id?.endsWith("/final-confrontation")) {
      const light = set.rooms![0] as { exposure: number }
      light.exposure = 0.84
      if (changed("key-on-altar")) {
        const first = set.objects.length
        ring("brassEdge", [0, 1.82, -17.58], 0.061, 0.014, 0, 90)
        rod("brassEdge", [0.05, 1.82, -17.58], [0.3, 1.82, -17.58], 0.014)
        rod("brassEdge", [0.27, 1.82, -17.58], [0.27, 1.82, -17.51], 0.018)
        reserveProp(set, first, "key-of-ilmarin")
      }
    }
  }
}
