// The Old Grand Library as Opus 5.6 builds it: a nave of black walnut and gilt under a vault painted with the stars, in
// late morning sun. Its piers are towers of books with oaks carved over them, and every book on every shelf is its own.
// The painting it answers to is the adventure's own. It keeps the plan, marks, cameras and solids of the hall the game
// plays, which stands larger than the set's first one. Shapes: packages/stage/src/builders/grandlibrary*.ts and
// library-books.ts. Textures: scripts/stage-textures-library.mjs. Gilt and mouldings are the Blackthorn mansion's.
import { interiorLighting } from "@d20/stage/interior-lighting"
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { MANSION_MATERIALS } from "./blackthorn-ballroom"
import type { Made } from "./made"
import { named, own, place } from "./high-road"
import type { Patron } from "./wyrm-company"

type P2 = [number, number]
type P3 = [number, number, number]
type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const image = (name: string, more: Spec = {}) => ({ type: "image", map: `${T}${name}.webp`, shade: true, ...more }) as MaterialSpec
const goods = (tint: string, roughness: number, more: Spec = {}) => image("fair-linen", { floor: false, mirrored: false, size: [0.5, 0.5], tint, roughness, ...more })
const walnut = (more: Spec) => image("bk-walnut", { mirrored: false, normal: `${T}bk-walnut-normal.webp`, relief: 0.8, size: [1.2, 1.2], ...more })
const mansion = (name: string, more: Spec = {}) => ({ ...MANSION_MATERIALS[name], ...more }) as MaterialSpec

