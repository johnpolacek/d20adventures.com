// The Kordavos riverfront as Opus 5.6 builds it: the eastern quay in low gold light, a carved merchant galleon alongside, stone
// arcades under orange awnings, and the city stepping up to its white castle. The painting it answers to is the adventure's own
// picture of the docks. The game's version has solids the set does not (bollards, a wall with a sealed postern, a barge, a
// cart, cranes), so this one stands on the same ones. Shapes: packages/stage/src/builders/quayside.ts and quayships.ts.
// Textures: scripts/stage-textures-quay.mjs. Walls, roofs, cloth and sky share the Harvest Square's finish.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import type { Made } from "./made"
import { FAIR_FILES, FAIR_MATERIALS } from "./harvest-fair-look"
import { named, own, place, ROAD_MATERIALS } from "./high-road"

type P2 = [number, number]
type P3 = [number, number, number]
type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const only = (from: Record<string, MaterialSpec>, names: string[]) => Object.fromEntries(names.map((n) => [n, from[n]]))
const hewn = (tint: string, more: Spec = {}) => ({ type: "image", map: `${T}wood-hewn.jpg`, normal: `${T}wood-hewn-normal.jpg`, relief: 1.3, size: [1.1, 1.8], tint, roughness: 0.78, shade: true, ...more }) as MaterialSpec
const stone = (more: Spec = {}) => ({ type: "image", map: `${T}quay-slab.webp`, normal: `${T}quay-slab-normal.webp`, relief: 1.1, size: [1.3, 1.3], roughness: 0.9, shade: true, ...more }) as MaterialSpec
const small = (tint: string, roughness: number, metalness = 0, more: Spec = {}) => ({ type: "image", map: `${T}road-tarnish.webp`, size: [0.5, 0.5], tint, roughness, metalness, shade: true, ...more }) as MaterialSpec

// What the river never shows: it lies a man's height under the quay, so all that stands back from the edge is hidden from it.
const ashore = (spec: MaterialSpec) => ({ ...spec, mirrored: false }) as MaterialSpec
export const QUAY_MATERIALS: Record<string, MaterialSpec> = {
  ...only(FAIR_MATERIALS, ["fairPlaster", "fairTiles", "fairFarTiles", "fairAshlar", "fairBanner", "fairTimberWarm", "fairBrick", "fairGlass", "fairCanvas", "fairDrape", "fairFlag", "fairRug", "fairWicker", "fairPot", "fairProduce", "fairStraw", "fairRope", "fairIron", "fairVoid", "fairGold"]),
  ...only(ROAD_MATERIALS, ["roadRope", "roadCloth", "wyrmPlanks"]),
  wyrmHewn: ashore(ROAD_MATERIALS.wyrmHewn),
  wyrmIron: ashore(ROAD_MATERIALS.wyrmIron),
  ...Object.fromEntries(["fairTiles", "fairProduce", "fairCanvas", "fairPot", "fairWicker"].map((n) => [n, ashore(FAIR_MATERIALS[n])])),
  // The ground past the flags is laid with the square's cobbles.
  paving: { ...FAIR_MATERIALS.ground, tint: "#d8c8ac" } as MaterialSpec,
  meadow: { ...FAIR_MATERIALS.ground, tint: "#b8a88c" } as MaterialSpec,
  quayStone: ashore(stone({ footstep: "stone" })),
  quayAshlar: { type: "image", map: `${T}quay-ashlar.webp`, normal: `${T}quay-ashlar-normal.webp`, relief: 1.2, size: [3, 3], roughness: 0.92, shade: true } as MaterialSpec,
  quayFlag: ashore(stone({ footstep: "stone", roughness: 0.66, relief: 0.8, tint: "#fff0da" })),
  quayDirt: { type: "image", map: `${T}quay-slab.webp`, size: [0.9, 0.9], tint: "#a8987c", roughness: 1, shade: true } as MaterialSpec,
  quayOak: ashore(hewn("#94805f")),
  quaySpar: ashore(hewn("#a98a62", { size: [0.8, 2.4] })),
  quayPlank: ashore(hewn("#cdb48e", { relief: 1.5 })),
  quayBoard: ashore(hewn("#ffffff", { size: [0.8, 1.5] })),
  quayHull: hewn("#d8a868", { roughness: 0.6, size: [0.9, 2.2] }),
  quayTar: hewn("#7d6850", { roughness: 0.55 }),
  quayBand: hewn("#b98148", { roughness: 0.7 }),
  quayPaint: ashore(hewn("#b88552", { roughness: 0.62 })),
  quayGilt: { type: "image", floor: false, map: `${T}quay-gilt.webp`, normal: `${T}quay-gilt-normal.webp`, relief: 0.4, size: [0.9, 0.9], roughness: 0.32, metalness: 0.55, shade: true, double: true, mirrored: false } as MaterialSpec,
  quaySack: { type: "image", floor: false, map: `${T}quay-hessian.webp`, normal: `${T}quay-hessian-normal.webp`, relief: 1.1, size: [0.34, 0.34], tint: "#ffffff", roughness: 0.97, shade: true, double: true, mirrored: false } as MaterialSpec,
  quayRelief: { type: "image", floor: false, map: `${T}quay-relief.webp`, normal: `${T}quay-relief-normal.webp`, relief: 1.7, roughness: 0.42, metalness: 0.2, shade: true } as MaterialSpec,
  quayCarving: { type: "image", floor: false, map: `${T}quay-carving.webp`, normal: `${T}quay-carving-normal.webp`, relief: 1.5, roughness: 0.4, metalness: 0.25, shade: true } as MaterialSpec,
  quayShield: ashore(small("#ffffff", 0.55)),
  quayIron: ashore(small("#4a4541", 0.55, 0.5)),
  quayRope: { type: "image", floor: false, map: `${T}rope-hemp.jpg`, size: [0.16, 0.16], tint: "#b8a27a", roughness: 0.95, shade: true, mirrored: false } as MaterialSpec,
  quayNet: { type: "image", floor: false, map: `${T}rope-hemp.jpg`, size: [0.3, 0.3], tint: "#c4b58c", roughness: 1, shade: true } as MaterialSpec,
  quayHorn: { type: "plain", color: "#c9a468", roughness: 0.35 },
  quayLit: { type: "plain", color: "#4a2c10", roughness: 0.4, emissive: "#ff9d3e", emissiveIntensity: 1.7 },
  quayFlame: { type: "plain", color: "#000000", roughness: 1, emissive: "#ffb75c", emissiveIntensity: 6 },
  quayWax: { type: "plain", color: "#74160f", roughness: 0.62 },
  quayThorn: { type: "plain", color: "#0d0b0a", roughness: 0.6 },
  quayFarWall: { type: "image", map: `${T}fair-limewash.webp`, size: [5, 5], tint: "#ffffff", roughness: 0.95, shade: true, shadow: false } as MaterialSpec,
  quayFarRoof: { type: "image", map: `${T}fair-tiles.webp`, size: [4, 4], tint: "#ffffff", roughness: 0.95, shade: true, shadow: false } as MaterialSpec,
  quayFarPane: small("#54463b", 0.5, 0, { mirrored: false }),
  quayHill: { type: "image", map: `${T}fair-earth.webp`, size: [6, 6], tint: "#b09a70", roughness: 1, shadow: false } as MaterialSpec,
  water: { type: "water", color: "#1c4d54", reflect: 0.95, ripple: 0.6, flow: [0, 1], mirror: 0.42, glint: 0.1 } as MaterialSpec,
}

