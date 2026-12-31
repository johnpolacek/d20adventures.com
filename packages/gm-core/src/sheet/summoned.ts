import { rollDie as engineDie } from "../utils/game-utils"
import type { SkillId } from "@d20/srd"
import { skillById } from "@d20/srd/skills"
import { spellById } from "@d20/srd/spells"
import { z } from "zod"
import type { StoryBeat, StoryBy } from "../story/beats"
import { moveBeats } from "../story/beats"
import { storyNames } from "../story/render"
import { attackBeat, castBeats, concentrationBeat } from "../story/turn"
import type { CompanionKind, Master } from "../types/character"
import { hasFled, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import type { RequiredAttack, RequiredRoll } from "../validations/roll-requirement-schema"
import { afterRoll, takeAction } from "./actions"
import { type Attack, attacksOf, strike, strikeFacts } from "./attack"
import { attackAfter, attackRequirement, followingRoll, type InScene } from "./attack-roll"
import { blockOf, statBlockById } from "./blocks"
import { checkBonus } from "./check"
import { classConcentrationModes } from "./class-rules"
import type { ConditionEntry } from "./condition-entry"
import { cannotMove, conditionsAtEncounterEnd } from "./conditions"
import { afterHarm, type DeathRules } from "./death"
import { d20sOf } from "./dice"
import { withStartingHitPoints } from "./hit-points"
import { rollInitiative } from "./initiative"
import { masterOf } from "./masters"
import { moveBudget, takeMove } from "./moves"
import type { EncounterFloor } from "./placement"
import { areEnemies, sameSide } from "./sides"
import type { Lighting } from "./sight"
import { BASE_REACH, between, feetBetween, type Floor, type Point, speedOf, standingRoom, walkOver } from "./space"
import { besideOne } from "./stand-spot"
import { settleConcentration, spellEffectsAtEncounterEnd } from "./spell-effects"
import type { Summon } from "./spell-rules"
import { blockActionsOf, blockActionWords, resolveBlockAction } from "./stat-block-actions"
import type { Concentration, SpellEffect, TurnEffect } from "./turn-effect"
import { slotFlags, withSlot } from "./turn-slot"

type Joined = {
  id: string
  name: string
  type: string
  statBlock?: string
  initiative?: number
  position?: Point
  isComplete?: boolean
  hasReplied?: boolean
  dead?: true
  fled?: true
  hitPoints?: number
  healthPercent?: number
  master?: Master
  conditions?: readonly ConditionEntry[]
  spellEffects?: readonly SpellEffect[]
  concentration?: Concentration
  turnEffects?: readonly TurnEffect[]
}

/** Normalized persistence and ownership metadata for a summoned creature or companion. */
export type SummonPersistence = {
  summonerId: string
  companionKind: CompanionKind
  persistsAcrossScenes: boolean
  expiresOnLongRest: boolean
  dismissed: boolean
}

const PERSISTENCE_BY_SPELL: Readonly<Record<string, { companionKind: CompanionKind; persistsAcrossScenes: boolean; expiresOnLongRest?: boolean }>> = {
  "find-familiar": { companionKind: "familiar", persistsAcrossScenes: true },
  "wild-companion": { companionKind: "familiar", persistsAcrossScenes: true, expiresOnLongRest: true },
  "find-steed": { companionKind: "steed", persistsAcrossScenes: true },
  "summon-dragon": { companionKind: "summon", persistsAcrossScenes: true },
  "giant-insect": { companionKind: "summon", persistsAcrossScenes: true },
  "animate-objects": { companionKind: "summon", persistsAcrossScenes: false },
  "finger-of-death": { companionKind: "summon", persistsAcrossScenes: true },
  "animate-dead": { companionKind: "summon", persistsAcrossScenes: true, expiresOnLongRest: true },
}

const SHARES_INITIATIVE_SPELLS = new Set(["find-steed", "summon-dragon", "giant-insect", "animate-objects"])

/** Default persistence metadata inferred from a summoning spell or feature id. */
export function summonPersistenceFor(spellId: string): { companionKind: CompanionKind; persistsAcrossScenes: boolean; expiresOnLongRest: boolean } {
  const known = PERSISTENCE_BY_SPELL[spellId]
  if (known) {
    return {
      companionKind: known.companionKind,
      persistsAcrossScenes: known.persistsAcrossScenes,
      expiresOnLongRest: Boolean(known.expiresOnLongRest),
    }
  }
  const duration = spellById.get(spellId)?.duration
  const persists = !duration || duration.kind !== "timed" || (duration.unit !== "round" && !(duration.unit === "minute" && (duration.amount ?? 1) <= 1))
  return { companionKind: "summon", persistsAcrossScenes: persists, expiresOnLongRest: false }
}

/** Whether a summoned creature shares its summoner's Initiative count rather than rolling its own. */
export const sharesSummonerInitiative = (spellId: string): boolean => SHARES_INITIATIVE_SPELLS.has(spellId)

/** Normalized persistence metadata read from a summoned character's `master` binding. */
export function summonMetaOf(character: { master?: Master }): SummonPersistence | undefined {
  const master = character.master
  if (!master?.summoned) return undefined
  const fallback = summonPersistenceFor(master.spell)
  return {
    summonerId: master.summonerId ?? master.id,
    companionKind: master.companionKind ?? fallback.companionKind,
    persistsAcrossScenes: master.persistsAcrossScenes ?? fallback.persistsAcrossScenes,
    expiresOnLongRest: master.expiresOnLongRest ?? fallback.expiresOnLongRest,
    dismissed: master.dismissed === true,
  }
}

/**
 * Everyone with the creatures a cast summons joined (../spell-rules `summons`). Each is an NPC with its stat block at
 * its full Hit Points, bound to the caster, and standing beside the caster or the one it rose from. One that shares
 * its caster's Initiative is put right after them in the list, so it takes its turn right after theirs: the order is
 * sorted by Initiative and keeps the list's order between equals. One that rolls its own Initiative is put by it. One
 * summoned after its caster has acted this round acts this round too, right after them, unless it `waits` or its own
 * Initiative is above theirs.
 */
export function withSummoned<T extends Joined>(args: {
  characters: readonly T[]
  casterId: string
  spell: string
  summons: readonly Summon[]
  d20: () => number
  floor?: Floor
}): { characters: T[]; facts: string[] } {
  const caster = args.characters.find((character) => character.id === args.casterId)
  if (!caster || !args.summons.length) return { characters: [...args.characters], facts: [] }
  const name = spellById.get(args.spell)?.name ?? args.spell
  const defaults = summonPersistenceFor(args.spell)
  let characters = [...args.characters]
  const facts: string[] = []
  // A second casting calls fresh creatures: the ids count on from those this caster already called with it.
  const called = characters.filter((character) => character.master?.summoned && character.master.id === caster.id && character.master.spell === args.spell).length
  for (const [index, summon] of args.summons.entries()) {
    const block = statBlockById(summon.statBlock)
    if (!block) continue
    const from = characters.find((character) => character.id === summon.beside)?.position ?? caster.position
    const taken = characters.flatMap((character) => (character.position ? [character.position] : []))
    const position = from ? (args.floor ? besideOne(args.floor, from, taken) : standingRoom([], taken, from, from)) : undefined
    const companionKind = summon.companionKind ?? defaults.companionKind
    const persistsAcrossScenes = summon.persistsAcrossScenes ?? defaults.persistsAcrossScenes
    const expiresOnLongRest = summon.expiresOnLongRest ?? defaults.expiresOnLongRest
    const base = {
      id: `${caster.id}-${args.spell}-${called + index + 1}`,
      name: summon.name,
      type: "npc" as const,
      image: "",
      archetype: block.name,
      race: block.type,
      appearance: `${block.name}, called by ${caster.name}'s ${name}.`,
      statBlock: summon.statBlock,
      master: masterOf(caster, args.spell, true, {
        summonerId: caster.id,
        companionKind,
        persistsAcrossScenes,
        ...(expiresOnLongRest ? { expiresOnLongRest: true } : {}),
      }),
      ...(summon.spellEffects?.length ? { spellEffects: [...summon.spellEffects] } : {}),
      ...(position ? { position } : {}),
    }
    const initiative = summon.initiative === "after" ? (caster.initiative ?? 0) : rollInitiative({ type: "npc", statBlock: summon.statBlock }, args.d20())
    // One on its own Initiative above its caster's has had its place this round, and acts from the next.
    const waits = !!summon.waits || (summon.initiative === "own" && initiative > (caster.initiative ?? 0))
    const joined = withStartingHitPoints({ ...base, initiative, ...slotFlags({ phase: waits ? "complete" : "pending" }) }) as unknown as T
    // Right after the caster and any it called before, or at the end, where Initiative alone puts it.
    const at =
      summon.initiative === "after"
        ? characters.findIndex((character) => character.id === caster.id) +
          1 +
          characters.filter((character) => character.master?.id === caster.id && character.initiative === caster.initiative).length
        : characters.length
    characters = [...characters.slice(0, at), joined, ...characters.slice(at)]
    facts.push(
      `${summon.name} appears beside ${characters.find((character) => character.id === summon.beside)?.name ?? caster.name}, called by ${caster.name}'s ${name}. It is ${caster.name}'s ally and obeys them, and it ${summon.initiative === "after" ? "takes its turn right after theirs" : `acts on its own Initiative, ${initiative}`}${waits ? ", from the next round" : ""}.`
    )
  }
  return { characters, facts }
}

/**
 * Whether a summoned familiar, steed, summon, or companion from the previous encounter should travel with its summoner
 * into the next encounter:
 * - Alive (not dead, not at 0 HP) and not permanently dismissed/fled.
 * - Marked `persistsAcrossScenes` (either explicitly on `master` or by spell duration rules).
 * - Its summoner is present in `nextCharacters`, alive, and not fled.
 * - If its spell requires Concentration, the summoner is still concentrating on that spell (combat-only 1-minute spells
 *   and non-Concentration 1-minute Dragon Companion castings expire before this check).
 */
export function shouldCarrySummonAcrossScenes<T extends Joined>(summon: T, nextCharacters: readonly T[]): boolean {
  const meta = summonMetaOf(summon)
  if (!meta || !meta.persistsAcrossScenes) return false
  if (isDead(summon) || isDown(summon) || summon.fled) return false
  const summoner = nextCharacters.find((character) => character.id === meta.summonerId)
  if (!summoner || isDead(summoner) || summoner.fled) return false
  const spell = spellById.get(summon.master!.spell)
  if (spell?.duration.concentration && summoner.concentration?.spell !== summon.master!.spell) return false
  return true
}

/**
 * Carries living persistent familiars, steeds, companions, and long-duration summons across an encounter transition.
 * Preserves current HP, lasting conditions, form (`statBlock`), name, feature uses, Temporary Hit Points, and summoner
 * link (including pocket-dimension `dismissed` state). Resets turn slots, clears encounter-only `turnEffects`, and
 * updates Initiative (sharing the summoner's new Initiative or rolling its own). When moving to a new set, clears old
 * positions so `placeCharacters` places each companion cleanly beside its summoner.
 */
export function carrySummonsAcrossScenes<T extends Joined>(args: {
  existingNpcs?: readonly T[]
  existingPlayers?: readonly Partial<T>[]
  nextCharacters: readonly T[]
  sameSet?: boolean
  d20: () => number
}): T[] {
  let characters = [...args.nextCharacters]
  for (const summoned of args.existingNpcs ?? []) {
    if (!summoned.master?.summoned) continue
    if (characters.some((character) => character.id === summoned.id)) continue
    if (!shouldCarrySummonAcrossScenes(summoned, characters)) continue
    const meta = summonMetaOf(summoned)!
    const summoner = characters.find((character) => character.id === meta.summonerId)
    if (!summoner) continue
    const beforeSummoner = [...(args.existingNpcs ?? []), ...(args.existingPlayers ?? [])].find((character) => character.id === meta.summonerId)
    const sharesInit =
      sharesSummonerInitiative(summoned.master.spell) ||
      (summoned.master.spell !== "find-familiar" &&
        summoned.master.spell !== "wild-companion" &&
        beforeSummoner?.initiative !== undefined &&
        summoned.initiative === beforeSummoner.initiative)
    const lasting = spellEffectsAtEncounterEnd({ spellEffects: summoned.spellEffects, concentration: summoned.concentration }, { sameSet: args.sameSet })
    const keptConditions = conditionsAtEncounterEnd({ conditions: summoned.conditions }, { sameSet: args.sameSet }).conditions
    const normalizedMaster: Master = {
      ...summoned.master,
      summonerId: meta.summonerId,
      companionKind: meta.companionKind,
      persistsAcrossScenes: meta.persistsAcrossScenes,
      ...(meta.expiresOnLongRest ? { expiresOnLongRest: true } : {}),
      ...(meta.dismissed ? { dismissed: true as const } : {}),
    }
    const { position: prevPosition, turnEffects: _, conditions: _c, spellEffects: _s, concentration: _k, ...rest } = summoned
    const carried = withSlot(
      {
        ...rest,
        master: normalizedMaster,
        initiative: sharesInit ? (summoner.initiative ?? 0) : rollInitiative({ type: "npc", statBlock: summoned.statBlock }, args.d20()),
        ...(keptConditions ? { conditions: keptConditions } : {}),
        ...(lasting.spellEffects ? { spellEffects: lasting.spellEffects } : {}),
        ...(lasting.concentration ? { concentration: lasting.concentration } : {}),
        ...(!meta.dismissed && args.sameSet && prevPosition ? { position: prevPosition } : {}),
      } as T,
      { phase: "pending" }
    ) as T
    if (sharesInit) {
      const at =
        characters.findIndex((character) => character.id === summoner.id) +
        1 +
        characters.filter((character) => character.master?.summoned && (character.master.summonerId ?? character.master.id) === summoner.id && character.initiative === summoner.initiative).length
      characters = [...characters.slice(0, at), carried, ...characters.slice(at)]
    } else {
      characters.push(carried)
    }
  }
  return characters
}

/**
 * Cleans up summoned companions marked `expiresOnLongRest` (such as Druid Wild Companion or Animate Dead minions) when
 * their summoner finishes a Long Rest. Idempotent: skips any already marked `fled` or dead.
 */
export function expireSummonsOnLongRest<T extends Joined>(
  characters: readonly T[],
  restedHeroIds: ReadonlySet<string>
): { characters: T[]; expired: { summonerId: string; summonId: string; fact: string }[] } {
  const expired: { summonerId: string; summonId: string; fact: string }[] = []
  const next = characters.map((character) => {
    const meta = summonMetaOf(character)
    if (!meta || !meta.expiresOnLongRest || character.fled || isDead(character)) return character
    if (!restedHeroIds.has(meta.summonerId)) return character
    const fact = `${character.name} vanishes as the Long Rest finishes.`
    expired.push({ summonerId: meta.summonerId, summonId: character.id, fact })
    return { ...character, fled: true as const }
  })
  return { characters: next, expired }
}

/**
 * Dismisses a familiar to its pocket dimension (default for familiars) or dismisses any summon permanently (`fled: true`).
 */
export function dismissSummon<T extends Joined>(
  characters: readonly T[],
  summonId: string,
  options?: { forever?: boolean }
): { characters: T[]; fact?: string; problem?: string } {
  const summon = characters.find((character) => character.id === summonId)
  const meta = summon ? summonMetaOf(summon) : undefined
  if (!summon || !meta || isDead(summon) || summon.fled) return { characters: [...characters], problem: "That companion is not available to dismiss." }
  const summoner = characters.find((character) => character.id === meta.summonerId)
  const ownerName = summoner?.name ?? "Its summoner"
  const pocket = meta.companionKind === "familiar" && !options?.forever
  if (pocket && meta.dismissed) return { characters: [...characters], problem: `${summon.name} is already dismissed to its pocket dimension.` }
  const next = characters.map((character) => {
    if (character.id !== summon.id) return character
    const { position: _, ...withoutPosition } = character
    if (pocket) {
      return withSlot(
        {
          ...withoutPosition,
          master: { ...character.master!, dismissed: true as const },
        } as T,
        { phase: "complete" }
      ) as T
    }
    return withSlot({ ...withoutPosition, fled: true as const } as T, { phase: "complete" }) as T
  })
  const fact = pocket
    ? `${ownerName} dismisses ${summon.name} to its pocket dimension.`
    : `${ownerName} dismisses ${summon.name}, and it vanishes.`
  return { characters: next, fact }
}

/**
 * Recalls a temporarily dismissed familiar from its pocket dimension into an unoccupied space beside its summoner.
 */
export function recallSummon<T extends Joined>(
  characters: readonly T[],
  summonId: string,
  floor?: Floor
): { characters: T[]; fact?: string; problem?: string } {
  const summon = characters.find((character) => character.id === summonId)
  const meta = summon ? summonMetaOf(summon) : undefined
  if (!summon || !meta || !meta.dismissed || isDead(summon) || summon.fled) {
    return { characters: [...characters], problem: "That familiar is not currently in its pocket dimension." }
  }
  const summoner = characters.find((character) => character.id === meta.summonerId)
  if (!summoner || isDead(summoner) || summoner.fled) {
    return { characters: [...characters], problem: "Its summoner is not here to recall it." }
  }
  const taken = characters.flatMap((character) => (character.id !== summon.id && character.position && !isDead(character) && !character.fled ? [character.position] : []))
  const position = summoner.position ? (floor ? besideOne(floor, summoner.position, taken) : standingRoom([], taken, summoner.position, summoner.position)) : undefined
  const { dismissed: _, ...activeMaster } = summon.master!
  const next = characters.map((character) =>
    character.id === summon.id
      ? ({
          ...character,
          master: activeMaster,
          ...(position ? { position } : {}),
        } as T)
      : character
  )
  return { characters: next, fact: `${summoner.name} recalls ${summon.name} from its pocket dimension.` }
}

/** Structured command a player can issue on their familiar, steed, summon, or animal companion's turn (or outside combat). */
export const summonCommandSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("attack"), weaponId: z.string().min(1), targetId: z.string().min(1) }),
  z.object({ kind: z.literal("action"), actionId: z.string().min(1), targets: z.array(z.string().min(1)).optional() }),
  z.object({ kind: z.literal("help"), targetId: z.string().min(1), skill: z.string().min(1).optional() }),
  z.object({ kind: z.literal("move"), to: z.string().min(1).optional(), point: z.object({ x: z.number(), y: z.number() }).optional() }),
  z.object({ kind: z.literal("dash"), to: z.string().min(1).optional(), point: z.object({ x: z.number(), y: z.number() }).optional() }),
  z.object({ kind: z.literal("disengage"), to: z.string().min(1).optional(), point: z.object({ x: z.number(), y: z.number() }).optional() }),
  z.object({ kind: z.literal("dodge") }),
  z.object({ kind: z.literal("dismiss"), forever: z.boolean().optional() }),
  z.object({ kind: z.literal("recall") }),
  z.object({ kind: z.literal("auto") }),
])
export type SummonCommand = z.infer<typeof summonCommandSchema>

