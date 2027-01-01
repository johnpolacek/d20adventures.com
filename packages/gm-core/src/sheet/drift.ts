import { z } from "zod"
import type { HazardRuntimeState } from "./hazards-state"
import type { EncounterFloor, Place, Staged } from "./placement"
import { type Floor, heightAt, inWater, type Point, pointInPolygon, type Solid, type Water } from "./space"
import { standable, standSpot } from "./stand-spot"
import type { WorldObjectsState } from "./world-objects"

// A boat that has cast off. The scene stays with the boat and the bank goes by, since the boat is where the fight, the
// cabin and its lamps are. So a round adrift moves everything that is not aboard: the bank, the pier, the river's edges
// and whoever stands ashore. Whoever swims is carried down with the boat, by the same water.

/** How far the bank has gone by since the boat cast off, in feet, and in how many rounds. */
export const driftSchema = z.object({ x: z.number(), y: z.number(), rounds: z.number().int().min(1) })
export type Drift = z.infer<typeof driftSchema>

/**
 * How an encounter's boat drifts once the world flag `flag` is set: `feet` a round, of which the first rounds' `out`
 * carry it away from the bank and the rest downstream. After the last of `out` it goes straight down.
 */
export const driftRuleSchema = z
  .object({
    flag: z.string().min(1),
    feet: z.number().min(1).max(60).default(10),
    out: z.array(z.number().min(0).max(60)).max(12).default([]),
  })
  .strict()
export type DriftRule = z.infer<typeof driftRuleSchema>

/**
 * A set's boat, in feet: what it is called ("the tug"), its outline on the water, the water as it lies with the boat
 * gone, and which ways are downstream and out from its berth, each a unit step on the floor.
 */
export type Vessel = { name: string; outline: readonly Point[]; water: Water; down: { x: number; y: number }; out: { x: number; y: number } }

type Afloat = Floor & { vessel?: Vessel; drift?: Drift; places?: readonly Place[]; cast?: readonly Staged[]; party?: readonly Staged[]; spare?: readonly Point[] }

/** The bank a set draws runs out in the end, so a boat drifts no farther than this many rounds. */
export const ROUNDS_ADRIFT = 12
// A rail or a sill stands on the hull's edge, so what lies this near it, in feet, is aboard too.
export const RAIL = 1

const tenth = (n: number) => Math.round(n * 10) / 10 || 0

/** Where the bank stands after one more round adrift. */
export function driftOn(rule: DriftRule, vessel: Vessel, drift?: Drift): Drift {
  const done = drift?.rounds ?? 0
  if (drift && done >= ROUNDS_ADRIFT) return drift
  const out = Math.min(rule.out[done] ?? 0, rule.feet)
  const down = Math.sqrt(rule.feet ** 2 - out ** 2)
  return {
    x: tenth((drift?.x ?? 0) - vessel.out.x * out - vessel.down.x * down),
    y: tenth((drift?.y ?? 0) - vessel.out.y * out - vessel.down.y * down),
    rounds: done + 1,
  }
}

function edgeOf(ring: readonly Point[], at: Point): { edge: Point; feet: number } {
  let near = { edge: at, feet: Number.POSITIVE_INFINITY }
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[j], ring[i]]
    const [dx, dy] = [b.x - a.x, b.y - a.y]
    const along = dx * dx + dy * dy
    const t = along ? Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.y - a.y) * dy) / along)) : 0
    const edge = { x: a.x + t * dx, y: a.y + t * dy }
    const feet = Math.hypot(at.x - edge.x, at.y - edge.y)
    if (feet < near.feet) near = { edge, feet }
  }
  return near
}

const toEdge = (ring: readonly Point[], at: Point): number => edgeOf(ring, at).feet

/** The point of the boat's edge nearest to one on or off it, and how far off it is, in feet. */
export const hullAt = (vessel: Vessel, at: Point): { edge: Point; feet: number } => edgeOf(vessel.outline, at)

