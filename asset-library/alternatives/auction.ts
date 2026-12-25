// The auction under the Black Market as Opus 5.6 builds it: a round hall far older than the city, cold light falling
// through the eye of its dome onto a stone stage, and warm lamps down in the arches behind a full house. The pictures it
// answers to are the adventure's own. It keeps the set's marks, solids and cameras. The lectern holds whatever is up for
// sale. Shapes: packages/stage/src/builders/auctionhall.ts.
import { interiorLighting } from "@d20/stage/interior-lighting"
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Light, Object3D, SpotLight } from "three"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { named, own, place } from "./high-road"
import { FINISH, LANE_MATERIALS, PARAMS } from "./lanes"
import type { Made } from "./made"
import { MARKET_MATERIALS } from "./market"
import type { Patron } from "./wyrm-company"

type P2 = [number, number]
type P3 = [number, number, number]
type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const image = (map: string, size: P2, tint: string, roughness: number, more: Spec = {}) => ({ type: "image", map: `${T}${map}`, size, tint, roughness, shade: true, ...more }) as MaterialSpec
const linen = (tint: string, roughness: number, more: Spec = {}) => image("fair-linen.webp", [0.5, 0.5], tint, roughness, { floor: false, ...more })
const only = (from: Record<string, MaterialSpec>, names: string[]) => Object.fromEntries(names.map((n) => [n, from[n]]))

const MATERIALS: Record<string, MaterialSpec> = {
  ...only(LANE_MATERIALS, ["quayIron", "quayRope", "quayOak"]),
  ...only(MARKET_MATERIALS, ["mktVoid", "mktVelvet", "mktThread", "mktGold", "mktBrass", "mktGem", "mktPearl", "mktBone", "mktSteel", "mktBead", "mktHide", "wyrmIron", "wyrmWax", "wyrmFlame", "wyrmHalo"]),
  // The stage's paving, damp and rubbed. The hall's own floor is the same stone, wetter.
  aucPave: { ...LANE_MATERIALS.laneSlab, tint: "#7f898c", roughness: 0.58, relief: 0.6 } as MaterialSpec,
  aucFloor: { ...LANE_MATERIALS.laneSlab, tint: "#5c6466", roughness: 0.5, relief: 0.32 } as MaterialSpec,
  // The wheels of candles hang between the light and the gallery, and would draw their rims across it.
  quayIron: { ...LANE_MATERIALS.quayIron, shadow: false } as MaterialSpec,
  // The hall's own stone: the city's, its face dressed flatter.
  laneStone: { ...LANE_MATERIALS.laneStone, relief: 0.75 } as MaterialSpec,
  aucSlate: image("quay-slab.webp", [0.62, 0.62], "#5c666a", 0.44, { floor: false, normal: `${T}quay-slab-normal.webp`, relief: 0.8 }),
  aucOak: image("serpent-oak.webp", [0.34, 0.68], "#7c6450", 0.6, { floor: false, normal: `${T}serpent-oak-normal.webp`, relief: 0.3 }),
  aucGilt: { ...MARKET_MATERIALS.mktGold, tint: "#a88850", roughness: 0.5, metalness: 0.55 } as MaterialSpec,
  aucHide: image("cell-hide.webp", [0.15, 0.15], "#ffffff", 0.58, { floor: false, normal: `${T}cell-hide-normal.webp`, relief: 0.16 }),
  // Nothing at all: no light comes back out of a crack.
  aucCrack: linen("#000000", 1, { metalness: 1, double: true }),
  // Under the flags, where they do not meet.
  aucBase: linen("#101416", 1),
  aucBrass: { ...MARKET_MATERIALS.mktBrass, tint: "#9a835a", roughness: 0.48 } as MaterialSpec,
  // The relic itself (scripts/stage-textures-auction.mjs).
  aucMap: { type: "image", floor: false, map: `${T}auc-map.webp`, tint: "#cbb99c", roughness: 0.9, double: true, shade: true } as MaterialSpec,
  // The lamp behind each barred slot, and the evening over the dome.
  aucLamp: { type: "image", floor: false, map: `${T}den-sail.webp`, tint: "#101010", roughness: 1, glow: 1.9, shade: true } as MaterialSpec,
  aucWarm: { type: "fire", color: "#ff7a10", intensity: 0.16, form: "halo" } as MaterialSpec,
  aucRug: image("bk-runner.webp", [1, 1], "#a89890", 0.96, { floor: false, normal: `${T}bk-velvet-normal.webp`, relief: 0.7 }),
  aucEye: { type: "plain", color: "#000000", roughness: 1, emissive: "#8fd0d6", emissiveIntensity: 1.5 } as MaterialSpec,
  aucHaze: { type: "glow", color: "#7fc4cc", opacity: 0.02 } as MaterialSpec,
  aucShaft: { type: "fire", color: "#5aa9b2", intensity: 0.017, form: "halo" } as MaterialSpec,
  aucSmoke: { type: "mist", color: "#3c6b74", opacity: 0.034 } as MaterialSpec,
  aucLow: { type: "mist", color: "#3f6a72", opacity: 0.085 } as MaterialSpec,
  aucWisp: { type: "fire", color: "#4f98a4", intensity: 0.034, form: "halo" } as MaterialSpec,
  // The columns behind the curtains, seen only by what light hangs in the air there.
  aucFar: image("quay-slab.webp", [1.2, 1.2], "#7a8c8e", 0.9, { floor: false, normal: `${T}quay-slab-normal.webp`, relief: 0.8 }),
  wyrmHalo: { type: "fire", color: "#ff9434", intensity: 0.22, form: "halo" } as MaterialSpec,
  // Torn sale sheets and dead leaves trodden into the joints.
  laneLeaf: linen("#6e6654", 1, { double: true, shadow: false }),
}

