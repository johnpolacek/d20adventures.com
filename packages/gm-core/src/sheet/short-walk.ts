import { aboard, toHull } from "./drift"
import type { EncounterFloor } from "./placement"
import { destinationOf, type MoveAsk, type Moved, placeAsked } from "./moves"
import { BASE_REACH, between, heightAt, inWater, type Point } from "./space"
import type { TraversalKind } from "./traversal-types"

/**
 * A walk that ended before it got where it was bound: the place reached, if one is near, and what is still ahead. Or one
 * toward a boat that ended ashore, or off one that ended `aboard`, told beside the hero's words when `beside`, and in
 * place of them otherwise.
 */
export type ShortWalk = { at?: string; to: string; feet: number } | { at?: string; boat: string; aboard?: true; beside?: true }

// The checks a walk does not hang on: whatever comes of them, the hero goes. A jump, a shove past someone or a blow is
// told by what comes of it.
const WALKS = new Set(["none", "hide", "stealth", "dash", "disengage", "dodge"])

type Read = { check: string; moveTo?: string; moveAway?: string; moveSpot?: string; moveFeet?: number; moveVia?: string; moveMethod?: string; jumpKind?: string; creativeTraversal?: unknown; moveAfterTo?: string; moveAfterAway?: string }

/**
 * Where a hero goes when the words told of them end at `ends`, a named place, and the game read them going nowhere, or
 * stopping sooner on the way there. None when the read stands. Two calls read a hero's words at once, one for the story
 * and one for the game, and Poppen crept “down to the gangway and onto the deck” in one while the other left him at the
 * trees or walked him to the gangway.
 */
export function walkTold({ floor, from, read, ends }: { floor: EncounterFloor; from: Point | undefined; read: Read; ends: string | undefined }): string | undefined {
  const goal = floor.places.find((place) => place.id === ends)
  if (!goal || !from || !WALKS.has(read.check)) return undefined
  if (read.moveAway || read.moveSpot || read.moveFeet || read.jumpKind || read.creativeTraversal || read.moveAfterTo || read.moveAfterAway) return undefined
  if (read.moveMethod && read.moveMethod !== "walk" && read.moveMethod !== "climb") return undefined
  const nearest = [...floor.places].sort((a, b) => between(a.at, from) - between(b.at, from))[0]
  if (nearest.id === goal.id) return undefined
  if (!read.moveTo && !read.moveVia) return goal.id
  const link = floor.links?.some((each) => each.id === read.moveVia)
  const sooner = placeAsked(floor, { to: read.moveTo || undefined, ...(read.moveVia ? { constraint: { ...(link ? { viaLinkId: read.moveVia } : { viaKind: read.moveVia as TraversalKind }), routeIntent: "flexible" } } : {}) }, from)
  return sooner && sooner.id !== goal.id && between(sooner.at, goal.at) < between(from, goal.at) && between(from, sooner.at) < between(from, goal.at) ? goal.id : undefined
}

type Walker = Parameters<typeof destinationOf>[0]["mover"]
type Others = Parameters<typeof destinationOf>[0]["others"]

/**
 * How far short of its goal a walk ended, when it was bound for a named place or for someone and did not get there.
 * Poppen, on the bank, creeps down the gangway and onto the deck: his 30 feet run out on the riverbank, 27 feet from the
 * foredeck. His own words, and then the game master's, put him aboard, and the scene waited on a hero who was not there.
 *
 * None when he arrived, when he asked only for some feet or a spot of his own choosing, or for a leap or a flight, which
 * are ruled on their own. At another named place he has not arrived even from a few feet off, since the end of a gangway
 * is not the deck. On open floor a few feet are as good as there.
 */
