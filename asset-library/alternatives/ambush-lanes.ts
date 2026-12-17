import type { ObjectSpec } from "@d20/stage/spec/set"
import type { LookSet } from "../play"

export function dressAmbushLanes(set: LookSet) {
  const parts = set.objects as ObjectSpec[]
  const box = (material: string, x: number, y: number, z: number, w: number, h: number, d: number) => {
    parts.push({ type: "box", material, at: [x, y, z], size: [w, h, d] })
  }

  // The existing tenements have half-height stacks. Join the exposed pots to
  // the slates on either side of the two roof cameras.
  for (const [x, y, z] of [[9.165, 19.158, -18.465], [-9.243, 19.313, -5.262], [-8.981, 13.193, -10.546], [7.594, 16.551, 0.404]]) {
    box("stone", x, y - 3, z, 0.55, 2.94, 0.6)
    box("stoneTrim", x, y - 0.25, z, 0.62, 0.1, 0.66)
  }

  for (const [side, z] of [[-1, -1], [1, -12]]) {
    // Slate underfoot and courses of coping. Leave both retreat paths clear.
    box("roof", 7 * side, 11.96, z, 7.42, 0.045, 5.42)
    for (let i = 0; i < 9; i++) {
      const at = z - 2.4 + i * 0.6
      box("stoneTrim", 3.15 * side, 12.49, at, 0.42, 0.105 + (i % 3) * 0.005, 0.586)
      box("stoneTrim", 10.85 * side, 12.99, at, 0.43, 0.12, 0.586)
      if (i % 2 === 0) box("stoneTrim", 2.98 * side, 11.45, at, 0.27, 0.33, 0.22)
    }
    for (const end of [-1, 1]) {
      for (let i = 0; i < 12; i++)
        box("stoneTrim", (3.32 + i * 0.67) * side, 12.99, z + end * 2.85, 0.656, 0.12 + (i % 2) * 0.007, 0.42)
    }
    box("stoneTrim", 3 * side, 11.92, z, 0.37, 0.09, 6.14)
    for (const [dz, y] of [[-2, 4.2], [-2, 6.4], [2, 4.2], [2, 6.4], [-0.6, 4.2]]) {
      box("stoneTrim", 2.95 * side, y - 0.1, z + dz, 0.28, 0.12, 0.85)
      box("timber", 2.96 * side, y + 1.1, z + dz, 0.18, 0.13, 0.8)
      for (const bar of [-0.18, 0, 0.18]) box("iron", 2.935 * side, y, z + dz + bar, 0.04, 1.1, 0.036)
    }

    // The warning shot hits the left stile of the west door. Keep its
    // landing clear of ironwork, with the ring and hinges on opposite edges.
    const door = z - 0.6
    for (const end of [-1, 1]) {
      box("timber", side * 2.96, 0, door + end * 0.59, 0.18, 2.15, 0.14)
      box("stoneTrim", side * 2.96, 0, door + end * 0.59, 0.24, 0.3, 0.19)
    }
    box("timber", side * 2.95, 2.06, door, 0.16, 0.1, 1.1)
    for (const y of [0.38, 1.32]) {
      box("iron", side * 2.954, y, door - 0.25, 0.04, 0.067, 0.54)
      box("iron", side * 2.92, y - 0.04, door - 0.507, 0.088, 0.16, 0.06)
      for (const dz of [-0.39, -0.22, -0.055]) {
        parts.push({ type: "beam", material: "iron", from: [side * 2.94, y + 0.038, door + dz],
          to: [side * 2.917, y + 0.038, door + dz], radius: 0.021, radiusTo: 0.013, segments: 8 })
      }
    }
    box("iron", side * 2.951, 1.02, door + 0.34, 0.04, 0.22, 0.118)
    box("iron", side * 2.91, 1.14, door + 0.34, 0.08, 0.035, 0.044)
    parts.push({ type: "torus", material: "iron", at: [side * 2.89, 1.09, door + 0.34], radius: 0.074, tube: 0.013, yaw: 90 })
  }

  // A split in the grain at the point of impact.
  parts.push({
    type: "extrude", material: "dark", at: [-2.966, 1.45, -1.2], yaw: 90, depth: 0.01,
    points: [[0, -0.063], [-0.014, 0], [0.001, 0.044], [-0.005, 0.082], [0.012, 0.04], [0.018, -0.012]],
  })
  // Two swept black vanes along the existing shaft, with a dark binding at the quill.
  parts.push({
    type: "extrude", material: "fletching", at: [-2.567, 1.791, -1.277], yaw: 11.35, depth: 0.01,
    points: [[0, 0], [0.013, 0.048], [0.092, 0.113], [0.087, 0.084], [0.124, 0.096],
      [0.109, 0.071], [0.132, 0.059], [0.052, -0.004]],
  })
  parts.push({ type: "beam", material: "iron", from: [-2.595, 1.768, -1.277], to: [-2.562, 1.796, -1.284], radius: 0.013, segments: 9 })

  // Carry the lane into the gap around the side passage, up to the lantern wall.
  box("cobbles", 7.1, -0.1, -2.8, 7.8, 0.1, 3.6)
  box("cobbles", 7.1, -0.1, -8.2, 7.8, 0.1, 1.6)
  for (const z of [-1.025, -9]) {
    for (let i = 0; i < 14; i++)
      box("stoneTrim", 3.28 + i * 0.57, 0, z, 0.555, 0.35 + (i % 2) * 0.02, 0.26)
    box("timber", 7, 3.03, z, 8.04, 0.18, 0.23)
    for (const x of [4.5, 7]) {
      box("windowDark", x, 1.1, z, 1.28, 1.36, 0.1)
      box("stoneTrim", x, 0.96, z, 1.58, 0.15, 0.38)
      box("timber", x, 2.46, z, 1.54, 0.15, 0.26)
      for (const end of [-1, 1]) box("timber", x + end * 0.66, 1.1, z, 0.13, 1.36, 0.21)
      for (let i = -3; i <= 3; i++) box("iron", x + i * 0.165, 1.1, z, 0.038, 1.36, 0.16)
    }
  }
  for (const y of [4.1, 5.72]) box("timber", 7, y, -1.04, 8.3, 0.12, 0.22)
  for (let i = 0; i <= 6; i++) box("timber", 2.95 + i * 1.35, 3.19, -1.04, 0.15, 2.62, 0.24)
}
