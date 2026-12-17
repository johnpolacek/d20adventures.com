import type { ObjectSpec } from "@d20/stage/spec/set"
import type { LookSet } from "../play"

type Point = [number, number, number]

function kit(set: LookSet) {
  const parts = set.objects as ObjectSpec[]
  const box = (material: string, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) =>
    parts.push({ type: "box", material, at: [x, y, z], size: [w, h, d], yaw })
  const rod = (material: string, from: Point, to: Point, radius: number, radiusTo = radius) =>
    parts.push({ type: "beam", material, from, to, radius, radiusTo, segments: 8 })
  return { parts, box, rod }
}

// The authored solids, gallery and camera marks stay in the original coordinate system.
// Split the ground around the drain. A dark patch over the old continuous floor would
// hide the stairs when the lid lifts.
export function buildEstate(set: LookSet) {
  set.objects = (set.objects as ObjectSpec[]).filter(p => {
    if (p.type === "gallery") {
      p.spacing = 0.25
      p.rail = 1.01
    }
    // Extrusions run down local -Z. Span the facade from the east gable.
    if (p.type === "extrude" && p.material === "roof") {
      p.at = [23, 15.6, -26]
      p.points = [[-8.4, 0], [8.4, 0], [0, 2.8]]
    }
    if (p.type === "box" && p.at?.[0] === 26 && p.solid) p.material = "oldWall"
    if (p.type === "rope" || p.type === "bush" || p.material === "ground") return false
    if (p.material === "iron" || p.material === "rune" || p.material === "void") return false
    if (p.at?.[2] === -9.4 && p.material === "ashlarTrim") return false
    // Replace the stick-on window grids and the overlapping balcony window.
    if (p.at?.[2] !== undefined && p.at[2] > -18 && p.at[2] < -17.7 && p.material !== "doorLit") return false
    return true
  })
  const { parts, box, rod } = kit(set)
  function slab(mat: string, left: number, right: number, near: number, far: number, top: number) {
    box(mat, (left + right) / 2, top - 0.3, (near + far) / 2, right - left, 0.3, far - near)
  }
  for (const [x0, x1, z0, z1] of [[-70, 23.1, -60, 60], [24.5, 70, -60, 60], [23.1, 24.5, -60, -9.92], [23.1, 24.5, -8.88, 60]]) {
    slab("ground", x0, x1, z0, z1, 0)
    const l = Math.max(16.9, x0), r = Math.min(25.7, x1)
    if (l < r) slab("gravel", l, r, Math.max(-14.9, z0), Math.min(-6.95, z1), 0.028)
  }
  // The trafficked centre of the gravel lane turns east at the landing.
  // Worn shoulders keep the moss, with a clear line right up to the drain.
  slab("walk", 17.32, 18.68, -14.86, 16.9, 0.034)
  slab("walk", 18.68, 22.86, -10.32, -8.84, 0.034)
  // Enter at the hinge and descend under the garden path.
  for (const sign of [-1, 1]) {
    box("stoneTrim", 23.8, -0.13, -9.4 + sign * 0.64, 1.9, 0.23, 0.24)
    box("stoneTrim", 23.8 + sign * 0.82, -0.13, -9.4, 0.24, 0.23, 1.035)
    box("oldWall", 22.97, -2.6, -9.4 + sign * 0.59, 3.3, 2.56, 0.14)
    const z = -9.4 + sign * 0.36
    rod("hinge", [24.5, 0.112, z - 0.135], [24.5, 0.112, z + 0.135], 0.059)
    box("hinge", 24.59, 0.097, z, 0.2, 0.038, 0.14)
    for (const dz of [-0.105, 0.105])
      rod("bronze", [24.5, 0.112, z + dz], [24.5, 0.112, z + dz + 0.017], 0.062)
  }
  for (let i = 0; i < 10; i++) {
    const x = 24.35 - i * 0.3
    box("terrace", x, -2.6, -9.4, 0.302, 2.55 - i * 0.142, 1.04)
    box("stone", x - 0.12, -0.102 - i * 0.142, -9.4, 0.084, 0.063, 1.035)
  }
  box("void", 21.46, -2.6, -9.4, 0.14, 2.6, 1.12)

  // Tall paired lights, radial fanlights, sills and arch stones. The balcony doors
  // occupy two of the bays on the piano nobile.
  for (let floor = 0; floor < 3; floor++) {
    const y = 1.44 + 4.6 * floor
    for (let bay = -5; bay <= 5; bay++) {
      const x = bay * 4.08
      if ((!floor && !bay) || (floor === 1 && x > 10 && x < 19)) continue
      const light = (bay * 7 + floor * 3 + 36) % 5
      const pane = light === 0 ? "windowDark" : light === 2 ? "fanlight" : "windowWarm"
      box("ashlarTrim", x, y - 0.19, -17.8, 2.44, 0.21, 0.49)
      box(pane, x, y, -17.96, 1.68, 2.08, 0.07)
      parts.push({ type: "cylinder", material: pane, at: [x, y + 2.08, -17.99], radius: 0.84, height: 0.06, pitch: 90 })
      for (const side of [-1, 1]) {
        box("ashlarTrim", x + side * 0.95, y, -17.85, 0.22, 2.1, 0.32)
        box("ashlarTrim", x + side * 0.95, y + 1.98, -17.8, 0.32, 0.15, 0.44)
        box("iron", x + side * 0.43, y, -17.88, 0.036, 2.1, 0.045)
      }
      box("ashlarTrim", x, y, -17.86, 0.098, 2.08, 0.21)
      for (const dy of [1, 2.08]) box("iron", x, y + dy, -17.89, 1.7, 0.06, 0.072)
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (i + 0.5) / 9
        const along = (r: number): Point => [x + Math.cos(a) * r, y + 2.08 + Math.sin(a) * r, -17.86]
        parts.push({ type: "box", material: "ashlarTrim", at: along(0.814), roll: a * 180 / Math.PI - 90,
          size: [0.34, i === 4 ? 0.39 : 0.265, i === 4 ? 0.44 : 0.32] })
        if (i % 2 === 0) rod("iron", along(0), along(0.87), 0.023)
      }
    }
    box("ashlarTrim", 0, y + 3.43, -17.84, 46, 0.14, 0.4)
    box("bronze", 0, y + 3.42, -17.62, 46, 0.047, 0.06)
  }
  // Stepped eaves with thin gilded courses.
  for (const y of [14.77, 15.12, 15.48]) {
    box("ashlarTrim", 0, y, -17.78, 46, 0.15, 0.5)
    box("bronze", 0, y, -17.51, 46, 0.062, 0.06)
  }
  // A stepped pediment over the entrance, dark radial relief on the tympanum.
  parts.push({ type: "extrude", at: [0, 6.39, -14.5], points: [[-4.7, 0], [4.7, 0], [0, 2.18]], depth: 0.98, material: "ashlar" })
  for (const s of [-1, 1]) {
    rod("ashlarTrim", [0, 8.58, -14.46], [s * 4.8, 6.36, -14.46], 0.16)
    box("iron", s * 1.56, 1.6, -17.82, 0.2, 3.8, 0.38)
    for (let i = 0; i < 8; i++) {
      const x = s * (4.86 - i * 0.1)
      box("ashlarTrim", x, 0, -11 - i * 0.4, 0.32, 0.7 + 0.2 * i, 0.42)
      if (s > 0) box("bronze", 0, 0.164 + i * 0.2, -10.78 - i * 0.4, 9.45 - 0.2 * i, 0.036, 0.04)
    }
    rod("ashlarTrim", [4.9 * s, 0.7, -10.84], [4.1 * s, 2.26, -14], 0.17)
    parts.push({ type: "lantern", at: [4.86 * s, 0.69, -11], height: 1.32, post: true })
    const pier = s * 3.2 - 6
    box("ashlarTrim", pier, 3.38, 22, 1.28, 0.22, 1.28)
    box("bronze", pier, 3.29, 22, 1.07, 0.052, 1.07)
    box("stoneTrim", pier, 0, 22, 1.18, 0.42, 1.18)
    const lamp = pier - s * 1.08
    rod("iron", [pier, 3.21, 22], [lamp, 3.21, 22], 0.034)
    rod("bronze", [pier, 2.83, 22], [lamp, 3.21, 22], 0.022)
    box("iron", lamp, 2.56, 22, 0.041, 0.68, 0.041)
    box("lamp", lamp, 2.64, 22, 0.15, 0.34, 0.15)
    for (const y of [2.59, 2.97]) box("iron", lamp, y, 22, 0.226, 0.05, 0.226)
    for (const dx of [-0.095, 0.095]) for (const dz of [-0.095, 0.095])
      box("bronze", lamp + dx, 2.6, 22 + dz, 0.032, 0.4, 0.032)
    parts.push({ type: "cone", material: "bronze", radius: 0.175, height: 0.18, at: [lamp, 3.01, 22], segments: 4, yaw: 45 })
  }
  for (let i = -7; i <= 7; i++) {
    const a = i * 0.18
    rod("bronze", [0, 6.54, -14.46], [1.46 * Math.sin(a), 6.54 + 1.46 * Math.cos(a), -14.46], 0.061, 0.014)
  }
  // The discreet service door faces down the gravel walk.
  box("timber", 18, 0, -17.78, 1.68, 2.84, 0.27)
  for (let i = 0; i < 8; i++) box("door", 17.3 + i * 0.2, 0, -17.63, 0.193, 2.7, 0.056)
  for (const y of [0.35, 2.25]) box("iron", 18, y, -17.58, 1.6, 0.072, 0.052)
  parts.push({ type: "wallLantern", at: [19.25, 2.38, -18], reach: 0.42 })

  // Terraced yew beds, with narrow cypress silhouettes beyond the open chase path.
  for (const x of [13.4, 22.55]) for (const z of [-2.65, 3.12, 12.7]) {
    box("stoneTrim", x, 0, z, 5.1, 0.24, 4.16)
    box("ground", x, 0.21, z, 4.84, 0.09, 3.91)
    for (let i = -2; i <= 2; i++) for (const edge of [-1, 1]) {
      parts.push({ type: "bush", at: [x + i, 0.28, z + edge * 1.56], size: 1.02 + (i % 2) * 0.08 })
    }
    for (let i = 0; i < 5; i++) {
      parts.push({ type: "bush", at: [x, 0.26 + i * 0.68, z], size: 1.54 - i * 0.22 })
    }
  }
  for (let z = -17; z <= 17; z += 2) {
    box("stoneTrim", 26, 3.38, z, 0.86, 0.22, 1.99)
    if (z % 6 === 1 || z === -13 || z === -7) box("stoneTrim", 25.67, 0, z, 0.38, 3.42, 0.54)
    if (Math.abs(z + 9.4) > 2) parts.push({ type: "bush", at: [25.22, z], size: 1.28 })
  }
}

