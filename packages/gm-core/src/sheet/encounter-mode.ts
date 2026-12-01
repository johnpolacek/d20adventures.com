// Pure, browser- and Convex-safe encounter mode and Open Spotlight state machine (ES2021, no SRD imports).
//
// Encounters run in one of two modes:
// - `exploration`: narrative time outside combat. No initiative strip, no 30 ft movement cap, no Opportunity Attacks,
//   and non-hostile NPCs are reactive by default. With Open Spotlight (`spotlight !== "order"`), each human PC takes a
//   beat of their own in any order. NPCs answer each beat as it resolves, and the round ends once every human PC has
//   acted or passed.
// - `combat`: strict initiative order, 6-second rounds, and full combat rules until no active foes remain.

import { evaluateCondition, type WorldCondition, type WorldState } from "../story/world-state"
import { type Sided, sideOf } from "./sides"
import { applySlotEvent, slotOf, type TurnSlotFlags } from "./turn-slot"

export type EncounterMode = "exploration" | "combat"
export type SpotlightMode = "open" | "order"
export type ReplyTargetKind = "npc" | "prop" | "exit" | "place"
export type ReplyTarget = { id: string; kind: ReplyTargetKind; label: string }

export type ActiveHotspot = {
  id: string
  kind: "prop" | "exit" | "place"
  label: string
  prompt: string
  note?: string
  to?: string
  at?: [number, number]
  radius?: number
  height?: number
}

/**
 * Filters an encounter's authored hotspots to those currently clickable: omits hidden clues, unmet world-state gates, and
 * disallowed exits. Whether one is a focus moment stays with the encounter (../sheet/focus).
 */
export function activeHotspots(
  hotspots: readonly (ActiveHotspot & { hidden?: true; requires?: WorldCondition; focus?: true })[] | undefined,
  allowedTransitions?: readonly { toEncounterId: string }[],
  worldState?: Partial<WorldState>
): ActiveHotspot[] {
  if (!hotspots?.length) return []
  const exits = allowedTransitions ? new Set(allowedTransitions.map((t) => t.toEncounterId)) : null
  return hotspots.flatMap(({ hidden, requires, focus: _focus, ...spot }) => {
    if (hidden) return []
    if (requires && !evaluateCondition(worldState, requires)) return []
    if (spot.kind === "exit" && spot.to && exits && !exits.has(spot.to)) return []
    return [spot]
  })
}

export type ModeCharacter = Sided &
  TurnSlotFlags & {
    id: string
    name?: string
    type: string
    controlledBy?: "ai"
    initiative?: number
    hitPoints?: number
    healthPercent?: number
    dead?: true
    fled?: true
    spellEffects?: readonly { spell?: string; away?: true }[]
    conditions?: readonly { id: string }[]
    deathSaves?: { successes?: number; failures?: number; stable?: true }
    waits?: true
    proactive?: true
    silent?: true
  }

// Keep these predicates self-contained so Convex (ES2021) never pulls SRD/sheet schemas transitively.
const INCAPACITATING = new Set(["incapacitated", "paralyzed", "petrified", "stunned", "unconscious"])
const isAiPc = (c: ModeCharacter) => c.type === "pc" && c.controlledBy === "ai"
const dominatedPc = (c: ModeCharacter) => c.type === "pc" && !!c.master
const isDead = (c: ModeCharacter) => c.dead === true
const isAway = (c: ModeCharacter) => !!c.spellEffects?.some((e) => e.away)
const hasFled = (c: ModeCharacter) => c.fled === true || isAway(c)
const isDown = (c: ModeCharacter) => isDead(c) || c.hitPoints === 0 || c.healthPercent === 0
const isDying = (c: ModeCharacter) => c.type === "pc" && isDown(c) && !isDead(c) && !c.deathSaves?.stable
const isIncapacitated = (c: ModeCharacter) => !!c.conditions?.some((e) => INCAPACITATING.has(e.id))
const takesTurn = (c: ModeCharacter) => {
  if (hasFled(c)) return false
  if (isDying(c)) return !!c.rollRequired && typeof c.rollRequired === "object" && "deathSave" in c.rollRequired
  return !isDown(c) && !isIncapacitated(c)
}
const findCurrent = <C extends ModeCharacter>(characters: readonly C[]): C | undefined =>
  characters
    .slice()
    .sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0))
    .find((c) => slotOf(c).phase !== "complete" && takesTurn(c))

