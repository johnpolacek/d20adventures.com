// Silverhand's hideout as Opus 5.6 builds it: the low back room of a dead warehouse on the water. The moon comes down
// through a grating onto the head of a long table, one fat candle burns in front of whoever sits there, and every other
// lamp hides behind old sail. The set keeps its plan, its marks and its cameras, and nothing solid moves. Shapes:
// packages/stage/src/builders/hideout.ts. Textures: scripts/stage-textures-hideout.mjs. Boards, oak, brass and iron are
// the tavern's and the watchhouse cell's.
import { interiorLighting } from "@d20/stage/interior-lighting"
import type { MaterialSpec } from "@d20/stage/spec/set"
import { Mesh } from "three"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { named, own, place } from "./high-road"
import type { Made } from "./made"

type P2 = [number, number]
type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const image = (map: string, size: P2, tint: string, roughness: number, more: Spec = {}) => ({ type: "image", map: `${T}${map}`, size, tint, roughness, shade: true, ...more }) as MaterialSpec
const plank = (tint: string, roughness: number, more: Spec = {}) => image("serpent-planks.webp", [1, 2.2], tint, roughness, { normal: `${T}serpent-planks-normal.webp`, roughnessMap: `${T}serpent-planks-arm.webp`, aoMap: `${T}serpent-planks-arm.webp`, relief: 1.5, ...more })
const oak = (tint: string, roughness: number, more: Spec = {}) => image("serpent-oak.webp", [0.85, 1.7], tint, roughness, { normal: `${T}serpent-oak-normal.webp`, relief: 1.4, ...more })
const linen = (tint: string, roughness: number, more: Spec = {}) => image("fair-linen.webp", [0.5, 0.5], tint, roughness, { floor: false, ...more })
const iron = (tint: string, roughness: number, metalness: number, more: Spec = {}) => image("cell-iron.webp", [0.5, 0.5], tint, roughness, { floor: false, normal: `${T}cell-iron-normal.webp`, relief: 0.6, metalness, ...more })
const brass = (tint: string, roughness: number, metalness: number) => image("cell-brass.webp", [0.45, 0.45], tint, roughness, { floor: false, normal: `${T}cell-brass-normal.webp`, relief: 0.4, metalness })
const hessian = (size: number, tint: string) => image("quay-hessian.webp", [size, size], tint, 1, { floor: false, matte: true, normal: `${T}quay-hessian-normal.webp`, relief: 1 })
// Lit from behind, or itself the light, and so casting no shadow.
const lit = (map: string, glow: number, more: Spec = {}) => ({ type: "image", floor: false, map: `${T}${map}`, tint: "#101010", roughness: 1, glow, shade: true, ...more }) as MaterialSpec
const resin = (color: string, roughness: number, more: Spec = {}) => ({ type: "plain", color, roughness, ...more }) as MaterialSpec

