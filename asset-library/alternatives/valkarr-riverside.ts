// The Valkarr beside the river at first light, where Covert Cargo ends, as Opus 5.6 builds it. It is the forest of The
// Midnight Summons an hour before sunrise and somewhere else in it: no trail, a deep floor of moss between an old oak and
// the water, and mist among trees bent the way the ones by the trail are. Shapes: packages/stage/src/builders/riverwood.ts.
// Textures: scripts/stage-textures-riverside.mjs. The set is written by scripts/stage-sets/valkarr-riverside.ts from the
// same lines as here.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { finish, leaves, named, own, place, ROAD_MATERIALS, still } from "./high-road"
import type { Made } from "./made"

type P2 = [number, number]
type Ring = [number, number, number]
type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"

// ── The place ────────────────────────────────────────────────────────────────
// Metres. The party walks from +z toward -z, with the river on their left (-x).
export const WATER = -0.62
export const NEAR: P2[] = [[-9, -75], [-6, -58], [-8, -42], [-10, -27], [-9.2, -17], [-6.4, -8.5], [-4.7, -2], [-4.5, 3], [-5, 10], [-4.6, 20], [-3.8, 32], [-3, 46], [-2.4, 75]]
export const FAR: P2[] = [[-24, -75], [-19, -58], [-21, -42], [-23, -28], [-23.5, -14], [-22.5, 0], [-23.5, 20], [-23, 46], [-22, 75]]
export const WALK: P2[] = [[2.6, 46], [1.6, 26], [0.2, 12], [0, 4], [0.7, -6], [1.7, -16], [2.4, -28], [1.6, -50]]
export type Oak = { id: string; at: P2; form: string; girth: number; yaw?: number; scale?: number; detail?: number; leafy?: number; tone?: number }
// The trees with a name in the picture, and the bent ranks behind them, near ones first.
export const OAKS: Oak[] = [
  { id: "great-oak", at: [5.3, -2.6], form: "great", girth: 1.05, detail: 2, leafy: 1 },
  { id: "mid-oak", at: [-1.9, -14.5], form: "mid", girth: 0.85, yaw: 20, detail: 1 },
  { id: "other-oak", at: [5.6, -21], form: "other", girth: 0.85, yaw: 200, detail: 1 },
  { id: "river-oak", at: [-2.3, 15.5], form: "mid", girth: 0.7, yaw: 130, scale: 0.85, detail: 1 },
  { id: "arch-oak", at: [8.2, 8.6], form: "arch", girth: 0.62, yaw: 185, detail: 1 },
  { id: "crook-oak", at: [6.6, 16.5], form: "crook", girth: 0.56, yaw: 205, scale: 1.05, detail: 1 },
  { id: "bole-oak", at: [4.8, 24.5], form: "arch", girth: 0.6, yaw: 165, scale: 0.95, detail: 1 },
  { id: "back-oak", at: [11.5, -8.5], form: "crook", girth: 0.56, yaw: 80 },
  { id: "side-oak", at: [13, 2], form: "bole", girth: 0.5, yaw: 30 },
  { id: "bend-oak", at: [-5.2, -27], form: "crook", girth: 0.56, yaw: 10 },
  { id: "low-oak", at: [0.2, -32], form: "arch", girth: 0.62, yaw: 190 },
  { id: "deep-oak", at: [10.2, -29.5], form: "arch", girth: 0.62, yaw: 150 },
]
export const PINES: [string, number, number, number, number, number?][] = [["tall-pine", -6.1, -15.6, 25, 0.44, 0.52], ["pine-back", 14.5, -15.5, 24, 0.4], ["pine-side", 15.5, 8, 26, 0.42], ["pine-deep", -7.4, -38, 24, 0.4], ["pine-right", 9.6, -14.6, 21, 0.34, 0.5]]
// Mossy stones, [x, z, size, how flat].
export const ROCKS: [number, number, number, number][] = [[-2.75, 2.2, 0.62, 0.62], [3.55, 0.9, 0.5, 0.6], [2.55, 2.75, 0.36, 0.5], [1.45, 3.9, 0.26, 0.5], [-3.9, -1.9, 0.5, 0.5], [-4.6, -5.4, 0.7, 0.55], [-5.4, -7.3, 0.55, 0.5], [-1.5, -6.4, 0.36, 0.4], [-0.6, -9.3, 0.3, 0.4], [-2.2, -7.3, 0.62, 0.6], [-3.1, -6, 0.5, 0.55], [3.5, -7.2, 0.5, 0.6], [2.5, -8.2, 0.42, 0.5], [3.9, 6.4, 0.45, 0.5], [-3.8, 9.5, 0.6, 0.5]]