// Where the set's rows have put their houses: x, z, width, depth, height and turn.
type House = [number, number, number, number, number, number]
const ROWS: Record<string, House[]> = {
  "right-front": [[6.5,-6,9.14,8.31,14.8,-92.8],[6.65,-15.75,9.62,8.72,11.8,-87.8],[6.79,-24.88,8.1,8.78,14.3,-88.1],[6.96,-35.47,9.21,8.41,10.8,-89.3],[7.09,-44.07,7.43,9.67,12.4,-90.1],[7.25,-53.96,7.66,9.16,9.4,-91.8],[7.4,-63.44,7.73,8.96,10.7,-88.6],[7.54,-72.71,7.93,8.2,14.2,-92],[7.68,-81.41,9.08,9.77,12.2,-88.5],[7.82,-90.25,7.01,9.81,10.7,-89.6],[7.98,-100.55,9.45,8.24,12.8,-88],[8.11,-109.06,9.41,9.74,9.3,-88.8],[8.24,-117.62,7.4,8.65,13.6,-90.2],[8.4,-127.49,8.2,8.26,12.3,-89],[8.56,-138.1,7.89,9.63,11.6,-90.9],[8.73,-148.95,7.41,8.21,13.6,-90.2],[8.89,-158.97,8.16,9.21,12.7,-89.5],[9.04,-168.28,7.78,8.26,14.1,-91.8],[9.19,-178.23,8.96,8.79,9,-88.8],[9.33,-187.31,8.9,9.13,12.2,-91.6],[9.47,-196.02,8.49,8.64,9.5,-91.4],[9.63,-206.02,9.66,9.52,14.9,-89.3],[9.77,-214.93,9.29,8.75,9.2,-92.6],[9.9,-223.86,7.93,9.44,12.7,-89.3]],
  "right-back": [[19,4,8.75,8.73,13.2,-89.7],[19.22,-6.72,9.61,9.43,13.1,-92.6],[19.44,-17.31,7.28,8.53,11.6,-87.1],[19.65,-27.63,7.98,9.82,12.8,-89.7],[19.84,-37.19,7.36,9.42,15.9,-90.9],[20.04,-46.92,8.87,9.01,17.5,-90.6],[20.22,-55.6,7.55,8.31,17,-87.3],[20.42,-65.3,9.83,9.97,12.7,-87.7],[20.6,-74.16,8.16,9.17,14.5,-87.8],[20.79,-83.12,9.88,9.73,14.9,-87.4],[20.97,-92.34,9.95,9.56,11.8,-87.1],[21.18,-102.42,7.81,8.93,16,-91.6],[21.36,-111.24,9.04,9.84,12.1,-88.9],[21.59,-122.15,7.9,9.6,13.3,-90.8],[21.77,-131.23,8.41,8.46,15.1,-87.9],[21.98,-141.41,9.84,8.43,16.7,-92.5],[22.16,-150.23,9.17,9.32,13.3,-92.5],[22.34,-159.15,9.69,9.74,13.8,-87.3],[22.54,-168.58,8.15,9.52,17.3,-88.9],[22.73,-178.23,7.21,8.69,15.2,-91.5],[22.91,-186.79,8.93,8.7,17.7,-91.4],[23.09,-195.39,9.66,8.67,17.3,-90.8],[23.27,-204.28,7.45,8.94,16.1,-91.8],[23.47,-214.28,9.47,8.48,17.7,-92.5],[23.67,-223.85,9.43,8.88,17.2,-91.3],[23.86,-233.07,7.98,8.28,12.9,-91.1]],
  "left-front": [[-46,-16,8.02,9.04,10,92.6],[-45.71,-26.29,9.3,8.83,11.1,87.7],[-45.43,-36.18,8.45,9.37,10.8,89.7],[-45.16,-45.98,8.88,9.53,12,89.9],[-44.88,-55.97,7.91,9.22,9.4,89.5],[-44.64,-64.51,7.06,9.38,13.3,91.5],[-44.39,-73.29,8.86,9.91,11,91.8],[-44.1,-83.57,9.29,9.09,10.7,88.5],[-43.81,-93.99,9.36,9.95,13.4,90.8],[-43.52,-104.55,8.33,8.2,13.1,90.2],[-43.21,-115.5,8.67,8.44,10.9,88.5],[-42.97,-124.05,7.98,9.16,9.3,88.8],[-42.72,-133.08,7.93,8.35,13.7,92.9],[-42.46,-142.34,8.9,9.74,11.5,91],[-42.18,-152.32,9.21,8.98,13.7,87.4],[-41.92,-161.58,8.79,9.44,10.6,92.9],[-41.67,-170.54,9.07,8.42,13,90.5],[-41.38,-180.7,8.43,8.94,13.5,88],[-41.12,-189.95,7.32,8.03,14,92.1],[-40.85,-199.81,8.74,9.34,10,91.2],[-40.56,-210.03,8.97,9.73,11.2,88.5],[-40.32,-218.64,8.69,8.76,13.7,87.5],[-40.07,-227.55,7.89,9.65,12.4,91.9]],
}
// The fronts nearest the party, each its own.
const NEAR: Spec[] = [
  { fine: 2, stone: true, roof: "terrace", loggia: true, awn: "#c8672a" },
  { fine: 2, stone: false, roof: "gable", hoist: true, awn: "#d9a45a" },
  { fine: 1, stone: true, roof: "hip", loggia: true, balcony: true },
  { fine: 1, stone: true, roof: "terrace", awn: "#b8552a", tone: 0.92 },
  { fine: 1, stone: false, roof: "gable", balcony: true, awn: "#cf8a3e" },
  { fine: 1, stone: true, roof: "gable", hoist: true, awn: "#d9a45a" },
]
export const AWNINGS = ["#c8672a", "#d9a45a", "#b8552a", "#cf8a3e"]
const MASTS = {
  galleon: [{ z: -4.4, tall: 14.2, sails: "lateen", yard: 4 }, { z: 0.66, tall: 20, yard: 5.3, low: 4.1 }, { z: 5.5, tall: 17.2, yard: 4.6, low: 4.6 }],
}

