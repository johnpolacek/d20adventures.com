import assert from "node:assert/strict"
import { test } from "node:test"
import { attackAfter } from "../../src/sheet/attack-roll"
import { channelDivinity } from "../../src/sheet/channel-divinity"
import { classSpellAttackModes, classSpellRange, hitRule } from "../../src/sheet/class-rules"
import { bonusActionsOf, useBonusAction } from "../../src/sheet/features"
import { rageDamageOf } from "../../src/sheet/classes/barbarian"
import { dieOf } from "../../src/sheet/classes/bard"
import { landsAid } from "../../src/sheet/classes/druid"
import { naturalRecoveryRest } from "../../src/sheet/classes/druid-land"
import { indomitable } from "../../src/sheet/classes/fighter"
import { martialArtsDie, monk } from "../../src/sheet/classes/monk"
import { sneakDice } from "../../src/sheet/classes/rogue"
import { sorcerer } from "../../src/sheet/classes/sorcerer"
import { warlock } from "../../src/sheet/classes/warlock"
import { wildShapeActions } from "../../src/sheet/classes/wild-shape"
import { arcaneRecoveryOf } from "../../src/sheet/classes/wizard"
import { autoCreate, createSheet } from "../../src/sheet/create"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { slowFallReduction } from "../../src/sheet/falling"
import { attacksPerAction, usesLeft } from "../../src/sheet/feature-rules"
import { levelUp, type LevelUpChoices } from "../../src/sheet/level-up"
import { autoChoices } from "../../src/sheet/milestone"
import { autoRespec, respecSheet, type RespecChoices } from "../../src/sheet/respec"
import { longRest, magicalCunningOf, shortRest, withMagicalCunning } from "../../src/sheet/rest"
import { auraReach } from "../../src/sheet/save-rules"
import type { Sheet } from "../../src/sheet/sheet"
import { castCost, slotsLeft, spellcastingFor, spellcastingOf, withCastSpent } from "../../src/sheet/spells"
import { spellById } from "@d20/srd/spells"

const scores = (str: number, dex: number, con: number, int: number, wis: number, cha: number) => ({ str, dex, con, int, wis, cha })