const TEAL = "#79bcc8"
const EMBER = "#ff9a48"
// While the relic is up the house is darkened, and the eye's light is drawn in to the block.
const room = (relic: boolean, sold: boolean) => ({
  box: [-10, -0.5, -7, 10, 13.5, 10],
  ambient: relic ? 0.13 : 0.2,
  fill: relic ? 0.1 : 0.18,
  exposure: 1.42,
  ...interiorLighting({
    fixtures: [
      // The eye of the dome, straight down onto the block, the stage and whoever is selling.
      { kind: "overhead", at: [0.5, 10.4, 1.1], target: relic ? [0, 1, -2.05] : [0, 0.8, -2.9], color: "#a4dfe4", intensity: relic ? 400 : 460, distance: 22, angle: relic ? 9 : 17, shadowIntensity: 1 },
      // The torches on the left wall, across the rows.
      { kind: "overhead", at: TORCH, target: [0.6, 0.7, 0.4], color: "#ff7a24", intensity: relic ? 46 : 78, distance: 19, angle: 50, shadowIntensity: 0.95 },
      // And the eye again, slantwise: along the gallery's front, and down on every head in the house.
      { kind: "overhead", at: SLANT, target: [-1.4, 3.6, 7.2], color: "#a6e0dc", intensity: 440, distance: 26, angle: 42, shadowIntensity: 1 },
    ],
    lights: [
      // The wheels of candles over the house, and the one over the stage.
      { at: [0, 4.3, 2.4], color: "#ffb064", intensity: relic ? 6 : 9, distance: 6.6, decay: 1.5 },
      { at: [0, 4.4, -4.6], color: relic ? "#8fc0c6" : "#ffbe80", intensity: relic ? 2 : 6, distance: 6.5, decay: 1.5 },
      // The torch by the east door, on whoever keeps it.
      sold ? { at: [6.7, 2.6, 3.5], color: EMBER, intensity: 11, distance: 6, decay: 1.4 } : { at: relic ? [5, 2.5, 2.4] : [5.4, 2.6, 2.9], color: EMBER, intensity: relic ? 8 : 7, distance: 4.8, decay: 1.4 },
      // And the cold that fills the dome.
      { at: [0, 8.9, 0.4], color: TEAL, intensity: 24, distance: 15, decay: 1.4 },
    ],
    bounce: relic ? 0.18 : 0.3,
  }),
})

