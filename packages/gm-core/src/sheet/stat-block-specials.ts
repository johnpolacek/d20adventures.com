import type { AbilityId, ConditionId, DamageTypeId, Size } from "@d20/srd"
import type { Area, MonsterFeature } from "@d20/srd/schema/monsters"
import { isDead } from "../utils/turn-actors"
import { actionId, type DamagePart, damageTaken, defensesOf, rollDamage } from "./attack"
import { conditionName, hasCondition, withCondition, withoutCondition } from "./conditions"
import { afterHarm, type DeathRules, killed, withDamage, withHealing } from "./death"
import { adjustSaveDcForDifficulty, type DifficultyMode } from "./difficulty"
import { shovedTo } from "./floor-areas"
import type { ConditionChange, Harm } from "./harm"
import { hitPointsOf, withHitPoints } from "./hit-points"
import { noLargerThan } from "./hit-riders"
import { legendaryResistanceWords, withLegendaryResistanceSpent } from "./legendary-resistance"
import {
  encodeEngulfed,
  encodeRepeatSave,
  encodeStage2,
  encodeSwallowed,
  hasImmune24h,
  infernalWoundOf,
  removeTurnEffects,
  swallowedBy,
  upsertTurnEffect,
  withImmune24h,
} from "./monster-effects"
import { applyMaxHpReduction } from "./monster-rounds"
import { typesTaken } from "./monster-traits"
import { damageOnSave, rescueWords, withRescueSpent } from "./save-rules"
import { areEnemies, sideOf } from "./sides"
import { coverBonus, type Floor, moveToward, type Point } from "./space"
import { applySpellDamageReduction, withConcentration, withSpellEffect } from "./spell-effects"
import { type Cast, type Castee, rollSave, type SaveRoll } from "./spells"
import { creatureTypeOf } from "./spell-mechanics/enchantments"
import type { TurnEffect } from "./turn-effect"

const SUBJECT = "[Tt]he [a-z][a-z' -]*?"
const ABILITY_WORDS: Record<string, AbilityId> = {
  Strength: "str",
  Dexterity: "dex",
  Constitution: "con",
  Intelligence: "int",
  Wisdom: "wis",
  Charisma: "cha",
}
const COND_WORD = "(Blinded|Charmed|Deafened|Frightened|Grappled|Incapacitated|Paralyzed|Petrified|Poisoned|Prone|Restrained|Stunned|Unconscious)"

/** Specialized SRD 5.2.1 monster action mechanics beyond simple save + damage + push/condition. */
export type BlockSpecial =
  | {
      kind: "repeat-save"
      conditions: ConditionId[]
      rounds: number
      ongoingDamage?: { dice: string; type: DamageTypeId }
      endsOnDamage?: true
      immune24h?: true
    }
  | {
      kind: "two-stage"
      stage1: ConditionId
      stage2: ConditionId
      flags: string
      reflectionSelf?: true
    }
  | {
      kind: "immune-24h"
      slug: string
      endsOnDamage?: true
    }
  | { kind: "slowing-breath" }
  | { kind: "weakening-breath"; dieSides: number }
  | { kind: "fetid-cloud" }
  | { kind: "steam-breath"; speedMinus?: number }
  | { kind: "cacophony" }
  | {
      kind: "margin-unconscious"
      condition: ConditionId
      margin: number
    }
  | {
      kind: "roar-sequence"
      stages: [
        { ability: AbilityId; dc: number; condition: ConditionId },
        { ability: AbilityId; dc: number; condition: ConditionId; repeats: true },
        { ability: AbilityId; dc: number; damage: DamagePart[]; condition: ConditionId; half: true },
      ]
    }
  | {
      kind: "swallow"
      maxSwallowed: number
      maxSize: Size
      insideDamage: { dice: string; type: DamageTypeId }[]
      regurgDmg: number
      regurgDc: number
      escapeFeet: number
      blinded: boolean
      noTeleport: boolean
      disgorgeAfterOne: boolean
      barsBite?: true
    }
  | {
      kind: "engulf"
      escapeDc: number
      ongoingDamage: { dice: string; type: DamageTypeId }[]
      maxSize?: Size
      maxCount?: number
      grapple?: true
      blinded?: true
      noVerbal?: true
      suffocating?: true
      successStepAway?: number
    }
  | {
      kind: "whirlwind-zone"
      radius: number
      ongoingDamage: { dice: string; type: DamageTypeId }
    }
  | {
      kind: "destructible-restrain"
      ac: number
      hp: number
      label: string
      exclusive?: true
    }
  | {
      kind: "life-drain"
      /** Reduce HP max by total damage taken (or necrotic part only when `healFromType` is set). */
      healFromType?: DamageTypeId
      charmedOrGrappled?: true
      charmedOnly?: true
      biteTargets?: true
      memoriesAtZero?: true
    }
  | {
      kind: "hp-threshold"
      threshold: number
      outcome: "drop-to-zero" | "die" | "unconscious"
      fallbackDamage: DamagePart[]
      requiresFrightened?: true
    }
  | {
      kind: "consume-life"
      healDice: string
    }
  | {
      kind: "corrupting-curse"
    }
  | {
      kind: "infernal-tail"
      woundDice: string
      medicineDc: number
    }
  | {
      kind: "dominate-mind"
    }
  | {
      kind: "possession"
    }
  | {
      kind: "luring-song"
    }
  | {
      kind: "darkness-aura"
      radius: number
    }
  | {
      kind: "shape-shift"
      forms: string[]
      summaryText: string
    }
  | {
      kind: "teleport"
      feet: number
    }
  | {
      kind: "ethereal-stride"
      allies: number
    }
  | {
      kind: "reel"
      feet: number
      requires: "grappled" | "restrained"
    }
  | {
      kind: "rust-antennae"
    }
  | {
      kind: "destroy-metal"
      range: number
    }
  | {
      kind: "bubble-dash"
      halfSpeed?: true
    }
  | {
      kind: "heart-sight"
      autoFailTypes: string[]
    }
  | {
      kind: "animate-trees"
      maxCount: number
      range: number
    }
  | {
      kind: "create-specter"
      maxCount: number
      range: number
    }
  | {
      kind: "trampling-charge"
      maxSize: Size
    }

/** Output shape shared with `BlockAction` in `./stat-block-actions`. */
export type SpecialBlockAction = {
  id: string
  name: string
  ability?: AbilityId
  dc?: number
  area?: Area
  selective?: true
  requiresSight?: true
  exemptTypes?: string[]
  onlyTypes?: string[]
  range?: number
  maxSize?: Size
  grappledByActor?: true
  inSpace?: true
  multiTarget?: true
  targetCondition?: ConditionId
  damage: DamagePart[]
  half: boolean
  conditions: { condition: ConditionId; span?: "turn" | "minute" | "lasting"; lasts: "target" | "source" | "until-source" | "own"; escapeDc?: number }[]
  recharge?: { min: number; max: number }
  uses?: number
  special: BlockSpecial
  /** One-line description for GM prompts when non-standard. */
  summary?: string
}

function readUses(feature: MonsterFeature): number | undefined {
  if (!feature.uses) return undefined
  if (typeof feature.uses.count === "number") return feature.uses.count
  return undefined
}

/**
 * Parse specialized SRD 5.2.1 monster save actions & bonus actions (Round 4+: repeating saves, 24h immunity,
 * multi-stage breaths/gazes, slowing/weakening/steam/fetid/cacophony/draconic/sting/roar).
 */
