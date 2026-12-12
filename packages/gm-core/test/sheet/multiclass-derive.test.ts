import assert from "node:assert/strict"
import { test } from "node:test"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { attacksPerAction, featureUseCount } from "../../src/sheet/feature-rules"
import { shortRest } from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"
import { castCost, slotsLeft, spellcastingFor, spellcastingOf, withCastSpent } from "../../src/sheet/spells"
import { sheetView } from "../../src/sheet/view"

// Every expected number below was worked out by hand from the SRD 5.2.1 rules (pp. 24–26).

const scores = (str: number, dex: number, con: number, int: number, wis: number, cha: number) => ({ str, dex, con, int, wis, cha })

test("Fighter 3 / Wizard 2: HP, Hit Dice pool, PB, saves, proficiencies, features, spellbook and view", () => {
  const fighterWizard: Sheet = {
    class: "fighter",
    level: 5,
    subclass: "champion",
    classes: [
      { id: "fighter", level: 3, subclass: "champion" },
      { id: "wizard", level: 2 },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 12, 14, 14, 10, 10),
    classSkills: ["perception", "survival"],
    otherSkills: ["arcana"],
    expertise: ["arcana"], // Wizard level 2 Scholar
    featureChoices: { "fighter-fighting-style": "defense" },
    armor: "chain-mail",
    shield: true,
    cantrips: ["fire-bolt", "mage-hand", "light"],
    spellbook: ["shield", "magic-missile", "detect-magic", "identify", "mage-armor", "sleep", "feather-fall", "find-familiar"],
    spells: ["shield", "magic-missile", "detect-magic", "mage-armor", "sleep"],
  }

  assert.deepEqual(sheetProblems(fighterWizard), [])

  const derived = deriveSheet(fighterWizard)
  // PB comes from total character level 5 -> +3
  assert.equal(derived.proficiencyBonus, 3)
  // HP: Fighter L1 (10+2=12) + Fighter L2-3 (2*(6+2)=16) + Wizard L1-2 (2*(4+2)=12) = 40
  assert.equal(derived.hitPointMaximum, 40)
  assert.equal(
    derived.breakdown.hitPointMaximum.reduce((s, p) => s + p.value, 0),
    40
  )
  // Hit Dice pool tracked by die size
  assert.deepEqual(derived.hitDice, [
    { die: 10, count: 3 },
    { die: 6, count: 2 },
  ])
  // Saving throws: primary class (Fighter: STR, CON) only — NOT Wizard's INT/WIS
  assert.equal(derived.savingThrows.str.proficient, true)
  assert.equal(derived.savingThrows.con.proficient, true)
  assert.equal(derived.savingThrows.int.proficient, false)
  assert.equal(derived.savingThrows.wis.proficient, false)
  assert.equal(derived.savingThrows.str.bonus, 6) // +3 STR + 3 PB
  // Armor & weapons from Fighter; no extra from Wizard multiclass
  assert.deepEqual(derived.armorTraining, ["light", "medium", "heavy", "shields"])
  // Features from Fighter 1-3 + Champion 3 + Wizard 1-2 (no Extra Attack)
  assert.equal(derived.classFeatures.includes("fighter-action-surge"), true)
  assert.equal(derived.classFeatures.includes("champion-improved-critical"), true)
  assert.equal(derived.classFeatures.includes("wizard-arcane-recovery"), true)
  assert.equal(derived.classFeatures.includes("wizard-scholar"), true)
  assert.equal(derived.classFeatures.includes("fighter-extra-attack"), false)
  assert.equal(attacksPerAction({ sheet: fighterWizard }), 1)

  // Spellcasting uses Wizard's INT (+2) and total character PB (+3): DC 13, attack +5, level 2 Wizard slots [3]
  const casting = spellcastingOf({ type: "pc", sheet: fighterWizard })
  assert.ok(casting)
  assert.equal(casting.ability, "int")
  assert.equal(casting.saveDc, 13)
  assert.equal(casting.attackBonus, 5)
  assert.deepEqual(casting.slots.slice(0, 2), [3, 0])

  // SheetView displays multiclass summary and per-class feature provenance
  const view = sheetView(fighterWizard)
  assert.equal(view.className, "Fighter 3 / Wizard 2")
  assert.equal(view.level, 5)
  assert.deepEqual(view.classes, [
    { id: "fighter", name: "Fighter", level: 3, subclassName: "Champion" },
    { id: "wizard", name: "Wizard", level: 2 },
  ])
  assert.deepEqual(view.hitDice, [
    { die: 10, count: 3 },
    { die: 6, count: 2 },
  ])
  assert.equal(view.features.find((f) => f.name.startsWith("Second Wind"))?.from, "Fighter")
  assert.equal(view.features.find((f) => f.name.startsWith("Improved Critical"))?.from, "Champion")
  assert.equal(view.features.find((f) => f.name.startsWith("Arcane Recovery"))?.from, "Wizard")
})