const LOTS: Record<string, string> = { "-2.6": "crown", "2.5": "urn", "-1": "coffer", "1.2": "sphere" }
const BANNERS = ["#3c1218", "#1c2e30", "#3a2a16", "#2c1c30"]
function dressAuction(set: LookSet) {
  const make = (type: string, id: string, more: Spec = {}) => ({ type, id, ...more }) as unknown as Part
  let hung = 0
  const out = named(set).flatMap((part): Part[] => {
    const at = part.at as number[]
    const held = (type = "woodHeld", more: Spec = {}) => make(type, part.id!, { ...place(part), as: own(part), ...more })
    if (part.type === "rotunda") return [held("aucWall")]
    if (part.type === "ringGallery") return [held("aucGallery")]
    if (part.type === "dais") return [held("aucStage", { radius: part.radius, height: part.height })]
    if (part.type === "theatreChair") return [held("aucChair")]
    if (part.type === "lectern") return [held("aucLectern", { width: part.width, height: part.height, lot: part.lot })]
    if (part.type === "candleStand") return [held("aucStand", { height: part.height, candles: part.candles })]
    if (part.type === "chandelier") return [held("aucRing", { radius: part.radius, candles: part.candles, drop: part.drop, rod: at[2] > 0 ? 3 : 2 })]
    if (part.type === "aisle") return [part]
    if (part.type === "lathe" && at[1] === 0.7) return [held("aucLot", { kind: LOTS[String(at[0])] })]
    if (part.type === "cylinder" && part.solid) return [held("aucLot", { kind: "register" })]
    if (part.type === "beam") return part.material === "haze" ? [{ ...part, material: "aucHaze" } as Part] : []
    if (part.type === "panel" && part.material === "runner") return [make("aucRug", part.id!, { at: [at[0], 0, at[2] - 4.8], width: 1.3, length: 9.6 })]
    if (part.type === "box") {
      if (part.material === "ground" || part.material === "floor") return [{ ...part, material: "aucBase" } as Part]
      const [w, , d] = part.size as P3
      // Four long banners down the side walls.
      if (part.material === "clothVelvet" && w < 0.1 && d > 1) return [make("aucBanner", part.id!, { at: [Math.sign(at[0]) * 9.84, 8.95, at[2]], yaw: at[0] < 0 ? 90 : -90, w: 1.35, h: 3.5, tone: BANNERS[hung++ % 4] })]
      return part.solid ? [held()] : []
    }
    if (["panel", "curtain", "sphere", "cylinder", "lathe", "cupola", "extrude"].includes(part.type)) return part.solid ? [held()] : []
    return [held()]
  })
  out.push(
    make("aucArch", "great-arch"),
    make("aucDome", "dome", { z: 1 }),
    // Smoke, over the back rows, under the dome and behind the curtains.
    make("mist", "smoke-house", { at: [0, 1.5, 6], width: 18, height: 3.2, layers: 4, spacing: 1, materials: { mist: "aucLow" } }),
    make("mist", "smoke-gallery", { at: [0, 5.7, 5.6], width: 17, height: 3, layers: 3, spacing: 1.5, materials: { mist: "aucSmoke" } }),
    make("mist", "smoke-dome", { at: [0, 8.6, 3], width: 13, height: 4.4, layers: 3, spacing: 1.6, materials: { mist: "aucSmoke" } }),
    make("mist", "smoke-behind", { at: [0, 2.4, -7.7], width: 7, height: 5.4, layers: 2, spacing: 1.2, materials: { mist: "aucLow" } }),
    make("aucLot", "veiled-lot", { at: [-2.9, 0.7, -6.05], kind: "veiled" }),
    make("aucFlags", "flags"),
    make("aucAir", "smoke-eye"),
  )
  set.objects = out
  const relic = out.some((one) => one.type === "aucLectern" && one.lot === "map")
  // More of it hangs behind him then, for the columns to stand in.
  if (relic) out.push(make("mist", "smoke-block", { at: [0, 2.3, -5.3], width: 9, height: 4.4, layers: 3, spacing: 0.7, materials: { mist: "aucSmoke" } }))
  set.rooms = [structuredClone(room(relic, out.some((one) => one.type === "aucLectern" && one.lot === "none")))] as unknown as LookSet["rooms"]
  const air = set as unknown as { life?: Record<string, Spec> }
  if (air.life) air.life = { ...air.life, dust: { ...air.life.dust, count: 110, color: "#54767a" } }
  // Those in the gallery stand back from its rail. More have come in behind them, and more again stand at the back of the hall.
  const house = (set as unknown as { crowd?: { groups: { people?: Spec[] }[] } }).crowd
  for (const group of house?.groups ?? []) for (const one of group.people ?? []) {
    const [x, z] = one.at as P2
    const far = Math.hypot(x, z)
    if (one.y === 4.3 && z > 0 && far < 8.95) one.at = [(x * 8.95) / far, (z * 8.95) / far]
  }
  const kinds = ["traveler", "pilgrim", "woman", "merchant"]
  const stood = (deg: number, q: number, i: number, y?: number): Spec => { const a = (deg * Math.PI) / 180; return { kind: kinds[(i * 7 + (y ? 1 : 0)) % 4], at: [Math.cos(a) * q, Math.sin(a) * q], yaw: 270 - deg + ((i * 37) % 23) - 11, ...(y ? { y } : {}) } }
  // The doors, and the arches with a light in them, are left clear.
  // Those who stand below are in the plainest clothes, so the dark takes them.
  const back = [17, 21, 38, 43, 47, 60, 64, 68, 73, 107, 112, 116, 121, 126, 134, 139, 156, 160, 165].map((deg, i) => stood(deg, 9.05 - 0.45 * (i % 2), i))
  const above = [8, 11, 19, 24, 29, 35, 41, 49, 53, 58, 70, 74, 79, 86, 97, 103, 108, 118, 122, 126, 131, 139, 144, 149, 157, 163, 171].map((deg, i) => stood(deg, 9.55, i, 4.3))
  // And a second row before them, wherever nobody has to come through.
  const row = [46, 51, 55, 59, 63, 115, 119, 124, 128, 133, 154, 159].map((deg, i) => stood(deg, 8.3 - 0.35 * (i % 2), i + 3))
  // And a third, close behind the last chairs, for the haze to thin.
  const third = [48, 54, 61, 66, 114, 119, 126, 132, 137].map((deg, i) => stood(deg, 7.45 - 0.3 * (i % 2), i + 5))
  if (house) house.groups = [...house.groups, { type: "points", people: [...back, ...row, ...third, ...above] } as never]
  const kept = JSON.stringify(out)
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => name in MATERIALS || name === "brass" || kept.includes(`"${name}"`)))
}

