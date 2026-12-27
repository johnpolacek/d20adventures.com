// How fast a roll plays. The roll that opens an encounter plays in full, and the ones after it are quick.

import type { RollKind } from "./roll-view"

export type RollPace = "full" | "quick"

// The roll that opened each encounter, so the same roll shown again keeps its pace.
const opened = new Map<string, string>()

/** The pace of the roll `roll` in `encounter`. Each is a key of the caller's own. */
export function rollPace(encounter: string, roll: string): RollPace {
  if (!opened.has(encounter)) opened.set(encounter, roll)
  return opened.get(encounter) === roll ? "full" : "quick"
}

/**
 * When each part of a roll arrives, in seconds from the throw: the die lands, the total follows, then the verdict, which
 * is given a moment.
 */
export const ROLL_AT = { land: 1.25, total: 1.6, verdict: 2.05 }
/** A quick roll plays this many times faster. */
export const QUICK = 1.75

/**
 * Whether a roll the player makes takes the middle of the stage: every check, save and Death Saving Throw, and the attack
 * that opens an encounter. The attacks after it stay on the card, so the fight stays in view.
 */
export const takesStage = (kind: RollKind, pace: RollPace = "full") => kind !== "attack" || pace === "full"
