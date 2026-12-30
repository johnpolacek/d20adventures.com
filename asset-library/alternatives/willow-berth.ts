// Covert Cargo's river pier as Opus 5.6 builds it: a smugglers' berth under old willows, an hour before sunrise, with House
// Blackthorn's tug alongside. One look dresses both sets, so the bank, the pier and the light are the same after the tug has
// gone. The painting it answers to is the adventure's own first picture: a lamplit tug in a vivid blue river mist.
// Shapes: packages/stage/src/builders/berth.ts. Textures: scripts/stage-textures-berth.mjs.
import { interiorLighting } from "@d20/stage/interior-lighting"
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"

type Part = LookSet["objects"][number] & Record<string, unknown>
const T = "/stage/textures/"
const hewn = (tint: string, more: Record<string, unknown> = {}): MaterialSpec => ({ type: "image", map: `${T}wood-hewn.jpg`, normal: `${T}wood-hewn-normal.jpg`, relief: 1.2, size: [1.1, 1.6], tint, roughness: 0.82, shade: true, ...more }) as MaterialSpec
const leaf = (color: string, more: Record<string, unknown> = {}): MaterialSpec => ({ type: "foliage", color, map: `${T}leaves-oak.webp`, shadow: false, round: true, sway: 0.5, backlight: 0.2, ...more }) as MaterialSpec

