// A live table carries only the current turn and the one before it (convex/watch.ts). A turn is never written once the
// game has left it, so the page asks for each earlier one once, keeps it, and joins them here into the whole game.
// Pure, so it is tested without a browser. The hook is lib/context/use-whole-table.ts.

type TurnRow = { _id: string; order: number }

export type LiveTable = {
  adventure: { _id: string }
  turn: TurnRow | null
  // In order: the turn before the current one, if there is one, then the current one and any after it.
  turns: TurnRow[]
  // What this viewer may see. Turns were filtered by it, so they are asked for again when it changes.
  viewerKey: string
}

type Past<T extends LiveTable> = { turns: T["turns"]; next: number }

export type Whole<T extends LiveTable> = {
  live: T | null
  key: string | null
  // Every turn whose order is below `next`, each as the game left it.
  past: Past<T>
  // The turns still to fetch, from `from` up to but not including `before`.
  missing: { from: number; before: number } | null
  // The last table that had all its turns. It stays up while a gap is fetched.
  table: T | null
}

const NONE = { turns: [], next: Number.MIN_SAFE_INTEGER }

export const emptyWhole = <T extends LiveTable>(): Whole<T> => ({ live: null, key: null, past: NONE, missing: null, table: null })

export const tableKey = (table: Pick<LiveTable, "adventure" | "viewerKey">) => `${table.adventure._id} ${table.viewerKey}`

/** The game with this live result taken in. */
export function takeLive<T extends LiveTable>(whole: Whole<T>, live: T | null): Whole<T> {
  if (!live) return { ...whole, live: null, missing: null, table: null }
  const key = tableKey(live)
  const kept = whole.key === key ? whole : { ...emptyWhole<T>(), key }
  const first = live.turns[0]
  if (!live.turn || !first) return { ...kept, live, missing: null, table: live }
  // The live turns start at the current one only when no turn came before it.
  const complete = first._id === live.turn._id || first.order <= kept.past.next
  if (!complete) return { ...kept, live, missing: { from: kept.past.next, before: first.order } }
  const turns = [...kept.past.turns.filter((t) => t.order < first.order), ...live.turns]
  const next = live.turn.order
  return { live, key, past: { turns: turns.filter((t) => t.order < next), next }, missing: null, table: { ...live, turns } }
}

/** The game with fetched turns taken in, unless they were asked for by a viewer or for a gap it no longer has. */
export function takePast<T extends LiveTable>(whole: Whole<T>, key: string, gap: { from: number; before: number }, turns: T["turns"]): Whole<T> {
  if (whole.key !== key || whole.missing?.from !== gap.from || whole.missing.before > gap.before) return whole
  return takeLive({ ...whole, past: { turns: [...whole.past.turns, ...turns], next: gap.before } }, whole.live)
}
