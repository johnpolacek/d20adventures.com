// Pure, browser- and Convex-safe (ES2021, no SRD imports), as merge-turn.ts is.
//
// A trade changes a hero, the shared Party Pack and a merchant at once. It is worked out from what was read a moment
// before, so it is saved in one step and only while all of that still stands. Otherwise two trades sent together would
// both spend the same coins. Convex checks it in one transaction (convex/adventure.ts `commitGearAndPack`), and the
// desktop's local store at once (apps/desktop/runtime/store.ts).

/** What a gear change was worked out from, null for none. Only what is given is checked. */
export type GearRead = {
  partyPack?: unknown
  merchants?: unknown
  crime?: unknown
  characters?: { id: string; character: unknown }[]
}

/** Whether two stored values are the same, whatever order their fields come in. A field left undefined is absent. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => sameValue(item, b[i]))
  const fields = (o: object) => Object.entries(o).filter(([, value]) => value !== undefined)
  const left = fields(a)
  const right = new Map(fields(b))
  return left.length === right.size && left.every(([key, value]) => right.has(key) && sameValue(value, right.get(key)))
}

/** Whether anything a gear change was worked out from has changed since it was read. */
export function gearChanged(
  adventure: { partyPack?: unknown; merchants?: unknown; crime?: unknown },
  turn: { characters: readonly { id: string }[] },
  expected: GearRead
): boolean {
  return (
    (["partyPack", "merchants", "crime"] as const).some((key) => expected[key] !== undefined && !sameValue(adventure[key] ?? null, expected[key])) ||
    Boolean(expected.characters?.some(({ id, character }) => !sameValue(turn.characters.find((c) => c.id === id) ?? null, character)))
  )
}
