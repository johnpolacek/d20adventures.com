import { reserveProp } from "../kordavos-props"
import { interiorLighting } from "@d20/stage/interior-lighting"
import type { MaterialSpec, ObjectSpec } from "@d20/stage/spec/set"
import type { LookSet } from "../play"

type Point = [number, number, number]
const brass = "#ffcb85", moon = "#98c8ff"
function pool(at: Point, intensity: number, distance: number, color = brass) {
  return { at, color, intensity, distance, decay: 1.65 }
}
function pendant(y: number, z: number, intensity: number, distance: number, aim = z) {
  return { ...pool([0, y, z], intensity, distance, "#ffe0af"), kind: "overhead" as const, target: [0, 0.6, aim] as Point }
}

function lighting(room: string) {
  switch (room) {
    case "stair-hall": return {
      box: [-6, -2, -18, 6, 13, 3.7],
      ...interiorLighting({
        fixtures: [pendant(7.65, -9, 113, 16), ...[-1, 1].map(side => ({
          ...pool([side * 5.1, 2.12, -9.4], 50, 10), kind: "wall" as const, target: [side * 3.8, 2.6, -13] as Point,
        }))],
        lights: [pool([0, 6.9, -15.1], 36, 15, moon), pool([0, 8.6, -9], 29, 14),
          pool([4, 1.45, 1.33], 3.4, 5), pool([0, 3.2, -2.6], 21, 11),
          pool([-5.46, 2, -7], 7, 6), pool([5.46, 2, -7], 7, 6)],
      }),
    }
    case "corridor": return {
      box: [-2.2, 0, -30, 2.2, 4.6, 0.6],
      ...interiorLighting({
        fixtures: [pendant(2.93, -7, 22, 9), pendant(2.93, -19, 18, 10, -20.8),
          { ...pool([-1.68, 2, -29.24], 9, 5), kind: "wall", target: [0, 1.25, -29.95] }],
        lights: [pool([0, 3.5, -7], 12, 10), pool([0, 3.5, -19], 9, 10), pool([-1.49, 1.77, -11.3], 11, 8),
          pool([-1.49, 1.8, -22.6], 15, 7, moon), pool([1.58, 2, -29.3], 7, 7), pool([0, 2.4, -26.8], 9, 9, moon)],
      }),
    }
    case "study": return {
      box: [-4.5, 0, -8.4, 4.5, 4.6, 1.6],
      ...interiorLighting({
        fixtures: [pendant(3.04, -4.2, 21, 8, -5.1),
          { kind: "hearth", at: [3.42, 0.64, -3.6], target: [0, 0.86, -5], color: "#ff9849", intensity: 19, distance: 9 },
          { ...pool([0, 3.2, -8.05], 32, 9, moon), kind: "wall", target: [-1, 0.75, -4] }],
        lights: [pool([3.35, 1.15, -3.6], 8, 5, "#ff9147"), pool([0.32, 1.26, -5.14], 0.68, 2.4),
          pool([0, 3.55, -4.2], 8, 9), pool([-3.54, 1.84, -7.38], 1.9, 3.8, "#ffe1a4"), pool([0, 2.3, -7.6], 9, 6, moon)],
      }),
    }
    case "wine-cellar": return {
      box: [-3.8, 0, -22, 3.8, 6.3, 3.7],
      ...interiorLighting({
        fixtures: [pendant(3.73, -7.4, 40, 11), pendant(3.73, -15.4, 43, 11),
          { ...pool([-2.1, 1.76, -20.43], 11, 6), kind: "wall", target: [0, 1.15, -21.8] }],
        lights: [pool([0, 4.12, -7.4], 17, 10), pool([0, 4.12, -15.4], 16, 10),
          pool([-1.1, 2, -0.45], 9, 7, "#ff943e"), pool([1.1, 2, -0.45], 9, 7, "#ff943e"),
          pool([2.15, 1.75, -20.58], 9, 7), pool([-0.88, 1.91, -21.17], 3.8, 3.4, "#bacfed")],
      }),
    }
    default: return {
      box: [-9.2, 0, -26.2, 9.2, 15, 8.2],
      ...interiorLighting({
        fixtures: [3, -7, -17].map(z => ({
          ...pendant(8.75, z, z === -17 ? 274 : 247, 19, z === -17 ? -18 : z),
          angle: 43, shadowIntensity: 0.89, penumbra: 0.88,
        })),
        lights: [pool([0, 9.6, 3], 34, 17), pool([0, 9.6, -7], 37, 17), pool([0, 9.6, -17], 32, 17),
          pool([-7.66, 3.1, -3], 45, 14, moon), pool([8.34, 3.2, -8], 66, 14, moon), pool([2.6, 3.21, -19.7], 19, 7)],
        bounce: 0.37,
      }),
    }
  }
}

