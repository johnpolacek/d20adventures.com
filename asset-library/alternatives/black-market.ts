import type { ObjectSpec, SetSpec } from "@d20/stage/spec/set"
import type { LookSet } from "../play"

export function dressBlackMarket(set: LookSet) {
  const parts = set.objects as ObjectSpec[]
  const lights = set.atmosphere!.lights as SetSpec["atmosphere"]["lights"]
  for (const light of lights) {
    light.color = "#ffb268"
    light.intensity *= 1.35
  }
  for (const part of parts) {
    if (part.type === "box" && part.material === "flags") part.material = "cobbles"
    if (part.type === "wallLantern") {
      part.yaw = 0
      part.at = [1.39, 2.39, 6.65]
    }
    if (part.type === "lanternString") part.ribs = true
    if (part.type === "curioShelf") part.recessed = true
    if (part.type === "treasureCounter") part.tokens = true
    if (part.type === "curtain") {
      part.braid = true
      part.depth = 0.105
      part.folds = 14
      part.gather = 0.34
    }
    if (part.type === "boards") part.yaw = 0
  }
  // Finish the view through the passage beyond the court, and the narrow
  // return behind the auction front. Both are beyond the camera bounds.
  parts.push(
    { type: "box", material: "stone", at: [0, 0, 32], size: [16, 10, 1] },
    { type: "box", material: "timber", at: [0, 2.88, 31.42], size: [16, 0.18, 0.2] },
    { type: "box", material: "cobbles", at: [0, -0.1, 26.35], size: [6, 0.1, 10.3] },
    { type: "box", material: "stone", at: [0, 0, -39], size: [20, 10, 1] },
  )
  for (const x of [-4, -2, 0, 2, 4]) {
    parts.push(
      { type: "box", material: "timber", at: [x, 0, 31.46], size: [0.14, 5, 0.15] },
      { type: "panel", at: [x + 1, 1.2, 31.48], yaw: 180, size: [0.66, 1.24], arch: true, material: x === 0 ? "windowDark" : "windowLit", depth: 0.05, edge: "stoneTrim" },
    )
  }
  // Fine wire rims and collars distinguish the silver cups in the west return.
  for (const cup of parts) {
    if (cup.type !== "lathe" || cup.material !== "silver" || cup.at?.length !== 3) continue
    const [x, y, z] = cup.at
    parts.push(
      { type: "torus", at: [x, y + 0.218, z], pitch: 90, radius: 0.05, tube: 0.01, material: "silver" },
      { type: "torus", at: [x, y + 0.099, z], pitch: 90, radius: 0.014, tube: 0.01, material: "silver" },
    )
  }
  for (const x of [2.301, 2.36, 2.419]) {
    parts.push({ type: "cylinder", material: "iron", at: [x, 1.925, 0.353], radius: 0.01, height: 0.24, segments: 8 })
  }
  // Hang Grendar's tokens across the short return, facing the approaching party.
  for (let i = 0; i < 5; i++) {
    const x = 1.76 + i * 0.122
    const y = 2 + Math.cos(i * 2.3) * 0.102
    const r = 0.049 + 0.005 * Math.sin(i * 3.8)
    parts.push(
      {
        type: "sweep", material: "rope", radialSegments: 6,
        stations: [{ at: [x, 2.54 + (x - 1.15) * 0.273, 0], r: 0.005 }, { at: [x, y, 0], r: 0.005 }],
      },
      { type: "sphere", material: "bead", at: [x, y - r, 0], radius: r, segments: 24 },
      { type: "lathe", material: "brass", at: [x, y, 0], profile: [[0, 0.039], [0.031, 0.039], [0.025, 0.047], [0.011, 0.054], [0, 0.054]] },
      { type: "cylinder", material: "brass", at: [x, y - 0.063, 0], radius: 0.023, height: 0.025 },
      {
        type: "sweep", material: "bone", curveSteps: 9,
        stations: [
          { at: [x, y - 0.045, 0], r: 0.016 },
          { at: [x, y - 0.102, 0], r: 0.019 },
          { at: [x + 0.012, y - 0.151, 0.006], r: 0.012 },
          { at: [x + 0.045, y - 0.185, 0.014], r: 0.001 },
        ],
      },
    )
  }
  for (const side of [-1, 1]) {
    const x = side * 1.16
    parts.push(
      { type: "cylinder", material: "timber", at: [x, 0, 6.715], radius: 0.147, height: 2.68 },
      { type: "box", material: "timber", at: [x, 2.46, 6.72], size: [0.36, 0.2, 0.26] },
      { type: "box", material: "iron", at: [x, 2.61, 6.855], size: [0.13, 0.53, 0.032] },
    )
    for (const y of [0.24, 0.54, 2.36, 2.53]) {
      parts.push({
        type: "lathe", material: "brass", at: [x, y, 6.715],
        profile: [[0.14, 0], [0.158, 0], [0.169, 0.012], [0.169, 0.061], [0.158, 0.075], [0.14, 0.075]],
      })
      for (const dx of [-0.068, 0.068])
        parts.push({ type: "sphere", material: "brass", at: [x + dx, y + 0.018, 6.876], radius: 0.02 })
    }
    for (const y of [2.68, 2.8, 2.92, 3.04])
      parts.push({ type: "sphere", material: "brass", at: [x, y, 6.87], radius: 0.029 })
    for (let i = 0; i < 6; i++)
      parts.push({ type: "sphere", material: "brass", at: [side * (0.3 + 0.15 * i), 2.685, 6.835], radius: 0.014 })
  }
  // A deep hood keeps the hot glass readable against the light on the wall.
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3
    parts.push({
      type: "cylinder", material: "iron", radius: 0.011, height: 0.24, segments: 8,
      at: [1.39 + 0.093 * Math.cos(angle), 2.05, 7 + 0.093 * Math.sin(angle)],
    })
  }
  parts.push(
    { type: "lathe", material: "iron", at: [1.39, 2.27, 7], segments: 8, profile: [[0.025, 0], [0.145, 0], [0.145, 0.018], [0.018, 0.109], [0, 0.109]] },
    { type: "lathe", material: "iron", at: [1.39, 1.98, 7], segments: 8, profile: [[0, 0], [0.069, 0.01], [0.125, 0.06], [0.125, 0.077], [0.08, 0.077]] },
    { type: "wallLantern", at: [-2.4, 2.47, 9.1], yaw: 90, reach: 0.55 },
    { type: "beam", material: "timber", from: [1.15, 2.54, 0], to: [1.15, 2.54, 2.4], radius: 0.039 },
    { type: "beam", material: "timber", from: [1.15, 2.54, 0], to: [2.8, 2.99, 0], radius: 0.048 },
    { type: "wallLantern", at: [2.36, 2.27, 0.05], reach: 0.21 },
    { type: "lathe", material: "iron", at: [2.36, 2.15, 0.26], segments: 8, profile: [[0, 0], [0.148, 0], [0.148, 0.018], [0.026, 0.1], [0, 0.1]] },
    { type: "lathe", material: "iron", at: [2.36, 1.87, 0.26], segments: 8, profile: [[0, 0], [0.112, 0.034], [0.112, 0.066], [0.08, 0.066]] },
    { type: "beam", material: "timber", from: [2.36, 0, 0.02], to: [2.36, 2.87, 0.02], radius: 0.046 },
    { type: "box", material: "timber", at: [0, 2.65, 6.72], size: [3.16, 0.45, 0.23] },
    { type: "panel", material: "signSerpent", at: [0, 2.675, 6.84], size: [0.4, 0.4] },
  )
}
