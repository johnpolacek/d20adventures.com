import assert from "node:assert/strict"
import { test } from "node:test"
import {
  classLevelOf,
  classLevels,
  classPrerequisiteText,
  formatClassName,
  formatClassSummary,
  hitDicePool,
  isMulticlass,
  meetsClassPrerequisite,
  meetsMulticlassPrerequisites,
  MULTICLASS_SPELL_SLOTS,
  multiclassPrerequisiteProblems,
  multiclassSpellcasterLevel,
  multiclassSpellSlots,
  multiclassStructureProblems,
  primaryClassOf,
  proficiencyBonusForLevel,
  totalLevel,
} from "../../src/sheet/multiclass"
import { type Sheet, sheetSchema } from "../../src/sheet/sheet"

const scores = (str: number, dex: number, con: number, int: number, wis: number, cha: number) => ({ str, dex, con, int, wis, cha })

const baseFighter: Sheet = {
  class: "fighter",
  level: 3,
  subclass: "champion",
  species: "human",
  background: "soldier",
  abilityScores: scores(16, 12, 14, 14, 10, 10),
  classSkills: ["perception", "survival"],
  featureChoices: { "fighter-fighting-style": "defense" },
}

test("single-class sheets work seamlessly with zero migration", () => {
  const parsed = sheetSchema.parse(baseFighter)
  assert.equal(parsed.classes, undefined)
  assert.deepEqual(classLevels(parsed), [{ id: "fighter", level: 3, subclass: "champion" }])
  assert.equal(isMulticlass(parsed), false)
  assert.equal(classLevelOf(parsed, "fighter"), 3)
  assert.equal(classLevelOf(parsed, "wizard"), 0)
  assert.equal(totalLevel(parsed), 3)
  assert.equal(primaryClassOf(parsed).id, "fighter")
  assert.equal(formatClassName(parsed), "Fighter")
  assert.equal(formatClassSummary(parsed), "Fighter 3")
  assert.deepEqual(hitDicePool(parsed), [{ die: 10, count: 3 }])
  assert.deepEqual(multiclassStructureProblems(parsed), [])
})

test("multiclass sheet schema parses optional classes array and helpers compute totals", () => {
  const fighterWizard: Sheet = {
    ...baseFighter,
    level: 5,
    classes: [
      { id: "fighter", level: 3, subclass: "champion" },
      { id: "wizard", level: 2 },
    ],
  }
  const parsed = sheetSchema.parse(fighterWizard)
  assert.equal(isMulticlass(parsed), true)
  assert.equal(classLevelOf(parsed, "fighter"), 3)
  assert.equal(classLevelOf(parsed, "wizard"), 2)
  assert.equal(classLevelOf(parsed, "rogue"), 0)
  assert.equal(totalLevel(parsed), 5)
  assert.equal(primaryClassOf(parsed).id, "fighter")
  assert.equal(formatClassName(parsed), "Fighter 3 / Wizard 2")
  assert.equal(formatClassSummary(parsed), "Fighter 3 / Wizard 2")
  assert.deepEqual(hitDicePool(parsed), [
    { die: 10, count: 3 },
    { die: 6, count: 2 },
  ])
  assert.deepEqual(multiclassStructureProblems(parsed), [])
})

test("hitDicePool merges identical die sizes and tracks distinct die sizes separately (SRD 5.2.1 p. 25)", () => {
  const fighterPaladin: Sheet = {
    ...baseFighter,
    level: 10,
    classes: [
      { id: "fighter", level: 5, subclass: "champion" },
      { id: "paladin", level: 5, subclass: "oath-of-devotion" },
    ],
  }
  assert.deepEqual(hitDicePool(fighterPaladin), [{ die: 10, count: 10 }])

  const clericPaladin: Sheet = {
    ...baseFighter,
    class: "cleric",
    level: 10,
    subclass: "life-domain",
    classes: [
      { id: "cleric", level: 5, subclass: "life-domain" },
      { id: "paladin", level: 5, subclass: "oath-of-devotion" },
    ],
  }
  assert.deepEqual(hitDicePool(clericPaladin), [
    { die: 8, count: 5 },
    { die: 10, count: 5 },
  ])
})

