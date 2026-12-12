import { type AbilityId, type ConditionId, type DamageTypeId, damageTypeIds } from "@d20/srd"
import { equipmentById } from "@d20/srd/equipment"
import { z } from "zod"
import { hasFled, isDead, isIncapacitated } from "../../utils/turn-actors"
import { defensesOf, parseDice, resolveAttack, rollDamage, type Target, UNARMED_STRIKE } from "../attack"
import { resolveCheck, type Roller } from "../check"
import { type ClassRules, type Featured, type HitRider, type SaveRule, withTurnEffect } from "../class-rules"
import { isRaging, usesStrength } from "../classes/barbarian"
import { focusSaveDc, isMonkAttack, martialArtsDie } from "../classes/monk"
import { sneakDice } from "../classes/rogue"
import { CONDITION_SPANS } from "../condition-entry"
import { withCondition } from "../conditions"
import { afterHarm, withDamage, withHealing } from "../death"
import { deriveSheet } from "../derive"
import { hasFeature, usedThisTurn, usesLeft, withFeatureUsed } from "../feature-rules"
import type { Harm } from "../harm"
import { hitPointsOf } from "../hit-points"
import { withLegendaryResistanceSpent } from "../legendary-resistance"
import { classLevelOf } from "../multiclass"
import { canReact, withReaction } from "../reactions"
import { failureCosts, saveCheck, withRescueSpent, withSaveAnswered } from "../save-rules"
import type { Sheet } from "../sheet"
import { areEnemies, sameSide } from "../sides"
import { feetBetween } from "../space"
import { withSpellEffect } from "../spell-effects"
import { type Castee, rollSave } from "../spells"
import type { SpellEffect, TurnEffect } from "../turn-effect"

/**
 * Deterministic L3–L20 mechanics for the 8 martial house subclasses:
 * - Barbarian: Path of the Ironbound, Path of the Stormheart
 * - Fighter: Tactician, Runeblade
 * - Monk: Way of Shadowstep, Way of Elemental Flow
 * - Rogue: Duelist, Shadowcaster
 */

// ── Feature IDs ──────────────────────────────────────────────────────────────
const IRON_HIDE = "path-of-the-ironbound-iron-hide"
const UNYIELDING_FRAME = "path-of-the-ironbound-unyielding-frame"
const BULWARK_INTERCEPT = "path-of-the-ironbound-bulwark-intercept"
const JUGGERNAUT = "path-of-the-ironbound-juggernaut-endurance"

const TEMPEST_AURA = "path-of-the-stormheart-tempest-aura"
const GALE_STRIDE = "path-of-the-stormheart-gale-stride"
const THUNDERCLAP = "path-of-the-stormheart-thunderclap-strike"
const WRATH_SQUALL = "path-of-the-stormheart-wrath-of-the-squall"

const BATTLE_DICE = "tactician-battle-dice"
const KEEN_ASSESSMENT = "tactician-keen-assessment"
const IMPROVED_BATTLE_DICE = "tactician-improved-battle-dice"
const RELENTLESS_TACTICIAN = "tactician-relentless-tactician"
const MASTER_STRATEGIST = "tactician-master-strategist"

const ETCHED_ARMAMENT = "runeblade-etched-armament"
const WARDING_GLYPH = "runeblade-warding-glyph"
const RUNIC_RUPTURE = "runeblade-runic-rupture"
const SOVEREIGN_SIGIL = "runeblade-sovereign-sigil"

const MONK_FOCUS = "monk-monks-focus"
const DUSK_ARTS = "way-of-shadowstep-dusk-arts"
const UMBRAL_LEAP = "way-of-shadowstep-umbral-leap"
const PHANTOM_STRIKE = "way-of-shadowstep-phantom-strike"
const ECLIPSE_MASTERY = "way-of-shadowstep-eclipse-mastery"

const ELEMENTAL_ATTUNEMENT = "way-of-elemental-flow-elemental-attunement"
const TEMPEST_BURST = "way-of-elemental-flow-tempest-burst"
const STRIDE_ELEMENTS = "way-of-elemental-flow-stride-of-the-elements"
const PRIMAL_CONVERGENCE = "way-of-elemental-flow-primal-convergence"

const FOOTWORK_PANACHE = "duelist-footwork-and-panache"
const CHARMING_FEINT = "duelist-charming-feint"
const ELEGANT_MANEUVER = "duelist-elegant-maneuver"
const MASTER_DUELIST = "duelist-master-duelist"

const VEIL_OF_TRICKS = "shadowcaster-veil-of-tricks"
const ARCANE_AMBUSH = "shadowcaster-arcane-ambush"
const MIRROR_STEP = "shadowcaster-mirror-step"
const SPELL_SIPHON = "shadowcaster-spell-siphon"

// ── Shared helpers ───────────────────────────────────────────────────────────
const ALL_EXCEPT_PSYCHIC: readonly DamageTypeId[] = damageTypeIds.filter((t) => t !== "psychic")
const ELEMENTAL_TYPES: readonly DamageTypeId[] = ["cold", "fire", "lightning", "thunder"]

const modOf = (character: Roller, ability: AbilityId): number => (character.sheet ? deriveSheet(character.sheet).abilityModifiers[ability] : 0)
const pbOf = (character: Roller): number => (character.sheet ? deriveSheet(character.sheet).proficiencyBonus : 2)
const saveDc = (character: Roller, ability: AbilityId): number => 8 + pbOf(character) + modOf(character, ability)

const addTurnEffect = <T extends object>(character: T, id: string, by: string): T =>
  withTurnEffect(character as T & { turnEffects?: readonly TurnEffect[] }, id, by) as T

const withTempHp = <T extends { tempHitPoints?: number }>(character: T, amount: number): T => ({
  ...character,
  tempHitPoints: Math.max(character.tempHitPoints ?? 0, Math.max(0, amount)),
})

const hasLasting = (character: { id?: string; spellEffects?: readonly SpellEffect[] }, key: string): boolean =>
  !!character.spellEffects?.some((e) => e.spell === key && (!character.id || e.by === character.id))

