import assert from "node:assert/strict"
import { test } from "node:test"
import { attacksOf, damageTaken, defensesOf, landBlow, rollAttack } from "../../src/sheet/attack"
import { checkBonus } from "../../src/sheet/check"
import { autoCreate, createSheet } from "../../src/sheet/create"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { itemSaveModes } from "../../src/sheet/item-effects"
import { itemsRested, withChargesSpent } from "../../src/sheet/item-spend"
import { attune, attunementLimitOf, itemProblems } from "../../src/sheet/items"
import { levelUp } from "../../src/sheet/level-up"
import { autoChoices } from "../../src/sheet/milestone"
import { meetsMulticlassPrerequisites, multiclassPrerequisiteProblems } from "../../src/sheet/multiclass"
import { longRest, shortRest } from "../../src/sheet/rest"
import { canCastScroll, highestSlotLevel } from "../../src/sheet/scrolls"
import type { Sheet } from "../../src/sheet/sheet"
import { adrenalineRushOf, breathWeaponOf } from "../../src/sheet/species-traits"
import { castSpell, rollSave } from "../../src/sheet/spells"
import { spellById } from "@d20/srd/spells"

const scores = (str: number, dex: number, con: number, int: number, wis: number, cha: number) => ({ str, dex, con, int, wis, cha })

function buildSingle(classId: "fighter" | "rogue" | "wizard" | "paladin" | "barbarian", level: number, species = "human", background = "soldier", subclass?: string): Sheet {
  const pick = { class: classId, species, background } as const
  const made = createSheet(pick, autoCreate(pick))
  if ("problems" in made) assert.fail(made.problems.join("; "))
  let sheet = made.sheet
  for (let lvl = 2; lvl <= level; lvl++) {
    const next = levelUp(sheet, autoChoices(sheet, undefined, subclass))
    if ("problems" in next) assert.fail(`level ${lvl}: ${next.problems.join("; ")}`)
    sheet = next.sheet
  }
  return sheet
}

