// The Kordavos docks as Opus 5.6 builds them: the Star of Faelendar at her berth in late sun, a harbour closed in by stone
// arcades and rigging, Warehouse 14, and the same quay after the drake has been through it. The pictures it answers to are
// the adventure's own, of the docks, the drake and the burst hatch. It stands on the set's own marks and solids.
// Shapes: packages/stage/src/builders/dockside.ts, with the river quay's (quayside.ts, quayships.ts), whose finish it shares.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import type { Made } from "./made"
import { FAIR_FILES } from "./harvest-fair-look"
import { named, own, place, ROAD_MATERIALS } from "./high-road"
import { AWNINGS, QUAY_MATERIALS } from "./quayside"

type P2 = [number, number]
type P3 = [number, number, number]
type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const DOCK_MATERIALS: Record<string, MaterialSpec> = {
  ...QUAY_MATERIALS,
  // Boards that lie wet at the river's edge, and a deck whose green paint is going. Both are walked on.
  wyrmPlanks: { ...ROAD_MATERIALS.wyrmPlanks, footstep: "wood", tint: "#c2a27a", roughness: 0.5, relief: 1.7, mirrored: false } as MaterialSpec,
  dockDeck: { type: "image", footstep: "wood", tint: "#dff6f0", map: `${T}dock-deck.webp`, normal: `${T}dock-deck-normal.webp`, relief: 1.5, size: [1, 1], roughness: 0.55, shade: true, mirrored: false } as MaterialSpec,
  dockAcid: { type: "image", floor: false, map: `${T}road-tarnish.webp`, size: [0.4, 0.4], roughness: 0.14, metalness: 0.1, shade: true, mirrored: false } as MaterialSpec,
  water: { type: "water", color: "#1a4a50", reflect: 0.95, ripple: 0.55, flow: [1, 0], mirror: 0.45, glint: 0.1 } as MaterialSpec,
  // The ship's own carving, a running scroll of leaves (scripts/stage-textures-carving.mjs).
  quayRelief: { type: "image", floor: false, map: `${T}dock-carving.webp`, normal: `${T}dock-carving-normal.webp`, relief: 1.8, roughness: 0.42, metalness: 0.2, shade: true } as MaterialSpec,
  dockFlake: { type: "image", floor: false, map: `${T}quay-slab.webp`, size: [0.4, 0.4], tint: "#e8e2d8", roughness: 0.85, shade: true } as MaterialSpec,
  // Plate iron, pitted and going green, for the hatch.
  dockPatina: { type: "image", floor: false, map: `${T}road-tarnish.webp`, normal: `${T}rust-coarse-normal.jpg`, relief: 1.3, size: [0.5, 0.5], tint: "#c6c8c2", roughness: 0.46, metalness: 0.3, shade: true, mirrored: false } as MaterialSpec,
  // What shows between the boards and the flags: old mud, wet.
  paving: { type: "masonry", wetness: 0.5, a: "#5b4e3d", b: "#665845", c: "#4f4435", mortar: "#30281e", block: [0.7, 0.5], joint: 0.03, relief: 0.05, variance: 0.5, grime: 1.1, ground: true, stones: 0.13 } as unknown as MaterialSpec,
  dockBilge: { type: "image", floor: false, map: `${T}road-tarnish.webp`, size: [3, 3], tint: "#0f4a42", roughness: 0.12, shade: true, mirrored: false } as MaterialSpec,
  dockDust: { type: "mist", color: "#cdb48c", opacity: 0.17 } as MaterialSpec,
  dockSteam: { type: "mist", color: "#b9c0bd", opacity: 0.2 } as MaterialSpec,
  dockChill: { type: "mist", color: "#8fd0ca", opacity: 0.42 } as MaterialSpec,
}

// The same surfaces under another colour.
const shaded = (hex: string, by: string) => `#${[1, 3, 5].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) * parseInt(by.slice(i, i + 2), 16)) / 255).toString(16).padStart(2, "0")).join("")}`
const only = (names: string[], by: string) => Object.fromEntries(names.map((n) => { const spec = DOCK_MATERIALS[n] as MaterialSpec & { tint?: string }; return [n, { ...spec, tint: shaded(spec.tint ?? "#ffffff", by) } as MaterialSpec] }))

// The water lies a storey under the quay.
const WET = -5.5
const SHIP: P3 = [14, 0, -7.4]
// The far bank, across the basin.
const NORTH = -46
// The fronts of the warehouses along the quay, by where they stand.
const FRONTS: Record<string, Spec> = {
  "-58": { fine: 0, stone: false, roof: "gable", awn: AWNINGS[1] },
  "-42": { fine: 1, stone: true, roof: "hip", hoist: true, awn: AWNINGS[2] },
  "-24": { fine: 1, stone: true, roof: "gable", hoist: true, awn: AWNINGS[1] },
  "-6": { fine: 2, stone: true, roof: "terrace", loggia: true, awn: AWNINGS[0] },
  "24": { fine: 2, stone: true, roof: "hip", loggia: true, awn: AWNINGS[1] },
  "42": { fine: 1, stone: true, roof: "terrace", loggia: true, awn: AWNINGS[3] },
  "58": { fine: 1, stone: true, roof: "gable", hoist: true, awn: AWNINGS[0] },
  "76": { fine: 0, stone: true, roof: "terrace", awn: AWNINGS[1] },
  "94": { fine: 0, stone: false, roof: "gable", balcony: true },
}