const MATERIALS: Record<string, MaterialSpec> = {
  // The room.
  serpFloor: image("serpent-floor.webp", [1, 2.6], "#747b7a", 0.92, { footstep: "wood", normal: `${T}serpent-planks-normal.webp`, roughnessMap: `${T}serpent-floor-arm.webp`, aoMap: `${T}serpent-floor-arm.webp`, relief: 0.8 }),
  serpDeck: plank("#7c8684", 1),
  denBoard: plank("#8f9998", 0.92),
  denOak: oak("#a4acaa", 0.95, { size: [0.7, 1.25], relief: 0.95 }),
  denDeal: plank("#a3afae", 0.95, { relief: 1.1 }),
  denTiller: oak("#a88a70", 0.5, { size: [0.3, 0.6], relief: 0.8 }),
  denLeak: lit("den-night.webp", 0.13),
  denMoon: lit("den-night.webp", 0.62),
  denLane: lit("den-night.webp", 0.3),
  denBeam: { type: "fire", color: "#4cacb8", intensity: 0.072, form: "halo" } as MaterialSpec,
  // What is stowed in it.
  denOilskin: image("den-oilskin.webp", [0.9, 0.9], "#a2a89c", 0.56, { floor: false, normal: `${T}den-oilskin-normal.webp`, relief: 0.4 }),
  denSail: linen("#8d8674", 1, { size: [0.8, 0.8], matte: true }),
  denSailLit: lit("den-sail.webp", 1.3, { tint: "#6a5a44" }),
  denCloth: linen("#ffffff", 0.85),
  denSacking: image("quay-hessian.webp", [0.16, 0.16], "#e2d6c4", 1, { floor: false, matte: true, double: true, normal: `${T}quay-hessian-normal.webp`, relief: 0.5 }),
  denTallow: image("serpent-wax.webp", [0.2, 0.2], "#4c5452", 0.42, { floor: false }),
  denStraw: linen("#ffeabc", 0.9, { double: true, shadow: false }),
  denFur: image("quay-hessian.webp", [0.05, 0.05], "#b4a494", 0.95, { floor: false }),
  denEye: resin("#120804", 0.08),
  denString: linen("#4c443a", 0.95),
  denFletch: linen("#d8d0c0", 0.9, { double: true }),
  wyrmSackcloth: hessian(0.36, "#a89a82"),
  quaySack: image("quay-hessian.webp", [0.17, 0.17], "#dccabc", 1, { floor: false, matte: true, normal: `${T}quay-hessian-normal.webp`, relief: 0.4 }),
  wyrmDry: linen("#a08a62", 1),
  quayRope: image("rope-hemp.jpg", [0.16, 0.16], "#a08c6c", 1, { floor: false, matte: true }),
  // Metal.
  wyrmIron: iron("#5c5650", 0.72, 0.35),
  denSteel: iron("#9aa2a6", 0.36, 0.78, { double: true }),
  denPewter: iron("#a4aaac", 0.34, 0.7, { relief: 0.25 }),
  wyrmPewter: iron("#a4aaac", 0.36, 0.7),
  denBrass: brass("#f2dca8", 0.34, 0.6),
  denCoin: iron("#c4ab86", 0.42, 0.35, { relief: 0.3 }),
  // The table and what is on it.
  wyrmTop: image("serpent-top.webp", [1, 1.6], "#5e4c3c", 0.98, { normal: `${T}serpent-planks-normal.webp`, roughnessMap: `${T}serpent-top-arm.webp`, aoMap: `${T}serpent-top-arm.webp`, relief: 1.25 }),
  wyrmBoard: plank("#6e6358", 0.74, { relief: 1.15 }),
  wyrmPlanks: plank("#8d9492", 0.92),
  wyrmHewn: oak("#8a918f", 0.92),
  wyrmDark: resin("#050505", 1),
  wyrmGoods: linen("#ffffff", 0.8),
  wyrmGlaze: image("serpent-clay.webp", [0.22, 0.22], "#c8b4a0", 0.3, { floor: false, normal: `${T}serpent-clay-normal.webp`, relief: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.2 }),
  wyrmWax: { type: "image", floor: false, map: `${T}serpent-wax.webp`, tint: "#c8741e", roughness: 0.42, glow: 0.6, shade: true } as MaterialSpec,
  wyrmFlame: resin("#000000", 1, { emissive: "#ffa648", emissiveIntensity: 5 }),
  wyrmHalo: { type: "fire", color: "#ff9234", intensity: 0.3, form: "halo" } as MaterialSpec,
  wyrmHorn: { type: "glass", color: "#a8662a", opacity: 0.5, roughness: 0.5, emissive: "#ff8a2c", emissiveIntensity: 0.75 } as MaterialSpec,
  denLeather: image("cell-hide.webp", [0.17, 0.17], "#a87850", 0.46, { floor: false, normal: `${T}cell-hide-normal.webp`, relief: 0.6 }),
  denGlass: { type: "glass", color: "#1a2a1c", opacity: 0.72, roughness: 0.08 } as MaterialSpec,
  denWhiskey: resin("#6a2c08", 0.1, { emissive: "#7a3006", emissiveIntensity: 0.18 }),
  denPaper: image("cell-paper.webp", [0.2, 0.2], "#c8b48c", 0.9, { floor: false }),
  denWax: resin("#0c0a0a", 0.3),
  denCork: linen("#b08a5c", 0.95),
  denChart: image("cell-paper.webp", [0.34, 0.34], "#a89066", 0.92, { floor: false, double: true }),
  denCandle: { type: "image", floor: false, map: `${T}den-candle.webp`, tint: "#c4a480", roughness: 0.4, glow: 0.5, shade: true } as MaterialSpec,
  denEdge: oak("#b0a090", 0.85, { size: [0.32, 0.7], relief: 1.15, glow: 0.02 }),
  denCap: image("cell-brass.webp", [0.3, 0.3], "#b8955a", 0.5, { floor: false, normal: `${T}cell-brass-normal.webp`, relief: 0.6, metalness: 0.4, glow: 0.035 }),
  denStrap: iron("#77726a", 0.42, 0.4, { glow: 0.012, relief: 1.2 }),
}
// As it played until December 29.
const MATERIALS_DEC_28: Record<string, MaterialSpec> = {
  ...MATERIALS,
  denStraw: linen("#d8c08a", 0.9, { double: true, shadow: false }),
  denSailLit: lit("den-sail.webp", 1, { tint: "#6a5a44" }),
  denCoin: iron("#959a98", 0.46, 0.35, { relief: 0.3 }),
  denBeam: { type: "fire", color: "#3fb4c4", intensity: 0.05, form: "halo" } as MaterialSpec,
  wyrmTop: image("serpent-top.webp", [1, 1.6], "#3e3c3a", 0.82, { normal: `${T}serpent-planks-normal.webp`, roughnessMap: `${T}serpent-top-arm.webp`, aoMap: `${T}serpent-top-arm.webp`, relief: 1 }),
}