const MATERIALS: Record<string, MaterialSpec> = {
  // The tug.
  berthTar: hewn("#5d544b", { roughness: 0.5, clearcoat: 0.28, clearcoatRoughness: 0.42, relief: 1.6 }),
  berthPaint: { type: "image", map: `${T}boards-weathered.jpg`, size: [0.9, 1.5], tint: "#aebfbd", roughness: 0.72, shade: true },
  // House green over the tar, gone chalky and rubbed through.
  berthBand: { type: "image", map: `${T}boards-weathered.jpg`, size: [0.9, 1.5], tint: "#5f8a80", roughness: 0.66, shade: true },
  berthRed: hewn("#94503a", { roughness: 0.6, relief: 0.8 }),
  berthPane: { type: "image", map: `${T}berth-pane.webp`, tint: "#6b4a26", glow: 2.1, roughness: 0.5 },
  berthRoof: hewn("#4d4b4a", { roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.5 }),
  berthOak: hewn("#8a7560", { roughness: 0.62, relief: 1.4 }),
  berthDeck: hewn("#8b8375", { roughness: 0.42, clearcoat: 0.22, clearcoatRoughness: 0.35 }),
  berthDeckside: hewn("#7b6a58"),
  berthFloor: hewn("#9a7f63", { roughness: 0.6, footstep: "wood" }),
  berthPanel: hewn("#b0875f", { roughness: 0.6, relief: 2.2 }),
  berthPlank: hewn("#94897a", { roughness: 0.68, relief: 1.7 }),
  berthPile: hewn("#77705f", { roughness: 0.6, relief: 1.8 }),
  berthMoss: { type: "image", map: `${T}berth-moss.webp`, normal: `${T}berth-moss-normal.webp`, relief: 1.5, size: [0.9, 0.9], tint: "#9aa584", roughness: 0.95, shade: true },
  berthRope: { type: "image", floor: false, map: `${T}rope-hemp.jpg`, size: [0.22, 0.22], tint: "#a89878", roughness: 0.95, shade: true },
  berthCanvas: { type: "image", map: `${T}sail-canvas.jpg`, size: [0.8, 0.8], tint: "#7b7462", roughness: 0.8, shade: true },
  berthOilskin: { type: "image", map: `${T}sail-canvas.jpg`, size: [0.8, 0.8], tint: "#4a4030", roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.4, shade: true, double: true },
  berthChart: { type: "image", map: `${T}sail-canvas.jpg`, size: [2, 2], tint: "#d8c49a", roughness: 0.9, shade: true, double: true },
  berthCrateWood: { type: "image", map: `${T}wood-hewn.jpg`, normal: `${T}wood-hewn-normal.jpg`, relief: 2.2, size: [0.5, 0.9], tint: "#c79a66", roughness: 0.84, shade: true },
  berthCrateIron: hewn("#8b8a88", { roughness: 0.42, metalness: 0.75, relief: 2.4, size: [0.3, 0.4] }),
  berthIron: { type: "metal", color: "#3b3835", roughness: 0.55, metalness: 0.7 },
  berthBrass: { type: "metal", color: "#9a7438", roughness: 0.38, metalness: 0.85 },
  berthGilt: { type: "metal", color: "#a07a34", roughness: 0.42, metalness: 0.8 },
  berthDark: { type: "plain", color: "#070605", roughness: 1 },
  berthHorn: { type: "glass", color: "#ffb45e", opacity: 0.4, roughness: 0.6, emissive: "#ff9a3c", emissiveIntensity: 1.1 },
  berthFlame: { type: "plain", color: "#ffd890", emissive: "#ffb14a", emissiveIntensity: 7 },
  berthArms: { type: "image", map: `${T}berth-pennant.webp`, roughness: 0.6 },
  berthFlag: { type: "cloth", color: "#ffffff", map: `${T}berth-pennant.webp`, amp: 1, freq: 1 },
  // The bank.
  berthBark: { type: "image", map: `${T}bark-willow.jpg`, normal: `${T}bark-willow-normal.jpg`, relief: 1.8, size: [1, 1.4], tint: "#847c70", roughness: 0.95, shade: true },
  berthWithy: { type: "foliage", color: "#738668", map: `${T}berth-willow.webp`, round: true, sway: 1, backlight: 0.3, roughness: 0.95 },
  berthSpray: leaf("#46604f", { map: `${T}berth-spray.webp`, sway: 0.6, backlight: 0.08, roughness: 1 }),
  berthIvy: { type: "foliage", color: "#5f7c5a", map: `${T}leaves-broad.webp`, round: true, sway: 0.3, backlight: 0.2, shadow: false },
  berthBeard: { type: "foliage", color: "#5f7a6c", map: `${T}moss-hanging.webp`, round: true, sway: 0.8, backlight: 0.05, shadow: false },
  berthReed: { type: "image", floor: false, map: `${T}sail-canvas.jpg`, tint: "#b4b48e", roughness: 0.9, shade: true, double: true },
  berthRushHead: { type: "image", floor: false, map: `${T}sail-canvas.jpg`, tint: "#5d4029", roughness: 1, shade: true },
  ground: { type: "image", map: `${T}berth-floor.webp`, normal: `${T}berth-floor-normal.webp`, relief: 1.5, size: [2.6, 2.6], tint: "#a3b098", roughness: 0.9 },
// The same earth as the bank, trodden a little barer, so the track has no edge.
  trail: { type: "image", map: `${T}berth-floor.webp`, normal: `${T}berth-floor-normal.webp`, relief: 1.2, size: [2.6, 2.6], tint: "#b0ab93", roughness: 0.82 },
  water: { type: "water", color: "#06263c", reflect: 2.8, ripple: 0.24, flow: [0, 1], mirror: 0.85, glint: 0.35 },
  stone: { type: "rock", a: "#3c4242", b: "#6d706a", moss: "#38452a", mossLight: "#66743f", lichen: "#9ea08a", mossAmount: 0.62, lichenAmount: 0.4, relief: 1.2, scale: 1.4, wetness: 0.3 },
  bankStone: { type: "rock", a: "#33393a", b: "#5f625d", moss: "#33402a", mossLight: "#5b6938", lichen: "#8e917d", mossAmount: 0.55, lichenAmount: 0.3, relief: 1.2, scale: 1.4, wetness: 0.6 },
  grass: { type: "grass", base: "#1c2618", tip: "#5f6340", backlight: 0 },
  reeds: { type: "grass", base: "#16241c", tip: "#86804f", backlight: 0 },
  shrub: leaf("#6e7f62"),
  shrubDark: leaf("#4b5b48"),
  fern: { type: "foliage", color: "#5f7350", backlight: 0.2, shadow: false },
}

