// The Forgotten Temple as Opus 5.6 builds it: white marble oaks carrying a vault of painted heavens, alabaster lit from
// behind, and an altar ringed with silver runes. The pictures it answers to are the adventure's own. It keeps the set's
// marks, solids and cameras, and the constellations are the ones the set first laid out. Shapes:
// packages/stage/src/builders/temple.ts. Materials, light and air: temple-look.ts.
import { interiorLighting } from "@d20/stage/interior-lighting"
import { reserveProp } from "../kordavos-props"
import type { LookSet } from "../play"
import { named, own, place } from "./high-road"
import type { Made } from "./made"
import { DAY, TEMPLE_MATERIALS } from "./temple-look"

type P3 = [number, number, number]
type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const COLD = "#a9c9ea"
const ROOM = {
  box: [-9, -0.3, -30, 9, 18, 0.2],
  // No flat light of any kind. With the sun, three spots, five lamps and the bounce that makes ten, the most a room may have.
  ambient: 0,
  fill: 0,
  exposure: 1.05,
  ...interiorLighting({
    fixtures: [
      // The stars, straight down through the boughs onto the altar and its steps.
      { kind: "overhead", at: [0.3, 16.9, -14.6], target: [0, 0.9, -17.9], color: "#c3dcff", intensity: 115, distance: 30, angle: 14, shadowIntensity: 1 },
      // The great window, down the length of the hall, with every trunk's shadow running toward the door.
      { kind: "overhead", at: [0, 13.4, -28.4], target: [0, 0, -9], color: COLD, intensity: 120, distance: 44, angle: 54, shadowIntensity: 0.9 },
      // What the bright floor throws back, up into the boughs and the painted vault.
      { kind: "overhead", at: [-2.2, 5.4, -12.6], target: [2.4, 15.6, -14.4], color: "#a9c6e4", intensity: 34, distance: 28, angle: 80, shadowIntensity: 0.6 },
    ],
    lights: [
      // The silver runes round the altar, cold at the backs of whoever stands before it.
      { at: [0, 1.7, -16.2], color: "#8fc4ff", intensity: 11, distance: 9.5, decay: 1.4 },
      // The party's own light, by the door.
      { at: [0.6, 3.3, -2.2], color: "#ffb676", intensity: 11, distance: 10.5, decay: 1.3 },
      // The painted heavens, faint on the boughs under them.
      { at: [0, 14.2, -8], color: "#e2cfa4", intensity: 7, distance: 17, decay: 1.2 },
      { at: [0, 14.2, -20], color: "#e2cfa4", intensity: 7, distance: 17, decay: 1.2 },
      // Over the middle of the nave, so that faces read on both sides of a fight.
      { at: [0.8, 3.6, -11], color: "#c9d8ea", intensity: 6, distance: 10, decay: 1.3 },
    ],
    bounce: 0.4,
  }),
}

const PILLARS = 8
// How high a trunk stands before its boughs leave it, which is what the rules read for cover. The set marks each pillar solid
// by a thin slab sunk under the floor, which says where it stands and not how high.
const TRUNK = 7
function dressTemple(set: LookSet) {
  const make = (type: string, id: string, more: Spec = {}) => ({ type, id, ...more }) as unknown as Part
  const parts = named(set)
  const of = (type: string, material: string) => parts.filter((p) => p.type === type && p.material === material)
  const near = (p: unknown) => (p as number[]).map((n) => Math.round(n * 100) / 100) as P3
  const bright = of("sphere", "starBright").map((p) => near(p.at))
  const lines = of("beam", "starLine").map((p) => [near(p.from), near(p.to)])
  let oaks = 0
  const out = parts.flatMap((part): Part[] => {
    const at = part.at as number[] | undefined
    if (part.type === "vault") return [make("tplHeaven", part.id!, { at: part.at, bright, lines })]
    if (part.type === "mist") return []
    if (part.type === "cylinder" && at && Math.abs(at[0]) > 5) { oaks++; return [make("tplOak", part.id!, { at, x: at[0], z: at[2] })] }
    if (part.type === "box" && part.solid && at && at[1] === 0.66) return [make("woodHeld", part.id!, { ...place(part), as: own(part) }), make("tplAltar", "altar", { at: [0, 0, at[2]] })]
    // The bare ground, dark now, shows only in the joints.
    if (part.type === "box" && at && at[1] === -0.3) return [{ ...part, material: "tplCut" } as Part]
    if (part.type === "box" && part.solid && at && at[1] === -0.4) return [make("woodHeld", part.id!, { at: [at[0], 0, at[2]], as: { ...own(part), size: [(part.size as P3)[0], TRUNK, (part.size as P3)[2]] } })]
    if (part.type === "wall" || part.solid) return [make("woodHeld", part.id!, { ...place(part), as: own(part) })]
    return []
  })
  if (oaks !== PILLARS) throw new Error(`The temple has ${oaks} pillars`)
  out.push(make("tplFloor", "slabs"), make("tplWalls", "walls"), make("tplEnd", "window-wall"), make("tplFront", "door-wall"), make("tplShell", "shell"), make("tplShafts", "shafts", { way: DAY.map((n) => -n) }))
  set.objects = out
  set.rooms = [structuredClone(ROOM)] as unknown as LookSet["rooms"]
  const air = set as unknown as { life?: Record<string, Spec> }
  if (air.life) air.life = { ...air.life, dust: { ...air.life.dust, count: 260, color: "#8ca4cc" } }
  const laid = JSON.stringify(out)
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => name in TEMPLE_MATERIALS || laid.includes(`"${name}"`)))
}
// Whoever came by the priest's stair can look back at the door. The Key laid on the altar has a stand-in until its model is in.
const visitTemple: Made["visit"] = (set, staging, changes) => {
  if (changes.includes("priest-stair")) {
    const view = set as unknown as { shots: Spec }
    view.shots = { ...view.shots, landing: { position: [0.12, 1.46, -1.93], target: [0, 1.16, 3.6], fov: 59, label: "The landing" } }
  }
  if (staging.endsWith("/final-confrontation") && changes.includes("key-on-altar")) {
    const first = set.objects.length
    const rod = (from: P3, to: P3, radius: number) => ({ type: "beam", material: "tplSilver", from, to, radius, segments: 9 }) as unknown as Part
    set.objects.push(
      { type: "torus", material: "tplSilver", at: [0, 1.82, -17.58], radius: 0.061, tube: 0.014, pitch: 90, segments: 48 } as unknown as Part,
      rod([0.05, 1.82, -17.58], [0.3, 1.82, -17.58], 0.014),
      rod([0.27, 1.82, -17.58], [0.27, 1.82, -17.51], 0.018)
    )
    reserveProp(set, first, "key-of-ilmarin")
  }
}
export const TEMPLE_OF_OAKS: Made = { dress: dressTemple, visit: visitTemple }
