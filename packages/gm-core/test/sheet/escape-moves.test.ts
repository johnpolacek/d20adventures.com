import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { GmPorts } from "../../src/ports"
import { createAdventureRollResultService } from "../../src/services/adventure-roll-result-service"
import { createNpcTurnBranchService } from "../../src/services/npc-turn-branch-service"
import { createRollRequirementService } from "../../src/services/roll-requirement-service"
import type { EncounterFloor } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import type { TurnCharacter } from "../../src/types/adventure"

// Worked out by hand from SRD 5.2.1. Grappled: Speed 0, and the grappled creature "can take an action to make a
// Strength (Athletics) or Dexterity (Acrobatics) check against the grapple's escape DC, ending the condition on
// itself on a success". Escaping is the action, and the movement of the turn is still the hero's, as BG3 runs it.
// Opportunity Attacks: a creature may strike one who leaves its reach. Unarmed Strike, Grapple: the escape DC is 8 plus
// the grappler's Strength modifier and Proficiency Bonus. A Bandit has Strength 11 (+0) and Proficiency Bonus +2: DC 10.
// Thalbern is a level 1 human Ranger, Speed 30, Strength +1, proficient in Athletics: +3.

const sheet = (JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json", import.meta.url), "utf8")) as { sheet: Sheet })
  .sheet
// An open floor with a stand of trees 40 feet east.
const floor: EncounterFloor = { solids: [], doors: [], places: [{ id: "trees", label: "Trees", at: { x: 40, y: 0 } }], cast: [], party: [], spare: [] }
const held = [{ id: "grappled" as const, source: "bandit" }]
const thalbern = { id: "thalbern", name: "Thalbern", type: "pc" as const, sheet, hitPoints: 11, position: { x: 0, y: 0 }, conditions: held }
const bandit = { id: "bandit", name: "Bandit", type: "npc" as const, statBlock: "bandit", hitPoints: 11, position: { x: -5, y: 0 } }
// The read of "Thalbern twists out of the bandit's grip and runs for the trees".
const breaksFree = {
  check: "athletics",
  difficulty: "medium",
  moveTo: "trees",
  harm: [{ on: "success", target: "thalbern", kind: "end-condition", condition: "grappled" }],
}
const read = async (hero: typeof thalbern, pick: Record<string, unknown> = breaksFree) => {
  const ports = { llm: { generateObject: async () => ({ object: pick }) } } as never
  return createRollRequirementService(ports).readAction("Thalbern twists out of the bandit's grip and runs for the trees.", hero as never, {
    present: [hero, bandit] as never,
    floor,
  })
}

test("a grappled hero makes no move before the escape, and the move their words ask for waits on the check", async () => {
  const reading = await read(thalbern)
  assert.equal(reading.move, undefined)
  assert.ok(reading.roll && "check" in reading.roll)
  assert.deepEqual([reading.roll.rollType, reading.roll.difficulty], ["Escape (Athletics)", 10])
  // Free, he walks his full Speed toward the trees: 30 of the 40 feet.
  const free = reading.roll.free
  assert.ok(free)
  assert.deepEqual([Math.round(free.move.feet), Math.round(free.move.at.x), Math.round(free.move.at.y)], [30, 30, 0])
  assert.equal(free.disengaged, undefined)
})

test("an escape with no move asked for, a hero not held, and one held by two, carry no move for after", async () => {
  const { moveTo: _, ...staying } = breaksFree
  const still = await read(thalbern, staying)
  assert.ok(still.roll && "check" in still.roll)
  assert.equal(still.roll.free, undefined)
  // Not grappled, the move is made before the action, as any move is.
  const loose = await read({ ...thalbern, conditions: [] })
  assert.equal(Math.round(loose.move?.feet ?? 0), 30)
  assert.ok(loose.roll && "check" in loose.roll)
  assert.equal(loose.roll.free, undefined)
  // Held by the bandit and by another, breaking the bandit's grip still leaves his Speed 0.
  const twice = await read({ ...thalbern, conditions: [...held, { id: "grappled", source: "thug" }] as never })
  assert.ok(twice.roll && "check" in twice.roll)
  assert.equal(twice.roll.free, undefined)
})

// SRD 5.2.1, Ensnaring Strike: "The target or a creature within reach of it can take an action to make a Strength
// (Athletics) check against your spell save DC." Thalbern's is 8 + 2 + Wisdom +1 = 11, whatever the read says.
test("tearing free of a spell's hold is Athletics against its caster's spell save DC, for the one held or a friend beside them", async () => {
  const vined = { ...bandit, conditions: [{ id: "restrained" as const, source: "thalbern", spell: "ensnaring-strike" }] }
  const friend = { id: "thug", name: "Thug", type: "npc" as const, statBlock: "bandit", hitPoints: 11, position: { x: -10, y: 0 } }
  const tear = async (actor: typeof bandit, pick: Record<string, unknown> = {}) => {
    const object = { check: "acrobatics", difficulty: "easy", harm: [{ on: "success", target: "bandit", kind: "end-condition", condition: "restrained" }], ...pick }
    const ports = { llm: { generateObject: async () => ({ object }) } } as never
    const { roll } = await createRollRequirementService(ports).readAction("Tears at the vines.", actor as never, { present: [{ ...thalbern, conditions: [] }, vined, friend] as never, floor })
    assert.ok(roll && "check" in roll)
    return [roll.rollType, roll.difficulty]
  }
  assert.deepEqual(await tear(vined), ["Escape (Athletics)", 11])
  assert.deepEqual(await tear(friend), ["Escape (Athletics)", 11])
  // Too far off to reach the vines, the friend's check is the read's own.
  assert.equal((await tear({ ...friend, position: { x: -30, y: 0 } }))[0], "Acrobatics")
})

test("an NPC caught in vines earlier in the round is hurt as its turn starts, before it tears free", async () => {
  const npc = { ...bandit, conditions: [{ id: "restrained", source: "thalbern", spell: "ensnaring-strike" }], spellEffects: [{ spell: "ensnaring-strike", by: "thalbern", amount: 1 }] }
  const caster = { ...thalbern, conditions: [], concentration: { spell: "ensnaring-strike" } }
  const object = { check: "athletics", difficulty: "easy", harm: [{ on: "success", target: "bandit", kind: "end-condition", condition: "restrained" }], beats: [{ kind: "action", who: "bandit", text: "The bandit strains at the vines." }] }
  const ports = { content: { floor: async () => floor }, llm: { generateObject: async () => ({ object }) } } as unknown as GmPorts
  const act = (hitPoints: number, story: object[]) =>
    createNpcTurnBranchService(ports).resolveNpcTurnRollOrDirectBranch({
      turn: { _id: "t", encounterId: "x", order: 1, story, characters: [caster, { ...npc, hitPoints }] },
      npc: { ...npc, hitPoints },
      actionResult: { actionSummary: "The bandit tears at the vines.", actionType: "other", beats: [] },
      npcActionContext: { contextString: "", npcDetails: "", playerCharacters: [] },
      scene: { cast: [{ id: "bandit", name: "Bandit", type: "npc" }, { id: "thalbern", name: "Thalbern", type: "pc" }], places: [] },
    } as never)
  const cast = { kind: "feature", by: { step: "roll", character: "thalbern" }, character: "thalbern", name: "Ensnaring Strike", spell: "ensnaring-strike", target: "bandit", text: "Thalbern casts Ensnaring Strike on Bandit." }
  const left = (result: Awaited<ReturnType<typeof act>>) => result.updatedCharacters.find((character) => character.id === "bandit")?.hitPoints ?? 0
  const caught = await act(11, [cast])
  assert.ok(left(caught) < 11)
  const told = caught.beatsToAppend.map((beat) => ("text" in beat && beat.text.includes("tears at") ? "burn" : beat.kind === "roll" ? "roll" : "other"))
  assert.ok(told.indexOf("burn") >= 0 && told.indexOf("burn") < told.indexOf("roll"))
  assert.equal(caught.rollInfo?.difficulty, 11)
  // Caught in an earlier round, the burn of this turn fell as that round ended.
  assert.equal(left(await act(11, [])), 11)
  // At 1 hit point the vines drop it, and it does nothing more.
  const dropped = await act(1, [cast])
  assert.deepEqual([left(dropped), dropped.rollInfo], [0, undefined])
})

const resolve = async (d20: number) => {
  const reading = await read(thalbern)
  const character = { ...thalbern, isComplete: false, hasReplied: true, rollRequired: reading.roll } as unknown as TurnCharacter & { rollRequired: never }
  const ports = { llm: { generateObject: async () => ({ object: { beats: [] } }) }, content: { floor: async () => floor }, sleep: async () => {} } as unknown as GmPorts
  const random = Math.random
  // The Bandit's Opportunity Attack throws a 1, a miss.
  Math.random = () => 0
  try {
    return await createAdventureRollResultService(ports).resolvePlayerRollNarrativeAndCharacters({
      turn: { _id: "turn", encounterId: "here", title: "Here", story: [], characters: [character, bandit as unknown as TurnCharacter], adventureId: "adventure" },
      character,
      characterId: "thalbern",
      dice: [d20],
      encounterInstructions: "",
    })
  } finally {
    Math.random = random
  }
}

test("a hero who breaks free makes the move after, and the grappler may strike as they leave his reach", async () => {
  // 15 and +3 is 18 against DC 10.
  const done = await resolve(15)
  const after = done.characters.find((character) => character.id === "thalbern") as TurnCharacter
  assert.equal(after.conditions?.length ?? 0, 0)
  assert.deepEqual([Math.round(after.position?.x ?? 0), Math.round(after.position?.y ?? 0)], [30, 0])
  const told = done.story.map((beat) => [beat.kind, "name" in beat ? beat.name : undefined])
  const roll = told.findIndex(([kind]) => kind === "roll")
  const move = told.findIndex(([kind]) => kind === "move")
  const struck = told.findIndex(([, name]) => name === "Opportunity Attack")
  // The check comes first, then the Bandit strikes as Thalbern leaves his reach, and Thalbern walks on.
  assert.ok(roll >= 0 && struck > roll && move > roll, JSON.stringify(told))
})

test("a hero who fails to break free stays where they are, still held", async () => {
  // 2 and +3 is 5 against DC 10.
  const done = await resolve(2)
  const after = done.characters.find((character) => character.id === "thalbern") as TurnCharacter
  assert.deepEqual(after.conditions, held)
  assert.deepEqual(after.position, { x: 0, y: 0 })
  assert.equal(
    done.story.some((beat) => beat.kind === "move"),
    false
  )
})
