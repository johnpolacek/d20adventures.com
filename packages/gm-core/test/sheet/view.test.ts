import assert from "node:assert/strict"
import { test } from "node:test"
import type { Sheet } from "../../src/sheet/sheet"
import { formatStatParts, type SheetView, type StatPart, sheetView } from "../../src/sheet/view"

const scores = (str: number, dex: number, con: number, int: number, wis: number, cha: number) => ({ str, dex, con, int, wis, cha })

const fighter: Sheet = {
  class: "fighter",
  level: 1,
  species: "orc",
  background: "soldier",
  abilityScores: scores(16, 12, 15, 8, 13, 10),
  classSkills: ["perception", "survival"],
  featureChoices: { "fighter-fighting-style": "defense" },
  armor: "chain-mail",
}

test("the view spells out names and numbers", () => {
  const view = sheetView(fighter, 9)
  assert.equal(`${view.speciesName} ${view.className} ${view.level}, ${view.backgroundName}`, "Orc Fighter 1, Soldier")
  assert.deepEqual(view.hitPoints, { current: 9, maximum: 12 })
  assert.equal(view.armorClass, 17)
  assert.deepEqual(view.abilities[0], { id: "str", name: "Strength", score: 16, modifier: 3, save: 5, saveProficient: true })
  assert.deepEqual(
    view.skills.find((skill) => skill.id === "sleight-of-hand"),
    { id: "sleight-of-hand", name: "Sleight of Hand", ability: "dex", bonus: 1, proficient: false, expertise: false }
  )
  assert.deepEqual(view.senses, [{ name: "Darkvision", range: 120 }])
  assert.equal(view.skills.length, 18)
})

test("level 1 features are listed with their uses", () => {
  const names = (sheet: Sheet) => sheetView(sheet).features.map((feature) => (feature.uses ? `${feature.name} (${feature.uses.count} per ${feature.uses.recharge})` : feature.name))
  // Second Wind: 2 uses at level 1, by the Fighter table. An Orc's Adrenaline Rush: Proficiency Bonus uses.
  assert.deepEqual(names(fighter), [
    "Fighting Style: Defense",
    "Second Wind (2 per Long Rest)",
    "Weapon Mastery",
    "Adrenaline Rush (2 per Short or Long Rest)",
    "Darkvision",
    "Relentless Endurance (1 per Long Rest)",
    "Savage Attacker",
  ])
  // Rage: 2 uses at level 1. Bardic Inspiration: Charisma modifier uses.
  const barbarian: Sheet = {
    class: "barbarian",
    level: 1,
    species: "human",
    background: "soldier",
    abilityScores: scores(15, 13, 14, 10, 12, 8),
    classSkills: ["perception", "survival"],
    feats: ["alert"],
  }
  assert.deepEqual(names(barbarian), ["Rage (2 per Long Rest)", "Unarmored Defense", "Weapon Mastery", "Resourceful", "Skillful", "Versatile", "Savage Attacker", "Alert"])
  const bard: Sheet = {
    class: "bard",
    level: 1,
    species: "elf",
    background: "criminal",
    abilityScores: scores(8, 14, 12, 13, 10, 16),
    classSkills: ["perception", "persuasion", "deception"],
    speciesChoices: { "elven-lineage": "drow" },
  }
  assert.deepEqual(names(bard).slice(0, 4), ["Bardic Inspiration (3 per Long Rest)", "Spellcasting", "Darkvision", "Elven Lineage: Drow"])
  assert.equal(sheetView(barbarian).features.at(-1)?.from, "Feat")
  assert.equal(sheetView(barbarian).features.at(-2)?.from, "Soldier")
})

test("every class lists its level 1 features", () => {
  const classes = ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"] as const
  const counts = classes.map(
    (id) =>
      sheetView({ class: id, level: 1, species: "human", background: "sage", abilityScores: scores(10, 10, 10, 10, 10, 10), classSkills: [] }).features.filter(
        (feature) => feature.from !== "Human" && feature.from !== "Sage"
      ).length
  )
  // The count of level 1 features in each class table of SRD 5.2.1.
  assert.deepEqual(counts, [3, 2, 2, 3, 3, 2, 3, 3, 4, 2, 2, 3])
})

