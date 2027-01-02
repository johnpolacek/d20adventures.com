// Pure, browser- and Convex-safe encounter mode and Open Spotlight state machine (ES2021, no SRD imports).
//
// Encounters run in one of two modes:
// - `exploration`: narrative time outside combat. No initiative strip, no 30 ft movement cap, no Opportunity Attacks,
//   and non-hostile NPCs are reactive by default. With Open Spotlight (`spotlight !== "order"`), each human PC takes a
//   beat of their own in any order. NPCs answer each beat as it resolves, and the round ends once every human PC has
//   acted or passed.
// - `combat`: strict initiative order, 6-second rounds, and full combat rules until no active foes remain.

import { evaluateCondition, type WorldCondition, type WorldState } from "../story/world-state"
import { type Focus, isFocusGathering } from "./focus"
import { isHidden } from "./hidden"
import { type ReactionPhase, reactionPhaseOf } from "./reaction-state"
import { type Sided, sideOf } from "./sides"
import { applySlotEvent, slotOf, type TurnSlotFlags } from "./turn-slot"
// Schema-free (types only from the roll schema), so Convex (ES2021) pulls no SRD or sheet schemas through it.
import {
  findCurrentActor as findCurrent,
  hasFled,
  isAiControlledPc as isAiPc,
  isDead,
  isDeathSave,
  isDismissed,
  isDown,
  isHumanOwnedSummon,
  isHumanPc,
  takesTurn,
} from "../utils/turn-actors"

export { isHumanOwnedSummon, isHumanPc }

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

// A place with no coordinates or set mark can name an extra by its exact staging id.
// Only these visible figures can be addressed without a character sheet.
export function castHotspots(
  hotspots: readonly ActiveHotspot[] | undefined,
  cast: readonly { id: string }[],
  hasMark: (id: string) => boolean
): ActiveHotspot[] {
  return (hotspots ?? []).filter((h) => h.kind === "place" && !h.at && !hasMark(h.id) && cast.some((c) => c.id === h.id))
}

export type AuthoredHotspot = Omit<ActiveHotspot, "to"> & {
  to?: string | readonly string[]
  hidden?: true
  requires?: WorldCondition
  focus?: true
}

/**
 * Filters an encounter's authored hotspots to those currently clickable: omits hidden clues, unmet world-state gates, and
 * disallowed exits. Multi-destination doors (`to: string[]`) stay clickable while at least one destination is allowed,
 * collapsing to a single `to` string when only one remains so Convex and stage payloads stay flat. Whether one is a
 * focus moment stays with the encounter (../sheet/focus).
 */
