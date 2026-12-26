export interface Fighter {
  id: string
  side: "party" | "foe"
  x: number
  z: number
}

/** One round of a fight: heroes and foes act in turn, each against the nearest of the other side. */
export function fightRound(fighters: readonly Fighter[]): { from: string; to: string }[] {
  const heroes = fighters.filter((f) => f.side === "party")
  const foes = fighters.filter((f) => f.side === "foe")
  if (!heroes.length || !foes.length) return []
  const nearest = (from: Fighter, others: readonly Fighter[]) =>
    others.reduce((best, f) => (Math.hypot(f.x - from.x, f.z - from.z) < Math.hypot(best.x - from.x, best.z - from.z) ? f : best))
  return Array.from({ length: Math.max(heroes.length, foes.length) }, (_, i) => [heroes[i], foes[i]])
    .flat()
    .filter((f) => f !== undefined)
    .map((f) => ({ from: f.id, to: nearest(f, f.side === "party" ? foes : heroes).id }))
}
