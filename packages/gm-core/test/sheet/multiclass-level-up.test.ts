import assert from "node:assert/strict"
import { test } from "node:test"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { applyLevelUp, levelUp, levelUpOptions } from "../../src/sheet/level-up"
import { autoChoices, levelUpChoicesSchema } from "../../src/sheet/milestone"
import { formatClassSummary, isMulticlass } from "../../src/sheet/multiclass"
import type { Sheet } from "../../src/sheet/sheet"
import { spellcastingFor, spellcastingOf } from "../../src/sheet/spells"
import { sheetView } from "../../src/sheet/view"

const scores = (str: number, dex: number, con: number, int: number, wis: number, cha: number) => ({ str, dex, con, int, wis, cha })

const ok = (result: ReturnType<typeof levelUp>): Sheet => {
  if ("problems" in result) assert.fail(result.problems.join("; "))
  return result.sheet
}

const fighter3: Sheet = {
  class: "fighter",
  level: 3,
  subclass: "champion",
  species: "human",
  background: "soldier",
  abilityScores: scores(16, 12, 14, 14, 10, 10),
  classSkills: ["perception", "survival"],
  otherSkills: ["arcana"],
  featureChoices: { "fighter-fighting-style": "defense" },
  armor: "chain-mail",
  shield: true,
}

test("levelUpOptions lists existing and new SRD classes with prerequisite status and blocks ineligible multiclassing", () => {
  const options = levelUpOptions(fighter3)
  assert.equal(options.level, 4)
  assert.equal(options.classId, "fighter")
  assert.equal(options.classLevel, 4)
  assert.equal(options.classSummary, "Fighter 4")
  assert.equal(options.classes.length, 12)

  // Existing class comes first and is eligible
  assert.equal(options.classes[0].id, "fighter")
  assert.equal(options.classes[0].existing, true)
  assert.equal(options.classes[0].nextLevel, 4)
  assert.equal(options.classes[0].eligible, true)

  // Wizard is eligible (STR 16 meets Fighter, INT 14 meets Wizard)
  const wizardOffer = options.classes.find((c) => c.id === "wizard")
  assert.ok(wizardOffer)
  assert.equal(wizardOffer.existing, false)
  assert.equal(wizardOffer.nextLevel, 1)
  assert.equal(wizardOffer.eligible, true)
  assert.equal(wizardOffer.reason, undefined)

  // Druid is ineligible (WIS 10 < 13) with a clear disabled reason
  const druidOffer = options.classes.find((c) => c.id === "druid")
  assert.ok(druidOffer)
  assert.equal(druidOffer.eligible, false)
  assert.equal(druidOffer.reason, "Druid requires Wisdom 13+")

  // Attempting to multiclass into Druid is refused with the prerequisite problem
  const refused = applyLevelUp(fighter3, { class: "druid" })
  assert.ok("problems" in refused)
  assert.deepEqual(refused.problems, ["Druid requires Wisdom 13+"])
})

test("single-class level up stays 100% backwards-compatible with no classes array added", () => {
  const choices = autoChoices(fighter3)
  assert.equal(choices.class, undefined)
  const fighter4 = ok(levelUp(fighter3, choices))
  assert.equal(fighter4.classes, undefined)
  assert.equal(fighter4.level, 4)
  assert.equal(isMulticlass(fighter4), false)
  assert.deepEqual(sheetProblems(fighter4), [])
})