export type SummonAttackOption = {
  weaponId: string
  name: string
  kind: Attack["kind"]
  bonus: number
  damage: string
  reach?: number
  range?: { normal: number; long?: number }
  targets: { id: string; name: string; distance?: number; requiresMove?: boolean }[]
}

export type SummonBlockActionOption = {
  actionId: string
  name: string
  summary: string
  targets: { id: string; name: string; distance?: number }[]
}

export type SummonHelpOption = {
  kind: "attack" | "check"
  targetId: string
  targetName: string
  skill?: SkillId
  skillName?: string
  distance?: number
  requiresMove?: boolean
}

export type SummonMoveOption = {
  id: string
  label: string
  kind: "place" | "ally" | "foe"
  distance?: number
}

export type SummonCommandOptions = {
  summonId: string
  summonName: string
  summonerId: string
  summonerName: string
  companionKind: CompanionKind
  dismissed: boolean
  canAttack: boolean
  attackBlockedReason?: string
  attacks: SummonAttackOption[]
  blockActions: SummonBlockActionOption[]
  help: SummonHelpOption[]
  moves: SummonMoveOption[]
  speed: number
  canDodge: boolean
  canDash: boolean
  canDisengage: boolean
  canDismiss: boolean
  dismissToPocket: boolean
  canRecall: boolean
  canAuto: boolean
}

