// The Marquis Road as Opus 5.6 builds it: the old Asterian highway along a wooded hillside above the Mordava, with Dmitri
// Volkov's caravan on it, and the same road farther on under giant trees, where Borina sets out her table. The sets keep
// their wagons, shrine, milestone, trunks, marks and cameras, and nothing solid moves. Shapes:
// packages/stage/src/builders/highroad.ts and roadside.ts. Textures: scripts/stage-textures-road.mjs.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { GREEN_MATERIALS } from "./homestead"
import { WILD_MATERIALS } from "./wild-wood"

type Part = LookSet["objects"][number] & Record<string, unknown>
type P2 = [number, number]
type Ring = [number, number, number]
type Spec = Record<string, unknown>
const T = "/stage/textures/"
export const image = (map: string, more: Spec): MaterialSpec => ({ type: "image", map: `${T}${map}.webp`, normal: `${T}${map}-normal.webp`, shade: true, ...more }) as MaterialSpec
export const still = { shadow: false, mirrored: false }
const goods = (tint: string, roughness: number, more: object = {}) => ({ type: "image", floor: false, map: `${T}fair-linen.webp`, size: [0.5, 0.5], tint, roughness, shade: true, ...more }) as MaterialSpec
export const leaves = (map: string, color: string, backlight: number, more: object = {}) => ({ type: "foliage", color, map: `${T}${map}.webp`, round: true, edges: false, sway: 0.3, backlight, roughness: 1, ...more }) as MaterialSpec

