// Thalbern's Forest Home as Opus 5.6 builds it: a fieldstone and board cottage under a steep roof of mossy shakes, in a
// broadleaf wood the early sun comes through. The set keeps its walls, steps, rocks, trunks, marks and cameras, and nothing
// solid moves. Shapes: packages/stage/src/builders/homestead.ts and greenwood.ts. Textures: scripts/stage-textures-wood.mjs.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { WILD_MATERIALS } from "./wild-wood"

type Part = LookSet["objects"][number] & Record<string, unknown>
type P2 = [number, number]
type Ring = [number, number, number]
const T = "/stage/textures/"
const image = (map: string, more: Record<string, unknown>): MaterialSpec => ({ type: "image", map: `${T}${map}.webp`, normal: `${T}${map}-normal.webp`, shade: true, ...more }) as MaterialSpec
const still = { shadow: false, mirrored: false }
// Undyed linen, coloured by its vertices.
const goods = (tint: string, roughness: number, more: object = {}) => ({ type: "image", floor: false, map: `${T}fair-linen.webp`, size: [0.5, 0.5], tint, roughness, shade: true, ...more }) as MaterialSpec
const leaves = (map: string, color: string, backlight: number, more: object = {}) => ({ type: "foliage", color, map: `${T}${map}.webp`, round: true, edges: false, sway: 0.3, backlight, roughness: 1, ...more }) as MaterialSpec

export const GREEN_MATERIALS: Record<string, MaterialSpec> = {
  greenBark: image("wood-oak", { relief: 3.8, tint: "#9a968a", roughness: 0.95 }),
  greenTwig: image("wood-oak", { relief: 1.6, tint: "#c4b49c", roughness: 0.95, shadow: false }),
  greenLog: image("wood-oak", { relief: 2.6, tint: "#c4b294", roughness: 0.95 }),
  greenCut: goods("#ffffff", 0.95),
  greenMoss: { type: "grass", base: "#4c5622", tip: "#7c8234", backlight: 0.15 },
  greenPale: image("wild-bark-aspen", { relief: 1, tint: "#cfcabb", roughness: 0.92 }),
  greenLeaf: leaves("wood-boughs", "#c9c786", 0.75),
  greenLeafLit: leaves("wood-boughs", "#d0cd8a", 0.75, { shadow: false }),
  greenLeafDark: leaves("wood-boughs", "#8b9654", 0.5),
  greenFar: leaves("wood-boughs", "#878d50", 0.45, { shadow: false }),
  greenBush: leaves("wood-bush", "#97aa68", 0.35, { roughness: 0.55 }),
  greenBushDark: leaves("wood-bush", "#a9b274", 0.3, still),
  greenHeart: { type: "plain", color: "#0e160a", roughness: 1 },
  greenFern: leaves("wood-fern", "#cfe0a4", 0.5, still),
  greenFernDark: leaves("wood-fern", "#93aa74", 0.35, still),
  greenTurf: leaves("wood-turf", "#a8b468", 0.4, still),
  greenTurfDark: leaves("wood-turf", "#8fa458", 0.35, still),
  greenLitter: leaves("wood-litter", "#bcae7c", 0.1, still),
  greenBlade: { type: "grass", base: "#2c3f14", tip: "#6f8c34", backlight: 0.35 },
  greenStraw: { type: "grass", base: "#5a5230", tip: "#9c8a50", backlight: 0.2 },
  greenBits: goods("#ffffff", 0.9, { double: true, ...still }),
  greenSward: image("wood-sward", { footstep: "soft", relief: 1.4, tint: "#a9b46e", roughness: 1, antiTile: 0.7, ...still }),
  greenMould: { ...WILD_MATERIALS.wildDuff, tint: "#a8937a", ...still } as MaterialSpec,
  greenSlab: image("wood-rock", { footstep: "stone", relief: 1.4, tint: "#8e8e86", roughness: 0.92, shadow: false }),
}
const MATERIALS: Record<string, MaterialSpec> = {
  ...GREEN_MATERIALS,
  oathGranite: image("oath-granite", { footstep: "stone", relief: 1.5, tint: "#a39a86", roughness: 0.92 }),
  oathMoss: image("oath-turf", { footstep: "soft", relief: 2.6, tint: "#8f8a3c", roughness: 1, shadow: false }),
  oathPile: { type: "grass", base: "#444c1e", tip: "#6e752c", backlight: 0.1 },
  homeStone: image("wood-rock", { relief: 1.7, size: [1.15, 1.15], tint: "#8f9194", roughness: 0.95 }),
  homeBoards: image("wyrm-planks", { size: [1, 2.3], relief: 2.8, tint: "#c0a88c", roughness: 0.96 }),
  homeShakes: { type: "image", map: `${T}wood-shakes.webp`, normal: `${T}wyrm-planks-normal.webp`, size: [1, 1.5], relief: 2.4, tint: "#a19b8e", roughness: 1, shade: true },
  homeHewn: { type: "image", map: `${T}wood-hewn.jpg`, normal: `${T}wood-hewn-normal.jpg`, relief: 2, size: [0.9, 1.5], tint: "#ac9272", roughness: 0.92, shade: true },
  homeDark: { type: "plain", color: "#0b0806", roughness: 1 },
  homeIron: goods("#3a3532", 0.6, { metalness: 0.5 }),
  homeClay: goods("#8a5238", 0.95),
  homeWax: goods("#ffeccb", 0.5),
  homeGlass: { type: "glass", color: "#ffd9a0", opacity: 0.35, roughness: 0.25, emissive: "#ff9a3c", emissiveIntensity: 2.2 } as MaterialSpec,
  homeMoss: image("oath-turf", { relief: 2, tint: "#9c9a40", roughness: 1, shadow: false }),
  homeFur: { type: "grass", base: "#434c1e", tip: "#646c2a", backlight: 0.1 },
  homeWicker: goods("#c89a62", 0.85, { size: [0.2, 0.2] }),
  homeHide: goods("#8a5a38", 0.7),
  homeCloth: goods("#c8b48c", 0.98, { size: [0.22, 0.22], double: true }),
  wyrmFlame: { type: "plain", color: "#000000", roughness: 1, emissive: "#ff9a38", emissiveIntensity: 5 },
  wyrmHalo: { type: "fire", color: "#ff9a3c", intensity: 0.4, form: "halo" },
}