test("SRD 5.2.1 multiclass prerequisites check both current class(es) and new class (>= 13)", () => {
  // Fighter (STR 16 or DEX 12 -> meets STR 13) + INT 14 -> qualifies for Wizard
  assert.equal(meetsMulticlassPrerequisites(baseFighter, "wizard"), true)
  assert.deepEqual(multiclassPrerequisiteProblems(baseFighter, "wizard"), [])

  // Fighter with STR 16, DEX 12, WIS 10 -> does NOT qualify for Druid (needs WIS 13)
  assert.equal(meetsMulticlassPrerequisites(baseFighter, "druid"), false)
  assert.deepEqual(multiclassPrerequisiteProblems(baseFighter, "druid"), ["Druid requires Wisdom 13+"])

  // Barbarian with STR 12, WIS 14 -> fails CURRENT class prerequisite when trying to branch into Druid
  const weakBarbarian: Sheet = {
    ...baseFighter,
    class: "barbarian",
    subclass: "path-of-the-berserker",
    abilityScores: scores(12, 14, 14, 10, 14, 10),
  }
  assert.equal(meetsMulticlassPrerequisites(weakBarbarian, "druid"), false)
  assert.deepEqual(multiclassPrerequisiteProblems(weakBarbarian, "druid"), ["Barbarian requires Strength 13+"])
  // Advancing in own existing class has no multiclass prerequisite gate
  assert.equal(meetsMulticlassPrerequisites(weakBarbarian, "barbarian"), true)

  // Fighter accepts STR 13+ OR DEX 13+ ("any")
  const dexWizard: Sheet = {
    ...baseFighter,
    class: "wizard",
    subclass: "evoker",
    abilityScores: scores(8, 13, 12, 16, 10, 10),
  }
  assert.equal(meetsClassPrerequisite(dexWizard.abilityScores, "fighter"), true)
  assert.equal(meetsMulticlassPrerequisites(dexWizard, "fighter"), true)
  assert.equal(classPrerequisiteText("fighter"), "Strength 13+ or Dexterity 13+")

  // Monk and Ranger require BOTH DEX 13+ AND WIS 13+ ("all")
  assert.equal(classPrerequisiteText("monk"), "Dexterity 13+ and Wisdom 13+")
  assert.equal(classPrerequisiteText("paladin"), "Strength 13+ and Charisma 13+")
  const almostMonk: Sheet = { ...baseFighter, abilityScores: scores(14, 14, 12, 10, 12, 10) }
  assert.equal(meetsMulticlassPrerequisites(almostMonk, "monk"), false)
  const readyMonk: Sheet = { ...baseFighter, abilityScores: scores(14, 14, 12, 10, 13, 10) }
  assert.equal(meetsMulticlassPrerequisites(readyMonk, "monk"), true)

  // Already multiclassed hero branching into a 3rd class checks ALL existing classes + the 3rd
  const clericRogue: Sheet = {
    ...baseFighter,
    class: "cleric",
    level: 4,
    subclass: undefined,
    abilityScores: scores(10, 14, 12, 14, 12, 10), // WIS 12 fails Cleric!
    classes: [
      { id: "cleric", level: 2 },
      { id: "rogue", level: 2 },
    ],
  }
  assert.equal(meetsMulticlassPrerequisites(clericRogue, "wizard"), false)
  assert.deepEqual(multiclassPrerequisiteProblems(clericRogue, "wizard"), ["Cleric requires Wisdom 13+"])
  // Continuing Cleric or Rogue is allowed
  assert.equal(meetsMulticlassPrerequisites(clericRogue, "cleric"), true)
  assert.equal(meetsMulticlassPrerequisites(clericRogue, "rogue"), true)
})

