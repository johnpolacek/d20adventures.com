// The Blackthorn mansion from outside as Opus 5.6 builds it, to answer the adventure's own paintings of it: the gates and
// the wet court under an amber dusk as the ball begins, and later the balcony and the frosted garden under a great cold
// moon. The set keeps its plan, its marks, its cameras and every solid. Shapes: packages/stage/src/builders/blackthorn-court.ts,
// with the old lanes' houses (lanes.ts). What stands in the windows: scripts/stage-textures-blackthorn.mjs, `ball`.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Stage } from "@d20/stage/stage"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import type { Made } from "./made"
import { FAIR_FILES } from "./harvest-fair-look"
import { HOUSE_MATERIALS } from "./blackthorn-house"
import type { Body, Guest } from "./blackthorn-company"
import { named, own, place } from "./high-road"
import { LANE_MATERIALS } from "./lanes"
import { QUAY_MATERIALS } from "./quayside"

type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
type P3 = [number, number, number]
const T = "/stage/textures/"
const image = (name: string, more: Spec = {}) => ({ type: "image", map: `${T}${name}.webp`, shade: true, ...more }) as MaterialSpec
const goods = (tint: string, roughness: number, more: Spec = {}) => image("fair-linen", { floor: false, size: [0.5, 0.5], tint, roughness, ...more })
const stone = (tint: string, more: Spec = {}) => image("quay-slab", { floor: false, normal: `${T}quay-slab-normal.webp`, relief: 1.1, size: [1.5, 1.5], tint, roughness: 0.82, ...more })
const far = (name: string) => QUAY_MATERIALS[name]