function damageShare(target: Roller | undefined, type: DamageTypeId): number {
  if (!target) return 1
  const d = defensesOf(target)
  if (d.immunities?.includes(type)) return 0
  return (d.resistances?.includes(type) ? 0.5 : 1) * (d.vulnerabilities?.includes(type) ? 2 : 1)
}

function bestDamageType(target: Roller | undefined, types: readonly DamageTypeId[]): DamageTypeId {
  return types.reduce((best, next) => (damageShare(target, next) > damageShare(target, best) ? next : best), types[0])
}

/** Tactician's Battle Die sides at their level: 8 at L3, 10 at L10, 12 at L18. */
export function battleDieSides(character: Roller): number {
  if (hasFeature(character, MASTER_STRATEGIST)) return 12
  if (hasFeature(character, IMPROVED_BATTLE_DICE)) return 10
  return 8
}

const isMeleeWeapon = (attackId: string): boolean => {
  const weapon = equipmentById.get(attackId)
  return weapon?.kind === "weapon" && weapon.attackType === "melee"
}

const isWeaponAttack = (attackId: string): boolean => {
  const weapon = equipmentById.get(attackId)
  return weapon?.kind === "weapon"
}

const isFinesseMelee = (attackId: string): boolean => {
  const weapon = equipmentById.get(attackId)
  return weapon?.kind === "weapon" && weapon.attackType === "melee" && !!(weapon.properties ?? []).includes("finesse")
}

function forceConditionSave<T extends Target>(args: {
  attacker: Roller & { id?: string }
  target: T
  ability: AbilityId
  dc: number
  condition: ConditionId
  span: "next-turn" | "permanent"
  roll: (sides: number) => number
}): { target: T; rider: HitRider; conditions: { target: string; condition: ConditionId; added: boolean }[] } {
  const { attacker, target, ability, dc, condition, roll } = args
  const d20 = () => roll(20)
  const thrown = rollSave({
    target: target as unknown as Castee,
    ability,
    dc,
    d20,
    roll,
    characters: [target as unknown as Castee],
    against: [condition],
    stakes: { conditions: [condition] },
    magical: false,
  })
  const resisted = !!thrown.legendary
  let after: T = resisted ? withLegendaryResistanceSpent(target) : thrown.rescued ? withRescueSpent(target, thrown.rescued) : target
  const save = resisted ? { ...saveCheck(thrown), success: false } : saveCheck(thrown)
  const took = !resisted && !thrown.success
  if (took) {
    after = withCondition(after, {
      id: condition,
      ...(args.span === "next-turn" ? { source: attacker.id, span: "turn" as const } : {}),
    }).character
  }
  return {
    target: after,
    rider: { id: "", effect: condition, save, took },
    conditions: took ? [{ target: target.id ?? "", condition, added: true }] : [],
  }
}

// ── 1. BARBARIAN: Path of the Ironbound & Path of the Stormheart ─────────────

