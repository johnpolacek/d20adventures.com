import assert from "node:assert/strict"
import { test } from "node:test"
import { classIds } from "@d20/srd"
import { classById, classes as srdClasses } from "@d20/srd/classes"
import { spellById } from "@d20/srd/spells"
import { subclasses as srdSubclasses } from "@d20/srd/subclasses"
import { aboutFeature, aboutSubclass } from "../../src/sheet/about"
import { autoCreate, createSheet } from "../../src/sheet/create"
import { deriveSheet, featuresOf, highestSlotLevel, sheetProblems } from "../../src/sheet/derive"
import {
  allSubclasses,
  classFeatureById,
  HOUSE_SUBCLASS_FEATURES,
  HOUSE_SUBCLASSES,
  houseSubclasses,
  isHouseSubclass,
  subclassById,
  subclassesForClass,
} from "../../src/sheet/house-subclasses"
import { applyLevelUp, levelUp, levelUpOptions } from "../../src/sheet/level-up"
import { autoChoices } from "../../src/sheet/milestone"
import { autoRespec, respecSheet } from "../../src/sheet/respec"
import type { Sheet } from "../../src/sheet/sheet"
import { sheetView } from "../../src/sheet/view"

function buildToLevel(classId: (typeof classIds)[number], targetLevel: number, subclassId: string): Sheet {
  const pick = { class: classId, species: "human", background: "sage" }
  const created = createSheet(pick, autoCreate(pick))
  if ("problems" in created) assert.fail(`${classId} L1 failed: ${created.problems.join("; ")}`)
  let sheet = created.sheet
  for (let lvl = 2; lvl <= targetLevel; lvl++) {
    const choices = autoChoices(sheet, undefined, subclassId)
    const next = applyLevelUp(sheet, choices)
    if ("problems" in next) assert.fail(`${classId} (${subclassId}) L${lvl} failed: ${next.problems.join("; ")}`)
    sheet = next.sheet
  }
  return sheet
}

test("registry keeps @d20/srd untouched and gives every one of the 12 classes 3 subclasses (1 SRD + 2 house)", () => {
  assert.equal(srdSubclasses.length, 12)
  assert.equal(HOUSE_SUBCLASSES.length, 24)
  assert.equal(houseSubclasses.length, 24)
  assert.equal(allSubclasses.length, 36)
  assert.equal(new Set(allSubclasses.map((s) => s.id)).size, 36)

  for (const classId of classIds) {
    const subs = subclassesForClass(classId)
    assert.equal(subs.length, 3, `${classId} should have 3 subclasses`)
    assert.equal(isHouseSubclass(subs[0].id), false, `${classId}'s first subclass should be SRD`)
    assert.equal(isHouseSubclass(subs[1].id), true, `${classId}'s second subclass should be house`)
    assert.equal(isHouseSubclass(subs[2].id), true, `${classId}'s third subclass should be house`)
    for (const sub of subs) {
      assert.equal(subclassById.get(sub.id)?.name, sub.name)
      assert.ok(aboutSubclass(sub.id), `aboutSubclass(${sub.id}) should describe the subclass`)
    }
  }
})

test("every house subclass matches its class's exact SRD subclass progression levels, valid features, and valid alwaysPrepared spells", () => {
  const featureIds = new Set(HOUSE_SUBCLASS_FEATURES.map((f) => f.id))
  assert.equal(featureIds.size, HOUSE_SUBCLASS_FEATURES.length, "no duplicate house feature ids")

  for (const sub of HOUSE_SUBCLASSES) {
    const cls = classById.get(sub.class)
    assert.ok(cls, `class ${sub.class} exists`)
    const expectedLevels = [sub.level, ...cls.levels.filter((row) => row.subclassFeature).map((row) => row.level)]
    const actualLevels = sub.features.map((group) => group.level)
    assert.deepEqual(actualLevels, expectedLevels, `${sub.id} progression levels must match ${cls.id} (${expectedLevels.join(",")})`)

    for (const group of sub.features) {
      assert.ok(group.features.length >= 1, `${sub.id} level ${group.level} must grant at least one feature`)
      for (const fid of group.features) {
        const feature = classFeatureById.get(fid)
        assert.ok(feature, `${sub.id} feature ${fid} must exist in classFeatureById`)
        assert.equal(feature.class, sub.class, `${fid}.class`)
        assert.equal(feature.subclass, sub.id, `${fid}.subclass`)
        assert.equal(feature.level, group.level, `${fid}.level`)
        assert.ok(feature.levels.includes(group.level), `${fid}.levels includes ${group.level}`)
        assert.ok(aboutFeature(fid), `aboutFeature(${fid}) should return description`)
      }
    }

    if (sub.alwaysPrepared) {
      assert.ok(cls.spellcasting, `${sub.id} has alwaysPrepared so ${cls.id} must have spellcasting`)
      const seenSpells = new Set<string>()
      for (const group of sub.alwaysPrepared) {
        const maxSlot = highestSlotLevel(cls, group.level)
        for (const spellId of group.spells) {
          const spell = spellById.get(spellId)
          assert.ok(spell, `${sub.id} alwaysPrepared spell "${spellId}" must exist in SRD`)
          assert.ok(spell.level >= 1, `${sub.id} alwaysPrepared spell "${spellId}" should be leveled (not cantrip)`)
          assert.ok(spell.level <= maxSlot, `${sub.id} spell "${spellId}" (L${spell.level}) exceeds ${cls.id} L${group.level} max slot L${maxSlot}`)
          assert.equal(seenSpells.has(spellId), false, `${sub.id} duplicate alwaysPrepared spell "${spellId}"`)
          seenSpells.add(spellId)
        }
      }
    }
  }
})

