import type { TurnCharacter } from "../types/adventure"
import { isAiControlledPc, isHumanPc, takesTurn } from "../utils/turn-actors"
import type { StoryBeat } from "./beats"

/**
 * Who plays the heroes, for a table of two or more people. The round's script names only those who have acted, so
 * without this one player's hero walking off read as the whole party leaving, and ended the round before another
 * player had a turn. Empty for a lone player, whose AI companions follow.
 */
export function playersNote(turn: { story: readonly StoryBeat[]; characters: readonly TurnCharacter[] }): string {
  const players = turn.characters.filter((c) => isHumanPc(c) && takesTurn(c))
  if (players.length < 2) return ""
  const acted = new Set(turn.story.flatMap((b) => (b.kind !== "move" && (b.by.step === "reply" || b.by.step === "roll") && b.by.character ? [b.by.character] : [])))
  const companions = turn.characters.filter((c) => isAiControlledPc(c) && takesTurn(c)).map((c) => c.name)
  return `Heroes played by different people: ${players.map((c) => `${c.name} (${acted.has(c.id) ? "has acted this round" : "has not acted yet this round"})`).join(", ")}. Each speaks only for their own hero. A condition that the heroes or the party leave, agree, refuse or are done is met only when it holds for every one of them, unless the condition names a single hero.${companions.length ? ` AI companions who go along with the players' heroes: ${companions.join(", ")}.` : ""}\n\n`
}
