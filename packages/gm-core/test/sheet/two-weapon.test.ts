import assert from "node:assert/strict"
import { test } from "node:test"
import type { GmPorts } from "../../src/ports"
import { createRollRequirementService } from "../../src/services/roll-requirement-service"
import { attacksOf } from "../../src/sheet/attack"
import { followingRoll, type InScene } from "../../src/sheet/attack-roll"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { attackWithReactions } from "../../src/sheet/reactions"
import type { Sheet } from "../../src/sheet/sheet"
import { hasTwoWeaponFighting, isLightWeapon, offHandAttack, offHandWeaponsFor, usesNick } from "../../src/sheet/two-weapon"
import type { TurnCharacter } from "../../src/types/adventure"

const makeFighter = (overrides: Partial<Sheet> = {}): TurnCharacter & { type: "pc"; sheet: Sheet } => {
  const pick = { class: "fighter", species: "human", background: "soldier" } as unknown as CreationPick
  const built = createSheet(pick, autoCreate(pick))
  if ("problems" in built) assert.fail(built.problems.join("; "))
  const sheet: Sheet = {
    ...built.sheet,
    shield: false,
    weapons: ["shortsword", "dagger"],
    weaponMasteries: ["shortsword"],
    feats: (built.sheet.feats ?? []).filter((f) => f !== "two-weapon-fighting"),
    ...overrides,
  }
  return {
    id: "branka",
    name: "Branka",
    type: "pc",
    controlledBy: "player",
    isComplete: false,
    hitPoints: 12,
    healthPercent: 100,
    sheet,
  } as unknown as TurnCharacter & { type: "pc"; sheet: Sheet }
}

const bandit = (): TurnCharacter =>
  ({
    id: "bandit",
    name: "Bandit",
    type: "npc",
    statBlock: "bandit",
    side: "foe",
    hitPoints: 11,
    healthPercent: 100,
    isComplete: false,
  }) as unknown as TurnCharacter

const makeService = (object: unknown) => {
  const prompts: string[] = []
  const ports = {
    llm: {
      generateObject: async ({ prompt }: { prompt: string }) => {
        prompts.push(prompt)
        return { object }
      },
      generateText: async () => ({ text: "" }),
    },
  } as unknown as GmPorts
  return { service: createRollRequirementService(ports), prompts }
}

test("Light weapon pairing requires two Light weapons and no Shield", () => {
  assert.equal(isLightWeapon("shortsword"), true)
  assert.equal(isLightWeapon("dagger"), true)
  assert.equal(isLightWeapon("longsword"), false)

  const dual = makeFighter()
  assert.deepEqual(
    offHandWeaponsFor(dual, "shortsword").map((a) => a.id),
    ["dagger"]
  )
  assert.deepEqual(offHandWeaponsFor(dual, "longsword"), [])

  const shielded = makeFighter({ shield: true })
  assert.deepEqual(offHandWeaponsFor(shielded, "shortsword"), [])
})

test("Off-hand Light attack strips positive ability modifier unless Two-Weapon Fighting feat is held", () => {
  const plain = makeFighter()
  assert.equal(hasTwoWeaponFighting(plain), false)
  const dagger = attacksOf(plain).find((a) => a.id === "dagger")!
  const off = offHandAttack(plain, dagger)
  assert.equal(off.damage[0]?.dice, "1d4")

  const twf = makeFighter({ feats: [...(plain.sheet.feats ?? []), "two-weapon-fighting"] })
  assert.equal(hasTwoWeaponFighting(twf), true)
  const daggerTwf = attacksOf(twf).find((a) => a.id === "dagger")!
  assert.equal(offHandAttack(twf, daggerTwf).damage[0]?.dice, daggerTwf.damage[0]?.dice)
})

test("Non-Nick Two-Weapon Fighting queues off-hand attack, spends Bonus Action, and is blocked when bonusActionUsed is true", async () => {
  const fighter = makeFighter()
  const { service } = makeService({ check: "attack", weapon: "shortsword", offHandWeapon: "dagger", target: "bandit" })
  const out = await service.readAction("Branka slashes with her shortsword and follows up with her dagger.", fighter, {
    encounterInstructions: "A fight.",
    narrativeContext: "Bandit attacks.",
    present: [fighter, bandit()],
    encounterMode: "combat",
  })
  assert.ok(out.roll && "attack" in out.roll)
  assert.deepEqual(out.roll.after?.offHand, { weapon: "dagger" })
  assert.equal(out.spendsBonus, true)

  // Following roll produces the off-hand Dagger attack roll.
  const next = followingRoll({ character: fighter as unknown as InScene, made: out.roll, present: [fighter, bandit()] as unknown as InScene[] })
  assert.ok(next && "attack" in next)
  assert.equal(next.attack.weapon, "dagger")
  assert.equal(next.attack.offHand, true)
  assert.equal(next.attack.nick, undefined)

  // When Bonus Action is already spent, non-Nick off-hand is withheld.
  const spent = { ...fighter, bonusActionUsed: true }
  const outSpent = await service.readAction("Branka slashes with her shortsword and dagger.", spent, {
    encounterInstructions: "A fight.",
    narrativeContext: "Bandit attacks.",
    present: [spent, bandit()],
    encounterMode: "combat",
  })
  assert.ok(outSpent.roll && "attack" in outSpent.roll)
  assert.equal(outSpent.roll.after?.offHand, undefined)
  assert.equal(outSpent.spendsBonus, undefined)
})

test("Nick mastery folds the Light extra attack into the Attack action, leaving Bonus Action free (once per turn)", async () => {
  const fighter = makeFighter({ weaponMasteries: ["shortsword", "dagger"] })
  assert.equal(usesNick(fighter, "shortsword", "dagger", "branka"), true)

  const { service } = makeService({
    check: "attack",
    weapon: "shortsword",
    offHandWeapon: "dagger",
    target: "bandit",
    bonus: "fighter-second-wind",
  })
  const out = await service.readAction("Branka catches her breath with Second Wind and strikes with shortsword and dagger.", fighter, {
    encounterInstructions: "A fight.",
    narrativeContext: "Bandit attacks.",
    present: [fighter, bandit()],
    encounterMode: "combat",
  })
  assert.ok(out.roll && "attack" in out.roll)
  assert.deepEqual(out.roll.after?.offHand, { weapon: "dagger", nick: true })
  assert.equal(out.bonus?.feature, "fighter-second-wind")
  assert.equal(out.spendsBonus, undefined)

  // Resolving the Nick off-hand attack marks "nick" used this turn so it cannot trigger a second time this turn.
  const struck = attackWithReactions({
    characters: [fighter, bandit()],
    attackerId: "branka",
    targetId: "bandit",
    weapon: "dagger",
    dice: [18],
    roll: () => 3,
    offHand: true,
    nick: true,
    ask: () => false,
  })
  const afterAttacker = struck.characters.find((c) => c.id === "branka")!
  assert.equal(usesNick(afterAttacker, "shortsword", "dagger", "branka"), false)
})
