// The Valkarr Forest Trail as Opus 5.6 grows it: an old elven wood at midnight, its great trunks standing black against a
// blue mist, its floor all moss, fern and fallen leaves. The set keeps its trail, trunks, rocks, marks and cameras, and
// nothing solid moves. Shapes: packages/stage/src/builders/wild.ts. Textures: scripts/stage-textures-wild.mjs.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"

type Part = LookSet["objects"][number] & Record<string, unknown>
const T = "/stage/textures/"
const bark = (name: string, tint: string, relief: number): MaterialSpec => ({ type: "image", map: `${T}wild-bark-${name}.webp`, normal: `${T}wild-bark-${name}-normal.webp`, relief, tint, roughness: 0.92, shade: true }) as MaterialSpec
const leaf = (color: string, sway = 0.5): MaterialSpec => ({ type: "foliage", color, map: `${T}wild-sprays.webp`, round: true, sway, backlight: 0.25, roughness: 1 }) as MaterialSpec

export const WILD_MATERIALS: Record<string, MaterialSpec> = {
  wildBark: bark("oak", "#d8d3c8", 2.2),
  wildPine: bark("pine", "#b2b5b6", 1.9),
  wildBirch: bark("aspen", "#e2eaee", 1),
  wildLeaves: leaf("#76897e"),
  wildLeavesDark: { ...leaf("#5c7064"), shadow: false } as MaterialSpec,
  wildScrub: { ...leaf("#5a6b60", 0.35), shadow: false } as MaterialSpec,
  wildBeard: { type: "foliage", color: "#6f8378", map: `${T}moss-hanging.webp`, round: true, sway: 0.8, backlight: 0.1, shadow: false },
  wildDuff: { type: "image", footstep: "leaves", map: `${T}wild-floor-leaves.webp`, normal: `${T}wild-floor-leaves-normal.webp`, relief: 1.6, tint: "#a19a8e", roughness: 0.95, shade: true, antiTile: 0.7 },
  wildEarth: { type: "image", footstep: "earth", map: `${T}berth-floor.webp`, normal: `${T}berth-floor-normal.webp`, relief: 1.6, tint: "#8f877b", roughness: 0.95, shade: true, antiTile: 0.6 },
  wildMoss: { type: "image", footstep: "soft", map: `${T}wild-floor-moss.webp`, normal: `${T}wild-floor-moss-normal.webp`, relief: 1.7, tint: "#6f8262", roughness: 1, shade: true, antiTile: 0.7 },
  wildLitter: { type: "image", floor: false, map: `${T}sail-canvas.jpg`, tint: "#d3b08c", roughness: 0.8, shade: true, double: true },
  wildSedge: { type: "grass", base: "#0f1a10", tip: "#506a3c", backlight: 0.15 },
  wildSedgeDry: { type: "grass", base: "#1a1a10", tip: "#66663f", backlight: 0.15 },
  wildFern: { type: "grass", base: "#1a2c18", tip: "#48663e", backlight: 0.2 },
  ground: { type: "image", footstep: "leaves", map: `${T}wild-floor-leaves.webp`, size: [2.6, 2.6], tint: "#8a8880", roughness: 1 },
  stone: { type: "rock", a: "#4a5050", b: "#767c78", moss: "#2f3a26", mossLight: "#4c573a", lichen: "#a3aa9a", mossAmount: 0.62, lichenAmount: 0.45, relief: 1.2, scale: 1.3 },
  logMoss: { type: "rock", a: "#2f3524", b: "#3f4a2c", moss: "#24341c", mossLight: "#40562c", lichen: "#7f8a70", mossAmount: 0.92, lichenAmount: 0.12, relief: 0.6, scale: 2 },
  bark: { type: "image", map: `${T}wild-bark-oak.webp`, normal: `${T}wild-bark-oak-normal.webp`, relief: 1.5, size: [0.5, 0.5], tint: "#6e6a60", roughness: 0.95 },
}