// Whoever moves is drawn again into every lamp's shadow each frame, and this hall holds a hundred. The eye's slant light
// falls on heads and leaves no shadow anyone could place, and the torches' is lost a few steps in. So past there nobody
// who moves is drawn for them. What stands still, the seated house with it, is shaded as before.
const TORCH: P3 = [-7.5, 3.45, 4]
const SLANT: P3 = [1.4, 10.7, -2]
const shadeNear: Made["light"] = async (stage) => {
  const [{ Frustum }, { SHADOW_MOVING_LAYER }] = await Promise.all([import("three"), import("@d20/stage/three-kit")])
  const back: (() => void)[] = []
  stage.scene.traverse((light) => {
    if (!(light as SpotLight).isSpotLight || !light.castShadow) return
    const shadow = (light as SpotLight).shadow
    const by = (lamp: P3) => Math.hypot(light.position.x - lamp[0], light.position.y - lamp[1], light.position.z - lamp[2]) < 0.05
    const reached = (o: Object3D) => { const e = o.matrixWorld.elements; return by(SLANT) ? false : by(TORCH) ? Math.hypot(e[12] - TORCH[0], e[14] - TORCH[2]) < 5.5 : true }
    const seen = shadow.getFrustum
    const near = Object.assign(new Frustum(), { intersectsObject: (o: Object3D) => (!o.layers.isEnabled(SHADOW_MOVING_LAYER) || reached(o)) && seen.call(shadow).intersectsObject(o) })
    shadow.getFrustum = () => near
    back.push(() => { shadow.getFrustum = seen })
  })
  return () => back.forEach((undo) => undo())
}
export const AUCTION_HALL: Made = { dress: dressAuction, light: shadeNear }

