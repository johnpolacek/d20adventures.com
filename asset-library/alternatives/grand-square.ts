import type { ObjectSpec } from "@d20/stage/spec/set"
import type { LookSet } from "../play"

type Point = [number, number, number]

export function dressGrandSquare(set: LookSet) {
  const parts = set.objects as ObjectSpec[]
  const box = (material: string, x: number, y: number, z: number, w: number, h: number, d: number) =>
    parts.push({ type: "box", material, at: [x, y, z], size: [w, h, d] })
  const rod = (material: string, from: Point, to: Point, radius: number) =>
    parts.push({ type: "beam", material, from, to, radius, segments: 8 })

  // Keep each wing's exact solid and eaves. The same house overlooks
  // both ceremonies, with fanlights and gilt string courses like the grounds.
  for (const [i, p] of parts.slice().entries()) {
    // All three paving slabs ended at zero. Recess the perimeter flags
    // and stop the entry street at their edge so none share a top face.
    if (p.type === "box" && p.material === "flags") p.at = [0, -0.12, -18]
    if (p.type === "box" && p.material === "cobbles" && p.at?.[2] === 10) {
      p.at = [0, -0.1, 11.25]
      p.size = [7.2, 0.1, 21.5]
    }
    if (p.material === "pall" && p.at?.[1] === 1.62) p.at[1] = 1.65
    if (p.type === "tenement" && p.at?.[1] === -41 && Math.abs(p.at[0]) <= 11) {
      const x = p.at[0]
      const h = Number(p.ground) + Number(p.storeys) * Number(p.storey)
      parts[i] = { type: "box", at: p.at, size: [Number(p.w), h, Number(p.d)], material: "ashlar", solid: true }
      const span = Number(p.w) / 2 + 0.35
      parts.push({ type: "extrude", at: [x, h, -35.7], material: "roof", depth: 10.6,
        points: [[-span, 0], [span, 0], [0, x ? 7.6 : 4.6]] })
      const rise = x ? 6.85 : 4.1
      parts.push({ type: "extrude", at: [x, h, -35.65], material: "ashlar", depth: 0.3,
        points: [[-span + 0.45, 0], [span - 0.45, 0], [0, rise]] })
      for (const s of [-1, 1])
        rod("ashlarTrim", [x + s * (span - 0.32), h, -35.62], [x, h + rise + 0.19, -35.62], 0.16)
      parts.push({ type: "torus", at: [x, h + 1.6, -35.59], radius: 0.94, tube: 0.12, material: "gilt" })
      parts.push({ type: "cylinder", at: [x, h + 1.6, -35.68], pitch: 90, height: 0.1, radius: 0.94, material: "windowDark" })
      for (let j = 0; j < 12; j++) {
        const a = j * Math.PI / 6
        rod("gilt", [x, h + 1.6, -35.55], [x + Math.cos(a) * 0.9, h + 1.6 + Math.sin(a) * 0.9, -35.55], 0.04)
      }
      box("ashlarTrim", x, h - 0.26, -35.94, span * 2, 0.28, 0.84)
    }
    if (p.type === "banner" && p.at?.length === 3) {
      // Hang beyond the jetties and the shutters, with the same bearings.
      if (p.yaw) p.at[0] = Math.sign(p.at[0]) * 12.12
      else p.at[2] = -35.27
      p.rod = true
    }
  }
  for (const y of [3.82, 8.12, 12.55]) {
    box("ashlarTrim", 0, y, -35.91, 32, 0.23, 0.63)
    box("gilt", 0, y + 0.12, -35.59, 32, 0.046, 0.05)
  }
  for (const x of [-13.3, -8.1, -3, 0, 3, 8.1, 13.3]) {
    for (const y of [0.48, 4.24, 8.82]) {
      const door = !x && y < 8
      const r = door ? 1.12 : 0.82
      const top = y + (door ? 2.04 : 2.2)
      const pane = door ? "door" : x === -8.1 && y > 8 ? "windowLit" : "windowDark"
      box(pane, x, y, -35.97, r * 2, top - y, 0.12)
      parts.push({ type: "cylinder", material: "windowDark", at: [x, top, -36.02], radius: r, height: 0.1, pitch: 90 })
      parts.push({ type: "torus", material: "ashlarTrim", at: [x, top, -35.88], radius: r + 0.11, tube: 0.15, arc: 180 })
      for (let j = 1; j < 8; j++) {
        const a = j * Math.PI / 8
        rod("gilt", [x, top, -35.9], [x + Math.cos(a) * r, top + Math.sin(a) * r, -35.9], 0.022)
      }
      box("ashlarTrim", x, top + r - 0.06, -35.84, 0.27, 0.4, 0.42)
      box("ashlarTrim", x, y - 0.13, -35.88, r * 2 + 0.7, 0.13, 0.53)
      for (const s of [-1, 1]) {
        box("ashlarTrim", x + s * (r + 0.12), y, -35.9, 0.24, top - y, 0.28)
        box("ashlarTrim", x + s * (r + 0.12), top - 0.13, -35.86, 0.4, 0.15, 0.39)
        box("gilt", x + s * (r - 0.06), y, -35.88, 0.045, top - y, 0.05)
        if (door) {
          rod("gilt", [s * 0.19, y + 1.09, -35.94], [s * 0.19, y + 1.09, -35.8], 0.047)
          parts.push({ type: "torus", at: [s * 0.19, y + 1, -35.82], radius: 0.088, tube: 0.024, material: "gilt" })
        }
      }
      box("iron", x, y, -35.89, 0.082, top - y, 0.08)
      for (const dy of [0, 0.68, 1.36]) box("iron", x, top - dy, -35.89, 2 * r, 0.06, 0.08)
    }
  }

  // The platform meets the speakers' feet at 4.24 m. Keep the ironwork below their hands.
  box("ashlarTrim", 0, 4, -35.47, 7.6, 0.24, 1.25)
  box("gilt", 0, 4.06, -34.84, 7.62, 0.054, 0.05)
  for (const s of [-1, 1]) {
    parts.push({ type: "lathe", at: [s * 3.4, 0, -35.45], material: "ashlarTrim",
      profile: [[0, 0], [0.48, 0], [0.48, 0.27], [0.36, 0.32], [0.39, 0.45], [0.28, 0.52],
        [0.24, 3.44], [0.36, 3.54], [0.34, 3.7], [0.5, 3.86], [0.5, 4], [0, 4]] })
    box("iron", s * 3.6, 5, -35.45, 0.09, 0.07, 1.12)
  }
  for (let i = -12; i <= 12; i++) {
    const x = 0.3 * i
    box("iron", x, 4.23, -34.94, 0.043, 0.81, 0.043)
    if (i % 3 === 0) {
      box("iron", x, 4.24, -34.94, 0.09, 0.83, 0.09)
      parts.push({ type: "sphere", at: [x, 5.03, -34.94], radius: 0.073, material: "gilt" })
    }
    if (i < 12) parts.push({ type: "torus", at: [x + 0.15, 4.6, -34.94], radius: 0.132, tube: 0.018, material: "iron", segments: 16 })
  }
  box("iron", 0, 5, -34.94, 7.35, 0.07, 0.11)
  box("gilt", 0, 5.07, -34.94, 7.38, 0.035, 0.12)

  if (!set.materials?.pall) {
    // In the crowd reverse the south shop's shafts stop inside the roof.
    // Carry them through the slates to the two existing chimney caps.
    for (const [x, z] of [[4.762, 4.686], [7.702, 4.721]]) box("stone", x, 16, z, 0.6, 2.7, 0.55)
    return
  }
  // Bind the existing coffin and drape the pall over the lid at both sides.
  for (const y of [1.1, 1.56]) box("gilt", 0, y, -24, 0.84, 0.045, 2.24)
  for (const s of [-1, 1]) {
    box("pall", s * 0.45, 1.28, -24, 0.046, 0.4, 1.5)
    box("gilt", s * 0.45, 1.3, -24, 0.053, 0.03, 1.51)
    box("gilt", 0, 0.66, -24 + s * 1.4, 1.61, 0.04, 0.034)
    box("gilt", s * 0.8, 0.66, -24, 0.034, 0.04, 2.81)
    for (const dx of [-0.27, 0.27]) {
      box("gilt", dx, 1.12, -24 + s * 1.1, 0.06, 0.46, 0.033)
      parts.push({ type: "torus", at: [dx, 1.34, -24 + s * 1.13], material: "gilt", radius: 0.084, tube: 0.02 })
    }
  }
  set.atmosphere!.lights = parts.filter(p => p.type === "candleStand").map(p => ({
    at: [p.at![0], 1.8, p.at![1]], color: "#ffac5b", intensity: 3.8, distance: 3.4,
  }))
}