test("Wizard 2 / Fighter 1 and Wizard 2 / Barbarian 1 gain only SRD multiclass armor and weapon proficiencies", () => {
  // Wizard starting class + Fighter multiclass -> Light, Medium, Shields + Martial weapons (NO Heavy armor!)
  const wizardFighter: Sheet = {
    class: "wizard",
    level: 3,
    classes: [
      { id: "wizard", level: 2 },
      { id: "fighter", level: 1 },
    ],
    species: "human",
    background: "sage",
    abilityScores: scores(14, 12, 12, 16, 10, 10),
    classSkills: ["investigation", "religion"],
    expertise: ["arcana"],
    featureChoices: { "fighter-fighting-style": "defense" },
    armor: "half-plate-armor",
    shield: true,
    cantrips: ["fire-bolt", "mage-hand", "light"],
    spellbook: ["shield", "magic-missile", "detect-magic", "identify", "mage-armor", "sleep", "feather-fall", "find-familiar"],
    spells: ["shield", "magic-missile", "detect-magic", "mage-armor", "sleep"],
  }
  assert.deepEqual(sheetProblems(wizardFighter), [])
  const wfDerived = deriveSheet(wizardFighter)
  assert.deepEqual(wfDerived.armorTraining, ["light", "medium", "shields"])
  assert.equal(wfDerived.armorTraining.includes("heavy"), false)
  assert.equal(
    wfDerived.weaponProficiencies.some((w) => w.category === "martial"),
    true
  )
  // Wearing Heavy armor without Heavy training is rejected
  assert.ok(sheetProblems({ ...wizardFighter, armor: "chain-mail" }).some((p) => p.includes("heavy armor")))

  // Wizard starting class + Barbarian multiclass -> Shields + Martial weapons ONLY (NO Light or Medium armor!)
  const wizardBarbarian: Sheet = {
    class: "wizard",
    level: 3,
    classes: [
      { id: "wizard", level: 2 },
      { id: "barbarian", level: 1 },
    ],
    species: "human",
    background: "sage",
    abilityScores: scores(14, 12, 14, 16, 10, 10),
    classSkills: ["investigation", "religion"],
    expertise: ["arcana"],
    shield: true,
    cantrips: ["fire-bolt", "mage-hand", "light"],
    spellbook: ["shield", "magic-missile", "detect-magic", "identify", "mage-armor", "sleep", "feather-fall", "find-familiar"],
    spells: ["shield", "magic-missile", "detect-magic", "mage-armor", "sleep"],
  }
  assert.deepEqual(sheetProblems(wizardBarbarian), [])
  assert.deepEqual(deriveSheet(wizardBarbarian).armorTraining, ["shields"])
})

