// The great square of Kordavos as Opus 5.6 builds it: once at dawn under the green banners of Valkara, and once at noon under
// black ones, round a coffin. Pale stone, oak and plaster under clay roofs, the great house with its balcony at the head,
// and the castle over it. The picture it answers to is the adventure's own, of the square on a bright day. It stands on the
// set's own marks and solids. Shapes: packages/stage/src/builders/lanes.ts, with the river quay's city (quayside.ts).
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import type { Made } from "./made"
import { FAIR_FILES, FAIR_MATERIALS } from "./harvest-fair-look"
import { named, own, place } from "./high-road"
import { LANE_MATERIALS } from "./lanes"
import { QUAY_MATERIALS } from "./quayside"

type P2 = [number, number]
type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const only = (from: Record<string, MaterialSpec>, names: string[]) => Object.fromEntries(names.map((n) => [n, from[n]]))
const tint = (from: MaterialSpec, colour: string, more: Spec = {}) => ({ ...from, tint: colour, ...more }) as MaterialSpec

const SQUARE_OF_DEC_29: Record<string, MaterialSpec> = {
  ...LANE_MATERIALS,
  ...only(QUAY_MATERIALS, ["quayStone", "quayAshlar", "quayFlag", "quayOak", "quayPlank", "quayBoard", "quayPaint", "quaySack", "quayBand", "quayGilt", "quayRelief", "quayFarWall", "quayFarRoof", "quayFarPane", "quayHill"]),
  ...only(FAIR_MATERIALS, ["fairPlaster", "fairCanvas", "fairFlag", "fairBanner", "fairAshlar", "fairFarTiles", "fairLog"]),
  fairTimber: tint(FAIR_MATERIALS.fairTimber, "#5d4632", { relief: 1 }),
  // The same cut stone and slates as the lanes', in the sun: honey-coloured walls, clay roofs, pale paving.
  laneStone: tint(LANE_MATERIALS.laneStone, "#e4d6bb", { roughness: 0.9 }),
  laneAshlar: tint(LANE_MATERIALS.laneAshlar, "#d8ccb4", { roughness: 0.92 }),
  laneFlag: tint(LANE_MATERIALS.laneFlag, "#e2d3b6", { roughness: 0.78 }),
  laneSlab: tint(LANE_MATERIALS.laneFlag, "#fbf3e4", { roughness: 0.86, relief: 1.8, size: [1.1, 1.1] }),
  laneSlate: tint(LANE_MATERIALS.laneSlate, "#a56a4a", { roughness: 0.88, relief: 1.2 }),
  laneGround: { ...FAIR_MATERIALS.ground, tint: "#8d7a5c" } as MaterialSpec,
  laneGrit: tint(LANE_MATERIALS.laneGrit, "#8a7c66"),
  laneWet: { type: "image", map: `${T}quay-slab.webp`, size: [0.9, 0.9], tint: "#8c7f6a", roughness: 0.7, shade: true } as MaterialSpec,
  laneLit: { ...FAIR_MATERIALS.fairGlass } as MaterialSpec,
  // Lamps left burning in the day show their glass and hardly light it.
  laneLamp: { type: "plain", color: "#6a4a2a", roughness: 0.35, emissive: "#ffb45c", emissiveIntensity: 0.55 },
  quayFlag: tint(QUAY_MATERIALS.quayFlag, "#f4ecdc", { roughness: 0.86 }),
  laneBanner: FAIR_MATERIALS.fairDrape,
  squarePeak: { type: "image", floor: false, map: `${T}quay-slab.webp`, size: [31, 31], tint: "#ffffff", roughness: 1, shade: true } as MaterialSpec,
  squarePall: { type: "image", floor: false, map: `${T}fair-linen.webp`, size: [0.8, 0.8], tint: "#ffffff", roughness: 0.95, shade: true, double: true } as MaterialSpec,
}
export const SQUARE_MATERIALS: Record<string, MaterialSpec> = {
  ...SQUARE_OF_DEC_29,
  // Its finish draws the gold band, so the map is laid in metres.
  squarePall: { type: "image", floor: false, map: `${T}fair-linen.webp`, size: [1, 1], tint: "#ffffff", roughness: 0.95, shade: true, double: true } as MaterialSpec,
  // The bier and the balcony: older than the wall behind them, and never cleaned.
  laneOld: tint(LANE_MATERIALS.laneStone, "#d2c5b0", { roughness: 0.94 }),
  laneCarved: tint(LANE_MATERIALS.laneStone, "#c9b697", { roughness: 0.92, relief: 0.5 }),
  laneKnob: { type: "metal", color: "#5d4a2c", roughness: 0.42, metalness: 0.8 },
  // The dark of a room behind an open window: no light on it, and none off it.
  laneBlack: { type: "metal", color: "#000000", roughness: 1, metalness: 1 },
  laneBead: { ...QUAY_MATERIALS.quayGilt, size: [1, 1], roughness: 0.4, metalness: 0.35 } as MaterialSpec,
  laneCup: { type: "metal", color: "#94743a", roughness: 0.36, metalness: 0.85 },
  laneStand: tint(LANE_MATERIALS.laneStrap, "#62656a", { size: [0.35, 0.35], roughness: 0.5 }),
  laneWax: tint(FAIR_MATERIALS.fairPot, "#e2b45a", { roughness: 0.45 }),
  laneGrit: tint(LANE_MATERIALS.laneGrit, "#5c4d3b"),
}

