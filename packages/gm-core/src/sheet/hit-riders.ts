import type { AbilityId, ConditionId, DamageTypeId, Size } from "@d20/srd"
import type { Monster, MonsterFeature } from "@d20/srd/schema/monsters"
import { hasFled, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { type Attack, actionId, attacksOf, damageTaken, defensesOf, rollDamage, type Target } from "./attack"
import { blockOf, ownBlockOf } from "./blocks"
import type { CheckResult, Roller } from "./check"
import type { HitRider } from "./class-rules"
import type { ConditionEntry, ConditionSpan } from "./condition-entry"
import { conditionName, withCondition, withoutCondition } from "./conditions"
import { afterHarm, type DeathRules, killed, stable, withDamage } from "./death"
import { deriveSheet } from "./derive"
import { adjustSaveDcForDifficulty } from "./difficulty"
import { hasFeature } from "./feature-rules"
import type { ConditionChange } from "./harm"
import { hitPointsOf } from "./hit-points"
import {
  encodeRepeatSave,
  encodeStage2,
  hasImmune24h,
  infernalWoundOf,
  removeTurnEffects,
  swallowedBy,
  upsertTurnEffect,
  withImmune24h,
} from "./monster-effects"
import { applyMaxHpReduction } from "./monster-rounds"
import { typesTaken } from "./monster-traits"
import { type Rescued, saveCheck, withSaveAnswered } from "./save-rules"
import { shapeOf } from "./shape"
import { attackReach, feetBetween, moveToward, type Point, type Standing, sizeOf } from "./space"
import { type Castee, rollSave } from "./spells"
import type { TurnEffect } from "./turn-effect"

/**
 * What a stat block's attack does on a hit beyond its damage, read from the action's text and checked against its typed
 * data (`readRiders`), and run as the hit lands (`blockRidersOnHit`, in ./attack `landBlow`).
 *
 * - A condition, with or without a save, for the span the text gives: a Wolf's Bite knocks a Medium or smaller target
 *   Prone, a Ghoul's Claw Paralyzes one who fails a DC 10 Constitution save until the end of its next turn. "Until the
 *   start of the attacker's next turn" and "until the end of its next turn" are both the span of one turn, counted in
 *   the bearer's own turns, as the engine runs a round's turns together.
 * - A grapple: Grappled, with the escape DC kept on the stat block and read again when it is needed, and what lasts until
 *   the grapple ends. A grappler holds one creature with each part it grapples with: a Giant Crab's two claws hold two,
 *   a griffon's "both claws" one, and a Bite one. While every part is holding, the attack cannot be made at another.
 * - A charge: a part or a condition that falls only when the attacker moved 20 feet (or as printed) straight toward the
 *   target immediately before the hit, as the move the read gave it measures.
 * - An attachment: a Stirge's Proboscis attaches, after which it makes no Proboscis attacks and drains its target as
 *   each round turns. Kept as the turn effect "attached" on the target, by the attacker, renewed while it holds.
 *
 * A grapple and an attachment end when the holder is down, gone or Incapacitated, or the two are farther apart than the
 * attack reaches (`releasedHolds`), and by the held creature's own action (`escapeFrom`, `detached`). A rider whose
 * text holds a word the engine does not run is left unread, with the reason, and the game master tells it.
 */
export type BlockRider =
  | {
      kind: "condition"
      conditions: ConditionId[]
      span: ConditionSpan
      gate?: Gate
      save?: { ability: AbilityId; dc: number }
      blocksHealing?: true
      followUpAttack?: string
    }
  | {
      kind: "grapple"
      escape: number
      /** How many creatures it can hold at once: one for each part it grapples with. */
      parts: number
      gate?: Gate
      /** Conditions that last until the grapple ends: a crocodile's Restrained. */
      with?: ConditionId[]
      /** Ability checks made to escape it have Disadvantage. */
      hinders?: true
      /** The attack, by id, that cannot be made at the one held: a crocodile's Tail. */
      spares?: string
      /** Target cannot teleport while Grappled (Tarrasque's Bite). */
      barsTeleport?: true
      /** Grapple may be applied instead of damage (Animated Rug of Smothering). */
      insteadOfDamage?: true
      /** Start-of-turn damage while smothered (Animated Rug of Smothering). */
      smotherDrain?: { dice: string; type: DamageTypeId }
      /** Holder halves damage and transfers half to target (Animated Rug of Smothering). */
      damageTransfer?: true
      /** Destructible limb holding the grapple (Roper Tentacle: AC 20, HP 10). */
      destructible?: { ac: number; hp: number }
    }
  | {
      kind: "attach"
      drain?: { dice: string; type: DamageTypeId }
      bars?: string
      gate?: Gate
      coverGate?: { size: Size; needsAdvantage: true }
      with?: ConditionId[]
      damageTransfer?: true
      barsOtherTargets?: true
      advantageWhileAttached?: true
      detachDc?: number
    }
  | { kind: "pull"; feet: number; prone?: true; gate?: Gate }
  | { kind: "kill-at-zero" }
  | { kind: "stable-paralyzed-at-zero" }
  | { kind: "infernal-wound"; save: { ability: AbilityId; dc: number }; dice: string; medicineDc: number }
  | { kind: "two-stage-save"; save: { ability: AbilityId; dc: number }; stage1: ConditionId; stage2: ConditionId; flags: string }
  | { kind: "death-dog-poison"; save: { ability: AbilityId; dc: number }; drainDice: string }
  | {
      kind: "margin-save"
      save: { ability: AbilityId; dc: number }
      condition: ConditionId
      span: ConditionSpan
      margin: number
      marginSpan: ConditionSpan
      marginCondition: ConditionId
      endsOnDamage?: true
    }
  | { kind: "otyugh-poison"; longRestSave: { ability: AbilityId; dc: number }; drainDice: string }
  | { kind: "repeat-poison"; save: { ability: AbilityId; dc: number }; dice: string; type: DamageTypeId; blocksHealing?: true }
  | { kind: "lycanthrope-curse"; save: { ability: AbilityId; dc: number }; form: string; gate: Gate }

/** The gates a rider's text puts on it: the target no larger than a size, a charge, and the creature types it spares or requires. */
export type Gate = { size?: Size; charge?: number; notTypes?: string[]; onlyTypes?: string[]; notElf?: true }

/** The rider id strike facts and beats carry for what a stat block's attack did on a hit. */
export const STAT_BLOCK_RIDER = "stat-block"

const SIZES: readonly Size[] = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"]
const COND = "(Blinded|Charmed|Deafened|Frightened|Grappled|Incapacitated|Paralyzed|Petrified|Poisoned|Prone|Restrained|Stunned|Unconscious)"
const SIZE = "(Tiny|Small|Medium|Large|Huge|Gargantuan)"
const DICE = String.raw`\d+ \(\d+d\d+(?: [+-] \d+)?\)`
const DAMAGE = String.raw`(?:${DICE}|\d+) [A-Z][a-z]+ damage`
const ABILITIES: Record<string, AbilityId> = { Strength: "str", Dexterity: "dex", Constitution: "con", Intelligence: "int", Wisdom: "wis", Charisma: "cha" }
const COUNTS: Record<string, number> = { two: 2, four: 4, six: 6, ten: 10 }
// The words a save's gate names: who is not subjected to it.
const SPARED: Record<string, Gate> = {
  "a creature": {},
  "a non-Undead creature": { notTypes: ["undead"] },
  "a creature that isn't an Undead or elf": { notTypes: ["undead"], notElf: true },
}

const condition = (word: string) => word.toLowerCase() as ConditionId
const sizeGate = (size: string | undefined, charge: string | undefined): Gate | undefined =>
  size || charge ? { ...(size ? { size: size as Size } : {}), ...(charge ? { charge: Number(charge) } : {}) } : undefined

// One clause of a hit's text after its damage: the words it must start with, and what it reads as. A clause may change
// the rider before it (`riders` is the list so far): "While Grappled, the target has the Restrained condition".
type Clause = { pattern: RegExp; read: (match: RegExpExecArray, riders: BlockRider[], action: MonsterFeature) => BlockRider[] | string }

const lastGrapple = (riders: BlockRider[]) => [...riders].reverse().find((rider) => rider.kind === "grapple")

const CLAUSES: Clause[] = [
  // ", and the target has the Poisoned condition until the start of the assassin's next turn."
  // Optional follow-up: " Until this poison ends, the target can't regain Hit Points." / " While Poisoned, the target can't regain Hit Points."
  {
    pattern: new RegExp(
      String.raw`^, and the target has the ${COND}(?: and ${COND})? conditions? until the (?:start|end) of (?:the [a-z]+'s|its) next turn\.(?:\s+(?:Until this poison ends|While Poisoned), the target can't regain Hit Points\.)?`
    ),
    read: (match, riders) => [
      ...riders,
      {
        kind: "condition",
        conditions: [match[1], match[2]].filter(Boolean).map(condition),
        span: "turn",
        ...(match[0].includes("can't regain Hit Points") ? { blocksHealing: true as const } : {}),
      },
    ],
  },
  // ", and the target has the Grappled condition (escape DC 20). Until the grapple ends, the target has the Restrained condition and can't teleport."
  {
    pattern: /^, and the target has the Grappled condition \(escape DC (\d+)\)\. Until the grapple ends, the target has the Restrained condition( and can't teleport)?\./,
    read: (match, riders) => [
      ...riders,
      {
        kind: "grapple",
        escape: Number(match[1]),
        parts: 1,
        with: ["restrained" as const],
        ...(match[2] ? { barsTeleport: true as const } : {}),
      },
    ],
  },
  // ". If the target is a Huge or smaller creature, the balor pulls the target up to 25 feet straight toward itself, and the target has the Prone condition."
  {
    pattern: new RegExp(
      String.raw`^\.\s+If the target is a ${SIZE} or smaller creature, the [a-z]+ pulls the target up to (\d+) feet straight toward itself(, and the target has the Prone condition)?\.`
    ),
    read: (match, riders) => [
      ...riders,
      { kind: "pull", feet: Number(match[2]), ...(match[3] ? { prone: true as const } : {}), gate: { size: match[1] as Size } },
    ],
  },
  // " The target dies if it is reduced to 0 Hit Points by this attack. Its body is then absorbed into the mouther, leaving only equipment behind."
  {
    pattern: /^\s*The target dies if it is reduced to 0 Hit Points by this attack\.(?:\s+Its body is then absorbed into the [a-z]+, leaving only equipment behind\.)?/,
    read: (_match, riders) => [...riders, { kind: "kill-at-zero" }],
  },
  // ". If this damage reduces the target to 0 Hit Points, the target becomes Stable, and it has the Poisoned condition for 1 hour. While Poisoned, the target also has the Paralyzed condition."
  {
    pattern:
      /^\.\s+If (?:this damage reduces the target|the target is reduced) to 0 Hit Points(?: by this attack)?, the target becomes Stable(?:, and it| but) has the Poisoned condition for 1 hour\. While (?:it has the )?Poisoned(?: condition)?, the target (?:also )?has the Paralyzed condition\./,
    read: (_match, riders) => [...riders, { kind: "stable-paralyzed-at-zero" }],
  },
  // ". If the target is a Large or smaller creature and the allosaurus moved 30+ feet straight toward it immediately before the hit, the target has the Prone condition, and the allosaurus can make one Bite attack against it."
  {
    pattern: new RegExp(
      String.raw`^\.\s+If (?:the )?target is (?:a )?${SIZE} or smaller(?: creature)?(?: and the [a-z]+ moved (\d+)\+ feet straight toward it immediately before the hit)?, (?:it|the target) (?:takes an extra ${DAMAGE} and )?has the ${COND} condition(?:, and the [a-z]+ can make one ([A-Z][a-z]+) attack against it)?\.`
    ),
    read: (match, riders) => [
      ...riders,
      {
        kind: "condition",
        conditions: [condition(match[3])],
        span: "turn",
        gate: sizeGate(match[1], match[2]),
        ...(match[4] ? { followUpAttack: actionId(match[4]) } : {}),
      },
    ],
  },
  // ". If the target is a Large or smaller creature, it has the Grappled condition (escape DC 13) from one of two claws."
  {
    pattern: new RegExp(
      String.raw`^\.\s+(?:If the target is a ${SIZE} or smaller creature, it|The target) has the Grappled condition \(escape DC (\d+)\)(?: from (?:one of (two|four|six|ten) [a-z]+|both (?:of the [a-z]+'s )?[a-z ]+?|all [a-z]+ [a-z]+))?(, and it has the Restrained condition until the grapple ends)?\.`
    ),
    read: (match, riders) => [
      ...riders,
      {
        kind: "grapple",
        escape: Number(match[2]),
        parts: match[3] ? COUNTS[match[3]] : 1,
        ...(match[1] ? { gate: { size: match[1] as Size } } : {}),
        ...(match[4] ? { with: ["restrained" as const] } : {}),
      },
    ],
  },
  // " While Grappled, the target has the Restrained condition and can't be targeted by the crocodile's Tail."
  {
    pattern: /^\s+While Grappled, the target has the Restrained condition(?: and can't be targeted by the [a-z]+'s ([A-Z][a-z]+))?\./,
    read: (match, riders) => {
      const grapple = lastGrapple(riders)
      if (grapple?.kind !== "grapple") return "a condition while Grappled with no grapple"
      return riders.map((rider) => (rider === grapple ? { ...grapple, with: [...(grapple.with ?? []), "restrained"], ...(match[1] ? { spares: actionId(match[1]) } : {}) } : rider))
    },
  },
  // " Ability checks made to escape this grapple have Disadvantage."
  {
    pattern: /^\s+Ability checks made to escape this grapple have Disadvantage\./,
    read: (_match, riders) => {
      const grapple = lastGrapple(riders)
      if (grapple?.kind !== "grapple") return "an escape's Disadvantage with no grapple"
      return riders.map((rider) => (rider === grapple ? { ...grapple, hinders: true as const } : rider))
    },
  },
  // ". If the target is a creature that isn't an Undead or elf, it is subjected to the following effect. Constitution
  // Saving Throw: DC 10. Failure: The target has the Paralyzed condition until the end of its next turn."
  {
    pattern: new RegExp(
      String.raw`^\.\s+If the target is (a creature|a non-Undead creature|a creature that isn't an Undead or elf), it is subjected to the following effect\. (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)\. Failure: The target has the ${COND} condition until the end of its next turn\.`
    ),
    read: (match, riders) => {
      const gate = SPARED[match[1]]
      return [
        ...riders,
        { kind: "condition", conditions: [condition(match[4])], span: "turn", save: { ability: ABILITIES[match[2]], dc: Number(match[3]) }, ...(Object.keys(gate).length ? { gate } : {}) },
      ]
    },
  },
  // ", and the stirge attaches to the target. While attached, the stirge can't make Proboscis attacks, and the target
  // takes 5 (2d4) Necrotic damage at the start of each of the stirge's turns." and how it is detached.
  {
    pattern: new RegExp(
      String.raw`^, and the ([a-z]+) attaches to the target\. While attached, the \1 can't make ([A-Z][a-z]+) attacks, and the target takes (${DICE}) ([A-Z][a-z]+) damage at the start of each of the \1's turns\.\nThe \1 can detach itself by spending 5 feet of its movement\. The target or a creature within 5 feet of it can detach the \1 as an action\.`
    ),
    read: (match, riders, action) => {
      const drain = action.damage?.find((part) => part.timing && part.appliesWhen === "While attached")
      if (!drain?.dice || !drain.type) return "an attachment's damage that is not typed"
      return [...riders, { kind: "attach", drain: { dice: drain.dice, type: drain.type }, bars: actionId(match[2]) }]
    },
  },
  // Animated Rug of Smothering — Smother: grapple instead of damage, Blinded+Restrained, start-of-turn damage, 50/50 damage transfer.
  {
    pattern: new RegExp(
      String.raw`^\.\s+If the target is a ${SIZE} or smaller creature, the [a-z]+ can give it the Grappled condition \(escape DC (\d+)\) instead of dealing damage\. Until the grapple ends, the target has the Blinded and Restrained conditions, is suffocating, and takes \d+ \((\d+d\d+(?: [+-] \d+)?)\) ([A-Z][a-z]+) damage at the start of each of its turns\. The [a-z]+ can smother only one creature at a time\.\nWhile grappling the target, the [a-z]+ can't take this action, the [a-z]+ halves the damage it takes \(round down\), and the target takes the same amount of damage\.`
    ),
    read: (match, riders) => [
      ...riders,
      {
        kind: "grapple",
        escape: Number(match[2]),
        parts: 1,
        gate: { size: match[1] as Size },
        with: ["blinded", "restrained"],
        insteadOfDamage: true,
        smotherDrain: { dice: match[3], type: match[4].toLowerCase() as DamageTypeId },
        damageTransfer: true,
      },
    ],
  },
  // Cloaker — Attach: Large or smaller, Blinded while attached, bars Attach on others, 50/50 damage transfer, DC 14 Athletics detach.
  {
    pattern: new RegExp(
      String.raw`^\.\s+If the target is a ${SIZE} or smaller creature, the ([a-z]+) attaches to it\. While the \2 is attached, the target has the Blinded condition, and the \2 can't make ([A-Z][a-z]+) attacks against other targets\. In addition, the \2 halves the damage it takes \(round down\), and the target takes the same amount of damage\.\nThe \2 can detach itself by spending 5 feet of movement\. The target or a creature within 5 feet of it can take an action to try to detach the \2, doing so by succeeding on a DC (\d+) Strength \(Athletics\) check\.`
    ),
    read: (match, riders) => [
      ...riders,
      {
        kind: "attach",
        gate: { size: match[1] as Size },
        with: ["blinded"],
        bars: actionId(match[3]),
        damageTransfer: true,
        detachDc: Number(match[4]),
      },
    ],
  },
  // Darkmantle — Crush: attaches; if Medium or smaller and had Advantage, Blinded+suffocating; attacks only target w/ Advantage, Speed 0, DC 13 Athletics detach.
  {
    pattern: new RegExp(
      String.raw`^, and the ([a-z]+) attaches to the target\. If the target is a ${SIZE} or smaller creature and the \1 had Advantage on the attack roll, it covers the target, which has the Blinded condition and is suffocating while the \1 is attached in this way\.\nWhile attached to a target, the \1 can attack only the target but has Advantage on its attack rolls\. Its Speed becomes 0, it can't benefit from any bonus to its Speed, and it moves with the target\.\nA creature can take an action to try to detach the \1 from itself, doing so with a successful DC (\d+) Strength \(Athletics\) check\. On its turn, the \1 can detach itself by using 5 feet of movement\.`
    ),
    read: (match, riders) => [
      ...riders,
      {
        kind: "attach",
        coverGate: { size: match[2] as Size, needsAdvantage: true },
        with: ["blinded"],
        barsOtherTargets: true,
        advantageWhileAttached: true,
        detachDc: Number(match[3]),
      },
    ],
  },
  // Roper — Tentacle: no opening damage, Grappled from one of six tentacles + Poisoned until grapple ends, destructible tentacle.
  {
    pattern:
      /^The target has the Grappled condition \(escape DC (\d+)\) from one of (two|four|six|ten) tentacles, and the target has the Poisoned condition until the grapple ends\.\nThe tentacle can be damaged, freeing a creature it has Grappled when destroyed \(AC (\d+), HP (\d+), Immunity to Poison and Psychic damage\)\. Damaging the tentacle deals no damage to the [a-z]+, and a destroyed tentacle regrows at the start of the [a-z]+'s next turn\./,
    read: (match, riders) => [
      ...riders,
      {
        kind: "grapple",
        escape: Number(match[1]),
        parts: COUNTS[match[2]],
        with: ["poisoned"],
        destructible: { ac: Number(match[3]), hp: Number(match[4]) },
      },
    ],
  },
  // Bearded Devil — Infernal Glaive: CON save -> infernal wound (1d10 HP loss/turn, closes on 1 min / spell heal / DC 12 Medicine).
  {
    pattern:
      /^\.\s+If the target is a creature and doesn't already have an infernal wound, it is subjected to the following effect\. (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)\. Failure: The target receives an infernal wound\. While wounded, the target loses \d+ \((\d+d\d+)\) Hit Points at the start of each of its turns\. The wound closes after 1 minute, after a spell restores Hit Points to the target, or after the target or a creature within 5 feet of it takes an action to stanch the wound, doing so by succeeding on a DC (\d+) Wisdom \(Medicine\) check\./,
    read: (match, riders) => [
      ...riders,
      { kind: "infernal-wound", save: { ability: ABILITIES[match[1]], dc: Number(match[2]) }, dice: match[3], medicineDc: Number(match[4]) },
    ],
  },
  // Cockatrice — Petrifying Bite: two-stage CON save (Restrained -> Petrified for 24 hours).
  {
    pattern:
      /^\.\s+If the target is a creature, it is subjected to the following effect\. (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)\. First Failure: The target has the Restrained condition\. The target repeats the save at the end of its next turn if it is still Restrained, ending the effect on itself on a success\. Second Failure: The target has the Petrified condition, instead of the Restrained condition, for 24 hours\./,
    read: (match, riders) => [
      ...riders,
      { kind: "two-stage-save", save: { ability: ABILITIES[match[1]], dc: Number(match[2]) }, stage1: "restrained", stage2: "petrified", flags: "24H" },
    ],
  },
  // Death Dog — Bite: First Failure Poisoned (HP max locked on Long Rest, 24h repeat); Subsequent Failures HP max -1d10.
  {
    pattern:
      /^\.\s+If the target is a creature, it is subjected to the following effect\. (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)\. First Failure: The target has the Poisoned condition\. While Poisoned, the target's Hit Point maximum doesn't return to normal when finishing a Long Rest, and it repeats the save every 24 hours that elapse, ending the effect on itself on a success\. Subsequent Failures: The Poisoned target's Hit Point maximum decreases by \d+ \((\d+d\d+)\)\./,
    read: (match, riders) => [
      ...riders,
      { kind: "death-dog-poison", save: { ability: ABILITIES[match[1]], dc: Number(match[2]) }, drainDice: match[3] },
    ],
  },
  // Homunculus — Bite: CON DC 12 Poisoned; Failure by 5+: Poisoned 1 min + Unconscious (ends on damage).
  {
    pattern:
      /^, and the target is subjected to the following effect\. (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)\. Failure: The target has the Poisoned condition until the end of the [a-z]+'s next turn\. Failure by (\d+) or More: The target has the Poisoned condition for 1 minute\. While Poisoned, the target has the Unconscious condition, which ends early if the target takes any damage\./,
    read: (match, riders) => [
      ...riders,
      {
        kind: "margin-save",
        save: { ability: ABILITIES[match[1]], dc: Number(match[2]) },
        condition: "poisoned",
        span: "turn",
        margin: Number(match[3]),
        marginSpan: "minute",
        marginCondition: "unconscious",
        endsOnDamage: true,
      },
    ],
  },
  // Otyugh — Bite: Poisoned; on Long Rest CON DC 15 or HP max -1d10, Success ends Poisoned.
  {
    pattern:
      /^, and the target has the Poisoned condition\. Whenever the Poisoned target finishes a Long Rest, it is subjected to the following effect\. (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)\. Failure: The target's Hit Point maximum decreases by \d+ \((\d+d\d+)\) and doesn't return to normal until the Poisoned condition ends on the target\. Success: The Poisoned condition ends\./,
    read: (match, riders) => [
      ...riders,
      { kind: "otyugh-poison", longRestSave: { ability: ABILITIES[match[1]], dc: Number(match[2]) }, drainDice: match[3] },
    ],
  },
  // Pit Fiend — Bite: CON DC 21 Poisoned, no healing, 6d6 Poison/turn, repeat save end of turn, 1 min max.
  {
    pattern:
      /^\.\s+If the target is a creature, it must make the following saving throw\. (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)\. Failure: The target has the Poisoned condition\. While Poisoned, the target can't regain Hit Points and takes \d+ \((\d+d\d+)\) ([A-Z][a-z]+) damage at the start of each of its turns, and it repeats the save at the end of each of its turns, ending the effect on itself on a success\. After 1 minute, it succeeds automatically\./,
    read: (match, riders) => [
      ...riders,
      { kind: "repeat-poison", save: { ability: ABILITIES[match[1]], dc: Number(match[2]) }, dice: match[3], type: match[4].toLowerCase() as DamageTypeId, blocksHealing: true },
    ],
  },
  // Lycanthropes (Werebear, Wereboar, Wererat, Weretiger, Werewolf): Humanoid CON save -> cursed (becomes form at 0 HP w/ 10 HP), Success 24h immune.
  {
    pattern:
      /^\.\s+If the target is a Humanoid, it is subjected to the following effect\. (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)\. Failure: The target is cursed\. If the cursed target drops to 0 Hit Points, it instead becomes a ([A-Z][a-z]+) under the GM's control and has 10 Hit Points\. Success: The target is immune to this [a-z]+'s curse for 24 hours\./,
    read: (match, riders) => [
      ...riders,
      { kind: "lycanthrope-curse", save: { ability: ABILITIES[match[1]], dc: Number(match[2]) }, form: match[3].toLowerCase(), gate: { onlyTypes: ["humanoid"] } },
    ],
  },
]

// The damage a hit's text opens with, every part of it, typed already (./attack): "6 (1d8 + 2) Piercing damage, or 11
// (2d8 + 2) Piercing damage if the seahorse moved 20+ feet straight toward the target immediately before the hit".
const OPENING = new RegExp(String.raw`^${DAMAGE}(?:,? (?:plus|or) ${DAMAGE}(?: if [^,.]+)?)*`)

/** Whether a stat block's attack has anything typed beyond the damage it deals on a hit: a condition, a save, an escape DC, a later or a charged part. */
export function hasRiders(action: MonsterFeature): boolean {
  if (!action.attack) return false
  if (action.conditions?.length || action.saves?.length || action.escapeDc !== undefined) return true
  return (action.damage ?? []).some((part) => part.timing || (part.appliesWhen && chargeOf(part.appliesWhen)))
}

/**
 * What a stat block's attack does on a hit beyond its damage, read from its text clause by clause. A word the reader
 * does not know leaves the attack's riders unread, with the reason, and so does a reading that differs from the typed
 * conditions, escape DC or save. An attack with nothing beyond its damage has none.
 */
export function readRiders(action: MonsterFeature): Reading {
  const known = READINGS.get(action)
  if (known) return known
  const reading = readAnew(action)
  READINGS.set(action, reading)
  return reading
}

type Reading = { riders: BlockRider[] } | { unread: string }

// Each action's reading, kept: the stat blocks do not change, and attacks are listed often.
const READINGS = new WeakMap<MonsterFeature, Reading>()

function readAnew(action: MonsterFeature): Reading {
  if (!hasRiders(action)) return { riders: [] }
  const text = action.text.replace(/[’‘]/g, "'")
  const hit = text.indexOf("Hit: ")
  if (hit < 0) return { unread: "no Hit: in the text" }
  let rest = text.slice(hit + 5)
  const opening = OPENING.exec(rest)
  if (opening) rest = rest.slice(opening[0].length)
  else if (action.damage?.length) return { unread: "a hit that does not open with its damage" }
  let riders: BlockRider[] = []
  while (rest !== "" && rest !== ".") {
    const clause = CLAUSES.flatMap((entry) => {
      const match = entry.pattern.exec(rest)
      return match ? [{ entry, match }] : []
    })[0]
    if (!clause) return { unread: `words left over: "${rest.replace(/^[.,]?\s*/, "").slice(0, 60)}"` }
    const read = clause.entry.read(clause.match, riders, action)
    if (typeof read === "string") return { unread: read }
    riders = read
    rest = rest.slice(clause.match[0].length)
  }
  // The numbers are the typed data's: the reading must give the same conditions, escape DC and save.
  const typed = [...new Set((action.conditions ?? []).map((link) => link.condition))].sort().join(",")
  const given = [
    ...new Set(
      riders.flatMap((rider) =>
        rider.kind === "condition"
          ? rider.conditions
          : rider.kind === "grapple"
            ? ["grappled" as const, ...(rider.with ?? [])]
            : rider.kind === "attach"
              ? (rider.with ?? [])
              : rider.kind === "pull"
                ? rider.prone
                  ? (["prone"] as const)
                  : []
                : rider.kind === "stable-paralyzed-at-zero"
                  ? (["poisoned", "paralyzed"] as const)
                  : rider.kind === "two-stage-save"
                    ? ([rider.stage1, rider.stage2] as const)
                    : rider.kind === "death-dog-poison" || rider.kind === "otyugh-poison" || rider.kind === "repeat-poison"
                      ? (["poisoned"] as const)
                      : rider.kind === "margin-save"
                        ? ([rider.condition, rider.marginCondition] as const)
                        : []
      )
    ),
  ]
    .sort()
    .join(",")
  if (typed !== given) return { unread: `the text gives ${given || "no condition"} where the data types ${typed || "none"}` }
  const grapple = riders.find((rider) => rider.kind === "grapple")
  if ((grapple?.kind === "grapple" ? grapple.escape : undefined) !== action.escapeDc) return { unread: "an escape DC that differs from the typed one" }
  const saved = riders.flatMap((rider) =>
    rider.kind === "condition" && rider.save
      ? [rider.save]
      : rider.kind === "infernal-wound" ||
          rider.kind === "two-stage-save" ||
          rider.kind === "death-dog-poison" ||
          rider.kind === "margin-save" ||
          rider.kind === "repeat-poison" ||
          rider.kind === "lycanthrope-curse"
        ? [rider.save]
        : rider.kind === "otyugh-poison"
          ? [rider.longRestSave]
          : []
  )
  const saves = action.saves ?? []
  if (saved.length !== saves.length || saved.some((save, index) => save.ability !== saves[index]?.ability || save.dc !== saves[index]?.dc)) return { unread: "a save that differs from the typed one" }
  return { riders }
}

/** The feet of a charge a gate's words name, and the size it is limited to: "If the target is a Large or smaller creature and the boar moved 20+ feet straight toward it immediately before the hit". */
export function chargeOf(words: string): { feet: number; size?: Size } | undefined {
  const match = new RegExp(
    String.raw`^(?:If (?:the )?target is (?:a )?${SIZE} or smaller(?: creature)? and|if) the [a-z]+ moved (\d+)\+ feet straight toward (?:it|the target) immediately before the hit$`,
    "i"
  ).exec(words)
  return match ? { feet: Number(match[2]), ...(match[1] ? { size: match[1] as Size } : {}) } : undefined
}

/**
 * How far a move ran straight toward a target up to where it ended, in feet: the last stretch of its path that lies on
 * the line from the target through the end, within half a square of it. A path from (0, 0) through (0, 20) to (0, 40),
 * with the target at (0, 45), ran 40 feet straight at it. One that turned at (0, 20) toward a target at (20, 45) ran
 * only the stretch after the turn.
 */
export function chargedFeet(from: Point, path: readonly Point[], target: Point): number {
  const points = [from, ...path]
  const end = points[points.length - 1]
  const toward = { x: target.x - end.x, y: target.y - end.y }
  const length = Math.hypot(toward.x, toward.y)
  if (!end || length === 0) return 0
  const unit = { x: toward.x / length, y: toward.y / length }
  let feet = 0
  for (let index = points.length - 2; index >= 0; index--) {
    const back = { x: end.x - points[index].x, y: end.y - points[index].y }
    const along = back.x * unit.x + back.y * unit.y
    const aside = Math.abs(back.x * unit.y - back.y * unit.x)
    if (along <= feet || aside > 2.5) break
    feet = along
  }
  return Math.round(feet)
}

/** Whether a target is no larger than a size. */
export const noLargerThan = (target: Roller, size: Size): boolean => SIZES.indexOf(sizeOf(target)) <= SIZES.indexOf(size)

// A creature's type: a hero is a Humanoid, and keeps their type in a Beast's shape. An NPC is its stat block's type.
function creatureTypeOf(character: Roller): string {
  if (character.sheet || character.type !== "npc") return "humanoid"
  return ownBlockOf(character)?.type ?? "humanoid"
}

/** Whether a rider's gate holds for this target as the hit lands, with the feet the attacker charged. */
function gateHolds(gate: Gate | undefined, target: Roller, charged: number): boolean {
  if (!gate) return true
  if (gate.size && !noLargerThan(target, gate.size)) return false
  if (gate.charge !== undefined && charged < gate.charge) return false
  if (gate.notTypes?.includes(creatureTypeOf(target))) return false
  if (gate.onlyTypes && !gate.onlyTypes.includes(creatureTypeOf(target))) return false
  // An elf is a hero of the Elf species, who stays one in a Beast's shape.
  if (gate.notElf && target.sheet?.species === "elf") return false
  return true
}

type Holder = Standing & { id?: string; name?: string; turnEffects?: readonly TurnEffect[] }
/** One in the scene a hold may be on. */
export type RiderHeld = Target & { id: string; name: string; isComplete?: boolean; conditions?: readonly ConditionEntry[] }
type Held = RiderHeld

/** Who holds a creature with a grapple, by id, through which attack: none for one not Grappled by anyone. */
const grappleOn = (character: { conditions?: readonly ConditionEntry[] }) => character.conditions?.find((entry) => entry.id === "grappled" && entry.source)

/** The creatures a holder grapples with one attack, by id. */
export const heldWith = (holder: string, attack: string, present: readonly { id?: string; conditions?: readonly ConditionEntry[] }[]) =>
  present.flatMap((other) => (other.conditions?.some((entry) => entry.id === "grappled" && entry.source === holder && entry.attack === attack) && other.id ? [other.id] : []))

/** Whom an attached creature holds: the one bearing its "attached" mark. */
const attachedTo = (holder: string, present: readonly { id?: string; name?: string; turnEffects?: readonly TurnEffect[] }[]) =>
  present.find((other) => other.turnEffects?.some((effect) => effect.id === "attached" && effect.by === holder))

/**
 * Why an attack a stat block's riders bar cannot be made at a target, or none: every part it grapples with is holding
 * another, the attacker is attached and the attack is the one it cannot make while attached, or the target is held by a
 * grapple whose words spare it from this attack.
 */
export function riderBars(
  attacker: Holder,
  target: { id?: string; name?: string; conditions?: readonly ConditionEntry[] },
  attack: Attack,
  present: readonly { id?: string; name?: string; conditions?: readonly ConditionEntry[]; turnEffects?: readonly TurnEffect[] }[]
): string | undefined {
  if (!attacker.id) return undefined
  const name = attacker.name ?? "The attacker"
  if (attack.id === "bite" && (attacker.statBlock === "giant-frog" || attacker.statBlock === "giant-toad") && swallowedBy(attacker.id, present).length > 0) {
    return `${name} has swallowed a creature and cannot make Bite attacks.`
  }
  for (const rider of attack.riders ?? []) {
    if (rider.kind !== "grapple") continue
    const held = heldWith(attacker.id, attack.id, present)
    if (held.length >= rider.parts && !held.includes(target.id ?? ""))
      return `${name}'s ${attack.name} is holding ${held.map((id) => present.find((other) => other.id === id)?.name ?? id).join(" and ")}, and cannot strike another.`
  }
  for (const own of attacksOf(attacker)) {
    for (const rider of own.riders ?? []) {
      const bound = attachedTo(attacker.id, present)
      if (rider.kind === "attach" && rider.bars === attack.id && bound && (rider.damageTransfer ? bound.id !== target.id : true))
        return `${name} is attached to ${bound.name ?? "its prey"}, and cannot make ${attack.name} attacks.`
      if (rider.kind === "attach" && rider.barsOtherTargets && bound && bound.id !== target.id)
        return `${name} is attached to ${bound.name ?? "its prey"}, and can attack only that target.`
      if (rider.kind === "grapple" && rider.spares === attack.id && heldWith(attacker.id, own.id, present).includes(target.id ?? ""))
        return `${name} holds ${target.name ?? "its target"} in its ${own.name}, and its ${attack.name} cannot reach them.`
    }
  }
  return undefined
}

// A rider's words for the story, with the attacker's and the target's names put in as the facts are written.
const told = (effect: string, save?: CheckResult, took = true): HitRider => ({ id: STAT_BLOCK_RIDER, effect, ...(save ? { save } : {}), took })

/** A stat block rider's words at the end of a hit's facts, with the names put in. */
export const blockRiderWords = (attacker: string, target: string, rider: HitRider): string => ` ${rider.effect.replaceAll("{attacker}", attacker).replaceAll("{target}", target)}`

/**
 * What a stat block's attack does once its damage is dealt (./attack `landBlow`), to a target the blow left up. Each
 * rider whose gate holds falls: its save is rolled, its conditions given for their span, a grapple held while the
 * attacker has a part free, an attachment made. `charged` is the feet the attacker moved straight toward the target
 * immediately before the hit. `present` is everyone in the scene, for who the attacker already holds.
 */
export function blockRidersOnHit<T extends Target>(args: {
  attacker: Holder
  target: T
  attack: Attack
  roll: (sides: number) => number
  present?: readonly Held[]
  charged?: number
  mode?: "normal" | "advantage" | "disadvantage"
}): { target: T; riders: HitRider[]; conditions: ConditionChange[]; spent: Rescued[] } {
  let target = args.target
  const riders: HitRider[] = []
  const conditions: ConditionChange[] = []
  // Rescues of the target's saves that another answered (Countercharm), for the caller to spend on that one.
  const spent: Rescued[] = []
  const by = args.attacker.id ?? ""
  if (!args.attack.riders?.length || isDead(target)) return { target, riders, conditions, spent }
  const acted = !!(target as { isComplete?: boolean }).isComplete
  const give = (id: ConditionId, span: ConditionSpan, attack?: string) => {
    const given = withCondition(target, { id, source: by, span, ...(attack ? { attack } : {}) }, { acted, present: args.present })
    if (!given.given) return false
    target = given.character
    conditions.push({ target: target.id ?? "", condition: id })
    return true
  }
  const names = (ids: readonly ConditionId[]) => ids.map(conditionName).join(" and ")
  // Riders that specifically trigger when the blow drops the target to 0 Hit Points.
  if (isDown(target)) {
    for (const rider of args.attack.riders) {
      if (rider.kind === "kill-at-zero") {
        target = killed(target as Parameters<typeof killed>[0]) as T
        riders.push(told(`{target} is reduced to 0 hit points and dies outright, absorbed by {attacker}.`))
      } else if (rider.kind === "stable-paralyzed-at-zero") {
        target = stable(target as Parameters<typeof stable>[0]) as T
        give("poisoned", "lasting")
        give("paralyzed", "lasting")
        riders.push(told(`{target} drops to 0 hit points but becomes Stable, Poisoned and Paralyzed for 1 hour.`))
      }
    }
    return { target, riders, conditions, spent }
  }
  for (const rider of args.attack.riders) {
    if (rider.kind === "kill-at-zero" || rider.kind === "stable-paralyzed-at-zero") continue
    if (rider.kind === "pull") {
      if (!gateHolds(rider.gate, target, args.charged ?? 0)) continue
      const from = (target as Standing).position
      const toward = args.attacker.position
      if (from && toward) {
        const pulled = moveToward(from, toward, rider.feet, 5)
        target = { ...target, position: pulled.at }
      }
      const knocked = rider.prone ? give("prone", "turn") : false
      riders.push(told(`{attacker} pulls {target} up to ${rider.feet} feet closer${knocked ? " and knocks them Prone" : ""}.`))
      continue
    }
    if (rider.kind === "attach") {
      if (!gateHolds(rider.gate, target, args.charged ?? 0)) continue
      if (target.turnEffects?.some((effect) => effect.id === "attached" && effect.by === by)) continue
      target = { ...target, turnEffects: [...(target.turnEffects ?? []), { id: "attached", by, turns: 2 }] }
      if (rider.drain) {
        riders.push(told(`{attacker} attaches to {target}, and drains them of ${rider.drain.dice} ${rider.drain.type} damage as each round turns while it holds on.`))
        continue
      }
      const covered = !rider.coverGate || (noLargerThan(target, rider.coverGate.size) && (!rider.coverGate.needsAdvantage || args.mode === "advantage"))
      const also = covered ? (rider.with ?? []).filter((id) => give(id, "lasting", args.attack.id)) : []
      if (rider.damageTransfer) {
        target = upsertTurnEffect(target, { id: "damage-transfer:attach", by, turns: 2 })
      }
      if (rider.advantageWhileAttached) {
        target = upsertTurnEffect(target, { id: `darkmantle-attach:${covered ? "1" : "0"}`, by, turns: 2 })
      }
      const extras = [
        also.length ? `{target} is ${names(also)}` : "",
        rider.damageTransfer ? `{attacker} halves damage it takes and {target} takes the same amount` : "",
        rider.detachDc ? `DC ${rider.detachDc} Strength (Athletics) to detach` : "",
      ].filter(Boolean)
      riders.push(told(`{attacker} attaches to {target}${extras.length ? ` (${extras.join("; ")})` : ""}.`))
      continue
    }
    if (rider.kind === "infernal-wound") {
      if (infernalWoundOf(target)) continue
      const present = (args.present ?? []).some((other) => other.id === target.id) ? args.present : [target, ...(args.present ?? [])]
      const thrown = rollSave({
        target: target as unknown as Castee,
        ability: rider.save.ability,
        dc: adjustSaveDcForDifficulty(rider.save.dc, args.attacker),
        d20: () => args.roll(20),
        roll: args.roll,
        characters: (present ?? []) as unknown as Castee[],
        magical: false,
      })
      const save = saveCheck(thrown)
      const answered = withSaveAnswered([target], target.id ?? "", thrown, thrown, "{target}")
      target = answered.characters[0] ?? target
      if (thrown.rescued?.by && thrown.rescued.by !== target.id) spent.push(thrown.rescued)
      if (save.success) {
        riders.push(told(`{target} succeeds on the Constitution saving throw (${save.total} against DC ${save.dc}) and avoids the infernal wound.`, save, false))
      } else {
        target = upsertTurnEffect(target, { id: `infernal-wound:${rider.dice}:${rider.medicineDc}:10`, by, turns: 2 }, (e) => e.id.startsWith("infernal-wound:"))
        riders.push(told(`{target} fails the Constitution saving throw (${save.total} against DC ${save.dc}) and receives an infernal wound (${rider.dice} HP lost each turn; DC ${rider.medicineDc} Medicine or spell healing closes it).`, save, true))
      }
      continue
    }
    if (rider.kind === "two-stage-save") {
      const present = (args.present ?? []).some((other) => other.id === target.id) ? args.present : [target, ...(args.present ?? [])]
      const thrown = rollSave({
        target: target as unknown as Castee,
        ability: rider.save.ability,
        dc: adjustSaveDcForDifficulty(rider.save.dc, args.attacker),
        d20: () => args.roll(20),
        roll: args.roll,
        characters: (present ?? []) as unknown as Castee[],
        against: [rider.stage1, rider.stage2],
        stakes: { conditions: [rider.stage1, rider.stage2] },
        magical: false,
      })
      const save = saveCheck(thrown)
      const answered = withSaveAnswered([target], target.id ?? "", thrown, thrown, "{target}")
      target = answered.characters[0] ?? target
      if (thrown.rescued?.by && thrown.rescued.by !== target.id) spent.push(thrown.rescued)
      if (save.success) {
        riders.push(told(`{target} succeeds on the Constitution saving throw (${save.total} against DC ${save.dc}) and is not ${conditionName(rider.stage1)}.`, save, false))
      } else {
        give(rider.stage1, "lasting")
        target = upsertTurnEffect(target, {
          id: encodeStage2({ ability: rider.save.ability, dc: adjustSaveDcForDifficulty(rider.save.dc, args.attacker), finalCondition: rider.stage2, stage1Condition: rider.stage1, flags: rider.flags }),
          by,
          turns: 2,
        })
        riders.push(told(`{target} fails the Constitution saving throw (${save.total} against DC ${save.dc}) and is ${conditionName(rider.stage1)}, repeating the save at the end of its next turn or becoming ${conditionName(rider.stage2)}.`, save, true))
      }
      continue
    }
    if (rider.kind === "death-dog-poison") {
      const present = (args.present ?? []).some((other) => other.id === target.id) ? args.present : [target, ...(args.present ?? [])]
      const alreadyPoisoned = (target.conditions ?? []).some((c) => c.id === "poisoned")
      const thrown = rollSave({
        target: target as unknown as Castee,
        ability: rider.save.ability,
        dc: adjustSaveDcForDifficulty(rider.save.dc, args.attacker),
        d20: () => args.roll(20),
        roll: args.roll,
        characters: (present ?? []) as unknown as Castee[],
        against: ["poisoned"],
        stakes: { conditions: ["poisoned"] },
        magical: false,
      })
      const save = saveCheck(thrown)
      const answered = withSaveAnswered([target], target.id ?? "", thrown, thrown, "{target}")
      target = answered.characters[0] ?? target
      if (thrown.rescued?.by && thrown.rescued.by !== target.id) spent.push(thrown.rescued)
      if (save.success) {
        riders.push(told(`{target} succeeds on the Constitution saving throw (${save.total} against DC ${save.dc}).`, save, false))
      } else if (!alreadyPoisoned) {
        give("poisoned", "lasting")
        target = upsertTurnEffect(target, { id: `death-dog-poison:${rider.save.dc}:${rider.drainDice}`, by, turns: 2 })
        riders.push(told(`{target} fails the Constitution saving throw (${save.total} against DC ${save.dc}) and is Poisoned (HP maximum cannot return on Long Rest while Poisoned).`, save, true))
      } else {
        const loss = rollDamage([{ dice: rider.drainDice, type: "poison" }], args.roll).total
        const reduced = applyMaxHpReduction(target as unknown as Parameters<typeof applyMaxHpReduction>[0], loss, { by, locked: true })
        target = reduced.character as unknown as T
        riders.push(told(`{target} fails the subsequent Constitution saving throw (${save.total} against DC ${save.dc}) and loses ${loss} maximum Hit Points.`, save, true))
      }
      continue
    }
    if (rider.kind === "margin-save") {
      const present = (args.present ?? []).some((other) => other.id === target.id) ? args.present : [target, ...(args.present ?? [])]
      const thrown = rollSave({
        target: target as unknown as Castee,
        ability: rider.save.ability,
        dc: adjustSaveDcForDifficulty(rider.save.dc, args.attacker),
        d20: () => args.roll(20),
        roll: args.roll,
        characters: (present ?? []) as unknown as Castee[],
        against: [rider.condition, rider.marginCondition],
        stakes: { conditions: [rider.condition, rider.marginCondition] },
        magical: false,
      })
      const save = saveCheck(thrown)
      const answered = withSaveAnswered([target], target.id ?? "", thrown, thrown, "{target}")
      target = answered.characters[0] ?? target
      if (thrown.rescued?.by && thrown.rescued.by !== target.id) spent.push(thrown.rescued)
      if (save.success) {
        riders.push(told(`{target} succeeds on the Constitution saving throw (${save.total} against DC ${save.dc}).`, save, false))
      } else if (save.total <= rider.save.dc - rider.margin) {
        give(rider.condition, rider.marginSpan)
        give(rider.marginCondition, rider.marginSpan)
        if (rider.endsOnDamage) target = upsertTurnEffect(target, { id: `break-on-damage:${rider.marginCondition}`, by, turns: 2 })
        riders.push(told(`{target} fails the Constitution saving throw by ${rider.margin} or more (${save.total} against DC ${save.dc}) and is ${conditionName(rider.condition)} and ${conditionName(rider.marginCondition)} for 1 minute.`, save, true))
      } else {
        give(rider.condition, rider.span)
        riders.push(told(`{target} fails the Constitution saving throw (${save.total} against DC ${save.dc}) and is ${conditionName(rider.condition)} until the end of {attacker}'s next turn.`, save, true))
      }
      continue
    }
    if (rider.kind === "otyugh-poison") {
      const given = give("poisoned", "lasting")
      if (given) {
        target = upsertTurnEffect(target, { id: `otyugh-poison:${rider.longRestSave.dc}:${rider.drainDice}`, by, turns: 2 })
        riders.push(told(`{target} has the Poisoned condition (DC ${rider.longRestSave.dc} Constitution save on Long Rest or lose ${rider.drainDice} maximum Hit Points).`))
      }
      continue
    }
    if (rider.kind === "repeat-poison") {
      const present = (args.present ?? []).some((other) => other.id === target.id) ? args.present : [target, ...(args.present ?? [])]
      const thrown = rollSave({
        target: target as unknown as Castee,
        ability: rider.save.ability,
        dc: adjustSaveDcForDifficulty(rider.save.dc, args.attacker),
        d20: () => args.roll(20),
        roll: args.roll,
        characters: (present ?? []) as unknown as Castee[],
        against: ["poisoned"],
        stakes: { conditions: ["poisoned"] },
        magical: false,
      })
      const save = saveCheck(thrown)
      const answered = withSaveAnswered([target], target.id ?? "", thrown, thrown, "{target}")
      target = answered.characters[0] ?? target
      if (thrown.rescued?.by && thrown.rescued.by !== target.id) spent.push(thrown.rescued)
      if (save.success) {
        riders.push(told(`{target} succeeds on the Constitution saving throw (${save.total} against DC ${save.dc}).`, save, false))
      } else {
        give("poisoned", "minute")
        if (rider.blocksHealing) target = upsertTurnEffect(target, { id: "no-healing-while-poisoned", by, turns: 2 })
        target = upsertTurnEffect(target, {
          id: encodeRepeatSave({
            ability: rider.save.ability,
            dc: adjustSaveDcForDifficulty(rider.save.dc, args.attacker),
            conditions: ["poisoned"],
            rounds: 10,
            damage: [{ dice: rider.dice, type: rider.type }],
            flags: rider.blocksHealing ? "H" : "",
          }),
          by,
          turns: 2,
        })
        riders.push(told(`{target} fails the Constitution saving throw (${save.total} against DC ${save.dc}), is Poisoned, cannot regain Hit Points, and takes ${rider.dice} ${rider.type} damage at the start of each turn (repeating the save at the end of each turn).`, save, true))
      }
      continue
    }
    if (rider.kind === "lycanthrope-curse") {
      if (!gateHolds(rider.gate, target, args.charged ?? 0)) continue
      if (hasImmune24h(target, by, "lycanthrope-curse")) continue
      const present = (args.present ?? []).some((other) => other.id === target.id) ? args.present : [target, ...(args.present ?? [])]
      const thrown = rollSave({
        target: target as unknown as Castee,
        ability: rider.save.ability,
        dc: adjustSaveDcForDifficulty(rider.save.dc, args.attacker),
        d20: () => args.roll(20),
        roll: args.roll,
        characters: (present ?? []) as unknown as Castee[],
        magical: false,
      })
      const save = saveCheck(thrown)
      const answered = withSaveAnswered([target], target.id ?? "", thrown, thrown, "{target}")
      target = answered.characters[0] ?? target
      if (thrown.rescued?.by && thrown.rescued.by !== target.id) spent.push(thrown.rescued)
      if (save.success) {
        target = withImmune24h(target, by, "lycanthrope-curse")
        riders.push(told(`{target} succeeds on the Constitution saving throw (${save.total} against DC ${save.dc}) and is immune to {attacker}'s curse for 24 hours.`, save, false))
      } else {
        target = upsertTurnEffect(target, { id: `lycanthrope-curse:${rider.form}`, by, turns: 2 }, (e) => e.id.startsWith("lycanthrope-curse:"))
        riders.push(told(`{target} fails the Constitution saving throw (${save.total} against DC ${save.dc}) and is cursed with lycanthropy (at 0 Hit Points, becomes a ${rider.form} with 10 Hit Points).`, save, true))
      }
      continue
    }
    if (!gateHolds(rider.gate, target, args.charged ?? 0)) continue
    if (rider.kind === "grapple") {
      if (
        heldWith(
          by,
          args.attack.id,
          (args.present ?? []).filter((other) => other.id !== target.id)
        ).length >= rider.parts
      )
        continue
      if (!give("grappled", "lasting", args.attack.id)) {
        riders.push(told(`{target} cannot be Grappled.`, undefined, false))
        continue
      }
      const also = (rider.with ?? []).filter((id) => give(id, "lasting", args.attack.id))
      if (rider.smotherDrain) {
        target = upsertTurnEffect(target, { id: `smothered:${rider.smotherDrain.dice}:${rider.smotherDrain.type}`, by, turns: 2 })
      }
      if (rider.damageTransfer) {
        target = upsertTurnEffect(target, { id: "damage-transfer:smother", by, turns: 2 })
      }
      riders.push(told(`{target} has the Grappled condition from {attacker} (escape DC ${rider.escape})${also.length ? `, and the ${names(also)} condition until the grapple ends` : ""}.`))
      continue
    }
    if (rider.save) {
      // The save as every save is rolled (./spells `rollSave`), against no magic: an aura of one near adds to it, a
      // Legendary creature may choose to succeed, and a feature may still rescue it (Indomitable, Countercharm).
      const present = (args.present ?? []).some((other) => other.id === target.id) ? args.present : [target, ...(args.present ?? [])]
      const thrown = rollSave({
        target: target as unknown as Castee,
        ability: rider.save.ability,
        dc: adjustSaveDcForDifficulty(rider.save.dc, args.attacker),
        d20: () => args.roll(20),
        roll: args.roll,
        characters: (present ?? []) as unknown as Castee[],
        against: rider.conditions,
        stakes: { conditions: rider.conditions },
        magical: false,
      })
      const save = saveCheck(thrown)
      const ability = Object.entries(ABILITIES).find(([, id]) => id === rider.save?.ability)?.[0] ?? rider.save.ability
      // What answered the save is spent: the target's own use, and another's (Countercharm) on the blow, for the caller.
      const answered = withSaveAnswered([target], target.id ?? "", thrown, thrown, "{target}")
      target = answered.characters[0] ?? target
      if (thrown.rescued?.by && thrown.rescued.by !== target.id) spent.push(thrown.rescued)
      const first = answered.facts.length ? `${answered.facts.join(" ")} ` : ""
      if (save.success) {
        riders.push(
          told(
            first
              ? `${first}{target} is not ${names(rider.conditions)}.`
              : `{target} succeeds on the ${ability} saving throw (${save.total} against DC ${save.dc}) and is not ${names(rider.conditions)}.`,
            save,
            false
          )
        )
        continue
      }
      const given = rider.conditions.filter((id) => give(id, rider.span))
      riders.push(
        told(
          first +
            (given.length
              ? `{target} fails the ${ability} saving throw (${save.total} against DC ${save.dc}) and has the ${names(given)} condition until the end of their next turn.`
              : `{target} fails the ${ability} saving throw, and cannot be ${names(rider.conditions)}.`),
          save,
          given.length > 0
        )
      )
      continue
    }
    const given = rider.conditions.filter((id) => give(id, rider.span))
    if (given.length) {
      if (rider.blocksHealing) {
        const prev = (target as { turnEffects?: readonly TurnEffect[] }).turnEffects ?? []
        target = { ...target, turnEffects: [...prev.filter((e) => e.id !== "no-healing"), { id: "no-healing", by, turns: 1 }] }
      }
      riders.push(
        told(
          `{target} has the ${names(given)} condition${rider.conditions.includes("prone") ? "" : " until their next turn is over"}${rider.blocksHealing ? " and cannot regain hit points while it lasts" : ""}${rider.followUpAttack ? `, and {attacker} can make a follow-up ${rider.followUpAttack} attack` : ""}.`
        )
      )
    }
  }
  return { target, riders, conditions, spent }
}

/** The escape DC of the grapple a creature is held in, and whether checks to escape it have Disadvantage. None for one not Grappled. */
export function escapeFrom(character: Roller & { conditions?: readonly ConditionEntry[] }, present: readonly Roller[]): { dc: number; hinders: boolean; holder: Roller } | undefined {
  const entry = grappleOn(character)
  const holder = entry && present.find((other) => other.id === entry.source)
  if (!entry || !holder) return undefined
  const rider = attacksOf(holder)
    .find((attack) => attack.id === entry.attack)
    ?.riders?.find((each) => each.kind === "grapple")
  if (rider?.kind === "grapple") return { dc: rider.escape, hinders: !!rider.hinders, holder }
  // A grapple by an Unarmed Strike, or one a check put on: 8 plus the grappler's Strength modifier and Proficiency Bonus.
  return { dc: 8 + strengthAndProficiency(holder), hinders: false, holder }
}

/**
 * What an Unarmed Strike's Grapple and Shove add to 8 for their Difficulty Class, and escaping the grapple: the Strength
 * modifier and Proficiency Bonus. A Monk with Martial Arts and no armor or Shield may use Dexterity in Strength's place.
 */
export function strengthAndProficiency(holder: Roller): number {
  const shape = shapeOf(holder)
  if (holder.sheet && !shape) {
    const derived = deriveSheet(holder.sheet)
    const mods = derived.abilityModifiers
    const dexterous = hasFeature(holder, "monk-martial-arts") && !holder.sheet.armor && !holder.sheet.shield
    return (dexterous ? Math.max(mods.str, mods.dex) : mods.str) + derived.proficiencyBonus
  }
  const monster: Monster | undefined = shape ?? blockOf(holder)
  return monster ? monster.abilities.str.mod + monster.pb : 0
}

/** A creature freed of what is attached to it: the "attached" mark of the one named ends, or every one. */
export const detached = <T extends { turnEffects?: readonly TurnEffect[] }>(character: T, by?: string): T => {
  return removeTurnEffects(
    character,
    (effect) =>
      (effect.id === "attached" || effect.id.startsWith("damage-transfer:attach") || effect.id.startsWith("darkmantle-attach:")) &&
      (by === undefined || effect.by === by)
  )
}

// Whether a holder still holds: here, up, not Incapacitated, and within the attack's reach of the one held, who is here too.
function stillHolds(holder: (Holder & { dead?: true; fled?: true }) | undefined, held: Standing, attack: string | undefined): boolean {
  if (!holder || isDead(holder) || hasFled(holder) || hasFled(held) || isDown(holder) || isIncapacitated(holder)) return false
  const apart = feetBetween(holder, held)
  if (apart === undefined) return true
  const reach = attacksOf(holder).find((entry) => entry.id === attack)?.reach ?? 5
  return attackReach({ distance: apart, reach }) !== "out"
}

/**
 * Everyone with the holds that have ended let go: a grapple whose grappler is down, gone or Incapacitated, or farther
 * from the one held than its attack reaches, and an attachment the same. What lasted until the grapple ends ends with
 * it. Each release in words.
 */
export function releasedHolds<T extends Held & { dead?: true; fled?: true }>(characters: readonly T[]): { characters: T[]; facts: { character: string; text: string }[] } {
  const facts: { character: string; text: string }[] = []
  const out = characters.map((character) => {
    let now = character
    const entry = grappleOn(now)
    const holder = entry && characters.find((other) => other.id === entry.source)
    if (entry && !stillHolds(holder, now, entry.attack)) {
      now = withoutCondition(now, "grappled").character
      facts.push({ character: now.id, text: `${now.name} is no longer Grappled${holder ? ` by ${holder.name}` : ""}.` })
    }
    for (const effect of now.turnEffects ?? []) {
      if (effect.id !== "attached") continue
      const attacher = characters.find((other) => other.id === effect.by)
      if (stillHolds(attacher, now, attachingAttack(attacher)?.id)) continue
      now = detached(now, effect.by)
      facts.push({ character: now.id, text: `${attacher?.name ?? "The creature"} is no longer attached to ${now.name}.` })
    }
    return now
  })
  return { characters: out, facts }
}

// The attack a creature attaches with, and its rider.
function attachingAttack(holder: Roller | undefined): (Attack & { drain?: { dice: string; type: DamageTypeId } }) | undefined {
  if (!holder) return undefined
  for (const attack of attacksOf(holder)) for (const rider of attack.riders ?? []) if (rider.kind === "attach") return { ...attack, ...(rider.drain ? { drain: rider.drain } : {}) }
  return undefined
}

/**
 * What a stat block's holds do as one round gives way to the next (./spell-rounds `roundTurns`): the holds that have
 * ended let go, and each creature still attached drains the one it holds, at the start of its own turn, and holds on
 * through the round to come. `roll` throws each damage die. Everyone comes back as it left them, with each fact about
 * the one it is about, under the attack's name.
 */
export function ridersAtRoundEnd<T extends Held & { dead?: true; fled?: true; position?: Point }>(args: {
  characters: readonly T[]
  roll: (sides: number) => number
  rules?: DeathRules
}): { characters: T[]; told: { character: string; spell: string; text: string }[] } {
  const released = releasedHolds(args.characters)
  let characters = released.characters
  const told = released.facts.map((fact) => ({ ...fact, spell: "Released" }))
  for (const was of characters) {
    for (const effect of was.turnEffects ?? []) {
      if (effect.id !== "attached") continue
      const attacker = characters.find((other) => other.id === effect.by)
      const attack = attachingAttack(attacker)
      const target = characters.find((other) => other.id === was.id)
      if (!attacker || !attack || !target || isDead(target)) continue
      if (!attack.drain) {
        const renewed = { ...target, turnEffects: (target.turnEffects ?? []).map((each) => (each.id === "attached" && each.by === attacker.id ? { ...each, turns: 2 } : each)) }
        characters = characters.map((character) => (character.id === was.id ? renewed : character))
        continue
      }
      const rolled = rollDamage([{ dice: attack.drain.dice, type: attack.drain.type }], args.roll)
      const defenses = defensesOf(target)
      const amount = damageTaken(rolled, defenses)
      const hurt = afterHarm(withDamage(target, amount, { rules: args.rules, types: typesTaken(rolled, defenses) }).character)
      const renewed = { ...hurt, turnEffects: (hurt.turnEffects ?? []).map((each) => (each.id === "attached" && each.by === attacker.id ? { ...each, turns: 2 } : each)) }
      characters = characters.map((character) => (character.id === was.id ? renewed : character))
      const after = hitPointsOf(renewed)
      const standing = isDead(renewed) ? ` ${renewed.name} dies.` : after ? ` ${renewed.name} has ${after.current} of ${after.maximum} hit points.` : ""
      told.push({ character: was.id, spell: attack.name, text: `${attacker.name}'s ${attack.name} drains ${was.name} for ${amount} ${attack.drain.type} damage.${standing}` })
    }
  }
  return { characters, told }
}

/** Each stat block's attacks with something beyond their damage, as `readRiders` reads them: for the count of what runs. */
export const riderReadings = (monster: Monster): { action: string; read: ReturnType<typeof readRiders> }[] =>
  (monster.actions ?? []).flatMap((action) => (hasRiders(action) ? [{ action: action.name, read: readRiders(action) }] : []))
