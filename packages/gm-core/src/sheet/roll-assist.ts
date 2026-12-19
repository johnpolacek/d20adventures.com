import { rollDie as engineDie } from "../utils/game-utils"
import type { Size, SkillId } from "@d20/srd"
import { spellById } from "@d20/srd/spells"
import { z } from "zod"
import type { Shape } from "../types/character"
import { hasFled, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import type { RequiredRoll } from "../validations/roll-requirement-schema"
import { dazedBlocks } from "./actions"
import { blockOf } from "./blocks"
import { combineModes, type RollMode, rollModes } from "./check"
import { classCastingBar } from "./class-rules"
import { dieOf, inspirationUse, withInspirationSpent } from "./classes/bard"
import type { ConditionEntry } from "./condition-entry"
import { hasCondition } from "./conditions"
import { deriveSheet } from "./derive"
import { hasFeature, usesLeft } from "./feature-rules"
import { withoutInspiration } from "./features"
import type { Sheet } from "./sheet"
import { areEnemies, type Side, sameSide } from "./sides"
import { BASE_REACH, placedOf, type Point, within } from "./space"
import { cannotActBySpell, spellBarsCasting, spellSuppressedBy, withConcentration, withSpellEffect } from "./spell-effects"
import { spellsOf } from "./spells"
import type { Concentration, Inspiration, SpellEffect, TurnEffect } from "./turn-effect"

/**
 * Teammate roll assistance right on a pending roll (SRD 5.2.1):
 *
 * - **Help** (p. 183): An able ally (not Dead, Down, Incapacitated, or away) within reach assists an ability check
 *   (must be proficient in the skill or tool; any able ally for a bare ability check) or distracts an enemy within 5 ft
 *   for an attack roll. Grants Advantage (or cancels Disadvantage to normal; Advantage never stacks twice). Consumes
 *   the helper's Action in combat; free outside combat.
 * - **Guidance** (p. 138): An able ally with `guidance` known/prepared within Touch range (5 ft) casts it on an ability
 *   check, adding `+1d4` (rolled deterministically via injected RNG) and setting Concentration on the caster (ending any
 *   prior Concentration spell). Consumes the caster's Action in combat; free outside combat. Does not stack with an
 *   existing Guidance effect on the roller.
 * - **Bardic Inspiration** (p. 32): Either the roller spends a Bardic Inspiration die they already hold, OR an able Bard
 *   ally within 60 ft who can be seen or heard by the roller and has uses left (or Font of Inspiration slot) grants and
 *   applies their die (`1d6`/`1d8`/`1d10`/`1d12` by Bard level) to an ability check, attack roll, or saving throw.
 *   Consumes the held die or the Bard's use (+ Bonus Action in combat). Supports applying after seeing a failed roll
 *   per 2024 SRD rules.
 */

export const HELP_CHECK_RANGE = BASE_REACH
export const HELP_ATTACK_RANGE = BASE_REACH
export const GUIDANCE_RANGE = BASE_REACH
export const BARDIC_INSPIRATION_RANGE = 60

export const rollAssistKindSchema = z.enum(["help", "guidance", "bardic-inspiration"])
export type RollAssistKind = z.infer<typeof rollAssistKindSchema>

export const appliedRollAssistSchema = z.object({
  id: z.string(),
  kind: rollAssistKindSchema,
  by: z.string(),
  byName: z.string(),
  /** Die sides for Guidance (4) or Bardic Inspiration (6/8/10/12). */
  die: z.number().int().min(4).max(12).optional(),
  /** Deterministic die roll added to the total (Guidance or Bardic Inspiration). */
  bonus: z.number().int().min(1).max(12).optional(),
  /** For Bardic Inspiration: spending a held die vs a Bard ally granting one now. */
  source: z.enum(["held", "grant"]).optional(),
  /** For Help: the roll's mode before Help was applied, so toggling Help off before throwing restores it cleanly. */
  previousMode: z.enum(rollModes).optional(),
  /** For Help: the exact reason string added to `roll.reasons`. */
  reason: z.string().optional(),
  /** Whether applying this assist consumed the helper's Action (in combat). */
  actionConsumed: z.literal(true).optional(),
  /** Whether applying this assist consumed the Bard's Bonus Action (in combat). */
  bonusActionConsumed: z.literal(true).optional(),
})
export type AppliedRollAssist = z.infer<typeof appliedRollAssistSchema>

/** Minimal character shape needed to evaluate and apply teammate roll assists. */
export type AssistCharacter = {
  id: string
  name: string
  type?: string
  side?: Side
  yielded?: true
  master?: { id: string; side: "party" | "foe" | "none"; dismissed?: true }
  controlledBy?: "ai"
  sheet?: Sheet
  statBlock?: string
  size?: Size
  hitPoints?: number
  healthPercent?: number
  dead?: true
  fled?: true
  conditions?: readonly ConditionEntry[]
  turnEffects?: readonly TurnEffect[]
  spellEffects?: readonly SpellEffect[]
  concentration?: Concentration
  inspiration?: Inspiration
  featureUses?: Record<string, number>
  spellSlots?: readonly number[]
  actionUsed?: boolean
  bonusActionUsed?: boolean
  movementUsed?: number
  position?: Point
  shape?: Shape
}

/** A roll requirement that may already carry applied assists. */
export type AssistableRoll = RequiredRoll & { assists?: readonly AppliedRollAssist[] }

/** One teammate assistance option available right now on a roll. */
export type RollAssistOption = {
  id: string
  kind: RollAssistKind
  by: string
  byName: string
  /** Compact button label for the roll card (e.g., "Help · Branka (Adv)", "Guidance · Lyra (+1d4)", "Bardic Inspiration · +1d6"). */
  label: string
  /** Rule & resource summary for tooltips. */
  detail: string
  /** For Help: the roll mode after applying Help ("advantage" or "normal" when cancelling Disadvantage). */
  grantsMode?: "advantage" | "normal"
  /** Die size for Guidance (4) or Bardic Inspiration (6/8/10/12). */
  die?: number
  /** For Bardic Inspiration: "held" vs "grant". */
  source?: "held" | "grant"
  /** Turn resource spent when `inCombat` is true. */
  cost?: "action" | "bonus-action"
  /** For Guidance: name of the spell whose Concentration would end on the caster. */
  breaksConcentration?: string
  /** True when this assist may also be applied after seeing a missed throw (Bardic Inspiration per 2024 SRD). */
  afterMiss?: true
}

const BARDIC_FEATURE = "bard-bardic-inspiration"

type RollCategory =
  | { kind: "ability-check"; check: Extract<RequiredRoll, { check: unknown }>["check"] }
  | { kind: "save" }
  | { kind: "attack"; targetId: string | undefined }
  | { kind: "none" }

function rollCategoryOf(roll: RequiredRoll): RollCategory {
  if ("deathSave" in roll || "feature" in roll) return { kind: "none" }
  if ("attack" in roll) return { kind: "attack", targetId: roll.attack.target }
  if ("cast" in roll) {
    const spell = spellById.get(roll.cast.spell)
    return spell?.attack ? { kind: "attack", targetId: roll.cast.targets[0] } : { kind: "none" }
  }
  if ("check" in roll) {
    return roll.check.kind === "save" ? { kind: "save" } : { kind: "ability-check", check: roll.check }
  }
  return { kind: "none" }
}

function isAbleHelper(character: AssistCharacter): boolean {
  return !isDead(character) && !isDown(character) && !isIncapacitated(character) && !hasFled(character) && !cannotActBySpell(character)
}

function inRange(a: AssistCharacter, b: AssistCharacter, feet: number): boolean {
  const from = placedOf(a)
  const to = placedOf(b)
  return !(from && to && !within(from, to, feet))
}

function proficientInSkill(character: AssistCharacter, skill: SkillId): boolean {
  if (character.sheet) return deriveSheet(character.sheet).skills[skill].proficient
  const monster = character.type === "npc" ? blockOf(character) : undefined
  return monster?.skills?.[skill] !== undefined
}

function proficientInTool(character: AssistCharacter, tool: string, skill?: SkillId): boolean {
  if (character.sheet) {
    const derived = deriveSheet(character.sheet)
    if (derived.toolProficiencies.includes(tool)) return true
    if (skill && derived.skills[skill].proficient) return true
    return false
  }
  if (skill) return proficientInSkill(character, skill)
  return false
}

function bardDieOf(sheet: Sheet | undefined): number | undefined {
  if (!sheet) return undefined
  const multiclassBard = sheet.classes?.find((entry) => entry.id === "bard")
  if (multiclassBard) return dieOf({ class: "bard", level: multiclassBard.level })
  return dieOf(sheet)
}

function shortNamesOf(characters: readonly AssistCharacter[]): (character: AssistCharacter) => string {
  const counts = new Map<string, number>()
  for (const c of characters) {
    const first = c.name.trim().split(/\s+/)[0] || c.name
    counts.set(first, (counts.get(first) ?? 0) + 1)
  }
  return (c) => {
    const first = c.name.trim().split(/\s+/)[0] || c.name
    return (counts.get(first) ?? 0) > 1 ? c.name : first
  }
}

function hasExistingHelp(roller: AssistCharacter, target: AssistCharacter | undefined, category: RollCategory, roll: AssistableRoll, applied: readonly AppliedRollAssist[]): boolean {
  if (applied.some((entry) => entry.kind === "help")) return true
  if (roll.reasons?.some((reason) => reason.startsWith("Help from "))) return true
  if (category.kind === "ability-check" && category.check.kind === "skill") {
    const skill = category.check.skill
    if (roller.turnEffects?.some((effect) => effect.id === "helped" && effect.skill === skill)) return true
  }
  if (category.kind === "attack" && target) {
    if (target.turnEffects?.some((effect) => effect.id === "distracted" && effect.by !== roller.id)) return true
  }
  return false
}

/**
 * List every teammate assist (Help, Guidance, Bardic Inspiration) legally available right now for `rollerId`'s pending roll,
 * strictly enforcing SRD 5.2.1 rules for eligibility, range, action economy, senses, and stacking.
 */
export function availableRollAssists(args: {
  characters: readonly AssistCharacter[]
  rollerId: string
  roll: AssistableRoll
  inCombat?: boolean
  /** Override the already-applied assists list (defaults to `roll.assists ?? []`). */
  applied?: readonly AppliedRollAssist[]
  /** When true, only returns assists legal after seeing a missed roll (Bardic Inspiration per 2024 SRD). */
  afterMiss?: boolean
}): RollAssistOption[] {
  const { characters, rollerId, roll, inCombat = false, afterMiss = false } = args
  const roller = characters.find((c) => c.id === rollerId)
  if (!roller || isDead(roller)) return []

  const category = rollCategoryOf(roll)
  if (category.kind === "none") return []

  const applied = args.applied ?? roll.assists ?? []
  const shortName = shortNamesOf(characters)
  const options: RollAssistOption[] = []

  const target = category.kind === "attack" && category.targetId ? characters.find((c) => c.id === category.targetId) : undefined

  // 1. Help (before rolling only; ability checks & attack rolls; Advantage does not stack twice).
  const canHelpRoll = !afterMiss && (category.kind === "ability-check" || category.kind === "attack")
  if (canHelpRoll && roll.mode !== "advantage" && !hasExistingHelp(roller, target, category, roll, applied)) {
    const grantsMode = combineModes([roll.mode, "advantage"]) as "advantage" | "normal"
    for (const ally of characters) {
      if (ally.id === roller.id || !sameSide(ally, roller) || !isAbleHelper(ally)) continue
      if (inCombat && (ally.actionUsed || dazedBlocks(ally, "action"))) continue

      if (category.kind === "ability-check") {
        if (category.check.kind === "skill" && !proficientInSkill(ally, category.check.skill)) continue
        if (category.check.kind === "tool" && !proficientInTool(ally, category.check.tool, category.check.skill)) continue
        if (!inRange(ally, roller, HELP_CHECK_RANGE)) continue
      } else {
        if (!target || isDead(target) || !areEnemies(ally, target)) continue
        if (!inRange(ally, target, HELP_ATTACK_RANGE)) continue
      }

      const name = shortName(ally)
      const effectWord = grantsMode === "advantage" ? "Grants Advantage" : "Cancels Disadvantage"
      const costWord = inCombat ? " · Uses Action" : ""
      options.push({
        id: `help:${ally.id}`,
        kind: "help",
        by: ally.id,
        byName: ally.name,
        label: grantsMode === "advantage" ? `Help · ${name} (Adv)` : `Help · ${name} (Cancels Disadv)`,
        detail: `${ally.name} takes the Help action (${effectWord}${costWord}).`,
        grantsMode,
        ...(inCombat ? { cost: "action" as const } : {}),
      })
    }
  }

  // 2. Guidance (before rolling only; ability checks only; Touch range; Concentration; no double Guidance).
  const hasGuidanceAlready = applied.some((entry) => entry.kind === "guidance") || !!roller.spellEffects?.some((effect) => effect.spell === "guidance")
  if (!afterMiss && category.kind === "ability-check" && !hasGuidanceAlready) {
    const guidanceSpell = spellById.get("guidance")
    for (const ally of characters) {
      if (ally.id === roller.id || !sameSide(ally, roller) || !isAbleHelper(ally)) continue
      if (inCombat && (ally.actionUsed || dazedBlocks(ally, "action"))) continue
      if (!spellsOf(ally).some((known) => known.spell.id === "guidance")) continue
      if (classCastingBar(ally) || spellBarsCasting(ally, guidanceSpell) || spellSuppressedBy(ally, characters)) continue
      if (!inRange(ally, roller, GUIDANCE_RANGE)) continue

      const prevConcId = ally.concentration?.spell
      const breaksConcentration = prevConcId && prevConcId !== "guidance" ? (spellById.get(prevConcId)?.name ?? prevConcId) : undefined
      const name = shortName(ally)
      const parts = ["+1d4", "Concentration"]
      if (inCombat) parts.push("Uses Action")
      if (breaksConcentration) parts.push(`ends ${breaksConcentration}`)

      options.push({
        id: `guidance:${ally.id}`,
        kind: "guidance",
        by: ally.id,
        byName: ally.name,
        label: `Guidance · ${name} (+1d4)`,
        detail: `${ally.name} casts Guidance (${parts.join(" · ")}).`,
        die: 4,
        ...(inCombat ? { cost: "action" as const } : {}),
        ...(breaksConcentration ? { breaksConcentration } : {}),
      })
    }
  }

  // 3. Bardic Inspiration (ability checks, attack rolls, and saving throws; before throwing or after a miss).
  const hasBardicAlready = applied.some((entry) => entry.kind === "bardic-inspiration")
  if (!hasBardicAlready) {
    if (roller.inspiration) {
      const die = roller.inspiration.die
      const giver = characters.find((c) => c.id === roller.inspiration?.by)
      const giverName = giver?.name ?? roller.name
      options.push({
        id: "bardic-inspiration:held",
        kind: "bardic-inspiration",
        by: roller.inspiration.by,
        byName: giverName,
        label: `Bardic Inspiration · +1d${die}`,
        detail: `Spend held Bardic Inspiration die (+1d${die}${giver ? ` from ${giver.name}` : ""}).`,
        die,
        source: "held",
        afterMiss: true,
      })
    } else {
      for (const ally of characters) {
        if (ally.id === roller.id || !sameSide(ally, roller) || !isAbleHelper(ally)) continue
        if (inCombat && (ally.bonusActionUsed || dazedBlocks(ally, "bonus-action"))) continue
        if (!hasFeature(ally, BARDIC_FEATURE)) continue
        const use = inspirationUse(ally)
        if (!use) continue
        const die = bardDieOf(ally.sheet)
        if (!die) continue
        if (!inRange(ally, roller, BARDIC_INSPIRATION_RANGE)) continue
        // SRD 5.2.1: target must be able to see or hear the Bard.
        const canSee = !hasCondition(roller, "blinded") && !hasCondition(ally, "invisible")
        const canHear = !hasCondition(roller, "deafened")
        if (!canSee && !canHear) continue

        const name = shortName(ally)
        const left = usesLeft(ally, BARDIC_FEATURE)
        const parts = [`+1d${die}`]
        if (inCombat) parts.push("Uses Bonus Action")
        if (use.slot) parts.push(`level ${use.slot} slot via Font of Inspiration`)
        else parts.push(`${left} ${left === 1 ? "use" : "uses"} left`)

        options.push({
          id: `bardic-inspiration:${ally.id}`,
          kind: "bardic-inspiration",
          by: ally.id,
          byName: ally.name,
          label: `Bardic Inspiration · ${name} (+1d${die})`,
          detail: `${ally.name} grants Bardic Inspiration (${parts.join(" · ")}).`,
          die,
          source: "grant",
          ...(inCombat ? { cost: "bonus-action" as const } : {}),
          afterMiss: true,
        })
      }
    }
  }

  return options
}

export type ApplyRollAssistInput<T extends AssistCharacter = AssistCharacter, R extends AssistableRoll = AssistableRoll> = {
  characters: readonly T[]
  rollerId: string
  roll: R
  assistId: string
  inCombat?: boolean
  /** Deterministic die roller returning an integer in 1..sides. Defaults to uniform random. */
  rollDie?: (sides: number) => number
  /** Override the already-applied assists list (defaults to `roll.assists ?? []`). */
  applied?: readonly AppliedRollAssist[]
  /** Set true when applying Bardic Inspiration after seeing a missed roll. */
  afterMiss?: boolean
}

export type ApplyRollAssistResult<T extends AssistCharacter = AssistCharacter, R extends AssistableRoll = AssistableRoll> =
  | { problem: string }
  | {
      characters: T[]
      roll: R
      assist: AppliedRollAssist
      add?: { from: string; amount: number }
      name: string
      fact: string
    }

const defaultRollDie = (sides: number) => engineDie(sides)

/**
 * Apply a chosen teammate assist (`help:<id>`, `guidance:<id>`, `bardic-inspiration:held`, or `bardic-inspiration:<id>`)
 * to `rollerId`'s pending roll, returning the updated characters, updated roll, rolled die bonus (if any), and story fact.
 */
export function applyRollAssist<T extends AssistCharacter = AssistCharacter, R extends AssistableRoll = AssistableRoll>(
  args: ApplyRollAssistInput<T, R>
): ApplyRollAssistResult<T, R> {
  const { characters, rollerId, roll, assistId, inCombat = false, afterMiss = false } = args
  const roller = characters.find((c) => c.id === rollerId)
  if (!roller) return { problem: "The roller is not present." }

  const applied = args.applied ?? roll.assists ?? []
  const options = availableRollAssists({ characters, rollerId, roll, inCombat, applied, afterMiss })
  const option = options.find((entry) => entry.id === assistId)
  if (!option) return { problem: "That assistance is not available for this roll." }

  const dieRoller = args.rollDie ?? defaultRollDie

  if (option.kind === "help") {
    const previousMode: RollMode = roll.mode
    const nextMode = combineModes([roll.mode, "advantage"])
    const reason = `Help from ${option.byName}`
    const nextReasons = [...(roll.reasons ?? []), reason]
    const assist: AppliedRollAssist = {
      id: option.id,
      kind: "help",
      by: option.by,
      byName: option.byName,
      previousMode,
      reason,
      ...(inCombat ? { actionConsumed: true as const } : {}),
    }
    const nextCharacters = inCombat
      ? characters.map((c) => (c.id === option.by ? ({ ...c, actionUsed: true } as T) : c))
      : [...characters]
    const nextRoll = { ...roll, mode: nextMode, reasons: nextReasons, assists: [...applied, assist] } as R
    const category = rollCategoryOf(roll)
    const targetName = category.kind === "attack" && category.targetId ? (characters.find((c) => c.id === category.targetId)?.name ?? "the target") : undefined
    const fact = targetName
      ? `${option.byName} takes the Help action to distract ${targetName} for ${roller.name}'s attack.`
      : `${option.byName} takes the Help action to assist ${roller.name}'s ${roll.rollType} check.`
    return { characters: nextCharacters, roll: nextRoll, assist, name: "Help", fact }
  }

  if (option.kind === "guidance") {
    const bonus = dieRoller(4)
    if (!Number.isInteger(bonus) || bonus < 1 || bonus > 4) return { problem: `${bonus} is not a valid d4 roll.` }
    const skill = "check" in roll && roll.check.kind === "skill" ? roll.check.skill : undefined
    const concentrated = withConcentration(characters, option.by, "guidance")
    const nextCharacters = concentrated.map((c) => {
      if (c.id === rollerId) {
        return withSpellEffect(c, { spell: "guidance", by: option.by, turns: 10, ...(skill ? { skill } : {}) }) as T
      }
      if (c.id === option.by && inCombat) {
        return { ...c, actionUsed: true } as T
      }
      return c
    })
    const assist: AppliedRollAssist = {
      id: option.id,
      kind: "guidance",
      by: option.by,
      byName: option.byName,
      die: 4,
      bonus,
      ...(inCombat ? { actionConsumed: true as const } : {}),
    }
    const nextRoll = { ...roll, assists: [...applied, assist] } as R
    const add = { from: "Guidance", amount: bonus }
    const concNote = option.breaksConcentration ? ` Concentration on ${option.breaksConcentration} ends.` : ""
    const fact = `${option.byName} casts Guidance on ${roller.name}, adding +${bonus} (1d4) to the roll.${concNote}`
    return { characters: nextCharacters, roll: nextRoll, assist, add, name: "Guidance", fact }
  }

  // Bardic Inspiration (held die or Bard ally grant)
  const die = option.die ?? 6
  const bonus = dieRoller(die)
  if (!Number.isInteger(bonus) || bonus < 1 || bonus > die) return { problem: `${bonus} is not a valid d${die} roll.` }

  let nextCharacters: T[]
  let fact: string
  if (option.source === "held") {
    nextCharacters = characters.map((c) => (c.id === rollerId ? withoutInspiration(c) : c))
    fact = `${roller.name} expends Bardic Inspiration (1d${die}), adding +${bonus} to the roll.`
  } else {
    nextCharacters = characters.map((c) => {
      if (c.id !== option.by) return c
      const spent = withInspirationSpent(c)
      return inCombat ? ({ ...spent, bonusActionUsed: true } as T) : spent
    })
    fact = `${option.byName} grants ${roller.name} Bardic Inspiration (1d${die}), adding +${bonus} to the roll.`
  }

  const assist: AppliedRollAssist = {
    id: option.id,
    kind: "bardic-inspiration",
    by: option.by,
    byName: option.byName,
    die,
    bonus,
    source: option.source,
    ...(option.source === "grant" && inCombat ? { bonusActionConsumed: true as const } : {}),
  }
  const nextRoll = { ...roll, assists: [...applied, assist] } as R
  const add = { from: "Bardic Inspiration", amount: bonus }
  return { characters: nextCharacters, roll: nextRoll, assist, add, name: "Bardic Inspiration", fact }
}

/**
 * Untoggle an un-rolled assist (Help) on a pending roll before the d20 is thrown.
 * Rolled assists (Guidance, Bardic Inspiration) cannot be undone once their die has been cast.
 */
export function removeRollAssist<T extends AssistCharacter = AssistCharacter, R extends AssistableRoll = AssistableRoll>(args: {
  characters: readonly T[]
  roll: R
  assistId: string
  applied?: readonly AppliedRollAssist[]
}): { problem: string } | { characters: T[]; roll: R } {
  const { characters, roll, assistId } = args
  const applied = args.applied ?? roll.assists ?? []
  const existing = applied.find((entry) => entry.id === assistId)
  if (!existing) return { problem: "That assistance is not applied to this roll." }
  if (existing.kind !== "help") return { problem: `${existing.kind === "guidance" ? "Guidance" : "Bardic Inspiration"} has already been rolled and cannot be undone.` }

  const nextAssists = applied.filter((entry) => entry.id !== assistId)
  const nextReasons = (roll.reasons ?? []).filter((reason) => reason !== existing.reason)
  const { assists: _a, reasons: _r, ...rest } = roll
  const nextRoll = {
    ...rest,
    mode: existing.previousMode ?? "normal",
    ...(nextReasons.length ? { reasons: nextReasons } : {}),
    ...(nextAssists.length ? { assists: nextAssists } : {}),
  } as R

  const nextCharacters = existing.actionConsumed
    ? characters.map((c) => (c.id === existing.by ? ({ ...c, actionUsed: false } as T) : c))
    : [...characters]

  return { characters: nextCharacters, roll: nextRoll }
}

/** Named dice bonuses already rolled by applied Guidance assists on a pending roll. */
export function assistAddsOf(roll: AssistableRoll | null | undefined): { from: string; amount: number }[] {
  if (!roll?.assists?.length) return []
  return roll.assists.flatMap((assist) => (assist.kind === "guidance" && assist.bonus !== undefined ? [{ from: "Guidance", amount: assist.bonus }] : []))
}

/** Rolled Bardic Inspiration bonus already applied on a pending roll, if any. */
export function assistInspiredOf(roll: AssistableRoll | null | undefined): number | undefined {
  return roll?.assists?.find((assist) => assist.kind === "bardic-inspiration" && assist.bonus !== undefined)?.bonus
}
