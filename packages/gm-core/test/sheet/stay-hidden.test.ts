import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { GmPorts } from "../../src/ports"
import { createRollRequirementService } from "../../src/services/roll-requirement-service"
import { printedDcs } from "../../src/sheet/check"
import { type EncounterFloor, floorFromMetres, type FloorPlanInMetres } from "../../src/sheet/placement"
import { npcStory } from "../../src/story/render"
import type { StoryBeat } from "../../src/story/beats"
import type { TurnCharacter } from "../../src/types/adventure"

// Poppen watches the pier from the brush and nobody has seen him. Saying he hides, when he goes nowhere, is the same as
// doing nothing.
const json = (path: string) => JSON.parse(readFileSync(new URL(`../../../../${path}`, import.meta.url), "utf8"))
const floor: EncounterFloor = floorFromMetres({ ...json("packages/stage/src/plans/sets/realm-of-myr-mordava-river-pier.json"), ...json("packages/stage/src/plans/encounters/battle-on-the-boat.json") } as FloorPlanInMetres)
const sheet = json("content/settings/realm-of-myr/adventures/covert-cargo/characters/1749307435667.json").sheet
const place = floor.places[0]
const poppen = (conditions: { id: string; dc?: number }[], at = place.at) => ({ id: "poppen", name: "Poppen", type: "pc", sheet, hitPoints: 10, healthPercent: 100, position: at, conditions }) as unknown as TurnCharacter
const reads = async (pick: object, hero: TurnCharacter) => {
  const ports = { llm: { generateObject: async () => ({ object: { fight: false, ...pick } }), generateText: async () => ({ text: "" }) } } as unknown as GmPorts
  return createRollRequirementService(ports).readAction("Poppen hides.", hero as never, { present: [hero], floor, encounterMode: "exploration", lighting: "dim" })
}

test("one already hidden who hides and goes nowhere rolls nothing and stays put", async () => {
  for (const conditions of [[{ id: "invisible" }], [{ id: "invisible", dc: 17 }]]) {
    for (const pick of [{ check: "hide" }, { check: "hide", moveTo: place.id }, { check: "none" }]) {
      const read = await reads(pick, poppen(conditions))
      assert.deepEqual([read.roll, read.move], [null, undefined], JSON.stringify([conditions, pick]))
    }
  }
})

test("one not hidden rolls to hide, and one the scene opened on as hidden rolls as he moves", async () => {
  assert.equal((await reads({ check: "hide" }, poppen([]))).roll?.rollType, "Hide (Stealth)")
  const far = floor.places.find((other) => Math.hypot(other.at.x - place.at.x, other.at.y - place.at.y) > 15)!
  assert.equal((await reads({ check: "hide", moveTo: far.id }, poppen([{ id: "invisible" }]))).roll?.rollType, "Hide (Stealth)")
  assert.equal((await reads({ check: "hide", moveTo: far.id }, poppen([{ id: "invisible", dc: 17 }]))).roll, null)
})

test("an NPC does not read how well a hero hid", () => {
  const beat = { kind: "roll", by: { step: "reply", character: "poppen" }, character: "poppen", name: "Poppen", check: "Hide (Stealth)", natural: 4, total: 11, dc: 15, success: false } as StoryBeat
  assert.deepEqual(npcStory([beat], "silas", {}), [])
  assert.equal(npcStory([beat], "poppen", {}).length, 1)
  const still = { kind: "feature", by: { step: "reply", character: "poppen" }, character: "poppen", name: "Still Hidden", text: "Poppen goes on unseen: the Stealth roll of 17 still holds." } as StoryBeat
  assert.deepEqual([npcStory([still], "silas", {}).length, npcStory([still], "poppen", {}).length], [0, 1])
})

