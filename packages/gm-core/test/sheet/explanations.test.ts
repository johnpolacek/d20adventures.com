import assert from "node:assert/strict"
import { test } from "node:test"
import { CREATION_CLASSES, type CreationPick, creationMenu, creationOptions } from "../../src/sheet/create"

const assertNonEmpty = (value: string | undefined, label: string) => {
  assert.equal(typeof value, "string", `${label} must have a string summary`)
  assert.ok((value ?? "").trim().length >= 8, `${label} summary too short: "${value ?? ""}"`)
}

test("every class, species, and background in creationMenu carries an in-play mechanical explanation", () => {
  const menu = creationMenu()
  for (const cls of menu.classes) {
    assertNonEmpty(cls.summary, `class ${cls.id}`)
    assert.match(cls.summary, /Hit Die/, `class ${cls.id} should mention its Hit Die`)
  }
  for (const sp of menu.species) {
    assertNonEmpty(sp.summary, `species ${sp.id}`)
    assert.match(sp.summary, /ft speed/, `species ${sp.id} should mention speed`)
  }
  for (const bg of menu.backgrounds) {
    assertNonEmpty(bg.summary, `background ${bg.id}`)
    assert.match(bg.summary, /Feat:/, `background ${bg.id} should mention its Origin feat`)
    assert.match(bg.summary, /Skills:/, `background ${bg.id} should mention its skills`)
    assert.match(bg.summary, /Tool:/, `background ${bg.id} should mention its tool`)
  }
})