export const barbarianSubclasses: ClassRules = {
  class: "barbarian",
  resistances: (character) => {
    if (!isRaging(character)) return []
    if (hasFeature(character, JUGGERNAUT)) return damageTypeIds
    if (hasFeature(character, IRON_HIDE)) return ALL_EXCEPT_PSYCHIC
    return []
  },
  conditionImmunities: (character) => (isRaging(character) && hasFeature(character, UNYIELDING_FRAME) ? ["grappled", "prone"] : []),
  checkModes: (character, check) => {
    const modes = []
    if (isRaging(character) && hasFeature(character, UNYIELDING_FRAME) && check.kind === "save" && check.ability === "con") {
      modes.push({ mode: "advantage" as const, from: "Unyielding Frame" })
    }
    if (hasFeature(character, GALE_STRIDE) && check.kind === "skill" && check.skill === "acrobatics") {
      modes.push({ mode: "advantage" as const, from: "Gale Stride" })
    }
    return modes
  },
  ignoresResistance: (character) => (isRaging(character) && hasFeature(character, GALE_STRIDE) ? ["lightning", "thunder"] : []),
  bonusActions: [
    {
      id: IRON_HIDE,
      feature: IRON_HIDE,
      name: "Iron Hide (Bolster)",
      offer: (character) => hasFeature(character, IRON_HIDE) && isRaging(character) && !hasLasting(character as { id?: string; spellEffects?: readonly SpellEffect[] }, "iron-hide-bolster"),
      use: ({ characters, actor }) => {
        const barbLevel = actor.sheet ? classLevelOf(actor.sheet, "barbarian") : 3
        const temp = Math.max(1, barbLevel + modOf(actor, "con"))
        const bolstered = withSpellEffect(withTempHp(actor, temp), { spell: "iron-hide-bolster", by: actor.id, turns: 100 })
        return {
          characters: characters.map((c) => (c.id === actor.id ? bolstered : c)),
          use: {
            feature: IRON_HIDE,
            name: "Iron Hide",
            fact: `${actor.name} hardens with Iron Hide and gains ${temp} Temporary Hit Points.`,
          },
        }
      },
    },
    {
      id: WRATH_SQUALL,
      feature: WRATH_SQUALL,
      offer: (character) => hasFeature(character, WRATH_SQUALL) && isRaging(character) && usesLeft(character, WRATH_SQUALL) > 0,
      use: ({ characters, actor, action, roll }) => {
        const dc = saveDc(actor, "con")
        const d20 = () => roll(20)
        const targets = characters.filter(
          (other) =>
            other.id !== actor.id &&
            areEnemies(actor, other) &&
            !isDead(other) &&
            !hasFled(other) &&
            (feetBetween(actor as Featured & { position?: { x: number; y: number } }, other as Featured & { position?: { x: number; y: number } }) ?? 0) <= 20
        )
        const spent = withFeatureUsed(actor, WRATH_SQUALL)
        let after = characters.map((c) => (c.id === actor.id ? spent : c))
        const harm: Harm[] = []
        const notes: string[] = []
        const rolled = rollDamage([{ dice: "4d8", type: "lightning" }], roll)
        const base = rolled.total
        for (const target of targets) {
          const thrown = rollSave({
            target: target as unknown as Castee,
            ability: "dex",
            dc,
            d20,
            roll,
            characters: after as unknown as Castee[],
            stakes: { damage: base },
            magical: false,
          })
          const answered = withSaveAnswered(after, target.id, thrown, thrown, target.name)
          after = answered.characters
          const raw = thrown.success ? Math.floor(base / 2) : base
          const ignored = hasFeature(actor, GALE_STRIDE) ? ["lightning" as const] : []
          const resists = defensesOf(target).resistances?.includes("lightning") && !ignored.includes("lightning")
          const immune = defensesOf(target).immunities?.includes("lightning")
          const taken = immune ? 0 : resists ? Math.floor(raw / 2) : raw
          const damaged = withDamage(after.find((c) => c.id === target.id) ?? target, taken, { types: ["lightning"] })
          after = after.map((c) => (c.id === target.id ? damaged.character : c))
          harm.push({ target: target.id, kind: "damage", dice: rolled.parts[0].dice, sides: 8, bonus: 0, amount: taken, type: "lightning" })
          notes.push(`${target.name} takes ${taken} Lightning damage (${thrown.success ? "saved" : "failed"} DC ${dc})`)
        }
        return {
          characters: after,
          use: {
            feature: WRATH_SQUALL,
            name: action.name,
            harm,
            fact: `${actor.name} unleashes Wrath of the Squall${notes.length ? `: ${notes.join("; ")}.` : "."}`,
          },
        }
      },
    },
  ],
  hits: [
    {
      id: TEMPEST_AURA,
      damage: ({ attacker, attack, target, turnOf }) => {
        if (!attacker.sheet || !hasFeature(attacker, TEMPEST_AURA) || !isRaging(attacker)) return undefined
        if (!usesStrength(attacker.sheet, attack) && !isMeleeWeapon(attack.id) && attack.id !== UNARMED_STRIKE) return undefined
        if (usedThisTurn(attacker, "tempest-aura", turnOf)) return undefined
        const lvl = classLevelOf(attacker.sheet, "barbarian")
        const dice = lvl >= 14 ? "3d6" : lvl >= 10 ? "2d6" : "1d6"
        const type = bestDamageType(target, ["lightning", "thunder"])
        return { name: "Tempest Aura", damage: { dice, type }, once: "tempest-aura" }
      },
      after: ({ attacker, target, added, roll }) => {
        if (!added.includes("Tempest Aura") || !hasFeature(attacker, THUNDERCLAP)) return undefined
        const res = forceConditionSave({ attacker, target, ability: "str", dc: saveDc(attacker, "str"), condition: "prone", span: "permanent", roll })
        return { target: res.target, rider: { ...res.rider, id: THUNDERCLAP }, conditions: res.conditions }
      },
      words: (attacker, target, rider) =>
        rider.took ? ` ${attacker}'s Thunderclap Strike knocks ${target} Prone.` : ` ${target} resists ${attacker}'s Thunderclap Strike.`,
    },
  ],
  reactions: [
    {
      id: BULWARK_INTERCEPT,
      name: "Bulwark Intercept",
      has: (character) => hasFeature(character, BULWARK_INTERCEPT),
      onAnyDamage: ({ characters, target, taken, hit, ask, roll }) => {
        const protector = characters.find(
          (c) =>
            c.id !== target.id &&
            hasFeature(c, BULWARK_INTERCEPT) &&
            sameSide(c, target) &&
            canReact(c) &&
            !isDead(c) &&
            !isIncapacitated(c) &&
            (feetBetween(c as Featured & { position?: { x: number; y: number } }, target as Featured & { position?: { x: number; y: number } }) ?? 0) <= 10
        )
        if (!protector || taken <= 0) return undefined
        if (!ask(protector.id, true, `${protector.name} can use Bulwark Intercept to shield ${target.name} from ${hit}.`)) return undefined
        const reduction = roll(10) + Math.max(1, modOf(protector, "con"))
        const afterTaken = Math.max(0, taken - reduction)
        return {
          characters: characters.map((c) => (c.id === protector.id ? withReaction(c) : c)),
          taken: afterTaken,
          reaction: {
            by: protector.id,
            id: BULWARK_INTERCEPT,
            name: "Bulwark Intercept",
            text: `${protector.name} steps in with Bulwark Intercept, cutting ${target.name}'s damage by ${taken - afterTaken} (to ${afterTaken}).`,
          },
        }
      },
    },
  ],
  roundStart: (character) => {
    if (!character.sheet || !isRaging(character) || isDead(character) || hasFled(character)) return { character }
    let next = character
    const notes: string[] = []
    if (hasFeature(next, IRON_HIDE) && !hasLasting(next as { id?: string; spellEffects?: readonly SpellEffect[] }, "iron-hide-bolster")) {
      const temp = Math.max(1, classLevelOf(next.sheet as Sheet, "barbarian") + modOf(next, "con"))
      next = withSpellEffect(withTempHp(next as typeof next & { tempHitPoints?: number }, temp), { spell: "iron-hide-bolster", by: next.id, turns: 100 }) as typeof next
      notes.push(`Iron Hide grants ${temp} Temporary Hit Points`)
    }
    if (hasFeature(next, JUGGERNAUT)) {
      const hp = hitPointsOf(next as Featured)
      if (hp && hp.current >= 1 && hp.current <= hp.maximum / 2) {
        const heal = Math.max(1, 5 + modOf(next, "con"))
        next = withHealing(next as typeof next & { type: string }, heal) as typeof next
        notes.push(`Juggernaut Endurance restores ${heal} Hit Points`)
      }
    }
    return notes.length ? { character: next, told: { name: "Path of the Ironbound", text: `${next.name ?? "The Barbarian"}: ${notes.join("; ")}.` } } : { character: next }
  },
  turnEffects: [{ id: "tempest-aura", span: 1 }],
}

// ── 2. FIGHTER: Tactician & Runeblade ────────────────────────────────────────

const MANEUVERS = ["trip", "menacing"] as const