// Package all external resources in the look, including those used only on a return visit.
export const finishes = {
  bronze: { type: "metal", color: "#e2b568", metalness: 0.68, roughness: 0.32 },
  jet: { type: "metal", color: "#182433", metalness: 0.39, roughness: 0.26 },
  gilt: { type: "metal", color: "#d6a152", metalness: 0.66, roughness: 0.36 },
  wickGlow: { type: "fire", color: "#ffb75e", intensity: 0.63, form: "halo" },
  velvet: { type: "image", map: "/stage/textures/market-jacquard.jpg", size: [0.56, 0.56], tint: "#ba2842", roughness: 0.91, shade: true },
  walnut: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#a96948", size: [0.38, 1.18], plank: [0.24, 3.6], relief: 0.035, wear: 1.35, roughness: 0.58, clearcoat: 0.32, clearcoatRoughness: 0.28 },
  lime: { type: "masonry", a: "#cec0a8", b: "#c2b398", c: "#deceb6", mortar: "#b29977",
    block: [1.45, 0.72], joint: 0.004, relief: 0.008, variance: 0.24, grime: 0.26 },
  peacock: { type: "cloth", color: "#fffafa", heraldry: "asterian", amp: 0.14 },
  lampPane: { type: "plain", color: "#ffcb6d", roughness: 0.46, emissive: "#ffad4e", emissiveIntensity: 1.8 },
  cutOak: { type: "image", map: "/stage/textures/door-oak.jpg", tint: "#886c50", roughness: 0.66 },
  fabric: { type: "image", map: "/stage/textures/market-jacquard.jpg", tint: "#9d2835", size: [0.29, 0.29], roughness: 0.87 },
  granite: { type: "image", map: "/stage/textures/stone-field.jpg", normal: "/stage/textures/stone-field-normal.jpg",
    roughnessMap: "/stage/textures/stone-field-arm.jpg", size: [2.7, 2.7], tint: "#9198a7", relief: 1.1, roughness: 0.78 },
  paving: { type: "image", map: "/stage/textures/market-setts.jpg", normal: "/stage/textures/market-setts-normal.jpg",
    roughnessMap: "/stage/textures/market-setts-arm.jpg", size: [3.2, 3.2], tint: "#888694", footstep: "stone", relief: 0.84, roughness: 0.56, clearcoat: 0.23, clearcoatRoughness: 0.34 },
} satisfies Record<string, MaterialSpec>

function tools(set: LookSet) {
  const parts = set.objects as ObjectSpec[]
  const box = (material: string, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) =>
    parts.push({ type: "box", material, at: [x, y, z], size: [w, h, d], yaw })
  const ring = (material: string, at: Point, radius: number, tube: number, pitch = 0, yaw = 0) =>
    parts.push({ type: "torus", material, at, radius, tube, pitch, yaw, segments: 48 })
  const stem = (material: string, from: Point, to: Point, radius: number, radiusTo = radius) =>
    parts.push({ type: "beam", material, from, to, radius, radiusTo, segments: 8 })
  return { parts, box, ring, stem }
}

export function mansionInterior(set: LookSet, room: string) {
  const ball = room.startsWith("ballroom")
  const cellar = room === "wine-cellar"
  const hall = room === "stair-hall"
  const m = set.materials!
  set.rooms = [{ ...lighting(room), ambient: 0, fill: 0, exposure: ball ? 0.96 : 1.04 }]
  if (!ball) delete set.atmosphere!.lights
  if (cellar) Object.assign(m, { cellarStone: m.granite, cellarVault: m.granite, cellarFloor: m.paving, rackNew: m.walnut })
  else Object.assign(m, { cellarStone: m.lime, ballWall: m.lime, panelling: m.walnut, ballPanel: m.walnut, stageWood: m.walnut })
  if (ball) Object.assign(m, { carpet: { ...m.fabric, tint: "#6c1d30" } })
  if (room === "study") {
    Object.assign(m, {
      paper: { ...m.paper, color: "#ac936b" },
    })
    Object.assign(m.cabinetGlass, { opacity: 0.065 })
  }
  if (cellar) {
    Object.assign(m, { caskHead: m.cutOak })
    for (const key of ["bottleDark", "bottleBrown", "bottleGreen"]) Object.assign(m[key], { roughness: 0.12, clearcoat: 0.94, clearcoatRoughness: 0.085 })
  }
  if (hall) Object.assign(m, { cellarFloor: m.marble, cellarVault: m.lime, cellarRib: m.marbleTrim })
  for (const key of ["marble", "marbleColumn", "marbleTrim"]) {
    if (m[key]) Object.assign(m[key], { roughness: key === "marble" ? 0.135 : 0.24 })
  }
  const { parts, box, ring, stem } = tools(set)
  for (const p of parts) {
    if (p.type === "chandelier") Object.assign(p, { style: "forged", tier: ball ? 8 : 4, halo: true, materials: { timber: cellar ? "iron" : "bronze", halo: "wickGlow" } })
    if (room === "study" && p.type === "bookcase") Object.assign(p, { fill: 0.77, books: ["bookRed", "bookBlue", "bookGreen", "bookTan", "bookOx"] })
    if (p.type === "curtain") p.braid = true
    if (p.type === "gallery") p.spacing = 0.25
    if (p.type === "desk" || p.type === "bookcase") Object.assign(p, { bindings: true })
    if (p.type === "armchair") Object.assign(p, { upholstered: true, piping: true })
    if (p.type === "wineRack" && p.at?.[0] === 0) p.blown = true
    if (p.type === "torch") Object.assign(p, { yaw: 180 })
    if (p.type === "panel" && p.material === "rug" && !cellar && !ball && room !== "study") {
      // One physical repeat of the runner per length of carpet.
      const panels = hall ? 3 : 6, d = (hall ? 13 : 28.6) / panels
      p.size = [1.8, d]
      for (let i = 1; i < panels; i++) parts.push({ ...p, material: "runner", at: [0, 0.004, (hall ? -1.5 : -0.6) - d * i] })
      m.runner = m.rug
    }
  }
  if (ball || hall) {
    // Twin stone borders and brass fillets frame a compass rose beneath each pendant.
    const r = ball ? 4.88 : 2.24
    for (const side of [-1, 1]) {
      for (const [offset, width, mat] of [[0, 0.22, "jet"], [-0.19, 0.034, "bronze"], [0.19, 0.034, "bronze"]] as const) {
        box(mat, side * (r + offset), 0, ball ? -6 : -8.7, width, 0.01, ball ? 27.8 : 17.35)
      }
    }
    for (const z of ball ? [3, -7, -17] : [-10.9]) {
      for (const radius of [0.46, 1.84, 2.04]) ring(radius === 1.84 ? "jet" : "bronze", [0, 0, z], radius, radius === 1.84 ? 0.034 : 0.016, 90)
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8
        const point = (angle: number, radius: number): Point => [Math.sin(angle) * radius, 0, z + Math.cos(angle) * radius]
        for (const sign of [-1, 1]) stem(i % 2 ? "bronze" : "jet", point(a + sign * 0.18, 0.47), point(a, i % 2 ? 1.15 : 1.79), 0.026, 0.01)
      }
    }
  }
  if (ball) ballroom(set, room === "ballroom-drake")
  else if (cellar) crypt(set)
  else apartments(set, room)
}

