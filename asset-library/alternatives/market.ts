// The Black Market as Opus 5.6 builds it: a painted wall in a dead court, one carved arch with a gold curtain in it, and
// behind that a lane under patched sail, blue with smoke, where every lamp stands over something stolen. The pictures it
// answers to are the adventure's own. It keeps the set's marks, solids and cameras. Shapes:
// packages/stage/src/builders/nightmarket.ts, on the houses and wet stone of the old lanes. Surfaces: harvest-fair-surfaces.ts.
import { interiorLighting } from "@d20/stage/interior-lighting"
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Object3D, SpotLight } from "three"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import type { Made } from "./made"
import { named, own, place } from "./high-road"
import { FINISH, LANE_CROWD, LANE_MATERIALS, PARAMS } from "./lanes"

type P2 = [number, number]
type P3 = [number, number, number]
type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const image = (map: string, size: P2, tint: string, roughness: number, more: Spec = {}) => ({ type: "image", map: `${T}${map}`, size, tint, roughness, shade: true, ...more }) as MaterialSpec
const linen = (tint: string, roughness: number, more: Spec = {}) => image("fair-linen.webp", [0.5, 0.5], tint, roughness, { floor: false, ...more })
const iron = (tint: string, roughness: number, metalness: number, more: Spec = {}) => image("cell-iron.webp", [0.5, 0.5], tint, roughness, { floor: false, normal: `${T}cell-iron-normal.webp`, relief: 0.5, metalness, ...more })
const brass = (tint: string, roughness: number, metalness: number, more: Spec = {}) => image("cell-brass.webp", [0.4, 0.4], tint, roughness, { floor: false, normal: `${T}cell-brass-normal.webp`, relief: 0.4, metalness, ...more })
const resin = (color: string, roughness: number, more: Spec = {}) => ({ type: "plain", color, roughness, ...more }) as MaterialSpec

const only = (names: string[]) => Object.fromEntries(names.map((n) => [n, LANE_MATERIALS[n]]))

