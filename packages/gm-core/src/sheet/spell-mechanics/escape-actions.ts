import type { ConditionId, SkillId } from "@d20/srd"
import { spellById } from "@d20/srd/spells"
import { isDead, isDown, isIncapacitated } from "../../utils/turn-actors"
import { type Check, checkBonus, type CheckResult, combineModes, resolveCheck, type Roller } from "../check"
import type { ConditionEntry } from "../condition-entry"
import { checkModesFrom, conditionName, withoutCondition } from "../conditions"
import type { ConditionChange } from "../harm"
import { placedOf, type Point, within } from "../space"
import { checkAdds, endConcentration, saveModesFor, spellEnded } from "../spell-effects"
import { heldRule } from "../spell-rules"
import { type Castee, spellcastingFor } from "../spells"

/**
 * Action-based spell escapes and wake-up actions by SRD 5.2.1:
 * - Spell escape checks (Ensnaring Strike, Entangle, Web, Black Tentacles): take an action to make a Strength
 *   (Athletics) check against the caster's spell save DC, freeing the Restrained creature (and ending Concentration
 *   for Ensnaring Strike) on a success. Ensnaring Strike also lets an ally within reach attempt the check.
 * - Shake awake (Sleep, Hypnotic Pattern): a creature within 5 feet takes an action to shake an affected target
 *   free of the spell's effect.
 */

export type SpellEscape = {
  spell: string
  spellName: string
  condition: ConditionId
  skill: SkillId
  dc: number
  casterId?: string
  endsSpell: boolean
  allyCanHelp: boolean
  targetId: string
}

type Escapee = Roller & {
  id: string
  name: string
  type: string
  position?: Point
  dead?: true
  hitPoints?: number
  conditions?: readonly ConditionEntry[]
}

/**
 * Active spell escape check available to `target` (or to an adjacent `helper` when the spell allows an ally within
 * reach to make the check, as Ensnaring Strike does). Returns undefined when no escapable spell condition holds.
 */
export function spellEscapeOf(
  target: Escapee,
  present: readonly Escapee[],
  helper?: Escapee
): SpellEscape | undefined {
  for (const entry of target.conditions ?? []) {
    if (!entry.spell) continue
    const rule = heldRule(entry.spell)?.escape
    if (!rule || rule.condition !== entry.id) continue
    if (helper && helper.id !== target.id) {
      if (!rule.allyCanHelp) continue
      const from = placedOf(helper)
      const to = placedOf(target)
      if (from && to && !within(from, to, 5)) continue
    }
    const caster = entry.source ? present.find((c) => c.id === entry.source) : undefined
    const dc = (caster && spellcastingFor(caster, entry.spell)?.saveDc) ?? 10
    return {
      spell: entry.spell,
      spellName: spellById.get(entry.spell)?.name ?? entry.spell,
      condition: rule.condition,
      skill: rule.skill,
      dc,
      ...(entry.source ? { casterId: entry.source } : {}),
      endsSpell: !!rule.endsSpell,
      allyCanHelp: !!rule.allyCanHelp,
      targetId: target.id,
    }
  }
  return undefined
}

/**
 * Resolve an action taken by `actorId` to escape a spell restraint on themselves (or on `targetId` within reach for
 * spells that permit an ally's help, such as Ensnaring Strike). Rolls Strength (Athletics) against the caster's spell
 * save DC and frees the target on a success.
 */
export function resolveSpellEscape<T extends Castee & { position?: Point }>(args: {
  characters: readonly T[]
  actorId: string
  targetId?: string
  d20: () => number
  roll: (sides: number) => number
}): {
  characters: T[]
  escaped: boolean
  escape?: SpellEscape
  result?: CheckResult
  conditions: ConditionChange[]
  facts: string[]
} {
  let characters = [...args.characters]
  const actor = characters.find((c) => c.id === args.actorId)
  const target = characters.find((c) => c.id === (args.targetId ?? args.actorId))
  if (!actor || !target || isDead(actor) || isDown(actor) || isIncapacitated(actor)) {
    return { characters, escaped: false, conditions: [], facts: [] }
  }
  const escape = spellEscapeOf(target, characters, actor)
  if (!escape) {
    return { characters, escaped: false, conditions: [], facts: [] }
  }
  const check: Check = { kind: "skill", skill: escape.skill }
  const sources = [...checkModesFrom(actor, check, characters), ...saveModesFor(actor, check)]
  const mode = combineModes(sources.map((s) => s.mode))
  const dice = Array.from({ length: mode === "normal" ? 1 : 2 }, () => args.d20())
  const bonus = checkBonus(actor, check)
  const adds = checkAdds(actor, check, args.roll)
  const result = resolveCheck({ dice, bonus, dc: escape.dc, mode, adds })
  const conditions: ConditionChange[] = []
  const facts: string[] = []
  const helperWords = actor.id === target.id ? "" : ` to free ${target.name}`
  if (!result.success) {
    facts.push(
      `${actor.name} FAILS the escape check${helperWords} against ${escape.spellName} (${result.total} against DC ${escape.dc}), and ${target.name} remains ${conditionName(escape.condition)}.`
    )
    return { characters, escaped: false, escape, result, conditions, facts }
  }
  if (escape.endsSpell && escape.casterId) {
    const caster = characters.find((c) => c.id === escape.casterId)
    if (caster?.concentration?.spell === escape.spell) {
      characters = endConcentration(characters, escape.casterId).characters
    }
  }
  characters = characters.map((c) => {
    if (c.id !== target.id) return c
    if (escape.endsSpell) return spellEnded(c, (id) => id === escape.spell)
    const nextConditions = (c.conditions ?? []).filter((entry) => !(entry.id === escape.condition && entry.spell === escape.spell))
    if (nextConditions.length === (c.conditions ?? []).length) return withoutCondition(c, escape.condition).character
    const { conditions: _, ...rest } = c
    return (nextConditions.length ? { ...rest, conditions: nextConditions } : rest) as T
  })
  conditions.push({ target: target.id, condition: escape.condition, ends: true })
  facts.push(
    `${actor.name} SUCCEEDS on the escape check${helperWords} against ${escape.spellName} (${result.total} against DC ${escape.dc}); ${target.name} is no longer ${conditionName(escape.condition)}.`
  )
  return { characters, escaped: true, escape, result, conditions, facts }
}

