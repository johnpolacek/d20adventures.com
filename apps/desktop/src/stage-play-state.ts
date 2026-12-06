// Decisions StagePlay makes about its own state, kept pure so they can be tested apart from React.

export type Panel = "journal" | "chat" | "settings" | "map" | "feedback" | "pack" | "merchant" | "shortcuts"

/**
 * What a reply being written belongs to: the round in play and the hero who acts in it. A past round read again never
 * changes it, so a draft survives reading back.
 */
export function replyKey<T extends { _id: string }>(view: { live?: T; past?: T }, actorOf: (turn: T) => { id: string } | undefined): string {
  const live = view.live
  return live ? `${live._id}:${actorOf(live)?.id ?? ""}` : ""
}

/**
 * The panel still open. The merchant's wares and the city map close once the game has no merchant or map to show,
 * since a panel left open with nothing in it keeps the stage's own keys (H and 1 to 9) quiet.
 */
export function livePanel(open: Panel | null, has: { merchant: boolean; map: boolean }): Panel | null {
  if (open === "merchant" && !has.merchant) return null
  if (open === "map" && !has.map) return null
  return open
}

/** A value StagePlay keeps for one adventure, such as the last chat line read or an ending's rating sent. */
export type PerAdventure<T> = { adventureId: string | null; value: T }

/** The value kept for this adventure, or null when it was kept for another. */
export function forAdventure<T>(kept: PerAdventure<T> | null, adventureId: string | null): T | null {
  return kept && kept.adventureId === adventureId ? kept.value : null
}