// Sight lines nothing may hang across: x, z to x, z, how wide, and how high the leaves must stop.
const CLEAR = [
  [10.8, 15.5, 3.2, -8, 1.7, 5.4], [-3.6, 12.8, 4.2, 2.5, 1.5, 4.2], [12.4, 11.2, 5, 0.2, 2, 5.6], [-4.4, 1.8, 1.4, 6.8, 1.1, 3.2], [-7.4, 31, -1.5, 12, 1.6, 3.8],
  [5.2, -12, -6, -4, 1.7, 4.8], [-1.3, 9.8, 3, 5.6, 1.3, 3.2], [5.2, -9.5, 5.2, 8, 3.1, 5],
]
// The bank's old trees that stand here as willows, by where the set plants them.
const WILLOWS: Record<string, Record<string, unknown>> = {
  "-3.4,6.6": { kind: "oak", ivy: 1, height: 13, girth: 0.72, reach: 6.6, lean: -14, tilt: 0.22, full: 1.25, drop: 1.6 },
  "-3.6,13.5": { height: 10.5, girth: 0.46, reach: 5, lean: 24, tilt: 0.4, drop: 1.8 },
  "-2.4,16": { height: 11, girth: 0.5, reach: 5.6, lean: -16, tilt: 0.45, drop: 0.4 },
  "-4.2,-6": { height: 12, girth: 0.55, reach: 6.2, lean: 4, tilt: 0.3, full: 1.15, drop: 0.2 },
  "-1.44,-14.05": { height: 9, girth: 0.4, reach: 5, lean: -8, tilt: 0.55, drop: -0.3 },
  "-2.8,-19": { kind: "oak", height: 11.5, girth: 0.5, reach: 6, lean: 0, tilt: 0.45, drop: 0 },
  "1.02,-22.73": { height: 9, girth: 0.38, reach: 5, lean: -10, tilt: 0.5, drop: -0.4 },
  "1.2,-27.97": { height: 9.5, girth: 0.4, reach: 5.4, lean: 0, tilt: 0.5, drop: -0.4 },
  "18.6,17.5": { kind: "oak", ivy: 0.5, height: 11, girth: 0.5, reach: 5.6, lean: 205, tilt: 0.45, drop: 0.3 },
  "17.6,9.5": { kind: "oak", ivy: 0.6, height: 12, girth: 0.52, reach: 6, lean: 190, tilt: 0.45, drop: 0.1 },
  "19.5,-4": { height: 13, girth: 0.55, reach: 6.4, lean: 180, tilt: 0.35, drop: -0.2 },
  "18.8,-21": { kind: "oak", height: 12, girth: 0.5, reach: 6.4, lean: 180, tilt: 0.45, drop: -0.3 },
}
// Fittings the tug and its cabin came with, and the plain posts and lines. Their footprints stay and nothing else does.
const PLAIN = new Set(["box", "sphere", "chain", "rope", "torus", "cylinder", "beam", "barrel", "sack", "crate"])
const POSTS: [number, number, number, number, [number, number, number]][] = [
  [3.05, 5.7, 2.3, 1.5, [4.7, 0.4, 5.46]], [2.25, 3.3, 1.8, 1.2, [3.2, 1.05, 2.6]], [1.9, -6.6, 1.6, 1.2, [4.6, 0.4, -9]],
]
// Two piles stood out in the river past the tug's far side, with a rope to the stern. A tug that casts off would go
// through them, so they are left out, by where they stand.
const IN_THE_WAY = 8.45