/** Spells currently on `target` that another creature within 5 feet can end by taking an action to shake them awake. */
export function wakeableSpellsOf(target: { conditions?: readonly ConditionEntry[]; spellEffects?: readonly { spell: string }[] }): string[] {
  const ids = new Set<string>()
  for (const entry of target.conditions ?? []) {
    if (entry.spell && heldRule(entry.spell)?.wakeAction) ids.add(entry.spell)
  }
  for (const effect of target.spellEffects ?? []) {
    if (heldRule(effect.spell)?.wakeAction) ids.add(effect.spell)
  }
  return [...ids]
}

/**
 * Take an action to shake a creature within 5 feet awake / out of a stupor (Sleep, Hypnotic Pattern).
 * Ends each wakeable spell on `targetId` without ending the caster's Concentration on other targets.
 */
export function resolveWakeAction<T extends Castee & { position?: Point }>(args: {
  characters: readonly T[]
  actorId: string
  targetId: string
}): { characters: T[]; woken: boolean; conditions: ConditionChange[]; facts: string[] } {
  const actor = args.characters.find((c) => c.id === args.actorId)
  const target = args.characters.find((c) => c.id === args.targetId)
  if (!actor || !target || actor.id === target.id || isDead(actor) || isDown(actor) || isIncapacitated(actor) || isDead(target)) {
    return { characters: [...args.characters], woken: false, conditions: [], facts: [] }
  }
  const from = placedOf(actor)
  const to = placedOf(target)
  if (from && to && !within(from, to, 5)) {
    return { characters: [...args.characters], woken: false, conditions: [], facts: [`${actor.name} is too far from ${target.name} to shake them awake.`] }
  }
  const wakeable = wakeableSpellsOf(target)
  if (!wakeable.length) return { characters: [...args.characters], woken: false, conditions: [], facts: [] }
  const gone = new Set(wakeable)
  const conditions: ConditionChange[] = (target.conditions ?? [])
    .filter((entry) => entry.spell && gone.has(entry.spell))
    .map((entry) => ({ target: target.id, condition: entry.id, ends: true as const }))
  const updated = spellEnded(target, (id) => gone.has(id))
  const names = wakeable.map((id) => spellById.get(id)?.name ?? id).join(" and ")
  return {
    characters: args.characters.map((c) => (c.id === target.id ? updated : c)),
    woken: true,
    conditions,
    facts: [`${actor.name} shakes ${target.name} awake, ending ${names} on them.`],
  }
}

/**
 * Freedom of Movement: spend 5 feet of movement to automatically escape from nonmagical restraints or a Grappled
 * condition (conditions with no `spell` source).
 */
export function resolveFreedomEscape<T extends Castee & { movementUsed?: number }>(args: {
  characters: readonly T[]
  actorId: string
}): { characters: T[]; escaped: boolean; movementSpent: number; conditions: ConditionChange[]; facts: string[] } {
  const actor = args.characters.find((c) => c.id === args.actorId)
  if (!actor || isDead(actor) || isDown(actor) || isIncapacitated(actor)) {
    return { characters: [...args.characters], escaped: false, movementSpent: 0, conditions: [], facts: [] }
  }
  const hasFreedom = (actor.spellEffects ?? []).some((effect) => !!heldRule(effect.spell)?.freeNonmagicalEscape)
  if (!hasFreedom) return { characters: [...args.characters], escaped: false, movementSpent: 0, conditions: [], facts: [] }
  const nonmagical = (actor.conditions ?? []).filter((entry) => !entry.spell && (entry.id === "grappled" || entry.id === "restrained"))
  if (!nonmagical.length) return { characters: [...args.characters], escaped: false, movementSpent: 0, conditions: [], facts: [] }
  const remaining = (actor.conditions ?? []).filter((entry) => !(!entry.spell && (entry.id === "grappled" || entry.id === "restrained")))
  const { conditions: _, ...rest } = actor
  const updated = {
    ...rest,
    ...(remaining.length ? { conditions: remaining } : {}),
    movementUsed: (actor.movementUsed ?? 0) + 5,
  } as T
  const changes: ConditionChange[] = nonmagical.map((entry) => ({ target: actor.id, condition: entry.id, ends: true }))
  const names = [...new Set(nonmagical.map((entry) => conditionName(entry.id)))].join(" and ")
  return {
    characters: args.characters.map((c) => (c.id === actor.id ? updated : c)),
    escaped: true,
    movementSpent: 5,
    conditions: changes,
    facts: [`${actor.name} spends 5 feet of movement under Freedom of Movement to slip free of ${names}.`],
  }
}