function dressQuay(set: LookSet) {
  const parts = named(set)
  const bank = (id: string) => (parts.find((o) => o.id === id)!.points as P2[]).filter(([x, z]) => Math.abs(x) < 70 && z > -61 && z < 421).map(([x, z]): P2 => [x, -z])
  const [RIGHT, LEFT] = [bank("right-bank"), bank("left-bank")]
  const line = (edge: P2[], z: number) => { const n = edge.findIndex((q, i) => i > 0 && (q[1] - z) * (edge[i - 1][1] - z) <= 0); const [a, b] = [edge[n - 1], edge[n]]; return a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) }
  const gone = new Set(["skyline", "mountain", "ship"])
  const quarters = (id: string, i: number): Spec => {
    // Every few doors another kind of front. The near ones are cut course by course.
    if (id === "right-back") return { fine: 0, goods: false, roof: i % 5 === 2 ? "hip" : "gable" }
    if (id === "left-front") return { fine: i < 4 ? 1 : 0, roof: i % 4 === 1 ? "hip" : "gable", stone: i % 3 === 0, awn: i % 2 ? AWNINGS[i % 4] : undefined, hoist: i % 4 === 2, balcony: i % 3 === 1, tone: 0.56 }
    if (i < NEAR.length) return NEAR[i]
    return { fine: i < 8 ? 1 : 0, stone: i % 3 !== 1, roof: ["terrace", "gable", "hip", "gable"][i % 4], hoist: i % 4 === 1, balcony: i % 4 === 2 || i === 3, awn: i % 3 === 2 && i > 3 ? undefined : AWNINGS[i % 4] }
  }
  set.objects = parts.flatMap((part): Part[] => {
    const at = part.at as number[]
    const held = (type = "woodHeld", more: Spec = {}, as: Spec = own(part)) => ({ type, ...place(part), as, ...more }) as unknown as Part
    if (part.type === "cylinder") return [held("quayBollard", { line: Math.abs(at[1]) < 27 }, { type: "bollard", height: 0.7 })]
    if (part.type === "lantern") return [held("quayLamp", { height: part.height, yaw: -90 })]
    if (part.type === "barrel") return [held("quayCargo", { kind: "cask", size: part.h })]
    if (part.type === "crate") return [held("quayCargo", { kind: "crates", size: part.size })]
    if (part.type === "row") return [held(), ...ROWS[part.id!].map(([x, z, w, d, h, yaw], i) => ({ type: "quayHouse", id: `${part.id}-${i}`, at: [x, z], yaw, w, d, h, ...quarters(part.id!, i) }) as unknown as Part)]
    if (part.type === "roundTower") return [held(), { type: "fairTower", id: `tower-${part.id}`, at, r: part.r, h: part.height, cap: part.roofHeight } as unknown as Part]
    if (part.type === "squareTower") return [held("quayKeep", { width: part.width, height: part.height, cap: (part.width as number) > 12 ? 24 : 9 })]
    if (part.type === "curtainWall") return [held("quayRampart", { length: part.length, height: part.height })]
    if (part.type === "tree") {
      if (at[0] !== 2.5) return [held()]
      return [{ type: "woodHeld", id: part.id, at: [2.5, 14.2], as: own(part) } as unknown as Part, { type: "fairBannerPole", id: "festival-pole", at: [2.5, 14.2], yaw: 14, height: 4, w: 0.95, h: 2.2, banner: "banner" } as unknown as Part]
    }
    // The bank sinks a hand under the flags laid on it.
    if (part.id === "right-bank") return [{ ...part, at: [at[0], at[1] - 0.05, at[2]] } as Part]
    return gone.has(part.type) ? [] : [part]
  })
  const put = (type: string, id: string, more: Spec = {}) => set.objects.push({ type, id, ...more } as unknown as Part)

  // ── The ground, the river wall and the water's edge ──
  put("quayFlags", "quay-flags", { edge: RIGHT, back: [[14, 60], [14, 12.4], [9, 12.3], [9, -62]], from: 34, to: -62, eyes: [[-1.5, 16], [-6.5, 8], [-4.5, 14]], wheels: [6.2, 7.6] })
  put("quayWall", "river-wall", { edge: RIGHT, from: 48, to: -62, face: -1, fine: 2 })
  put("quayWall", "river-wall-far", { edge: RIGHT, from: -62, to: -320, face: -1, fine: 0 })
  put("quayWall", "west-wall", { edge: LEFT, from: 30, to: -104, face: 1, fine: 1, arches: 1 })
  put("quayWall", "west-wall-far", { edge: LEFT, from: -104, to: -320, face: 1, fine: 0 })

  // ── What the game's version stands here ──
  for (let i = 0; i < 11; i++) put("quaySteps", `step-${i}`, { at: [8.75, 0, 13.22 - i * 0.36], width: 4.5, run: 0.36, height: 0.17 * (i + 1), as: { type: "box", size: [4.5, 0.17 * (i + 1), 0.36], material: "quayStone", solid: true } })
  put("quayPostern", "sealed-postern", { at: [4.150125039457935, 0, 5.337128684516495], yaw: -80, width: 9.6, depth: 1.3, height: 5.2, door: 0.4, as: { type: "box", size: [9.6, 5.2, 1.3], material: "quayStone", solid: true } })
  put("quayPostern", "postern-return", { at: [4.95, 0, 9.76], width: 2.92, depth: 0.65, height: 5.2, plain: true, low: 0.58, as: { type: "box", size: [2.92, 5.2, 0.65], material: "quayStone", solid: true } })
  // A pier where the two walls meet.
  put("quayPostern", "postern-pier", { at: [4.92, 0, 9.98], yaw: -80, width: 1.5, depth: 1.5, height: 5.72, plain: true })
  const house = (id: string, at: P2, yaw: number, w: number, d: number, h: number, more: Spec) => put("quayHouse", id, { at, yaw, w, d, h, as: { type: "house", w, d, h }, ...more })
  house("postern-house", [8.6, 4.31], -90, 10, 7, 10, { fine: 2, stone: true, loggia: true, roof: "hip", goods: false })
  house("south-house-0", [0.5, 34], 180, 8, 9, 9, { fine: 2, balcony: true, awn: AWNINGS[1] })
  house("south-house-1", [9, 33], 180, 9, 10, 12, { fine: 1, stone: true, hoist: true })
  house("south-house-2", [15, 21], -90, 11, 10, 11, { fine: 1, awn: AWNINGS[0], roof: "hip" })
  put("quayRampart", "west-rampart", { at: [-48, 0, 25], yaw: 90, length: 48, height: 9, as: { type: "curtainWall", length: 48, height: 9 } })
  put("quayRampart", "south-rampart", { at: [10, 48], length: 41, height: 9, as: { type: "curtainWall", length: 41, height: 9 } })
  for (const [id, at, height, roofHeight] of [["west-tower", [-44, 19], 17, 8], ["south-tower", [-5, 45], 16, 9]] as [string, P2, number, number][]) {
    put("woodHeld", `${id}-held`, { at, as: { type: "roundTower", r: 4.6, height, roofHeight } })
    put("fairTower", id, { at, r: 4.6, h: height, cap: roofHeight })
  }
  put("roadWagon", "wool-cart", { at: [0.69, 0.25], yaw: -174, length: 2.8, load: "wool", as: { type: "wagon", length: 2.8 } })
  for (const [i, x, z, yaw, height, reach] of [[0, -4.88, -27, -91, 12.8, 7.3], [1, -35, -32, 78, 13.7, 9], [2, -1.2, -62, -74, 12, 8]]) put("quayCrane", `crane-${i}`, { at: [x, z], yaw, height, reach, load: [5.4, 3.4, 4.2][i], fine: i === 0, as: { type: "crane", height, reach } })

  // ── The ships ──
  put("quayShip", "cog-near", { at: [-12.3, 0, -15.5], yaw: 180, length: 22, beam: 6.4, masts: MASTS.galleon, brace: -28, foot: -2.4, as: { type: "galleon", length: 22, beam: 6.4, height: 17, sails: "set", depth: 3.7, fore: 3.4, stern: 4.6 } })
  put("quayBarge", "river-barge", { at: [-12.65, -0.24, 5.55], yaw: 180, length: 13.5, beam: 4.2, as: { type: "riverboat", length: 13.5, beam: 4.2, draft: 2.15, waterline: -1.34, sheer: 0.68, height: 2.33 } })
  put("quayShip", "cog-far", { at: [-27.82, 0, -30], yaw: 4, length: 16, beam: 5, fine: 1, aft: 3.6, fore: 3.2, prow: [5, 3.6], brace: 28, masts: [{ z: -4, tall: 12, sails: "lateen", yard: 3.4 }, { z: 1.4, tall: 16, yard: 4.4, low: 3.6 }], sail: "#e2c49a", flag: ["#4f6128", "#dccba4"] })
  put("quayShip", "sloop", { at: [-9.45, -0.4, -46], yaw: 176, length: 14, beam: 4.8, fine: 1, aft: 1.9, fore: 2, waist: 0.8, prow: [1.6, 1.2], foot: -1.8, hull: "#a87a4c", masts: [{ z: 0.6, tall: 14, sails: "furled", yard: 4 }] })
  put("quayShip", "carrack", { at: [-15.96, 0, -95], yaw: 188, length: 24, beam: 7, fine: 0, aft: 5.2, masts: [{ z: -5.6, tall: 15, sails: "lateen", yard: 4.4 }, { z: 0.8, tall: 21, yard: 5.6, low: 4.4 }, { z: 6.4, tall: 18, yard: 4.8, low: 5 }] })
  // Others the set does not count, off the far bank and down the river.
  put("quayShip", "far-hulk", { at: [-25.6, 0, -66], yaw: 14, length: 17, beam: 5.4, fine: 0, aft: 3.8, fore: 3.4, prow: [4.6, 3.2], masts: [{ z: -4.4, tall: 12.6, sails: "furled", yard: 3.4 }, { z: 1.6, tall: 17, sails: "furled", yard: 4.6 }] })
  // One rides behind the party, out of the picture. Her sails lay the evening shade over the near end of the quay.
  put("quayShip", "shade-ship", { at: [-23, 0, 22.4], yaw: 96, length: 18, beam: 5.4, fine: 0, aft: 3.8, fore: 3.4, prow: [4.6, 3.2], masts: [{ z: -4.4, tall: 13, yard: 3.8, low: 4 }, { z: 1.6, tall: 18, yard: 5, low: 3.8 }] })
  put("quayShip", "far-trader", { at: [-25, 0, -104], yaw: -8, length: 18, beam: 5.4, fine: 0, aft: 3.8, fore: 3.4, prow: [4.6, 3.2], sail: "#d9b98c", masts: [{ z: -4.4, tall: 12.6, sails: "lateen", yard: 3.4 }, { z: 1.6, tall: 17, yard: 4.6, low: 3.8 }] })
  const boats: [number, number, number, number, string, string][] = [
    [-18.6, 2.5, 196, 6.2, "nets", "#a24c1d"], [-20.8, -7.5, 24, 6.8, "awning", "#3f5d57"], [-25.4, 7, 168, 5.6, "sacks", "#b98336"], [-32.6, -4, 4, 5.6, "none", "#a24c1d"], [-32.9, -12.5, 176, 6, "casks", "#4f6128"],
    [-22.4, -14.5, 150, 5.4, "nets", "#a24c1d"], [-25.8, -18.5, 14, 6, "sacks", "#3f5d57"], [-34.2, -21, 4, 5.8, "casks", "#a24c1d"], [-33.8, -29, 178, 5.6, "none", "#b98336"], [-29.6, -11, 80, 5, "none", "#4f6128"],
    [-19.5, -34, 12, 6.4, "casks", "#a24c1d"], [-15.4, -57, 188, 6.6, "awning", "#b98336"], [-22, -50, 20, 5.8, "sacks", "#3f5d57"], [-30.8, -47, 2, 5.6, "nets", "#a24c1d"], [-13, -74, 10, 6.2, "none", "#a24c1d"], [-20, -86, 190, 6.4, "awning", "#7c3a45"], [-12, -112, 6, 6.4, "sacks", "#b98336"],
  ]
  boats.forEach(([x, z, yaw, length, load, stripe], i) => put("quaySkiff", `skiff-${i}`, { at: [x, -1.4, z], yaw, length, beam: length * 0.27, load, stripe, fine: i < 11 ? 1 : 0 }))
  // The landing between the quay and the barge, the galleon's gangway, and the lines that hold them both.
  put("quayPlank", "timber-landing", { from: [-8.98, 0.03, 5.3], to: [-8.42, 0.03, -3.2], width: 1.5, posts: true, rope: false })
  put("quayPlank", "barge-gangway", { from: [-9.5, 0.06, 2.6], to: [-10.75, 0.52, 2.6], width: 0.9, rope: false })
  put("quayPlank", "galleon-gangway", { from: [-6.85, 0.04, -14.4], to: [-9.35, 1.2, -14.4], width: 1 })
  const lines: { a: P3; b: P3; sag: number; r?: number }[] = [
    { a: [-9.6, 1.7, -5.3], b: [-7.12, 0.36, -5], sag: 0.25 }, { a: [-9.1, 1.2, -10.4], b: [-6.73, 0.36, -12], sag: 0.35 }, { a: [-9.2, 1.4, -21], b: [-6.33, 0.36, -19], sag: 0.35 }, { a: [-10.8, 2.6, -25.6], b: [-5.94, 0.36, -26], sag: 0.6 }, { a: [-10.6, 2.6, -25.4], b: [-6.33, 0.36, -19], sag: 0.6 },
    { a: [-10.75, 0.62, 0.6], b: [-7.51, 0.36, 2], sag: 0.3 }, { a: [-10.7, 0.62, 10.4], b: [-7.91, 0.36, 9], sag: 0.3 }, { a: [-11.2, 0.7, 12], b: [-8.3, 0.36, 16], sag: 0.5 },
    { a: [-7.4, 1.1, -41], b: [-5.17, 0.36, -40], sag: 0.3 }, { a: [-6.9, 1.2, -51.6], b: [-4.42, 0.36, -54], sag: 0.4 },
  ]
  put("quayLines", "moorings", { lines })
  // What lies about on any wharf, close against the bollards and the walls where nobody walks.
  const litter: [string, number, number, number, number][] = [
    ["coil", -6.95, -3.9, 0.95, 0], ["nets", -6.85, -6.4, 0.85, 40], ["cask", -6.75, -0.4, 0.85, 0], ["cask", -6.2, -0.75, 0.75, 70], ["crates", -6.1, -10.5, 0.7, 12], ["coil", -6.55, -13, 0.8, 0], ["bales", -5.7, -17.5, 0.95, 80], ["sacks", -5.6, -20.6, 0.9, 74], ["cask", -5.7, -21.9, 0.9, 0], ["crates", -5.2, -24.6, 0.8, 30], ["coil", -5.4, -27.2, 0.9, 0], ["bales", -4.6, -36, 1, 85], ["cask", -4.6, -38.4, 0.9, 0], ["nets", -4.4, -42, 1, 0],
    ["coil", -7.45, 7.7, 0.9, 0], ["nets", -7.5, 10.4, 0.9, 20], ["crates", -7.6, 14.3, 0.75, 8], ["cask", -7.75, 13.35, 0.8, 0],
    // Against the postern wall and the first warehouse.
    ["bales", 2.35, 2.3, 1.1, -80], ["cask", 2.72, 3.35, 0.72, 0], ["sacks", 3.3, 8.35, 0.85, -80], ["crates", 1.75, -4.9, 0.8, -84], ["pots", 1.8, -7.4, 0.8, -90], ["bales", 1.7, -12.4, 1, -88],
    // Underfoot at the edges.
    ["straw", 1.9, 3.2, 1.1, -80], ["straw", 0.9, -1.4, 1.2, 0], ["straw", -5.9, -10.2, 1.1, 90], ["straw", 2.6, 9.6, 0.9, -80], ["planks", 2.95, 7, 0.8, 100], ["planks", -5.2, -8.3, 1, 86], ["coil", 2.5, 10.7, 0.75, 0], ["crates", -7.05, 6.75, 0.8, 5], ["cask", -6.45, 7.35, 0.75, 0], ["straw", -6.3, 7.6, 0.9, 0],
    // By the near end of the quay.
    ["crates", 1.7, 12.1, 0.85, 24], ["cask", 0.95, 12.7, 0.8, 0], ["coil", 0.75, 11.75, 0.8, 0], ["straw", 0.6, 12.2, 1.3, 20], ["planks", -5.3, 12.2, 1, 84], ["coil", -4.7, 11.6, 0.8, 0], ["straw", -4.4, 12.4, 1.2, 70], ["straw", -2.6, 6.2, 1.1, 0], ["straw", -0.4, 4.6, 1.3, 60],
  ]
  litter.forEach(([kind, x, z, size, yaw], i) => put("quayCargo", `litter-${i}`, { kind, size, at: [x, z], yaw }))
  // Three stalls of the festival market against the warehouses.
  for (const [i, z, cloth, goods] of [[0, -23.1, "#cdaa76", 2], [1, -28.6, "#c08a52", 4], [2, -10.4, "#d2b483", 3]] as [number, number, string, number][]) put("quayTent", `quay-stall-${i}`, { at: [1.1, z], yaw: -90, w: 4.6, d: 2.5, h: 2.35, rise: 0.85, peak: 1, cloth, goods, fine: true })
  // Bunting from the galleon's side of the quay to the warehouses, for the festival.
  for (const [i, from, to, sag] of [[0, [2.2, 7.2, -8], [-6.7, 3.2, -1], 1], [1, [2.3, 7.4, -17], [-6.9, 3.4, -6.8], 1.2], [2, [2.4, 7, -30], [2.3, 7.2, -18.6], 1]] as [number, P3, P3, number][]) put("fairBunting", `bunting-${i}`, { from, to, sag, spacing: 0.5 })

  // ── The city ──
  put("quayTown", "castle-town", { area: [-42, -318, 112, -164], count: 230, height: [6, 11], wide: [6, 10], hill: { at: [34, -237], radius: 72, flat: 33, height: 31 }, face: [-10, 0] })
  put("quayTown", "east-roofs", { area: [27, -164, 120, 30], count: 170, height: [9, 17], face: [-10, -40], spires: 0 })
  put("quayTown", "west-roofs", { area: [-170, -340, -52, -10], count: 260, height: [7, 14], face: [0, -40], spires: 0.07 })
  put("quayTown", "far-city", { area: [-220, -620, 260, -352], count: 240, height: [12, 26], wide: [12, 22], face: [0, 0], spires: 0.12, gap: [[-36, -620, 14, -352]] })
  put("fairTemple", "river-temple", { at: [-82, -190], r: 15, drum: 1.9 })
  put("fairTemple", "far-temple", { at: [-34, -420], r: 22, drum: 2 })
  put("quayBridge", "long-bridge", { from: [line(LEFT, -128) - 2, -128], to: [line(RIGHT, -128) + 2, -128], arches: 5, deck: 9.5, wide: 7, tower: 19 })

  // The far wharf's market, under old canvas from one end to the other.
  const stalls: [number, number, number, string, number][] = [[-39.6, 13, 0.9, "#c9ab82", 2], [-39.4, 6.6, 1, "#b98d5e", 3], [-39.3, 0.4, 0.55, "#d2bb92", 0], [-39.4, -6.4, 1, "#c2935c", 4], [-38.9, -12.6, 0.5, "#cbb089", 1], [-38.6, -19.6, 1, "#b87f4c", 2], [-38.6, -25.4, 0.6, "#d6c19c", 3], [-37.9, -39.6, 1, "#c9a271", 0], [-37.6, -46.4, 0.55, "#c2935c", 4], [-37.3, -53, 1, "#d2bb92", 2], [-36.9, -60, 0.6, "#b98d5e", 1], [-36.6, -67.4, 1, "#cbb089", 0]]
  stalls.forEach(([x, z, peak, cloth, goods], i) => put("quayTent", `stall-${i}`, { at: [x, z], yaw: 90 + ((i * 37) % 11) - 5, w: 5 + ((i * 13) % 4) * 0.3, d: 3.4, h: 2.3 + (i % 3) * 0.15, rise: 0.9, peak, cloth, goods }))

  // The casks behind the party, which burn as the game's do.
  for (const [i, at] of ([[-6.9, 24], [-6, 24.2], [-6.45, 23.2], [3.6, 20.6], [4.4, 20.1]] as P2[]).entries()) put("quayCargo", `south-cask-${i}`, { at, kind: "cask", size: 0.95, as: { type: "barrel" } })
  // ── The people of the quay ──
  const folk: [string, number, number, number, number?][] = [
    ["packer", -1.35, 0.9, 80], ["porter", -0.95, -1.25, 40], ["merchant", 1.35, -3.4, 200], ["porter", -5.3, -7.6, 250], ["packer", -5.7, -13.1, 200], ["traveler", -6.1, -15.6, 100], ["merchant", -1.4, -8.6, 30], ["woman", -0.6, -9.1, 280],
    ["porter", -3.2, -22.6, 170], ["packer", -2.3, -29.6, 330], ["woman", 1.1, -14.8, 260], ["child", 0.4, -15.1, 300], ["traveler", -2.6, -17.4, 0], ["packer", -4.3, -33.5, 20], ["woman", 0.2, -24.4, 210], ["merchant", 0.9, -25.2, 300], ["merchant", -4.6, -1.6, 130], ["traveler", -4.05, -2.2, 310], ["woman", 1.5, -2.2, 250], ["packer", -4.4, -5.6, 200],
    // Hands aboard.
    ["packer", -11.4, -13.2, 60, 0.02], ["porter", -13.4, -16.4, 200, 0.02], ["packer", -11.2, -19.3, 130, 0.02], ["traveler", -11.7, -7.4, 20, 4.17], ["porter", -13.2, -6.5, 330, 4.17], ["packer", -12.1, 1.75, 40, -0.22],
    // And in the boats.
    ["porter", -22.5, -14.2, 200, -1.05], ["packer", -21, -7.2, 30, -1.05], ["porter", -25.7, -18.2, 170, -1.05], ["traveler", -29.4, -11, 100, -1.05],
  ]
  set.crowd = { library: "realm-of-myr", groups: [
    { type: "points", people: folk.map(([kind, x, z, yaw, y]) => ({ kind, at: [x, z], yaw, ...(y === undefined ? {} : { y }) })) },
    { type: "walkers", path: [[-2.4, -20], [-1.4, -34], [0.6, -58], [3, -120], [4.6, -190]], count: 44, mode: "pingpong", both: true, speed: [0.7, 1.2], lateral: [-2.4, 2.2], mix: { traveler: 2, packer: 2, merchant: 1, woman: 2, porter: 2 } },
  ] } as never
  const behind = set as unknown as { backdrops?: unknown[]; life?: { rain?: unknown; birds?: Spec } }
  behind.backdrops = []
  if (behind.life?.birds) Object.assign(behind.life.birds, { count: 44, center: [-16, -44], spread: [30, 48], height: [10, 30] })
  delete behind.life?.rain
  // The market's cloths and goods are not on the quay, and a set holds 128 materials.
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => !/^(goods|tent|pennant|banner|flag|sack|gourd|pottery|chest|coin|shield|queue|coal|parchment)/.test(name)))
}

