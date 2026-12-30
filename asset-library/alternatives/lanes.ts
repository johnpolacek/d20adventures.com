// The old lanes of Kordavos as Opus 5.6 builds them: the drowned waterfront by Silverhand's door, and the crooked streets
// behind it. Rough stone, black oak and slate under rain, wet setts throwing back what little light there is. The pictures
// it answers to are the adventure's own. It stands on each set's own marks and solids. Shapes:
// packages/stage/src/builders/lanes.ts, with the river quay's stone. Surfaces: harvest-fair-surfaces.ts.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import type { Made } from "./made"
import { FAIR_MATERIALS, FINISH } from "./harvest-fair-look"
import { named, own, place, ROAD_MATERIALS } from "./high-road"
import { QUAY_MATERIALS } from "./quayside"

type P2 = [number, number]
type P3 = [number, number, number]
type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const only = (from: Record<string, MaterialSpec>, names: string[]) => Object.fromEntries(names.map((n) => [n, from[n]]))
const slab = (tint: string, more: Spec = {}) => ({ type: "image", map: `${T}quay-slab.webp`, normal: `${T}quay-slab-normal.webp`, relief: 1.4, size: [1.3, 1.3], tint, roughness: 0.8, shade: true, ...more }) as MaterialSpec
const tinted = (name: string, tint: string, more: Spec = {}) => ({ ...QUAY_MATERIALS[name], tint, ...more }) as MaterialSpec

export const LANE_MATERIALS: Record<string, MaterialSpec> = {
  ...only(FAIR_MATERIALS, ["fairGlass", "fairWicker", "fairPot", "fairProduce", "fairDrape", "fairGold", "fairPewter", "fairVoid", "fairBoards", "fairTimberWarm", "fairIron", "fairRope", "fairStraw", "fairTiles", "fairCanvas"]),
  fairPlaster: { ...FAIR_MATERIALS.fairPlaster, tint: "#a9a59b" } as MaterialSpec,
  fairTimber: { ...FAIR_MATERIALS.fairTimber, tint: "#3d352f", roughness: 0.7 } as MaterialSpec,
  ...only(QUAY_MATERIALS, ["quayIron", "quayRope", "quayNet", "quayHorn", "quayFlame", "quayThorn", "quayDirt", "quayShield", "quayWax", "quayLit", "quaySpar"]),
  ...only(ROAD_MATERIALS, ["wyrmPlanks", "wyrmHewn", "wyrmIron", "roadRope", "roadCloth"]),
  quayStone: tinted("quayStone", "#8c9190", { roughness: 0.62 }),
  quayAshlar: tinted("quayAshlar", "#7f8584"),
  quayFlag: tinted("quayFlag", "#868b8a", { roughness: 0.5 }),
  quayOak: tinted("quayOak", "#6e6458"),
  quayPlank: tinted("quayPlank", "#8f8270", { roughness: 0.6 }),
  quayBoard: tinted("quayBoard", "#b5aa9a"),
  quayHull: tinted("quayHull", "#8a7256"),
  quayTar: tinted("quayTar", "#5f554a"),
  quayBand: tinted("quayBand", "#7d6248"),
  quayPaint: tinted("quayPaint", "#7f6a54"),
  quaySack: tinted("quaySack", "#a79c86"),
  // Old rubble, stained by smoke and rain, and the same laid flat for walls nobody walks up to.
  laneStone: slab("#93918a"),
  laneAshlar: { type: "image", map: `${T}quay-ashlar.webp`, normal: `${T}quay-ashlar-normal.webp`, relief: 1.4, size: [2.4, 2.4], tint: "#85837c", roughness: 0.84, shade: true } as MaterialSpec,
  laneFlag: slab("#7d7d79", { roughness: 0.42, footstep: "stone" }),
  laneMarkStone: { type: "image", map: `${T}lane-mark.webp`, normal: `${T}lane-mark-normal.webp`, relief: 1, size: [1, 1], tint: "#f4efe2", roughness: 0.66, shade: true, footstep: "stone" } as MaterialSpec,
  laneSlab: slab("#7f8786", { size: [1.1, 1.1], relief: 0.9, roughness: 0.34, footstep: "stone" }),
  // The alley's flags are dirtier and duller, so the lamp at its end is what lights them.
  // Before the hideout, black with wet.
  laneBroken: slab("#3b4345", { size: [1.1, 1.1], relief: 1.4, roughness: 0.27, footstep: "stone" }),
  laneAlley: slab("#7a766b", { size: [1.1, 1.1], relief: 1.3, roughness: 0.4, footstep: "stone" }),
  laneSlate: slab("#6b7278", { size: [0.9, 0.9], relief: 0.9, roughness: 0.42 }),
  // Door iron close to the eye, pitted with rust.
  laneStrap: { type: "image", floor: false, map: `${T}cell-iron.webp`, normal: `${T}cell-iron-normal.webp`, relief: 0.45, size: [0.6, 0.6], tint: "#5c5450", roughness: 0.46, metalness: 0.15, shade: true } as MaterialSpec,
  laneShaft: { type: "plain", color: "#7a5230", roughness: 0.55 },
  // Slates close to the eye, whose own thickness draws them.
  laneHung: slab("#3f4b55", { size: [1.9, 1.9], relief: 0.5, roughness: 0.34 }),
  laneGround: { ...FAIR_MATERIALS.ground, tint: "#ffffff" } as MaterialSpec,
  laneGrit: { type: "image", map: `${T}quay-slab.webp`, normal: `${T}quay-slab-normal.webp`, relief: 2.2, size: [0.5, 0.5], tint: "#4c4236", roughness: 0.95, shade: true } as MaterialSpec,
  laneWet: { type: "image", map: `${T}quay-slab.webp`, normal: `${T}quay-slab-normal.webp`, relief: 1.1, size: [0.7, 0.7], tint: "#2f3332", roughness: 0.36, shade: true } as MaterialSpec,
  laneMist: { type: "mist", color: "#8ccad0", opacity: 0.3 } as MaterialSpec,
  water: { type: "water", color: "#0b1a1e", reflect: 0.8, ripple: 0.45, flow: [1, 0], mirror: 0.4, glint: 0.1 } as MaterialSpec,
  laneBelfry: { type: "plain", color: "#000000", roughness: 1, emissive: "#e8923f", emissiveIntensity: 1 },
  // A church window's small panes by night, and the ones with nothing lit behind them.
  laneGlassAmber: { type: "plain", color: "#000000", roughness: 1, emissive: "#c9803f", emissiveIntensity: 0.95 },
  laneGlassGold: { type: "plain", color: "#000000", roughness: 1, emissive: "#e6bd78", emissiveIntensity: 1.1 },
  laneGlassRose: { type: "plain", color: "#000000", roughness: 1, emissive: "#b8776a", emissiveIntensity: 0.9 },
  laneGlassBlue: { type: "plain", color: "#0a1418", roughness: 0.4, emissive: "#6fa3a6", emissiveIntensity: 0.8 },
  laneGlassPale: { type: "plain", color: "#000000", roughness: 1, emissive: "#d6d2b4", emissiveIntensity: 0.95 },
  laneGlassDark: { type: "plain", color: "#0a1114", roughness: 0.4 },
  laneWrought: { type: "metal", color: "#1b140e", roughness: 0.55, metalness: 1 },
  laneTwig: { type: "plain", color: "#4a3526", roughness: 0.85 },
  laneRill: { type: "glass", color: "#40575c", opacity: 0.6, roughness: 0.08 },
  laneSlit: { type: "plain", color: "#000000", roughness: 1, emissive: "#d9703a", emissiveIntensity: 0.55 },
  laneLeaf: { type: "image", floor: false, map: `${T}road-tarnish.webp`, size: [0.3, 0.3], tint: "#ffffff", roughness: 0.6, shade: true, double: true } as MaterialSpec,
  laneLit: { ...FAIR_MATERIALS.fairGlass } as MaterialSpec,
  laneLamp: { type: "glass", color: "#8a5a24", opacity: 0.5, roughness: 0.2, emissive: "#ffa648", emissiveIntensity: 1.15 },
  // Panes with the flame showing through them.
  laneClear: { type: "glass", color: "#b87a34", opacity: 0.24, roughness: 0.12, emissive: "#ff9a38", emissiveIntensity: 0.5 },
  laneClearRed: { type: "glass", color: "#571207", opacity: 0.36, roughness: 0.14, emissive: "#ff3a12", emissiveIntensity: 0.26 },
  laneLampRed: { type: "glass", color: "#7a1408", opacity: 0.62, roughness: 0.2, emissive: "#ff2208", emissiveIntensity: 0.75 },
  laneHalo: { type: "fire", color: "#ff9440", intensity: 0.34, form: "halo" },
  laneHaloRed: { type: "fire", color: "#ff2a14", intensity: 0.2, form: "halo" },
  laneFlameRed: { type: "plain", color: "#000000", roughness: 1, emissive: "#ffb040", emissiveIntensity: 9 },
  lanePool: { type: "glass", color: "#0c1416", opacity: 0.74, roughness: 0.05 },
}

