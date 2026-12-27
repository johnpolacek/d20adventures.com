// Thaddeus Blackthorn's private study as Opus 5.6 builds it, to answer the adventure's own painting of it: red mahogany and
// old gilt by candlelight, and the moon through two tall windows. The set keeps its plan, its marks, its cameras and every
// solid. Shapes: packages/stage/src/builders/blackthorn-study.ts. Textures: scripts/stage-textures-blackthorn.mjs, and the
// books' from scripts/stage-textures-library.mjs.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import type { Made } from "./made"
import { HALL_LOOK, HOUSE_MATERIALS, visitMansionDiscovery } from "./blackthorn-house"
import { named, own, place } from "./high-road"

type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const image = (name: string, more: Spec = {}) => ({ type: "image", map: `${T}${name}.webp`, shade: true, ...more }) as MaterialSpec
const again = (name: string, more: Spec) => ({ ...(HOUSE_MATERIALS[name] as Spec), ...more }) as MaterialSpec
const wood = (more: Spec) => image("bk-mahogany", { floor: false, mirrored: false, normal: `${T}bk-walnut-normal.webp`, relief: 0.32, size: [0.6, 0.6], ...more })
const goods = (tint: string, roughness: number, more: Spec = {}) => image("fair-linen", { floor: false, mirrored: false, size: [0.5, 0.5], tint, roughness, ...more })

