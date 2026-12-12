import assert from "node:assert/strict"
import { test } from "node:test"
import { dazedBlocks, isDazed } from "../../src/sheet/actions"
import { abjureFoes } from "../../src/sheet/classes/paladin"
import { cunningStrikesOf, strikeCost } from "../../src/sheet/classes/rogue"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { useBonusAction } from "../../src/sheet/features"
import { raisedTo } from "../../src/sheet/milestone"
import { attackWithReactions } from "../../src/sheet/reactions"
import type { Sheet } from "../../src/sheet/sheet"
import { lightAt, sensesOf } from "../../src/sheet/sight"
import { climbOf, swimsFree } from "../../src/sheet/space"
import { castSpell, rollSave, spellById } from "../../src/sheet/spells"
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

test("Paladin Holy Nimbus radiates 30-ft Bright sunlight and Holy Ward gives Advantage on saves forced by Fiends/Undead", () => {
  const paladin = makeHero({ class: "paladin", species: "human", background: "soldier" } as unknown as CreationPick, 20, "seren", "Seren", {
    position: { x: 0, y: 0 },
  })
  const nimbus = useBonusAction({ characters: [paladin] as never[], actorId: "seren", feature: "holy-nimbus", roll: falls() })
  const radiantPaladin = nimbus.characters.find((c) => c.id === "seren") as Hero
  assert.equal(lightAt({ x: 20, y: 0 }, [radiantPaladin], "dark"), "sunlight")
  assert.equal(lightAt({ x: 45, y: 0 }, [radiantPaladin], "dark"), "dim")

  const fiend = { id: "imp", name: "Imp", type: "npc", statBlock: "imp", hitPoints: 21 } as unknown as Hero
  const beast = { id: "wolf", name: "Wolf", type: "npc", statBlock: "wolf", hitPoints: 11 } as unknown as Hero
  const vsFiend = rollSave({ target: radiantPaladin, ability: "dex", dc: 15, d20: falls(2, 16), roll: falls(), characters: [radiantPaladin, fiend], by: fiend })
  assert.equal(vsFiend.mode, "advantage")
  assert.equal(vsFiend.natural, 16)

  const vsBeast = rollSave({ target: radiantPaladin, ability: "dex", dc: 15, d20: falls(2), roll: falls(), characters: [radiantPaladin, beast], by: beast })
  assert.equal(vsBeast.mode, "normal")
})

test("Paladin Smite of Protection Half Cover adds +2 to Dexterity saving throws against spells", () => {
  const paladin = makeHero({ class: "paladin", species: "human", background: "soldier" } as unknown as CreationPick, 15, "seren", "Seren", {
    position: { x: 0, y: 0 },
    turnEffects: [{ id: "smite-of-protection", by: "seren", turns: 2 }],
  })
  const caster = makeHero({ class: "wizard", species: "human", background: "sage" } as unknown as CreationPick, 5, "lyra", "Lyra", {
    type: "npc",
    position: { x: 30, y: 0 },
  })
  const plainPaladin = { ...paladin, turnEffects: undefined }
  const fireball = spellById.get("fireball")!
  const withCover = castSpell({ characters: [caster, paladin], casterId: "lyra", spell: fireball, targets: ["seren"], d20: falls(10), roll: falls(3, 3, 3, 3, 3, 3, 3, 3) })
  const noCover = castSpell({ characters: [caster, plainPaladin], casterId: "lyra", spell: fireball, targets: ["seren"], d20: falls(10), roll: falls(3, 3, 3, 3, 3, 3, 3, 3) })
  assert.equal((withCover.saves[0]?.total ?? 0) - (noCover.saves[0]?.total ?? 0), 2)
})

test("Paladin Abjure Foes and Rogue Devious Strikes: Daze enforce the single-choice dazed turn restriction", () => {
  const paladin = makeHero({ class: "paladin", species: "human", background: "soldier" } as unknown as CreationPick, 9, "seren", "Seren", {
    position: { x: 0, y: 0 },
  })
  const ogre = { id: "ogre", name: "Ogre", type: "npc", statBlock: "ogre", hitPoints: 68, position: { x: 20, y: 0 } } as unknown as Hero
  const abjured = abjureFoes({ characters: [paladin, ogre], paladinId: "seren", targets: ["ogre"], d20: falls(1), roll: falls() })
  const frightenedOgre = abjured.characters.find((c) => c.id === "ogre") as Hero
  assert.equal(isDazed(frightenedOgre), true)
  assert.equal(dazedBlocks({ ...frightenedOgre, movementUsed: 10 }, "action") !== undefined, true)
  assert.equal(dazedBlocks({ ...frightenedOgre, actionUsed: true }, "move") !== undefined, true)
  assert.equal(dazedBlocks({ ...frightenedOgre, actionUsed: false, bonusActionUsed: false, movementUsed: 0 }, "action"), undefined)

  // Rogue level 14 Devious Strikes: Daze costs 2d6 Sneak Attack dice and inflicts the "dazed" turnEffect on failed CON save.
  const rogue = makeHero({ class: "rogue", species: "human", background: "criminal" } as unknown as CreationPick, 14, "poppen", "Poppen", {
    position: { x: 0, y: 0 },
  })
  assert.ok(cunningStrikesOf(rogue).includes("daze"))
  assert.equal(strikeCost("daze"), 2)
  const ally = { ...paladin, position: { x: 5, y: 5 } }
  const target = { id: "ogre", name: "Ogre", type: "npc", statBlock: "ogre", hitPoints: 68, position: { x: 5, y: 0 } } as unknown as Hero
  const struck = attackWithReactions({
    characters: [rogue, ally, target] as never[],
    attackerId: "poppen",
    targetId: "ogre",
    weapon: rogue.sheet.weapons[0]!,
    dice: [15],
    roll: falls(4, 3, 3, 3, 3, 3, 1),
    choices: { cunning: "daze" },
    ask: () => false,
  })
  const dazedOgre = struck.characters.find((c) => c.id === "ogre") as Hero
  assert.equal(isDazed(dazedOgre), true)
})

test("Rogue Stroke of Luck (L20) turns a missed attack roll into a natural 20 Critical Hit", () => {
  const rogue = makeHero({ class: "rogue", species: "human", background: "criminal" } as unknown as CreationPick, 20, "poppen", "Poppen", {
    position: { x: 0, y: 0 },
  })
  const knight = { id: "knight", name: "Knight", type: "npc", statBlock: "knight", hitPoints: 52, position: { x: 5, y: 0 } } as unknown as Hero
  // Natural 2 misses Knight AC 18 -> Stroke of Luck turns it into a natural 20 Critical Hit!
  const lucky = attackWithReactions({
    characters: [rogue, knight] as never[],
    attackerId: "poppen",
    targetId: "knight",
    weapon: rogue.sheet.weapons[0]!,
    dice: [2],
    roll: falls(4, 4),
    ask: () => false,
  })
  assert.equal(lucky.blow.roll.hit, true)
  assert.equal(lucky.blow.roll.critical, true)
  assert.equal(lucky.blow.roll.natural, 20)
  assert.equal(lucky.characters.find((c) => c.id === "poppen")?.featureUses?.["rogue-stroke-of-luck"], 1)
})

test("Ranger Roving grants Climb/Swim Speeds and Feral Senses grants Blindsight 30 ft", () => {
  const ranger = makeHero({ class: "ranger", species: "human", background: "soldier" } as unknown as CreationPick, 18, "thalbern", "Thalbern")
  assert.equal(climbOf(ranger).speed, true)
  assert.equal(swimsFree(ranger), true)
  assert.equal(sensesOf(ranger).blindsight, 30)
})
