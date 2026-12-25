// The Dragonbone Inn as Opus 5.6 builds it: a Valkaran drinking hall under the wyrm's own ribs. The beast's back hangs
// beneath the smoked beams and its neck comes down the chimney breast to the skull over the fire. The hall is hung with
// sheaves, garlands and gourds for the Harvest Festival. The set keeps its plan, its marks, its lights' sources and its
// cameras, and nothing solid moves. Shapes: packages/stage/src/builders/wyrmhall*.ts. Textures:
// scripts/stage-textures-wyrm.mjs. Skull: asset-library/props/wyrm-skull.
import { interiorLighting } from "@d20/stage/interior-lighting"
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { EARLY, EVENING, type Patron } from "./wyrm-company"

type Part = LookSet["objects"][number] & Record<string, unknown>
const T = "/stage/textures/"
const pbr = (name: string, more: object) => ({ type: "image", map: `${T}${name}.webp`, normal: `${T}${name}-normal.webp`, roughnessMap: `${T}${name}-arm.webp`, aoMap: `${T}${name}-arm.webp`, shade: true, ...more }) as MaterialSpec
// Undyed linen, coloured by its vertices: the ground of all that is painted, glazed or baked.
const goods = (tint: string, roughness: number, more: object = {}) => ({ type: "image", floor: false, map: `${T}fair-linen.webp`, size: [0.5, 0.5], tint, roughness, shade: true, ...more }) as MaterialSpec

