// The Blackthorns' wine cellar as Opus 5.6 builds it, to answer the adventure's own painting of it: a long rough vault, its
// ribs lit gold from the candles on them, bottles standing in every niche and casks down both sides. The set keeps its plan,
// its marks, its cameras and every solid. Shapes: packages/stage/src/builders/blackthorn-cellar.ts. Every texture is one the
// shelf already had.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import type { Made } from "./made"
import { HALL_LOOK, HOUSE_MATERIALS } from "./blackthorn-house"
import { named, own, place } from "./high-road"

type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const image = (name: string, more: Spec = {}) => ({ type: "image", map: `${T}${name}.webp`, shade: true, ...more }) as MaterialSpec
const goods = (tint: string, roughness: number, more: Spec = {}) => image("fair-linen", { floor: false, size: [0.5, 0.5], tint, roughness, ...more })
const rock = (more: Spec) => image("wood-rock", { normal: `${T}wood-rock-normal.webp`, footstep: "stone", ...more })
const taken = ["wyrmFlame", "wyrmGoods", "wyrmGlaze", "wyrmPewter"]

export const CELLAR_MATERIALS: Record<string, MaterialSpec> = {
  ...Object.fromEntries(taken.map((name) => [name, HOUSE_MATERIALS[name]])),
  wyrmWax: image("serpent-wax", { floor: false, size: [0.3, 0.3], tint: "#d8c884", roughness: 0.5, glow: 0.09 }),
  bcUnder: { type: "plain", color: "#17120e", roughness: 1 },
  // Stone: the vault's, the ribs', the blocks', and the wet flags.
  bcRock: rock({ floor: false, size: [2.6, 2.6], relief: 1.8, roughness: 0.86 }),
  bcRib: rock({ floor: false, size: [1.7, 1.7], relief: 1.5, roughness: 0.72 }),
  bcBlock: rock({ floor: false, size: [1.5, 1.5], relief: 1.6, roughness: 0.8 }),
  bcJoint: rock({ size: [1.4, 1.4], relief: 1.4, roughness: 0.95 }),
  bcFlag: image("quay-slab", { normal: `${T}quay-slab-normal.webp`, relief: 1.1, size: [1.7, 1.7], roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.3, polish: 0.85, footstep: "stone" }),
  // Oak and iron.
  wyrmPlanks: image("wyrm-planks", { floor: false, normal: `${T}wyrm-planks-normal.webp`, roughnessMap: `${T}wyrm-planks-arm.webp`, aoMap: `${T}wyrm-planks-arm.webp`, size: [1, 2.3], relief: 1.5, tint: "#d2c8b6", roughness: 0.66 }),
  wyrmIron: goods("#4a3c2c", 0.46, { metalness: 0.6 }),
  bcHoop: image("bk-patina", { floor: false, normal: `${T}bk-patina-normal.webp`, relief: 0.8, size: [0.6, 0.6], tint: "#8d9cac", metalness: 0.6, roughness: 0.36 }),
  bcBrass: goods("#c89a58", 0.4, { metalness: 0.8, mirrored: false }),
  // Glass, paper, foil and clay.
  bcGlass: goods("#ffffff", 0.1, { shadow: false, mirrored: false, clearcoat: 1, clearcoatRoughness: 0.04 }),
  bcGoods: goods("#ffffff", 0.82, { double: true, shadow: false, mirrored: false }),
  bcFoil: goods("#ffffff", 0.3, { metalness: 0.45, shadow: false, mirrored: false }),
  bcClay: goods("#ffffff", 0.34, { mirrored: false, clearcoat: 0.4, clearcoatRoughness: 0.25 }),
  bcCrystal: { type: "glass", color: "#e8dcc8", opacity: 0.28, roughness: 0.06 },
  bcRope: image("fair-linen", { floor: false, map: `${T}rope-hemp.jpg`, size: [0.2, 0.2], roughness: 0.95 }),
  bcSky: image("bk-night", { floor: false, shadow: false, tint: "#a8b6bc", roughness: 0.4, glow: 1.9 }),
  wyrmHalo: { type: "fire", color: "#ffa648", intensity: 0.46, form: "halo" },
  bcGlow: { type: "fire", color: "#ff9228", intensity: 0.22, form: "halo" },
  bcShaft: { type: "glow", color: "#b8c4c8", opacity: 0.018 },
}