/** How far a point is from the boat's edge, in feet. */
export const toHull = (vessel: Vessel, at: Point): number => toEdge(vessel.outline, at)

/** Whether a point is aboard: on the boat's deck, or on its rail. */
export const aboard = (vessel: Vessel, at: Point): boolean => pointInPolygon(vessel.outline, at) || toHull(vessel, at) <= RAIL

const by = <T extends { x: number; y: number }>(point: T, step: { x: number; y: number }): T => ({ ...point, x: point.x + step.x, y: point.y + step.y })

const kept = new WeakMap<object, Map<string, object>>()

/** An encounter's floor with its boat adrift: the boat where it is, and the bank gone by as far as `drift` says. */
export function adrift<T extends Afloat>(floor: T, drift: Drift | undefined): T {
  const { vessel } = floor
  if (!vessel || !drift || (!drift.x && !drift.y)) return floor
  const key = `${drift.x},${drift.y}`
  const made = kept.get(floor)?.get(key)
  if (made) return made as T
  const move = <P extends Point>(point: P): P => (aboard(vessel, point) ? point : by(point, drift))
  const each = <S extends { at: Point }>(list: readonly S[]) => list.map((one) => ({ ...one, at: move(one.at) }))
  const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  // A way from the boat to the bank is a way no longer.
  const both = <W extends { from: Point; to: Point }>(ways: readonly W[]) =>
    ways.flatMap((way) => {
      const [from, to] = [aboard(vessel, way.from), aboard(vessel, way.to)]
      if (from && to) return [way]
      return from || to ? [] : [{ ...way, from: by(way.from, drift), to: by(way.to, drift) }]
    })
  const next = {
    ...floor,
    drift,
    solids: floor.solids.map(move),
    doors: floor.doors.map(([a, b]) => (aboard(vessel, middle(a, b)) ? ([a, b] as const) : ([by(a, drift), by(b, drift)] as const))),
    water: [...vessel.water.map((ring) => ring.map((point) => by(point, drift))), vessel.outline],
    ...(floor.waypoints ? { waypoints: floor.waypoints.map(move) } : {}),
    ...(floor.places ? { places: each(floor.places) } : {}),
    ...(floor.cast ? { cast: each(floor.cast) } : {}),
    ...(floor.party ? { party: each(floor.party) } : {}),
    ...(floor.spare ? { spare: floor.spare.map(move) } : {}),
    ...(floor.hazards ? { hazards: floor.hazards.map((hazard) => ({ ...hazard, shape: move(hazard.shape as Solid & Point) })) } : {}),
    ...(floor.drops ? { drops: floor.drops.map((drop) => ({ ...drop, shape: move(drop.shape as Solid & Point) })) } : {}),
    ...(floor.levels
      ? {
          levels: floor.levels.map((level) => (level.polygon.some((point) => aboard(vessel, point)) ? level : { ...level, polygon: level.polygon.map((point) => by(point, drift)) })),
        }
      : {}),
    ...(floor.connectors ? { connectors: both(floor.connectors) } : {}),
    ...(floor.links ? { links: both(floor.links) } : {}),
  } as T
  const all = kept.get(floor) ?? new Map<string, object>()
  all.set(key, next)
  kept.set(floor, all)
  return next
}

type Carried = { position?: Point; dead?: boolean; id: string }

/**
 * Everyone after the bank has gone by a further `step`: whoever is aboard or swims stays by the boat, and whoever is
 * ashore goes with the bank. `floor` is the floor before the step, and `after` the one it leads to. One the bank has
 * come over in the water, or whom a pile would stand on, is put on the nearest clear spot.
 */
export function carried<T extends Carried>(characters: readonly T[], floor: Afloat, after: Afloat, step: { x: number; y: number }): T[] {
  const { vessel } = floor
  if (!vessel) return [...characters]
  return characters.map((one) => {
    const at = one.position
    if (!at || aboard(vessel, at)) return one
    const swims = heightAt(at) <= 0 && inWater(floor.water, at)
    if (!swims) return { ...one, position: by(at, step) }
    if (inWater(after.water, at) || standable(after, at)) return one
    const clear = standSpot({ floor: after, to: at, walker: at, others: characters.flatMap((other) => (other.id !== one.id && other.position ? [other.position] : [])) })
    return clear ? { ...one, position: clear } : one
  })
}