const STILL: Ring[] = [[-0.35, 3, 0.5], [0.4, 4.4, 0.4], [-1.5, 4.2, 0.5], [0.2, 0, 0.4], [0.9, -5, 0.4], [5.3, -2.6, 3.4]]
const FEET: [number, number, number, number][] = [
  [5.3, -2.6, 2.6, 0.3], [-1.9, -14.5, 3.4, 0.7], [5.6, -21, 3, 0.4], [-2.3, 15.5, 2.6, 0.45], [8.2, 8.6, 2.6, 0.2], [6.6, 16.5, 2.4, 0.3], [-6.1, -15.6, 1.8, 0.35],
  [2.9, 2.1, 1.1, 0.2], [-2.9, 3.4, 1, 0.16], [3.4, -7.4, 1.3, 0.24], [-2.5, -7.1, 1.2, 0.22], [2.1, -10.6, 1, 0.12],
]
const LAND = { near: NEAR, far: FAR, water: WATER, feet: FEET, still: STILL, walk: WALK }
// Where the pictures are taken from: behind the party, and ahead of them looking back.
const EYES: P2[] = [[-0.5, 9], [1, -12]]

// ── Its stuff ────────────────────────────────────────────────────────────────
const bark = { type: "image", floor: false, map: `${T}riverside-bark.webp`, normal: `${T}riverside-bark-normal.webp`, relief: 1.7, roughness: 1, matte: true, shade: true } as const
const linen = (tint: string, more: Spec = {}) => ({ type: "image", floor: false, map: `${T}fair-linen.webp`, size: [0.5, 0.5], tint, roughness: 1, matte: true, shade: true, ...still, ...more }) as MaterialSpec
const MATERIALS: Record<string, MaterialSpec> = {
  ...ROAD_MATERIALS,
  riverFloor: { type: "image", map: `${T}riverside-moss.webp`, normal: `${T}riverside-moss-normal.webp`, relief: 1.7, tint: "#a0b6dc", roughness: 1, matte: true, shade: true, footstep: "soft", antiTile: 0.5, ...still } as MaterialSpec,
  riverPile: { type: "image", floor: false, map: `${T}riverside-moss.webp`, normal: `${T}riverside-moss-normal.webp`, relief: 1.3, tint: "#b0c0e2", roughness: 1, matte: true, shade: true, pile: 14, ...still } as MaterialSpec,
  riverStems: { type: "image", floor: false, map: `${T}riverside-stems.webp`, tint: "#bac4f0", roughness: 1, matte: true, shade: true, double: true, pile: 14, ...still } as MaterialSpec,
  // The great oak is never seen in the river, and costs it too much to draw there.
  riverBark: { ...bark, tint: "#a4b1b0", mirrored: false } as MaterialSpec,
  riverBarkMid: { ...bark, tint: "#909e9c", mirrored: false } as MaterialSpec,
  riverBarkFar: { ...bark, tint: "#7e8890", relief: 1.2, ...still } as MaterialSpec,
  riverDead: { type: "image", floor: false, map: `${T}wood-hewn.jpg`, normal: `${T}wood-hewn-normal.jpg`, relief: 1.6, size: [0.5, 0.9], tint: "#8f8a80", roughness: 0.95, matte: true, shade: true } as MaterialSpec,
  riverLeafOne: leaves("riverside-leaf", "#b8beb8", 0.45, { edges: undefined, mirrored: false }),
  riverLeaf: leaves("riverside-oak", "#a2acae", 0.4),
  riverLeafLow: leaves("riverside-oak", "#75827a", 0.3),
  riverLeafMidLow: leaves("riverside-rosette", "#84908a", 0.12, still),
  riverLeafMid: leaves("riverside-rosette", "#b0bcb2", 0.18, still),
  riverLeafFar: leaves("riverside-rosette", "#a4aea6", 0.15, still),
  riverLeafFarLow: leaves("riverside-rosette", "#727c78", 0.1, still),
  riverCrown: leaves("riverside-rosette", "#ccdac0", 0.12, { shadow: false, sway: 0 }),
  riverCrownLow: leaves("riverside-rosette", "#2e3731", 0.06, { shadow: false, sway: 0 }),
  riverIvy: leaves("riverside-ivy", "#b0baa6", 0.3, { edges: undefined, mirrored: false, sway: 0.15 }),
  riverSprig: leaves("riverside-sprig", "#8f9c86", 0.35, { ...still, sway: 0.1 }),
  riverBeard: leaves("riverside-lichen", "#b6c0b0", 0.3, { ...still, sway: 0.6 }),
  riverBlade: leaves("riverside-blade", "#c2c8ae", 0.35, still),
  riverBladeDark: leaves("riverside-blade", "#9aa28c", 0.28, still),
  riverHerb: leaves("riverside-herb", "#b6c8b4", 0.35, still),
  riverHerbDark: leaves("riverside-herb", "#8ca492", 0.3, still),
  riverFern: leaves("riverside-fern", "#c8d2bc", 0.32, still),
  riverFernDark: leaves("riverside-fern", "#a8b49e", 0.25, still),
  riverFallen: leaves("riverside-fallen", "#8a8072", 0.05, { ...still, sway: 0 }),
  riverStem: linen("#ffffff"),
  riverBloom: linen("#fffaf2"),
  oathGranite: { ...ROAD_MATERIALS.oathGranite, tint: "#85888e" } as MaterialSpec,
  oathMoss: { ...ROAD_MATERIALS.oathMoss, tint: "#7f8a58" } as MaterialSpec,
  roadBark: { ...ROAD_MATERIALS.roadBark, tint: "#7c7f82" } as MaterialSpec,
  riverFarTree: leaves("road-far", "#46544c", 0.1, { shadow: false, sway: 0 }),
  // The willows wear the river pier's.
  berthBark: { type: "image", map: `${T}bark-willow.jpg`, normal: `${T}bark-willow-normal.jpg`, relief: 1.8, size: [1, 1.4], tint: "#847c74", roughness: 0.95, shade: true },
  riverWithy: leaves("berth-willow", "#c6d6ba", 0.45, { shadow: false, sway: 0.7 }),
  riverWithyDark: leaves("berth-willow", "#5c6c5e", 0.18, { shadow: false, sway: 0.7 }),
  riverReed: linen("#ffffff"),
  riverPlume: linen("#ffffff"),
  mist: { type: "mist", color: "#a8999f", opacity: 0.13 },
  water: { type: "water", color: "#0b1013", reflect: 0.74, rise: 0.25, ripple: 0.55, flow: [0.1, 1], mirror: 1, mirrorCast: false, glint: 0.6 },
}