export const COURT_MATERIALS: Record<string, MaterialSpec> = {
  ...LANE_MATERIALS,
  quayFarWall: far("quayFarWall"),
  quayFarRoof: far("quayFarRoof"),
  quayFarPane: far("quayFarPane"),
  wyrmFlame: HOUSE_MATERIALS.wyrmFlame,
  wyrmHalo: { type: "fire", color: "#ffa850", intensity: 0.42, form: "halo" },
  // Pale stone gone the colour of honey and smoke: dressed blocks, carved trim, and what feet have worn.
  bgStone: stone("#b9ae9c"),
  bgTrim: stone("#8f8d8a", { mirrored: false, relief: 0.85, size: [1.7, 1.7], roughness: 0.78 }),
  bgNear: stone("#8f8d8c", { relief: 0.9, size: [0.34, 0.34], roughness: 0.6 }),
  // Wet through: the lit windows and the lamps stand in it.
  bgPave: image("quay-slab", { normal: `${T}quay-slab-normal.webp`, relief: 0.42, size: [1.9, 1.9], tint: "#a4a8a8", roughness: 0.34, polish: 0.82, footstep: "stone" }),
  bgWorn: stone("#b8ad98", { relief: 0.9, roughness: 0.42, footstep: "stone", floor: undefined }),
  bgSnow: image("fair-linen", { floor: false, mirrored: false, size: [1.6, 1.6], tint: "#e6ecf2", roughness: 0.85 }),
  bgSlate: image("quay-slab", { floor: false, mirrored: false, normal: `${T}quay-slab-normal.webp`, relief: 0.9, size: [0.9, 0.9], tint: "#5f7580", roughness: 0.42 }),
  bgLead: image("bk-patina", { floor: false, mirrored: false, normal: `${T}bk-patina-normal.webp`, relief: 0.8, size: [1.6, 1.6], tint: "#8c9ea2", metalness: 0.25, roughness: 0.55 }),
  // The windows. What is in them gives its own light.
  bgGlass: image("bk-ball", { floor: false, shadow: false, roughness: 0.3, tint: "#ffc07c", glow: 1.25 }),
  bgDim: image("bk-ball", { floor: false, shadow: false, tint: "#7c8894", roughness: 0.2, glow: 0.22 }),
  bgEmber: { type: "plain", color: "#000000", roughness: 1, emissive: "#ff9a38", emissiveIntensity: 1.5 },
  bgLamp: { type: "glass", color: "#a8702c", opacity: 0.55, roughness: 0.2, emissive: "#ffab4e", emissiveIntensity: 1.5 },
  // Metal, wood and cloth.
  bgIron: image("bk-patina", { floor: false, normal: `${T}bk-patina-normal.webp`, relief: 1.3, size: [0.3, 0.3], tint: "#33302e", metalness: 0.5, roughness: 0.4 }),
  bgBronze: goods("#8a673a", 0.42, { metalness: 0.6, mirrored: false, shadow: false }),
  bgGilt: goods("#c08c3a", 0.38, { metalness: 0.55, mirrored: false, shadow: false }),
  bgDoor: image("bk-walnut", { floor: false, normal: `${T}bk-walnut-normal.webp`, relief: 0.8, size: [0.8, 0.8], roughness: 0.5 }),
  bgWool: image("bk-velvet", { normal: `${T}bk-velvet-normal.webp`, relief: 0.7, size: [0.7, 0.7], roughness: 0.92, footstep: "soft" }),
  bgCloth: goods("#ffffff", 0.9, { double: true }),
  bgHide: goods("#ffffff", 0.5),
  // What grows, and what it grows in.
  laneLeaf: { ...LANE_MATERIALS.laneLeaf, mirrored: false, shadow: false } as MaterialSpec,
  bgYew: image("bk-yew", { floor: false, mirrored: false, normal: `${T}bk-yew-normal.webp`, relief: 1.3, size: [0.5, 0.5], roughness: 0.62 }),
  // A hedge's flat top would shine under a low moon, so its leaves are dull.
  bgHedge: image("bk-yew", { floor: false, mirrored: false, normal: `${T}bk-yew-normal.webp`, relief: 1.3, size: [0.5, 0.5], roughness: 1 }),
  // Leaves and grass throw no shadow of their own, where thousands of them would only be noise.
  bgLeaf: image("road-tarnish", { floor: false, mirrored: false, shadow: false, size: [0.3, 0.3], roughness: 0.82, double: true }),
  bgBlade: image("road-tarnish", { floor: false, mirrored: false, shadow: false, size: [0.3, 0.3], roughness: 0.85, double: true }),
  bgSoil: image("quay-slab", { shadow: false, normal: `${T}quay-slab-normal.webp`, relief: 1.6, size: [0.5, 0.5], tint: "#75665a", roughness: 0.96 }),
  bgGravel: image("quay-slab", { normal: `${T}quay-slab-normal.webp`, relief: 2.4, size: [0.42, 0.42], tint: "#8f8c82", roughness: 0.92, footstep: "stone" }),
  bgTurf: image("oath-turf", { normal: `${T}oath-turf-normal.webp`, relief: 2.4, size: [2, 2], tint: "#747e6c", roughness: 1, footstep: "soft" }),
  // The grate: cut signs that have all but gone out, and black water under them.
  bgRune: { type: "plain", color: "#141c24", roughness: 0.7, emissive: "#4f9cff", emissiveIntensity: 0.55 },
  bgDeep: { type: "plain", color: "#04080c", roughness: 0.1, emissive: "#0c3a5c", emissiveIntensity: 0.5 },
}
const MINE = new Set(Object.keys(COURT_MATERIALS))

// The yews of the garden, by where they stand.
const cut = (at: number[], size: number) => (at[0] > 25 ? (Math.round(at[1] * 1.7) % 3 === 0 ? "ball" : "cone") : at[1] < -10 ? "box" : at[1] < 0 ? "tiers" : at[1] < 8 ? "ball" : size > 1.3 ? "cone" : "tiers")