// How each row of houses is finished, taken from where it stands, so a street never repeats the one before it.
const SHUTTERS = ["#4d5a4c", "#5a3f38", "#46525c", "#5f5238", undefined, undefined]
const pick = <X>(list: X[], at: number[], salt: number) => list[Math.abs(Math.round(at[0] * 7.3 + at[1] * 3.7 + salt * 11)) % list.length]
const EMBLEMS = ["boot", "mug", "key", "fish", "scissors", "moon"]
const BOARDS: Record<string, string> = { signRed: "#5e2a22", signBlue: "#2f4452", signBoard: "#4a3a2a" }

// `was` leaves each street as it stood on December 28, for its dated look.
function dressLanes(set: LookSet, was = false) {
  const id = String(set.id)
  const parts = named(set)
  const shore = id === "kordavos-waterfront"
  // Where the cameras stand and look, so what is far from all of them is built plainer.
  const lower = id === "kordavos-lower-districts"
  const ambush = id === "kordavos-ambush-lanes"
  const night = id === "kordavos-night-lanes"
  const late = night && !was
  const near = (at: number[]) => (shore ? at[1] > -30 && at[1] < 6 : at[1] > -58 && at[1] < 14)
  // And what stands within reach of one is built stone by stone.
  const touched = (at: number[]) => (shore ? at[0] < 0 && at[1] < -14 : lower ? (at[1] > -4 && at[1] < 14 && Math.abs(at[0]) < 8) || (at[0] < -9 && at[0] > -22) || at[1] === -11.31 : night ? at[1] > -8 && at[1] < 14 : false)
  // The crooked streets stand taller than the shore's: some fronts are stone to the eaves, most are oak over stone.
  const masonry = (at: number[]) => !(lower && at[0] > 0) && pick([true, false, false, true, false], at, 1)
  const put = (type: string, name: string, more: Spec = {}) => set.objects.push({ type, id: name, ...more } as unknown as Part)
  set.objects = parts.flatMap((part): Part[] => {
    const at = part.at as number[]
    const held = (type = "woodHeld", more: Spec = {}, as: Spec = own(part)) => ({ type, ...place(part), as, ...more }) as unknown as Part
    if (part.type === "tenement") {
      const { w, d, ground, storey, jetty, lean, gable, front, lit, balcony, sides } = part
      // The roofs under the archers' parapet lie low, so the street and its lamps are open to them.
      // By night they stand two storeys over the lane, so the moon and the cathedral have the sky. By day no two are of a height.
      const most = ambush && at[1] < -3 && at[1] > -34 ? (at[0] < 0 && at[1] > -12 ? 1 : 2) : night ? (at[0] < 0 && at[1] > -4 ? 3 : 2) : lower && pick([true, false, false], at, 6) ? 2 : 6
      const storeys = Math.min(part.storeys as number, most)
      return [held("laneHouse", { w, d, storeys, ground, storey, jetty, lean, gable: night && at[0] < 0 ? pick([true, false], at, 7) : lower ? gable || at[0] > 0 || pick([true, false, true], at, 7) : gable, front, lit: Math.max(lit as number, late && at[0] < 0 && at[1] < -14 && at[1] > -20 ? 1 : lower ? 0.6 : ambush && at[1] < -20 ? 0.5 : night ? (at[0] > 0 && touched(at) ? 0.95 : 0.5) : 0), balcony, ...(sides === undefined ? {} : { sides }), ...(late ? { forged: true } : {}), fine: near(at) ? 2 : 1, soft: touched(at), stone: shore ? pick([true, false, true], at, 1) : front !== "passage" && masonry(at), ivy: lower && at[0] < -9 ? 0.3 : pick([0, 0.35, 0, 0.6, 0.2], at, 2), shutters: pick(SHUTTERS, at, 3), tone: pick([1, 0.86, 1.1, 0.94], at, 4) * (lower && at[0] < -9 ? 0.62 : 1) })]
    }
    if (part.type === "wallLantern") { const red = (part.materials as Spec | undefined)?.glow === "lampRed"; return [held("laneLantern", { reach: part.reach, k: red ? 1.35 : 1.1, halo: red ? 1.1 : ambush ? (was ? 2.3 : 1.5) : lower ? 1.2 : late ? 1.45 : shore && !was ? 1.4 : 1.7, ...((ambush || shore || night) && !was ? { clear: true } : {}), ...(late && (part.at as number[])[2] > -26 ? { wrought: true } : {}), ...(red ? { materials: { laneClear: "laneClearRed", laneLamp: "laneLampRed", quayFlame: "laneFlameRed", laneHalo: "laneHaloRed" } } : {}) })] }
    if (part.type === "hangingSign") return [held("laneSign", { reach: part.reach, width: part.width, height: part.height, emblem: EMBLEMS.includes(part.emblem as string) ? part.emblem : "none", colour: BOARDS[(part.materials as Spec | undefined)?.board as string] ?? "#4a3a2a", ...(late && (part.emblem === "scissors" || part.emblem === "moon") ? { carved: true, colour: "#4a3727" } : {}) })]
    if (part.type === "bollard") return [held("quayBollard", { line: true })]
    if (part.type === "barrel") return [held("quayCargo", { kind: "cask", size: part.h })]
    if (part.type === "crate") return at.length > 2 ? [held(), { type: "dockCrate", id: `top-${part.id}`, at, yaw: part.yaw, size: part.size } as unknown as Part] : [held("dockCrate", { size: part.size, stack: part.stack })]
    if (part.type === "sack") return [held("quayCargo", { kind: "sacks", size: part.size })]
    if (part.type === "skiff") return [held(), { type: "quaySkiff", id: `boat-${part.id}`, ...place(part), length: 5, beam: 1.4, load: pick(["nets", "none", "sacks"], at.length > 2 ? [at[0], at[2]] : at, 5), stripe: "#4a5a58", fine: 1 } as unknown as Part]
    if (part.type === "rock") return [held("laneScrap", { kind: "stones", size: (part.size as number) * 1.7, count: 11 })]
    if (part.type === "roundTower") return [shore ? held("laneTower", { r: part.r, h: part.height, ...(was ? {} : { cut: true }) }) : held()]
    if (part.type === "laundry") return [{ type: "laneLine", id: part.id, from: part.from, to: part.to, sag: part.sag, items: part.items, cloths: LINENS } as unknown as Part]
    if (part.type === "basket") return [held("quayCargo", { kind: "pots", size: 0.6 })]
    if (part.type === "cart") return [held("roadWagon", { length: 2.1, width: 1.1, load: "wool" })]
    if (part.type === "stall") return [held(), { type: "quayTent", id: `awning-${part.id}`, at, yaw: part.yaw, w: part.w, d: part.d, h: 2.15, rise: 0.5, cloth: at[1] > 0 ? "#4f5a3c" : "#7a4630" } as unknown as Part, { type: "quayCargo", id: `wares-${part.id}`, at, yaw: part.yaw, kind: "pots", size: 0.9 } as unknown as Part]
    if (part.type === "panel") return [part.material === "signDagger" ? ({ type: "laneMark", id: part.id, at: [at[0], 0.016, at[2]], yaw: 90, size: 1.34 } as unknown as Part) : ({ type: "laneSerpent", id: part.id, at, yaw: part.yaw, size: 0.62 } as unknown as Part)]
    if (part.type === "boards") return []
    if (part.type === "box") {
      const stuff = String(part.material)
      if (/^(ground|cobbles|flags|paving)$/.test(stuff)) return [{ ...part, material: "laneGround" } as Part]
      if (stuff === "harbour") return [{ ...part, material: "water" } as Part]
      if (shore) {
        const [x, , z] = at
        // The two low stores at the quay's ends.
        if (stuff === "stone") return [held(), { type: "laneHouse", id: `store-${part.id}`, at: [x, z], w: (part.size as number[])[0], d: 3, ground: 2.9, storeys: 1, storey: (part.size as number[])[1] - 2.9, jetty: 0, front: "plain", lit: 0, gable: false, stone: true, fine: 1, tone: 0.85 } as unknown as Part]
        // The hideout's own block keeps what it stops. Its trim and its roof are the new front's.
        return part.solid ? [held()] : []
      }
      if (stuff === "gutter") return []
      // The two stores the archers hold, and everything pinned to their fronts.
      if (ambush && stuff === "stone" && part.solid) return [held(), { type: "laneBastion", id: `store-${part.id}`, at: [at[0], at[at.length - 1]], w: 6, d: 8, h: 12, flip: at[0] > 0, yaw: at[0] < 0 ? 90 : -90, ...(was ? {} : { hung: true }) } as unknown as Part]
      if (ambush && /^(stoneTrim|door|windowDark)$/.test(stuff)) return []
      if (stuff === "crateDark") return [held("dockCrate", { size: 0.55 })]
      // The gate that ends the alley, with dark boards past its edges, where a line of sky showed.
      if (stuff === "door" && lower && at[0] < -30) return [{ ...part, material: "quayOak" } as Part, { type: "box", id: "gate-back", at: [at[0] - 0.2, 0, at[at.length - 1]], size: [0.08, 2.88, 4.8], material: "quayOak" } as unknown as Part]
      if (stuff === "door" || stuff === "iron") return [{ ...part, material: stuff === "door" ? "quayOak" : "quayIron" } as Part]
      return [part]
    }
    if (part.type === "wall") return [held()]
    // The two arrows the archers have already loosed: one through the planks of the store's door, one in a shop's post.
    if (part.type === "beam" && ambush && !was) return part.material === "fletching" ? [] : [((part.from as number[])[0] < 0 ? { type: "laneArrow", id: part.id, from: [-3.262, 1.43, -1.46], to: [-2.92, 2.02, -1.97] } : { type: "laneArrow", id: part.id, from: [3.02, 2.28, -16.21], to: [2.5, 2.63, -16.08], face: [-1, 0, 0] }) as unknown as Part]
    // A sheet of mist across the street would end in a line on the stones. The bank over the water runs on past the houses.
    if (part.type === "mist" && shore) return at[at.length - 1] > -20 ? [] : [{ ...part, width: 90, ...(was ? {} : { materials: { mist: "laneMist" } }) } as Part]
    return [part]
  })
  if (shore) dressShore(put, was)
  else dressStreets(put, set, { lower, ambush, was })
  const behind = set as unknown as { backdrops?: unknown[] }
  behind.backdrops = []
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => name in LANE_MATERIALS || (set.objects as Part[]).some((p) => JSON.stringify(p).includes(`"${name}"`))))
}