const MATERIALS: Record<string, MaterialSpec> = {
  // Wood. A plank's width is one strip of the picture, so only its length is in metres.
  wyrmFloor: pbr("wyrm-planks", { footstep: "wood", size: [1, 2.6], relief: 1.5, tint: "#b0864f", roughness: 0.9, roughnessMap: undefined }),
  wyrmPlanks: pbr("wyrm-planks", { size: [1, 2.3], relief: 1.4, tint: "#9c7c54", roughness: 0.92 }),
  wyrmLoft: pbr("wyrm-planks", { size: [1, 2.3], relief: 1.4, tint: "#8f7150", roughness: 1, roughnessMap: undefined }),
  wyrmTop: pbr("wyrm-planks", { size: [1, 1.5], relief: 1.3, tint: "#a87440", roughness: 0.82 }),
  wyrmBoard: pbr("wyrm-board", { size: [1.1, 1.1], relief: 1.2, tint: "#a98d66", roughness: 0.76 }),
  wyrmHewn: { type: "image", map: `${T}wood-hewn.jpg`, normal: `${T}wood-hewn-normal.jpg`, relief: 2, size: [0.9, 1.5], tint: "#987c5e", roughness: 0.84, shade: true },
  wyrmDark: { type: "plain", color: "#080605", roughness: 1 },
  // Stone, lime and bone.
  wyrmPlaster: { type: "image", map: `${T}wyrm-limewash.webp`, normal: `${T}wyrm-limewash-normal.webp`, relief: 1.2, size: [2.8, 2.8], tint: "#c4b8a4", roughness: 0.95, shade: true, antiTile: 0.6 },
  wyrmStone: { type: "image", map: `${T}stone-field.jpg`, normal: `${T}stone-field-normal.jpg`, relief: 1.7, size: [1.15, 1.15], tint: "#b4b2aa", roughness: 0.92, shade: true },
  wyrmBone: { type: "image", map: `${T}wyrm-bone.webp`, normal: `${T}wyrm-bone-normal.webp`, relief: 2.2, size: [0.7, 0.7], tint: "#c4bcae", roughness: 0.72, shade: true },
  wyrmSkullBone: { type: "image", map: `${T}wyrm-bone.webp`, normal: `${T}wyrm-bone-normal.webp`, relief: 2.6, size: [0.5, 0.5], tint: "#dccfb8", roughness: 0.62, shade: true },
  wyrmSkullHorn: { type: "image", map: `${T}wyrm-bone.webp`, normal: `${T}wyrm-bone-normal.webp`, relief: 1.2, size: [0.5, 0.5], tint: "#c8b090", roughness: 0.45, shade: true },
  wyrmSoot: goods("#3a332e", 1),
  // Iron, pewter and glaze.
  wyrmIron: goods("#4a4541", 0.62, { metalness: 0.5 }),
  wyrmKettle: { type: "image", map: `${T}stone-field.jpg`, normal: `${T}stone-field-normal.jpg`, relief: 0.7, size: [0.35, 0.35], tint: "#2a2623", roughness: 0.78, metalness: 0.25, shade: true },
  wyrmPewter: goods("#8d867b", 0.5, { metalness: 0.55 }),
  wyrmLead: goods("#2c2c2d", 0.7, { metalness: 0.4 }),
  wyrmGoods: goods("#ffffff", 0.8),
  wyrmGlaze: goods("#ffffff", 0.38, { clearcoat: 0.3, clearcoatRoughness: 0.42 }),
  wyrmGlass: { type: "glass", color: "#2a3040", opacity: 0.22, roughness: 0.28, form: "seeded" },
  wyrmGlassOld: { type: "glass", color: "#2c3240", opacity: 0.26, roughness: 0.28, form: "seeded" },
  wyrmDusk: { type: "image", floor: false, map: `${T}wyrm-dusk.webp`, tint: "#1a1a1a", roughness: 1, glow: 0.5 },
  // Cloth, straw and fur.
  wyrmFrieze: { type: "image", map: `${T}wyrm-frieze.webp`, size: [1, 1], tint: "#d9cbb8", roughness: 0.75, shade: true },
  wyrmBanner: { type: "image", floor: false, map: `${T}wyrm-banner.webp`, size: [1, 1], tint: "#e2d6c6", roughness: 0.95, shade: true, double: true },
  wyrmRug: { type: "image", footstep: "soft", map: `${T}wyrm-rug.webp`, size: [1, 1], tint: "#ddd0bf", roughness: 1, shade: true },
  wyrmSackcloth: goods("#e8dcc8", 0.98, { size: [0.25, 0.25] }),
  wyrmFleece: goods("#ffffff", 1),
  wyrmFur: goods("#ffffff", 0.92),
  wyrmDry: goods("#ffffff", 0.88, { double: true, shadow: false }),
  // Wax, horn and fire.
  wyrmWax: goods("#ffeccb", 0.5),
  wyrmHorn: { type: "glass", color: "#9a5a22", opacity: 0.42, roughness: 0.6, emissive: "#ff7a1c", emissiveIntensity: 0.32 },
  wyrmHornCold: { type: "glass", color: "#c8a468", opacity: 0.55, roughness: 0.55 },
  wyrmFlame: { type: "plain", color: "#000000", roughness: 1, emissive: "#ff9a38", emissiveIntensity: 4 },
  wyrmHalo: { type: "fire", color: "#ff9a3c", intensity: 0.42, form: "halo" },
  wyrmFire: { type: "fire", color: "#ff6a10", intensity: 0.62, form: "blaze" },
  wyrmHeat: { type: "fire", color: "#ff6a12", intensity: 0.26, form: "halo" },
  wyrmEmber: { type: "image", floor: false, map: `${T}wyrm-coal.webp`, tint: "#2a2420", roughness: 1, glow: 0.8 },
  wyrmCoal: { type: "image", floor: false, map: `${T}wyrm-coal.webp`, tint: "#2a2420", roughness: 1, glow: 0.4 },
  wyrmClinker: { type: "plain", color: "#0c0907", roughness: 1 },
  // The candle wheels are the set's own.
  wheelWood: { type: "image", map: `${T}wood-hewn.jpg`, normal: `${T}wood-hewn-normal.jpg`, relief: 1.8, size: [0.6, 0.9], tint: "#5a4433", roughness: 0.82 },
}

// By day: the panes let the street in, the horn is cold and the coals are banked.
const MORNING: Record<string, MaterialSpec> = {
  ...MATERIALS,
  wyrmFloor: { ...MATERIALS.wyrmFloor, tint: "#9a8a70" } as MaterialSpec,
  wyrmPlanks: { ...MATERIALS.wyrmPlanks, tint: "#93826a" } as MaterialSpec,
  wyrmLoft: { ...MATERIALS.wyrmLoft, tint: "#a08c70" } as MaterialSpec,
  wyrmBoard: { ...MATERIALS.wyrmBoard, tint: "#a39a80" } as MaterialSpec,
  wyrmTop: { ...MATERIALS.wyrmTop, tint: "#a89478" } as MaterialSpec,
  wyrmGlass: { type: "glass", color: "#c4d0c8", opacity: 0.42, roughness: 0.2, emissive: "#e6eee8", emissiveIntensity: 1.1 },
  wyrmGlassOld: { type: "glass", color: "#c9d2c4", opacity: 0.34, roughness: 0.25, emissive: "#fff0d6", emissiveIntensity: 1.2, form: "seeded" },
  wyrmEmber: { type: "image", floor: false, map: `${T}wyrm-coal.webp`, tint: "#8a7a70", roughness: 1, glow: 0.7 },
}