export function dressCourt(set: LookSet) {
  const parts = named(set)
  const out: Part[] = []
  const put = (type: string, id: string, more: Spec = {}) => void out.push({ type, id, ...more } as unknown as Part)
  const zero = { at: [0, 0, 0] }
  let front = false
  for (const part of parts) {
    const at = (part.at ?? [0, 0, 0]) as number[]
    const keep = (type = "woodHeld", more: Spec = {}) => void out.push({ type, ...place(part), as: own(part), ...more } as unknown as Part)
    if (part.type === "squareTower") { keep("bgTower", { r: 3.45, h: 23.6, cap: 8, east: at[0] > 0 }); continue }
    if (part.type === "column") { keep("bgColumn", { height: 5.6, radius: part.radius, foot: 1.6 }); continue }
    if (part.type === "gallery") { keep("bgBalcony", { length: part.length, depth: part.depth, rail: part.rail }); continue }
    if (part.type === "rope") { out.push({ ...part, radius: 0.026, materials: { rope: "quayRope" } } as unknown as Part); continue }
    if (part.type === "lantern") { keep("bgLantern", part.height ? { height: part.height } : { k: 1.35 }); continue }
    if (part.type === "wallLantern") { keep("bgLantern", { reach: part.reach, k: 1.1 }); continue }
    if (part.type === "bush") { keep("bgYew", { size: part.size, shape: cut(at, part.size as number), leaves: Math.round(900 + (part.size as number) * 900) }); continue }
    // The street’s far side is more of the house, set out below in ranges.
    if (part.type === "tenement") { keep(); continue }
    if (part.type === "box") {
      const size = part.size as number[]
      const stuff = String(part.material)
      if (stuff === "ground") { out.push({ ...part, material: "laneGround" } as Part); continue }
      // The house itself, its gate piers and its walls.
      if (size[0] === 46 && size[1] === 15) { front = true; keep("bgFront", { at: [0, 0, 0], as: undefined }); keep("woodHeld", { id: `${part.id}-held` }); continue }
      if (part.solid && size[0] === 17) { keep("bgWall", { long: 17, height: 2.6, thick: 0.6, spears: true }); continue }
      if (part.solid && size[0] === 18) { keep("bgWall", { long: 18, height: 3.4, thick: 0.6, ivy: 0.7 }); continue }
      if (part.solid && size[2] === 36) { keep("bgWall", { long: 36, height: 3.4, thick: 0.6, along: "z", ivy: 1.3 }); continue }
      if (part.solid && size[2] === 24) { keep("bgRail", { long: 24, height: 1.2 }); continue }
      if (part.solid && size[1] === 3.6) { keep("bgPier", { wide: 1, height: 3.6 }); continue }
      if (stuff === "ashlarTrim" && size[0] === 9.2) { keep("bgPorch"); continue }
      if (size[0] === 0.5 && size[1] === 5) { keep("bgPost", { height: 5, wide: 0.5 }); continue }
    }
    keep()
  }
  if (!front) throw new Error("The mansion has no front")
  put("bgStair", "grand-stair", zero)
  // The gates, swept open into the court.
  put("bgLeaf", "gate-west", { ...zero, from: [-8.7, 22], to: [-8.4, 19.6] })
  put("bgLeaf", "gate-east", { ...zero, from: [-3.3, 22], to: [-3.6, 19.6] })
  put("bgOverthrow", "gate-head", { at: [-6, 0, 22], span: 5.4, foot: 3.62, rise: 1.25 })
  // Ground: flags over the court, wet from the day, and the garden's grass, soil and gravel.
  put("bgFlags", "court", { ...zero, areas: [[-12.6, -10.55, 9.65, 21.6], [-9.2, 21.6, -2.8, 28.5]], lift: 0.034 })
  put("bgGround", "lawns", { ...zero, runs: [
    ["bgTurf", 1, 10.3, -17.9, 25.7, 17.7, 0.003], ["bgTurf", 0.9, -26, -17.4, -12.9, 21.6, 0.003],
    ["bgGravel", 1, 16.85, -17.3, 19.15, 17.6, 0.006], ["bgGravel", 0.95, 10.4, -7.05, 25.6, -4.95, 0.008], ["bgGravel", 0.95, 10.4, 6.95, 25.6, 9.05, 0.008],
  ] })
  // The garden's ways are laid with the same stone as the court, worn hollow, and kerbed against the grass.
  put("bgFlags", "ways", { ...zero, areas: [[16.95, -17.3, 19.05, 17.6], [10.4, -6.95, 16.93, -5.05], [19.07, -6.95, 25.6, -5.05], [10.4, 7.05, 16.93, 8.95], [19.07, 7.05, 25.6, 8.95]], lift: 0.034 })
  const kerbs: number[][] = []
  for (const x of [16.87, 19.13]) for (const [a, b] of [[-17.3, -7.03], [-4.97, 6.97], [9.03, 17.6]]) kerbs.push([x, a, x, b])
  for (const zed of [-7.03, -4.97, 6.97, 9.03]) for (const [a, b] of [[10.4, 16.8], [19.2, 25.6]]) kerbs.push([a, zed, b, zed])
  put("bgKerb", "kerbs", { ...zero, lines: kerbs })
  const BEDS = [[11, -3.9, 16.2, 6], [19.8, -3.9, 24.6, 6], [11, 9.9, 16.2, 16.6], [19.8, 9.9, 24.6, 16.6]]
  put("bgGrass", "blades", { ...zero, areas: [[10.4, -17.8, 25.6, 17.6]], each: 84, skip: [...BEDS.map(([a, b, c, d]) => [a - 0.12, b - 0.12, c + 0.12, d + 0.12]), [16.78, -17.4, 19.22, 17.7], [10.3, -7.12, 25.7, -4.88], [10.3, 6.88, 25.7, 9.12], [21.2, -11.8, 25.5, -6.9]] })
  put("bgGrass", "verge", { ...zero, areas: [[-25.8, -17.3, -13, 21.4]], each: 11, tall: 0.12 })
  put("bgGarden", "beds", { ...zero, beds: BEDS })
  put("bgGrate", "drain", { at: [23.8, 0, -9.4] })
  put("bgGlove", "glove", { at: [18.35, 0.036, 0.4], yaw: 40 })
  // Iron for the roses: hoops over the way to the balcony, and a tall frame in the middle of each bed.
  put("bgArbour", "arbour", { at: [18, 0, -2.95], wide: 2.42 })
  for (const [i, [a, b, c, d]] of BEDS.entries()) put("bgFrame", `frame-${i}`, { at: [(a + c) / 2, 0, (b + d) / 2], yaw: 20 + i * 31 })
  // The old keep the house grew round, with its turrets.
  put("bgKeep", "keep", { at: [0, 0, -30.5], w: 10.5, h: 32, from: 16 })
  const tower = (id: string, x: number, z: number, r: number, h: number, cap: number, roof: string, look: number, more: Spec = {}) => put("bgTower", id, { at: [x, 0, z], r, h, cap, roof, look, coarse: true, flag: false, ...more })
  for (const [i, x, z, h, r] of [[0, -13.4, -31, 26.5, 1.9], [1, 13.4, -31, 26.5, 1.9], [2, -6.6, -36, 37, 1.6], [3, 6.8, -36.5, 34, 1.6]]) tower(`turret-${i}`, x, z, r, h, 9, "spire", 90, { flag: i === 2 })
  // A wing shuts the court in on the west, with a tower at its foot and a dome over the middle of it.
  put("bgRange", "wing", { at: [-27.2, 0, 2], yaw: 90, long: 34, eave: 9.4, pitch: 5, lit: 0.55, gables: [0.24, 0.76], dormers: [0.07, 0.42, 0.58, 0.93], stacks: [0.14, 0.5, 0.86] })
  tower("wing-tower", -29.2, 21.6, 2.8, 17, 10, "spire", 10)
  tower("wing-dome", -37.5, 0.5, 4.7, 15.4, 11, "dome", 0)
  tower("wing-spire", -41, 13, 1.9, 19, 11, "spire", 0)
  tower("wing-turret", -40, -11, 1.7, 17.5, 9, "spire", 0)
  // Over the street three more ranges, no two alike, with a tower between each.
  put("bgRange", "street-west", { at: [-28.6, 0, 29], yaw: 180, long: 17.4, eave: 9.4, pitch: 5.4, bay: 3.5, lit: 0.45, gables: [0.7], dormers: [0.12, 0.36], stacks: [0.5] })
  put("bgRange", "street-middle", { at: [-6.6, 0, 29], yaw: 180, long: 14.2, eave: 11, pitch: 6.4, bay: 4.6, lit: 0.6, gables: [0.5], dormers: [0.14, 0.86], stacks: [0.28, 0.72] })
  put("bgRange", "street-east", { at: [12.6, 0, 29], yaw: 180, long: 15, eave: 8.6, pitch: 4.4, bay: 3, lit: 0.4, gables: [0.18, 0.82], dormers: [0.5], stacks: [0.34, 0.66] })
  tower("street-tower", -16.8, 32, 2.7, 17.4, 9, "bell", -90)
  tower("street-dome", 2.8, 32.4, 2.5, 13.6, 8.5, "dome", -90)
  put("bgRange", "beyond", { at: [32, 0, 9.2], yaw: -90, long: 19, eave: 8.2, pitch: 5, bay: 3.8, lit: 0.35, gables: [0.3, 0.72], stacks: [0.5] })
  put("quayTown", "town-east", { ...zero, area: [58, -90, 150, 60], count: 90, height: [5, 9], face: [0, 0], spires: 0 })
  // The old towers of the next hill, for the moon to hang behind.
  for (const [i, x, zed, h, cap, r, roof] of [[0, 43.5, -43, 10.5, 7.5, 1.7, "spire"], [1, 47.5, -38.5, 14, 9.5, 2.2, "spire"], [2, 52.5, -34, 9.5, 6.5, 1.7, "bell"], [3, 40, -50, 8.5, 7, 1.5, "spire"], [4, 57, -47, 11, 9, 3.4, "dome"]] as [number, number, number, number, number, number, string][]) tower(`hill-${i}`, x, zed, r, h, cap, roof, 127)
  put("quayTown", "town-west", { ...zero, area: [-150, -90, -50, 60], count: 90, height: [8, 14], face: [0, 0], spires: 0 })
  put("quayTown", "town-south", { ...zero, area: [-90, 44, 90, 120], count: 90, height: [8, 14], face: [0, 0], spires: 0 })
  // Beeches by the wall, the last of their leaves still on them.
  for (const [i, x, z, h] of [[0, -15.6, 17.4, 8.4], [1, -24.2, 11, 9], [2, -24.4, 0.6, 8], [3, -23.6, -9.4, 7.6], [4, -25, -16.4, 9.4]]) put("laneTree", `beech-${i}`, { at: [x, z], yaw: i * 77, h, spread: 3.1, leaves: 3200, green: "#c26a22" })
  for (const [i, x, z, w, d] of [[0, -4.6, 13.4, 2.6, 1.5], [1, -7.6, 8.4, 2.2, 1.2], [2, -1.8, 6.8, 2.4, 1.3], [3, 2.8, 1.6, 2.6, 1.2], [4, -4.2, -0.4, 1.9, 1], [5, -8.8, 16.6, 1.6, 0.9], [6, 4.6, 11.8, 2.2, 1.4]]) put("lanePool", `pool-${i}`, { at: [x, 0.02, z], yaw: (i * 53) % 90, w, d })
  set.objects = out
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => MINE.has(name) || name === "void"))
  // The people of the court are the ball's own guests, set out by `light`.
  const crowd = set.crowd as unknown as { groups: Spec[] } | undefined
  if (crowd) crowd.groups = []
}