export const MARKET_MATERIALS: Record<string, MaterialSpec> = {
  ...only(["laneGround", "laneStone", "laneAshlar", "fairTimber", "fairGlass", "quayIron", "laneLit", "fairBoards", "fairPlaster", "laneSlate", "fairPot", "laneLeaf", "fairVoid", "laneHalo", "laneLamp", "quayFlame", "quayRope", "quayOak", "quayPlank", "quaySack", "quayBoard", "fairTimberWarm", "laneAlley", "laneGrit", "laneFlag", "laneWet", "lanePool"]),
  // The front: limewash coming off cold stone, a carved band, silvered oak, and one old gold cloth to each side of the door.
  mktWall: image("mkt-wall.webp", [1.3, 1.3], "#dcdad2", 0.88, { normal: `${T}quay-slab-normal.webp`, relief: 0.55 }),
  // The same stone where it is cut in thin mouldings, too fine for its pits.
  mktMould: image("mkt-wall.webp", [1.3, 1.3], "#cccac4", 0.8, { floor: false, normal: `${T}quay-slab-normal.webp`, relief: 0.22 }),
  mktCarve: image("mkt-carve.webp", [1, 1], "#d8d6ce", 0.86, { floor: false, normal: `${T}quay-carving-normal.webp`, relief: 1.25 }),
  mktOak: image("serpent-oak.webp", [0.85, 1.7], "#b4c0c0", 0.82, { normal: `${T}serpent-oak-normal.webp`, relief: 1.7 }),
  mktCurtain: image("mkt-curtain.webp", [1, 1], "#ffffff", 0.96, { floor: false, double: true, matte: true }),
  mktMurk: { type: "image", floor: false, map: `${T}mkt-murk.webp`, tint: "#101010", roughness: 1, glow: 0.72, shade: true } as MaterialSpec,
  // Its finish folds the light over it, which needs a normal map to turn.
  fairDrape: linen("#ffffff", 0.88, { double: true, normal: `${T}den-oilskin-normal.webp`, relief: 0.25 }),
  // The houses stand in their own shade, and the wet lies on every slope of slate.
  fairPlaster: { ...LANE_MATERIALS.fairPlaster, tint: "#3c4144" } as MaterialSpec,
  lanePool: { type: "glass", color: "#070c0e", opacity: 0.5, roughness: 0.04 } as MaterialSpec,
  laneSlate: { ...LANE_MATERIALS.laneSlate, tint: "#5c666d", roughness: 0.44 } as MaterialSpec,
  mktLit: { ...LANE_MATERIALS.laneLit } as MaterialSpec,
  // Cloth.
  mktSilk: linen("#ffffff", 0.9, { double: true, size: [0.4, 0.4] }),
  mktVelvet: linen("#ffffff", 0.82, { double: true }),
  mktCloth: image("bk-damask.webp", [0.11, 0.11], "#ffffff", 0.42, { floor: false, double: true, metalness: 0.45, normal: `${T}bk-damask-normal.webp`, relief: 0.4 }),
  mktSail: linen("#ffffff", 0.7, { double: true, size: [0.8, 0.8] }),
  mktOil: image("den-oilskin.webp", [1.1, 1.1], "#ffffff", 0.27, { floor: false, double: true, normal: `${T}den-oilskin-normal.webp`, relief: 0.35 }),
  mktThread: image("fair-linen.webp", [0.05, 0.05], "#ffffff", 0.95, { floor: false }),
  mktHide: image("cell-hide.webp", [0.17, 0.17], "#ffffff", 0.5, { floor: false, double: true, normal: `${T}cell-hide-normal.webp`, relief: 0.6 }),
  // Metal.
  mktGold: linen("#ffd65c", 0.27, { double: true, size: [0.2, 0.2], metalness: 0.5, normal: `${T}cell-brass-normal.webp`, relief: 0.22 }),
  mktBrass: brass("#f0d49c", 0.36, 0.7, { double: true }),
  mktCopper: iron("#c8714a", 0.4, 0.72, { double: true }),
  mktSteel: iron("#9aa2a6", 0.46, 0.7, { double: true }),
  mktSilver: iron("#e8eef0", 0.2, 0.9, { double: true, relief: 0.15 }),
  // Small bright things.
  mktBead: linen("#ffffff", 0.2, { size: [0.3, 0.3] }),
  mktGem: linen("#ffffff", 0.05, { size: [0.3, 0.3], metalness: 0.2 }),
  mktPearl: linen("#ffffff", 0.24, { size: [0.3, 0.3] }),
  mktFruit: linen("#ffffff", 0.5, { size: [0.2, 0.2] }),
  mktSpice: linen("#ffffff", 1, { size: [0.14, 0.14] }),
  mktBone: linen("#ffffff", 0.52, { size: [0.3, 0.3] }),
  // Glass, blown and coloured.
  mktGlobe: { type: "glass", color: "#ffd9a0", opacity: 0.2, roughness: 0.04, emissive: "#ff9a30", emissiveIntensity: 0.16 } as MaterialSpec,
  mktAmber: { type: "glass", color: "#c06414", opacity: 0.2, roughness: 0.08, emissive: "#ff8a18", emissiveIntensity: 0.3 } as MaterialSpec,
  mktShine: resin("#000000", 1, { emissive: "#e4f0f2", emissiveIntensity: 0.6 }),
  mktPale: { type: "glass", color: "#7a9ea4", opacity: 0.42, roughness: 0.05 } as MaterialSpec,
  mktBottle: { type: "glass", color: "#6f8c90", opacity: 0.3, roughness: 0.05 } as MaterialSpec,
  mktDraught: linen("#ffffff", 0.16, { size: [0.3, 0.3] }),
  mktClay: image("serpent-clay.webp", [0.22, 0.22], "#e0d4c6", 0.55, { floor: false, normal: `${T}serpent-clay-normal.webp`, relief: 0.6 }),
  mktReed: image("quay-hessian.webp", [0.05, 0.05], "#ffffff", 0.9, { floor: false, double: true, normal: `${T}quay-hessian-normal.webp`, relief: 1.2 }),
  // Boards split for a roof, silvered and wet.
  mktShake: image("serpent-planks.webp", [1, 2.2], "#98a4aa", 0.3, { normal: `${T}serpent-planks-normal.webp`, roughnessMap: `${T}serpent-planks-arm.webp`, aoMap: `${T}serpent-planks-arm.webp`, relief: 1.5 }),
  mktVoid: linen("#020304", 1, { double: true }),
  mktHall: { type: "image", floor: false, map: `${T}den-sail.webp`, tint: "#101010", roughness: 1, glow: 0.8, shade: true } as MaterialSpec,
  mktEmber: resin("#000000", 1, { emissive: "#ff5214", emissiveIntensity: 2.4 }),
  mktChar: linen("#1a1715", 1),
  mktSmoke: { type: "mist", color: "#5c6a6e", opacity: 0.17 } as MaterialSpec,
  mktHaze: { type: "mist", color: "#6f9fbe", opacity: 0.2 } as MaterialSpec,
  // What the tavern's small things are made of.
  wyrmGlaze: image("serpent-clay.webp", [0.22, 0.22], "#c8b4a0", 0.3, { floor: false, normal: `${T}serpent-clay-normal.webp`, relief: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.2 }),
  wyrmDry: linen("#a08a62", 1),
  wyrmIron: iron("#6e6862", 0.52, 0.55),
  wyrmWax: { type: "image", floor: false, map: `${T}serpent-wax.webp`, tint: "#ffb86a", roughness: 0.42, glow: 0.34, shade: true } as MaterialSpec,
  wyrmFlame: resin("#000000", 1, { emissive: "#ffb050", emissiveIntensity: 5 }),
  wyrmHalo: { type: "fire", color: "#ff9420", intensity: 0.27, form: "halo" } as MaterialSpec,
  cellTop: image("serpent-oak.webp", [0.85, 1.7], "#8a7a66", 0.8, { normal: `${T}serpent-oak-normal.webp`, relief: 1.4 }),
}

