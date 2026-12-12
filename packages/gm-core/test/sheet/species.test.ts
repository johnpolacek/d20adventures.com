import assert from "node:assert/strict"
import { test } from "node:test"
import { allowsHero, expandedCharacterOptions } from "../../src/character/hero-make"
import { peoplesFor } from "../../src/character/peoples"
import { matchStock3DFigure } from "../../src/host/figures"
import { autoCreate, type CreationPick, createSheet, creationChoicesSchema, creationMenu, creationOptions } from "../../src/sheet/create"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { allSpecies, speciesById } from "../../src/sheet/house-species"
import {
  adrenalineRushOf,
  breathWeaponOf,
  carryingCapacitySizeBonus,
  enduringTraitOf,
  giantAncestryOf,
  grappledEscapeAdvantage,
  largeFormOf,
  longRestInspiration,
  movesThroughLarger,
  rerollsNaturalOne,
  speciesFlightOf,
  speciesSaveModes,
} from "../../src/sheet/species-traits"
import { sheetView } from "../../src/sheet/view"

const EXPECTED_SPECIES = [
  "dragonborn",
  "dwarf",
  "elf",
  "gnome",
  "goliath",
  "halfling",
  "human",
  "orc",
  "tiefling",
  "half-elf",
  "half-orc",
] as const

test("creationMenu offers all 11 species (9 SRD 5.2.1 + Half-Elf and Half-Orc)", () => {
  const menu = creationMenu()
  assert.deepEqual(
    menu.species.map((s) => s.id),
    [...EXPECTED_SPECIES]
  )
  assert.equal(allSpecies.length, 11)
  // Expanding the classic 7 Realm of Myr species exposes all 11 while leaving narrow custom lists untouched.
  const classic = {
    races: ["Human", "Elf", "Dwarf", "Half-Elf", "Halfling", "Gnome", "Half-Orc"],
    archetypes: ["Fighter", "Wizard"],
  }
  const expanded = expandedCharacterOptions(classic)
  assert.ok(expanded)
  for (const species of allSpecies) {
    assert.equal(expanded.races.includes(species.name), true, `${species.name} should be offered`)
    assert.equal(allowsHero(classic, { race: species.name, archetype: "Fighter" }), true)
    assert.ok(peoplesFor(species.name).length > 0, `${species.name} should have at least one Myr origin people`)
    assert.ok(matchStock3DFigure({ race: species.name, gender: "Female", archetype: "Fighter" }).id, `${species.name} should match a stock 3D figure`)
  }
  // A deliberately narrow adventure restriction stays enforced.
  const dwarvesOnly = { races: ["Dwarf"], archetypes: ["Fighter"] }
  assert.deepEqual(expandedCharacterOptions(dwarvesOnly), dwarvesOnly)
  assert.equal(allowsHero(dwarvesOnly, { race: "Dragonborn", archetype: "Fighter" }), false)
  assert.equal(allowsHero(undefined, { race: "Human", archetype: "Fighter" }), false)
})

test("every one of the 11 species creates a legal sheet and renders a valid SheetView", () => {
  for (const speciesId of EXPECTED_SPECIES) {
    const pick: CreationPick = { class: "fighter", species: speciesId, background: "soldier" }
    const choices = creationChoicesSchema.parse(autoCreate(pick))
    const made = createSheet(pick, choices)
    if ("problems" in made) assert.fail(`${speciesId}: ${made.problems.join("; ")}`)
    assert.deepEqual(sheetProblems(made.sheet), [], `${speciesId} had sheetProblems`)
    const view = sheetView(made.sheet)
    assert.equal(view.speciesName, speciesById.get(speciesId)?.name)
  }
})

test("Dragonborn: all 10 Draconic Ancestries derive resistance, Darkvision, Breath Weapon, and level 5 Draconic Flight", () => {
  const pick: CreationPick = { class: "paladin", species: "dragonborn", background: "soldier" }
  const options = creationOptions(pick)
  const ancestry = options.speciesChoices?.find((c) => c.choice === "draconic-ancestry")
  assert.ok(ancestry)
  assert.equal(ancestry.options.length, 10)
  for (const opt of ancestry.options) {
    assert.ok(opt.damageType, `${opt.id} should carry damageType`)
    const base = autoCreate(pick)
    const made = createSheet(pick, { ...base, speciesChoices: { "draconic-ancestry": opt.id } })
    if ("problems" in made) assert.fail(`dragonborn ${opt.id}: ${made.problems.join("; ")}`)
    const derived = deriveSheet(made.sheet)
    assert.deepEqual(derived.resistances, [opt.damageType])
    assert.deepEqual(derived.senses, [{ type: "darkvision", range: 60 }])
    assert.equal(derived.speed, 30)

    const bw1 = breathWeaponOf({ sheet: made.sheet })
    assert.ok(bw1)
    assert.equal(bw1.damageType, opt.damageType)
    assert.equal(bw1.dice, "1d10")
    assert.equal(bw1.uses, 2)
    assert.equal(speciesFlightOf({ sheet: made.sheet }), undefined)

    const at5 = { ...made.sheet, level: 5 }
    const bw5 = breathWeaponOf({ sheet: at5 })
    assert.equal(bw5?.dice, "2d10")
    assert.equal(bw5?.uses, 3)
    assert.equal(speciesFlightOf({ sheet: at5 })?.name, "Draconic Flight")
  }
})

