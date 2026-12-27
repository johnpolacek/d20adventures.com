// The catacombs under the Blackthorns' cellar as Opus 5.6 builds them, to answer the adventure's own four paintings: a
// green drowned vault full of powder, a teal fork of tunnels worn round by water, a black door burning with sigils, and a
// blue cave with one bright way out of it. Each set keeps its plan, its marks, its cameras and every solid. Shapes:
// packages/stage/src/builders/blackthorn-catacombs.ts. Every texture is one the shelf already had, but for one normal map.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import type { Made } from "./made"
import { CELLAR_MATERIALS } from "./blackthorn-cellar"
import { HALL_LOOK } from "./blackthorn-house"
import { visitUndercity } from "./catacombs"
import { named, own, place } from "./high-road"

type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
type P3 = [number, number, number]
const T = "/stage/textures/"
const image = (name: string, more: Spec = {}) => ({ type: "image", map: `${T}${name}.webp`, shade: true, ...more }) as MaterialSpec
const rock = (more: Spec) => image("wood-rock", { normal: `${T}wood-rock-normal.webp`, footstep: "stone", ...more })
const taken = ["wyrmFlame", "wyrmHalo", "wyrmWax", "wyrmPlanks", "wyrmIron", "bcHoop", "bcBrass", "bcGoods", "bcRope", "bcGlow"]
// What the four share, and the three colours that are each place's own: its far light, its cold light and its hot one.
const materials = (far: string, cold: string, more: Record<string, MaterialSpec> = {}, hue = "#23a2b8"): Record<string, MaterialSpec> => ({
  ...Object.fromEntries(taken.map((name) => [name, CELLAR_MATERIALS[name]])),
  ctRock: rock({ floor: false, size: [2.4, 2.4], relief: 1.15, roughness: 0.78, clearcoat: 0.12, clearcoatRoughness: 0.45 }),
  // Mossed courses for the powder vault, and rock drawn out along the way the water ran.
  ctVault: image("fair-castle", { floor: false, normal: `${T}bk-castle-normal.webp`, footstep: "stone", size: [2.3, 2.3], relief: 0.8, roughness: 0.66 }),
  ctFlow: rock({ floor: false, size: [1.5, 3.4], relief: 0.95, roughness: 0.62, clearcoat: 0.3, clearcoatRoughness: 0.4 }),
  ctBlock: rock({ floor: false, size: [1.3, 1.3], relief: 0.8, roughness: 0.84 }),
  ctStone: rock({ floor: false, size: [1.1, 1.1], relief: 1.2, roughness: 0.68, clearcoat: 0.2, clearcoatRoughness: 0.4 }),
  // What has fallen, what lies level and wet, and standing water. The wet has the place in it, broken by its own grain.
  ctMud: image("quay-slab", { normal: `${T}quay-slab-normal.webp`, relief: 1.6, size: [1.5, 1.5], roughness: 0.58, footstep: "stone" }),
  ctWet: image("quay-slab", { normal: `${T}quay-slab-normal.webp`, relief: 1.1, size: [1.5, 1.5], roughness: 0.36, polish: 1, footstep: "stone" }),
  ctPool: image("fair-linen", { size: [2.6, 2.6], normal: `${T}quay-slab-normal.webp`, relief: 0.34, tint: "#1c2322", roughness: 0.3, polish: 1, footstep: "stone" }),
  ctIron: image("bk-patina", { floor: false, normal: `${T}bk-patina-normal.webp`, relief: 1.2, size: [0.8, 0.8], tint: "#2c2a2a", metalness: 0.55, roughness: 0.46 }),
  ctCrystal: { type: "plain", color: "#a8f0f6", roughness: 0.16, emissive: hue, emissiveIntensity: 0.2 },
  ctCrystalDeep: { type: "plain", color: "#58a8bc", roughness: 0.16, emissive: hue, emissiveIntensity: 0.05 },
  ctCrystalPale: { type: "plain", color: "#d8fcff", roughness: 0.12, emissive: hue, emissiveIntensity: 0.46 },
  ctRune: { type: "plain", color: "#06181c", roughness: 0.6, emissive: cold, emissiveIntensity: 0.62 },
  ctCore: { type: "plain", color: "#1c0800", roughness: 0.6, emissive: "#ffd884", emissiveIntensity: 1.7 },
  ctSigil: { type: "plain", color: "#1c0800", roughness: 0.6, emissive: "#ffa024", emissiveIntensity: 1.25 },
  ctEmber: { type: "plain", color: "#1c0800", roughness: 0.6, emissive: "#ff6c08", emissiveIntensity: 0.8 },
  ctCoal: { type: "plain", color: "#140600", roughness: 0.6, emissive: "#b8400a", emissiveIntensity: 0.42 },
  ctFarGlow: { type: "fire", color: far, intensity: 0.17, form: "halo" },
  ctColdGlow: { type: "fire", color: cold, intensity: 0.09, form: "halo" },
  ctHotGlow: { type: "fire", color: "#ff8412", intensity: 0.24, form: "halo" },
  ctCoreGlow: { type: "fire", color: "#ffb03c", intensity: 0.36, form: "halo" },
  ctSpill: { type: "glow", color: "#ff7c14", opacity: 0.3 },
  ctSwirl: { type: "glow", color: far, opacity: 0.1 },
  ctSwirlRim: { type: "glow", color: far, opacity: 0.2 },
  ctMist: { type: "mist", color: far, opacity: 0.05 },
  ctThick: { type: "mist", color: far, opacity: 0.15 },
  wyrmPlanks: { ...CELLAR_MATERIALS.wyrmPlanks, relief: 0.7, roughness: 0.78 } as MaterialSpec,
  ...more,
})
const lamp = (at: number[], intensity: number, distance: number, color: string) => ({ at, color, intensity, distance, decay: 1.4 })
const beam = (at: number[], target: number[], color: string, intensity: number, distance: number, angle: number, more: Spec = {}) => ({ at, target, color, intensity, distance, angle, penumbra: 1, decay: 1.1, castShadow: true, shadowSize: 1024, shadowIntensity: 0.9, ...more })
const TORCH = "#ffc864"
const zero = { at: [0, 0, 0] }
type Put = (type: string, id: string, more?: Spec) => void
type Keep = (type?: string, more?: Spec) => void

