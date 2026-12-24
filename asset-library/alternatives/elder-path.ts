// The old forest path as Opus 5.6 builds it: the oldest trees in the Valkarr, squat and burled, with moss to their knees and
// roots running across the trail, and blue mist standing between them. The set keeps its trunks, path, stones, logs, marks
// and cameras. Shapes: packages/stage/src/builders/elderwood.ts. Textures:
// scripts/stage-textures-road.mjs.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { finish, image, leaves, named, own, place, ROAD_MATERIALS, still } from "./high-road"

type P2 = [number, number]
type Ring = [number, number, number]
type Part = LookSet["objects"][number] & Record<string, unknown>
type Spec = Record<string, unknown>
const T = "/stage/textures/"

const ELDER_MATERIALS: Record<string, MaterialSpec> = {
  ...ROAD_MATERIALS,
  elderBark: image("wood-oak", { relief: 2, tint: "#5e6060", roughness: 0.96, matte: true }),
  elderHide: image("road-mossbark", { footstep: "soft", relief: 2.4, tint: "#cfcd9a", roughness: 1, matte: true }),
  elderPelt: image("road-pelt", { footstep: "soft", relief: 2.2, tint: "#d3d588", roughness: 1, matte: true }),
  elderFloor: image("road-mossfloor", { footstep: "soft", relief: 3, tint: "#c6cc92", roughness: 1, matte: true, antiTile: 0.7, ...still }),
  elderShag: leaves("road-shag", "#b8a868", 0.35, still),
  elderShagDark: leaves("road-shag", "#808c62", 0.25, still),
  elderBits: { type: "image", floor: false, map: `${T}road-tarnish.webp`, size: [0.5, 0.5], tint: "#ffffff", roughness: 1, matte: true, double: true, shade: true, ...still } as MaterialSpec,
  elderLeaf: leaves("road-sprigs", "#a29a66", 0.8),
  elderLeafLit: leaves("road-sprigs", "#a29a66", 0.8, { shadow: false }),
  elderLeafDark: leaves("road-sprigs", "#5f6a50", 0.4, still),
  elderLeafFar: leaves("road-puffs", "#9c9354", 0.85, still),
  oathMoss: image("oath-turf", { footstep: "soft", relief: 2.6, tint: "#7c7a30", roughness: 1, shadow: false }),
  roadBed: image("road-silt", { footstep: "gravel", relief: 2.4, tint: "#93a8ae", roughness: 0.36, antiTile: 0.6, ...still }),
  roadStone: image("wood-rock", { footstep: "stone", relief: 1.8, tint: "#74888f", roughness: 0.7 }),
  greenFern: leaves("wood-fern", "#8c9a5c", 0.35, still),
  greenFernDark: leaves("wood-fern", "#5f7350", 0.25, still),
}

const PATH: P2[] = [[0.2, 22], [0.4, 12], [-0.3, 3], [0.5, -7], [1.4, -17], [0.6, -29], [-0.8, -44], [-2, -60]]
const LAND = { road: PATH, flat: [6, 6], bank: 1.6, fall: 1.2, dip: 0, rise: 0 }
// The moss heaps up at the feet of the great trees.
const FEET: P2[] = [[-3.5, 3], [3.8, -2], [-3.9, -12], [4.6, -16], [-3.1, -25], [3.4, -31], [-4.6, 12], [4.2, 9], [-3, -40], [3.6, -46]]
const SUN: Ring = [0.6, 0.56, -0.36]
const EYES: P2[] = [[0.6, 14], [2.6, 1.5], [-0.5, -24], [-1.8, 0.6], [0.2, 2]]
// Where the three stand, and the lines the cameras look along.
const STILL: Ring[] = [[-0.25, 4.6, 0.5], [0.8, 5.4, 0.4], [-1.2, 5.7, 0.5]]
const LANE: Ring[] = [[0.3, 20, 2.6], [0.4, 14, 2.8], [0, 8, 2.8], [-0.2, 3, 2.8], [0.2, -4, 2.8], [0.8, -10, 2.8], [1.3, -17, 2.8], [1, -24, 2.8], [0.5, -30, 2.8], [2.6, 1.5, 1]]
const POOLS: [number, number, number, number][] = [[-0.3, 0.8, 5.2, 1.7], [1.6, 0, 8.6, 1.3], [2.2, 0, 2.6, 1.6], [-1.8, 0, -1, 1], [0.6, 0, -7, 1.8], [-1.4, 0, -14, 1.5], [1.3, 0, -18.4, 1], [-3.2, 1.4, 4.4, 1]]

const GROUND = { land: LAND, knolls: FEET.map(([x, z]) => [x, z, 2.6, 0.16]), still: STILL }

