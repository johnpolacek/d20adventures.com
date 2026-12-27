import { isHumanPc, type ModeCharacter } from "@d20/gm-core/sheet/encounter-mode"
import { slotOf } from "@d20/gm-core/sheet/turn-slot"

/**
 * One step Continue runs, which plays itself once. The heroes who have acted are part of it: in Open Spotlight each
 * hero's beat has the NPCs answer again, so the same NPC comes up more than once in a round. A step that fails changes
 * none of this, so it is not tried again on its own.
 */
export function continueKeyOf(turn: { _id: string; characters: readonly ModeCharacter[]; reaction?: { expiresAt: number } | null }, nextId: string | undefined): string {
  const acted = turn.characters.filter((c) => isHumanPc(c) && slotOf(c).phase === "complete").length
  return `${turn._id}:${nextId ?? "round"}:${acted}${turn.reaction ? `:${turn.reaction.expiresAt}` : ""}`
}