export function readSpecialBlockAction(feature: MonsterFeature): SpecialBlockAction | undefined {
  const text = feature.text.replace(/[’‘]/g, "'")
  const id = actionId(feature.name)
  const recharge = feature.rechargeRoll
  const uses = readUses(feature)
  const meta = {
    id,
    name: feature.name,
    ...(feature.area ? { area: feature.area } : {}),
    ...(recharge ? { recharge } : {}),
    ...(uses ? { uses } : {}),
  }

  // 0. Non-save Swallow (Giant Frog, Giant Toad)
  const autoSwallow = /^The (frog|toad) swallows a (Tiny|Small|Medium|Large|Huge|Gargantuan) or smaller target it is grappling\./.exec(text)
  if (autoSwallow) {
    const insideDmg = /\d+ \((\d+d\d+)\) ([A-Z][a-z]+) damage/.exec(text)
    const disgorgeAfterOne = /At the end of the [a-z]+'s next turn, the swallowed target takes/.test(text)
    if (insideDmg) {
      const dmgPart = { dice: insideDmg[1], type: insideDmg[2].toLowerCase() as DamageTypeId }
      return {
        ...meta,
        grappledByActor: true,
        maxSize: autoSwallow[2] as Size,
        damage: [],
        half: false,
        conditions: [],
        special: {
          kind: "swallow",
          maxSwallowed: 1,
          maxSize: autoSwallow[2] as Size,
          insideDamage: [dmgPart],
          regurgDmg: 0,
          regurgDc: 0,
          escapeFeet: 5,
          blinded: true,
          noTeleport: false,
          disgorgeAfterOne,
          barsBite: true,
        },
        summary: `Swallows a Grappled ${autoSwallow[2]} or smaller target (Blinded, Restrained, Total Cover, ${dmgPart.dice} ${dmgPart.type}/turn${disgorgeAfterOne ? "; disgorges Prone after 1 turn" : ""})`,
      }
    }
  }

  // 0b. Non-save Special Actions (Darkness Aura, Shape-Shift, Teleport, Ethereal Stride, Reel, Destroy Metal, Bubble Dash, Animate Trees, Create Specter)
  if (!feature.saves?.length) {
    // Darkmantle — Darkness Aura
    const darkAura = /^Magical Darkness fills a (\d+)-foot Emanation originating from the darkmantle\. This effect lasts while the darkmantle maintains Concentration/.exec(text)
    if (darkAura) {
      return {
        ...meta,
        damage: [],
        half: false,
        conditions: [],
        special: { kind: "darkness-aura", radius: Number(darkAura[1]) },
        summary: `Concentration magical Darkness in a ${darkAura[1]}-ft Emanation around the darkmantle (blocks Darkvision and light)`,
      }
    }

    // Shape-Shift (Imp, Oni, Quasit as Actions; also reusable for Bonus Actions)
    if (feature.name === "Shape-Shift" && /shape-shifts/i.test(text)) {
      const forms: string[] = []
      for (const word of ["rat", "raven", "spider", "bat", "centipede", "toad", "mist", "humanoid", "giant", "object", "hybrid", "bear", "boar", "tiger", "wolf"]) {
        if (new RegExp(`\\b${word}\\b`, "i").test(text)) forms.push(word)
      }
      return {
        ...meta,
        damage: [],
        half: false,
        conditions: [],
        special: { kind: "shape-shift", forms: forms.length ? forms : ["alternate"], summaryText: text.split("\n")[0] ?? text },
        summary: `Shape-shifts (${forms.join(", ") || "alternate form"} or true form)`,
      }
    }

    // Nalfeshnee — Teleport
    const tp = /^The [a-z]+ teleports up to (\d+) feet to an unoccupied space it can see\.$/.exec(text)
    if (tp) {
      return {
        ...meta,
        damage: [],
        half: false,
        conditions: [],
        special: { kind: "teleport", feet: Number(tp[1]) },
        summary: `Teleports up to ${tp[1]} feet to an unoccupied space it can see`,
      }
    }

    // Nightmare — Ethereal Stride
    if (/^The nightmare and up to three willing creatures within 5 feet of it teleport to the Ethereal Plane from the Material Plane or vice versa\.$/.test(text)) {
      return {
        ...meta,
        damage: [],
        half: false,
        conditions: [],
        special: { kind: "ethereal-stride", allies: 3 },
        summary: "Teleports self and up to 3 willing creatures within 5 ft between Material and Ethereal Planes",
      }
    }

    // Roper — Reel
    const reel = /^The roper pulls each creature Grappled by it up to (\d+) feet straight toward it\.$/.exec(text)
    if (reel) {
      return {
        ...meta,
        grappledByActor: true,
        multiTarget: true,
        damage: [],
        half: false,
        conditions: [],
        special: { kind: "reel", feet: Number(reel[1]), requires: "grappled" },
        summary: `Pulls each creature Grappled by it up to ${reel[1]} feet straight toward itself`,
      }
    }

    // Rust Monster — Destroy Metal
    const destroyMetal = /^The rust monster touches a nonmagical metal object within (\d+) feet of itself that isn't being worn or carried\./.exec(text)
    if (destroyMetal) {
      return {
        ...meta,
        range: Number(destroyMetal[1]),
        damage: [],
        half: false,
        conditions: [],
        special: { kind: "destroy-metal", range: Number(destroyMetal[1]) },
        summary: `Destroys a 1-foot Cube of an unattended nonmagical metal object within ${destroyMetal[1]} feet`,
      }
    }

    // Seahorse — Bubble Dash
    if (/^While underwater, the seahorse moves up to (half )?its Swim Speed without provoking Opportunity Attacks\.$/.test(text)) {
      const halfSpeed = /half its Swim Speed/.test(text)
      return {
        ...meta,
        damage: [],
        half: false,
        conditions: [],
        special: { kind: "bubble-dash", ...(halfSpeed ? { halfSpeed: true as const } : {}) },
        summary: `Underwater: moves up to ${halfSpeed ? "half " : ""}its Swim Speed without provoking Opportunity Attacks`,
      }
    }

    // Treant — Animate Trees
    const trees = /^The treant magically animates up to two trees it can see within (\d+) feet of itself\./.exec(text)
    if (trees) {
      return {
        ...meta,
        range: Number(trees[1]),
        damage: [],
        half: false,
        conditions: [],
        special: { kind: "animate-trees", maxCount: 2, range: Number(trees[1]) },
        summary: `Animates up to 2 trees within ${trees[1]} feet as Treant allies (1/Day)`,
      }
    }

    // Wraith — Create Specter
    const specter = /^The wraith targets a Humanoid corpse within (\d+) feet of itself that has been dead for no longer than 1 minute\./.exec(text)
    if (specter) {
      return {
        ...meta,
        range: Number(specter[1]),
        damage: [],
        half: false,
        conditions: [],
        special: { kind: "create-specter", maxCount: 7, range: Number(specter[1]) },
        summary: `Raises a recently dead Humanoid corpse within ${specter[1]} feet as a Specter under its control (max 7)`,
      }
    }
  }

  // 1. Sphinx of Valor — Roar (3-stage sequence)
  if (feature.saves && feature.saves.length === 3 && /^The sphinx emits a magical roar\./.test(text)) {
    const [s1, s2, s3] = feature.saves
    const dmg = feature.damage?.[0]
    if (s1 && s2 && s3 && typeof s1.dc === "number" && typeof s2.dc === "number" && typeof s3.dc === "number" && dmg?.dice && dmg.type) {
      return {
        ...meta,
        ability: s1.ability,
        dc: s1.dc,
        selective: true,
        damage: [],
        half: false,
        conditions: [],
        uses: uses ?? 3,
        special: {
          kind: "roar-sequence",
          stages: [
            { ability: s1.ability, dc: s1.dc, condition: "frightened" },
            { ability: s2.ability, dc: s2.dc, condition: "paralyzed", repeats: true },
            { ability: s3.ability, dc: s3.dc, damage: [{ dice: dmg.dice, type: dmg.type as DamageTypeId }], condition: "prone", half: true },
          ],
        },
        summary: "3-stage 500-ft Emanation roar (1st Frightened, 2nd Paralyzed repeating, 3rd 8d10 Thunder + Prone)",
      }
    }
  }

  // All remaining Round 4 patterns have exactly 1 save.
  const save = feature.saves?.length === 1 ? feature.saves[0] : undefined
  if (!save || typeof save.dc !== "number") return undefined
  const base = {
    ...meta,
    ability: save.ability,
    dc: save.dc,
    damage: (feature.damage ?? [])
      .filter((p) => p.on === "failure" && !p.timing && p.dice && p.type)
      .map((p) => ({ dice: p.dice!, type: p.type as DamageTypeId })),
    half: !!save.halfOnSuccess,
  }

  // 2. Two-stage Sleep Breath (Brass Dragons)
  if (/^Constitution Saving Throw: DC \d+, each creature in a \d+-foot Cone\. Failure: The target has the Incapacitated condition until the end of its next turn, at which point it repeats the save\. Second Failure: The target has the Unconscious condition for \d+ minutes?\. This effect ends for the target if it takes damage/.test(text)) {
    return {
      ...base,
      conditions: [{ condition: "incapacitated", span: "turn", lasts: "target" }],
      special: { kind: "two-stage", stage1: "incapacitated", stage2: "unconscious", flags: "D" },
      summary: `DC ${save.dc} CON Cone: Incapacitated, then Unconscious on second failure (ends on damage/wake)`,
    }
  }

  // 3. Two-stage Paralyzing Breath (Silver Dragons)
  if (/^Constitution Saving Throw: DC \d+, each creature in a \d+-foot Cone\. First Failure: The target has the Incapacitated condition until the end of its next turn, when it repeats the save\. Second Failure: The target has the Paralyzed condition, and it repeats the save at the end of each of its turns, ending the effect on itself on a success\. After 1 minute, it succeeds automatically\.$/.test(text)) {
    return {
      ...base,
      conditions: [{ condition: "incapacitated", span: "turn", lasts: "target" }],
      special: { kind: "two-stage", stage1: "incapacitated", stage2: "paralyzed", flags: "R" },
      summary: `DC ${save.dc} CON Cone: Incapacitated, then Paralyzed on second failure (repeats end of turn, 1 min)`,
    }
  }

  // 4. Two-stage Petrifying Breath / Gaze (Gorgon, Basilisk, Medusa)
  if (/^Constitution Saving Throw: DC \d+, each creature in a \d+-foot Cone\.(?: If the [a-z]+ sees its reflection in the Cone, the [a-z]+ must make this save\.)? First Failure: The target has the Restrained condition and repeats the save at the end of its next turn if it is still Restrained, ending the effect on itself on a success\. Second Failure: The target has the Petrified condition instead of the Restrained condition\.$/.test(text)) {
    return {
      ...base,
      conditions: [{ condition: "restrained", span: "lasting", lasts: "own" }],
      special: { kind: "two-stage", stage1: "restrained", stage2: "petrified", flags: "", ...(text.includes("reflection") ? { reflectionSelf: true as const } : {}) },
      summary: `DC ${save.dc} CON Cone: Restrained, then Petrified on second failure`,
    }
  }

  // 5. Slowing Breath (Copper Dragons)
  if (/^Constitution Saving Throw: DC \d+, each creature in a \d+-foot Cone\. Failure: The target can't take Reactions; its Speed is halved; and it can take either an action or a Bonus Action on its turn, not both\. This effect lasts until the end of its next turn\.$/.test(text)) {
    return {
      ...base,
      conditions: [],
      special: { kind: "slowing-breath" },
      summary: `DC ${save.dc} CON Cone: no Reactions, Speed halved, Action or Bonus Action only until end of next turn`,
    }
  }

  // 6. Weakening Breath (Gold Dragons)
  const weak = /^Strength Saving Throw: DC \d+, each creature that isn't currently affected by this breath in a \d+-foot Cone\. Failure: The target has Disadvantage on Strength-based D20 Tests and subtracts \d+ \(1d(\d+)\) from its damage rolls\. It repeats the save at the end of each of its turns, ending the effect on itself on a success\. After 1 minute, it succeeds automatically\.$/.exec(text)
  if (weak) {
    return {
      ...base,
      conditions: [],
      special: { kind: "weakening-breath", dieSides: Number(weak[1]) },
      summary: `DC ${save.dc} STR Cone: Disadvantage on STR D20 Tests and -1d${weak[1]} damage (repeats end of turn, 1 min)`,
    }
  }

  // 7. Steam Breath (Dragon Turtle, Steam Mephit)
  const steam = /^Constitution Saving Throw: DC \d+, each creature in a \d+-foot Cone\. Failure: \d+ \(\d+d\d+\) Fire damage(?:, and the target's Speed decreases by (\d+) feet until the end of the [a-z]+'s next turn)?\. Success: Half damage(?: only)?\. Failure or Success: Being underwater doesn't grant Resistance to this Fire damage\.$/.exec(text)
  if (steam) {
    return {
      ...base,
      conditions: [],
      special: { kind: "steam-breath", ...(steam[1] ? { speedMinus: Number(steam[1]) } : {}) },
      summary: `DC ${save.dc} CON Cone: ${base.damage[0]?.dice ?? ""} fire damage (ignores underwater Fire Resistance${steam[1] ? `, Speed -${steam[1]} ft` : ""})`,
    }
  }

  // 8. Dretch Fetid Cloud
  if (/^Constitution Saving Throw: DC \d+, each creature in a \d+-foot Emanation originating from the dretch\. Failure: The target has the Poisoned condition until the end of its next turn\. While Poisoned, the creature can take either an action or a Bonus Action on its turn, not both, and it can't take Reactions\.$/.test(text)) {
    return {
      ...base,
      conditions: [{ condition: "poisoned", span: "turn", lasts: "target" }],
      special: { kind: "fetid-cloud" },
      summary: `DC ${save.dc} CON 10-ft Emanation: Poisoned (no Reactions, Action or Bonus Action only)`,
    }
  }

  // 9. Half-Dragon Dragon's Breath (Draconic Origin chosen type, defaults to Fire)
  const halfDragon = /^Dexterity Saving Throw: DC \d+, each creature in a \d+-foot Cone\. Failure: \d+ \((\d+d\d+)\) damage of the type chosen for the Draconic Origin trait\. Success: Half damage\.$/.exec(text)
  if (halfDragon) {
    return {
      ...base,
      damage: [{ dice: halfDragon[1], type: "fire" }],
      half: true,
      conditions: [],
      special: { kind: "steam-breath" },
      summary: `DC ${save.dc} DEX 30-ft Cone: ${halfDragon[1]} Draconic Origin damage (half on success)`,
    }
  }

  // 10. Pseudodragon Sting (margin 5+ Unconscious)
  const sting = /^Constitution Saving Throw: DC \d+, one creature the [a-z]+ can see within (\d+) feet\. Failure: \d+ \(\d+d\d+\) Poison damage, and the target has the Poisoned condition for 1 hour\. Failure by (\d+) or More: While Poisoned, the target also has the Unconscious condition, which ends early if the target takes damage/.exec(text)
  if (sting) {
    return {
      ...base,
      range: Number(sting[1]),
      conditions: [{ condition: "poisoned", span: "lasting", lasts: "own" }],
      special: { kind: "margin-unconscious", condition: "unconscious", margin: Number(sting[2]) },
      summary: `DC ${save.dc} CON within ${sting[1]} ft: Poison damage + Poisoned 1h (fail by ${sting[2]}+: Unconscious until damaged/woken)`,
    }
  }

  // 11. Swarm of Ravens Cacophony
  if (/^Wisdom Saving Throw: DC \d+, one creature in the swarm's space\. Failure: The target has the Deafened condition until the start of the swarm's next turn\. While Deafened, the target also has Disadvantage on ability checks and attack rolls\.$/.test(text)) {
    return {
      ...base,
      inSpace: true,
      range: 5,
      conditions: [{ condition: "deafened", span: "turn", lasts: "until-source" }],
      special: { kind: "cacophony" },
      summary: `DC ${save.dc} WIS in space: Deafened with Disadvantage on checks and attacks`,
    }
  }

  // 12. Repeating-save conditions: Chuul Paralyzing Tentacles, Doppelganger Unsettling Visage, Quasit Scare, Vrock Spores
  // Chuul:
  if (/^Constitution Saving Throw: DC \d+, one creature Grappled by the chuul\. Failure: The target has the Poisoned condition and repeats the save at the end of each of its turns, ending the effect on itself on a success\. After 1 minute, it succeeds automatically\. While Poisoned, the target has the Paralyzed condition\.$/.test(text)) {
    return {
      ...base,
      grappledByActor: true,
      conditions: [
        { condition: "poisoned", span: "minute", lasts: "own" },
        { condition: "paralyzed", span: "minute", lasts: "own" },
      ],
      special: { kind: "repeat-save", conditions: ["poisoned", "paralyzed"], rounds: 10 },
      summary: `DC ${save.dc} CON (Grappled target): Poisoned & Paralyzed, repeats end of turn (1 min)`,
    }
  }
  // Doppelganger Unsettling Visage:
  if (/^Wisdom Saving Throw: DC \d+, each creature in a \d+-foot Emanation originating from the doppelganger that can see the doppelganger\. Failure: The target has the Frightened condition and repeats the save at the end of each of its turns, ending the effect on itself on a success\. After 1 minute, it succeeds automatically\.$/.test(text)) {
    return {
      ...base,
      requiresSight: true,
      conditions: [{ condition: "frightened", span: "minute", lasts: "own" }],
      special: { kind: "repeat-save", conditions: ["frightened"], rounds: 10 },
      summary: `DC ${save.dc} WIS 15-ft Emanation (sight): Frightened, repeats end of turn (1 min)`,
    }
  }
  // Quasit Scare:
  const scare = /^Wisdom Saving Throw: DC \d+, one creature within (\d+) feet\. Failure: The target has the Frightened condition\. At the end of each of its turns, the target repeats the save, ending the effect on itself on a success\. After 1 minute, it succeeds automatically\.$/.exec(text)
  if (scare) {
    return {
      ...base,
      range: Number(scare[1]),
      conditions: [{ condition: "frightened", span: "minute", lasts: "own" }],
      special: { kind: "repeat-save", conditions: ["frightened"], rounds: 10 },
      summary: `DC ${save.dc} WIS within ${scare[1]} ft: Frightened, repeats end of turn (1 min)`,
    }
  }
  // Vrock Spores:
  const spores = /^Constitution Saving Throw: DC \d+, each creature in a \d+-foot Emanation originating from the vrock\. Failure: The target has the Poisoned condition and repeats the save at the end of each of its turns, ending the effect on itself on a success\. While Poisoned, the target takes \d+ \((\d+d\d+)\) ([A-Z][a-z]+) damage at the start of each of its turns\./.exec(text)
  if (spores) {
    return {
      ...base,
      conditions: [{ condition: "poisoned", span: "minute", lasts: "own" }],
      special: {
        kind: "repeat-save",
        conditions: ["poisoned"],
        rounds: 10,
        ongoingDamage: { dice: spores[1], type: spores[2].toLowerCase() as DamageTypeId },
      },
      summary: `DC ${save.dc} CON 20-ft Emanation: Poisoned + ${spores[1]} ${spores[2].toLowerCase()}/turn (repeats end of turn)`,
    }
  }

  // 13. 24-hour immunity on success: Ghost Horrific Visage, Mummy Dreadful Glare, Cloaker Moan, Nalfeshnee Horror Nimbus
  const immune24 = new RegExp(
    `^(Wisdom|Charisma|Constitution) Saving Throw: DC \\d+, (.+?)\\. Failure: (?:\\d+ \\(\\d+d\\d+(?: [+-] \\d+)?\\) [A-Z][a-z]+ damage, and )?the target has the ${COND_WORD} condition (?:until the (start|end) of ${SUBJECT}'s next turn|(for 1 minute)(, until it takes damage, or until it ends its turn with ${SUBJECT} out of line of sight)?)\\. Success: The target is immune to this [a-z]+'s [A-Za-z ]+ for (?:the next )?24 hours\\.$`,
    "i"
  ).exec(text)
  if (immune24) {
    const [, abilityWord, whoPart, condWord, edge, forMinute, breaksOnDamage] = immune24
    if (ABILITY_WORDS[abilityWord] !== save.ability) return undefined
    const requiresSight = /that can see the [a-z]+/.test(whoPart)
    const exemptUndead = /isn't an Undead/.test(whoPart)
    const rangeMatch = /within (\d+) feet/.exec(whoPart)
    const cond = condWord.toLowerCase() as ConditionId
    return {
      ...base,
      ...(requiresSight ? { requiresSight: true as const } : {}),
      ...(exemptUndead ? { exemptTypes: ["undead"] } : {}),
      ...(rangeMatch ? { range: Number(rangeMatch[1]) } : {}),
      conditions: [
        {
          condition: cond,
          span: forMinute ? "minute" : "turn",
          lasts: forMinute ? "own" : edge === "start" ? "until-source" : "source",
        },
      ],
      special: { kind: "immune-24h", slug: id, ...(breaksOnDamage ? { endsOnDamage: true as const } : {}) },
      summary: `DC ${save.dc} ${abilityWord}: ${base.damage.length ? `${base.damage[0].dice} ${base.damage[0].type} + ` : ""}${condWord} (Success: 24h immune)`,
    }
  }

  // 14. Save-based Swallow (Kraken Action; Behir, Purple Worm, Remorhaz, Tarrasque Bonus Actions)
  if (feature.name === "Swallow" && /swallow(?:s|ed)/i.test(text)) {
    const countWords: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }
    const capMatch = /(?:only |up to )(one|two|three|four|five|six) creatures? swallowed at a time/i.exec(text)
    const maxSwallowed = capMatch ? (countWords[capMatch[1].toLowerCase()] ?? 1) : 1
    const sizeMatch = /(Tiny|Small|Medium|Large|Huge|Gargantuan) or smaller/.exec(text)
    const maxSize = (sizeMatch?.[1] as Size) ?? "Large"
    const insideMatch = /takes \d+ \((\d+d\d+)\) ([A-Z][a-z]+) damage(?: plus \d+ \((\d+d\d+)\) ([A-Z][a-z]+) damage)? at the start of/.exec(text)
    const insideDamage: { dice: string; type: DamageTypeId }[] = []
    if (insideMatch) {
      insideDamage.push({ dice: insideMatch[1], type: insideMatch[2].toLowerCase() as DamageTypeId })
      if (insideMatch[3] && insideMatch[4]) insideDamage.push({ dice: insideMatch[3], type: insideMatch[4].toLowerCase() as DamageTypeId })
    }
    const regurg = /takes (\d+) damage or more on a single turn from (?:a|the) (?:creature inside it|swallowed creature), the [a-z]+ must succeed on a DC (\d+) Constitution saving throw/.exec(text)
    const esc = /escape from the corpse (?:by )?using (\d+) feet of movement/.exec(text)
    const blinded = /Blinded and Restrained/.test(text)
    const noTeleport = /can't teleport/.test(text)
    return {
      ...base,
      grappledByActor: true,
      maxSize,
      conditions: [],
      special: {
        kind: "swallow",
        maxSwallowed,
        maxSize,
        insideDamage,
        regurgDmg: regurg ? Number(regurg[1]) : 0,
        regurgDc: regurg ? Number(regurg[2]) : 0,
        escapeFeet: esc ? Number(esc[1]) : 15,
        blinded,
        noTeleport,
        disgorgeAfterOne: false,
      },
      summary: `DC ${save.dc} ${save.ability.toUpperCase()} (Grappled ${maxSize} or smaller, max ${maxSwallowed}): swallowed (${insideDamage.map((d) => `${d.dice} ${d.type}`).join(" + ")}/turn; ${regurg ? `${regurg[1]} dmg -> DC ${regurg[2]} CON regurgitate` : ""})`,
    }
  }

  // 15. Gelatinous Cube — Engulf
  if (/^The cube moves up to its Speed without provoking Opportunity Attacks\..*Dexterity Saving Throw: DC (\d+)/.test(text)) {
    const ongoing = /takes \d+ \((\d+d\d+)\) ([A-Z][a-z]+) damage at the start of each of the cube's turns/.exec(text)
    const esc = /DC (\d+) Strength \(Athletics\) check/.exec(text)
    return {
      ...base,
      inSpace: true,
      multiTarget: true,
      maxSize: "Large",
      conditions: [{ condition: "restrained", span: "lasting", lasts: "own" }],
      special: {
        kind: "engulf",
        escapeDc: esc ? Number(esc[1]) : 12,
        ongoingDamage: ongoing ? [{ dice: ongoing[1], type: ongoing[2].toLowerCase() as DamageTypeId }] : [],
        maxSize: "Large",
        noVerbal: true,
        suffocating: true,
        successStepAway: 5,
      },
      summary: `Moves Speed w/o OA, DC ${save.dc} DEX: ${base.damage[0]?.dice ?? "3d6"} acid + engulfed (Restrained, suffocating, no Verbal, DC ${esc?.[1] ?? 12} escape)`,
    }
  }

  // 16. Shambling Mound — Engulf
  if (/^Strength Saving Throw: DC \d+, one (Medium|Large) or smaller creature within (\d+) feet\. Failure: The target is pulled into the shambling mound's space and has the Grappled condition \(escape DC (\d+)\)/.test(text)) {
    const m = /^Strength Saving Throw: DC \d+, one (Medium|Large) or smaller creature within (\d+) feet\. Failure: The target is pulled into the shambling mound's space and has the Grappled condition \(escape DC (\d+)\)\. Until the grapple ends, the target has the Blinded and Restrained conditions, and it takes \d+ \((\d+d\d+)\) ([A-Z][a-z]+) damage/.exec(text)
    if (m) {
      return {
        ...base,
        range: Number(m[2]),
        maxSize: m[1] as Size,
        conditions: [
          { condition: "grappled", span: "lasting", lasts: "own", escapeDc: Number(m[3]) },
          { condition: "blinded", span: "lasting", lasts: "own" },
          { condition: "restrained", span: "lasting", lasts: "own" },
        ],
        special: {
          kind: "engulf",
          escapeDc: Number(m[3]),
          ongoingDamage: [{ dice: m[4], type: m[5].toLowerCase() as DamageTypeId }],
          maxSize: m[1] as Size,
          maxCount: 1,
          grapple: true,
          blinded: true,
        },
        summary: `DC ${save.dc} STR (${m[1]} or smaller within ${m[2]} ft): pulled in, Grappled (DC ${m[3]}), Blinded, Restrained, ${m[4]} ${m[5].toLowerCase()}/turn`,
      }
    }
  }

  // 17. Water Elemental — Whelm
  if (/^Strength Saving Throw: DC \d+, each creature in the elemental's space\./.test(text)) {
    const m = /If the target is a (Large|Medium) or smaller creature, it has the Grappled condition \(escape DC (\d+)\)\. Until the grapple ends, the target has the Restrained condition, is suffocating unless it can breathe water, and takes \d+ \((\d+d\d+)\) ([A-Z][a-z]+) damage/.exec(text)
    if (m) {
      return {
        ...base,
        inSpace: true,
        multiTarget: true,
        conditions: [],
        special: {
          kind: "engulf",
          escapeDc: Number(m[2]),
          ongoingDamage: [{ dice: m[3], type: m[4].toLowerCase() as DamageTypeId }],
          maxSize: m[1] as Size,
          grapple: true,
          suffocating: true,
        },
        summary: `DC ${save.dc} STR in space: ${base.damage[0]?.dice ?? "4d8+4"} bludgeoning + if ${m[1]} or smaller Grappled (DC ${m[2]}), Restrained, suffocating, ${m[3]} ${m[4].toLowerCase()}/turn`,
      }
    }
  }

  // 18. Invisible Stalker — Vortex
  if (/^Constitution Saving Throw: DC \d+, one (Large|Medium) or smaller creature in the stalker's space\./.test(text)) {
    const m = /one (Large|Medium) or smaller creature in the stalker's space\. Failure: \d+ \(\d+d\d+ \+ \d+\) Thunder damage, and the target has the Grappled condition \(escape DC (\d+)\)\. Until the grapple ends, the target can't cast spells with a Verbal component and takes \d+ \((\d+d\d+)\) ([A-Z][a-z]+) damage/.exec(text)
    if (m) {
      return {
        ...base,
        inSpace: true,
        range: 5,
        maxSize: m[1] as Size,
        conditions: [{ condition: "grappled", span: "lasting", lasts: "own", escapeDc: Number(m[2]) }],
        special: {
          kind: "engulf",
          escapeDc: Number(m[2]),
          ongoingDamage: [{ dice: m[3], type: m[4].toLowerCase() as DamageTypeId }],
          maxSize: m[1] as Size,
          grapple: true,
          noVerbal: true,
        },
        summary: `DC ${save.dc} CON (${m[1]} or smaller in space): Thunder damage + Grappled (DC ${m[2]}), no Verbal, ${m[3]} ${m[4].toLowerCase()}/turn`,
      }
    }
  }

  // 19. Djinni — Create Whirlwind (Concentration Cylinder zone)
  if (/^The djinni conjures a whirlwind at a point it can see within (\d+) feet\./.test(text)) {
    const r = /within (\d+) feet\. The whirlwind fills a (\d+)-foot-radius/.exec(text)
    const d = /takes \d+ \((\d+d\d+)\) ([A-Z][a-z]+) damage/.exec(text)
    if (r && d) {
      return {
        ...base,
        range: Number(r[1]),
        conditions: [{ condition: "restrained", span: "minute", lasts: "own" }],
        special: {
          kind: "whirlwind-zone",
          radius: Number(r[2]),
          ongoingDamage: { dice: d[1], type: d[2].toLowerCase() as DamageTypeId },
        },
        summary: `Concentration ${r[2]}-ft Cylinder within ${r[1]} ft: DC ${save.dc} STR or Restrained + ${d[1]} ${d[2].toLowerCase()}/turn (repeat save end of turn)`,
      }
    }
  }

  // 20. Destructible Restrainers (Ettercap Web Strand, Giant Spider Web, Erinyes Entangling Rope)
  const web = /^(Dexterity|Strength) Saving Throw: DC \d+, one (?:(Tiny|Small|Medium|Large|Huge|Gargantuan) or smaller )?creature the [a-z]+ can see within (\d+) feet\. Failure: (?:\d+ \(\d+d\d+(?: [+-] \d+)?\) [A-Z][a-z]+ damage, and )?the target has the Restrained condition until the (web|rope) is destroyed(?: \(AC (\d+); HP (\d+))?/i.exec(text)
  if (web) {
    return {
      ...base,
      range: Number(web[3]),
      ...(web[2] ? { maxSize: web[2] as Size } : {}),
      conditions: [{ condition: "restrained", span: "lasting", lasts: "own" }],
      special: {
        kind: "destructible-restrain",
        ac: web[5] ? Number(web[5]) : 20,
        hp: web[6] ? Number(web[6]) : 20,
        label: feature.name,
        ...(web[4].toLowerCase() === "rope" ? { exclusive: true as const } : {}),
      },
      summary: `DC ${save.dc} ${web[1]} within ${web[3]} ft: ${base.damage.length ? `${base.damage[0].dice} ${base.damage[0].type} + ` : ""}Restrained until ${web[4]} destroyed`,
    }
  }

  // 21. Aboleth — Consume Memories
  const mem = /^Intelligence Saving Throw: DC \d+, one creature within (\d+) feet that is Charmed or Grappled by the aboleth\./.exec(text)
  if (mem) {
    return {
      ...base,
      range: Number(mem[1]),
      conditions: [],
      special: { kind: "life-drain", charmedOrGrappled: true, memoriesAtZero: true },
      summary: `DC ${save.dc} INT (Charmed/Grappled within ${mem[1]} ft): ${base.damage[0]?.dice ?? "3d6"} psychic (half on success; steals memories at 0 HP)`,
    }
  }

  // 22. Succubus — Draining Kiss
  const kiss = /^Constitution Saving Throw: DC \d+, one creature Charmed by the succubus within (\d+) feet\./.exec(text)
  if (kiss) {
    return {
      ...base,
      range: Number(kiss[1]),
      conditions: [],
      special: { kind: "life-drain", charmedOnly: true },
      summary: `DC ${save.dc} CON (Charmed within ${kiss[1]} ft): ${base.damage[0]?.dice ?? "3d8"} psychic (half on success) and reduces HP maximum by damage taken`,
    }
  }

  // 23. Vampire / Vampire Spawn — Bite
  const vBite = /^Constitution Saving Throw: DC \d+, one creature within (\d+) feet that is willing or that has the Grappled, Incapacitated, or Restrained condition\./.exec(text)
  if (vBite) {
    return {
      ...base,
      range: Number(vBite[1]),
      conditions: [],
      special: { kind: "life-drain", healFromType: "necrotic", biteTargets: true },
      summary: `DC ${save.dc} CON (willing/Grappled/Incapacitated/Restrained within ${vBite[1]} ft): Piercing + Necrotic, reduces HP max & heals equal to Necrotic taken`,
    }
  }

  // 24. Wight — Life Drain
  const wight = /^Constitution Saving Throw: DC \d+, one creature within (\d+) feet\. Failure: \d+ \(\d+d\d+ \+ \d+\) Necrotic damage, and the target's Hit Point maximum decreases by an amount equal to the damage taken\./.exec(text)
  if (wight) {
    return {
      ...base,
      range: Number(wight[1]),
      conditions: [],
      special: { kind: "life-drain" },
      summary: `DC ${save.dc} CON within ${wight[1]} ft: ${base.damage[0]?.dice ?? "1d8 + 2"} necrotic and reduces HP maximum by damage taken`,
    }
  }

  // 25. HP-threshold actions (Sea Hag Death Glare, Solar Slaying Bow, Incubus Nightmare)
  const threshold = /^(Wisdom|Dexterity) Saving Throw: DC \d+, one (Frightened )?creature the [a-z]+ can see within (\d+) feet\. Failure: If the (?:target|creature) has (\d+) Hit Points or fewer, it (drops to 0 Hit Points|dies|has the Unconscious condition)/.exec(text)
  if (threshold) {
    const outcome = threshold[5] === "dies" ? "die" : threshold[5] === "drops to 0 Hit Points" ? "drop-to-zero" : "unconscious"
    const fallbackDamage = (feature.damage ?? [])
      .filter((p) => p.dice && p.type)
      .map((p) => ({ dice: p.dice!, type: p.type as DamageTypeId }))
    return {
      ...base,
      range: Number(threshold[3]),
      ...(threshold[2] ? { targetCondition: "frightened" as const } : {}),
      damage: fallbackDamage,
      conditions: [],
      special: {
        kind: "hp-threshold",
        threshold: Number(threshold[4]),
        outcome,
        fallbackDamage,
        ...(threshold[2] ? { requiresFrightened: true as const } : {}),
      },
      summary: `DC ${save.dc} ${threshold[1]} within ${threshold[3]} ft: if <= ${threshold[4]} HP -> ${outcome}, else ${fallbackDamage.map((d) => `${d.dice} ${d.type}`).join(" + ")}`,
    }
  }

  // 26. Will-o'-Wisp — Consume Life (Bonus Action)
  const consume = /^Constitution Saving Throw: DC \d+, one living creature the wisp can see within (\d+) feet that has 0 Hit Points\. Failure: The target dies, and the wisp regains \d+ \((\d+d\d+)\) Hit Points\.$/.exec(text)
  if (consume) {
    return {
      ...base,
      range: Number(consume[1]),
      damage: [],
      conditions: [],
      special: { kind: "consume-life", healDice: consume[2] },
      summary: `DC ${save.dc} CON (0-HP living creature within ${consume[1]} ft): target dies, wisp heals ${consume[2]} HP`,
    }
  }

  // 27. Lamia — Corrupting Touch
  const lamia = /^Wisdom Saving Throw: DC \d+, one creature the lamia can see within (\d+) feet\. Failure: \d+ \(\d+d\d+\) Psychic damage, and the target is cursed for 1 hour\. Until the curse ends, the target has the Charmed and Poisoned conditions\.$/.exec(text)
  if (lamia) {
    return {
      ...base,
      range: Number(lamia[1]),
      conditions: [
        { condition: "charmed", span: "lasting", lasts: "own" },
        { condition: "poisoned", span: "lasting", lasts: "own" },
      ],
      special: { kind: "corrupting-curse" },
      summary: `DC ${save.dc} WIS within ${lamia[1]} ft: ${base.damage[0]?.dice ?? "3d8"} psychic + cursed 1h (Charmed & Poisoned)`,
    }
  }

  // 28. Horned Devil — Infernal Tail
  const tail = /^Dexterity Saving Throw: DC \d+, one creature the devil can see within (\d+) feet\. Failure: \d+ \(\d+d\d+ \+ \d+\) Necrotic damage, and the target receives an infernal wound if it doesn't have one\. While wounded, the target loses \d+ \((\d+d\d+)\) Hit Points at the start of each of its turns\. The wound closes after 1 minute, after a spell restores Hit Points to the target, or after the target or a creature within 5 feet of it takes an action to stanch the wound, doing so by succeeding on a DC (\d+) Wisdom \(Medicine\) check\.$/.exec(text)
  if (tail) {
    return {
      ...base,
      range: Number(tail[1]),
      conditions: [],
      special: { kind: "infernal-tail", woundDice: tail[2], medicineDc: Number(tail[3]) },
      summary: `DC ${save.dc} DEX within ${tail[1]} ft: ${base.damage[0]?.dice ?? "1d8 + 6"} necrotic + infernal wound (${tail[2]} HP/turn, DC ${tail[3]} Medicine)`,
    }
  }

  // 29. Aboleth — Dominate Mind
  const dom = /^Wisdom Saving Throw: DC \d+, one creature the aboleth can see within (\d+) feet\. Failure: The target has the Charmed condition until the aboleth dies/.exec(text)
  if (dom) {
    return {
      ...base,
      range: Number(dom[1]),
      conditions: [{ condition: "charmed", span: "lasting", lasts: "own" }],
      special: { kind: "dominate-mind" },
      summary: `DC ${save.dc} WIS within ${dom[1]} ft: Charmed and controlled as ally (repeats save on damage)`,
    }
  }

  // 30. Ghost — Possession
  const poss = /^Charisma Saving Throw: DC \d+, one Humanoid the ghost can see within (\d+) feet\. Failure: The target is possessed by the ghost/.exec(text)
  if (poss) {
    return {
      ...base,
      range: Number(poss[1]),
      onlyTypes: ["humanoid"],
      conditions: [],
      special: { kind: "possession" },
      summary: `DC ${save.dc} CHA (Humanoid within ${poss[1]} ft): Ghost possesses target (Incapacitated, Ghost untargetable; Success: 24h immune)`,
    }
  }

  // 31. Harpy — Luring Song
  if (/^The harpy sings a magical melody, which lasts until the harpy's Concentration ends on it\. Wisdom Saving Throw: DC \d+, each Humanoid and Giant in a \d+-foot Emanation/.test(text)) {
    return {
      ...base,
      onlyTypes: ["humanoid", "giant"],
      conditions: [
        { condition: "charmed", span: "minute", lasts: "own" },
        { condition: "incapacitated", span: "minute", lasts: "own" },
      ],
      special: { kind: "luring-song" },
      summary: `Concentration DC ${save.dc} WIS 300-ft Emanation (Humanoid/Giant): Charmed & Incapacitated, moves toward harpy (repeats end of turn; Success: 24h immune)`,
    }
  }

  // 32. Rust Monster — Antennae
  const ant = /^The rust monster targets one nonmagical metal object—armor or a weapon—worn or carried by a creature within (\d+) feet of itself\. Dexterity Saving Throw: DC \d+, the creature with the object\./.exec(text)
  if (ant) {
    return {
      ...base,
      range: Number(ant[1]),
      damage: [],
      conditions: [],
      special: { kind: "rust-antennae" },
      summary: `DC ${save.dc} DEX within ${ant[1]} ft: corrodes worn metal armor (-1 AC) or metal weapon (-1 attack rolls)`,
    }
  }

  // 33. Sprite — Heart Sight
  const heart = /^Charisma Saving Throw: DC \d+, one creature within (\d+) feet the sprite can see \(Celestials, Fiends, and Undead automatically fail the save\)\. Failure: The sprite knows the target's emotions and alignment\.$/.exec(text)
  if (heart) {
    return {
      ...base,
      range: Number(heart[1]),
      requiresSight: true,
      damage: [],
      conditions: [],
      special: { kind: "heart-sight", autoFailTypes: ["celestial", "fiend", "undead"] },
      summary: `DC ${save.dc} CHA within ${heart[1]} ft (Celestials/Fiends/Undead auto-fail): reveals target's emotions and alignment`,
    }
  }

  // 34. Centaur Trooper — Trampling Charge (Bonus Action save)
  const trample = /^The centaur moves up to its Speed without provoking Opportunity Attacks and can move through the spaces of (Tiny|Small|Medium|Large|Huge|Gargantuan) or smaller creatures\. Each creature whose space the centaur enters is targeted once by the following effect\. Strength Saving Throw: DC \d+\. Failure: \d+ \(\d+d\d+ \+ \d+\) Bludgeoning damage, and the target has the Prone condition\.$/.exec(text)
  if (trample) {
    return {
      ...base,
      multiTarget: true,
      maxSize: trample[1] as Size,
      conditions: [{ condition: "prone", span: "turn", lasts: "own" }],
      special: { kind: "trampling-charge", maxSize: trample[1] as Size },
      summary: `Moves Speed w/o OA through ${trample[1]} or smaller creatures: DC ${save.dc} STR or ${base.damage[0]?.dice ?? "1d6 + 4"} bludgeoning + Prone`,
    }
  }

  return undefined
}