// ── The light of each encounter ──────────────────────────────────────────────
const lamp = (at: P3, intensity: number, distance: number, color = "#ffb060") => ({ at, color, intensity, distance })
const shadow = { left: -42, right: 42, top: 42, bottom: -42, near: 90, far: 360, size: 2048 }
const DUSK: Spec = {
  sun: { direction: [-0.74, 0.34, 0.58], color: "#ffd9a8", intensity: 2.3, target: [2, 2, -2], distance: 220, shadow },
  hemisphere: { sky: "#93a9bc", ground: "#3a3632", intensity: 1.35 },
  sky: { horizon: "#f6cd7c", mid: "#ccaa6a", zenith: "#7c7664", gain: 1, clouds: 0, stars: 0, moon: 0 },
  fog: { density: 0.0036, color: "#a88a58", start: 18, ground: { density: 0.0105, level: 0, height: 6, color: "#c99d58", start: 26, wisp: 0.6 } },
  lights: [lamp([0, 3.4, -16.4], 16, 13), lamp([-7.8, 3.7, 21.7], 12, 10), lamp([-2.8, 3.6, 21.6], 8, 9), lamp([-10, 2.7, 7], 7, 10), lamp([-2, 2.7, 7], 7, 10), lamp([-4.5, 4.2, -14], 7, 9), lamp([4.5, 4.2, -14], 7, 9), lamp([-2.5, 2.9, 24.2], 5, 4.6)],
  environment: 0.45,
  exposure: 0.88,
  grade: "neutral",
  wind: 0.4,
  post: { contrast: 0.92, saturation: 0.98, vignette: 0.46, bloomThreshold: 1.35, bloomStrength: 0.22 },
}
// What the moon sends back off the snow: a cold light along a wall that finds every ledge and joint of it.
const graze = (at: P3, target: P3, color: string, intensity: number) => ({ at, target, color, intensity, distance: 90, angle: 44, penumbra: 1, decay: 1, castShadow: false })
const MOON: Spec = {
  sun: { direction: [0.47, 0.64, -0.6], color: "#b2d2f2", intensity: 3.5, target: [10, 0, -2], distance: 220, shadow },
  hemisphere: { sky: "#5c86bc", ground: "#223040", intensity: 1.7 },
  sky: { horizon: "#3c78a4", mid: "#173a60", zenith: "#071226", gain: 0.5, clouds: 0, stars: 0, moon: 0 },
  fog: { density: 0.0065, color: "#23486e", start: 12, ground: { density: 0.03, level: 0, height: 2.4, color: "#3f6c96", start: 12, wisp: 0.7 } },
  lights: [lamp([0, 3.4, -16.4], 12, 13), lamp([15, 7.7, -16.6], 4.4, 8), lamp([25, 2.2, -12], 5, 8), lamp([25, 2.2, 4], 5, 9), lamp([22, 1.5, -7.6], 3.4, 6), lamp([23.8, 0.2, -9.4], 0.8, 2.4, "#5aa0ff"), lamp([18.2, 1.5, -5.8], 2.2, 5)],
  spots: [graze([38, 21, -11], [6, 6, -18], "#a4ccff", 46)],
  environment: 0.32,
  exposure: 1.1,
  grade: "neutral",
  wind: 0.5,
  post: { contrast: 0.7, saturation: 1.06, vignette: 0.42, bloomThreshold: 1.35, bloomStrength: 0.2 },
}
// The hunt has a greener night, and by then the moon has gone round to stand over the wings of the court.
const HUNT: Spec = {
  ...MOON,
  sun: { direction: [-0.75, 0.46, 0.46], color: "#c4ead2", intensity: 1.9, target: [10, 0, -2], distance: 220, shadow },
  hemisphere: { sky: "#62aaa0", ground: "#16211f", intensity: 1.6 },
  sky: { horizon: "#358c80", mid: "#0f504a", zenith: "#04201f", gain: 0.42, clouds: 0, stars: 0, moon: 0 },
  fog: { density: 0.0066, color: "#1b4844", start: 10, ground: { density: 0.05, level: 0, height: 3.8, color: "#5c9688", start: 9, wisp: 0.85 } },
  // A light by the arbour finds the edge of its iron.
  lights: [lamp([0, 3.4, -16.4], 12, 13), lamp([15, 7.7, -16.6], 4.4, 8), lamp([25, 2.2, -12], 5, 8), lamp([25, 2.2, 4], 5, 9), lamp([22, 1.5, -7.6], 3.4, 6), lamp([23.8, 0.2, -9.4], 0.8, 2.4, "#5aa0ff"), lamp([18.1, 1.6, -0.9], 7, 4.5)],
  spots: [graze([-2, 20, 24], [-27, 6, 0], "#a8e4d4", 40)],
  post: { contrast: 0.86, saturation: 1, vignette: 0.46, bloomThreshold: 1.35, bloomStrength: 0.2 },
}
const evening = (staging: string) => staging.endsWith("/entry-to-the-ball") || !staging
const visitCourt: Made["visit"] = (set, staging) => {
  const dusk = evening(staging)
  const hunt = staging.endsWith("/the-hunt-for-the-assassin")
  const { atmosphere } = set as unknown as { atmosphere: Spec }
  Object.assign(atmosphere, structuredClone(dusk ? DUSK : hunt ? HUNT : MOON))
  // The skies stand well inside the camera’s far plane, or it cuts them off along straight lines.
  ;(set as unknown as { backdrops: unknown[] }).backdrops = dusk
    ? [{ map: `${T}road-clouds.webp`, arc: 360, yaw: 40, bottom: 0, top: 44, radius: 600, feather: 0.02, gain: 0.8, haze: 0.55 }]
    : hunt
      ? [
          { map: `${T}bk-stars.webp`, arc: 180, yaw: 120, bottom: 8, top: 62, radius: 620, feather: 0.02, gain: 0.55, haze: 0.5 },
          { map: `${T}bk-moon-cream.webp`, arc: 32, yaw: 116.6, bottom: 0.4, top: 29, radius: 600, feather: 0, gain: 1.2, haze: 0 },
          { map: `${T}bk-torn.webp`, arc: 104, yaw: 122, bottom: -3, top: 30, radius: 590, feather: 0, gain: 0.05, haze: 0.6 },
          { map: `${T}bk-torn.webp`, arc: 110, yaw: -20, bottom: -3, top: 34, radius: 590, feather: 0, gain: 0.05, haze: 0.6 },
        ]
      : [
          { map: `${T}bk-stars.webp`, arc: 180, yaw: -32, bottom: 3, top: 62, radius: 620, feather: 0.02, gain: 1.2, haze: 0 },
          // The moon hangs huge over the town, clear of the east tower, with torn cloud heaped under it.
          { map: `${T}bk-moon.webp`, arc: 56, yaw: -32, bottom: -10.3, top: 38.5, radius: 600, feather: 0, gain: 1.12, haze: 0 },
          { map: `${T}bk-torn.webp`, arc: 104, yaw: -33, bottom: -3, top: 34, radius: 590, feather: 0, gain: 1.25, haze: 0.05 },
          { map: `${T}bk-torn.webp`, arc: 120, yaw: -160, bottom: -3, top: 36, radius: 590, feather: 0, gain: 0.7, haze: 0.2 },
        ]
  // The chase opens on the garden, with the balcony, the runner and the moon all in it.
  if (staging.endsWith("/the-chase")) return "garden"
}