/** SRD 5.2.1: "A familiar can't attack, but it can take other actions as normal." */
export const FAMILIAR_NO_ATTACK = "A familiar can't attack, but it can take other actions as normal."

const isFamiliarMeta = (meta: SummonPersistence): boolean => meta.companionKind === "familiar"

const formatDamage = (attack: Attack): string =>
  attack.damage.map((part) => `${part.dice ?? part.amount ?? 0} ${part.type}`).join(" + ")

const summonSpeedOf = (creature: Joined): number => {
  const block = blockOf(creature as Parameters<typeof blockOf>[0])
  const speeds = [speedOf(creature as Parameters<typeof speedOf>[0]) ?? 0, block?.speed?.fly ?? 0, block?.speed?.climb ?? 0, block?.speed?.swim ?? 0]
  return Math.max(...speeds)
}

const summonMoveBudgetOf = (creature: Joined, characters: readonly Joined[], dash = false): number => {
  if (cannotMove(creature as Parameters<typeof cannotMove>[0])) return 0
  const base = Math.max(moveBudget(creature as Parameters<typeof moveBudget>[0], characters as Parameters<typeof moveBudget>[1]), summonSpeedOf(creature))
  return dash ? base * 2 : base
}

/**
 * Returns every legal structured command option for a summoned familiar, steed, summon, or companion given the current
 * cast and optional encounter floor. Enforces SRD 5.2.1 rules (familiars cannot attack, Help checks require proficiency,
 * Help attack requires reaching within 5 ft, pocket-dimension dismiss/recall for familiars).
 */