// Too small for anyone to miss the shadow of, and there are thousands of them.
for (const name of ["mktThread", "mktDraught", "mktBone", "mktBead", "mktGem", "mktPearl", "mktFruit", "mktSpice", "mktGold", "mktClay", "mktHide", "wyrmDry", "laneLeaf", "laneGrit", "laneAlley"]) MARKET_MATERIALS[name] = { ...MARKET_MATERIALS[name], shadow: false } as MaterialSpec

const pick = <X>(list: X[], at: number[], salt: number) => list[Math.abs(Math.round(at[0] * 7.3 + at[1] * 3.7 + salt * 11)) % list.length]
const OILS = ["#4a4236", "#364446", "#5a3a2a", "#3d3a36", "#40324a", "#4c4c34"]
const HEMS = ["#7a5a2c", "#6a2c20", "#3f5452", "#5a4a3a", "#54304a"]
const BACKS = ["#3a1c1a", "#24302e", "#3c2c18", "#2a2230"]
const SAILS = ["#a89f88", "#937a5e", "#8c979a", "#86564a"]
const LINENS = ["#8f8a7e", "#7d786c", "#6b3a30", "#46525e", "#6e6552"]
const LANE = 2.6
// Those who fill the middle of the lane, past the first stalls: at, and which way they face.
const THRONG = [[-1.5, -4.6, -80], [-0.5, -8.2, 170], [0.2, -8.9, 200], [-0.15, -9.9, 20], [1.55, -8.7, 100], [-1.55, -9.3, -95], [1.35, -12.4, 60], [-0.3, -13.6, 185], [0.5, -14.2, -20], [-1.45, -13.2, -70], [0.95, -15.6, 160], [-0.7, -16.2, 10], [0, -17.6, 190], [0.7, -18.8, 175], [-0.25, -19.9, 0], [-1.4, -15, -110]]

