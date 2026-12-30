import assert from "node:assert/strict"
import { test } from "node:test"
import type { GmPorts } from "../../src/ports"
import { createAdventureRollResultService } from "../../src/services/adventure-roll-result-service"
import { heroMove, heroMoveAfter } from "../../src/services/hero-move"
import { createRollRequirementService } from "../../src/services/roll-requirement-service"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { deriveSheet } from "../../src/sheet/derive"
import { raisedTo } from "../../src/sheet/milestone"
import { mayHide, moveBudget, takeMove } from "../../src/sheet/moves"
import type { EncounterFloor } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { withSlot } from "../../src/sheet/turn-slot"
import type { TurnCharacter } from "../../src/types/adventure"

const openFloor: EncounterFloor = {
  solids: [],
  doors: [],
  places: [
    { id: "crate", label: "Crate", at: { x: 0, y: 0 } },
    { id: "gate", label: "Gate", at: { x: 30, y: 0 } },
  ],
  cast: [],
  party: [],
  spare: [],
  water: [],
}

const makeHero = (at: { x: number; y: number }): TurnCharacter & { type: "pc"; sheet: Sheet } => {
  const pick = { class: "fighter", species: "human", background: "soldier" } as unknown as CreationPick
  const built = createSheet(pick, autoCreate(pick))
  if ("problems" in built) assert.fail(built.problems.join("; "))
  return {
    id: "branka",
    name: "Branka",
    type: "pc",
    controlledBy: "player",
    isComplete: false,
    hitPoints: 12,
    healthPercent: 100,
    position: at,
    sheet: { ...built.sheet, weapons: ["longsword"] },
  } as unknown as TurnCharacter & { type: "pc"; sheet: Sheet }
}

const banditAt = (at: { x: number; y: number }, hp = 11): TurnCharacter =>
  ({
    id: "bandit",
    name: "Bandit",
    type: "npc",
    statBlock: "bandit",
    side: "foe",
    hitPoints: hp,
    healthPercent: Math.round((hp / 11) * 100),
    isComplete: false,
    position: at,
  }) as unknown as TurnCharacter

test("movementUsed deducts from moveBudget and clears when withSlot resets to pending", () => {
  const hero = makeHero({ x: 0, y: 0 })
  assert.equal(moveBudget(hero), 30)
  const partiallyMoved = { ...hero, movementUsed: 15 }
  assert.equal(moveBudget(partiallyMoved), 15)
  assert.equal(moveBudget(partiallyMoved, [], true), 45)
  const reset = withSlot(partiallyMoved, { phase: "pending" })
  assert.equal(reset.movementUsed, undefined)
  assert.equal(moveBudget(reset), 30)
})

test("Move-Attack-Move splits 30-foot Speed across pre-attack approach and post-attack retreat", () => {
  const hero = makeHero({ x: 0, y: 0 })
  const foe = banditAt({ x: 15, y: 0 })

  // Pre-attack move: close 10 feet to reach the bandit at x=15 (stops at x=10).
  const approach = takeMove({ floor: openFloor, mover: hero, others: [foe], close: { target: "bandit", reach: 5 } })
  assert.ok(approach)
  assert.equal(approach.feet, 10)

  const pre = heroMove({ characters: [hero, foe], moverId: "branka", move: approach, by: { step: "reply", character: "branka" } })
  const afterApproach = pre.characters.find((c) => c.id === "branka")!
  assert.equal(afterApproach.movementUsed, 10)
  assert.equal(moveBudget(afterApproach), 20)

  // Post-attack retreat (disengaged): moves back toward the crate at x=0 (10 feet), total movementUsed = 20.
  const post = heroMoveAfter({
    characters: pre.characters,
    moverId: "branka",
    moveAfter: { to: "crate", disengaged: true },
    floor: openFloor,
    by: { step: "roll", character: "branka" },
  })
  const afterRetreat = post.characters.find((c) => c.id === "branka")!
  assert.ok(post.moved)
  assert.equal(post.moved.feet, 10)
  assert.equal(afterRetreat.movementUsed, 20)
  assert.equal(afterRetreat.position?.x, 0)
  assert.equal(post.facts.length, 0) // Disengaged drew no Opportunity Attack.
})

test("Post-attack retreat cannot exceed remaining Speed and triggers Opportunity Attack when not disengaged", () => {
  const hero = { ...makeHero({ x: 10, y: 0 }), movementUsed: 20 } // Only 10 ft left!
  const foe = banditAt({ x: 15, y: 0 })
  const post = heroMoveAfter({
    characters: [hero, foe],
    moverId: "branka",
    moveAfter: { to: "crate" }, // 10 ft away, leaving foe's 5 ft reach
    floor: openFloor,
    by: { step: "roll", character: "branka" },
  })
  assert.ok(post.moved)
  assert.equal(post.moved.feet, 10)
  assert.ok(post.facts.some((f) => f.includes("leaves their reach")))
  assert.ok(
    post.facts.some((f) => /hits Branka for \d+ damage|misses Branka/.test(f)),
    `expected OA outcome (hit/damage or miss) in facts, got: ${JSON.stringify(post.facts)}`
  )
})