function buildSingle(classId: "fighter" | "rogue" | "wizard" | "cleric" | "paladin", level: number, species = "human", background = "soldier", subclass?: string): Sheet {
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

test("Pact Magic + Spellcasting mixed caster: repeated Short Rests never restore Long-Rest slots, Long Rest restores all", () => {
  // Sorcerer 3 (Spellcasting [4, 2]) / Warlock 3 (Pact Magic 2x L2) -> combined [4, 4]
  const sorcLock: Sheet = {
    class: "sorcerer",
    level: 6,
    subclass: "draconic-sorcery",
    classes: [
      {
        id: "sorcerer",
        level: 3,
        subclass: "draconic-sorcery",
        cantrips: ["fire-bolt", "ray-of-frost", "mage-hand", "prestidigitation"],
        spells: ["shield", "magic-missile", "sleep", "misty-step", "web", "mirror-image"],
      },
      {
        id: "warlock",
        level: 3,
        subclass: "fiend-patron",
        cantrips: ["eldritch-blast", "minor-illusion"],
        spells: ["hex", "hellish-rebuke", "hold-person", "invisibility"],
      },
    ],
    species: "human",
    background: "noble",
    abilityScores: scores(8, 14, 14, 10, 10, 16),
    classSkills: ["deception", "intimidation"],
    featurePicks: {
      "sorcerer-metamagic": [{ option: "twinned-spell" }, { option: "subtle-spell" }],
      "warlock-eldritch-invocations": [{ option: "agonizing-blast", cantrip: "eldritch-blast" }, { option: "devils-sight" }, { option: "eldritch-mind" }],
    },
  }
  assert.deepEqual(sheetProblems(sorcLock), [])

  let hero: { id: string; name: string; type: "pc"; sheet: Sheet; hitPoints: number; spellSlots?: readonly number[]; featureUses?: Record<string, number> } = {
    id: "sl",
    name: "Vex",
    type: "pc",
    sheet: sorcLock,
    hitPoints: deriveSheet(sorcLock).hitPointMaximum,
  }
  assert.deepEqual(slotsLeft(hero).slice(0, 2), [4, 4])

  // Spend 3 level-2 slots (2 Pact Magic + 1 Sorcerer Long-Rest) and 1 level-1 Sorcerer slot
  hero = withCastSpent(hero, { kind: "slot", level: 2 })
  hero = withCastSpent(hero, { kind: "slot", level: 2 })
  hero = withCastSpent(hero, { kind: "slot", level: 2 })
  hero = withCastSpent(hero, { kind: "slot", level: 1 })
  assert.deepEqual(slotsLeft(hero).slice(0, 2), [3, 1])

  // Short Rest #1: restores the 2 Pact Magic L2 slots ONLY; the 1 Sorcerer L1 and 1 Sorcerer L2 stay spent!
  const sr1 = shortRest(hero, { roll: () => 4, hitDice: 0 })
  assert.deepEqual(slotsLeft(sr1.character).slice(0, 2), [3, 3])

  // Short Rest #2 immediately after: MUST NOT restore the spent Sorcerer L2 slot!
  const sr2 = shortRest(sr1.character, { roll: () => 4, hitDice: 0 })
  assert.deepEqual(slotsLeft(sr2.character).slice(0, 2), [3, 3])

  // Spend 1 more L2 slot (uses a fresh Pact slot) -> [3, 2], then Short Rest #3 restores that 1 Pact slot -> [3, 3]
  const castAgain = withCastSpent(sr2.character, { kind: "slot", level: 2 })
  assert.deepEqual(slotsLeft(castAgain).slice(0, 2), [3, 2])
  const sr3 = shortRest(castAgain, { roll: () => 4, hitDice: 0 })
  assert.deepEqual(slotsLeft(sr3.character).slice(0, 2), [3, 3])

  // Long Rest restores every slot (Sorcerer + Warlock)
  const lr = longRest(sr3.character)
  assert.deepEqual(slotsLeft(lr.character).slice(0, 2), [4, 4])
})

test("Magical Cunning on a multiclass Warlock recovers ONLY Pact Magic slots, never Spellcasting slots", () => {
  // Sorcerer 5 (Spellcasting [4, 3, 2]) / Warlock 3 (Pact 2x L2) -> combined [4, 5, 2]
  const sorcLock: Sheet = {
    class: "sorcerer",
    level: 8,
    subclass: "draconic-sorcery",
    classes: [
      {
        id: "sorcerer",
        level: 5,
        subclass: "draconic-sorcery",
        cantrips: ["fire-bolt", "ray-of-frost", "mage-hand", "prestidigitation", "light"],
        spells: ["shield", "magic-missile", "sleep", "misty-step", "web", "mirror-image", "fireball", "haste", "counterspell"],
      },
      {
        id: "warlock",
        level: 3,
        subclass: "fiend-patron",
        cantrips: ["eldritch-blast", "minor-illusion"],
        spells: ["hex", "hellish-rebuke", "hold-person", "invisibility"],
      },
    ],
    species: "human",
    background: "noble",
    abilityScores: scores(8, 14, 14, 10, 10, 18),
    classSkills: ["deception", "intimidation"],
    advancements: [{ level: 4, class: "sorcerer", feat: "ability-score-improvement", abilities: { cha: 2 } }],
    featurePicks: {
      "sorcerer-metamagic": [{ option: "twinned-spell" }, { option: "subtle-spell" }],
      "warlock-eldritch-invocations": [{ option: "agonizing-blast", cantrip: "eldritch-blast" }, { option: "devils-sight" }, { option: "eldritch-mind" }],
    },
  }
  assert.deepEqual(sheetProblems(sorcLock), [])

  let hero: { id: string; name: string; type: "pc"; sheet: Sheet; spellSlots?: readonly number[]; featureUses?: Record<string, number> } = {
    id: "mc",
    name: "Mora",
    type: "pc",
    sheet: sorcLock,
  }
  // Spend 2 L1 Sorcerer, 3 L2 (2 Pact + 1 Sorcerer), 1 L3 Sorcerer
  hero = withCastSpent(hero, { kind: "slot", level: 1 })
  hero = withCastSpent(hero, { kind: "slot", level: 1 })
  hero = withCastSpent(hero, { kind: "slot", level: 2 })
  hero = withCastSpent(hero, { kind: "slot", level: 2 })
  hero = withCastSpent(hero, { kind: "slot", level: 2 })
  hero = withCastSpent(hero, { kind: "slot", level: 3 })

  // Magical Cunning recovers at most ceil(pact.count / 2) = ceil(2 / 2) = 1 Pact Magic slot at level 2 ONLY!
  assert.deepEqual(magicalCunningOf(hero), [0, 1])
  const afterCunning = withMagicalCunning(hero, { inFight: false })
  assert.ok("character" in afterCunning)
  // L1 (2 left) and L3 (1 left) untouched; L2 goes from 2 left to 3 left (1 Pact slot back)
  assert.deepEqual(slotsLeft(afterCunning.character).slice(0, 3), [2, 3, 1])

  // If ONLY Long-Rest Sorcerer slots are spent (after a Short Rest), Magical Cunning has nothing to recover
  const afterSr = shortRest({ ...hero, hitPoints: 40 }, { roll: () => 4, hitDice: 0 }).character
  assert.deepEqual(magicalCunningOf(afterSr), [])
})

test("Arcane Recovery & Natural Recovery scale by Wizard/Druid class level, NOT total character level", () => {
  // Fighter 8 / Wizard 2 (total level 10, Wizard level 2): Arcane Recovery budget = ceil(2 / 2) = 1, NOT ceil(10 / 2) = 5!
  const fighterWiz: Sheet = {
    class: "fighter",
    level: 10,
    subclass: "champion",
    classes: [
      { id: "fighter", level: 8, subclass: "champion" },
      { id: "wizard", level: 2 },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(18, 12, 16, 14, 10, 10),
    classSkills: ["perception", "survival"],
    otherSkills: ["arcana"],
    expertise: ["arcana"],
    featureChoices: { "fighter-fighting-style": "defense", "champion-additional-fighting-style": "archery" },
    advancements: [
      { level: 4, class: "fighter", feat: "ability-score-improvement", abilities: { str: 2 } },
      { level: 6, class: "fighter", feat: "ability-score-improvement", abilities: { con: 2 } },
      { level: 8, class: "fighter", feat: "ability-score-improvement", abilities: { int: 2 } },
    ],
    cantrips: ["fire-bolt", "mage-hand", "light"],
    spellbook: ["shield", "magic-missile", "detect-magic", "identify", "mage-armor", "sleep", "feather-fall", "find-familiar"],
    spells: ["shield", "magic-missile", "detect-magic", "mage-armor", "sleep"],
  }
  assert.deepEqual(sheetProblems(fighterWiz), [])
  // Spent 3 L1 slots -> Wizard 2 recovers at most 1 level of slots = [1], NOT [3]!
  assert.deepEqual(arcaneRecoveryOf({ sheet: fighterWiz, spellSlots: [3] }), [1])

  // Fighter 4 / Circle of the Land Druid 6 (total level 10, Druid level 6): Natural Recovery budget = ceil(6 / 2) = 3, NOT ceil(10 / 2) = 5!
  const fighterDruid: Sheet = {
    class: "fighter",
    level: 10,
    subclass: "champion",
    classes: [
      { id: "fighter", level: 4, subclass: "champion" },
      { id: "druid", level: 6, subclass: "circle-of-the-land" },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 12, 14, 10, 16, 10),
    classSkills: ["perception", "survival"],
    featureChoices: {
      "fighter-fighting-style": "defense",
      "druid-primal-order": "warden",
      "circle-of-the-land-circle-of-the-land-spells": "temperate",
    },
    advancements: [
      { level: 4, class: "fighter", feat: "ability-score-improvement", abilities: { str: 2 } },
      { level: 8, class: "druid", feat: "ability-score-improvement", abilities: { wis: 2 } },
    ],
    featurePicks: {
      "druid-wild-shape": [{ option: "wolf" }, { option: "elk" }, { option: "boar" }, { option: "riding-horse" }, { option: "black-bear" }, { option: "giant-badger" }],
    },
    cantrips: ["produce-flame", "guidance", "shillelagh"],
    spells: ["cure-wounds", "entangle", "faerie-fire", "healing-word", "hold-person", "pass-without-trace", "call-lightning", "dispel-magic", "moonbeam", "thunderwave"],
  }
  assert.deepEqual(sheetProblems(fighterDruid), [])
  const druidHero = { id: "fd", name: "Bram", type: "pc" as const, sheet: fighterDruid, spellSlots: [1, 1, 1] as const }
  const nr = naturalRecoveryRest(druidHero)
  // Budget = ceil(6 / 2) = 3 -> recovers 1 level-3 slot (total 3), leaving [1, 1, 0] spent — NOT 1 L3 + 1 L2!
  assert.deepEqual(nr.character.spellSlots, [1, 1, 0])
})

test("Font of Magic, Sorcerous Restoration, and Innate Sorcery respect Sorcerer class level & Sorcerer spells on multiclass heroes", () => {
  // Cleric 3 (WIS 16, +3) / Sorcerer 2 (CHA 14, +2) -> total level 5 (PB +3)
  const clericSorc: Sheet = {
    class: "cleric",
    level: 5,
    subclass: "life-domain",
    classes: [
      {
        id: "cleric",
        level: 3,
        subclass: "life-domain",
        cantrips: ["guidance", "sacred-flame", "spare-the-dying"],
        spells: ["guiding-bolt", "healing-word", "shield-of-faith", "sanctuary", "command", "spiritual-weapon"],
      },
      {
        id: "sorcerer",
        level: 2,
        cantrips: ["fire-bolt", "ray-of-frost", "mage-hand", "prestidigitation"],
        spells: ["shield", "magic-missile", "burning-hands", "chromatic-orb"],
      },
    ],
    species: "human",
    background: "acolyte",
    abilityScores: scores(10, 12, 12, 10, 16, 14),
    classSkills: ["history", "medicine"],
    featureChoices: { "cleric-divine-order": "protector" },
    featurePicks: { "sorcerer-metamagic": [{ option: "twinned-spell" }, { option: "subtle-spell" }] },
  }
  assert.deepEqual(sheetProblems(clericSorc), [])

  const csHero = {
    id: "cs",
    name: "Seraph",
    type: "pc" as const,
    sheet: clericSorc,
    spellEffects: [{ spell: "innate-sorcery", by: "cs", turns: 10 }],
  }

  // Font of Magic on Paladin 3 / Sorcerer 6 (total level 9, Sorcerer level 6, 6 Sorcery Points):
  // Level 4 slot costs 6 SP and requires Sorcerer level 7 -> MUST NOT be offered even though total level is 9!
  const pal3Sorc6: Sheet = {
    class: "paladin",
    level: 9,
    subclass: "oath-of-devotion",
    classes: [
      { id: "paladin", level: 3, subclass: "oath-of-devotion", spells: ["bless", "cure-wounds", "detect-magic", "heroism"] },
      {
        id: "sorcerer",
        level: 6,
        subclass: "draconic-sorcery",
        cantrips: ["fire-bolt", "ray-of-frost", "mage-hand", "prestidigitation", "light"],
        spells: ["shield", "magic-missile", "burning-hands", "sleep", "misty-step", "web", "mirror-image", "fireball", "haste", "counterspell"],
      },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 10, 14, 8, 10, 18),
    classSkills: ["persuasion", "religion"],
    featureChoices: { "paladin-fighting-style": "defense", "draconic-sorcery-elemental-affinity": "fire" },
    advancements: [{ level: 7, class: "sorcerer", feat: "ability-score-improvement", abilities: { cha: 2 } }],
    featurePicks: { "sorcerer-metamagic": [{ option: "twinned-spell" }, { option: "subtle-spell" }] },
  }
  assert.deepEqual(sheetProblems(pal3Sorc6), [])
  const p3s6Hero = { id: "p3s6", name: "Pyra", type: "pc" as const, sheet: pal3Sorc6 }
  const offeredIds = bonusActionsOf(p3s6Hero).map((a) => a.id)
  assert.ok(offeredIds.includes("font-of-magic-slot-3"))
  assert.equal(offeredIds.includes("font-of-magic-slot-4"), false)

  // Innate Sorcery (+1 save DC & Advantage on attacks) applies to Sorcerer spells ONLY, NOT Cleric spells!
  // Cleric DC = 8 + 3 (PB) + 3 (WIS) = 14; Sorcerer DC = 8 + 3 (PB) + 2 (CHA) + 1 (Innate Sorcery) = 14!
  const csCast = spellcastingOf(csHero)
  assert.equal(csCast?.byClass?.cleric?.saveDc, 14)
  assert.equal(csCast?.byClass?.sorcerer?.saveDc, 14)
  assert.equal(spellcastingFor(csHero, "guiding-bolt")?.saveDc, 14)
  assert.equal(spellcastingFor(csHero, "burning-hands")?.saveDc, 14)
  // Spell attack Advantage from Innate Sorcery: applies to Sorcerer "fire-bolt", NOT Cleric "guiding-bolt"!
  const fireBolt = spellById.get("fire-bolt")!
  const guidingBolt = spellById.get("guiding-bolt")!
  assert.ok(classSpellAttackModes(csHero, fireBolt).some((m) => m.mode === "advantage" && m.from === "Innate Sorcery"))
  assert.equal(
    classSpellAttackModes(csHero, guidingBolt).some((m) => m.from === "Innate Sorcery"),
    false
  )

  // Sorcerous Restoration on Paladin 5 / Sorcerer 5 (total 10, Sorcerer 5): regains floor(5/2) = 2 points, NOT floor(10/2) = 5!
  const palSorc: Sheet = {
    class: "paladin",
    level: 10,
    subclass: "oath-of-devotion",
    classes: [
      {
        id: "paladin",
        level: 5,
        subclass: "oath-of-devotion",
        spells: ["bless", "cure-wounds", "detect-magic", "heroism", "divine-favor", "magic-weapon"],
      },
      {
        id: "sorcerer",
        level: 5,
        subclass: "draconic-sorcery",
        cantrips: ["fire-bolt", "ray-of-frost", "mage-hand", "prestidigitation", "light"],
        spells: ["shield", "magic-missile", "sleep", "misty-step", "web", "mirror-image", "fireball", "haste", "counterspell"],
      },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 10, 14, 8, 10, 18),
    classSkills: ["persuasion", "religion"],
    featureChoices: { "paladin-fighting-style": "defense" },
    advancements: [
      { level: 4, class: "paladin", feat: "ability-score-improvement", abilities: { cha: 2 } },
      { level: 9, class: "sorcerer", feat: "ability-score-improvement", abilities: { str: 2 } },
    ],
    featurePicks: { "sorcerer-metamagic": [{ option: "twinned-spell" }, { option: "subtle-spell" }] },
  }
  assert.deepEqual(sheetProblems(palSorc), [])
  const psHero = {
    id: "ps",
    name: "Aurelia",
    type: "pc" as const,
    sheet: palSorc,
    hitPoints: 60,
    featureUses: { "sorcerer-font-of-magic": 5 }, // all 5 Sorcery Points spent
  }
  const psRested = sorcerer.shortRest!(psHero)
  assert.equal(usesLeft(psRested.character, "sorcerer-font-of-magic"), 2)
})

test("Channel Divinity, Sneak Attack, Bardic Die, Rage Damage, Martial Arts, Slow Fall, Second Wind, Wild Shape, Eldritch Spear & Dark One's Blessing scale by CLASS level", () => {
  // 1. Paladin 5 (CHA 18, +4) / Life Cleric 3 (WIS 14, +2) -> PB +3
  // Channel Divinity Divine Spark uses Cleric WIS DC (8 + 3 + 2 = 13, NOT Paladin CHA DC 15), 1d8 dice (Cleric 3, NOT total 8's 2d8),
  // and Preserve Life pool = 5 * 3 = 15 (NOT 5 * 8 = 40)!
  const palCleric: Sheet = {
    class: "paladin",
    level: 8,
    subclass: "oath-of-devotion",
    classes: [
      { id: "paladin", level: 5, subclass: "oath-of-devotion", spells: ["command", "detect-magic", "heroism", "purify-food-and-drink", "divine-favor", "magic-weapon"] },
      { id: "cleric", level: 3, subclass: "life-domain", cantrips: ["guidance", "sacred-flame", "spare-the-dying"], spells: ["guiding-bolt", "healing-word", "sanctuary", "detect-evil-and-good", "spiritual-weapon", "hold-person"] },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 10, 14, 8, 14, 18),
    classSkills: ["persuasion", "religion"],
    featureChoices: { "paladin-fighting-style": "defense", "cleric-divine-order": "protector" },
    advancements: [{ level: 4, class: "paladin", feat: "ability-score-improvement", abilities: { cha: 2 } }],
  }
  assert.deepEqual(sheetProblems(palCleric), [])
  const pcHero = { id: "pc", name: "Alden", type: "pc" as const, sheet: palCleric, hitPoints: 50 }
  const hurtAlly = { id: "ally", name: "Bria", type: "pc" as const, sheet: buildSingle("fighter", 10), hitPoints: 1 }
  const foe = { id: "foe", name: "Goblin", type: "npc" as const, statBlock: "goblin-warrior", hitPoints: 30 }

  // Divine Spark damage: Cleric level 3 = 1d8 + WIS (+2); rolling 5 -> 7; foe saves against Cleric DC 13 (NOT Paladin DC 15)
  const spark = channelDivinity({
    characters: [pcHero, foe],
    clericId: "pc",
    effect: "divine-spark",
    targets: ["foe"],
    d20: () => 13, // 13 + 0 = 13 succeeds against DC 13 (would fail against Paladin DC 15!)
    roll: () => 5,
  })
  assert.equal(spark.saves[0]?.dc, 13)
  assert.equal(spark.saves[0]?.success, true)
  // 1d8 (5) + WIS (2) = 7, halved on success = 3 (if it had rolled 2d8 it would be 12 -> 6!)
  assert.equal(spark.harm[0]?.amount, 3)

  // Preserve Life: pool = 5 * 3 = 15 HP (NOT 5 * 8 = 40!)
  const preserve = channelDivinity({
    characters: [pcHero, hurtAlly],
    clericId: "pc",
    effect: "preserve-life",
    targets: ["ally"],
    d20: () => 10,
    roll: () => 4,
  })
  assert.equal(preserve.harm[0]?.amount, 15)

  // 2. Fighter 6 / Rogue 3 (secondary Rogue): sneakDice = 2 (NOT 0!) and Rogue 3 / Fighter 6 (primary Rogue): sneakDice = 2 (NOT 5!)
  const fighterRogue: Sheet = {
    class: "fighter",
    level: 9,
    subclass: "champion",
    classes: [
      { id: "fighter", level: 6, subclass: "champion" },
      { id: "rogue", level: 3, subclass: "thief" },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(14, 18, 14, 10, 10, 10),
    classSkills: ["perception", "survival"],
    advancements: [
      { level: 4, class: "fighter", feat: "ability-score-improvement", abilities: { dex: 2 } },
      { level: 6, class: "fighter", feat: "ability-score-improvement", abilities: { dex: 2 } },
      { level: 7, class: "rogue", skills: ["stealth"] },
    ],
    expertise: ["stealth", "perception"],
    featureChoices: { "fighter-fighting-style": "archery" },
  }
  assert.equal(sneakDice({ type: "pc", sheet: fighterRogue }), 2)
  const rogueFighter: Sheet = {
    ...fighterRogue,
    class: "rogue",
    subclass: "thief",
    classes: [
      { id: "rogue", level: 3, subclass: "thief" },
      { id: "fighter", level: 6, subclass: "champion" },
    ],
  }
  assert.equal(sneakDice({ type: "pc", sheet: rogueFighter }), 2)

  // 3. Paladin 6 / Bard 3 (secondary Bard): dieOf = 6 (NOT undefined!); Bard 3 / Paladin 6: dieOf = 6 (NOT 8!)
  const palBard: Sheet = {
    class: "paladin",
    level: 9,
    classes: [
      { id: "paladin", level: 6, subclass: "oath-of-devotion" },
      { id: "bard", level: 3, subclass: "college-of-lore" },
    ],
    species: "human",
    background: "noble",
    abilityScores: scores(16, 12, 14, 10, 10, 16),
    classSkills: ["persuasion", "religion"],
  }
  assert.equal(dieOf(palBard), 6)
  assert.equal(dieOf({ ...palBard, class: "bard", classes: [{ id: "bard", level: 3 }, { id: "paladin", level: 6 }] }), 6)

  // 4. Fighter 6 / Barbarian 3 (secondary Barbarian): rageDamageOf = 2 (NOT 0!); Barbarian 3 / Fighter 6: rageDamageOf = 2 (NOT 3!)
  const fighterBarb: Sheet = {
    class: "fighter",
    level: 9,
    classes: [
      { id: "fighter", level: 6, subclass: "champion" },
      { id: "barbarian", level: 3, subclass: "path-of-the-berserker" },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(18, 14, 14, 8, 10, 10),
    classSkills: ["athletics", "perception"],
  }
  assert.equal(rageDamageOf(fighterBarb), 2)
  assert.equal(rageDamageOf({ ...fighterBarb, class: "barbarian", classes: [{ id: "barbarian", level: 3 }, { id: "fighter", level: 6 }] }), 2)

  // 5. Fighter 6 / Monk 4: martialArtsDie = "1d6" (NOT undefined!), Slow Fall = 5*4 = 20 (NOT 50!), Deflect Attacks adds dex + 4 (NOT dex + 10!)
  const fighterMonk: Sheet = {
    class: "fighter",
    level: 10,
    classes: [
      { id: "fighter", level: 6, subclass: "champion" },
      { id: "monk", level: 4, subclass: "warrior-of-the-open-hand" },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(14, 18, 14, 10, 16, 8),
    classSkills: ["acrobatics", "perception"],
  }
  assert.equal(martialArtsDie(fighterMonk), "1d6")
  assert.equal(slowFallReduction({ type: "pc", sheet: fighterMonk }), 20)
  const deflect = monk.reactions!.find((r) => r.id === "deflect-attacks")!
  const deflected = deflect.onDamage!({
    characters: [],
    target: { id: "fm", name: "Kira", type: "pc", sheet: fighterMonk },
    attacker: { id: "foe", name: "Orc", type: "npc" },
    taken: 25,
    hit: "Orc hits.",
    types: ["slashing"],
    ask: () => true,
    roll: () => 5, // 5 + dex(4) + monkLevel(4) = 13 -> 25 - 13 = 12 (NOT 25 - 19 = 6!)
  })
  assert.equal(deflected?.taken, 12)

  // 6. Paladin 6 / Fighter 2: Second Wind heals 1d10 + 2 (NOT 1d10 + 8!)
  const palFighter: Sheet = {
    class: "paladin",
    level: 8,
    classes: [
      { id: "paladin", level: 6, subclass: "oath-of-devotion" },
      { id: "fighter", level: 2 },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 12, 14, 10, 10, 16),
    classSkills: ["persuasion", "religion"],
  }
  const pfHero = { id: "pf", name: "Dorian", type: "pc" as const, sheet: palFighter, hitPoints: 20 }
  const sw = useBonusAction({ characters: [pfHero], actorId: "pf", feature: "fighter-second-wind", roll: () => 5 })
  assert.equal(sw.use?.harm?.[0]?.amount, 7) // 5 + Fighter level 2 = 7 (NOT 5 + 8 = 13!)

  // 7. Fighter 9 / Rogue 5: Indomitable adds Fighter level 9 (NOT total level 14!)
  const indomHero = {
    id: "fr9",
    name: "Garrick",
    type: "pc" as const,
    sheet: {
      ...fighterRogue,
      level: 14,
      classes: [
        { id: "fighter" as const, level: 9, subclass: "champion" },
        { id: "rogue" as const, level: 5, subclass: "thief" },
      ],
    },
  }
  const rescued = indomitable({
    character: indomHero,
    result: { dice: [2], natural: 2, bonus: 3, total: 5, dc: 15, success: false, mode: "normal" },
    stakes: { damage: 20 },
    d20: () => 5,
  })
  // 5 + 3 (bonus) + 9 (Fighter level) = 17 (NOT 5 + 3 + 14 = 22!)
  assert.equal(rescued?.result.total, 17)

  // 8. Fighter 6 / Warlock 3 (Fiend): Eldritch Spear = 120 + 30*3 = 210 ft (NOT 120 + 30*9 = 390 ft!), Dark One's Blessing = CHA(3) + 3 = 6 THP (NOT 12!)
  const fighterLock: Sheet = {
    class: "fighter",
    level: 9,
    classes: [
      { id: "fighter", level: 6, subclass: "champion" },
      { id: "warlock", level: 3, subclass: "fiend-patron" },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 12, 14, 10, 10, 16),
    classSkills: ["athletics", "perception"],
    featurePicks: {
      "warlock-eldritch-invocations": [{ option: "eldritch-spear", cantrip: "eldritch-blast" }],
    },
  }
  const flHero = { id: "fl", name: "Riven", type: "pc" as const, sheet: fighterLock }
  assert.equal(classSpellRange(flHero, spellById.get("eldritch-blast")!), 210)
  const blessing = warlock.felled!({ character: flHero, felled: { id: "foe", name: "Orc", type: "npc" }, by: "fl" })
  assert.equal(blessing?.character.tempHitPoints, 6)

  // 9. Fighter 6 / Druid 2 (Wild Shape): grants 2 Temp HP & 1 hour (NOT 8 Temp HP & 4 hours!)
  const fighterDruid2: Sheet = {
    class: "fighter",
    level: 8,
    classes: [
      { id: "fighter", level: 6, subclass: "champion" },
      { id: "druid", level: 2 },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 12, 14, 10, 16, 10),
    classSkills: ["athletics", "perception"],
    featurePicks: { "druid-wild-shape": [{ option: "wolf" }] },
  }
  const wolfRule = wildShapeActions.find((a) => a.id === "wild-shape-wolf")!
  const shifted = wolfRule.use({
    characters: [{ id: "fd2", name: "Orin", type: "pc", sheet: fighterDruid2, hitPoints: 50 }],
    actor: { id: "fd2", name: "Orin", type: "pc", sheet: fighterDruid2, hitPoints: 50 },
    action: { id: "wild-shape-wolf", name: "Wild Shape: Wolf" },
    roll: () => 4,
  })
  assert.equal((shifted.characters[0] as { tempHitPoints?: number }).tempHitPoints, 2)
  assert.equal((shifted.characters[0] as { shape?: { hours: number } }).shape?.hours, 1)

  // 10. Cleric 8 / Fighter 8 (total 16, Cleric 8): Divine Strike deals 1d8 (upgrades at Cleric 14, NOT total level 14!)
  const fighterCleric: Sheet = {
    class: "fighter",
    level: 16,
    classes: [
      { id: "fighter", level: 8, subclass: "champion" },
      { id: "cleric", level: 8, subclass: "life-domain" },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(18, 12, 14, 10, 16, 10),
    classSkills: ["athletics", "perception"],
    featureChoices: { "cleric-blessed-strikes": "divine-strike" },
  }
  const dsRule = hitRule("divine-strike")!
  const dsHit = dsRule.damage!({
    attacker: { id: "fc", name: "Toren", type: "pc", sheet: fighterCleric },
    target: foe,
    weapon: "longsword",
    turnOf: "fc",
    attack: { id: "longsword", name: "Longsword", bonus: 7, damage: [{ dice: "1d8 + 4", type: "slashing" }], kind: "melee", reach: 5 },
    mode: "normal",
    present: [],
  })
  assert.equal(dsHit?.damage.dice, "1d8")

  // 11. Paladin 5 (CHA 18) / Land Druid 3 (WIS 14) -> Land's Aid uses Druid WIS DC (13, NOT Paladin CHA DC 15) and Druid level 3 (2d6, NOT level 8)
  const palDruid: Sheet = {
    class: "paladin",
    level: 8,
    classes: [
      { id: "paladin", level: 5, subclass: "oath-of-devotion" },
      { id: "druid", level: 3, subclass: "circle-of-the-land" },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 10, 14, 8, 14, 18),
    classSkills: ["persuasion", "religion"],
    featureChoices: { "circle-of-the-land-circle-of-the-land-spells": "temperate" },
  }
  const aid = landsAid({
    characters: [{ id: "pd", name: "Syl", type: "pc", sheet: palDruid, hitPoints: 50 }, foe],
    druidId: "pd",
    targets: ["foe"],
    d20: () => 13,
    roll: () => 4,
  })
  assert.equal(aid.saves[0]?.dc, 13)
  assert.equal(aid.saves[0]?.success, true)

  // 12. Fighter 12 / Paladin 6 (total 18, Paladin 6): Aura of Protection radius is 10 ft (expands to 30 ft at Paladin 18, NOT total 18!)
  const fighter12Pal6: Sheet = {
    class: "fighter",
    level: 18,
    classes: [
      { id: "fighter", level: 12, subclass: "champion" },
      { id: "paladin", level: 6, subclass: "oath-of-devotion" },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(18, 12, 14, 10, 10, 16),
    classSkills: ["athletics", "perception"],
  }
  assert.equal(auraReach({ type: "pc", sheet: fighter12Pal6 }, "paladin-aura-of-protection"), 10)
})

test("Extra Attack & Warlock Thirsting Blade / Devouring Blade do NOT stack (SRD 5.2.1 p. 25)", () => {
  // Fighter 5 (Extra Attack = 2) / Warlock 5 (Pact of the Blade + Thirsting Blade):
  // Total attacks per Attack action MUST stay 2 (1 follow-up), NEVER 3!
  const fighter5Lock5: Sheet = {
    class: "fighter",
    level: 10,
    subclass: "champion",
    classes: [
      { id: "fighter", level: 5, subclass: "champion" },
      { id: "warlock", level: 5, subclass: "fiend-patron" },
    ],
    species: "human",
    background: "soldier",
    abilityScores: scores(16, 12, 14, 10, 10, 16),
    classSkills: ["athletics", "perception"],
    weapons: ["longsword"],
    featurePicks: {
      "warlock-eldritch-invocations": [{ option: "pact-of-the-blade" }, { option: "thirsting-blade" }],
    },
  }
  assert.equal(attacksPerAction({ sheet: fighter5Lock5 }), 2)
  const after55 = attackAfter({ id: "f5l5", name: "Kael", type: "pc", sheet: fighter5Lock5 })
  assert.equal(after55.attacks, 1)
  assert.equal(after55["thirsting-blade"], undefined)

  // Fighter 5 (Extra Attack = 2) / Warlock 12 (Thirsting Blade + Devouring Blade = 3 with pact weapon):
  // attacks = 1 (from Extra Attack), thirsting-blade = undefined, devouring-blade = true -> 1 + 1 + 1 = 3 total (NEVER 4!)
  const fighter5Lock12: Sheet = {
    ...fighter5Lock5,
    level: 17,
    classes: [
      { id: "fighter", level: 5, subclass: "champion" },
      { id: "warlock", level: 12, subclass: "fiend-patron" },
    ],
    featurePicks: {
      "warlock-eldritch-invocations": [{ option: "pact-of-the-blade" }, { option: "thirsting-blade" }, { option: "devouring-blade" }],
    },
  }
  const after512 = attackAfter({ id: "f5l12", name: "Kael", type: "pc", sheet: fighter5Lock12 })
  assert.equal(after512.attacks, 1)
  assert.equal(after512["thirsting-blade"], undefined)
  assert.equal(after512["devouring-blade"], true)

  // Fighter 11 (Two Extra Attacks = 3) / Warlock 5 (Thirsting Blade):
  // attacks = 2 (3 total), thirsting-blade = undefined -> stays 3 total!
  const fighter11Lock5: Sheet = {
    ...fighter5Lock5,
    level: 16,
    classes: [
      { id: "fighter", level: 11, subclass: "champion" },
      { id: "warlock", level: 5, subclass: "fiend-patron" },
    ],
  }
  const after115 = attackAfter({ id: "f11l5", name: "Kael", type: "pc", sheet: fighter11Lock5 })
  assert.equal(after115.attacks, 2)
  assert.equal(after115["thirsting-blade"], undefined)
})

test("respecSheet rebuilds into and out of multiclass builds and gracefully handles Thief 4->3 attunement limit drop", () => {
  // 1. Single-class Fighter 5 -> Multiclass Fighter 3 / Wizard 2 via respecSheet
  const fighter5: Sheet = {
    ...buildSingle("fighter", 5, "human", "soldier"),
    copper: 7750,
    pack: [{ id: "rope", kind: "equipment" }],
    items: [{ id: "ring-of-protection", attuned: true }],
  }
  const l1 = autoCreate({ class: "fighter", species: "human", background: "soldier" })
  // Make sure INT >= 13 for Wizard multiclass prerequisite (and STR >= 13 for Fighter) and pick History for Wizard L2 Scholar
  l1.scoreMethod = "point-buy"
  l1.abilityScores = { str: 15, dex: 10, con: 14, int: 14, wis: 10, cha: 8 }
  l1.abilityIncrease = { str: 2, con: 1 }
  l1.classSkills = ["history", "perception"]
  const l1Made = createSheet({ class: "fighter", species: "human", background: "soldier" }, l1)
  if ("problems" in l1Made) assert.fail(l1Made.problems.join("; "))
  let sim = l1Made.sheet
  const levels: LevelUpChoices[] = []
  for (const targetClass of ["fighter", "fighter", "wizard", "wizard"] as const) {
    const pick = autoChoices(sim, targetClass)
    const stepped = levelUp(sim, pick)
    if ("problems" in stepped) assert.fail(stepped.problems.join("; "))
    levels.push(pick)
    sim = stepped.sheet
  }
  const toMulti: RespecChoices = { class: "fighter", level1: l1, levels }
  const multiRes = respecSheet(fighter5, toMulti)
  if ("problems" in multiRes) assert.fail(multiRes.problems.join("; "))
  assert.deepEqual(sheetProblems(multiRes.sheet), [])
  assert.equal(multiRes.sheet.level, 5)
  assert.equal(multiRes.sheet.classes?.length, 2)
  assert.equal(multiRes.sheet.copper, 7750)
  assert.ok(multiRes.sheet.pack?.some((e) => e.id === "rope"))
  assert.deepEqual(multiRes.sheet.items, [{ id: "ring-of-protection", attuned: true }])

  // 2. Multiclass Fighter 3 / Wizard 2 -> Single-class Cleric 5
  const toCleric = autoRespec(multiRes.sheet, "cleric", "acolyte")
  const clericRes = respecSheet(multiRes.sheet, toCleric)
  if ("problems" in clericRes) assert.fail(clericRes.problems.join("; "))
  assert.deepEqual(sheetProblems(clericRes.sheet), [])
  assert.equal(clericRes.sheet.class, "cleric")
  assert.equal(clericRes.sheet.classes, undefined)
  assert.equal(clericRes.sheet.copper, 7750)
  assert.ok(clericRes.sheet.pack?.some((e) => e.id === "rope"))
  assert.deepEqual(clericRes.sheet.items, [{ id: "ring-of-protection", attuned: true }])

  // 3. Level 13 Thief Rogue with 4 attuned items (Use Magic Device) -> Level 13 Fighter (limit 3)
  const thief13Base = buildSingle("rogue", 13, "human", "criminal", "thief")
  const thief13: Sheet = {
    ...thief13Base,
    items: [
      { id: "ring-of-protection", attuned: true },
      { id: "cloak-of-protection", attuned: true },
      { id: "amulet-of-health", attuned: true },
      { id: "winged-boots", attuned: true },
    ],
  }
  assert.deepEqual(sheetProblems(thief13), [])
  const toFighter13 = autoRespec(thief13, "fighter", "soldier")
  const rebuilt13 = respecSheet(thief13, toFighter13)
  if ("problems" in rebuilt13) assert.fail(`Thief 13 -> Fighter 13 respec failed: ${rebuilt13.problems.join("; ")}`)
  assert.deepEqual(sheetProblems(rebuilt13.sheet), [])
  assert.equal(rebuilt13.sheet.items?.length, 4)
  assert.equal(rebuilt13.sheet.items?.filter((i) => i.attuned).length, 3)
})
