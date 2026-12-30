import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import type { TurnRecord } from "@d20/gm-core"
import type { GmMeter } from "@d20/gm-core/ports"
import { type Misplaced, misplaced, misplacedLine } from "@d20/gm-core/sheet/misplaced"
import { floorAt } from "./floor"

type Stood = Pick<TurnRecord, "_id" | "order" | "encounterId" | "characters" | "story" | "drift">
const key = (spot: Misplaced) => `${spot.id} ${spot.kind} ${spot.at.x} ${spot.at.y}`

/** The turn as it stands now, kept to hold the next action to. */
export const stoodAt = (turn: TurnRecord | null | undefined): Stood | undefined =>
  turn ? { _id: turn._id, order: turn.order, encounterId: turn.encounterId, characters: structuredClone(turn.characters), story: [...(turn.story ?? [])], ...(turn.drift ? { drift: turn.drift } : {}) } : undefined

/** Whom an action left standing where no one should (@d20/gm-core/sheet/misplaced), and who was not so before it. */
export async function newlyMisplaced(before: Stood | undefined, after: Stood): Promise<Misplaced[]> {
  const floor = await floorAt(after)
  if (!floor) return []
  const was = before ? await floorAt(before) : undefined
  const same = !!before && !!was && (before.encounterId === after.encounterId || (was.sameAs ?? was.set) === (floor.sameAs ?? floor.set))
  const story = before && before._id !== after._id ? [...before.story, ...after.story] : after.story
  const old = new Set(same ? misplaced({ floor: was!, characters: before!.characters, story: before!.story }).map(key) : [])
  return misplaced({ floor, characters: after.characters, story, ...(same ? { before: before!.characters } : {}) }).filter((spot) => !old.has(key(spot)))
}

/** Tells the meter what an action left misplaced. It never fails the action. */
export async function watchSpots(meter: GmMeter | undefined, before: Stood | undefined, after: TurnRecord | null | undefined): Promise<void> {
  if (!meter?.misplaced || !after) return
  const spots = await newlyMisplaced(before, stoodAt(after)!).catch(() => [])
  if (spots.length) meter.misplaced(spots, { turnId: after._id, order: after.order, encounterId: after.encounterId })
}

// Lines kept in the log beside the save.
const KEEP = 200

/** Play's own meter: each one goes in a short log beside the save, with no words of the story in it. */
export const spotLog = (file: string): GmMeter => ({
  misplaced(spots, at) {
    const kept = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean) : []
    if (kept.length > KEEP) writeFileSync(file, `${kept.slice(-KEEP / 2).join("\n")}\n`)
    appendFileSync(file, spots.map((spot) => `${new Date().toISOString()} ${at.encounterId} round ${at.order}: ${misplacedLine(spot)}\n`).join(""))
  },
})
