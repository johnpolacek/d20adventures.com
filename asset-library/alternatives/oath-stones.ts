// The Old Standing Stones as Opus 5.6 raises them: five oath stones of silver-lichened granite in a glade of deep turf,
// where the night wood of the Valkarr Forest Trail opens on the river, the moon and the snows. The set keeps its stones,
// rocks, trees, river, marks and cameras, and nothing solid moves. Shapes: packages/stage/src/builders/oath.ts.
// Textures: scripts/stage-textures-oath.mjs, and the range from scripts/stage-mountains.mjs.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { WILD_MATERIALS } from "./wild-wood"

type Part = LookSet["objects"][number] & Record<string, unknown>
type P2 = [number, number]
type Ring = [number, number, number]
const T = "/stage/textures/"
const image = (map: string, more: Record<string, unknown>): MaterialSpec => ({ type: "image", map: `${T}${map}.webp`, normal: `${T}${map}-normal.webp`, shade: true, ...more }) as MaterialSpec

const BARK = image("oath-bark", { relief: 1.9, tint: "#a9a598", roughness: 0.95 })
const LEAVES = { ...WILD_MATERIALS.wildLeaves, map: `${T}oath-sprays.webp`, color: "#c4d2c0", backlight: 0.3 } as MaterialSpec
const DARK = { ...WILD_MATERIALS.wildLeavesDark, map: `${T}oath-sprays.webp`, color: "#8a9c8c" } as MaterialSpec
const CLUMP: MaterialSpec = { type: "foliage", color: "#e4eee6", map: `${T}oath-crown.webp`, round: true, sway: 0.3, backlight: 0.2, roughness: 1, shadow: false }
const MATERIALS: Record<string, MaterialSpec> = {
  ...WILD_MATERIALS,
  // Small things on the ground throw no shadow of their own and are not looked for in the river, which halves their cost.
  wildDuff: { ...WILD_MATERIALS.wildDuff, shadow: false, mirrored: false } as MaterialSpec,
  wildEarth: { ...WILD_MATERIALS.wildEarth, shadow: false, mirrored: false } as MaterialSpec,
  wildLitter: { ...WILD_MATERIALS.wildLitter, shadow: false, mirrored: false } as MaterialSpec,
  wildLeaves: LEAVES,
  wildLeavesDark: DARK,
  // The near wood wears its own copies, since the river, seen across it, only ever shows the far one.
  wildBark: BARK,
  oathBark: { ...BARK, mirrored: false } as MaterialSpec,
  oathCrown: { ...LEAVES, mirrored: false } as MaterialSpec,
  oathCrownDark: { ...DARK, mirrored: false } as MaterialSpec,
  oathClump: CLUMP,
  oathClumpDark: { ...CLUMP, color: "#9aaba0" } as MaterialSpec,
  oathNear: { ...CLUMP, color: "#d2dfcf", mirrored: false, shadow: true } as MaterialSpec,
  oathNearDark: { ...CLUMP, color: "#93a596", mirrored: false } as MaterialSpec,
  oathSward: { type: "foliage", color: "#a3b58e", map: `${T}oath-grass.webp`, round: true, sway: 0.25, backlight: 0.15, roughness: 1, shadow: false, mirrored: false },
  oathSwardDark: { type: "foliage", color: "#748a64", map: `${T}oath-grass.webp`, round: true, sway: 0.25, backlight: 0.1, roughness: 1, shadow: false, mirrored: false },
  oathLeaves: { ...WILD_MATERIALS.wildScrub, map: `${T}oath-sprays.webp`, color: "#76897a", backlight: 0.2, mirrored: false } as MaterialSpec,
  oathGranite: image("oath-granite", { footstep: "stone", relief: 1.5, tint: "#8b918f", roughness: 0.88 }),
  oathGraniteDry: image("oath-granite", { mirrored: false, footstep: "stone", relief: 1.5, tint: "#8b918f", roughness: 0.88 }),
  oathMoss: image("oath-turf", { mirrored: false, shadow: false, footstep: "soft", relief: 2.2, tint: "#808a60", roughness: 1 }),
  oathPile: { type: "grass", base: "#222c16", tip: "#546238", backlight: 0.1 },
  oathTurf: image("oath-turf", { mirrored: false, shadow: false, footstep: "soft", relief: 1.3, tint: "#7a8872", roughness: 1, antiTile: 0.7 }),
  oathBlade: { type: "grass", base: "#18231a", tip: "#62804f", backlight: 0.12 },
  oathTall: { type: "grass", base: "#1b251a", tip: "#748a60", backlight: 0.15 },
  oathBloom: { type: "image", floor: false, map: `${T}sail-canvas.jpg`, tint: "#ffffff", roughness: 0.8, shade: true, double: true, shadow: false, mirrored: false } as MaterialSpec,
  water: { type: "water", color: "#030a11", reflect: 2.2, ripple: 0.6, flow: [-0.1, 1], mirror: 0.7, glint: 0.8, glade: { way: [0.23, 0.3, -0.95], color: "#cfe2f4", gain: 1.1 } },
}