test("a caster's sheet shows the spell save DC, the spell attack bonus, the slots left and the spells by kind", () => {
  const wizard: Sheet = {
    class: "wizard",
    level: 1,
    species: "human",
    background: "sage",
    abilityScores: scores(8, 10, 10, 16, 14, 12),
    classSkills: ["investigation", "religion"],
    cantrips: ["mage-hand", "light", "ray-of-frost"],
    spells: ["detect-magic", "fog-cloud", "charm-person", "magic-missile"],
    spellbook: ["detect-magic", "identify", "comprehend-languages", "fog-cloud", "charm-person", "magic-missile"],
  }
  // Intelligence 16 is +3 and the Proficiency Bonus +2: DC 8 + 2 + 3 = 13, spell attack +5. A level 1 Wizard has two
  // level 1 slots, and one is used. Identify and Comprehend Languages are Ritual spells of the book, not prepared.
  assert.deepEqual(sheetView(wizard, undefined, [1]).spellcasting, {
    saveDc: 13,
    attackBonus: 5,
    slots: [{ level: 1, total: 2, left: 1 }],
    cantrips: ["Mage Hand", "Light", "Ray of Frost"],
    prepared: ["Detect Magic", "Fog Cloud", "Charm Person", "Magic Missile"],
    rituals: ["Identify", "Comprehend Languages"],
  })
  // With no slots used, both are left.
  assert.deepEqual(sheetView(wizard).spellcasting?.slots, [{ level: 1, total: 2, left: 2 }])
  // A Fighter has no Spellcasting.
  assert.equal(sheetView(fighter).spellcasting, undefined)
})

const sum = (parts: readonly StatPart[]) => parts.reduce((total, part) => total + part.value, 0)

function assertBreakdownSums(view: SheetView) {
  assert.equal(sum(view.breakdown.hitPointMaximum), view.hitPoints.maximum)
  assert.equal(sum(view.breakdown.armorClass), view.armorClass)
  assert.equal(sum(view.breakdown.initiative), view.initiative)
  assert.equal(sum(view.breakdown.speed), view.speed)
  assert.equal(sum(view.breakdown.passivePerception), view.passivePerception)
  for (const ability of view.abilities) {
    assert.equal(sum(view.breakdown.abilities[ability.id]), ability.score)
    assert.equal(sum(view.breakdown.saves[ability.id]), ability.save)
  }
  for (const skill of view.skills) assert.equal(sum(view.breakdown.skills[skill.id]), skill.bonus)
  if (view.spellcasting) {
    assert.equal(sum(view.breakdown.spellSaveDc ?? []), view.spellcasting.saveDc)
    assert.equal(sum(view.breakdown.spellAttackBonus ?? []), view.spellcasting.attackBonus)
  }
}