// ── Building it ──────────────────────────────────────────────────────────────
function dress(set: LookSet) {
  const oaks = new Map(OAKS.map((o) => [o.id, o]))
  const open: Ring[] = [[-0.5, 9, 5], [-0.4, 4, 3.4], [0, -1, 2.4], [0.6, -6, 3], [1, -12, 5], [1.4, -17, 2.6]]
  set.objects = named(set).flatMap((part) => {
    const id = String(part.id)
    // The level ground is kept for its plan, out of sight under the real one.
    if (id === "ground" || id === "far-ground") return [{ ...part, at: [0, -6, 0] } as unknown as Part]
    const oak = oaks.get(id)
    if (oak) return [{ type: "riverOak", ...place(part), yaw: oak.yaw ?? 0, as: own(part), land: LAND, form: oak.form, scale: oak.scale ?? 1, detail: oak.detail ?? 0, leafy: oak.leafy ?? 1, tone: oak.tone ?? 1, open, ivy: oak.form === "great" } as unknown as Part]
    // The tall one by the water is an oak drawn up straight, and not a pine.
    if (id === "tall-pine") return [{ type: "riverOak", ...place(part), yaw: 40, as: own(part), land: LAND, form: "mast", detail: 1, open } as unknown as Part]
    const pine = PINES.find(([p]) => p === id)
    if (pine) return [{ type: "riverOn", ...place(part), as: own(part), land: LAND, sink: 0.2, child: { type: "roadFir", height: pine[3], girth: pine[4], skirt: pine[5] ?? 0.2, wide: 0.15, full: 0.85, eyes: EYES, open, clear: 5 } } as unknown as Part]
    if (part.type === "rock") return [{ type: "riverOn", ...place(part), as: own(part), land: LAND, sink: 0.1, child: { type: "oathRock", size: part.size, flat: part.flat, moss: 0.78, damp: 200 } } as unknown as Part]
    return [part]
  })
  const put = (type: string, id: string, more: Spec) => set.objects.push({ type, id, ...more } as unknown as Part)
  put("riverFloor", "moss", { land: LAND, area: [-46, -80, 60, 80], deep: [-9, -15, 9.5, 11], eyes: [...EYES, [0, 2], [0, -5]], fine: 0.125, oak: [5.3, -2.6] })
  // The ranks go on into the mist, bent this way and that.
  let seed = 11
  const roll = (a: number, b: number) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a) }
  const taken: P2[] = [...OAKS.map((o) => o.at), ...PINES.map(([, x, z]): P2 => [x, z])]
  const shoreAt = (line: P2[], z: number) => { const i = Math.max(1, line.findIndex(([, q]) => q >= z)); const [[x0, z0], [x1, z1]] = [line[i - 1], line[i]]; return x0 + ((x1 - x0) * (z - z0)) / (z1 - z0) }
  const walkAt = (z: number) => shoreAt([...WALK].reverse(), Math.max(-49, Math.min(45, z)))
  for (let i = 0, tries = 0; i < 51 && tries < 4000; tries++) {
    const [x, z] = [roll(-9, 46), roll(-68, 66)]
    if (x < shoreAt(NEAR, z) + 2 || Math.abs(x - walkAt(z)) < 3.4 || (x < 12 && z > -24 && z < 26)) continue
    if (taken.some(([a, b]) => Math.hypot(a - x, b - z) < 4.6)) continue
    taken.push([x, z])
    i++
    put("riverOak", `rank-${i}`, { at: [x, z], yaw: roll(0, 360), land: LAND, form: ["arch", "crook", "bole", "other", "bole"][i % 5], scale: roll(0.75, 1.25), tone: 0.8 })
  }
  // Across the water, a low wood with willows let down to the river before it.
  const far: [number, number, number][] = []
  for (let i = 0; i < 420; i++) { const z = roll(-120, 130); const x = shoreAt(FAR, Math.max(-74, Math.min(74, z))) - 9 - roll(0, 1) ** 1.6 * 42; far.push([x, z, roll(0, 1) < 0.3 ? roll(9, 11.5) : roll(6, 9.5)]) }
  const crowns: [number, number, number][] = []
  for (let z = -76; z < 84; z += roll(1.8, 4)) crowns.push([shoreAt(FAR, Math.max(-74, Math.min(74, z))) - roll(2.6, 9), z, roll(0, 1) < 0.3 ? roll(7, 8.6) : roll(4.4, 6.6)])
  for (let i = 0; i < 150; i++) { const a = roll(-0.5, 0.5); far.push([a * 60 - 16, -74 - roll(0, 40), roll(12, 22)]) }
  for (let i = 0; i < 90; i++) far.push([roll(14, 74), -74 - roll(0, 30), roll(12, 22)])
  for (let i = 0; i < 110; i++) far.push([roll(-24, 70), 78 + roll(0, 40), roll(6, 12)])
  // Straight trunks stand close behind the bent ones, in the mist.
  const boles: [number, number, number][] = []
  for (let i = 0, tries = 0; i < 150 && tries < 4000; tries++) {
    const [x, z] = [roll(-9, 50), roll(-74, 70)]
    if (x < shoreAt(NEAR, z) + 2.5 || Math.abs(x - walkAt(z)) < 2.6 || (x < 11 && z > -30 && z < 30) || taken.some(([a, b]) => Math.hypot(a - x, b - z) < 2.4)) continue
    taken.push([x, z])
    i++
    boles.push([x, z, roll(0.24, 0.46)])
  }
  // And these by hand, one behind another where the pictures look into it.
  boles.push([-0.6, 41, 0.34], [-3.6, -25, 0.3], [-2.2, -30, 0.34], [0, -27.5, 0.26], [4, -26, 0.3], [5, -31, 0.34], [7.4, -27, 0.3], [8.6, -33, 0.36], [3.6, -37, 0.3], [-0.6, -39, 0.3], [3.2, 27, 0.26], [4.8, 33, 0.3], [6.8, 29, 0.3], [8.8, 34, 0.3], [2.2, 37, 0.28], [9.6, 27, 0.3], [6, 39, 0.32], [11, 31, 0.3])
  put("riverFar", "far-wood", { land: LAND, trees: far, boles, crowns, fringe: [-60, 66] })
  const willow = (id: string, x: number, z: number, tall: number, lean: number) => put("riverWillow", id, { at: [x, z], land: LAND, tall, lean })
  willow("willow-a", -22.6, -25, 6.6, 20)
  willow("willow-b", -23.2, 15, 6.4, -10)
  willow("willow-c", -23.2, 26, 5.8, 15)
  willow("willow-d", -22.8, 39, 6.2, 0)
  willow("willow-e", -24.4, -4, 6.4, 10)
  put("riverReeds", "reeds", { water: WATER, stands: [[-4.7, 2.6, 0.4, 48], [-5, 1.3, 0.35, 34], [-5.3, -3.6, 0.45, 40], [-6, -5.2, 0.5, 52], [-6.6, -7.2, 0.5, 52], [-7.4, -9.4, 0.5, 40], [-9, -14, 0.9, 30], [-5.2, 6.4, 0.4, 24], [-5.4, 12, 0.8, 26], [-5, 18, 0.9, 26], [-9.8, -21, 0.9, 20], [-22.4, -17, 1.4, 40], [-22, -7, 1.4, 40], [-22.4, 8, 1.4, 40], [-22.6, 22, 1.4, 40]] })
  put("riverGrowth", "growth", {
    land: LAND, area: [-10, -46, 24, 44], eyes: EYES,
    open: [[-0.5, 9, 2.6], [1, -12, 2.4], [0, 4, 1.6], [0, 0, 1.4], [0.6, -5, 1.4]],
    lush: [[3.6, 2.6, 1.4], [-3.2, 3.6, 1.2], [3.2, -8.6, 1.5], [-2.9, -7.6, 1.4], [7.6, 1.6, 2.4], [6.4, -7.4, 2.4], [-3.4, -10.6, 2], [9, -3, 2.4], [5.5, 6, 2.2]],
    broad: [[-2.5, 4.9, 0.95], [-2.95, 4.2, 1.1], [-3.3, 4.9, 1.15], [-3.4, 3.4, 1.1], [-3.75, 4.1, 1.15], [-2.75, 3.2, 0.8], [-3.9, 2.5, 1], [-3.1, 2.3, 0.8], [-2.9, 5.6, 1], [3.1, 2.3, 0.8], [3.9, 2.2, 1], [2.9, 4.2, 0.9], [3.5, 3.9, 1], [-3.3, -7.2, 1], [-3.7, -6.4, 1.05], [-2.8, -8.4, 0.95], [-3.9, -7.6, 1.1], [-4.1, -5.4, 1], [3.6, -8.8, 0.9], [3.2, -8.3, 0.8], [-2.4, -9.2, 0.85], [-5.3, -8.6, 1], [-4.9, -6.9, 0.95], [-4.5, -4.4, 1], [-4, -3, 0.9], [-3.8, -1.2, 0.95], [-3.9, 6.6, 0.95], [-4, 8.2, 0.95]],
    fern: [[-3.9, 1.4, 0.7], [2.35, 3.5, 0.78], [3.3, 3.1, 0.95], [3, 1.5, 0.8], [4.4, 1.6, 0.9], [3.5, -8.1, 0.86], [3.9, -6.9, 0.9], [2.9, -6.7, 0.6], [-2, -8, 0.72], [-2.9, -7.9, 0.86], [7, 0.9, 0.95], [6.6, -6, 0.9], [-4, -8.6, 0.8], [-3.5, -3.6, 0.6]],
    parsley: [[1.95, 3.6, 0.8], [2.2, 3.15, 0.62], [3.7, 0.2, 0.95], [3.5, 0.5, 0.7], [-2.35, 2.95, 0.62], [-2.9, 1.3, 0.55], [-3.6, 0.3, 0.6], [-1.5, -7.9, 0.6], [-2.4, -6.3, 0.66], [-3, -5.3, 0.6], [3, -7.6, 0.75], [2.55, -7.1, 0.6], [-2, -4.7, 0.5], [-1.2, -11, 0.6]],
  })
  for (const [i, [x, z, w, h, n]] of ([[4, -19, 26, 4.6, 2], [3, -27, 34, 6.4, 3], [5, -38, 50, 9, 3], [9, 27, 30, 4.6, 1], [14, 42, 44, 6, 1]] as number[][]).entries()) put("mist", `mist-${i}`, { at: [x, -0.4, z], width: w, height: h, layers: n, spacing: 4 })
  finish(set, [], 0)
}