// The way to the sun: over the player's right shoulder.
const SUN: Ring = [0.42, 0.62, 0.62]
// The front of the house, its roof and the path, where the sun has to land.
const POOLS: [number, number, number, number][] = [[-2, 2, -2.6, 2.6], [2, 2, -2.6, 2.6], [-0.5, 5, -4.5, 2.4], [0.2, 0, 0.8, 2.4]]
const PATH: P2[] = [[0, -2], [0.2, 7], [0.6, 14], [0.2, 24]]
const EYES: P2[] = [[-0.8, 3.5], [3.8, 4.5], [-7.5, 15], [0, 0]]
// Where he stands and walks, and where the cameras do.
const LEVEL: Ring[] = [[-2.1, -1.6, 0.7], [0, -1.6, 0.8], [1.4, -0.9, 0.6], [-3, -1, 0.5], [0.6, 18, 0.7]]
const OPEN: Ring[] = [[-0.8, 3.5, 0.7], [-0.61, 1.23, 0.5], [3.8, 4.5, 0.4], [-7.5, 15, 0.8]]
// No leaf hangs low over the yard, the path and the lines the cameras look along.
const SKY: Ring[] = [[0, -4, 7.2], [-0.4, 1.5, 4.4], [0.3, 6, 3.6], [1.9, 2, 3], [0.6, 12, 3.4], [0.5, 19, 3], [-6, 12, 3.6], [-4, 7, 3.6], [-2, 3, 3.4]]
const FEET: Ring[] = [[-3.4, 0.6, 1.5], [-3.9, -1.8, 0.95], [4, -1.6, 0.85], [-5, -4, 0.7], [6.5, 3.5, 0.9]]

