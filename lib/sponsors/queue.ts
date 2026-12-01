// How demo sponsors take turns paying for the demo's AI calls. One sponsor is active at a time, the rest wait in the
// order they paid. Pure, so Convex runs it inside one mutation (convex/aiBudget.ts) and the tests run it alone.

export const SPONSOR_STATUSES = ["pending_payment", "pending_review", "queued", "active", "depleted", "refunded"] as const
export type SponsorStatus = (typeof SPONSOR_STATUSES)[number]

export type QueueRow<Id = string> = { id: Id; status: SponsorStatus; remainingUsd: number; paidAt?: number; createdAt: number }
export type QueuePatch<Id = string> = { id: Id; status?: SponsorStatus; remainingUsd?: number; activatedAt?: number; depletedAt?: number }

// Below a hundredth of a cent, a balance is spent.
const EPSILON = 1e-6

/** Oldest first, by when they paid. */
export const fifo = <Id>(a: QueueRow<Id>, b: QueueRow<Id>) => (a.paidAt ?? a.createdAt) - (b.paidAt ?? b.createdAt) || a.createdAt - b.createdAt

/** The status a newly approved sponsor takes: active when none is, or else at the back of the line. */
export const approvedStatus = (rows: QueueRow<unknown>[]): SponsorStatus => (rows.some((row) => row.status === "active") ? "queued" : "active")

/**
 * Charges a call's cost to the sponsors. The active one pays first. When its balance runs out it is depleted, the oldest
 * queued sponsor becomes active and pays the rest, and so on. What no sponsor covers is returned as `ownerUsd`, for the
 * owner's daily limit. If none is active but some are queued, the oldest is made active first.
 */
export function chargeSponsors<Id>(rows: QueueRow<Id>[], usd: number, now: number): { patches: QueuePatch<Id>[]; ownerUsd: number } {
  const patches = new Map<Id, QueuePatch<Id>>()
  const patch = (id: Id, change: Omit<QueuePatch<Id>, "id">) => patches.set(id, { ...patches.get(id), id, ...change })
  const queued = rows.filter((row) => row.status === "queued").sort(fifo)
  let active: { id: Id; remainingUsd: number } | undefined = rows.find((row) => row.status === "active")
  let left = Math.max(0, usd)

  const promote = () => {
    const next = queued.shift()
    if (!next) return undefined
    patch(next.id, { status: "active", activatedAt: now })
    return { id: next.id, remainingUsd: next.remainingUsd }
  }
  if (!active && left > 0) active = promote()

  while (active && left > 0) {
    const take = Math.min(active.remainingUsd, left)
    const remainingUsd = active.remainingUsd - take
    left -= take
    if (remainingUsd <= EPSILON) {
      patch(active.id, { status: "depleted", remainingUsd: 0, depletedAt: now })
      active = promote()
    } else {
      patch(active.id, { remainingUsd })
      active = undefined
    }
  }
  return { patches: [...patches.values()], ownerUsd: left <= EPSILON ? 0 : left }
}

/** When the active sponsor leaves the line (refunded or held back), the oldest queued one takes its place. */
export function nextActive<Id>(rows: QueueRow<Id>[]): Id | undefined {
  return rows.filter((row) => row.status === "queued").sort(fifo)[0]?.id
}
