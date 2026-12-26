// Opus 5.6's Forgotten Temple as a look: its materials, finishes, light and air. The game plays it, so the site's shared
// bundle and the desktop packages both carry this file. Nothing here lays the place out or loads a renderer. Layout:
// temple.ts. Shapes: packages/stage/src/builders/temple.ts.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import { FINISH } from "./harvest-fair-look"

type P2 = [number, number]
type P3 = [number, number, number]
type Spec = Record<string, unknown>
const T = "/stage/textures/"
const image = (map: string, size: P2, tint: string, roughness: number, more: Spec = {}) => ({ type: "image", map: `${T}${map}`, size, tint, roughness, shade: true, floor: false, ...more }) as MaterialSpec

const MARBLE = { normal: `${T}tpl-marble-normal.webp` }
const BARK = { normal: `${T}tpl-bark-normal.webp`, relief: 1.25 }
export const TEMPLE_MATERIALS: Record<string, MaterialSpec> = {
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
  tplPane: image("tpl-alabaster.webp", [1, 1], "#5b7bb0", 0.5, { glow: 0.2, shadow: false }),
  tplSky: image("tpl-sky.webp", [1, 1], "#c4d2ea", 0.94, { glow: 0.14, shadow: false }),
  // Gold leaf, which finds whatever light there is.
  tplStar: image("tpl-gilt.webp", [1.6, 1.6], "#fff2d8", 0.38, { metalness: 0.25, glow: 0.62, shadow: false }),
  tplLine: image("tpl-gilt.webp", [1.6, 1.6], "#f6e2c0", 0.4, { metalness: 0.25, glow: 0.46, shadow: false }),
  tplSilver: image("tpl-marble.webp", [0.8, 0.8], "#d2dae0", 0.36, { metalness: 0.4, double: true }),
  // The silver in the signs still holds a little light of its own. The finish reads the picture as cut, silver and shade.
  tplRune: image("tpl-runes.webp", [1, 1], "#c2deff", 0.28, { metalness: 0.4, glow: 1.5, shadow: false }),
  // The ways in and out, where no light has got to.
  tplVoid: image("tpl-marble.webp", [2.4, 2.4], "#7c878c", 0.9, { shadow: false }),
  // Light from the windows of the left wall, hanging in the dust.
  tplShaft: { type: "glow", color: "#9cc4ec", opacity: 0.1 } as MaterialSpec,
}

// Where the light outside stands: high to the left, and a little behind whoever has come in at the door. It comes in at the windows
// of the left wall and lays them on the floor between the trees, each clan's sign in the middle of its own.
export const DAY: P3 = [-0.8, 0.4, 0.25]

export const TEMPLE_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "temple", materials: TEMPLE_MATERIALS },
  harvestFair: { ...FINISH, as: { ...FINISH.as, tplWall: "templeWall", tplMarble: "templeStone", tplFloor: "templeFloor", tplBark: "templeCarved", tplTwig: "templeCarved", tplLeaf: "templeCarved", tplKnot: "templeCarved", tplPane: "templePane", tplSilver: "templeStone", tplStar: "templeGilt", tplLine: "templeGilt", tplRune: "templeRune", tplVoid: "templeDark" } },
  params: { paint: "0", isobox: "-9.6,-31,9.6,1", isowhole: "1", isohaze: "0.1", isolight: "2", isofill: "0.2", figenv: "1", figrim: "b0dce4,0.3", bloom: "on" },
  open: "temple",
  shots: {},
  atmosphere: {
    sun: { direction: DAY, color: "#a8c8ec", intensity: 4.4, target: [0, 3, -15], distance: 60, shadow: { left: -19, right: 19, top: 13, bottom: -13, near: 20, far: 100, size: 4096 } },
    hemisphere: { sky: "#7c9fae", ground: "#2a3338", intensity: 0 },
    lights: [],
    sky: { horizon: "#0e1018", mid: "#08090e", zenith: "#040508", gain: 0.1, clouds: 0, stars: 0, moon: 0 },
    // Mist lies over the floor from wall to wall, thicker the farther in one looks.
    fog: { density: 0.022, color: "#0d1d29", start: 7, ground: { density: 0.19, level: 0, height: 0.6, color: "#4a6780", start: 3.5, wisp: 0.9 } },
    environment: 0,
    exposure: 1.05,
    grade: "neutral",
    post: { contrast: 0.46, saturation: 1.04, vignette: 0.56 },
  },
}
