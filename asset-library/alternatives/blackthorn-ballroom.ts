// The Blackthorn ballroom as Opus 5.6 builds it: the masquerade by candlelight, under a gilded arcade with a gallery of guests
// over it. The paintings it answers to are the adventure's own of the ball. The set keeps its plan, its marks, its cameras
// and every solid. Shapes: packages/stage/src/builders/blackthorn.ts and blackthorn-kit.ts. Textures:
// scripts/stage-textures-blackthorn.mjs. Guests: blackthorn-company.ts.
import type { Stage } from "@d20/stage"
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import type { Made } from "./made"
import { named, own, place } from "./high-road"

type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const image = (name: string, more: Spec = {}) => ({ type: "image", map: `${T}${name}.webp`, shade: true, ...more }) as MaterialSpec
const carved = (name: string, more: Spec = {}) => image(name, { normal: `${T}${name}-normal.webp`, roughnessMap: `${T}${name}-arm.webp`, aoMap: `${T}${name}-arm.webp`, ...more })
// Undyed linen, coloured by its vertices: the ground of all that is glazed, baked or waxed.
const goods = (tint: string, roughness: number, more: Spec = {}) => image("fair-linen", { floor: false, mirrored: false, size: [0.5, 0.5], tint, roughness, ...more })

// What every room of the mansion is made of.
export const MANSION_MATERIALS: Record<string, MaterialSpec> = {
  bkMarble: image("bk-marble", { mirrored: false, footstep: "stone", size: [2.2, 2.2], roughness: 0.2, clearcoat: 0.35, clearcoatRoughness: 0.12 }),
  // The dancing floor, polished until the hall stands in it.
  bkFloor: image("bk-marble", { footstep: "stone", size: [2.2, 2.2], roughness: 0.34, polish: 0.8 }),
  bkBreccia: image("bk-breccia", { tint: "#ffe6c2", size: [1.9, 1.9], roughness: 0.5 }),
  bkPlaster: image("bk-stucco", { size: [2.6, 2.6], roughness: 0.8 }),
  bkGilt: carved("bk-mould", { map: `${T}bk-gilt.webp`, floor: false, metalnessMap: `${T}bk-mould-arm.webp`, metalness: 0.8, roughness: 1, relief: 1.3, tint: "#fff0d6", double: true, glow: 0.07, mirrored: false }),
  bkCarved: carved("bk-mould", { floor: false, relief: 1.1, roughness: 0.9, tint: "#f0d3a0", double: true, mirrored: false }),
  bkCarving: carved("bk-carving", { floor: false, metalnessMap: `${T}bk-carving-arm.webp`, metalness: 0.9, roughness: 1, relief: 1.2, tint: "#fff0d6", double: true, glow: 0.05, mirrored: false }),
  bkDamask: image("bk-damask", { normal: `${T}bk-damask-normal.webp`, relief: 0.8, size: [1.5, 1.5], roughness: 0.6 }),
  bkSatin: image("bk-damask", { mirrored: false, normal: `${T}bk-damask-normal.webp`, relief: 0.5, size: [1, 1], roughness: 0.68, double: true }),
  bkVelvet: image("bk-velvet", { normal: `${T}bk-velvet-normal.webp`, relief: 0.6, size: [0.9, 0.9], roughness: 0.85, double: true }),
  bkRug: image("bk-velvet", { mirrored: false, footstep: "soft", normal: `${T}bk-velvet-normal.webp`, relief: 1.2, size: [0.5, 0.5], roughness: 0.96 }),
  bkWalnut: image("bk-walnut", { mirrored: false, footstep: "wood", normal: `${T}bk-walnut-normal.webp`, relief: 0.8, size: [1.2, 1.2], roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.25 }),
  bkCanvas: image("bk-canvas", { mirrored: false, floor: false, roughness: 0.5, glow: 0.05 }),
  bkCeiling: image("bk-ceiling", { floor: false, roughness: 0.7, glow: 0.12 }),
  bkBanner: image("bk-banner", { floor: false, roughness: 0.75, double: true }),
  bkIron: goods("#3a322a", 0.42, { metalness: 0.7 }),
  bkBloom: goods("#ffffff", 0.75, { double: true, shadow: false }),
  bkLeaf: goods("#ffffff", 0.95),
  bkWine: { type: "plain", color: "#2a0408", roughness: 0.08 },
  bkGem: goods("#ffffff", 0.06, { clearcoat: 1, clearcoatRoughness: 0.03, glow: 0.25 }),
  bkCrystal: { type: "metal", color: "#ffe6c0", roughness: 0.1, metalness: 0.55 },
  bkGlass: { type: "glass", color: "#cfe0ea", opacity: 0.1, roughness: 0.05 },
  // The night outside, through old glass: dim in the aisles, and at the far end full on the moon.
  bkMoon: image("bk-night", { floor: false, shade: true, tint: "#303848", roughness: 0.35, glow: 0.6 }),
  bkMoonHigh: image("bk-night", { floor: false, shade: true, tint: "#303848", roughness: 0.35, glow: 6.5 }),
  bkOpen: { type: "glass", color: "#101828", opacity: 0.02, roughness: 0.1 },
  bkShaft: { type: "glow", color: "#b0bccf", opacity: 0.08 },
  // Names the inn's crockery and candles are made in.
  wyrmWax: goods("#fff0d4", 0.5),
  wyrmFlame: { type: "plain", color: "#000000", roughness: 1, emissive: "#ffa040", emissiveIntensity: 5 },
  wyrmHalo: { type: "fire", color: "#ff9a3c", intensity: 0.32, form: "halo" },
  wyrmGoods: goods("#ffffff", 0.8),
  wyrmGlaze: goods("#ffffff", 0.3, { clearcoat: 0.5, clearcoatRoughness: 0.3 }),
  wyrmPewter: goods("#c8bca8", 0.32, { metalness: 0.8 }),
  wyrmPlanks: image("bk-walnut", { size: [1.2, 1.2], roughness: 0.5 }),
  wyrmIron: goods("#4a4541", 0.55, { metalness: 0.5 }),
  wyrmDry: goods("#ffffff", 0.9, { double: true, shadow: false }),
}