export const fighterSubclasses: ClassRules = {
  class: "fighter",
  resistances: (character) => (hasFeature(character, ETCHED_ARMAMENT) && hasLasting(character as { id?: string; spellEffects?: readonly SpellEffect[] }, ETCHED_ARMAMENT) ? ["force"] : []),
  checkModes: (character, check) =>
    hasFeature(character, IMPROVED_BATTLE_DICE) && check.kind === "skill" && (check.skill === "insight" || check.skill === "investigation")
      ? [{ mode: "advantage", from: "Improved Battle Dice" }]
      : [],
  sees: (character, other) => {
    if (!hasFeature(character, KEEN_ASSESSMENT) || character.id === other.id) return undefined
    const hp = hitPointsOf(other as Featured)
    const status = !hp ? "unknown vitality" : hp.current <= hp.maximum / 2 ? "Bloodied" : "unbloodied"
    return `Keen Assessment: ${status}`
  },
  initiative: (character) => {
    if (!hasFeature(character, RELENTLESS_TACTICIAN)) return character
    if (usesLeft(character, BATTLE_DICE) > 0) return character
    const used = character.featureUses?.[BATTLE_DICE] ?? 0
    if (used <= 0) return character
    return { ...character, featureUses: { ...character.featureUses, [BATTLE_DICE]: Math.max(0, used - 1) } }
  },
  bonusActions: [
    {
      id: "tactician-rallying-call",
      feature: BATTLE_DICE,
      name: "Rallying Call",
      spends: true,
      targeted: true,
      offer: (character) => hasFeature(character, BATTLE_DICE) && usesLeft(character, BATTLE_DICE) > 0,
      use: ({ characters, actor, target, roll }) => {
        const ally = characters.find((c) => c.id === target) ?? characters.find((c) => c.id !== actor.id && sameSide(c, actor) && !isDead(c)) ?? actor
        const sides = battleDieSides(actor)
        const rolled = roll(sides)
        const mod = Math.max(1, modOf(actor, "cha"), modOf(actor, "int"))
        const temp = rolled + mod
        const after = characters.map((c) => {
          let updated = c
          if (updated.id === actor.id) updated = withFeatureUsed(updated, BATTLE_DICE)
          if (updated.id === ally.id) updated = withTempHp(updated, temp)
          return updated
        })
        return {
          characters: after,
          use: {
            feature: BATTLE_DICE,
            name: "Rallying Call",
            target: ally.id,
            fact: `${actor.name} spends a Battle Die (d${sides}) on Rallying Call, granting ${ally.name} ${temp} Temporary Hit Points.`,
          },
        }
      },
    },
    {
      id: ETCHED_ARMAMENT,
      feature: ETCHED_ARMAMENT,
      offer: (character) => hasFeature(character, ETCHED_ARMAMENT) && usesLeft(character, ETCHED_ARMAMENT) > 0,
      use: ({ characters, actor, action }) => {
        const ignited = withSpellEffect(withFeatureUsed(actor, ETCHED_ARMAMENT), { spell: ETCHED_ARMAMENT, by: actor.id, turns: 100 })
        return {
          characters: characters.map((c) => (c.id === actor.id ? ignited : c)),
          use: {
            feature: ETCHED_ARMAMENT,
            name: action.name,
            fact: `${actor.name} ignites Etched Armament: their blade crackles with Force runes for 10 minutes.`,
          },
        }
      },
    },
  ],
  choices: [
    {
      key: "maneuver",
      rides: "attack",
      offer: (character) => (hasFeature(character, BATTLE_DICE) && usesLeft(character, BATTLE_DICE) > 0 ? MANEUVERS : undefined),
      prompt: () =>
        `   - TACTICIAN MANEUVER: on a weapon attack, "maneuver" is "trip" (spend a Battle Die to add damage and knock Prone) or "menacing" (spend a Battle Die to add damage and Frighten). Leave it out otherwise.\n`,
      field: (values) => z.enum(values as [string, ...string[]]).optional().describe("Tactician Battle Die maneuver on this attack"),
    },
  ],
  attackRescues: [
    {
      feature: BATTLE_DICE,
      name: "Precision Strike",
      rescue: ({ attacker, roll, extra, d20 }) => {
        if (!hasFeature(attacker, BATTLE_DICE) || usesLeft(attacker, BATTLE_DICE) < 1) return undefined
        const sides = battleDieSides(attacker)
        const short = roll.armorClass - (roll.total + extra)
        if (short <= 0 || short > sides) return undefined
        const die = ((d20() - 1) % sides) + 1
        const total = roll.total + die
        return { ...roll, total, hit: total >= roll.armorClass }
      },
      spend: (attacker) => withFeatureUsed(attacker, BATTLE_DICE),
      words: (name, first, now) => `${name} turns a ${first.total} into ${now.total} against AC ${now.armorClass} (${now.hit ? "a hit" : "still a miss"}).`,
    },
  ],
  hits: [
    {
      id: BATTLE_DICE,
      damage: ({ attacker, attack, weapon, choices, turnOf }) => {
        if (!hasFeature(attacker, BATTLE_DICE) || !isWeaponAttack(attack.id)) return undefined
        const maneuver = choices?.maneuver
        if (maneuver && (MANEUVERS as readonly string[]).includes(maneuver) && usesLeft(attacker, BATTLE_DICE) > 0) {
          const sides = battleDieSides(attacker)
          return { name: maneuver === "trip" ? "Trip Maneuver" : "Menacing Maneuver", damage: { dice: `1d${sides}`, type: weapon?.damage.type ?? "slashing" } }
        }
        if (hasFeature(attacker, MASTER_STRATEGIST) && usesLeft(attacker, BATTLE_DICE) === 0 && !usedThisTurn(attacker, "master-strategist", turnOf)) {
          return { name: "Master Strategist", damage: { dice: "1d8", type: weapon?.damage.type ?? "slashing" }, once: "master-strategist" }
        }
        return undefined
      },
      after: ({ attacker, target, added, choices, roll }) => {
        if (!added.includes("Trip Maneuver") && !added.includes("Menacing Maneuver")) return undefined
        const maneuver = choices?.maneuver
        if (maneuver !== "trip" && maneuver !== "menacing") return undefined
        const dc = 8 + pbOf(attacker) + Math.max(modOf(attacker, "str"), modOf(attacker, "dex"))
        const res =
          maneuver === "trip"
            ? forceConditionSave({ attacker, target, ability: "str", dc, condition: "prone", span: "permanent", roll })
            : forceConditionSave({ attacker, target, ability: "wis", dc, condition: "frightened", span: "next-turn", roll })
        return { target: res.target, rider: { ...res.rider, id: BATTLE_DICE }, conditions: res.conditions, spends: BATTLE_DICE }
      },
      words: (attacker, target, rider) =>
        rider.took
          ? ` ${attacker}'s maneuver leaves ${target} ${rider.effect === "prone" ? "Prone" : "Frightened"}.`
          : ` ${target} shrugs off ${attacker}'s maneuver.`,
    },
    {
      id: ETCHED_ARMAMENT,
      retype: ({ attacker, attack, weapon, target }) => {
        if (!hasFeature(attacker, ETCHED_ARMAMENT) || !isWeaponAttack(attack.id)) return undefined
        if (!hasLasting(attacker as { id?: string; spellEffects?: readonly SpellEffect[] }, ETCHED_ARMAMENT)) return undefined
        const baseType = weapon?.damage.type ?? "slashing"
        return damageShare(target, "force") > damageShare(target, baseType) ? "force" : undefined
      },
      damage: ({ attacker, attack, turnOf }) => {
        if (!attacker.sheet || !hasFeature(attacker, ETCHED_ARMAMENT) || !isWeaponAttack(attack.id)) return undefined
        if (!hasLasting(attacker as { id?: string; spellEffects?: readonly SpellEffect[] }, ETCHED_ARMAMENT)) return undefined
        if (usedThisTurn(attacker, "etched-armament", turnOf)) return undefined
        const lvl = classLevelOf(attacker.sheet, "fighter")
        const dice = lvl >= 18 ? "3d6" : lvl >= 10 ? "2d6" : "1d6"
        return { name: "Etched Armament", damage: { dice, type: "force" }, once: "etched-armament" }
      },
      after: ({ attacker, target, added, roll }) => {
        if (!added.includes("Etched Armament") || !hasFeature(attacker, RUNIC_RUPTURE)) return undefined
        const d20 = () => roll(20)
        const dc = saveDc(attacker, "int")
        const thrown = rollSave({
          target: target as unknown as Castee,
          ability: "con",
          dc,
          d20,
          roll,
          characters: [target as unknown as Castee],
          stakes: { conditions: [] },
        })
        const save = saveCheck(thrown)
        const took = !thrown.success
        const nextTarget = took ? withTurnEffect(target, "runic-rupture", attacker.id ?? "") : target
        return { target: nextTarget, rider: { id: RUNIC_RUPTURE, effect: "runic-rupture", save, took }, conditions: [] }
      },
      words: (attacker, target, rider) =>
        rider.took ? ` ${attacker}'s Runic Rupture fractures ${target}'s defenses (Disadvantage on saves).` : ` ${target} withstands ${attacker}'s Runic Rupture.`,
    },
  ],
  reactions: [
    {
      id: WARDING_GLYPH,
      name: "Warding Glyph",
      has: (character) => hasFeature(character, WARDING_GLYPH),
      onDamage: ({ target, taken, hit, ask, roll }) => {
        if (!hasFeature(target, WARDING_GLYPH) || usesLeft(target, WARDING_GLYPH) < 1 || taken <= 0) return undefined
        if (!ask(true, `${target.name} can raise Warding Glyph against ${hit}.`)) return undefined
        const reduce = roll(8) + Math.max(1, modOf(target, "int"))
        const afterTaken = Math.max(0, taken - reduce)
        return {
          taken: afterTaken,
          reaction: {
            by: target.id,
            id: WARDING_GLYPH,
            name: "Warding Glyph",
            text: `${target.name} raises Warding Glyph, cutting damage by ${taken - afterTaken} (to ${afterTaken}).`,
          },
          answer: ({ characters }) => ({
            characters: characters.map((c) => (c.id === target.id ? withFeatureUsed(c, WARDING_GLYPH) : c)),
          }),
        }
      },
    },
  ],
  onCriticalHit: (attacker) => {
    if (!hasFeature(attacker, SOVEREIGN_SIGIL)) return attacker
    const holder = attacker as typeof attacker & { featureUses?: Record<string, number> }
    const used = holder.featureUses?.[WARDING_GLYPH] ?? 0
    if (used <= 0) return attacker
    return { ...attacker, featureUses: { ...holder.featureUses, [WARDING_GLYPH]: used - 1 } }
  },
  turnEffects: [
    { id: "master-strategist", span: 1 },
    { id: "etched-armament", span: 1 },
    {
      id: "runic-rupture",
      span: 2,
      words: () => "Runic Rupture",
      checking: (_effect, _bearer, check) => (check.kind === "save" ? [{ mode: "disadvantage", from: "Runic Rupture" }] : []),
    },
  ],
}