// Every part of the set is gone through once. `own` says what becomes of one, or lets it be held and not seen.
function dressed(set: LookSet, mine: (part: Part, keep: Keep, at: number[]) => boolean, more: (put: Put) => void, rooms: Spec, dust: string, ids: Record<string, string> = {}) {
  const out: Part[] = []
  for (const was of named(set) as Part[]) {
    const part = { ...was, id: ids[was.id as string] ?? was.id } as Part
    const at = (part.at ?? [0, 0, 0]) as number[]
    const keep: Keep = (type = "woodHeld", spec = {}) => void out.push({ type, ...place(part), as: own(part), ...spec } as unknown as Part)
    if (part.type === "mist") continue
    if (!mine(part, keep, at)) keep()
  }
  more((type, id, spec = {}) => void out.push({ type, id, ...spec } as unknown as Part))
  set.objects = out
  const life = set.life as unknown as Record<string, Spec> | undefined
  if (life?.dust) life.dust = { ...life.dust, count: 160, color: dust }
  set.rooms = [structuredClone(rooms)] as unknown as LookSet["rooms"]
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => /^(ct|bc|bk|wyrm)/.test(name) || name === "void"))
}
// A ring of stones at the mouth of a way: where, by which way it faces, and its opening.
const ring = (put: Put, id: string, at: number[], yaw: number, more: Spec) => put("ctRing", id, { at, yaw, ...more })
const look = (place: string, stuff: Record<string, MaterialSpec>, isobox: string, atmosphere: Spec, rim: string, figenv = "0.7"): Look => ({
  ...HALL_LOOK,
  made: { place, materials: stuff },
  params: { ...HALL_LOOK.params, isobox, figenv, figrim: rim },
  shots: { wide: { iso: "4,10,13,52", isoat: "0,0,1" } },
  atmosphere: { ...HALL_LOOK.atmosphere, ...atmosphere } as Look["atmosphere"],
})

