import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { isJudged } from "@d20/gm-core/services/scene-judge-service"
import { type JudgedAnswers, needsBoat, sceneConditionRefs, type SceneRecord, wayTaken } from "@d20/gm-core/story/judged"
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

const LYRA = "1749159962941"
const REINHARD = "npcs-1749163978757"
const SILAS = "npcs-1749181492795"
/** The way a scene takes on what is told here: who is aboard and out of the fight, the flags set, and the judge's answers. */
function wayOf(id: string, told: { aboard?: string[]; out?: string[]; charmed?: string[]; flags?: Record<string, boolean>; answers?: JudgedAnswers }) {
  const { aboard = [], out = [], charmed = [], flags = {}, answers = {} } = told
  const record: SceneRecord = {
    worldState: { flags },
    round: 1,
    out: (who) => out.includes(who),
    attacked: () => false,
    aboard: (who) => aboard.includes(who),
    inWater: () => false,
    has: (who, condition) => condition === "charmed" && charmed.includes(who),
  }
  return wayTaken(judged.find((encounter) => encounter.id === id)!.judge!.ways, record, answers, true).way
}

test("on the drifting tug, a man left behind is as beaten as one who is down", () => {
  const fight = (told: Parameters<typeof wayOf>[1]) => wayOf("battle-on-the-boat", told)
  const adrift = { "cargo.adrift": true }
  assert.equal(fight({ aboard: ["heroes", LYRA], out: [SILAS], flags: adrift }), "the-crate")
  assert.equal(fight({ aboard: ["heroes", LYRA], flags: adrift }), "the-crate")
  assert.equal(fight({ aboard: ["heroes", LYRA, REINHARD], out: [SILAS], flags: adrift }), undefined, "he is still fighting")
  assert.equal(fight({ aboard: ["heroes", LYRA], out: [SILAS] }), undefined, "still moored, so he can come back aboard")
  assert.equal(fight({ aboard: [], out: [SILAS], flags: adrift }), undefined, "nobody holds the boat")
  assert.equal(fight({ aboard: ["heroes"], out: [SILAS, REINHARD] }), "the-crate")
})

test("once Silas refuses and no hero is aboard, the tug leaves without them", () => {
  const refused = { answers: { silasDecides: "refuse" } }
  assert.equal(wayOf("the-fake", refused), "the-escape")
  assert.equal(wayOf("the-fake", { ...refused, aboard: ["heroes", LYRA] }), "battle-on-the-boat")
  assert.equal(wayOf("the-fake", { ...refused, aboard: ["heroes", LYRA], charmed: [SILAS] }), undefined, "he spares her, and she has not left")
  assert.equal(wayOf("the-fake", { ...refused, charmed: [SILAS] }), "the-escape")
})

test("nothing a judged encounter waits on is out of reach", () => {
  for (const { id, judge } of judged) {
    const { sets = [], ways } = judge!
    const asked = new Set(judge!.questions.map((question) => question.id))
    for (const { when } of [...ways, ...sets]) for (const ref of sceneConditionRefs(when).judged) assert.ok(asked.has(ref.id), `${id} waits on ${ref.id}`)
  }
})
