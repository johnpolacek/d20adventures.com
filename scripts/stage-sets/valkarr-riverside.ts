// Writes the Valkarr riverside, where Covert Cargo ends at first light, and its staging.
//
//   pnpm exec tsx scripts/stage-sets/valkarr-riverside.ts && pnpm stage:plans && pnpm stage:check --set=realm-of-myr/valkarr-riverside
//
// The JSON it writes is what the app loads. The set holds what the rules stand on: the two banks, the water, and a plain
// tree and stone for each that is in the way. What is drawn is asset-library/alternatives/valkarr-riverside.ts, and both
// take the lie of the place from there.
import { readFileSync, writeFileSync } from "node:fs"
import { FAR, NEAR, OAKS, PINES, ROCKS, WATER } from "../../asset-library/alternatives/valkarr-riverside"

type P2 = [number, number]
type Obj = Record<string, unknown>
const SET = "packages/stage/src/sets/realm-of-myr/valkarr-riverside.json"
const STAGINGS = "packages/stage/src/stagings/covert-cargo"
const save = (path: string, data: unknown) => writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`)
const r2 = (n: number) => Math.round(n * 100) / 100
// The `extrude` primitive's "xz" plane mirrors z.
const flat = (pts: P2[]) => pts.map(([x, z]) => [r2(x), r2(-z)])
const long = (line: P2[]): P2[] => [[line[0][0], -400], ...line, [line[line.length - 1][0], 400]]
const [near, far] = [long(NEAR), long(FAR)]

const objects: Obj[] = [
  { type: "extrude", id: "ground", at: [0, -1.2, 0], depth: 1.2, plane: "xz", material: "ground", points: flat([...near, [400, 400], [400, -400]]) },
  { type: "extrude", id: "far-ground", at: [0, -1.2, 0], depth: 1.2, plane: "xz", material: "ground", points: flat([[-400, -400], ...far, [-400, 400]]) },
  { type: "extrude", id: "river", at: [0, WATER - 0.02, 0], depth: 0.02, plane: "xz", material: "water", points: flat([...near.map(([x, z]): P2 => [x + 2.5, z]), ...far.map(([x, z]): P2 => [x - 2.5, z]).reverse()]) },
  ...OAKS.map((o) => ({ type: "tree", id: o.id, at: o.at, kind: "ancient", height: 16, girth: r2(o.girth * (o.scale ?? 1)), lean: 3 })),
  ...PINES.map(([id, x, z, height, girth]) => ({ type: "tree", id, at: [x, z], kind: "pine", height, girth })),
  ...ROCKS.map(([x, z, size, lie], i) => ({ type: "rock", id: `stone-${i}`, at: [x, z], size, flat: lie })),
]
save(SET, {
  format: "d20.stage.set", version: 1, id: "valkarr-riverside", settingId: "realm-of-myr", locationId: "valkarr-riverside", title: "The Valkarr by the River",
  seed: 5150,
  ambience: ["river", "wind"],
  atmosphere: {
    sun: { direction: [-0.82, 0.42, -0.2], color: "#ffc2a2", intensity: 1.5, target: [0, 0, -4], distance: 200, shadow: { left: -40, right: 40, top: 40, bottom: -40, near: 10, far: 420, size: 2048 } },
    hemisphere: { sky: "#b7b3c2", ground: "#4d4a42", intensity: 1.4 },
    sky: { horizon: "#eebb9f", mid: "#d8b3ab", zenith: "#b3a7ae", gain: 0.72, clouds: 0.12, stars: 0 },
    fog: { density: 0.0165, color: "#94848a", start: 9 },
    glow: "#f0c0a4",
    environment: 0.35,
    exposure: 1,
    grade: "neutral",
    wind: 0.25,
  },
  camera: { near: 0.2, far: 900, min: [-18, 0.4, -40], max: [24, 30, 40], maxDistance: 60 },
  materials: {
    ground: { type: "meadow", grass: "#46562c", grassDark: "#2c3a20", moss: "#56682c", dry: "#5c5638", dirt: "#3c3428", litter: "#56402a", dirtAmount: 0.25, pebbles: 0.1, litterAmount: 0.3, flowers: 0, relief: 0.9 },
    bark: { type: "wood", a: "#5a5048", b: "#6a5e54", c: "#463e38", plank: [0, 40], relief: 0.09, variance: 0.8, seed: 4.9, grime: 0.5 },
    leaves: { type: "foliage", color: "#8e9a70", map: "/stage/textures/leaves-oak.webp" },
    leavesDark: { type: "foliage", color: "#6a7860", map: "/stage/textures/leaves-oak.webp" },
    leavesLight: { type: "foliage", color: "#a4ac80", map: "/stage/textures/leaves-oak.webp" },
    stone: { type: "rock", a: "#50524e", b: "#6a6a64", moss: "#3c5222", mossLight: "#62782e", lichen: "#8a9080", mossAmount: 0.7, lichenAmount: 0.3, relief: 0.8 },
    water: { type: "water", color: "#3a4650", reflect: 1, ripple: 0.3, flow: [0.1, 1], mirror: 0.9, glint: 0.6 },
  },
  objects,
  traversal: { waterDepth: 1.6, drops: [{ id: "river-edge", label: "the riverbank", shape: { kind: "rect", x: -5, z: 0, hw: 0.5, hd: 6, ry: 0 }, height: 0.6, water: true }] },
  marks: {
    onward: { at: [1.7, -16], label: "the way into the forest" },
    greatOak: { at: [2.2, -1.4], label: "the great oak by the river" },
    riverbank: { at: [-3, 0.6], label: "the riverbank" },
    back: { at: [0.4, 14], label: "the way they came" },
    hollow: { at: [-0.3, -9.4], label: "a mossy hollow under the trees" },
  },
  shots: {
    onward: { position: [-0.5, 1.7, 9], target: [-0.3, 1.98, -10], fov: 45, label: "Into the forest" },
    river: { position: [1, 1.6, -12], target: [-0.1, 1.9, 7], fov: 45, label: "The river behind them" },
  },
})

// The three of them look in under the trees as the scene opens, and walk in as it tells of their tracks. They end where
// the rules have them, so `from` is only where the walk begins.
const WHEN = "their tracks vanish into the moss"
const went: Record<string, { from: P2; at: P2 }> = {
  lyra: { from: [-0.35, 3], at: [0.3, -6.2] },
  poppen: { from: [0.4, 4.4], at: [1.1, -4.9] },
  thalbern: { from: [-1.5, 4.2], at: [-0.5, -4.7] },
}
const end = JSON.parse(readFileSync(`${STAGINGS}/the-end.json`, "utf8")) as { cast: { id: string }[] }
save(`${STAGINGS}/the-end.json`, {
  ...end,
  set: "realm-of-myr/valkarr-riverside",
  cast: end.cast.map((c) => ({ ...c, at: went[c.id].at, facing: [1.7, -16] })),
  shot: "onward",
  opening: { from: "onward", to: "onward", hold: 2500 },
  walks: end.cast.map((c) => ({ cast: c.id, when: WHEN, from: went[c.id].from, pace: "stroll" })),
})
console.log("Wrote the Valkarr riverside and its staging.")