const STILL = new Set(["type", "id", "at", "yaw", "materials"])
const plan = (part: Part) => Object.fromEntries(Object.entries(part).filter(([k]) => !STILL.has(k)))
const flat = (at: number[]) => (at.length > 2 ? [at[0], at[2]] : at)

// The inn's two round tables are squared here: heavy plank tables on nearly the same boards, end on to the bar, so a
// company sits down both sides. The stools that would be under them step aside.
export const SQUARED = new Map<string, { at: [number, number]; yaw: number; length: number; width: number }>([
  ["0.8,1.8", { at: [0.8, 1.5], yaw: 90, length: 1.4, width: 0.8 }],
  ["-2.6,3.4", { at: [-2.6, 3.4], yaw: 90, length: 1.2, width: 0.76 }],
])
export const STEPPED = new Map<string, [number, number]>([["0.05,1.45", [0.06, 1.12]], ["0.55,0.95", [0.8, 0.46]], ["-3.35,3.9", [-3.32, 3.66]], ["-2.6,4.2", [-2.6, 4.34]]])

// What a full house needs that the inn's own plan has not: a table down the window wall with a bench behind it, one
// between the bar and the fire, and a settle each side of the door. Bram greets the party inside the door, so that floor stays clear.
function crowdIn(company: Patron[], add: (id: string, type: string, more: object) => void, shade: (at: number[], r: number, deep: number) => void, stools: number[][]) {
  const full = company.length > 20
  if (full) {
    add("wyrm-table-window", "wyrmTable", { at: [-5.95, 3.5], yaw: 90, as: { length: 2, width: 0.72, setting: 8 }, laid: "common", candles: 2 })
    add("wyrm-bench-window", "wyrmBench", { at: [-6.65, 3.5], yaw: 90, as: { length: 2.05 } })
    add("wyrm-table-middle", "wyrmTable", { at: [1.3, -0.72], as: { length: 1.3, width: 0.72, setting: 6 }, laid: "common", candles: 1 })
    add("wyrm-settle-door", "wyrmSettle", { at: [-1.04, 4.72], yaw: 180, as: { style: "slatted", length: 1.6, back: 1.3 } })
    add("wyrm-settle-south", "wyrmSettle", { at: [2.4, 4.72], yaw: 180, as: { style: "slatted", length: 1.6, back: 1.3 } })
    shade([-5.95, 3.5], 0.9, 0.38)
    shade([1.3, -0.72], 0.6, 0.38)
  }
  for (const [i, p] of company.entries()) {
    if (!p.seat || p.at[0] < -6.5 || p.at[1] > 4.6) continue
    if (stools.some((s) => Math.hypot(s[0] - p.at[0], s[1] - p.at[1]) < 0.12)) continue
    add(`wyrm-stool-${i}`, "wyrmStool", { at: p.at, as: { height: p.seat } })
    shade(p.at, 0.26, 0.35)
  }
}

