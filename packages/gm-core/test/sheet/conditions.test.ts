import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { conditionIds } from "@d20/srd"
import { charmedSocialModesForCheck, createRollRequirementService } from "../../src/services/roll-requirement-service"
import { attackBonusParts, attacksOf, defensesOf, strike } from "../../src/sheet/attack"
import { type Check, checkBonus, checkBonusParts, combineModes, resolveCheck } from "../../src/sheet/check"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import {
  attackModesFrom,
  CONDITION_RULES,
  cannotAttack,
  checkModesFrom,
  conditionsAtEncounterEnd,
  conditionsAtRoundStart,
  conditionsOf,
  conditionWords,
  isCharmedBy,
  isHidden,
  lostSensesOf,
  saveFailedBy,
  senseFailedBy,
  withCondition,
  withoutCondition,
} from "../../src/sheet/conditions"
import { atRoundStart } from "../../src/sheet/death"
import { applyStakes } from "../../src/sheet/harm"
import type { Sheet } from "../../src/sheet/sheet"
import { conditionLabel } from "../../src/utils/condition-label"
import { isIncapacitated, takesTurn } from "../../src/utils/turn-actors"

// Every expected value below was worked out by hand from the SRD 5.2.1 conditions, not copied from the function's output.

const sheet = JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json", import.meta.url), "utf8")).sheet as Sheet
type Character = {
  id: string
  name: string
  type: string
  sheet?: Sheet
  statBlock?: string
  hitPoints?: number
  conditions?: ConditionEntry[]
  isComplete?: boolean
  hasReplied?: boolean
  dead?: true
}
// Thalbern, a level 1 Ranger: 11 hit points, Armor Class 15, Longbow +5, Perception +3.
const thalbern = (...conditions: ConditionEntry[]): Character => ({ id: "thalbern", name: "Thalbern", type: "pc", sheet, hitPoints: 11, ...(conditions.length ? { conditions } : {}) })
// An Owlbear: 59 hit points, Armor Class 13, Rend +7 for 2d8 + 5.
const owlbear = (...conditions: ConditionEntry[]): Character => ({ id: "owlbear", name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59, ...(conditions.length ? { conditions } : {}) })
const skeleton: Character = { id: "skeleton", name: "Skeleton", type: "npc", statBlock: "skeleton", hitPoints: 13 }
const stealth: Check = { kind: "skill", skill: "stealth" }
const perception: Check = { kind: "skill", skill: "perception" }
const save = (ability: "str" | "dex" | "con" | "wis"): Check => ({ kind: "save", ability })
const modes = (found: { mode: string }[]) => found.map((source) => source.mode)

test("the rules have the SRD's fifteen conditions, and four of them carry Incapacitated", () => {
  assert.deepEqual(Object.keys(CONDITION_RULES).sort(), [...conditionIds].sort())
  assert.equal(conditionIds.length, 15)
  // Paralyzed, Petrified, Stunned and Unconscious each say "You have the Incapacitated condition". The browser's own
  // test of who is Incapacitated must agree with the rules for every one of the fifteen.
  for (const id of conditionIds) assert.equal(isIncapacitated({ conditions: [{ id }] }), conditionsOf(thalbern({ id })).includes("incapacitated"), id)
  assert.deepEqual(conditionsOf(thalbern({ id: "paralyzed" })), ["incapacitated", "paralyzed"])
  assert.equal(conditionWords(thalbern({ id: "prone" }, { id: "poisoned" })), "Poisoned, Prone")
})

test("the screen calls Invisible from the Hide action Hidden, and Invisible from a spell or feature Invisible", () => {
  assert.equal(conditionLabel({ conditions: [{ id: "invisible" }] }), "Hidden")
  assert.equal(conditionLabel({ conditions: [{ id: "invisible", spell: "invisibility" }] }), "Invisible")
  assert.equal(conditionLabel({ conditions: [{ id: "invisible", feature: "ranger-natures-veil" }] }), "Invisible")
})