export const ROAD_MATERIALS: Record<string, MaterialSpec> = {
  ...GREEN_MATERIALS,
  oathGranite: image("oath-granite", { footstep: "stone", relief: 1.5, tint: "#b0a692", roughness: 0.92 }),
  oathMoss: image("oath-turf", { footstep: "soft", relief: 2.6, tint: "#8f8a3c", roughness: 1, shadow: false }),
  oathPile: { type: "grass", base: "#444c1e", tip: "#6e752c", backlight: 0.1 },
  roadBark: image("wild-bark-pine", { relief: 2.4, tint: "#a08c78", roughness: 0.95 }),
  roadFir: leaves("road-fir", "#8fae9c", 0.35, { shadow: false }),
  roadTier: leaves("road-tiers", "#789890", 0.25),
  roadFirDark: leaves("road-fir", "#6f8876", 0.25, still),
  roadLeaf: leaves("road-puffs", "#aeb89e", 0.45),
  roadLeafLit: leaves("road-puffs", "#aeb89e", 0.45, { shadow: false }),
  roadLeafDark: leaves("road-puffs", "#86a096", 0.35, still),
  roadLeafFar: leaves("road-puffs", "#94ac90", 0.3, still),
  roadBroad: goods("#ffffff", 1, { map: `${T}road-tarnish.webp`, double: true, ...still }),
  roadFar: leaves("road-far", "#8fb0a6", 0.2, { ...still, sway: 0 }),
  roadSward: image("wood-sward", { footstep: "soft", relief: 1.4, tint: "#b4bd74", roughness: 1, antiTile: 0.7, ...still }),
  roadMould: { ...WILD_MATERIALS.wildDuff, tint: "#9a8f70", ...still } as MaterialSpec,
  roadBed: image("road-bed", { footstep: "gravel", relief: 1.1, tint: "#c9b9a0", roughness: 1, antiTile: 0.6, ...still }),
  roadStone: image("wood-rock", { footstep: "stone", relief: 1.7, tint: "#b6b9b8", roughness: 0.93 }),
  roadTurf: leaves("wood-turf", "#a2b06c", 0.4, still),
  roadTurfDark: leaves("wood-turf", "#6f9268", 0.35, still),
  roadBlade: { type: "grass", base: "#22371c", tip: "#4c6430", backlight: 0.2 },
  roadStraw: { type: "grass", base: "#4a4628", tip: "#7a6c40", backlight: 0.1 },
  roadBits: goods("#ffffff", 0.9, { map: `${T}road-tarnish.webp`, double: true, ...still }),
  roadFarLand: image("wood-sward", { floor: false, relief: 0.6, tint: "#86a488", roughness: 1, ...still }),
  roadWater: { type: "plain", color: "#8fb0bc", roughness: 0.18 },
  roadCrag: image("wood-rock", { floor: false, relief: 2.4, tint: "#e2c8b2", roughness: 1, ...still }),
  roadTown: goods("#ffffff", 1, still),
  // By the wayside.
  roadMoss: image("oath-turf", { relief: 2, tint: "#9c9a40", roughness: 1, shadow: false }),
  roadSpring: { type: "glass", color: "#b4ccd0", opacity: 0.5, roughness: 0.05 },
  roadSilver: goods("#fff8e4", 0.45, { map: `${T}road-tarnish.webp`, metalness: 0.4 }),
  roadCanvas: goods("#d8c8a6", 0.96, { map: `${T}road-canvas.webp`, double: true }),
  roadRope: goods("#7e6438", 0.95, { map: `${T}road-canvas.webp`, size: [0.08, 0.08] }),
  roadCloth: goods("#ffffff", 0.95, { map: `${T}road-canvas.webp`, size: [0.3, 0.3], double: true }),
  roadMark: { type: "image", floor: false, map: `${T}volkov-mark.png`, roughness: 0.95, double: true, shade: true, shadow: false },
  roadHorn: { type: "plain", color: "#c8a060", roughness: 0.5 },
  roadCarpet: { type: "image", floor: false, map: `${T}road-carpet.webp`, normal: `${T}road-carpet-normal.webp`, relief: 1.1, tint: "#b8aa98", roughness: 1, double: true, shade: true },
  roadFringe: goods("#d8c49a", 0.95, { map: `${T}road-canvas.webp`, size: [0.05, 0.05], double: true }),
  roadWalnut: goods("#d08a56", 0.5, { map: `${T}road-tarnish.webp`, size: [0.4, 0.4] }),
  roadPewter: goods("#ece0c8", 0.36, { map: `${T}road-tarnish.webp`, metalness: 0.55 }),
  roadCards: { type: "image", floor: false, map: `${T}road-cards.webp`, roughness: 0.7, double: true, shade: true, shadow: false },
  roadPane: { type: "image", floor: false, map: `${T}road-pane.webp`, glow: 1.5, double: true, shade: true, shadow: false } as MaterialSpec,
  roadGlint: { type: "fire", form: "glint", color: "#dcb878", intensity: 0.62 },
  roadGlintDim: { type: "fire", form: "glint", color: "#a4a278", intensity: 0.3 },
  roadGlintPale: { type: "fire", form: "glint", color: "#fff0c4", intensity: 0.95 },
  roadGem: { type: "plain", color: "#1c5236", roughness: 0.12 },
  roadOrb: { type: "orb", color: "#05080a", glow: "#22343c", lens: `${T}road-crystal.webp` },
  wyrmPlanks: image("wyrm-planks", { size: [1, 2.3], relief: 2, tint: "#a88c68", roughness: 0.92 }),
  wyrmHewn: { type: "image", map: `${T}wood-hewn.jpg`, normal: `${T}wood-hewn-normal.jpg`, relief: 2, size: [0.9, 1.5], tint: "#a88a66", roughness: 0.88, shade: true },
  wyrmIron: goods("#4a4541", 0.6, { metalness: 0.5 }),
  wyrmPewter: goods("#8d867b", 0.5, { metalness: 0.55 }),
  wyrmGoods: goods("#ffffff", 0.8),
  wyrmWax: goods("#ffeccb", 0.5),
  wyrmFlame: { type: "plain", color: "#000000", roughness: 1, emissive: "#ff9a38", emissiveIntensity: 4 },
  wyrmHalo: { type: "fire", color: "#ff9a3c", intensity: 0.4, form: "halo" },
}