// ── 3. MONK: Way of Shadowstep & Way of Elemental Flow ───────────────────────

const inElementalStance = (character: { id?: string; spellEffects?: readonly SpellEffect[] }): boolean =>
  hasLasting(character, ELEMENTAL_ATTUNEMENT)

export const monkSubclasses: ClassRules = {
  class: "monk",
  checkModes: (character, check) =>
    hasFeature(character, DUSK_ARTS) && check.kind === "skill" && check.skill === "stealth" ? [{ mode: "advantage", from: "Dusk Arts" }] : [],
  resistances: (character) =>
    hasFeature(character, STRIDE_ELEMENTS) && inElementalStance(character as { id?: string; spellEffects?: readonly SpellEffect[] }) ? ELEMENTAL_TYPES : [],
  ignoresResistance: (character) =>
    hasFeature(character, PRIMAL_CONVERGENCE) && inElementalStance(character as { id?: string; spellEffects?: readonly SpellEffect[] }) ? ELEMENTAL_TYPES : [],
  speed: (character) => {
    if (!hasFeature(character, STRIDE_ELEMENTS) || !inElementalStance(character as { id?: string; spellEffects?: readonly SpellEffect[] })) return undefined
    return character.sheet ? deriveSheet(character.sheet).speed : undefined
  },
  bonusActions: [
    {
      id: "shadowstep-veil",
      feature: MONK_FOCUS,
      name: "Dusk Arts: Shadow Veil",
      spends: true,
      offer: (character) => hasFeature(character, DUSK_ARTS) && usesLeft(character, MONK_FOCUS) > 0,
      use: ({ characters, actor }) => {
        const veiled = addTurnEffect(withFeatureUsed(actor, MONK_FOCUS), "shadowstep-veil", actor.id)
        return {
          characters: characters.map((c) => (c.id === actor.id ? veiled : c)),
          use: {
            feature: MONK_FOCUS,
            name: "Dusk Arts: Shadow Veil",
            fact: `${actor.name} spends 1 Focus Point to shroud themselves in twilight: attacks against them have Disadvantage, and their next melee attack has Advantage.`,
          },
        }
      },
    },
    {
      id: UMBRAL_LEAP,
      feature: UMBRAL_LEAP,
      moveBonus: () => 15,
      disengages: () => true,
      attackModes: [{ mode: "advantage", from: "Umbral Leap" }],
      use: ({ characters, actor, action }) => {
        const leaped = addTurnEffect(actor, "umbral-leap", actor.id)
        return {
          characters: characters.map((c) => (c.id === actor.id ? leaped : c)),
          use: {
            feature: UMBRAL_LEAP,
            name: action.name,
            fact: `${actor.name} steps through shadow with Umbral Leap (+15 ft movement, no Opportunity Attacks, Advantage on next melee attack).`,
          },
        }
      },
    },
    {
      id: "elemental-stance",
      feature: MONK_FOCUS,
      name: "Elemental Attunement",
      spends: true,
      offer: (character) => hasFeature(character, ELEMENTAL_ATTUNEMENT) && usesLeft(character, MONK_FOCUS) > 0,
      use: ({ characters, actor }) => {
        const attuned = withSpellEffect(withFeatureUsed(actor, MONK_FOCUS), { spell: ELEMENTAL_ATTUNEMENT, by: actor.id, turns: 100 })
        return {
          characters: characters.map((c) => (c.id === actor.id ? attuned : c)),
          use: {
            feature: MONK_FOCUS,
            name: "Elemental Attunement",
            fact: `${actor.name} spends 1 Focus Point to enter Elemental Stance for 10 minutes.`,
          },
        }
      },
    },
    {
      id: TEMPEST_BURST,
      feature: MONK_FOCUS,
      name: "Tempest Burst",
      spends: true,
      offer: (character) =>
        hasFeature(character, TEMPEST_BURST) &&
        inElementalStance(character as { id?: string; spellEffects?: readonly SpellEffect[] }) &&
        usesLeft(character, MONK_FOCUS) >= 2,
      use: ({ characters, actor, roll }) => {
        if (!actor.sheet) return { characters }
        const dc = focusSaveDc(actor.sheet)
        const die = martialArtsDie(actor.sheet) ?? "1d8"
        const sides = parseDice(die).sides
        const d20 = () => roll(20)
        const targets = characters.filter(
          (other) =>
            other.id !== actor.id &&
            areEnemies(actor, other) &&
            !isDead(other) &&
            !hasFled(other) &&
            (feetBetween(actor as Featured & { position?: { x: number; y: number } }, other as Featured & { position?: { x: number; y: number } }) ?? 0) <= 20
        )
        const spent = withFeatureUsed(withFeatureUsed(actor, MONK_FOCUS), MONK_FOCUS)
        let after = characters.map((c) => (c.id === actor.id ? spent : c))
        const rolled = rollDamage([{ dice: `3d${sides}`, type: "lightning" }], roll)
        const base = rolled.total
        const harm: Harm[] = []
        const notes: string[] = []
        for (const target of targets) {
          const thrown = rollSave({
            target: target as unknown as Castee,
            ability: "dex",
            dc,
            d20,
            roll,
            characters: after as unknown as Castee[],
            stakes: { damage: base },
            magical: false,
          })
          const answered = withSaveAnswered(after, target.id, thrown, thrown, target.name)
          after = answered.characters
          const raw = thrown.success ? Math.floor(base / 2) : base
          const ignore = hasFeature(actor, PRIMAL_CONVERGENCE)
          const resists = !ignore && defensesOf(target).resistances?.includes("lightning")
          const immune = defensesOf(target).immunities?.includes("lightning")
          const taken = immune ? 0 : resists ? Math.floor(raw / 2) : raw
          const damaged = withDamage(after.find((c) => c.id === target.id) ?? target, taken, { types: ["lightning"] })
          after = after.map((c) => (c.id === target.id ? damaged.character : c))
          harm.push({ target: target.id, kind: "damage", dice: rolled.parts[0].dice, sides, bonus: 0, amount: taken, type: "lightning" })
          notes.push(`${target.name} takes ${taken} Lightning damage (${thrown.success ? "saved" : "failed"} DC ${dc})`)
        }
        return {
          characters: after,
          use: {
            feature: MONK_FOCUS,
            name: "Tempest Burst",
            harm,
            fact: `${actor.name} spends 2 Focus Points on Tempest Burst${notes.length ? `: ${notes.join("; ")}.` : "."}`,
          },
        }
      },
    },
  ],
  hits: [
    {
      id: PHANTOM_STRIKE,
      damage: ({ attacker, attack, roll, turnOf }) => {
        if (!attacker.sheet || !hasFeature(attacker, PHANTOM_STRIKE) || !isMonkAttack(attack.id)) return undefined
        if (roll.mode !== "advantage" || usedThisTurn(attacker, "phantom-strike", turnOf)) return undefined
        const dice = martialArtsDie(attacker.sheet) ?? "1d10"
        return { name: "Phantom Strike", damage: { dice, type: "psychic" }, once: "phantom-strike" }
      },
    },
    {
      id: ELEMENTAL_ATTUNEMENT,
      retype: ({ attacker, attack, target }) => {
        if (!hasFeature(attacker, ELEMENTAL_ATTUNEMENT) || attack.id !== UNARMED_STRIKE) return undefined
        if (!inElementalStance(attacker as { id?: string; spellEffects?: readonly SpellEffect[] })) return undefined
        const best = bestDamageType(target, ELEMENTAL_TYPES)
        return damageShare(target, best) > damageShare(target, "bludgeoning") ? best : undefined
      },
      damage: ({ attacker, attack, target, turnOf }) => {
        if (!attacker.sheet || !hasFeature(attacker, ELEMENTAL_ATTUNEMENT) || !isMonkAttack(attack.id)) return undefined
        if (!inElementalStance(attacker as { id?: string; spellEffects?: readonly SpellEffect[] })) return undefined
        if (usedThisTurn(attacker, "elemental-attunement", turnOf)) return undefined
        const dice = martialArtsDie(attacker.sheet) ?? "1d6"
        const bonus = hasFeature(attacker, PRIMAL_CONVERGENCE) ? Math.max(1, modOf(attacker, "wis")) : 0
        const type = bestDamageType(target, ELEMENTAL_TYPES)
        return { name: "Elemental Attunement", damage: { dice: bonus ? `${dice} + ${bonus}` : dice, type }, once: "elemental-attunement" }
      },
    },
  ],
  reactions: [
    {
      id: ECLIPSE_MASTERY,
      name: "Eclipse Mastery",
      has: (character) => hasFeature(character, ECLIPSE_MASTERY),
      strikesBack: ({ target, taken }) => (hasFeature(target, ECLIPSE_MASTERY) && taken > 0 ? UNARMED_STRIKE : undefined),
    },
  ],
  roundStart: (character) => {
    if (!hasFeature(character, PRIMAL_CONVERGENCE) || !inElementalStance(character as { id?: string; spellEffects?: readonly SpellEffect[] })) return { character }
    const holder = character as typeof character & { featureUses?: Record<string, number> }
    if (usesLeft(holder, MONK_FOCUS) > 0) return { character }
    const used = holder.featureUses?.[MONK_FOCUS] ?? 0
    if (used <= 0) return { character }
    return {
      character: { ...character, featureUses: { ...holder.featureUses, [MONK_FOCUS]: used - 1 } },
      told: { name: "Primal Convergence", text: `${character.name ?? "The Monk"} regains 1 Focus Point through Primal Convergence.` },
    }
  },
  turnEffects: [
    { id: "phantom-strike", span: 1 },
    { id: "elemental-attunement", span: 1 },
    {
      id: "shadowstep-veil",
      span: 2,
      words: () => "Shadow Veil",
      against: () => [{ mode: "disadvantage", from: "Shadow Veil" }],
      attacking: (_effect, _bearer, _target, attack) => (attack && (attack.id === UNARMED_STRIKE || isMeleeWeapon(attack.id)) ? [{ mode: "advantage", from: "Shadow Veil" }] : []),
    },
    {
      id: "umbral-leap",
      span: 1,
      words: () => "Umbral Leap",
      attacking: (_effect, _bearer, _target, attack) => (attack && (attack.id === UNARMED_STRIKE || isMeleeWeapon(attack.id)) ? [{ mode: "advantage", from: "Umbral Leap" }] : []),
    },
  ],
}

