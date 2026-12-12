// Pure, ES2021-safe, Convex-safe conversation listen-in & teammate voting model for hosted multiplayer.
// Zero @d20/srd or zod imports so Convex mutations/queries, Next server actions, and desktop/site UI
// share one source of truth for private-scene exclusion, vote validation, and vote lifecycle.

import {
  type AdventureLike,
  beatPrivateTo,
  type HostedJobLike,
  type StoryBeatLike,
  type TurnCharacterLike,
  type TurnLike,
  type ViewerScope,
  viewerScope,
} from "./private-view"
import { sheetId } from "./seating"

export const VOTE_STANCES = ["back-up", "caution", "press", "step-in"] as const
export type VoteStance = (typeof VOTE_STANCES)[number]

export const VOTE_STANCE_LABELS: Record<VoteStance, string> = {
  "back-up": "Back them up",
  caution: "Be careful",
  press: "Press harder",
  "step-in": "Let me step in",
}

export const MAX_VOTE_NUDGE_LENGTH = 80
export const MAX_VOTE_SUGGESTION_LABEL_LENGTH = 60

export type ConversationVote = {
  speakerId: string
  voterUserId: string
  voterHeroId: string
  stance?: VoteStance
  nudge?: string
  suggestionIndex?: number
  suggestionLabel?: string
  updatedAt: number
}

export type VoteInput = {
  speakerId: string
  stance?: string
  nudge?: string
  suggestionIndex?: number
  suggestionLabel?: string
}

export type ConversationTarget = {
  id: string
  kind: "npc"
  label: string
}

export const isVoteStance = (value: unknown): value is VoteStance =>
  typeof value === "string" && (VOTE_STANCES as readonly string[]).includes(value)

function ownsHero(mine: ReadonlySet<string>, id: string | undefined): boolean {
  if (!id) return false
  if (mine.has(id)) return true
  const short = sheetId(id)
  return Boolean(short && mine.has(short))
}

function isProseBeat(beat: StoryBeatLike): boolean {
  return beat.kind === "action" || beat.kind === "line"
}

function beatInvolvesHero(beat: StoryBeatLike, heroId: string): boolean {
  return (
    beat.by.character === heroId ||
    beat.by.for === heroId ||
    beat.actor === heroId ||
    beat.target === heroId ||
    beat.speaker === heroId ||
    beat.to === heroId
  )
}

function isPrivateBeat(beat: StoryBeatLike): boolean {
  return Boolean(beatPrivateTo(beat) || beat.private)
}

function isHeroHidden(character: TurnCharacterLike | undefined): boolean {
  return Boolean(character?.conditions?.some((c) => c.id === "hidden"))
}

/**
 * Whether `speakerId`'s current scene/conversation in `turn` is private (`private: true` or hidden with no public beat).
 * Strictly enforces G1: neither Listen In nor conversation voting is allowed on private scenes.
 */
export function isHeroConversationPrivate(turn: TurnLike | null | undefined, speakerId: string): boolean {
  if (!turn || !speakerId) return false
  const story = turn.story ?? []
  let hasPublicProse = false
  let latestProsePrivate: boolean | null = null

  for (let i = 0; i < story.length; i++) {
    const beat = story[i]
    if (!isProseBeat(beat) || !beatInvolvesHero(beat, speakerId)) continue
    const priv = isPrivateBeat(beat)
    latestProsePrivate = priv
    if (!priv) hasPublicProse = true
  }

  if (latestProsePrivate === true) return true
  const character = turn.characters?.find((c) => c.id === speakerId)
  if (isHeroHidden(character) && !hasPublicProse) return true
  return false
}

/**
 * The living non-fled NPC that `heroId` is currently exchanging with in a **non-private** conversation in `turn`.
 * Returns `null` if `heroId`'s conversation is private or has no identifiable NPC partner.
 */
export function activeConversationTarget(
  turn: TurnLike | null | undefined,
  heroId: string,
  jobs?: readonly HostedJobLike[]
): ConversationTarget | null {
  if (!turn || !heroId) return null
  if (isHeroConversationPrivate(turn, heroId)) return null

  const npcs = new Map<string, TurnCharacterLike>()
  for (const c of turn.characters ?? []) {
    const dead = Boolean((c as { dead?: boolean }).dead)
    const fled = Boolean((c as { fled?: boolean }).fled)
    if (c.type === "npc" && !dead && !fled) npcs.set(c.id, c)
  }

  const story = turn.story ?? []
  for (let i = story.length - 1; i >= 0; i--) {
    const beat = story[i]
    if (!isProseBeat(beat) || isPrivateBeat(beat)) continue
    let npcId: string | undefined
    if (beat.kind === "line") {
      if (beat.speaker === heroId && beat.to && npcs.has(beat.to)) npcId = beat.to
      else if (beat.to === heroId && beat.speaker && npcs.has(beat.speaker)) npcId = beat.speaker
      else if (beat.by.step === "npc" && beat.by.for === heroId && beat.by.character && npcs.has(beat.by.character)) {
        npcId = beat.by.character
      }
    } else if (beat.kind === "action") {
      if (beat.actor === heroId && beat.target && npcs.has(beat.target)) npcId = beat.target
      else if (beat.target === heroId && beat.actor && npcs.has(beat.actor)) npcId = beat.actor
      else if (beat.by.step === "npc" && beat.by.for === heroId && beat.by.character && npcs.has(beat.by.character)) {
        npcId = beat.by.character
      }
    }
    if (npcId) {
      const target = npcs.get(npcId)!
      return { id: target.id, kind: "npc", label: target.name ?? target.id }
    }
  }

  // Fallback to an active/recent non-private job for this hero targeting an NPC in this turn.
  const turnId = turn._id ?? turn.id
  for (const job of jobs ?? []) {
    if (turnId && job.turnId && job.turnId !== turnId) continue
    if (job.private) continue
    if (job.kind !== "reply" && job.kind !== "roll") continue
    if (!job.characterId || (job.characterId !== heroId && sheetId(job.characterId) !== heroId)) continue
    if (job.target?.kind === "npc" && npcs.has(job.target.id)) {
      const target = npcs.get(job.target.id)!
      return { id: target.id, kind: "npc", label: job.target.label ?? target.name ?? target.id }
    }
  }

  return null
}