export const place = ({ id, at, yaw }: Spec) => ({ ...(id === undefined ? {} : { id }), ...(at ? { at } : {}), ...(yaw === undefined ? {} : { yaw }) })
// One of the set's parts without its place, for a new part to stand in for.
export const own = ({ id: _i, at: _a, yaw: _y, weight: _w, materials: _m, ...as }: Spec) => as
// An unnamed part is seeded by its place in the list, so it keeps that place as its name once others are gone.
export const named = (set: LookSet) => (set.objects as Part[]).map((part, i) => (part.id === undefined ? ({ ...part, id: String(i) } as Part) : part))
export const finish = (set: LookSet, sky: unknown[], dust: number) => {
  const behind = set as unknown as { backdrops?: unknown[]; life?: { dust?: { count: number } } }
  behind.backdrops = sky
  if (behind.life?.dust) behind.life = { ...behind.life, dust: { ...behind.life.dust, count: dust } }
}

// ── On the hillside ──────────────────────────────────────────────────────────
const ROAD: P2[] = [[5, 110], [3.4, 70], [2.2, 48], [1.5, 34], [0.6, 20], [0, 8], [-0.2, -4], [0.6, -16], [2.4, -30], [3, -46], [1.2, -64], [-1.8, -84]]
const LAND = { road: ROAD, flat: [6, 8.5], bank: 9, fall: 26, dip: 14, rise: 20 }
const SUN: Ring = [-0.55, 0.62, -0.35]
const EYES: P2[] = [[2.9, -2.6], [0.4, 4], [4.6, 4.6], [0.6, -6.2]]
// Where the view has to stay open: over the shrine to the valley, and down the road to the city.
// Where the wood is broad and round: along the foot of the bank, and between the wagons' heads and the firs that stand behind.
const WAGONS = [[0, 1.6, 9.6, 2.6], [0.6, 1.6, 18.4, 2.4], [0.4, 0.4, 4.4, 1.8], [-3.8, 0.2, 2.8, 2.6], [4.2, 0.2, 3.4, 1.9]]
const LEAFY: Ring[] = [[13, 9, 8], [11, 20, 5], [15, 26, 7], [10, 34, 5], [-12, 20, 7], [-10, 31, 5], [-18, 36, 9], [12, -6, 5], [-14, -20, 6], [22, 14, 7]]
const VIEW: Ring[] = [[-8.4, 6.4, 3.6], [-9.4, 13, 3.2], [-12.5, 1, 4.6], [-14, 9, 5.4], [-26, 3, 15], [-30, -16, 13], [-28, 20, 13], [-48, 0, 20], [-50, -30, 20], [-48, 30, 18], [-13, -9, 4], [-2, -98, 16], [-2, -120, 24], [-6, -150, 32], [-10, -190, 40]]
// The lines the cameras look along, where no bough hangs low.
const LANE: Ring[] = [[0, 30, 4.6], [0.3, 20, 4.6], [0, 10, 4.8], [0, 0, 5.6], [0, -10, 4.8], [1, -20, 4.6], [2.4, -30, 4.6], [3, -46, 4.6], [-4.6, -4.2, 3.4], [-6.4, 3.5, 2.6], [4.6, 4.6, 2.4]]
const ROADSIDE_FEET: Ring[] = [[-4.6, -4.1, 0.95], [3.4, -9, 0.34], [-6.4, 3.5, 0.6], [-7.2, 3.8, 0.5], [-5.6, 3.2, 0.5]]