test("readAction attaches moveAfter onto roll.after.moveAfter for Move-Attack-Move turns", async () => {
  const hero = makeHero({ x: 0, y: 0 })
  const foe = banditAt({ x: 15, y: 0 })
  const ports = {
    llm: {
      generateObject: async () => ({
        object: { check: "attack", weapon: "longsword", target: "bandit", moveAfterTo: "crate" },
      }),
      generateText: async () => ({ text: "" }),
    },
  } as unknown as GmPorts
  const service = createRollRequirementService(ports)
  const reading = await service.readAction("Branka steps up, strikes the bandit, and backs up to the crate.", hero, {
    encounterInstructions: "A fight.",
    narrativeContext: "Bandit draws a blade.",
    present: [hero, foe],
    floor: openFloor,
    encounterMode: "combat",
  })
  assert.ok(reading.move && reading.move.feet === 10)
  assert.ok(reading.roll && "attack" in reading.roll)
  assert.equal(reading.roll.after?.moveAfter?.to, "crate")
})

test("a click on a place walks the hero there, unless their words keep them where they are", async () => {
  const hero = makeHero({ x: 0, y: 0 })
  const read = async (pick: object) => {
    const ports = { llm: { generateObject: async () => ({ object: { check: "none", ...pick } }), generateText: async () => ({ text: "" }) } } as unknown as GmPorts
    return createRollRequirementService(ports).readAction("Branka stays seated and watches the gate.", hero, {
      encounterInstructions: "A quiet inn.",
      narrativeContext: "The lute plays on.",
      present: [hero],
      floor: openFloor,
      encounterMode: "exploration",
      target: { id: "gate", kind: "place", label: "Gate" },
    })
  }
  assert.ok((await read({})).move)
  assert.equal((await read({ staysPut: true })).move, undefined)
})

// A Rogue of level 2 in the open, a chest-high crate 15 feet off, and a bandit 40 feet the other way.
const crateFloor: EncounterFloor = { ...openFloor, places: [], solids: [{ kind: "circle", x: -15, y: 0, radius: 4, top: 5 }] as EncounterFloor["solids"] }
const makeRogue = (): TurnCharacter & { type: "pc"; sheet: Sheet } => {
  const pick = { class: "rogue", species: "human", background: "criminal" } as unknown as CreationPick
  const built = createSheet(pick, autoCreate(pick))
  if ("problems" in built) assert.fail(built.problems.join("; "))
  const raised = raisedTo({ id: "poppen", name: "Poppen", type: "pc", sheet: { ...built.sheet, weapons: ["shortbow"] }, controlledBy: "ai" as const }, 2)
  return { ...raised, controlledBy: "player", isComplete: false, hitPoints: deriveSheet(raised.sheet as Sheet).hitPointMaximum, healthPercent: 100, position: { x: 0, y: 0 } } as unknown as TurnCharacter & {
    type: "pc"
    sheet: Sheet
  }
}
const readPick = (object: Record<string, unknown>, hero: TurnCharacter & { type: "pc"; sheet: Sheet }, foe: TurnCharacter, floor: EncounterFloor) =>
  createRollRequirementService({ llm: { generateObject: async () => ({ object }), generateText: async () => ({ text: "" }) } } as unknown as GmPorts).readAction("Poppen hides, then shoots the bandit.", hero, {
    encounterInstructions: "A fight.",
    narrativeContext: "Bandit draws a blade.",
    present: [hero, foe],
    floor,
    encounterMode: "combat",
  })

test("a Hide with a Bonus Action goes into cover after the shot, and is rolled from there", async () => {
  const hero = makeRogue()
  const foe = banditAt({ x: 40, y: 0 })
  const reading = await readPick({ check: "attack", weapon: "shortbow", target: "bandit", bonus: "cunning-action-hide" }, hero, foe, crateFloor)
  assert.equal(reading.ruling, undefined)
  assert.equal(reading.move, undefined, "the shot is made from where they stand")
  const required = reading.roll ?? assert.fail("no shot")
  assert.deepEqual([required.after?.hide, required.after?.moveAfter], [true, { hide: true }])

  const acting = { ...hero, bonusActionUsed: true, rollRequired: required } as unknown as TurnCharacter & { rollRequired: never }
  const ports = { llm: { generateObject: async () => ({ object: { beats: [] } }) }, content: { floor: async () => crateFloor }, sleep: async () => {} } as unknown as GmPorts
  const done = await createAdventureRollResultService(ports).resolvePlayerRollNarrativeAndCharacters({
    turn: { _id: "turn", encounterId: "here", title: "Here", story: [], characters: [acting, foe], adventureId: "adventure", mode: "combat" },
    character: acting,
    characterId: "poppen",
    dice: [2],
    encounterInstructions: "",
  } as never)
  const after = done.characters.find((character) => character.id === "poppen") ?? assert.fail("no Poppen")
  assert.ok(mayHide({ floor: crateFloor, mover: after, others: [foe], from: ["bandit"] }), `in the open at ${JSON.stringify(after.position)}`)
  const next = (after as { rollRequired?: { rollType?: string; after?: unknown } }).rollRequired
  assert.equal(next?.rollType, "Hide (Stealth)")
  assert.equal(next?.after, undefined, "the walk is not made twice")
})

test("a Hide with a Bonus Action and nothing else walks into cover at once, and none in reach is refused", async () => {
  const hero = makeRogue()
  const foe = banditAt({ x: 40, y: 0 })
  const alone = await readPick({ check: "none", bonus: "cunning-action-hide" }, hero, foe, crateFloor)
  assert.ok(alone.move && mayHide({ floor: crateFloor, mover: { ...hero, position: alone.move.at }, others: [foe], from: ["bandit"] }))
  assert.ok(alone.roll && "check" in alone.roll)
  const open = await readPick({ check: "attack", weapon: "shortbow", target: "bandit", bonus: "cunning-action-hide" }, hero, foe, openFloor)
  assert.equal(open.ruling?.name, "No Cover")
  assert.equal(open.bonus, undefined)
  assert.equal(open.roll?.after?.moveAfter, undefined)
})
