import assert from "node:assert/strict"
import { test } from "node:test"
import { attacksOf, landBlow, rollAttack } from "../../src/sheet/attack"
import { attackRequirement } from "../../src/sheet/attack-roll"
import { checkBonus } from "../../src/sheet/check"
import { classConcentrationModes } from "../../src/sheet/class-rules"
import { autoCreate, createSheet } from "../../src/sheet/create"
import { canCounter, counterspellSave } from "../../src/sheet/counterspell"
import { deathSave, thrownDeathSave, withDamage } from "../../src/sheet/death"
import { deriveSheet } from "../../src/sheet/derive"
import { resolveDeathRules } from "../../src/sheet/difficulty"
import { settleFlight, shouldFallFromFlight } from "../../src/sheet/flight"
import { passivePerception } from "../../src/sheet/hiding"
import { levelUp } from "../../src/sheet/level-up"
import { autoChoices } from "../../src/sheet/milestone"
import { opportunityAttacks } from "../../src/sheet/reactions"
import type { Sheet } from "../../src/sheet/sheet"
import { applySpellDamageReduction, settleConcentration } from "../../src/sheet/spell-effects"
import { spellById } from "@d20/srd/spells"

const scores = (str: number, dex: number, con: number, int: number, wis: number, cha: number) => ({ str, dex, con, int, wis, cha })

function buildSingle(classId: "fighter" | "rogue" | "wizard" | "cleric" | "paladin" | "monk" | "warlock", level: number, species = "human", background = "soldier"): Sheet {
  const pick = { class: classId, species, background } as const
  const made = createSheet(pick, autoCreate(pick))
  if ("problems" in made) assert.fail(made.problems.join("; "))
  let sheet = made.sheet
  for (let lvl = 2; lvl <= level; lvl++) {
    const next = levelUp(sheet, autoChoices(sheet))
    if ("problems" in next) assert.fail(`level ${lvl}: ${next.problems.join("; ")}`)
    sheet = next.sheet
  }
  return sheet
}

