import type { ObjectSpec } from "@d20/stage/spec/set"
import type { LookSet } from "../play"

// The blind turn is wider at its mouth. Carry the wet street under the
// overhang and finish both exposed gables without moving the house walls.
export function dressNightLanes(set: LookSet) {
  const parts = set.objects as ObjectSpec[]
  const box = (material: string, x: number, y: number, z: number, w: number, h: number, d: number) => {
    parts.push({ type: "box", material, at: [x, y, z], size: [w, h, d] })
  }
  box("cobbles", 7.1, -0.1, -3.6, 7.8, 0.1, 2)
  for (const [z, side, height] of [[-2.63, -1, 3.22], [-7.22, 1, 2.99]]) {
    // A drip rail, a stone skirt and alternating long and short quoins.
    box("timber", 7, height - 0.18, z, 8, 0.18, 0.24)
    for (let i = 0; i < 16; i++) box("stoneTrim", 3.25 + i * 0.5, 0, z, 0.49, 0.32 + (i % 3) * 0.012, 0.22)
    for (let row = 0; row < 10; row++) {
      const w = row % 2 ? 0.45 : 0.29
      const d = 0.74 - w
      box("stoneTrim", 2.94 + w / 2, row * height / 10, z + side * (0.065 - d / 2), w, height / 10 - 0.012, d)
    }
    // A barred light and a closed shutter. Keep the lamp clear of the lintel.
    const x = side < 0 ? 7.92 : 5.84
    box("dark", x, 1.02, z, 1.28, 1.29, 0.08)
    box("stoneTrim", x, 0.89, z, 1.63, 0.15, 0.4)
    box("timber", x, 2.31, z, 1.58, 0.17, 0.32)
    for (const end of [-1, 1]) box("timber", x + end * 0.69, 1.04, z, 0.13, 1.27, 0.24)
    box("shutter", x + 0.31, 1.05, z + side * 0.06, 0.59, 1.24, 0.08)
    for (const y of [1.22, 2.08]) box("iron", x + 0.34, y, z + side * 0.11, 0.56, 0.055, 0.03)
    box(side < 0 ? "shopLit" : "windowDark", x - 0.31, 1.06, z + side * 0.05, 0.56, 1.22, 0.025)
    for (let i = 1; i <= 3; i++) box("iron", x - 0.15 * i, 1.04, z + side * 0.09, 0.029, 1.27, 0.04)
  }
  // The southern house has no side frame above the lamp.
  for (const y of [3.22, 4.12, 5.86]) box("timber", 7, y, -2.65, 8.4, 0.15, 0.19)
  for (let i = 0; i <= 6; i++) box("timber", 2.86 + 1.34 * i, 3.2, -2.65, 0.14, 2.8, 0.17)
}
