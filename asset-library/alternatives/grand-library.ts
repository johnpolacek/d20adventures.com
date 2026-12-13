// Keep the crossing and the sealed archive at their story coordinates. The public
// nave runs south from the reading room. Only the comparison gets this shell.
import type { ObjectSpec as Part } from "@d20/stage/spec/set"
import type { Stage } from "@d20/stage"
import { contactTexture } from "@d20/stage/figures/standees"
import * as THREE from "three"
import { LOOKS, type Look } from "../looks"
import type { LookSet } from "../play"

const original = LOOKS["realm-of-myr/old-grand-library"]
export const look: Look = {
  ...original,
  buildId: "codex-6.1",
  play: false,
  grandHall: true,
  materials: {
    ...original.materials,
    stoneTrim: { scale: 1.45, relief: 0.16, mossAmount: 0.04, lichenAmount: 0.01 },
    floor: { ...original.materials!.floor, dust: 0.34, relief: 0.026, variance: 0.65, block: [1.05, 0.68] },
    oak: { ...original.materials!.oak, size: [0.61, 0.94], relief: 0.032 },
    oakDark: { ...original.materials!.oakDark, size: [0.66, 1.1] },
    doorRed: { ...original.materials!.doorRed, tint: "#bb7570" },
  },
  shots: {
    ...original.shots,
    wide: { iso: "9,10,26,65", isoat: "0,1,4" },
    staircase: { iso: "-28,12,12,61", isoat: "9.5,-7,3.8" },
  },
  roomLights: [
    [
      { at: [0, 7, 0.4], color: "#ffe4bd", intensity: 79, distance: 16, decay: 1.6 },
      { at: [7, 7, 4], color: "#aecfff", intensity: 47, distance: 15, decay: 1.6 },
      { at: [-7, 7, -3], color: "#bcdcff", intensity: 46, distance: 15, decay: 1.6 },
      { at: [-1.65, 1.65, 5.1], color: "#ffc07d", intensity: 9, distance: 5, decay: 1.6 },
      { at: [0, 4, -8], color: "#ffbd7c", intensity: 32, distance: 10, decay: 1.6 },
      { at: [0, 7, 9], color: "#ffc078", intensity: 32, distance: 12, decay: 1.6 },
      { at: [0, 7, 19], color: "#ffce94", intensity: 65, distance: 16, decay: 1.6 },
      { at: [0, 7, 31], color: "#ffd494", intensity: 65, distance: 16, decay: 1.6 },
    ],
    original.roomLights![1],
  ],
}

const books = ["bookRed", "bookGreen", "bookBlue", "bookBrown", "bookTan", "bookBlack", "bookCloth", "bookOx"]

function keep(p: Part) {
  const z = p.at?.at(-1)
  if ((z !== undefined && z < -12.3) || (p.type === "vault" && Number(p.to) < -12)) return true
  if (p.type === "archHead") return z === -12.2 && p.width === 1.8
  if (p.type === "box") return p.material === "ground" || books.includes(String(p.material))
  if (p.type === "panel") return p.material === "rug" || p.material === "doorRed"
  return ["desk", "bench", "chair", "armchair", "globe", "candleStand"].includes(p.type)
}