export function summonCommandOptions<T extends Joined>(
  creature: T,
  characters: readonly T[],
  floor?: EncounterFloor
): SummonCommandOptions {
  const meta = summonMetaOf(creature) ?? {
    summonerId: creature.master?.id ?? "",
    companionKind: "summon" as CompanionKind,
    persistsAcrossScenes: false,
    expiresOnLongRest: false,
    dismissed: false,
  }
  const summoner = characters.find((c) => c.id === meta.summonerId)
  const summonerName = summoner?.name ?? "Summoner"
  const active = !meta.dismissed && !isDead(creature) && !isDown(creature) && !creature.fled && !isIncapacitated(creature)
  const speed = active ? summonMoveBudgetOf(creature, characters, false) : 0
  const canAttack = active && !isFamiliarMeta(meta)
  const enemies = characters.filter((other) => other.id !== creature.id && !isDead(other) && !isDown(other) && !hasFled(other) && areEnemies(creature, other))
  const allies = characters.filter((other) => other.id !== creature.id && !isDead(other) && !isDown(other) && !hasFled(other) && sameSide(creature, other))

  const distTo = (other: T): number | undefined => {
    const feet = feetBetween(creature as Parameters<typeof feetBetween>[0], other as Parameters<typeof feetBetween>[1])
    return feet === undefined ? undefined : Math.round(feet)
  }

  const attacks: SummonAttackOption[] = canAttack
    ? attacksOf(creature as Parameters<typeof attacksOf>[0]).map((attack) => {
        const reach = attack.reach ?? (attack.kind === "melee" ? BASE_REACH : undefined)
        const maxRange = attack.range?.long ?? attack.range?.normal
        const targets: SummonAttackOption["targets"] = enemies
          .flatMap((foe): SummonAttackOption["targets"] => {
            const dist = distTo(foe)
            if (dist === undefined) return [{ id: foe.id, name: foe.name }]
            if (maxRange !== undefined && dist <= maxRange) return [{ id: foe.id, name: foe.name, distance: dist }]
            if (reach !== undefined && dist <= reach) return [{ id: foe.id, name: foe.name, distance: dist }]
            if (reach !== undefined && speed > 0 && dist <= reach + speed) return [{ id: foe.id, name: foe.name, distance: dist, requiresMove: true }]
            return []
          })
          .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))
        return {
          weaponId: attack.id,
          name: attack.name,
          kind: attack.kind,
          bonus: attack.bonus,
          damage: formatDamage(attack),
          ...(reach !== undefined ? { reach } : {}),
          ...(attack.range ? { range: attack.range } : {}),
          targets,
        }
      })
    : []

  const blockActions: SummonBlockActionOption[] = canAttack
    ? blockActionsOf(creature as Parameters<typeof blockActionsOf>[0]).map((action) => {
        const rangeLimit = action.area?.size ?? action.range
        const targets: SummonBlockActionOption["targets"] = enemies
          .flatMap((foe): SummonBlockActionOption["targets"] => {
            const dist = distTo(foe)
            if (dist !== undefined && rangeLimit !== undefined && dist > rangeLimit) return []
            return [{ id: foe.id, name: foe.name, ...(dist !== undefined ? { distance: dist } : {}) }]
          })
          .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))
        return {
          actionId: action.id,
          name: action.name,
          summary: blockActionWords(action),
          targets,
        }
      })
    : []

  const help: SummonHelpOption[] = []
  if (active) {
    // Help (Distract): ally gains Advantage on next attack against a foe within 5 ft (or reachable within Speed + 5 ft).
    for (const foe of enemies) {
      const dist = distTo(foe)
      if (dist !== undefined && dist > BASE_REACH + speed) continue
      help.push({
        kind: "attack",
        targetId: foe.id,
        targetName: foe.name,
        ...(dist !== undefined ? { distance: dist, ...(dist > BASE_REACH ? { requiresMove: true } : {}) } : {}),
      })
    }
    // Help (Assist Check): ally gains Advantage on next check with a skill the creature is proficient in.
    const monster = blockOf(creature as Parameters<typeof blockOf>[0])
    const proficientSkills = Object.keys(monster?.skills ?? {}) as SkillId[]
    const sortedAllies = [...allies].sort((a, b) => (a.id === meta.summonerId ? -1 : b.id === meta.summonerId ? 1 : 0))
    for (const ally of sortedAllies) {
      for (const skill of proficientSkills) {
        help.push({
          kind: "check",
          targetId: ally.id,
          targetName: ally.name,
          skill,
          skillName: skillById.get(skill)?.name ?? skill,
        })
      }
    }
  }

  const moves: SummonMoveOption[] = []
  if (active && speed > 0) {
    for (const place of floor?.places ?? []) {
      const dist = creature.position ? Math.round(between(creature.position, place.at)) : undefined
      moves.push({ id: place.id, label: place.label, kind: "place", ...(dist !== undefined ? { distance: dist } : {}) })
    }
    for (const ally of allies) {
      const dist = distTo(ally)
      moves.push({ id: ally.id, label: `Beside ${ally.name}`, kind: "ally", ...(dist !== undefined ? { distance: dist } : {}) })
    }
    for (const foe of enemies) {
      const dist = distTo(foe)
      moves.push({ id: foe.id, label: `Near ${foe.name}`, kind: "foe", ...(dist !== undefined ? { distance: dist } : {}) })
    }
  }

  return {
    summonId: creature.id,
    summonName: creature.name,
    summonerId: meta.summonerId,
    summonerName,
    companionKind: meta.companionKind,
    dismissed: meta.dismissed,
    canAttack,
    ...(!canAttack && active && isFamiliarMeta(meta) ? { attackBlockedReason: FAMILIAR_NO_ATTACK } : {}),
    attacks,
    blockActions,
    help,
    moves,
    speed,
    canDodge: active,
    canDash: active && speed > 0,
    canDisengage: active,
    canDismiss: !isDead(creature) && !creature.fled && !meta.dismissed,
    dismissToPocket: isFamiliarMeta(meta),
    canRecall: meta.dismissed && !isDead(creature) && !creature.fled && Boolean(summoner && !isDead(summoner) && !summoner.fled),
    canAuto: active,
  }
}

