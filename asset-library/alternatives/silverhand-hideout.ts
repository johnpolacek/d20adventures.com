import { reserveProp } from "../kordavos-props"
import type { ObjectSpec } from "@d20/stage/spec/set"
import type { LookSet } from "../play"

export function dressHideout(set: LookSet) {
  // The warehouse has no room in the original set. Center its probe above
  // the trestle and include the recessed door in the lit volume.
  set.rooms = [{ box: [-3.2, -0.1, -11, 3.2, 2.5, 0.6], ambient: 0, fill: 0 }]
  if (set.life?.dust) Object.assign(set.life.dust, { count: 68, color: "#98816a" })
  const parts = set.objects as ObjectSpec[]
  const box = (material: string, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) => {
    parts.push({ type: "box", material, at: [x, y, z], size: [w, h, d], yaw })
  }

  // Work in place. The stack on each crate is seeded by its index.
  for (const part of parts.slice()) {
    if (part.type === "table") part.materials = { top: "table" }
    if (part.type === "cylinder") {
      if (part.material === "cork" || part.material === "candle") part.segments = 24
      if (part.material === "whiskey") {
        // Join the two sections of the tavern bottle at the shoulder. Turn
        // the lip back into the neck so the mouth stays open beside the cork.
        const profile = part.at?.[1] === 0.78
          ? [[0, 0], [0.042, 0], [0.048, 0.007], [0.048, 0.018], [0.046, 0.024], [0.046, 0.182],
            [0.043, 0.195], [0.037, 0.204], [0.022, 0.216], [0.018, 0.22]]
          : [[0.018, 0], [0.016, 0.012], [0.015, 0.068], [0.019, 0.071], [0.019, 0.084],
            [0.016, 0.087], [0.011, 0.087], [0.011, 0.012], [0, 0]]
        delete part.radius
        delete part.height
        Object.assign(part, { type: "lathe", segments: 32, profile })
      }
    }
    if (part.type !== "crate" || part.at?.length !== 2) continue
    const [x, z] = part.at
    const size = Number(part.size)
    const yaw = part.yaw ?? 0
    const angle = yaw * Math.PI / 180
    // Bind the bottom crates on both ends. Leave their playable footprints alone.
    for (const end of [-1, 1]) {
      const dz = end * size * 0.36
      const x0 = x + dz * Math.sin(angle)
      const z0 = z + dz * Math.cos(angle)
      box("iron", x0, 0, z0, size + 0.016, size + 0.007, 0.045, yaw)
      for (const y of [0.09, size - 0.09]) {
        const dx = Math.sign(-x) * (size / 2 + 0.007)
        parts.push({ type: "sphere", material: "lead", radius: 0.014, segments: 8,
          at: [x0 + dx * Math.cos(angle), y, z0 - dx * Math.sin(angle)] })
      }
    }
  }

  // The closed auction lot, with its leather tube and two brass end caps.
  // Lay it across the grain at Silverhand's left, clear of the flame.
  const first = parts.length
  const tube = (material: string, left: number, right: number, radius: number) => {
    parts.push({ type: "beam", from: [left, 0.84, -8.045], to: [right, 0.84, -8.045], radius, segments: 32, material })
  }
  tube("leatherRed", -0.34, 0.22, 0.055)
  for (const end of [-1, 1]) {
    const cap = -0.06 + end * 0.28
    tube("brass", cap - 0.015, cap + 0.015, 0.06)
    for (const inset of [0.045, 0.07]) {
      const band = cap - end * inset
      tube("brass", band - 0.006, band + 0.006, 0.057)
    }
  }
  // The two closure straps sit just inside the end bindings.
  for (const x of [-0.23, 0.11]) {
    tube("leatherRed", x - 0.018, x + 0.018, 0.059)
    box("brass", x, 0.854, -7.993, 0.032, 0.023, 0.012)
  }
  reserveProp(set, first, "valkaran-case")
  // Raised rim on the candle dish and a brass socket for the wax.
  parts.push({ type: "torus", material: "iron", at: [-0.12, 0.797, -7.65], radius: 0.068, tube: 0.01, pitch: 90 })
  parts.push({ type: "cylinder", material: "brass", at: [-0.12, 0.794, -7.65], radius: [0.039, 0.026], height: 0.029 })

  // The back lantern is on a stud beside a length of hung sailcloth.
  for (const x of [-2.99, -1.26, 0.69, 2.92]) box("timber", x, 0, -10.95, 0.16, 2.4, 0.16)
  for (const y of [0.15, 1.18, 2.16]) box("timber", 0, y, -10.975, 6.4, 0.11, 0.14)
  parts.push({ type: "wallLantern", at: [0.69, 2.05, -10.875], reach: 0.34 })
  parts.push({ type: "curtain", at: [-0.54, 0.1, -10.855], width: 1.46, height: 2.14,
    folds: 6, depth: 0.05, gather: 0.18, side: "left", cloth: "linen", materials: { trim: "iron" } })

  // Behind the cargo the only moonlight is through cracks between nailed boards.
  for (const [side, z] of [[-1, -7.7], [1, -4.8]]) {
    box("windowDark", side * 3.19, 1.4, z, 0.04, 0.82, 1.92)
    for (const end of [-1, 1]) box("timber", side * 3.14, 1.34, z + end, 0.16, 0.95, 0.12)
    for (const y of [1.33, 2.2]) box("timber", side * 3.13, y, z, 0.2, 0.1, 2.16)
    for (let i = 0; i < 5; i++) {
      const y = 1.416 + i * 0.158
      box("deck", side * 3.155, y, z, 0.07, 0.15 + 0.003 * (i % 3), 1.92)
      if (i < 4) box("windowLit", side * 3.165, y + 0.148, z, 0.04, 0.015, 1.86)
    }
  }
  // Knee braces lock the long beams to the warehouse posts.
  for (const x of [-1.6, 1.6]) {
    for (const z of [-11 / 3, -22 / 3]) {
      for (const side of [-1, 1]) {
        // Leave the bay behind the rear posts clear for the guard.
        if (z < -7 && side < 0) continue
        parts.push({ type: "box", material: "timber", at: [x, 1.66, z + side * 0.09], size: [0.15, 0.72, 0.13], pitch: side * 50 })
      }
      box("timber", x, 1.97, z, 0.32, 0.11, 0.55)
      for (const y of [0.12, 1.83]) box("iron", x, y, z, 0.26, 0.065, 0.26)
    }
  }
}