test("Fighter 3 branches into Wizard 1 -> Wizard 2 -> Fighter 4 -> Wizard 3 (Evoker)", () => {
  // Step 1: Fighter 3 -> Fighter 3 / Wizard 1
  const wiz1Opts = levelUpOptions(fighter3, "wizard")
  assert.equal(wiz1Opts.level, 4)
  assert.equal(wiz1Opts.classId, "wizard")
  assert.equal(wiz1Opts.classLevel, 1)
  assert.equal(wiz1Opts.classSummary, "Fighter 3 / Wizard 1")
  assert.equal(wiz1Opts.cantrips?.count, 3)
  assert.equal(wiz1Opts.spellbook?.count, 6)
  assert.equal(wiz1Opts.spells?.count, 4)
  assert.ok(wiz1Opts.features.some((f) => f.id === "wizard-arcane-recovery"))

  const fw4 = ok(
    applyLevelUp(fighter3, {
      class: "wizard",
      cantrips: ["fire-bolt", "mage-hand", "light"],
      spellbook: ["shield", "magic-missile", "detect-magic", "identify", "mage-armor", "sleep"],
      spells: ["shield", "magic-missile", "detect-magic", "mage-armor"],
    })
  )
  assert.deepEqual(sheetProblems(fw4), [])
  assert.equal(formatClassSummary(fw4), "Fighter 3 / Wizard 1")
  // HP: Fighter L1 (10+2=12) + Fighter L2-3 (16) + Wizard L1 (4+2=6) = 34
  assert.equal(deriveSheet(fw4).hitPointMaximum, 34)
  assert.deepEqual(spellcastingOf({ type: "pc", sheet: fw4 })?.slots.slice(0, 2), [2, 0])

  // Step 2: Fighter 3 / Wizard 1 -> Fighter 3 / Wizard 2 (gains Scholar Expertise + 2 book + 1 prepared)
  const wiz2Opts = levelUpOptions(fw4, "wizard")
  assert.equal(wiz2Opts.level, 5)
  assert.equal(wiz2Opts.classLevel, 2)
  assert.equal(wiz2Opts.classSummary, "Fighter 3 / Wizard 2")
  assert.equal(wiz2Opts.expertise?.length, 1)
  assert.equal(wiz2Opts.spellbook?.count, 2)
  assert.equal(wiz2Opts.spells?.count, 1)

  const fw5 = ok(
    applyLevelUp(fw4, {
      class: "wizard",
      expertise: ["arcana"],
      spellbook: ["feather-fall", "find-familiar"],
      spells: ["sleep"],
    })
  )
  assert.deepEqual(sheetProblems(fw5), [])
  assert.equal(deriveSheet(fw5).proficiencyBonus, 3)
  assert.equal(deriveSheet(fw5).hitPointMaximum, 40)
  assert.equal(sheetView(fw5).className, "Fighter 3 / Wizard 2")

  // Step 3: Fighter 3 / Wizard 2 -> Fighter 4 / Wizard 2 (Fighter 4 ASI!)
  const fig4Opts = levelUpOptions(fw5, "fighter")
  assert.equal(fig4Opts.level, 6)
  assert.equal(fig4Opts.classLevel, 4)
  assert.equal(fig4Opts.classSummary, "Fighter 4 / Wizard 2")
  assert.ok(fig4Opts.feat)
  assert.equal(fig4Opts.spells, undefined)
  assert.equal(fig4Opts.spellbook, undefined)

  const fw6 = ok(
    applyLevelUp(fw5, {
      class: "fighter",
      feat: "ability-score-improvement",
      abilities: { int: 2 },
    })
  )
  assert.deepEqual(sheetProblems(fw6), [])
  assert.equal(fw6.abilityScores.int, 16)
  assert.equal(deriveSheet(fw6).hitPointMaximum, 48) // +8 (Fighter d10 avg 6 + 2 CON)

  // Step 4: Fighter 4 / Wizard 2 -> Fighter 4 / Wizard 3 (Evoker subclass + Evocation Savant + L2 spells!)
  const wiz3Opts = levelUpOptions(fw6, "wizard")
  assert.equal(wiz3Opts.level, 7)
  assert.equal(wiz3Opts.classLevel, 3)
  assert.equal(wiz3Opts.classSummary, "Fighter 4 / Wizard 3")
  assert.ok(wiz3Opts.subclass?.some((s) => s.id === "evoker"))
  assert.equal(wiz3Opts.spellbook?.count, 4) // 2 regular + 2 Evocation Savant
  assert.equal(wiz3Opts.spellbook?.evocation, 2)
  assert.equal(wiz3Opts.spells?.highestLevel, 2)

  const fw7 = ok(applyLevelUp(fw6, autoChoices(fw6, "wizard")))
  assert.deepEqual(sheetProblems(fw7), [])
  assert.equal(formatClassSummary(fw7), "Fighter 4 / Wizard 3")
  assert.deepEqual(spellcastingOf({ type: "pc", sheet: fw7 })?.slots.slice(0, 3), [4, 2, 0])
})