function ballroom(set: LookSet, revealed: boolean) {
  const { parts, box, ring, stem } = tools(set)
  for (const side of [-1, 1]) {
    for (const z of [6, 2, -2, -6, -10, -14, -18, -22]) {
      const x = side * 6
      for (const y of [0.39, 0.5, 4.97, 5.11]) ring("bronze", [x, y, z], 0.405, 0.029, 90)
      for (let i = -1; i <= 1; i++) box(i ? "bronze" : "jet", x, 7.47 + i * 0.16, z - 1.9, 0.55, i ? 0.065 : 0.24, 4)
      box("bronze", x - side * 0.31, 7.16, z, 0.09, 0.63, 0.42)
      ring("bronze", [x - side * 0.33, 6.52, z], 0.31, 0.038, 0, 90)
    }
    // The cloth returns down both flanks so the gallery cannot see round the reveal.
    parts.push({ type: "curtain", at: [-3.4 + side * 2.36, 0.91, -23.55], yaw: 90 * side,
      width: 4.25, height: 5.21, folds: 14, depth: 0.09, gather: 0, cloth: "velvet", braid: true })
    for (const x of [1.3, 3.8, 5.6]) {
      box("bronze", side * x, 7.42, -25.72, 0.11, 4.2 - x / 2, 0.12)
    }
  }
  for (const p of parts) {
    if (p.type === "banner" && p.at) {
      p.at[2] = -25.03
      p.material = "peacock"
    }
    if (p.type === "curtain" && p.at?.[0] === 0) p.gather = 0
  }
  treeSeal(set, 0, 9.83, -25.54, 1.1)
  // Frame the front edge and return the carpet around the stair nosings.
  for (const side of [-1, 1]) {
    box("bronze", side * 4.22, 0.91, -21.75, 3.95, 0.015, 0.038)
    for (let i = 0; i < 15; i++) {
      const x = side * (2.52 + i * 0.25)
      ring("bronze", [x, 0.911, -21.89], 0.063, 0.012, 90)
    }
  }
  for (let i = 0; i < 3; i++) box("bronze", 0, 0.255 + i * 0.3, -20.19 - i * 0.35, 4.32 - i * 0.4, 0.035, 0.045)
  // The view out of the gallery sits below the moon, across the walled garden.
  for (let i = 0; i < 23; i++) {
    const x = 24 + Math.sin(24 * i) * 2, z = -28 + i * 1.9
    const y = -1.8 + Math.sin(7 * i) * 0.64
    box("jet", x, -5.4, z, 1.7, 5.4 + y, 1.96)
    for (let j = 0; j < 3; j++) if ((i + j) % 3) box("lampPane", x - 0.87, y - 0.92, z + (j - 1) * 0.48, 0.05, 0.37, 0.18)
    parts.push({ type: "cone", material: "jet", at: [x, y, z], radius: 1.52, height: i % 5 ? 1.38 : 3.8, segments: 5 })
  }
  // Lantern rooms, eaves and leaded spires across the gardens. The east
  // rail and the knotted rope keep their marks above the landing outside.
  for (const [x, y, z] of [[19, 0.6, -10.3], [22, 0.96, -12.8], [29, 1.21, -9.1], [23, 0.78, -6.7]]) {
    box("walnut", x, -5.4, z, 1.46, 5.4 + y, 1.42)
    for (const h of [-1.16, -0.15, 0]) box("bronze", x, y + h, z, 1.64, 0.056, 1.62)
    for (const k of [-1, 0, 1]) {
      box("lampPane", x - 0.74, y - 0.94, z + 0.39 * k, 0.038, 0.49, 0.186)
      box("jet", x - 0.78, y - 0.94, z + 0.39 * k, 0.038, 0.5, 0.024)
    }
    parts.push({ type: "cone", material: "jet", at: [x, y, z], radius: 1.29, height: 2.68, segments: 8 })
    stem("bronze", [x, y + 2.67, z], [x, y + 3.37, z], 0.062, 0.012)
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4
      stem("bronze", [x + 1.29 * Math.sin(a), y, z + 1.29 * Math.cos(a)], [x, y + 2.69, z], 0.022)
    }
  }
  for (const x of [9.38, 9.53, 11.97, 12.12]) box("jet", x, 0.008, -8, 0.039, 0.013, 2.4)
  for (const z of [-9.29, -6.71]) {
    box("walnut", 8.87, 0, z, 0.22, 4.85, 0.22)
    for (const y of [0.18, 0.36, 1.07, 2.93, 3.13, 4.72]) box("bronze", 8.86, y, z, 0.28, 0.052, 0.28)
    stem("jet", [8.79, 1.21, z], [8.79, 2.84, z], 0.082)
  }
  // An old sunburst high over the proscenium.
  for (const r of [1.1, 1.28]) ring("bronze", [0, 9.83, -25.64], r, 0.064)
  for (let n = 0; n < 32; n++) {
    const a = Math.PI * n / 16
    const ray = (r: number): Point => [Math.sin(a) * r, 9.83 + Math.cos(a) * r, -25.63]
    stem("bronze", ray(1.34), ray(n % 2 ? 1.94 : 2.63), 0.084, 0.01)
  }
  // A moving pair replaces the flat front drop. Do not bake a hidden animal into the room probe.
  box("velvet", -3.4, 6.09, -23.55, 4.84, 0.08, 4.36)
  set.objects = parts.map(p => p.type === "cage" && !revealed
    ? { type: "box", material: "velvet", solid: true, size: [3.4, 3.5, 2.8], at: p.at } as ObjectSpec
    : p).filter(p => !(p.type === "curtain" && p.at?.[0] === -3.4))
}