// ── 4. ROGUE: Duelist & Shadowcaster ─────────────────────────────────────────

const spellSiphonSave: SaveRule = ({ character, result, stakes, d20 }) => {
  if (!character.sheet || !hasFeature(character, SPELL_SIPHON) || usesLeft(character, SPELL_SIPHON) < 1) return undefined
  if (!failureCosts(character, stakes)) return undefined
  const bonus = Math.max(1, modOf(character, "int"))
  const kept = (result.adds ?? []).reduce((sum, add) => sum + add.amount, 0)
  if (20 + result.bonus + kept + bonus < result.dc) return undefined
  const dice = Array.from({ length: result.mode === "normal" ? 1 : 2 }, () => d20())
  const rerolled = resolveCheck({ dice, bonus: result.bonus, dc: result.dc, mode: result.mode, adds: [...(result.adds ?? []), { from: "Spell Siphon", amount: bonus }] })
  return { result: rerolled, feature: SPELL_SIPHON, name: "Spell Siphon" }
}

export const rogueSubclasses: ClassRules = {
  class: "rogue",
  checkModes: (character, check) =>
    hasFeature(character, CHARMING_FEINT) && check.kind === "skill" && check.skill === "persuasion" ? [{ mode: "advantage", from: "Charming Feint" }] : [],
  bonusActions: [
    {
      id: CHARMING_FEINT,
      feature: CHARMING_FEINT,
      targeted: true,
      offer: (character) => hasFeature(character, CHARMING_FEINT) && usesLeft(character, CHARMING_FEINT) > 0,
      use: ({ characters, actor, target, action, roll }) => {
        const foe = characters.find((c) => c.id === target && areEnemies(actor, c) && !isDead(c))
        if (!foe) return { characters }
        const dc = saveDc(actor, "cha")
        const d20 = () => roll(20)
        const thrown = rollSave({
          target: foe as unknown as Castee,
          ability: "wis",
          dc,
          d20,
          roll,
          characters: characters as unknown as Castee[],
          stakes: { conditions: ["charmed"] },
          magical: false,
        })
        const answered = withSaveAnswered(characters, foe.id, thrown, thrown, foe.name)
        const spent = answered.characters.map((c) => {
          let next = c
          if (next.id === actor.id) next = withFeatureUsed(next, CHARMING_FEINT)
          if (next.id === foe.id && !thrown.success) next = addTurnEffect(next, "charming-feint", actor.id)
          return next
        })
        return {
          characters: spent,
          use: {
            feature: CHARMING_FEINT,
            name: action.name,
            target: foe.id,
            fact: thrown.success
              ? `${foe.name} resists ${actor.name}'s Charming Feint (rolled ${thrown.total} vs DC ${dc}).`
              : `${actor.name}'s Charming Feint throws ${foe.name} off balance (failed DC ${dc}): Disadvantage against allies and no Opportunity Attacks.`,
          },
        }
      },
    },
    {
      id: ELEGANT_MANEUVER,
      feature: ELEGANT_MANEUVER,
      moveBonus: () => 10,
      disengages: () => true,
      use: ({ characters, actor, action }) => {
        const poised = addTurnEffect(actor, "elegant-maneuver", actor.id)
        return {
          characters: characters.map((c) => (c.id === actor.id ? poised : c)),
          use: {
            feature: ELEGANT_MANEUVER,
            name: action.name,
            fact: `${actor.name} glides with Elegant Maneuver (+10 ft movement, no Opportunity Attacks, Advantage on Acrobatics/Athletics).`,
          },
        }
      },
    },
    {
      id: VEIL_OF_TRICKS,
      feature: VEIL_OF_TRICKS,
      targeted: true,
      offer: (character) => hasFeature(character, VEIL_OF_TRICKS) && usesLeft(character, VEIL_OF_TRICKS) > 0,
      use: ({ characters, actor, target, action }) => {
        const foe = characters.find((c) => c.id === target && areEnemies(actor, c) && !isDead(c))
        if (!foe) return { characters }
        const after = characters.map((c) => {
          if (c.id === actor.id) return withFeatureUsed(c, VEIL_OF_TRICKS)
          if (c.id === foe.id) return addTurnEffect(c, "phantom-distracted", actor.id)
          return c
        })
        return {
          characters: after,
          use: {
            feature: VEIL_OF_TRICKS,
            name: action.name,
            target: foe.id,
            fact: `${actor.name} conjures a phantom distraction beside ${foe.name} (Advantage on ${actor.name}'s next attack roll).`,
          },
        }
      },
    },
  ],
  hits: [
    {
      id: FOOTWORK_PANACHE,
      damage: ({ attacker, attack, weapon, roll, allyBeside, turnOf }) => {
        // Solo melee Finesse Sneak Attack when neither Advantage nor allyBeside triggered base Sneak Attack.
        if (!hasFeature(attacker, FOOTWORK_PANACHE) || !isFinesseMelee(attack.id)) return undefined
        if (allyBeside || roll.mode !== "normal" || usedThisTurn(attacker, "sneak-attack", turnOf)) return undefined
        const dice = sneakDice(attacker)
        if (dice < 1) return undefined
        return { name: "Sneak Attack (Duelist)", damage: { dice: `${dice}d6`, type: weapon?.damage.type ?? "piercing" }, once: "sneak-attack" }
      },
    },
    {
      id: ARCANE_AMBUSH,
      damage: ({ attacker, roll, turnOf }) => {
        if (!hasFeature(attacker, ARCANE_AMBUSH) || roll.mode !== "advantage" || usedThisTurn(attacker, "arcane-ambush", turnOf)) return undefined
        return { name: "Arcane Ambush", damage: { dice: "2d6", type: "psychic" }, once: "arcane-ambush" }
      },
      after: ({ attacker, target, added, roll }) => {
        if (!added.includes("Arcane Ambush") || usesLeft(attacker, ARCANE_AMBUSH) < 1) return undefined
        const res = forceConditionSave({ attacker, target, ability: "int", dc: saveDc(attacker, "int"), condition: "blinded", span: "next-turn", roll })
        return { target: res.target, rider: { ...res.rider, id: ARCANE_AMBUSH }, conditions: res.conditions, spends: ARCANE_AMBUSH }
      },
      words: (attacker, target, rider) =>
        rider.took ? ` ${attacker}'s Arcane Ambush Blinds ${target} until their next turn.` : ` ${target} resists ${attacker}'s Arcane Ambush flash.`,
    },
  ],
  attackSettled: ({ attacker, target }) => {
    if (!hasFeature(attacker, FOOTWORK_PANACHE)) return target
    return withTurnEffect(target, "fancy-footwork", attacker.id)
  },
  attackRescues: [
    {
      feature: MASTER_DUELIST,
      name: "Master Duelist",
      rescue: ({ attacker, roll, d20 }) => {
        if (!hasFeature(attacker, MASTER_DUELIST) || usesLeft(attacker, MASTER_DUELIST) < 1) return undefined
        return resolveAttack({ dice: [d20(), d20()], bonus: roll.bonus, armorClass: roll.armorClass, mode: "advantage" })
      },
      spend: (attacker) => withFeatureUsed(attacker, MASTER_DUELIST),
      words: (name, first, now) => `${name} rerolls the miss (${first.total}) with Advantage: ${now.total} against AC ${now.armorClass} (${now.hit ? "a hit" : "still a miss"}).`,
    },
  ],
  reactions: [
    {
      id: MIRROR_STEP,
      name: "Mirror Step",
      has: (character) => hasFeature(character, MIRROR_STEP),
      onDamage: ({ target, taken, hit, ask }) => {
        if (!hasFeature(target, MIRROR_STEP) || usesLeft(target, MIRROR_STEP) < 1 || taken <= 0) return undefined
        if (!ask(true, `${target.name} can shatter into an illusory double with Mirror Step against ${hit}.`)) return undefined
        const halved = Math.floor(taken / 2)
        return {
          taken: halved,
          reaction: {
            by: target.id,
            id: MIRROR_STEP,
            name: "Mirror Step",
            text: `${target.name} vanishes in a Mirror Step, halving the damage to ${halved} and blurring their form.`,
          },
          answer: ({ characters }) => ({
            characters: characters.map((c) => (c.id === target.id ? addTurnEffect(withFeatureUsed(c, MIRROR_STEP), "mirror-step-blur", target.id) : c)),
          }),
        }
      },
    },
  ],
  saves: [spellSiphonSave],
  turnEffects: [
    { id: "arcane-ambush", span: 1 },
    { id: "fancy-footwork", span: 1, barsOpportunityAttacks: true },
    {
      id: "charming-feint",
      span: 2,
      words: () => "Charmed Feint",
      barsOpportunityAttacks: true,
      attacking: (effect, _bearer, target) => (target.id !== effect.by ? [{ mode: "disadvantage", from: "Charming Feint" }] : []),
    },
    {
      id: "elegant-maneuver",
      span: 1,
      words: () => "Elegant Maneuver",
      checking: (_effect, _bearer, check) =>
        check.kind === "skill" && (check.skill === "acrobatics" || check.skill === "athletics") ? [{ mode: "advantage", from: "Elegant Maneuver" }] : [],
    },
    {
      id: "phantom-distracted",
      span: 1,
      endsWhenAttacked: true,
      words: () => "Phantom Distraction",
      against: (effect, attacker) => (attacker.id === effect.by ? [{ mode: "advantage", from: "Veil of Tricks" }] : []),
    },
    {
      id: "mirror-step-blur",
      span: 2,
      endsWhenAttacked: true,
      words: () => "Mirror Step",
      against: () => [{ mode: "disadvantage", from: "Mirror Step" }],
    },
  ],
}

export const martialSubclassRules: readonly ClassRules[] = [barbarianSubclasses, fighterSubclasses, monkSubclasses, rogueSubclasses]