test("Concentration saves: DC = max(10, floor(dmg/2)), THP damage, Bless/Warding Bond/Bane, Aura, Eldritch Mind, Resistance cantrip, Exhaustion, and Incapacitated auto-drop", () => {
  const wizSheet: Sheet = { ...buildSingle("wizard", 5), abilityScores: scores(8, 14, 14, 16, 10, 10) } // CON +2 (not prof)
  const paladinSheet: Sheet = { ...buildSingle("paladin", 6), abilityScores: scores(16, 10, 14, 8, 10, 18) } // CHA +4 Aura
  const paladin = { id: "pal", name: "Aria", type: "pc" as const, sheet: paladinSheet, hitPoints: 50, position: { x: 5, y: 0 } }
  const conBonus = (c: { type: string; sheet?: Sheet; conditions?: readonly { id: string; level?: number }[] }) =>
    checkBonus(c as Parameters<typeof checkBonus>[0], { kind: "save", ability: "con" })

  // 1. High damage (31 HP -> DC 15) vs. low damage (12 HP -> DC 10)
  const wizBefore = { id: "wiz", name: "Lyra", type: "pc" as const, sheet: wizSheet, hitPoints: 40, concentration: { spell: "haste" }, position: { x: 0, y: 0 } }
  const wizAfter31 = { ...wizBefore, hitPoints: 9 }
  const highRes = settleConcentration({ before: [wizBefore], after: [wizAfter31], bonus: conBonus, d20: () => 13 })
  assert.equal(highRes.saves[0]?.dc, 15) // floor(31 / 2) = 15
  assert.equal(highRes.saves[0]?.total, 15) // 13 + 2 CON = 15 -> success!
  assert.equal(highRes.saves[0]?.success, true)

  // 2. Temporary Hit Points damage MUST STILL trigger Concentration save (SRD 5.2.1)!
  // 24 damage absorbed entirely by 30 Temp HP -> DC = max(10, floor(24/2)) = 12!
  const thpBefore = { ...wizBefore, tempHitPoints: 30 }
  const thpAfter = { ...wizBefore, tempHitPoints: 6 } // 0 real HP lost, 24 THP lost!
  const thpRes = settleConcentration({ before: [thpBefore], after: [thpAfter], bonus: conBonus, d20: () => 8 })
  assert.equal(thpRes.saves.length, 1)
  assert.equal(thpRes.saves[0]?.dc, 12)
  assert.equal(thpRes.saves[0]?.success, false) // 8 + 2 = 10 < 12 -> loses Concentration!
  assert.equal(thpRes.characters[0].concentration, undefined)

  // Combined THP (10) + HP (16) = 26 total damage -> DC 13 (NOT DC 10 from 16 alone!)
  const splitBefore = { ...wizBefore, tempHitPoints: 10 }
  const splitAfter = { ...wizBefore, hitPoints: 24, tempHitPoints: undefined }
  const splitRes = settleConcentration({ before: [splitBefore], after: [splitAfter], bonus: conBonus, d20: () => 10 })
  assert.equal(splitRes.saves[0]?.dc, 13)
  assert.equal(splitRes.saves[0]?.success, false) // 10 + 2 = 12 < 13!

  // 3. Bless (+1d4) + Warding Bond (+1) + Paladin Aura of Protection (+4) all apply to Concentration saves!
  const blessedBefore = {
    ...wizBefore,
    spellEffects: [
      { spell: "bless", by: "cleric", turns: 10 },
      { spell: "warding-bond", by: "cleric", turns: 600 },
    ],
  }
  const blessedAfter = { ...blessedBefore, hitPoints: 10 } // 30 damage -> DC 15
  // d20 = 5, CON +2, Aura +4, Bless +3 (d4=3), Warding Bond +1 => total = 5 + 2 + 4 + 3 + 1 = 15 >= 15!
  const blessRes = settleConcentration({
    before: [blessedBefore, paladin],
    after: [blessedAfter, paladin],
    bonus: conBonus,
    d20: () => 5,
    roll: () => 3,
  })
  assert.equal(blessRes.saves[0]?.dc, 15)
  assert.equal(blessRes.saves[0]?.total, 15)
  assert.equal(blessRes.saves[0]?.success, true)

  // 4. Exhaustion 2 (-4 penalty) lowers Concentration save
  const exhaustedBefore = { ...wizBefore, conditions: [{ id: "exhaustion" as const, level: 2 }] }
  const exhaustedAfter = { ...exhaustedBefore, hitPoints: 30 } // 10 dmg -> DC 10
  // d20 = 11, CON +2, Exhaustion -4 => total 9 < 10 -> fails!
  const exhRes = settleConcentration({ before: [exhaustedBefore], after: [exhaustedAfter], bonus: conBonus, d20: () => 11 })
  assert.equal(exhRes.saves[0]?.total, 9)
  assert.equal(exhRes.saves[0]?.success, false)

  // 5. Eldritch Mind grants Advantage on Concentration saves
  const lockSheet: Sheet = {
    ...buildSingle("warlock", 5),
    abilityScores: scores(8, 14, 14, 10, 10, 16),
    featurePicks: {
      "warlock-eldritch-invocations": [
        { option: "eldritch-mind" },
        { option: "agonizing-blast", cantrip: "eldritch-blast" },
        { option: "devils-sight" },
        { option: "pact-of-the-blade" },
        { option: "thirsting-blade" },
      ],
    },
  }
  const lockBefore = { id: "lock", name: "Vex", type: "pc" as const, sheet: lockSheet, hitPoints: 40, concentration: { spell: "hex" } }
  const lockAfter = { ...lockBefore, hitPoints: 30 } // DC 10
  let i = 0
  const advDice = [3, 14]
  const mindRes = settleConcentration({
    before: [lockBefore],
    after: [lockAfter],
    bonus: conBonus,
    modes: classConcentrationModes,
    d20: () => advDice[i++] ?? 14,
  })
  assert.equal(mindRes.saves[0]?.natural, 14)
  assert.equal(mindRes.saves[0]?.success, true)

  // 6. Resistance cantrip (SRD 5.2.1: reduces chosen damage type by 1d4 once per turn) lowers Concentration DC!
  const resistedTarget = {
    ...wizBefore,
    spellEffects: [{ spell: "resistance", by: "cleric", choice: "fire", turns: 10 }],
  }
  const reduced = applySpellDamageReduction(resistedTarget, ["fire"], 24, () => 4) // 24 - 4 = 20 -> DC 10 instead of DC 12!
  assert.equal(reduced.amount, 20)
  const afterReduced = { ...reduced.target, hitPoints: 40 - reduced.amount }
  const resConc = settleConcentration({ before: [resistedTarget], after: [afterReduced], bonus: conBonus, d20: () => 8 })
  assert.equal(resConc.saves[0]?.dc, 10)
  assert.equal(resConc.saves[0]?.success, true) // 8 + 2 = 10 >= 10 (would have failed DC 12!)

  // 7. Incapacitated auto-drops Concentration with ZERO saving throw rolled!
  let rolled = false
  const incapAfter = { ...wizBefore, conditions: [{ id: "incapacitated" as const }] }
  const incapRes = settleConcentration({
    before: [wizBefore],
    after: [incapAfter],
    bonus: conBonus,
    d20: () => {
      rolled = true
      return 20
    },
  })
  assert.equal(rolled, false)
  assert.equal(incapRes.saves.length, 0)
  assert.equal(incapRes.characters[0].concentration, undefined)
})