const MATERIALS: Record<string, MaterialSpec> = {
  // Gold two hundred years old: its own pictures over the ballroom's mouldings.
  bkGilt: mansion("bkGilt", { map: `${T}lib-gilt.webp`, roughnessMap: `${T}lib-gilt-arm.webp`, metalnessMap: `${T}lib-gilt-arm.webp`, aoMap: `${T}lib-gilt-arm.webp`, metalness: 0.72, glow: 0.03, tint: "#ffffff" }),
  // Mouldings that are not gilt are the walnut they were cut from.
  bkCarved: image("bk-walnut", { floor: false, mirrored: false, double: true, normal: `${T}bk-mould-normal.webp`, relief: 1.1, shadow: false, aoMap: `${T}bk-mould-arm.webp`, roughness: 0.88, tint: "#848890" }),
  bkCarving: mansion("bkCarving", { map: `${T}lib-carving.webp`, roughnessMap: `${T}lib-carving-arm.webp`, metalnessMap: `${T}lib-carving-arm.webp`, aoMap: `${T}lib-carving-arm.webp`, metalness: 0.72, glow: 0.03, relief: 1.7, tint: "#ffffff" }),
  // The figures, each in its own scan's maps.
  libFigure: image("lib-figure", { floor: false, mirrored: false, shadow: false, normal: `${T}lib-figure-normal.webp`, relief: 1, roughnessMap: `${T}lib-figure-arm.webp`, metalnessMap: `${T}lib-figure-arm.webp`, aoMap: `${T}lib-figure-arm.webp`, metalness: 0.7, roughness: 1 }),
  libHead: image("lib-head", { floor: false, mirrored: false, shadow: false, normal: `${T}lib-head-normal.webp`, relief: 1.4, roughnessMap: `${T}lib-head-arm.webp`, metalnessMap: `${T}lib-head-arm.webp`, aoMap: `${T}lib-head-arm.webp`, metalness: 0.7, roughness: 1 }),
  libMarble: image("lib-marble", { floor: false, mirrored: false, shadow: false, normal: `${T}lib-head-normal.webp`, relief: 1.2, roughness: 0.6 }),
  bkBreccia: mansion("bkBreccia", { roughness: 0.62, tint: "#8c8890" }),
  // Wood: what is joined and carved, and what is walked on.
  libCase: walnut({ floor: false, roughness: 0.56, tint: "#858a92" }),
  libFloor: walnut({ footstep: "wood", shadow: false, roughness: 0.56, relief: 0.5, tint: "#a8a8ae" }),
  // Every spine is a cell of one picture. They throw no shadow: the cases do it for them.
  libBook: image("lib-spines", { floor: false, mirrored: false, shadow: false, normal: `${T}lib-spines-normal.webp`, roughnessMap: `${T}lib-spines-arm.webp`, aoMap: `${T}lib-spines-arm.webp`, metalnessMap: `${T}lib-spines-arm.webp`, metalness: 0.7, roughness: 0.92, relief: 1.1, tint: "#dcd4cc" }),
  libTome: image("lib-hide", { floor: false, mirrored: false, shadow: false, normal: `${T}lib-hide-normal.webp`, relief: 0.8, size: [0.4, 0.4], roughness: 0.55 }),
  libHide: image("lib-hide", { floor: false, mirrored: false, shadow: false, normal: `${T}lib-hide-normal.webp`, relief: 1.1, size: [0.55, 0.55], roughness: 0.44, double: true, clearcoat: 0.12, clearcoatRoughness: 0.4 }),
  libPage: image("lib-pages", { floor: false, shadow: false, mirrored: false, roughness: 0.9, tint: "#e6dcc8", double: true }),
  // Plaster and glass.
  libVault: image("lib-vault", { floor: false, mirrored: false, size: [5.2, 5.2], metalnessMap: `${T}lib-vault-arm.webp`, roughnessMap: `${T}lib-vault-arm.webp`, metalness: 0.8, roughness: 0.95, tint: "#cfd6d8" }),
  libDome: image("lib-dome", { floor: false, mirrored: false, roughness: 0.4, glow: 1.25, tint: "#404448" }),
  libGlass: image("lib-glass", { floor: false, mirrored: false, roughness: 0.3, glow: 1.5, tint: "#404448" }),
  libThyra: { type: "image", floor: false, mirrored: false, map: `${T}stained-thyra.jpg`, roughness: 0.3, glow: 1.5, tint: "#404040", shade: true } as MaterialSpec,
  libSaint: { type: "image", floor: false, mirrored: false, map: `${T}stained-saint.jpg`, roughness: 0.3, glow: 1.3, tint: "#404040", shade: true } as MaterialSpec,
  libDoor: { type: "image", floor: false, mirrored: false, map: `${T}door-thyra.jpg`, roughness: 0.6, tint: "#cf5a44", shade: true } as MaterialSpec,
  // Cloth.
  libRunner: image("lib-carpet", { footstep: "soft", shadow: false, mirrored: false, roughness: 0.96, tint: "#d4a898" }),
  libGoods: goods("#ffffff", 0.82, { double: true, shadow: false }),
  // The stone room.
  libStone: { type: "image", footstep: "stone", mirrored: false, map: `${T}quay-slab.webp`, normal: `${T}quay-slab-normal.webp`, relief: 1.1, size: [1.7, 1.7], tint: "#9c9488", roughness: 0.86, shade: true, double: true } as MaterialSpec,
  libPane: { type: "glass", color: "#a8c4e0", opacity: 0.1, roughness: 0.05 },
  libWard: { type: "plain", color: "#04080c", roughness: 1, emissive: "#6fb8ff", emissiveIntensity: 2.4 },
  libSun: { type: "plain", color: "#000000", roughness: 1, emissive: "#ffc470", emissiveIntensity: 2.2 },
  libAmber: { type: "glass", color: "#2a0c02", opacity: 0.5, roughness: 0.16, emissive: "#ff6a10", emissiveIntensity: 0.42 },
  libShaft: { type: "glow", color: "#ffdfae", opacity: 0.0112 },
  wyrmWax: goods("#fff0d4", 0.5, { shadow: false }),
  wyrmFlame: { type: "plain", color: "#000000", roughness: 1, emissive: "#ffa040", emissiveIntensity: 4 },
  wyrmHalo: { type: "fire", color: "#ff9a3c", intensity: 0.3, form: "halo" },
}

// ── The plan the game plays ──────────────────────────────────────────────────
const BAYS = [-8.875, -2.625, 3.625, 9.875, 16.125, 22.375, 28.625, 34.875]
const PIERS = [-12, -5.75, 0.5, 6.75, 13, 19.25, 25.5, 31.75]
const both = [-1, 1] as const
// Where the sun stands: high in the south-east, so each east window lays its patch on the carpet.
const SUN: P3 = [0.587, 1, 0.24]

const SHOTS = {
  hall: { position: [0, 3.2, 29], target: [0, 7.4, -6], fov: 66, label: "The great hall" },
  dome: { position: [0.8, 1.6, -1.8], target: [0, 16, 0.2], fov: 66, label: "The dome" },
  stacks: { position: [-8.65, 1.65, 7.2], target: [-14.7, 2.85, 10.35], fov: 63, label: "The stacks" },
  gallery: { position: [6.25, 6.2, 19], target: [-5, 5.2, -5], fov: 63, label: "The galleries" },
  lecterns: { position: [1.8, 1.6, -2.2], target: [5.4, 1.1, -8.4], fov: 54, label: "The lecterns" },
  table: { position: [0.4, 1.7, 2.4], target: [-1.8, 0.8, 5.8], fov: 54, label: "The reading table" },
  door: { position: [0, 1.65, -5], target: [0, 2.6, -12.2], fov: 56, label: "The red door" },
  archives: { position: [-2.5, 1.65, -12.9], target: [1.6, 1.1, -17.2], fov: 64, label: "The private archives" },
  cabinet: { position: [-0.6, 1.5, -14], target: [3, 1.2, -15.8], fov: 52, label: "The glass cabinet" },
}