// Where the players mostly look from.
const EYE: P2 = [0.4, 12]
const CLUMPS = ["oathNear", "oathNearDark"]
const SUIT = { wildBark: "oathBark", wildLeaves: "oathCrown", wildLeavesDark: "oathCrownDark" }
const PATH: P2[] = [[0.6, 34], [0.4, 20], [0.6, 13], [0.5, 8], [0.1, 4.5], [-0.6, 1.5], [-1.6, -1.2]]
// The set's river, its near edge and its far one.
const NEAR: P2[] = [[4.6, 74], [5, 30], [5.2, 14], [5, 7], [4.6, 2.5], [4.4, -3], [5, -10], [6.4, -20], [8.4, -40], [11, -70], [14, -110], [22, -240]]
const FAR: P2[] = [[42, -240], [36, -170], [31, -110], [28, -70], [26, -40], [24.5, -20], [23.5, -8], [23, 2], [23.5, 14], [24, 30], [24.5, 74]]
// Each stone as it is cut, how it leans and where its moss lies.
const STONES: Record<string, Record<string, unknown>> = {
  "stone-1": { dry: true, cut: "oath", lean: 1.5, damp: 150, moss: 1, shoulder: 0.8, star: 2.75 },
  "stone-2": { dry: true, cut: "widow", lean: -2, damp: 20, moss: 1.35, shoulder: 0.5 },
  "stone-3": { dry: true, cut: "needle", lean: 2.5, damp: 60, moss: 0.95 },
  "stone-4": { cut: "tooth", lean: 1, damp: 35, moss: 1 },
  "stone-5": { dry: true, cut: "broken", lean: -4, damp: 200, moss: 1.25 },
}
const FEET: Ring[] = [[-5, -0.8, 1.3], [-3, -3.8, 1.05], [-0.4, -4.6, 0.8], [3.5, 1.7, 0.85], [-6.6, 3.8, 0.9], [1.9, -4.6, 0.6], [5, -1.4, 0.95], [5.4, 9.5, 0.85]]
// Where people stand, and where the cameras do.
const LEVEL: Ring[] = [[-1.4, -1.4, 0.8], [0.9, 3.6, 0.8], [-1.3, 0.4, 0.9], [0.6, 24, 0.7], [4, -3.5, 0.5]]
const OPEN: Ring[] = [[0, 10.5, 1.1], [3, 13, 0.9], [0.8, 24, 1.2], [-5.75, 5.6, 0.8], [-1.3, 1.8, 1.2]]
// No bough hangs lower than a head over the glade, the path and the lines the shots look along.
const SKY: Ring[] = [[-4.6, 0.4, 2.8], [-1.3, 0.4, 7.4], [0, 8, 5.4], [0.5, 14, 4.2], [0.6, 20, 3.4], [0.6, 26, 3.4], [-5.75, 5.6, 2.4], [3, 13, 4]]