// Where the arches, tables and stands are, for the dark under them and for where no guest may stand.
const COLUMNS = [6, 2, -2, -6, -10, -14, -18, -22]
export const SOLID: [number, number, number][] = [
  ...COLUMNS.flatMap((z): [number, number, number][] => [[-6, z, 0.92], [6, z, 0.92]]),
  ...[[-6.9, 0], [-6.9, -8], [-6.9, -16], [6.9, 0], [6.9, -4], [6.9, -16]].map(([x, z]): [number, number, number] => [x, z, 0.68]),
  ...[[-7.5, 4.4], [-7.5, 3.6], [-7.5, 2.8], [-7.5, 2], [-7.5, 0], [-7.5, -0.8], [-7.5, -1.6], [-7.5, -2.4], [-7.5, -5.9], [-7.5, -6.6], [-7.5, -7.3]].map(([x, z]): [number, number, number] => [x, z, 0.86]),
  [7, -19.6, 0.9], [7.9, -20.4, 0.9], [7.2, -21.4, 0.9], [8.4, -8, 1.5], [0, 7.4, 1.6],
]
// The marks, and the ways a hero walks between them.
const CLEAR: [number, number, number][] = [
  [0, 6.6, 1.5], [0, 4.6, 2.3], [0, -4, 0.8], [0, -1.8, 1.4], [-5.6, 1, 0.8], [-5.6, -6.6, 0.8], [5, -1.6, 1], [3.4, -2.4, 1.9], [0, -19.8, 2], [-3.4, -20.6, 1.6], [5.4, -19.4, 1], [8, -8, 1.2], [-1.4, -12.6, 1.9], [-2.8, -9, 1.2],
]

