import { REST_NAMES, REST_SECONDS } from "../sheet/time"
import type { StoryBeat } from "./beats"

/**
 * The rests a turn's story tells, read from the entries the rules write for them: one for each hero, in a row. The
 * clock jumps as the rules apply a rest, and the story reaches it some paragraphs later, so the stage asks this where
 * the rest is told.
 */

export type ToldRest = {
  kind: keyof typeof REST_NAMES
  /** The first and last paragraphs it is told in. */
  from: number
  to: number
  heroes: string[]
}

const restOf = (beat: StoryBeat): ToldRest["kind"] | undefined =>
  beat.kind !== "feature" ? undefined : beat.name === REST_NAMES.long ? "long" : beat.name === REST_NAMES.short ? "short" : undefined

export function toldRests(paragraphs: readonly { beats: readonly StoryBeat[] }[]): ToldRest[] {
  const rests: ToldRest[] = []
  paragraphs.forEach((paragraph, at) => {
    for (const beat of paragraph.beats) {
      const kind = restOf(beat)
      if (!kind || beat.kind !== "feature") continue
      const last = rests.at(-1)
      // Everyone rests together, so a hero named again is a second rest.
      if (last && last.kind === kind && at - last.to <= 1 && !last.heroes.includes(beat.character)) {
        last.to = at
        last.heroes.push(beat.character)
      } else rests.push({ kind, from: at, to: at, heroes: [beat.character] })
    }
  })
  return rests
}

/** The story's clock as far as it has been told: `seconds` less the hours of every rest still to come. */
export const toldClock = (seconds: number, rests: readonly ToldRest[], toCome: (paragraph: number) => boolean): number =>
  Math.max(0, seconds - rests.reduce((hours, rest) => hours + (toCome(rest.from) ? REST_SECONDS[rest.kind] : 0), 0))