export type SummonCommandResult<T> =
  | { ok: true; characters: T[]; beats: StoryBeat[]; facts: string[]; summary: string }
  | { ok: false; problem: string }

function walkSummonTo<T extends Joined>(args: {
  characters: readonly T[]
  summon: T
  to?: string
  point?: Point
  floor?: EncounterFloor
  dash?: boolean
  stopAtFeet?: number
}): { characters: T[]; path: Point[]; feet: number; label?: string } {
  const { characters, summon, to, point, floor, dash, stopAtFeet } = args
  const budget = summonMoveBudgetOf(summon, characters, Boolean(dash))
  if (!summon.position || budget <= 0) return { characters: [...characters], path: [], feet: 0 }
  const others = characters.filter((other) => other.id !== summon.id && !isDead(other) && !hasFled(other))
  const walkBudget = moveBudget(summon as Parameters<typeof moveBudget>[0], characters as Parameters<typeof moveBudget>[1]) * (dash ? 2 : 1)
  // Use `takeMove` for grounded movement on a floor, or direct movement when flying/swimming faster than walking speed.
  if (floor && to && budget <= walkBudget) {
    const moved = takeMove({
      floor,
      mover: summon as Parameters<typeof takeMove>[0]["mover"],
      others: others as Parameters<typeof takeMove>[0]["others"],
      ask: { to },
      dash: Boolean(dash),
    })
    if (!moved) return { characters: [...characters], path: [], feet: 0 }
    const placeLabel = floor.places.find((p) => p.id === to)?.label ?? others.find((o) => o.id === to)?.name
    const next = characters.map((c) => (c.id === summon.id ? ({ ...c, position: moved.at } as T) : c))
    const path = moved.path.length >= 2 ? moved.path : [summon.position, moved.at]
    return { characters: next, path, feet: moved.feet, label: placeLabel }
  }
  const targetChar = to ? others.find((o) => o.id === to) : undefined
  const targetPlace = to ? floor?.places.find((p) => p.id === to) : undefined
  const goal = point ?? targetPlace?.at ?? targetChar?.position
  if (!goal) return { characters: [...characters], path: [], feet: 0 }
  const dist = between(summon.position, goal)
  const stop = stopAtFeet ?? (targetChar ? BASE_REACH : 0)
  const want = Math.max(0, Math.min(budget, dist - stop))
  if (want <= 0 || dist <= 0) return { characters: [...characters], path: [], feet: 0 }
  const dest: Point = {
    x: Math.round((summon.position.x + ((goal.x - summon.position.x) * want) / dist) * 100) / 100,
    y: Math.round((summon.position.y + ((goal.y - summon.position.y) * want) / dist) * 100) / 100,
  }
  const walked = walkOver(floor?.solids ?? [], summon.position, dest, budget)
  const feet = Math.round(between(summon.position, walked.at))
  if (feet <= 0) return { characters: [...characters], path: [], feet: 0 }
  const next = characters.map((c) => (c.id === summon.id ? ({ ...c, position: walked.at } as T) : c))
  return { characters: next, path: [summon.position, walked.at], feet, label: targetPlace?.label ?? targetChar?.name }
}