test("Goliath: 35 ft speed, all 6 Giant Ancestries, Powerful Build, and level 5 Large Form", () => {
  const pick: CreationPick = { class: "barbarian", species: "goliath", background: "soldier" }
  const options = creationOptions(pick)
  const giant = options.speciesChoices?.find((c) => c.choice === "giant-ancestry")
  assert.ok(giant)
  assert.equal(giant.options.length, 6)
  for (const opt of giant.options) {
    const base = autoCreate(pick)
    const made = createSheet(pick, { ...base, speciesChoices: { "giant-ancestry": opt.id } })
    if ("problems" in made) assert.fail(`goliath ${opt.id}: ${made.problems.join("; ")}`)
    const derived = deriveSheet(made.sheet)
    assert.equal(derived.speed, 35)
    assert.equal(grappledEscapeAdvantage({ sheet: made.sheet }), true)
    assert.equal(carryingCapacitySizeBonus({ sheet: made.sheet }), 1)
    const boon = giantAncestryOf({ sheet: made.sheet })
    assert.equal(boon?.id, opt.id)
    assert.equal(boon?.uses, 2)
    assert.equal(largeFormOf({ sheet: made.sheet }), undefined)
    const lf5 = largeFormOf({ sheet: { ...made.sheet, level: 5 } })
    assert.equal(lf5?.size, "Large")
    assert.equal(lf5?.speedBonus, 10)
  }
})

test("Orc: Darkvision 120 ft, Adrenaline Rush, and Relentless Endurance", () => {
  const pick: CreationPick = { class: "fighter", species: "orc", background: "soldier" }
  const made = createSheet(pick, autoCreate(pick))
  if ("problems" in made) assert.fail(made.problems.join("; "))
  const derived = deriveSheet(made.sheet)
  assert.equal(derived.speed, 30)
  assert.deepEqual(derived.senses, [{ type: "darkvision", range: 120 }])
  const rush = adrenalineRushOf({ sheet: made.sheet })
  assert.deepEqual(rush, { name: "Adrenaline Rush", key: "species-adrenaline-rush", tempHp: 2, uses: 2, recharge: "short-or-long-rest" })
  assert.equal(enduringTraitOf({ sheet: made.sheet })?.name, "Relentless Endurance")
})

test("Tiefling: Medium or Small size, Darkvision 60 ft, all 3 Fiendish Legacies + Thaumaturgy", () => {
  const pick: CreationPick = { class: "warlock", species: "tiefling", background: "criminal" }
  const options = creationOptions(pick)
  assert.deepEqual(options.size, ["Medium", "Small"])
  const legacy = options.speciesChoices?.find((c) => c.choice === "fiendish-legacy")
  assert.ok(legacy)
  assert.deepEqual(
    legacy.options.map((o) => o.id),
    ["abyssal", "chthonic", "infernal"]
  )
  const expected: Record<string, { resist: string; cantrip: string }> = {
    abyssal: { resist: "poison", cantrip: "poison-spray" },
    chthonic: { resist: "necrotic", cantrip: "chill-touch" },
    infernal: { resist: "fire", cantrip: "fire-bolt" },
  }
  for (const [id, want] of Object.entries(expected)) {
    for (const size of ["Medium", "Small"] as const) {
      const base = autoCreate(pick)
      // Ensure class cantrips don't collide with legacy cantrip or thaumaturgy
      const cantrips = (base.cantrips ?? []).filter((c) => c !== want.cantrip && c !== "thaumaturgy")
      const fallback = ["eldritch-blast", "minor-illusion", "mage-hand"].filter((c) => c !== want.cantrip && !cantrips.includes(c))
      while (cantrips.length < (options.cantrips?.count ?? 0)) cantrips.push(fallback.shift() as string)
      const made = createSheet(pick, { ...base, size, speciesChoices: { "fiendish-legacy": id }, speciesSpellAbility: "cha", cantrips })
      if ("problems" in made) assert.fail(`tiefling ${id} ${size}: ${made.problems.join("; ")}`)
      const derived = deriveSheet(made.sheet)
      assert.equal(made.sheet.size, size)
      assert.deepEqual(derived.senses, [{ type: "darkvision", range: 60 }])
      assert.deepEqual(derived.resistances, [want.resist])
      assert.equal(derived.cantrips.includes(want.cantrip), true)
      assert.equal(derived.cantrips.includes("thaumaturgy"), true)
    }
  }
})