export function dressBallroom(set: LookSet) {
  const drake = set.id?.endsWith("drake") ?? false
  const parts = named(set)
  const out: Part[] = []
  const put = (type: string, id: string, more: Spec = {}) => void out.push({ type, id, ...more } as unknown as Part)
  // What the set draws that is drawn whole below. Its solids, windows and doors stay.
  const gone = new Set(["archHead", "vault", "banner", "sphere", "bush"])
  for (const part of parts) {
    const at = part.at as number[]
    const held = (type: string, more: Spec = {}) => void out.push({ type, ...place(part), as: own(part), ...more } as unknown as Part)
    if (gone.has(part.type)) { held("woodHeld"); continue }
    if (part.type === "wall") { held("woodHeld"); continue }
    if (part.type === "column") { held("bkColumn", { sconce: at[0] < 0 ? 90 : -90 }); continue }
    if (part.type === "chandelier") { held("bkChandelier", { at: [at[0], 0, at[2]], ring: 7.5, top: 14.7, radius: 1.75, as: undefined }); continue }
    if (part.type === "candleStand") { held("bkTorchere"); continue }
    if (part.type === "chair") { held("bkSeat", { stand: true }); continue }
    if (part.type === "cage") { held("bkCage", { width: part.width, depth: part.depth, height: part.height }); continue }
    if (part.type === "table") { held(part.length === 2.2 ? "bkJewels" : "bkBanquet", { length: part.length, width: part.width, height: part.height, ...(part.length === 2.2 ? {} : { lay: at[1] > 0 ? "feast" : "wine" }) }); continue }
    if (part.type === "gallery") { held("bkBalcony", { length: part.length, depth: part.depth }); continue }
    if (part.type === "curtain") {
      if (part.width === 16.8) held("bkBackdrop")
      else if (part.width === 4.8) held("bkCurtain", { width: 4.8, height: 6.2, gather: drake ? 0.86 : 0, folds: 15, deep: 0.17, tone: "gold", rail: "rod", tie: 0.42 })
      else held("bkCurtain", { width: 2.9, height: 5.9, gather: 0.62, folds: 14, deep: 0.12, tone: "crimson" })
      continue
    }
    if (part.type === "box") {
      const size = part.size as number[]
      if (size[0] === 13) { held("bkDais"); continue }
      if (part.material === "stageWood") { held("bkStep", { width: size[0], height: size[1], depth: size[2] }); continue }
      // The floor's own slab drops out of sight and stays what is stood on.
      if (size[0] === 18.6) { out.push({ ...part, at: [at[0], at[1] - 0.012, at[2]], material: "bkMarble" } as Part); continue }
      if (part.material === "garden") { out.push(part); continue }
      held("woodHeld")
      continue
    }
    out.push(part)
  }

  const dark: [number, number, number, number][] = [
    ...COLUMNS.flatMap((z): [number, number, number, number][] => [[-6, z, 0.62, 0.6], [6, z, 0.62, 0.6]]),
    ...[[-7.5, 4.2], [-7.5, 3.2], [-7.5, 2.2], [-7.5, -0.2], [-7.5, -1.2], [-7.5, -2.2], [-7.5, -6], [-7.5, -7.2]].map(([x, z]): [number, number, number, number] => [x, z, 0.8, 0.5]),
    ...[[-6.9, 0], [-6.9, -8], [-6.9, -16], [6.9, 0], [6.9, -4], [6.9, -16]].map(([x, z]): [number, number, number, number] => [x, z, 0.35, 0.5]),
    ...[[7, -19.6], [7.9, -20.4], [7.2, -21.4]].map(([x, z]): [number, number, number, number] => [x, z, 0.4, 0.5]),
  ]
  put("bkFloor", "ball-floor", { at: [0, 0, 0], dark })
  for (const side of [-1, 1]) put("bkArcade", side < 0 ? "arcade-west" : "arcade-east", { at: [0, 0, 0], side })
  put("bkAisleWall", "wall-west", { at: [0, 0, 0], side: -1, windows: [4, -4, -12, -20], art: ["pool", "marius", "cave", "carthage"] })
  put("bkAisleWall", "wall-east", { at: [0, 0, 0], side: 1, windows: [4, -16], door: -8, art: ["vercellae", "cave", "pool", "marius", "carthage"] })
  put("bkNorth", "end-north", { at: [0, 0, 0] })
  put("bkSouth", "end-south", { at: [0, 0, 0] })
  put("bkCeiling", "ceiling", { at: [0, 0, 0] })
  // Moonlight down through the three tall windows, across the gallery and the smoke.
  put("bkShafts", "moonlight", { at: [0, 0, 0], from: [[[-3.5, 11.2, -25.9], 1.6], [[0, 11.4, -25.9], 2], [[3.5, 11.2, -25.9], 1.6]], way: [0.05, -0.36, 0.9], long: 14 })
  // The garden under the balcony, clipped and moonlit.
  for (const [i, x, z, h, r, shape] of [[0, 15.5, -13.5, 4.6, 1.1, "cone"], [1, 15.8, -2.6, 4.8, 1.1, "cone"], [2, 20.5, -14.5, 5.2, 1.2, "cone"], [3, 20.8, -1.4, 5, 1.2, "cone"], [4, 26, -15, 5.4, 1.3, "cone"], [5, 26, -1, 5.4, 1.3, "cone"], [6, 18, -8, 1.8, 0.95, "ball"], [7, 23.4, -8, 1.8, 0.95, "ball"]] as [number, number, number, number, number, string][]) put("bkTopiary", `topiary-${i}`, { at: [x, -6.9, z], height: h, radius: r, shape })
  // Beyond the clipped walks, what stands above the balcony's rail: old cypresses, and a temple with its lamp lit.
  put("bkTemple", "temple", { at: [33, -6.9, -10.5], radius: 3.1, height: 9.5 })
  for (const [i, x, z, h, r] of [[0, 24, -19, 11.5, 1.05], [1, 27.5, -21.5, 13, 1.15], [2, 25.5, 2.6, 12.2, 1.1], [3, 30, 5, 13.6, 1.2], [4, 38, -18.5, 12.4, 1.2], [5, 41, -15.5, 14, 1.3], [6, 40, -2.5, 13, 1.25], [7, 43, 1.5, 14.6, 1.35], [8, 45, -8.5, 11.2, 1.3], [9, 34, -23, 12.6, 1.2]] as [number, number, number, number, number][]) put("bkTopiary", `cypress-${i}`, { at: [x, -6.9, z], height: h, radius: r, shape: "cone" })
  for (const [i, x, z, length, yaw] of [[0, 18, -11, 7, 0], [1, 18, -5, 7, 0], [2, 26, -11, 6, 0], [3, 26, -5, 6, 0], [4, 32.5, -8, 26, 90]] as [number, number, number, number, number][]) put("bkTopiary", `hedge-${i}`, { at: [x, -6.9, z], yaw, height: i === 4 ? 4.6 : 1.1, radius: i === 4 ? 1.1 : 0.45, shape: "hedge", length })
  set.objects = out
  // The guests stand where the set's painted crowd did (blackthorn-company.ts).
  if (set.crowd) set.crowd = { ...(set.crowd as Spec), groups: [] } as never
  const kept = new Set(["garden", "void", "leaves", "leavesDark", "bark"])
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => name.startsWith("bk") || name.startsWith("wyrm") || kept.has(name)))
}