export function shortWalk(args: { floor: EncounterFloor; mover: Walker; others: Others; ask: MoveAsk; moved: Moved | undefined }): ShortWalk | undefined {
  const { floor, mover, others, ask, moved } = args
  if (!moved || moved.teleport || !ask.to || ask.at || ask.away || ask.spot || ask.feet || ask.jump || ask.flying || ask.stance === "abreast") return undefined
  const someone = others.find((other) => other.id === ask.to && other.position)
  const place = someone ? undefined : placeAsked(floor, ask, mover.position)
  const label = (someone as { name?: string } | undefined)?.name ?? place?.label
  if (!label) return undefined
  const goals = [someone?.position, place?.at, place && destinationOf({ floor, mover, others, ask, place })].filter((point): point is Point => !!point)
  const left = Math.min(...goals.map((goal) => between(goal, moved.at)))
  const near = [...floor.places].sort((a, b) => between(a.at, moved.at) - between(b.at, moved.at))[0]
  const here = near && near.id !== place?.id && between(near.at, moved.at) <= BASE_REACH ? near.label : undefined
  return left > (here && place ? BASE_REACH : BASE_REACH * 2) ? { ...(here ? { at: here } : {}), to: label, feet: Math.round(left) } : undefined
}

/**
 * A walk toward a boat that ended ashore, in a fight, whoever reads it. Poppen's words took him "down to the gangway and
 * onto the deck", and both the reader and the writer had him bound for the gangway. He arrived, so nothing fell short,
 * and the story told him aboard until the boat left without him. So the game says it, by the boat's own outline.
 *
 * With no roll to come, the words may tell a deed beside the walk, such as a rope thrown, so they stay and this follows.
 */
export function stillAshore({ floor, from, check, moved }: { floor: EncounterFloor; from: Point | undefined; check: string; moved: Moved | undefined }): ShortWalk | undefined {
  const { vessel } = floor
  if (!vessel || !from || !moved || moved.teleport || !WALKS.has(check)) return undefined
  const ashore = (point: Point) => !aboard(vessel, point) && !(heightAt(point) <= 0 && inWater(floor.water, point))
  if (!ashore(from) || !ashore(moved.at) || toHull(vessel, moved.at) >= toHull(vessel, from)) return undefined
  const near = [...floor.places].sort((a, b) => between(a.at, moved.at) - between(b.at, moved.at))[0]
  return { ...(near && between(near.at, moved.at) <= BASE_REACH ? { at: near.label } : {}), boat: vessel.name, ...(check === "none" ? { beside: true as const } : {}) }
}

/**
 * One told going ashore who is still on the boat as their turn ends, in a fight. Thalbern's words ran him "along the bank
 * after the tug", the story told him running for it, and the reader walked him to the rail. Poppen threw a rope to him on
 * the bank, where he was not. `ends` is the place the story leaves them (`walkTold`).
 */
export function stillAboard({ floor, from, check, moved, ends }: { floor: EncounterFloor; from: Point | undefined; check: string; moved: Moved | undefined; ends: string | undefined }): ShortWalk | undefined {
  const { vessel } = floor
  const goal = floor.places.find((place) => place.id === ends)
  if (!vessel || !from || !goal || moved?.teleport || !WALKS.has(check)) return undefined
  if (aboard(vessel, goal.at) || !aboard(vessel, from) || !aboard(vessel, moved?.at ?? from)) return undefined
  return { boat: vessel.name, aboard: true, ...(check === "none" ? { beside: true as const } : {}) }
}

/**
 * A short walk as the story is told it: "Poppen gets as far as the riverbank, still 27 feet from the tug's foredeck", or
 * "Poppen gets as far as the gangway, not yet aboard the tug", or "Thalbern is still aboard the tug."
 */
export function shortWalkWords(name: string, short: ShortWalk): string {
  const left = "boat" in short ? `${short.aboard ? "still" : "not yet"} aboard ${short.boat}` : `still ${short.feet} feet from ${short.to}`
  return short.at ? `${name} gets as far as ${short.at}, ${left}.` : `${name} is ${left}.`
}