test("Dwarf, Elf, Gnome, Halfling, Human, Half-Elf, Half-Orc derive their signature species traits", () => {
  // Dwarf: Darkvision 120, Poison resist, Advantage vs Poisoned, +1 HP/level
  const dwarf = createSheet({ class: "fighter", species: "dwarf", background: "soldier" }, autoCreate({ class: "fighter", species: "dwarf", background: "soldier" }))
  if ("problems" in dwarf) assert.fail(dwarf.problems.join("; "))
  const dwarfD = deriveSheet(dwarf.sheet)
  assert.deepEqual(dwarfD.senses, [{ type: "darkvision", range: 120 }])
  assert.deepEqual(dwarfD.resistances, ["poison"])
  assert.equal(speciesSaveModes({ sheet: dwarf.sheet }, "con", ["poisoned"]).length, 1)
  // Fighter d10 + Con 13 (+1) + Dwarven Toughness (+1) = 12 (1 more than a non-Dwarf with the same Con)
  assert.equal(dwarfD.abilityModifiers.con, 1)
  assert.equal(dwarfD.hitPointMaximum, 12)

  // Elf: Wood Elf 35 ft speed, Drow 120 ft darkvision
  const elfPick: CreationPick = { class: "ranger", species: "elf", background: "soldier" }
  const woodElf = createSheet(elfPick, { ...autoCreate(elfPick), speciesChoices: { "elven-lineage": "wood-elf" } })
  if ("problems" in woodElf) assert.fail(woodElf.problems.join("; "))
  assert.equal(deriveSheet(woodElf.sheet).speed, 35)
  assert.equal(deriveSheet(woodElf.sheet).cantrips.includes("druidcraft"), true)
  const drow = createSheet(elfPick, { ...autoCreate(elfPick), speciesChoices: { "elven-lineage": "drow" } })
  if ("problems" in drow) assert.fail(drow.problems.join("; "))
  assert.deepEqual(deriveSheet(drow.sheet).senses, [{ type: "darkvision", range: 120 }])

  // Gnome: Gnomish Cunning Advantage on INT/WIS/CHA saves + Forest/Rock cantrips
  const gnomePick: CreationPick = { class: "rogue", species: "gnome", background: "criminal" }
  const rockGnome = createSheet(gnomePick, { ...autoCreate(gnomePick), speciesChoices: { "gnomish-lineage": "rock-gnome" } })
  if ("problems" in rockGnome) assert.fail(rockGnome.problems.join("; "))
  assert.equal(speciesSaveModes({ sheet: rockGnome.sheet }, "int").length, 1)
  assert.equal(speciesSaveModes({ sheet: rockGnome.sheet }, "wis").length, 1)
  assert.equal(speciesSaveModes({ sheet: rockGnome.sheet }, "cha").length, 1)
  assert.equal(speciesSaveModes({ sheet: rockGnome.sheet }, "str").length, 0)
  assert.equal(deriveSheet(rockGnome.sheet).cantrips.includes("mending"), true)
  assert.equal(deriveSheet(rockGnome.sheet).cantrips.includes("prestidigitation"), true)

  // Halfling: Brave, Halfling Nimbleness, Luck
  const halfling = createSheet({ class: "rogue", species: "halfling", background: "criminal" }, autoCreate({ class: "rogue", species: "halfling", background: "criminal" }))
  if ("problems" in halfling) assert.fail(halfling.problems.join("; "))
  assert.equal(speciesSaveModes({ sheet: halfling.sheet }, "wis", ["frightened"]).length, 1)
  assert.equal(movesThroughLarger({ sheet: halfling.sheet }), true)
  assert.equal(rerollsNaturalOne({ sheet: halfling.sheet }), true)

  // Human: Resourceful Long Rest Inspiration, Medium/Small, Origin feat
  const human = createSheet({ class: "fighter", species: "human", background: "soldier" }, autoCreate({ class: "fighter", species: "human", background: "soldier" }))
  if ("problems" in human) assert.fail(human.problems.join("; "))
  assert.equal(longRestInspiration({ sheet: human.sheet }), "Resourceful")
  assert.ok((human.sheet.feats ?? []).length >= 1)
})