test("stat breakdowns name each source and always sum to the derived numbers", () => {
  // Fighter with Chain Mail (16) + Shield (+2) + Defense (+1) + Ring of Protection (+1) = AC 20; saves +1 from Ring;
  // Gauntlets of Ogre Power set Strength to 19 (+4); Aid adds +5 HP maximum.
  const armored = sheetView(
    {
      ...fighter,
      abilityScores: scores(12, 12, 14, 8, 13, 10),
      shield: true,
      items: [
        { id: "ring-of-protection", attuned: true },
        { id: "gauntlets-of-ogre-power", attuned: true },
      ],
    },
    undefined,
    undefined,
    [{ spell: "aid", by: "cleric", amount: 5 }]
  )
  assertBreakdownSums(armored)
  assert.equal(formatStatParts(armored.breakdown.armorClass), "Chain Mail 16 + Shield 2 + Defense 1 + Ring of Protection 1")
  assert.equal(formatStatParts(armored.breakdown.abilities.str), "Gauntlets of Ogre Power 19")
  assert.equal(formatStatParts(armored.breakdown.saves.str, true), "Strength +4 + Proficiency 2 + Ring of Protection 1")
  assert.equal(formatStatParts(armored.breakdown.hitPointMaximum), "Fighter d10 10 + Constitution 2 + Aid 5")

  // Unarmored Wizard with Mage Armor (13 + Dex 2 = 15) + Shield of Faith (+2) = 17, plus Wand of the War Mage +1.
  const wizardSheet: Sheet = {
    class: "wizard",
    level: 1,
    species: "human",
    background: "sage",
    abilityScores: scores(8, 14, 10, 16, 12, 10),
    classSkills: ["arcana", "investigation"],
    items: [{ id: "wand-of-the-war-mage-1-2-or-3", variant: "+1", attuned: true }],
  }
  const mage = sheetView(wizardSheet, undefined, undefined, [
    { spell: "mage-armor", by: "lyra" },
    { spell: "shield-of-faith", by: "milos" },
  ])
  assertBreakdownSums(mage)
  assert.equal(formatStatParts(mage.breakdown.armorClass), "Mage Armor 13 + Dexterity 2 + Shield of Faith 2")
  assert.equal(formatStatParts(mage.breakdown.spellSaveDc), "Base 8 + Proficiency 2 + Intelligence 3")
  assert.equal(formatStatParts(mage.breakdown.spellAttackBonus, true), "Proficiency +2 + Intelligence 3 + Wand of the War Mage +1")

  // Barkskin floor (17) beats unarmored AC (12), and Slow takes 2 off after.
  const bark = sheetView(wizardSheet, undefined, undefined, [
    { spell: "barkskin", by: "druid" },
    { spell: "slow", by: "foe" },
  ])
  assertBreakdownSums(bark)
  assert.equal(formatStatParts(bark.breakdown.armorClass), "Barkskin 17 − Slow 2")

  // Heavy armor slowing (−10) vs. Boots of Striding and Springing (floor 30, unslowed), plus Alert Initiative and Expertise.
  const slowFighter = sheetView({ ...fighter, abilityScores: scores(10, 14, 14, 10, 10, 10), feats: ["alert"] })
  assertBreakdownSums(slowFighter)
  assert.equal(formatStatParts(slowFighter.breakdown.speed), "Orc 30 − Heavy Armor 10")
  assert.equal(formatStatParts(slowFighter.breakdown.initiative, true), "Dexterity +2 + Alert 2")

  const booted = sheetView({ ...fighter, abilityScores: scores(10, 14, 14, 10, 10, 10), items: [{ id: "boots-of-striding-and-springing", attuned: true }] })
  assertBreakdownSums(booted)
  assert.equal(formatStatParts(booted.breakdown.speed), "Orc 30")

  // Bard with Jack of All Trades (+1 on untrained skills) and Expertise (+2 twice).
  const bard = sheetView({
    class: "bard",
    level: 2,
    species: "elf",
    background: "criminal",
    abilityScores: scores(8, 14, 12, 10, 10, 16),
    classSkills: ["persuasion", "deception", "performance"],
    expertise: ["persuasion", "deception"],
    speciesChoices: { "elven-lineage": "wood-elf" },
  })
  assertBreakdownSums(bard)
  assert.equal(formatStatParts(bard.breakdown.speed), "Wood Elf 35")
  assert.equal(formatStatParts(bard.breakdown.skills.athletics, true), "Strength −1 + Jack of All Trades 1")
  assert.equal(formatStatParts(bard.breakdown.skills.persuasion, true), "Charisma +3 + Proficiency 2 + Expertise 2")

  // Wild Shape replaces AC and Speed with the Beast's form.
  const wolf = sheetView(
    {
      class: "druid",
      level: 2,
      species: "human",
      background: "acolyte",
      abilityScores: scores(10, 12, 14, 10, 16, 10),
      classSkills: ["nature", "perception"],
      armor: "leather-armor",
    },
    undefined,
    undefined,
    undefined,
    undefined,
    { form: "wolf", hours: 1 }
  )
  assertBreakdownSums(wolf)
  assert.equal(formatStatParts(wolf.breakdown.armorClass), "Wolf 12")
  assert.equal(formatStatParts(wolf.breakdown.speed), "Wolf 40")
})