export function dressLibrary(set: LookSet) {
  const parts = named(set)
  const out: Part[] = []
  const under: [number, number, number, number, number][] = []
  const shade = (part: Part, hx: number, hz: number, deep: number) => {
    const at = part.at as number[]
    const turn = (((part.yaw as number) ?? 0) * Math.PI) / 180
    const [c, s] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))]
    under.push([at[0], at[at.length - 1], hx * c + hz * s, hx * s + hz * c, deep])
  }
  const put = (type: string, id: string, more: Spec = {}) => { const part = { type, id: `lib-${id}`, ...more } as unknown as Part; out.push(part); return part }
  const held = (part: Part, type: string, more: Spec = {}) => { const next = { type, ...place(part), as: own(part), ...more } as unknown as Part; out.push(next); return next }

  // ── What the set has already ──
  for (const part of parts) {
    const at = part.at as number[]
    if (part.type === "globe" || part.type === "candleStand") { shade(part, 0.22, 0.22, 0.4); out.push(part); continue }
    if (part.type === "chair") { shade(part, 0.16, 0.16, 0.4); held(part, "libChair", { back: part.back }); continue }
    if (part.type === "bench") { shade(part, 1.4, 0.1, 0.5); held(part, "libBench", { length: part.length, depth: part.depth }); continue }
    if (part.type === "armchair") { shade(part, 0.36, 0.36, 0.7); held(part, "libWing", { read: at[0] < -5 }); continue }
    if (part.type === "desk") {
      const [l, w] = [part.length as number, (part.width as number) ?? 0.7]
      shade(part, l / 2 - 0.1, w / 2 - 0.1, 0.62)
      if (part.kind === "lectern" || part.kind === "double") held(part, "libLectern", { length: l, width: w, double: part.kind === "double", candle: part.candle !== false })
      else if (part.kind === "refectory") held(part, "libTable", { length: l, width: w, lamps: l > 4 ? [-l * 0.16, l * 0.27] : [l * 0.3], busy: 0.8, chart: at[0] > 0 ? 0.4 : 0.12 })
      else held(part, "libDesk", { length: l, width: w, busy: part.id === "archive-table" ? 0.8 : 1.1 })
      continue
    }
    // The stone room's three walls, its two cases and the locked cabinet.
    if (part.type === "wall" && at[1] < -13) { held(part, "woodHeld"); continue }
    if (part.type === "bookcase" && at[1] < -13) { held(part, "libCase", { length: part.length, height: part.height, depth: 0.44, lod: 1, eye: 1.8, chest: 0.32, scrolls: 0.2, full: 0.86, bay: 1.05, shelves: 5, tops: at[1] < -18 ? [[-2, "box"], [-0.9, "pile"], [1.2, "bust"], [2.3, "pile"]] : [[-0.9, "pile"], [0.6, "box"]] }); continue }
    if (part.id === "cabinet") { held(part, "libCabinet"); continue }
    if (part.type === "sphere") { out.push(part); continue }
    // The rug under the dome, and the one before the archives' table.
    if (part.type === "panel" && part.material === "rug" && at[2] !== -10.6) out.push(part)
    else if (part.type === "box" && part.material === "ground") out.push(part)
  }

  // ── The hall ──
  put("libHall", "hall")
  put("woodHeld", "wall-north", { at: [0, -12.2], as: { type: "wall", length: 30.8, height: 20, thickness: 0.4, openings: [{ at: 0, width: 1.8, height: 3, kind: "door" }] } })
  put("woodHeld", "wall-south", { at: [0, 38.2], yaw: 180, as: { type: "wall", length: 30.8, height: 20, thickness: 0.4, openings: [{ at: 0, width: 3.6, height: 5, kind: "door" }] } })
  for (const e of both) put("woodHeld", `wall-${e}`, { at: [e * 15.2, 13], yaw: -e * 90, as: { type: "wall", length: 50, height: 16, thickness: 0.4 } })
  put("libPortal", "portal-north", { at: [0, 0, -11.99], width: 1.8, height: 3 })
  put("libPortal", "portal-south", { at: [0, 0, 37.99], yaw: 180, width: 3.6, height: 5, thyra: false })
  put("libDoors", "door", { at: [0, 0, -12.04], width: 1.8, height: 3 })
  put("libDoors", "door-within", { at: [0, 0, -12.37], yaw: 180, width: 1.8, height: 3 })
  put("libDoors", "door-south", { at: [0, 0, 38.06], yaw: 180, width: 3.6, height: 5, thyra: false })
  for (const z of [-11.54, 37.54]) for (const e of both) {
    put("libColumn", `column-${z}-${e}`, { at: [e * 2.85, z], height: 3.3, radius: 0.45, fine: z < 0, as: { type: "column", height: 3.3, radius: 0.45 / 1.45 } })
    put("libColumn", `giant-${z}-${e}`, { at: [e * 3.3, z], height: 14.9, radius: 0.493, fine: z < 0, as: { type: "column", height: 14.9, radius: 0.34 } })
    under.push([e * 3.1, z, 0.5, 0.3, 0.6])
  }
  for (const e of both) put("libSaint", `saint-${e}`, { at: [e * 2, 0, -11.44], tall: 1.75, as: { type: "cylinder", radius: 0.33, height: 0.22, solid: true, material: "libCase" } })
  for (const e of both) for (const [i, z] of PIERS.entries()) {
    put("libPier", `pier-${e}-${i}`, { at: [e * 7.8, z], side: e, lod: (e < 0 && z === 6.75) || (e > 0 && z < -5) ? 1 : 0, near: z > 12 && z < 20, dim: e < 0 && z < 2 ? 0.45 : 1, flat: z === -12, far: z < 13 || z > 30, saint: z < 30, candles: true, as: { type: "column", height: 9.6, radius: 0.58 } })
    under.push([e * 7.8, z, 0.75, 0.75, 0.7])
  }

  // ── Cases ──
  const shelf = (id: string, at: number[], yaw: number, length: number, more: Spec = {}) => put("libCase", id, { at, yaw, length, height: 3.8, as: { type: "bookcase", length, height: 3.8, depth: 0.46, bay: 1.1, books: ["libCase"] }, ...more })
  const eyes = [3.3, 2.2, -1]
  const beside: P2[] = [[-3.125, 2.12], [3.125, 2.12]]
  // Books lie open on a chained desk along these, clear of the ladders.
  const desks: Record<string, P2> = { "-1-2": [-2.74, -0.1], "-1-3": [-2.75, 0.15], "-1-5": [-1.9, 1.9], "1-2": [-1.9, 1.9], "1-4": [-1.9, 1.9], "1-5": [-1.9, 1.9] }
  for (const e of both) for (const [i, z] of BAYS.entries()) {
    const near = e < 0 && (i === 2 || i === 3)
    for (const [level, y] of [0, 4.2, 8.4].entries()) {
      if (level === 2 && i % 2) continue
      shelf(`case-${e}-${i}-${level}`, [e * 15, y, z], -e * 90, 5.88, { lod: near && !level ? 1 : 0, eye: eyes[level], far: level > 0 || i > 5 || i === 0 || (e > 0 && i !== 3 && i !== 4), ladder: level ? undefined : near ? (i === 3 ? 1.3 : 1.5) : i % 3 === 0 ? 1.4 * e : undefined, gone: 0.01, scrolls: (i + level) % 3 === 1 ? 0.04 : 0, ...(level === 1 ? { lamps: beside, glow: 0.8 } : {}), ...(level ? {} : { lamps: beside, glow: 1.35, desk: desks[`${e}-${i}`] }) })
      if (!level) under.push([e * 14.8, z, 0.3, 3, 0.6])
    }
  }
  for (const [z, yaw] of [[-12, 0], [38, 180]]) for (const e of both) for (const [level, y] of [0, 4.2, 8.4].entries()) {
    shelf(`end-${z}-${e}-${level}`, [e * 9.25, y, z], yaw, 10.1, { eye: eyes[level], far: true, bay: 1.24, tops: level === 2 ? [[-3.6, "box"], [-1.2, "globe"], [1.3, "pile"], [3.7, "pile"]] : [] })
    if (!level) under.push([e * 9.25, z, 5, 0.4, 0.6])
  }
  for (const e of both) for (const z of [3, 13, 23, 33]) for (const back of [0, 1]) {
    shelf(`cross-${e}-${z}-${back}`, [e * 10.8, 0, z - back * 0.02], back * 180, 3.4, { lod: e < 0 && z === 13 && back ? 1 : 0, far: z > 30 || (e > 0 && z < 13), ends: true, eye: 3.3, lamps: [[-1.8, 2.12], [1.8, 2.12]], glow: 0.7, tops: back || z > 30 ? [] : [[-1.1, z % 4 === 3 ? "globe" : "pile"], [0.1, "bust"], [1.15, z % 4 === 3 ? "pile" : "box"]] })
    if (!back) under.push([e * 10.8, z, 1.7, 0.5, 0.7])
    // A lamp on the end that looks on the nave.
    if (!back) put("libPilaster", `lamp-${e}-${z}`, { at: [e * 9.12, 0, z - 0.01], yaw: -e * 90, height: 3.62, width: 0.5, depth: 0.07, lamp: true })
  }

  // A pilaster between every two cases, with a lamp on it at the floor of the hall.
  for (const e of both) for (const [i, z] of [...PIERS.slice(1), -11.82, 37.82].entries()) for (const [level, y] of [0, 4.2, 8.4].entries()) {
    if (level === 2 && i > 6) continue
    put("libPilaster", `pilaster-${e}-${i}-${level}`, { at: [e * 15, y, z], yaw: -e * 90, plain: level > 0 || i > 4, height: level === 2 ? 3.7 : 3.85, width: level === 2 ? 0.3 : 0.44, depth: level === 2 ? 0.2 : 0.54, lamp: level < 2 && i < 7, bust: !level && i > 0 && i < (e < 0 ? 5 : 4) })
  }

  // ── Galleries and flights ──
  const along = [-18.75, -12.5, -6.25, 0, 6.25, 12.5, 18.75]
  for (const e of both) {
    const yaw = -e * 90
    // Local x runs north on the east side and south on the west, so a flight's gap changes sign.
    put("libDeck", `deck-${e}-1`, { at: [e * 15, 4.2, 13], yaw, length: 50, brackets: along, fine: e < 0 ? [[0, 11]] : [], lamps: along.filter((_, i) => i % 2 === 0) })
    put("libDeck", `deck-${e}-2`, { at: [e * 15, 8.4, 13], yaw, length: 50, brackets: along, gaps: [[e * 14, 2]], fine: [] })
    put("libDeck", `landing-${e}`, { at: [e * 12.8, 8.4, 27], yaw, length: 2, returns: [-1, 1] })
    for (const [level, y] of [4.2, 8.4].entries()) {
      put("libDeck", `deck-n-${e}-${level}`, { at: [e * 8.3, y, -12], length: 9, gaps: level ? [] : [[e * 2, 3.4]], brackets: [-3, 0, 3], returns: level ? [e < 0 ? 1 : -1] : [] })
      put("libDeck", `deck-s-${e}-${level}`, { at: [e * 8.3, y, 38], yaw: 180, length: 9, gaps: level ? [] : [[-e * 3.3, 2.3]], brackets: [-3, 0, 3], returns: [e < 0 ? -1 : 1] })
    }
    put("libFlight", `flight-${e}`, { at: [e * 10.3, -2], rise: 4.2, run: 7.8, width: 3.3, fine: false, as: { type: "stairs", rise: 4.2, run: 7.8, width: 3.3, rail: "none", boarded: true } })
    under.push([e * 10.3, -5.9, 1.7, 3.9, 0.75])
    put("libFlight", `flight-high-${e}`, { at: [e * 11.6, 4.2, 35.8], rise: 4.2, run: 7.8, width: 2.2, fine: false, as: { type: "stairs", rise: 4.2, run: 7.8, width: 2.2, rail: e < 0 ? "right" : "left" } })
  }

  // ── Reading tables down the nave ──
  for (const e of both) for (const [i, z] of [14.5, 22, 30.5].entries()) {
    put("libTable", `table-${e}-${i}`, { at: [e * 4.2, z], yaw: 90, length: 5, width: 1.15, lamps: i > 1 ? [0.1] : [-1.5, 0.1, 1.7], busy: i > 1 ? 0.5 : 1, chart: 0.22, as: { type: "desk", kind: "refectory", length: 5, width: 1.15 } })
    under.push([e * 4.2, z, 0.5, 2.4, 0.62])
    for (const k of both) {
      put("libBench", `bench-${e}-${i}-${k}`, { at: [e * 4.2 + k * 1.05, z], yaw: -k * 90, length: 4.4, depth: 0.32, height: 0.46, as: { type: "bench", length: 4.4, height: 0.45, depth: 0.32, back: 0.46 } })
      under.push([e * 4.2 + k * 1.05, z, 0.12, 2.1, 0.5])
    }
  }
  for (const e of both) for (const [i, z] of [4.7, 14.7, 24.7, 34.7].entries()) {
    put("libWing", `wing-${e}-${i}`, { at: [e * 11, z], yaw: -e * 52, read: i === 1, fine: i === 0, as: { type: "armchair" } })
    under.push([e * 11, z, 0.3, 0.3, 0.7])
  }

  // ── Floors, lamps, light ──
  put("libFloor", "floor", { area: [-15, -12, 15, 38], under: under.slice(0, 160) })
  const nave = under.filter(([x]) => Math.abs(x) < 3.4)
  put("libCarpet", "carpet-south", { from: 1.2, to: 36.6, width: 3, under: nave })
  put("libCarpet", "carpet-north", { from: -10.7, to: -3.7, width: 3, under: nave })
  for (const e of both) for (const z of [8, 18, 28]) put("libCarpet", `rug-${e}-${z}`, { x: e * 10.75, from: z - 3.5, to: z + 3.4, width: 2.5, tone: 0.82, under: under.filter(([x, q]) => Math.abs(x - e * 10.75) < 2.6 && Math.abs(q - z) < 5) })
  for (const [i, [z, spin]] of [[9, 20], [19, 62], [31, 105]].entries()) put("libArmillary", `heavens-${i}`, { at: [0, 8.9, z], radius: 1.55, hang: 10.8, spin })
  put("libShafts", "shafts", {
    way: SUN.map((v) => -v) as P3, long: 19, eye: SHOTS.hall.position as P3,
    from: [[7.7, 14.7, 10.4, 1.3, 1], [7.7, 14.9, 16.125, 1.5, 1], [7.7, 14.9, 22.375, 1.5, 0.6], [7.7, 15.4, -3.55, 1.3, 1], [7.7, 16.2, 0, 1.7, 1.15], [7.7, 15.4, 3.55, 1.3, 1]],
  })
  put("libIvy", "ivy", { trails: [
    ...both.flatMap((e) => [[-4.8, 4.2], [-2.2, 2.8], [1.6, 3.4], [4.9, 2.6], [10.9, 2.4], [15.2, 3], [23.4, 2.2]].map(([z, long]) => ({ from: [e * 7.18, 12.62, z + e * 0.5], out: [-e, 0, 0], long, wander: 0.7 }))),
    { from: [-3.05, 5.25, -9.65], out: [0, 0, 1], long: 2.6, wander: 0.4 }, { from: [2.6, 5.25, -9.45], out: [0, 0, 1], long: 1.9, wander: 0.4 }, { from: [3.55, 5.25, -9.75], out: [0, 0, 1], long: 3.1, wander: 0.4 },

    { from: [-3.12, 3.35, -16.3], out: [1, 0, 0], long: 1.7, wander: 0.5 }, { from: [3.12, 3.35, -14.0], out: [-1, 0, 0], long: 1.3, wander: 0.5 }, { from: [-3.12, 3.4, -13.9], out: [1, 0, 0], long: 2.4, wander: 0.5 },
  ] })
  put("libHeap", "heaps", { piles: [
    ...([[-10.7, 8.9, 10], [-11.9, 9.5, 4], [-12.1, 5.4, 9], [-11.7, 5.75, 5], [-12.7, 5.0, 11], [-12.3, 11.6, 8], [-9.6, 5.9, 4], [-11.8, 15.4, 9], [12, 5.5, 8], [12.3, 15.6, 10], [11.9, 25.4, 7], [-12.1, 25.5, 11], [-6.6, 14.1, 6], [6.6, 20.4, 7], [-6.6, 20.1, 9], [6.7, 14, 5], [-6.2, 24.9, 7], [6.2, 25.1, 8], [-5.7, 1.3, 6], [-6, 0.75, 9], [6.1, -0.8, 6], [6.4, 1.6, 8], [-5.9, -7.7, 7], [5.9, -6.4, 8], [6.2, -9.3, 11], [-4.2, -10.9, 6], [4.3, -10.8, 9]] as P3[]).map(([x, z, count], i) => ({ at: [x, 0.004, z], count, lit: false, open: i % 4 === 1 })),
    // On the galleries' boards and the foot of a flight.
    { at: [-13.1, 4.21, 9.2], count: 8 }, { at: [-13.2, 4.21, 0.8], count: 11 }, { at: [13.2, 4.21, 14], count: 7 },
    // In the stone room.
    { at: [-2.4, 0.004, -13.2], count: 7 }, { at: [2.75, 0.004, -17.6], count: 10 }, { at: [2.3, 0.004, -17.9], count: 5, open: true }, { at: [2.8, 0.004, -13.2], count: 8, lit: true },
  ] })
  put("libLitter", "leaves", { spots: [[-11.4, 0, 8.4, 1.4, 9], [-3, 0, 3.4, 0.9, 4], [3.6, 0, 9.6, 1.2, 6], [-6, 0, 17.6, 1.1, 7], [5.9, 0, 18.3, 1, 6], [4.6, 0, -9.6, 0.9, 6], [-0.8, 0, -17.2, 0.8, 7], [-1.9, 0, -14.4, 0.6, 4]] })
  put("libEasel", "chart-stars", { at: [-5.9, 10.7], yaw: 118, cell: 1, size: 1.7 })
  put("libEasel", "chart-coast", { at: [5.95, 11.2], yaw: -122, cell: 0, size: 1.5 })

  // ── The archives ──
  put("libArchive", "archive", { box: [-3.2, -18.4, 3.2, -12.42], spring: 3, lights: [[-3.2, -16.6, 0.62, 1.5], [3.2, -16.6, 0.62, 1.5], [-3.2, -14.2, 0.62, 1.5], [3.2, -14.2, 0.62, 1.5]] })

  set.objects = out
  const laid = new Set(out.map((part) => part.material))
  const plain = new Set(["brass", "candle", "candleFlame", "iron", "oakDark", "globeMap", "timber", "leather", "paper", "gilt", "oak", "wood", "rug", "rugEdge", "relicOrb", "ground"])
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => name in MATERIALS || laid.has(name) || plain.has(name)))
  if (set.crowd) set.crowd = { ...set.crowd, groups: [] } as LookSet["crowd"]
  const more = set as unknown as { backdrops?: unknown[]; life?: Record<string, Spec>; shots: Record<string, Spec>; camera: Spec; rooms: Spec[] }
  more.backdrops = []
  more.shots = { ...more.shots, ...structuredClone(SHOTS) }
  more.camera = { ...more.camera, near: 0.1, far: 300, min: [-14.6, 0.4, -18.1], max: [14.6, 25, 37.6], maxDistance: 55 }
  more.rooms = more.rooms.map((room, i) => (i ? room : { ...room, box: [-15, -0.5, -12, 15, 28, 38] }))
  more.life = { ...more.life, dust: { ...more.life?.dust, count: 300, box: [-3, 0.4, -8, 7, 12, 26], color: "#6e6452" } }
}

