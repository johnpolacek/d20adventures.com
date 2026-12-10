import assert from "node:assert/strict"
import { test } from "node:test"
import { attackAfter, attackRequirement, followingRoll, type InScene } from "../../src/sheet/attack-roll"
import { attacksOf, strike } from "../../src/sheet/attack"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { wildCompanion } from "../../src/sheet/classes/druid"
import { knownForms, swapWildShapeForm, WILD_SHAPE, wildShapeSwapOptions } from "../../src/sheet/classes/wild-shape"
import { raisedTo } from "../../src/sheet/milestone"
import { longRest, partyRest } from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"
import { settleConcentration } from "../../src/sheet/spell-effects"
import type { TurnCharacter } from "../../src/types/adventure"

const makeHeroAt = (
  cls: "paladin" | "druid" | "warlock" | "fighter",
  level: number,
  id: string,
  name: string,
  overrides: Partial<Sheet> = {}
): TurnCharacter & { type: "pc"; sheet: Sheet } => {
  const pick = {
    class: cls,
    species: "human",
    background: cls === "druid" || cls === "warlock" ? "sage" : "soldier",
  } as unknown as CreationPick
  const built = createSheet(pick, autoCreate(pick))
  if ("problems" in built) assert.fail(built.problems.join("; "))
  const base = {
    id,
    name,
    type: "pc" as const,
    controlledBy: "ai" as const,
    isComplete: false,
    hitPoints: 30,
    healthPercent: 100,
    position: { x: 0, y: 0 },
    sheet: built.sheet,
  }
  const levelled = level > 1 ? raisedTo(base, level) : base
  return {
    ...levelled,
    controlledBy: "player",
    sheet: { ...levelled.sheet, ...overrides },
  } as unknown as TurnCharacter & { type: "pc"; sheet: Sheet }
}

const foe = (id: string, statBlock: string, hp = 50): TurnCharacter =>
  ({
    id,
    name: id[0].toUpperCase() + id.slice(1),
    type: "npc",
    statBlock,
    side: "foe",
    hitPoints: hp,
    healthPercent: 100,
    isComplete: false,
    position: { x: 5, y: 0 },
  }) as unknown as TurnCharacter

test("Smite carries onto Extra Attack when the first swing misses, and is dropped once spent on a hit", () => {
  const paladin = makeHeroAt("paladin", 5, "seren", "Seren", { weapons: ["longsword"] })
  const target = foe("ogre", "ogre", 68)
  const sword = attacksOf(paladin).find((a) => a.id === "longsword")!
  const after = attackAfter(paladin as InScene, { weapon: "longsword" })
  assert.equal(after.attacks, 1)

  const firstAsked = attackRequirement({
    character: paladin as InScene,
    target: target as InScene,
    attack: sword,
    present: [paladin as InScene, target as InScene],
    choices: { smite: "divine-smite" },
    after,
  })
  assert.ok("roll" in firstAsked)

  // Attack 1 MISSES -> smite is NOT spent, so followingRoll carries { smite: "divine-smite" } onto Attack 2!
  const secondAfterMiss = followingRoll({
    character: paladin as InScene,
    made: firstAsked.roll,
    present: [paladin as InScene, target as InScene],
  })
  assert.ok(secondAfterMiss && "attack" in secondAfterMiss)
  assert.equal(secondAfterMiss.attack.choices?.smite, "divine-smite")

  // Attack 2 HITS -> Divine Smite triggers and adds Radiant damage!
  const hit2 = strike({
    attacker: paladin,
    target,
    weapon: "longsword",
    dice: [18],
    roll: () => 4,
    choices: secondAfterMiss.attack.choices,
  })
  assert.ok(hit2.features?.includes("Divine Smite"))
  assert.ok(hit2.used?.includes("smite"))

  // If Attack 1 HIT and already recorded "smite" in turnEffects -> Attack 2 does NOT carry smite again.
  const alreadySmote = { ...paladin, turnEffects: [{ id: "smite", by: "seren", turns: 1 as const }] }
  const secondAfterHit = followingRoll({
    character: alreadySmote as InScene,
    made: firstAsked.roll,
    present: [alreadySmote as InScene, target as InScene],
  })
  assert.ok(secondAfterHit && "attack" in secondAfterHit)
  assert.equal(secondAfterHit.attack.choices?.smite, undefined)
})