function dressShore(put: (type: string, name: string, more?: Spec) => void, was: boolean) {
  put("laneHideout", "hideout-front", { at: [8.2, -22.5], yaw: -90, broken: 3.5, upper: [-1.9, 1.2, 4.5], ...(was ? {} : { roots: true }) })
  // Past its fallen corner, an old tower out in the harbour.
  put("laneTower", "harbour-tower", { at: [15.7, -4, -43.2], yaw: 30, r: 2.4, h: 17.1, staffs: 5, tone: 0.34, ...(was ? {} : { cut: true }) })
  // Fog lies along the quay between it and the house.
  put("mist", "quay-mist", { at: [10, 0, -33.4], yaw: 90, width: 11, height: 4.4, layers: 4, spacing: 4.2, materials: { mist: "laneMist" } })
  // The quay's edge over the water, and big flags along the houses' feet.
  const along = { at: [0, -36.98], yaw: -90 }
  put("quayWall", "quay-wall", { ...along, edge: [[0, -300], [0, 300]], from: 30, to: -30, water: -3.5, fine: 2 })
  put("quayWall", "quay-wall-west", { ...along, edge: [[0, -300], [0, 300]], from: 150, to: 30, water: -3.5, fine: 0 })
  put("quayWall", "quay-wall-east", { ...along, edge: [[0, -300], [0, 300]], from: -30, to: -150, water: -3.5, fine: 0 })
  for (const e of [-1, 1]) put("laneKerb", `kerb-${e}`, { at: [e * 4.18, e > 0 ? 2 : -5.8], yaw: e > 0 ? -90 : 90, length: e > 0 ? 35 : 47, deep: 0.62, ...(e > 0 ? { materials: { laneFlag: "laneBroken" } } : {}) })
  put("laneRunnel", "runnel", { from: [0.2, 18], to: [-0.3, -29.5], wide: 0.3, ...(was ? {} : { full: true, materials: { lanePool: "laneRill" } }) })
  // The rain stands in the setts before the door, and takes the red of its lamp.
  // Boards and stones heaped against the dead wall opposite the door, and what has grown over them.
  put("laneScrap", "boards-a", { at: [-3.35, -23.2], yaw: 78, kind: "scrap", size: 0.95, count: 16 })
  put("laneScrap", "boards-b", { at: [-5.4, -30.6], yaw: 20, kind: "scrap", size: 1.2, count: 15 })
  put("laneScrap", "stones-a", { at: [-3.5, -25.2], kind: "stones", size: 0.75, count: 14 })
  put("laneScrap", "stones-b", { at: [3.75, -24.4], kind: "stones", size: 0.45, count: 8 })
  for (const [i, x, z, k] of [[0, -3.6, -24.3, 0.9], [1, -3.2, -29.4, 1.1], [2, 3.8, -25.4, 0.75], [3, -4.3, -31, 1.2]]) put("laneScrap", `bush-${i}`, { at: [x, z], yaw: i * 70, kind: "twigs", size: k })
  for (const [i, x, z, yaw, k] of [[0, 3.95, -24.1, 90, 1.3], [1, 3.95, -26, 90, 1.2], [2, 3.95, -17.4, 90, 1.1], [3, -3.95, -21.5, 90, 1.5], [4, -3.9, -25.6, 90, 1.4], [5, -3.95, -12, 90, 1.2], [6, 3.95, -6.4, 90, 1], [7, -2.8, -28.8, 20, 1]]) put("laneScrap", `weeds-${i}`, { at: [x, z], yaw, kind: "weeds", size: k, count: 90 })
  for (const [i, x, z, w, d] of [[0, -0.7, -20.1, 2.2, 1.3], [1, 1.5, -19.3, 2.2, 1.1], [2, 0.9, -21.7, 2.3, 1.2], [3, 2.7, -20.7, 0.9, 0.6], [4, -1.6, -22.8, 1.3, 0.8], [5, 1.9, -25.6, 2, 1.1], [6, -0.4, -13.2, 1.8, 0.9]]) put("lanePool", `pool-${i}`, { at: [x, 0, z], yaw: (i * 53) % 90, w, d })
  for (const [i, x, z, k] of [[0, 3.6, -19.1, 0.3], [1, -1.9, -19.4, 0.3], [2, 3.2, -18.3, 0.42]]) put("laneScrap", `rubble-${i}`, { at: [x, z], yaw: i * 50, kind: "stones", size: k, count: 9 })
  put("quayCargo", "coil", { kind: "coil", size: 0.9, at: [2.7, -34.8] })
  put("quayCargo", "nets", { kind: "nets", size: 1.1, at: [-7.4, -34.6] })
  put("quayCargo", "drift", { kind: "planks", size: 1.1, at: [6.6, -34.9], yaw: 8 })
}