export const VALKARR_RIVERSIDE: Made = { dress }

const SUN: Ring = [-0.84, 0.42, 0.12]
export const RIVERSIDE_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "valkarr-riverside", materials: MATERIALS },
  lean: true,
  params: { isobox: "-14,-20,14,14", isowhole: "1", isohaze: "1", isofill: "0.4", isovignette: "0.24", paint: "0", bloom: "on", figenv: "0.35" },
  shots: { wide: { iso: "4,26,34,30", isoat: "0,0,-2" }, play: { iso: "4,26,34,30", isoat: "0,0,-2" } },
  atmosphere: {
    sun: { direction: SUN, color: "#ffc2a8", intensity: 2.1, shadow: { left: -26, right: 26, top: 26, bottom: -26, near: 10, far: 420, size: 4096 } },
    hemisphere: { sky: "#c6bac6", ground: "#4e4c4c", intensity: 2.35 },
    sky: { horizon: "#fa947a", mid: "#e89486", zenith: "#c2848e", gain: 1.14, clouds: 0.26, stars: 0, moon: 0 },
    glow: "#f0c0a4",
    fog: { density: 0.0062, color: "#827c80", start: 12, ground: { density: 0.008, level: -0.6, height: 1.6, color: "#968a92", start: 20, wisp: 0.7 } },
    environment: 0.35,
    exposure: 1.42,
    grade: "neutral",
    wind: 0.25,
    post: { contrast: 0.14, saturation: 0.96, vignette: 0.24, bloomThreshold: 2, bloomStrength: 0.06 },
  },
}