test("Wild Companion summons a Fey familiar using Wild Shape or a spell slot, shifts form, and vanishes on Long Rest", () => {
  const druid = makeHeroAt("druid", 2, "sora", "Sora")

  // First use spends a Wild Shape use to summon a Fey owl.
  const first = wildCompanion({ characters: [druid], druidId: "sora", form: "owl", d20: () => 12 })
  assert.equal(first.problem, undefined)
  const familiar = first.characters.find((c) => c.master?.spell === "wild-companion")
  assert.ok(familiar)
  assert.equal(familiar.race, "fey")
  assert.equal(first.characters.find((c) => c.id === "sora")?.featureUses?.[WILD_SHAPE], 1)

  // Re-invoking when Wild Shape uses are exhausted spends a level 1 spell slot and shifts the familiar to a raven.
  const drained = first.characters.map((c) => (c.id === "sora" ? { ...c, featureUses: { [WILD_SHAPE]: 2 } } : c))
  const shifted = wildCompanion({ characters: drained, druidId: "sora", form: "raven", d20: () => 12 })
  assert.equal(shifted.problem, undefined)
  assert.ok(shifted.characters.find((c) => c.master?.spell === "wild-companion")?.name.includes("Raven"))
  assert.equal(shifted.characters.find((c) => c.id === "sora")?.spellSlots?.[0], 1)

  // Finishing a Long Rest dismisses the Wild Companion familiar.
  const rested = partyRest(shifted.characters, "long", () => 4)
  assert.equal(rested.characters.find((c) => c.master?.spell === "wild-companion")?.fled, true)
})

test("Gift of the Protectors saves a party ally at 1 HP once per Long Rest and recharges after a Long Rest", () => {
  const warlock = makeHeroAt("warlock", 9, "vespera", "Vespera")
  // Ensure Vespera has Pact of the Tome and Gift of the Protectors picked in her Eldritch Invocations.
  const invocations = warlock.sheet.featurePicks?.["warlock-eldritch-invocations"] ?? []
  const withBook: Sheet = {
    ...warlock.sheet,
    featurePicks: {
      ...warlock.sheet.featurePicks,
      "warlock-eldritch-invocations": [
        { option: "pact-of-the-tome" },
        { option: "gift-of-the-protectors" },
        ...invocations.filter((p) => p.option !== "pact-of-the-tome" && p.option !== "gift-of-the-protectors").slice(0, Math.max(0, invocations.length - 2)),
      ],
    },
  }
  const lock = { ...warlock, sheet: withBook }
  const ally = makeHeroAt("fighter", 5, "branka", "Branka")
  const before = [lock, ally]
  const dropped = [lock, { ...ally, hitPoints: 0, healthPercent: 0 }]

  // Ally drops to 0 HP -> Gift of the Protectors saves Branka at 1 HP and spends Vespera's once-per-Long-Rest use!
  const first = settleConcentration({ before, after: dropped, bonus: () => 2, d20: () => 10 })
  assert.equal(first.characters.find((c) => c.id === "branka")?.hitPoints, 1)
  assert.equal(first.characters.find((c) => c.id === "vespera")?.featureUses?.["gift-of-the-protectors"], 1)
  assert.ok(first.facts.some((f) => f.includes("Gift of the Protectors")))

  // Second drop before Long Rest is NOT saved (stays at 0 HP).
  const droppedAgain = first.characters.map((c) => (c.id === "branka" ? { ...c, hitPoints: 0, healthPercent: 0 } : c))
  const second = settleConcentration({ before: first.characters, after: droppedAgain, bonus: () => 2, d20: () => 10 })
  assert.equal(second.characters.find((c) => c.id === "branka")?.hitPoints, 0)

  // After a Long Rest, Gift of the Protectors recharges and works again!
  const rested = partyRest(first.characters, "long", () => 4).characters
  assert.equal(rested.find((c) => c.id === "vespera")?.featureUses?.["gift-of-the-protectors"], undefined)
  const droppedAfterRest = rested.map((c) => (c.id === "branka" ? { ...c, hitPoints: 0, healthPercent: 0 } : c))
  const third = settleConcentration({ before: rested, after: droppedAfterRest, bonus: () => 2, d20: () => 10 })
  assert.equal(third.characters.find((c) => c.id === "branka")?.hitPoints, 1)
})

test("Druid swaps one known Wild Shape form on a Long Rest with full CR and Fly-Speed validation", () => {
  const druid = makeHeroAt("druid", 2, "sora", "Sora")
  const opts = wildShapeSwapOptions(druid.sheet)
  assert.equal(opts.known.length, 4)
  assert.ok(opts.eligible.length > 0)
  // Fly-speed beasts (e.g. giant-owl / eagle) are NOT eligible at level 2.
  assert.ok(!opts.eligible.includes("eagle"))

  const out = opts.known[0]
  const into = opts.eligible[0]
  // Rejects ineligible form (e.g. brown-bear CR 1 at level 2).
  assert.ok("problem" in swapWildShapeForm(druid.sheet, out, "brown-bear"))
  // Rejects swapping an unknown form.
  assert.ok("problem" in swapWildShapeForm(druid.sheet, "brown-bear", into))

  // Valid swap during Long Rest updates known forms and logs a fact.
  const rested = longRest(druid, { wildShapeSwap: { out, into } })
  assert.ok(knownForms(rested.character).includes(into))
  assert.ok(!knownForms(rested.character).includes(out))
  assert.ok(rested.facts.some((f) => f.includes("known Wild Shape forms")))
})