test("all 24 house subclasses level cleanly from 1 to 20 with zero sheetProblems and full derivation & sheetView", () => {
  for (const cls of srdClasses) {
    const subs = subclassesForClass(cls.id)
    // Verify levelUpOptions offers all 3 subclasses at level 3
    const lvl2 = buildToLevel(cls.id, 2, subs[0].id)
    const opts = levelUpOptions(lvl2)
    assert.deepEqual(
      opts.subclass?.map((s) => s.id),
      subs.map((s) => s.id),
      `${cls.id} level 3 should offer all 3 subclasses`
    )

    for (const sub of subs.slice(1)) {
      const sheet20 = buildToLevel(cls.id, 20, sub.id)
      assert.deepEqual(sheetProblems(sheet20), [], `${sub.id} L20 should have zero sheetProblems`)
      assert.equal(sheet20.subclass, sub.id)

      const derived = deriveSheet(sheet20)
      const featureList = featuresOf(sheet20)
      for (const group of sub.features) {
        for (const fid of group.features) {
          assert.ok(derived.classFeatures.includes(fid), `${sub.id} L20 derived.classFeatures includes ${fid}`)
          assert.ok(featureList.some((f) => f.id === fid), `${sub.id} L20 featuresOf includes ${fid}`)
        }
      }
      for (const group of sub.alwaysPrepared ?? []) {
        for (const spellId of group.spells) {
          assert.ok(derived.alwaysPrepared.includes(spellId), `${sub.id} L20 alwaysPrepared includes ${spellId}`)
          assert.ok(derived.preparedSpells.includes(spellId), `${sub.id} L20 preparedSpells includes ${spellId}`)
        }
      }

      const view = sheetView(sheet20)
      assert.equal(view.subclassName, sub.name)
      assert.ok(view.features.some((f) => f.from === sub.name), `${sub.id} sheetView lists features from ${sub.name}`)
    }
  }
})

test("wrong-class and unknown house subclasses are rejected by sheetProblems and levelUp", () => {
  const fighter2 = buildToLevel("fighter", 2, "tactician")
  const bad = levelUp(fighter2, { subclass: "abjurer" })
  assert.ok("problems" in bad)
  assert.ok(bad.problems.some((p) => p.includes("not a Fighter subclass")))

  const fighter3 = buildToLevel("fighter", 3, "tactician")
  assert.deepEqual(sheetProblems({ ...fighter3, subclass: "nonexistent-subclass" }), ['"nonexistent-subclass" is not a Fighter subclass'])
})

test("multiclassing and respec support house subclasses cleanly", () => {
  // Build Fighter 3 (Tactician) with INT 14 so eligible to multiclass into Wizard, then advance to Wizard 3 (Diviner)
  const pick = { class: "fighter" as const, species: "human", background: "guard" }
  const created = createSheet(pick, {
    ...autoCreate(pick),
    abilityScores: { str: 15, dex: 12, con: 14, int: 13, wis: 10, cha: 8 },
    abilityIncrease: { str: 2, int: 1 },
    classSkills: ["history", "intimidation"],
  })
  if ("problems" in created) assert.fail(created.problems.join("; "))
  let sheet = created.sheet
  for (let lvl = 2; lvl <= 3; lvl++) {
    const res = applyLevelUp(sheet, autoChoices(sheet, "fighter", "tactician"))
    if ("problems" in res) assert.fail(res.problems.join("; "))
    sheet = res.sheet
  }
  assert.equal(sheet.subclass, "tactician")

  for (let wizLvl = 1; wizLvl <= 3; wizLvl++) {
    const res = applyLevelUp(sheet, autoChoices(sheet, "wizard", "diviner"))
    if ("problems" in res) assert.fail(`Wizard ${wizLvl}: ${res.problems.join("; ")}`)
    sheet = res.sheet
  }
  assert.deepEqual(sheetProblems(sheet), [])
  const derived = deriveSheet(sheet)
  assert.ok(derived.classFeatures.includes("tactician-battle-dice"))
  assert.ok(derived.classFeatures.includes("diviner-portent"))
  assert.ok(derived.alwaysPrepared.includes("augury"))

  const view = sheetView(sheet)
  assert.deepEqual(
    view.classes?.map((c) => [c.id, c.level, c.subclassName]),
    [
      ["fighter", 3, "Tactician"],
      ["wizard", 3, "Diviner"],
    ]
  )

  // Respec level 6 hero into a level 6 Storm Domain Cleric
  const respecChoices = autoRespec(sheet, "cleric", "acolyte", "storm-domain")
  const rebuilt = respecSheet(sheet, respecChoices)
  if ("problems" in rebuilt) assert.fail(rebuilt.problems.join("; "))
  assert.equal(rebuilt.sheet.class, "cleric")
  assert.equal(rebuilt.sheet.subclass, "storm-domain")
  assert.equal(rebuilt.sheet.level, 6)
  assert.deepEqual(sheetProblems(rebuilt.sheet), [])
  const rebuiltDerived = deriveSheet(rebuilt.sheet)
  assert.ok(rebuiltDerived.armorTraining.includes("heavy"))
  assert.ok(rebuiltDerived.resistances.includes("lightning"))
  assert.ok(rebuiltDerived.resistances.includes("thunder"))
  assert.equal(sheetView(rebuilt.sheet).subclassName, "Storm Domain")
})