type P2 = [number, number]
type Ring = [number, number, number]
const PATH: P2[] = [[1.5, 40], [0.5, 30], [-1.5, 20], [-1.2, 11], [0.2, 3], [1.8, -5], [1.2, -14], [-1, -23], [-3, -33], [-2, -44], [-1, -56]]
// Where people stand, walk and lie, and the small clearing they fight in.
const LEVEL: Ring[] = [[-1.2, 12.5, 1], [-0.6, 4.6, 1.2], [6.2, -3.4, 2], [-5.3, -0.8, 1.4], [2.6, -8.6, 1], [2, -5.4, 2.6], [-2.4, -0.9, 1.8], [4.2, 6.4, 0.7], [-4.6, 9.2, 0.7], [-4.4, 13.2, 0.7], [8, -7.5, 1.2], [11, -8.5, 1.4], [-5.6, -1.2, 1]]
// Where the cameras stand, the owlbear's way in and out, and the lines the shots look along.
const OPEN: Ring[] = [
  [2.2, 21.5, 2.4], [-6.5, 10.5, 2], [3.2, 4.5, 2], [-4.7, 7.1, 2], [-7.85, 0.3, 1.6], [-0.2, -5.9, 1.6], [-3.6, -4.6, 1.6],
  [2.5, -6, 6.5], [6, -4, 3.5], [8, -7.5, 2.2], [10, -8.2, 2.2], [12, -9, 2], [14, -5, 2], [17, -5, 2], [-3, 2, 3.4], [-4.5, 6, 2.6], [1.5, 1, 3],
  [-7.4, -2.8, 4.6], [-3.5, 9.5, 2.2], [-1.4, 14, 3], [0.5, 18, 2.6],
]

export function dressWild(set: LookSet) {
  const clear = ((set.objects as Part[]).find((o) => o.id === "near-trees")?.clear ?? []) as Ring[]
  const open = [...OPEN, ...clear.filter((c) => c[2] >= 5)]
  const grown = (tree: Record<string, unknown>, more: Record<string, unknown> = {}) => {
    const { type: _, id, at, yaw, weight: _w, ...as } = tree
    return { type: "wildTree", ...(id ? { id } : {}), ...(at ? { at } : {}), ...(yaw === undefined ? {} : { yaw }), kind: tree.kind, ...(tree.height ? { height: tree.height } : {}), path: PATH, open, bare: LEVEL, as: { type: "tree", ...as }, ...more }
  }
  // The set's cut grass, ferns and cards of mist give way. Its trunks, rocks, log and fallen branches, which fire can catch, stay.
  const gone = new Set(["grass", "mist", "fern"])
  // An unnamed part is seeded by its place in the list, so it keeps that place as its name once others are gone.
  set.objects = (set.objects as Part[]).map((part, i) => (part.id === undefined ? ({ ...part, id: String(i) } as Part) : part)).flatMap((part) => {
    const item = part.item as { type: string } | undefined
    if (gone.has(part.type) || (part.type === "scatter" && item && gone.has(item.type))) return []
    if (part.type === "groundDisc") return [{ ...part, at: [0, -0.3, 0] } as unknown as Part]
    if (part.type === "tree") return [grown(part, part.id === "great-oak" ? { great: true, girth: 0.92, taller: 1.15, detail: 3 } : {}) as unknown as Part]
    if (part.type === "scatter" && part.items) {
      const far = part.id === "far-trees"
      return [{ ...part, items: (part.items as { item: Record<string, unknown> }[]).map((i) => ({ ...i, item: grown(i.item, far ? { detail: 0 } : {}) })) } as unknown as Part]
    }
    return [part]
  })
  set.objects.push({ type: "wildFloor", id: "wild-floor", path: PATH, width: 1.5, area: [-34, -46, 34, 46], level: LEVEL, open } as unknown as Part)
}

export const WILD_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  wildWood: WILD_MATERIALS,
  params: { isobox: "-12,-15,12,22", isowhole: "1", isohaze: "1", isofill: "0.5", isovignette: "0.36", paint: "0", bloom: "on", dof: "on", dofReach: "0.5", figenv: "0.22", figrim: "9cc4e8,0.42" },
  rim: { owlbear: 0.4 },
  shots: {
    arrival: { iso: "9,-17.6,20.2,62", isoat: "0.5,0,7" },
    wide: { iso: "6,14,44,36", isoat: "0.5,1,2.5" },
    play: { iso: "8,32,36,26", isoat: "0.5,2.5" },
  },
  atmosphere: {
    // The moon stands off to the right of the trail and behind the beast. Deep in the wood it is nearly black.
    sun: { direction: [0.72, 0.8, -0.22], color: "#a9cdf0", intensity: 3.1 },
    hemisphere: { sky: "#86a2ca", ground: "#3a474c", intensity: 2.2 },
    sky: { horizon: "#111f36", mid: "#0c1626", zenith: "#0b121e", gain: 0.5, clouds: 0, stars: 0, moon: 0 },
    glow: "#3a5a80",
    fog: { density: 0.0175, color: "#0f1a2b", start: 12, ground: { density: 0.06, level: -0.25, height: 0.85, color: "#30455f", start: 10, wisp: 0.85 } },
    environment: 0.28,
    exposure: 1.1,
    grade: "neutral",
    wind: 0.4,
    post: { contrast: 0.2, saturation: 1, vignette: 0.32 },
  },
}