const LINENS = ["#8f8a7e", "#7d786c", "#6b3a30", "#46525e", "#6e6552"]
// What the crooked streets share: a runnel, worn flags along the fronts, weeds and stones in the corners, torn cloths, the
// roofs behind the roofs, and the cathedral over all of it.
function dressStreets(put: (type: string, name: string, more?: Spec) => void, set: LookSet, { lower, ambush, was }: { lower: boolean; ambush: boolean; was: boolean }) {
  const edge = lower ? 3.4 : 3.2
  const night = !lower && !ambush
  const alleys: [number, number, number][] = lower ? [[-1, -7.5, 1.7]] : [[-1, -22, 1.9], [1, -22, 1.9], [1, -6, 1.6]]
  put("laneRunnel", "runnel", { from: [0.15, 20], to: [-0.1, -76], wide: 0.32, ...(night && !was ? { running: true } : {}) })
  // Flags along each side, broken where an alley comes in.
  for (const e of [-1, 1]) {
    const cuts = alleys.filter(([side]) => side === e).map(([, z, half]) => [z + half, z - half]).sort((a, b) => b[0] - a[0])
    let from = 19.5
    for (const [a, b] of [...cuts, [-74, -74]]) { if (from - a > 1) put("laneKerb", `kerb-${e}-${Math.round(from)}`, { at: [e * edge, (from + a) / 2], yaw: e > 0 ? -90 : 90, length: from - a, deep: 0.6 }); from = b }
  }
  for (let i = 0; i < 26; i++) {
    const e = i % 2 ? 1 : -1
    const z = 13 - i * 2.7 - ((i * 7) % 5) * 0.3
    if (alleys.some(([side, at, half]) => side === e && Math.abs(z - at) < half + 0.4)) continue
    put("laneScrap", `weeds-${i}`, { at: [e * (edge - 0.22), z], yaw: 90, kind: "weeds", size: 0.7 + ((i * 3) % 4) * 0.2, count: 50 })
  }
  const heaps: [string, number, number, number, number][] = lower ? [["stones", -3, -13.4, 0, 0.45], ["scrap", 2.9, -28.8, 85, 0.6], ["twigs", -3.05, -25.2, 0, 0.8], ["stones", -11.2, -6.2, 0, 0.5], ["twigs", -22.8, -8.6, 40, 0.8], ["scrap", -26.4, -6.4, 10, 0.7]] : [["stones", 2.75, -14.4, 0, 0.5], ["twigs", -2.85, 3.9, 0, 0.9], ["twigs", 2.8, -19.4, 30, 1], ["scrap", -2.7, -27.6, 88, 0.6], ["stones", -2.8, -35, 0, 0.5], ["twigs", 2.8, 5.6, 60, 0.8], ["scrap", 12.4, -7, 4, 0.7]]
  for (const [i, [kind, x, z, yaw, size]] of heaps.entries()) put("laneScrap", `heap-${i}`, { at: [x, z], yaw, kind, size })
  // Cloths on poles over the way.
  const cloths: [number, number, number, number, string][] = lower ? [[-1, 9.4, 5.6, 2.6, "#7a1f1a"], [1, 1.2, 5.4, 2, "#6a2420"], [-1, -14.4, 5, 1.8, "#7a1f1a"], [1, -21, 5.6, 2.2, "#3d4a52"], [-1, -30.6, 5.4, 2.4, "#7a1f1a"], [1, -36, 5.2, 2, "#6a2420"]] : [[-1, 2.8, 5.4, 1.9, "#4a2320"], [1, -17, 5.2, 1.8, "#3a444a"], [-1, -33, 5.4, 2, "#4a2320"]]
  for (const [i, [e, z, h, long, tone]] of cloths.entries()) put("laneCloth", `cloth-${i}`, { at: [e * (edge - 0.28), h, z], yaw: e > 0 ? -90 : 90, w: 0.95, h: long, tone, torn: 0.35 + ((i * 3) % 4) * 0.15 })
  // Roofs beyond the ones that line the street: low detail, and only their upper storeys are ever seen.
  const rows = ambush ? [[15.4, 0], [24.6, 3], [34.6, 1], [45.6, 4]] : [[17.6, 2]]
  for (const e of [-1, 1]) for (const [x, salt] of rows) for (let i = 0; i < (ambush ? 13 : 7); i++) {
    const z = (ambush ? 4 : -34) - i * 8.6 - ((i * 5 + salt) % 4)
    if (z > -36 && x < 27) { if (!ambush || (z > -29 && x < 24)) continue }
    put("laneHouse", `behind-${e}-${x}-${i}`, { at: [e * (x + ((i * 3 + salt) % 3)), z], yaw: e > 0 ? -90 : 90, w: 6.4 + ((i + salt) % 3), d: 8, storeys: 3 + ((i * 2 + salt) % 3), ground: 3, storey: 2.6, jetty: 0.1, front: "plain", lit: ambush ? 0.22 : 0.1, fine: ambush && x < 20 && z > -40 ? 1 : 0, stone: ambush && (i + salt) % 3 !== 1, gable: (i + salt) % 3 > 0, tone: ambush ? 0.5 : 0.8 })
  }
  for (const [i, x, z, s] of [[0, -9.5, -92, 4], [1, 9, -96, 5], [2, -20, -104, 5], [3, 21, -108, 4], [4, 0, -106, 5]]) put("laneHouse", `end-${i}`, { at: [x, z], yaw: i * 13 - 20, w: 9, d: 9, storeys: s, ground: 3, storey: 2.8, jetty: 0.1, front: "plain", lit: 0.12, fine: 0, tone: 0.8 })
  if (lower) {
    // Old flags down the alley, wide and uneven, with dirt and grass between them, laid round the marked stone.
    put("laneSlabs", "alley", { areas: [[-30, -9.1, -3.7, -5.9]], size: 0.5, lift: 0.02, worn: true, round: [-15.25, -6.95, 0.66], materials: { laneSlab: "laneAlley" } })
    // One house stands right across the way on an arch, and the crowd goes under it.
    put("laneHouse", "bridge", { at: [0, -37.4], w: 8.7, d: 4.8, storeys: 2, ground: 3.5, storey: 2.6, jetty: 0.22, front: "passage", span: 6.8, gable: false, lit: 0.7, fine: 1, tone: 0.45 })
    // Trade at the mouth of the street: boards on iron arms, casks by the wall, a red cloth, and lamps.
    for (const [i, x, y, z, reach, width, height, emblem, colour] of [[0, -3.24, 3.42, 9.2, 1.15, 0.95, 0.72, "mug", "#33251a"], [1, -3.24, 3.3, 3.9, 1.05, 0.7, 0.85, "key", "#2c2a22"], [2, -3.24, 3.1, -3.6, 1, 0.75, 0.6, "scissors", "#3a2a1c"], [3, 3.24, 3.35, 7.6, 1, 0.8, 0.62, "fish", "#26323a"], [4, 3.24, 3.2, -8.8, 1, 0.7, 0.7, "boot", "#3a2420"]] as [number, number, number, number, number, number, number, string, string][]) put("laneSign", `trade-${i}`, { at: [x, y, z], yaw: x < 0 ? 90 : -90, reach, width, height, emblem, colour })
    for (const [i, [kind, x, z, size]] of ([["cask", -2.95, 8.2, 0.85], ["cask", -2.9, 7.45, 0.7], ["crates", -2.92, 5.2, 0.55], ["sacks", -2.95, 4.4, 0.6], ["cask", 2.95, 3.1, 0.8], ["crates", 2.92, -1.4, 0.55], ["cask", -2.95, -1.7, 0.8], ["pots", 2.9, 9.4, 0.6]] as [string, number, number, number][]).entries()) put("quayCargo", `trade-goods-${i}`, { at: [x, z], yaw: i * 40, kind, size })
    put("laneSpires", "spire-near", { at: [-11, -118], yaw: 6, w: 5.4, h: 25, spire: 21, twin: false, lit: false })
    put("laneSpires", "spire-far", { at: [8, -140], yaw: -8, w: 6.4, h: 30, spire: 24, twin: false, lit: false })
  } else {
    put("laneSpires", "cathedral", { at: ambush ? [-15, -128] : [-2.7, -84], yaw: 5, w: ambush ? 12 : 11.5, h: ambush ? 34 : 30, spire: ambush ? 22 : 21, lit: !ambush, ...(ambush || was ? {} : { glazed: true, tone: 1.15 }) })
    // Fog stands in the bottom of the street, before the great church.
    if (!ambush && !was) put("mist", "church-mist", { at: [0, 0, -70], width: 60, height: 17, layers: 3, spacing: 3, materials: { mist: "laneMist" } })
    // Lamps on lines across the bottom of the street, for whoever has business there so late.
    if (ambush) for (const [i, z, h, n] of [[0, -15, 5.2, 1], [1, -23.6, 4.6, 2], [2, -30.4, 5.4, 1], [3, -36.8, 4.4, 2], [4, -43.4, 5.2, 2], [5, -50.6, 4.6, 2], [6, -58.2, 5.4, 2], [7, -66, 4.8, 2]]) put("laneString", `lamps-${i}`, { from: [-2.9, h + 0.5, z], to: [2.9, h + 0.2, z - 1 + (i % 3)], lamps: n + 1 + (i % 2), halo: was ? 2.3 : 1.25 })
    // Fog lies in banks between the rows of roofs.
    if (ambush) for (const [i, z, h, w] of [[0, -31, 6.5, 80], [1, -55, 7, 110], [2, -88, 8, 150]]) put("mist", `bank-${i}`, { at: [0, h, z], width: w, height: 13, layers: 3, spacing: 6, materials: { mist: "laneMist" } })
    if (night && !was) for (const [i, y, z, w, h] of [[0, 3.15, -24.4, 1.5, 3.4], [1, 0, -23.9, 1.1, 3.1]] as const) put("laneVine", `night-ivy-${i}`, { at: [y ? 2.6 : 2.94, y, z], yaw: -90, w, h, leaves: 1500, blooms: 0, green: "#4c6a44" })
    if (ambush) put("laneKeep", "keep", { at: [4, -60.4], yaw: -8, w: 11.2, h: 27.6, teeth: 7, tone: was ? 0.5 : 0.62, ...(was ? {} : { louvred: true }) })
    else put("laneTower", "watchtower", { at: [15.5, -78], r: 3.6, h: 24, staffs: 2, wall: false })
  }
  // Hearths are banked for the night, and their smoke hangs over the roofs.
  const air = set as unknown as { life?: Spec }
  if (ambush) air.life = { ...air.life, smoke: { count: 60, sources: [[-8.4, 15.4, -8], [8.2, 15, -17.6], [8, 14.4, -27], [-8, 14.6, -31], [7.6, 13.2, -39]], height: 7, span: 1.6, opacity: 0.2 } }
  if (!lower && !ambush) air.life = { ...air.life, rain: { count: 3200, span: 30, height: 15, opacity: 0.3 } }
  // The people here keep their hoods up. Nobody stands about in the lanes by night but the few the set has.
  const crowd = set.crowd as unknown as { groups: Spec[] } | undefined
  if (lower && crowd) for (const g of crowd.groups) if (g.type === "walkers") Object.assign(g, { count: 40 })
}

