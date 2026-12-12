import assert from "node:assert/strict"
import { test } from "node:test"
import { autoCreate, createSheet } from "../../src/sheet/create"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { levelUp } from "../../src/sheet/level-up"
import { autoChoices } from "../../src/sheet/milestone"
import { autoRespec, respecCharacter, respecChoicesSchema, respecSheet } from "../../src/sheet/respec"
import type { Sheet } from "../../src/sheet/sheet"
import { slotsLeft, spellcastingOf } from "../../src/sheet/spells"

function buildAtLevel(classId: "fighter" | "wizard" | "cleric" | "rogue" | "paladin" | "barbarian", level: number, species = "elf", background = "soldier"): Sheet {
  const pick = { class: classId, species, background } as const
  const made = createSheet(pick, autoCreate(pick))
  if ("problems" in made) assert.fail(made.problems.join("; "))
  let sheet = made.sheet
  for (let lvl = 2; lvl <= level; lvl++) {
    const next = levelUp(sheet, autoChoices(sheet))
    if ("problems" in next) assert.fail(`level ${lvl}: ${next.problems.join("; ")}`)
    sheet = next.sheet
  }
  return sheet
}

test("respecSheet rebuilds a level 1 hero cleanly across classes and preserves coin and pack", () => {
  const base = buildAtLevel("fighter", 1, "human", "soldier")
  const enriched: Sheet = {
    ...base,
    copper: 4250,
    pack: [...(base.pack ?? []), { id: "rope", kind: "equipment" }],
    items: [{ id: "ring-of-protection", attuned: true }],
  }

  const choices = respecChoicesSchema.parse(autoRespec(enriched, "wizard", "sage"))
  const rebuilt = respecSheet(enriched, choices)
  if ("problems" in rebuilt) assert.fail(rebuilt.problems.join("; "))

  assert.deepEqual(sheetProblems(rebuilt.sheet), [])
  assert.equal(rebuilt.sheet.class, "wizard")
  assert.equal(rebuilt.sheet.background, "sage")
  assert.equal(rebuilt.sheet.species, "human")
  assert.equal(rebuilt.sheet.level, 1)
  assert.equal(rebuilt.sheet.copper, 4250)
  assert.ok(rebuilt.sheet.pack?.some((e) => e.id === "rope"))
  assert.deepEqual(rebuilt.sheet.items, [{ id: "ring-of-protection", attuned: true }])
  // Wizard spellcasting derived cleanly.
  assert.deepEqual(slotsLeft({ type: "pc", sheet: rebuilt.sheet }).slice(0, 2), [2, 0])
})

test("respecSheet rebuilds level 5 martial into level 5 spellcaster and back, re-deriving HP, AC, proficiencies, and slots", () => {
  const fighter5: Sheet = {
    ...buildAtLevel("fighter", 5, "dwarf", "soldier"),
    copper: 12300,
    pack: [{ id: "healers-kit", kind: "equipment", count: 2 }],
    items: [{ id: "cloak-of-protection", attuned: true }],
  }
  const fDerived = deriveSheet(fighter5)
  assert.equal(fighter5.level, 5)
  assert.equal(spellcastingOf({ type: "pc", sheet: fighter5 }), undefined)

  // Respec Fighter 5 -> Wizard 5
  const toWizardChoices = respecChoicesSchema.parse(autoRespec(fighter5, "wizard", "sage"))
  assert.equal(toWizardChoices.levels?.length, 4)
  const wizRes = respecSheet(fighter5, toWizardChoices)
  if ("problems" in wizRes) assert.fail(wizRes.problems.join("; "))
  const wizard5 = wizRes.sheet
  const wDerived = deriveSheet(wizard5)

  assert.deepEqual(sheetProblems(wizard5), [])
  assert.equal(wizard5.level, 5)
  assert.equal(wizard5.class, "wizard")
  assert.equal(wizard5.species, "dwarf")
  assert.equal(wizard5.copper, 12300)
  assert.ok(wizard5.pack?.some((e) => e.id === "healers-kit" && e.count === 2))
  // Old Fighter armor stowed in pack so loot is never lost.
  if (fighter5.armor) assert.ok(wizard5.pack?.some((e) => e.id === fighter5.armor))
  assert.equal(wizard5.items?.[0]?.id, "cloak-of-protection")
  // Level 5 Wizard has 4/3/2 spell slots and lower HP than a d10 Fighter.
  assert.deepEqual(slotsLeft({ type: "pc", sheet: wizard5 }).slice(0, 3), [4, 3, 2])
  assert.ok(wDerived.hitPointMaximum < fDerived.hitPointMaximum)

  // Now attach a spellcaster-only attuned item (Pearl of Power) and respec Wizard 5 -> Barbarian 5.
  const casterWithPearl: Sheet = {
    ...wizard5,
    items: [
      ...(wizard5.items ?? []),
      { id: "pearl-of-power", attuned: true },
    ],
  }
  assert.deepEqual(sheetProblems(casterWithPearl), [])

  const toBarbChoices = respecChoicesSchema.parse(autoRespec(casterWithPearl, "barbarian", "soldier"))
  const barbRes = respecSheet(casterWithPearl, toBarbChoices)
  if ("problems" in barbRes) assert.fail(barbRes.problems.join("; "))
  assert.deepEqual(sheetProblems(barbRes.sheet), [])
  assert.equal(barbRes.sheet.class, "barbarian")
  assert.equal(barbRes.sheet.level, 5)
  assert.equal(spellcastingOf({ type: "pc", sheet: barbRes.sheet }), undefined)
  // Pearl of Power is still owned in items, cleanly un-attuned since Barbarian cannot attune to it!
  const pearl = barbRes.sheet.items?.find((i) => i.id === "pearl-of-power")
  assert.ok(pearl)
  assert.equal(pearl.attuned, undefined)
  // Cloak of Protection remains attuned!
  const cloak = barbRes.sheet.items?.find((i) => i.id === "cloak-of-protection")
  assert.equal(cloak?.attuned, true)
})