export function dressWyrm(set: LookSet, company: Patron[] = []) {
  const lit = (set.objects as Part[]).some((p) => p.type === "innHearth" && p.fire === "blaze")
  const out: Part[] = []
  const add = (id: string, type: string, more: object) => void out.push({ type, id, ...more } as unknown as Part)
  // What stands over the boards darkens them.
  const under: number[][] = []
  // The set draws its lanterns, shields and shelf from plain rounds and rods. Each is rebuilt whole below.
  const loose = new Set(["cylinder", "beam", "torus", "flame", "lathe"])
  const parts = set.objects as Part[]
  const stools: number[][] = []
  parts.forEach((part, i) => {
    // An unnamed part is seeded by its place in the list, so it keeps that place as its name.
    const id = part.id ?? String(i)
    const at = part.at as number[]
    const turn = part.yaw === undefined ? {} : { yaw: part.yaw }
    const same = (type: string, more: object = {}) => add(id, type, { at, ...turn, as: plan(part), ...more })
    const shade = (r: number, deep: number) => under.push([flat(at)[0], flat(at)[1], r, deep])
    if (loose.has(part.type)) return
    if (part.type === "wall") {
      const back = at[1] < -5.2 || part.length === 4.8 || part.length === 3.3
      // Smoke lies on the walls nearest the fire.
      const [smoke, fire] = at[0] < -7 ? [0.95, 0] : at[0] > 7 && !back ? [0.32, 0] : [0.6, at[1] > 0 ? 1 : -1]
      const kitchen = (part.openings as { at: number; kind?: string }[] | undefined)?.find((o) => o.kind === "doorway" && o.at < 0)
      return same("wyrmWall", { smoke, fire, plain: back, dusk: lit, ...(kitchen ? { ajar: { at: kitchen.at, leaf: -34 } } : {}) })
    }
    if (part.type === "innHearth") return same("wyrmHearth", { embers: !lit })
    if (part.type === "bar") return same("wyrmBar", { lit })
    if (part.type === "stairs") return same("wyrmStairs")
    if (part.type === "stool") {
      const to = STEPPED.get(at.join()) ?? at
      under.push([to[0], to[1], 0.26, 0.35])
      stools.push(to)
      return same("wyrmStool", { at: to })
    }
    if (part.type === "chair") return shade(0.34, 0.35), same("wyrmChair")
    if (part.type === "bench") return shade(0.6, 0.4), same("wyrmSettle", { fleece: at[0] > 6 })
    if (part.type === "crate") return shade(0.5, 0.5), same("wyrmCrate")
    if (part.type === "sack") return shade(0.42, 0.5), same("wyrmSack")
    if (part.type === "barrel") {
      const table = parts.find((p) => p.type === "cylinder" && p.radius === 0.42 && Math.hypot((p.at as number[])[0] - at[0], (p.at as number[])[2] - at[1]) < 0.05)
      shade(0.45, 0.5)
      return same("wyrmCask", table ? { top: 0.42, lit } : {})
    }
    if (part.type === "table") {
      const square = part.kind === "round" ? SQUARED.get(at.join()) : undefined
      shade(0.8, 0.38)
      const laid = id === "corner" ? "company" : id === "backroom" ? "council" : at[0] < -5 ? "lonely" : "common"
      return same("wyrmTable", { laid: lit || laid === "council" ? laid : laid === "company" ? "common" : laid, candles: id === "backroom" ? 0 : laid === "common" && part.length ? 3 : 1, lit, ...(square ? { at: square.at, yaw: square.yaw, as: { length: square.length, width: square.width, setting: (part.setting as number) + 1 } } : {}) })
    }
    // Hung a hand higher, so from the door the wheels clear the skull.
    if (part.type === "chandelier") return lit ? add(id, "wyrmWheel", { at, as: { ...plan(part), drop: 0.52 } }) : void out.push({ ...part, id, drop: 0.52 } as unknown as Part)
    if (part.type === "dragonSkull") return add(id, "wyrmSkull", { at: [-5.67, 1.8, -0.5], yaw: 90, width: 1.22, height: 1.3, depth: 1.23 })
    if (part.type === "box") {
      // The boards, beams and ceilings are laid whole below. The floor's boxes drop out of sight and stay solid.
      if (part.material === "floor") return void out.push({ ...part, id, at: [at[0], at[1] - 0.06, at[2]] } as unknown as Part)
      if (part.material === "timber" || part.material === "rug" || part.material === "oak") return
      if (part.material === "ceiling") return void ((part.size as number[])[0] < 1.3 && out.push({ ...part, id, material: "wyrmDark" } as unknown as Part))
    }
    out.push({ ...part, id })
  })

  const full = company.length > 20
  crowdIn(company, add, (at, r, deep) => under.push([at[0], at[1], r, deep]), stools)
  // The company stands and sits where the set's painted crowd did.
  if (company.length && set.crowd) set.crowd = { ...set.crowd, groups: [] } as LookSet["crowd"]

  add("wyrm-floor", "wyrmFloor", {
    area: [-7.05, -5.35, 7.05, 5.05],
    under,
    soot: [-5.4, -0.5, 1.5],
    paths: [
      [0.6, 5, 0.2, 2.9, 0.55], [0.2, 2.9, -0.9, 0.2, 0.55], [-0.9, 0.2, -0.4, -2.3, 0.5], [-3.2, -2.35, 2.4, -2.35, 0.42], [0.9, 3, 3.4, 1.2, 0.5],
      [3.4, 1.2, 6.4, 1.8, 0.45], [3.4, 1.2, 4.1, -5.1, 0.5], [-3.95, -5.1, -3.9, -1.8, 0.45], [-3.9, -1.8, -4.5, 1.2, 0.5], [-3, -3.9, 2.3, -3.9, 0.35], [-4.5, 1.2, -0.6, 2.7, 0.45],
    ],
  })
  add("wyrm-floor-back", "wyrmFloor", { area: [2.75, -8.7, 7.05, -5.1], under: under.filter((u) => u[1] < -5.3), paths: [[4.1, -5.1, 4.9, -6.6, 0.5]] })
  add("wyrm-ceiling", "wyrmCeiling", { area: [-7.05, -5.05, 5.85, 5.05], y: 3.5, soot: [-6, -0.5, 6] })
  add("wyrm-ceiling-east", "wyrmCeiling", { area: [5.85, -1.2, 7.05, 5.05], y: 3.5 })
  add("wyrm-ceiling-back", "wyrmCeiling", { area: [2.75, -8.65, 7.05, -5.25], y: 2.9 })
  const x = (v: number, foot = true, head = true) => ({ x: v, z: [-5, 5], foot, head })
  add("wyrm-beams", "wyrmBeams", {
    y: 3.2,
    // No brace where the room's own camera looks past the beam.
    main: [x(-6), x(-4.3), x(-2.6), x(-0.9), x(0.8), x(2.5, true, false), x(4.2, true, false), { x: 5.85, z: [-1.2, 5] }],
    joists: [-3.2, -1.4, 0.4, 2.2, 4].map((z) => [z, -7, 5.85]),
  })
  add("wyrm-beams-back", "wyrmBeams", { y: 2.68, size: [0.22, 0.22], main: [3.6, 4.9, 6.2].map((v) => ({ x: v, z: [-8.6, -5.3] })) })

  add("wyrm-ribs", "wyrmRibs", {
    spine: [[-5.98, 3.02, -0.5], [-3.3, 3.045, -0.5]],
    neck: [[-5.98, 3.02, -0.5], [-6.13, 2.97, -0.5], [-6.2, 2.82, -0.5], [-6.13, 2.62, -0.5], [-5.98, 2.52, -0.5]],
    pairs: [
      { at: 0.36, half: 1.55, drop: 0.86, girth: 0.056 },
      { at: 1.02, half: 1.8, drop: 0.96, girth: 0.062, left: 0.82 },
      { at: 1.98, half: 1.95, drop: 0.98, girth: 0.06 },
      { at: 2.5, half: 1.8, drop: 0.86, girth: 0.052, right: 0.62 },
    ],
    hung: [-4.3],
  })

  // Lanterns: one on a bracket by the corner table, two on chains over the bar and one on the backroom's table.
  add("wyrm-lantern-wall", "wyrmLantern", { at: [6.8, 1.72, 4.2], yaw: -90, arm: 0.17, lit })
  add("wyrm-lantern-bar", "wyrmLantern", { at: [-0.4, 2.27, -3.15], drop: 1.1, lit })
  add("wyrm-lantern-bar-east", "wyrmLantern", { at: [2.2, 2.27, -3.15], drop: 1.1, lit })
  add("wyrm-lantern-back", "wyrmLantern", { at: [5, 0.76, -7], lit: true })
  add("wyrm-shield-north", "wyrmShield", { at: [3.2, 1.86, -4.9], radius: 0.38 })
  add("wyrm-shield-west", "wyrmShield", { at: [-6.88, 1.8, 2.62], yaw: 90, radius: 0.34, field: "ribs" })
  add("wyrm-shelf", "wyrmShelf", { at: [-6.83, 1.62, -3.6], yaw: 90, length: 1.6, candles: 1, lit })
  add("wyrm-shelf-back-low", "wyrmShelf", { at: [6.8, 1.2, -6.4], yaw: -90, length: 1.6, stores: true, lit })
  add("wyrm-shelf-back-high", "wyrmShelf", { at: [6.8, 1.75, -6.4], yaw: -90, length: 1.6, lit })

  const across = (z: number, y = 3.24) => [-4.3, -2.6, -0.9, 0.8, 2.5, 4.2].map((v) => [v, y, z])
  add("wyrm-dressing", "wyrmDressing", {
    at: [0, 0],
    garlands: [
      { points: across(3.1), sag: 0.2, full: 1 },
      { points: across(-2.05), sag: 0.2, full: 1 },
      { points: [[-5.77, 1.66, -2], [-5.77, 1.64, -1], [-5.77, 1.64, 0], [-5.77, 1.66, 1]], sag: 0.12, full: 1.5 },
      { points: [[-3.35, 2.88, -4.58], [-2.1, 2.88, -4.58], [-0.9, 2.88, -4.58], [0.3, 2.88, -4.58], [1.5, 2.88, -4.58], [2.55, 2.88, -4.58]], sag: 0.13, full: 1.3 },
    ],
    hung: [
      { kind: "wheat", at: [-0.9, 3.2, 3.1] }, { kind: "wheat", at: [0.8, 3.2, 3.1] }, { kind: "wheat", at: [-2.6, 3.2, -2.05] }, { kind: "wheat", at: [0.8, 3.2, -2.05] },
      { kind: "herb", at: [-4.36, 3.2, -2.9], size: 1.1 }, { kind: "onion", at: [-4.26, 3.2, -3.3] }, { kind: "herb", at: [-4.32, 3.2, -3.62], size: 1.2 }, { kind: "ham", at: [-4.3, 3.2, -4.05] },
      { kind: "herb", at: [-6.02, 3.2, 1.9], size: 1.2 }, { kind: "onion", at: [-5.96, 3.2, 2.3] }, { kind: "herb", at: [-6, 3.2, 2.72] }, { kind: "ham", at: [-6, 3.2, -3.2], size: 1.1 }, { kind: "herb", at: [-6, 3.2, -3.7], size: 1.1 },
      { kind: "herb", at: [5.85, 3.2, 2.4], size: 1.1 }, { kind: "herb", at: [5.88, 3.2, 1.2] }, { kind: "onion", at: [5.84, 3.2, 1.7] },
    ],
    heaps: [[-6.45, 1.55, 0.3], [6.72, 4.66, 0.16], full ? [-4.1, 4.72, 0.22] : [-0.5, 4.68, 0.22]],
    sheaves: [full ? [-4.62, 4.74, 0.95] : [-6.62, 4.6, 1], full ? [3.32, 4.76, 0.95] : [1.62, 4.72, 0.95], [6.72, 0.62, 0.85]],
    banners: [{ at: [-6.87, 1.72, 1.62], yaw: 90, width: 0.92, height: 1.3 }],
    rug: { at: [-4.4, -0.5], width: 1.35, length: 2.2 },
  })
  add("wyrm-cat", "wyrmCat", { at: [-4.62, 0.018, 0.12], yaw: 24 })
  set.objects = out
}