// The seal is on the postern while House Blackthorn's cargo comes ashore. Before dawn the quay is empty, the barge's lamps
// are lit, and it is about to go.
function visitQuay(set: LookSet, staging: string) {
  const part = (id: string) => set.objects.find((o) => (o as Part).id === id) as Part
  const flight = staging.endsWith("the-fugitives")
  Object.assign(part("sealed-postern"), { sealed: staging.endsWith("the-eastern-quay"), lit: flight })
  if (!flight) return
  Object.assign(part("river-barge"), { lit: true })
  for (const o of set.objects as Part[]) if (o.type === "quayLamp") Object.assign(o, { lit: true })
  for (const o of set.objects as Part[]) if (o.type === "quayHouse") Object.assign(o, { lit: 0.12 })
  for (const o of set.objects as Part[]) if (o.type === "quayShip") Object.assign(o, { sail: "#7d745f" })
  set.crowd = undefined
  const air = set.atmosphere as Spec
  Object.assign(air, structuredClone(DAWN))
}
const DAWN = {
  sun: { direction: [0.5, 0.32, -0.6], color: "#8ea6d8", intensity: 0.7, target: [-4, 0, -20], distance: 300, shadow: { left: -50, right: 50, top: 50, bottom: -50, near: 10, far: 700, size: 4096 } },
  hemisphere: { sky: "#6f86b8", ground: "#2c2a30", intensity: 0.75 },
  fog: { density: 0.006, color: "#46536e", start: 8, ground: { density: 0.05, level: -1.6, height: 1.6, color: "#5a6884", start: 12, wisp: 0.6 } },
  exposure: 0.95,
  grade: "neutral",
  lights: [
    { at: [-12.65, 2.3, 12.3], color: "#ffb052", intensity: 16, distance: 10 }, { at: [-12.65, 1.9, -0.4], color: "#ffb052", intensity: 14, distance: 9 },
    { at: [-7.4, 2.5, -1], color: "#ffb052", intensity: 12, distance: 10 }, { at: [2.3, 2.7, 5.2], color: "#ffb052", intensity: 12, distance: 9 },
  ],
}