export function dressBerth(set: LookSet) {
  const afloat = set.objects.some((o) => o.type === "riverboat")
  // What stands in for a part keeps that part's place and its random stream.
  const instead = (part: Part, type: string, more: Record<string, unknown> = {}) => {
    const { at, yaw, id, materials, vessel, ...as } = part
    return { type, ...(id ? { id } : {}), ...(vessel ? { vessel } : {}), ...(at ? { at } : {}), ...(yaw === undefined ? {} : { yaw }), ...(materials ? { materials } : {}), as, ...more } as unknown as Part
  }
  set.objects = (set.objects as Part[]).map((part) => {
    if (part.type === "beam" && (part.from as number[])[0] === IN_THE_WAY) return { type: "berthHold" } as unknown as Part
    if (part.type === "riverboat") return instead(part, "berthTug")
    if (part.type === "pier") return instead(part, "berthPier", { length: part.length, width: part.width, depth: part.depth })
    if (part.type === "lantern") return instead(part, "berthLantern", { arm: 227 })
    if (part.type === "strongbox") return instead(part, "berthCrate", { width: part.width, height: part.height, depth: part.depth })
    if (part.type === "scatter") for (const { item } of (part.items as { item: { type: string } }[]) ?? []) if (item.type === "bush") item.type = "berthBush"
    if (PLAIN.has(part.type)) return instead(part, "berthHold")
    // Loose growth is seeded by its place in the list, which differs between the two sets. An id from its place on the
    // ground gives both the same bank.
    const at = part.at as number[] | undefined
    if (part.type === "rock" && at && !part.id) return instead(part, "berthHold", { show: `rock@${at.join(",")}` })
    const id = part.id ?? (at ? `${part.type}@${at.join(",")}` : undefined)
    const named = { ...part, ...(id ? { id } : {}), ...(part.type === "bush" ? { type: "berthBush" } : {}) } as Part
    if (part.type !== "tree" || !at) return named
    const willow = WILLOWS[`${at[0]},${at[at.length - 1]}`]
    if (willow) return instead({ ...named, fine: true } as Part, "berthWillow", { ...willow, clear: CLEAR, id: `willow@${at[0]},${at[at.length - 1]}` })
    return { ...named, fine: true } as unknown as Part
  })
  const add = (part: Record<string, unknown>) => set.objects.push(part as unknown as Part)
  // With the tug here a rope runs taut from each post, and once she has cast off the bow and stern ropes hang cut.
  POSTS.forEach(([x, z, top, at0, to], i) => {
    const cut = i !== 1
    add({ type: "berthPost", id: `berth-post-${i}`, at: [x, z], top, at0, tied: afloat || cut })
    if (afloat) add({ type: "berthMooring", id: `berth-rope-${i}`, vessel: "moored", at: [x, z], at0, to: [to[0] - x, to[1], to[2] - z] })
    if (cut) add({ type: "berthMooring", id: `berth-cut-${i}`, ...(afloat ? { vessel: "cut" } : {}), at: [x, z], at0 })
  })
  // Broad-leaved growth spilling down both banks to the water.
  const spill = { leaves: "berthIvy", leavesDark: "berthIvy" }
  for (const [id, area, count] of [["east", [15.7, 2, 18.4, 15], 90], ["east-far", [15.6, -26, 18, 2], 80], ["west", [-3.6, 1.4, -1, 8.4], 46], ["west-far", [-3, -26, -0.9, -8], 60]] as [string, number[], number][])
    add({ type: "scatter", id: `berth-spill-${id}`, area, count, avoid: false, clear: [[-1.4, 9.8, 1.6], [-1.2, 4.6, 1], [-0.6, 0.5, 1], [-2.4, 9.4, 1.4], [-4.4, 1.8, 1.4], [-1.4, -6.4, 1.2]], items: [{ weight: 1, item: { type: "berthBush", fine: 3.2, materials: spill }, vary: { size: [0.7, 1.5] } }] })
  // The hill behind the reeds is overgrown to the ground, clear of everyone's place and every camera's line.
  const hill = set.objects.find((o) => (o as Part).id === "west-hill") as unknown as { at: number[]; size: [number, number]; cells: [number, number]; heights: number[] }
  const rise = (x: number, z: number) => {
    const [i, j] = [Math.round(((x - hill.at[0]) / hill.size[0] + 0.5) * hill.cells[0]), Math.round(((z - hill.at[2]) / hill.size[1] + 0.5) * hill.cells[1])]
    return i < 0 || j < 0 || i > hill.cells[0] || j > hill.cells[1] ? 0 : hill.heights[j * (hill.cells[0] + 1) + i]
  }
  const places = Object.values((set as unknown as { marks: Record<string, { at: [number, number] }> }).marks).map((m) => m.at)
  const open = (x: number, z: number) => places.every(([a, b]) => Math.hypot(x - a, z - b) > 2.6) && CLEAR.every(([ax, az, bx, bz]) => {
    const f = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))
    return Math.hypot(x - ax - (bx - ax) * f, z - az - (bz - az) * f) > 2
  })
  for (let i = 0; i < 260; i++) {
    const [u, v, k] = [12.9898, 78.233, 37.719].map((q) => Math.abs(Math.sin((i + 1) * q) * 43758.5453) % 1)
    const [x, z] = [-3.2 - u * 7, 3 - v * 21]
    if (open(x, z)) add({ type: "berthBush", id: `berth-hill-${i}`, at: [x, rise(x, z) - 0.25, z], size: 1.3 + k * 1.2, fine: 2.6, ...(i % 3 ? { materials: spill } : {}) })
  }
  // Rushes along the reach she drifts down.
  const down: [number, number, number, number][] = []
  // The bank's cut edge goes down to the water behind the same growth, set along the shore the ground is cut to, whose
  // points are x and minus z. A tug adrift passes a longer reach of it, and the growth is coarser there.
  const shore = (set.objects.find((o) => (o as Part).id === "ground") as unknown as { holes: [number, number][][] }).holes[0].map(([x, y]) => [x, -y])
  const reach = afloat ? 100 : 36
  const NEAR = 36
  let run = 0
  shore.forEach(([x, z], i) => {
    const [x1, z1] = shore[(i + 1) % shore.length]
    const L = Math.hypot(x1 - x, z1 - z)
    let step = 0.62
    for (; run < L; run += step) {
      const [px, pz] = [x + ((x1 - x) * run) / L, z + ((z1 - z) * run) / L]
      const far = pz > NEAR
      step = far ? 1.3 : 0.62
      if (pz < -34 || pz > reach) continue
      const k = Math.abs(Math.sin(px * 12.9 + pz * 78.2) * 43758.5) % 1
      add({ type: "berthBush", id: `berth-brink-${Math.round(px * 100)},${Math.round(pz * 100)}`, at: [px + (k - 0.4) * 0.3, -0.98 + k * 0.16, pz], size: (0.9 + k * 0.4) * (far ? 1.7 : 1), fine: far ? 1 : 1.8, materials: spill })
      if (far && pz < 88 && k < 0.18) down.push([Math.round((px + (px < 6 ? 0.8 : -0.8)) * 100) / 100, Math.round(pz * 100) / 100, 1.3, 20])
    }
    run -= L
  })
  if (afloat) add({ type: "berthFittings", id: "berth-fittings", at: [5.2, 0, -1] })
  add({ type: "berthRushes", id: "berth-rushes", stands: [
    [0.4, 2.2, 0.6, 22], [-0.4, 0.8, 0.7, 26], [0.2, -3.6, 0.9, 40], [-0.2, -8.6, 1, 44], [1.5, 18, 1, 30], [0.4, -12.5, 1, 40],
    [16.6, 6, 1, 40], [16.4, 0, 1.1, 44], [16.8, 13, 1, 40], [16, -8, 1.2, 44], [16, -16, 1.2, 40],
  ] })
  if (down.length) add({ type: "berthRushes", id: "berth-rushes-down", stands: down })
}

