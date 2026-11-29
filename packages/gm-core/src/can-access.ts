// Whether a user may see an adventure: its owner, or, outside practice runs, one of its players. Convex's live turn
// query asks it too (convex/watch.ts), so a guest taken off the table stops seeing turns at once. It stands apart from
// access.ts so Convex can import it without the ports and the rules they reach.
export function userCanAccessAdventure(userId: string, adventure: { ownerId: string; runType?: string; playerIds?: string[] }): boolean {
  if ((adventure.runType ?? "campaign") === "practice") {
    return adventure.ownerId === userId
  }
  return adventure.ownerId === userId || (Array.isArray(adventure.playerIds) && adventure.playerIds.includes(userId))
}