test("Poisoned: Disadvantage on attack rolls and ability checks, and not on saves", () => {
  const poisoned = thalbern({ id: "poisoned" })
  assert.deepEqual(checkModesFrom(poisoned, stealth), [{ mode: "disadvantage", from: "Poisoned" }])
  assert.deepEqual(checkModesFrom(poisoned, save("con")), [])
  assert.deepEqual(attackModesFrom(poisoned, owlbear(), false), [{ mode: "disadvantage", from: "Poisoned" }])
})

test("Restrained: its own attacks at Disadvantage, attacks against it at Advantage, Disadvantage on Dexterity saves", () => {
  const held = thalbern({ id: "restrained" })
  assert.deepEqual(modes(attackModesFrom(held, owlbear(), true)), ["disadvantage"])
  assert.deepEqual(attackModesFrom(owlbear(), held, true), [{ mode: "advantage", from: "Thalbern Restrained" }])
  assert.deepEqual(modes(checkModesFrom(held, save("dex"))), ["disadvantage"])
  assert.deepEqual(checkModesFrom(held, save("str")), [])
  assert.deepEqual(checkModesFrom(held, stealth), [])
})

test("Prone: Advantage for an attacker within 5 feet, Disadvantage from farther, until the one down stands on their own turn", () => {
  // Knocked down before his turn this round: Prone until he acts.
  const down = withCondition(thalbern(), { id: "prone" }).character
  assert.deepEqual(down.conditions, [{ id: "prone", turns: 1 }])
  assert.deepEqual(modes(attackModesFrom(owlbear(), down, true)), ["advantage"])
  assert.deepEqual(modes(attackModesFrom(owlbear(), down, false)), ["disadvantage"])
  // On his own turn he stands, which costs movement and no action, so his own attack is a plain roll.
  assert.deepEqual(attackModesFrom(down, owlbear(), false), [])
  // His turn taken, he is up: later attackers get nothing from it.
  assert.deepEqual(attackModesFrom(owlbear(), { ...down, isComplete: true }, true), [])
  // Knocked down after his turn, he is Prone for the rest of this round and until his turn in the next.
  const after = withCondition({ ...thalbern(), isComplete: true }, { id: "prone" }, { acted: true }).character
  assert.deepEqual(modes(attackModesFrom(owlbear(), after, true)), ["advantage"])
  // His turn over, he cannot stand on it, whether or not the one who knocks him down says so.
  assert.deepEqual(withCondition({ ...thalbern(), isComplete: true }, { id: "prone" }).character.conditions, after.conditions)
  const next = conditionsAtRoundStart({ ...after, isComplete: false })
  assert.deepEqual(modes(attackModesFrom(owlbear(), next, true)), ["advantage"])
  assert.deepEqual(attackModesFrom(owlbear(), { ...next, isComplete: true }, true), [])
  assert.equal(conditionsAtRoundStart(next).conditions, undefined)
  // Grappled, his Speed is 0 and he cannot stand: Prone stays, and both put Disadvantage on his attack.
  const pinned = { ...down, conditions: [...(down.conditions ?? []), { id: "grappled" as const, source: "owlbear" }], isComplete: true }
  assert.deepEqual(modes(attackModesFrom(owlbear(), pinned, true)), ["advantage"])
  assert.deepEqual(
    conditionsAtRoundStart(pinned).conditions?.map((entry) => entry.id),
    ["prone", "grappled"]
  )
  assert.deepEqual(modes(attackModesFrom(pinned, skeleton, true)), ["disadvantage", "disadvantage"])
})

