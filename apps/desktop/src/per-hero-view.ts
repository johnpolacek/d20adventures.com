import type { StoryBeat } from "@d20/gm-core/story/beats"

// Hosted parallel exploration (plans/parallel-exploration.md): each player's camera and narration follow their own
// heroes, while the stage still shows everyone else's beats as they happen. A focus moment draws every player's view
// to one shot. All of it reads structured ids, never the story's words, so a round read again plays the same.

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

/**
 * Whether a paragraph is this player's to read and watch: the round's own words, anything in combat, a focus moment's
 * beats, or a beat that names one of their heroes. Another hero's beat elsewhere still moves the stage, unread.
 */
export function isRelevantParagraph(beats: readonly StoryBeat[], mine: ReadonlySet<string>, inCombat: boolean): boolean {
  if (inCombat) return true
  return beats.some((b) => b.by.step === "intro" || b.by.step === "round" || !!b.by.focus || namedIn(b).some((id) => mine.has(id)))
}

/** Whether this player watches their own heroes: a hosted table in Open Spotlight where they play some heroes, not all. */
export function perHeroView(openSpotlight: boolean, mine: ReadonlySet<string>, humanHeroes: readonly string[]): boolean {
  return openSpotlight && mine.size > 0 && humanHeroes.some((id) => !mine.has(id))
}