// The court before the door. The strip of sky over it falls on whoever stands in the arch, and a lamp gilds the paint
// either side of them.
const COURT = {
  box: [-2.6, -0.5, 6.7, 2.6, 14, 20],
  ambient: 0.8,
  fill: 0.44,
  exposure: 1.2,
  ...interiorLighting({
    fixtures: [
      { kind: "overhead", at: [0.7, 8.6, 11.4], target: [0, 1.4, 7.1], color: "#a3c2c8", intensity: 120, distance: 18, angle: 17, shadowIntensity: 1 },
      { kind: "overhead", at: [-2.1, 4.9, 9.9], target: [-0.3, 2.2, 6.6], color: "#e6dac2", intensity: 66, distance: 10, angle: 46, shadowIntensity: 1 },
      { kind: "overhead", at: [2.2, 4.1, 10], target: [1.1, 2.2, 6.6], color: "#d2ccba", intensity: 48, distance: 9, angle: 48, shadowIntensity: 1 },
    ],
    lights: [
      { at: [0, 2.3, 5.75], color: "#8fa3a8", intensity: 0.6, distance: 2.2, decay: 1.6 },
      { at: [-1.2, 2.5, 9.3], color: "#e2dccb", intensity: 5.8, distance: 6.4, decay: 1.4 },
      { at: [1.6, 2.6, 13.6], color: "#ffb870", intensity: 4.4, distance: 7, decay: 1.5 },
    ],
    bounce: 0.6,
  }),
}

