// The rooms of House Blackthorn behind the ball, as Opus 5.6 builds them: the stair hall by moonlight and the corridor of
// old panelling. The paintings they answer to are the adventure's own of each scene. Each set keeps its plan, its marks,
// its cameras and every solid. Shapes: packages/stage/src/builders/blackthorn-house.ts. Textures:
// scripts/stage-textures-blackthorn.mjs.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import type { Made } from "./made"
import { MANSION_MATERIALS } from "./blackthorn-ballroom"
import { named, own, place } from "./high-road"
import { finishes, showDiscovery } from "./mansion"

type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const image = (name: string, more: Spec = {}) => ({ type: "image", map: `${T}${name}.webp`, shade: true, ...more }) as MaterialSpec
const again = (name: string, more: Spec) => ({ ...(MANSION_MATERIALS[name] as Spec), ...more }) as MaterialSpec

// The ballroom's stuff by a colder light: its gilt gone brown, its stone gone grey.
export const HOUSE_MATERIALS: Record<string, MaterialSpec> = {
  ...MANSION_MATERIALS,
  bkMarble: again("bkMarble", { mirrored: undefined, tint: "#e6eeee", roughness: 0.34, clearcoat: 0.2 }),
  bkGilt: again("bkGilt", { map: `${T}bk-mould.webp`, tint: "#ba9866", metalness: 0.72, roughness: 0.66, glow: 0.012 }),
  bhBrass: again("bkGilt", { map: `${T}bk-mould.webp`, tint: "#8c9c74", metalness: 0.72, roughness: 0.6, glow: 0.012 }),
  bkCarved: again("bkCarved", { tint: "#e4ebe8", roughness: 0.8 }),
  bkCarving: again("bkCarving", { mirrored: undefined, tint: "#d2bf98", metalness: 0.65, roughness: 0.8, glow: 0.02 }),
  bkWalnut: again("bkWalnut", { mirrored: undefined, roughness: 0.78, clearcoat: 0 }),
  bkCanvas: again("bkCanvas", { roughness: 0.94, glow: 0.03 }),
  bkBreccia: again("bkBreccia", { tint: "#e4ecec" }),
  bkPlaster: again("bkPlaster", { tint: "#e6eeec" }),
  bkCrystal: { type: "glass", color: "#9db0b6", opacity: 0.4, roughness: 0.2 },
  // The night in the hall's tall window, green in old glass.
  bhMoon: image("bk-night", { floor: false, tint: "#34525c", roughness: 0.35, glow: 1.7 }),
  bkSmoke: image("bk-smoke", { size: [2.2, 2.2], tint: "#fff4ee", roughness: 0.62 }),
  bkPatina: image("bk-patina", { size: [2.2, 2.2], normal: `${T}bk-patina-normal.webp`, relief: 1.2, roughness: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.4 }),
  // Cloudy marble, polished until the hall stands in it.
  bhFloor: image("bk-smoke", { footstep: "stone", size: [4.6, 4.6], tint: "#f0dcd0", roughness: 0.02, polish: 0.95 }),
  // The corridor: old paint, waxed oak, a long carpet, and boughs carved over a door.
  bhParquet: image("bk-parquet", { footstep: "wood", normal: `${T}bk-parquet-normal.webp`, relief: 0.9, size: [1.5, 1.5], roughness: 0.12, polish: 1 }),
  bhRunner: image("bk-runner", { mirrored: false, footstep: "soft", roughness: 0.94, normal: `${T}bk-velvet-normal.webp`, relief: 0.8 }),
  bhTapestry: image("bk-canvas", { mirrored: false, floor: false, roughness: 0.96, tint: "#e8dcc4", glow: 0.03 }),
  bhBough: image("bark-willow", { map: `${T}bark-willow.jpg`, normal: `${T}bark-willow-normal.jpg`, floor: false, size: [0.5, 0.5], tint: "#ecebe2", relief: 1.5, roughness: 0.52 }),
  bhStone: image("bk-breccia", { footstep: "stone", tint: "#59676a", size: [1.6, 1.6], roughness: 0.7 }),
  bhStairRug: image("bk-damask", { footstep: "soft", normal: `${T}bk-damask-normal.webp`, relief: 1, size: [0.7, 0.7], roughness: 0.95 }),
  bhMist: { type: "mist", color: "#5f8996", opacity: 0.075 },
  wyrmHalo: { type: "fire", color: "#ffb45e", intensity: 0.25, form: "halo" },
  bhGlow: { type: "fire", color: "#ffbc70", intensity: 0.36, form: "halo" },
  bhBlaze: { type: "fire", color: "#ff8a16", intensity: 0.34, form: "halo" },
  bhCore: { type: "fire", color: "#ffd88c", intensity: 2.2, form: "halo" },
  wyrmWax: again("wyrmWax", { glow: 0.3 }),
  bkShaft: { type: "glow", color: "#8fc0d0", opacity: 0.07 },
}
// The corridor's paint is damp: slick where it is whole, dull where it has flaked.
const HALLWAY_MATERIALS: Record<string, MaterialSpec> = {
  ...HOUSE_MATERIALS,
  bkGilt: again("bkGilt", { map: `${T}bk-mould.webp`, tint: "#c8a064", metalness: 0.76, roughness: 0.56, glow: 0.012 }),
  bkCrystal: { type: "glass", color: "#c2d0d4", opacity: 0.6, roughness: 0.2 },
  bkPatina: image("bk-patina", { size: [2.2, 2.2], normal: `${T}bk-patina-normal.webp`, roughnessMap: `${T}bk-patina-rough.webp`, relief: 1.6, roughness: 1, clearcoat: 0.1, clearcoatRoughness: 0.4 }),
}
// Dust by candlelight is a few faint motes, not a snowfall.
const thinDust = (set: LookSet) => { if (set.life?.dust) Object.assign(set.life.dust, { count: 70, color: "#5c6668" }) }
const keepOnly = (set: LookSet, more: string[] = []) => {
  const kept = new Set(["void", ...more])
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => /^(bk|bh|wyrm)/.test(name) || kept.has(name)))
}