/**
 * Resolves a player-issued structured command for their familiar, steed, summon, or animal companion deterministically
 * (zero LLM calls). Applies SRD 5.2.1 rules for familiar attack restrictions, Help, Move, Dash, Disengage, Dodge,
 * stat-block attacks/actions, pocket-dimension Dismiss/Recall, and an Auto tactical fallback.
 */
export function resolveSummonCommand<T extends Joined>(args: {
  characters: readonly T[]
  summonId: string
  command: SummonCommand
  floor?: EncounterFloor
  d20?: () => number
  roll?: (sides: number) => number
  rules?: DeathRules
  lighting?: Lighting
  inCombat?: boolean
}): SummonCommandResult<T> {
  const summon = args.characters.find((c) => c.id === args.summonId)
  const meta = summon ? summonMetaOf(summon) : undefined
  if (!summon || !meta) return { ok: false, problem: "That creature is not a commanded familiar or summon." }

  const by: StoryBy = { step: "npc", character: summon.id }
  const d20 = args.d20 ?? (() => engineDie(20))
  const roll = args.roll ?? ((sides: number) => engineDie(sides))
  const finish = (characters: T[]) => characters.map((c) => (c.id === summon.id ? (withSlot(c, { phase: "complete" }) as T) : c))
  const featureBeat = (name: string, text: string, target?: string): StoryBeat => ({
    kind: "feature",
    by,
    character: summon.id,
    name,
    text,
    ...(target ? { target } : {}),
  })

  const command = args.command
  if (command.kind === "recall") {
    const recalled = recallSummon(args.characters, summon.id, args.floor)
    if (recalled.problem) return { ok: false, problem: recalled.problem }
    const fact = recalled.fact ?? `${summon.name} returns from its pocket dimension.`
    return {
      ok: true,
      characters: recalled.characters,
      beats: [featureBeat("Recall Familiar", fact)],
      facts: [fact],
      summary: fact,
    }
  }

  if (command.kind === "dismiss") {
    const dismissed = dismissSummon(args.characters, summon.id, { forever: command.forever })
    if (dismissed.problem) return { ok: false, problem: dismissed.problem }
    const fact = dismissed.fact ?? `${summon.name} is dismissed.`
    return {
      ok: true,
      characters: dismissed.characters,
      beats: [featureBeat("Dismiss", fact)],
      facts: [fact],
      summary: fact,
    }
  }

  if (isDead(summon) || isDown(summon) || hasFled(summon) || isIncapacitated(summon)) {
    return { ok: false, problem: `${summon.name} cannot act right now.` }
  }

  // Auto fallback: deterministic tactical choice (attack nearest reachable foe if allowed, else Help nearest reachable
  // foe for familiars, else Dodge per SRD summoning rules). Never hangs.
  if (command.kind === "auto") {
    const opts = summonCommandOptions(summon, args.characters, args.floor)
    const primaryAttack = opts.attacks.find((a) => a.targets.length > 0)
    if (opts.canAttack && primaryAttack) {
      return resolveSummonCommand({
        ...args,
        command: { kind: "attack", weaponId: primaryAttack.weaponId, targetId: primaryAttack.targets[0].id },
      })
    }
    const attackHelp = opts.help.find((h) => h.kind === "attack")
    if (args.inCombat && attackHelp) {
      return resolveSummonCommand({
        ...args,
        command: { kind: "help", targetId: attackHelp.targetId },
      })
    }
    return resolveSummonCommand({ ...args, command: { kind: "dodge" } })
  }

  if (command.kind === "dodge") {
    const taken = takeAction(args.characters as unknown as Parameters<typeof takeAction>[0], summon.id, { action: "dodge" })
    const fact = taken.fact ?? `${summon.name} takes the Dodge action.`
    return {
      ok: true,
      characters: finish(taken.characters as unknown as T[]),
      beats: [featureBeat("Dodge", fact)],
      facts: [fact],
      summary: fact,
    }
  }

  if (command.kind === "move") {
    const moved = walkSummonTo({ characters: args.characters, summon, to: command.to, point: command.point, floor: args.floor })
    if (moved.feet <= 0) return { ok: false, problem: `${summon.name} cannot move there.` }
    const fact = moved.label ? `${summon.name} moves ${moved.feet} feet toward ${moved.label}.` : `${summon.name} moves ${moved.feet} feet.`
    return {
      ok: true,
      characters: finish(moved.characters),
      beats: [...moveBeats(by, summon.id, moved.path), featureBeat("Move", fact)],
      facts: [fact],
      summary: fact,
    }
  }

  if (command.kind === "dash") {
    const moved =
      command.to || command.point
        ? walkSummonTo({ characters: args.characters, summon, to: command.to, point: command.point, floor: args.floor, dash: true })
        : { characters: [...args.characters], path: [] as Point[], feet: 0, label: undefined }
    const taken = takeAction(moved.characters as unknown as Parameters<typeof takeAction>[0], summon.id, { action: "dash" })
    const fact =
      moved.feet > 0
        ? `${summon.name} Dashes ${moved.feet} feet${moved.label ? ` toward ${moved.label}` : ""}.`
        : (taken.fact ?? `${summon.name} takes the Dash action.`)
    return {
      ok: true,
      characters: finish(taken.characters as unknown as T[]),
      beats: [...moveBeats(by, summon.id, moved.path, undefined, "hurry"), featureBeat("Dash", fact)],
      facts: [fact],
      summary: fact,
    }
  }

  if (command.kind === "disengage") {
    const moved =
      command.to || command.point
        ? walkSummonTo({ characters: args.characters, summon, to: command.to, point: command.point, floor: args.floor })
        : { characters: [...args.characters], path: [] as Point[], feet: 0, label: undefined }
    const taken = takeAction(moved.characters as unknown as Parameters<typeof takeAction>[0], summon.id, { action: "disengage" })
    const fact =
      moved.feet > 0
        ? `${summon.name} Disengages and moves ${moved.feet} feet${moved.label ? ` toward ${moved.label}` : ""} without provoking Opportunity Attacks.`
        : (taken.fact ?? `${summon.name} takes the Disengage action.`)
    return {
      ok: true,
      characters: finish(taken.characters as unknown as T[]),
      beats: [...moveBeats(by, summon.id, moved.path), featureBeat("Disengage", fact)],
      facts: [fact],
      summary: fact,
    }
  }

  if (command.kind === "help") {
    const target = args.characters.find((c) => c.id === command.targetId && c.id !== summon.id)
    if (!target || isDead(target) || hasFled(target)) return { ok: false, problem: "That Help target is not available." }
    let working = [...args.characters]
    const beats: StoryBeat[] = []
    const facts: string[] = []
    if (areEnemies(target, summon)) {
      const dist = feetBetween(summon as Parameters<typeof feetBetween>[0], target as Parameters<typeof feetBetween>[1])
      if (dist !== undefined && dist > BASE_REACH) {
        const budget = summonMoveBudgetOf(summon, working, false)
        if (dist > BASE_REACH + budget) {
          return { ok: false, problem: `${summon.name} is too far (${Math.round(dist)} ft) to get within 5 feet of ${target.name} to Help.` }
        }
        const moved = walkSummonTo({ characters: working, summon, to: target.id, floor: args.floor, stopAtFeet: BASE_REACH })
        working = moved.characters
        if (moved.feet > 0) {
          beats.push(...moveBeats(by, summon.id, moved.path))
          facts.push(`${summon.name} moves ${moved.feet} feet toward ${target.name}.`)
        }
      }
      const helped = takeAction(working as unknown as Parameters<typeof takeAction>[0], summon.id, { action: "help", target: target.id })
      if (!helped.fact) return { ok: false, problem: `${summon.name} cannot Help against ${target.name}.` }
      facts.push(helped.fact)
      beats.push(featureBeat("Help", helped.fact, target.id))
      return { ok: true, characters: finish(helped.characters as unknown as T[]), beats, facts, summary: facts.join(" ") }
    }
    const skill = command.skill as SkillId | undefined
    if (!skill) return { ok: false, problem: "Choose a proficient skill to Help an ally with." }
    const helped = takeAction(working as unknown as Parameters<typeof takeAction>[0], summon.id, { action: "help", target: target.id, skill })
    if (!helped.fact) return { ok: false, problem: `${summon.name} is not proficient in ${skillById.get(skill)?.name ?? skill} and cannot Help with that check.` }
    facts.push(helped.fact)
    beats.push(featureBeat("Help", helped.fact, target.id))
    return { ok: true, characters: finish(helped.characters as unknown as T[]), beats, facts, summary: facts.join(" ") }
  }

  if (command.kind === "attack") {
    if (isFamiliarMeta(meta)) return { ok: false, problem: FAMILIAR_NO_ATTACK }
    const attack = attacksOf(summon as Parameters<typeof attacksOf>[0]).find((a) => a.id === command.weaponId)
    if (!attack) return { ok: false, problem: `${summon.name} does not have that attack.` }
    let working = [...args.characters]
    const target = working.find((c) => c.id === command.targetId)
    if (!target || isDead(target) || hasFled(target)) return { ok: false, problem: "That target is not available." }

    const beats: StoryBeat[] = []
    const facts: string[] = []
    const reach = attack.reach ?? (attack.kind === "melee" ? BASE_REACH : undefined)
    if (reach !== undefined && attack.kind === "melee") {
      const dist = feetBetween(summon as Parameters<typeof feetBetween>[0], target as Parameters<typeof feetBetween>[1])
      if (dist !== undefined && dist > reach) {
        const budget = summonMoveBudgetOf(summon, working, false)
        if (dist <= reach + budget) {
          const moved = walkSummonTo({ characters: working, summon, to: target.id, floor: args.floor, stopAtFeet: reach })
          working = moved.characters
          if (moved.feet > 0) {
            beats.push(...moveBeats(by, summon.id, moved.path))
            facts.push(`${summon.name} moves ${moved.feet} feet toward ${target.name}.`)
          }
        }
      }
    }

    const attackerNow = working.find((c) => c.id === summon.id)!
    const targetNow = working.find((c) => c.id === target.id)!
    const req = attackRequirement({
      character: attackerNow as unknown as InScene,
      target: targetNow as unknown as InScene,
      attack,
      present: working as unknown as InScene[],
      floor: args.floor,
      lighting: args.lighting,
      after: attackAfter(attackerNow as unknown as InScene, { weapon: attack.id }),
    })
    if ("ruling" in req) return { ok: false, problem: req.ruling.text }

    const names = storyNames(args.characters)
    let required: RequiredRoll | undefined = req.roll
    while (required && "attack" in required) {
      const current: RequiredAttack = required
      const attacker = working.find((c) => c.id === summon.id)
      const aim = working.find((c) => c.id === current.attack.target)
      if (!attacker || !aim || isDead(aim) || hasFled(aim)) break
      const beforeBlow = working
      const dice = d20sOf({ d20, roll, log: [] }, current.mode)
      const blow = strike({
        attacker: attacker as unknown as Parameters<typeof strike>[0]["attacker"],
        target: aim as unknown as Parameters<typeof strike>[0]["target"],
        weapon: current.attack.weapon,
        dice,
        mode: current.mode,
        roll,
        rules: args.rules,
        cover: current.attack.cover,
        present: working as unknown as Parameters<typeof strike>[0]["present"],
      })
      working = working.map((c) => (c.id === aim.id ? (afterHarm(blow.target as unknown as Parameters<typeof afterHarm>[0]) as unknown as T) : c))
      working = afterRoll(working as unknown as Parameters<typeof afterRoll>[0], summon.id, current, blow.taken, args.floor) as unknown as T[]
      beats.push(attackBeat(by, attacker as unknown as Parameters<typeof attackBeat>[1], aim.id, blow))
      facts.push(strikeFacts(attacker.name, aim.name, blow))
      // Each blow is its own save to keep Concentration.
      const kept = settleConcentration({
        before: beforeBlow as unknown as Parameters<typeof settleConcentration>[0]["before"],
        after: working as unknown as Parameters<typeof settleConcentration>[0]["after"],
        bonus: (caster) => checkBonus(caster as Parameters<typeof checkBonus>[0], { kind: "save", ability: "con" }),
        modes: classConcentrationModes,
        d20,
        by: summon.id,
      })
      working = kept.characters as unknown as T[]
      facts.push(...kept.facts)
      beats.push(...kept.saves.map((save) => concentrationBeat(by, save, names)))
      const updatedAttacker = working.find((c) => c.id === summon.id)
      required = updatedAttacker
        ? followingRoll({
            character: updatedAttacker as unknown as InScene,
            made: current,
            present: working as unknown as InScene[],
            floor: args.floor,
            lighting: args.lighting,
          })
        : undefined
    }

    return {
      ok: true,
      characters: finish(working),
      beats,
      facts,
      summary: facts.join(" "),
    }
  }

  if (command.kind === "action") {
    if (isFamiliarMeta(meta)) return { ok: false, problem: FAMILIAR_NO_ATTACK }
    const action = blockActionsOf(summon as Parameters<typeof blockActionsOf>[0]).find((a) => a.id === command.actionId)
    if (!action) return { ok: false, problem: `${summon.name} cannot use that action right now.` }
    const defaultTargets = args.characters
      .filter((c) => c.id !== summon.id && !isDead(c) && !isDown(c) && !hasFled(c) && areEnemies(summon, c))
      .map((c) => c.id)
    const targets = command.targets?.length ? command.targets : defaultTargets
    const used = resolveBlockAction({
      characters: args.characters as unknown as Parameters<typeof resolveBlockAction>[0]["characters"],
      actorId: summon.id,
      feature: { id: action.id, targets },
      floor: args.floor,
      d20,
      roll,
      rules: args.rules,
    })
    if (used.problem) return { ok: false, problem: used.problem }
    const afterDamage = (used.characters as unknown as T[]).map((c) => afterHarm(c as unknown as Parameters<typeof afterHarm>[0]) as unknown as T)
    const kept = settleConcentration({
      before: args.characters as unknown as Parameters<typeof settleConcentration>[0]["before"],
      after: afterDamage as unknown as Parameters<typeof settleConcentration>[0]["after"],
      bonus: (caster) => checkBonus(caster as Parameters<typeof checkBonus>[0], { kind: "save", ability: "con" }),
      modes: classConcentrationModes,
      d20,
      by: summon.id,
    })
    const names = storyNames(args.characters)
    const beats: StoryBeat[] = [
      ...castBeats(by, summon as unknown as Parameters<typeof castBeats>[1], { name: used.name }, used, names, "uses"),
      ...kept.saves.map((save) => concentrationBeat(by, save, names)),
    ]
    const facts = [...used.facts, ...kept.facts]
    return {
      ok: true,
      characters: finish(kept.characters as unknown as T[]),
      beats,
      facts,
      summary: facts.join(" "),
    }
  }

  return { ok: false, problem: "Unsupported summon command." }
}
