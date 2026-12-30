import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { dropInEncounter, dropInFlags, dropInSchema } from "../runtime/drop-in"
import type { Packs } from "../runtime/game"
import { type Drop, dropSpec, playSize } from "./drop-spec"
import { loadPack } from "./scene-judge"
import { SKIRMISHES } from "./skirmish"

// As pnpm drop builds them: the adventures, and the skirmishes beside them.
const packs: Packs = { ...JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8")), [SKIRMISHES]: loadPack(SKIRMISHES) }
const drops: Record<string, Drop> = JSON.parse(readFileSync(new URL("./drops.json", import.meta.url), "utf8"))

test("a drop finds its adventure and its heroes by first name", () => {
  const spec = dropSpec(packs, { encounter: "the-beast-escapes", party: ["thalbern", "Lyra", "poppen"], ai: ["lyra"] })
  assert.deepEqual(spec, { adventure: "welcome-to-kordavos", party: ["thalbern", "1749159962941", "1749307435667"], ai: ["1749159962941"], dropIn: { encounter: "the-beast-escapes" } })
  assert.throws(() => dropSpec(packs, { encounter: "nowhere" }), /No adventure/)
  assert.throws(() => dropSpec(packs, { encounter: "the-beast-escapes", party: ["gandalf"] }), /No hero called/)
  assert.throws(() => dropSpec(packs, { encounter: "the-beast-escapes", party: ["thalbern"], ai: ["lyra"] }), /not in the party/)
})

test("every named drop is one the game takes", () => {
  for (const drop of Object.values(drops)) {
    const { adventure, dropIn } = dropSpec(packs, drop)
    const parsed = dropInSchema.parse(dropIn)
    dropInEncounter(packs[adventure].artifacts, parsed)
    dropInFlags(packs[adventure].artifacts, undefined, parsed)
  }
})

test("an AI player takes every hero the game's own companions do not", () => {
  const temple = (ai: string[]) => playSize(packs, dropSpec(packs, { ...drops["temple-skirmish"], ai }), 3)
  assert.equal(temple([]).replies, 12)
  assert.equal(temple(["branka", "thalbern", "poppen"]).replies, 3)
  assert.equal(temple(["branka", "lyra", "thalbern", "poppen"]).replies, 0)
  // Who plays a hero does not change what the round costs.
  assert.equal(temple([]).calls, temple(["branka"]).calls)
})