// ── The stair hall ───────────────────────────────────────────────────────────
// The set gives the hall no room of its own, so its lamps are hung here.
const CANDLE = "#fff0d6"
const COLD = "#9ac2d6"
const EMBER = "#ffbc7a"
const lamp = (at: number[], intensity: number, distance: number, color = CANDLE) => ({ at, color, intensity, distance, decay: 1.4 })
const HALL_ROOM = {
  box: [-6.3, -2.5, -18.3, 6.3, 13.4, 4],
  ambient: 0.17,
  fill: 0,
  exposure: 1,
  spots: [
    // High over the doors: the cold light that finds the steps, and throws every shadow in the room up the hall.
    { at: [0.5, 9.4, -1.1], target: [0, 1.2, -11.5], color: COLD, intensity: 96, distance: 30, angle: 27, penumbra: 1, decay: 0.9, castShadow: true, shadowSize: 1024, shadowIntensity: 0.85 },
    // The moon itself, from the tall window onto the gallery's rail and the floor under it.
    { at: [0, 10.4, -17.2], target: [0, 0, -8.6], color: "#8fc0da", intensity: 190, distance: 22, angle: 44, penumbra: 1, decay: 1.6, castShadow: false },
  ],
  lights: [lamp([0, 6.3, -9], 5, 9), lamp([-4.7, 2.3, -8.6], 2.6, 5), lamp([4.7, 2.3, -8.6], 2.6, 5), lamp([0, 2.3, -16.9], 1.7, 4.5), lamp([0, 6.4, -16.7], 2.6, 6), lamp([1.2, 2.6, -1.6], 6, 8)],
  probe: { intensity: 0.8, reflections: true },
}
const HALL_FLAME = [2.6, 1.94, -0.32]
const HALL_FIRES = [[-5.2, 1.8, -9.4], [5.2, 1.8, -9.4], HALL_FLAME]
function dressHall(set: LookSet) {
  const parts = named(set)
  const out: Part[] = []
  const put = (type: string, id: string, more: Spec = {}) => void out.push({ type, id, ...more } as unknown as Part)
  for (const part of parts) {
    const at = (part.at ?? [0, 0, 0]) as number[]
    const keep = (type: string, more: Spec = {}) => void out.push({ type, ...place(part), as: own(part), ...more } as unknown as Part)
    if (part.type === "stairs") { keep("bhStair", { fires: HALL_FIRES.map(([x, h, zed]) => [x - at[0], h, zed - (at[2] ?? at[1])]), inner: at[0] < 0 ? 1 : -1, width: part.width, rise: part.rise, run: part.run }); continue }
    if (part.type === "gallery") { keep("bhGallery", { length: part.length, level: part.level, depth: part.depth, gaps: part.gaps }); continue }
    if (part.type === "chandelier") { keep("bkChandelier", { at: [at[0], 0, at[2]], ring: 5.9, top: 12.9, radius: 1.05, count: 14, as: undefined }); continue }
    if (part.type === "candleStand") { keep("bhTorchere"); continue }
    if (part.type === "box") {
      const size = part.size as number[]
      // The floor's own slab drops out of sight and stays what is stood on.
      if (size[0] === 14) { out.push({ ...part, at: [at[0], at[1] - 0.012, at[2]], material: "bhStone" } as Part); continue }
      if (part.material === "void") { out.push(part); continue }
      if (part.material === "cellarStep") { out.push({ ...part, material: "bhStone" } as Part); continue }
    }
    keep("woodHeld")
  }
  const walls = [-2, -5, -8].flatMap((zed): [number, number, number, number][] => [[-5.9, zed, 0.9, 0.35], [5.9, zed, 0.9, 0.35]])
  const dark: [number, number, number, number][] = [[-5.2, -9.4, 0.35, 0.5], [5.2, -9.4, 0.35, 0.5], [-4.95, -9.7, 0.4, 0.6], [-2.65, -9.7, 0.4, 0.6], [4.95, -9.7, 0.4, 0.6], [2.65, -9.7, 0.4, 0.6], ...walls]
  put("bhMarbleFloor", "hall-floor", { at: [0, 0, 0], x0: -6, x1: 6, z0: -18, z1: 0, square: 1.5, dark, fires: HALL_FIRES })
  for (const side of [-1, 1]) put("bhHallSide", side < 0 ? "hall-west" : "hall-east", { at: [0, 0, 0], side, fires: HALL_FIRES })
  put("bhHallNorth", "hall-north", { at: [0, 0, 0] })
  put("bhHallSouth", "hall-south", { at: [0, 0, 0], door: [4, 1.5, 2.5], flame: HALL_FLAME })
  put("bhVault", "hall-vault", { at: [0, 0, 0], from: 0, to: -18, spring: 7, radius: 6, ribs: [-0.2, -3.7, -7.2, -10.8, -14.3, -17.8] })
  // The moon through the tall window, down over the gallery and the stairs.
  put("bkShafts", "hall-moon", { at: [0, 0, 0], from: [[[-0.7, 9, -17.8], 0.9], [[0, 9.3, -17.8], 0.9], [[0.7, 9, -17.8], 0.9]], way: [0, -0.5, 0.8], long: 12 })
  put("bhHaze", "hall-haze", { at: [0, 0, 0], cards: [[[0, 6, -14.2], 11, 5], [[0, 5.4, -16.6], 11.5, 5]] })
  set.objects = out
  thinDust(set)
  set.rooms = [structuredClone(HALL_ROOM)] as unknown as LookSet["rooms"]
  keepOnly(set)
}