test("Unconscious at 0 hit points: attacks against have Advantage, and a hit from within 5 feet is a Critical Hit", () => {
  const out = { ...thalbern(), hitPoints: 0, deathSaves: { successes: 0, failures: 0 } }
  assert.deepEqual(modes(attackModesFrom(owlbear(), out, true)), ["advantage", "advantage"])
  // From range, Unconscious gives Advantage and the Prone it carries gives Disadvantage: a plain roll.
  assert.equal(combineModes(modes(attackModesFrom(owlbear(), out, false)) as ("advantage" | "disadvantage")[]), "normal")
  // Rend, +7: an 8 makes 15 against Armor Class 15 and hits. No 20, yet it is a Critical Hit: the dice are doubled,
  // 1 + 1 + 1 + 1 + 5 is 9, less than his 11, and a Critical Hit at 0 is two failed Death Saving Throws.
  const dice = [1, 1, 1, 1]
  const blow = strike({ attacker: owlbear(), target: out, weapon: "rend", dice: [8], roll: () => dice.shift() as number })
  assert.deepEqual([blow.roll.critical, blow.damage?.parts[0].dice.length, blow.taken, blow.target.deathSaves], [true, 4, 9, { successes: 0, failures: 2 }])
  // A miss is still a miss: a 7 makes 14.
  assert.equal(strike({ attacker: owlbear(), target: out, weapon: "rend", dice: [7], roll: () => 1 }).roll.critical, false)
})

test("Paralyzed and Stunned fail Strength and Dexterity saves outright, whatever the dice show", () => {
  const frozen = thalbern({ id: "paralyzed" })
  assert.equal(saveFailedBy(frozen, save("dex")), "Paralyzed")
  assert.equal(saveFailedBy(thalbern({ id: "stunned" }), save("str")), "Stunned")
  assert.equal(saveFailedBy(frozen, save("con")), undefined)
  assert.equal(saveFailedBy(frozen, stealth), undefined)
  // A 20 and +5 against 10 would pass. It fails.
  assert.equal(resolveCheck({ dice: [20], bonus: 5, dc: 10, fails: true }).success, false)
  assert.deepEqual(modes(attackModesFrom(owlbear(), frozen, false)), ["advantage"])
})

test("Frightened, Grappled and Charmed turn on who they come from", () => {
  const afraid = thalbern({ id: "frightened", source: "owlbear" })
  // Disadvantage on ability checks and attack rolls while the source of fear is in sight.
  assert.deepEqual(modes(checkModesFrom(afraid, perception, [afraid, owlbear()])), ["disadvantage"])
  assert.deepEqual(modes(attackModesFrom(afraid, skeleton, false, [afraid, owlbear(), skeleton])), ["disadvantage"])
  // The Owlbear gone, or dead, nothing is in sight to fear.
  assert.deepEqual(checkModesFrom(afraid, perception, [afraid, skeleton]), [])
  assert.deepEqual(checkModesFrom(afraid, perception, [afraid, { ...owlbear(), hitPoints: 0, dead: true }]), [])
  assert.deepEqual(checkModesFrom(afraid, save("wis"), [afraid, owlbear()]), [])
  // Grappled: Disadvantage on attacks against anyone but the grappler.
  const grabbed = thalbern({ id: "grappled", source: "owlbear" })
  assert.deepEqual(attackModesFrom(grabbed, owlbear(), true), [])
  assert.deepEqual(modes(attackModesFrom(grabbed, skeleton, true)), ["disadvantage"])
  // Charmed: the charmer cannot be attacked.
  const charmed = owlbear({ id: "charmed", source: "thalbern" })
  assert.deepEqual([cannotAttack(charmed, thalbern()), cannotAttack(charmed, skeleton)], [true, false])
})