export function dressRoad(set: LookSet) {
  const gone = new Set(["grass", "fern", "trail", "leafLitter"])
  const trunk = (tree: Spec) => {
    const as = own(tree)
    const oak = tree.kind === "oak"
    const child = oak
      ? { type: "roadOak", eyes: EYES, open: LANE, clear: 4.4, sun: SUN, pools: WAGONS }
      : { type: "roadOn", land: LAND, low: LEAFY, stub: { type: "roadOak", height: 7.4, sun: SUN, pools: WAGONS, wide: 1.05, low: 0.08, eyes: EYES, open: LANE, clear: 4 }, child: { type: "roadFir", eyes: EYES, open: LANE, clear: 4 } }
    return { type: "roadOn", land: LAND, as, child, low: VIEW, stub: { type: "woodShrub", spare: true, size: 1.8, eyes: EYES, full: 0.6 } }
  }
  set.objects = named(set).flatMap((part) => {
    const items = part.items as { weight?: number; item: Spec; vary?: Spec }[] | undefined
    if (gone.has(part.type)) return []
    if (part.type === "groundDisc") return [{ ...part, at: [0, -45, 0] } as unknown as Part]
    if (part.type === "wagon") return [{ type: "roadWagon", ...place(part), load: part.id === "4" ? "spice" : "cloth", as: own(part) } as unknown as Part]
    if (part.type === "shrine") return [{ type: "roadShrine", ...place(part), as: own(part) } as unknown as Part]
    if (part.id === "offering-stone") return [{ type: "roadOffering", ...place(part), size: part.size, as: own(part) } as unknown as Part]
    if (part.type === "standingStone") return [{ type: "roadMilestone", ...place(part), height: part.height, width: part.width, depth: part.depth, face: -37, as: own(part) } as unknown as Part]
    if (part.type === "log") return [{ type: "woodHeld", ...place(part), as: own(part) } as unknown as Part]
    if (part.id === "far-woods") return [{ ...part, items: [{ ...items![0], item: { type: "roadOn", land: LAND, as: own(items![0].item), child: { type: "roadFir", eyes: EYES }, low: VIEW, stub: { type: "woodShrub", spare: true, size: 2, full: 0.4 } } }] } as unknown as Part]
    if (items && part.id !== "undergrowth" && part.id !== "stones" && part.id !== "thicket") return [{ ...part, items: items.map((i) => ({ ...i, item: trunk(i.item) })) } as unknown as Part]
    if (items) return [{
      ...part,
      items: items.map((i) => {
        const child = i.item.type === "bush" ? { type: "woodShrub", spare: true, eyes: EYES, full: 0.44 } : i.item.type === "rock" ? { type: "oathRock", size: 1, flat: 0.62, moss: 0.7 } : { type: "woodShrub", spare: true, eyes: EYES, tall: 0.7, full: 0.44 }
        return { ...i, item: { type: "roadOn", land: LAND, as: own(i.item), child, sink: i.item.type === "rock" ? 0.12 : 0.05 } }
      }),
    } as unknown as Part]
    return [part]
  })
  finish(set, [{ map: `${T}road-clouds.webp`, arc: 360, yaw: 298, bottom: 0, top: 48, radius: 590, feather: 0, gain: 1.22, haze: 0.02 }], 60)
  const put = (type: string, id: string, more: Spec) => set.objects.push({ type, id, ...more } as unknown as Part)
  put("roadFloor", "road-floor", {
    land: LAND, width: 4.4, area: [-15, -34, 15, 34], eyes: EYES, paved: 0.46, kerb: 0.62,
    low: [[2.9, -2.6, 0.8], [0.4, 4, 0.7], [4.6, 4.6, 0.7], [0.6, -6.2, 0.6], [-2.6, -2, 1.6], [-3.6, -2.8, 0.9], [2.4, -5.4, 1]],
    feet: ROADSIDE_FEET, worn: [[-3.2, -3.3, 1.5], [-2.2, -1.4, 1.2], [-5.4, 1.4, 0.7], [2.9, -8, 0.6]],
    tall: [[-7.4, -5.8, 1.1], [-6.4, -2.4, 0.8], [3.9, -10, 0.7], [4.2, 0.6, 0.8], [5.2, -3.4, 1.2], [-4.4, 5.6, 1], [4.4, 8.4, 0.9], [-7.8, 1.2, 1.1]],
    fern: [[-5.9, -5.4, 0.55], [-6.1, -3.1, 0.5], [6.2, -1.2, 0.8], [6.6, 2.4, 0.9], [5.8, 6.4, 0.8], [-7.6, 5.2, 0.7], [4.9, -7.6, 0.7], [6.4, -10.4, 0.9]],
  })
  put("roadLog", "fallen-log", { from: [-8.5, 4.27], to: [-4.3, 2.73], girth: 0.32 })
  // The wood behind the tail of the caravan, where the set has none.
  put("scatter", "road-back", { area: [-44, 44, 44, 104], count: 90, clear: [[1.9, 42, 8], [2.4, 52, 8], [2.9, 62, 8], [3.4, 72, 8], [4, 82, 8], [4.5, 94, 8], [5, 104, 8]], items: [{ weight: 1, item: { type: "roadOn", land: LAND, child: { type: "roadFir", detail: 0 } }, vary: { height: [16, 28] } }] })
  put("roadVale", "vale", { land: LAND, river: -172, behind: 74, trees: 4200, town: [-20, -430], crags: [[78, 286, 110, 112], [-40, 330, 130, 74], [176, 250, 130, 92], [150, 20, 90, 74], [-210, 230, 110, 70]] })
  // Trees set by hand where the cameras look for them: tall firs at the bend and broad crowns over the bank.
  for (const [i, [x, zed, height, fir]] of ([[8.6, 8.4, 9.5, 0], [10.4, 1.6, 13, 0], [9.4, -7.4, 14, 0], [15.5, 24, 24, 1], [-8.8, 7.6, 14, 0], [-10.2, 25.4, 24, 1], [19.5, 31, 27, 1], [9, 41, 25, 1], [-12.4, -14.4, 19, 1], [10.8, -17.4, 21, 1], [-9.4, -23.4, 15, 0]] as const).entries())
    put("roadOn", `road-tree-${i}`, { at: [x, zed], land: LAND, height, child: fir ? { type: "roadFir", eyes: EYES, open: LANE, clear: 4 } : { type: "roadOak", eyes: EYES, open: LANE, clear: 4.6, sun: SUN, pools: WAGONS } })
}