export const HALL_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "blackthorn-stair-hall", materials: HOUSE_MATERIALS },
  params: { isobox: "-6.6,-18.6,6.6,1", isowhole: "1", isohaze: "1", isofill: "0", isolight: "1.1", paint: "0", dof: "off", bloom: "on", figenv: "0.95", figrim: "9fd0dc,0.34" },
  shots: { wide: { iso: "4,10,15,58", isoat: "0,-10,3.4" } },
  atmosphere: {
    sky: { horizon: "#0a1216", mid: "#060a0e", zenith: "#030507", gain: 0.2, clouds: 0, stars: 0, moon: 0 },
    hemisphere: { sky: "#7fb0bc", ground: "#22343a", intensity: 0.6 },
    // The room's own lamps do all of it, so the set's are put out.
    lights: [],
    fog: { density: 0.038, color: "#13242c", start: 5 },
    environment: 0.1,
    exposure: 1.2,
    grade: "neutral",
  },
}
export const STAIR_HALL: Made = { dress: dressHall }

// ── The corridor ─────────────────────────────────────────────────────────────
const SCONCES = { west: [-4.55, -9.95, -15.35, -20.75, -26.15], east: [-1.85, -7.25, -12.65, -18.05, -23.45] }
const HALLWAY_ROOM = {
  box: [-2.5, -0.5, -30.3, 2.5, 4.7, 2],
  ambient: 0.16,
  fill: 0,
  exposure: 1,
  spots: [
    // Cold light down the length of it from the stairs' own window, over the heads of whoever stands there.
    { at: [-0.4, 4.2, -14.4], target: [0.9, 0.4, -20.6], color: "#84bcd2", intensity: 44, distance: 16, angle: 46, penumbra: 1, decay: 1.2, castShadow: true, shadowSize: 1024, shadowIntensity: 0.8 },
    // And back from the far end, low along the walls, so damp paint and gilt catch it.
    { at: [-0.9, 3.7, -23.2], target: [0.9, 0.7, -17.6], color: "#9ccfe2", intensity: 13, distance: 12, angle: 44, penumbra: 1, decay: 1.2, castShadow: false },
    { at: [-1.9, 4.3, -26.6], target: [0.3, 1.6, -30], color: "#cbdcde", intensity: 29, distance: 10, angle: 48, penumbra: 1, decay: 1.2, castShadow: false },
  ],
  lights: [lamp([-1.3, 3.1, -29], 3.4, 4, EMBER), lamp([1.3, 3.1, -29], 3.4, 4, EMBER), lamp([0, 2.7, -16.7], 3, 5), lamp([0.5, 2.2, -26], 5, 5, "#e4e2d4"), lamp([0, 3, -9], 6, 9)],
  probe: { intensity: 0.8, reflections: true },
}
const HALLWAY_FIRES = [[-1.7, 1.8, -11.3], [-1.7, 1.8, -22.6]]
function dressCorridor(set: LookSet) {
  const parts = named(set)
  const out: Part[] = []
  const put = (type: string, id: string, more: Spec = {}) => void out.push({ type, id, ...more } as unknown as Part)
  for (const part of parts) {
    const at = (part.at ?? [0, 0, 0]) as number[]
    const keep = (type: string, more: Spec = {}) => void out.push({ type, ...place(part), as: own(part), ...more } as unknown as Part)
    if (part.type === "chandelier") { keep("bhCrystal", { at: [at[0], 0, at[2]], ring: 3.35, top: 4.58, radius: 0.55, as: undefined }); continue }
    if (part.type === "candleStand") { keep("bhTorchere", { height: 1.6 }); continue }
    if (part.type === "box") {
      const size = part.size as number[]
      if (size[0] === 6.4) { out.push({ ...part, at: [at[0], at[1] - 0.012, at[2]], material: "bhStone" } as Part); continue }
      if (part.material === "void") { out.push(part); continue }
    }
    keep("woodHeld")
  }
  const warm = [...SCONCES.west.map((zed) => [-1.7, zed, 1.1]), ...SCONCES.east.map((zed) => [1.7, zed, 1.1]), [0, -7, 1.2], [0, -19, 1.2]]
  put("bhOakFloor", "corridor-floor", { at: [0, 0, 0], x0: -2.2, x1: 2.2, z0: -30, z1: 0, dark: [[-1.7, -11.3, 0.3, 0.5], [-1.7, -22.6, 0.3, 0.5]], warm, fires: HALLWAY_FIRES })
  put("bhLongRug", "corridor-rug", { at: [0, 0, -12.4], width: 1.5, length: 23.6, warm: warm.map(([x, zed, q]) => [x, zed + 12.4, q]), fires: HALLWAY_FIRES.map(([x, h, zed]) => [x, h, zed + 12.4]) })
  put("bhCorridorSide", "corridor-west", { at: [0, 0, 0], side: -1, fires: HALLWAY_FIRES, lamps: SCONCES.west, art: [[-3.2, "picture", "marius"], [-5.9, "tapestry", "carthage"], [-8.6, "picture", "vercellae"], [-14, "picture", "cave"], [-16.7, "tapestry", "marius"], [-19.4, "picture", "carthage"], [-24.8, "picture", "pool"]] })
  put("bhCorridorSide", "corridor-east", { at: [0, 0, 0], side: 1, fires: HALLWAY_FIRES, door: [-21, 2.4, 3.3], lamps: SCONCES.east, art: [[-3.2, "picture", "carthage"], [-5.9, "tapestry", "vercellae"], [-8.6, "picture", "marius"], [-14, "picture", "vercellae"], [-16.7, "tapestry", "carthage"], [-24.8, "picture", "marius"]] })
  put("bhCorridorEnd", "corridor-north", { at: [0, 0, 0], width: 1.9, height: 2.85 })
  put("bhCorridorSouth", "corridor-south", { at: [0, 0, 0], width: 1.2, height: 2.2 })
  put("bhCorridorCeiling", "corridor-ceiling", { at: [0, 0, 0] })
  // Two more lamps between the set's own, over every head.
  for (const zed of [-13, -24.3]) put("bhCrystal", `corridor-lamp-${-zed}`, { at: [0, 0, zed], ring: 3.4, top: 4.58, radius: 0.5, arms: 8 })
  put("bhHaze", "corridor-haze", { at: [0, 0, 0], cards: [[[0, 1.9, -23.3], 4.4, 4.8], [[0, 2.2, -24], 4.4, 4.8], [[0, 1.6, -24.7], 4.4, 4.4]] })
  set.objects = out
  thinDust(set)
  set.rooms = [structuredClone(HALLWAY_ROOM)] as unknown as LookSet["rooms"]
  keepOnly(set)
}
export const CORRIDOR_LOOK: Look = {
  ...HALL_LOOK,
  made: { place: "blackthorn-corridor", materials: HALLWAY_MATERIALS },
  params: { ...HALL_LOOK.params, isobox: "-2.6,-30.6,2.6,1", figenv: "0.62", figrim: "a8d0dc,0.2" },
  shots: { wide: { iso: "3,8,13,56", isoat: "0,-14,2" } },
  atmosphere: { ...HALL_LOOK.atmosphere, fog: { density: 0.05, color: "#32566a", start: 4 } },
}
const DISCOVERY_MATS: Record<string, MaterialSpec> = {
  cellarStone: finishes.lime,
  doorOak: finishes.walnut,
  oakDark: finishes.walnut,
  rug: finishes.velvet,
  iron: finishes.jet,
  lampPane: { type: "plain", color: "#ffe0a4", emissive: "#ffb860", emissiveIntensity: 2.2 },
  bookRed: { type: "plain", color: "#5e2220", roughness: 0.72 },
  bookTan: { type: "plain", color: "#8c7252", roughness: 0.74 },
  bookGreen: { type: "plain", color: "#284434", roughness: 0.72 },
  bookBrown: { type: "plain", color: "#4a3324", roughness: 0.76 },
}
export function visitMansionDiscovery(room: string): Made["visit"] {
  return (set, staging, changes) => {
    if (!changes.length) return
    set.materials = { ...structuredClone(finishes), ...structuredClone(DISCOVERY_MATS), ...set.materials }
    if (room === "corridor" && changes.includes("ranger-door-open"))
      set.objects = set.objects.filter((p) => p.id !== "corridor-north")
    if (room === "wine-cellar" && changes.includes("drakovan-vault-door:open"))
      set.objects = set.objects.filter((p) => p.id !== "cellar-north")
    return showDiscovery(set, room, staging, changes)
  }
}
export const CORRIDOR: Made = { dress: dressCorridor, visit: visitMansionDiscovery("corridor") }