/**
 * Whether `heroId` has an active **non-private** exchange in `turn` (so teammates can Listen In and Vote).
 * Always `false` for `private: true` scenes or hidden heroes with no public beats.
 */
export function hasActivePublicExchange(
  turn: TurnLike | null | undefined,
  heroId: string,
  jobs?: readonly HostedJobLike[]
): boolean {
  if (!turn || !heroId) return false
  if (isHeroConversationPrivate(turn, heroId)) return false
  if (activeConversationTarget(turn, heroId, jobs)) return true

  const story = turn.story ?? []
  for (let i = story.length - 1; i >= 0; i--) {
    const beat = story[i]
    if (!isProseBeat(beat) || isPrivateBeat(beat)) continue
    if (beat.by.step === "intro") continue
    if (beatInvolvesHero(beat, heroId)) return true
  }

  const turnId = turn._id ?? turn.id
  for (const job of jobs ?? []) {
    if (turnId && job.turnId && job.turnId !== turnId) continue
    if (job.private) continue
    if ((job.kind === "reply" || job.kind === "roll") && (job.status === "queued" || job.status === "running")) {
      if (job.characterId === heroId || (job.characterId && sheetId(job.characterId) === heroId)) return true
    }
  }

  return false
}

export type VoteValidationResult =
  | { ok: true; vote: Omit<ConversationVote, "updatedAt"> }
  | { ok: false; error: string }

/**
 * Pure validator for casting or updating a listener vote on another player's conversation.
 * - Rejects observing hosts (`hostWatches`) and non-seated users.
 * - Rejects self-votes, AI/NPC targets, and any `private: true` conversation.
 * - Normalizes stance, 1-line nudge (<= 80 chars), and optional suggested-chip vote.
 */
export function validateVote(
  adventure: AdventureLike | null | undefined,
  turn: TurnLike | null | undefined,
  voterUserId: string,
  input: VoteInput
): VoteValidationResult {
  if (!adventure || !turn) return { ok: false, error: "Turn not found." }
  const viewer = viewerScope(adventure, turn, voterUserId)
  if (viewer.observer) {
    return { ok: false, error: "Observing hosts watch without voting on conversations." }
  }
  if (viewer.mine.size === 0) {
    return { ok: false, error: "Only seated players can vote on a conversation." }
  }

  const speakerId = typeof input.speakerId === "string" ? input.speakerId.trim() : ""
  if (!speakerId) return { ok: false, error: "Choose a hero's conversation to vote on." }
  if (ownsHero(viewer.mine, speakerId)) {
    return { ok: false, error: "You cannot vote on your own hero's conversation." }
  }

  const speaker = turn.characters?.find((c) => c.id === speakerId)
  if (!speaker || speaker.type !== "pc" || speaker.controlledBy === "ai") {
    return { ok: false, error: "That hero is not in a player conversation." }
  }
  const dead = Boolean((speaker as { dead?: boolean }).dead)
  const fled = Boolean((speaker as { fled?: boolean }).fled)
  if (dead || fled) {
    return { ok: false, error: "That hero is no longer in the scene." }
  }

  if (isHeroConversationPrivate(turn, speakerId)) {
    return { ok: false, error: "You cannot vote on a private conversation." }
  }

  let stance: VoteStance | undefined
  if (input.stance !== undefined && input.stance !== "") {
    if (!isVoteStance(input.stance)) {
      return { ok: false, error: "Choose a valid conversation stance." }
    }
    stance = input.stance
  }

  let nudge: string | undefined
  if (input.nudge !== undefined) {
    const cleaned = input.nudge.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim()
    if (cleaned.length > MAX_VOTE_NUDGE_LENGTH) {
      return { ok: false, error: `Keep nudges to ${MAX_VOTE_NUDGE_LENGTH} characters or fewer.` }
    }
    if (cleaned.length > 0) nudge = cleaned
  }

  let suggestionIndex: number | undefined
  let suggestionLabel: string | undefined
  if (input.suggestionIndex !== undefined) {
    if (!Number.isInteger(input.suggestionIndex) || input.suggestionIndex < 0 || input.suggestionIndex > 9) {
      return { ok: false, error: "Choose a valid suggested action chip." }
    }
    suggestionIndex = input.suggestionIndex
    if (typeof input.suggestionLabel === "string") {
      const label = input.suggestionLabel.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_VOTE_SUGGESTION_LABEL_LENGTH)
      if (label) suggestionLabel = label
    }
  }

  if (!stance && !nudge && suggestionIndex === undefined) {
    return { ok: false, error: "Choose a stance, a suggested action, or write a short nudge." }
  }

  const voterHero =
    turn.characters?.find((c) => c.type === "pc" && c.controlledBy !== "ai" && ownsHero(viewer.mine, c.id))?.id ??
    Array.from(viewer.mine)[0]

  return {
    ok: true,
    vote: {
      speakerId: speaker.id,
      voterUserId,
      voterHeroId: voterHero,
      ...(stance ? { stance } : {}),
      ...(nudge ? { nudge } : {}),
      ...(suggestionIndex !== undefined ? { suggestionIndex } : {}),
      ...(suggestionLabel ? { suggestionLabel } : {}),
    },
  }
}