const ROOM: { params: Record<string, string>; shots: Look["shots"] } = {
  params: { paint: "0", isowhole: "1", bloom: "on" },
  shots: {
    arrival: { iso: "53.9,-10.8,8.3,62", isoat: "-6.19,-0.5,2.5" },
    wide: { iso: "57.4,3.9,3,66", isoat: "2.08,2.287,1.745" },
    hearth: { iso: "59.9,-3.9,3,60", isoat: "-5.19,0.1,1.755" },
    table: { iso: "-137.4,11.6,3,72", isoat: "4.789,3.162,1.145" },
    play: { iso: "51.8,18.5,8.19,62", isoat: "-0.5,-0.4,0.6" },
  },
}

export const WYRM_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  wyrmHall: MATERIALS,
  wyrmCompany: Object.assign([...EVENING], { quiet: 4.8 }),
  params: { ...ROOM.params, isolight: "1.6", isohaze: "0.08", isofill: "0", figenv: "1.5", figrim: "d8b890,0.05" },
  open: "arrival",
  shots: ROOM.shots,
  atmosphere: {
    sun: { direction: [0.2, 0.86, 0.47], color: "#9fb4e0", intensity: 0 },
    hemisphere: { intensity: 0 },
    sky: { horizon: "#1c2c50", mid: "#141e3c", zenith: "#080e22", gain: 0.6, clouds: 0.3, stars: 0.15, moon: 0 },
  },
  // The fire is the key: out of the hearth's mouth, low across the boards, throwing the company's shadows down the hall.
  roomLights: [
    interiorLighting({
      fixtures: [
        { kind: "hearth", at: [-5.62, 0.62, -0.5], target: [-1.6, 0.7, 0.5], color: "#ffac68", intensity: 58, distance: 10 },
        { kind: "overhead", at: [1.7, 2.86, 1.2], target: [1.9, 0, 0.9], color: "#ffb670", intensity: 34, distance: 8, angle: 76 },
        { kind: "wall", at: [6.5, 1.9, 4.06], target: [4.6, 0.5, 2.7], color: "#ffb468", intensity: 30, distance: 5.4 },
      ],
      lights: [
        // The west wheel and the mantel's candles, which find the skull and the ribs.
        { at: [-5.1, 2.62, 2.75], color: "#ffc282", intensity: 13, distance: 6, decay: 1.35 },
        // The firebox itself: brick, cheeks and the slab before it.
        { at: [-5.98, 0.42, -0.5], color: "#ff7a30", intensity: 8, distance: 2.6, decay: 2 },
        // Lanterns over the bar.
        { at: [-0.1, 2.25, -3.3], color: "#ffbf80", intensity: 10, distance: 5.6, decay: 1.4 },
        // Candles on the tables about the stair foot, which find the corner's boards and the lower steps.
        { at: [3.2, 2.55, 3.8], color: "#ffbf84", intensity: 8.5, distance: 9, decay: 1.1 },
        { at: [-5.4, 1.5, -3.7], color: "#ffbc7a", intensity: 5, distance: 3.8, decay: 1.5 },
        // The lantern's own pool, on the plaster about it and the settles under it.
        { at: [6.42, 1.7, 4.2], color: "#ffb060", intensity: 6, distance: 2.6, decay: 2 },
      ],
      bounce: 2.2,
    }),
    {
      lights: [
        { at: [5, 1.35, -7], color: "#ffc488", intensity: 11, distance: 5, decay: 1.6 },
        { at: [3.6, 2.2, -5.9], color: "#ffcb98", intensity: 3, distance: 4 },
      ],
      spots: [],
      probe: { intensity: 0.8, reflections: true },
    },
  ],
}