test("Exhaustion takes 2 off every d20 for each level, and the sixth level kills", () => {
  // Two levels: Longbow +5 is +1, and Perception +3 is -1.
  const spent = thalbern({ id: "exhaustion", level: 2 })
  assert.equal(attacksOf(spent).find((attack) => attack.id === "longbow")?.bonus, 1)
  assert.equal(checkBonus(spent, perception), -1)
  assert.equal(conditionWords(spent), "Exhaustion 2")
  // Each giving adds a level, and ending it takes one off.
  const third = withCondition(spent, { id: "exhaustion" })
  assert.deepEqual([third.level, third.character.conditions], [3, [{ id: "exhaustion", level: 3 }]])
  assert.deepEqual(withoutCondition(spent, "exhaustion").character.conditions, [{ id: "exhaustion", level: 1 }])
  assert.equal(withoutCondition(thalbern({ id: "exhaustion", level: 1 }), "exhaustion").character.conditions, undefined)
  // The sixth level kills. With player death off it leaves the hero Stable at 0.
  const stakes = [{ on: "failure" as const, target: "thalbern", kind: "condition" as const, condition: "exhaustion" as const }]
  const last = applyStakes({ characters: [thalbern({ id: "exhaustion", level: 5 })], stakes, outcome: "failure", roll: () => 1 })
  assert.deepEqual([last.characters[0].dead, last.characters[0].hitPoints], [true, 0])
  const spared = applyStakes({ characters: [thalbern({ id: "exhaustion", level: 5 })], stakes, outcome: "failure", roll: () => 1, rules: { playerDeath: false } })
  assert.deepEqual([spared.characters[0].dead, spared.characters[0].hitPoints], [undefined, 0])
})

test("a span is counted in the bearer's own turns", () => {
  // Stunned for a turn, given before his turn this round: it takes that turn and is gone when the next round begins.
  const early = withCondition(thalbern(), { id: "stunned" }).character
  assert.deepEqual(early.conditions, [{ id: "stunned", turns: 1 }])
  assert.equal(conditionsAtRoundStart(early).conditions, undefined)
  // Given after his turn, it takes his next one: 2, then 1, then gone.
  const late = withCondition(thalbern(), { id: "stunned" }, { acted: true }).character
  assert.deepEqual(late.conditions, [{ id: "stunned", turns: 2 }])
  const round = atRoundStart(late)
  assert.deepEqual([round.conditions, round.isComplete, takesTurn(round)], [[{ id: "stunned", turns: 1 }], true, false])
  const free = atRoundStart(round)
  assert.deepEqual([free.conditions, free.isComplete, takesTurn(free)], [undefined, false, true])
  // A minute is ten turns, and a lasting one has no count. Poisoned lasts when no span is named.
  assert.deepEqual(withCondition(thalbern(), { id: "frightened", span: "minute" }).character.conditions, [{ id: "frightened", turns: 10 }])
  assert.deepEqual(withCondition(thalbern(), { id: "poisoned" }).character.conditions, [{ id: "poisoned" }])
  assert.deepEqual(conditionsAtRoundStart(thalbern({ id: "poisoned" })).conditions, [{ id: "poisoned" }])
  // A second giving renews it and does not stack.
  assert.deepEqual(withCondition(thalbern({ id: "poisoned", turns: 3 }), { id: "poisoned", span: "minute" }).character.conditions, [{ id: "poisoned", turns: 10 }])
})

test("immunity: a Skeleton cannot be Poisoned or Exhausted, and one Petrified resists all damage", () => {
  assert.equal(withCondition(skeleton, { id: "poisoned" }).given, false)
  assert.equal(withCondition(skeleton, { id: "exhaustion" }).given, false)
  assert.equal(withCondition(skeleton, { id: "prone" }).given, true)
  const stone = thalbern({ id: "petrified" })
  assert.equal(withCondition(stone, { id: "poisoned" }).given, false)
  assert.equal(defensesOf(stone).resistances?.length, 13)
  // 2d6 of fire rolling 5 and 4 is 9, halved to 4: 11 becomes 7.
  const dice = [5, 4]
  const burned = applyStakes({ characters: [stone], stakes: [{ on: "always", target: "thalbern", kind: "damage", dice: "2d6", type: "fire" }], outcome: "success", roll: () => dice.shift() as number })
  assert.equal(burned.characters[0].hitPoints, 7)
})