export type ModeTurn<C extends ModeCharacter = ModeCharacter> = {
  mode?: EncounterMode
  characters: readonly C[]
}

export type BeatLike = {
  kind: string
  by: { step: string; character?: string }
  to?: string
  target?: string
  attack?: unknown
  effect?: unknown
}

/** True when at least one active foe (standing, alive, in the scene) is present. */
export function hasActiveFoe(characters: readonly ModeCharacter[]): boolean {
  return characters.some((c) => sideOf(c) === "foe" && !isDead(c) && !hasFled(c) && !isDown(c))
}

/**
 * The encounter's mode: explicit when stored on the turn, otherwise inferred from whether an active foe is present
 * (keeping legacy saves and authored adventures backwards compatible without migration).
 */
export function modeOf(turn: ModeTurn): EncounterMode {
  if (turn.mode === "combat" || turn.mode === "exploration") return turn.mode
  return hasActiveFoe(turn.characters) ? "combat" : "exploration"
}

/** True when strict combat initiative is active. */
export function inCombat(turn: ModeTurn): boolean {
  return modeOf(turn) === "combat"
}

/** True for a player-controlled hero (not an AI companion and not dominated by a spell). */
export function isHumanPc(character: ModeCharacter): boolean {
  return character.type === "pc" && !isAiPc(character) && !dominatedPc(character)
}

/** True when this turn uses Open Spotlight (exploration mode, not locked to fixed party order). */
export function isOpenSpotlight(turn: ModeTurn, spotlight: SpotlightMode = "open"): boolean {
  return modeOf(turn) === "exploration" && spotlight !== "order"
}

/**
 * True when Open Spotlight runs in parallel: two or more human heroes who can act. Their beats on different targets
 * run at once, and beats on the same target queue. Solo play, one hero with AI companions, fixed order and combat keep
 * a single lane.
 */
export function isParallelExploration(turn: ModeTurn, spotlight: SpotlightMode = "open"): boolean {
  if (!isOpenSpotlight(turn, spotlight)) return false
  return turn.characters.filter((c) => isHumanPc(c) && takesTurn(c)).length >= 2
}

/** A character currently mid-roll on this turn (e.g. a hero who replied and must now roll, or a dying hero's death save). */
export function awaitingRollActor<C extends ModeCharacter>(turn: ModeTurn<C>): C | undefined {
  return turn.characters.find((c) => slotOf(c).phase === "awaiting_roll" && takesTurn(c))
}

/** Living, non-incapacitated human PCs who have not completed this beat yet. */
export function pendingHumanPcs<C extends ModeCharacter>(turn: ModeTurn<C>): C[] {
  return turn.characters.filter((c) => isHumanPc(c) && slotOf(c).phase === "pending" && takesTurn(c))
}

/**
 * NPCs and AI companions owed an answer in Open Spotlight: a human PC has finished a beat this round, and someone who is
 * not a human PC is still to act on it. They answer before the next hero's beat is asked for, though a hero may send
 * one meanwhile.
 *
 * With `scoped` (the hosted GM, which answers each beat with only the NPCs it names) in parallel exploration, regular
 * NPCs are never owed here. While a hero is still to act or roll, only an AI companion is. Once every hero is done,
 * whoever is left goes, and the round ends.
 */
export function owedAnswer<C extends ModeCharacter>(turn: ModeTurn<C>, opts?: { scoped?: boolean; spotlight?: SpotlightMode }): C | undefined {
  if (!turn.characters.some((c) => isHumanPc(c) && slotOf(c).phase === "complete")) return undefined
  const others = turn.characters.filter((c) => !isHumanPc(c))
  if (!opts?.scoped || !isParallelExploration(turn, opts.spotlight)) return findCurrent(others)
  const heroesOut = turn.characters.some((c) => isHumanPc(c) && slotOf(c).phase !== "complete" && takesTurn(c))
  return findCurrent(heroesOut ? others.filter(isAiPc) : others)
}