test("Sight/Light × Opportunity Attacks, Counterspell (including multiclass DC), Hide, and Sneak Attack", () => {
  const fighterSheet = buildSingle("fighter", 5)
  const rogueSheet: Sheet = { ...buildSingle("rogue", 5), weapons: ["rapier"], abilityScores: scores(10, 18, 12, 10, 12, 10) }
  const wizardSheet: Sheet = {
    ...buildSingle("wizard", 5),
    spells: ["shield", "magic-missile", "detect-magic", "mage-armor", "misty-step", "web", "fireball", "counterspell", "haste"],
    spellbook: ["shield", "magic-missile", "detect-magic", "identify", "mage-armor", "sleep", "feather-fall", "find-familiar", "misty-step", "web", "fireball", "counterspell", "haste", "fly"],
  }

  // 1. Opportunity Attacks vs Blinded, Invisible, Darkness, Fog Cloud, Blindsight, Truesight, See Invisibility
  const mover = { id: "m", name: "Mover", type: "pc" as const, sheet: fighterSheet, hitPoints: 40, position: { x: 0, y: 0 } }
  const watcher = { id: "w", name: "Guard", type: "npc" as const, statBlock: "guard", hitPoints: 11, position: { x: 5, y: 0 } }

  // Blinded watcher (no Blindsight) -> NO OA
  assert.equal(opportunityAttacks({ mover, from: { x: 0, y: 0 }, to: { x: 20, y: 0 }, everyone: [mover, { ...watcher, conditions: [{ id: "blinded" as const }] }] }).length, 0)

  // Blinded watcher WITH Blindsight (Giant Constrictor Snake is Huge with 10 ft reach -> move past reach to x=35) -> YES OA!
  const blindsightWatcher = { id: "bs", name: "Snake", type: "npc" as const, statBlock: "giant-constrictor-snake", hitPoints: 60, position: { x: 5, y: 0 }, conditions: [{ id: "blinded" as const }] }
  assert.equal(opportunityAttacks({ mover, from: { x: 0, y: 0 }, to: { x: 35, y: 0 }, everyone: [mover, blindsightWatcher] }).length, 1)

  // Invisible mover -> NO OA from normal watcher; YES OA from watcher with See Invisibility or True Seeing!
  const invisMover = { ...mover, conditions: [{ id: "invisible" as const }] }
  assert.equal(opportunityAttacks({ mover: invisMover, from: { x: 0, y: 0 }, to: { x: 20, y: 0 }, everyone: [invisMover, watcher] }).length, 0)
  const seeInvisWatcher = { ...watcher, spellEffects: [{ spell: "see-invisibility", by: "w", turns: 600 }] }
  assert.equal(opportunityAttacks({ mover: invisMover, from: { x: 0, y: 0 }, to: { x: 20, y: 0 }, everyone: [invisMover, seeInvisWatcher] }).length, 1)

  // Fog Cloud blocks True Seeing, pierced ONLY by Blindsight!
  const fogCaster = { id: "fc", name: "Druid", type: "pc" as const, sheet: fighterSheet, hitPoints: 40, position: { x: 0, y: 0 }, spellEffects: [{ spell: "fog-cloud", by: "fc", at: { x: 0, y: 0 }, turns: 100 }] }
  const trueSightWatcher = { ...watcher, spellEffects: [{ spell: "true-seeing", by: "w", turns: 600 }] }
  assert.equal(opportunityAttacks({ mover, from: { x: 0, y: 0 }, to: { x: 20, y: 0 }, everyone: [mover, trueSightWatcher, fogCaster] }).length, 0)
  assert.equal(opportunityAttacks({ mover, from: { x: 0, y: 0 }, to: { x: 35, y: 0 }, everyone: [mover, blindsightWatcher, fogCaster] }).length, 1)

  // 2. Counterspell sight checks + Multiclass DC!
  const fireball = spellById.get("fireball")!
  const enemyCaster = { id: "ec", name: "Mage", type: "npc" as const, statBlock: "mage", hitPoints: 40, position: { x: 30, y: 0 } }
  const wizCounterer = { id: "wc", name: "Lyra", type: "pc" as const, sheet: wizardSheet, hitPoints: 30, position: { x: 0, y: 0 } }
  assert.equal(canCounter(wizCounterer, enemyCaster, fireball, [wizCounterer, enemyCaster]), true)
  // Invisible enemy caster cannot be countered unless counterer has See Invisibility / Truesight
  const invisMage = { ...enemyCaster, conditions: [{ id: "invisible" as const }] }
  assert.equal(canCounter(wizCounterer, invisMage, fireball, [wizCounterer, invisMage]), false)
  const seeInvisWiz = { ...wizCounterer, spellEffects: [{ spell: "see-invisibility", by: "wc", turns: 600 }] }
  assert.equal(canCounter(seeInvisWiz, invisMage, fireball, [seeInvisWiz, invisMage]), true)

  // Multiclass Cleric 3 (WIS 12, +1 -> DC 12) / Wizard 5 (INT 18, +4 -> DC 15) at total level 8 (PB +3):
  // Counterspell MUST use Wizard's INT DC 15, NOT Cleric's WIS DC 12!
  const clericWiz: Sheet = {
    class: "cleric",
    level: 8,
    subclass: "life-domain",
    classes: [
      { id: "cleric", level: 3, subclass: "life-domain", cantrips: ["guidance", "sacred-flame", "spare-the-dying"], spells: ["guiding-bolt", "healing-word", "sanctuary", "command", "spiritual-weapon", "hold-person"] },
      { id: "wizard", level: 5, subclass: "evoker", cantrips: ["fire-bolt", "mage-hand", "light", "ray-of-frost"], spells: ["shield", "magic-missile", "detect-magic", "mage-armor", "misty-step", "web", "fireball", "counterspell", "haste"] },
    ],
    species: "human",
    background: "acolyte",
    abilityScores: scores(10, 12, 12, 18, 12, 10),
    classSkills: ["history", "medicine"],
    featureChoices: { "cleric-divine-order": "protector" },
    spellbook: ["shield", "magic-missile", "detect-magic", "identify", "mage-armor", "sleep", "feather-fall", "find-familiar", "misty-step", "web", "fireball", "counterspell", "haste", "fly"],
  }
  const cwCounterer = { id: "cw", name: "Alden", type: "pc" as const, sheet: clericWiz, hitPoints: 50, position: { x: 0, y: 0 } }
  const csSave = counterspellSave({ caster: enemyCaster, counterer: cwCounterer, characters: [cwCounterer, enemyCaster], d20: () => 12, roll: () => 4 })
  assert.equal(csSave.dc, 15) // 8 + 3 (PB) + 4 (INT) = 15 (NOT Cleric DC 12!)

  // 3. Hide / Passive Perception in Dim Light & Darkness
  const humanGuard = { id: "hg", name: "Guard", type: "npc" as const, statBlock: "guard", hitPoints: 11, position: { x: 10, y: 0 } }
  const brightPP = passivePerception(humanGuard, [humanGuard], "bright")
  const dimPP = passivePerception(humanGuard, [humanGuard], "dim")
  assert.equal(dimPP, brightPP - 5)

  // 4. Sneak Attack × Sight: Invisible foe blocks Sneak Attack (Disadvantage), See Invisibility restores it!
  const rogue = { id: "rog", name: "Sable", type: "pc" as const, sheet: rogueSheet, hitPoints: 35, position: { x: 0, y: 0 } }
  const ally = { id: "ally", name: "Tank", type: "pc" as const, sheet: fighterSheet, hitPoints: 45, position: { x: 10, y: 0 } }
  const invisFoe = { id: "ifoe", name: "Bandit", type: "npc" as const, statBlock: "bandit", hitPoints: 30, position: { x: 5, y: 0 }, conditions: [{ id: "invisible" as const }] }

  const rapier = attacksOf(rogue).find((a) => a.id === "rapier")!
  const blindReq = attackRequirement({ character: rogue, target: invisFoe, attack: rapier, present: [rogue, ally, invisFoe] })
  assert.ok("roll" in blindReq)
  assert.equal(blindReq.roll.mode, "disadvantage")
  const blindSwing = landBlow(
    { attacker: rogue, target: invisFoe, roll: () => 4, present: [rogue, ally, invisFoe], turnOf: "rog" },
    rollAttack({ attacker: rogue, target: invisFoe, weapon: "rapier", dice: [18, 16], mode: blindReq.roll.mode, present: [rogue, ally, invisFoe], roll: () => 4 })
  )
  assert.equal(blindSwing.roll.mode, "disadvantage")
  assert.equal(blindSwing.features?.includes("Sneak Attack") ?? false, false)

  const seeInvisRogue = { ...rogue, spellEffects: [{ spell: "see-invisibility", by: "rog", turns: 600 }] }
  const clearReq = attackRequirement({ character: seeInvisRogue, target: invisFoe, attack: rapier, present: [seeInvisRogue, ally, invisFoe] })
  assert.ok("roll" in clearReq)
  assert.equal(clearReq.roll.mode, "normal")
  const clearSwing = landBlow(
    { attacker: seeInvisRogue, target: invisFoe, roll: () => 4, present: [seeInvisRogue, ally, invisFoe], turnOf: "rog" },
    rollAttack({ attacker: seeInvisRogue, target: invisFoe, weapon: "rapier", dice: [16], mode: clearReq.roll.mode, present: [seeInvisRogue, ally, invisFoe], roll: () => 4 })
  )
  assert.equal(clearSwing.roll.mode, "normal")
  assert.ok(clearSwing.features?.includes("Sneak Attack"))
})