// The same clouds before dawn, with the day still behind them.
const skyOver = (fair: NonNullable<Look["harvestFair"]>, staging: string) => (staging.endsWith("the-fugitives") ? { ...fair, sky: { gain: 0.17, tint: "#7f95cf" }, as: { ...fair.as, water: "plain", quayGilt: "plain", quayRelief: "plain", quayCarving: "plain" } } : fair)

// Who works the quays of Kordavos.
export const QUAY_CROWD: Look["crowdFigures"] = [
  { id: "townsman", height: 1.74, kinds: ["traveler", "porter", "merchant"], mirrored: false },
  { id: "teamster-tunic", height: 1.76, kinds: ["packer", "porter", "traveler"], mirrored: false },
  { id: "merchant", height: 1.74, kinds: ["merchant", "packer"], mirrored: false },
  { id: "townswoman", height: 1.64, kinds: ["woman", "merchant", "pilgrim"], mirrored: false },
  { id: "halfling-wayfarer", height: 1.06, kinds: ["child"], mirrored: false },
]
export const QUAYSIDE: Made = { dress: dressQuay, visit: visitQuay, finish: skyOver }

export const QUAY_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "quayside", materials: QUAY_MATERIALS },
  harvestFair: { materials: {}, files: { ...FAIR_FILES, sky: `${T}quay-sky.webp` }, sky: { gain: 1.3 }, z: -10000, as: { paving: "plain", meadow: "plain", water: "quayWater", quayGilt: "quayLeaf", quayRelief: "quayLeaf", quayCarving: "quayLeaf" }, alone: true },
  crowdFigures: QUAY_CROWD,
  params: { isobox: "-34,-60,14,30", isowhole: "1", isohaze: "1", isofill: "0.3", isovignette: "0.32", paint: "0", bloom: "on", figenv: "0.4" },
  shots: { play: { iso: "-30,26,60,34", isoat: "-6,0,-6" } },
  atmosphere: {
    // Low and gold over the west bank, a little behind the party, so the ships and the arcades both take it.
    sun: { direction: [-0.8, 0.38, 0.28], color: "#ffd6a2", intensity: 9.6, target: [-4, 0, -22], distance: 300, shadow: { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 700, size: 4096 } },
    hemisphere: { sky: "#b2c0cc", ground: "#86663f", intensity: 0.7 },
    sky: { clouds: 0, horizon: "#eadbc0" },
    environment: 0.3,
    fog: { density: 0.0027, color: "#d6d6ca", start: 46 },
    exposure: 1.08,
    grade: "warm",
    wind: 0.8,
    post: { contrast: 0.56, saturation: 1.06, vignette: 0.32, bloomThreshold: 1.5, bloomStrength: 0.14 },
  },
}