// ── Readers ──────────────────────────────────────────────────────────────────
const DYE = { navy: "#27344a", tar: "#2c2926", ochre: "#8a6a34", moss: "#434d35", walnut: "#4f3a2a", woad: "#3c4d63", plum: "#4e3340", oat: "#93836a", slate: "#454b52", brick: "#6b3628", sage: "#59654f", madder: "#742f24" }
const HAIR = { black: "#1c1613", brown: "#4a3020", chestnut: "#6b3a20", sand: "#a88455", grey: "#8b857c", white: "#c9c4b8", red: "#8a3f1c" }
type Reader = Omit<Patron, "at" | "to" | "seat" | "edge">
// On a bench at one of the long tables: `row` is west or east of the carpet and `side` which bench.
const at = (row: number, side: number, z: number, who: Reader): Patron => ({ ...who, at: [row * 4.2 + side * 1.03, z], to: [row * 4.2, z + (((z * 7.3) % 1) - 0.5) * 0.3], seat: 0.46, edge: 0.45, top: 0.78 })
export const READERS: Patron[] = [
  at(-1, 1, 23.2, { who: "townsman", does: "chin", coat: DYE.woad, hair: HAIR.grey }),
  at(-1, 1, 21.0, { who: "oak-warden", does: "listen", eye: [-5.2, 21.4], coat: DYE.walnut }),
  at(-1, -1, 21.5, { who: "townswoman", does: "talk", eye: [-3.2, 21], coat: DYE.plum, hair: HAIR.chestnut, tall: 1.66 }),
  at(1, -1, 22.4, { who: "merchant", does: "chin", coat: DYE.moss, hair: HAIR.brown }),
  at(1, 1, 21.3, { who: "townsman", does: "doze", coat: DYE.slate, hair: HAIR.white }),
  at(1, 1, 23.5, { who: "townswoman", does: "listen", eye: [3.2, 22.4], coat: DYE.madder, hair: HAIR.black, tall: 1.64 }),
  at(-1, 1, 14.0, { who: "merchant", does: "chin", coat: DYE.navy, hair: HAIR.sand }),
  at(-1, -1, 15.4, { who: "townsman", does: "chin", coat: DYE.ochre, hair: HAIR.brown }),
  at(1, -1, 13.7, { who: "townswoman", does: "chin", coat: DYE.sage, hair: HAIR.grey, tall: 1.62 }),
  at(1, 1, 15.2, { who: "oak-warden", does: "chin", coat: DYE.tar }),
]

