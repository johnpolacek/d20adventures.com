import type { RollMode } from "../sheet/check"

export function mapConvexTurnToTurn(raw: unknown): import("../types/adventure").Turn | null {
  if (!raw || typeof raw !== "object" || !("encounterId" in raw) || !("title" in raw)) return null
  const t = raw as {
    _id: string
    encounterId: string
    title: string
    story: import("../story/beats").StoryBeat[]
    characters: import("../types/adventure").TurnCharacter[]
    adventureId: string
    mode?: import("../sheet/encounter-mode").EncounterMode
    hotspots?: import("../sheet/encounter-mode").ActiveHotspot[]
    isFinalEncounter?: boolean
    reaction?: import("../types/adventure").ReactionOffered & { resume?: unknown }
    focus?: import("../sheet/focus").Focus
    sceneFacts?: import("../story/scene-state").SceneFact[]
  }
  // A reaction offer is carried without what the engine keeps to play the turn again. A cleared one is null.
  const reaction = t.reaction ? (({ resume: _resume, ...offer }) => offer)(t.reaction) : undefined
  return {
    id: t._id,
    encounterId: t.encounterId,
    title: t.title,
    story: t.story ?? [],
    characters: t.characters,
    adventureId: t.adventureId,
    ...(t.mode ? { mode: t.mode } : {}),
    ...(t.hotspots?.length ? { hotspots: t.hotspots } : {}),
    isFinalEncounter: t.isFinalEncounter,
    ...(reaction ? { reaction } : {}),
    ...(t.focus ? { focus: t.focus } : {}),
    ...(t.sceneFacts?.length ? { sceneFacts: t.sceneFacts } : {}),
  }
}

export function rollD20(): number {
  return Math.floor(Math.random() * 20) + 1
}

/** The d20s for a roll: the ones the roller sent, and any still missing rolled here. Advantage and Disadvantage take two. */
export function d20sFor(mode: RollMode, sent: readonly number[] = []): number[] {
  const dice = sent.slice(0, mode === "normal" ? 1 : 2)
  while (dice.length < (mode === "normal" ? 1 : 2)) dice.push(rollD20())
  return dice
}

/** One die of the given size, for damage. */
export const rollDie = (sides: number): number => Math.floor(Math.random() * sides) + 1
