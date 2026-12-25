// The Forgotten Temple as Opus 5.6 builds it: white marble oaks carrying a vault of painted heavens, alabaster lit from
// behind, and an altar ringed with silver runes. The pictures it answers to are the adventure's own. It keeps the set's
// marks, solids and cameras, and the constellations are the ones the set first laid out. Shapes:
// packages/stage/src/builders/temple.ts.
import { interiorLighting } from "@d20/stage/interior-lighting"
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { named, own, place } from "./high-road"
import { FINISH } from "./lanes"
import type { Made } from "./made"

type P2 = [number, number]
type P3 = [number, number, number]
type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const image = (map: string, size: P2, tint: string, roughness: number, more: Spec = {}) => ({ type: "image", map: `${T}${map}`, size, tint, roughness, shade: true, floor: false, ...more }) as MaterialSpec

const MARBLE = { normal: `${T}tpl-marble-normal.webp` }
const BARK = { normal: `${T}tpl-bark-normal.webp`, relief: 1.25 }
const MATERIALS: Record<string, MaterialSpec> = {
  tplMarble: image("tpl-marble.webp", [2.4, 2.4], "#dfe0de", 0.42, { ...MARBLE, relief: 0.5 }),
  // The walls close the hall in, and nothing beyond them needs their shadow. What stands behind them keeps the light out.
  tplWall: image("tpl-marble.webp", [2.4, 2.4], "#e4e9ea", 0.5, { ...MARBLE, relief: 0.8, shadow: false }),
  tplShell: image("tpl-marble.webp", [2.4, 2.4], "#000000", 1, { double: true }),
  tplBark: image("tpl-bark.webp", [1.1, 1.1], "#fbf8f1", 0.48, BARK),
  // The same bark at the size of a sapling, for the four that hold up the altar.
  tplTwig: image("tpl-bark.webp", [0.44, 0.44], "#f6f6f3", 0.5, { ...BARK, relief: 0.7 }),
  // One leaf fills its picture, from the stalk at the foot of it to the tip.
  tplLeaf: image("tpl-leaf.webp", [1, 1], "#f6f6f4", 0.5, { normal: `${T}tpl-leaf-normal.webp`, relief: 1.1, double: true, shadow: false }),
  tplCut: { type: "plain", color: "#2a2f31", roughness: 1 } as MaterialSpec,
  tplKnot: image("tpl-knot.webp", [1, 1], "#eceeef", 0.5, { normal: `${T}tpl-knot-normal.webp`, relief: 1.4 }),
  tplFloor: image("tpl-marble.webp", [3.2, 3.2], "#c6cccd", 0.36, { ...MARBLE, relief: 0.3 }),
  tplRock: image("quay-slab.webp", [1.2, 1.2], "#6a6660", 0.95, { normal: `${T}quay-slab-normal.webp`, relief: 1.6 }),
  // What lies behind the glass-thin stone is never seen, only its light.
  tplPane: image("tpl-alabaster.webp", [1, 1], "#8c9aa0", 0.5, { glow: 0.8, shadow: false }),
  tplSky: image("tpl-sky.webp", [1, 1], "#f0f2f2", 0.94, { glow: 0.2, shadow: false }),
  // Gold leaf, which finds whatever light there is.
  tplStar: image("tpl-gilt.webp", [1.6, 1.6], "#fff2d8", 0.38, { metalness: 0.25, glow: 0.62, shadow: false }),
  tplLine: image("tpl-gilt.webp", [1.6, 1.6], "#f6e2c0", 0.4, { metalness: 0.25, glow: 0.46, shadow: false }),
  tplSilver: image("tpl-marble.webp", [0.8, 0.8], "#d2dae0", 0.36, { metalness: 0.4, double: true }),
  // The silver in the signs still holds a little light of its own.
  tplRune: image("tpl-marble.webp", [0.5, 0.5], "#dceaf8", 0.28, { metalness: 0.4, glow: 1, shadow: false }),
  // The ways in and out, where no light has got to.
  tplVoid: image("tpl-marble.webp", [2.4, 2.4], "#7c878c", 0.9, { shadow: false }),
  // Light from the windows of the left wall, hanging in the dust.
  tplShaft: { type: "glow", color: "#c4e0f0", opacity: 0.095 } as MaterialSpec,
}

