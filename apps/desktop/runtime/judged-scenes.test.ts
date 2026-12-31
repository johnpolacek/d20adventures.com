import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { isJudged } from "@d20/gm-core/services/scene-judge-service"
import { needsBoat, sceneConditionRefs } from "@d20/gm-core/story/judged"
import { encounterFloor } from "./floor"
import type { Packs } from "./game"

// The judged encounters as they are built and played (plans/judged-encounters.md). The compiler checks the words. Only
// the set can say whether there is a boat to be aboard, and a scene that asks that with none would play unjudged.

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
const judged = Object.values(packs).flatMap((pack) => Object.values(pack.artifacts.encounters).filter((encounter) => encounter.judge))

test("every judged encounter is played on a floor that can answer what it asks", async () => {
  for (const encounter of judged) {
    const floor = await encounterFloor(encounter.id)
    assert.ok(isJudged(encounter, floor), `${encounter.id} asks who is aboard, and its set has no boat`)
    if (needsBoat(encounter.judge!)) assert.ok(floor?.water?.length, `${encounter.id} has a boat and no water`)
  }
})

test("Covert Cargo's eight scenes with a choice to judge are judged, and no other adventure is", () => {
  assert.deepEqual(
    judged.map((encounter) => `${encounter.adventureId}/${encounter.id}`).sort(),
    ["battle-on-the-boat", "overboard", "the-crate", "the-disturbance", "the-escape", "the-fake", "the-shipment", "the-transaction"].map((id) => `covert-cargo/${id}`)
  )
})

test("nothing a judged encounter waits on is out of reach", () => {
  for (const { id, judge } of judged) {
    const { sets = [], ways } = judge!
    const asked = new Set(judge!.questions.map((question) => question.id))
    for (const { when } of [...ways, ...sets]) for (const ref of sceneConditionRefs(when).judged) assert.ok(asked.has(ref.id), `${id} waits on ${ref.id}`)
  }
})
