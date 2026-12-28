import type { StoryBeat } from "@d20/gm-core/story/beats"
import type { StoryParagraph } from "@d20/gm-core/story/render"

const hurts = (beat: StoryBeat, isThem: (id: string | undefined) => boolean) =>
  (beat.kind === "roll" || beat.kind === "feature") && ((beat.kind === "roll" && isThem(beat.attack?.target)) || (beat.harm ?? []).some((h) => isThem(h.target)))

const names = (beat: StoryBeat, isThem: (id: string | undefined) => boolean) =>
  beat.kind === "action" ? isThem(beat.actor) || isThem(beat.target) : beat.kind === "line" ? isThem(beat.speaker) || isThem(beat.to) : false

// The paragraph someone the game has just taken out leaves at, among those from `from` on. A blow takes them as its
// result is told, not as its die is shown: the paragraph after the last roll against them, when the same character's
// roll wrote it. Else the first that names them, or -1.
export function leavesAt(paragraphs: readonly StoryParagraph[], from: number, isThem: (id: string | undefined) => boolean): number {
  const blow = paragraphs.findLastIndex((p, i) => i >= from && p.beats.some((b) => hurts(b, isThem)))
  if (blow >= 0) {
    const by = paragraphs[blow].beats.find((b) => hurts(b, isThem))?.by
    const told = paragraphs[blow + 1]?.beats[0]
    return told && told.kind !== "roll" && told.kind !== "reply" && told.by.step === by?.step && told.by.character === by?.character ? blow + 1 : blow
  }
  return paragraphs.findIndex((p, i) => i >= from && p.beats.some((b) => names(b, isThem)))
}