test("Paladin 2 / Warlock 3: Pact Magic kept separate from Spellcasting, cross-casting works, Short Rest restores Pact only, Lay on Hands scales by Paladin level", () => {
  const paladinWarlock: Sheet = {
    class: "paladin",
    level: 5,
    classes: [
      { id: "paladin", level: 2, spells: ["bless", "cure-wounds", "shield-of-faith"] },
      { id: "warlock", level: 3, subclass: "fiend-patron", cantrips: ["eldritch-blast", "minor-illusion"], spells: ["hex", "hellish-rebuke", "misty-step", "mirror-image"] },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 10, 14, 8, 10, 16),
    classSkills: ["persuasion", "religion"],
    featureChoices: { "paladin-fighting-style": "defense" },
    featurePicks: {
      "warlock-eldritch-invocations": [{ option: "agonizing-blast", cantrip: "eldritch-blast" }, { option: "devils-sight" }, { option: "eldritch-mind" }],
    },
    armor: "chain-mail",
    shield: true,
  }
  assert.deepEqual(sheetProblems(paladinWarlock), [])

  // Lay on Hands pool scales by Paladin level (2 * 5 = 10), NOT total level (5 * 5 = 25)
  assert.equal(featureUseCount(paladinWarlock, "paladin-lay-on-hands"), 10)

  // HP: Paladin L1 (10+2=12) + Paladin L2 (6+2=8) + Warlock L1-3 (3*(5+2)=21) = 41
  assert.equal(deriveSheet(paladinWarlock).hitPointMaximum, 41)

  const caster = { type: "pc" as const, name: "Kael", sheet: paladinWarlock }
  const casting = spellcastingOf(caster)
  assert.ok(casting)
  // Paladin 2 Spellcasting = [2, 0, 0, 0, 0], Warlock 3 Pact Magic = 2x level 2 -> combined [2, 2, 0, 0, 0]
  assert.deepEqual(casting.spellcastingSlots?.slice(0, 3), [2, 0, 0])
  assert.deepEqual(casting.pactSlots, { count: 2, level: 2 })
  assert.deepEqual(casting.slots.slice(0, 3), [2, 2, 0])

  // Can cast Warlock spell ("hex") using level 1 Paladin slot, AND Paladin spell ("cure-wounds") using level 2 Pact slot!
  const hexCost = castCost(caster, "hex", false, 1)
  assert.ok("cost" in hexCost)
  assert.deepEqual(hexCost.cost, { kind: "slot", level: 1 })
  const cureUpcast = castCost(caster, "cure-wounds", false, 2)
  assert.ok("cost" in cureUpcast)
  assert.deepEqual(cureUpcast.cost, { kind: "slot", level: 2 })

  // Spend 1 level 1 Paladin slot and 2 level 2 Pact slots, then take a Short Rest:
  // Pact slots (level 2) come back; Paladin slot (level 1) stays spent!
  let spent = withCastSpent(caster, { kind: "slot", level: 1 })
  spent = withCastSpent(spent, { kind: "slot", level: 2 })
  spent = withCastSpent(spent, { kind: "slot", level: 2 })
  assert.deepEqual(slotsLeft(spent).slice(0, 2), [1, 0])

  const rested = shortRest(spent, { roll: () => 5, hitDice: 0 })
  assert.deepEqual(slotsLeft(rested.character).slice(0, 2), [1, 2])
  assert.ok(rested.facts.some((f) => f.includes("Pact Magic")))
})

test("Cleric 3 / Rogue 2: Rogue multiclass grants Thieves' Tools, 1 Rogue skill, Expertise and Cunning Action without Rogue saves", () => {
  const clericRogue: Sheet = {
    class: "cleric",
    level: 5,
    subclass: "life-domain",
    classes: [
      { id: "cleric", level: 3, subclass: "life-domain" },
      { id: "rogue", level: 2 },
    ],
    species: "human",
    background: "acolyte",
    abilityScores: scores(10, 14, 12, 10, 16, 12),
    classSkills: ["history", "medicine"],
    advancements: [{ level: 4, class: "rogue", skills: ["stealth"] }],
    expertise: ["stealth", "perception"],
    otherSkills: ["perception"],
    featureChoices: { "cleric-divine-order": "protector" },
    cantrips: ["guidance", "sacred-flame", "spare-the-dying"],
    spells: ["healing-word", "guiding-bolt", "shield-of-faith", "sanctuary", "command", "spiritual-weapon"],
  }
  assert.deepEqual(sheetProblems(clericRogue), [])

  const derived = deriveSheet(clericRogue)
  assert.equal(derived.proficiencyBonus, 3)
  // Cleric saves (WIS, CHA) only — NOT Rogue's DEX/INT
  assert.equal(derived.savingThrows.wis.proficient, true)
  assert.equal(derived.savingThrows.cha.proficient, true)
  assert.equal(derived.savingThrows.dex.proficient, false)
  assert.equal(derived.savingThrows.int.proficient, false)
  // Rogue multiclass grants Thieves' Tools automatically and Stealth via advancement
  assert.equal(derived.toolProficiencies.includes("thieves-tools"), true)
  assert.equal(derived.skills.stealth.proficient, true)
  assert.equal(derived.skills.stealth.expertise, true)
  assert.equal(derived.classFeatures.includes("rogue-cunning-action"), true)
  assert.equal(derived.classFeatures.includes("life-domain-preserve-life"), true)
})