test("Attunement limits: standard 3, Thief 13 Use Magic Device 4, multiclass Fighter/Thief 13 = 4, Fighter 1 / Thief 12 = 3, Thief 1d6 charge save", () => {
  const fourItems = [
    { id: "ring-of-protection", attuned: true as const },
    { id: "cloak-of-protection", attuned: true as const },
    { id: "amulet-of-health", attuned: true as const },
    { id: "winged-boots", attuned: true as const },
  ]

  // Pure Fighter 13: limit 3 -> 4 attuned items rejected
  const fighter13 = buildSingle("fighter", 13)
  assert.equal(attunementLimitOf(fighter13), 3)
  assert.ok(sheetProblems({ ...fighter13, items: fourItems }).some((p) => p.includes("no more than 3")))

  // Pure Thief 13: limit 4 -> 4 attuned items legal
  const thief13 = buildSingle("rogue", 13, "human", "criminal", "thief")
  assert.equal(attunementLimitOf(thief13), 4)
  assert.deepEqual(sheetProblems({ ...thief13, items: fourItems }), [])

  // Multiclass Fighter 5 / Thief 13 (total 18): has Use Magic Device -> limit 4 + 1d6=6 charge save!
  const fighter5Thief13: Sheet = {
    class: "fighter",
    level: 18,
    subclass: "champion",
    classes: [
      { id: "fighter", level: 5, subclass: "champion" },
      { id: "rogue", level: 13, subclass: "thief" },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(14, 20, 14, 12, 10, 10),
    classSkills: ["athletics", "perception"],
    items: [...fourItems.slice(0, 3), { id: "ring-of-the-ram", attuned: true }],
  }
  assert.equal(attunementLimitOf(fighter5Thief13), 4)
  assert.equal(itemProblems(fighter5Thief13, { spellcaster: false }).length, 0)
  // Thief Use Magic Device: rolling 6 on 1d6 spends 0 charges!
  const savedCharge = withChargesSpent(fighter5Thief13, 3, 2, () => 6)
  assert.equal(savedCharge.sheet.items?.[3]?.spent, undefined)

  // Multiclass Fighter 1 / Thief 12 (total 13, Rogue 12!): does NOT have Use Magic Device -> limit stays 3!
  const fighter1Thief12: Sheet = {
    ...fighter5Thief13,
    level: 13,
    classes: [
      { id: "fighter", level: 1 },
      { id: "rogue", level: 12, subclass: "thief" },
    ],
  }
  assert.equal(attunementLimitOf(fighter1Thief12), 3)
  assert.ok(itemProblems(fighter1Thief12, { spellcaster: false }).some((p) => p.includes("no more than 3")))
})

test("Class-restricted items (Robe of the Archmagi, Staff of the Magi, Holy Avenger) & Spell Scrolls respect multiclass classes and Holy Avenger aura", () => {
  // Pure Fighter cannot attune to Robe of the Archmagi, Staff of the Magi, or Holy Avenger
  const fighter5 = buildSingle("fighter", 5)
  assert.ok("problem" in attune({ ...fighter5, items: [{ id: "robe-of-the-archmagi" }] }, 0, { spellcaster: false }))
  assert.ok("problem" in attune({ ...fighter5, items: [{ id: "staff-of-the-magi" }] }, 0, { spellcaster: false }))
  assert.ok("problem" in attune({ ...fighter5, items: [{ id: "holy-avenger", base: "longsword" }] }, 0, { spellcaster: false }))

  // Multiclass Fighter 5 / Wizard 2 CAN attune to Robe of the Archmagi & Staff of the Magi (NOT Holy Avenger!)
  const fighterWiz: Sheet = {
    class: "fighter",
    level: 7,
    subclass: "champion",
    classes: [
      { id: "fighter", level: 5, subclass: "champion" },
      { id: "wizard", level: 2 },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 12, 14, 16, 10, 10),
    classSkills: ["athletics", "perception"],
    weapons: ["longsword"],
    items: [{ id: "robe-of-the-archmagi" }, { id: "staff-of-the-magi" }, { id: "holy-avenger", base: "longsword" }],
  }
  const robeRes = attune(fighterWiz, 0, { spellcaster: true })
  assert.ok("sheet" in robeRes, `Fighter/Wizard should attune to Robe of the Archmagi: ${"problem" in robeRes ? robeRes.problem : ""}`)
  const staffRes = attune(fighterWiz, 1, { spellcaster: true })
  assert.ok("sheet" in staffRes, `Fighter/Wizard should attune to Staff of the Magi: ${"problem" in staffRes ? staffRes.problem : ""}`)
  assert.ok("problem" in attune(fighterWiz, 2, { spellcaster: true }))

  // Multiclass Fighter 5 / Paladin 2 CAN attune to Holy Avenger (NOT Robe of the Archmagi!)
  const fighterPal: Sheet = {
    class: "fighter",
    level: 7,
    subclass: "champion",
    classes: [
      { id: "fighter", level: 5, subclass: "champion" },
      { id: "paladin", level: 2 },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 10, 14, 8, 10, 16),
    classSkills: ["athletics", "perception"],
    weapons: ["longsword"],
    items: [{ id: "holy-avenger", base: "longsword", attuned: true }, { id: "robe-of-the-archmagi" }],
  }
  assert.deepEqual(itemProblems(fighterPal, { spellcaster: true }), [])
  assert.ok("problem" in attune(fighterPal, 1, { spellcaster: true }))

  // Holy Avenger Magic Resistance Aura:
  // Fighter 15 / Paladin 2 (total 17, Paladin 2!) -> 10 ft aura ONLY (NOT 30 ft, which requires Paladin 17+!)
  const fighter15Pal2: Sheet = {
    ...fighterPal,
    level: 17,
    classes: [
      { id: "fighter", level: 15, subclass: "champion" },
      { id: "paladin", level: 2 },
    ],
  }
  const paladinHolder = { id: "pal", name: "Valen", type: "pc" as const, sheet: fighter15Pal2, hitPoints: 100, position: { x: 0, y: 0 } }
  const allyNear = { id: "near", name: "Bria", type: "pc" as const, sheet: fighter5, hitPoints: 40, position: { x: 10, y: 0 } }
  const allyFar = { id: "far", name: "Cade", type: "pc" as const, sheet: fighter5, hitPoints: 40, position: { x: 25, y: 0 } }
  // Ally at 10 ft gets Advantage on spell saves from Holy Avenger aura!
  const nearSave = rollSave({ target: allyNear, ability: "dex", dc: 15, d20: () => 10, roll: () => 4, characters: [paladinHolder, allyNear, allyFar] })
  assert.equal(nearSave.mode, "advantage")
  // Ally at 25 ft does NOT get Advantage because Paladin level is 2 (< 17)!
  const farSave = rollSave({ target: allyFar, ability: "dex", dc: 15, d20: () => 10, roll: () => 4, characters: [paladinHolder, allyNear, allyFar] })
  assert.equal(farSave.mode, "normal")

  // Pure Paladin 17 with Holy Avenger -> 30 ft aura reaches ally at 25 ft!
  const paladin17Sheet: Sheet = {
    ...buildSingle("paladin", 17),
    weapons: ["longsword"],
    items: [{ id: "holy-avenger", base: "longsword", attuned: true }],
  }
  const paladin17 = { id: "pal17", name: "Aria", type: "pc" as const, sheet: paladin17Sheet, hitPoints: 140, position: { x: 0, y: 0 } }
  const farSave17 = rollSave({ target: allyFar, ability: "dex", dc: 15, d20: () => 10, roll: () => 4, characters: [paladin17, allyFar] })
  assert.equal(farSave17.mode, "advantage")

  // Multiclass Spell Scrolls:
  // Fighter 5 / Wizard 1 CAN read Wizard Shield scroll (L1 -> autoSucceeds) and Fireball scroll (L3 -> DC 13 INT check)!
  const fighter5Wiz1: Sheet = {
    ...fighterWiz,
    level: 6,
    classes: [
      { id: "fighter", level: 5, subclass: "champion" },
      { id: "wizard", level: 1 },
    ],
  }
  assert.equal(highestSlotLevel(fighter5Wiz1), 1)
  const shieldScroll = canCastScroll(fighter5Wiz1, { id: "spell-scroll", variant: "shield" })
  assert.equal(shieldScroll.ok, true)
  if (shieldScroll.ok) assert.equal(shieldScroll.autoSucceeds, true)
  const fireballScroll = canCastScroll(fighter5Wiz1, { id: "spell-scroll", variant: "fireball" })
  assert.equal(fireballScroll.ok, true)
  if (fireballScroll.ok) {
    assert.equal(fireballScroll.autoSucceeds, false)
    assert.equal(fireballScroll.checkDc, 13)
    assert.equal(fireballScroll.ability, "int")
  }

  // Wizard 1 / Fighter 5 (primary Wizard 1, total 6): Fireball scroll MUST require DC 13 check (NOT auto-succeed from total level 6)!
  const wiz1Fighter5: Sheet = {
    ...fighter5Wiz1,
    class: "wizard",
    classes: [
      { id: "wizard", level: 1 },
      { id: "fighter", level: 5, subclass: "champion" },
    ],
  }
  assert.equal(highestSlotLevel(wiz1Fighter5), 1)
  const wiz1Fireball = canCastScroll(wiz1Fighter5, { id: "spell-scroll", variant: "fireball" })
  assert.equal(wiz1Fireball.ok, true)
  if (wiz1Fireball.ok) assert.equal(wiz1Fireball.autoSucceeds, false)
})

test("Score-setting items (Gauntlets of Ogre Power, Belt of Giant Strength, Amulet of Health, Ioun Stone of Mastery): combat/saves/species scale, multiclass prereqs stay base-score", () => {
  // DEX Fighter (base STR 10, DEX 16, CON 12, CHA 14) with Gauntlets of Ogre Power (STR 19)
  const baseSheet: Sheet = {
    class: "fighter",
    level: 5,
    subclass: "champion",
    species: "dragonborn",
    speciesChoices: { "draconic-ancestry": "red" },
    background: "soldier",
    abilityScores: scores(10, 16, 12, 10, 10, 14),
    classSkills: ["athletics", "perception"],
    featureChoices: { "fighter-fighting-style": "defense" },
    weapons: ["longsword"],
    armor: "plate-armor",
    items: [
      { id: "gauntlets-of-ogre-power", attuned: true },
      { id: "amulet-of-health", attuned: true },
      { id: "ioun-stone", variant: "Mastery", attuned: true },
    ],
  }
  const derived = deriveSheet(baseSheet)
  // Item-set scores apply to derived stats, attacks, saves, and Heavy Armor STR requirement
  assert.equal(derived.abilityScores.str, 19)
  assert.equal(derived.abilityModifiers.str, 4)
  assert.equal(derived.abilityScores.con, 19)
  assert.equal(derived.abilityModifiers.con, 4)
  // PB = 3 (level 5) + 1 (Ioun Stone of Mastery) = 4
  assert.equal(derived.proficiencyBonus, 4)
  // Plate Armor requires STR 15 -> Gauntlets' STR 19 prevents the -10 ft speed penalty!
  assert.equal(derived.speed, 30)
  // Longsword attack bonus = +4 STR + 4 PB = +8; damage = 1d8 + 4
  const longsword = attacksOf({ type: "pc", sheet: baseSheet }).find((a) => a.id === "longsword")!
  assert.equal(longsword.bonus, 8)
  assert.equal(longsword.damage[0]?.dice, "1d8 + 4")
  // Strength save = +4 STR + 4 PB = +8
  assert.equal(checkBonus({ type: "pc", sheet: baseSheet }, { kind: "save", ability: "str" }), 8)

  // SRD 5.2.1 Multiclass Prerequisites: temporary/item-set scores DO NOT satisfy Paladin STR 13+ prerequisite!
  assert.equal(meetsMulticlassPrerequisites(baseSheet, "paladin"), false)
  assert.ok(multiclassPrerequisiteProblems(baseSheet, "paladin").some((p) => p.includes("Paladin requires Strength 13+")))

  // Belt of Storm Giant Strength (STR 29) overrides Gauntlets (STR 19), and NEVER lowers a score already higher
  const withBelt: Sheet = {
    ...baseSheet,
    items: [{ id: "belt-of-giant-strength", variant: "Belt of Giant Strength (storm)", attuned: true }],
  }
  assert.equal(deriveSheet(withBelt).abilityScores.str, 29)
  assert.equal(deriveSheet(withBelt).abilityModifiers.str, 9)
  assert.equal(meetsMulticlassPrerequisites(withBelt, "paladin"), false)

  const strongBase: Sheet = { ...baseSheet, abilityScores: scores(20, 14, 14, 10, 10, 14), items: [{ id: "gauntlets-of-ogre-power", attuned: true }] }
  assert.equal(deriveSheet(strongBase).abilityScores.str, 20)

  // Species traits MUST read derived CON (Amulet of Health -> +4) and derived PB (Ioun Stone of Mastery -> +4)!
  // Dragonborn Breath Weapon DC = 8 + PB(4) + CON(+4) = 16 (NOT 8 + 3 + 1 = 12!) and uses = 4 (NOT 3!)
  const bw = breathWeaponOf({ sheet: baseSheet })
  assert.ok(bw)
  assert.equal(bw.saveDc, 16)
  assert.equal(bw.uses, 4)

  // Orc Adrenaline Rush with Ioun Stone of Mastery at L5: PB = 4 -> 4 uses, 4 Temp HP!
  const orcWithStone: Sheet = { ...baseSheet, species: "orc", speciesChoices: undefined }
  const rush = adrenalineRushOf({ sheet: orcWithStone })
  assert.equal(rush?.uses, 4)
  assert.equal(rush?.tempHp, 4)
})

test("Resistances & Immunities never double-halve across Magic Items + Rage + Warding Bond + Protection from Energy", () => {
  // Barbarian 5 with Ring of Fire Resistance, Raging (BPS resistance), Warding Bond (all resistance), AND Protection from Energy (Fire)
  const barb5: Sheet = {
    ...buildSingle("barbarian", 5),
    items: [{ id: "ring-of-resistance", damageType: "fire", attuned: true }],
  }
  const ragingHero = {
    id: "barb",
    name: "Krag",
    type: "pc" as const,
    sheet: barb5,
    hitPoints: 55,
    turnEffects: [{ id: "rage", by: "barb", turns: 2 }],
    spellEffects: [
      { spell: "warding-bond", by: "cleric", turns: 600 },
      { spell: "protection-from-energy", by: "cleric", choice: "fire", turns: 600 },
    ],
  }
  const defs = defensesOf(ragingHero)
  assert.ok(defs.resistances?.includes("fire"))
  assert.ok(defs.resistances?.includes("slashing"))
  // 20 fire damage with 3 overlapping fire Resistances halves ONCE -> 10 (NEVER 5 or 2!)
  assert.equal(damageTaken({ parts: [{ type: "fire", dice: [20], bonus: 0, total: 20 }], total: 20 }, defs), 10)
  // 20 slashing damage with Rage + Warding Bond halves ONCE -> 10!
  assert.equal(damageTaken({ parts: [{ type: "slashing", dice: [20], bonus: 0, total: 20 }], total: 20 }, defs), 10)

  // Immunity overrides Resistance (0 damage): Efreeti Chain / Ring of Fire Elemental Command / Mind Blank
  const immuneHero = {
    ...ragingHero,
    spellEffects: [...ragingHero.spellEffects, { spell: "mind-blank", by: "wiz", turns: 14400 }],
  }
  assert.equal(damageTaken({ parts: [{ type: "psychic", dice: [30], bonus: 0, total: 30 }], total: 30 }, defensesOf(immuneHero)), 0)
})

test("Adamantine Armor negates Critical Hits from natural 20 AND Paralyzed/Unconscious auto-crits (both weapon and spell attacks, and Death Saves)", () => {
  const plateFighter: Sheet = { ...buildSingle("fighter", 5), armor: "plate-armor" }
  const adamantineFighter: Sheet = {
    ...plateFighter,
    items: [{ id: "adamantine-armor", base: "plate-armor" }],
  }
  const attacker = { id: "atk", name: "Ogre", type: "npc" as const, statBlock: "ogre", position: { x: 0, y: 0 } }
  const paralyzedPlain = {
    id: "p1",
    name: "Plain",
    type: "pc" as const,
    sheet: plateFighter,
    hitPoints: 40,
    position: { x: 5, y: 0 },
    conditions: [{ id: "paralyzed" as const }],
  }
  const paralyzedAdamantine = {
    ...paralyzedPlain,
    id: "p2",
    name: "Adamantine",
    sheet: adamantineFighter,
  }

  // 1. Weapon attack within 5 ft on Paralyzed target: auto-crits without Adamantine, normal hit with Adamantine!
  const plainHit = rollAttack({ attacker, target: paralyzedPlain, weapon: "greatclub", dice: [18, 18], mode: "advantage", roll: () => 5 })
  assert.equal(plainHit.roll.hit, true)
  assert.equal(plainHit.roll.critical, true)

  const adamHit = rollAttack({ attacker, target: paralyzedAdamantine, weapon: "greatclub", dice: [18, 18], mode: "advantage", roll: () => 5 })
  assert.equal(adamHit.roll.hit, true)
  assert.equal(adamHit.roll.critical, false)

  // 2. Unconscious target at 0 HP within 5 ft: weapon hit causes 2 Death Save failures normally, ONLY 1 with Adamantine Armor!
  const dyingPlain = { ...paralyzedPlain, hitPoints: 0, conditions: [{ id: "unconscious" as const }], deathSaves: { successes: 0, failures: 0 } }
  const dyingAdam = { ...paralyzedAdamantine, hitPoints: 0, conditions: [{ id: "unconscious" as const }], deathSaves: { successes: 0, failures: 0 } }
  const dyingPlainBlow = landBlow(
    { attacker, target: dyingPlain, roll: () => 4, present: [attacker, dyingPlain] },
    rollAttack({ attacker, target: dyingPlain, weapon: "greatclub", dice: [18, 18], mode: "advantage", roll: () => 4 })
  )
  assert.equal(dyingPlainBlow.target.deathSaves?.failures, 2)
  const dyingAdamBlow = landBlow(
    { attacker, target: dyingAdam, roll: () => 4, present: [attacker, dyingAdam] },
    rollAttack({ attacker, target: dyingAdam, weapon: "greatclub", dice: [18, 18], mode: "advantage", roll: () => 4 })
  )
  assert.equal(dyingAdamBlow.target.deathSaves?.failures, 1)

  // 3. Melee spell attack (Shocking Grasp) within 5 ft on Paralyzed target:
  // MUST auto-crit normally, and Adamantine Armor MUST turn it back into a normal hit!
  const wizardSheet = buildSingle("wizard", 5)
  const wizard = { id: "wiz", name: "Lyra", type: "pc" as const, sheet: wizardSheet, hitPoints: 30, position: { x: 0, y: 0 } }
  const sg = spellById.get("shocking-grasp")!

  const plainSpellCast = castSpell({
    characters: [wizard, paralyzedPlain],
    casterId: "wiz",
    spell: sg,
    targets: ["p1"],
    attackDice: [15],
    d20: () => 15,
    roll: () => 4,
  })
  assert.equal(plainSpellCast.attack?.roll.hit, true)
  assert.equal(plainSpellCast.attack?.roll.critical, true)

  const adamSpellCast = castSpell({
    characters: [wizard, paralyzedAdamantine],
    casterId: "wiz",
    spell: sg,
    targets: ["p2"],
    attackDice: [15],
    d20: () => 15,
    roll: () => 4,
  })
  assert.equal(adamSpellCast.attack?.roll.hit, true)
  assert.equal(adamSpellCast.attack?.roll.critical, false)
})

test("Charged items across Short Rest & Long Rest: Short Rest keeps charges spent, Long Rest recharges up to max, last-charge d20=1 destroys wand & d20=20 recharges Staff of Power", () => {
  const wizard5: Sheet = {
    ...buildSingle("wizard", 5),
    items: [
      { id: "wand-of-fireballs", attuned: true },
      { id: "staff-of-power", attuned: true },
    ],
  }
  assert.deepEqual(sheetProblems(wizard5), [])

  // Spend 4 of 7 Wand of Fireballs charges (leaving 3)
  const spent4 = withChargesSpent(wizard5, 0, 4, () => 10).sheet
  assert.equal(spent4.items?.[0]?.spent, 4)

  // Short Rest does NOT recharge dawn-recharging Wand of Fireballs
  const sr = shortRest({ id: "w", name: "Lyra", type: "pc", sheet: spent4, hitPoints: 30 }, { roll: () => 4, hitDice: 0 })
  assert.equal(sr.character.sheet.items?.[0]?.spent, 4)

  // Long Rest recharges 1d6 + 1 charges (roll=2 -> 3 charges back -> 1 spent left), never exceeding max!
  const lrPartial = longRest(sr.character, { roll: () => 2 })
  assert.equal(lrPartial.character.sheet.items?.[0]?.spent, 1)
  // Another Long Rest with roll=6 (7 charges) caps cleanly at 0 spent (full 7/7)
  const lrFull = longRest(lrPartial.character, { roll: () => 6 })
  assert.equal(lrFull.character.sheet.items?.[0]?.spent, undefined)

  // Spending the last charge of Wand of Fireballs with d20 = 1 destroys the wand!
  const almostEmpty = withChargesSpent(wizard5, 0, 6, () => 10).sheet
  const destroyed = withChargesSpent(almostEmpty, 0, 1, () => 1)
  assert.equal(destroyed.sheet.items?.some((i) => i.id === "wand-of-fireballs"), false)

  // Spending the last charge of Staff of Power (20 max) with d20 = 20 regains 1d8 + 2 charges!
  const staffAlmostEmpty = withChargesSpent(wizard5, 1, 19, () => 10).sheet
  const rolls = [20, 5] // d20 = 20, then 1d8 = 5 (+2 = 7 charges restored -> 13 spent)
  let r = 0
  const staffSaved = withChargesSpent(staffAlmostEmpty, 1, 1, () => rolls[r++] ?? 5)
  assert.equal(staffSaved.sheet.items?.[1]?.id, "staff-of-power")
  assert.equal(staffSaved.sheet.items?.[1]?.spent, 13)
})
