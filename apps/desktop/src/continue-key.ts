import type { ModeCharacter } from "@d20/gm-core/sheet/encounter-mode"
import { slotOf } from "@d20/gm-core/sheet/turn-slot"

/**
 * One step Continue runs, which plays itself once. The heroes who have acted are part of it: in Open Spotlight a
 * hero's beat, the AI's heroes' too, can have the NPCs answer again, so the same NPC comes up more than once in a round. A step that fails changes
 * none of this, so it is not tried again on its own.
 */
export function continueKeyOf(turn: { _id: string; characters: readonly ModeCharacter[]; reaction?: { expiresAt: number } | null }, nextId: string | undefined): string {
  const acted = turn.characters.filter((c) => c.type === "pc" && slotOf(c).phase === "complete").length
  return `${turn._id}:${nextId ?? "round"}:${acted}${turn.reaction ? `:${turn.reaction.expiresAt}` : ""}`
}

/** The round an all-AI game was last told to play on from. */
export type WatchMark = { adventureId: string; order: number }

/** Whether an all-AI game has played `every` rounds since its mark, and asks before it plays on. */
export function watchPaused(mark: WatchMark | null, adventureId: string | null, order: number | undefined, every: number | undefined): boolean {
  return Boolean(every && mark && mark.adventureId === adventureId && order !== undefined && order - mark.order >= every)
}