test("Cleric 2 branches into Bard 1 (dual caster + multiclass skill + musical instrument) and Rogue 1 (Thieves' Tools + Expertise)", () => {
  const cleric2: Sheet = {
    class: "cleric",
    level: 2,
    species: "human",
    background: "acolyte",
    abilityScores: scores(10, 14, 12, 10, 16, 14),
    classSkills: ["history", "medicine"],
    featureChoices: { "cleric-divine-order": "protector" },
    cantrips: ["guidance", "sacred-flame", "spare-the-dying"],
    spells: ["bless", "cure-wounds", "guiding-bolt", "healing-word", "shield-of-faith"],
  }
  assert.deepEqual(sheetProblems(cleric2), [])

  // Branch into Bard 1: gains Light armor, 1 any skill, 1 musical instrument, 2 Bard cantrips, 4 L1 Bard spells
  const bardOpts = levelUpOptions(cleric2, "bard")
  assert.equal(bardOpts.classSummary, "Cleric 2 / Bard 1")
  assert.equal(bardOpts.skills?.count, 1)
  assert.equal(bardOpts.tools?.count, 1)
  assert.ok(bardOpts.tools?.from.some((t) => t.id === "lute"))
  assert.equal(bardOpts.cantrips?.count, 2)
  assert.equal(bardOpts.spells?.count, 4)
  assert.ok(bardOpts.multiclassProficiencies?.includes("Light armor"))

  const bardChoices = autoChoices(cleric2, "bard")
  // Schema validates multiclass choices including `class` and `tools`
  assert.doesNotThrow(() => levelUpChoicesSchema.parse(bardChoices))
  const clericBard = ok(applyLevelUp(cleric2, bardChoices))
  assert.deepEqual(sheetProblems(clericBard), [])
  assert.equal(formatClassSummary(clericBard), "Cleric 2 / Bard 1")
  // Combined caster level 3 -> 4 L1 slots, 2 L2 slots
  assert.deepEqual(spellcastingOf({ type: "pc", sheet: clericBard })?.slots.slice(0, 3), [4, 2, 0])
  // Per-class spellcasting abilities preserved (WIS for Cleric, CHA for Bard)
  assert.equal(spellcastingFor({ type: "pc", sheet: clericBard }, "guiding-bolt")?.ability, "wis")
  const bardSpellId = clericBard.classes?.[1]?.spells?.[0]
  assert.ok(bardSpellId)
  assert.equal(spellcastingFor({ type: "pc", sheet: clericBard }, bardSpellId)?.ability, "cha")
  // Chosen musical instrument added to tool proficiencies
  assert.ok(bardChoices.tools?.[0] && deriveSheet(clericBard).toolProficiencies.includes(bardChoices.tools[0]))

  // Branch into Rogue 1: gains 1 Rogue skill, Thieves' Tools automatically, 2 Expertise, Weapon Mastery
  const rogueChoices = autoChoices(cleric2, "rogue")
  assert.doesNotThrow(() => levelUpChoicesSchema.parse(rogueChoices))
  const clericRogue = ok(applyLevelUp(cleric2, rogueChoices))
  assert.deepEqual(sheetProblems(clericRogue), [])
  assert.equal(formatClassSummary(clericRogue), "Cleric 2 / Rogue 1")
  assert.equal(deriveSheet(clericRogue).toolProficiencies.includes("thieves-tools"), true)
  assert.equal(clericRogue.expertise?.length, 2)
})