test("proficiencyBonusForLevel matches SRD 5.2.1 Character Advancement table", () => {
  assert.equal(proficiencyBonusForLevel(1), 2)
  assert.equal(proficiencyBonusForLevel(4), 2)
  assert.equal(proficiencyBonusForLevel(5), 3)
  assert.equal(proficiencyBonusForLevel(8), 3)
  assert.equal(proficiencyBonusForLevel(9), 4)
  assert.equal(proficiencyBonusForLevel(12), 4)
  assert.equal(proficiencyBonusForLevel(13), 5)
  assert.equal(proficiencyBonusForLevel(16), 5)
  assert.equal(proficiencyBonusForLevel(17), 6)
  assert.equal(proficiencyBonusForLevel(20), 6)
})

test("multiclass spell slot table matches SRD 5.2.1 pp. 25-26", () => {
  assert.equal(MULTICLASS_SPELL_SLOTS.length, 20)
  // SRD example: Ranger 4 / Sorcerer 3 -> caster level 5 -> 4/3/2
  const rangerSorcerer: Sheet = {
    ...baseFighter,
    class: "ranger",
    level: 7,
    classes: [
      { id: "ranger", level: 4, subclass: "hunter" },
      { id: "sorcerer", level: 3, subclass: "draconic-sorcery" },
    ],
  }
  assert.equal(multiclassSpellcasterLevel(rangerSorcerer), 5)
  assert.deepEqual(multiclassSpellSlots(rangerSorcerer).spellcasting.slice(0, 4), [4, 3, 2, 0])

  // Paladin 2 / Warlock 3 -> Paladin Spellcasting [2] + Warlock Pact Magic 2x level 2
  const paladinWarlock: Sheet = {
    ...baseFighter,
    class: "paladin",
    level: 5,
    classes: [
      { id: "paladin", level: 2 },
      { id: "warlock", level: 3, subclass: "fiend-patron" },
    ],
  }
  const pw = multiclassSpellSlots(paladinWarlock)
  assert.deepEqual(pw.spellcasting.slice(0, 3), [2, 0, 0])
  assert.deepEqual(pw.pact, { count: 2, level: 2 })
  assert.deepEqual(pw.combined.slice(0, 3), [2, 2, 0])

  // Level 20 full caster multiclass: Bard 10 / Sorcerer 10 -> 4/3/3/3/3/2/2/1/1
  const bardSorc: Sheet = {
    ...baseFighter,
    class: "bard",
    level: 20,
    classes: [
      { id: "bard", level: 10, subclass: "college-of-lore" },
      { id: "sorcerer", level: 10, subclass: "draconic-sorcery" },
    ],
  }
  assert.deepEqual(multiclassSpellSlots(bardSorc).spellcasting, [4, 3, 3, 3, 3, 2, 2, 1, 1])
})

test("multiclassStructureProblems catches malformed classes arrays", () => {
  const mismatchLevel: Sheet = {
    ...baseFighter,
    level: 5,
    classes: [
      { id: "fighter", level: 2 },
      { id: "wizard", level: 2 },
    ],
  }
  assert.deepEqual(multiclassStructureProblems(mismatchLevel), ["class levels sum to 4, and the sheet level is 5"])

  const mismatchPrimary: Sheet = {
    ...baseFighter,
    class: "fighter",
    level: 4,
    classes: [
      { id: "wizard", level: 2 },
      { id: "fighter", level: 2 },
    ],
  }
  assert.deepEqual(multiclassStructureProblems(mismatchPrimary), ['primary class "wizard" in classes does not match sheet class "fighter"'])

  const duplicateClass: Sheet = {
    ...baseFighter,
    level: 4,
    classes: [
      { id: "fighter", level: 2 },
      { id: "fighter", level: 2 },
    ],
  }
  assert.deepEqual(multiclassStructureProblems(duplicateClass), ["fighter is listed twice in classes"])
})