// ── Guests ───────────────────────────────────────────────────────────────────
// Who is about: a stream of them up the stair and across the court as the ball begins, and only a few later, at the doors.
const DYES: [string, string][] = [["#141012", "#430814"], ["#0f1730", "#141012"], ["#18285a", "#0f1730"], ["#8a7a5c", "#6a0a0f"], ["#141012", "#8a5a17"], ["#5a3510", "#141012"], ["#430814", "#141012"], ["#331230", "#141012"], ["#10291f", "#141012"], ["#0f3540", "#141012"]]
const LADIES: Body[] = ["gown", "veil", "ruff", "plume", "cowl", "veil"]
const LORDS: Body[] = ["cloak", "robe", "cape", "beak", "horned", "cloak"]
const stairAt = (z: number) => (z > -10.8 ? 0.02 : Math.min(8, Math.floor((-10.8 - z) / 0.4) + 1) * 0.2)
// Knots of guests: where, how many, and what they look toward. Nobody stands on the heroes' way or before a camera.
const EARLY: [number, number, number, number, number][] = [
  [3.4, -11.9, 2, 0, -18], [-3.7, -12.7, 2, 0, -18], [2.9, -15.1, 3, 0, -13], [-3, -15.2, 2, 0, -18], [6.8, -9, 3, 5, -7], [-6.8, -9.4, 4, -5, -6], [7.4, -4.2, 4, 6, -2], [-8.2, -4.4, 3, -6, -6], [6.4, 1.6, 3, 4, -6], [-9.6, 1.2, 4, -8, -4], [7.7, 6.6, 4, 6, 4], [-10.6, 8.6, 3, -8, 4],
  [0.6, 5.2, 2, 0.4, -8], [-3.6, 7.4, 2, -2, -8], [3.6, 11, 3, 2, 2], [-7.9, 13.6, 2, -5, 2], [0.8, 15.6, 3, -1, 8], [-10.8, 17.2, 3, -8, 12],
]
const LATE: [number, number, number, number, number][] = [[2.8, -15.2, 3, 4, -10], [-2.9, -15.3, 2, 0, -10], [6.6, -8.4, 3, 9, -8], [-5.6, -6.8, 3, 2, -8], [4.4, 2.2, 2, 8, -4], [-7.6, 6.4, 3, 0, -10]]
export function courtGuests(staging: string): Guest[] {
  const out: Guest[] = []
  for (const [k, [x, z, n, tx, tz]] of (evening(staging) ? EARLY : LATE).entries()) for (let i = 0; i < n; i++) {
    const seed = k * 7 + i * 3
    const a = (i / n) * Math.PI * 2 + k * 1.7
    const q = n === 1 ? 0 : 0.36 + n * 0.09
    const at: [number, number] = [x + Math.cos(a) * q, z + Math.sin(a) * q * (z < -10.6 ? 0.35 : 1)]
    const lady = seed % 2 === 0
    const [d0, d1] = DYES[seed % DYES.length]
    const is = (lady ? LADIES : LORDS)[(seed >> 1) % 6]
    // Two in three talk among themselves. The rest look where they are going.
    out.push({ is, at, to: seed % 3 ? [x, z] : [tx, tz], y: stairAt(at[1]), dyes: [d0, d1], thread: 0.5 + (seed % 4) * 0.12, mask: seed % 3 ? "#120e0d" : "#b89a62", tall: lady ? 0.95 + (seed % 5) * 0.015 : 1 + (seed % 5) * 0.015, tulle: is === "veil" ? ["#0c090b", 0.95] : undefined })
  }
  return out
}
async function lightCourt(stage: Stage, _: LookSet, staging: string) {
  const { gatherGuests } = await import("./blackthorn-company")
  const leave = await gatherGuests(stage, courtGuests(staging), 0.4)
  stage.scenery = { update: (dt) => leave.update(dt) }
  return () => {
    stage.scenery = undefined
    leave()
  }
}
export const COURT: Made = { dress: dressCourt, visit: visitCourt, light: lightCourt }

export const COURT_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "blackthorn-grounds", materials: COURT_MATERIALS },
  harvestFair: { materials: {}, files: FAIR_FILES, sky: { gain: 0 }, z: -10000, as: { laneGround: "laneSetts", laneStone: "laneWall", laneAshlar: "laneWall", quayStone: "laneWall", quayAshlar: "laneWall", laneFlag: "laneFlags", laneSlab: "laneWetFlags", bgStone: "laneWall", bgWorn: "laneFlags", bgPave: "laneWetFlags" }, alone: true },
  params: { isobox: "-27,-19,27,23", isowhole: "1", isohaze: "1", isofill: "0.4", isovignette: "0.36", paint: "0", dof: "off", bloom: "on", figenv: "0.5", figrim: "ffcf9a,0.35" },
  shots: { play: { iso: "-6,34,34,40", isoat: "2,0,-4" } },
  atmosphere: DUSK as Look["atmosphere"],
}