test("Bard 3 / Sorcerer 2 & Cleric 2 / Bard 2: combined multiclass spell slot table, per-class prepared caps, and per-class spellcasting abilities", () => {
  // Bard 3 (2 cantrips, 6 prepared L1-2) / Sorcerer 2 (4 cantrips, 4 prepared L1) -> caster level 5 -> [4, 3, 2]
  const bardSorc: Sheet = {
    class: "bard",
    level: 5,
    subclass: "college-of-lore",
    classes: [
      { id: "bard", level: 3, subclass: "college-of-lore" },
      { id: "sorcerer", level: 2 },
    ],
    species: "human",
    background: "criminal",
    abilityScores: scores(8, 14, 12, 10, 10, 16),
    classSkills: ["persuasion", "performance", "deception"],
    advancements: [{ level: 3, class: "bard", skills: ["arcana", "history", "insight"] }],
    expertise: ["persuasion", "deception"],
    featurePicks: { "sorcerer-metamagic": [{ option: "twinned-spell" }, { option: "subtle-spell" }] },
    cantrips: ["vicious-mockery", "minor-illusion", "fire-bolt", "ray-of-frost", "mage-hand", "prestidigitation"],
    spells: [
      // 6 Bard L1-2 spells
      "healing-word",
      "faerie-fire",
      "dissonant-whispers",
      "shatter",
      "hold-person",
      "invisibility",
      // 4 Sorcerer L1 spells
      "shield",
      "magic-missile",
      "burning-hands",
      "chromatic-orb",
    ],
  }
  assert.deepEqual(sheetProblems(bardSorc), [])
  const bsCasting = spellcastingOf({ type: "pc", sheet: bardSorc })
  assert.ok(bsCasting)
  // Caster level 5 gives level 3 spell slots [4, 3, 2]
  assert.deepEqual(bsCasting.slots.slice(0, 4), [4, 3, 2, 0])
  // Even though they have level 3 slots, neither Bard 3 nor Sorcerer 2 can prepare a level 3 spell like Fireball!
  const illegalFireball: Sheet = { ...bardSorc, spells: [...(bardSorc.spells ?? []).slice(0, -1), "fireball"] }
  assert.ok(sheetProblems(illegalFireball).length > 0)

  // Cleric 2 (WIS 16, +3) / Bard 2 (CHA 14, +2): different spellcasting abilities per class!
  const clericBard: Sheet = {
    class: "cleric",
    level: 4,
    classes: [
      { id: "cleric", level: 2, cantrips: ["guidance", "sacred-flame", "spare-the-dying"], spells: ["bless", "guiding-bolt", "healing-word", "shield-of-faith", "command"] },
      { id: "bard", level: 2, cantrips: ["vicious-mockery", "minor-illusion"], spells: ["faerie-fire", "dissonant-whispers", "charm-person", "thunderwave", "sleep"] },
    ],
    species: "human",
    background: "acolyte",
    abilityScores: scores(10, 12, 12, 10, 16, 14),
    classSkills: ["history", "medicine"],
    advancements: [{ level: 3, class: "bard", skills: ["persuasion"], tools: ["lute"] }],
    expertise: ["persuasion", "insight"],
    featureChoices: { "cleric-divine-order": "protector" },
  }
  assert.deepEqual(sheetProblems(clericBard), [])
  const cbChar = { type: "pc" as const, sheet: clericBard }
  // Caster level 4 -> [4, 3]
  assert.deepEqual(spellcastingOf(cbChar)?.slots.slice(0, 3), [4, 3, 0])
  // Cleric spell uses WIS (DC 8 + 2 + 3 = 13, atk +5); Bard spell uses CHA (DC 8 + 2 + 2 = 12, atk +4)
  assert.equal(spellcastingFor(cbChar, "guiding-bolt")?.ability, "wis")
  assert.equal(spellcastingFor(cbChar, "guiding-bolt")?.saveDc, 13)
  assert.equal(spellcastingFor(cbChar, "dissonant-whispers")?.ability, "cha")
  assert.equal(spellcastingFor(cbChar, "dissonant-whispers")?.saveDc, 12)
})