const CANDLE = "#ffd8a8"
const EMBER = "#ffb657"
const lamp = (at: number[], intensity: number, distance: number, color = CANDLE) => ({ at, color, intensity, distance, decay: 1.5 })
const RIBS = [-6.29, -11.01]
const ROOM = {
  box: [-5, -0.6, -23.4, 5, 6.8, 4],
  ambient: 0.5,
  fill: 0,
  exposure: 1,
  spots: [
    // The two wheels of candles, down on the flags and whoever stands there.
    { at: [0, 4.6, -7.4], target: [0, 0, -8.4], color: CANDLE, intensity: 40, distance: 13, angle: 74, penumbra: 1, decay: 1.4, castShadow: true, shadowSize: 1024, shadowIntensity: 0.85 },
    { at: [0, 4.6, -15.4], target: [0, 0, -15.9], color: CANDLE, intensity: 30, distance: 13, angle: 74, penumbra: 1, decay: 1.4, castShadow: true, shadowSize: 1024, shadowIntensity: 0.85 },
    // The bank of lights in the great arch, which lays a path of gold down the wet flags.
    { at: [0.1, 3, -21.4], target: [0, 0, -9.5], color: "#ffa544", intensity: 12, distance: 24, angle: 38, penumbra: 1, decay: 1.1, castShadow: true, shadowSize: 1024, shadowIntensity: 0.9 },
  ],
  lights: [...RIBS.flatMap((zed) => [-1, 1].map((side) => lamp([side * 2.55, 2.85, zed], 8, 4.1, EMBER))), lamp([0, 3.5, -15.73], 9, 5.5, EMBER), lamp([0.2, 3.3, -22.1], 30, 5, EMBER)],
  probe: { intensity: 0.8, reflections: true },
}
export function dressCellar(set: LookSet) {
  const parts = named(set)
  const out: Part[] = []
  const put = (type: string, id: string, more: Spec = {}) => void out.push({ type, id, ...more } as unknown as Part)
  const zero = { at: [0, 0, 0] }
  for (const part of parts) {
    const at = (part.at ?? [0, 0, 0]) as number[]
    const keep = (type: string, more: Spec = {}) => void out.push({ type, ...place(part), as: own(part), ...more } as unknown as Part)
    if (part.type === "wineRack") { keep(part.width === 2.6 ? "bcRack" : "bcShelves", { width: part.width, ...(part.width === 2.6 ? { height: part.height } : {}) }); continue }
    if (part.type === "cask") { keep("bcCasks", { r: part.r, length: part.length, count: part.count, tiers: part.tiers }); continue }
    if (part.type === "chandelier") { put("bcWheel", part.id as string, { at: [0, 0, at[2]], ring: 3.95, top: 6.28 }); continue }
    if (part.type === "candleStand") { keep("bcStand"); continue }
    // The two by the door light the cellar, not the stair behind it.
    if (part.type === "torch") { keep("bcTorch", at[2] > -0.1 ? { yaw: 180 } : {}); continue }
    if (part.type === "table") { keep("bcTable", { length: part.length, width: part.width, height: part.height }); continue }
    // The set's own candles and bottles are set out again below.
    if (part.type === "cylinder" || part.type === "vault") continue
    if (part.type === "box") {
      const size = part.size as number[]
      // The floor's own slab and the steps drop out of sight and stay what is stood on.
      if (size[0] === 9.6 || part.material === "cellarStep") { out.push({ ...part, at: [at[0], at[1] - 0.035, at[2]], material: "bcUnder" } as Part); continue }
    }
    keep("woodHeld")
  }
  put("bcVault", "cellar-vault", { ...zero, sky: [[63, -9.8], [117, -9.8], [98, -13.6]] })
  put("bcSconces", "cellar-sconces", zero)
  put("bcNorth", "cellar-north", zero)
  put("bcSouth", "cellar-south", { ...zero, width: 1.5, height: 2.5 })
  const rows = [-4.2, -8.6, -13, -17.2]
  const dark = [...rows.flatMap((zed) => [-1, 1].map((side) => [side * 2.76, zed, 0.5, 1.45, 0.75])), [1.4, -18.8, 0.5, 0.25, 0.6]]
  const warm = [[-1.6, -6, 0.8], [1.7, -11.2, 0.8], [-1.5, -15.6, 0.8], [1.6, -19.4, 0.8], [0, -7.4, 2.2], [0, -15.4, 2.2], [2.2, -21.2, 1.6]]
  put("bcFlags", "cellar-floor", { ...zero, x0: -4.78, x1: 4.78, z0: -22.5, z1: 0.1, dark, warm })
  put("bcLeavings", "cellar-leavings", { ...zero, spots: [[-1.8, -5.0, 3, 3, 2], [-1.75, -3.4, 4, 3, 2], [-1.75, -7.3, 6, 4, 2], [-1.75, -8.4, 5, 2, 2], [-1.75, -9.6, 5, 3, 2], [1.75, -8.2, 4, 3, 2], [1.75, -9.4, 5, 2, 2], [1.75, -12.6, 4, 2, 2], [-1.75, -12.4, 5, 2, 2], [-1.75, -16.6, 5, 2, 2], [1.75, -16.6, 5, 2, 2], [-1.75, -6.3, 5, 5, 2], [1.32, -5.6, 2, 2, 7], [1.75, -11.2, 5, 3, 2], [-1.75, -10.7, 3, 3, 1], [-1.7, -15.3, 5, 4, 2], [1.8, -15.2, 3, 3, 0], [1.75, -19.7, 3, 0, 0], [-1.8, -19.4, 4, 3, 1], [1.8, -7, 3, 2, 0]] })
  put("bkShafts", "cellar-sky", { at: [0, 0, 0], from: [[[1.7, 5.8, -9.8], 0.4], [[-1.7, 5.8, -9.8], 0.4], [[-0.5, 6.1, -13.6], 0.4]], way: [0, -1, 0.12], long: 2.6 })
  set.objects = out
  if (set.life) set.life = { ...set.life, dust: { ...(set.life.dust as Spec), count: 110, color: "#8a6a44" } } as LookSet["life"]
  set.rooms = [structuredClone(ROOM)] as unknown as LookSet["rooms"]
  const kept = new Set(["void"])
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => /^(bk|bc|bh|wyrm)/.test(name) || kept.has(name)))
}
export const CELLAR_LOOK: Look = {
  ...HALL_LOOK,
  made: { place: "blackthorn-wine-cellar", materials: { ...CELLAR_MATERIALS, bkShaft: CELLAR_MATERIALS.bcShaft } },
  params: { ...HALL_LOOK.params, isobox: "-4.4,-22.6,4.4,1", figenv: "0.8", figrim: "ffb870,0.24" },
  shots: { wide: { iso: "4,9,13,52", isoat: "0,-11,1.6" } },
  atmosphere: { ...HALL_LOOK.atmosphere, hemisphere: { sky: "#7898c8", ground: "#46506a", intensity: 3 }, fog: { density: 0.022, color: "#2b2524", start: 8 }, environment: 0.03 },
}
export const CELLAR: Made = { dress: dressCellar }
