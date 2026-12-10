import { spellById } from "@d20/srd/spells"
import { attacksOf } from "./attack"
import type { Roller } from "./check"
import { cannotMove, type Afflicted } from "./conditions"
import { withConcentration } from "./spell-effects"
import { type Castee, castCost, withCastSpent } from "./spells"
import type { Concentration, TurnEffect } from "./turn-effect"

/**
 * Ready [Action] (SRD 5.2.1, p. 187):
 * Take the Ready action on your turn to wait for a perceivable trigger before the start of your next turn, then act
 * with your Reaction right after the trigger finishes.
 *
 * - Ready an attack: one weapon/Unarmed Strike attack (Extra Attack applies only on your turn).
 * - Ready a spell: must have a casting time of an Action; resources (slot / item / free cast) are expended immediately,
 *   and holding the spell's energy requires Concentration until the start of your next turn. If Concentration breaks
 *   before the trigger occurs, the spell dissipates with no effect (handled in ./spell-effects `endConcentration`).
 * - Ready movement: move up to your Speed when the trigger occurs.
 *
 * Stored in `turnEffects` with `turns: 1` using an encoded `id` (`ready:...`) so it stays 100% compatible with both
 * hosts' schemas and lapses automatically at the start of the readier's next turn.
 */

export const READY_TRIGGERS = ["approaches", "attacks", "casts", "acts"] as const
export type ReadyTrigger = (typeof READY_TRIGGERS)[number]

export type ReadyAction =
  | { kind: "attack"; weapon: string; trigger: ReadyTrigger; target?: string }
  | { kind: "spell"; spell: string; slot: number; trigger: ReadyTrigger; target?: string }
  | { kind: "move"; trigger: ReadyTrigger; target?: string }

const READY_PREFIX = "ready:"

export function encodeReady(ready: ReadyAction): string {
  const target = ready.target ?? ""
  if (ready.kind === "attack") return `${READY_PREFIX}attack:${ready.weapon}:${ready.trigger}:${target}`
  if (ready.kind === "spell") return `${READY_PREFIX}spell:${ready.spell}:${ready.slot}:${ready.trigger}:${target}`
  return `${READY_PREFIX}move:${ready.trigger}:${target}`
}

export function decodeReady(id: string): ReadyAction | undefined {
  if (!id.startsWith(READY_PREFIX)) return undefined
  const parts = id.slice(READY_PREFIX.length).split(":")
  const [kind] = parts
  if (kind === "attack" && parts.length >= 4) {
    const [, weapon, trigger, target] = parts
    if (!weapon || !(READY_TRIGGERS as readonly string[]).includes(trigger)) return undefined
    return { kind: "attack", weapon, trigger: trigger as ReadyTrigger, ...(target ? { target } : {}) }
  }
  if (kind === "spell" && parts.length >= 5) {
    const [, spell, slotStr, trigger, target] = parts
    const slot = Number(slotStr)
    if (!spell || !Number.isInteger(slot) || slot < 0 || !(READY_TRIGGERS as readonly string[]).includes(trigger)) return undefined
    return { kind: "spell", spell, slot, trigger: trigger as ReadyTrigger, ...(target ? { target } : {}) }
  }
  if (kind === "move" && parts.length >= 3) {
    const [, trigger, target] = parts
    if (!(READY_TRIGGERS as readonly string[]).includes(trigger)) return undefined
    return { kind: "move", trigger: trigger as ReadyTrigger, ...(target ? { target } : {}) }
  }
  return undefined
}

/** Whether a turn effect encodes a readied spell for `spellId`. */
export function isReadiedSpellEffect(effect: Pick<TurnEffect, "id">, spellId: string): boolean {
  const decoded = decodeReady(effect.id)
  return decoded?.kind === "spell" && decoded.spell === spellId
}

/** The action a character currently has Readied, if any. */
export function readiedOf(character: { turnEffects?: readonly TurnEffect[] }): ReadyAction | undefined {
  for (const effect of character.turnEffects ?? []) {
    const decoded = decodeReady(effect.id)
    if (decoded) return decoded
  }
  return undefined
}

/** Strip any readied action turn effect from a character. */
export function withoutReady<T extends { turnEffects?: readonly TurnEffect[] }>(character: T): T {
  if (!character.turnEffects?.some((effect) => effect.id.startsWith(READY_PREFIX))) return character
  const turnEffects = character.turnEffects.filter((effect) => !effect.id.startsWith(READY_PREFIX))
  const { turnEffects: _, ...rest } = character
  return (turnEffects.length ? { ...rest, turnEffects } : rest) as T
}