test("Barbarian/Monk and Fighter/Barbarian: Extra Attack non-stacking, Unarmored Defense non-stacking, and class-level speed/HP scaling", () => {
  // Barbarian 5 / Monk 5: both have Extra Attack -> attacksPerAction stays 2 (never 4!)
  const barbMonk: Sheet = {
    class: "barbarian",
    level: 10,
    subclass: "path-of-the-berserker",
    classes: [
      { id: "barbarian", level: 5, subclass: "path-of-the-berserker" },
      { id: "monk", level: 5, subclass: "warrior-of-the-open-hand" },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 14, 16, 8, 18, 8),
    classSkills: ["perception", "survival"],
    advancements: [
      { level: 3, class: "barbarian", skills: ["nature"] },
      { level: 4, class: "barbarian", feat: "ability-score-improvement", abilities: { str: 2 } },
      { level: 9, class: "monk", feat: "ability-score-improvement", abilities: { wis: 2 } },
    ],
  }
  assert.deepEqual(sheetProblems(barbMonk), [])
  // Extra Attack does NOT stack
  assert.equal(attacksPerAction({ sheet: barbMonk }), 2)

  // Unarmored Defense does NOT stack: DEX +2, CON +3 (Barb -> 15), WIS +4 (Monk -> 16) => picks best single formula (16), never 19!
  const noShield = deriveSheet(barbMonk)
  assert.equal(noShield.armorClass, 16)
  assert.equal(noShield.armorClassFrom, "Unarmored Defense")

  // With Shield: Monk Unarmored Defense (shield: false) does not apply, so Barbarian Unarmored Defense (10 + 2 + 3 + 2 Shield = 17) wins!
  const withShield = deriveSheet({ ...barbMonk, shield: true })
  assert.equal(withShield.armorClass, 17)
  assert.equal(withShield.armorClassFrom, "Unarmored Defense")

  // Unarmored Movement scales by Monk level (Monk 5 -> +10 ft, NOT total level 10 -> +20 ft!)
  // Plus Barbarian Fast Movement (+10 ft) = 30 base + 10 + 10 = 50 ft (without shield)
  assert.equal(noShield.speed, 50)

  // Fighter 11 (Two Extra Attacks = 3) / Barbarian 5 (Extra Attack = 2) -> 3 attacks (not 5!)
  const fighterBarb: Sheet = {
    class: "fighter",
    level: 16,
    subclass: "champion",
    classes: [
      { id: "fighter", level: 11, subclass: "champion" },
      { id: "barbarian", level: 5, subclass: "path-of-the-berserker" },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(20, 14, 16, 8, 10, 8),
    classSkills: ["perception", "survival"],
    featureChoices: { "fighter-fighting-style": "defense", "champion-additional-fighting-style": "dueling" },
    advancements: [
      { level: 4, class: "fighter", feat: "ability-score-improvement", abilities: { str: 2 } },
      { level: 6, class: "fighter", feat: "ability-score-improvement", abilities: { str: 2 } },
      { level: 8, class: "fighter", feat: "ability-score-improvement", abilities: { con: 2 } },
      { level: 15, class: "barbarian", feat: "ability-score-improvement", abilities: { dex: 2 } },
    ],
  }
  assert.equal(attacksPerAction({ sheet: fighterBarb }), 3)

  // Draconic Resilience HP bonus scales with Sorcerer level (+3 at Sorc 3), NOT total character level (5 -> +5),
  // whereas Dwarven Toughness scales with total character level (5 -> +5)!
  const dwarfFighterSorc: Sheet = {
    class: "fighter",
    level: 5,
    classes: [
      { id: "fighter", level: 2 },
      { id: "sorcerer", level: 3, subclass: "draconic-sorcery" },
    ],
    species: "dwarf",
    background: "soldier",
    abilityScores: scores(14, 12, 14, 8, 10, 16),
    classSkills: ["perception", "survival"],
    featureChoices: { "fighter-fighting-style": "defense" },
    featurePicks: { "sorcerer-metamagic": [{ option: "twinned-spell" }, { option: "subtle-spell" }] },
    cantrips: ["fire-bolt", "ray-of-frost", "mage-hand", "prestidigitation"],
    spells: ["shield", "magic-missile", "burning-hands", "misty-step", "web", "mirror-image"],
  }
  assert.deepEqual(sheetProblems(dwarfFighterSorc), [])
  // HP: Fighter L1 (10+2=12) + Fighter L2 (6+2=8) + Sorcerer L1-3 (3*(4+2)=18) + Dwarven Toughness (5) + Draconic Resilience (3) = 46
  assert.equal(deriveSheet(dwarfFighterSorc).hitPointMaximum, 46)
})
