import assert from "node:assert/strict"
import test from "node:test"
import { carryHostedHeroCharacters, hostedContinuationSummary, planHostedContinuation } from "../../src/host/continuation"
import type { TurnCharacter } from "../../src/types/adventure"

const makePc = (id: string, name: string, race: string, archetype: string, extras: Partial<TurnCharacter> = {}): TurnCharacter =>
  ({
    id,
    name,
    type: "pc",
    race,
    archetype,
    hitPoints: 12,
    healthPercent: 100,
    initiative: 0,
    equipment: [],
    ...extras,
  }) as TurnCharacter

test("planHostedContinuation keeps seated host + guests and tops up minPlayers with AI premades", () => {
  // Midnight Summons (1 hero: Thalbern) -> Covert Cargo (3 premades: Lyra, Poppen, Thalbern)
  const plan1 = planHostedContinuation({
    hostUserId: "host-1",
    prevPlayers: [{ userId: "host-1", characterId: "characters/host-1/thalbern.json" }],
    prevCharacters: [makePc("thalbern", "Thalbern", "Human", "Ranger")],
    nextManifest: {
      title: "Covert Cargo",
      minPlayers: 3,
      maxPlayers: 3,
      premadeCharacterIds: ["1749159962941", "1749307435667", "thalbern"],
    },
  })
  assert.deepEqual(plan1.carriedHeroIds, ["thalbern"])
  assert.deepEqual(plan1.addedPremadeIds, ["1749159962941", "1749307435667"])
  assert.deepEqual(plan1.players, [
    { userId: "host-1", characterId: "characters/host-1/thalbern.json" },
    { userId: "host-1", characterId: "characters/host-1/1749159962941.json", controlledBy: "ai" },
    { userId: "host-1", characterId: "characters/host-1/1749307435667.json", controlledBy: "ai" },
  ])
  assert.deepEqual(plan1.playerIds, ["host-1"])

  // Covert Cargo (Host + 2 guests) -> The Road to Kordavos (1-4 players) keeps all 3 seats intact
  const plan2 = planHostedContinuation({
    hostUserId: "host-1",
    prevPlayers: [
      { userId: "host-1", characterId: "characters/host-1/thalbern.json" },
      { userId: "guest-1", characterId: "characters/guest-1/1749159962941.json" },
      { userId: "guest-2", characterId: "characters/guest-2/1749307435667.json" },
    ],
    prevCharacters: [
      makePc("thalbern", "Thalbern", "Human", "Ranger"),
      makePc("1749159962941", "Lyra Silvanus", "Elf", "Wizard"),
      makePc("1749307435667", "Poppen Quickfoot", "Halfling", "Rogue"),
    ],
    nextManifest: {
      title: "The Road to Kordavos",
      minPlayers: 1,
      maxPlayers: 4,
      premadeCharacterIds: ["thalbern", "1749159962941", "1749307435667"],
      availableCharacterOptions: { races: ["Human", "Elf", "Halfling"], archetypes: ["Ranger", "Wizard", "Rogue"] },
    },
  })
  assert.deepEqual(plan2.carriedHeroIds, ["thalbern", "1749159962941", "1749307435667"])
  assert.deepEqual(plan2.addedPremadeIds, [])
  assert.deepEqual(plan2.playerIds, ["host-1", "guest-1", "guest-2"])

  // Road to Kordavos (Host + 1 guest with custom heroes) -> Welcome to Kordavos (3-5 players) tops up 1 premade AI
  const plan3 = planHostedContinuation({
    hostUserId: "host-1",
    prevPlayers: [
      { userId: "host-1", characterId: "characters/host-1/aria.json" },
      { userId: "guest-1", characterId: "characters/guest-1/borin.json" },
    ],
    prevCharacters: [
      makePc("aria", "Aria", "Tiefling", "Bard"),
      makePc("borin", "Borin", "Dwarf", "Fighter"),
    ],
    nextManifest: {
      title: "Welcome to Kordavos",
      minPlayers: 3,
      maxPlayers: 5,
      premadeCharacterIds: ["branka-stoneveil", "milos-radan", "thalbern"],
      availableCharacterOptions: { races: ["Human", "Elf", "Dwarf"], archetypes: ["Bard", "Fighter", "Cleric"] },
    },
  })
  assert.deepEqual(plan3.carriedHeroIds, ["aria", "borin"])
  assert.deepEqual(plan3.addedPremadeIds, ["branka-stoneveil"])
  assert.equal(plan3.players.length, 3)
  assert.deepEqual(plan3.playerIds, ["host-1", "guest-1"])
})

test("carryHostedHeroCharacters carries gear, purse, pack, higher level, and clears wounds/conditions/coatings", () => {
  const prev = makePc("thalbern", "Thalbern", "Human", "Ranger", {
    hitPoints: 20,
    healthPercent: 100,
    conditions: ["Poisoned"],
    equipment: [{ name: "Wollandora's Token" } as never],
    sheet: {
      level: 2,
      copper: 450,
      pack: [{ id: "rope", kind: "gear", name: "Rope", qty: 1 }],
      items: [{ id: "cloak-1", name: "Cloak of Elvenkind" }],
      coated: { weaponId: "longbow", poisonId: "basic-poison", expiresAtOrder: 5 },
    } as never,
  })
  const fresh = makePc("thalbern", "Thalbern", "Human", "Ranger", {
    hitPoints: 12,
    healthPercent: 100,
    equipment: [{ name: "Longbow" } as never],
    sheet: {
      level: 1,
      copper: 100,
      pack: [],
      items: [],
    } as never,
  })

  const [carried] = carryHostedHeroCharacters([fresh], [prev])
  assert.equal(carried.hitPoints, 20)
  assert.equal(carried.healthPercent, 100)
  assert.deepEqual(carried.conditions, [])
  assert.equal(carried.sheet?.level, 2)
  assert.equal(carried.sheet?.copper, 450)
  assert.equal(carried.sheet?.coated, undefined)
  assert.equal(carried.sheet?.pack?.length, 1)
  assert.equal(carried.sheet?.items?.length, 1)
  assert.equal(carried.equipment?.length, 2)
})

test("hostedContinuationSummary includes nextSummary and THE STORY SO FAR recap", () => {
  const summary = hostedContinuationSummary({
    prevTitle: "Covert Cargo",
    prevEndingTitle: "Joining the Marquis Road",
    prevSummary: "They inspected the crate and escaped onto the highway.",
    prevHeroes: ["Thalbern", "Lyra Silvanus", "Poppen Quickfoot"],
    nextSummary: "Travelers walk the Marquis Road toward Kordavos.",
  })
  assert.match(summary, /Travelers walk the Marquis Road/)
  assert.match(summary, /THE STORY SO FAR/)
  assert.match(summary, /Covert Cargo/)
  assert.match(summary, /Joining the Marquis Road/)
})