export function dressHome(set: LookSet) {
  const gone = new Set(["grass", "fern", "trail"])
  const grown = (tree: Record<string, unknown>, more: Record<string, unknown> = {}) => {
    const { type: _, id, at, yaw, weight: _w, ...as } = tree
    const form = tree.kind === "pine" ? "column" : tree.kind === "birch" ? "pale" : "fork"
    return { type: "woodTree", ...(id ? { id } : {}), ...(at ? { at } : {}), ...(yaw === undefined ? {} : { yaw }), ...(tree.height ? { height: tree.height } : {}), form, eyes: EYES, open: SKY, sun: SUN, pools: POOLS, as: { type: "tree", ...as }, ...more }
  }
  const kept = ({ id, at, yaw, ...as }: Record<string, unknown>) => ({ type: "woodHeld", ...(id ? { id } : {}), ...(at ? { at } : {}), ...(yaw === undefined ? {} : { yaw }), as })
  // An unnamed part is seeded by its place in the list, so it keeps that place as its name once others are gone.
  set.objects = (set.objects as Part[]).map((part, i) => (part.id === undefined ? ({ ...part, id: String(i) } as Part) : part)).flatMap((part) => {
    const item = part.item as { type: string } | undefined
    if (gone.has(part.type) || (part.type === "scatter" && item && gone.has(item.type))) return []
    if (part.type === "groundDisc") return [{ ...part, at: [0, -0.5, 0] } as unknown as Part]
    if (part.id === "cottage") return [{ ...part, children: [...(part.children as Record<string, unknown>[]).map(kept), { type: "woodCottage", id: "homestead" }] } as unknown as Part]
    if (part.type === "rock") { const { type, id, at, size, ...as } = part as unknown as Record<string, unknown>; return [{ type: "oathRock", id, at, size, moss: 0.72, flat: 0.72, damp: 120, as: { type, size, ...as } } as unknown as Part] }
    if (part.id === "front-oak") return [grown(part, { great: true, detail: 3, fork: 0.4, low: 0, tall: 1, clear: 5, leafy: 1.7, glade: 0.45, girth: 0.62, still: LEVEL }) as unknown as Part]
    if (part.type === "tree") return [grown(part, { form: "fork", detail: 3, low: 5, clear: 3.2, tall: 0.95, leafy: 1.9, glade: 0.45 }) as unknown as Part]
    if (part.type === "scatter" && part.items) return [{ ...part, items: (part.items as { item: Record<string, unknown> }[]).map((i) => ({ ...i, item: grown(i.item, { leafy: 2.3, glade: 0.48, low: i.item.kind === "oak" ? 5 : i.item.kind === "pine" ? 3 : 2 }) })) } as unknown as Part]
    if (item?.type === "bush") return [{ ...part, item: { type: "woodShrub", eyes: EYES, as: item } } as unknown as Part]
    if (["sack", "cylinder", "torus"].includes(part.type)) return [kept(part as unknown as Record<string, unknown>) as unknown as Part]
    return [part]
  })
  const behind = set as unknown as { backdrops?: unknown[]; life?: { dust?: { count: number } } }
  behind.backdrops = []
  if (behind.life?.dust) behind.life = { ...behind.life, dust: { ...behind.life.dust, count: 90 } }
  const put = (type: string, id: string, more: Record<string, unknown>) => set.objects.push({ type, id, ...more } as unknown as Part)
  put("woodGear", "gear-pack", {})
  // The leaf that hangs in over the porch, from the tree behind the player's shoulder.
  put("woodBough", "near-bough", { from: [6.6, 4.1, -0.6], to: [3.05, 3.05, 0.95], leafy: 1.1 })
  put("woodLog", "windfall", { from: [-4.7, -0.55], to: [-1.95, 0.05], girth: 0.19 })
  // Bushes set by hand where the cameras look for them.
  for (const [i, [x, zed, size, tall]] of ([[1.72, 1.05, 1.6, 0.62], [3.3, -0.7, 1.3, 0.7], [-4.7, -2.6, 1.2, 0.9], [4.7, 0.5, 1.5, 0.75], [-7.4, 9.6, 1.9, 0.75], [-5.6, 1.6, 1.1, 0.7], [5.1, -4.4, 1.7, 1], [-5.6, -6.4, 1.8, 1], [3, 8.6, 1.5, 0.7], [-2.4, 14.4, 1.4, 0.7]] as const).entries())
    put("woodShrub", `near-bush-${i}`, { at: [x, zed], size, tall, eyes: EYES })
  // Trees behind the player, between the sun and the clearing. Their shade breaks over the turf and the path.
  for (const [i, [x, zed, height]] of ([[3.6, 21.5, 17], [8.6, 24, 19], [-2.6, 23.5, 18], [12.5, 19.5, 18], [1.2, 28, 20], [-8.4, 25, 17], [6.4, 30, 20]] as const).entries())
    put("woodTree", `sun-tree-${i}`, { at: [x, zed], height, form: "fork", detail: 1, low: 5, clear: 5, leafy: 1.9, eyes: EYES, open: SKY, sun: SUN, pools: POOLS, glade: 0.4 })
  // The wood runs on past the set's own trees, which end at sixty metres. These block nothing.
  for (const [id, area, count] of [["deep-north", [-100, -108, 100, -66], 120], ["deep-west", [-100, -66, -58, 60], 80], ["deep-east", [58, -66, 100, 60], 80], ["deep-south", [-100, 50, 100, 92], 110]] as const)
    put("scatter", id, { area, count, items: [{ weight: 0.6, item: { type: "woodTree", form: "column", detail: 0, leafy: 1.6, low: 1 }, vary: { height: [16, 24] } }, { weight: 0.4, item: { type: "woodTree", detail: 0, leafy: 1.8, low: 2 }, vary: { height: [13, 19] } }] })
  put("woodFloor", "wood-floor", {
    area: [-26, -28, 26, 30], path: PATH, level: LEVEL, open: OPEN, feet: [...FEET, [0, -2.5, 0.2]], worn: [[-3.4, 0.6, 2], [0.4, -1.8, 1.7], [1.7, -1.6, 0.9], [-2.1, -1.8, 0.6]],
    tall: [[2.9, 3.1, 0.7], [3.9, 2.5, 0.9], [-1.55, 1.25, 0.3], [2.3, 4.6, 0.6], [4.8, 4, 0.8], [-9, 11.5, 1.2]],
    fern: [[-2.2, 1.7, 0.5], [2.9, 0.2, 0.62], [3.7, 0.3, 0.7], [2.6, -1, 0.5], [-4.4, 1.9, 0.6], [2.7, 2.2, 0.5], [1.6, 3.4, 0.42], [-4.6, 0.1, 0.5], [3.3, 1.6, 0.6], [-5.2, 10.4, 0.6], [-3.6, 9.6, 0.5], [2.1, 6.4, 0.5]],
  })
}

export const HOME_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  homestead: MATERIALS,
  params: { isobox: "-11,-11,9,12", isowhole: "1", isohaze: "1", isofill: "0.5", isovignette: "0.28", paint: "0", bloom: "on", dof: "on", dofReach: "0.2", figenv: "0.3" },
  shots: {
    play: { iso: "8,30,34,26", isoat: "-0.5,0" },
  },
  atmosphere: {
    // Over the player's right shoulder and through the leaves of the near trees, so the front of the cottage is dappled.
    sun: { direction: SUN, color: "#ffd79a", intensity: 11, shadow: { left: -26, right: 26, top: 26, bottom: -26, near: 10, far: 420 } },
    hemisphere: { sky: "#c6d4d4", ground: "#74705a", intensity: 2.5 },
    sky: { horizon: "#9ca688", mid: "#b2ba94", zenith: "#b9c69a", clouds: 0 },
    glow: "#ffe6b0",
    fog: { density: 0.016, color: "#9ca688", start: 20 },
    environment: 0.42,
    exposure: 1.27,
    grade: "neutral",
    wind: 0.4,
    post: { contrast: 0.2, saturation: 1.02, vignette: 0.26 },
  },
}