function dressMarket(set: LookSet) {
  const make = (type: string, id: string, more: Spec = {}) => ({ type, id, ...more }) as unknown as Part
  const sellers: Spec[] = []
  let sail = 0
  let string = 0
  const out = named(set).flatMap((part): Part[] => {
    const at = part.at as number[]
    const flat = at && (at.length > 2 ? [at[0], at[2]] : at)
    const held = (type = "woodHeld", more: Spec = {}) => make(type, part.id!, { ...place(part), as: own(part), ...more })
    if (part.type === "tenement") {
      const { w, d, storeys, ground, storey, jetty, lean, gable, front, lit, balcony, sides } = part
      const court = at[1] > 7
      const close = !court && Math.abs(at[0]) < 7 && at[1] > -13
      return [held("laneHouse", { w, d, storeys: Math.min(storeys as number, court ? 3 : at[1] < -12 && Math.abs(at[0]) < 7 ? 2 : 4), ground, storey, jetty, lean, gable, front, lit: Math.min(lit as number, court ? 0.25 : 0.2), balcony, ...(sides === undefined ? {} : { sides }), fine: court || at[1] > -24 ? 2 : 1, soft: court || close, stone: pick([false, true, false, false], at, 1), wares: "night", materials: { laneLit: "mktLit" }, ivy: at[1] > -9 && at[1] < 6.5 ? 0 : pick([0, 0.3, 0, 0.5], at, 2), shutters: pick(["#4d5a4c", "#5a3f38", "#46525c", undefined], at, 3), tone: pick([0.8, 0.7, 0.9, 0.76], at, 4) })]
    }
    if (part.type === "stall") {
      const { w, d, goods } = part
      const e = at[0] < 0 ? -1 : 1
      const main = Math.abs(at[0]) < LANE
      const turn = ((part.yaw as number) * Math.PI) / 180
      // Whoever keeps it stands behind the board, half in the dark.
      if (at[1] !== -6.8 || e < 0) sellers.push({ kind: pick(["merchant", "traveler", "pilgrim", "woman", "merchant"], at, 7), at: [at[0] - Math.sin(turn) * 0.3 + Math.cos(turn) * 0.25 * e, at[1] - Math.cos(turn) * 0.3 - Math.sin(turn) * 0.25 * e], yaw: part.yaw })
      return [held("mktStall", { w, d, goods, roof: pick(["cloth", "boards", "cloth"], at, 5), tone: pick(OILS, at, 1), hem: pick(HEMS, at, 2), back: pick(BACKS, at, 3), lamp: pick([0.62, -0.62], at, 4), fine: !main || at[1] > -15, drawn: main ? -e : 0, close: main && at[1] > -4 })]
    }
    if (part.type === "treasureCounter") return [held("mktHoard", { length: part.length, width: part.width, h: part.height, plain: at[0] > 3 })]
    if (part.type === "curioShelf") return [held("mktShelf", { w: part.width, h: part.height, rows: part.shelves, fore: Math.abs(at[1] - 1.2) < 0.1 ? 0.06 : 0, far: at[1] < -20 })]
    if (part.type === "bladeRack") return [held("mktRack", { w: part.width, h: part.height })]
    if (part.type === "table") return [held("mktTable", { length: part.length, width: part.width, laid: at[0] < -5 ? "elven" : "knives" })]
    if (part.type === "stool") return [held("cellStool", { high: 0.48 })]
    if (part.type === "brazier") return [held("mktBrazier", {})]
    if (part.type === "lantern") return [make("mktGlobe", part.id!, { at: [at[0], at[1] + 0.3, at[2]], k: 1.1, cord: 0.3 })]
    if (part.type === "wallLantern") return [held("laneLantern", { reach: part.reach, k: 0.9, halo: 0.8 })]
    if (part.type === "awning") { const [a, b, c, d] = part.corners as P3[]; return [make("mktCanvas", part.id!, { corners: [d, c, b, a], tone: at === undefined ? "#40324a" : "#3d3a36", sag: part.sag, torn: 0.3, fringe: true })] }
    if (part.type === "canvas") {
      const corners = part.corners as P3[]
      // The two low ones are over a counter. The rest hang across the lane, torn back to one wall or the other.
      if (corners[0][1] < 3) return [make("mktCanvas", part.id!, { corners, tone: corners[0][0] > 0 ? "#5a2a26" : "#34383a", sag: part.sag, torn: 0.25, fringe: true })]
      const i = sail++
      return [make("mktCanvas", part.id!, { corners, tone: SAILS[i % SAILS.length], sag: 0.34, cover: [[0, 0.36], [0.66, 1], [0, 0.42], [0.6, 1], [0, 0.4]][i % 5], torn: 0.7 })]
    }
    if (part.type === "lanternString") {
      const [a, b] = [part.from as P3, part.to as P3]
      const i = string++
      const lane = Math.abs(a[0]) === 3
      const far = a[2] < -16
      return [make("mktLamps", part.id!, { from: a, to: b, sag: part.sag, count: Math.max(2, (part.count as number) - (i % 3 === 1 ? 1 : 0)), k: far ? 1.25 : 1.1, halo: far ? 1.3 : 0.95, tassels: lane && !far })]
    }
    if (part.type === "laundry") return [make("laneLine", part.id!, { from: part.from, to: part.to, sag: part.sag, items: part.items, cloths: LINENS })]
    if (part.type === "barrel") return [held("quayCargo", { kind: "cask", size: part.h })]
    if (part.type === "crate") return [held("dockCrate", { size: part.size })]
    if (part.type === "basket") return [held("quayCargo", { kind: "pots", size: 0.6 })]
    if (part.type === "mist") return [{ ...part, layers: 5, spacing: 6.4, height: 4.4, materials: { mist: "mktHaze" } } as Part]
    if (part.type === "panel") return part.material === "signSerpent" ? [make("laneSerpent", part.id!, { at: [0, 5.12, -35.99], size: 0.62 })] : part.material === "rugWorn" ? [part] : []
    if (part.type === "curtain" || part.type === "boards" || part.type === "pot" || part.type === "lathe") return []
    if (part.type === "box") {
      const stuff = String(part.material)
      if (/^(ground|cobbles|flags)$/.test(stuff)) return [{ ...part, material: "laneGround" } as Part]
      return part.solid ? [held()] : []
    }
    void flat
    return [held()]
  })
  out.push(
    make("mktFront", "market-front", { at: [0, 0, 6.4] }),
    make("mist", "door-smoke", { at: [0, 0.1, 5.75], width: 2.4, height: 3.1, layers: 2, spacing: 0.3, materials: { mist: "mktSmoke" } }),
    make("mktGlobe", "door-lamp-a", { at: [-0.45, 2.36, 5.5], k: 0.1, halo: 0.12, cord: 0.9 }),
    make("mktGlobe", "door-lamp-c", { at: [-0.4, 2.4, 5.36], k: 0.11, halo: 0.11, cord: 0.86 }),
    make("mktGlobe", "door-lamp-b", { at: [0.5, 2.2, 5.42], k: 0.1, halo: 0.12, cord: 1.05 }),
    make("mktHouse", "auction-front", { at: [0, 0, -36.25] }),
    // Old flags in the court, sunk and wide, and worn ones along the fronts inside.
    make("laneSlabs", "court-flags", { areas: [[-2.5, 6.75, 2.5, 20.4]], size: 0.6, lift: 0.02, worn: true, materials: { laneSlab: "laneAlley" } }),
    ...([[-1, 5.9, -19.2], [-1, -23.6, -35.9], [1, 5.9, -9.3], [1, -13.6, -35.9]] as P3[]).map(([e, a, b], i) => make("laneKerb", `kerb-${i}`, { at: [e * 2.8, (a + b) / 2], yaw: e > 0 ? -90 : 90, length: a - b, deep: 0.6 })),
    ...([[0.2, -1.4, 1.7, 0.9], [-0.5, -5.2, 1.6, 0.8], [0.6, -8.6, 1.5, 1], [-0.2, -12.6, 1.9, 0.9], [0.4, -19.4, 1.8, 1], [-0.4, -26.6, 1.9, 1], [0.7, 14.6, 1.7, 0.9], [-1.2, 9.6, 1.1, 0.6]] as number[][]).map(([x, z, w, d], i) => make("lanePool", `pool-${i}`, { at: [x, 0, z], yaw: (i * 53) % 90, w, d })),
    ...([[-2.3, 14.4, 90, 1], [2.3, 9.3, 90, 0.9], [2.32, 17.2, 90, 1.1], [-2.3, 8.2, 90, 0.8], [2.62, 4.9, 90, 0.8], [-2.62, -10.6, 90, 0.9], [2.62, -16.5, 90, 0.8], [-2.62, -19.6, 90, 1]] as number[][]).map(([x, z, yaw, size], i) => make("laneScrap", `weeds-${i}`, { at: [x, z], yaw, kind: "weeds", size, count: 60 })),
    make("quayCargo", "court-cask", { at: [-2.1, 16.6], kind: "cask", size: 0.85 }),
    make("quayCargo", "court-sacks", { at: [2.05, 15.3], yaw: 30, kind: "sacks", size: 0.7 }),
    make("laneScrap", "court-scrap", { at: [-2.15, 11.3], yaw: 84, kind: "scrap", size: 0.6 }),
    make("laneCloth", "cloth-0", { at: [-2.52, 5.6, -10.4], yaw: 90, w: 0.95, h: 2, tone: "#4a2320", torn: 0.5 }),
    make("laneCloth", "cloth-1", { at: [2.52, 5.4, -19.8], yaw: -90, w: 0.95, h: 1.9, tone: "#3a444a", torn: 0.4 }),
    // A roofscape past the auction house, going blue in the smoke.
    ...([[-13, -46, 3], [13.5, -48, 4], [-6, -56, 4], [7.5, -60, 5], [-17, -62, 5], [0, -70, 5], [17, -68, 4]] as P3[]).map(([x, z, s], i) => make("laneHouse", `behind-${i}`, { at: [x, z], yaw: i * 11 - 26, w: 8.4, d: 9, storeys: s - 2, ground: 3, storey: 2.8, jetty: 0.1, front: "plain", lit: 0.2, fine: 0, tone: 0.7 })),
    // The street the court opens off, for whoever looks back.
    ...([[0, 32, 3, 180], [-8.6, 29, 4, 150], [8.8, 30, 3, 205]] as number[][]).map(([x, z, s, yaw], i) => make("laneHouse", `street-${i}`, { at: [x, z], yaw, w: 8.4, d: 8, storeys: s, ground: 3, storey: 2.8, jetty: 0, front: "plain", lit: 0.3, fine: 0, tone: 0.7 })),
    make("mktGlobe", "arch-lamp", { at: [-0.75, 3, 21.6], k: 0.62, halo: 0.6, cord: 0.7 }),
    make("quayCargo", "arch-casks", { at: [1.35, 21.4], yaw: 20, kind: "cask", size: 1 }),
    make("quayCargo", "arch-sacks", { at: [-1.5, 22.6], yaw: -40, kind: "sacks", size: 0.9 }),
    make("laneSpires", "cathedral", { at: [-5, -112], yaw: 5, w: 11.5, h: 34, spire: 24, lit: false }),
  )
  set.objects = out
  set.rooms = [structuredClone(COURT)] as unknown as LookSet["rooms"]
  const crowd = set.crowd as unknown as { groups: (Spec & { people?: Spec[] })[] } | undefined
  if (crowd) for (const g of crowd.groups) if (g.type === "points") g.people = [...(g.people ?? []), ...sellers, ...THRONG.map(([x, z, yaw], i) => ({ kind: pick(["pilgrim", "traveler", "woman", "merchant", "pilgrim", "traveler"], [x, z], i), at: [x, z], yaw }))]
  const behind = set as unknown as { backdrops?: unknown[]; life?: Record<string, Spec> }
  behind.backdrops = []
  if (behind.life) behind.life = { ...behind.life, smoke: { ...behind.life.smoke, opacity: 0.2 }, dust: { ...behind.life.dust, count: 120 } }
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => name in MARKET_MATERIALS || out.some((p) => JSON.stringify(p).includes(`"${name}"`))))
}
// The court's lamps hang before the front, which shuts them off from the lane. So whoever moves about in the lane is not
// drawn again into the shadow of each.
const shadeCourt: Made["light"] = async (stage) => {
  const [{ Frustum }, { SHADOW_MOVING_LAYER }] = await Promise.all([import("three"), import("@d20/stage/three-kit")])
  const back: (() => void)[] = []
  stage.scene.traverse((light) => {
    if (!(light as SpotLight).isSpotLight || !light.castShadow) return
    const shadow = (light as SpotLight).shadow
    const seen = shadow.getFrustum
    const near = Object.assign(new Frustum(), { intersectsObject: (o: Object3D) => (!o.layers.isEnabled(SHADOW_MOVING_LAYER) || o.matrixWorld.elements[14] > 5) && seen.call(shadow).intersectsObject(o) })
    shadow.getFrustum = () => near
    back.push(() => { shadow.getFrustum = seen })
  })
  return () => back.forEach((undo) => undo())
}
export const MARKET_PLACE: Made = { dress: dressMarket, light: shadeCourt }