export function dressOath(set: LookSet) {
  const grown = (tree: Record<string, unknown>, more: Record<string, unknown> = {}) => {
    const { type: _, id, at, yaw, weight: _w, ...as } = tree
    return { type: "wildTree", ...(id ? { id } : {}), ...(at ? { at } : {}), ...(yaw === undefined ? {} : { yaw }), kind: tree.kind, ...(tree.height ? { height: tree.height } : {}), path: PATH, open: SKY, bare: [...LEVEL, [-1.3, 0.4, 4.5], [0.4, 9, 2.4]], as: { type: "tree", ...as }, ...more }
  }
  const oak = ({ type: _, kind: _k, id, at, yaw, weight: _w, ...as }: Record<string, unknown>, detail: number) => ({ type: "oathOak", ...(id ? { id } : {}), ...(at ? { at } : {}), ...(yaw === undefined ? {} : { yaw }), ...(as.height ? { height: as.height } : {}), detail, seen: [-1, 4], broad: 0.88, low: detail ? 0.27 : 0.07, as: { type: "tree", kind: _k, ...as } })
  const gone = new Set(["grass", "mist", "fern", "flagstones"])
  set.objects = (set.objects as Part[]).map((part, i) => (part.id === undefined ? ({ ...part, id: String(i) } as Part) : part)).flatMap((part) => {
    const item = part.item as { type: string } | undefined
    if (gone.has(part.type) || (item && gone.has(item.type))) return []
    const { type, id, at, yaw, height, width, depth, size, flat, ...rest } = part as unknown as Record<string, unknown>
    const place = { id, ...(at ? { at } : {}), ...(yaw === undefined ? {} : { yaw }) }
    if (type === "groundDisc") return [{ ...part, at: [0, -0.62, 0] } as unknown as Part]
    // The water lies a hand below the turf, so the bank has a lip.
    if (id === "river") { const points = part.points as P2[]; return [{ ...part, points: [[4.6, 74], ...points, [24.5, 74]], at: [0, -0.16, 0] } as unknown as Part] }
    if (type === "standingStone") {
      const { lean, materials: _m, ...as } = rest
      return [{ type: "oathStone", ...place, height, width, depth, ...STONES[id as string], as: { type, height, width, depth, lean, ...as } } as unknown as Part]
    }
    if (type === "rock") {
      const [x, , zed] = (at as number[]).length > 2 ? (at as number[]) : [(at as number[])[0], 0, (at as number[])[1]]
      const { materials: _m, ...as } = rest
      return [{ type: "oathRock", ...place, size, flat, ...(id === "fallen-stone" ? { long: 1.38, moss: 0.42, damp: 100 } : { moss: 0.42 }), ...(x > 20 || (x > 4.9 && zed < 0) ? { wet: 0.35 } : {}), as: { type, size, flat, ...as } } as unknown as Part]
    }
    if (id === "river-oak") return [oak(part, 1) as unknown as Part]
    if (type === "tree") return [grown(part, { detail: 3, leafy: 2.6, low: 0.24, taller: 1.1, suit: SUIT, clump: CLUMPS, seen: EYE, clear: 7.4 }) as unknown as Part]
    if (type === "scatter" && part.items) {
      const far = id !== "near-woods"
      // Across the river the wood is oak, seen whole, with a fir's head over it far off here and there. An oak that stands
      // where the set has a fir keeps the fir's trunk (`as`), so what is solid does not change.
      type Item = { weight?: number; item: Record<string, unknown> }
      const items = (part.items as Item[]).flatMap((i): Item[] => {
        const fir = i.item.kind === "pine"
        if (!far) return [{ ...i, item: grown(i.item, { suit: SUIT, most: 2, clump: CLUMPS, seen: EYE, clear: 7.4, leafy: 2.4, ...(fir ? {} : { low: 0.27, taller: 1.1 }) }) }]
        const round = { ...i, item: { ...oak(i.item, id === "far-bank" ? 1 : 0), ...(fir ? { tall: 0.78 } : {}) } }
        if (!fir || id === "far-bank") return [round]
        return [{ ...i, weight: 0.1, item: grown(i.item, { detail: 0, leafy: 1.4 }) }, { ...round, weight: i.weight! - 0.1 }]
      })
      return [{ ...part, items } as unknown as Part]
    }
    if (item?.type === "bush") return [{ ...part, item: { type: "oathShrub", fine: id === "bushes" ? 1 : id === "undergrowth" ? 0.2 : 0, as: item } } as unknown as Part]
    return [part]
  })
  set.objects.push({
    type: "oathGlade", id: "oath-glade", area: [-30, -44, 7.6, 38], path: PATH, glade: [-1.3, 1, 6.2], near: NEAR, far: FAR,
    flags: [{ points: [[-3.6, 0.9], [-1.4, 1.5], [1.5, 0.7]], width: 3.4, size: [0.42, 0.8] }, { points: PATH, width: 1.9, size: [0.26, 0.56] }],
    level: LEVEL, feet: FEET, open: OPEN,
    tall: [[4.6, 9.2, 1], [4.4, 10.6, 0.8], [4.2, 7.6, 0.8], [3.6, 6.1, 0.6], [4.4, 5.6, 0.7], [4.7, 11.9, 0.8], [2.6, 10.6, 0.5], [-3.4, 6.9, 0.5], [2.9, 1.2, 0.5], [4.6, 0, 0.7], [-5.9, 0.7, 0.6], [2.7, 9.2, 0.45], [4.6, 15, 1.1], [4.4, 18, 1.2]],
    fern: [[-2.95, 3.55], [-1.75, 5.1], [1.5, 8.7], [-3.75, 4.5], [2, 9.7], [3.3, 7.5], [-2.9, 8.3], [-6.4, 6.9], [3.9, 11.6], [-2.2, 20.4], [2.4, 20.8]],
    yarrow: [[1.7, 6.7], [2.1, 6.9], [3.2, 7.2], [2.8, 6.6], [1.2, 9.6], [1.5, 9.9], [3.1, 10.1], [2.6, 8.4], [3.8, 9.1], [-2, 7.7], [-3.1, 5.4], [-3.4, 3.9], [2.3, 19.6], [-1.1, 19.2]],
    heather: [[-4.2, 4.45, 0.7], [-3.5, 5.2, 0.6], [-4.4, 7.6, 0.8], [-1.9, 8.6, 0.6], [3.4, 8.8, 0.5], [-4.9, 3.6, 1.2], [-6.2, 5.6, 1.3], [-4.2, 6.6, 0.9], [-5.6, 1.6, 0.9], [-3.4, 9.2, 1], [4.4, 5.9, 0.7], [-3.2, 14.4, 1.2], [2.9, 16.8, 0.8], [-2.6, 19.6, 1], [-3.9, 3.3, 0.6], [4.3, 8.1, 0.6]],
  } as unknown as Part)
  // Downstream, where the set has no trees, the wood closes on both banks. These block nothing.
  const wood = { type: "wildTree", path: PATH, detail: 0, leafy: 1.6, low: 0.25, taller: 1.1 }
  for (const [id, area] of [["downstream-near", [-80, 44, 1, 108]], ["downstream-far", [27, 42, 96, 108]], ["downstream-end", [-6, 78, 40, 104]]] as const)
    set.objects.push({ type: "scatter", id, area, count: id === "downstream-end" ? 40 : 42, items: [{ weight: 0.88, item: { type: "oathOak", detail: 0, low: 0.08, seen: [-1, 4] }, vary: { height: [12, 18] } }, { weight: 0.12, item: { ...wood, kind: "pine" }, vary: { height: [15, 22] } }] } as unknown as Part)
  const behind = set as unknown as { backdrops?: unknown[]; land?: { hills: number } }
  // The set's own far hills stood up as a flat blue wall behind the ranger. They lie low here.
  if (behind.land) behind.land = { ...behind.land, hills: 0.4 }
  behind.backdrops = [
    // The moon's face, laid just over the sky's own, and the stars about it.
    { map: `${T}oath-moon.webp`, arc: 110, yaw: -7.8, bottom: 6, top: 42, radius: 890, feather: 0.04, gain: 1.05, haze: 0 },
    { map: `${T}oath-clouds.webp`, arc: 360, yaw: 0, bottom: 4, top: 60, radius: 900, feather: 0, gain: 0.5, haze: 0 },
    { map: `${T}oath-peaks.webp`, arc: 120, yaw: -34, bottom: -4, top: 36, radius: 620, feather: 0.06, gain: 0.35, haze: 0.2 },
    // Stars over the rest of the sky.
    { map: `${T}oath-stars.webp`, arc: 252, yaw: 172.2, bottom: 6, top: 56, radius: 890, feather: 0.01, gain: 0.9, haze: 0 },
  ]
}

