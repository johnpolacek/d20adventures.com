// Writes The Dust Settles for Welcome to Kordavos: the truce talks at the reading table of
// the Old Grand Library, on the library's own set. Bishop Nicolai presides; Seraphina Valtor and Lady Astrid sit across
// from each other; Sister Danica stands by. The party watches from under the dome.
//
//   pnpm exec tsx scripts/stage-sets/library-talks.ts && pnpm stage:check

import { readFileSync, writeFileSync } from "node:fs"
import type { Obj, V2 } from "./kits/street"

const STAGINGS = "packages/stage/src/stagings/welcome-to-kordavos"
const ART = "/stage/fixtures/welcome-to-kordavos"
const festival = JSON.parse(readFileSync(`${STAGINGS}/the-harvest-festival.json`, "utf8"))
const art = (name: string) => ({ front: `${ART}/${name}-front.webp`, back: `${ART}/${name}-back.webp`, portrait: `${ART}/${name}-portrait.jpg` })
const member = (id: string, name: string, role: string, height: number, file: string, at: V2, facing: V2) => ({ id, name, role, height, art: art(file), at, facing })
// The reading table runs lengthwise at x -1.8; the talks sit at its north half, the walk side and the wall side.
const TABLE: V2 = [-1.8, 5.2]
const WATCH: [string, V2][] = [
  ["branka-stoneveil", [0.2, 2.6]],
  ["cassia-verane", [1.1, 2.2]],
  ["yeva-softstep", [0.6, 3.4]],
  ["milos-radan", [1.6, 3.0]],
]
const staging = {
  format: "d20.stage.staging",
  version: 1,
  id: "welcome-to-kordavos/the-dust-settles",
  set: "realm-of-myr/old-grand-library",
  cast: [
    ...WATCH.map(([id, at]) => ({ ...festival.cast.find((c: Obj) => c.id === id), at, facing: TABLE })),
    member("bishop-nicolai", "Bishop Nicolai", "Bishop of the Church of Valkara", 1.82, "bishop-nicolai", [-0.85, 5.6], [-1.8, 5.6]),
    member("seraphina-valtor", "Seraphina Valtor", "Head of the Valtor clan", 1.7, "seraphina", [-2.65, 4.5], [-0.85, 4.5]),
    member("astrid-blackthorn", "Lady Astrid Blackthorn", "Head of House Blackthorn", 1.78, "astrid-blackthorn", [-0.85, 4.5], [-2.65, 4.5]),
    member("sister-danica", "Sister Danica", "Wayfinder of the Church", 1.68, "sister-danica", [-1.0, 6.6], [-1.8, 5.6]),
  ],
  shots: {
    talks: { subjects: ["bishop-nicolai", "seraphina-valtor", "astrid-blackthorn"], offset: [2.6, 1.8, -1.4], target: [-0.6, 1.2, 0.2], relative: "world", fov: 50, label: "The talks" },
    bishop: { subject: "bishop-nicolai", distance: 2.2, angle: 0, height: 1.7, lookHeight: 1.65, fov: 44, label: "Bishop Nicolai" },
    party: { subjects: WATCH.map(([id]) => id), offset: [1.6, 1.8, -3.6], target: [0, 1.2, 0], relative: "world", fov: 54, label: "Party" },
  },
  shot: "talks",
}
writeFileSync(`${STAGINGS}/the-dust-settles.json`, `${JSON.stringify(staging, null, 2)}\n`)
console.log("wrote the-dust-settles")