/** What lies on the floor of an encounter after the bank has gone by a further `step`: grease, fire, a dropped torch. */
export function carriedThings<H extends Partial<HazardRuntimeState> | undefined, O extends WorldObjectsState | undefined>(
  things: { hazards: H; worldObjects: O },
  vessel: Vessel | undefined,
  encounterId: string,
  step: { x: number; y: number }
): { hazards: H; worldObjects: O } {
  if (!vessel) return things
  const here = (thing: { encounterId?: string }) => !thing.encounterId || thing.encounterId === encounterId
  const { hazards, worldObjects } = things
  const surfaces = hazards?.surfaces?.map((surface) => (here(surface) && !aboard(vessel, surface.shape) ? { ...surface, shape: by(surface.shape, step) } : surface))
  const objects = worldObjects?.objects.map((object) => (here(object) && object.at && !aboard(vessel, object.at) ? { ...object, at: by(object.at, step) } : object))
  return {
    hazards: surfaces ? { ...hazards!, surfaces } : hazards,
    worldObjects: objects ? { ...worldObjects!, objects } : worldObjects,
  }
}

/**
 * Everyone put back on the set as it is drawn, for the scene after a boat was adrift. Whoever is ashore goes back by as
 * much as the bank went by. With the boat gone from the next scene, so does whoever was aboard it.
 */
export function berthed<T extends Carried>(characters: readonly T[], { vessel, drift }: Pick<Afloat, "vessel" | "drift">, next: Pick<Afloat, "vessel"> | undefined): T[] {
  if (!vessel || !drift) return [...characters]
  const back = { x: -drift.x, y: -drift.y }
  return characters.map((one) => (!one.position || (next?.vessel && aboard(vessel, one.position)) ? one : { ...one, position: by(one.position, back) }))
}

/** How wide the water is between a boat adrift and the nearest thing to stand on ashore, in feet. */
export function gapTo({ vessel, drift }: Pick<Afloat, "vessel" | "drift">): number {
  if (!vessel || !drift) return 0
  let near = Number.POSITIVE_INFINITY
  for (const ring of vessel.water) {
    const moved = ring.map((point) => by(point, drift))
    for (const at of vessel.outline) near = Math.min(near, toEdge(moved, at))
    for (const at of moved) near = Math.min(near, toEdge(vessel.outline, at))
  }
  return Number.isFinite(near) ? Math.round(near) : 0
}

/** Where a boat adrift is, for the game master and whoever acts. */
export function driftWords(floor: Pick<Afloat, "vessel" | "drift">): string | undefined {
  const { vessel, drift } = floor
  if (!vessel || !drift) return undefined
  const name = `${vessel.name[0].toUpperCase()}${vessel.name.slice(1)}`
  const far = Math.round(Math.hypot(drift.x, drift.y))
  const rounds = drift.rounds === 1 ? "one round" : `${drift.rounds} rounds`
  const gap = gapTo(floor)
  return `${name} is adrift: ${rounds} on the current, about ${far} feet from where it lay, with ${gap} ${gap === 1 ? "foot" : "feet"} of open water to the nearest bank or pier. The game moves it as each round ends, so never say how far it has gone beyond this.`
}

/** The floor a turn is played on: the encounter's own, with its boat as far off as that turn has it. */
export async function floorOf(content: { floor?: (encounterId: string) => Promise<EncounterFloor | undefined> | EncounterFloor | undefined }, turn: { encounterId: string; drift?: Drift }): Promise<EncounterFloor | undefined> {
  const floor = await content.floor?.(turn.encounterId)
  return floor && adrift(floor, turn.drift)
}