const lamp = (at: P3, intensity = 9, distance = 8, color = "#ffa850") => ({ at, color, intensity, distance })
export const MARKET_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "market", materials: MARKET_MATERIALS },
  harvestFair: FINISH,
  crowdFigures: [...LANE_CROWD!, { id: "patron-merchant", height: 1.72, kinds: ["merchant"], mirrored: false, own: true }],
  params: { ...PARAMS, isobox: "-14,-38,14,20", isofill: "0.2", figrim: "a8d4ec,0.42" },
  shots: { play: { iso: "-16,26,10,38", isoat: "0,0,-10" } },
  atmosphere: {
    // A pale strip of evening down the end of the lane. It backs every head and wets every awning, and the lamps do the rest.
    sun: { direction: [0.1, 0.62, -0.78], color: "#bfdcec", intensity: 3, target: [0, 0, -10], distance: 220, shadow: { left: -36, right: 36, top: 44, bottom: -44, near: 130, far: 320, size: 2048 } },
    hemisphere: { sky: "#7699b0", ground: "#15110d", intensity: 0.35 },
    sky: { horizon: "#dfeef8", mid: "#b4d0e2", zenith: "#6590ae", gain: 1.5, clouds: 0.3, stars: 0, moon: 0 },
    environment: 0.09,
    fog: { density: 0.031, color: "#5f97bd", start: 6 },
    lights: [
      lamp([0.85, 2.2, 2.3], 8, 5, "#ffc079"),
      lamp([2.55, 1.9, 0.3], 3.6, 2.4, "#ffa24a"),
      lamp([-1, 2.1, -2.6], 5, 6),
      lamp([-2, 1.35, -11.45], 9, 7, "#ff8a3a"),
      lamp([4.85, 1.85, -11.45], 17, 6.5, "#ffbe7c"),
      lamp([0.4, 3.1, -17], 9, 8),
      lamp([-8.7, 1.9, -21.9], 7, 5),
      lamp([0, 2.4, -34.3], 11, 9, "#ff9a44"),
    ] as unknown as Spec,
    exposure: 1.1,
    grade: "neutral",
    wind: 0.35,
    post: { contrast: 0.96, saturation: 1.07, vignette: 0.42, bloomThreshold: 1.25, bloomStrength: 0.18 },
  } as Look["atmosphere"],
}