export const OLD_LIBRARY: Made = { dress: dressLibrary }

const DAY = "#fff0d2"
const COOL = "#c4d6ee"
const CANDLE = "#ffc48e"
export const LIBRARY_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "old-library", materials: MATERIALS },
  wyrmCompany: READERS,
  params: { paint: "0", isowhole: "1", bloom: "on", dof: "off", isolight: "1.5", isofill: "0.1", isohaze: "1", figenv: "0.7", figrim: "d4e8ff,0.2" },
  shots: { wide: { iso: "9,10,26,65", isoat: "0,1,4" }, wayfinder: { iso: "7,5,6.02,66", isoat: "2.24,3.59,0.8" }, staircase: { iso: "-28,12,12,61", isoat: "9.5,-7,3.8" } },
  open: "hall",
  atmosphere: {
    sun: { direction: SUN, color: "#ffe0b4", intensity: 12, target: [0, 6, 13], distance: 120, shadow: { left: -34, right: 34, top: 30, bottom: -30, near: 60, far: 190, size: 4096 } },
    hemisphere: { sky: "#a2b6d2", ground: "#403d3e", intensity: 2.2 },
    sky: { horizon: "#dfe6ea", mid: "#9fbcd8", zenith: "#5a84b4", gain: 1, clouds: 0.5, stars: 0, moon: 0 },
    fog: { density: 0.0014, color: "#1c2026", start: 16 },
    environment: 0.25,
    exposure: 1,
    grade: "neutral",
    post: { saturation: 1.04, contrast: 0.4, temperature: -0.1 },
    wind: 0,
  },
  roomLights: [
    interiorLighting({
      fixtures: [
        // The dome’s own daylight straight down on the crossing, the heavens over the tables, and the nave’s cold daylight
        // in through the west arches onto the stacks.
        { kind: "overhead", at: [0, 19.4, 0], target: [0, 0, 0], color: COOL, intensity: 240, distance: 30, angle: 46 },
        { kind: "overhead", at: [0, 7.6, 16], target: [0, 0, 16], color: CANDLE, intensity: 66, distance: 18, angle: 80 },
        { kind: "overhead", at: [-1.5, 10.5, 8.6], target: [-14.6, 1.4, 9.4], color: "#bdd2ee", intensity: 240, distance: 26, angle: 36 },
      ],
      lights: [
        { at: [-13.6, 2.25, 6.95], color: "#ffb878", intensity: 7.4, distance: 6, decay: 1.7 },
        { at: [13.1, 2.3, 13], color: CANDLE, intensity: 4.6, distance: 8, decay: 1.5 },
        { at: [0, 13.6, 20], color: "#a9c2e6", intensity: 30, distance: 20, decay: 1.3 },
        { at: [0, 4.6, -7.1], color: "#ffd9b4", intensity: 17, distance: 13, decay: 1.4 },
        { at: [-13.6, 2.25, 13.1], color: "#ffb878", intensity: 7, distance: 6, decay: 1.7 },
        { at: [12.1, 6.2, 16.1], color: "#b4c8e6", intensity: 11, distance: 15, decay: 1.2 },
      ],
      bounce: 0.75,
    }),
    interiorLighting({
      fixtures: [
        { kind: "overhead", at: [-0.2, 3.6, -15.2], target: [-0.1, 0.7, -15.6], color: CANDLE, intensity: 26, distance: 7, angle: 74 },
        { kind: "wall", at: [3.1, 2.7, -14.2], target: [-0.6, 0, -15.6], color: "#8fb4ff", intensity: 10, distance: 7, angle: 34 },
      ],
      lights: [
        { at: [2.2, 1.7, -15.6], color: "#7cb0ff", intensity: 1.8, distance: 4, decay: 1.6 },
        { at: [-2.3, 1.9, -17.3], color: CANDLE, intensity: 8, distance: 5, decay: 1.6 },
        { at: [-2.6, 2.4, -14.1], color: "#ff9a78", intensity: 5, distance: 4, decay: 1.6 },
      ],
      bounce: 0.8,
    }),
  ],
}