// Where the light outside stands: high to the left, and a little behind whoever has come in at the door. It comes in at the windows
// of the left wall and lays them on the floor between the trees, each clan's sign in the middle of its own.
const DAY: P3 = [-0.8, 0.4, 0.25]
const COLD = "#cfe4ee"
const ROOM = {
  box: [-9, -0.3, -30, 9, 18, 0.2],
  // No flat light of any kind. With the sun, three spots, five lamps and the bounce that makes ten, the most a room may have.
  ambient: 0,
  fill: 0,
  exposure: 1.2,
  ...interiorLighting({
    fixtures: [
      // The stars, straight down through the boughs onto the altar and its steps.
      { kind: "overhead", at: [0.3, 16.9, -14.6], target: [0, 0.9, -17.9], color: "#eef3f2", intensity: 260, distance: 30, angle: 14, shadowIntensity: 1 },
      // The great window, down the length of the hall, with every trunk's shadow running toward the door.
      { kind: "overhead", at: [0, 13.4, -28.4], target: [0, 0, -9], color: COLD, intensity: 330, distance: 44, angle: 54, shadowIntensity: 0.9 },
      // What the bright floor throws back, up into the boughs and the painted vault.
      { kind: "overhead", at: [-2.2, 5.4, -12.6], target: [2.4, 15.6, -14.4], color: "#c6dce2", intensity: 95, distance: 28, angle: 80, shadowIntensity: 0.6 },
    ],
    lights: [
      // Whatever warms the stone of the altar.
      { at: [0, 2.7, -15.9], color: "#f6ead8", intensity: 5, distance: 7.5, decay: 1.5 },
      // The party's own light, by the door.
      { at: [0.6, 3.3, -2.2], color: "#ffd2a4", intensity: 9, distance: 9.5, decay: 1.4 },
      // The painted heavens, faint on the boughs under them.
      { at: [0, 14.2, -8], color: "#d4e2e4", intensity: 13, distance: 17, decay: 1.2 },
      { at: [0, 14.2, -20], color: "#d4e2e4", intensity: 13, distance: 17, decay: 1.2 },
      { at: [6.2, 3.6, -14], color: COLD, intensity: 4, distance: 13, decay: 1.3 },
    ],
    bounce: 0.4,
  }),
}

const PILLARS = 8
function dressTemple(set: LookSet) {
  const make = (type: string, id: string, more: Spec = {}) => ({ type, id, ...more }) as unknown as Part
  const parts = named(set)
  const of = (type: string, material: string) => parts.filter((p) => p.type === type && p.material === material)
  const near = (p: unknown) => (p as number[]).map((n) => Math.round(n * 100) / 100) as P3
  const bright = of("sphere", "starBright").map((p) => near(p.at))
  const lines = of("beam", "starLine").map((p) => [near(p.from), near(p.to)])
  let oaks = 0
  const out = parts.flatMap((part): Part[] => {
    const at = part.at as number[] | undefined
    if (part.type === "vault") return [make("tplHeaven", part.id!, { at: part.at, bright, lines })]
    if (part.type === "mist") return []
    if (part.type === "cylinder" && at && Math.abs(at[0]) > 5) { oaks++; return [make("tplOak", part.id!, { at, x: at[0], z: at[2] })] }
    if (part.type === "box" && part.solid && at && at[1] === 0.66) return [make("woodHeld", part.id!, { ...place(part), as: own(part) }), make("tplAltar", "altar", { at: [0, 0, at[2]] })]
    // The bare ground, dark now, shows only in the joints.
    if (part.type === "box" && at && at[1] === -0.3) return [{ ...part, material: "tplCut" } as Part]
    if (part.type === "wall" || part.solid) return [make("woodHeld", part.id!, { ...place(part), as: own(part) })]
    return []
  })
  if (oaks !== PILLARS) throw new Error(`The temple has ${oaks} pillars`)
  out.push(make("tplFloor", "slabs"), make("tplWalls", "walls"), make("tplEnd", "window-wall"), make("tplFront", "door-wall"), make("tplShell", "shell"), make("tplShafts", "shafts", { way: DAY.map((n) => -n) }))
  set.objects = out
  set.rooms = [structuredClone(ROOM)] as unknown as LookSet["rooms"]
  const air = set as unknown as { life?: Record<string, Spec> }
  if (air.life) air.life = { ...air.life, dust: { ...air.life.dust, count: 260, color: "#8ca4cc" } }
  const laid = JSON.stringify(out)
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => name in MATERIALS || laid.includes(`"${name}"`)))
}
export const TEMPLE_OF_OAKS: Made = { dress: dressTemple }

export const TEMPLE_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "temple", materials: MATERIALS },
  harvestFair: { ...FINISH, as: { ...FINISH.as, tplWall: "templeWall", tplMarble: "templeStone", tplFloor: "templeFloor", tplBark: "templeCarved", tplTwig: "templeCarved", tplLeaf: "templeCarved", tplKnot: "templeCarved", tplPane: "templePane", tplSilver: "templeStone", tplStar: "templeGilt", tplLine: "templeGilt", tplRune: "templeGilt", tplVoid: "templeDark" } },
  params: { paint: "0", isobox: "-9.6,-31,9.6,1", isowhole: "1", isohaze: "0.1", isolight: "2", isofill: "0.2", figenv: "1", figrim: "b0dce4,0.3", bloom: "on" },
  open: "temple",
  shots: {},
  atmosphere: {
    sun: { direction: DAY, color: "#dcecf6", intensity: 9.5, target: [0, 3, -15], distance: 60, shadow: { left: -19, right: 19, top: 13, bottom: -13, near: 20, far: 100, size: 4096 } },
    hemisphere: { sky: "#7c9fae", ground: "#2a3338", intensity: 0 },
    lights: [],
    sky: { horizon: "#0e1018", mid: "#08090e", zenith: "#040508", gain: 0.1, clouds: 0, stars: 0, moon: 0 },
    // Mist lies over the floor from wall to wall, thicker the farther in one looks.
    fog: { density: 0.017, color: "#1f3c47", start: 7, ground: { density: 0.17, level: 0, height: 0.6, color: "#86a8b4", start: 3.5, wisp: 0.9 } },
    environment: 0,
    exposure: 1.2,
    grade: "neutral",
    post: { contrast: 0.43, saturation: 0.98, vignette: 0.42 },
  },
}
