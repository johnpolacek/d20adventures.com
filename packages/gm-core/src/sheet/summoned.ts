import { spellById } from "@d20/srd/spells"
import type { CompanionKind, Master } from "../types/character"
import { isDead, isDown } from "../utils/turn-actors"
import { statBlockById } from "./blocks"
import type { ConditionEntry } from "./condition-entry"
import { conditionsAtEncounterEnd } from "./conditions"
import { withStartingHitPoints } from "./hit-points"
import { rollInitiative } from "./initiative"
import { masterOf } from "./masters"
import { type Point, standingRoom } from "./space"
import { spellEffectsAtEncounterEnd } from "./spell-effects"
import type { Summon } from "./spell-rules"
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
  solids?: Parameters<typeof standingRoom>[0]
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
    const position = from ? standingRoom(args.solids ?? [], taken, from, from) : undefined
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
    const lasting = spellEffectsAtEncounterEnd({ spellEffects: summoned.spellEffects, concentration: summoned.concentration })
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
  solids?: Parameters<typeof standingRoom>[0]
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
  const position = summoner.position ? standingRoom(solids ?? [], taken, summoner.position, summoner.position) : undefined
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
