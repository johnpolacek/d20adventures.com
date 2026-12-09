import assert from "node:assert/strict"
import { test } from "node:test"
import { checkBonus, checkBonusParts, checkName, resolveCheck, sheetModes } from "../../src/sheet/check"
import { classD20Floor } from "../../src/sheet/class-rules"
import { cunningStrikesOf } from "../../src/sheet/classes/rogue"
import { autoCreate, createSheet } from "../../src/sheet/create"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import type { Sheet } from "../../src/sheet/sheet"
import { carriesTool, toolProficienciesOf } from "../../src/sheet/tools"
import { sheetView } from "../../src/sheet/view"

const rogueSheet = (overrides: Partial<Sheet> = {}): Sheet => ({
  class: "rogue",
  level: 1,
  species: "halfling",
  background: "criminal",
  abilityScores: { str: 10, dex: 16, con: 14, int: 12, wis: 10, cha: 14 },
  classSkills: ["acrobatics", "deception", "perception", "persuasion"],
  expertise: ["stealth", "sleight-of-hand"],
  armor: "leather-armor",
  weapons: ["dagger"],
  weaponMasteries: ["dagger"],
  pack: [{ id: "thieves-tools", kind: "equipment" }],
  ...overrides,
})

test("deriveSheet grants fixed class and background tool proficiencies with zero migration", () => {
  const derived = deriveSheet(rogueSheet())
  assert.ok(derived.toolProficiencies.includes("thieves-tools"))
  assert.deepEqual(sheetProblems(rogueSheet()), [])

  const druid: Sheet = {
    class: "druid",
    level: 1,
    species: "dwarf",
    background: "acolyte",
    abilityScores: { str: 10, dex: 12, con: 14, int: 10, wis: 16, cha: 12 },
    classSkills: ["nature", "perception"],
    cantrips: ["produce-flame", "guidance"],
    spells: ["cure-wounds", "entangle", "faerie-fire", "goodberry"],
  }
  const druidTools = deriveSheet(druid).toolProficiencies
  assert.ok(druidTools.includes("herbalism-kit"))
  assert.ok(druidTools.includes("calligraphers-supplies"))
})

test("SRD 5.2.1 tool + skill proficiency synergy grants Advantage without double-stacking PB", () => {
  const rogue = { type: "pc" as const, sheet: rogueSheet() }
  const check = { kind: "tool" as const, tool: "thieves-tools", skill: "sleight-of-hand" as const }
  // Dex +3, Proficiency +2, Expertise +2 = +7 (no third PB from tool proficiency)
  assert.equal(checkBonus(rogue, check), 7)
  assert.equal(checkName(check), "Thieves’ Tools (Sleight of Hand)")
  const modes = sheetModes(rogue, check)
  assert.equal(modes.length, 1)
  assert.equal(modes[0].mode, "advantage")
  assert.match(modes[0].from, /Thieves’ Tools \+ Sleight of Hand/)
  const parts = checkBonusParts(rogue, check)
  assert.equal(
    parts?.reduce((sum, p) => sum + p.value, 0),
    7
  )
})

test("tool-only proficiency adds PB once without Advantage when lacking the paired skill", () => {
  const rogue = {
    type: "pc" as const,
    sheet: rogueSheet({
      background: "soldier",
      classSkills: ["acrobatics", "deception", "perception", "persuasion"],
      expertise: ["acrobatics", "perception"],
      toolProficiencies: ["dice-set"],
    }),
  }
  const check = { kind: "tool" as const, tool: "thieves-tools", skill: "sleight-of-hand" as const }
  // Rogue has thieves-tools from class, lacks sleight-of-hand -> Dex +3 + PB +2 = +5, no synergy Advantage
  assert.equal(checkBonus(rogue, check), 5)
  assert.equal(sheetModes(rogue, check).length, 0)
})

test("Bard Jack of All Trades applies to unproficient tool checks", () => {
  const bard: Sheet = {
    class: "bard",
    level: 2,
    species: "human",
    background: "acolyte",
    abilityScores: { str: 8, dex: 14, con: 12, int: 13, wis: 10, cha: 16 },
    classSkills: ["deception", "performance", "persuasion"],
    cantrips: ["vicious-mockery", "minor-illusion"],
    spells: ["healing-word", "faerie-fire", "dissonant-whispers", "charm-person", "disguise-self"],
    toolProficiencies: ["lute", "flute", "drum"],
    pack: [{ id: "thieves-tools", kind: "equipment" }],
  }
  // Dex +2 + Jack of All Trades (+1 at PB 2) = +3
  assert.equal(checkBonus({ type: "pc", sheet: bard }, { kind: "tool", tool: "thieves-tools" }), 3)
  assert.equal(checkBonus({ type: "pc", sheet: bard }, { kind: "tool", tool: "lute" }), 5) // Cha +3 + PB +2
})

test("Rogue Reliable Talent applies to proficient tool checks and Cunning Strike Poison unlocks with Poisoner's Kit", () => {
  const highRogue = {
    type: "pc" as const,
    sheet: rogueSheet({
      level: 7,
      subclass: "thief",
      expertise: ["stealth", "sleight-of-hand", "acrobatics", "perception"],
      advancements: [{ level: 4, feat: "ability-score-improvement", abilities: { dex: 2 } }],
      pack: [{ id: "thieves-tools", kind: "equipment" }],
    }),
  }
  const toolCheck = { kind: "tool" as const, tool: "thieves-tools" }
  assert.equal(classD20Floor(highRogue, toolCheck), 10)
  const rolled = resolveCheck({ dice: [2], bonus: checkBonus(highRogue, toolCheck), dc: 15, least: classD20Floor(highRogue, toolCheck) })
  assert.equal(rolled.natural, 10)
  assert.equal(rolled.success, true)

  // Without Poisoner's Kit, Poison is not offered; with Poisoner's Kit in pack, it is offered.
  assert.equal(cunningStrikesOf(highRogue).includes("poison"), false)
  const withKit = {
    ...highRogue,
    sheet: { ...highRogue.sheet, pack: [...(highRogue.sheet.pack ?? []), { id: "poisoners-kit", kind: "equipment" as const }] },
  }
  assert.equal(carriesTool(withKit, "poisoners-kit"), true)
  assert.equal(cunningStrikesOf(withKit).includes("poison"), true)
})

test("hero creation places starting tools in sheet.pack and derives toolProficiencies cleanly", () => {
  const pick = { class: "rogue" as const, species: "halfling", background: "criminal" }
  const created = createSheet(pick, autoCreate(pick))
  assert.ok("sheet" in created)
  assert.equal(carriesTool({ sheet: created.sheet }, "thieves-tools"), true)
  assert.ok(toolProficienciesOf(created.sheet).includes("thieves-tools"))

  const view = sheetView(created.sheet)
  const tt = view.tools.find((t) => t.id === "thieves-tools")
  assert.ok(tt)
  assert.equal(tt.proficient, true)
  assert.equal(tt.carried, true)
})

test("sheetProblems rejects invalid or duplicate tool proficiencies", () => {
  const bad = rogueSheet({ toolProficiencies: ["not-a-tool"] })
  assert.ok(sheetProblems(bad).some((p) => p.includes("not-a-tool")))
  const dup = rogueSheet({ toolProficiencies: ["lute", "lute"] })
  assert.ok(sheetProblems(dup).some((p) => p.includes("twice")))
})