export function prepareVisit(set: LookSet, id?: string) {
  const scene = id?.split("/").pop()
  const entry = !scene || scene === "entry-to-the-ball"
  const hunt = scene === "the-hunt-for-the-assassin"
  const { parts, box, rod } = kit(set)
  if (!entry) {
    delete set.crowd
    for (const p of parts) if (p.material === "doorLit") p.material = "timber"
  }
  // Hinge on the existing piers. The street stays visible through both leaves.
  for (const s of [-1, 1]) {
    const gate = (u: number, y: number): Point => [-6 + s * (2.7 - u * (entry ? 0.14 : 1)), y, 22 - u * (entry ? 0.99 : 0)]
    for (const y of [0.24, 0.88, 2.78]) rod("iron", gate(0, y), gate(2.7, y), 0.049)
    for (let i = 0; i <= 12; i++) {
      const u = i * 0.225, y = 3.08 + 0.58 * Math.sin(Math.PI * u / 2.7)
      rod("iron", gate(u, 0.07), gate(u, y), i % 6 === 0 ? 0.046 : 0.024)
      rod("bronze", gate(u, y - 0.04), gate(u, y + 0.2), 0.067, 0.01)
      if (i > 0) {
        rod("iron", gate(u - 0.225, 3.08 + 0.58 * Math.sin(Math.PI * (u - 0.225) / 2.7)), gate(u, y), 0.036)
        parts.push({ type: "torus", material: "bronze", at: gate(u - 0.1125, 0.56), radius: 0.11, tube: 0.016, segments: 14, yaw: entry ? -s * 82 : 0 })
      }
    }
    // Sunburst and paired antlers on opposite leaves.
    for (let i = 0; i < 14; i++) {
      const a = Math.PI * i / 7
      if (s > 0) rod("bronze", gate(1.35, 1.85), gate(1.35 + Math.cos(a) * 0.54, 1.85 + Math.sin(a) * 0.54), 0.054, 0.012)
      else {
        const side = i % 2 ? 1 : -1, y = 1.37 + 0.14 * Math.floor(i / 2)
        const u = 1.35 + side * (y - 1.37) * 0.62
        rod("bronze", gate(u, y), gate(u + side * 0.09, y + 0.15), 0.046)
        if (i % 4 < 2) rod("bronze", gate(u, y), gate(u - side * 0.1, y + 0.23), 0.03, 0.01)
      }
    }
  }
  if (!hunt) box("void", 23.8, -0.05, -9.4, 1.4, 0.04, 1.04)
  if (hunt) {
    box("glove", 18, 0.024, 0, 0.163, 0.046, 0.18, -12)
    box("glove", 18.03, 0.025, 0.12, 0.182, 0.067, 0.095, -12)
    for (let i = 0; i < 5; i++) {
      const x = 17.925 + i * 0.033
      rod("glove", [x, 0.048, -0.052], [x - (i ? 0.02 : 0.065), 0.045, -0.17 + Math.abs(i - 2) * 0.024], 0.018, 0.012)
    }
    box("poison", 17.984, 0.069, -0.042, 0.064, 0.012, 0.045, 21)
  }
  const lamp = (x: number, y: number, z: number, intensity: number, distance: number, color = "#ffb266") =>
    ({ at: [x, y, z], intensity, distance, color })
  const lights = [
    lamp(-8, 2.81, 22.34, 1.32, 5), lamp(-4, 2.81, 22.34, 1.32, 5),
    lamp(0, 3.1, -15, entry ? 72 : 7, 13), lamp(19.2, 2.5, -17.15, 8, 6),
    lamp(25, 2.4, -12, 8, 6), lamp(15, 7.4, -16.6, 12, 7),
    ...(entry ? [lamp(-4.6, 2.6, -10, 29, 9), lamp(4.6, 2.6, -10, 29, 9)] :
      hunt ? [lamp(18.34, 1.65, -9, 9, 6), lamp(18.65, 1.65, -4.8, 8, 6)] :
        [lamp(20.7, 2.8, -9, 18, 7, "#aacdff")]),
  ]
  const spots = entry ? [-10, -2, 0].map(x => ({
    at: [x, 2.93, x ? 11.84 : -10.4], target: [-5, 0, x ? 14 : 3], color: "#ffb850", angle: 40,
    intensity: x ? 22 : 24, distance: x ? 15 : 28, castShadow: false,
  })) : []
  Object.assign(set.atmosphere!, { lights, spots })
}