export const STUDY_MATERIALS: Record<string, MaterialSpec> = {
  ...HOUSE_MATERIALS,
  // Mahogany: on the walls, on the furniture, and on the desk's own top.
  bsBack: wood({ size: [0.7, 0.7], roughness: 0.92 }),
  bsWood: wood({ size: [0.7, 0.7], roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.28 }),
  bsLead: goods("#1c1d20", 0.5, { metalness: 0.5, shadow: false }),
  bsGloss: wood({ size: [0.6, 0.6], roughness: 0.32, clearcoat: 0.75, clearcoatRoughness: 0.17 }),
  bsTop: wood({ relief: 0.16, size: [0.7, 0.7], roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.1 }),
  bkCarved: again("bkCarved", { tint: "#b8987e", roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.25 }),
  bkGilt: again("bkGilt", { tint: "#f6da94", metalness: 0.78, roughness: 0.5, glow: 0.015 }),
  bkCarving: again("bkCarving", { tint: "#e2c78c", metalness: 0.45, roughness: 0.56, glow: 0.015 }),
  bsSilver: again("bkGilt", { tint: "#d4dbe0", metalness: 0.85, roughness: 0.34, glow: 0.01 }),
  // Leaf that is seen from close by: less mirror in it, so it is gold in the dark as well.
  bsLeaf: goods("#ffd48c", 0.36, { metalness: 0.45 }),
  bsSteel: { type: "metal", color: "#b4bcc4", roughness: 0.22, metalness: 0.9 },
  bkBreccia: again("bkBreccia", { mirrored: false, roughness: 0.22, clearcoat: 0.4, clearcoatRoughness: 0.1 }),
  bkCanvas: again("bkCanvas", { roughness: 0.6, glow: 0.05 }),
  bkCrystal: { type: "glass", color: "#cfdce4", opacity: 0.55, roughness: 0.12 },
  // Cloth and carpet.
  bsDrape: image("bk-velvet", { floor: false, mirrored: false, normal: `${T}bk-velvet-normal.webp`, relief: 0.6, size: [0.9, 0.9], roughness: 0.86, double: true }),
  bsSheer: image("fair-linen", { floor: false, mirrored: false, shadow: false, tint: "#aebecb", size: [0.4, 0.4], roughness: 0.95, glow: 0.012, double: true }),
  bsSilk: image("bk-damask", { floor: false, mirrored: false, normal: `${T}bk-damask-normal.webp`, relief: 0.6, size: [0.6, 0.6], roughness: 0.55, double: true }),
  // What lies flat is kept out of the moon's shadow, or it speckles itself where the light rakes it.
  bsCarpet: image("bk-carpet", { footstep: "soft", mirrored: false, shadow: false, tint: "#ece0c6", normal: `${T}bk-carpet-normal.webp`, relief: 0.9, roughness: 0.95 }),
  bhParquet: again("bhParquet", { shadow: false, relief: 0.4, roughness: 0.74, clearcoat: 0.12, clearcoatRoughness: 0.4, polish: undefined }),
  // The moon in old glass. It lets the moon's own lamp through.
  bsPane: image("bk-pane", { floor: false, mirrored: false, shadow: false, tint: "#c4d6de", roughness: 0.4, glow: 3.1 }),
  bsEmber: { type: "plain", color: "#000000", roughness: 1, emissive: "#ff5a1a", emissiveIntensity: 2.6 },
  // The books, in the library's pictures and bound darker.
  libCase: wood({ roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.28, tint: "#d8aa80" }),
  libBook: image("lib-spines", { floor: false, mirrored: false, shadow: false, normal: `${T}lib-spines-normal.webp`, roughnessMap: `${T}lib-spines-arm.webp`, aoMap: `${T}lib-spines-arm.webp`, metalnessMap: `${T}lib-spines-arm.webp`, metalness: 0.7, roughness: 0.9, relief: 1.1, tint: "#a89c94" }),
  libTome: image("lib-hide", { floor: false, mirrored: false, normal: `${T}lib-hide-normal.webp`, relief: 0.8, size: [0.4, 0.4], roughness: 0.55 }),
  libHide: image("lib-hide", { floor: false, mirrored: false, normal: `${T}lib-hide-normal.webp`, relief: 1.1, size: [0.55, 0.55], roughness: 0.36, double: true, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
  libPage: image("lib-pages", { floor: false, shadow: false, mirrored: false, roughness: 0.9, tint: "#e6dcc8", double: true }),
  libGoods: goods("#ffffff", 0.82, { double: true, shadow: false }),
  libPane: { type: "glass", color: "#a8c4e0", opacity: 0.08, roughness: 0.05 },
  libWard: { type: "plain", color: "#04080c", roughness: 1, emissive: "#6fb8ff", emissiveIntensity: 2.4 },
  // Wax with its own flame in it. The picture is warm, since what glows takes its colour from there.
  wyrmWax: image("serpent-wax", { floor: false, mirrored: false, size: [0.3, 0.3], tint: "#ffdcae", roughness: 0.5, glow: 0.55 }),
  wyrmHalo: { type: "fire", color: "#ffb45e", intensity: 0.3, form: "halo" },
  bhGlow: { type: "fire", color: "#ffbc70", intensity: 0.2, form: "halo" },
  bhBlaze: { type: "fire", color: "#ff8420", intensity: 0.24, form: "halo" },
  bkShaft: { type: "glow", color: "#a8c4d4", opacity: 0.012 },
}

const CANDLE = "#ffdcae"
const EMBER = "#ffb05e"
const lamp = (at: number[], intensity: number, distance: number, color = CANDLE) => ({ at, color, intensity, distance, decay: 1.4 })
const ROOM = {
  box: [-4.7, -0.5, -8.9, 4.7, 4.7, 1],
  ambient: 0.5,
  fill: 0,
  exposure: 1,
  spots: [
    // The moon, high, through both windows and down the carpet. Any further off, its shadow falls a metre short.
    { at: [0, 8, -22], target: [0, 1.2, -6.6], color: "#ffe9c6", intensity: 62, distance: 44, angle: 19, penumbra: 0.7, decay: 0.5, castShadow: true, shadowSize: 1024, shadowIntensity: 1 },
    // The great lamp, down on the desk and whoever stands before it.
    { at: [0, 4.3, -3.4], target: [-0.3, 0, -3.9], color: CANDLE, intensity: 14, distance: 9, angle: 58, penumbra: 1, decay: 1.2, castShadow: true, shadowSize: 1024, shadowIntensity: 0.8 },
  ],
  lights: [
    lamp([-1.0, 2.2, -7.36], 4.4, 4.6, EMBER),
    lamp([1.0, 2.2, -7.36], 4.4, 4.6, EMBER),
    lamp([-1.5, 2.9, -3.2], 6.6, 8),
    lamp([3.95, 0.6, -3.6], 3, 4, "#ff8a3a"),
    lamp([-3.15, 1.9, -6.7], 3.8, 4.4, EMBER),
    lamp([3.7, 1.9, -7.2], 3.8, 4.6, EMBER),
  ],
  probe: { intensity: 0.8, reflections: true },
}
export function dressStudy(set: LookSet) {
  const parts = named(set)
  const out: Part[] = []
  const put = (type: string, id: string, more: Spec = {}) => void out.push({ type, id, ...more } as unknown as Part)
  // The set's own window, curtain, cabinet, sword and hanging are drawn anew below.
  const gone = new Set(["panel", "curtain", "banner", "sphere"])
  for (const part of parts) {
    const at = (part.at ?? [0, 0, 0]) as number[]
    const keep = (type: string, more: Spec = {}) => void out.push({ type, ...place(part), as: own(part), ...more } as unknown as Part)
    if (gone.has(part.type)) continue
    if (part.type === "desk") { keep("bsDesk", { length: part.length, width: part.width, height: part.height }); continue }
    if (part.type === "armchair") { keep(part.width === 0.9 ? "bsWing" : "bsGuest"); continue }
    if (part.type === "bookcase") { keep("bsBooks", { length: part.length, height: part.height }); continue }
    if (part.type === "hearth") { keep("bsHearth", { width: part.width, height: part.height, depth: part.depth, opening: part.opening }); continue }
    if (part.type === "chandelier") { keep("bsLamp", { at: [at[0], 0, at[2]], ring: 3.42, top: 4.6, radius: 0.68, as: undefined }); continue }
    if (part.type === "globe") { keep("bsGlobe"); continue }
    if (part.type === "box") {
      const size = part.size as number[]
      // The floor's own slab drops out of sight and stays what is stood on.
      if (size[0] === 11) { out.push({ ...part, at: [at[0], at[1] - 0.012, at[2]], material: "bhStone" } as Part); continue }
      if (part.material === "void") { out.push(part); continue }
    }
    keep("woodHeld")
  }
  const zero = { at: [0, 0, 0] }
  put("bsNorth", "study-north", zero)
  put("bsSide", "study-west", { ...zero, side: -1 })
  put("bsSide", "study-east", { ...zero, side: 1 })
  put("bsSouth", "study-south", { ...zero, door: -2.6, width: 1.2, height: 2.2 })
  put("bsCeiling", "study-ceiling", zero)
  const dark = [[0, -5.3, 0.95, 0.42, 0.75], [0, -6.4, 0.36, 0.34, 0.6], [-1.2, -3.8, 0.28, 0.28, 0.6], [2.6, -1.6, 0.2, 0.2, 0.6]]
  put("bhOakFloor", "study-floor", { ...zero, x0: -4.5, x1: 4.5, z0: -8.4, z1: 0, tone: [0.2, 0.146, 0.114], dark: [[-3.9, -7.8, 0.7, 0.8], [-4.1, -5.6, 0.8, 0.7], [-4.1, -4.2, 0.8, 0.7], [-4.1, -2.8, 0.8, 0.7], [0, -8.2, 1.1, 0.7], [3.9, -8.2, 0.7, 0.7]], warm: [[3.6, -3.6, 1]] })
  put("bsCarpet", "study-carpet", { at: [0, 0, -4.1], width: 5.7, length: 6.6, dark: dark.map(([x, zed, a, b, k]) => [x, zed + 4.1, a, b, k]) })
  put("bsBoughs", "study-boughs", { at: [0, 0, -10.6] })
  put("bsCredenza", "study-credenza", { at: [0, 0, -8.39] })
  put("bsCorner", "study-corner", { at: [3.93, 0, -8.39] })
  put("bsVitrine", "study-cabinet", { at: [-3.9, 0, -7.8] })
  put("bsTapestry", "study-tapestry", { at: [4.47, 3.36, -6.6], yaw: -90, width: 1.6, height: 3.2 })
  put("bkShafts", "study-moon", { at: [0, 0, 0], from: [[[-2.35, 2.4, -8.2], 1], [[2.35, 2.4, -8.2], 1]], way: [0.1, -0.62, 0.8], long: 3.6 })
  set.objects = out
  if (set.life) { set.life = { ...set.life, dust: { ...(set.life.dust as Spec), count: 90, color: "#7c8890" } } as LookSet["life"] }
  set.rooms = [structuredClone(ROOM)] as unknown as LookSet["rooms"]
  const kept = new Set(["void"])
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => /^(bk|bh|bs|lib|wyrm)/.test(name) || kept.has(name)))
}
export const STUDY_LOOK: Look = {
  ...HALL_LOOK,
  made: { place: "blackthorn-study", materials: STUDY_MATERIALS },
  params: { ...HALL_LOOK.params, isobox: "-4.9,-8.8,4.9,0.4", figenv: "0.8", figrim: "b4ccd8,0.26" },
  shots: { wide: { iso: "4,8,9,50", isoat: "0,-4.2,1.6" } },
  atmosphere: { ...HALL_LOOK.atmosphere, hemisphere: { sky: "#8cb0d8", ground: "#4a586e", intensity: 3.3 }, fog: { density: 0.024, color: "#2c3c50", start: 4 }, environment: 0.04 },
}
export const STUDY: Made = { dress: dressStudy, visit: visitMansionDiscovery("study") }