const WARM = "#ffb052"
const shared: Look = {
  play: true,
  // The bank is dark. Poppen's pale skin and bright coat catch the most.
  outside: { "*": 0.12, poppen: 0.08 },
  buildId: "opus-5.6",
  willowBerth: MATERIALS,
  params: { isobox: "-12,-16,20,30", isowhole: "1", isohaze: "1", isofill: "0.3", isovignette: "0.34", paint: "0", bloom: "on", isolight: "1.8,0.2", figenv: "0.6", figrim: "7cc8ec,0.3" },
  shots: {
    wide: { iso: "38,18,44,34", isoat: "3,1.2,1" },
    play: { iso: "40,30,32,28", isoat: "3.4,1" },
  },
  atmosphere: {
    // A dark, quiet reach of the river. The lamps are the brightest thing on it, and the mist only pales upriver, where the
    // wood opens.
    sun: { direction: [-0.3, 0.5, -1], disc: [-0.05, 0.12, -1], color: "#8fc0dc", intensity: 0.8 },
    hemisphere: { sky: "#4a86b4", ground: "#10262f", intensity: 0.95 },
    sky: { horizon: "#3f8fae", mid: "#1a5f9c", zenith: "#0a2f66", gain: 0.3, clouds: 0.08, stars: 0, moon: 0 },
    glow: "#1f4a58",
    fog: { density: 0.019, color: "#123f5e", start: 13, ground: { density: 0.075, level: -1, height: 1.4, color: "#2a5f78", start: 15, wisp: 0.75 } },
    environment: 0.3,
    exposure: 1.12,
    grade: "neutral",
    wind: 0.55,
    post: { contrast: 0.25, saturation: 1.24, vignette: 0.3 },
  },
  trees: {
    files: "/stage/trees",
    near: [2, 3],
    rings: [3, 8],
    thin: [24, 0.18],
    taller: 1.15,
    kinds: { oak: 0.5, ash: 0.32, pine: 0.12, dead: 0.06 },
    tint: { "*": "#46646a", bark: "#5f6a6e" },
    smooth: true,
    matt: true,
  },
}
// One iron lamp on the beam over the crate. The dawn comes in cold at the door.
const cabin = (door: { at: [number, number, number]; intensity: number }) => interiorLighting({
  fixtures: [{ kind: "overhead", at: [5.2, 2.3, -1.3], target: [5.2, 0, -1.25], color: "#ffd9a8", intensity: 52, distance: 7, angle: 80 }],
  lights: [{ at: [5.2, 2.05, -1.3], color: WARM, intensity: 5.5, distance: 5.5 }, { ...door, color: "#ffcf9a", distance: 5 }, { at: [5.2, 1.75, -3.1], color: "#ffe0bd", intensity: 7, distance: 3.4 },
    // Whoever watches the cabin from the thicket, in the blue of the mist.
    { at: [-1.4, 2.4, -4.9], color: "#8fc4dc", intensity: 9, distance: 5, ashore: true }],
  bounce: 0.6,
})
// The cabin until December 27: paler, flatter planks, and a lamp that hung at the height of a face.
export const BERTH_BEFORE: Partial<Look> = {
  willowBerth: { ...MATERIALS, berthPanel: hewn("#a37e5c", { roughness: 0.66 }) },
  roomLights: [cabin({ at: [5.2, 1.9, 2.4], intensity: 7 })],
}
const lantern = { at: [2.44, 1.55, 4.86] as [number, number, number], color: WARM, intensity: 15, distance: 11, ashore: true as const }