export const WYRM_MORNING: Look = {
  play: true,
  buildId: "opus-5.6",
  wyrmHall: MORNING,
  wyrmCompany: EARLY,
  params: { ...ROOM.params, isolight: "2.3,0", isofill: "0", isosky: "c4d4ea", isohaze: "0.05", figenv: "1.4", figrim: "d8e4f4,0.05" },
  open: "arrival",
  shots: ROOM.shots,
  // Daylight is the key: in at the street windows, down across the tables and spent before it reaches the bar.
  roomLights: [
    interiorLighting({
      fixtures: [
        { kind: "overhead", at: [-3.9, 2.7, 4.7], target: [-2.6, 0.2, 0.2], color: "#f3ecdc", intensity: 52, distance: 11, angle: 84 },
        { kind: "overhead", at: [4.3, 2.7, 4.7], target: [2.6, 0.2, 0.4], color: "#f3ecdc", intensity: 46, distance: 11, angle: 84 },
      ],
      lights: [
        { at: [-5.9, 0.4, -0.5], color: "#ff8a44", intensity: 2.4, distance: 2.4 },
        { at: [-3.7, 2.15, -0.1], color: "#e9ecee", intensity: 9, distance: 5.5, decay: 1.5 },
        { at: [0.9, 2.3, -2.6], color: "#f0e4d0", intensity: 10, distance: 6, decay: 1.5 },
        { at: [5.2, 2.2, 1.4], color: "#ece8e0", intensity: 9, distance: 5.5, decay: 1.5 },
        { at: [-5, 1.8, -3.4], color: "#dfe0dc", intensity: 5, distance: 4, decay: 1.6 },
      ],
      bounce: 2,
    }),
  ],
}