// The set's cargo by its place in the list, and what each has become.
const STACKS: Record<number, "crates" | "oilskin" | "open" | "bales"> = { 0: "crates", 1: "crates", 2: "oilskin", 3: "open", 4: "oilskin", 5: "crates", 6: "bales", 7: "oilskin", 8: "crates", 9: "bales" }
const JOISTS = Array.from({ length: 18 }, (_, i) => -0.4 - i * 0.62)
// The set gives this place no room of its own, so its lights are hung here.
const COLD = "#5fc6d2"
const AMBER = "#ff9a3c"
const room = (was: boolean) => ({
  box: [-3.4, -0.6, -11.3, 3.4, 3.4, 0.4],
  ambient: 1,
  fill: 0,
  exposure: 1.32,
  ...interiorLighting({
    fixtures: [
      // The moon, straight down through the grating onto the head of the table and whoever sits at it.
      { kind: "overhead", at: [0.1, 5.6, -7.25], target: [0.02, 1, -8.4], color: was ? "#74dce6" : "#7ad4de", intensity: was ? 235 : 285, distance: 9, angle: 12, shadowIntensity: 1 },
      // The candle, up into his face and past him onto the gate, with his shadow in it.
      { kind: "hearth", at: [-0.02, 1.1, -7.8], target: [0.02, 1.12, -9.4], color: AMBER, intensity: was ? 0.2 : 0.42, distance: 3, angle: 70 },
      // The lamp behind the sail, back up the room: along Varchk's shoulder, the table's edge and the boards.
      { kind: "overhead", at: [0.95, 1.72, -10.3], target: [0.2, 0.5, -5], color: "#ffa85c", intensity: 4.4, distance: 9, angle: 72, shadowIntensity: 0.9 },
    ],
    lights: [
      // The candle's pool on the wood.
      { at: [-0.02, 1.2, -7.72], color: "#ffa24a", intensity: was ? 0.3 : 0.92, distance: was ? 1.7 : 3.2, decay: was ? 1.8 : 2 },
      // The other lamp behind sail, over the cargo on the harbour side.
      { at: [-2.45, 1.6, -5.2], color: "#ffac64", intensity: 1.5, distance: 4.2, decay: 1.6 },
      // The lantern by the door, on the party's backs.
      { at: [-0.5, 1.8, -1.15], color: "#ffbe84", intensity: 3.1, distance: 4.8, decay: 1.5 },
      // The same lantern come round onto the stacks across from it.
      { at: [0.85, 1.8, -3.5], color: "#ffb478", intensity: 3.4, distance: 5.4, decay: 1.3 },
      // The cold that lies in the room: on his brow and hands, and over the far end of the table.
      { at: was ? [0.18, 2.05, -7] : [0.42, 2.06, -7.1], color: was ? COLD : "#5cbccb", intensity: was ? 3.2 : 2.8, distance: 5.2, decay: was ? 1.4 : 1.15 },
    ],
    bounce: was ? 0.8 : 1,
  }),
})
// The grating over the head of the table, between two joists.
const WELL = [-0.62, -8.46, 0.62, -7.22] as const