function dressDocks(set: LookSet) {
  const wrecked = set.id === "kordavos-docks-wrecked"
  const parts = named(set)
  const gone = new Set(["torus", "panel", "rope", "beam", "skiff", "ship", "cylinder", "pier"])
  set.objects = parts.flatMap((part): Part[] => {
    const at = part.at as number[]
    const held = (type = "woodHeld", more: Spec = {}, as: Spec = own(part)) => ({ type, ...place(part), as, ...more }) as unknown as Part
    if (part.type === "bollard") return [held("quayBollard", { line: Math.abs(at[0]) < 36 })]
    if (part.type === "barrel") return [held("quayCargo", { kind: "cask", size: part.h })]
    if (part.type === "crate") return at.length > 2 && at[1] < -1 ? [held()] : [held("dockCrate", { size: part.size, stack: part.stack })]
    if (part.type === "sack") return [held()]
    if (part.type === "strongbox") return [held("dockChest", { width: part.width, height: part.height, depth: part.depth, chain: part.chain })]
    if (part.type === "warehouse") return [held(), { type: "quayHouse", id: `front-${part.id}`, at: [at[0], 27.8], yaw: 180, w: part.w, d: 8.4, h: part.h, ...FRONTS[String(at[0])] } as unknown as Part]
    if (part.type === "house") return [held("quayHouse", { w: part.w, d: part.d, h: part.h, fine: at[1] < 40 ? 1 : 0, stone: at[0] === 16, roof: at[0] === 8 ? "gable" : "hip", balcony: at[0] === 8, awn: at[0] === 8 ? AWNINGS[1] : undefined })]
    if (part.type === "roundTower") return [held(), { type: "fairTower", id: "east-tower", at, r: part.r, h: part.height, cap: part.roofHeight } as unknown as Part]
    if (part.type === "wall") return [held()]
    if (part.type === "stall") return [held(), { type: "quayTent", id: `tent-${part.id}`, at: [at[0], at[1]], yaw: 180, w: 5, d: 3.3, h: 2.45, rise: 0.85, peak: [1, 0.55, 0.9][Math.abs(at[0] | 0) % 3], cloth: ["#cdaa76", "#c08a52", "#d2b483", "#b87f4c"][Math.abs(at[0] | 0) % 4], goods: Math.abs(at[0] | 0) % 5, fine: Math.abs(at[0] - 8) < 30 } as unknown as Part]
    if (part.type === "cart") return [held("roadWagon", { length: 2.8, load: "wool" })]
    if (part.type === "crane") return [held("quayCrane", { height: 11.6, reach: 9.5, load: 6.2, bare: !part.load })]
    if (part.type === "cage") return [held("dockCage", { width: part.width, depth: part.depth, height: part.height, melted: part.melted })]
    if (part.type === "lantern") return (part.height as number) > 3 ? [held("quayLamp", { height: part.height, yaw: 180 })] : (part.height as number) > 0 ? [] : [part]
    if (part.type === "galleon")
      return [
        held("quayShip", {
          length: 42, beam: 11, waist: 1.1, aft: 6.4, aftLong: 0.2276, fore: 4.2, foot: -7.8, water: WET, hull: "#8f7a66", sheer: 4.4, prow: [3.1, 2.3], sprit: [0.32, 0.3], gangway: [7.6, 8.85], open: [-8, -0.6], brace: 24, sail: "#d9caa9",
          masts: [{ z: -8.4, tall: 25, sails: "lateen", yard: 6.4, low: 10 }, { z: 1.26, tall: 32, sails: wrecked ? "torn" : "square", yard: 9, low: 8.4 }, { z: 10.5, tall: 28, sails: wrecked ? "torn" : "square", yard: 7.8, low: 8.2 }],
        }),
        { type: "dockHatch", id: "cargo-hatch", at: SHIP, yaw: -90, burst: wrecked } as unknown as Part,
        { type: "dockShipFittings", id: "ship-fittings", at: SHIP, yaw: -90, stairs: [3.9, -10.4, -11.5, 5.65], wheel: -9.3 } as unknown as Part,
      ]
    if (part.type === "box") {
      if (part.material === "water") return [part]
      // The ground sinks a hand under what is laid on it.
      if (part.material === "paving" || part.material === "flags") return [{ ...part, material: "paving", at: [at[0], at[1] - 0.05, at[2]] } as Part]
      return []
    }
    return gone.has(part.type) ? [] : [part]
  })
  const put = (type: string, id: string, more: Spec = {}) => set.objects.push({ type, id, ...more } as unknown as Part)

  // ── The quay, the arm across the harbour's mouth, and the bank opposite ──
  // Along the quay the river's parts lie on their side: their z is the set's -x.
  const quay = { at: [0, 0], yaw: -90 }
  const stage: [P2, P2] = [[-11.6, 0.86], [16.9, 9.4]]
  put("quayFlags", "quay-flags", { ...quay, edge: [[0, -200], [0, -17.22], [8.96, -17.18], [8.96, 11.88], [0, 11.92], [0, 200]], back: [[17.6, -200], [17.6, 200]], from: 47, to: -64, eyes: [[8, 9], [10, -4], [9, 11.5]], wheels: [12.4, 13.8] })
  put("dockStage", "landing-stage", { from: stage[0], to: stage[1], rough: wrecked ? 1 : 0.35, eyes: [[-1, 9], [4, 5], [2, 7]] })
  put("quayWall", "quay-wall", { ...quay, edge: [[0, -300], [0, 300]], from: 46, to: -74, water: WET, fine: 2 })
  put("quayWall", "quay-wall-east", { ...quay, edge: [[0, -300], [0, 300]], from: -74, to: -290, water: WET, fine: 0 })
  put("quayWall", "quay-wall-west", { ...quay, edge: [[0, -300], [0, 300]], from: 200, to: 46, water: WET, fine: 0 })
  put("quayFlags", "arm-flags", { edge: [[-36, -40], [-36, 0]], back: [[-22.72, -40], [-22.72, 0]], from: 0, to: -31, eyes: [[-29, -18]] })
  put("quayWall", "arm-wall-east", { edge: [[-22, -40], [-22, 0]], from: 0, to: -31, face: 1, water: WET, fine: 1 })
  put("quayWall", "arm-wall-west", { edge: [[-36, -40], [-36, 0]], from: 0, to: -31, water: WET, fine: 0 })
  put("quayWall", "arm-wall-end", { at: [0, -31], yaw: 90, edge: [[0, -40], [0, 0]], from: -22, to: -36, face: 1, water: WET, fine: 1 })
  put("quayWall", "north-wall", { at: [0, NORTH], yaw: 90, edge: [[0, -200], [0, 300]], from: 120, to: -90, water: WET, fine: 0 })
  put("box", "north-quay", { at: [30, -0.35, NORTH - 60], size: [420, 0.3, 120], material: "paving" })
  put("dockJetty", "jetty", { at: [42, 0, 0], yaw: 180, length: 20, width: 2.6, depth: 5.5 })

  // ── Warehouse 14 ──
  put("dockShed", "warehouse-14", { at: [-25.25, 10], lamp: -1.9 })

  // ── The ships and boats ──
  const small = { aft: 3.8, fore: 3.4, prow: [4.6, 3.2], foot: -2.6 } as const
  const rig = (sails: string): Spec[] => [{ z: -4.4, tall: 12.8, sails: sails === "square" ? "lateen" : sails, yard: 3.6, low: 4 }, { z: 1.8, tall: 18, sails, yard: 4.9, low: 4 }]
  put("quayShip", "trader-east", { at: [68, -4, -6.4], yaw: -90, length: 24, beam: 6.6, fine: 0, ...small, masts: [...rig("furled"), { z: 7, tall: 15.5, sails: "furled", yard: 4.2 }] })
  put("quayShip", "trader-west", { at: [-54, -4, -7], yaw: 90, length: 20, beam: 6, fine: 0, ...small, masts: rig("furled") })
  put("quayShip", "north-hulk", { at: [22, -4, NORTH + 6.4], yaw: 92, length: 21, beam: 6.2, fine: 1, ...small, sail: "#cdb083", masts: rig("furled"), flag: ["#4f6128", "#dccba4"] })
  put("quayShip", "north-trader", { at: [54, -4, NORTH + 7], yaw: 88, length: 24, beam: 6.6, fine: 0, ...small, masts: rig("square"), brace: 30 })
  put("quayShip", "north-sloop", { at: [88, -4, NORTH + 6.4], yaw: 94, length: 20, beam: 6, fine: 0, ...small, masts: rig("furled") })
  put("quayShip", "outbound", { at: [112, -4, -27], yaw: 98, length: 24, beam: 6.6, fine: 0, ...small, sail: "#e2c49a", masts: rig("square"), brace: 24 })
  const boats: [number, number, number, number, string, string][] = [
    [39.8, -5, 172, 4.6, "nets", "#a24c1d"], [44.6, -8.5, 8, 4.4, "none", "#3f5d57"], [39.4, -11.5, 186, 5.2, "casks", "#b98336"], [44.7, -14, -6, 4.2, "sacks", "#a24c1d"], [39.6, -16.5, 176, 4.8, "none", "#4f6128"],
    [-19.4, -24, 4, 5, "sacks", "#a24c1d"], [-19.2, -28.6, 178, 4.6, "nets", "#b98336"], [-19.4, -12, 2, 4.8, "casks", "#3f5d57"], [-19.3, -17.4, 176, 5, "awning", "#a24c1d"], [-16.2, -14.8, 14, 4.6, "none", "#4f6128"], [-16.4, -26.4, 200, 5.2, "awning", "#b98336"],
    [-6, -24.2, 70, 8.1, "sacks", "#a24c1d"], [2, -28, 96, 9.1, "nets", "#3f5d57"], [10, -24, 84, 8.1, "casks", "#a24c1d"], [-2.5, -33.4, 118, 8.4, "awning", "#7c3a45"], [36.8, -26, 92, 8.4, "sacks", "#b98336"], [20, -34, -70, 8.1, "none", "#a24c1d"], [52, -20, 78, 5.4, "awning", "#4f6128"], [-14.5, -34.5, 60, 6.4, "awning", "#a24c1d"], [-6.6, -38.6, 100, 6, "sacks", "#b98336"], [4.4, -37.4, 80, 6.6, "awning", "#3f5d57"], [13.2, -40.2, 96, 6, "nets", "#a24c1d"], [27.4, -38.4, 82, 6.4, "awning", "#7c3a45"], [-9.5, -31, 40, 4.8, "nets", "#a24c1d"], [64, -29, 100, 5.4, "casks", "#a24c1d"],
  ]
  boats.forEach(([x, z, yaw, length, load, stripe], i) => put("quaySkiff", `skiff-${i}`, { at: [x, WET + 0.18, z], yaw, length, beam: length * 0.28, load, stripe, tone: "#ffe0b4", fine: x < 25 && x > -25 ? 1 : 0 }))
  // Two lighters low in the water with other ships' cargo.
  for (const [i, x, z, yaw] of [[0, -9.4, -19.4, 84], [1, 26, -21, -96]]) {
    put("quaySkiff", `lighter-${i}`, { at: [x, WET + 0.3, z], yaw, length: 10, beam: 3.2, load: "none", stripe: "#6b4a34", fine: 1 })
    const [c, s] = [Math.cos((yaw * Math.PI) / 180), Math.sin((yaw * Math.PI) / 180)]
    for (const [k, [u, v]] of ([[-0.5, -2.6], [0.45, -1.5], [-0.35, -0.3], [0.5, 0.8], [-0.4, 1.9]] as P2[]).entries()) put(k % 2 ? "quayCargo" : "dockCrate", `lighter-${i}-load-${k}`, { at: [x + u * c + v * s, WET + 0.24, z - u * s + v * c], yaw: yaw + k * 7, size: k % 2 ? 0.85 : 0.8, ...(k % 2 ? { kind: k === 1 ? "bales" : "sacks" } : { stack: k !== 2 }) })
  }
  put("quayPlank", "gangway", { from: [5.78, 0.03, 0.5], to: [5.78, 0.08, -2.4], width: 1.12 })
  const lines: { a: P3; b: P3; sag: number; r: number }[] = [
    { a: [-5, 1.6, -3.4], b: [-10.5, 0.36, 0.75], sag: 0.35, r: 0.04 }, { a: [-6.4, 2.6, -5.6], b: [-14, 0.36, 0.75], sag: 0.6, r: 0.04 }, { a: [-6.2, 2.6, -5], b: [-18, 0.36, 0.75], sag: 0.9, r: 0.04 }, { a: [1, 1.1, -1.9], b: [-6, 0.36, 0.75], sag: 0.25, r: 0.04 },
    { a: [12.4, 1.1, -1.8], b: [9.5, 0.36, 0.75], sag: 0.15, r: 0.04 }, { a: [17, 1.1, -1.8], b: [22, 0.36, 0.75], sag: 0.2, r: 0.04 }, { a: [30, 1.4, -1.8], b: [25.5, 0.36, 0.75], sag: 0.2, r: 0.04 }, { a: [34.6, 2, -3], b: [49, 0.36, 0.75], sag: 0.9, r: 0.04 },
    { a: [58, -1.6, -4.4], b: [49, 0.36, 0.75], sag: 0.4, r: 0.03 }, { a: [-46, -1.6, -5], b: [-38, 0.36, 0.75], sag: 0.4, r: 0.03 },
  ]
  put("quayLines", "moorings", { lines })
  // Gear along the rails and at the mast's foot, clear of where the crew walk.
  put("dockGear", "ship-gear", { at: SHIP, yaw: -90, things: [
    [-4.75, -7.4, "cask", 1], [-4.8, -6.5, "cask", 0.95], [-4.75, -1.3, "cask", 1], [4.8, -7.2, "cask", 1], [4.75, -0.4, "coil", 1], [0.85, -7.1, "cask", 1], [-2.1, -6.35, "cask", 0.95], [-2.95, -7.5, "coil", 0.9], [-5.15, -3.4, "hank", 1], [-5.15, -4.6, "hank", 1], [-5.15, -2.2, "hank", 1], [5.15, -3.6, "hank", 1], [5.15, -5, "hank", 1], [-4.6, 2.2, "net", 1], [4.5, 3.6, "coil", 1], [-4.4, 6.4, "cask", 1], [-4.5, 7.3, "cask", 0.9], [4.4, 12, "coil", 1], [-3.9, 11.4, "net", 1.1], [2.2, -5.9, "chain", 0.8],
    [-2.6, -5.85, "coil", 0.95], [-2.35, -5.3, "line", 1.1], [-0.75, -1.72, "coil", 0.8], [-0.4, -2.1, "line", 1], [1.05, -6.75, "line", 0.8],
    // About the hatch, low enough to step over.
    [-2.5, -3.1, "cask", 1], [-1.75, -2.4, "cask", 0.95], [1.95, -6.6, "coil", 0.85], [-2.75, -4.2, "chain", 0.7],
  ] })

  // ── What lies about on any wharf, against the bollards, the walls and the stacks ──
  const litter: [string, number, number, number, number][] = [
    ["coil", -17.2, 1.5, 0.9, 0], ["coil", 22.8, 1.5, 0.9, 0], ["coil", 34.3, 1.5, 0.9, 0], ["nets", -8.4, 1.3, 0.9, 30], ["sacks", 12.8, 5.7, 0.8, 20], ["sacks", -2.6, 3.7, 0.7, 60], ["sacks", 24, 5.2, 0.8, 0], ["straw", 12.2, 5, 1.2, 0], ["straw", -4.2, 4.6, 1, 0],
    ["bales", 21.4, 1.2, 1, 8], ["bales", 23, 6.2, 1, 80], ["planks", 26, 1.6, 1.1, 4], ["nets", 37.8, 1.7, 1.1, 0], ["nets", 46.2, 2, 1.1, 70], ["fish", 44.6, 1.4, 0.9, 0], ["casks", 0, 0, 0, 0],
    // On the arm, in the foreground of the first view.
    ["bales", -24.4, -14.3, 1.25, 96], ["bales", -23.9, -10.9, 1.15, 84], ["cask", -25.5, -13.3, 0.95, 0], ["coil", -23.5, -20.9, 1, 0], ["sacks", -24.5, -21.6, 0.85, 30], ["straw", -25.2, -15.2, 1.2, 40], ["coil", -26.8, -15.8, 0.7, 0], ["cask", -23.4, -8.9, 0.95, 0], ["sacks", -25.4, -9.4, 1, 40], ["planks", -24.2, -22.4, 1, 84], ["straw", -26.9, -17.4, 1.5, 20], ["coil", -25.6, -18.7, 1.25, 40], ["straw", -24.6, -12.2, 1.4, 70], ["pots", -26, -8.6, 0.8, 0],
    // Outside the shed.
    ["cask", -19.6, 14.4, 0.95, 0], ["cask", -19.5, 15.1, 0.9, 0], ["coil", -19.6, 6.3, 0.9, 0], ["planks", -19.5, 5.6, 1, 92], ["straw", -19.2, 9, 1.2, 0], ["straw", -19, 11.4, 1, 60], ["sacks", -28.6, 11.3, 0.9, 90],
    ["straw", -24.2, 9, 1.4, 0], ["straw", -23, 11.4, 1.2, 50],
  ]
  litter.filter(([kind]) => kind !== "casks").forEach(([kind, x, z, size, yaw], i) => put("quayCargo", `litter-${i}`, { kind, size, at: [x, z], yaw }))
  for (const [i, from, to, sag] of [[0, [-10.6, 8.6, 23.2], [3.4, 6.6, 29.4], 1.2], [1, [16, 7.6, 23.4], [12.3, 7, 29.8], 0.9], [2, [32.2, 8, 23.4], [35, 8, 23.4], 0.5]] as [number, P3, P3, number][]) put("fairBunting", `bunting-${i}`, { from, to, sag, spacing: 0.5 })

  // ── The bank opposite: old fronts in shade, awnings, a scaffold of cranes ──
  let x = -74
  const cloths = ["#c9ab82", "#b98d5e", "#d2bb92", "#c2935c", "#b87f4c"]
  for (let i = 0; x < 122; i++) {
    const [w, h] = [8 + ((i * 37) % 23) / 6.5, 10.5 + ((i * 53) % 19) / 2.6]
    put("quayHouse", `north-${i}`, { at: [x + w / 2, NORTH - 11.5 - ((i * 29) % 7) * 0.3], w, d: 9.5, h, fine: x > -8 && x < 46 ? 1 : 0, stone: i % 3 !== 1, roof: ["gable", "hip", "gable", "terrace"][i % 4], hoist: i % 4 === 1, balcony: i % 3 === 0, loggia: i % 5 === 3, awn: i % 2 ? AWNINGS[i % 4] : undefined, tone: 0.72, goods: false })
    if (i % 2 === 0 && x > -20) put("quayTent", `north-tent-${i}`, { at: [x + w / 2, NORTH - 3.9], yaw: ((i * 31) % 9) - 4, w: 5 + (i % 3) * 0.4, d: 3.2, h: 2.4, rise: 0.9, peak: [1, 0.6, 0.9][i % 3], cloth: cloths[i % 5], goods: i % 5 })
    x += w + 0.3 + ((i * 17) % 5) * 0.35
  }
  for (const [i, at, height, reach, yaw] of [[0, [8, NORTH - 2.4], 12.6, 7.4, 8], [1, [40, NORTH - 2.4], 11.4, 7, -10], [2, [74, NORTH - 2.6], 13, 8, 4]] as [number, P2, number, number, number][]) put("quayCrane", `north-crane-${i}`, { at, yaw, height, reach, load: 2.6, fine: false })

  // ── The city: a bridge at the harbour's head, a temple, and the castle on its hill ──
  put("quayBridge", "harbour-bridge", { from: [146, NORTH - 4], to: [146, 4], arches: 4, deck: 7.5, water: WET, wide: 7, tower: 20 })
  put("fairTemple", "harbour-temple", { at: [206, -62], r: 15, drum: 2 })
  const hill = { at: [104, -196], radius: 84, flat: 36, height: 34 }
  put("quayTown", "castle-town", { area: [6, -292, 206, -88], count: 250, height: [7, 13], wide: [6, 11], hill, face: [20, -10] })
  put("quayTown", "north-roofs", { area: [-190, -170, 6, -66], count: 150, height: [9, 16], face: [0, -10], spires: 0.05 })
  put("quayTown", "north-roofs-east", { area: [6, -88, 140, -66], count: 60, height: [10, 16], face: [20, -10], spires: 0.05 })
  put("quayTown", "east-city", { area: [160, -150, 330, 130], count: 200, height: [9, 18], wide: [8, 14], face: [0, -10], spires: 0.08 })
  put("quayTown", "south-roofs", { area: [-150, 47, 170, 120], count: 190, height: [10, 17], face: [0, 0], spires: 0.03 })
  put("quayTown", "west-roofs", { area: [-240, -60, -84, 110], count: 130, height: [8, 15], face: [0, 0], spires: 0.04 })
  const crown = (dx: number, dz: number): P3 => [hill.at[0] + dx, hill.height - 0.6, hill.at[1] + dz]
  put("quayKeep", "castle-keep", { at: crown(0, 0), yaw: 20, width: 17, height: 40, cap: 24 })
  put("quayKeep", "castle-hall", { at: crown(-19, 7), yaw: 20, width: 13, height: 24, cap: 14 })
  for (const [i, dx, dz, r, h, cap] of [[0, -28, -4, 4.6, 32, 14], [1, 15, 14, 5, 44, 18], [2, 26, -6, 4.4, 30, 13], [3, -10, 20, 4.2, 26, 12]]) put("fairTower", `castle-tower-${i}`, { at: crown(dx, dz), r, h, cap })
  for (const [i, dx, dz, yaw, length] of [[0, -4, 24, 8, 44], [1, 26, 12, 62, 26], [2, -29, 10, -70, 24]]) put("quayRampart", `castle-wall-${i}`, { at: crown(dx, dz), yaw, length, height: 12 })

  // ── The people ──
  const crowd = set.crowd as unknown as { library: string; groups: { type: string; people?: Spec[]; count?: number }[] }
  if (!wrecked) {
    // Those the set stands on the arm step aside, so the water and the ship lie open to the first view.
    const aside: Record<string, P2> = { "-24.6": [-23.9, -23.7], "-25.8": [-24.8, -23.2], "-26.4": [-24.5, -10.1] }
    for (const g of crowd.groups) for (const one of g.people ?? []) { const to = aside[String((one.at as number[])[0])]; if (to) one.at = to }
    const folk: [string, number, number, number, number?][] = [
      // On the arm.
      ["woman", -23.5, -23.2, 70], ["child", -23.3, -22.4, 60], ["merchant", -25.6, -11.6, 30], ["woman", -23.4, -12.6, 200], ["merchant", -23.1, -10.4, 100],
      // Along the quay.
      ["porter", -8.6, 3.4, 70], ["packer", -7.2, 2.2, 160], ["porter", 19, 7.6, 0], ["packer", 21.8, 3.4, 220], ["merchant", 9.2, 12.6, 300], ["woman", 8.4, 13.2, 120], ["traveler", 14.6, 11.4, 200], ["porter", 28.6, 4.2, 90], ["packer", 30.4, 2.6, 270], ["merchant", 32, 8.6, 180], ["traveler", 36.4, 6.4, 90], ["woman", 40, 9.8, 270],
      ["merchant", -9.4, 17.2, 180], ["woman", -10.6, 17, 160], ["traveler", -17.6, 17.4, 180], ["woman", 27.2, 16.8, 10], ["packer", 34.2, 16.6, 0], ["merchant", 46.4, 17, 0], ["child", 0.4, 16.6, 90],
      // Hands aboard, and in the boats.
      ["packer", 3.4, -9.6, 100, 0], ["porter", 10.4, -4.4, 20, 0], ["traveler", 21.4, -10.6, 200, 0], ["packer", -4.2, -8.4, 270, 3.08], ["porter", -5.2, -6, 300, 3.08], ["merchant", 30, -7.8, 260, 5.65],
      ["packer", -9.6, -18.6, 90, -5.3], ["porter", -12.4, -19.6, 60, -5.3], ["packer", 27.6, -20.4, 260, -5.3], ["porter", 10.8, -24, 80, -5.4], ["traveler", -16, -14.2, 20, -5.4],
      // Across the water.
      ...Array.from({ length: 22 }, (_, i): [string, number, number, number] => [["porter", "merchant", "woman", "packer", "traveler"][i % 5], -14 + i * 3.6 + ((i * 7) % 5) * 0.5, NORTH - 1.6 - ((i * 13) % 6) * 0.7, (i * 67) % 360]),
    ]
    crowd.groups.push({ type: "points", people: folk.map(([kind, px, pz, yaw, y]) => ({ kind, at: [px, pz], yaw, ...(y === undefined ? {} : { y }) })) })
  } else {
    // ── What the drake left ──
    const clear = [[-4.6, 8.4, 1], [6.8, 3.6, 1.3], [4.7, 1.3, 0.7], [1.5, 2.6, 0.7], [0.2, 5, 0.7]]
    put("dockWreck", "boards-gangway", { at: [6.4, 0.012, 2.6], kind: "boards", size: 5.6, count: 64, clear: clear.map(([cx, cz, q]) => [cx - 6.4, cz - 2.6, q]) })
    put("dockWreck", "boards-near", { at: [0.6, 0.012, 6.6], yaw: 24, kind: "boards", size: 3.6, count: 18 })
    put("dockWreck", "boards-stacks", { at: [12.6, 0.012, 5.4], kind: "boards", size: 2.6, count: 26 })
    for (const [i, cx, cz, yaw, k] of [[0, 9.6, 3, 20, 0.95], [1, 11.6, 5.4, -30, 0.9], [2, 3.2, 4.6, 50, 0.85]]) put("dockWreck", `crate-${i}`, { at: [cx, 0.012, cz], yaw, kind: "crate", size: k })
    for (const [i, cx, cz, yaw, tone, k] of [[0, 7.4, 4.6, 30, "#8f3a2a", 1], [1, 9.4, 5.6, -20, "#c98a26", 0.9], [2, 4.8, 6.2, 70, "#2f5f63", 0.9]] as [number, number, number, number, string, number][]) put("dockWreck", `silk-${i}`, { at: [cx, 0.012, cz], yaw, kind: "silk", tone, size: k })
    for (const [i, cx, cz, yaw] of [[0, -1.2, 5.6, 30], [1, 12.6, 6.6, -40], [2, 16.4, 7.4, 80]]) put("dockWreck", `cask-${i}`, { at: [cx, 0.012, cz], yaw, kind: "cask" })
    put("dockWreck", "cart", { at: [13.9, 0.012, 8.6], yaw: 25, kind: "cart" })
    for (const [i, cx, cz, yaw, k, n] of [[0, 5.6, 1.6, 10, 1.3, 46], [1, 7.7, 2.8, 40, 1.1, 34], [2, 4.4, 2.2, -20, 0.9, 26], [3, 9.2, 1.7, 60, 0.9, 26]]) put("dockWreck", `acid-${i}`, { at: [cx, 0, cz], yaw, kind: "acid", size: k, count: n })
    put("mist", "dust", { at: [14, 0, 6.4], yaw: 28, width: 17, height: 5, layers: 3, spacing: 2.6, materials: { mist: "dockDust" } })
    put("mist", "steam", { at: [9.4, 0, 0.4], yaw: 40, width: 9, height: 3.2, layers: 3, spacing: 1.6, materials: { mist: "dockSteam" } })
    // Cold breath off the water, lying along the deck past the hatch.
    put("mist", "chill", { at: [18.5, 0.3, -4.7], yaw: 0, width: 8, height: 3.2, layers: 2, spacing: 0.7, flat: true, materials: { mist: "dockChill" } })
  }
  const behind = set as unknown as { backdrops?: unknown[]; life?: { birds?: Spec; smoke?: Spec } }
  // Splinters’ dust and spray still hanging where the drake came down.
  if (wrecked && behind.life) behind.life.smoke = { count: 110, sources: [[4.4, 0.1, 1.2], [8.6, 0.1, 4.6], [11.2, 0.1, 1.8], [1.4, 0.1, 2.6], [14.6, 0.1, 6.2], [6.6, 0.1, 0.4]], height: 2.4, span: 1.5, opacity: 0.34 }
  behind.backdrops = []
  // Gulls about the masts, near enough to be seen as gulls.
  if (behind.life?.birds) Object.assign(behind.life.birds, { count: 34, center: [44, -46], spread: [64, 40], radius: [6, 22], height: [20, 48] })
  // The market's cloths and goods are not on the quay, and a set holds 128 materials.
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => !/^(goods|tent|pennant|banner|flag|sack|gourd|pottery|chest|coin|shield|queue|coal|parchment|sail|furl|crate|basket|table|curtain|silk|slag|scorch|acid|shaft|shutter|lead|glass|cage|roof|plaster|far|hull|wale|band|gilt|trim|deck|rail|hold|post|mast|net)/.test(name) || name in DOCK_MATERIALS))
}

