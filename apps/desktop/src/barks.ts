// The barks a turn's story gives the stage: a word in passing from a hero whose Passive Perception caught something.
// Read from what the rules wrote on the beat (story/beats `sensed`), never from its words. A private notice is kept quiet.

import type { Sensed, StoryBeat } from "@d20/gm-core/story/beats"
import { isDown } from "@d20/gm-core/utils/turn-actors"

/** Where what was noticed is, as the beat has it: who, a mark of the set, or a point of the floor in feet. */
export type NoticedAt = { target?: string; place?: string; point?: { x: number; y: number } }
export type StagedBark = { key: string; character: string; text: string; tag: string; at?: NoticedAt }

/** How long the floor glimmers where something was noticed. */
export const NOTICED_SECONDS = 3.5

const LINES: Record<Sensed, readonly string[]> = {
  secret: ["Wait. There’s something here.", "This isn’t what it looks like.", "Hold on. Look at this."],
  trap: ["Hold. Something’s off ahead.", "Careful. Mind your step.", "Stop. Don’t touch anything."],
  hider: ["We’re not alone.", "There. Someone’s hiding.", "I see you."],
}

/**
 * The bark each paragraph gives, by its number. Only heroes speak: what notices them may be a beast. The round and the
 * paragraph pick the line, so two in a row differ and a round read again says what it said before.
 */
export function stagedBarks(
  paragraphs: readonly { beats: readonly StoryBeat[] }[],
  turn: { _id: string; order?: number; characters: readonly (Parameters<typeof isDown>[0] & { id: string; type: string })[] } | undefined
): Map<number, StagedBark> {
  const barks = new Map<number, StagedBark>()
  if (!turn) return barks
  paragraphs.forEach((paragraph, at) => {
    const beat = paragraph.beats.find((b) => b.kind === "feature" && b.sensed && !b.private)
    if (beat?.kind !== "feature" || !beat.sensed) return
    const hero = turn.characters.find((c) => c.id === beat.character)
    if (hero?.type !== "pc" || isDown(hero)) return
    const lines = LINES[beat.sensed]
    const { target, place, point } = beat
    barks.set(at, {
      key: `${turn._id}:${at}`,
      character: hero.id,
      text: lines[((turn.order ?? 0) + at) % lines.length],
      tag: "Perception",
      ...(target || place || point ? { at: { ...(target ? { target } : {}), ...(place ? { place } : {}), ...(point ? { point: { x: point.x, y: point.y } } : {}) } } : {}),
    })
  })
  return barks
}
