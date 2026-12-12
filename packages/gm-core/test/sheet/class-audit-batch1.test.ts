import assert from "node:assert/strict"
import { test } from "node:test"
import { afterRoll } from "../../src/sheet/actions"
import { checkBonus } from "../../src/sheet/check"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { raisedTo } from "../../src/sheet/milestone"
import { attackWithReactions, hasReacted } from "../../src/sheet/reactions"
import type { Sheet } from "../../src/sheet/sheet"
import { castSpell, spellById, spellsOf } from "../../src/sheet/spells"
import type { Character } from "../../src/types/character"
import type { RequiredRoll } from "../../src/validations/roll-requirement-schema"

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

test("Barbarian Forceful Blow pushes target 15 ft and follows up to half Speed straight toward them", () => {
  const barb = makeHero({ class: "barbarian", species: "human", background: "soldier" } as unknown as CreationPick, 9, "grosk", "Grosk", {
    position: { x: 0, y: 0 },
  })
  const ogre = {
    id: "ogre",
    name: "Ogre",
    type: "npc",
    statBlock: "ogre",
    hitPoints: 68,
    position: { x: 5, y: 0 },
    turnEffects: [{ id: "forceful-blow", by: "grosk", turns: 1 }],
  } as unknown as Hero
  const roll = {
    character: "Grosk",
    requiresRoll: true,
    attack: { weapon: "greataxe", target: "ogre" },
    rollType: "Greataxe",
    difficulty: 11,
    modifier: 8,
    mode: "normal",
  } as unknown as RequiredRoll

  const after = afterRoll([barb, ogre], "grosk", roll, 20)
  const pushedOgre = after.find((c) => c.id === "ogre")
  const movedBarb = after.find((c) => c.id === "grosk")
  assert.deepEqual(pushedOgre?.position, { x: 20, y: 0 })
  // Barbarian has Fast Movement (Speed 40 -> half Speed 20); moves from x=0 to x=15 (5 ft melee reach of ogre at x=20).
  assert.deepEqual(movedBarb?.position, { x: 15, y: 0 })
})

test("Bardic Inspiration turns a missed spell attack into a hit, and Peerless Skill refunds if still a miss", () => {
  const bard = makeHero({ class: "bard", species: "human", background: "acolyte" } as unknown as CreationPick, 14, "talia", "Talia", {
    inspiration: { die: 8, by: "ally" },
  })
  const ogre = { id: "ogre", name: "Ogre", type: "npc", statBlock: "ogre", hitPoints: 68 } as unknown as Hero
  const fireBolt = spellById.get("fire-bolt")!

  // Level 14 Bard spell attack bonus is +10 (PB +5, CHA +5); d20 = 6 -> 16 (miss vs Knight AC 18); Bardic Inspiration d8 = 5 -> 21 (HIT!).
  const knight = { id: "knight", name: "Knight", type: "npc", statBlock: "knight", hitPoints: 52 } as unknown as Hero
  const hit = castSpell({
    characters: [bard, knight],
    casterId: "talia",
    spell: fireBolt,
    targets: ["knight"],
    attackDice: [6],
    d20: falls(6),
    roll: falls(5, 4, 4, 4),
  })
  assert.equal(hit.attack?.roll.hit, true)
  assert.equal(hit.attack?.roll.total, 21)
  assert.equal(hit.characters.find((c) => c.id === "talia")?.inspiration, undefined)
  assert.ok(hit.facts.some((f) => f.includes("Bardic Inspiration") && f.includes("turning the miss into a hit")))

  // Without held Inspiration, Peerless Skill tries on miss (d20 = 6 -> 15 vs 18): rolls 1 -> 16 (still a miss), so no use spent!
  const peerlessBard = { ...bard, inspiration: undefined }
  const miss = castSpell({
    characters: [peerlessBard, knight],
    casterId: "talia",
    spell: fireBolt,
    targets: ["knight"],
    attackDice: [6],
    d20: falls(6),
    roll: falls(1),
  })
  assert.equal(miss.attack?.roll.hit, false)
  assert.equal(miss.characters.find((c) => c.id === "talia")?.featureUses?.["bard-bardic-inspiration"] ?? 0, 0)
  void ogre
})

test("Lore Bard Cutting Words cuts an enemy's damage roll against an ally within 60 ft without spending the ally's Reaction", () => {
  const bard = makeHero({ class: "bard", species: "human", background: "acolyte" } as unknown as CreationPick, 5, "talia", "Talia", {
    position: { x: 15, y: 0 },
  })
  const ally = makeHero({ class: "fighter", species: "human", background: "soldier" } as unknown as CreationPick, 5, "branka", "Branka", {
    position: { x: 5, y: 0 },
  })
  const ogre = { id: "ogre", name: "Ogre", type: "npc", statBlock: "ogre", hitPoints: 68, position: { x: 0, y: 0 } } as unknown as Hero

  // Natural 20 crits regardless of Cutting Words on attack roll, so Cutting Words triggers on the DAMAGE roll instead!
  // Ogre greatclub crit = 4d8 + 4 -> rolls 5, 5, 5, 5 = 24; Cutting Words d8 rolls 6 -> 18 damage!
  const result = attackWithReactions({
    characters: [bard, ally, ogre] as never[],
    attackerId: "ogre",
    targetId: "branka",
    weapon: "greatclub",
    dice: [20],
    roll: falls(5, 5, 5, 5, 6),
    ask: (offer) => offer.id === "cutting-words" && offer.matters,
  })
  assert.equal(result.blow.taken, 18)
  assert.ok(result.reactions.some((r) => r.id === "cutting-words" && r.by === "talia" && r.text.includes("reduces the damage by 6")))
  assert.equal(hasReacted(result.characters.find((c) => c.id === "talia") as never), true)
  assert.equal(hasReacted(result.characters.find((c) => c.id === "branka") as never), false)
})

test("Cleric Divine Intervention marks L1-5 Cleric spells (including Raise Dead / Hallow) asAction and Divine Order Thaumaturge adds WIS mod to Arcana/Religion", () => {
  const cleric = makeHero({ class: "cleric", species: "human", background: "acolyte" } as unknown as CreationPick, 10, "milos", "Milos")
  const known = spellsOf(cleric)
  const raiseDead = known.find((k) => k.spell.id === "raise-dead")
  const hallow = known.find((k) => k.spell.id === "hallow")
  assert.equal(raiseDead?.given?.feature, "cleric-divine-intervention")
  assert.equal(raiseDead?.given?.asAction, true)
  assert.equal(hallow?.given?.asAction, true)

  // Verify Divine Order Thaumaturge adds Wisdom modifier (min +1) to Arcana & Religion checks.
  const thaumSheet: Sheet = { ...cleric.sheet, featureChoices: { ...cleric.sheet.featureChoices, "cleric-divine-order": "thaumaturge" } }
  const protSheet: Sheet = { ...cleric.sheet, featureChoices: { ...cleric.sheet.featureChoices, "cleric-divine-order": "protector" } }
  const arcanaThaum = checkBonus({ ...cleric, sheet: thaumSheet }, { kind: "skill", skill: "arcana" })
  const arcanaProt = checkBonus({ ...cleric, sheet: protSheet }, { kind: "skill", skill: "arcana" })
  assert.ok(arcanaThaum > arcanaProt, `Thaumaturge Arcana (${arcanaThaum}) should exceed Protector (${arcanaProt})`)
})