test("going unseen is the Hide at the scene's own difficulty, and one quiet act is a Stealth check alone", async () => {
  const sneak = (await reads({ check: "stealth", unseen: true, difficulty: "easy" }, poppen([]))).roll as { rollType: string; difficulty: number; stakes?: { kind: string; condition?: string; on?: string }[] }
  assert.deepEqual([sneak.rollType, sneak.difficulty], ["Hide (Stealth)", 10])
  assert.ok(sneak.stakes?.some((stake) => stake.kind === "condition" && stake.condition === "invisible"), JSON.stringify(sneak.stakes))
  const act = (await reads({ check: "stealth", unseen: false, difficulty: "easy" }, poppen([]))).roll as { rollType: string; stakes?: unknown[] }
  assert.notEqual(act.rollType, "Hide (Stealth)")
  assert.ok(!JSON.stringify(act.stakes ?? []).includes("invisible"))
})

test("a Stealth roll that holds is not rolled again until a harder place asks for more", async () => {
  const sneaks = (difficulty: string, dc?: number) => reads({ check: "stealth", unseen: true, difficulty }, poppen([dc ? { id: "invisible", dc } : { id: "invisible" }]))
  const held = await sneaks("medium", 17)
  assert.deepEqual([held.roll, held.ruling?.name, held.ruling?.text], [null, "Still Hidden", "Poppen goes on unseen: the Stealth roll of 17 still holds."])
  assert.equal((await sneaks("hard", 17)).roll?.difficulty, 20)
  // One the scene opened on as hidden has rolled nothing yet.
  assert.equal((await sneaks("medium")).roll?.rollType, "Hide (Stealth)")
})

test("coming out of hiding is read, and only from one who is hidden", async () => {
  assert.equal((await reads({ check: "none", shows: true }, poppen([{ id: "invisible", dc: 17 }]))).shown, true)
  assert.equal((await reads({ check: "none", shows: true }, poppen([]))).shown, undefined)
})

// The notes of Covert Cargo ask for a DC 12 that the named difficulties cannot give, so it was rolled at 10.
test("a DC the notes print is rolled as written, and no other can be picked", async () => {
  const notes = "Bringing it in takes a Strength (Athletics) check, DC 12. **Sneak:** Slip by (Stealth DC 13). Talk them round: DC 15 or 20 without an offer."
  let menu: string[] | undefined
  const picks = async (pick: object, encounterInstructions = notes) => {
    const ports = {
      llm: {
        generateObject: async ({ schema }: { schema: { shape: Record<string, { unwrap(): { options: string[] } }> } }) => {
          menu = schema.shape.dc?.unwrap().options
          return { object: { fight: false, ...pick } }
        },
        generateText: async () => ({ text: "" }),
      },
    } as unknown as GmPorts
    const hero = poppen([])
    return (await createRollRequirementService(ports).readAction("Poppen acts.", hero as never, { present: [hero], floor, encounterMode: "exploration", lighting: "dim", encounterInstructions })).roll?.difficulty
  }
  assert.equal(await picks({ check: "athletics", dc: "12" }), 12)
  assert.deepEqual(menu, ["12", "13", "15", "20"])
  assert.equal(await picks({ check: "athletics", dc: "12", difficulty: "medium" }), 12, "the notes come before the name")
  assert.equal(await picks({ check: "athletics", difficulty: "medium" }), 15, "a task they print none for")
  assert.equal(await picks({ check: "athletics", dc: "14", difficulty: "easy" }), 10, "one they do not hold")
  assert.equal(await picks({ check: "stealth", unseen: true, dc: "13" }), 13)
  assert.equal(await picks({ check: "hide", dc: "13" }), 13)
  assert.equal(await picks({ check: "hide" }), 15, "the Hide action's own")
  assert.equal(await picks({ check: "athletics", difficulty: "easy" }, "Nobody is here."), 10)
  assert.equal(menu, undefined)
})

test("the DCs of a scene's notes are read in every way they are written", () => {
  assert.deepEqual(printedDcs("DC 14, `Stealth DC 16`, DC of 11, DCs 12/13, lowers the DC to 9, a DC 15 save. Armor Class 18, 20 gold, DC 99."), [9, 11, 12, 13, 14, 15, 16])
  assert.deepEqual(printedDcs(""), [])
})