test("respecSheet supports point-buy ability scores and preserves zero copper", () => {
  const rogue3: Sheet = {
    ...buildAtLevel("rogue", 3, "halfling", "criminal"),
    copper: 0,
  }
  const auto = autoRespec(rogue3, "cleric", "acolyte")
  auto.level1 = {
    ...auto.level1,
    scoreMethod: "point-buy",
    abilityScores: { str: 15, dex: 8, con: 15, int: 8, wis: 15, cha: 8 },
    abilityIncrease: { wis: 2, cha: 1 },
  }
  const rebuilt = respecSheet(rogue3, auto)
  if ("problems" in rebuilt) assert.fail(rebuilt.problems.join("; "))
  assert.deepEqual(sheetProblems(rebuilt.sheet), [])
  assert.equal(rebuilt.sheet.level, 3)
  assert.equal(rebuilt.sheet.abilityScores.wis, 17)
  // Zero copper stays zero (does not reset to level-1 starting gold).
  assert.equal(rebuilt.sheet.copper, undefined)
})

test("respecSheet rejects invalid level counts, invalid level-1 scores, and invalid level-up picks", () => {
  const paladin4 = buildAtLevel("paladin", 4, "dragonborn", "noble")
  const valid = autoRespec(paladin4, "bard", "entertainer")

  // Wrong number of level-up steps (omitted for level 4).
  const missingLevels = respecSheet(paladin4, { ...valid, levels: undefined })
  assert.equal("problems" in missingLevels && missingLevels.problems.some((p) => p.includes("requires 3 level-up choices")), true)

  // Invalid point-buy budget at level 1.
  const badScores = respecSheet(paladin4, {
    ...valid,
    level1: { ...valid.level1, scoreMethod: "point-buy", abilityScores: { str: 15, dex: 15, con: 15, int: 15, wis: 8, cha: 8 } },
  })
  assert.equal("problems" in badScores && badScores.problems.some((p) => p.includes("27-point")), true)

  // Invalid subclass at level 3.
  const badSub = respecSheet(paladin4, {
    ...valid,
    levels: (valid.levels ?? []).map((lvl, idx) => (idx === 1 ? { ...lvl, subclass: "not-a-subclass" } : lvl)),
  })
  assert.equal("problems" in badSub && badSub.problems.some((p) => p.includes("level 3:")), true)
})

test("respecCharacter preserves identity & story, scales HP cleanly, and resets stale class resources", () => {
  const sheet = buildAtLevel("fighter", 3, "elf", "soldier")
  const oldMax = deriveSheet(sheet).hitPointMaximum
  const hero = {
    id: "hero-1",
    name: "Maren Vale",
    race: "Elf",
    archetype: "Fighter",
    appearance: "Silver-streaked braid and scarred knuckles.",
    personality: "Dry wit.",
    background: "Former bridge warden of Kordavos.",
    motivation: "Keep her oath.",
    behavior: "Stands between danger and her friends.",
    hitPoints: Math.floor(oldMax / 2),
    healthPercent: 50,
    featureUses: { "fighter-second-wind": 1 },
    spellSlots: [],
    sheet,
  }

  const res = respecCharacter(hero, autoRespec(sheet, "cleric", "acolyte"))
  if ("problems" in res) assert.fail(res.problems.join("; "))
  const next = res.character
  const newMax = deriveSheet(next.sheet).hitPointMaximum

  assert.equal(next.name, "Maren Vale")
  assert.equal(next.appearance, hero.appearance)
  assert.equal(next.background, hero.background)
  assert.equal(next.motivation, hero.motivation)
  assert.equal(next.archetype, "Cleric")
  assert.equal(next.sheet.level, 3)
  assert.equal(next.featureUses, undefined)
  assert.equal(next.spellSlots, undefined)
  assert.ok(next.hitPoints > 0 && next.hitPoints <= newMax)
  assert.equal(next.attributes.wisdom, next.sheet.abilityScores.wis)

  // Full HP stays full HP on respec.
  const fullRes = respecCharacter({ ...hero, hitPoints: oldMax, healthPercent: 100 }, autoRespec(sheet, "cleric", "acolyte"))
  if ("problems" in fullRes) assert.fail(fullRes.problems.join("; "))
  assert.equal(fullRes.character.hitPoints, newMax)
  assert.equal(fullRes.character.healthPercent, 100)
})
