import type { RollMode } from "./check"

/**
 * The odds of a d20 before it is thrown, as the rules settle it: an attack roll against an Armor Class, and a target's
 * saving throw against a spell save DC. No dice are rolled and no rules data is read, so the screen can ask as often
 * as it likes.
 */

export type HitOdds = {
  /** The chance the attack hits, from 0 to 1. */
  hit: number
  /** The chance it is a Critical Hit, from 0 to 1. Part of `hit`. */
  critical: number
  /** The lowest face of the die that hits: 2 to 20. A 1 never does. */
  needs: number
}

const FACES = 20

// One die that must do it alone, the better of two, or the worse of two.
const withMode = (chance: number, mode: RollMode): number => (mode === "advantage" ? 1 - (1 - chance) ** 2 : mode === "disadvantage" ? chance ** 2 : chance)

/**
 * The odds of an attack roll: the d20 and the attack bonus against the Armor Class. A 1 on the die always misses. A 20
 * always hits and is a Critical Hit, and so is a lower face for one whose Critical Hits start there (`criticalFrom`, a
 * Champion's 19). Advantage keeps the higher of two dice and Disadvantage the lower.
 *
 * +5 against Armor Class 15 hits on a 10 or more: 11 faces of 20, so 55%, 79.75% with Advantage, 30.25% with Disadvantage.
 */
export function hitOdds(args: { bonus: number; armorClass: number; mode?: RollMode; criticalFrom?: number }): HitOdds {
  const mode = args.mode ?? "normal"
  const from = Math.max(2, Math.min(FACES, args.criticalFrom ?? FACES))
  // The lowest face that reaches the Armor Class, kept above the 1 that always misses and at or below the first face
  // that hits whatever the Armor Class.
  const needs = Math.max(2, Math.min(from, args.armorClass - args.bonus))
  return { hit: withMode((FACES + 1 - needs) / FACES, mode), critical: withMode((FACES + 1 - from) / FACES, mode), needs }
}

export type SaveOdds = {
  /** The chance the saving throw fails, from 0 to 1: the spell lands in full. */
  fail: number
  /** The lowest face of the die that saves: 1 to 21. 21 when no face does. */
  needs: number
}

/**
 * The odds a saving throw fails: the target's d20 and save bonus against the DC. A 1 and a 20 are only numbers on a
 * save. `mode` is the target's own: Advantage on the save makes it fail less often.
 *
 * +2 against DC 13 saves on an 11 or more, so it fails on 10 faces of 20: 50%, 25% with Advantage, 75% with Disadvantage.
 */
export function saveOdds(args: { dc: number; bonus: number; mode?: RollMode }): SaveOdds {
  const needs = Math.max(1, Math.min(FACES + 1, args.dc - args.bonus))
  const saves = withMode((FACES + 1 - needs) / FACES, args.mode ?? "normal")
  return { fail: 1 - saves, needs }
}

/**
 * The odds as a whole percent for the screen. A chance that is not certain never reads as 0 or 100: a 20 can always
 * hit and a 1 always miss, so the least is 1 and the most 99.
 */
export const percentOf = (chance: number): number => (chance <= 0 ? 0 : chance >= 1 ? 100 : Math.max(1, Math.min(99, Math.round(chance * 100))))