const MOOD: Record<string, "ball" | "song" | "speech"> = { "a-distraction": "song", "the-speech": "speech", "death-to-the-murderer": "speech" }
export const moodOf = (scene: string) => MOOD[scene] ?? "ball"
export const KEPT = [...SOLID, ...CLEAR]

// The drake stays behind its curtain until the speech has it drawn. The cloth hangs apart from the set, since it moves.
function visitBallroom(set: LookSet, staging: string) {
  if (!staging.endsWith("/the-speech")) return
  for (const part of set.objects as Part[]) if (part.type === "bkCurtain" && part.width === 4.8) (part as Spec).only = "rail"
}

// Where the blade falls. Nobody runs to a stop on the heroes' ways to the balcony and the dais, or before a camera.
export const BLADE: [number, number] = [2.4, -21]
export const LANES: [number, number, number][] = [[1.4, -11.7, 1], [3, -10.8, 1], [4.7, -9.8, 1], [6.4, -8.9, 1], [-0.7, -15, 1], [-0.3, -17.2, 1], [0.9, -12.2, 0.9], [0.7, -13.6, 1.1], [0.5, -15.2, 1.3], [0.4, -17, 1.5], [1.9, -18.9, 1.2], [0.6, -10.3, 0.9], [0, -11.4, 0.8], [5.4, -7.6, 0.8], [6.6, -7.8, 1], [7.4, -7.8, 1], [0.8, 6, 1], [0.7, 4.4, 1.2]]

async function lightBallroom(stage: Stage, set: LookSet, staging: string) {
  const { flight, gatherGuests, guestList } = await import("./blackthorn-company")
  const { ballroomStory } = await import("./blackthorn-story")
  const scene = staging.split("/").pop() ?? ""
  const guests = guestList(moodOf(scene), KEPT)
  const leave = await gatherGuests(stage, guests, 0.6, scene === "death-to-the-murderer" ? flight(guests, BLADE, [...KEPT, ...LANES], SOLID) : [])
  const story = await ballroomStory(stage, set, scene, leave.scatter)
  let cramped = Boolean(set.id?.endsWith("drake"))
  stage.scenery = {
    ...story.told,
    update: (dt) => {
      story.update(dt)
      leave.update(dt)
      if (cramped) cramped = !cage(stage)
    },
  }
  return () => {
    stage.scenery = undefined
    story.leave()
    leave()
  }
}