test("Prone + Flying fall triggers (non-hover vs hover) + Feather Fall and Monk Slow Fall reactions", () => {
  const monkSheet = buildSingle("monk", 6) // Slow Fall = 5 * 6 = 30
  const wizardSheet: Sheet = {
    ...buildSingle("wizard", 5),
    spells: ["shield", "magic-missile", "detect-magic", "mage-armor", "feather-fall", "misty-step", "web", "fireball", "fly"],
    spellbook: ["shield", "magic-missile", "detect-magic", "identify", "mage-armor", "sleep", "feather-fall", "find-familiar", "misty-step", "web", "fireball", "counterspell", "haste", "fly"],
  }
  const wizard = { id: "wiz", name: "Lyra", type: "pc" as const, sheet: wizardSheet, hitPoints: 30, position: { x: 10, y: 0, z: 0 } }

  // 1. Flying Monk (via Winged Boots — Fly Speed WITHOUT Hover) knocked Prone at 40 ft altitude -> MUST fall!
  // (Note: per SRD 5.2.1 p. 18647, the Fly spell grants Hover, so Fly keeps you aloft when Prone while Winged Boots do not.)
  const wingedMonkSheet: Sheet = { ...monkSheet, items: [{ id: "winged-boots", attuned: true }] }
  const flyingMonk = {
    id: "mk",
    name: "Kira",
    type: "pc" as const,
    sheet: wingedMonkSheet,
    hitPoints: 45,
    position: { x: 0, y: 0, z: 40 },
    conditions: [{ id: "prone" as const }],
  }
  assert.equal(shouldFallFromFlight(flyingMonk), true)
  // Contrast: Fly spell grants Hover in SRD 5.2.1 -> Prone does NOT cause a fall while Fly is active!
  assert.equal(shouldFallFromFlight({ ...flyingMonk, spellEffects: [{ spell: "fly", by: "wiz", turns: 100 }] }), false)

  // With Feather Fall Reaction from ally wizard: 0 damage, lands at z = 0!
  const withFeather = settleFlight({
    characters: [flyingMonk, wizard],
    characterId: "mk",
    roll: () => 5,
    ask: (offer) => offer.id === "feather-fall",
  })
  assert.equal(withFeather.falls[0]?.result.taken, 0)
  assert.equal(withFeather.falls[0]?.result.preventedBy, "feather-fall")
  assert.equal(withFeather.characters.find((c) => c.id === "mk")?.position?.z, undefined)

  // Without Feather Fall, Monk's Slow Fall (5 * 6 = 30) reduces 4d6 (rolling 5s = 20) to 0!
  const withSlowFall = settleFlight({
    characters: [flyingMonk],
    characterId: "mk",
    roll: () => 5,
    ask: (offer) => offer.id === "slow-fall",
  })
  assert.equal(withSlowFall.falls[0]?.result.rawDamage, 20)
  assert.equal(withSlowFall.falls[0]?.result.taken, 0)
  assert.equal(withSlowFall.falls[0]?.result.preventedBy, "slow-fall")

  // 2. Hovering creature (Air Elemental has Fly + Hover) knocked Prone at 40 ft -> does NOT fall!
  const hoverer = {
    id: "ae",
    name: "Air Elemental",
    type: "npc" as const,
    statBlock: "air-elemental",
    hitPoints: 90,
    position: { x: 0, y: 0, z: 40 },
    conditions: [{ id: "prone" as const }],
  }
  assert.equal(shouldFallFromFlight(hoverer), false)
})