// ── The powder vault ─────────────────────────────────────────────────────────
const MOSS: P3 = [0.24, 0.235, 0.14]
const GREEN: P3 = [1.5, 1.9, 0.95]
const powder = (set: LookSet) => {
  const wet = { tone: MOSS, mud: [0.115, 0.125, 0.085], light: GREEN, wet: 0.014, stones: [0.11, 0.115, 0.085], water: [0.75, 1.15, 0.7] }
  // The near end of the way in, where nothing lights the walls.
  const dark = [[0, 2, 25, 7, 0.94], [2.6, 3.2, 19, 2.6, 0.8], [-2.6, 0.4, 19, 3, 0.86], [-2.6, 1.6, 14, 3.4, 0.96], [2.6, 1.6, 13.4, 3.6, 0.96], [0, 4.4, 14.6, 4, 0.94], [-2.6, 0, 10, 1.9, 0.86], [2.6, 0, 10, 1.9, 0.86]]
  // Where torchlight has soaked into the plaster, and where the green comes in.
  const warm = [[-2.1, 2.5, 20, 1, 1.6], [2.1, 2.5, 16.4, 1, 1.6], [-2.1, 2.5, 9.7, 1.25, 3.4], [2.1, 2.5, 8.5, 1.15, 3.4], [-1.4, 3.6, 9.4, 1, 1.4], [1.4, 3.6, 8.4, 0.9, 1.2]]
  dressed(set, (part, keep, at) => {
    if (part.type === "bore") {
      if (at.length && (part.path as number[][])[0][1] > 0) keep("ctBore", { path: part.path, width: part.width, walls: 1.5, wide: 0.8, tall: 0.85, kind: "vault", trim: [0, 0.3], caps: [true, false], ...wet, light: [1.75, 1.5, 0.35], lit: warm, dark })
      else keep("ctBore", { path: part.path, width: part.width, walls: 1.7, wide: 2, tall: 1.9, kind: "vault", trim: [0.3, 0], caps: [false, true], ...wet, tone: [0.3, 0.36, 0.24], lit: [[0, 2.2, -9, 5, 9]] })
      return true
    }
    if (part.type === "cave") { keep("ctCave", { rx: part.rx, rz: part.rz, height: part.height, kind: "vault", mouths: [{ at: 0, half: 2.2, walls: 1.5, rise: 2.25 }, { at: 180, half: 3.25, walls: 1.7, rise: 3.1 }], rim: 0.9, ...wet, lit: [[0, 4.4, -6.5, 3.4, 3.6], [0, 5.4, -3, 3, 1.8]], dark: [[-7, 2, 3, 4, 0.8], [7, 2, 3, 4, 0.8]] }); return true }
    if (part.type === "cylinder") { keep("ctPier", { r: 0.58, height: 5.3, tone: [0.19, 0.2, 0.14] }); return true }
    if (part.type === "barrel") { keep("ctKeg", { r: part.r, h: part.h, tone: [0.85, 0.72, 0.52] }); return true }
    if (part.type === "crate") { keep("ctCrate", { size: part.size, stack: part.stack ?? false }); return true }
    if (part.type === "lantern") { keep("ctLantern"); return true }
    return part.type === "beam" || part.type === "sphere"
  }, (put) => {
    ring(put, "mouth-in", [0, 0, 7.3], 0, { inner: 0.4, half: 2.02, walls: 1.5, rise: 2.05, thick: 0.44, deep: 0.8, n: 31, tone: [0.2, 0.2, 0.14] })
    ring(put, "mouth-out", [0, 0, 5.75], 180, { half: 2.02, walls: 1.5, rise: 2.05, thick: 0.44, deep: 0.8, n: 31, tone: [0.2, 0.2, 0.14] })
    ring(put, "mouth-on", [0, 0, -5.8], 0, { half: 3.08, walls: 1.7, rise: 2.95, thick: 0.44, deep: 0.8, n: 35, tone: [0.2, 0.23, 0.15] })
    put("ctArches", "arches", { ...zero, spans: [[-3, 2.8, 3, 2.8], [-3, -2.8, 3, -2.8], [-3, -2.8, -3, 2.8], [3, -2.8, 3, 2.8], [-6.7, 2.8, -3, 2.8], [3, 2.8, 6.7, 2.8], [-6.7, -2.8, -3, -2.8], [3, -2.8, 6.7, -2.8]], spring: 3.7, rise: 1.5, tone: [0.18, 0.19, 0.13] })
    // Small kegs rolled up on the big ones.
    for (const [i, x, h, zed, yaw] of [[0, -2.35, 0.83, 2.2, 24], [1, 2.35, 0.83, -2.2, 70], [2, 1, 0.83, -5.3, 96], [3, -1, 0.83, -5.2, 80]]) put("ctKeg", `keglet-${i}`, { at: [x, h, zed], yaw, r: 0.2, h: 0.52, lying: true, tone: [0.7, 0.55, 0.38] })
    put("ctFuse", "fuse", { ...zero, path: [[-2, 2], [-0.6, 1.2], [2, 2], [1.6, 0.4], [2, -2], [0.4, -2.4], [-2, -2], [-1.2, -3.4], [-0.8, -4.9], [0.2, -4.4], [1, -5], [1.6, -3.9]] })
    for (const [i, x, zed, yaw] of [[0, -2.2, 20, 90], [1, 2.2, 16.4, -90], [2, -2.2, 9.7, 90], [3, 2.2, 8.5, -90], [4, -3.2, -6.2, 0], [5, 3.2, -6.2, 0]]) put("ctSconce", `candles-${i}`, { at: [x, 2.05, zed], yaw, n: 5 + (i % 2) * 2 })
    // Great tuns laid along the way in, waiting to be rolled the rest of it.
    for (const [i, x, h, zed, yaw, r, l] of [[0, -1.86, -0.06, 17.4, 3, 0.5, 1.3], [1, -1.9, -0.06, 15.8, -4, 0.48, 1.25], [2, 1.9, -0.06, 12.4, 5, 0.5, 1.3], [3, 1.86, -0.06, 18.6, -3, 0.46, 1.2]]) put("ctKeg", `tun-${i}`, { at: [x, h, zed], yaw, r, h: l, lying: true, tone: [0.62, 0.5, 0.34] })
    put("ctRubble", "fallen", { ...zero, tone: [0.13, 0.135, 0.1], ways: [[0, 26, 0, 5, 1.3], [0, -5, 0, -16, 1.2]], clear: [[0, 0, 5.7]], heaps: [[-2, 23, 0.5, 2, 30, 0.42], [2, 22, 0.5, 2, 30, 0.42], [-2.2, 16.6, 0.35, 2.4, 60, 0.16], [2.2, 12.4, 0.35, 2, 60, 0.16], [-2, 13, 0.4, 1, 24, 0.4], [2, 15.4, 0.4, 1.2, 28, 0.42], [-2, 9, 0.5, 2, 26, 0.45], [2, 8.4, 0.5, 1.6, 26, 0.45], [-5.4, 4, 1.3, 1.6, 44, 0.5], [5.4, 4.2, 1.3, 1.6, 44, 0.55], [-6.2, -0.4, 0.7, 2, 30, 0.42], [6.2, -0.2, 0.7, 2, 30, 0.42], [-3.6, -5.6, 1.4, 0.9, 40, 0.5], [3.8, -5.6, 1.4, 0.9, 40, 0.5], [0, 14, 1.2, 9, 60, 0.12], [0, 0, 5, 5, 90, 0.1]] })
    put("ctHangings", "roots", { ...zero, from: [[0.7, 3.7, 12.6, 0.9], [-0.9, 3.6, 17.4, 0.7], [0.4, 3.75, 9.2, 0.6], [1.2, 5.5, 1.2, 1.3], [-1.6, 5.3, -0.6, 1.2], [0.5, 5.4, -3.6, 1.1], [-0.3, 3.1, -8.4, 0.6]] })
    put("ctGlow", "far-light", { at: [0, 2.3, -8.6], size: 10.4, n: 4, gap: 1.2 })
    put("ctSwirl", "far-rays", { at: [0, 2, -7.4], half: 3, deep: 4, n: 60 })
    put("ctGlow", "mouth-light", { at: [0, 2.3, -5.2], size: 12, n: 1, cold: "ctColdGlow" })
    put("mist", "vault-mist", { at: [0, 0.1, 9], width: 4.4, height: 3, layers: 3, spacing: 2.6, materials: { mist: "ctMist" } })
    put("mist", "far-mist", { at: [0, -0.2, -7.4], width: 5, height: 2.6, layers: 3, spacing: 2.2, materials: { mist: "ctMist" } })
    put("mist", "low-mist", { at: [0, -0.5, 0], width: 11, height: 1.5, layers: 3, spacing: 2.6, materials: { mist: "ctMist" } })
  }, {
    box: [-8.2, -0.6, -25, 8.2, 7.6, 27], ambient: 0.5, fill: 0, exposure: 1,
    spots: [beam([0, 2.9, -11.4], [0, 1.5, 6], "#c4f4a4", 66, 46, 46)],
    lights: [lamp([0, 2.8, -8], 42, 15, "#b8f49c"), lamp([0, 4.2, -1.2], 8, 8, "#98cc7c"), lamp([0, 2.2, 8.2], 4.4, 5, "#a4dc90"), lamp([-1.6, 2.2, 9.7], 3.4, 3.4, TORCH), lamp([1.6, 2.2, 8.5], 3.4, 3.4, TORCH), lamp([-1.8, 0.5, -0.8], 3, 4, TORCH), lamp([2.4, 0.5, -4.4], 3, 4, TORCH)],
    probe: { intensity: 0.8, reflections: true },
  }, "#7fa876", { "23": "13", "13": "23" })
  const life = set.life as unknown as Record<string, { sources: number[][] }>
  for (const name of ["embers", "smoke"]) if (life?.[name]) life[name] = { ...life[name], sources: life[name].sources.map(([x, h, zed]) => [Math.sign(x) * 1.9, h + 0.1, zed > 20 ? 20 : zed > 12 ? 16.4 : 9.7]) }
}