test("a new encounter ends the conditions of a fight's moment and keeps the lasting ones", () => {
  const worn = thalbern({ id: "prone", turns: 1 }, { id: "frightened", turns: 6 }, { id: "poisoned" }, { id: "exhaustion", level: 1 }, { id: "restrained" })
  assert.deepEqual(conditionsAtEncounterEnd(worn).conditions, [{ id: "poisoned" }, { id: "exhaustion", level: 1 }])
  assert.equal(conditionsAtEncounterEnd(thalbern({ id: "prone", turns: 1 })).conditions, undefined)
  // A condition from a spell that outlasts a minute goes on: Charm Person's hour. One counted in turns ends.
  const charmed = { id: "charmed" as const, source: "lyra", spell: "charm-person" }
  assert.deepEqual(conditionsAtEncounterEnd(thalbern(charmed, { id: "charmed", source: "lyra" }, { id: "incapacitated", spell: "sleep", turns: 9 })).conditions, [charmed])
  // Hidden by the Hide action: still hidden where the next encounter is on the same set, and out of hiding on another.
  const hidden = thalbern({ id: "invisible" })
  assert.equal(isHidden(hidden), true)
  assert.deepEqual(conditionsAtEncounterEnd(hidden, { sameSet: true }).conditions, [{ id: "invisible" }])
  assert.equal(conditionsAtEncounterEnd(hidden).conditions, undefined)
  // Invisible from a class feature is no Hide, and ends with the encounter on the same set too.
  const veiled = thalbern({ id: "invisible", feature: "natures-veil", turns: 1 })
  assert.equal(isHidden(veiled), false)
  assert.equal(conditionsAtEncounterEnd(veiled, { sameSet: true }).conditions, undefined)
})

test("a roll's stakes give a condition and end one, and the story is told what happened", () => {
  // A poisoned dart: on a failed save he is Poisoned. On a success, nothing.
  const dart = [{ on: "failure" as const, target: "thalbern", kind: "condition" as const, condition: "poisoned" as const }]
  const failed = applyStakes({ characters: [thalbern()], stakes: dart, outcome: "failure", roll: () => 1 })
  assert.deepEqual([failed.characters[0].conditions, failed.conditions, failed.facts], [[{ id: "poisoned" }], [{ target: "thalbern", condition: "poisoned" }], ["Thalbern is now Poisoned."]])
  assert.deepEqual(applyStakes({ characters: [thalbern()], stakes: dart, outcome: "success", roll: () => 1 }).conditions, [])
  // Tearing out of a net: on a success Restrained ends. Ending what he does not have changes nothing.
  const tear = [{ on: "success" as const, target: "thalbern", kind: "condition" as const, condition: "restrained" as const, ends: true as const }]
  const freed = applyStakes({ characters: [thalbern({ id: "restrained" })], stakes: tear, outcome: "success", roll: () => 1 })
  assert.deepEqual([freed.characters[0].conditions, freed.conditions, freed.facts], [undefined, [{ target: "thalbern", condition: "restrained", ends: true }], ["Thalbern is no longer Restrained."]])
  assert.deepEqual(applyStakes({ characters: [thalbern()], stakes: tear, outcome: "success", roll: () => 1 }).conditions, [])
  // A Skeleton is immune to Poisoned: it is not given, and the story is told so.
  const immune = applyStakes({ characters: [skeleton], stakes: [{ ...dart[0], on: "success", target: "skeleton" }], outcome: "success", roll: () => 1 })
  assert.deepEqual([immune.characters[0].conditions, immune.conditions, immune.facts], [undefined, [], ["Skeleton cannot be Poisoned and is not."]])
  // Stunned before its turn this round, the Owlbear loses that turn.
  const stun = [{ on: "success" as const, target: "owlbear", kind: "condition" as const, condition: "stunned" as const }]
  const reeling = applyStakes({ characters: [{ ...owlbear(), hasReplied: false, isComplete: false }], stakes: stun, outcome: "success", roll: () => 1 })
  assert.deepEqual([reeling.characters[0].conditions, reeling.characters[0].isComplete], [[{ id: "stunned", turns: 1 }], true])
})