test("Death Saves: Exhaustion, Natural 1/20 immunity to bonuses/penalties, Bless/Ring/Aura, Heroic Inspiration rescue, and Story vs Honour difficulty", () => {
  const fighterSheet: Sheet = {
    ...buildSingle("fighter", 5),
    items: [{ id: "ring-of-protection", attuned: true }], // +1 to all saves
  }
  const paladinSheet: Sheet = { ...buildSingle("paladin", 6), abilityScores: scores(16, 10, 14, 8, 10, 20) } // CHA +5 Aura
  const paladin = { id: "pal", name: "Aria", type: "pc" as const, sheet: paladinSheet, hitPoints: 50, position: { x: 5, y: 0 } }
  const dyingHero = {
    id: "hero",
    name: "Branka",
    type: "pc" as const,
    controlledBy: "ai" as const,
    sheet: fighterSheet,
    hitPoints: 0,
    deathSaves: { successes: 0, failures: 0 },
    position: { x: 0, y: 0 },
  }

  // 1. Exhaustion 2 (-4 penalty): d20 = 13 -> 9 (fail); d20 = 14 -> 10 (success)
  const exhDying = { ...dyingHero, conditions: [{ id: "exhaustion" as const, level: 2 }] }
  assert.equal(deathSave(exhDying, 13).success, false)
  assert.equal(deathSave(exhDying, 14).success, true)

  // 2. Natural 1 is ALWAYS 2 failures even when Aura (+5) + Ring (+1) + Bless (+4) pushes total to 11 >= 10!
  const megaBuffed = { ...dyingHero, spellEffects: [{ spell: "bless", by: "cleric", turns: 10 }] }
  const nat1 = thrownDeathSave({
    character: megaBuffed,
    dice: [1],
    mode: "normal",
    present: [megaBuffed, paladin],
    d20: () => 1,
    roll: () => 4,
  })
  assert.equal(nat1.saved.success, false)
  assert.equal(nat1.saved.saves.failures, 2)

  // 3. Natural 20 ALWAYS succeeds and revives at 1 HP even with Exhaustion 5 (-10)!
  const exh5Dying = { ...dyingHero, conditions: [{ id: "exhaustion" as const, level: 5 }] }
  const nat20 = deathSave(exh5Dying, 20)
  assert.equal(nat20.success, true)
  assert.equal(nat20.fate, "revived")
  assert.equal(nat20.character.hitPoints, 1)

  // 4. thrownDeathSave includes Ring of Protection (+1) + Bless (+1d4): d20 = 6 + 1 (Ring) + 3 (Bless) = 10 -> SUCCESS!
  const ringBlessed = { ...dyingHero, spellEffects: [{ spell: "bless", by: "cleric", turns: 10 }] }
  const saveWithBuffs = thrownDeathSave({
    character: ringBlessed,
    dice: [6],
    mode: "normal",
    present: [ringBlessed],
    d20: () => 6,
    roll: () => 3,
  })
  assert.equal(saveWithBuffs.result.total, 10)
  assert.equal(saveWithBuffs.saved.success, true)

  // 5. Heroic Inspiration rescues a failed Natural 1 Death Save (even when buffs totaled >= 10!)
  const inspired = { ...megaBuffed, heroicInspiration: true as const }
  const rescuedNat1 = thrownDeathSave({
    character: inspired,
    dice: [1],
    mode: "normal",
    present: [inspired, paladin],
    d20: () => 12, // reroll lands on 12!
    roll: () => 4,
  })
  assert.ok(rescuedNat1.answer.rescued)
  assert.equal(rescuedNat1.saved.natural, 12)
  assert.equal(rescuedNat1.saved.success, true)

  // 6. Story vs Honour Mode Death Saves:
  // Story forces playerDeath = false -> 3rd failure stabilizes instead of killing!
  const storyRules = resolveDeathRules(true, "story")
  assert.equal(storyRules.playerDeath, false)
  const twoFailures = { ...dyingHero, deathSaves: { successes: 0, failures: 2 } }
  const storyThirdFail = deathSave(twoFailures, 5, storyRules)
  assert.equal(storyThirdFail.fate, "stable")
  assert.equal(storyThirdFail.character.dead, undefined)

  // Honour forces playerDeath = true (even if adventure config had playerDeath: false!) -> 3rd failure KILLS!
  const honourRules = resolveDeathRules(false, "honour")
  assert.equal(honourRules.playerDeath, true)
  const honourThirdFail = deathSave(twoFailures, 5, honourRules)
  assert.equal(honourThirdFail.fate, "dies")
  assert.equal(honourThirdFail.character.dead, true)

  // Massive damage in Story stabilizes; in Honour kills outright!
  const hurt = { ...dyingHero, hitPoints: 5, deathSaves: undefined }
  assert.equal(withDamage(hurt, 100, { rules: storyRules }).fate, "stable")
  assert.equal(withDamage(hurt, 100, { rules: honourRules }).fate, "killed")
})