export const ROAD_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  highRoad: ROAD_MATERIALS,
  params: { isobox: "-11,-14,11,26", isowhole: "1", isohaze: "1", isofill: "0.5", isovignette: "0.26", paint: "0", bloom: "on", dof: "on", dofReach: "0.2", figenv: "0.35" },
  shots: { play: { iso: "8,30,40,30", isoat: "0,2" } },
  atmosphere: {
    // Behind the player as they face the caravan, so the wagons and the firs take it full.
    sun: { direction: SUN, color: "#ffe2ac", intensity: 8.2, shadow: { left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 420, size: 2048 } },
    hemisphere: { sky: "#acd0de", ground: "#6e7050", intensity: 3.3 },
    sky: { horizon: "#a9d0d4", mid: "#58a3b6", zenith: "#357f98", gain: 1, clouds: 0 },
    glow: "#fff0cc",
    fog: { density: 0.0058, color: "#7fb2bd", start: 14 },
    environment: 0.4,
    exposure: 1.24,
    grade: "neutral",
    wind: 0.6,
    post: { contrast: 0.14, saturation: 1.08, vignette: 0.2 },
  },
}

// ── Under the giant trees ────────────────────────────────────────────────────
const SHADE_ROAD: P2[] = [[0.4, 34], [0, 18], [-0.4, 4], [0.2, -10], [1.2, -26], [0.8, -44], [-0.6, -64], [-1.4, -86]]
const SHADE_LAND = { road: SHADE_ROAD, flat: [9, 11], bank: 7, fall: 8, dip: 6, rise: 6 }
const SHADE_SUN: Ring = [-0.46, 0.7, 0.42]
const SHADE_EYES: P2[] = [[-2.6, -1.65], [-3.6, -1.75], [0.4, 4], [-5.2, -1.6]]
const SHADE_LANE: Ring[] = [[0.2, 26, 4.2], [0, 16, 4.2], [-0.3, 6, 4.4], [-1.2, -1, 4.8], [-4.6, -1.6, 3.4], [0.2, -10, 4.2], [1.1, -22, 4], [1, -36, 4], [0.6, -50, 4]]
const POOLS: [number, number, number, number][] = [[-3.4, 0.4, -1.4, 1.5], [0.6, 0, -11, 2.2], [-0.6, 0, 8, 2], [-9.4, 1.2, 3.4, 1.4], [-7.4, 1.4, 1.6, 0.8]]