function apartments(set: LookSet, room: string) {
  const { box, ring, stem } = tools(set)
  const hall = room === "stair-hall", study = room === "study"
  const edge = hall ? 5.88 : study ? 4.38 : 2.08
  for (const side of [-1, 1]) {
    // Recessed rails, stiles and thin gilt beads pick up the wall lights.
    const x = side * edge
    const length = hall ? 17.4 : study ? 7.8 : 29.4
    const high = study ? 2.08 : 1.04
    for (let z = -0.5; z > -length; z -= 1.2) {
      if (!hall && !study && side > 0 && Math.abs(z + 21) < 1.5) continue
      box("oakDark", x, 0.12, z, 0.065, high, 0.084)
      for (const y of [0.25, high - 0.08]) box("bronze", x, y, z - 0.6, 0.025, 0.023, 1.12)
    }
    box("walnut", x, hall ? 6.7 : 4.09, -length / 2, 0.17, 0.23, length)
    box("bronze", x, hall ? 6.61 : 4.01, -length / 2, 0.19, 0.055, length)
  }
  if (hall) {
    // The return camera looks through the doorway from the hall. Close
    // the old gap above the bottom tread, then continue the rail into shadow.
    for (const x of [3, 5]) box("granite", x, -2.4, 2.2, 0.5, 2.42, 3)
    box("granite", 4, -2.4, 3.55, 1.58, 5.12, 0.19)
    for (const x of [3.12, 4.88]) {
      box("walnut", x, 0, -0.06, 0.24, 2.77, 0.24)
      for (const y of [0, 0.28, 2.32, 2.46]) box("bronze", x, y, -0.06, 0.31, 0.064, 0.31)
      stem("walnut", [x < 4 ? 3.36 : 4.64, 1.08, 0.2], [x < 4 ? 3.36 : 4.64, -0.55, 3.4], 0.059)
    }
    for (const y of [0.15, 2.46]) box("walnut", -2.98, y, -0.08, 6.22, 0.13, 0.16)
    box("walnut", 4, 2.5, -0.07, 2.21, 0.31, 0.29)
    box("bronze", 4, 2.77, -0.07, 2.35, 0.076, 0.36)
    box("granite", 4, 0.004, 0.41, 1.5, 0.019, 0.8)
    for (const y of [0.15, 2.46]) box("walnut", 1.56, y, -0.08, 2.92, 0.13, 0.16)
    tools(set).parts.push({ type: "torch", at: [2.6, 1.58, -0.07], yaw: 180 })
    for (const side of [-1, 1]) {
      for (const x of [2.12, 5.52]) {
        box("walnut", x * side, 0, -17.57, 0.16, 9.5, 0.33)
        for (const y of [0.26, 3.63, 4.16, 9.37]) box("bronze", x * side, y, -17.53, 0.24, 0.089, 0.42)
      }
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 4 + (side < 0 ? Math.PI : 0)
        stem("bronze", [0, 7.22, -17.6], [1.49 * Math.sin(a), 7.22 + 1.49 * Math.cos(a), -17.6], 0.06, 0.025)
      }
    }
    for (const x of [-4, 4]) {
      tools(set).parts.push({ type: "banner", at: [x, 9.3, -17.27], w: 1.86, h: 4.8, material: "peacock" })
    }
    for (const x of [-1.78, 1.78]) box("marbleTrim", x, 0, -17.77, 0.44, 6.84, 0.4)
    for (const x of [-5.3, -2.82, 2.82, 5.3]) box("velvet", x, 4.63, -17.86, 1.16, 3.55, 0.14)
    for (const r of [1.5, 1.67]) ring("bronze", [0, 7.22, -17.69], r, 0.065)
    for (let i = -3; i <= 3; i++) {
      const h = Math.sqrt(2.25 - (i * 0.42) ** 2)
      box("jet", 0.42 * i, 7.22 - h, -17.67, 0.055, 2 * h, 0.055)
    }
  } else if (study) {
    for (let i = -5; i <= 5; i++) {
      const h = 0.26 + 0.3 * Math.cos(5 * i) ** 2
      box("jet", i * 0.22, 0.91, -8.31, 0.23, h, 0.024)
      for (const dx of [-0.05, 0.05]) box("lampPane", i * 0.22 + dx, 0.94 + h / 2, -8.29, 0.026, 0.043, 0.016)
    }
    for (const x of [-1.27, -0.65, 0.65, 1.27]) box("bronze", x, 0.89, -8.28, 0.027, 3.25, 0.035)
    // Faceted stones set in brass cups on a raised plinth.
    for (const p of tools(set).parts) if (p.type === "sphere" && p.material === "gem" && p.at) {
      p.at[1] = 1.037
      p.segments = 26
      box("walnut", p.at[0], 0.86, p.at[2]!, 0.164, 0.123, 0.156)
      ring("bronze", [p.at[0], 0.992, p.at[2]!], 0.055, 0.016, 90)
    }
    // Framed damask above the dado on either side of the window.
    for (const side of [-1, 1]) {
      const x = 2.64 * side
      box("walnut", x, 0, -8.34, 1.38, 4.15, 0.1)
      for (const [y, h] of [[0.15, 1.03], [1.34, 2.44]]) {
        box("velvet", x, y, -8.27, 1.09, h, 0.045)
        for (const offset of [-0.56, 0.56]) box("bronze", x + offset, y, -8.24, 0.022, h, 0.028)
        for (const edge of [y, y + h]) box("bronze", x, edge, -8.24, 1.14, 0.026, 0.028)
      }
      ring("bronze", [x, 2.6, -8.2], 0.42, 0.023)
      treeSeal(set, x, 2.6, -8.18, 0.41)
    }
    box("velvet", -3.9, 0.24, -8.04, 0.92, 1.73, 0.044)
    for (const y of [0.35, 0.88, 1.43]) {
      for (let i = 0; i < 10; i++) box("bronze", -4.3 + 0.088 * i, y, -7.5, 0.034, 0.018, 0.014)
    }
    // Cabinet joinery, glass shelves, idol and twin daggers.
    for (const x of [-4.38, -3.42]) for (const z of [-8.07, -7.51]) box("walnut", x, 0.25, z, 0.055, 1.78, 0.055)
    for (const y of [0.32, 0.84, 1.4, 1.94]) {
      box("glassShelf", -3.9, y, -7.8, 0.94, 0.026, 0.53)
      box("bronze", -3.9, y, -7.49, 1.01, 0.025, 0.025)
    }
    for (const side of [-1, 1]) {
      const x = -3.9 + side * 0.23
      stem("steel", [x, 0.71, -7.65], [x - side * 0.12, 0.38, -7.65], 0.036, 0.01)
      box("bronze", x, 0.69, -7.65, 0.17, 0.023, 0.035)
      stem("walnut", [-3.9, 1.65, -7.72], [x * 0.7 - 1.17, 1.86, -7.72], 0.033, 0.01)
    }
    stem("walnut", [-3.9, 1.43, -7.72], [-3.9, 1.75, -7.72], 0.122, 0.058)
    ring("bronze", [-3.9, 1.71, -7.68], 0.11, 0.019)
    for (const z of [-4.12, -3.96, -3.1, -2.78]) ring("bronze", [4.39, 2.92, z], 0.042, 0.012)
    for (let i = 0; i < 6; i++) box("paper", -0.61, 0.81 + i * 0.011, -5.05, 0.53, 0.01, 0.32, 7 * Math.sin(i))
    // Quill, dark inkwell and a cord around a stack of folded letters.
    for (const x of [-0.7, -0.5]) box("leatherRed", x, 0.877, -5.05, 0.012, 0.011, 0.34)
    stem("jet", [-0.82, 0.8, -5.52], [-0.82, 0.91, -5.52], 0.074, 0.048)
    ring("bronze", [-0.82, 0.91, -5.52], 0.049, 0.01, 90)
    stem("paper", [-0.82, 0.9, -5.52], [-0.99, 1.26, -5.58], 0.01, 0.014)
    for (let i = 0; i < 14; i++) {
      const k = i / 14
      stem("paper", [-0.89 - 0.1*k, 1.05 + k*0.21, -5.55], [-0.97 - 0.06*k, 1.14 + k*0.16, -5.55], 0.011, 0.01)
    }
    box("leatherRed", -0.51, 0.88, -5.03, 0.065, 0.015, 0.06, 23)
  } else {
    for (const side of [-1, 1]) {
      box("walnut", side * 1.19, 0, -29.8, 0.19, 3.31, 0.23)
      box("bronze", side * 1.08, 0.04, -29.76, 0.035, 3, 0.06)
      ring("bronze", [0.19 * side, 1.28, -29.73], 0.118, 0.024)
      ring("bronze", [2, 1.4, -21 + side * 0.22], 0.12, 0.029, 0, 90)
      for (const y of [0.31, 1.88, 3.07]) {
        box("walnut", 2.045, y, -21 + side * 0.59, 0.09, 0.12, 1.08)
        box("bronze", 1.99, y + 0.036, -21 + side * 0.59, 0.022, 0.028, 1.07)
      }
    }
    for (const side of [-1, 1]) {
      box("walnut", side * 0.19, 1.27, -29.79, 0.137, 0.23, 0.15)
      stem("bronze", [side * 0.19, 1.395, -29.84], [side * 0.19, 1.395, -29.69], 0.036)
    }
    // Fine shoots and thorns break up the long bent timbers around Astrid’s door.
    for (const p of [...tools(set).parts]) {
      if (p.type !== "beam" || p.material !== "branch" || !Array.isArray(p.from) || !Array.isArray(p.to)) continue
      const [x, y, z] = p.from
      if (z > -29.5) continue
      const dx = p.to[0] - x, dy = p.to[1] - y
      const bend = 0.09 * Math.sin(18 * y + x)
      const point = (k: number): Point => [x + k * dx + bend * Math.sin(Math.PI*k), y + k * dy, z + 0.045]
      for (let i = 0; i < 5; i++) stem("branch", point(i / 5), point((i + 1) / 5), 0.023, 0.019)
      const [a, b, c] = point(0.42)
      stem("jet", [a, b, c], [a + bend * 1.7, b + 0.13, c + 0.05], 0.027, 0.01)
    }
    treeSeal(set, 0, 2.1, -29.68, 0.72)
    ring("bronze", [0, 2.1, -29.76], 0.72, 0.026)
    ring("bronze", [2, 2.44, -21], 0.46, 0.039, 0, 90)
  }
}