export const LANES: Made = { dress: (set) => dressLanes(set) }
export const LANES_DEC_28: Made = { dress: (set) => dressLanes(set, true) }

// What every one of them shares.
export { FINISH }
export const PARAMS = { isowhole: "1", isohaze: "1", isofill: "0.3", isovignette: "0.36", paint: "0", bloom: "on", figenv: "0.5" }
const lamp = (at: P3, intensity = 9, distance = 8, color = "#ffa24a") => ({ at, color, intensity, distance })

export const SHORE_DEC_28: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "lanes-dec-28", materials: LANE_MATERIALS },
  harvestFair: { ...FINISH, as: { ...FINISH.as, laneStone: "laneRender" } },
  params: { ...PARAMS, isobox: "-13,-42,14,20", isofill: "0.5", figrim: "9fd6dc,0.4" },
  shots: { play: { iso: "-16,26,6,38", isoat: "0,0,-16" } },
  atmosphere: {
    // No moon to be seen: a wall of lit mist over the water, and everything between it and the party in silhouette.
    sun: { direction: [-0.52, 0.62, -0.59], color: "#a4dbe0", intensity: 1.55, target: [0, 0, -14], distance: 220, shadow: { left: -32, right: 32, top: 40, bottom: -40, near: 120, far: 330, size: 2048 } },
    hemisphere: { sky: "#7fa9b0", ground: "#171b1d", intensity: 0.98 },
    sky: { horizon: "#a4eef2", mid: "#79d2da", zenith: "#2f7480", gain: 1.05, clouds: 0.06, stars: 0, moon: 0 },
    environment: 0.62,
    fog: { density: 0.027, color: "#6ab8c0", start: 11 },
    lights: [lamp([3.3, 2.35, -22.8], 8.5, 6, "#ff301c"), lamp([-3.6, 2.2, 11]), lamp([3.6, 2.2, 4]), lamp([-3.6, 2.2, -3]), lamp([3.6, 2.2, -10]), lamp([-3.6, 2.2, -17])] as unknown as Spec,
    exposure: 1.06,
    grade: "neutral",
    wind: 0.4,
    post: { contrast: 0.66, saturation: 1.08, vignette: 0.42, bloomThreshold: 1.2, bloomStrength: 0.26 },
  },
}