function dressHideout(set: LookSet, was = false) {
  const make = (type: string, id: string, more: Spec = {}) => ({ type, id, ...more }) as unknown as Part
  const same = (part: Part, type: string, more: Spec = {}) => { const { type: _, ...as } = own(part) as Spec; return make(type, part.id!, { ...place(part), as, ...more }) }
  const over = (part: Part, type: string, more: Spec = {}) => make(type, part.id!, { ...place(part), as: own(part), ...more })
  let stack = 0
  let cask = 0
  const out = named(set).flatMap((part): Part[] => {
    if (part.type === "crate") return [over(part, "denStack", { size: part.size, look: STACKS[stack++] })]
    if (part.type === "barrel") return [over(part, "denCask", { r: part.r, h: part.h, top: cask++ !== 1 })]
    if (part.type === "sack") return [same(part, "wyrmSack")]
    if (part.type === "chair") return [same(part, "wyrmChair")]
    if (part.type === "table") return [same(part, "wyrmTable", { laid: "bare", candles: 0 })]
    if (part.type === "lantern") return [make("wyrmLantern", part.id!, { at: part.at, drop: 0.58 })]
    if (part.type === "wall" || part.solid) return [make("woodHeld", part.id!, { ...place(part), as: own(part) })]
    // The bare ground stays a hand lower, for feet and the plan.
    if (part.material === "deck") return [{ ...part, at: [0, -0.36, -5.5] } as unknown as Part]
    return []
  })
  const studs = JOISTS.filter((_, i) => i % 2 === 1)
  out.push(
    make("serpentFloor", "floor", { area: [-3.25, -11.05, 3.25, 0.1], paths: [[-1.4, 0, -1.2, -3, 0.5], [-1.2, -3, 1.2, -3.2, 0.5], [-1.45, -3, -1.45, -9.6, 0.35], [1.45, -3, 1.45, -9.6, 0.35], [-1.45, -9.6, 1.45, -9.6, 0.4]], under: [[0, -5, 0.7, 0.35], [0, -6.6, 0.7, 0.35], [2.7, -4.5, 0.8, 0.4], [-2.7, -7, 0.8, 0.4], [2.7, -7.6, 0.8, 0.4]] }),
    make("serpentDeck", "roof-west", { area: [-3.25, -11.05, WELL[0], 0.1], y: 2.5, lamps: [[-2.8, -5.3, 1]] }),
    make("serpentDeck", "roof-east", { area: [WELL[2], -11.05, 3.25, 0.1], y: 2.5, lamps: [[0.9, -10.6, 1]] }),
    make("serpentDeck", "roof-near", { area: [WELL[0], WELL[3], WELL[2], 0.1], y: 2.5 }),
    make("serpentDeck", "roof-far", { area: [WELL[0], -11.05, WELL[2], WELL[1]], y: 2.5 }),
    make("denFrame", "frame", { joists: JOISTS, girders: [-1.6, 1.6], posts: [[-1.6, -11 / 3], [-1.6, -22 / 3], [1.6, -11 / 3], [1.6, -22 / 3]], from: -11, to: 0, well: WELL, shafts: !was }),
    make("denWall", "boards-west", { side: "west", from: 0, to: 11, studs: studs.map((z) => -z), leaks: 0.34 }),
    make("denWall", "boards-east", { side: "east", from: -11, to: 0, studs, leaks: 0.14 }),
    make("denWall", "boards-north", { side: "north", from: -3.2, to: 3.2, studs: [-2.5, 2.95], leaks: 0.3, hole: [-1.36, 0.26, 2.12], door: false }),
    make("denWall", "boards-south", { side: "south", from: -3.2, to: 3.2, studs: [-2.6, -1.3, 0, 2.6], leaks: 0.2, hole: [0.8, 2, 2.2] }),
    make("denGate", "gate", { at: [-0.55, 0, -10.95], w: 1.5, h: 2.06 }),
    make("denSail", "sail-lamp", { at: [1.66, 2.14, -10.84], w: 2.3, h: 1.75, lit: true }),
    make("denSail", "sail-west", { at: [-3, 2.16, -5.35], yaw: 90, w: 1.9, h: 1.35, lit: true }),
    make("denSail", "sail-slack", { at: [-2.3, 2.2, -9.35], yaw: 38, w: 1.3, h: 1.5 }),
    make("denShelf", "shelf-east", { side: "east", from: -9.4, to: -6.2, v: 1.78, brackets: [-9.08, -7.84, -6.6] }),
    make("denShelf", "shelf-near", { side: "east", from: -2.7, to: -0.5, v: 1.5, brackets: [-2.26, -1.02] }),
    make("denBow", "bow-west", { at: [-1.4, 1.62, -7.2], yaw: 4, off: -0.08, cord: [[0, -0.07, -0.18], [0, 0.42, -0.2], [0.1, 0.46, -0.5], [1.05, 0.5, -1.7]] }),
    make("denBow", "bow-east", { at: [1.4, 1.62, -7.2], yaw: -4, off: 0.08, cord: [[0, -0.07, -0.18], [0, 0.42, -0.2], [-0.1, 0.46, -0.5], [-1.05, 0.5, -1.7]] }),
    make("denSpread", "spread", { from: [-0.46, -8.15], to: [0.46, -3.85], chart: !was }),
    ...(was ? [] : [make("denTableEnd", "table-ends", { area: [-0.5, -8.2, 0.5, -3.8] })]),
    make("denRat", "rat-1", { at: [2.08, 0.004, -3.86], yaw: -70, up: 1 }),
    make("denRat", "rat-2", { at: [2.62, 0.9, -5.45], yaw: -120, size: 0.92 }),
    make("denRat", "rat-3", { at: [-2.1, 0.004, -5.7], yaw: 140 }),
    // With a pale sack of meal dropped by his chair.
    make("denLitter", "litter", { sacks: [[-0.9, -9.02, 0.21]], heaps: [[2.1, -3.2, 0.5, 0.7, 230], [2.2, -5.6, 0.35, 0.8, 120], [-2.2, -6.9, 0.35, 0.9, 130], [0, -4.6, 1.5, 1.4, 130], [-1.4, -2, 0.9, 0.9, 90], [0.2, -9.6, 1.2, 0.6, 80], [1.9, -9.9, 0.7, 0.5, 90]], lines: [[[-1.75, 0.012, -3.9], [-1.3, 0.012, -4.6], [-1.62, 0.012, -5.3], [-1.2, 0.012, -5.9], [-1.5, 0.012, -6.5]]] })
  )
  set.objects = out
  set.rooms = [room(was)] as unknown as LookSet["rooms"]
  const air = set as unknown as { life?: Record<string, Spec> }
  if (air.life) air.life = { ...air.life, dust: { ...air.life.dust, count: 22, color: "#4f7c84", box: [-0.9, 0.7, -8.9, 0.9, 2.5, -6.6] } }
  const laid = new Set(out.map((part) => part.material))
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => name in (was ? MATERIALS_DEC_28 : MATERIALS) || laid.has(name)))
}
export const HIDEOUT: Made = {
  dress: (set) => dressHideout(set),
  // The map case is the auction's own prop. Its brass caps went green under the cold light, so here it is warmer and duller.
  light: async (stage) => {
    stage.world.getObjectByName("story:valkaran-case")?.traverse((o) => {
      if (!(o instanceof Mesh)) return
      o.material.envMapIntensity = 0.25
      // Its red leather is browned with handling, as it was in the old light.
      o.material.onBeforeCompile = (s: { fragmentShader: string }) => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.45, .45, .1)) * vec3(1.75, 1.16, .66), .62);") }
      o.material.customProgramCacheKey = () => "den-case"
      o.material.needsUpdate = true
    })
    return null
  },
}
export const HIDEOUT_DEC_28: Made = { dress: (set) => dressHideout(set, true) }