/** Upserts a listener's vote on a speaker's conversation (replacing any prior vote from that listener on that speaker). */
export function applyVote(votes: readonly ConversationVote[], next: ConversationVote): ConversationVote[] {
  const kept = votes.filter((v) => !(v.speakerId === next.speakerId && v.voterUserId === next.voterUserId))
  return [...kept, next]
}

/** Clears every vote targeting `speakerId` (called when that hero submits their beat or skips). */
export function clearVotesForSpeaker(votes: readonly ConversationVote[], speakerId: string): ConversationVote[] {
  return votes.filter((v) => v.speakerId !== speakerId)
}

/** Withdraws a single listener's vote on `speakerId`. */
export function clearVoteByVoter(
  votes: readonly ConversationVote[],
  speakerId: string,
  voterUserId: string
): ConversationVote[] {
  return votes.filter((v) => !(v.speakerId === speakerId && v.voterUserId === voterUserId))
}

/**
 * Filters `conversationVotes` for `viewer`, ensuring votes on a private conversation never leak to third parties.
 */
export function filterVotesForViewer<V extends Pick<ConversationVote, "speakerId" | "voterUserId" | "voterHeroId">>(
  votes: readonly V[],
  viewer: ViewerScope,
  turn: TurnLike | null | undefined
): V[] {
  if (viewer.observer) return [...votes]
  return votes.filter((v) => {
    if (ownsHero(viewer.mine, v.speakerId)) return true
    if (isHeroConversationPrivate(turn, v.speakerId)) return false
    return true
  })
}

export type PublicSuggestionChip = { label: string; text: string }

/**
 * Exposes finished `suggest` chips of non-private speakers to listeners so teammates can vote on suggested chips,
 * while strictly respecting G1: omits any speaker in a private scene OR holding private knowledge hidden from `viewer`.
 */
export function publicSuggestionsForViewer(
  adventure: AdventureLike | null | undefined,
  turn: TurnLike | null | undefined,
  jobs: readonly HostedJobLike[],
  viewer: ViewerScope
): Record<string, PublicSuggestionChip[]> {
  if (!turn) return {}
  const turnId = turn._id ?? turn.id
  const knowledge = adventure?.knowledge ?? []
  const out: Record<string, PublicSuggestionChip[]> = {}

  const hasHiddenKnowledge = (heroId: string): boolean => {
    if (viewer.observer || ownsHero(viewer.mine, heroId)) return false
    for (const fact of knowledge) {
      if (!Array.isArray(fact.knownBy) || fact.knownBy.length === 0) continue
      const speakerKnows = fact.knownBy.some((id) => id === heroId || sheetId(id) === heroId)
      if (!speakerKnows) continue
      const viewerKnows = fact.knownBy.some((id) => ownsHero(viewer.mine, id))
      if (!viewerKnows) return true
    }
    return false
  }

  for (const job of jobs) {
    if (job.kind !== "suggest" || job.status !== "done" || !job.characterId) continue
    if (turnId && job.turnId && job.turnId !== turnId) continue
    const heroId =
      turn.characters?.find((c) => c.id === job.characterId || c.id === sheetId(job.characterId!))?.id ??
      sheetId(job.characterId) ??
      job.characterId
    if (!heroId || out[heroId]) continue
    if (!viewer.observer && !ownsHero(viewer.mine, heroId)) {
      if (isHeroConversationPrivate(turn, heroId)) continue
      if (hasHiddenKnowledge(heroId)) continue
    }
    const chips = (job.suggestions ?? []).filter(
      (s): s is PublicSuggestionChip =>
        Boolean(s && typeof s === "object" && typeof (s as PublicSuggestionChip).label === "string" && typeof (s as PublicSuggestionChip).text === "string")
    )
    if (chips.length > 0) out[heroId] = chips
  }

  return out
}