export function buildHall(set: LookSet) {
  const parts = (set.objects as Part[]).filter(keep)
  set.objects = parts
  // Add ornamental metalwork last, so it never changes a table's random stream.
  const trim: Part[] = []
  for (const p of parts) {
    if (p.id === "reading-table") p.manuscript = true
    if (p.type === "armchair") p.piping = true
    // End the archive roof inside the dividing wall, clear of the glass.
    if (p.type === "box" && p.material === "dark" && p.at?.[1] === 6.6) {
      p.at = [0, 6.6, -15.7]
      p.size = [8, 0.4, 7]
    }
  }
  Object.assign(set.rooms![0], { box: [-15, -0.5, -12, 15, 28, 38], ambient: 0.36 })
  const { camera, shots, crowd } = set as LookSet & {
    camera: object
    shots: Record<string, object>
    crowd: { groups: { people: { at: number[]; y?: number }[] }[] }
  }
  Object.assign(camera, { min: [-14.6, 0.4, -18.1], max: [14.6, 25, 37.6], maxDistance: 55 })
  Object.assign(shots.hall, { position: [0, 3.2, 29], target: [0, 7.4, -6], fov: 66 })
  Object.assign(shots.gallery, { position: [6.25, 6.2, 19], target: [-5, 5.2, -5], fov: 63 })
  Object.assign(shots.stacks, { position: [-8.65, 1.65, 7.2], target: [-14.7, 2.85, 10.35], fov: 63 })
  for (const person of crowd.groups[0].people) {
    if (person.y) person.at[0] = Math.sign(person.at[0]) * 13.55
  }

  const box = (at: [number, number, number], size: number[], material: string) => parts.push({ type: "box", at, size, material })
  const moulding = (at: [number, number, number], size: number[]) => trim.push({ type: "box", at, size, material: "gilt" })
  const stack = (at: [number, number, number], yaw: number, length: number, ladder?: number) => {
    const high = at[1] > 0
    // The ladder rides a rail along the back wall. Its brass rollers sit
    // astride the rail, with small castors at the two feet.
    if (ladder !== undefined) {
      const side = Math.sign(at[0])
      for (const offset of [-0.22, 0.22]) {
        const z = at[2] + side * (ladder + offset)
        for (const [y, d] of [[0.06, 1.15], [3.28, 0.6]]) {
          trim.push({ type: "cylinder", at: [at[0] - side * d, y, z], radius: 0.06, height: 0.046, pitch: 90, material: "brass" })
        }
      }
    }
    parts.push({ type: "bookcase", at, yaw, length, height: 3.8, depth: 0.46, bay: 1.2, shelf: high ? 0.5 : 0.38, fill: high ? 0.76 : 0.91, books, ladder, spinesOnly: high || at[2] > 10 })
  }
  const arch = (at: [number, number, number], yaw: number, width: number, height: number, thickness = 0.5) =>
    parts.push({ type: "archHead", at, yaw, width, height, thickness, moulding: 0.17, materials: { fill: "stone", trim: "stoneTrim" } })
  const glass = (at: [number, number, number], yaw: number, width: number, height: number, material: string) => {
    parts.push({ type: "panel", at, yaw, size: [width, height], arch: true, material, depth: 0.09, edge: "gilt" })
    arch(at, yaw, width, height, 0.27)
  }
  const gallery = (at: [number, number, number], yaw: number, length: number, gaps: number[][] = []) =>
    parts.push({ type: "gallery", at, yaw, length, level: 0, depth: 2.2, spacing: 0.32, brackets: 1.6, soffit: "soffit", gaps })
  box([0, -0.1, 13], [30.8, 0.1, 50.8], "floor")
  box([0, 27.5, 13], [31, 0.4, 51], "dark")

  // Matching end walls. The archive keeps both faces of the red door, in
  // its original opening, under a much larger shrine to Thyra.
  for (const north of [true, false]) {
    const yaw = north ? 0 : 180
    const z = north ? -12 : 38
    const sign = north ? 1 : -1
    const width = north ? 1.8 : 3.6
    const height = north ? 3 : 5
    parts.push({ type: "wall", at: [0, z - sign * 0.2], yaw, length: 30.8, height: 20, thickness: 0.4,
      a: { finish: "stone" }, b: { finish: "stone" }, openings: [{ at: 0, width, height, kind: "door" }] })
    if (!north) {
      arch([0, 0, 38.2], yaw, width, height)
      parts.push({ type: "panel", at: [0, 0, 37.99], yaw, size: [width, height], arch: true, material: "doorOak" })
    }
    for (const r of [2.65, 2.8]) {
      trim.push({ type: "torus", at: [0, 14.8, z + sign * 0.19], radius: r, tube: 0.055, arc: 180, material: "gilt" })
      for (const s of [-1, 1]) moulding([s * r, 6.16, z + sign * 0.19], [0.11, 8.64, 0.11])
    }
    glass([0, 6.2, z + sign * 0.04], yaw, 5.2, 11.2, north ? "thyra" : "saint")
    arch([0, 0, z + sign * 0.24], yaw, 5.8, 5.6)
    box([0, 5.6, z + sign * 0.25], [6.8, 0.24, 0.88], "stoneTrim")
    box([0, 5.84, z + sign * 0.25], [6.5, 0.08, 0.8], "gilt")
    for (const s of [-1, 1]) {
      for (const [x, radius, h] of [[2.85, 0.31, 3.3], [3.3, 0.34, 14.9]]) {
        parts.push({ type: "column", at: [x * s, 0, z + sign * 0.46], radius, height: h, flutes: 12 })
      }
      for (const y of [0, 4.2, 8.4]) {
        stack([s * 9.25, y, z], yaw, 10.1)
        if (y) gallery([s * 8.3, y, z], yaw, 9, y === 4.2 ? [[north ? s * 2 : -s * 3.3, north ? 3.4 : 2.3]] : [])
      }
      glass([s * 5.5, 12.6, z + sign * 0.04], yaw, 2.4, 4.6, "saint")
    }
  }

  // Recess the red door inside a gilt archivolt, with a pair of reading lights.
  for (const r of [1.04, 1.22]) {
    trim.push({ type: "torus", at: [0, 2.1, -11.83], radius: r, tube: 0.07, arc: 180, material: "gilt" })
    for (const s of [-1, 1]) moulding([s * r, 0, -11.83], [0.14, 2.1, 0.14])
  }
  for (const s of [-1, 1]) {
    for (const [y, radius, height, material] of [[0, 0.33, 0.22, "stoneTrim"], [0.22, 0.19, 1.65, "stoneTrim"], [1.87, 0.32, 0.12, "brass"], [1.99, 0.21, 0.5, "candleFlame"], [2.49, 0.28, 0.09, "brass"]] as const) {
      trim.push({ type: "cylinder", at: [s * 2, y, -11.44], radius, height, material, solid: y === 0 })
    }
    const yaw = -90 * s
    parts.push({ type: "wall", at: [s * 15.2, 13], yaw, length: 50, height: 16, thickness: 0.4, a: { finish: "stone" }, b: { finish: "stone" } })
    box([11.4 * s, 15.2, 13], [7.2, 0.28, 50], "soffit")
    for (const y of [4.2, 8.4]) gallery([15 * s, y, 13], yaw, 50, y === 8.4 ? [[s * 14, 2]] : [])
    for (let i = 0; i < 8; i++) {
      const z = -8.875 + 6.25 * i
      for (const y of [0, 4.2, 8.4]) {
        if (y === 8.4 && i % 2) continue
        stack([15 * s, y, z], yaw, 5.88, y === 0 && i % 2 ? 0.8 * s : undefined)
      }
      if (i % 2) {
        glass([14.94 * s, 8.7, z], yaw, 3.5, 6.35, "saint")
        box([14.8 * s, 8.5, z], [0.55, 0.2, 4], "stoneTrim")
      }
      arch([s * 7.8, 0, z], yaw, 6.25, 12, 0.88)
      parts.push({ type: "column", at: [s * 7.8, 0, z - 3.125], radius: 0.58, height: 9.6, flutes: 12, materials: { shaft: "stoneTrim" } })
      // Octagonal plinth under each pier and cut joints between stone drums.
      trim.push({ type: "cylinder", at: [s * 7.8, 0, z - 3.125], radius: 0.84, height: 0.39, segments: 8, material: "stone" })
      for (let j = 1; j < 6; j++) {
        const radius = 0.59 - j * 0.011
        trim.push({ type: "cylinder", at: [s * 7.8, 0.69 + 1.3 * j, z - 3.125], radius, height: 0.022, material: "stoneDark" })
      }
      for (const y of [0.77, 0.92, 7.8]) {
        trim.push({ type: "cylinder", at: [s * 7.8, y, z - 3.125], radius: y > 1 ? 0.56 : 0.61, height: 0.07, material: "gilt" })
      }
      if (Math.abs(z) < 6) {
        glass([7.5 * s, 12.25, z], yaw, 2.65, 6.1, "saint")
        moulding([7.5 * s, 12.15, z], [0.55, 0.1, 3])
      } else {
        // Pilasters carrying the vault on the aisle side.
        box([8.12 * s, 12, z], [0.28, 3.18, 0.56], "stoneTrim")
        box([8.12 * s, 12, z], [0.38, 0.25, 0.78], "gilt")
      }
    }
    box([s * 7.8, 12, 13], [0.48, 7.9, 50], "stone")
    box([s * 7.8, 11.85, 13], [1.14, 0.3, 50], "stoneTrim")
    // A pair of broad flights land in openings in the first gallery rail.
    parts.push({ type: "stairs", at: [s * 10.3, -2], rise: 4.2, run: 7.8, width: 3.3, rail: "none", boarded: true })
    for (const x of [8.62, 11.98]) {
      parts.push({ type: "beam", from: [s * x, 1, -2], to: [s * x, 5.2, -9.8], radius: 0.065, material: "brass" })
      for (let i = 0; i <= 12; i++) box([s * x, i * 0.35, -2 - i * 0.65], [0.095, 1.04, 0.095], "oakDark")
    }
    // Study bays in the aisles and paired reading tables in the nave.
    for (const z of [3, 13, 23, 33]) {
      stack([s * 10.8, 0, z], 0, 3.4)
      stack([s * 10.8, 0, z - 0.02], 180, 3.4)
      parts.push({ type: "armchair", at: [s * 11, z + 1.7], yaw: -s * 52 })
    }
    for (const z of [14.5, 22, 30.5]) {
      parts.push({ type: "desk", at: [s * 4.2, z], yaw, kind: "refectory", length: 5, width: 1.15, books: 5 })
      for (const x of [3.15, 5.25]) parts.push({ type: "bench", at: [s * x, z], yaw: x > 4 ? yaw : -yaw, length: 4.4, back: 0.46, style: "box" })
    }
  }

  // Barrel vaults spring from the arcade on either side of a square crossing.
  for (const [from, to] of [[-12, -7.8], [7.8, 38]]) {
    parts.push({ type: "vault", at: [0, 0], from, to, spring: 12, span: 15.6, bay: 5, repeat: [3, Math.round((to - from) / 5)], materials: { shell: "fresco", rib: "stoneTrim" } })
  }
  for (const z of [-7.8, 7.8]) arch([0, 12, z], 0, 15.6, 7.8, 0.32)
  const circle = Array.from({ length: 64 }, (_, i) => [7 * Math.cos(i * Math.PI / 32), 7 * Math.sin(i * Math.PI / 32)])
  parts.push({ type: "extrude", at: [0, 19.8, 0], plane: "xz", depth: 0.3, points: [[-8,-8],[8,-8],[8,8],[-8,8]], holes: [circle], material: "ceiling" })
  parts.push({ type: "cupola", at: [0, 20.1, 0], radius: 7, rise: 6.2, ribs: 16, oculus: 1.5, materials: { shell: "dome" } })
  parts.push({ type: "beam", from: [0, 26, 0], to: [0, 0, 0.8], radius: 1.35, radiusTo: 3, segments: 24, material: "shaftDome", open: true })
  // Two gilded rings bound the open drum.
  for (const radius of [7, 7.25]) trim.push({ type: "torus", at: [0, 19.8, 0], radius, tube: 0.085, pitch: 90, segments: 64, material: "gilt" })
  for (const z of [9, 19, 31]) {
    parts.push({ type: "chandelier", at: [0, 19.8, z], radius: 1.4, candles: 16, drop: z === 9 ? 8 : 10.4, materials: { timber: "brass" } })
  }
  for (const z of [17, 25, 33]) parts.push({ type: "panel", at: [0, 0.006, z], size: [4.2, 7.8], pitch: -90, material: "rug", depth: 0.012, edge: "rugEdge" })
  // The return flights at the south end lead to the uppermost stacks.
  for (const s of [-1, 1]) {
    parts.push({ type: "stairs", at: [s * 11.6, 4.2, 35.8], rise: 4.2, run: 7.8, width: 2.2, rail: s > 0 ? "left" : "right" })
    gallery([s * 12.8, 8.4, 27], -90 * s, 2)
    for (const y of [8.55, 9.33]) box([s * 11.65, y, 26], [2.3, 0.08, 0.08], "oakDark")
    for (const x of [10.5, 12.76]) box([s * x, 8.4, 26], [0.12, 1.05, 0.12], "oakDark")
  }
  parts.push(...trim)
}

