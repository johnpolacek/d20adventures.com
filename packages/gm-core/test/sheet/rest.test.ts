import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { arcaneRecoveryOf } from "../../src/sheet/classes/wizard"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { exhaustionOf } from "../../src/sheet/conditions"
import { isStable, stable } from "../../src/sheet/death"
import { raisedTo } from "../../src/sheet/milestone"
import {
  applyOfferedRestSpells,
  featureRecharge,
  hasLongRestBeat,
  hitDiceLeft,
  hitDiceOf,
  hitDiceOffered,
  longRest,
  partyRest,
  passHours,
  playersChooseHitDice,
  prepareSpellsOnRest,
  restRefused,
  restSpellOptions,
  restSpellsOffered,
  shortRest,
  spendHitDice,
  spendOfferedHitDice,
  wakeStable,
} from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"
import { slotsLeft } from "../../src/sheet/spells"
import type { Concentration, Inspiration, SpellEffect } from "../../src/sheet/turn-effect"

// Every expected value below was worked out by hand from the SRD 5.2.1 rest rules and class features, not copied from the function's output.

const sheet = (path: string, level = 1): Sheet => ({
  ...(JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet,
  level,
})
type Character = {
  id: string
  name: string
  type: string
  controlledBy?: "ai"
  sheet?: Sheet
  statBlock?: string
  hitPoints?: number
  dead?: true
  hitDiceUsed?: number
  featureUses?: Record<string, number>
  spellSlots?: number[]
  tempHitPoints?: number
  inspiration?: Inspiration
  concentration?: Concentration
  conditions?: ConditionEntry[]
  spellEffects?: SpellEffect[]
}
// Thalbern, a level 5 Ranger with Constitution 13 (+1): 10 + 1, and 6 + 1 for each of four more levels, is 39. Five d10s.
const thalbern: Character = { id: "thalbern", name: "Thalbern", type: "pc", sheet: sheet("the-midnight-summons/characters/thalbern.json", 5), hitPoints: 39 }
// Branka, a level 5 Fighter at her 54: three Second Winds by the Fighter table, and one Action Surge.
const branka: Character = { id: "branka", name: "Branka", type: "pc", sheet: sheet("welcome-to-kordavos/characters/branka-stoneveil.json", 5), hitPoints: 54 }
// Ilya, a Bard with Charisma 16 (+3): three Bardic Inspirations. Level 1 has 8 hit points, level 5 has 28.
const ilya = (level: number): Character => ({ id: "ilya", name: "Ilya", type: "pc", sheet: sheet("welcome-to-kordavos/characters/ilya-veles.json", level), hitPoints: level === 1 ? 8 : 28 })
// Milos, a level 5 Cleric at his 33: two Channel Divinities.
const milos: Character = { id: "milos", name: "Milos", type: "pc", sheet: sheet("welcome-to-kordavos/characters/milos-radan.json", 5), hitPoints: 33 }
// Lyra, a Wizard with Constitution 10: 6 hit points, and 4 a level after. Level 4 has 18, level 5 has 22.
const lyra = (level: number, spellSlots?: number[]): Character => ({
  id: "lyra",
  name: "Lyra",
  type: "pc",
  sheet: sheet("covert-cargo/characters/1749159962941.json", level),
  hitPoints: 6 + 4 * (level - 1),
  ...(spellSlots ? { spellSlots } : {}),
})
const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() as number

test("a hero has as many Hit Point Dice as their level, of the class's die", () => {
  assert.deepEqual(hitDiceOf({ ...thalbern, hitDiceUsed: 2 }), { die: 10, total: 5, left: 3 })
  assert.deepEqual([hitDiceLeft(thalbern), hitDiceLeft({ ...thalbern, hitDiceUsed: 7 }), hitDiceLeft({ statBlock: "bandit" } as Character)], [5, 0, 0])
})

test("a Short Rest spends Hit Point Dice one at a time while the hero is a die's average or more short", () => {
  // At 25 of 39, 14 short of a d10's 5.5: a 6 and +1 make 7, 32. Still 7 short: a 3 and +1 make 4, 36. 3 short: he stops.
  const rested = shortRest({ ...thalbern, hitPoints: 25 }, { roll: falls(6, 3) })
  assert.deepEqual([rested.character.hitPoints, rested.character.hitDiceUsed, hitDiceLeft(rested.character)], [36, 2, 3])
  assert.deepEqual(rested.facts, ["Thalbern spends 2 Hit Point Dice and regains 11 hit points, now 36 of 39."])
  // With the dice spent he has none to spend: the rest gives nothing.
  const spent = shortRest({ ...thalbern, hitPoints: 25, hitDiceUsed: 5 }, { roll: falls() })
  assert.deepEqual([spent.character.hitPoints, spent.facts], [25, ["Thalbern rests for an hour, and nothing spent comes back."]])
})

test("each Hit Point Die heals at least 1, and the dice run out", () => {
  // Constitution 8 (-1): a level 5 Wizard with 6 - 1, and 3 a level after, has 17. At 5, a 1 on a d6 less 1 is 0, so 1.
  const frail: Character = { ...lyra(5), sheet: { ...(lyra(5).sheet as Sheet), abilityScores: { ...(lyra(5).sheet as Sheet).abilityScores, con: 8 } }, hitPoints: 5 }
  const rested = shortRest(frail, { roll: falls(1, 1, 1, 1, 1) })
  // Five dice, 1 each: 10 of 17, still short, and none left.
  assert.deepEqual([rested.character.hitPoints, hitDiceLeft(rested.character)], [10, 0])
  assert.deepEqual(rested.facts, ["Lyra spends 5 Hit Point Dice and regains 5 hit points, now 10 of 17."])
})

test("a Short Rest gives back what each feature's data says it does", () => {
  // Second Wind regains one of its three. Action Surge comes back whole.
  const fighter = shortRest({ ...branka, featureUses: { "fighter-second-wind": 3, "fighter-action-surge": 1 } }, { roll: falls() })
  assert.deepEqual(fighter.character.featureUses, { "fighter-second-wind": 2 })
  assert.deepEqual(fighter.facts, ["Branka regains one use of Second Wind.", "Branka regains one use of Action Surge."])
  // Channel Divinity regains one of its two.
  assert.deepEqual(shortRest({ ...milos, featureUses: { "cleric-channel-divinity": 2 } }, { roll: falls() }).character.featureUses, { "cleric-channel-divinity": 1 })
  // Bardic Inspiration waits for a Long Rest at level 1, and from level 5 Font of Inspiration brings all three back on a Short Rest.
  assert.deepEqual([featureRecharge("bard-bardic-inspiration", 1), featureRecharge("bard-bardic-inspiration", 5)], ["long-rest", "short-or-long-rest"])
  assert.deepEqual(shortRest({ ...ilya(1), featureUses: { "bard-bardic-inspiration": 3 } }, { roll: falls() }).character.featureUses, { "bard-bardic-inspiration": 3 })
  const font = shortRest({ ...ilya(5), featureUses: { "bard-bardic-inspiration": 3 } }, { roll: falls() })
  assert.deepEqual([font.character.featureUses, font.facts], [undefined, ["Ilya regains all expended uses of Bardic Inspiration."]])
  // Favored Enemy's free Hunter's Marks wait for a Long Rest.
  assert.deepEqual(shortRest({ ...thalbern, featureUses: { "ranger-favored-enemy": 2 } }, { roll: falls() }).character.featureUses, { "ranger-favored-enemy": 2 })
})

test("Arcane Recovery takes back the most slot levels it may, once a Long Rest", () => {
  // A level 4 Wizard recovers up to 2 levels: one level 2 slot or two level 1 slots, and the engine takes the higher slot.
  assert.deepEqual(arcaneRecoveryOf(lyra(4, [2, 1])), [0, 1])
  // A level 5 Wizard recovers 3: the level 2 and one level 1.
  assert.deepEqual(arcaneRecoveryOf(lyra(5, [2, 1])), [1, 1])
  // A level 1 Wizard recovers 1: one level 1 slot. With nothing spent there is nothing to recover. A Bard has no Arcane Recovery.
  assert.deepEqual([arcaneRecoveryOf(lyra(1, [2])), arcaneRecoveryOf(lyra(5)), arcaneRecoveryOf({ ...ilya(5), spellSlots: [4] })], [[1], [], []])
  const first = shortRest(lyra(4, [2, 1]), { roll: falls() })
  // Four level 1 and three level 2 slots, with two level 1 spent and the level 2 back.
  assert.deepEqual([first.character.spellSlots, slotsLeft(first.character).slice(0, 2), first.character.featureUses], [[2, 0], [2, 3], { "wizard-arcane-recovery": 1 }])
  assert.deepEqual(first.facts, ["Lyra uses Arcane Recovery and recovers 1 level 2 spell slot."])
  // Used, it waits for a Long Rest: a second Short Rest recovers nothing.
  assert.deepEqual(shortRest(first.character, { roll: falls() }).character.spellSlots, [2, 0])
  const slept = longRest(first.character).character
  assert.deepEqual([slept.spellSlots, slept.featureUses], [undefined, undefined])
})

test("a Short Rest's hour ends the spells that run out in it and a held die, and keeps Temporary Hit Points", () => {
  const before: Character = {
    ...thalbern,
    tempHitPoints: 4,
    inspiration: { die: 6, by: "ilya" },
    concentration: { spell: "hunters-mark" },
    spellEffects: [
      { spell: "bless", by: "milos", turns: 8 },
      { spell: "mage-armor", by: "lyra" },
    ],
  }
  // Bless lasts a minute and Hunter's Mark an hour: both end. Mage Armor's 8 hours go on.
  const after = shortRest(before, { roll: falls() }).character
  assert.deepEqual([after.tempHitPoints, after.inspiration, after.concentration, after.spellEffects], [4, undefined, undefined, [{ spell: "mage-armor", by: "lyra" }]])
})

test("a Long Rest gives back everything, and one level of Exhaustion", () => {
  const worn: Character = {
    ...thalbern,
    hitPoints: 20,
    hitDiceUsed: 3,
    spellSlots: [3, 1],
    featureUses: { "ranger-favored-enemy": 3 },
    tempHitPoints: 5,
    inspiration: { die: 6, by: "ilya" },
    concentration: { spell: "shield-of-faith" },
    conditions: [{ id: "exhaustion", level: 2 }],
    spellEffects: [{ spell: "mage-armor", by: "lyra" }],
  }
  const rested = longRest(worn)
  // Mage Armor's 8 hours are over, and the sleep ends Concentration. Thalbern is Human: Resourceful gives Heroic
  // Inspiration as the rest ends (SRD 5.2.1 p. 86).
  assert.deepEqual(rested.character, { ...thalbern, healthPercent: 100, conditions: [{ id: "exhaustion", level: 1 }], heroicInspiration: true })
  assert.deepEqual([hitDiceLeft(rested.character), slotsLeft(rested.character).slice(0, 2), exhaustionOf(rested.character)], [5, [4, 2], 1])
  assert.deepEqual(rested.facts, [
    "Thalbern finishes a Long Rest: 39 of 39 hit points, every Hit Point Die, spell slot and feature use back.",
    "Thalbern's Exhaustion falls to level 1.",
    "Thalbern gains Heroic Inspiration by Resourceful.",
  ])
  // A last level of Exhaustion ends the condition.
  const fresh = longRest({ ...thalbern, conditions: [{ id: "exhaustion", level: 1 }] })
  assert.deepEqual([fresh.character.conditions, fresh.facts[1]], [undefined, "Thalbern is no longer Exhausted."])
  // Heroic Inspiration already held is kept, never doubled, and told no more.
  const held = longRest({ ...thalbern, heroicInspiration: true })
  assert.deepEqual([held.character.heroicInspiration, held.facts.length], [true, 1])
})

test("a rest needs at least 1 hit point to start, and the dead are not restored", () => {
  const down: Character = { ...thalbern, hitPoints: 0, hitDiceUsed: 1, featureUses: { "ranger-favored-enemy": 1 } }
  for (const rested of [shortRest(down, { roll: falls(10) }), longRest(down)]) {
    assert.deepEqual(rested, { character: down, facts: ["Thalbern is at 0 hit points and cannot start a rest, so gains nothing from it."] })
  }
  const dead: Character = { ...thalbern, hitPoints: 0, dead: true }
  assert.deepEqual(longRest(dead), { character: dead, facts: ["Thalbern is dead, and a rest restores nothing."] })
})

test("an NPC's day's casts come back on a Long Rest and not a Short one", () => {
  // A Priest Acolyte has 11 hit points (2d8 + 2) and Divine Aid once a day.
  const acolyte: Character = { id: "acolyte", name: "Acolyte", type: "npc", statBlock: "priest-acolyte", hitPoints: 4, featureUses: { "Divine Aid": 1 } }
  const short = shortRest(acolyte, { roll: falls() })
  assert.deepEqual([short.character.featureUses, short.character.hitPoints], [{ "Divine Aid": 1 }, 4])
  const long = longRest(acolyte)
  assert.deepEqual([long.character.featureUses, long.character.hitPoints, long.facts], [undefined, 11, ["Acolyte finishes a Long Rest: 11 of 11 hit points, every daily use back."]])
})

test("the engine refuses a rest in the middle of a fight, and refuses a second Long Rest on cooldown", () => {
  const fightShort = restRefused({ kind: "short", inFight: true, characterName: "Thalbern" })
  assert.equal(fightShort?.name, "Not in a Fight")
  assert.match(fightShort?.text ?? "", /Short Rest while a fight is on/)

  const fightLong = restRefused({ kind: "long", inFight: true, characterName: "Thalbern" })
  assert.equal(fightLong?.name, "Not in a Fight")

  assert.equal(restRefused({ kind: "short", inFight: false, recentLongRest: true, characterName: "Thalbern" }), undefined)
  const spamLong = restRefused({ kind: "long", inFight: false, recentLongRest: true, characterName: "Thalbern" })
  assert.equal(spamLong?.name, "Long Rest Already Taken")

  assert.equal(hasLongRestBeat([{ story: [{ kind: "feature", name: "Short Rest" }] }]), false)
  assert.equal(hasLongRestBeat([{ story: [{ kind: "feature", name: "Long Rest" }] }]), true)
})

test("a Stable hero wakes with 1 hit point after 1d4 hours (during downtime, Short Rest, or Long Rest)", () => {
  const stableHero = stable({ ...thalbern, hitPoints: 0, hitDiceUsed: 2 })
  assert.equal(isStable(stableHero), true)

  // Short Rest (1 hour) with 1d4 = 3 -> remains Stable at 0 HP.
  const stayed = shortRest(stableHero, { roll: falls(3) })
  assert.equal(stayed.character.hitPoints, 0)
  assert.equal(isStable(stayed.character), true)
  assert.match(stayed.facts[0], /remains Stable at 0 hit points \(needs 3 hours/)

  // Short Rest (1 hour) with 1d4 = 1 -> wakes at 1 HP, no longer Stable.
  const wokeShort = shortRest(stableHero, { roll: falls(1) })
  assert.equal(wokeShort.character.hitPoints, 1)
  assert.equal(isStable(wokeShort.character), false)
  assert.match(wokeShort.facts[0], /regains 1 hit point after 1 hour/)

  // Long Rest (8 hours) with 1d4 = 4 -> always wakes at 1 HP after 4 hours (does not receive full Long Rest HP).
  const wokeLong = longRest(stableHero, { roll: falls(4) })
  assert.equal(wokeLong.character.hitPoints, 1)
  assert.equal(wokeLong.character.hitDiceUsed, 2)
  assert.match(wokeLong.facts[0], /regains 1 hit point after 4 hours/)

  // passHours / wakeStable handles arbitrary travel/downtime hours.
  assert.equal(wakeStable(stableHero, 2, falls(2)).woke, true)
  assert.equal(passHours(stableHero, 3, falls(4)).character.hitPoints, 0)
})

test("a player who chooses 0 Hit Point Dice spends none, and is told the dice still in hand", () => {
  const rested = shortRest({ ...thalbern, hitPoints: 25 }, { roll: falls(), hitDice: 0 })
  assert.deepEqual([rested.character.hitPoints, rested.character.hitDiceUsed, hitDiceLeft(rested.character)], [25, undefined, 5])
  assert.ok(rested.facts.includes("Thalbern is at 25 of 39 hit points with 5 Hit Point Dice to spend as the rest ends."))
})

test("a player spends as many Hit Point Dice as they chose, held to those left, and stops at full hit points", () => {
  // Partial: 2 of 5 at 10 of 39. A 6 and +1 make 7, 17. A 3 and +1 make 4, 21. Three are left.
  const two = spendHitDice({ ...thalbern, hitPoints: 10 }, 2, falls(6, 3))
  assert.deepEqual([two.spent, two.rolls, two.regained, two.left, two.character.hitPoints, two.character.hitDiceUsed], [2, [6, 3], 11, 3, 21, 2])
  assert.deepEqual(two.facts, ["Thalbern spends 2 Hit Point Dice and regains 11 hit points, now 21 of 39."])
  // Overspent: 5 asked with 2 left, at 5 of 39. A 4 and +1 make 5, 10. A 2 and +1 make 3, 13. None are left.
  const over = spendHitDice({ ...thalbern, hitPoints: 5, hitDiceUsed: 3 }, 5, falls(4, 2))
  assert.deepEqual([over.spent, over.regained, over.left, over.character.hitPoints, over.character.hitDiceUsed], [2, 8, 0, 13, 5])
  // At full: 3 asked at 35 of 39. An 8 and +1 is 9, held to 39, and the other two are kept.
  const full = spendHitDice({ ...thalbern, hitPoints: 35 }, 3, falls(8))
  assert.deepEqual([full.spent, full.regained, full.left, full.character.hitPoints], [1, 4, 4, 39])
  // 0 spends none, and the character comes back as it was.
  const none = spendHitDice({ ...thalbern, hitPoints: 25 }, 0, falls())
  assert.deepEqual([none.spent, none.facts, none.character.hitPoints], [0, [], 25])
})

test("a party's Short Rest leaves the player's hero their dice, and the engine spends an AI companion's", () => {
  // Branka, a level 5 Fighter with Constitution 16 (+3), at 30 of 54 is 24 short. A 7 and +3 make 10, 40. A 5 and +3
  // make 8, 48, still 6 short of a d10's 5.5. A 4 and +3 make 7, held to 54. Thalbern spends none.
  const party: Character[] = [
    { ...thalbern, hitPoints: 25 },
    { ...branka, hitPoints: 30, controlledBy: "ai" },
  ]
  assert.deepEqual(playersChooseHitDice(party), { thalbern: 0 })
  const rested = partyRest(party, "short", falls(7, 5, 4), { hitDiceToSpend: playersChooseHitDice(party) })
  const [hero, companion] = rested.characters
  assert.deepEqual([hero.hitPoints, hero.hitDiceUsed, companion.hitPoints, companion.hitDiceUsed], [25, undefined, 54, 3])
  assert.ok(rested.rested[1].facts.includes("Branka spends 3 Hit Point Dice and regains 24 hit points, now 54 of 54."))
})

test("Hit Point Dice are offered after a Short Rest beat, and refused in a fight, to an AI companion, or with no rest", () => {
  const rest = { kind: "feature", name: "Short Rest", character: "thalbern" }
  const hurt = { ...thalbern, hitPoints: 25 }
  const turn = { mode: "exploration" as const, story: [rest], characters: [hurt] }
  assert.deepEqual(hitDiceOffered(turn, "thalbern"), { die: 10, left: 5, missing: 14 })
  assert.equal(hitDiceOffered({ ...turn, mode: "combat" }, "thalbern"), undefined)
  assert.equal(hitDiceOffered({ ...turn, characters: [{ ...hurt, controlledBy: "ai" as const }] }, "thalbern"), undefined)
  assert.equal(hitDiceOffered({ ...turn, story: [] }, "thalbern"), undefined)
  assert.equal(hitDiceOffered({ ...turn, characters: [thalbern] }, "thalbern"), undefined)

  // A spend while offered: 1 die, a 6 and +1 make 7, 32 of 39. It is told in a feature beat of its own.
  const spent = spendOfferedHitDice(turn, "thalbern", 1, falls(6))
  if ("problem" in spent) assert.fail(spent.problem)
  assert.deepEqual([spent.character.hitPoints, spent.left], [32, 4])
  assert.deepEqual(spent.beat, {
    kind: "feature",
    by: { step: "reply", character: "thalbern" },
    character: "thalbern",
    name: "Hit Point Dice",
    recovery: { kind: "short", target: "thalbern", from: 25, to: 32, gains: [7] },
    text: "Thalbern spends 1 Hit Point Die and regains 7 hit points, now 32 of 39. 4 Hit Point Dice left.",
  })
  // With no count the engine chooses: 14 short, a 9 and +1 make 10, 35, 4 short, and it stops.
  const chosen = spendOfferedHitDice(turn, "thalbern", undefined, falls(9))
  if ("problem" in chosen) assert.fail(chosen.problem)
  assert.deepEqual([chosen.spent, chosen.character.hitPoints], [1, 35])
  for (const refused of [{ ...turn, mode: "combat" as const }, { ...turn, story: [] }, { ...turn, characters: [{ ...hurt, controlledBy: "ai" as const }] }]) {
    assert.ok("problem" in spendOfferedHitDice(refused, "thalbern", 1, falls(6)))
  }
})

test("SRD 5.2.1 prepared spell swapping on Long Rest (Cleric, Ranger, Wizard) and Short Rest (Wizard Memorize Spell)", () => {
  // Milos (level 1 Cleric): may replace ANY prepared Cleric spells on a Long Rest, none on a Short Rest.
  const milosSheet = sheet("welcome-to-kordavos/characters/milos-radan.json", 1)
  const milosLong = restSpellOptions(milosSheet, "long")[0]
  assert.ok(milosLong)
  assert.equal(milosLong.classId, "cleric")
  assert.equal(milosLong.maxSwaps, milosLong.prepared.length)
  assert.equal(restSpellOptions(milosSheet, "short").length, 0)
  const milosReplacement = milosLong.available.filter((id) => !milosLong.prepared.includes(id)).slice(0, 2)
  assert.equal(milosReplacement.length, 2)
  const milosNext = [...milosLong.prepared.slice(0, -2), ...milosReplacement]
  const milosApplied = prepareSpellsOnRest(milosSheet, "long", milosNext)
  assert.ok("sheet" in milosApplied)
  if ("sheet" in milosApplied) assert.deepEqual(milosApplied.added, milosReplacement)

  // Thalbern (level 1 Ranger): SRD 5.2.1 p. 59 lets a Ranger swap at most 1 prepared spell on a Long Rest.
  const rangerSheet = sheet("the-midnight-summons/characters/thalbern.json", 1)
  const rangerLong = restSpellOptions(rangerSheet, "long")[0]
  assert.ok(rangerLong)
  assert.equal(rangerLong.classId, "ranger")
  assert.equal(rangerLong.maxSwaps, 1)
  const rangerNew = rangerLong.available.filter((id) => !rangerLong.prepared.includes(id)).slice(0, 2)
  assert.ok("sheet" in prepareSpellsOnRest(rangerSheet, "long", [rangerLong.prepared[0], rangerNew[0]]))
  const tooMany = prepareSpellsOnRest(rangerSheet, "long", rangerNew)
  assert.ok("problem" in tooMany)

  // Lyra (Wizard): swaps any prepared spells from her spellbook on Long Rest, rejects spells outside her spellbook.
  const lyraSheet = sheet("covert-cargo/characters/1749159962941.json", 1)
  const lyraLong = restSpellOptions(lyraSheet, "long")[0]
  assert.ok(lyraLong)
  assert.equal(lyraLong.maxSwaps, lyraLong.prepared.length)
  assert.ok(lyraLong.available.every((id) => (lyraSheet.spellbook ?? []).includes(id)))
  const outsideBook = prepareSpellsOnRest(lyraSheet, "long", [...lyraLong.prepared.slice(0, -1), "shield"])
  assert.ok("problem" in outsideBook)

  // Level 5 Wizard: Memorize Spell offers swapping at most 1 spell from spellbook on a Short Rest.
  const lyra5Sheet = raisedTo({ id: "lyra", name: "Lyra", type: "pc", controlledBy: "ai", sheet: lyraSheet, hitPoints: 6 }, 5).sheet!
  const lyraShort = restSpellOptions(lyra5Sheet, "short")[0]
  assert.ok(lyraShort)
  assert.equal(lyraShort.maxSwaps, 1)
  const intoSpell = lyraShort.available.find((id) => !lyraShort.prepared.includes(id))!
  assert.ok(intoSpell)
  const lyra5: Character = { id: "lyra", name: "Lyra", type: "pc", sheet: lyra5Sheet, hitPoints: 22 }
  const shortTurn = { mode: "exploration" as const, story: [{ kind: "feature", name: "Short Rest", character: "lyra" }], characters: [lyra5] }
  assert.ok(restSpellsOffered(shortTurn, "lyra"))
  assert.equal(restSpellsOffered({ ...shortTurn, mode: "combat" }, "lyra"), undefined)
  const memorized = applyOfferedRestSpells(shortTurn, "lyra", [...lyraShort.prepared.slice(0, -1), intoSpell])
  assert.ok(!("problem" in memorized))
  if (!("problem" in memorized)) {
    assert.equal(memorized.beat?.name, "Memorize Spell")
    assert.ok(memorized.character.sheet?.spells?.includes(intoSpell))
    // Once Memorize Spell is recorded on this turn, it is not offered a second time on the same Short Rest.
    const afterTurn = { ...shortTurn, story: [...shortTurn.story, memorized.beat!], characters: [memorized.character] }
    assert.equal(restSpellsOffered(afterTurn, "lyra"), undefined)
  }

  // Bard (Ilya) and Fighter (Branka): cannot swap prepared spells on a Long Rest (SRD 5.2.1 Bard swaps on level-up only).
  const ilyaSheet = sheet("welcome-to-kordavos/characters/ilya-veles.json", 1)
  assert.equal(restSpellOptions(ilyaSheet, "long").length, 0)
  assert.equal(restSpellOptions(branka.sheet!, "long").length, 0)
})

test("Stable recovery uses one deadline across travel and rests, and only a full rest after waking restores resources", () => {
  const hero = stable({ ...thalbern, id: "thalbern", hitPoints: 0, hitDiceUsed: 1, spellSlots: [1] })
  const scheduled = wakeStable(hero, 0, falls(4), 100).character
  const early = partyRest([scheduled], "short", falls(1), { startSeconds: 100 }).characters[0]
  assert.equal(early.hitPoints, 0)
  assert.equal(wakeStable(early, 0, falls(1), 14499).woke, false)
  const awake = wakeStable(early, 0, falls(1), 14500)
  assert.equal(awake.character.hitPoints, 1)
  const rested = partyRest([awake.character], "long", falls(1), { startSeconds: 14500 }).characters[0]
  assert.equal(rested.healthPercent, 100)
  assert.equal(hitDiceLeft(rested), hitDiceLeft(thalbern))
  assert.deepEqual(slotsLeft(rested), slotsLeft(thalbern))
})