type Acting = Castee & { featureUses?: Record<string, number>; statBlock?: string; shape?: { form: string; hours: number }; position?: Point; turnEffects?: readonly TurnEffect[] }

/** Execute specialized BlockAction mechanics (Round 4: Roar sequence; Rounds 5-7: Swallow, Engulf, Threshold, Utility). */
export function executeSpecialBlockAction<T extends Acting>(args: {
  characters: readonly T[]
  actorId: string
  action: SpecialBlockAction
  targets: readonly string[]
  cover?: Record<string, "half" | "three-quarters">
  floor?: Floor
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
  difficulty?: DifficultyMode
}): Cast<T> & { problem?: string; name: string } {
  let characters = [...args.characters]
  const actor = characters.find((c) => c.id === args.actorId)
  if (!actor) return { characters, targets: [], saves: [], harm: [], conditions: [], facts: [], problem: "Actor not found.", name: args.action.name }
  const find = (id: string) => characters.find((c) => c.id === id) as T
  const put = (after: T) => {
    characters = characters.map((c) => (c.id === after.id ? after : c))
  }
  const { action } = args
  const saves: SaveRoll[] = []
  const harm: Harm[] = []
  const conditions: ConditionChange[] = []
  const facts: string[] = []

  // Sphinx of Valor Roar (3-stage sequence)
  if (action.special.kind === "roar-sequence") {
    const used = actor.featureUses?.[action.name] ?? 0
    if (used >= action.special.stages.length) {
      return { characters, targets: [], saves, harm, conditions, facts, problem: `${actor.name} has already used all 3 Roars until a Long Rest.`, name: action.name }
    }
    const stage = action.special.stages[used]!
    const stageDc = adjustSaveDcForDifficulty(stage.dc, actor, args.difficulty)
    const targets = [...new Set(args.targets)].filter((id) => {
      if (id === actor.id) return false
      const t = find(id)
      return !!t && !isDead(t) && areEnemies(actor, t)
    })
    const rolled = "damage" in stage ? rollDamage(stage.damage, args.roll) : undefined
    for (const id of targets) {
      const target = find(id)
      const thrown = rollSave({
        target,
        ability: stage.ability,
        dc: stageDc,
        d20: args.d20,
        roll: args.roll,
        characters,
        against: [stage.condition],
        stakes: { conditions: [stage.condition] },
      })
      saves.push(thrown)
      if (thrown.legendary) {
        const spent = withLegendaryResistanceSpent(target)
        put(spent)
        facts.push(legendaryResistanceWords(target.name, spent))
      }
      if (thrown.rescued) {
        put(withRescueSpent(find(thrown.rescued.by ?? id) ?? target, thrown.rescued))
        facts.push(rescueWords(target.name, thrown.rescued, thrown))
      }
      if (rolled) {
        const defenses = defensesOf(find(id))
        const raw = damageOnSave(find(id), { ability: stage.ability, success: thrown.success, half: true }, damageTaken(rolled, defenses)).amount
        const shielded = applySpellDamageReduction(find(id), [...new Set(rolled.parts.map((p) => p.type))], raw, args.roll)
        const struck = withDamage(shielded.target, shielded.amount, { rules: args.rules, types: typesTaken(rolled, defenses) })
        put(afterHarm(struck.character))
        harm.push({ target: id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: rolled.parts[0]?.sides, bonus: 0, type: rolled.parts[0]?.type, amount: shielded.amount })
        facts.push(`${target.name} ${thrown.success ? "SUCCEEDS on" : "FAILS"} the ${stage.ability.toUpperCase()} save against ${actor.name}'s Roar #${used + 1} (${thrown.total} vs DC ${stageDc}) and takes ${shielded.amount} ${rolled.parts[0]?.type ?? ""} damage.`)
      } else {
        facts.push(`${target.name} ${thrown.success ? "SUCCEEDS on" : "FAILS"} the ${stage.ability.toUpperCase()} save against ${actor.name}'s Roar #${used + 1} (${thrown.total} vs DC ${stageDc}).`)
      }
      if (!thrown.success && !find(id).dead) {
        const given = withCondition(find(id), { id: stage.condition, source: actor.id, span: "damage" in stage ? "turn" : "minute" }, { acted: !!find(id).isComplete, present: characters })
        if (given.given) {
          let next = afterHarm(given.character)
          if ("repeats" in stage && stage.repeats) {
            next = upsertTurnEffect(next, {
              id: encodeRepeatSave({ ability: stage.ability, dc: stageDc, conditions: [stage.condition], rounds: 10, damage: [], flags: "" }),
              by: actor.id,
              turns: 2,
            })
          }
          put(next)
          conditions.push({ target: id, condition: stage.condition })
          facts.push(`${target.name} is now ${conditionName(stage.condition)}.`)
        }
      }
    }
    const user = find(actor.id)
    put({ ...user, featureUses: { ...user.featureUses, [action.name]: used + 1 } })
    return { characters, targets, saves, harm, conditions, facts, name: action.name }
  }

  // Non-save Swallow (Giant Frog, Giant Toad)
  if (action.special.kind === "swallow") {
    const spec = action.special
    const currentSwallowed = swallowedBy(actor.id, characters)
    if (currentSwallowed.length >= spec.maxSwallowed) {
      return { characters, targets: [], saves, harm, conditions, facts, problem: `${actor.name} already has ${spec.maxSwallowed} creature(s) swallowed.`, name: action.name }
    }
    const targetId = args.targets.find((id) => {
      const t = find(id)
      return !!t && !isDead(t) && noLargerThan(t, spec.maxSize) && (t.conditions ?? []).some((c) => c.id === "grappled" && c.source === actor.id)
    })
    if (!targetId) {
      return { characters, targets: [], saves, harm, conditions, facts, problem: `${actor.name} has no eligible Grappled creature to swallow.`, name: action.name }
    }
    let victim = withoutCondition(find(targetId), "grappled").character
    if (spec.blinded) {
      victim = withCondition(victim, { id: "blinded", source: actor.id, span: "lasting" }, { acted: !!victim.isComplete, present: characters }).character
      conditions.push({ target: targetId, condition: "blinded" })
    }
    victim = withCondition(victim, { id: "restrained", source: actor.id, span: "lasting" }, { acted: !!victim.isComplete, present: characters }).character
    conditions.push({ target: targetId, condition: "restrained" })
    victim = upsertTurnEffect(victim, {
      id: encodeSwallowed({
        damage: spec.insideDamage,
        regurgDmg: spec.regurgDmg,
        regurgDc: spec.regurgDc,
        escapeFeet: spec.escapeFeet,
        blinded: spec.blinded,
        noTeleport: spec.noTeleport,
        disgorgeAfterOne: spec.disgorgeAfterOne,
      }),
      by: actor.id,
      turns: 2,
    })
    put(victim)
    facts.push(`${actor.name} swallows ${victim.name} (Blinded, Restrained, Total Cover against outside effects).`)
    return { characters, targets: [targetId], saves, harm, conditions, facts, name: action.name }
  }

  // Life Drain family (Consume Memories, Draining Kiss, Vampire/Spawn Bite, Wight Life Drain)
  if (action.special.kind === "life-drain" && action.ability && action.dc !== undefined) {
    const spec = action.special
    const targetId = args.targets.find((id) => {
      if (id === actor.id) return false
      const t = find(id)
      if (!t || isDead(t)) return false
      if (spec.charmedOrGrappled) return (t.conditions ?? []).some((c) => (c.id === "charmed" || c.id === "grappled") && c.source === actor.id)
      if (spec.charmedOnly) return (t.conditions ?? []).some((c) => c.id === "charmed" && c.source === actor.id)
      return true
    })
    if (!targetId) return { characters, targets: [], saves, harm, conditions, facts: [`${actor.name}'s ${action.name} has no eligible target.`], name: action.name }
    const target = find(targetId)
    const thrown = rollSave({
      target,
      ability: action.ability,
      dc: action.dc,
      d20: args.d20,
      roll: args.roll,
      characters,
      magical: false,
    })
    saves.push(thrown)
    if (thrown.legendary) {
      const spent = withLegendaryResistanceSpent(target)
      put(spent)
      facts.push(legendaryResistanceWords(target.name, spent))
    }
    if (thrown.rescued) {
      put(withRescueSpent(find(thrown.rescued.by ?? targetId) ?? target, thrown.rescued))
      facts.push(rescueWords(target.name, thrown.rescued, thrown))
    }
    if (thrown.success && !action.half) {
      facts.push(`${target.name} SUCCEEDS on the ${action.ability.toUpperCase()} save against ${actor.name}'s ${action.name} (${thrown.total} vs DC ${action.dc}) and takes no damage.`)
      return { characters, targets: [targetId], saves, harm, conditions, facts, name: action.name }
    }
    let totalTaken = 0
    let drainAmount = 0
    for (const part of action.damage) {
      const rolled = rollDamage([part], args.roll)
      const defenses = defensesOf(find(targetId))
      const raw = damageOnSave(find(targetId), { ability: action.ability, success: thrown.success, half: action.half }, damageTaken(rolled, defenses)).amount
      const shielded = applySpellDamageReduction(find(targetId), [part.type], raw, args.roll)
      const struck = withDamage(shielded.target, shielded.amount, { rules: args.rules, types: typesTaken(rolled, defenses) })
      put(afterHarm(struck.character))
      totalTaken += shielded.amount
      if (!spec.healFromType || part.type === spec.healFromType) drainAmount += shielded.amount
      harm.push({ target: targetId, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: rolled.parts[0]?.sides, bonus: rolled.parts[0]?.bonus ?? 0, type: part.type, amount: shielded.amount })
    }
    facts.push(`${target.name} ${thrown.success ? "SUCCEEDS on" : "FAILS"} the ${action.ability.toUpperCase()} save against ${actor.name}'s ${action.name} (${thrown.total} vs DC ${action.dc}) and takes ${totalTaken} damage.`)
    if (!spec.memoriesAtZero && drainAmount > 0) {
      const reduced = applyMaxHpReduction(find(targetId) as unknown as Parameters<typeof applyMaxHpReduction>[0], drainAmount, { by: actor.id, rules: args.rules })
      put(reduced.character as unknown as T)
      facts.push(`${target.name}'s Hit Point maximum decreases by ${drainAmount}${reduced.died ? " and they die" : ""}.`)
      if (spec.healFromType) {
        put(withHealing(find(actor.id), drainAmount))
        facts.push(`${actor.name} regains ${drainAmount} Hit Points.`)
      }
    } else if (spec.memoriesAtZero && (hitPointsOf(find(targetId))?.current ?? 1) === 0 && creatureTypeOf(find(targetId)) === "humanoid") {
      facts.push(`${actor.name} consumes ${target.name}'s memories.`)
    }
    if (action.recharge || action.uses) {
      const user = find(actor.id)
      put({ ...user, featureUses: { ...user.featureUses, [action.name]: (user.featureUses?.[action.name] ?? 0) + 1 } })
    }
    return { characters, targets: [targetId], saves, harm, conditions, facts, name: action.name }
  }

  // HP-threshold actions (Sea Hag Death Glare, Solar Slaying Bow, Incubus Nightmare)
  if (action.special.kind === "hp-threshold" && action.ability && action.dc !== undefined) {
    const spec = action.special
    const targetId = args.targets.find((id) => {
      if (id === actor.id) return false
      const t = find(id)
      if (!t || isDead(t)) return false
      if (spec.requiresFrightened && !hasCondition(t, "frightened")) return false
      return true
    })
    if (!targetId) return { characters, targets: [], saves, harm, conditions, facts: [`${actor.name}'s ${action.name} has no eligible target.`], name: action.name }
    const target = find(targetId)
    const thrown = rollSave({ target, ability: action.ability, dc: action.dc, d20: args.d20, roll: args.roll, characters, magical: false })
    saves.push(thrown)
    if (thrown.success) {
      facts.push(`${target.name} SUCCEEDS on the ${action.ability.toUpperCase()} save against ${actor.name}'s ${action.name} (${thrown.total} vs DC ${action.dc}).`)
    } else {
      const hp = hitPointsOf(target)?.current ?? 999
      if (hp <= spec.threshold) {
        if (spec.outcome === "die") {
          put(killed(target, args.rules))
          facts.push(`${target.name} FAILS the save (${thrown.total} vs DC ${action.dc}) with ${hp} HP (<= ${spec.threshold}) and dies outright.`)
        } else if (spec.outcome === "drop-to-zero") {
          const dropped = withDamage(target, hp, { rules: args.rules })
          put(afterHarm(dropped.character))
          facts.push(`${target.name} FAILS the save (${thrown.total} vs DC ${action.dc}) with ${hp} HP (<= ${spec.threshold}) and drops to 0 Hit Points.`)
        } else {
          const given = withCondition(target, { id: "unconscious", source: actor.id, span: "lasting" }, { acted: !!target.isComplete, present: characters })
          if (given.given) {
            put(upsertTurnEffect(afterHarm(given.character), { id: "break-on-damage:unconscious", by: actor.id, turns: 2 }))
            conditions.push({ target: targetId, condition: "unconscious" })
          }
          facts.push(`${target.name} FAILS the save (${thrown.total} vs DC ${action.dc}) with ${hp} HP (<= ${spec.threshold}) and falls Unconscious for 1 hour (ends on damage or wake).`)
        }
      } else {
        const rolled = rollDamage(spec.fallbackDamage, args.roll)
        const defenses = defensesOf(target)
        const amount = damageTaken(rolled, defenses)
        const struck = withDamage(target, amount, { rules: args.rules, types: typesTaken(rolled, defenses) })
        put(afterHarm(struck.character))
        harm.push({ target: targetId, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: rolled.parts[0]?.sides, bonus: 0, type: rolled.parts[0]?.type, amount })
        facts.push(`${target.name} FAILS the save (${thrown.total} vs DC ${action.dc}) and takes ${amount} ${spec.fallbackDamage.map((p) => p.type).join("/")} damage.`)
      }
    }
    if (action.recharge || action.uses) {
      const user = find(actor.id)
      put({ ...user, featureUses: { ...user.featureUses, [action.name]: (user.featureUses?.[action.name] ?? 0) + 1 } })
    }
    return { characters, targets: [targetId], saves, harm, conditions, facts, name: action.name }
  }

  // Will-o'-Wisp — Consume Life
  if (action.special.kind === "consume-life" && action.ability && action.dc !== undefined) {
    const targetId = args.targets.find((id) => {
      const t = find(id)
      return !!t && !isDead(t) && (hitPointsOf(t)?.current ?? 1) === 0
    })
    if (!targetId) return { characters, targets: [], saves, harm, conditions, facts: [`${actor.name}'s ${action.name} has no 0-HP living target.`], name: action.name }
    const target = find(targetId)
    const thrown = rollSave({ target, ability: action.ability, dc: action.dc, d20: args.d20, roll: args.roll, characters, magical: false })
    saves.push(thrown)
    if (thrown.success) {
      facts.push(`${target.name} SUCCEEDS on the DC ${action.dc} Constitution save (${thrown.total}) and survives ${actor.name}'s Consume Life.`)
    } else {
      put(killed(target, args.rules))
      const heal = rollDamage([{ dice: action.special.healDice, type: "necrotic" }], args.roll).total
      put(withHealing(find(actor.id), heal))
      facts.push(`${target.name} FAILS the DC ${action.dc} Constitution save (${thrown.total}) and dies; ${actor.name} regains ${heal} Hit Points.`)
    }
    return { characters, targets: [targetId], saves, harm, conditions, facts, name: action.name }
  }

  // Ghost — Possession
  if (action.special.kind === "possession" && action.ability && action.dc !== undefined) {
    const targetId = args.targets.find((id) => {
      const t = find(id)
      return !!t && !isDead(t) && creatureTypeOf(t) === "humanoid" && !hasImmune24h(t, actor.id, "possession")
    })
    if (!targetId) return { characters, targets: [], saves, harm, conditions, facts: [`${actor.name}'s Possession has no eligible Humanoid target.`], name: action.name }
    const target = find(targetId)
    const thrown = rollSave({ target, ability: action.ability, dc: action.dc, d20: args.d20, roll: args.roll, characters, magical: false })
    saves.push(thrown)
    if (thrown.success) {
      put(withImmune24h(target, actor.id, "possession"))
      facts.push(`${target.name} SUCCEEDS on the DC ${action.dc} Charisma save (${thrown.total}) and is immune to ${actor.name}'s Possession for 24 hours.`)
    } else {
      const inc = withCondition(target, { id: "incapacitated", source: actor.id, span: "lasting" }, { acted: !!target.isComplete, present: characters })
      let possessed = upsertTurnEffect(afterHarm(inc.character), { id: "possessed", by: actor.id, turns: 2 })
      possessed = { ...possessed, master: { id: actor.id, spell: "possession", side: sideOf(actor) } } as T
      put(possessed)
      let ghost = upsertTurnEffect(find(actor.id), { id: `possessing:${targetId}`, by: actor.id, turns: 2 })
      ghost = withSpellEffect(ghost as unknown as Parameters<typeof withSpellEffect>[0], { spell: "possession", by: actor.id, away: true }) as unknown as T
      put(ghost)
      conditions.push({ target: targetId, condition: "incapacitated" })
      facts.push(`${target.name} FAILS the DC ${action.dc} Charisma save (${thrown.total}) and is possessed by ${actor.name} (Incapacitated; ${actor.name} vanishes inside the body).`)
    }
    if (action.recharge || action.uses) {
      const user = find(actor.id)
      put({ ...user, featureUses: { ...user.featureUses, [action.name]: (user.featureUses?.[action.name] ?? 0) + 1 } })
    }
    return { characters, targets: [targetId], saves, harm, conditions, facts, name: action.name }
  }

  // Darkmantle — Darkness Aura
  if (action.special.kind === "darkness-aura") {
    const nextChars = withConcentration(characters as unknown as Parameters<typeof withConcentration>[0], actor.id, "darkness") as unknown as T[]
    characters = nextChars
    let dm = upsertTurnEffect(find(actor.id), { id: `darkness-aura:${action.special.radius}`, by: actor.id, turns: 2 })
    dm = withSpellEffect(dm as unknown as Parameters<typeof withSpellEffect>[0], {
      spell: "darkness",
      by: actor.id,
      ...(actor.position ? { at: { x: actor.position.x, y: actor.position.y } } : {}),
    }) as unknown as T
    put(dm)
    if (action.uses) {
      const user = find(actor.id)
      put({ ...user, featureUses: { ...user.featureUses, [action.name]: (user.featureUses?.[action.name] ?? 0) + 1 } })
    }
    facts.push(`${actor.name} emits magical Darkness in a ${action.special.radius}-foot Emanation (Concentration).`)
    return { characters, targets: [], saves, harm, conditions, facts, name: action.name }
  }

  // Shape-Shift (Imp, Oni, Quasit, and Bonus Action shape-shifters)
  if (action.special.kind === "shape-shift") {
    const current = find(actor.id)
    const already = current.turnEffects?.find((e) => e.id.startsWith("shape-shift:"))
    if (already) {
      put(removeTurnEffects(current, (e) => e.id.startsWith("shape-shift:")))
      facts.push(`${actor.name} returns to its true form.`)
    } else {
      const form = action.special.forms[0] ?? "alternate"
      put(upsertTurnEffect(current, { id: `shape-shift:${form}:same`, by: actor.id, turns: 2 }, (e) => e.id.startsWith("shape-shift:")))
      facts.push(`${actor.name} shape-shifts into ${form} form.`)
    }
    return { characters, targets: [], saves, harm, conditions, facts, name: action.name }
  }

  // Nalfeshnee — Teleport
  if (action.special.kind === "teleport") {
    facts.push(`${actor.name} teleports up to ${action.special.feet} feet to an unoccupied space it can see.`)
    return { characters, targets: [], saves, harm, conditions, facts, name: action.name }
  }

  // Nightmare — Ethereal Stride
  if (action.special.kind === "ethereal-stride") {
    const toggle = (c: T): T => {
      const onEthereal = c.turnEffects?.some((e) => e.id === "ethereal")
      return onEthereal
        ? removeTurnEffects(c, (e) => e.id === "ethereal")
        : upsertTurnEffect(c, { id: "ethereal", by: actor.id, turns: 2 })
    }
    const entering = !find(actor.id).turnEffects?.some((e) => e.id === "ethereal")
    const riders = args.targets.filter((id) => id !== actor.id && find(id) && !isDead(find(id))).slice(0, action.special.allies)
    put(toggle(find(actor.id)))
    for (const id of riders) put(toggle(find(id)))
    facts.push(`${actor.name}${riders.length ? ` and ${riders.length} willing ally/allies` : ""} ${entering ? "enter the Ethereal Plane" : "return to the Material Plane"}.`)
    return { characters, targets: [actor.id, ...riders], saves, harm, conditions, facts, name: action.name }
  }

  // Roper — Reel
  if (action.special.kind === "reel") {
    const spec = action.special
    const pulled: string[] = []
    for (const c of characters) {
      if (c.id === actor.id || isDead(c)) continue
      const match = (c.conditions ?? []).some((cond) => cond.id === spec.requires && cond.source === actor.id)
      if (!match) continue
      pulled.push(c.id)
      if (actor.position && c.position) {
        const nextPos = moveToward(c.position, actor.position, spec.feet, 5)
        put({ ...c, position: nextPos.at })
      }
      facts.push(`${actor.name} reels ${c.name} up to ${spec.feet} feet straight toward itself.`)
    }
    if (!pulled.length) facts.push(`${actor.name} has no bound creatures to reel in.`)
    return { characters, targets: pulled, saves, harm, conditions, facts, name: action.name }
  }

  // Rust Monster — Antennae
  if (action.special.kind === "rust-antennae" && action.ability && action.dc !== undefined) {
    const targetId = args.targets.find((id) => id !== actor.id && find(id) && !isDead(find(id)))
    if (!targetId) return { characters, targets: [], saves, harm, conditions, facts: [`${actor.name}'s Antennae has no target.`], name: action.name }
    const target = find(targetId)
    const thrown = rollSave({ target, ability: action.ability, dc: action.dc, d20: args.d20, roll: args.roll, characters, magical: false })
    saves.push(thrown)
    if (thrown.success) {
      facts.push(`${target.name} SUCCEEDS on the DC ${action.dc} Dexterity save (${thrown.total}) and keeps their gear clear of ${actor.name}'s antennae.`)
    } else {
      const existing = target.turnEffects?.find((e) => e.id.startsWith("rust-ac:"))
      const prev = existing ? Number(existing.id.slice("rust-ac:".length)) : 0
      const nextPen = (Number.isFinite(prev) ? prev : 0) - 1
      put(upsertTurnEffect(target, { id: `rust-ac:${nextPen}`, by: actor.id, turns: 2 }, (e) => e.id.startsWith("rust-ac:")))
      facts.push(`${target.name} FAILS the DC ${action.dc} Dexterity save (${thrown.total}); their nonmagical metal armor takes a cumulative ${nextPen} penalty to AC.`)
    }
    return { characters, targets: [targetId], saves, harm, conditions, facts, name: action.name }
  }

  // Rust Monster — Destroy Metal
  if (action.special.kind === "destroy-metal") {
    facts.push(`${actor.name} touches a nonmagical metal object within ${action.special.range} feet and corrodes a 1-foot Cube of it to rust.`)
    return { characters, targets: [], saves, harm, conditions, facts, name: action.name }
  }

  // Seahorse — Bubble Dash
  if (action.special.kind === "bubble-dash") {
    facts.push(`${actor.name} dashes underwater up to ${action.special.halfSpeed ? "half " : ""}its Swim Speed without provoking Opportunity Attacks.`)
    return { characters, targets: [], saves, harm, conditions, facts, name: action.name }
  }

  // Sprite — Heart Sight
  if (action.special.kind === "heart-sight" && action.ability && action.dc !== undefined) {
    const targetId = args.targets.find((id) => id !== actor.id && find(id) && !isDead(find(id)))
    if (!targetId) return { characters, targets: [], saves, harm, conditions, facts: [`${actor.name}'s Heart Sight has no target.`], name: action.name }
    const target = find(targetId)
    const autoFail = action.special.autoFailTypes.includes(creatureTypeOf(target))
    const thrown = autoFail
      ? ({ target: target.id, ability: action.ability, dc: action.dc, dice: [1], natural: 1, total: 1, mode: "normal", success: false } as SaveRoll)
      : rollSave({ target, ability: action.ability, dc: action.dc, d20: args.d20, roll: args.roll, characters, magical: true as never })
    saves.push(thrown)
    facts.push(
      thrown.success
        ? `${target.name} SUCCEEDS on the DC ${action.dc} Charisma save (${thrown.total}) and conceals its heart from ${actor.name}.`
        : `${target.name} ${autoFail ? "automatically FAILS" : `FAILS (${thrown.total} vs DC ${action.dc})`} against ${actor.name}'s Heart Sight; ${actor.name} senses ${target.name}'s current emotions and alignment.`
    )
    return { characters, targets: [targetId], saves, harm, conditions, facts, name: action.name }
  }

  // Treant — Animate Trees
  if (action.special.kind === "animate-trees") {
    const count = action.special.maxCount
    const existingCount = characters.filter((c) => c.id.startsWith(`${actor.id}-tree-`)).length
    const spawned: T[] = []
    for (let i = 0; i < count; i++) {
      const treeId = `${actor.id}-tree-${existingCount + i + 1}`
      spawned.push({
        id: treeId,
        name: `Animated Tree ${existingCount + i + 1}`,
        type: "npc",
        statBlock: "treant",
        hitPoints: 138,
        side: sideOf(actor),
        master: { id: actor.id, spell: "animate-trees", side: sideOf(actor), summoned: true },
        ...(actor.position ? { position: { x: actor.position.x + (i + 1) * 10, y: actor.position.y } } : {}),
      } as unknown as T)
    }
    characters = [...characters, ...spawned]
    const user = find(actor.id)
    put({ ...user, featureUses: { ...user.featureUses, [action.name]: (user.featureUses?.[action.name] ?? 0) + 1 } })
    facts.push(`${actor.name} animates ${count} trees within ${action.special.range} feet to fight beside it.`)
    return { characters, targets: spawned.map((s) => s.id), saves, harm, conditions, facts, name: action.name }
  }

  // Wraith — Create Specter
  if (action.special.kind === "create-specter") {
    const controlled = characters.filter((c) => (c as { master?: { id: string; spell: string } }).master?.id === actor.id && (c as { master?: { spell: string } }).master?.spell === "create-specter").length
    if (controlled >= action.special.maxCount) {
      return { characters, targets: [], saves, harm, conditions, facts, problem: `${actor.name} already controls ${action.special.maxCount} specters.`, name: action.name }
    }
    const corpseId = args.targets.find((id) => {
      const t = find(id)
      return !!t && isDead(t) && creatureTypeOf(t) === "humanoid"
    })
    const specterId = `${actor.id}-specter-${controlled + 1}`
    const corpse = corpseId ? find(corpseId) : undefined
    const specter = {
      id: specterId,
      name: corpse ? `Specter of ${corpse.name}` : `Specter ${controlled + 1}`,
      type: "npc",
      statBlock: "specter",
      hitPoints: 22,
      side: sideOf(actor),
      master: { id: actor.id, spell: "create-specter", side: sideOf(actor), summoned: true },
      ...(corpse?.position ? { position: corpse.position } : actor.position ? { position: { x: actor.position.x + 5, y: actor.position.y } } : {}),
    } as unknown as T
    characters = [...characters, specter]
    facts.push(`${actor.name} raises ${corpse ? `${corpse.name}'s spirit` : "a fallen Humanoid's spirit"} as a Specter under its control.`)
    return { characters, targets: [specterId], saves, harm, conditions, facts, name: action.name }
  }

  return { characters, targets: [], saves, harm, conditions, facts, name: action.name }
}

/**
 * Post-save rider application for Round 4 `BlockSpecial` effects that run inside `useBlockAction`'s standard save loop.
 */
export function applySpecialSaveOutcome<T extends Acting>(args: {
  actor: T
  target: T
  action: { id: string; name: string; ability?: AbilityId; dc?: number; special?: BlockSpecial }
  thrown: SaveRoll
  put: (after: T) => void
  facts: string[]
  conditions: ConditionChange[]
  present: readonly T[]
}): void {
  const { actor, target, action, thrown, put, facts, conditions, present } = args
  const special = action.special
  if (!special) return

  if (thrown.success) {
    if (special.kind === "immune-24h") {
      put(withImmune24h(target, actor.id, special.slug))
      facts.push(`${target.name} is immune to ${actor.name}'s ${action.name} for 24 hours.`)
    } else if (special.kind === "luring-song") {
      put(withImmune24h(target, actor.id, "luring-song"))
      facts.push(`${target.name} is immune to ${actor.name}'s Luring Song for 24 hours.`)
    } else if (special.kind === "engulf" && special.successStepAway) {
      if (!target.dead && actor.position && target.position) {
        put({ ...target, position: shovedTo(undefined, present, target.position, actor.position, special.successStepAway) })
      }
      facts.push(`${target.name} moves ${special.successStepAway} feet out of ${actor.name}'s path.`)
    }
    return
  }

  if (target.dead) return

  if (special.kind === "two-stage" && action.ability && action.dc !== undefined) {
    put(
      upsertTurnEffect(target, {
        id: encodeStage2({
          ability: action.ability,
          dc: action.dc,
          finalCondition: special.stage2,
          stage1Condition: special.stage1,
          flags: special.flags,
        }),
        by: actor.id,
        turns: 2,
      })
    )
    facts.push(`${target.name} must repeat the save at the end of its next turn or become ${conditionName(special.stage2)}.`)
  } else if (special.kind === "repeat-save" && action.ability && action.dc !== undefined) {
    put(
      upsertTurnEffect(target, {
        id: encodeRepeatSave({
          ability: action.ability,
          dc: action.dc,
          conditions: special.conditions,
          rounds: special.rounds,
          damage: special.ongoingDamage ? [special.ongoingDamage] : [],
          flags: special.endsOnDamage ? "D" : "",
        }),
        by: actor.id,
        turns: 2,
      })
    )
  } else if (special.kind === "immune-24h" && special.endsOnDamage) {
    put(upsertTurnEffect(target, { id: "break-on-damage:frightened", by: actor.id, turns: 2 }))
  } else if (special.kind === "slowing-breath") {
    put(upsertTurnEffect(target, { id: "slowing-breath", by: actor.id, turns: 2 }))
    facts.push(`${target.name} cannot take Reactions, its Speed is halved, and it can take either an Action or Bonus Action (not both) until the end of its next turn.`)
  } else if (special.kind === "weakening-breath" && action.ability && action.dc !== undefined) {
    let next = upsertTurnEffect(target, { id: `weakening-breath:${special.dieSides}`, by: actor.id, turns: 2 }, (e) => e.id.startsWith("weakening-breath:"))
    next = upsertTurnEffect(next, {
      id: encodeRepeatSave({ ability: action.ability, dc: action.dc, conditions: [], rounds: 10, damage: [], flags: "W" }),
      by: actor.id,
      turns: 2,
    })
    put(next)
    facts.push(`${target.name} has Disadvantage on Strength-based D20 Tests and subtracts 1d${special.dieSides} from its damage rolls (repeats save at end of each turn).`)
  } else if (special.kind === "fetid-cloud") {
    put(upsertTurnEffect(target, { id: "fetid-cloud", by: actor.id, turns: 2 }))
    facts.push(`While Poisoned, ${target.name} cannot take Reactions and can take only an Action or Bonus Action on its turn.`)
  } else if (special.kind === "steam-breath" && special.speedMinus) {
    put(upsertTurnEffect(target, { id: `speed-minus:${special.speedMinus}`, by: actor.id, turns: 2 }))
    facts.push(`${target.name}'s Speed decreases by ${special.speedMinus} feet until the end of ${actor.name}'s next turn.`)
  } else if (special.kind === "cacophony") {
    put(upsertTurnEffect(target, { id: "cacophony", by: actor.id, turns: 2 }))
    facts.push(`While Deafened, ${target.name} has Disadvantage on ability checks and attack rolls.`)
  } else if (special.kind === "margin-unconscious" && action.dc !== undefined && thrown.total <= action.dc - special.margin) {
    const given = withCondition(target, { id: special.condition, source: actor.id, span: "lasting" }, { acted: !!target.isComplete, present })
    if (given.given) {
      const next = upsertTurnEffect(afterHarm(given.character), { id: `break-on-damage:${special.condition}`, by: actor.id, turns: 2 })
      put(next)
      conditions.push({ target: target.id, condition: special.condition })
      facts.push(`${target.name} failed by ${special.margin} or more and falls ${conditionName(special.condition)} (ends on damage or wake action).`)
    }
  } else if (special.kind === "swallow") {
    if (swallowedBy(actor.id, present).length >= special.maxSwallowed) return
    if (!noLargerThan(target, special.maxSize)) return
    let victim = withoutCondition(target, "grappled").character
    if (special.blinded) {
      victim = withCondition(victim, { id: "blinded", source: actor.id, span: "lasting" }, { acted: !!victim.isComplete, present }).character
      conditions.push({ target: victim.id, condition: "blinded" })
    }
    victim = withCondition(victim, { id: "restrained", source: actor.id, span: "lasting" }, { acted: !!victim.isComplete, present }).character
    conditions.push({ target: victim.id, condition: "restrained" })
    victim = upsertTurnEffect(victim, {
      id: encodeSwallowed({
        damage: special.insideDamage,
        regurgDmg: special.regurgDmg,
        regurgDc: special.regurgDc,
        escapeFeet: special.escapeFeet,
        blinded: special.blinded,
        noTeleport: special.noTeleport,
        disgorgeAfterOne: special.disgorgeAfterOne,
      }),
      by: actor.id,
      turns: 2,
    })
    put(victim)
    facts.push(`${actor.name} swallows ${victim.name} (${special.blinded ? "Blinded, " : ""}Restrained, Total Cover${special.noTeleport ? ", cannot teleport" : ""}).`)
  } else if (special.kind === "engulf") {
    if (special.maxSize && !noLargerThan(target, special.maxSize)) return
    let victim = target
    if (special.grapple) {
      const g = withCondition(victim, { id: "grappled", source: actor.id, span: "lasting", attack: action.id }, { acted: !!victim.isComplete, present })
      victim = g.character
      if (g.given) conditions.push({ target: victim.id, condition: "grappled" })
    }
    const r = withCondition(victim, { id: "restrained", source: actor.id, span: "lasting" }, { acted: !!victim.isComplete, present })
    victim = r.character
    if (r.given) conditions.push({ target: victim.id, condition: "restrained" })
    if (special.blinded) {
      const b = withCondition(victim, { id: "blinded", source: actor.id, span: "lasting" }, { acted: !!victim.isComplete, present })
      victim = b.character
      if (b.given) conditions.push({ target: victim.id, condition: "blinded" })
    }
    victim = upsertTurnEffect(victim, {
      id: encodeEngulfed({
        damage: special.ongoingDamage,
        escapeDc: special.escapeDc,
        noVerbal: !!special.noVerbal,
        suffocating: !!special.suffocating,
        blinded: !!special.blinded,
      }),
      by: actor.id,
      turns: 2,
    })
    put(victim)
    facts.push(`${victim.name} is engulfed by ${actor.name} (escape DC ${special.escapeDc}).`)
  } else if (special.kind === "whirlwind-zone" && action.ability && action.dc !== undefined) {
    put(
      upsertTurnEffect(target, {
        id: encodeRepeatSave({
          ability: action.ability,
          dc: action.dc,
          conditions: ["restrained"],
          rounds: 10,
          damage: [special.ongoingDamage],
          flags: "",
        }),
        by: actor.id,
        turns: 2,
      })
    )
    facts.push(`${target.name} is swept into ${actor.name}'s whirlwind (Restrained, ${special.ongoingDamage.dice} ${special.ongoingDamage.type}/turn).`)
  } else if (special.kind === "destructible-restrain") {
    if (special.exclusive) {
      for (const other of present) {
        if (other.id !== target.id && other.turnEffects?.some((e) => e.id.startsWith("destructible-restrain:") && e.by === actor.id)) {
          const freed = withoutCondition(removeTurnEffects(other, (e) => e.id.startsWith("destructible-restrain:") && e.by === actor.id), "restrained").character
          put(freed)
        }
      }
    }
    put(upsertTurnEffect(target, { id: `destructible-restrain:${special.ac}:${special.hp}:${special.label}`, by: actor.id, turns: 2 }))
    facts.push(`${target.name} is Restrained by ${actor.name}'s ${special.label} (AC ${special.ac}, HP ${special.hp}).`)
  } else if (special.kind === "infernal-tail") {
    if (!infernalWoundOf(target)) {
      put(upsertTurnEffect(target, { id: `infernal-wound:${special.woundDice}:${special.medicineDc}:10`, by: actor.id, turns: 2 }, (e) => e.id.startsWith("infernal-wound:")))
      facts.push(`${target.name} receives an infernal wound (${special.woundDice} HP lost each turn; DC ${special.medicineDc} Medicine or spell healing closes it).`)
    }
  } else if (special.kind === "dominate-mind") {
    put({ ...target, master: { id: actor.id, spell: "dominate-mind", side: sideOf(actor) } } as T)
    facts.push(`${target.name} falls under ${actor.name}'s telepathic control (repeats save when damaged).`)
  } else if (special.kind === "luring-song" && action.ability && action.dc !== undefined) {
    put(
      upsertTurnEffect(target, {
        id: encodeRepeatSave({ ability: action.ability, dc: action.dc, conditions: ["charmed", "incapacitated"], rounds: 10, damage: [], flags: "" }),
        by: actor.id,
        turns: 2,
      })
    )
    facts.push(`${target.name} is captivated by ${actor.name}'s Luring Song and must move toward it (repeats save at end of each turn).`)
  }
}