export const BERTH_LOOKS: Record<string, Look> = {
  "realm-of-myr/mordava-river-pier": {
    ...shared,
    // Lyra's own camera stands an arm's length from her, and Aelar is spoken to face to face.
    close: ["lyra", "npcs-1749184389465"],
    // The river's blue edge is for whoever stands in the mist. In the lamplit cabin it drew a line round Lyra, Reinhard and Silas.
    rim: { lyra: 0.22, "npcs-1749163978757": 0.22, "npcs-1749181492795": 0.3 },
    atmosphere: { ...shared.atmosphere, lights: [
      lantern,
      // The cabin, seen from outside. It hangs well below its lantern: inside it, the casing burned white and flashed.
      { at: [5.2, 1.3, -1.3], color: WARM, intensity: 72, distance: 8 },
      { at: [5.2, 1.9, 5.2], color: WARM, intensity: 17, distance: 7 },
      { at: [0.9, 2.5, -2], color: WARM, intensity: 22, distance: 9.5 },
      { at: [9.6, 2.2, -0.5], color: WARM, intensity: 9, distance: 7 },
    ] as never },
    roomLights: [cabin({ at: [5.2, 2.6, 2], intensity: 5.5 })],
  },
  "realm-of-myr/mordava-river-pier-empty": { ...shared, atmosphere: { ...shared.atmosphere, lights: [lantern] as never } },
}