function crypt(set: LookSet) {
  const { box } = tools(set)
  box("granite", 0, 0, 3.58, 1.5, 2.7, 0.21)
  for (const side of [-1, 1]) {
    {
      const x = side * 1.4
      box("walnut", x, 0, -21.75, 0.14, 2.65, 0.51)
      for (const y of [0.1, 0.23, 2.32, 2.46]) box("iron", x, y, -21.75, 0.18, 0.06, 0.54)
    }
    for (const z of [-1.45, -6.35, -11.15, -15.95, -20.58]) {
      const x = side * 3.04
      box("cellarRib", x, 0, z, 0.35, 2.61, 0.32)
      for (const y of [0, 2.29, 2.5]) box("cellarStep", x, y, z, 0.48, 0.15, 0.44)
      for (const y of [0.4, 2.19]) box("iron", x, y, z, 0.37, 0.075, 0.34)
    }
    for (const z of [-2.75, -5.11, -7.47, -9.83, -12.19, -14.55, -16.91, -19.27]) {
      box("iron", 3.38 * side, 2.23, z, 0.08, 0.056, 2.28)
    }
  }
}

// Twisted thorn with forked roots and two opposed crowns in a circular boss.
function treeSeal(set: LookSet, x: number, y: number, z: number, r: number) {
  const { stem } = tools(set)
  const point = (a: number, b: number): Point => [x + a * r, y + b * r, z]
  for (const side of [-1, 1]) {
    const path = [[0, -0.94], [-0.13, -0.56], [0.09, -0.23], [-0.06, 0.08], [0.26, 0.26], [0.32, 0.54], [0.62, 0.74]]
    for (let i = 1; i < path.length; i++) {
      const [a, b] = path[i - 1], [c, d] = path[i]
      stem("jet", point(a * side, b), point(c * side, d), (0.15 - i * 0.019) * r, Math.max(0.01, (0.13 - i * 0.018) * r))
    }
    for (const [a, b, c, d] of [[0.1,-0.5,0.52,-0.78],[0.12,-0.46,0.73,-0.54],[0.25,0.26,0.74,0.09],[0.59,0.15,0.89,0.39],[0.31,0.5,0.11,0.9],[0.32,0.48,0.73,0.49]]) {
      stem("jet", point(side*a,b), point(side*c,d), r*0.069, 0.011)
    }
  }
}