export const DOCKS: Made = { dress: dressDocks }

export const DOCKS_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "docks", materials: DOCK_MATERIALS },
  harvestFair: { materials: {}, files: { ...FAIR_FILES, sky: `${T}quay-sky.webp` }, sky: { gain: 1.3, turn: -107, pale: 0.22, tint: "#fffaf2" }, z: -10000, as: { paving: "plain", meadow: "plain", water: "dockWater", quayFlag: "dockFlags", fairCanvas: "dockSail", quayGilt: "dockLeaf", quayRelief: "dockLeaf", quayCarving: "dockLeaf", wyrmPlanks: "dockWet", dockDeck: "dockPaint", dockPatina: "dockPlate" }, alone: true },
  params: { isobox: "-38,-20,44,24", isowhole: "1", isohaze: "1", isofill: "0.3", isovignette: "0.32", paint: "0", bloom: "on", dof: "on", dofReach: "0.35", figenv: "0.4" },
  shots: { play: { iso: "-26,30,40,40", isoat: "2,0,2" } },
  atmosphere: {
    // Low over the far bank, from behind the first view, so the near stones lie in shade and the ship and the arcades take it.
    sun: { direction: [-0.34, 0.36, -0.87], color: "#ffd7a2", intensity: 10.5, target: [4, 0, 0], distance: 300, shadow: { left: -62, right: 62, top: 62, bottom: -62, near: 190, far: 440, size: 4096 } },
    hemisphere: { sky: "#a3bcd2", ground: "#6a543c", intensity: 0.62 },
    sky: { clouds: 0, horizon: "#eadbc0" },
    environment: 0.32,
    fog: { density: 0.0056, color: "#c6d0d4", start: 52 },
    exposure: 1.06,
    grade: "warm",
    wind: 0.8,
    post: { contrast: 0.64, saturation: 1.04, vignette: 0.36, bloomThreshold: 1.5, bloomStrength: 0.14 },
  },
}