const LOOK_DEC_28: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "hideout", materials: MATERIALS },
  params: { paint: "0", isobox: "-4,-12,4,1", isowhole: "1", isohaze: "0.1", isolight: "2.4", isofill: "0", figenv: "2", figrim: "7fd0d8,0.48", bloom: "on" },
  open: "room",
  shots: {},
  atmosphere: {
    sun: { direction: [0.2, 1, 0.1], color: "#1c2a30", intensity: 0 },
    hemisphere: { sky: "#4e8690", ground: "#141c1e", intensity: 0.62 },
    lights: [],
    sky: { horizon: "#0c1a20", mid: "#081216", zenith: "#04080a", gain: 0.2, clouds: 0, stars: 0, moon: 0 },
    fog: { density: 0.02, color: "#0a1518", start: 4 },
    environment: 0,
    exposure: 1.32,
    grade: "neutral",
    post: { contrast: 0.32, saturation: 1 },
  },
}
export const HIDEOUT_OF_DEC_28: Look = { ...LOOK_DEC_28, made: { place: "hideout-dec-28", materials: MATERIALS_DEC_28 } }

export const HIDEOUT_LOOK: Look = {
  ...LOOK_DEC_28,
  params: { ...LOOK_DEC_28.params, figrim: "6a9a98,0.3" },
  rim: { "1749307435667": 0.6, "milos-radan": 0.5, "branka-stoneveil": 0.7, aldith: 1.85, silverhand: 1.25, "1749159962941": 1.2 },
  atmosphere: {
    ...LOOK_DEC_28.atmosphere!,
    hemisphere: { sky: "#50889c", ground: "#3a2c22", intensity: 2.5 },
  },
}
