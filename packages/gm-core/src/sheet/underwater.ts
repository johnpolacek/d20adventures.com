import type { DamageTypeId } from "@d20/srd"
import type { Attack } from "./attack"
import type { ModeSource } from "./conditions"
import { type Floor, heightAt, inWater, type Standing, swimsFree } from "./space"
import type { SpellEffect } from "./turn-effect"

/**
 * SRD 5.2.1 Underwater Combat (p. 16) and Freedom of Movement underwater exemption (p. 134).
 *
 * Locked 2024 rules (zero 2014 drift):
 * - Melee weapon attack roll underwater: Disadvantage if the attacker lacks a Swim Speed UNLESS the weapon deals Piercing damage.
 * - Ranged weapon attack roll underwater: Automatically misses beyond normal range; Disadvantage within normal range (no ranged weapon exemptions).
 * - Fire Resistance: Anything underwater has Resistance to Fire damage (honoring explicit monster exemptions like Steam Breath).
 * - Freedom of Movement (p. 134): Being underwater imposes no penalties on the target's movements or attacks.
 */

export type UnderwaterActor = Standing & {
  spellEffects?: readonly SpellEffect[]
  sheet?: { items?: readonly { id: string; attuned?: true }[] }
}

/** Whether a creature has Freedom of Movement (spell or Ring of Free Action), exempting it from underwater movement/attack penalties. */
export function hasUnderwaterFreedom(actor: UnderwaterActor): boolean {
  if (actor.spellEffects?.some((e) => e.spell === "freedom-of-movement")) return true
  if (actor.sheet?.items?.some((it) => it.id === "ring-of-free-action" && it.attuned)) return true
  return false
}

/** Whether a creature is currently underwater (explicit encounter/status flag, or submerged in floor water without Water Walk). */
export function isUnderwater(actor: UnderwaterActor, opts?: { floor?: Floor; underwater?: boolean }): boolean {
  if (opts?.underwater !== undefined) return opts.underwater
  if (!opts?.floor?.water?.length || !actor.position) return false
  if (heightAt(actor.position) > 0) return false
  if (actor.spellEffects?.some((e) => e.spell === "water-walk")) return false
  return inWater(opts.floor.water, actor.position)
}

export type UnderwaterAttackResult = {
  autoMiss: boolean
  reason?: string
  modes: ModeSource[]
}

/** Evaluate SRD 5.2.1 p. 16 Impeded Weapons penalties for a weapon attack made underwater. */
export function underwaterAttackPenalty(args: {
  attacker: UnderwaterActor
  attack: Pick<Attack, "kind" | "name" | "damage" | "range" | "reach">
  band?: "reach" | "normal" | "long" | "out"
  thrown?: boolean
  underwater: boolean
}): UnderwaterAttackResult {
  if (!args.underwater) return { autoMiss: false, modes: [] }
  if (hasUnderwaterFreedom(args.attacker)) return { autoMiss: false, modes: [] }

  const isRanged = args.attack.kind === "ranged" || !!args.thrown || args.band === "normal" || args.band === "long"
  if (isRanged) {
    if (args.band === "long" || args.band === "out") {
      return {
        autoMiss: true,
        reason: `Ranged weapon attacks underwater automatically miss beyond normal range (${args.attack.name}).`,
        modes: [],
      }
    }
    return {
      autoMiss: false,
      modes: [{ mode: "disadvantage", from: "Underwater Combat (ranged weapon)" }],
    }
  }

  // Melee weapon attack underwater: Disadvantage without Swim Speed unless the weapon deals Piercing damage.
  if (swimsFree(args.attacker)) return { autoMiss: false, modes: [] }
  const dealsPiercing = args.attack.damage.some((part) => part.type === "piercing")
  if (dealsPiercing) return { autoMiss: false, modes: [] }
  return {
    autoMiss: false,
    modes: [{ mode: "disadvantage", from: "Underwater Combat (no Swim Speed, non-Piercing melee)" }],
  }
}

/** SRD 5.2.1 p. 16: Anything underwater has Resistance to Fire damage (unless an ability explicitly exempts itself, e.g. Steam Breath). */
export function hasUnderwaterFireResistance(
  damageType: DamageTypeId | string,
  opts: { underwater: boolean; ignoresUnderwaterFireResistance?: boolean }
): boolean {
  return opts.underwater && damageType === "fire" && !opts.ignoresUnderwaterFireResistance
}