export function dressFortune(set: LookSet) {
  const gone = new Set(["grass", "fern", "trail", "leafLitter", "lightShaft"])
  const grown = (tree: Spec, more: Spec = {}) => ({ type: "roadOn", land: SHADE_LAND, as: own(tree), child: { type: "woodTree", form: "fork", eyes: SHADE_EYES, leafy: 2.7, low: 3, tall: 1.05, glade: 0.45, open: SHADE_LANE, clear: 4.6, sun: SHADE_SUN, pools: POOLS, ...more } })
  set.objects = named(set).flatMap((part) => {
    const items = part.items as { weight?: number; item: Spec; vary?: Spec }[] | undefined
    if (gone.has(part.type)) return []
    if (part.type === "groundDisc") return [{ ...part, at: [0, -20, 0] } as unknown as Part]
    if (part.type === "fortuneTable") return [{ type: "roadTable", ...place(part), height: part.height, as: own(part) } as unknown as Part]
    if (part.type === "poleLantern") return [{ type: "roadLantern", ...place(part), height: part.height, reach: part.reach, as: own(part) } as unknown as Part]
    if (part.id === "13") return [{ type: "woodHeld", ...place(part), as: own(part) } as unknown as Part]
    if (part.type === "tree") {
      const near = Math.abs((part.at as P2)[1]) < 15
      const { footMoss: _f, near: _n, ...as } = own(part)
      return [{ type: "woodTree", ...place(part), height: part.height, form: "fork", eyes: SHADE_EYES, detail: near ? 3 : 2, great: near, moss: near && part.id === "4" ? 0 : 0.12, ridge: part.id === "4" ? 1 : ["5", "9"].includes(part.id!) ? 0.8 : 0, girth: (part.girth as number) * 0.62, fork: 0.42, low: 3, tall: 1, leafy: 1.7, glade: 0.4, open: SHADE_LANE, clear: 5, sun: SHADE_SUN, pools: POOLS, still: [[-5.8, -1.6, 1.3], [-5.5, -0.5, 0.5]], as: { ...as, footMoss: part.footMoss, near: part.near } } as unknown as Part]
    }
    if (part.id === "far-woods") return [{ ...part, items: items!.map((i) => ({ ...i, item: { type: "roadOn", land: SHADE_LAND, as: own(i.item), child: { type: "roadOak", detail: -1 } } })) } as unknown as Part]
    if (part.id === "woods") return [{ ...part, items: items!.map((i) => ({ ...i, item: grown(i.item, { form: "column", low: 2, leafy: 2, tall: 1.9, stout: 1.9 }) })) } as unknown as Part]
    if (items) return [{ ...part, items: items.map((i) => ({ ...i, item: { type: "roadOn", land: SHADE_LAND, as: own(i.item), child: i.item.type === "rock" ? { type: "oathRock", size: 1, flat: 0.62, moss: 1.1 } : { type: "woodShrub", eyes: SHADE_EYES }, sink: i.item.type === "rock" ? 0.12 : 0.05 } })) } as unknown as Part]
    return [part]
  })
  // The wood goes on past the last tree drawn, dark all round, and shuts out the sky.
  finish(set, [109, -71].map((yaw) => ({ map: `${T}road-gloom.webp`, arc: 180, yaw, bottom: -12, top: 36, radius: 74, feather: 0, gain: 1.95, haze: 0 })), 160)
  const put = (type: string, id: string, more: Spec) => set.objects.push({ type, id, ...more } as unknown as Part)
  put("roadFloor", "road-floor", {
    land: SHADE_LAND, width: 5, area: [-17, -34, 15, 30], eyes: SHADE_EYES, paved: 0.42, kerb: 0.7, shade: 0.85,
    low: [[-5.4, -1.6, 1.25], [-3.3, -1.6, 1.6], [-2.6, -1.65, 0.8], [0.4, 4, 0.7]],
    feet: [[-8.6, -0.6, 1.5], [-5.5, -0.5, 0.42], [6.4, -4, 1.6], [-6.1, -0.4, 0.2]], worn: [[-5.3, -1.6, 1.5], [-3.4, -1.6, 1.5]],
    tall: [[-7.2, 2.2, 0.8], [-6.7, -4.6, 0.7]],
    fern: [[-6.7, -3.3, 1.2], [-7.4, -4.4, 1.6], [-8.8, -5.6, 1.7], [-6.6, 0.5, 1.15], [-7.3, 1.3, 1.5], [-8.2, 2.6, 1.6], [-10.2, -3.4, 1.5], [-6.7, -3.5, 0.7], [-5.9, -4.1, 0.55], [-6.5, 1.9, 0.7], [-7.6, 3, 0.85], [-5.6, 2.7, 0.5], [-9.9, -4.2, 0.85], [-7.3, -2.9, 0.9], [-7.1, 0.7, 0.75], [-8.3, 1.6, 0.9], [-9.6, 2.2, 1], [-8.4, -3.4, 0.9], [-10.6, -2.2, 1], [-10.2, 1, 0.9], [-7.6, -5.6, 0.8], [-6.4, 4.6, 0.7]],
    ferns: 620, flowers: 160, broad: 120, leaves: 2600, sward: 42000, blades: 1500,
  })
  // More of the giants, standing back in the dark behind her.
  for (const [i, [x, zed, height, girth]] of ([[-19, -8.4, 26, 1.05], [-21, 3.6, 27, 1.05], [-27, -3.4, 28, 1.2]] as const).entries())
    put("roadOn", `giant-${i}`, { at: [x, zed], land: SHADE_LAND, height, child: { type: "woodTree", form: "column", detail: i ? 2 : 3, great: true, ridge: i ? 0 : 0.7, girth, leafy: 1.4, moss: 0.3, eyes: SHADE_EYES } })
  put("roadGlints", "glints", { eye: [-3.7, -1.6], from: 40, to: 60, turn: -88, spread: 66, low: 1, high: 19, count: 1150, size: [0.0026, 0.015] })
}