// Who has come to buy. Each has one of the set's own chairs, and turns to the block or to whoever is beside them.
const BLOCK: P2 = [0, -2.3]
const LAP = 0.6
const INK = "#23262c"
const [WINE, MOSS, SMOKE, PLUM, RUST, NAVY, SAND] = ["#4a1e22", "#39412e", "#3e4244", "#3a2838", "#5a3422", "#26303e", "#6a5c44"]
const seat = (who: string, x: number, z: number, does: Patron["does"], more: Partial<Patron> = {}): Patron => ({ who, at: [x, z], to: BLOCK, eye: [x * 0.4, -2.4], does, seat: 0.47, edge: 0.06, top: LAP, legs: INK, ...more })
const HOUSE: Patron[] = [
  seat("patron-hooded", -2.82, -0.5, "listen", { eye: [-2.36, 0.05], tall: 1.76 }),
  seat("merchant", -1.79, 0.49, "listen", { coat: WINE, tall: 1.72 }),
  seat("scarface-alaric", 2.23, 0.16, "listen", { eye: [2.72, -0.36], tall: 1.8 }),
  seat("townswoman", 2.72, -0.36, "talk", { eye: [2.23, 0.16], coat: PLUM, tall: 1.66 }),
  seat("half-orc-brawler", -3.73, 0.12, "listen", { tall: 1.88 }),
  seat("hooded-local", -2.75, 1.16, "talk", { eye: [-2.15, 1.55], tall: 1.74 }),
  seat("townsman", -2.15, 1.55, "listen", { eye: [-2.75, 1.16], coat: NAVY, hair: "#8a857c", tall: 1.77 }),
  seat("merchant", 2.62, 1.26, "listen", { coat: PLUM, hat: { is: "brim", dye: "#22201e" }, tall: 1.72 }),
  seat("patron-hooded-b", 3.17, 0.79, "listen", { tall: 1.73 }),
  seat("teamster-tunic", -4.64, 0.73, "listen", { coat: SMOKE, hair: "#1c1814", tall: 1.8 }),
  seat("barok-sellsword", -3.69, 1.81, "listen", { tall: 1.8 }),
  seat("townswoman", -2.5, 2.61, "listen", { coat: WINE, hair: "#2a1c14", tall: 1.64 }),
  seat("merchant", -1.15, 3.08, "talk", { eye: [-1.84, 2.89], coat: SAND, hat: { is: "brim", dye: "#2c2622" }, tall: 1.74 }),
  seat("patron-hooded-b", 1.7, 2.94, "listen", { tall: 1.78 }),
  seat("townsman", 2.37, 2.67, "listen", { coat: MOSS, hair: "#3c2a1c", hat: { is: "cap", dye: "#22262a" }, tall: 1.76 }),
  seat("caravan-guard-a", 4.1, 1.41, "listen", { tall: 1.79 }),
  seat("hooded-local", -5.12, 1.92, "listen", { tall: 1.75 }),
  seat("teamster", -4.08, 2.91, "listen", { coat: PLUM, tall: 1.79 }),
  seat("teamster", -2.85, 3.66, "listen", { coat: MOSS, hair: "#3c2a1c", tall: 1.7 }),
  seat("townswoman", 1.36, 4.16, "talk", { eye: [2.06, 3.98], coat: NAVY, hair: "#7a5a34", tall: 1.65 }),
  seat("barok-bruiser", 3.97, 3, "listen", { tall: 1.84 }),
  seat("merchant", 5.03, 2.02, "listen", { coat: SMOKE, tall: 1.73 }),
  seat("patron-hooded-b", -4.46, 4, "listen", { tall: 1.72 }),
  seat("townsman", -1.14, 5.32, "listen", { coat: RUST, hair: "#1c1814", tall: 1.78 }),
  seat("dwarf-warden", 3.74, 4.45, "listen", { tall: 1.4 }),
  seat("teamster-tunic", 5.96, 2.64, "listen", { coat: NAVY, hair: "#2a1c14", tall: 1.77 }),
  seat("patron-hooded-b", -2.36, 0.05, "talk", { eye: [-2.82, -0.5], tall: 1.71 }),
  seat("townsman", 3.64, 0.24, "listen", { coat: PLUM, hair: "#2a1c14", tall: 1.76 }),
  seat("patron-hooded-b", -1.84, 2.89, "talk", { eye: [-1.15, 3.08], tall: 1.73 }),
  seat("patron-hooded-b", 3, 2.33, "listen", { tall: 1.72 }),
  seat("townswoman", -4.63, 2.45, "listen", { coat: MOSS, hair: "#5a4632", tall: 1.65 }),
  seat("merchant", -3.49, 3.32, "listen", { coat: INK, hat: { is: "cap", dye: "#3a2420" }, tall: 1.75 }),
  seat("townsman", -1.5, 4.13, "listen", { coat: INK, hair: "#1c1814", tall: 1.75 }),
  seat("teamster-tunic", 2.06, 3.98, "talk", { eye: [1.36, 4.16], coat: RUST, hair: "#1c1814", tall: 1.8 }),
  seat("townsman", -5.56, 3.07, "listen", { coat: SMOKE, hair: "#8a857c", tall: 1.75 }),
  seat("teamster", -3.21, 4.71, "listen", { coat: SMOKE, hair: "#4a3a2a", tall: 1.76 }),
  seat("patron-hooded-b", 1.72, 5.21, "listen", { tall: 1.74 }),
  seat("caravan-guard-a", -5.55, 1.35, "listen", { tall: 1.81 }),
]

