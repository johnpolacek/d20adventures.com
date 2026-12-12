import assert from "node:assert/strict"
import { test } from "node:test"
import { movementEffects } from "../../src/sheet/actions"
import { checkBonus } from "../../src/sheet/check"
import { wildCompanion } from "../../src/sheet/classes/druid"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { useBonusAction } from "../../src/sheet/features"
import { raisedTo } from "../../src/sheet/milestone"
import { moveBudget } from "../../src/sheet/moves"
import { attackWithReactions, opportunityAttacks } from "../../src/sheet/reactions"
import type { Sheet } from "../../src/sheet/sheet"
import { climbOf, speedOf, swimsFree } from "../../src/sheet/space"
import type { Character } from "../../src/types/character"

type Hero = Character & { id: string; sheet: Sheet }

function makeHero(pick: CreationPick, level: number, id: string, name: string, extra: Partial<Hero> = {}): Hero {
  const made = createSheet(pick, autoCreate(pick))
  if ("problems" in made) assert.fail(made.problems.join("; "))
  const base = { id, name, type: "pc", controlledBy: "ai", sheet: made.sheet, ...extra } as Hero
  return level > 1 ? ({ ...raisedTo(base, level), ...extra } as Hero) : base
}

const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() ?? 1

test("Druid Primal Order Magician adds WIS mod to Arcana/Nature and Wild Companion summons a Fey familiar", () => {
  const druid = makeHero({ class: "druid", species: "human", background: "sage" } as unknown as CreationPick, 5, "sylva", "Sylva")
  const magSheet: Sheet = { ...druid.sheet, featureChoices: { ...druid.sheet.featureChoices, "druid-primal-order": "magician" } }
  const warSheet: Sheet = { ...druid.sheet, featureChoices: { ...druid.sheet.featureChoices, "druid-primal-order": "warden" } }
  assert.ok(checkBonus({ ...druid, sheet: magSheet }, { kind: "skill", skill: "nature" }) > checkBonus({ ...druid, sheet: warSheet }, { kind: "skill", skill: "nature" }))

  const called = wildCompanion({ characters: [druid], druidId: "sylva", form: "owl", d20: falls(12) })
  assert.ok(called.characters.some((c) => c.master?.spell === "wild-companion"))
  assert.equal(called.characters.find((c) => c.id === "sylva")?.featureUses?.["druid-wild-shape"], 1)
})

test("Fighter Champion Remarkable Athlete grants extra half-Speed no-OA move after a Critical Hit", () => {
  const champ = makeHero({ class: "fighter", species: "human", background: "soldier" } as unknown as CreationPick, 5, "branka", "Branka", {
    position: { x: 0, y: 0 },
  })
  const ogre = { id: "ogre", name: "Ogre", type: "npc", statBlock: "ogre", hitPoints: 68, position: { x: 5, y: 0 } } as unknown as Hero
  const baseSpeed = speedOf(champ) ?? 30
  assert.equal(moveBudget(champ, [ogre]), baseSpeed)

  // Champion scores a Critical Hit on 19 (Improved Critical): gains Remarkable Athlete half-Speed no-OA move!
  const crit = attackWithReactions({
    characters: [champ, ogre] as never[],
    attackerId: "branka",
    targetId: "ogre",
    weapon: champ.sheet.weapons[0]!,
    dice: [19],
    roll: falls(4, 4),
    ask: () => false,
  })
  const afterChamp = crit.characters.find((c) => c.id === "branka") as Hero
  assert.equal(movementEffects(afterChamp).extraHalfSpeed, true)
  assert.equal(moveBudget(afterChamp, [ogre]), baseSpeed + Math.floor(baseSpeed / 2))
  // Moving away from Ogre after the crit provokes NO Opportunity Attacks!
  const oas = opportunityAttacks({
    mover: afterChamp as never,
    from: { x: 0, y: 0 },
    to: { x: -15, y: 0 },
    everyone: crit.characters as never[],
  })
  assert.equal(oas.length, 0)
})

test("Monk Acrobatic Movement (L9) grants Climb Speed and liquid crossing while unarmored only", () => {
  const monk8 = makeHero({ class: "monk", species: "human", background: "soldier" } as unknown as CreationPick, 8, "kora", "Kora")
  assert.equal(climbOf(monk8).speed, undefined)
  assert.equal(swimsFree(monk8), false)

  const monk9 = makeHero({ class: "monk", species: "human", background: "soldier" } as unknown as CreationPick, 9, "kora", "Kora")
  assert.equal(climbOf(monk9).speed, true)
  assert.equal(swimsFree(monk9), true)

  // Wearing armor suppresses Acrobatic Movement.
  const armored = { ...monk9, sheet: { ...monk9.sheet, armor: "leather-armor" } }
  assert.equal(climbOf(armored).speed, undefined)
  assert.equal(swimsFree(armored), false)
})

test("Monk Open Hand Fleet Step (L11) grants Step of the Wind (Dash) when taking Patient Defense or Wholeness of Body", () => {
  const monk11 = makeHero({ class: "monk", species: "human", background: "soldier" } as unknown as CreationPick, 11, "kora", "Kora", {
    hitPoints: 40,
  })
  const speed = speedOf(monk11) ?? 50
  const used = useBonusAction({
    characters: [monk11] as never[],
    actorId: "kora",
    feature: "wholeness-of-body",
    roll: falls(6),
  })
  const after = used.characters.find((c) => c.id === "kora") as Hero
  assert.equal(movementEffects(after).dashed, true)
  assert.equal(moveBudget(after), speed * 2)
  assert.ok(used.use?.fact.includes("Fleet Step"))
})