const SHUTTERS = ["#4f6b4a", "#7a4436", "#4a6070", "#8a6a3a", undefined]
const pick = <X>(list: X[], at: number[], salt: number) => list[Math.abs(Math.round(at[0] * 7.3 + at[1] * 3.7 + salt * 11)) % list.length]
const EMBLEMS = ["boot", "mug", "key", "fish", "scissors", "moon"]

// `was` leaves the square as it stood on December 29, for its dated look.
function dressSquare(set: LookSet, was = false) {
  const mourning = set.id === "kordavos-square-funeral"
  const late = mourning && !was
  const dawn = !mourning && !was
  const knob = !was ? { materials: { fairGold: "laneKnob" } } : {}
  const parts = named(set)
  const put = (type: string, id: string, more: Spec = {}) => set.objects.push({ type, id, ...more } as unknown as Part)
  set.objects = parts.flatMap((part): Part[] => {
    const at = part.at as number[]
    const held = (type = "woodHeld", more: Spec = {}, as: Spec = own(part)) => ({ type, ...place(part), as, ...more }) as unknown as Part
    if (part.type === "tenement") {
      const { w, d, storeys, ground, storey, jetty, lean, gable, front, sides } = part
      // The five that make the head of the square: the great house, a wing either side of it, and a stone house at each corner.
      if (at[1] === -41) return [held("laneHall", { w, d, h: at[0] === 0 ? 11.4 : Math.abs(at[0]) === 11 ? 10.6 : 9.4, middle: at[0] === 0, steps: at[0] === 0 ? [[6, 2.4], [5.4, 1.6], [4.8, 0.8]] : [], ...(was ? {} : { aged: true, ...(dawn ? { velvet: "#76161a", scrolled: true } : {}) }) })]
      return [held("laneHouse", { w, d, storeys, ground, storey, jetty, lean, gable, front, lit: 0, balcony: true, clay: true, thin: true, ...(at[0] === -5.14 ? { sides: true } : sides === undefined ? {} : { sides }), fine: at[1] > 12 || Math.abs(at[0]) > 18.5 ? 1 : 2, stone: front !== "passage" && at[0] !== -5.14 && pick([false, true, false, false], at, 1), bloom: true, ivy: at[0] === -5.14 ? 1 : pick([0.8, 0.35, 0.9, 0.6], at, 2), shutters: pick(SHUTTERS, at, 3), tone: pick([1, 0.92, 1.08], at, 4) })]
    }
    if (part.type === "wallLantern") return [held("laneLantern", { reach: part.reach, k: 1.1, lit: !mourning })]
    if (part.type === "hangingSign") return [held("laneSign", { reach: part.reach, width: part.width, height: part.height, emblem: EMBLEMS.includes(part.emblem as string) ? part.emblem : "none", colour: "#4f3f2c" })]
    if (part.type === "roundTower") return [held()]
    // The house's banners hang from under its cornice, clear of the windows.
    if (part.type === "banner") {
      const spot = at[2] < -35 ? [at[0], 10, -35.72] : at
      return [mourning ? ({ type: "laneBanner", id: part.id, at: spot, yaw: part.yaw, w: (part.w as number) * 1.15, h: part.h, ...(late ? { tone: "#181614", ...knob } : {}) } as unknown as Part) : dawn && at[2] < -35 ? ({ ...part, at: [spot[0], 10, -35.54], material: "bannerSewn", rod: false } as unknown as Part) : ({ ...part, at: spot } as Part), ...(dawn && at[2] < -35 ? [{ type: "lanePole", id: `${part.id}-pole`, at: [spot[0], 10, -35.54], yaw: part.yaw, w: part.w } as unknown as Part] : [])]
    }
    // The stands are on the bier's first step.
    if (part.type === "candleStand") return [late ? held("laneCandles", { height: 1.6, foot: 0.3 }) : part]
    if (part.type === "box") {
      const stuff = String(part.material)
      if (stuff === "ground" || (stuff === "cobbles" && (part.size as number[])[0] < 10)) return [{ ...part, at: [at[0], at[1] - 0.05, at[2]], material: "laneGround" } as Part]
      if (stuff === "flags" || stuff === "cobbles") return [{ ...part, at: [at[0], at[1] - 0.05, at[2]], material: "laneGround" } as Part]
      if (stuff === "ashlarTrim" && at[2] < -30) return []
      if (stuff === "ashlarTrim") return part.solid ? [held(), { type: "laneBier", id: "bier", at: [0, -24], ...(late ? { worn: true, materials: { quayGilt: "laneCup" } } : {}) } as unknown as Part] : []
      if (/^(pall|coffin|gilt)$/.test(stuff)) return []
      return [part]
    }
    return [part]
  })
  // Broad flags round the open middle, and along the way in.
  for (const e of [-1, 1]) {
    put("laneKerb", `kerb-${e}`, { at: [e * 14.05, -16], yaw: e > 0 ? -90 : 90, length: 38, deep: 1.5 })
    put("laneKerb", `way-${e}`, { at: [e * 3.5, 12], yaw: e > 0 ? -90 : 90, length: 20, deep: 0.65 })
    put("laneKerb", `south-${e}`, { at: [e * 9, 0.05], yaw: 180, length: 10.6, deep: 1.2 })
  }
  // Pale stones of every shape over all the rest, worn hollow by the market.
  put("laneSlabs", "paving", { size: 0.37, areas: [[-12.62, -34.35, 12.62, -1.1], [-3.7, -1.1, 3.7, 2.02], [-2.9, 2.02, 2.9, 24]] })
  // Two standards on masts at the mouth of the square, a tree, and stalls under cream cloth with flowers before them. The
  // crowd keeps clear of what stands there.
  put("laneBanner", "standard-east", { at: [4.75, 7.3, -5.1], yaw: -14, w: 1.5, h: 4.7, mast: 7.3, tone: dawn ? "#c0242c" : "#9c1a22", trim: "#d2a03c", thorn: false, shield: true, ...knob })
  put("laneBanner", "standard-west", { at: [-5.5, 6.3, -6.2], yaw: 16, w: 1.3, h: 3.9, mast: 6.3, tone: dawn ? "#c0242c" : "#9c1a22", trim: "#d2a03c", thorn: false, shield: true, ...knob })
  put("laneTree", "tree", { at: [11, -19.6], h: 7.6, spread: 3, leaves: 3500, green: "#97b03a" })
  put("laneTree", "tree-near", { at: [10.6, -13.4], h: 7, spread: 2.7, leaves: 3500, green: "#a3b83e" })
  // Roses up the corner of the way in, and up the houses.
  put("laneVine", "rose-way", { at: [-3.42, 0.95], yaw: 90, w: 1.5, h: 4.9, leaves: 3400, blooms: 120 })
  for (const [i, [x, z, w, h]] of ([[13.86, -17, 3, 6.4], [13.86, -23, 2.6, 5.6], [-13.86, -11, 3, 6.2], [-13.86, -17.6, 2.4, 5.4], [-13.86, -23.2, 3, 6]] as [number, number, number, number][]).entries()) put("laneVine", `rose-${i}`, { at: [x, z], yaw: x > 0 ? -90 : 90, w, h, leaves: 1700, blooms: 150, bloom: i % 2 ? "#d8485e" : "#c0304a" })
  const market: [number, number, number, number, number][] = [[7.6, -7.9, -90, 5.4, 3.1], [-8.3, -9.2, 90, 5.4, 3.1]]
  for (const [i, [x, z, yaw, w, d]] of market.entries()) {
    put("quayTent", `market-${i}`, { at: [x, z], yaw, w, d, h: 2.4, rise: 0.95, peak: 0.7, cloth: i ? "#ead8ae" : "#f0dcae" })
    for (const [k, [dx, dz]] of ([[0.2, -1.4], [0.3, 0], [0.2, 1.4]] as [number, number][]).entries()) put("quayCargo", `market-goods-${i}-${k}`, { at: [x + Math.sign(x) * dx, z + dz], yaw: yaw + k * 20, kind: ([["crates", "bales", "cask"], ["pots", "cask", "crates"]] as const)[i][k], size: 0.8 })
  }
  for (const [i, [x, z, k]] of ([[5.6, -5.3, 0.95], [5.9, -6.3, 0.75], [5.75, -9.9, 0.9], [6.6, -4.9, 0.8], [-6.3, -6.7, 0.95], [-6.6, -11.8, 0.85], [-7.2, -6.3, 0.75], [9.9, -18.6, 0.9], [11.2, -18, 0.8]] as [number, number, number][]).entries()) put("laneTub", `flowers-${i}`, { at: [x, z], yaw: i * 71, k, bloom: ["#c0202a", "#d8485e", "#b01c3c", "#d99a2a"][i % 4], count: 60 })
  // Lamps strung along the front of each, and more flowers by the way in.
  put("laneString", "lamps-east", { from: [5.95, 2.75, -5.4], to: [5.95, 2.75, -10.4], sag: 0.22, lamps: 6, k: 0.5, halo: 0 })
  put("laneString", "lamps-west", { from: [-6.6, 2.75, -6.7], to: [-6.6, 2.75, -11.7], sag: 0.22, lamps: 6, k: 0.5, halo: 0 })
  for (const [i, [x, z, k, bloom]] of ([[3.4, -2.3, 0.95, "#c0202a"], [4.05, -3, 0.75, "#e0a42a"], [5.1, -6.9, 0.7, "#d8485e"], [5.3, -8.3, 0.85, "#c0202a"], [-5.9, -8.1, 0.8, "#d8485e"], [-5.9, -9.5, 0.7, "#e0a42a"], [9.6, -12.7, 0.9, "#c0202a"], [11.5, -12.5, 0.8, "#d8485e"]] as [number, number, number, string][]).entries()) put("laneTub", `more-${i}`, { at: [x, z], yaw: i * 53, k, bloom, count: 70 })
  // More of the city than the few who could stand in front: it fills the square behind the guard.
  const crowd = set.crowd as unknown as { groups: Spec[]; avoid?: { rects: number[][]; circles: number[][] } } | undefined
  const throng = crowd?.groups.find((g) => g.type === "scatter")
  if (mourning && throng) crowd!.groups.push(...[[-12.6, -20.5, -4.2, -5], [4.2, -20.5, 12.6, -5], [-10, -33.4, 10, -29.2]].map((area, i) => ({ ...throng, area, count: [62, 62, 44][i], density: undefined })))
  if (crowd?.avoid) {
    crowd.avoid.rects.push(...market.map(([x, z]) => [x, z, 3.8, 6.2, 0]))
    crowd.avoid.circles.push([4.2, -5.2, 0.8], [-6.2, -6.4, 0.8], [11, -19.6, 0.9], [10.6, -13.1, 1.3], [5.2, -7.6, 1], [-5.9, -8.8, 1], [3.8, -2.7, 0.9])
  }
  const reds = ["#b3231f", "#c23a22", "#a81f35"]
  for (const [i, [x, z, k]] of ([[-4.5, -0.75, 1], [-5.4, -0.7, 0.75], [4.6, -0.75, 0.95], [-10.5, -3.1, 1], [-10.6, -8.5, 1.15], [-10.4, -9.4, 0.8], [10.5, -2.8, 0.9], [10.5, -9.3, 1.15], [10.2, -10.3, 0.85], [-10.6, -14.2, 1], [10.6, -16.3, 1.05], [-3.7, -34.6, 1.1], [3.7, -34.6, 1.1], [-10.6, -29.2, 1], [10.6, -28.4, 1]] as [number, number, number][]).entries()) put("laneTub", `tub-${i}`, { at: [x, z], yaw: i * 47, k, bloom: mourning ? "#d8d2c4" : reds[i % 3] })
  put("laneKerb", "north", { at: [0, -35.98], yaw: 0, length: 28, deep: 1.7 })
  for (let i = 0; i < 18; i++) put("laneScrap", `weeds-${i}`, { at: [(i % 2 ? 1 : -1) * 13.8, -3 - i * 1.7], yaw: 90, kind: "weeds", size: 0.7, count: 40 })
  // Straw and dead leaves, blown against whatever stops them.
  if (late) for (const [i, [x, z, yaw, size, count]] of ([[-1.3, -21.42, 3, 1.4, 400], [-1.5, -21.5, 1, 1.0, 400], [-1.1, -21.4, 5, 1.6, 400], [-0.4, -21.3, 8, 1.6, 400], [-2.2, -21.7, 30, 1.3, 400], [0.4, -21.45, -2, 1.5, 300], [1.2, -21.38, -4, 1.2, 320], [-1.98, -23.4, 90, 1.7, 400], [-1.86, -22.1, 80, 1.1, 300], [1.98, -23.4, 90, 1.5, 160], [0.2, -19.4, 20, 1.8, 130], [-2.7, 0.5, 80, 1.3, 130], [2.9, -1, 70, 1.4, 120]] as const).entries()) put("laneScrap", `litter-${i}`, { at: [x, z], yaw, kind: "litter", size, count })
  if (late) for (const [i, [x, z, yaw, size, count]] of ([[-2.8, 0.7, 84, 1.3, 70], [-2.9, -1.3, 80, 1.5, 60], [2.9, -1.4, 70, 1.3, 60], [2, 0.6, 40, 1.1, 34], [-1.9, 1.3, 20, 0.9, 30]] as const).entries()) put("laneScrap", `leaves-${i}`, { at: [x, z], yaw, kind: "leaves", size, count })
  if (dawn) for (const [i, [x, z, yaw, size, count]] of ([[-2.2, -0.6, 30, 1.6, 50], [1.6, -2.4, 70, 1.5, 50], [-4.4, -4.4, 20, 1.5, 260], [-5.6, -8.6, 80, 1.6, 300], [0.6, 0.3, 10, 1.2, 16]] as const).entries()) put("laneScrap", `litter-${i}`, { at: [x, z], yaw, kind: "litter", size, count })
  // Crimson cloths on the houses down both sides: the city's own, hung for any great day.
  for (const [i, x, z, w, h, y] of [[0, 13.5, -4.2, 1.7, 5.6, 8.6], [1, -13.5, -5.4, 1.5, 4.8, 8.2], [2, 13.5, -14, 1.5, 4.8, 8.2], [3, -13.5, -14.6, 1.5, 4.8, 8.2], [4, 13.5, -25, 1.4, 4.4, 8], [5, -13.5, -25.4, 1.4, 4.4, 8]]) put("laneBanner", `cloth-${i}`, { at: [x, y, z], yaw: x > 0 ? -90 : 90, w, h, tone: "#8f1d1f", trim: "#c9983f", thorn: false })
  // Stalls shut for the day along the sides, their goods under cloth.
  const stalls: [number, number, number, string][] = [[-9.4, -2.1, 180, "#e2d2ae"], [9.6, -2.1, 180, "#e6d8b8"], [-12.2, -5.6, 90, "#d9c69c"], [-12.2, -11.4, 90, "#b98a55"], [12.2, -5.2, -90, "#c9a873"], [12.2, -13.4, -90, "#a4532f"], [-12.2, -26.4, 90, "#c9a873"], [12.2, -25.6, -90, "#cdb487"]]
  for (const [i, [x, z, yaw, cloth]] of stalls.entries()) {
    put("quayTent", `stall-${i}`, { at: [x, z], yaw, w: 4, d: 2.2, h: 2.35, rise: 0.7, peak: 0.6, cloth })
    put("quayCargo", `stall-goods-${i}`, { at: [x + Math.sign(x) * 0.4, z], yaw, kind: (["bales", "straw", "crates", "cask", "crates", "bales", "straw", "cask"] as const)[i], size: 0.9 })
  }
  // The city behind the great house, up to its castle.
  put("quayTown", "roofs-north", { area: [-90, -100, 90, -56], count: 105, height: [9, 15], face: [0, 0], spires: 0.05 })
  // The houses under its wall, close enough to make out, each on its own step of the hill. The far ones fill in round them.
  const HILL = 43
  const rise = (R: number) => { const t = Math.min(1, Math.max(0, (R - 27) / 35)); return HILL * (1 - t * t * (3 - 2 * t)) }
  const under = [[-48, 41], [-31, 37], [-19, 44], [-6, 38], [6, 45], [17, 38], [29, 43], [41, 37], [54, 42], [-39, 52], [-12, 53], [13, 54], [36, 53]].map(([deg, R], i) => { const a = (deg * Math.PI) / 180; return { i, R, x: 12 + Math.sin(a) * R, z: -158 + Math.cos(a) * R } })
  for (const { i, R, x, z } of under) put("laneHouse", `hill-${i}`, { at: [x, rise(R) - 1.6, z], yaw: (Math.atan2(-x, -z) * 180) / Math.PI + ((i * 37) % 40) - 20, w: 7 + ((i * 5) % 4) * 1.1, d: 6.6 + (i % 3), storeys: 1 + (i % 2), ground: 3.4, storey: 2.6, jetty: 0.15, front: "door", lit: 0, fine: i < 9 ? 1 : 0, clay: true, stone: i === 1 || i === 7, gable: i % 3 !== 1, tone: 0.9 })
  put("quayTown", "castle-town", { area: [-60, -214, 84, -102], count: 150, height: [5, 9], hill: { at: [12, -158], radius: 62, flat: 27, height: HILL }, face: [0, 0], gap: [[-26, -186, 54, -133] as [number, number, number, number], [-6, -133, 18, -122] as [number, number, number, number], ...under.map(({ x, z }) => [x - 8, z - 7.5, x + 8, z + 7.5] as [number, number, number, number])] })
  put("quayTown", "roofs-west", { area: [-120, -56, -30, 30], count: 90, height: [8, 14], face: [0, -20], spires: 0 })
  put("quayTown", "roofs-east", { area: [30, -56, 120, 30], count: 90, height: [8, 14], face: [0, -20], spires: 0 })
  // One keep with a spire at each corner, and a wall with its towers right round the crown of the hill.
  put("laneKeep", "castle-keep", { at: [7.8, HILL, -156.2], w: 16, h: 31, teeth: 7, tone: dawn ? 0.64 : 0.74, recess: true })
  put("laneBanner", "castle-cloth", { at: [11.8, HILL + 23.5, -147.6], w: 3, h: 9, tone: "#8d949c", trim: "#c9c4b4", thorn: true })
  for (const [i, [dx, dz, h]] of ([[-7.9, 7.9, 31.5], [7.9, 7.9, 30.5], [-1.4, -7.4, 35.5], [3.4, -7.4, 33]] as [number, number, number][]).entries()) put("laneTurret", `keep-spire-${i}`, { at: [7.8 + dx, HILL, -156.2 + dz], r: i < 2 ? 1.75 : 1.35, h, cap: i < 2 ? 9.5 : 8 })
  for (const [i, [x, z, yaw, length]] of ([[12, -132, 2, 64], [58, -146, 42, 40], [-34, -145, -42, 40]] as [number, number, number, number][]).entries()) put("quayRampart", `castle-wall-${i}`, { at: [x, HILL - 1, z], yaw, length, height: 10 })
  for (const [i, [x, z, r, h]] of ([[-20, -133, 4.2, 15], [44, -134, 4.8, 18], [73, -160, 4.4, 17], [27.5, -150, 4.4, 26], [36, -157, 3.2, 20], [-9.5, -146, 3, 17]] as [number, number, number, number][]).entries()) put("laneTower", `castle-tower-${i}`, { at: [x, HILL - 1, z], r, h, staffs: 1, flag: "#b3231f", wall: false })
  // Two older towers down in the town, one with a clay cap.
  put("fairTower", "town-tower", { at: [17.5, -75], r: 4, h: 25.5, cap: 5.5 })
  put("laneTower", "town-tower-west", { at: [-26, -88], r: 3.6, h: 31, staffs: 1, flag: "#b3231f", wall: false })
  // And mountains, a day's ride behind it. The camera must see that far: the sky hangs at 0.62 of its reach.
  ;(set as unknown as { camera: { far: number } }).camera.far = 1500
  put("lanePeaks", "peaks", { at: [-50, -560], length: 1700, height: 340, deep: 260, cell: 210, seed: 37, snow: 0.56 })
  // Swags of small flags from house to house at dawn. None on the day of the funeral.
  if (!mourning) for (const [i, z, h] of [[0, -4.6, 9.2], [1, -15.4, 9.6], [2, -26, 9.2]]) put("fairBunting", `bunting-${i}`, { from: [-13.8, h, z], to: [13.8, h + 0.4, z - 1.4], sag: 2.2, spacing: 0.6 })
  const behind = set as unknown as { backdrops?: unknown[]; life?: Spec }
  behind.backdrops = []
  behind.life = { ...behind.life, birds: { count: 26, center: [4, -96], spread: [60, 40], radius: [6, 20], height: [34, 66] } }
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => name in SQUARE_MATERIALS || (set.objects as Part[]).some((p) => JSON.stringify(p).includes(`"${name}"`)) || name === "iron" || /candle|wax|flame/i.test(name)))
}
export const CITY_SQUARE: Made = { dress: (set) => dressSquare(set) }
export const CITY_SQUARE_DEC_29: Made = { dress: (set) => dressSquare(set, true) }