const TRIGGER_WORDS: Record<ReadyTrigger, string> = {
  approaches: "an enemy approaches",
  attacks: "an enemy attacks",
  casts: "an enemy casts a spell",
  acts: "an enemy acts",
}

export function readyWords(ready: ReadyAction): string {
  const when = TRIGGER_WORDS[ready.trigger]
  if (ready.kind === "attack") return `Ready (${ready.weapon} when ${when})`
  if (ready.kind === "spell") return `Ready (${spellById.get(ready.spell)?.name ?? ready.spell} when ${when})`
  return `Ready (move when ${when})`
}

type Readier = Afflicted &
  Roller & {
    id: string
    name: string
    type: string
    turnEffects?: readonly TurnEffect[]
    concentration?: Concentration
    spellSlots?: readonly number[]
    featureUses?: Record<string, number>
  }

/**
 * Prepare a Ready action on the actor's turn.
 * Validates weapons, spell casting time (Action only per SRD 5.2.1), and spell cost; immediately expends a readied
 * spell's slot/use and starts Concentration on it; stores the encoded `ready:` turnEffect until next turn start.
 */
export function prepareReady<T extends Readier>(args: {
  characters: readonly T[]
  actorId: string
  ready: ReadyAction
}): { characters: T[]; fact?: string; problem?: string } {
  const actor = args.characters.find((character) => character.id === args.actorId)
  if (!actor) return { characters: [...args.characters], problem: "Character not found." }
  let characters = [...args.characters]
  const put = (after: T) => {
    characters = characters.map((character) => (character.id === after.id ? after : character))
  }
  const { ready } = args
  if (ready.kind === "attack") {
    const weapon = attacksOf(actor).find((attack) => attack.id === ready.weapon)
    if (!weapon) return { characters, problem: `${actor.name} does not have ${ready.weapon} ready to attack with.` }
    const cleaned = withoutReady(actor)
    put({ ...cleaned, turnEffects: [...(cleaned.turnEffects ?? []), { id: encodeReady(ready), by: actor.id, turns: 1 }] })
    return {
      characters,
      fact: `${actor.name} takes the Ready action, preparing to strike with ${weapon.name} as a Reaction when ${TRIGGER_WORDS[ready.trigger]}.`,
    }
  }
  if (ready.kind === "move") {
    if (cannotMove(actor)) return { characters, problem: `${actor.name} cannot move right now.` }
    const cleaned = withoutReady(actor)
    put({ ...cleaned, turnEffects: [...(cleaned.turnEffects ?? []), { id: encodeReady(ready), by: actor.id, turns: 1 }] })
    return {
      characters,
      fact: `${actor.name} takes the Ready action, preparing to move away as a Reaction when ${TRIGGER_WORDS[ready.trigger]}.`,
    }
  }
  // Ready a spell: must have a casting time of an Action, expends slot/use now, and requires Concentration.
  const spell = spellById.get(ready.spell)
  if (!spell) return { characters, problem: `"${ready.spell}" is not a known spell.` }
  if (spell.castingTime.unit !== "action") {
    return { characters, problem: `${spell.name} cannot be Readied: only spells with a casting time of an Action can be Readied.` }
  }
  const checked = castCost(actor as unknown as Castee, spell.id, false, ready.slot || undefined)
  if ("problem" in checked) return { characters, problem: checked.problem }
  const slot = checked.cost.kind === "slot" ? checked.cost.level : spell.level
  const paid = withCastSpent(actor as unknown as Castee, checked.cost) as unknown as T
  put(paid)
  // Holding a readied spell's energy requires Concentration (dropping any existing Concentration).
  characters = withConcentration(characters as unknown as Castee[], actor.id, spell.id) as unknown as T[]
  const nowActor = characters.find((character) => character.id === actor.id) as T
  const cleaned = withoutReady(nowActor)
  const stored: ReadyAction = { kind: "spell", spell: spell.id, slot, trigger: ready.trigger, ...(ready.target ? { target: ready.target } : {}) }
  put({ ...cleaned, turnEffects: [...(cleaned.turnEffects ?? []), { id: encodeReady(stored), by: actor.id, turns: 1 }] })
  return {
    characters,
    fact: `${actor.name} takes the Ready action, casting and holding ${spell.name} (Concentration) to release as a Reaction when ${TRIGGER_WORDS[ready.trigger]}.`,
  }
}