test("every offered choice in creationOptions carries a non-empty mechanical explanation across all classes, species, and backgrounds", () => {
  const menu = creationMenu()

  // Check every class (paired with Human + Acolyte so speciesFeat, size, and spell picks all appear)
  for (const cls of CREATION_CLASSES) {
    const pick: CreationPick = { class: cls, species: "human", background: "acolyte" }
    const opt = creationOptions(pick)
    assertNonEmpty(opt.class.summary, `${cls} class`)
    assertNonEmpty(opt.species.summary, `${cls} species`)
    assertNonEmpty(opt.background.summary, `${cls} background`)
    for (const f of opt.features) assertNonEmpty(f.summary, `${cls} feature ${f.id}`)
    for (const m of opt.abilityScores.methods) assertNonEmpty(opt.abilityScores.methodSummaries[m], `${cls} method ${m}`)
    for (const sz of opt.size ?? []) assertNonEmpty(opt.sizeSummaries?.[sz], `${cls} size ${sz}`)
    for (const sk of opt.skills.from) assertNonEmpty(sk.summary, `${cls} skill ${sk.id}`)
    for (const sk of opt.skills.background) assertNonEmpty(sk.summary, `${cls} bg skill ${sk.id}`)
    assertNonEmpty(opt.backgroundFeat.summary, `${cls} background feat ${opt.backgroundFeat.id}`)
    for (const sk of opt.backgroundFeat.skillPicks?.from ?? []) assertNonEmpty(sk.summary, `${cls} bg feat skill ${sk.id}`)
    if (opt.speciesFeat) {
      assertNonEmpty(opt.speciesFeat.trait.summary, `${cls} species feat trait`)
      for (const feat of opt.speciesFeat.feats) {
        assertNonEmpty(feat.summary, `${cls} origin feat ${feat.id}`)
        for (const sk of feat.skillPicks?.from ?? []) assertNonEmpty(sk.summary, `${cls} feat ${feat.id} skill ${sk.id}`)
      }
    }
    for (const exp of opt.expertise ?? []) {
      assertNonEmpty(exp.feature.summary, `${cls} expertise feature`)
      for (const sk of exp.from) assertNonEmpty(sk.summary, `${cls} expertise skill ${sk.id}`)
    }
    for (const fc of opt.featureChoices ?? []) {
      assertNonEmpty(fc.feature.summary, `${cls} featureChoice ${fc.feature.id}`)
      for (const o of fc.options) {
        assertNonEmpty(o.summary, `${cls} featureChoice ${fc.feature.id} option ${o.id}`)
        for (const c of o.cantrips?.from ?? []) assertNonEmpty(c.summary, `${cls} option ${o.id} cantrip ${c.id}`)
      }
    }
    for (const fp of opt.featurePicks ?? []) {
      assertNonEmpty(fp.feature.summary, `${cls} featurePicks ${fp.feature.id}`)
      for (const o of fp.options) {
        assertNonEmpty(o.summary, `${cls} featurePicks ${fp.feature.id} option ${o.id}`)
        for (const c of o.cantrips ?? []) assertNonEmpty(c.summary, `${cls} pick ${o.id} cantrip ${c.id}`)
        for (const feat of o.feats ?? []) assertNonEmpty(feat.summary, `${cls} pick ${o.id} feat ${feat.id}`)
        for (const sp of o.book?.from ?? []) assertNonEmpty(sp.summary, `${cls} book spell ${sp.id}`)
      }
    }
    for (const sp of opt.cantrips?.from ?? []) assertNonEmpty(sp.summary, `${cls} cantrip ${sp.id}`)
    for (const sp of opt.spells?.from ?? []) assertNonEmpty(sp.summary, `${cls} spell ${sp.id}`)
    for (const sp of opt.spellbook?.from ?? []) assertNonEmpty(sp.summary, `${cls} spellbook ${sp.id}`)
    for (const wm of opt.weaponMasteries?.from ?? []) assertNonEmpty(wm.summary, `${cls} weapon mastery ${wm.id}`)
    for (const eq of [...opt.equipment.class, ...opt.equipment.background]) {
      assertNonEmpty(eq.summary, `${cls} equipment option ${eq.option}`)
      for (const line of eq.picks ?? []) {
        for (const item of line.from) assertNonEmpty(item.summary, `${cls} equip pick ${line.id}:${item.id}`)
      }
    }
    for (const lang of [...opt.languages.known, ...opt.languages.standardFrom, ...(opt.languages.rareFrom ?? [])]) {
      assertNonEmpty(lang.summary, `${cls} language ${lang.id}`)
    }
  }

  // Check every species' traits, sub-choices, sizes, skills, and spell abilities
  for (const sp of menu.species) {
    const opt = creationOptions({ class: "fighter", species: sp.id, background: "soldier" })
    for (const sc of opt.speciesChoices ?? []) {
      assertNonEmpty(sc.trait.summary, `species ${sp.id} choice trait ${sc.trait.id}`)
      for (const o of sc.options) {
        assertNonEmpty(o.summary, `species ${sp.id} choice ${sc.choice} option ${o.id}`)
        for (const c of o.cantrips ?? []) assertNonEmpty(c.summary, `species ${sp.id} option ${o.id} cantrip ${c.id}`)
      }
    }
    for (const sk of opt.speciesSkills ?? []) {
      assertNonEmpty(sk.trait.summary, `species ${sp.id} skill trait ${sk.trait.id}`)
      for (const item of sk.from) assertNonEmpty(item.summary, `species ${sp.id} skill ${item.id}`)
    }
    if (opt.speciesSpellAbility) {
      assertNonEmpty(opt.speciesSpellAbility.summary, `species ${sp.id} spell ability`)
      for (const t of opt.speciesSpellAbility.traits) assertNonEmpty(t.summary, `species ${sp.id} spell trait ${t.id}`)
    }
  }

  // Check every background's feat, skills, and tool/gear picks
  for (const bg of menu.backgrounds) {
    const opt = creationOptions({ class: "fighter", species: "human", background: bg.id })
    assertNonEmpty(opt.background.summary, `background ${bg.id}`)
    assertNonEmpty(opt.backgroundFeat.summary, `background ${bg.id} feat`)
    for (const eq of opt.equipment.background) {
      assertNonEmpty(eq.summary, `background ${bg.id} equip ${eq.option}`)
      for (const line of eq.picks ?? []) {
        for (const item of line.from) assertNonEmpty(item.summary, `background ${bg.id} tool/item ${item.id}`)
      }
    }
  }
})