export function activeHotspots(
  hotspots: readonly AuthoredHotspot[] | undefined,
  allowedTransitions?: readonly { toEncounterId: string }[],
  worldState?: Partial<WorldState>,
  revealedIds?: ReadonlySet<string>
): ActiveHotspot[] {
  if (!hotspots?.length) return []
  const exits = allowedTransitions ? new Set(allowedTransitions.map((t) => t.toEncounterId)) : null
  return hotspots.flatMap(({ hidden, requires, focus: _focus, to, ...spot }) => {
    if (hidden && !revealedIds?.has(spot.id)) return []
    if (requires && !evaluateCondition(worldState, requires)) return []
    if (spot.kind === "exit" && to !== undefined) {
      const targets = Array.isArray(to) ? to : [to]
      const allowed = exits ? targets.filter((t) => exits.has(t)) : targets
      if (!allowed.length) return []
      return [{ ...spot, to: allowed.length === 1 ? allowed[0] : allowed.join(" or ") }]
    }
    if (to !== undefined) {
      const joined = Array.isArray(to) ? to.join(" or ") : to
      return [{ ...spot, to: joined }]
    }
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
    position?: { x: number; y: number }
    waits?: true
    proactive?: true
    silent?: true
    master?: {
      id: string
      spell?: string
      side: "party" | "foe" | "none"
      summoned?: true
      summonerId?: string
      companionKind?: "familiar" | "steed" | "summon" | "companion"
      persistsAcrossScenes?: boolean
      expiresOnLongRest?: boolean
      dismissed?: true
    }
  }

export type ModeTurn<C extends ModeCharacter = ModeCharacter> = {
  mode?: EncounterMode
  characters: readonly C[]
}

export type BeatLike = {
  kind: string
  by: { step: string; character?: string }
  character?: string
  name?: string
  check?: string
  speaker?: string
  actor?: string
  to?: string
  target?: string
  alsoTo?: readonly string[]
  attack?: { target?: string } | unknown
  harm?: readonly { target: string }[]
  conditions?: readonly { target: string }[]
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
 * NPCs are never owed here. While a hero is still to act or roll, AI companions stay in the back seat and are owed only
 * when directly addressed or affected (`wasCompanionAddressed`). Once every hero is done, whoever is left closes the
 * round.
 */
export function owedAnswer<C extends ModeCharacter>(turn: ModeTurn<C> & { story?: readonly BeatLike[] }, opts?: { scoped?: boolean; spotlight?: SpotlightMode }): C | undefined {
  if (!turn.characters.some((c) => isHumanPc(c) && slotOf(c).phase === "complete")) return undefined
  const others = turn.characters.filter((c) => !isHumanPc(c) && !isHumanOwnedSummon(c, turn.characters))
  if (!opts?.scoped || !isParallelExploration(turn, opts.spotlight)) return findCurrent(others)
  const heroesOut = turn.characters.some((c) => isHumanPc(c) && slotOf(c).phase !== "complete" && takesTurn(c))
  if (!heroesOut) return findCurrent(others)
  return findCurrent(others.filter((c) => isAiPc(c) && (turn.story ? wasCompanionAddressed(c.id, turn.story) : false)))
}

/** A turn as its phase reads it: who is in it, and the reaction, focus moment and story it holds, when it holds them. */
export type PhaseTurn<C extends ModeCharacter = ModeCharacter> = ModeTurn<C> & {
  reaction?: { npc?: string; status?: "offered" | "answered"; answer?: boolean; expiresAt: number } | null
  focus?: Focus
  story?: readonly BeatLike[]
}

/**
 * Whose turn it is, as one explicit state:
 * - `awaiting_reaction`: an NPC's turn stopped to offer a hero a reaction. Offered, the round waits on the answer.
 *   Answered or run out, the NPC's turn plays on, even in parallel exploration with heroes still to act.
 * - `awaiting_roll`: one mid-roll. In combat or fixed order a hero who began a roll before blades came out keeps it
 *   ahead of a faster foe, while a dying hero's Death Saving Throw waits for their place in initiative.
 * - `combat_actor`: strict initiative order (combat, or exploration in fixed order).
 * - `exploration_owed`: Open Spotlight, an NPC or AI companion owed an answer to a hero's beat (`owedAnswer`).
 * - `exploration_open`: Open Spotlight, the heroes still to take a beat, whether their beats run side by side, and
 *   whether a focus moment is still gathering the party.
 * - `round_complete`: everyone has acted.
 */
export type TurnPhase<C extends ModeCharacter = ModeCharacter> =
  | { kind: "awaiting_reaction"; npcId: string; status: Exclude<ReactionPhase, "idle"> }
  | { kind: "awaiting_roll"; actor: C }
  | { kind: "combat_actor"; actor: C }
  | { kind: "exploration_owed"; actor: C }
  | { kind: "exploration_open"; heroes: C[]; parallel: boolean; gathering: boolean }
  | { kind: "round_complete" }

/** The turn's phase. `scoped` is the hosted GM answering each beat with only the NPCs it names (`owedAnswer`). */
export function turnPhase<C extends ModeCharacter>(turn: PhaseTurn<C>, spotlight: SpotlightMode = "open", opts?: { scoped?: boolean; now?: number }): TurnPhase<C> {
  const reaction = turn.reaction
  if (reaction?.npc) {
    const status = reactionPhaseOf(reaction, opts?.now ?? Date.now())
    const holder = turn.characters.find((c) => c.id === reaction.npc)
    if (status !== "idle" && holder && slotOf(holder).phase !== "complete" && takesTurn(holder)) return { kind: "awaiting_reaction", npcId: holder.id, status }
  }
  if (!isOpenSpotlight(turn, spotlight)) {
    const rolling = findCurrent(turn.characters.filter((c) => slotOf(c).phase === "awaiting_roll" && !isDeathSave(c.rollRequired)))
    if (rolling) return { kind: "awaiting_roll", actor: rolling }
    const actor = findCurrent(turn.characters)
    if (!actor) return { kind: "round_complete" }
    return slotOf(actor).phase === "awaiting_roll" ? { kind: "awaiting_roll", actor } : { kind: "combat_actor", actor }
  }
  const rolling = awaitingRollActor(turn)
  if (rolling) return { kind: "awaiting_roll", actor: rolling }
  const owed = owedAnswer(turn, { scoped: opts?.scoped, spotlight })
  if (owed) return { kind: "exploration_owed", actor: owed }
  const heroes = pendingHumanPcs(turn)
  if (heroes.length > 0) return { kind: "exploration_open", heroes, parallel: isParallelExploration(turn, spotlight), gathering: isFocusGathering(turn.focus, turn.characters) }
  // No hero has taken a beat yet and none can: whoever is left goes in initiative order.
  const rest = findCurrent(turn.characters)
  return rest ? { kind: "exploration_owed", actor: rest } : { kind: "round_complete" }
}

/** The one a phase puts up: the NPC a reaction holds, the one mid-roll or owed, or the first hero still to act. */
export function phaseActor<C extends ModeCharacter>(turn: ModeTurn<C>, phase: TurnPhase<C>): C | undefined {
  switch (phase.kind) {
    case "awaiting_reaction":
      return turn.characters.find((c) => c.id === phase.npcId)
    case "awaiting_roll":
    case "combat_actor":
    case "exploration_owed":
      return phase.actor
    case "exploration_open":
      return phase.heroes[0]
    case "round_complete":
      return undefined
  }
}

/**
 * The actor whose turn it is right now (`turnPhase`): in strict order the current actor, and in Open Spotlight the one
 * mid-roll, then the NPCs and AI companions owed an answer, then the first hero still to act. Human heroes act before
 * reactive NPCs even if an NPC rolled higher initiative.
 */
export function spotlightActor<C extends ModeCharacter>(turn: PhaseTurn<C>, spotlight: SpotlightMode = "open", opts?: { scoped?: boolean }): C | undefined {
  return phaseActor(turn, turnPhase(turn, spotlight, opts))
}

/** True when the turn is waiting on a human player to reply, roll, or command their familiar/summon (so autonomous NPC/AI turns must wait). */
export function waitingOnHuman(turn: PhaseTurn, spotlight: SpotlightMode = "open"): boolean {
  const actor = spotlightActor(turn, spotlight)
  if (!actor) return false
  if (isHumanPc(actor)) return true
  return !isOpenSpotlight(turn, spotlight) && isHumanOwnedSummon(actor, turn.characters)
}

/**
 * Returns the human-owned familiar, steed, summon, or companion if its owner can issue a structured command right now:
 * - For `recall`: the familiar is temporarily dismissed (`master.dismissed`) and either outside combat or it is its
 *   summoner's turn.
 * - In combat / fixed order: the summon is the active `spotlightActor` with a pending slot.
 * - In Open Spotlight exploration: the summon is alive, active, and pending (or `dismiss` anytime while active).
 */
export function canCommandSummon<C extends ModeCharacter>(
  turn: PhaseTurn<C>,
  summonId: string,
  spotlight: SpotlightMode = "open",
  opts?: { kind?: string }
): C | undefined {
  const summon = turn.characters.find((c) => c.id === summonId)
  if (!summon || !isHumanOwnedSummon(summon, turn.characters)) return undefined
  if (isDead(summon) || summon.fled) return undefined
  const summonerId = summon.master?.summonerId ?? summon.master?.id
  if (opts?.kind === "recall") {
    if (!isDismissed(summon)) return undefined
    if (inCombat(turn)) return summonerId && canActInTurn(turn, summonerId, spotlight) ? summon : undefined
    return summon
  }
  if (isDismissed(summon) || !takesTurn(summon)) return undefined
  if (!isOpenSpotlight(turn, spotlight)) {
    const phase = turnPhase(turn, spotlight)
    if (phase.kind === "awaiting_reaction") return undefined
    const actor = phaseActor(turn, phase)
    return actor?.id === summon.id && slotOf(summon).phase === "pending" ? summon : undefined
  }
  if (opts?.kind === "dismiss") return summon
  return slotOf(summon).phase === "pending" ? summon : undefined
}

/**
 * Whether `characterId` is allowed to act right now (`reply`, `roll`, `skip`, `suggest`).
 * - In `combat` (or fixed party order): must be the one `turnPhase` puts up, the current actor or one mid-roll.
 * - In `exploration` Open Spotlight, each hero goes by their own slot, so one hero mid-roll never holds up another:
 *   - A hero who is `awaiting_roll` may act (to roll).
 *   - A pending, able human PC may claim a beat (for `reply`, `skip`, or `suggest`).
 */
export function canActInTurn<C extends ModeCharacter>(turn: PhaseTurn<C>, characterId: string, spotlight: SpotlightMode = "open"): C | undefined {
  const phase = turnPhase(turn, spotlight)
  if (phase.kind === "awaiting_reaction") return undefined
  if (!isOpenSpotlight(turn, spotlight)) {
    const actor = phaseActor(turn, phase)
    return actor?.id === characterId && isHumanPc(actor) ? actor : undefined
  }
  const hero = turn.characters.find((c) => c.id === characterId)
  if (!hero || !isHumanPc(hero) || !takesTurn(hero)) return undefined
  const slot = slotOf(hero).phase
  return slot === "awaiting_roll" || slot === "pending" ? hero : undefined
}

/**
 * After a hero's Open Spotlight beat, the NPCs who answered an earlier hero's beat this round are ready to answer this
 * one. The other heroes keep their own beats: no one is closed out because someone else spoke first.
 */
export function reopenNpcs<C extends ModeCharacter>(characters: readonly C[]): C[] {
  return characters.map((c) =>
    c.type === "npc" && !isHumanOwnedSummon(c, characters) && slotOf(c).phase === "complete" && !isDead(c) && !hasFled(c) && takesTurn(c)
      ? applySlotEvent(c, { type: "reset" })
      : c
  )
}

/**
 * Transitions an encounter into `combat`: rolls fresh initiative for every living character. Each hero keeps their
 * slot, so one mid-roll keeps their roll (`turnPhase`). An NPC who answered a beat earlier in the round is ready again
 * to take a Round 1 turn, all but the `instigator`, whose turn started the fight.
 * Characters listed in `options.surprised` are passed `{ surprised: true }` to `rollFor` (Disadvantage on Initiative,
 * SRD 5.2.1 p. 190).
 */
export function enterCombat<C extends ModeCharacter>(
  characters: readonly C[],
  rollFor: (character: C, context?: { surprised: boolean }) => number,
  instigator?: string,
  options?: { surprised?: readonly string[] }
): { mode: "combat"; characters: C[]; surprised: string[] } {
  const surprisedSet = new Set(options?.surprised ?? [])
  const rolled = reopenNpcs(characters).map((c, i) => ({
    ...(c.id === instigator ? characters[i] : c),
    initiative: rollFor(characters[i], { surprised: surprisedSet.has(characters[i].id) }),
  }))
  rolled.sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0))
  return { mode: "combat", characters: rolled, surprised: [...surprisedSet] }
}

/** True when the turn's story recorded an attack roll or a hostile spell saving throw forced on another creature. */
export function hadCombatBeat(story: readonly BeatLike[]): boolean {
  const calm = story.some((beat) => beat.kind === "feature" && beat.name === "Calm Emotions")
  return story.some((beat) => {
    if (beat.kind !== "roll") return false
    if (beat.attack) return true
    // A saving throw forced on another creature (e.g. Command, Hideous Laughter, Hold Person, Sacred Flame)
    // opens combat just like an attack roll, except pacifying Calm Emotions.
    return !calm && !!beat.check?.endsWith("Saving Throw") && !!beat.by.character && !!beat.character && beat.character !== beat.by.character
  })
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

const allHidden = (characters: readonly ModeCharacter[]): boolean => {
  const heroes = characters.filter((c) => c.type === "pc" && !isDead(c) && !hasFled(c) && !isDown(c))
  return heroes.length > 0 && heroes.every(isHidden)
}

/** Mode for the next round of the same encounter when advancing from `turn`. */
export function nextModeContinuing(turn: ModeTurn & { story?: readonly BeatLike[] }, nextCharacters: readonly ModeCharacter[]): EncounterMode {
  // Foes who have found nobody start no fight. While every hero able to act is hidden and no blow has landed, the scene
  // plays on as it was, and a hero may watch, creep off or strike first.
  if (hasActiveFoe(nextCharacters)) return turn.mode === "exploration" && allHidden(nextCharacters) && !hadCombatBeat(turn.story ?? []) ? "exploration" : "combat"
  // If combat broke out with a bystander (side: "none"), stay in combat while blows are still landing; drop back to
  // exploration once a round passes with no foes and no strikes.
  if (turn.mode === "combat" && hadCombatBeat(turn.story ?? [])) return "combat"
  return "exploration"
}

/** True when a roll outcome already showed `npcId` physically reacting (e.g. head turning toward a snapped branch). */
export function noticedInRoll(npcId: string, story: readonly BeatLike[]): boolean {
  return story.some((b) => b.by.step === "roll" && b.kind === "action" && b.actor === npcId)
}

/** True when a player reply or roll beat spoke directly to or targeted `npcId`. */
export function wasAddressed(npcId: string, story: readonly BeatLike[]): boolean {
  return story.some(
    (b) =>
      (b.by.step === "reply" || b.by.step === "roll") &&
      ((b.kind === "line" && (b.to === npcId || Boolean(b.alsoTo?.includes(npcId)))) ||
        (b.kind === "action" && (b.target === npcId || Boolean(b.alsoTo?.includes(npcId)))))
  )
}

/**
 * True when another character (a human hero, an NPC, or a round beat) spoke directly to, targeted, or affected an AI
 * companion (`companionId`). Used in exploration so AI companions stay in the back seat until called on.
 */
export function wasCompanionAddressed(companionId: string, story: readonly BeatLike[]): boolean {
  return story.some((b) => {
    if (b.by.character === companionId) return false
    if (b.kind === "line") return b.to === companionId || Boolean(b.alsoTo?.includes(companionId))
    if (b.kind === "action") return b.target === companionId || Boolean(b.alsoTo?.includes(companionId))
    if (b.kind === "feature") return b.target === companionId || Boolean(b.harm?.some((h) => h.target === companionId))
    if (b.kind === "roll") {
      const attackTarget = typeof b.attack === "object" && b.attack !== null && "target" in b.attack ? (b.attack as { target?: string }).target : undefined
      return attackTarget === companionId || Boolean(b.harm?.some((h) => h.target === companionId)) || Boolean(b.conditions?.some((c) => c.target === companionId))
    }
    return false
  })
}

/**
 * Whether an AI companion should take a turn in this beat.
 * - In `combat`, while dominated (`master`), or while mid-roll (e.g. Death Saving Throw): always acts.
 * - In `exploration`: reactive by default — takes a back seat to human players and acts only when directly spoken to,
 *   targeted, or affected (`wasCompanionAddressed`), UNLESS no human PC is currently able to act (e.g. every human hero
 *   is unconscious, stable, dead, or away), in which case healthy AI companions step up so the scene cannot soft-lock.
 */
export function aiCompanionShouldAct<C extends ModeCharacter>(args: {
  companion: C
  turn: ModeTurn<C>
  storySince: readonly BeatLike[]
}): boolean {
  const { companion, turn, storySince } = args
  if (inCombat(turn)) return true
  if (companion.master) return true
  if (slotOf(companion).phase === "awaiting_roll") return true
  // In exploration, step up when no human PC can act (either all down/away or an all-AI party).
  const humans = turn.characters.filter((c) => isHumanPc(c))
  if (!humans.some((c) => takesTurn(c))) return true
  return wasCompanionAddressed(companion.id, storySince)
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
 *      has not spoken yet in this scene, then one who has not spoken yet this round, then highest initiative).
 */
export function npcShouldAct<C extends ModeCharacter>(args: {
  npc: C
  turn: ModeTurn<C> & { story: readonly BeatLike[] }
  storySince: readonly BeatLike[]
  hadTurn?: (npcId: string) => boolean
  spokeThisRound?: (npcId: string) => boolean
  actingHiddenFromNpc?: boolean
}): boolean {
  const { npc, turn, storySince, hadTurn, spokeThisRound, actingHiddenFromNpc } = args
  const addressed = wasAddressed(npc.id, storySince)

  if (inCombat(turn)) {
    return !(npc.waits && !addressed)
  }

  // Exploration mode: human-owned familiars/summons never hijack scene NPC dialogue; they act via player command.
  if (isHumanOwnedSummon(npc, turn.characters)) return false

  // Exploration mode: reactive by default.
  // If this NPC already delivered a spoken response to this beat inside a roll outcome, do not double-react immediately.
  const spokeInRoll = (id: string) => storySince.some((b) => b.by.step === "roll" && b.kind === "line" && b.speaker === id)
  if (spokeInRoll(npc.id) && !npc.proactive) return false
  if (npc.waits) return addressed
  if (npc.proactive) return true
  if (addressed) return true
  // If a roll outcome physically showed this NPC noticing the event (without speaking yet), let this NPC follow up.
  if (noticedInRoll(npc.id, storySince)) return true

  // If another NPC was explicitly addressed, is proactive, noticed this roll physically, or already spoke/acted on this turn, stay quiet.
  const activeNpcs = turn.characters.filter((c) => c.type === "npc" && !isHumanOwnedSummon(c, turn.characters) && !isDead(c) && !hasFled(c) && !isDown(c))
  if (
    activeNpcs.some(
      (other) =>
        other.id !== npc.id &&
        (other.proactive || wasAddressed(other.id, storySince) || (noticedInRoll(other.id, storySince) && !spokeInRoll(other.id)))
    )
  ) {
    return false
  }
  if (
    turn.story.some(
      (b) =>
        (b.by.step === "npc" && b.by.character !== npc.id) ||
        (b.by.step === "roll" && b.kind === "line" && Boolean(b.speaker) && b.speaker !== npc.id)
    )
  ) {
    return false
  }

  // If the hero(es) who acted on this beat are hidden from this NPC, nobody noticed them.
  if (actingHiddenFromNpc) return false

  // Fall back to at most one pending lead non-waits, non-silent NPC (preferring one who hasn't had a turn in this scene
  // yet, then one who hasn't spoken yet this round, then highest initiative).
  const candidates = activeNpcs.filter((c) => slotOf(c).phase === "pending" && !c.waits && !c.silent && takesTurn(c))
  if (!candidates.length) return false
  const lead = candidates.slice().sort((a, b) => {
    const aNew = hadTurn ? (hadTurn(a.id) ? 1 : 0) : 0
    const bNew = hadTurn ? (hadTurn(b.id) ? 1 : 0) : 0
    if (aNew !== bNew) return aNew - bNew
    const aRound = spokeThisRound ? (spokeThisRound(a.id) ? 1 : 0) : 0
    const bRound = spokeThisRound ? (spokeThisRound(b.id) ? 1 : 0) : 0
    if (aRound !== bRound) return aRound - bRound
    return (b.initiative ?? 0) - (a.initiative ?? 0)
  })[0]
  return lead?.id === npc.id
}
