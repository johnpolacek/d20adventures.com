import assert from "node:assert/strict"
import { test } from "node:test"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { attackWithReactions, featherFallReactions, hasReacted, hellishRebukeOnDamage, reactionsOf } from "../../src/sheet/reactions"
import type { Sheet } from "../../src/sheet/sheet"
import type { TurnCharacter } from "../../src/types/adventure"

const makeCaster = (cls: "warlock" | "wizard", id: string, name: string, spells: string[], at: { x: number; y: number }, level = 1): TurnCharacter & { type: "pc"; sheet: Sheet } => {
  const pick = { class: cls, species: "human", background: "sage" } as unknown as CreationPick
  const built = createSheet(pick, autoCreate(pick))
  if ("problems" in built) assert.fail(built.problems.join("; "))
  return {
    id,
    name,
    type: "pc",
    controlledBy: "player",
    isComplete: false,
    hitPoints: 18,
    healthPercent: 100,
    position: at,
    sheet: {
      ...built.sheet,
      level,
      spells: Array.from(new Set([...(built.sheet.spells ?? []), ...spells])),
    },
  } as unknown as TurnCharacter & { type: "pc"; sheet: Sheet }
}

const toughAt = (at: { x: number; y: number }, hp = 32): TurnCharacter =>
  ({
    id: "bandit",
    name: "Bandit",
    type: "npc",
    statBlock: "tough",
    side: "foe",
    hitPoints: hp,
    healthPercent: 100,
    isComplete: false,
    position: at,
  }) as unknown as TurnCharacter

test("Hellish Rebuke appears in reactionsOf, triggers on attack damage within 60 ft, scales with Warlock Pact slot, and spends Reaction + slot", () => {
  // Level 3 Warlock has level 2 Pact slots -> Hellish Rebuke deals 3d10 Fire.
  const warlock = makeCaster("warlock", "vex", "Vex", ["hellish-rebuke"], { x: 0, y: 0 }, 3)
  assert.ok(reactionsOf(warlock).includes("hellish-rebuke"))
  const foe = toughAt({ x: 5, y: 0 }, 32)

  const struck = attackWithReactions({
    characters: [warlock, foe],
    attackerId: "bandit",
    targetId: "vex",
    weapon: "mace",
    dice: [19],
    // Roll sequence: mace damage (3), 3d10 Fire (5, 5, 5 = 15), DEX save d20 for tough (2 -> fails)
    roll: (() => {
      const seq = [3, 5, 5, 5, 2]
      return () => seq.shift() ?? 4
    })(),
    ask: (offer) => offer.id === "hellish-rebuke",
  })

  assert.ok(struck.blow.taken > 0)
  assert.ok(struck.reactions.some((r) => r.id === "hellish-rebuke"))
  const vexAfter = struck.characters.find((c) => c.id === "vex")!
  const foeAfter = struck.characters.find((c) => c.id === "bandit")!
  assert.equal(hasReacted(vexAfter), true)
  assert.equal(foeAfter.hitPoints, 17) // 32 - 15 Fire from level-2 Pact slot 3d10
  assert.ok((vexAfter.spellSlots?.[1] ?? 0) >= 1)
})

test("Hellish Rebuke does not trigger beyond 60 feet or when attacker is unseen in darkness", () => {
  const warlock = makeCaster("warlock", "vex", "Vex", ["hellish-rebuke"], { x: 0, y: 0 })
  const farFoe = toughAt({ x: 70, y: 0 }, 20)
  const tooFar = hellishRebukeOnDamage({
    characters: [warlock, farFoe],
    hurtId: "vex",
    strikerId: "bandit",
    d20: () => 5,
    roll: () => 5,
    ask: () => true,
  })
  assert.equal(tooFar.reactions.length, 0)

  const nearFoe = toughAt({ x: 15, y: 0 }, 20)
  const inDark = hellishRebukeOnDamage({
    characters: [warlock, nearFoe],
    hurtId: "vex",
    strikerId: "bandit",
    d20: () => 5,
    roll: () => 5,
    ask: () => true,
    lighting: "dark",
  })
  assert.equal(inDark.reactions.length, 0)
})

test("Feather Fall appears in reactionsOf, rescues up to 5 visible falling creatures within 60 ft, and spends Reaction + slot", () => {
  const wizard = makeCaster("wizard", "lyra", "Lyra", ["feather-fall"], { x: 0, y: 0 })
  assert.ok(reactionsOf(wizard).includes("feather-fall"))
  const allyNear = makeCaster("warlock", "vex", "Vex", [], { x: 20, y: 0 })
  const allyFar = makeCaster("warlock", "far", "Far", [], { x: 80, y: 0 })

  const answered = featherFallReactions({
    characters: [wizard, allyNear, allyFar],
    fallingIds: ["lyra", "vex", "far"],
    ask: (offer) => offer.id === "feather-fall",
  })

  assert.equal(answered.reactions.length, 1)
  assert.equal(answered.saved.has("lyra"), true)
  assert.equal(answered.saved.has("vex"), true)
  assert.equal(answered.saved.has("far"), false) // > 60 ft away
  const lyraAfter = answered.characters.find((c) => c.id === "lyra")!
  assert.equal(hasReacted(lyraAfter), true)
  assert.equal(lyraAfter.spellSlots?.[0], 1)
})