// ── The labyrinth and the sealed door, which are one plan ────────────────────
const SLATE: P3 = [0.17, 0.215, 0.215]
const TEAL: P3 = [1.1, 1.9, 1.9]
const GRAVEL: P3 = [0.17, 0.175, 0.16]
const fork = (sealed: boolean) => (set: LookSet) => {
  const wet = { tone: SLATE, mud: sealed ? [0.06, 0.078, 0.082] : GRAVEL, light: TEAL, wet: sealed ? 0.012 : -0.022, rough: sealed ? 1.1 : 1.6, stones: sealed ? [0.11, 0.135, 0.14] : [0.13, 0.15, 0.15], water: sealed ? [0.5, 0.55, 0.55] : [0.6, 0.8, 0.85], fleck: sealed ? undefined : [0.34, 0.23, 0.12] }
  const back = [-0.614, 0.789]
  // The third way out, a short one on the west side.
  const west = { path: [[-4.65, -0.41], [-7.1, -0.62], [-9, -2.9]], width: 2.35 }
  dressed(set, (part, keep) => {
    if (part.type === "bore") {
      const path = part.path as number[][]
      const base = { path, width: part.width, walls: 1.42, wide: 0.28, tall: 0.32, kind: "swirl", egg: true, ...wet }
      if (path[0][1] > 0) keep("ctBore", { ...base, trim: [0, 0.5], caps: [true, false] })
      else if (path[0][0] > 0) keep("ctBore", { ...base, trim: [0.5, 0], caps: [false, true], tone: sealed ? [0.24, 0.35, 0.37] : [0.13, 0.25, 0.28], fleck: undefined, lit: sealed ? [[4.4, 1.7, -7.8, 2.6, 1.6], [7.2, 1.7, -12.6, 3.2, 5]] : [[4.4, 3.2, -7.8, 1.9, 2.2], [7.2, 2.6, -12.6, 3, 4], [4.3, 1.4, -9.8, 1.7, 3.6]] })
      else keep("ctBore", { ...base, trim: [0.5, sealed ? 0.76 : 0], caps: [false, true], kind: sealed ? "rock" : "swirl", ...(sealed ? { egg: false, walls: 1.5, tall: 0.6, bulge: [[18.8, 3, 1.15]], gap: [1.12, 1.75, 1.1], tone: [0.14, 0.19, 0.215], dark: [[-8.4, 1.8, -19.4, 2.5, 0.92], [-1.7, 2.6, -19.2, 2.3, 0.9], [-5, 4.8, -20.4, 2.4, 0.86], [-6.6, 3.2, -21.6, 1.2, 0.6], [-2.6, 2, -20.6, 0.9, 0.5]] } : { tone: [0.1, 0.14, 0.145], dark: [[-3.4, 1.8, -5.8, 3.6, 0.99], [-5.4, 1.8, -9.4, 3, 0.97], [-7.2, 1.8, -11.4, 1.8, 0.9]] }) })
      return true
    }
    if (part.type === "cave") { keep("ctCave", { as: { ...own(part), mouths: [...(part.mouths as object[]), { at: 265, width: 2.75, height: 2.85 }] }, rx: part.rx, rz: part.rz, height: part.height, kind: "swirl", mouths: [...[0, 150, 210].map((at) => ({ at, half: 1.58, walls: 1.42, rise: 1.62, egg: true })), { at: 265, half: 1.42, walls: 1.38, rise: 1.44, egg: true }], rim: 0.75, ...wet, lit: [[4.07, 1.7, 2.35, 1.3, 1.4], [-4.07, 1.7, 2.35, 1.3, 1.4], [4.42, 1.7, -1.61, 1.4, 1.6], [2.8, 1.8, -4.4, 2.6, 1.1], [1.2, 3.9, -3.6, 2.2, 0.8]], dark: [[-4.6, 4.4, -3, 2.6, 0.75], [4.8, 4.4, -2, 2.2, 0.7], [0, 5.2, 0, 2.6, 0.6], [-5.2, 1, 0, 1.8, 0.6]] }); return true }
    if (part.type === "lantern") { keep("ctLantern"); return true }
    // The crystals' own cones, and the old door with its seal, are drawn anew below.
    return part.type === "cone" || part.type === "torus" || part.type === "beam" || (part.type === "box" && part.material === "sigil")
  }, (put) => {
    const stones = { egg: true, half: 1.46, walls: 1.42, rise: 1.5, thick: 0.42, deep: 1, inner: sealed ? 0.34 : 0.12, lip: sealed ? 0.34 : 0.1, n: 40, tone: sealed ? [0.27, 0.37, 0.44] : [0.25, 0.35, 0.385] }
    for (const [i, b] of [0, 150, 210].entries()) { const a = (b * Math.PI) / 180; ring(put, `mouth-${i}`, [Math.sin(a) * 4.5, 0, Math.cos(a) * 4.5], b + 180, stones) }
    const a = (265 * Math.PI) / 180
    ring(put, "mouth-west", [Math.sin(a) * 4.5, 0, Math.cos(a) * 4.5], 85, { ...stones, half: 1.3, walls: 1.38, rise: 1.32, n: 36, tone: [0.27, 0.34, 0.34] })
    put("ctBore", "west-way", { as: { type: "bore", ...west, walls: 1.45, rough: 0.28, caps: [false, true] }, ...west, walls: 1.38, wide: 0.22, tall: 0.28, kind: "swirl", egg: true, ...wet, tone: [0.06, 0.08, 0.085], trim: [0.5, 0], caps: [false, true] })
    for (const [i, x, h, zed, yaw, size] of [[0, 4.5, 1.7, 2.6, -120, 1.15], [1, 4.86, 1.7, -1.77, -70, 1], [2, -4.5, 1.7, 2.6, 120, 1.15], [3, -8.2, 1.6, -14.6, 85, 0.85]]) put("ctCrystals", `runes-${i}`, { at: [x, h, zed], yaw, size })
    put("ctRubble", "fallen", { ...zero, slabs: sealed ? [] : [[0.4, -0.4, 3.9, 3.9, 130, 0.42], [2.2, -3, 1.6, 1.6, 40, 0.34]], split: sealed ? 0.72 : 0.3, tone: sealed ? [0.17, 0.21, 0.215] : [0.16, 0.19, 0.19], ways: [[0, 22, 0, 4, 1.05], [2.3, -3.98, 7.5, -13, 1.05], [7.5, -13, 9, -24, 1.05], [-2.3, -3.98, -6.5, -11.3, 1.05], [-6.5, -11.3, -7, -17, 1.05], [-7, -17, -3.7, -21.2, 1.05]], clear: [[0, 0, 4]], heaps: [[-4.4, -2, 0.6, 0.8, 34, 0.46], [0, -5.1, 0.5, 0.4, 24, 0.42], [4.9, 0.9, 0.4, 0.9, 20, 0.24], [-4.9, 0.8, 0.4, 1.4, 30, 0.36], [-3.4, 3.6, 0.9, 0.9, 30, 0.42], [3.4, 3.6, 0.9, 0.9, 30, 0.42], [0, 0, 4.3, 4.3, 130, 0.13], [3.9, -8, 1.5, 3, 50, 0.24], [6.6, -9.4, 0.6, 2, 26, 0.3], [-4.6, -7, 1.4, 3, 60, 0.28], [-8, -14, 0.5, 3, 34, 0.34], [-5.4, -14, 0.4, 3, 30, 0.32], ...(sealed ? [[-6.9, -20.9, 0.9, 1.2, 230, 0.78], [-5.9, -22, 0.7, 0.6, 150, 0.56], [-7.7, -18.8, 0.6, 1.6, 150, 0.62], [-2.7, -18.6, 0.7, 1, 210, 0.7], [-2.1, -20, 0.5, 0.7, 130, 0.54], [-5.2, -19.3, 1.4, 1.6, 170, 0.08], [-6.9, -20.4, 1.3, 1.7, 200, 0.12], [-2.7, -19.1, 1, 1.3, 180, 0.12]] : [])] })
    put("ctHangings", "roots", { ...zero, tone: [0.1, 0.11, 0.1], from: [[-1.2, 4.6, -1.6, 0.9], [1.6, 4.5, 0.8, 0.8], [0.2, 4.7, -2.4, 0.6]] })
    put("ctGlow", "far-light", { at: [7.1, 1.7, -12.4], yaw: -30, size: 4.4, n: 2, gap: 1.6 })
    if (!sealed) put("ctSwirl", "way-light", { at: [3.4, 1.72, -5.9], yaw: -30, half: 1.5, deep: 6.4, n: 150, loose: true })
    if (!sealed) put("ctGlow", "crown-light", { at: [5, 2.7, -8.8], yaw: -30, size: 2.6, n: 2, gap: 1.2 })
    if (sealed) put("mist", "deep-mist", { at: [4.9, 0.2, -8.4], yaw: -30, width: 2.8, height: 2.9, layers: 3, spacing: 1.7, materials: { mist: "ctThick" } })
    put("mist", "high-mist", { at: [0.6, 2.2, -2.6], width: 9, height: 2.6, layers: 2, spacing: 1.6, materials: { mist: "ctMist" } })
    put("mist", "fork-mist", sealed ? { at: [1.4, -0.3, -3.2], width: 8, height: 1.9, layers: 3, spacing: 1.8, materials: { mist: "ctMist" } } : { at: [2, -0.5, -3.4], yaw: -30, width: 7, height: 1.5, layers: 3, spacing: 1.2, materials: { mist: "ctMist" } })
    put("mist", "way-mist", { at: [4.6, -0.2, -8], yaw: -30, width: 3, height: 2.4, layers: 3, spacing: 2, materials: { mist: "ctMist" } })
    if (!sealed) return
    put("ctDoor", "seal", { at: [-3.81, 0, -21.11], yaw: -38, width: 1.9, height: 2.7, spill: 3.4, tone: [0.165, 0.235, 0.3] })
    put("mist", "door-mist", { at: [-5, -0.4, -19.6], yaw: -38, width: 5, height: 1.2, layers: 3, spacing: 1.2, materials: { mist: "ctThick" } })
    // Lying against the foot of the walls either side of the door.
    for (const [i, x, zed] of [[0, -6.2, -21.3], [1, -2.5, -19.3]]) put("mist", `foot-mist-${i}`, { at: [x, -0.3, zed], yaw: -38, width: 2.6, height: 1.6, layers: 2, spacing: 0.5, materials: { mist: "ctThick" } })
  }, sealed ? {
    box: [-10.4, -0.6, -26, 11, 6.6, 23], ambient: 0.5, fill: 0, exposure: 1,
    // The seal's own fire, thrown down the wet floor.
    spots: [beam([-3.9 + back[0] * 0.12, 1.9, -21 + back[1] * 0.12], [-6, 0, -18.2], "#ff8a20", 30, 9, 58)],
    lights: [lamp([-3.81 + back[0] * 0.7, 0.42, -21.11 + back[1] * 0.7], 10, 2.8, "#ff8a1c"), lamp([-6.7, 2.9, -18.2], 14, 7, "#5cb4e0"), lamp([-3.9, 3.7, -19], 10, 5, "#54acd8"), lamp([-7.4, 1.6, -14.4], 6, 6, "#7fe0e0"), lamp([4.6, 1.6, -7.8], 9, 9, "#9ae6e2"), lamp([0.9, 0.5, 1.6], 4, 5, TORCH)],
    probe: { intensity: 0.8, reflections: true },
  } : {
    box: [-10.4, -0.6, -26, 11, 6.2, 23], ambient: 0.5, fill: 0, exposure: 1,
    spots: [beam([3.7, 2.1, -6.3], [-0.6, 0, 1.6], "#a8e8ea", 38, 16, 50)],
    lights: [lamp([4.4, 2.3, -7.6], 5, 6, "#7cdce6"), lamp([7.2, 1.9, -12.4], 15, 9, "#8ae6f0"), lamp([3.4, 1.9, 1.9], 6, 4.6, "#7fd8e4"), lamp([-3.4, 2.1, 0.8], 6, 5.6, "#7cc4d4"), lamp([0.4, 1.7, -2.4], 6.5, 5.5, "#8ccfdc"), lamp([-7.2, 1.9, -15.2], 9, 5.6, "#62d4e4"), lamp([0.9, 0.5, 1.6], 1.5, 3.4, TORCH)],
    probe: { intensity: 0.8, reflections: true },
  }, "#6f9a9a")
}