// The drake stands as high as a horse in the story's notes, which is through the bars of the cage it is given. It is drawn
// to fit, and lies across the cage from corner to corner.
const [FITS, ACROSS] = [1.36, 46]
function cage(stage: Stage) {
  const c = stage.cast.find((m) => m.id === "forest-drake")
  const holder = stage.scene.getObjectByName("holder:forest-drake")
  if (!c) return true
  if (!holder) return false
  const k = FITS / c.height
  holder.scale.setScalar(k)
  holder.position.set(c.x, c.y ?? 0, c.z).multiplyScalar(1 - k)
  holder.position.x -= 0.32
  holder.updateMatrix()
  c.height = FITS
  stage.faceCast(c.id, ACROSS)
  return true
}

export const BALLROOM: Made = { dress: dressBallroom, visit: visitBallroom, light: lightBallroom }

const CANDLE = "#ffd8ac"
export const BALL_LOOK: Look = {
  play: true,
  // At her own ball Astrid wears the gown.
  figures: { "astrid-blackthorn": "astrid-ball" },
  buildId: "opus-5.6",
  made: { place: "blackthorn-ballroom", materials: MANSION_MATERIALS },
  params: { isobox: "-10,-26,13,8", isowhole: "1", isohaze: "1", isofill: "0", isolight: "1.18", paint: "0", dof: "off", bloom: "on", figenv: "0.58", figrim: "ffdcaf,0.34" },
  shots: { wide: { iso: "6,14,15,55", isoat: "0,-9,1.6" } },
  tint: { "forest-drake": "#78a380" },
  atmosphere: {
    // The room is held to ten lights, so the sky's light, which hardly comes indoors, is left out.
    hemisphere: { intensity: 0 },
    sky: { horizon: "#223049", mid: "#111a2e", zenith: "#060a16", gain: 0.5, clouds: 0.3, stars: 0.7, moon: 2.6 },
    // Smoke that has caught the moon, so the far end stands off cool behind the gold.
    fog: { density: 0.022, color: "#1d2733", start: 9 },
    environment: 0.1,
    exposure: 1.15,
    grade: "neutral",
  },
  // Two great lamps down the hall, and a softer one on the stage so its reds stay deep. Every lamp that throws shadows draws
  // the whole cast again, so only the near one does. The guests carry a painted dark at their feet for the rest.
  roomLights: [
    {
      spots: [
        { at: [0, 8.8, 3], target: [0, 0, 2.2], color: CANDLE, intensity: 230, distance: 16, angle: 47, penumbra: 1, decay: 1.65, castShadow: true, shadowSize: 1024, shadowIntensity: 0.66 },
        { at: [0, 8.8, -7], target: [0, 0, -7.4], color: CANDLE, intensity: 230, distance: 16, angle: 47, penumbra: 1, decay: 1.65, castShadow: false },
        { at: [0, 7, -14.2], target: [0, 2, -23], color: CANDLE, intensity: 105, distance: 18, angle: 50, penumbra: 1, decay: 1.65, castShadow: false },
      ],
      lights: [
        // Under the great lamps, level with the capitals: what gilds the arches and the tops of heads.
        { at: [0, 6.4, -3.5], color: "#ffbd74", intensity: 36, distance: 20, decay: 1.4 },
        { at: [-7.7, 3.4, -2], color: "#ffb068", intensity: 9, distance: 9, decay: 1.4 },
        { at: [7.7, 3.4, -5], color: "#ffb068", intensity: 9, distance: 9, decay: 1.4 },
        // The far gallery's own candles, round a window full of the moon.
        { at: [0, 10.6, -21.6], color: "#ffb469", intensity: 20, distance: 12, decay: 1.4 },
        // The moon over the balcony: on its tiles, up the door frame, and a glint on the polished floor inside.
        { at: [10.4, 3, -8], color: "#8ea8d8", intensity: 9, distance: 8, decay: 1.4 },
      ],
      probe: { intensity: 0.88, reflections: true },
    },
  ],
}