export const AUCTION_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "auction", materials: MATERIALS },
  harvestFair: { ...FINISH, as: { ...FINISH.as, laneStone: "hallStone", aucFar: "hallFar", aucFloor: "hallFlags", aucPave: "laneFlags" } },
  wyrmCompany: HOUSE,
  // Bodies of one or two pieces, so a full hall can be drawn.
  crowdFigures: [
    { id: "townsman", height: 1.75, kinds: ["merchant", "traveler", "porter"], mirrored: false },
    { id: "teamster-tunic", height: 1.77, kinds: ["traveler", "packer", "pilgrim"], mirrored: false },
    { id: "teamster", height: 1.78, kinds: ["pilgrim", "merchant", "porter"], mirrored: false },
    { id: "merchant", height: 1.73, kinds: ["merchant", "packer"], mirrored: false },
    { id: "townswoman", height: 1.64, kinds: ["woman"], mirrored: false },
  ],
  params: { ...PARAMS, isobox: "-11,-8,11,11", isowhole: "1", isohaze: "0.35", isolight: "1.6", isofill: "0.14", figenv: "0.95", figrim: "9fd4dc,0.42" },
  open: "room",
  shots: { play: { iso: "-9,15,16,38", isoat: "0,0.5,1" } },
  atmosphere: {
    sun: { direction: [0.1, 1, 0.1], color: "#7fb8c0", intensity: 0 },
    hemisphere: { sky: "#4c7a84", ground: "#1c1610", intensity: 0.2 },
    sky: { horizon: "#1a2426", mid: "#121a1c", zenith: "#0a0e10", gain: 0.4, clouds: 0, stars: 0, moon: 0 },
    fog: { density: 0.046, color: "#16363c", start: 6, ground: { density: 0.2, level: 0, height: 2.7, color: "#234a50", start: 6, wisp: 0.9 } },
    lights: [],
    environment: 0.07,
    exposure: 1.42,
    grade: "neutral",
    wind: 0,
    post: { contrast: 0.34, saturation: 1.05, vignette: 0.4, bloomThreshold: 1.2, bloomStrength: 0.26 },
  } as Look["atmosphere"],
}