// ── The great empty hall ─────────────────────────────────────────────────────
const BLUE: P3 = [0.115, 0.135, 0.175]
const hall = (set: LookSet) => {
  const wet = { tone: BLUE, mud: [0.13, 0.145, 0.18], light: [0.8, 1.7, 2.6], wet: -0.034, rough: 1.5, scree: 13, stones: [0.17, 0.2, 0.26], water: [0.7, 0.95, 1.5] }
  dressed(set, (part, keep) => {
    if (part.type === "bore") {
      const path = part.path as number[][]
      if (path[0][1] > 0) keep("ctBore", { path, width: part.width, walls: 1.4, wide: 0.3, tall: 0.35, kind: "rock", trim: [0, 0.2], caps: [true, false], ...wet })
      else keep("ctBore", { path, width: part.width, walls: 1.8, wide: 0.14, tall: 0.1, kind: "vault", trim: [0.2, 0], caps: [false, true], ...wet, tone: [0.4, 0.5, 0.58], lit: [[-0.9, 1.4, -15.6, 2.2, 1.6], [0, 1.6, -21, 5, 5]] })
      return true
    }
    if (part.type === "cave") { keep("ctCave", { rx: part.rx, rz: part.rz, height: part.height, kind: "strata", mouths: [{ at: 0, half: 1.6, walls: 1.4, rise: 1.65 }, { at: 180, half: 0.95, walls: 1.8, rise: 0.95 }], rim: 1.5, ...wet, lit: [[0, 2, -14.6, 2.6, 3], [4.2, 1.4, -13.2, 2.2, 0.7], [-4.2, 1.2, -13, 2, 0.5]], dark: [[-10, 9, -8, 5, 0.7], [0, 12, -2, 6, 0.75], [-11, 2.5, 6, 4.6, 0.8], [11, 2.5, 6, 4.6, 0.8]] }); return true }
    return false
  }, (put) => {
    ring(put, "mouth-in", [0, 0, 13.9], 180, { half: 1.5, walls: 1.4, rise: 1.55, thick: 0.42, deep: 1.6, n: 25, tone: [0.3, 0.33, 0.4] })
    ring(put, "mouth-out", [0, 0, -14.05], 0, { half: 0.84, walls: 1.8, rise: 0.84, thick: 0.4, deep: 1.7, n: 23, tone: [0.36, 0.44, 0.54] })
    put("ctSteps", "steps", { at: [0, 0, -14.5], width: 1.56, long: 8.6, n: 12, rise: 0.004, tone: [0.36, 0.44, 0.52] })
    // Stairs past where anyone stands, going up into it.
    put("ctSteps", "stairs", { at: [0, 0.06, -19], width: 1.56, long: 4.2, n: 12, rise: 0.13, tone: [0.4, 0.5, 0.58] })
    put("ctDoor", "leaf", { at: [1.2, 0, 21.4], yaw: 80, width: 1.9, height: 2.7, bare: true })
    put("bcTorch", "torch", { at: [-1.58, 1.95, 20], yaw: 90 })
    put("ctRubble", "fallen", { ...zero, split: 0.75, flat: 0.55, tone: [0.2, 0.235, 0.29], slabs: [[0, 0, 8, 12.5, 600, 0.46], [0, -6, 4, 6, 260, 0.3], [0, 6, 5, 6, 260, 0.34]], ways: [[0, 25, 0, -23, 1.5]], clear: [[0, 0, 7.4], [0, 5.5, 7], [0, -5.5, 7]], heaps: [[-2.6, -12.4, 1.2, 1.2, 70, 0.6], [2.6, -12.4, 1.2, 1.2, 70, 0.6], [-6, -9.5, 1.8, 2, 80, 0.8], [6, -9.5, 1.8, 2, 80, 0.8], [-8.2, -2, 1.3, 4, 80, 0.8], [8.2, -2, 1.3, 4, 80, 0.8], [-8, 6, 1.4, 3, 70, 0.7], [8, 6, 1.4, 3, 70, 0.7], [-3.6, 12, 1.6, 1.2, 50, 0.6], [3.6, 12, 1.6, 1.2, 50, 0.6], [-3.6, 0, 2, 11, 240, 0.36], [3.6, 0, 2, 11, 240, 0.36], [-6.4, 2, 1.6, 8, 120, 0.5], [6.4, 2, 1.6, 8, 120, 0.5], [0, 0, 7, 11, 260, 0.15], [0, -3, 5, 9, 260, 0.11]] })
    put("ctHangings", "roots", { ...zero, tone: [0.08, 0.1, 0.14], from: [[-0.7, 3.4, -13.7, 0.6], [1, 3.3, -13.7, 0.5], [2.2, 9.6, -5, 1.6], [-3, 9.2, -2, 1.5], [0.8, 10, 2, 1.7]] })
    put("ctGlow", "far-light", { at: [0, 2, -22.4], size: 5, n: 2, gap: 0.6 })
    put("ctGlow", "mouth-light", { at: [0, 1.6, -13.7], size: 6.4, n: 1, cold: "ctColdGlow" })
    put("mist", "low-mist", { at: [0, -0.5, -9], width: 9, height: 1.7, layers: 4, spacing: 2.4, materials: { mist: "ctMist" } })
  }, {
    box: [-13.5, -0.6, -24.5, 13.5, 13.5, 26], ambient: 0.5, fill: 0, exposure: 1,
    spots: [beam([0, 2.3, -17.4], [0, 0.5, 2], "#54bcff", 110, 46, 46)],
    lights: [lamp([0, 1.8, -12.6], 17, 10, "#46b2ff"), lamp([0, 1.9, -18.2], 26, 9, "#7ad4ff"), lamp([-5, 4.1, -1], 30, 12, "#4280f2"), lamp([5.3, 4.6, -0.9], 31, 13, "#3e7cf2"), lamp([0, 4.2, 9.4], 28, 14, "#5c94f0"), lamp([-1.1, 2.4, 20], 9, 6.5, TORCH)],
    probe: { intensity: 0.8, reflections: true },
  }, "#5f8ac8")
  const life = set.life as unknown as Record<string, { sources: number[][] }>
  for (const name of ["embers", "smoke"]) if (life?.[name]) life[name] = { ...life[name], sources: life[name].sources.map(([x, h, zed]) => [Math.sign(x) * 1.34, h + 0.1, zed]) }
}