const street = (e: number, z: number, k = 1, x = 2.7): Spec => lamp([e * x, 2.35, z], 9 * k, 8)
const NIGHT_AIR = {
  sun: { direction: [0.057, 0.481, -0.875], color: "#a9d6d2", intensity: 2.5, target: [0, 0, -14], distance: 220, shadow: { left: -36, right: 36, top: 44, bottom: -44, near: 130, far: 320, size: 2048 } },
  hemisphere: { sky: "#74a4a4", ground: "#191f20", intensity: 1.5 },
  sky: { horizon: "#7fa39f", mid: "#567c78", zenith: "#1b3033", gain: 0.72, clouds: 0.5, stars: 0, moon: 3.1 },
  environment: 0.3,
  fog: { density: 0.0105, color: "#527475", start: 7 },
  exposure: 1.12,
  grade: "neutral",
  wind: 0.4,
  post: { contrast: 0.56, saturation: 1.02, vignette: 0.42, bloomThreshold: 1.45, bloomStrength: 0.24 },
}

export const NIGHT_DEC_28: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "lanes-dec-28", materials: LANE_MATERIALS },
  harvestFair: FINISH,
  params: { ...PARAMS, isobox: "-14,-40,14,18", figrim: "9fd6d0,0.45" },
  shots: { play: { iso: "-16,26,10,38", isoat: "0,0,-12" } },
  // The moon stands over the roofs behind a thin cloud, and the street below it is lamps and wet stone.
  atmosphere: { ...NIGHT_AIR, lights: [street(-1, 8, 0.32), street(1, 1.5, 0.6), street(-1, -5, 0.6), street(1, -11.5, 0.7), street(-1, -18, 0.75), street(1, -24.5, 0.8), lamp([-10.5, 2.2, -21.1], 6), lamp([9.5, 2.2, -3.4], 6)].map((l) => ({ ...l, color: "#ffc27c" })) as unknown as Spec } as Look["atmosphere"],
}
// The same street with the cloud broken round the moon, amber lying in the wet, and the stones between the lamps gone dark.
// Hung close to its wall, so the glow lies on the stones about it and only a little on the road.
const eave = (e: number, z: number, k = 1, x = 2.32, far = 8.5): Spec => lamp([e * x, 2.2, z], 11 * k, far, "#ffb75e")
export const NIGHT_LOOK: Look = {
  ...NIGHT_DEC_28,
  made: { place: "lanes", materials: { ...LANE_MATERIALS, fairPlaster: { ...LANE_MATERIALS.fairPlaster, tint: "#a9a59b" } as MaterialSpec, laneMist: { type: "mist", color: "#6c989c", opacity: 0.12 } as MaterialSpec, laneClear: { type: "glass", color: "#2c1a09", opacity: 0.4, roughness: 0.2, emissive: "#ff8c28", emissiveIntensity: 0.95 }, laneHalo: { type: "fire", color: "#ff8f2c", intensity: 0.4, form: "halo" }, quayFlame: { type: "plain", color: "#000000", roughness: 1, emissive: "#ffc65c", emissiveIntensity: 4.2 }, laneRill: { type: "image", map: `${T}quay-slab.webp`, normal: `${T}quay-slab-normal.webp`, relief: 1.6, size: [0.5, 0.5], tint: "#55564f", roughness: 0.16, shade: true } as MaterialSpec, laneSlate: slab("#6b7278", { size: [0.9, 0.9], relief: 1.3, roughness: 0.6 }), laneHung: slab("#3f4b55", { size: [1.9, 1.9], relief: 0.7, roughness: 0.58 }), laneLamp: { ...LANE_MATERIALS.laneLamp, emissiveIntensity: 1.7 } as MaterialSpec } },
  harvestFair: { ...FINISH, as: { ...FINISH.as, laneGround: "laneShoreSetts", laneRill: "laneStream", fairPlaster: "laneSootPlaster" } },
  // The moon on the far storeys and the great church, and a little of it up under the near eaves.
  params: { ...NIGHT_DEC_28.params, figrim: "9fc8d4,0.4", isolamps: "0,7,-32,5,16,9cc4c8;0,34,-70,80,31,9cc4c8;-1,21,-20,120,48,9cc4c8;1.2,4.4,-19.5,4,7,8fb8c0;-2.4,2.2,-31,6,9,ffa94e;2.4,2.2,-37.5,5,9,ffa94e" },
  atmosphere: {
    ...NIGHT_AIR,
    glow: "#a6c8cf",
    sun: { ...NIGHT_AIR.sun, color: "#abd3d6", intensity: 2.7 },
    hemisphere: { sky: "#749fa1", ground: "#1b1d1a", intensity: 1.36 },
    sky: { horizon: "#7199a3", mid: "#3f6976", zenith: "#173440", gain: 0.72, clouds: 0.9, stars: 0, moon: 3.1, night: 1 },
    fog: { density: 0.0112, color: "#567d84", start: 8 },
    post: { ...NIGHT_AIR.post, contrast: 0.64 },
    lights: [eave(-1, 8, 0.5, 2.58, 6.5), eave(1, 1.5, 0.46), eave(-1, -5, 0.8, 2.5), eave(1, -11.5, 0.42), eave(-1, -18, 0.86, 2.58, 7.6), eave(1, -24.5, 0.74, 2.6, 7), lamp([-10.5, 2.2, -21.1], 6, 8, "#ffb250"), lamp([9.5, 2.2, -3.4], 4.4, 8, "#ffb250")] as unknown as Spec,
  } as Look["atmosphere"],
}
// The same shore with less of the mist's own light in it: the stones go dark and wet, the lamps carry, and the tower and
// the harbour wall stand up out of the haze.
export const SHORE_LOOK: Look = {
  ...SHORE_DEC_28,
  made: { place: "lanes", materials: { ...LANE_MATERIALS, laneMist: { type: "mist", color: "#5c929b", opacity: 0.15 } as MaterialSpec, laneHaloRed: { type: "fire", color: "#ff3a18", intensity: 0.17, form: "halo" } as MaterialSpec, lanePool: { type: "glass", color: "#090d0f", opacity: 0.6, roughness: 0.08 } as MaterialSpec } },
  harvestFair: { ...FINISH, as: { ...FINISH.as, laneStone: "laneShoreWall", laneGround: "laneShoreSetts" } },
  params: { ...SHORE_DEC_28.params, figrim: "8fb4bc,0.3", isolamps: "-0.4,4.1,-18.6,22,11,93b2b3;0.9,4.4,-27.4,16,10.5,8fb0b2;-0.6,1.3,-29.6,4,6,86a6aa;3.1,6.6,1.8,42,18,8fb0b6" },
  atmosphere: {
    ...SHORE_DEC_28.atmosphere!,
    sun: { ...(SHORE_DEC_28.atmosphere!.sun as Spec), color: "#9cc8d0", intensity: 1.15 },
    hemisphere: { sky: "#7a9da2", ground: "#22231f", intensity: 1.25 },
    sky: { horizon: "#7ab6bf", mid: "#67a4ae", zenith: "#3d7280", gain: 0.79, clouds: 0.04, stars: 0, moon: 0 },
    environment: 0.48,
    fog: { density: 0.0175, color: "#5a959f", start: 12 },
    lights: [lamp([3.3, 2.35, -22.8], 13, 8, "#ff3e22"), lamp([-3.6, 2.2, 11]), lamp([3.6, 2.2, 4], 12, 8.5), lamp([-3.6, 2.2, -3], 11, 8.5), lamp([3.6, 2.2, -10], 12, 8.5), lamp([-3.6, 2.2, -17])] as unknown as Spec,
    post: { contrast: 0.7, saturation: 1.04, vignette: 0.42, bloomThreshold: 1.2, bloomStrength: 0.26 },
  } as Look["atmosphere"],
}
export const AMBUSH_DEC_28: Look = {
  ...NIGHT_DEC_28,
  // Everything near is almost black, and what light there is is a thin gold.
  made: { place: "lanes-dec-28", materials: { ...LANE_MATERIALS, fairPlaster: { ...LANE_MATERIALS.fairPlaster, tint: "#141a1d" } as MaterialSpec, laneSlate: slab("#6c757c", { size: [0.9, 0.9], relief: 1.9, roughness: 0.28 }), fairPot: { ...LANE_MATERIALS.fairPot, tint: "#4c4947" } as MaterialSpec, laneHalo: { type: "fire", color: "#ffc164", intensity: 0.55, form: "halo" }, laneMist: { type: "mist", color: "#5d7886", opacity: 0.3 } as MaterialSpec } },
  params: { ...PARAMS, isobox: "-14,-40,14,18", figrim: "9fc4dc,0.26", figenv: "0.34", isofill: "0.15" },
  // Later, and thicker: the lamps swim in fog at the bottom of the street, and the roofs stand out of it one behind another.
  atmosphere: {
    ...NIGHT_AIR,
    sun: { ...NIGHT_AIR.sun, direction: [0.42, 0.62, -0.66], color: "#a9c4d2", intensity: 1.75 },
    hemisphere: { sky: "#6d8b9b", ground: "#12171a", intensity: 0.78 },
    sky: { horizon: "#5d7885", mid: "#4a6472", zenith: "#18242c", gain: 0.8, clouds: 0, stars: 0, moon: 0 },
    environment: 0.42,
    fog: { density: 0.0262, color: "#364d59", start: 9 },
    lights: [street(1, 1.5), street(-1, -5), street(1, -11.5, 1.3), street(-1, -18, 1.5), street(1, -24.5, 1.6), street(-1, -31, 1.8), lamp([0, 3.4, -41], 12, 11), lamp([0, 3.4, -53], 14, 12)].map((l) => ({ ...l, color: "#ffb654" })) as unknown as Spec,
  } as Look["atmosphere"],
}
// The same night with the moon come round over the east roofs, so it rakes the slates and the keep’s courses, and the fog
// lying lower in the street.
export const AMBUSH_LOOK: Look = {
  ...AMBUSH_DEC_28,
  // The wall lamp’s spill, carried on to the door with the arrow in it, a paler light down the stones beside it, and the
  // moon on the storeys over the party.
  harvestFair: { ...FINISH, as: { ...FINISH.as, laneGround: "laneLampSetts" } },
  params: { ...AMBUSH_DEC_28.params, isolamps: "-2.5,2.6,-2.9,3,3.2,ffa84c;-2.4,3.5,-0.3,2.9,3.8,d0b08c;0.4,7.8,-4.2,9,5.2,8fb6d8;-0.6,6.6,-9.5,11,6.4,8fb6d8" },
  made: { place: "lanes", materials: { ...AMBUSH_DEC_28.made!.materials, fairPlaster: { ...LANE_MATERIALS.fairPlaster, tint: "#2a3238" } as MaterialSpec, laneSlate: slab("#5f7080", { size: [0.9, 0.9], relief: 1.2, roughness: 0.4 }), laneHung: slab("#3d4955", { size: [2.6, 2.6], relief: 0.4, roughness: 0.5 }), laneHalo: { type: "fire", color: "#ffb454", intensity: 0.62, form: "halo" }, laneLamp: { ...LANE_MATERIALS.laneLamp, emissiveIntensity: 1.7 } as MaterialSpec, laneMist: { type: "mist", color: "#5d7886", opacity: 0.24 } as MaterialSpec } },
  atmosphere: {
    ...AMBUSH_DEC_28.atmosphere,
    sun: { ...NIGHT_AIR.sun, direction: [0.62, 0.72, 0.36], color: "#a4bccb", intensity: 1.6 },
    hemisphere: { sky: "#6489a4", ground: "#141a1d", intensity: 0.95 },
    sky: { horizon: "#6a8694", mid: "#5f7d8d", zenith: "#3a505b", gain: 0.77, clouds: 0.08, stars: 0, moon: 0 },
    fog: { density: 0.017, color: "#38505d", start: 15, ground: { density: 0.024, level: 0, height: 4.4, start: 9, color: "#486c80", wisp: 0.6 } },
    post: { ...NIGHT_AIR.post, contrast: 0.66 },
    // The lamp across the way hangs low and small, so the storeys over the party are left to the moon.
    lights: (AMBUSH_DEC_28.atmosphere!.lights as unknown as Spec[]).map((l, i) => (i === 0 ? { ...l, intensity: 7.5, distance: 6.2 } : i === 2 ? { ...l, distance: 6.5 } : i > 2 ? { ...l, intensity: (l.intensity as number) * 1.4 } : l)) as unknown as Spec,
  } as Look["atmosphere"],
}
export const LOWER_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "lanes", materials: LANE_MATERIALS },
  harvestFair: FINISH,
  params: { ...PARAMS, isobox: "-28,-40,14,18", isofill: "0.35", figrim: "c4e2e2,0.35" },
  shots: { play: { iso: "-16,26,12,40", isoat: "-2,0,-10" } },
  atmosphere: {
    // Noon, for all the good it does down here: a strip of pale sky, wet setts under it, and lamps that never go out.
    sun: { direction: [0.16, 0.6, -0.78], color: "#cfe2e0", intensity: 2.1, target: [0, 0, -14], distance: 220, shadow: { left: -36, right: 36, top: 44, bottom: -44, near: 130, far: 320, size: 2048 } },
    hemisphere: { sky: "#9fbcbd", ground: "#201e1a", intensity: 0.7 },
    sky: { horizon: "#a9cdcb", mid: "#8fb8ba", zenith: "#5c858d", gain: 0.95, clouds: 0.35, stars: 0, moon: 0 },
    environment: 0.42,
    fog: { density: 0.013, color: "#86a3a4", start: 12 },
    lights: [street(1, 10.5), street(-1, 3.5), street(1, -3.2), street(-1, -12.5), street(1, -19), lamp([-16.4, 3.2, -7.3], 5, 7.5, "#a4d2dc"), lamp([-20.4, 0.3, -7.5], 2.2, 6, "#ffb75e"), { ...lamp([-27, 0.45, -7.5], 12, 24, "#ffb04e"), decay: 1.1 }] as unknown as Spec,
    exposure: 1.06,
    grade: "neutral",
    wind: 0.4,
    post: { contrast: 0.6, saturation: 1.02, vignette: 0.4, bloomThreshold: 1.15, bloomStrength: 0.28 },
  } as Look["atmosphere"],
}