test("Blinded and Deafened automatically fail ability checks that require sight or hearing, and never saving throws", async () => {
  const blind = thalbern({ id: "blinded" })
  const deaf = thalbern({ id: "deafened" })
  const both = thalbern({ id: "blinded" }, { id: "deafened" })
  assert.deepEqual(lostSensesOf(thalbern()), [])
  assert.deepEqual(lostSensesOf(blind), ["sight"])
  assert.deepEqual(lostSensesOf(deaf), ["hearing"])
  assert.deepEqual(lostSensesOf(both), ["sight", "hearing"])

  assert.equal(senseFailedBy(blind, perception, "sight"), "Blinded")
  assert.equal(senseFailedBy(blind, perception, "hearing"), undefined)
  assert.equal(senseFailedBy(blind, save("dex"), "sight"), undefined)
  assert.equal(senseFailedBy(deaf, perception, "hearing"), "Deafened")
  assert.equal(senseFailedBy(deaf, perception, "sight"), undefined)
  assert.equal(senseFailedBy(deaf, save("wis"), "hearing"), undefined)

  // End-to-end through readAction: `requires` is offered only when a sense is lost, and triggers an auto-fail ruling.
  const read = async (hero: Character, pick: Record<string, unknown>) => {
    let sawRequires = false
    const ports = {
      llm: {
        generateObject: async ({ schema }: { schema: { shape?: Record<string, unknown> } }) => {
          sawRequires = "requires" in (schema.shape ?? {})
          return { object: pick }
        },
      },
    } as never
    const reading = await createRollRequirementService(ports).readAction("Thalbern checks the room.", hero as never, { present: [hero] as never })
    return { reading, sawRequires }
  }

  // Sighted hero: schema does not ask for `requires`.
  const sighted = await read(thalbern(), { check: "perception", difficulty: "medium" })
  assert.equal(sighted.sawRequires, false)
  assert.ok(sighted.reading.roll && "check" in sighted.reading.roll)

  // Blinded hero trying a sight-based Perception check: fails automatically with no roll.
  const blindSight = await read(blind, { check: "perception", difficulty: "medium", requires: "sight" })
  assert.equal(blindSight.sawRequires, true)
  assert.equal(blindSight.reading.roll, null)
  assert.deepEqual(blindSight.reading.ruling, { name: "Blinded", text: "Thalbern cannot see, so the Perception check fails automatically." })

  // Blinded hero listening (no `requires`): still rolls Perception.
  const blindListen = await read(blind, { check: "perception", difficulty: "medium" })
  assert.ok(blindListen.reading.roll && "check" in blindListen.reading.roll)

  // Blinded hero making a Dexterity saving throw: never auto-failed by Blinded even if tagged.
  const blindSave = await read(blind, { check: "dexterity-save", difficulty: "medium", requires: "sight" })
  assert.ok(blindSave.reading.roll && "check" in blindSave.reading.roll)
  assert.equal(blindSave.reading.ruling, undefined)

  // Deafened hero trying a hearing-based Perception check: fails automatically with no roll.
  const deafHear = await read(deaf, { check: "perception", difficulty: "easy", requires: "hearing" })
  assert.equal(deafHear.sawRequires, true)
  assert.equal(deafHear.reading.roll, null)
  assert.deepEqual(deafHear.reading.ruling, { name: "Deafened", text: "Thalbern cannot hear, so the Perception check fails automatically." })
})