// The rooms behind the three search hotspots are scenery. Keep collision on
// the original threshold, even with a clear view through the opened door.
export function showDiscovery(set: LookSet, room: string, scene: string | undefined, changes: readonly string[]) {
  const { box, ring, stem, parts } = tools(set)
  const has = (id: string) => changes.includes(id)
  const open = (id: string) => has(id + ":open") || has(id + ":destroyed")
  const m = set.materials!
  Object.assign(m, { threshold: { type: "decal", color: "#000000", opacity: 0 } })
  const view = set as LookSet & { shots: Record<string, object> }
  const lamp = (point: Point) => {
    const lit = set.rooms![0] as { lights: ReturnType<typeof pool>[] }
    // Keep one slot for the new source and stay within the room budget.
    if (lit.lights.length >= 6) lit.lights.pop()
    lit.lights.push(pool([point[0], point[1] + 0.38, point[2]], 6.5, 6))
    const [x, y, z] = point
    for (const h of [0, 0.21]) ring("bronze", [x, y + h, z], 0.086, 0.018, 90)
    for (const dx of [-0.071, 0.071]) stem("jet", [x + dx, y, z], [x + dx, y + 0.22, z], 0.011)
    parts.push({ type: "cylinder", material: "lampPane", radius: 0.047, height: 0.18, at: point })
  }
  // A discovered ward glints in the key plate. A broken seal goes dark.
  // Only the spent trap leaves a branching scorch across the door.
  const lock = (id: string, trap: string, x: number, y: number, z: number) => {
    const unlatched = has(id + ":unlocked") || has(id + ":broken")
    const sprung = has(trap + ":sprung")
    const rim = has(trap + ":detected") ? "lampPane" : has(trap + ":disarmed") || sprung ? "jet" : "bronze"
    box("jet", x, y - 0.07, z, 0.135, 0.14, 0.017)
    ring(rim, [x, y, z + 0.015], 0.053, 0.01)
    stem("bronze", [x, y, z + 0.018], [x + (unlatched ? 0.041 : 0), y - (unlatched ? 0 : 0.044), z + 0.018], 0.011)
    if (sprung) for (const side of [-1, 1]) {
      const end: Point = [x + side * 0.13, y + 0.031, z + 0.023]
      stem("jet", [x, y, z + 0.022], end, 0.016, 0.01)
      stem("jet", end, [x + side * 0.21, y - 0.06, z + 0.022], 0.01, 0.01)
    }
  }
  const book = (x: number, y: number, z: number, read: boolean) => {
    const first = parts.length
    box("jet", x, y, z, 0.34, 0.085, 0.27)
    box(room === "corridor" ? "jet" : "bronze", x, y + 0.027, z + 0.135, 0.05, 0.033, 0.017)
    if (room === "study" || room === "corridor") reserveProp(set, first, room === "study" ? "blackthorn-ledger" : "antonov-journal")
    if (read) {
      for (const side of [-1, 1]) box("lime", x + 0.155 * side, y + 0.09, z, 0.29, 0.024, 0.25)
    }
  }
  const alcove = (z: number, width: number, depth: number) => {
    const wall = parts.find(p => ((p.type === "box" && p.solid) || p.type === "woodHeld") && p.at?.[2] === z - 0.3)
    if (!wall) throw new Error("Missing mansion threshold")
    if (wall.type === "box") wall.material = "threshold"
    const half = room === "corridor" ? 2.8 : 4.4
    for (const side of [-1, 1]) {
      box("cellarStone", side * (half + width / 2) / 2, 0, z - 0.3, half - width / 2, 5, 0.6)
      box("walnut", side * (half + 0.05), 0, z - depth / 2, 0.12, 4.3, depth)
    }
    box("cellarStone", 0, 3, z - 0.3, half * 2, 4, 0.6)
    box("walnut", 0, -0.1, z - depth / 2, half * 2, 0.1, depth)
    box("walnut", 0, 4.15, z - depth / 2, half * 2, 0.14, depth)
    box("cellarStone", 0, 0, z - depth, half * 2, 4.3, 0.14)
  }
  if (room === "corridor" && scene === "welcome-to-kordavos/the-rangers-quarters" && has("ranger-door-open")) {
    alcove(-30, 2.2, 5)
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]
      const z = p.at?.[2] ?? 0
      if ((p.type === "box" && p.at?.[1] === 0 && p.at[0] === 0 && z < -29.8 && z > -30)
        || ((p.type === "torus" || p.type === "beam") && (z === -29.73 || z === -29.76 || (Array.isArray(p.from) && p.from[2] === -29.68)))) parts.splice(i, 1)
    }
    box("doorOak", -1.08, 0, -31.07, 0.095, 3, 2.18)
    box("rug", 0.12, 0, -32.3, 1.6, 0.022, 3.7)
    // Writing table, maps, bow, brass-bound chest and a trophy above the flue.
    box("walnut", 1.19, 0.76, -33, 1.81, 0.1, 0.87)
    for (const x of [0.41, 1.97]) for (const z of [-33.31, -32.68]) box("oakDark", x, 0, z, 0.09, 0.76, 0.09)
    box("paper", 1.24, 0.86, -33, 0.9, 0.02, 0.54, 9)
    box("walnut", -1.9, 0, -33, 1.1, 0.57, 0.64)
    for (const x of [-2.27, -1.53]) box("bronze", x, 0, -33, 0.065, 0.59, 0.67)
    for (const side of [-1, 1]) {
      stem("walnut", [-1.86, 1.56, -34.3], [-1.52, 1.56 + side * 0.83, -34.3], 0.053, 0.014)
      stem("bronze", [0, 2.47, -34.55], [0.73 * side, 2.98, -34.55], 0.063, 0.018)
      for (let i = 1; i <= 3; i++) stem("bronze", [i * side * 0.18, 2.46 + i * 0.13, -34.55], [side * i * 0.21, 2.84 + i * 0.13, -34.57], 0.029, 0.01)
    }
    stem("linen", [-1.52, 0.73, -34.3], [-1.52, 2.39, -34.3], 0.01)
    lamp([1.84, 0.87, -33.16])
    box("granite", 0, 0, -34.81, 1.92, 3.25, 0.19)
    box("walnut", 0, 2.27, -34.57, 1.92, 0.13, 0.48)
    for (const side of [-1, 1]) {
      box("walnut", 0.82 * side, 0, -34.57, 0.15, 2.29, 0.28)
      for (const y of [0.12, 0.27, 2.09, 2.21]) box("bronze", 0.82 * side, y, -34.57, 0.18, 0.046, 0.32)
    }
    ring("bronze", [0, 1.76, -34.64], 0.34, 0.026)
    treeSeal(set, 0, 1.76, -34.61, 0.33)
    box("walnut", 0, 0, -34.56, 1.37, 0.81, 0.29)
    for (let i = 0; i < 4; i++) {
      const x = 0.63 + i * 0.19
      stem("paper", [x, 0.908, -33.34], [x + 0.073, 0.908, -33.13], 0.045)
      ring("bronze", [x + 0.037, 0.908, -33.23], 0.047, 0.01)
    }
    const found = has("ranger-niche-open")
    const center = found ? -1.55 : 0
    for (let i = 0; i < 6; i++) {
      box("walnut", center, i * 0.43, -34.3, 1.48, 0.06, 0.48)
      if (i < 5) for (let j = 0; j < 13; j++) box(["bookRed","bookTan","bookGreen","bookBrown"][(i + j) % 4],
        center - 0.62 + 0.102 * j, i * 0.43 + 0.06, -34.25, 0.094, 0.31 + 0.057 * Math.sin(3 * i + j), 0.27)
    }
    if (found) {
      box("walnut", 0, 1.04, -34.51, 1.38, 0.09, 0.48)
      // The corridor camera and room lights normally stop at the closed doorway.
      const camera = (set as LookSet & { camera: { min: Point } }).camera
      camera.min[2] = -34
      const interior = set.rooms![0] as { box: number[] }
      interior.box[2] = -35
      view.shots.journal = { position: [0.1, 1.59, -33.9], target: [0, 1.17, -34.47], fov: 36, label: "Mikhail’s journal" }
      book(0, 1.13, -34.47, false)
      lamp([-0.5, 1.13, -34.42])
    }
    view.shots.quarters = { position: [0, 1.68, -29.65], target: [0, 1.4, -34.44], fov: 62, label: "Astrid’s quarters" }
  }
  if (room === "study") {
    lock("desk-drawer-lock", "desk-lightning-ward", 0, 0.57, open("mahogany-desk-drawer") ? -4.28 : -4.81)
    if (open("mahogany-desk-drawer")) {
      box("walnut", 0, 0.46, -4.6, 0.84, 0.05, 0.55)
      box("walnut", 0, 0.5, -4.32, 0.86, 0.14, 0.05)
      for (const side of [-1, 1]) box("walnut", 0.4 * side, 0.5, -4.6, 0.04, 0.14, 0.55)
      ring("bronze", [0, 0.56, -4.27], 0.046, 0.012)
      book(0, 0.52, -4.58, has("blackthorn-ledger:read"))
      if (!has("mahogany-desk-drawer:looted")) box("bronze", 0.31, 0.52, -4.56, 0.075, 0.06, 0.075)
    }
    if (has("tapestry-hidden-door:found") || open("private-study-door")) {
      const tapestry = parts.find(p => p.type === "banner")
      if (tapestry) Object.assign(tapestry, { at: [4.33, 3.9, -7.57], w: 0.46 })
      if (!open("private-study-door")) box("doorOak", 4.37, 0, -6.6, 0.1, 2.86, 1.54)
      else {
        for (const p of parts) {
          if (p.type !== "box" || !p.at || p.at[0] <= 4.35 || !Array.isArray(p.size)) continue
          const intersectsDoor = Math.abs((p.at[2] ?? 0) + 6.6) < 0.8 + p.size[2] / 2
          if (intersectsDoor && p.at[1] < 2.86) p.material = "threshold"
        }
        for (const [z, d] of [[-2.6, 6.4], [-7.9, 1]]) box("lime", 4.8, 0, z, 0.6, 4.6, d)
        box("lime", 4.8, 2.85, -6.6, 0.6, 1.75, 1.6)
        box("walnut", 6.5, -0.12, -6.6, 4.1, 0.12, 3.8)
        box("walnut", 6.5, 3.2, -6.6, 4.1, 0.12, 3.8)
        for (const z of [-4.7, -8.5]) box("lime", 6.5, 0, z, 4.1, 3.21, 0.16)
        box("lime", 8.5, 0, -6.6, 0.12, 3.2, 3.8)
        box("walnut", 7.78, 0, -6.7, 1, 0.44, 2.2)
        box("linen", 7.78, 0.44, -6.7, 1, 0.16, 2.2)
        box("linen", 7.74, 0.6, -7.44, 0.86, 0.11, 0.46)
        box("velvet", 7.73, 0.6, -6.27, 1.04, 0.062, 1.37)
        box("velvet", 7.21, 0.27, -6.27, 0.036, 0.37, 1.37)
        box("rug", 6.32, 0, -6.62, 1.53, 0.016, 2.71)
        for (const z of [-7.75, -5.62]) {
          box("walnut", 7.27, 0, z, 0.08, 0.86, 0.08)
          ring("bronze", [7.27, 0.79, z], 0.067, 0.013, 90)
        }
        box("walnut", 8.17, 1.62, -6.7, 0.54, 0.08, 2.12)
        for (let i = 0; i < 13; i++) box(i % 3 ? "bookBrown" : "bookTan", 8.16, 1.7, -7.55 + i * 0.12, 0.31, 0.35, 0.105)
        box("walnut", 6, 0, -7.97, 0.84, 0.84, 0.62)
        lamp([6, 0.85, -7.97])
        view.shots.cot = { position: [3.6, 1.55, -6.6], target: [7.8, 1.1, -6.6], fov: 62, label: "Behind the tapestry" }
      }
    }
  }
  if (room === "wine-cellar") {
    const opened = open("drakovan-vault-door")
    if (!opened && !has("bottle-latch:pulled")) {
      if (has("hidden-alcove-latch:found")) ring("bronze", [0.54, 1.29, -21.59], 0.048, 0.01)
      return
    }
    const rack = parts.find(p => p.type === "wineRack" && p.at?.[0] === 0)
    if (rack) Object.assign(rack, { materials: { wood: "threshold", back: "threshold", bottle: "threshold", bottleB: "threshold", bottleC: "threshold" } })
    for (const side of [-1, 1]) {
      box("iron", side * 1.22, 0, -21.78, 0.2, 2.66, 0.28)
      box("walnut", side * 1.76, 0, -21.75, 0.86, 2.4, 0.35)
      for (let j = 0; j < 12; j++) box("iron", side * 1.76, j * 0.2, -21.56, 0.84, 0.03, 0.05)
    }
    box("iron", 0, 2.54, -21.78, 2.64, 0.16, 0.28)
    if (!opened) {
      box("walnut", 0, 0, -21.86, 2.3, 2.54, 0.17)
      for (const y of [0.3, 1.17, 2.24]) box("iron", 0, y, -21.72, 2.2, 0.13, 0.09)
      lock("vault-lock", "vault-lightning-ward", 0.63, 1.18, -21.63)
      ring("bronze", [0.63, 1.18, -21.61], 0.17, 0.033)
    } else {
      alcove(-22, 2.2, 2.4)
      for (const y of [0.42, 0.98, 1.54, 2.1]) {
        box("walnut", 0, y, -24, 3.4, 0.1, 0.48)
        for (let j = 0; j < 18; j++) box(j % 3 ? "jet" : "walnut", -1.52 + j * 0.154, y + 0.1, -24, 0.15, 0.32 + 0.08 * Math.sin(y + j), 0.32)
      }
      box("walnut", 0, 0, -23.27, 1.6, 0.86, 0.76)
      book(0, 0.86, -23.14, has("drakovan-archive-ledger:read"))
      lamp([0.59, 0.86, -23.33])
    }
  }
  // The desktop opens a rebuilt scene on its staging's first camera.
  if (view.shots.quarters) return has("ranger-niche-open") ? "journal" : "quarters"
  if (view.shots.cot) return "cot"
  if (room === "study" && open("mahogany-desk-drawer")) return "desk"
  if (room === "wine-cellar") return "farRack"
}