// The room's point lights cast no shadows. Ground the furniture with the same
// soft contact map as the cast, in a single draw shared by every reading bay.
export function dressHall(stage: Stage, set: LookSet) {
  const transforms: THREE.Matrix4[] = []
  for (const part of set.objects as Part[]) {
    const at = part.at
    if (!at || at.at(-1)! < -12 || (at.length === 3 && at[1] !== 0)) continue
    const base = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(Number(part.yaw ?? 0)))
    base.setPosition(at[0], 0.012, at.at(-1)!)
    const shadow = (w: number, d: number, x = 0, z = 0) => {
      transforms.push(base.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0, z)).scale(new THREE.Vector3(w, 1, d)))
    }
    if (part.type === "desk" || part.type === "bench") {
      const length = Number(part.length)
      const width = Number(part.width ?? part.depth ?? 0.32)
      shadow(length * 1.6, width * 2.6)
      if (part.kind === "refectory") {
        const n = Math.max(1, Math.round(length / 1.8))
        for (let i = 0; i <= n; i++)
          for (const s of [-1, 1]) shadow(0.52, 0.52, (i / n - 0.5) * (length - 0.24), s * (width / 2 - 0.12))
      }
    }
    if (part.type === "chair") shadow(1.3, 1.4)
    if (part.type === "armchair") shadow(2.1, 2.1)
    if (part.type === "column") shadow(Number(part.radius) * 7, Number(part.radius) * 7)
    if (part.type === "globe" || part.type === "candleStand") shadow(1.15, 1.15)
    if (part.type === "bookcase") shadow(Number(part.length) * 1.7, 2.8, 0, 0.3)
  }
  const plane = new THREE.PlaneGeometry().rotateX(-Math.PI / 2)
  const material = new THREE.MeshBasicMaterial({ color: 0x130b09, alphaMap: contactTexture(), opacity: 0.8, transparent: true, depthWrite: false })
  const shadows = new THREE.InstancedMesh(plane, material, transforms.length)
  transforms.forEach((m, i) => shadows.setMatrixAt(i, m))
  shadows.name = "Library furniture shadows"
  shadows.raycast = () => {}
  // Project the actual tracery across the crossing. Reuse the live window
  // map and let the renderer light the readers, furniture and floor together.
  const glass = stage.world.getObjectByName("static:thyra") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  const sun = new THREE.SpotLight(0xffead0, 3400, 38, 0.205, 0.62)
  sun.map = glass.material.map
  sun.position.set(0, 12.2, -11.7)
  sun.target.position.set(-1.6, 0, 8.7)
  stage.world.add(shadows, sun, sun.target)
  return () => {
    sun.removeFromParent()
    sun.target.removeFromParent()
    sun.dispose()
    shadows.removeFromParent()
    shadows.dispose()
    plane.dispose()
    material.dispose()
  }
}
