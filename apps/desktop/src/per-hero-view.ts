import {
  activeConversationTarget,
  type ConversationTarget,
  hasActivePublicExchange,
  isHeroConversationPrivate,
} from "@d20/gm-core/host/conversation-votes"
import { beatPrivateTo, type HostedJobLike, type TurnCharacterLike, type TurnLike } from "@d20/gm-core/host/private-view"
import type { StoryBeat } from "@d20/gm-core/story/beats"

// Hosted parallel exploration (plans/parallel-exploration.md): each player's camera and narration follow their own
// heroes, while the stage still shows everyone else's beats as they happen. A focus moment draws every player's view
// to one shot. When a player opts to Listen In on another hero's non-private conversation (`listeningTo`), that hero's
// non-private beats pull the listener's camera and narrator onto the conversation live (never for `private: true` beats).
// All of it reads structured ids, never the story's words, so a round read again plays the same.

/** Who a beat names, by id: who took it, who it answers, who speaks, acts, rolls, or is struck, healed or affected. */
function namedIn(beat: StoryBeat): string[] {
  const b = beat as StoryBeat & {
    character?: string
    speaker?: string
    to?: string
    actor?: string
    target?: string
    attack?: { target?: string }
    harm?: { target: string }[]
    conditions?: { target?: string }[]
  }
  return [
    beat.by.character,
    beat.by.for,
    b.character,
    b.speaker,
    b.to,
    b.actor,
    b.target,
    b.attack?.target,
    ...(b.harm ?? []).map((h) => h.target),
    ...(b.conditions ?? []).map((c) => c.target),
  ].filter((id): id is string => typeof id === "string")
}

const isBeatPrivate = (beat: StoryBeat): boolean =>
  Boolean(beatPrivateTo(beat) || (beat as { private?: boolean }).private)

/**
 * Whether a paragraph is this player's to read and watch: the round's own words, anything in combat, a focus moment's
 * beats, a beat that names one of their heroes, or (when `listeningTo` is set) a non-private beat naming the hero
 * they are listening in on. Private beats belonging to `listeningTo` are strictly excluded.
 */
export function isRelevantParagraph(
  beats: readonly StoryBeat[],
  mine: ReadonlySet<string>,
  inCombat: boolean,
  listeningTo?: string | null
): boolean {
  if (inCombat) return true
  return beats.some((b) => {
    const priv = isBeatPrivate(b)
    if (b.by.step === "intro" || b.by.step === "round" || b.by.step === "banter" || !!b.by.focus) {
      if (!priv) return true
      return namedIn(b).some((id) => mine.has(id))
    }
    if (namedIn(b).some((id) => mine.has(id))) return true
    if (listeningTo && !priv && b.kind !== "reply" && namedIn(b).includes(listeningTo)) return true
    return false
  })
}

/**
 * Whether a paragraph is only a step someone took by pointing at the scene: it was seen as it was made, and its rolls
 * were shown beside the hero, so it is not read out. A blow struck at them on the way is.
 */
export function isPointedStep(beats: readonly StoryBeat[]): boolean {
  return beats.length > 0 && beats.every((b) => b.by.pointed && (b.kind === "move" || b.kind === "feature" || (b.kind === "roll" && !b.attack && !b.harm?.length)))
}

/** Whether this player watches their own heroes: a hosted table in Open Spotlight where they play some heroes, not all. */
export function perHeroView(openSpotlight: boolean, mine: ReadonlySet<string>, humanHeroes: readonly string[]): boolean {
  return openSpotlight && mine.size > 0 && humanHeroes.some((id) => !mine.has(id))
}

/**
 * Resolves which character the stage camera focuses when idle or following a conversation:
 * - Observing host (`observing && followedHeroId`): locks onto `followedHeroId`.
 * - Listening In (`perHero && listeningTo`): follows `listeningTo` when their conversation is non-private.
 * - Standard `perHeroView`: stays on one of `mine` while another player acts elsewhere.
 * - Default: follows `actor`.
 */
export function resolveCameraActor<C extends TurnCharacterLike>(args: {
  actor: C | undefined
  turn: (Omit<TurnLike, "characters"> & { characters: readonly C[] }) | null | undefined
  mine: ReadonlySet<string>
  perHero: boolean
  listeningTo?: string | null
  observing?: boolean
  followedHeroId?: string | null
}): C | undefined {
  const { actor, turn, mine, perHero, listeningTo, observing, followedHeroId } = args
  if (!turn) return actor
  if (observing && followedHeroId) {
    const followed = turn.characters.find((c) => c.id === followedHeroId && c.type === "pc")
    if (followed) return followed
  }
  if (!observing && perHero && listeningTo && !mine.has(listeningTo)) {
    const speaker = turn.characters.find((c) => c.id === listeningTo && c.type === "pc" && c.controlledBy !== "ai")
    if (speaker && !isHeroConversationPrivate(turn, speaker.id)) return speaker
  }
  if (perHero && actor && !mine.has(actor.id)) {
    return turn.characters.find((c) => mine.has(c.id)) ?? actor
  }
  return actor
}

export type ListenableHero = {
  heroId: string
  name: string
  target: ConversationTarget | null
}

/**
 * Other human heroes in an active **non-private** exchange that a seated player in hosted Open Spotlight can Listen In on.
 * Always empty outside `perHeroView`, and strictly excludes any hero whose scene/conversation is private (G1).
 */
export function listenableHeroes(
  turn: TurnLike | null | undefined,
  mine: ReadonlySet<string>,
  openSpotlight: boolean,
  jobs?: readonly HostedJobLike[]
): ListenableHero[] {
  if (!turn || !openSpotlight || mine.size === 0) return []
  const out: ListenableHero[] = []
  for (const c of turn.characters ?? []) {
    const dead = Boolean((c as { dead?: boolean }).dead)
    const fled = Boolean((c as { fled?: boolean }).fled)
    if (c.type !== "pc" || c.controlledBy === "ai" || dead || fled) continue
    if (mine.has(c.id)) continue
    if (isHeroConversationPrivate(turn, c.id)) continue
    if (!hasActivePublicExchange(turn, c.id, jobs)) continue
    out.push({
      heroId: c.id,
      name: c.name ?? c.id,
      target: activeConversationTarget(turn, c.id, jobs),
    })
  }
  return out
}