export function dressElder(set: LookSet) {
  const gone = new Set(["grass", "trail", "lightShaft"])
  const elder = { type: "elderTree", eyes: EYES, path: PATH, still: STILL, open: LANE, clear: 5.2, sight: 60, sun: SUN, pools: POOLS }
  set.objects = named(set).flatMap((part) => {
    const items = part.items as { weight?: number; item: Spec; vary?: Spec }[] | undefined
    if (gone.has(part.type) || part.id === "ferns") return []
    if (part.type === "groundDisc") return [{ ...part, at: [0, -20, 0] } as unknown as Part]
    if (part.type === "tree") return [{ ...elder, ...place(part), ground: GROUND, height: part.height, girth: part.girth, reach: 1.25, leafy: 0.8, tone: (part.at as number[])[1] === 9 ? 1.9 : 1, as: own(part) } as unknown as Part]
    if (part.type === "rock") return [{ type: "oathRock", ...place(part), size: part.size, flat: 0.6, moss: 1.3, as: own(part) } as unknown as Part]
    if (part.type === "log") return [{ type: "woodHeld", ...place(part), as: own(part) } as unknown as Part]
    if (part.id === "far-canopy") return [{ ...part, items: items!.map((i) => ({ ...i, item: { type: "roadOn", land: LAND, as: own(i.item), child: { ...elder, grand: false, stout: 1.3, most: 1, tone: 0.5 } } })) } as unknown as Part]
    if (part.id === "canopy") return [{ ...part, items: items!.map((i) => ({ ...i, item: { type: "roadOn", land: LAND, as: own(i.item), child: { ...elder, grand: i.item.kind === "ancient", stout: i.item.kind === "ancient" ? 1.4 : 1.2, most: 1, tone: 0.62 } } })) } as unknown as Part]
    return [part]
  })
  // The wood goes on past the last tree drawn, rank behind rank, into blue mist.
  finish(set, [0, 180].map((yaw) => ({ map: `${T}road-mist.webp`, arc: 180, yaw, bottom: -13, top: 37, radius: 66, feather: 0, gain: 0.95, haze: 0.3 })), 220)
  const put = (type: string, id: string, more: Spec) => set.objects.push({ type, id, ...more } as unknown as Part)
  // More trunks stand behind the ones the set counts, rank on rank into the mist.
  let seed = 1
  const roll = (a: number, b: number) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a) }
  for (let i = 0; i < 130; i++) {
    const [x, z] = [(i % 2 ? 1 : -1) * roll(9, 44), roll(-78, 48)]
    set.objects.push({ ...elder, id: `rank-${i}`, at: [x, -0.8, z], yaw: roll(0, 360), height: roll(17, 26), grand: false, stout: roll(0.7, 1.5), detail: 0, reach: 0, leafy: 0.6, tone: 0.42 } as unknown as Part)
  }
  put("elderFloor", "path-floor", {
    ground: GROUND, area: [-15, -52, 15, 24], eyes: [[0.5, 9], [0.4, -17.5], [0.4, 9], [0.2, -18], [0, 0]], width: 1.1, worn: [[-0.2, 5, 1.1]],
    ferns: [[-2.6, 7.6, 0.6], [3.4, 5.6, 0.7], [-5.4, -2.4, 0.9], [5.6, 2.4, 0.8], [2.8, -9.4, 0.6], [-2.9, -19, 0.7], [-6.4, 7.4, 0.9], [2.4, 11.6, 0.4], [-2.4, 0.2, 0.4], [-2.2, -21.4, 0.4]],
  })
  put("elderLog", "fallen-log", { from: [-10, -19.75], to: [-4, -16.25], girth: 0.5, ground: GROUND })
}

export const ELDER_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  elderPath: ELDER_MATERIALS,
  params: { isobox: "-8,-24,8,14", isowhole: "1", isohaze: "1", isofill: "0.5", isovignette: "0.3", paint: "0", bloom: "on", dof: "on", dofReach: "0.3", figenv: "0.36" },
  shots: { play: { iso: "8,30,36,28", isoat: "0,2" } },
  atmosphere: {
    sun: { direction: SUN, color: "#ffeeb0", intensity: 14, shadow: { left: -30, right: 30, top: 30, bottom: -30, near: 10, far: 420, size: 4096 } },
    hemisphere: { sky: "#7cacbe", ground: "#4c5c4c", intensity: 2.7 },
    sky: { horizon: "#58767e", mid: "#8d9c80", zenith: "#a7ab7c", clouds: 0 },
    glow: "#fff0b4",
    fog: { density: 0.022, color: "#4c7074", start: 10 },
    environment: 0.3,
    exposure: 1.2,
    grade: "neutral",
    wind: 0.35,
    post: { contrast: 0.2, saturation: 1.02, vignette: 0.3, bloomThreshold: 2.2, bloomStrength: 0.05 },
  },
}
