import { partyFollow } from "@d20/stage/traversal-motion"

// Where a party's idle companions stand once the hero they are with has walked off somewhere outside a fight: a loose
// wedge behind them, as in BG3. Worked out from ids and places alone, so everyone at a hosted table sees the same one.

export type Ground = { x: number; z: number }
export type Standing = Ground & { id: string }

export type FormationInput = {
  leaderId: string
  leaderFrom: Ground
  leaderTo: Ground
  /** The idle companions who may follow. */
  companions: readonly Standing[]
  /** Everyone else on the stage, who stays where they are. */
  occupied: readonly Standing[]
  /** Whether someone can stand at a point: on the floor, and in nothing solid. */
  isClear: (x: number, z: number) => boolean
}

export type FormationStep = {
  id: string
  to: [number, number]
  /** Seconds after the leader that they set off. */
  delay: number
  /** Their share of the leader's pace. */
  tempo: number
  /** Where they look once they arrive. */
  face: [number, number]
}

/** How far the leader has to go before the rest come along, in metres. */
export const FOLLOW_OVER = 2.5
/** How far apart everyone keeps, in metres. */
export const SPACING = 1.05
/** A companion this near to where the leader ends up is with them already, in metres. */
export const NEAR = 2.4
/** A step shorter than this is a shuffle, and is not taken, in metres. */
const SHUFFLE = 0.6
/** The first and last a companion sets off after the leader, in seconds. */
const DELAY = [0.22, 0.55] as const
// What `partyFollow` gives, which is spread over DELAY.
const PARTY_DELAY = [0.18, 0.45] as const

// The places round the leader, in metres behind them and to their left, best first. All are 1.35 to 2.35 m off.
const SLOTS: readonly (readonly [back: number, left: number])[] = [
  [1.3, 0.95],
  [1.5, -0.95],
  [2.3, 0],
  // Wider.
  [0.75, 1.95],
  [0.75, -1.95],
  [2.1, 1],
  [2.1, -1],
  // Closer, for a narrow way.
  [1.05, 0.88],
  [1.05, -0.88],
  [1.3, 0.4],
  [1.3, -0.4],
  // Beside them, for a room just entered.
  [0.3, 1.5],
  [0.3, -1.5],
]

const apart = (a: Ground, b: Ground) => Math.hypot(a.x - b.x, a.z - b.z)
const byId = (a: Standing, b: Standing) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/**
 * Who follows the leader, and to where. A companion who is near enough already, or for whom there is no room, is left
 * out and stays where they are.
 */
export function followFormation({ leaderId, leaderFrom, leaderTo, companions, occupied, isClear }: FormationInput): FormationStep[] {
  if (apart(leaderFrom, leaderTo) < 1e-3) return []
  const heading = Math.atan2(leaderTo.x - leaderFrom.x, leaderTo.z - leaderFrom.z)
  const sin = Math.sin(heading)
  const cos = Math.cos(heading)
  const slots = SLOTS.map(([back, left]) => ({ x: leaderTo.x - sin * back + cos * left, z: leaderTo.z - cos * back - sin * left }))

  const roomy = (p: Ground, others: readonly Ground[]) => others.every((o) => apart(p, o) >= SPACING - 1e-6)
  // Half way to the leader is looked at too, so no one stops on the far side of a thin wall from them.
  const joined = (p: Ground) => isClear((p.x + leaderTo.x) / 2, (p.z + leaderTo.z) / 2)

  const taken: Ground[] = [leaderTo, ...occupied.filter((o) => o.id !== leaderId)]
  let going: Standing[] = []
  for (const c of companions.filter((c) => c.id !== leaderId).sort(byId)) {
    if (apart(c, leaderTo) <= NEAR && roomy(c, taken) && joined(c)) taken.push(c)
    else going.push(c)
  }

  // One with nowhere to go stays put, and then the rest keep clear of them, so they are placed again.
  for (;;) {
    const held = [...taken]
    const placed: { id: string; to: Ground }[] = []
    const stays = going.find((c) => {
      const to = slots.find((s) => roomy(s, held) && isClear(s.x, s.z) && joined(s))
      if (!to || apart(c, to) < SHUFFLE) return true
      held.push(to)
      placed.push({ id: c.id, to })
      return false
    })
    if (stays) {
      taken.push(stays)
      going = going.filter((c) => c !== stays)
      continue
    }
    const follows = partyFollow([leaderId, ...placed.map((p) => p.id)]).slice(1)
    const stretch = (DELAY[1] - DELAY[0]) / (PARTY_DELAY[1] - PARTY_DELAY[0])
    return placed.map(({ id, to }, i) => ({
      id,
      to: [to.x, to.z],
      delay: DELAY[0] + (follows[i].delay - PARTY_DELAY[0]) * stretch,
      tempo: follows[i].tempo,
      face: [leaderTo.x, leaderTo.z],
    }))
  }
}
