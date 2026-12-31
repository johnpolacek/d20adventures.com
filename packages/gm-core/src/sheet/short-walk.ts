import type { EncounterFloor } from "./placement"
import { destinationOf, type MoveAsk, type Moved, placeAsked } from "./moves"
import { BASE_REACH, between, type Point } from "./space"

/** A walk that ended before it got where it was bound: the place reached, if one is near, and what is still ahead. */
export type ShortWalk = { at?: string; to: string; feet: number }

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

/** A short walk as the story is told it: "Poppen gets as far as the riverbank, still 27 feet from the tug's foredeck." */
export const shortWalkWords = (name: string, short: ShortWalk): string =>
  short.at ? `${name} gets as far as ${short.at}, still ${short.feet} feet from ${short.to}.` : `${name} is still ${short.feet} feet from ${short.to}.`
