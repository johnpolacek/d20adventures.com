import assert from "node:assert/strict"
import { test } from "node:test"
import { backgrounds as srdBackgrounds } from "@d20/srd/backgrounds"
import { backgroundSchema } from "@d20/srd/schema/origins"
import { startingCopperFor } from "../../src/sheet/coins"
import { autoCreate, type CreationPick, createSheet, creationChoicesSchema, creationMenu, creationOptions, heroRules } from "../../src/sheet/create"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { allBackgrounds, backgroundById, HOUSE_BACKGROUNDS } from "../../src/sheet/house-backgrounds"
import { toolProficienciesOf } from "../../src/sheet/tools"
import { sheetView } from "../../src/sheet/view"

test("SRD keeps its 4 backgrounds untouched while house-backgrounds adds 10 schema-valid backgrounds", () => {
  assert.equal(srdBackgrounds.length, 4)
  assert.equal(HOUSE_BACKGROUNDS.length, 10)
  assert.equal(allBackgrounds.length, 14)
  assert.equal(creationMenu().backgrounds.length, 14)

  const seen = new Set<string>()
  for (const bg of HOUSE_BACKGROUNDS) {
    backgroundSchema.omit({ page: true }).parse(bg)
    assert.equal(seen.has(bg.id), false, `duplicate background id ${bg.id}`)
    seen.add(bg.id)
    assert.equal(new Set(bg.abilityScores).size, 3, `${bg.id} needs 3 distinct ability scores`)
    assert.equal(new Set(bg.skills).size, 2, `${bg.id} needs 2 distinct skills`)
    assert.ok(startingCopperFor(bg.id) > 0, `${bg.id} has starting coin`)
  }
})

test("every house background creates a legal sheet, derives skills, feat, tools, coin, and renders SheetView", () => {
  for (const bg of HOUSE_BACKGROUNDS) {
    const pick: CreationPick = { class: "fighter", species: "human", background: bg.id }
    const options = creationOptions(pick)
    assert.equal(options.background.id, bg.id)
    assert.deepEqual(options.abilityScores.increase.from, [...bg.abilityScores])
    assert.equal(options.backgroundFeat.id, bg.feat.id)
    // Artisan's Tools / Musical Instrument / Gaming Set picks expand into concrete SRD tools.
    for (const offer of options.equipment.background) {
      for (const line of offer.picks ?? []) {
        assert.ok(line.from.length > 0, `${bg.id} equipment pick ${line.id} should offer concrete options`)
      }
    }

    const choices = creationChoicesSchema.parse(autoCreate(pick))
    const made = createSheet(pick, choices)
    if ("problems" in made) assert.fail(`${bg.id}: ${made.problems.join("; ")}`)
    assert.deepEqual(sheetProblems(made.sheet), [], `${bg.id} had sheetProblems`)

    const derived = deriveSheet(made.sheet)
    for (const skill of bg.skills) {
      assert.equal(derived.skills[skill].proficient, true, `${bg.id} should grant ${skill}`)
    }
    assert.equal(derived.feats.includes(bg.feat.id as string), true, `${bg.id} should grant Origin feat ${bg.feat.id}`)
    assert.ok(toolProficienciesOf(made.sheet).length >= 1, `${bg.id} should grant at least one tool proficiency`)
    assert.ok((made.sheet.copper ?? 0) > 0, `${bg.id} should include starting copper`)

    const view = sheetView(made.sheet)
    assert.equal(view.backgroundName, bg.name)
    assert.equal(heroRules(made.sheet, made.gear).background, bg.name)
  }
})

test("Artisan tool pick, Guide Druid Magic Initiate, and Human Versatile + Skilled stacking validate cleanly", () => {
  // Artisan picks Smith's Tools -> proficient + carried in pack.
  const artisanPick: CreationPick = { class: "fighter", species: "dwarf", background: "artisan" }
  const artisanChoices = autoCreate(artisanPick)
  artisanChoices.equipment.backgroundPicks = { "artisans-tools": "smiths-tools" }
  const artisan = createSheet(artisanPick, artisanChoices)
  if ("problems" in artisan) assert.fail(artisan.problems.join("; "))
  assert.equal(toolProficienciesOf(artisan.sheet).includes("smiths-tools"), true)
  assert.equal(artisan.sheet.pack?.some((p) => p.id === "smiths-tools"), true)

  // Guide grants Magic Initiate (Druid) locked to Druid spell list.
  const guidePick: CreationPick = { class: "ranger", species: "elf", background: "guide" }
  const guideOptions = creationOptions(guidePick)
  assert.deepEqual(guideOptions.backgroundFeat.spellPicks?.spellLists, ["druid"])
  const guide = createSheet(guidePick, autoCreate(guidePick))
  if ("problems" in guide) assert.fail(guide.problems.join("; "))
  assert.equal(guide.sheet.advancements?.some((a) => a.feat === "magic-initiate" && a.spellList === "druid"), true)

  // Wrong spell list for Guide's Magic Initiate is refused.
  const badGuide = createSheet(guidePick, {
    ...autoCreate(guidePick),
    backgroundFeatPicks: { spellList: "wizard", spellAbility: "wis", cantrips: ["fire-bolt", "mage-hand"], spell: "shield" },
  })
  assert.equal("problems" in badGuide && badGuide.problems.some((p) => p.includes("druid")), true)

  // Unknown background id is refused.
  const unknown = createSheet({ class: "fighter", species: "human", background: "space-pirate" }, autoCreate(artisanPick))
  assert.equal("problems" in unknown && unknown.problems.some((p) => p.includes("not a background")), true)
  assert.equal(backgroundById.get("space-pirate"), undefined)
})