const visitPowder: Made["visit"] = (set, staging, changes) => {
  if (!set.materials) set.materials = {}
  set.materials.ashlar ??= set.materials.ctBlock
  set.materials.ember ??= set.materials.ctEmber
  if (changes.includes("fuse-burning"))
    set.objects.push({ type: "sphere", id: "fuse-ember", at: [1.6, 0.08, -3.9], radius: 0.09, material: "ember" } as unknown as LookSet["objects"][number])
  return visitUndercity(set, "powder", staging, changes)
}
const visitLabyrinth: Made["visit"] = (set, staging, changes) => visitUndercity(set, "labyrinth", staging, changes)
const visitSeal: Made["visit"] = (set, staging, changes) => {
  if (!set.materials) set.materials = {}
  set.materials.ashlar ??= set.materials.ctBlock
  set.materials.trim ??= set.materials.ctStone
  set.materials.setts ??= set.materials.ctWet
  set.materials.brassEdge ??= set.materials.bcBrass
  set.materials.sigil ??= set.materials.ctSigil
  const shot = visitUndercity(set, "seal", staging, changes)
  if (changes.includes("ley-line-seal:solved") || changes.includes("ley-line-seal:failed")) {
    const intensity = changes.includes("ley-line-seal:failed") ? 3.4 : 0.08
    if (set.materials.ctSigil) Object.assign(set.materials.ctSigil, { emissiveIntensity: intensity })
    if (set.materials.ctCore) Object.assign(set.materials.ctCore, { emissiveIntensity: intensity })
  }
  return shot
}