// The same quay after the drake: the sun low behind the ship, gold along the wet boards, blue in the shade, and dust in the
// air. The after castle keeps most of it off the hatch, which lies in cold light.
export const WRECK_LOOK: Look = {
  ...DOCKS_LOOK,
  harvestFair: { ...DOCKS_LOOK.harvestFair!, sky: { gain: 0.8, turn: -75, tint: "#f1ebe0", pale: 0.12 }, as: { ...DOCKS_LOOK.harvestFair!.as, quayGilt: "dockLeafDim", quayRelief: "dockLeafDim", quayCarving: "dockLeafDim", dockDeck: "dockPaintCold" } },
  made: { place: "docks", materials: { ...DOCK_MATERIALS, ...only(["quayHull", "quayPaint", "quayBand", "quayTar"], "#83776a"), ...only(["quaySpar", "quayOak"], "#d2c2ae"), ...only(["quayPlank"], "#a9a393") } },
  params: { ...DOCKS_LOOK.params, isovignette: "0.4" },
  atmosphere: {
    ...DOCKS_LOOK.atmosphere,
    sun: { direction: [0.885, 0.4, -0.2], color: "#ffb65e", intensity: 13, target: [4, 0, 0], distance: 300, shadow: { left: -62, right: 62, top: 62, bottom: -62, near: 190, far: 440, size: 4096 } },
    hemisphere: { sky: "#7fa6d6", ground: "#4a4f58", intensity: 1.2 },
    environment: 0.34,
    fog: { density: 0.0125, color: "#bcc2c4", start: 20 },
    exposure: 1.06,
    grade: "neutral",
    // The sky’s cold light, let down past the sails on the far side of the hatch.
    lights: [{ at: [18.9, 3.1, -5], color: "#b4ece5", intensity: 84, distance: 9 }, { at: [20.8, 1.9, -9.2], color: "#bfe4e2", intensity: 7, distance: 6 }, { at: [16.5, 2.1, -9.4], color: "#e6dcc6", intensity: 4.5, distance: 4.5 }, { at: [20.6, 2.2, -5.4], color: "#dcd8c8", intensity: 3, distance: 4.2 }] as unknown as Spec,
    post: { contrast: 0.7, saturation: 1.08, vignette: 0.48, bloomThreshold: 1.4, bloomStrength: 0.2 },
  },
}