/**
 * The actor whose turn it is right now when strict order applies, or the hero who currently holds the spotlight
 * (awaiting a roll, or the default pending human PC in Open Spotlight).
 *
 * In `exploration` Open Spotlight, human PCs act before reactive NPCs even if an NPC rolled higher initiative. Once a
 * hero's beat resolves, the NPCs and AI companions owed an answer go next (`owedAnswer`).
 */
export function spotlightActor<C extends ModeCharacter>(turn: ModeTurn<C>, spotlight: SpotlightMode = "open", opts?: { scoped?: boolean }): C | undefined {
  if (!isOpenSpotlight(turn, spotlight)) return findCurrent(turn.characters)
  const rolling = awaitingRollActor(turn)
  if (rolling) return rolling
  const owed = owedAnswer(turn, { scoped: opts?.scoped, spotlight })
  if (owed) return owed
  const humans = pendingHumanPcs(turn)
  if (humans.length > 0) return humans[0]
  return findCurrent(turn.characters)
}

/** True when the turn is waiting on a human player to reply or roll (so autonomous NPC/AI turns must wait). */
export function waitingOnHuman(turn: ModeTurn, spotlight: SpotlightMode = "open"): boolean {
  const actor = spotlightActor(turn, spotlight)
  return Boolean(actor && isHumanPc(actor))
}

/**
 * Whether `characterId` is allowed to act right now (`reply`, `roll`, `skip`, `suggest`).
 * - In `combat` (or fixed party order): must be `findCurrentActor`.
 * - In `exploration` Open Spotlight, each hero goes by their own slot, so one hero mid-roll never holds up another:
 *   - A hero who is `awaiting_roll` may act (to roll).
 *   - A pending, able human PC may claim a beat (for `reply`, `skip`, or `suggest`).
 */
export function canActInTurn<C extends ModeCharacter>(turn: ModeTurn<C>, characterId: string, spotlight: SpotlightMode = "open"): C | undefined {
  if (!isOpenSpotlight(turn, spotlight)) {
    const actor = findCurrent(turn.characters)
    return actor?.id === characterId && isHumanPc(actor) ? actor : undefined
  }
  const hero = turn.characters.find((c) => c.id === characterId)
  if (!hero || !isHumanPc(hero) || !takesTurn(hero)) return undefined
  const phase = slotOf(hero).phase
  return phase === "awaiting_roll" || phase === "pending" ? hero : undefined
}

/**
 * After a hero's Open Spotlight beat, the NPCs who answered an earlier hero's beat this round are ready to answer this
 * one. The other heroes keep their own beats: no one is closed out because someone else spoke first.
 */
export function reopenNpcs<C extends ModeCharacter>(characters: readonly C[]): C[] {
  return characters.map((c) => (c.type === "npc" && slotOf(c).phase === "complete" && !isDead(c) && !hasFled(c) && takesTurn(c) ? applySlotEvent(c, { type: "reset" }) : c))
}

/**
 * Transitions an encounter into `combat`: rolls fresh initiative for every living character and preserves the
 * instigator's current slot while leaving everyone else ready for Round 1.
 */
export function enterCombat<C extends ModeCharacter>(characters: readonly C[], rollFor: (character: C) => number): { mode: "combat"; characters: C[] } {
  const rolled = characters.map((c) => ({
    ...c,
    initiative: rollFor(c),
  }))
  rolled.sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0))
  return { mode: "combat", characters: rolled }
}

/** True when the turn's story recorded an attack roll beat. */
export function hadCombatBeat(story: readonly BeatLike[]): boolean {
  return story.some((beat) => beat.kind === "roll" && !!beat.attack)
}