test("a hero who swings at the one who has them Charmed is told so and keeps the turn", async () => {
  const hero = { ...thalbern({ id: "charmed", source: "owlbear" }), type: "pc" }
  const swing = (who: typeof hero, target: string) => {
    const ports = { llm: { generateObject: async () => ({ object: { check: "attack", weapon: "longbow", target } }) } } as never
    return createRollRequirementService(ports).readAction("Thalbern shoots.", who as never, { present: [who, owlbear(), skeleton] as never })
  }
  const stopped = await swing(hero, "owlbear")
  assert.equal(stopped.roll, null)
  assert.deepEqual(stopped.ruling, { name: "Charmed", text: "Owlbear has Thalbern Charmed, so Thalbern cannot attack them.", revise: true })
  // Anyone else is fair game, and so is the one who only charmed somebody else.
  assert.ok((await swing(hero, "skeleton")).roll)
  assert.ok((await swing({ ...thalbern({ id: "charmed", source: "lyra" }), type: "pc" }, "owlbear")).roll)
})

test("Charmed gives the charmer Advantage on social checks targeting the charmed creature", async () => {
  const hero = thalbern()
  const charmedFoe = owlbear({ id: "charmed", source: "thalbern" })
  const charmedByOther = owlbear({ id: "charmed", source: "lyra" })
  assert.equal(isCharmedBy(charmedFoe, hero, [hero, charmedFoe]), true)
  assert.equal(isCharmedBy(charmedByOther, hero, [hero, charmedByOther]), false)

  for (const skill of ["persuasion", "deception", "intimidation", "performance"] as const) {
    assert.deepEqual(charmedSocialModesForCheck(hero, { kind: "skill", skill }, { pickTarget: "owlbear", present: [hero, charmedFoe] }), [{ mode: "advantage", from: "Owlbear Charmed" }])
  }
  // Non-social checks and creatures charmed by someone else gain no Advantage.
  assert.deepEqual(charmedSocialModesForCheck(hero, perception, { pickTarget: "owlbear", present: [hero, charmedFoe] }), [])
  assert.deepEqual(charmedSocialModesForCheck(hero, { kind: "skill", skill: "persuasion" }, { pickTarget: "owlbear", present: [hero, charmedByOther] }), [])

  // End-to-end through readAction: returns Advantage, Charmed reason, and modifierParts summing to modifier.
  const ports = { llm: { generateObject: async () => ({ object: { check: "deception", difficulty: "medium", target: "owlbear" } }) } } as never
  const reading = await createRollRequirementService(ports).readAction("Thalbern spins a tale to calm the owlbear.", hero as never, { present: [hero, charmedFoe] as never })
  assert.ok(reading.roll && "check" in reading.roll)
  assert.equal(reading.roll.mode, "advantage")
  assert.ok(reading.roll.reasons?.includes("Owlbear Charmed"))
  assert.ok(reading.roll.modifierParts?.length)
  assert.equal(
    reading.roll.modifierParts.reduce((sum, part) => sum + part.value, 0),
    reading.roll.modifier
  )
})

test("checkBonusParts and attackBonusParts break down roll modifiers accurately including Exhaustion", () => {
  const hero = thalbern({ id: "exhaustion", level: 1 })
  const checkParts = checkBonusParts(hero, perception, { total: checkBonus(hero, perception) })
  assert.deepEqual(checkParts, [
    { from: "Wisdom", value: 1 },
    { from: "Proficiency", value: 2 },
    { from: "Exhaustion", value: -2 },
  ])
  const bow = attacksOf(hero).find((attack) => attack.id === "longbow")
  assert.ok(bow)
  const bowParts = attackBonusParts(hero, bow)
  assert.deepEqual(bowParts, [
    { from: "Dexterity", value: 3 },
    { from: "Proficiency", value: 2 },
    { from: "Exhaustion", value: -2 },
  ])
  assert.equal(
    bowParts.reduce((sum, part) => sum + part.value, 0),
    bow.bonus
  )
})