export const OATH_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  oathStones: MATERIALS,
  params: { isobox: "-11,-9,9,15", isowhole: "1", isohaze: "1", isofill: "0.5", isovignette: "0.32", paint: "0", bloom: "on", dof: "on", dofReach: "0.12", figenv: "0.24", figrim: "a8c8ea,0.4" },
  shots: {
    stones: { iso: "0,12,24,40", isoat: "-0.6,0.5" },
    play: { iso: "8,30,34,26", isoat: "-0.5,1.5" },
  },
  atmosphere: {
    // Over the player's right shoulder, so the stones' faces carry it and their left sides fall dark.
    sun: { direction: [0.66, 0.62, 0.42], color: "#bcd3ee", intensity: 2.7, disc: [0.13, 0.3, -0.95] },
    hemisphere: { sky: "#83a1c8", ground: "#2a382e", intensity: 1.45 },
    sky: { horizon: "#294660", mid: "#0f2032", zenith: "#040a14", gain: 0.36, clouds: 0, stars: 0, moon: 1.1 },
    glow: "#3a5c7e",
    fog: { density: 0.0085, color: "#1a2d42", start: 16, ground: { density: 0.036, level: -0.3, height: 0.95, color: "#4b6479", start: 20, wisp: 0.85 } },
    environment: 0.3,
    exposure: 1.32,
    grade: "neutral",
    wind: 0.4,
    post: { contrast: 0.32, saturation: 0.99, vignette: 0.3 },
  },
}