const BASE: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "city-square", materials: SQUARE_MATERIALS },
  harvestFair: { materials: {}, files: FAIR_FILES, sky: { gain: 1.15 }, z: -10000, as: { laneGround: "plain", laneStone: "squareWall", laneAshlar: "squareWall", quayStone: "squareWall", quayAshlar: "squareWall", quayFlag: "squareFlags", laneFlag: "squareFlags", laneSlab: "squareFlags", laneBanner: "squareCloth", fairTimber: "squareTimber" }, alone: true },
  params: { isobox: "-19,-42,19,12", isowhole: "1", isohaze: "1", isofill: "0.3", isovignette: "0.2", paint: "0", bloom: "on", figenv: "0.4" },
  shots: { play: { iso: "-20,30,20,40", isoat: "0,0,-18" } },
}
// How the dawn played until December 29.
export const DAWN_DEC_29: Look = {
  ...BASE,
  made: { place: "city-square-dec-29", materials: SQUARE_OF_DEC_29 },
  harvestFair: { ...BASE.harvestFair!, sky: { gain: 0.95, tint: "#ffdcc0" } },
  atmosphere: {
    // First light down the street behind the party: it takes the great house and its banners, and leaves the square blue.
    sun: { direction: [0.62, 0.42, 0.66], color: "#ffcd94", intensity: 8.4, target: [0, 0, -18], distance: 240, shadow: { left: -34, right: 34, top: 34, bottom: -34, near: 160, far: 320, size: 4096 } },
    hemisphere: { sky: "#c2cbe0", ground: "#8a7058", intensity: 1.4 },
    sky: { clouds: 0, horizon: "#f3cfa8" },
    environment: 0.34,
    fog: { density: 0.0012, color: "#e4cdb6", start: 40 },
    lights: [],
    exposure: 1.04,
    grade: "neutral",
    wind: 0.8,
    post: { contrast: 0.6, saturation: 1.1, vignette: 0.32, bloomThreshold: 1.4, bloomStrength: 0.16 },
  } as Look["atmosphere"],
}
// How the funeral played until December 29.
export const FUNERAL_DEC_29: Look = {
  ...BASE,
  made: { place: "city-square-dec-29", materials: SQUARE_OF_DEC_29 },
  harvestFair: { ...BASE.harvestFair!, files: { ...FAIR_FILES, sky: `${T}quay-sky.webp` } as typeof FAIR_FILES, sky: { gain: 1.5, turn: -31, tint: "#fbfcff", white: 0.7 } },
  atmosphere: {
    // Noon over the street behind the party: it lies down the way in and over the paving, and falls full on the great house.
    sun: { direction: [-0.13, 0.83, 0.54], color: "#ffecce", intensity: 9.4, target: [0, 0, -18], distance: 240, shadow: { left: -34, right: 34, top: 34, bottom: -34, near: 150, far: 330, size: 4096 } },
    hemisphere: { sky: "#a4c3ea", ground: "#8f8470", intensity: 1.2 },
    sky: { clouds: 0, horizon: "#dfe4e2" },
    environment: 0.36,
    fog: { density: 0.0013, color: "#9dc0e6", start: 60 },
    lights: [],
    exposure: 1.06,
    grade: "neutral",
    wind: 0.8,
    post: { contrast: 0.62, saturation: 1.12, vignette: 0.2, bloomThreshold: 1.5, bloomStrength: 0.14 },
  } as Look["atmosphere"],
}
export const FUNERAL_LOOK: Look = {
  ...FUNERAL_DEC_29,
  made: BASE.made,
  harvestFair: { ...FUNERAL_DEC_29.harvestFair!, as: { ...BASE.harvestFair!.as, laneSlab: "squarePaving", laneOld: "squareOld", laneCarved: "squareCarved", squarePall: "squareWool", laneBead: "squareBead", laneWax: "squareWax" }, sky: { gain: 1.9, turn: -31, tint: "#fbf5fc", white: 0.7, pale: 0.17 } },
  atmosphere: {
    ...FUNERAL_DEC_29.atmosphere,
    sun: { ...(FUNERAL_DEC_29.atmosphere!.sun as Spec), color: "#ffead0", intensity: 8.8 },
    hemisphere: { sky: "#a3c0ea", ground: "#97866c", intensity: 1.36 },
    environment: 0.28,
    fog: { density: 0.0011, color: "#a9bfd8", start: 70 },
    exposure: 0.98,
    post: { contrast: 0.75, saturation: 1.12, vignette: 0.2, bloomThreshold: 2, bloomStrength: 0.12 },
  } as Look["atmosphere"],
}
const DAWN_MATERIALS: Record<string, MaterialSpec> = {
  ...SQUARE_MATERIALS,
  bannerSewn: { type: "cloth", color: "#ffffff", heraldry: "valkaranSewn" } as MaterialSpec,
  laneCarved: tint(LANE_MATERIALS.laneStone, "#ddd6cb", { roughness: 0.94, relief: 0.5 }),
  // Low sun rakes these, so their relief is cut shallower.
  laneSlab: { ...SQUARE_MATERIALS.laneSlab, relief: 1.15 } as MaterialSpec,
}
export const DAWN_LOOK: Look = {
  ...DAWN_DEC_29,
  made: { place: "city-square", materials: DAWN_MATERIALS },
  harvestFair: { ...DAWN_DEC_29.harvestFair!, as: { ...BASE.harvestFair!.as, laneSlab: "squarePaving", laneCarved: "squarePale" }, sky: { gain: 1.4, tint: "#fbf0e8", pale: 0.24, calm: 0.6 } },
  atmosphere: {
    ...DAWN_DEC_29.atmosphere,
    sun: { ...(DAWN_DEC_29.atmosphere!.sun as Spec), color: "#ffc47e", intensity: 7.9 },
    hemisphere: { sky: "#b8c4de", ground: "#4a3a2a", intensity: 1.54 },
    environment: 0.28,
    // The same low sun, let in between two houses beside the party: it lies in a band along the near stones and picks out
    // every edge. A second shaft of it goes over their heads to the stall on the far side.
    spots: [
      { at: [12, 3.2, 2.7], target: [-2, 0, -2.45], color: "#ffcf9a", intensity: 8.4, distance: 40, angle: 3.5, penumbra: 0.7, decay: 0, castShadow: false },
      { at: [12, 3.2, 2.7], target: [-7.2, 1, -6.5], color: "#ffcb94", intensity: 4.4, distance: 40, angle: 4.6, penumbra: 0.9, decay: 0, castShadow: false },
    ],
    exposure: 1.02,
    post: { contrast: 0.76, saturation: 1.12, vignette: 0.16, bloomThreshold: 1.8, bloomStrength: 0.13 },
  } as Look["atmosphere"],
}