/** True when resolving an action reduced another character's hit points or killed them. */
export function harmedOther(before: readonly ModeCharacter[], after: readonly ModeCharacter[], actorId: string): boolean {
  for (const next of after) {
    if (next.id === actorId) continue
    const prev = before.find((c) => c.id === next.id)
    if (!prev) continue
    if (typeof next.hitPoints === "number" && typeof prev.hitPoints === "number" && next.hitPoints < prev.hitPoints) return true
    if (typeof next.healthPercent === "number" && typeof prev.healthPercent === "number" && next.healthPercent < prev.healthPercent) return true
    if (next.dead && !prev.dead) return true
  }
  return false
}

/** Mode for the next round of the same encounter when advancing from `turn`. */
export function nextModeContinuing(turn: ModeTurn & { story?: readonly BeatLike[] }, nextCharacters: readonly ModeCharacter[]): EncounterMode {
  if (hasActiveFoe(nextCharacters)) return "combat"
  // If combat broke out with a bystander (side: "none"), stay in combat while blows are still landing; drop back to
  // exploration once a round passes with no foes and no strikes.
  if (turn.mode === "combat" && hadCombatBeat(turn.story ?? [])) return "combat"
  return "exploration"
}

/** True when a player reply or roll beat spoke directly to or targeted `npcId`. */
export function wasAddressed(npcId: string, story: readonly BeatLike[]): boolean {
  return story.some((b) => (b.by.step === "reply" || b.by.step === "roll") && ((b.kind === "line" && b.to === npcId) || (b.kind === "action" && b.target === npcId)))
}

/**
 * Whether an NPC should take a turn in this beat.
 * - In `combat`: every NPC takes its turn unless marked `waits` and unaddressed.
 * - In `exploration`: NPCs are reactive by default:
 *   1. `waits` NPCs act only when explicitly addressed or targeted.
 *   2. `proactive` NPCs always act.
 *   3. Any NPC explicitly addressed or targeted acts.
 *   4. Otherwise, if no NPC was addressed, no `proactive` NPC is present, no NPC has acted on this turn yet, and the
 *      acting hero is not hidden from them, at most ONE lead non-`waits`, non-`silent` NPC responds (preferring one who
 *      has not spoken yet in this scene, then highest initiative).
 */
export function npcShouldAct<C extends ModeCharacter>(args: {
  npc: C
  turn: ModeTurn<C> & { story: readonly BeatLike[] }
  storySince: readonly BeatLike[]
  hadTurn?: (npcId: string) => boolean
  actingHiddenFromNpc?: boolean
}): boolean {
  const { npc, turn, storySince, hadTurn, actingHiddenFromNpc } = args
  const addressed = wasAddressed(npc.id, storySince)

  if (inCombat(turn)) {
    return !(npc.waits && !addressed)
  }

  // Exploration mode: reactive by default.
  if (npc.waits) return addressed
  if (npc.proactive) return true
  if (addressed) return true

  // If another NPC was explicitly addressed, is proactive, or already spoke/acted on this turn, stay quiet.
  const activeNpcs = turn.characters.filter((c) => c.type === "npc" && !isDead(c) && !hasFled(c) && !isDown(c))
  if (activeNpcs.some((other) => other.id !== npc.id && (other.proactive || wasAddressed(other.id, storySince)))) return false
  if (turn.story.some((b) => b.by.step === "npc" && b.by.character !== npc.id)) return false

  // If the hero(es) who acted on this beat are hidden from this NPC, nobody noticed them.
  if (actingHiddenFromNpc) return false

  // Fall back to at most one pending lead non-waits, non-silent NPC (preferring one who hasn't had a turn in this scene yet).
  const candidates = activeNpcs.filter((c) => slotOf(c).phase === "pending" && !c.waits && !c.silent && takesTurn(c))
  if (!candidates.length) return false
  const lead = candidates.slice().sort((a, b) => {
    const aNew = hadTurn ? (hadTurn(a.id) ? 1 : 0) : 0
    const bNew = hadTurn ? (hadTurn(b.id) ? 1 : 0) : 0
    if (aNew !== bNew) return aNew - bNew
    return (b.initiative ?? 0) - (a.initiative ?? 0)
  })[0]
  return lead?.id === npc.id
}