export const FORTUNE_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  highRoad: { ...ROAD_MATERIALS, greenBark: image("wood-oak", { relief: 2.6, tint: "#b09a88", roughness: 0.95 }), oathMoss: image("oath-turf", { footstep: "soft", relief: 2.6, tint: "#666a3c", roughness: 1, shadow: false }), greenLeaf: leaves("wood-boughs", "#4c5a48", 0.3), greenLeafLit: leaves("wood-boughs", "#5c664c", 0.35, { shadow: false }), greenLeafDark: leaves("wood-boughs", "#333f34", 0.2), greenFar: leaves("wood-boughs", "#2a362c", 0.15, { shadow: false }), greenFern: leaves("wood-fern", "#8aa2cc", 0.25, still), greenFernDark: leaves("wood-fern", "#667ea4", 0.2, still), greenBush: leaves("wood-bush", "#5c7454", 0.25, { roughness: 0.55 }), greenBushDark: leaves("wood-bush", "#4c6048", 0.2, still), roadTurf: leaves("wood-turf", "#5f7c62", 0.25, still), roadTurfDark: leaves("wood-turf", "#48664f", 0.2, still), roadBlade: { type: "grass", base: "#1a2c1c", tip: "#3a5434", backlight: 0.1 } },
  params: { isobox: "-12,-10,9,10", isowhole: "1", isohaze: "1", isofill: "0.5", isovignette: "0.3", paint: "0", bloom: "on", dof: "on", dofReach: "0.6", figenv: "0.36" },
  shots: { play: { iso: "8,30,34,26", isoat: "-2.5,-1" } },
  atmosphere: {
    sun: { direction: SHADE_SUN, color: "#ffe0ac", intensity: 11, shadow: { left: -26, right: 26, top: 26, bottom: -26, near: 10, far: 420, size: 4096 } },
    hemisphere: { sky: "#88b4b8", ground: "#4c5650", intensity: 2.7 },
    sky: { horizon: "#2a3a2c", mid: "#1d2a22", zenith: "#141e18", clouds: 0 },
    glow: "#ffe8b4",
    fog: { density: 0.017, color: "#34463f", start: 9 },
    environment: 0.32,
    exposure: 1.12,
    grade: "neutral",
    wind: 0.4,
    post: { contrast: 0.2, saturation: 1.04, vignette: 0.3 },
  },
}