export const CATACOMBS: Record<string, Made> = {
  "catacombs-powder": { dress: powder, visit: visitPowder },
  "catacombs-labyrinth": { dress: fork(false), visit: visitLabyrinth },
  "catacombs-sealed-door": { dress: fork(true), visit: visitSeal },
  "catacombs-hall": { dress: hall },
}
export const CATACOMB_LOOKS: Record<string, Look> = {
  "catacombs-powder": look("catacombs-powder", materials("#ccf8a8", "#a8f58c", { ctFarGlow: { type: "fire", color: "#d4fcb8", intensity: 0.6, form: "halo" }, ctColdGlow: { type: "fire", color: "#a8f58c", intensity: 0.2, form: "halo" }, ctBlock: rock({ floor: false, size: [1.3, 1.3], relief: 0.5, roughness: 0.88 }), ctVault: image("fair-castle", { floor: false, normal: `${T}bk-castle-normal.webp`, footstep: "stone", size: [2.3, 2.3], relief: 0.6, roughness: 0.96 }), ctSwirl: { type: "glow", color: "#c8f8a8", opacity: 0.07 }, ctSwirlRim: { type: "glow", color: "#c8f8a8", opacity: 0.1 } }), "-6.4,-7,6.4,8", { hemisphere: { sky: "#7ea074", ground: "#1c2219", intensity: 0.62 }, fog: { density: 0.022, color: "#38542c", start: 10 }, environment: 0.03 }, "c8eca4,0.44", "1.35"),
  "catacombs-labyrinth": look("catacombs-labyrinth", materials("#a4eff0", "#58d8e0", { ctFarGlow: { type: "fire", color: "#a4ecf4", intensity: 0.2, form: "halo" }, ctSwirl: { type: "glow", color: "#a4eff0", opacity: 0.055 }, ctSwirlRim: { type: "glow", color: "#a4eff0", opacity: 0.12 }, ctMist: { type: "mist", color: "#6cc4d0", opacity: 0.105 }, ctWet: image("quay-slab", { normal: `${T}quay-slab-normal.webp`, relief: 2.1, size: [1.5, 1.5], roughness: 0.44, polish: 0.5, footstep: "stone" }) }), "-5,-5,5,5", { hemisphere: { sky: "#6f9cb4", ground: "#1e2830", intensity: 1.5 }, fog: { density: 0.026, color: "#16303c", start: 6 }, environment: 0.03 }, "a8e0e8,0.4", "1.1"),
  "catacombs-sealed-door": look("catacombs-sealed-door", materials("#8ccfe0", "#58c8dc"), "-9,-22,-1,-15", { hemisphere: { sky: "#6a9cb8", ground: "#1e2a34", intensity: 1.35 }, fog: { density: 0.03, color: "#294a58", start: 5 }, environment: 0.03 }, "ffb070,0.3"),
  "catacombs-hall": look("catacombs-hall", materials("#8fdcff", "#3f9cff", { ctFarGlow: { type: "fire", color: "#9fe2ff", intensity: 0.42, form: "halo" }, ctMist: { type: "mist", color: "#5cc6ff", opacity: 0.07 }, ctRock: rock({ floor: false, size: [2.4, 2.4], relief: 1.5, roughness: 0.6 }) }), "-9.6,-14.6,9.6,14.6", { hemisphere: { sky: "#5a8adc", ground: "#1a2850", intensity: 2.6 }, fog: { density: 0.013, color: "#0f2c6c", start: 8 }, environment: 0.03 }, "8cc8ff,0.55", "2"),
}
