import type { StoryBeat } from "../story/beats"
import type { TurnCharacter } from "../types/adventure"
import { hasFled, isAway, isDead } from "../utils/turn-actors"
import { type EncounterFloor, stagedFor } from "./placement"
import { BASE_REACH, between, between2D, dropAt, heightAt, inWater, type Point, solidAt, speedsOf } from "./space"
import { ON_TOP } from "./stand-spot"

/**
 * Anyone standing where no one should: in a crate, over an open hatch, in the river when nothing put them there, or
 * on someone's feet. The engine finds every spot (./stand-spot), so each of these is a fault in the game. It is read
 * after every action in play and in playtests, and a save's rounds can be read with it later.
 */
export type Misplaced = { id: string; name: string; kind: "solid" | "drop" | "water" | "crowded"; at: Point; near?: string }

// How near a spot still counts as that spot.
const SAME = 1

export function misplaced(args: {
  floor: EncounterFloor
  characters: readonly TurnCharacter[]
  /** The round's story so far. A move of theirs that ends in the water, or a shove, is why they are there. */
  story?: readonly StoryBeat[]
  /** Everyone as they stood before. One already in the water is not put there again. */
  before?: readonly TurnCharacter[]
}): Misplaced[] {
  const { floor } = args
  const here = args.characters.filter((character) => character.position && !isDead(character) && !hasFled(character) && !isAway(character))
  const found: Misplaced[] = []
  for (const [index, character] of here.entries()) {
    const at = character.position as Point
    const { id, name } = character
    const flies = !!speedsOf(character).fly
    // Where the set puts them, as on a chair or a boat's rail, is the set's own to answer for.
    const staged = [stagedFor(floor.cast, character), stagedFor(floor.party, character)].some((spot) => spot && between2D(spot.at, at) <= SAME)
    if (heightAt(at) <= 0 && !staged) {
      const solid = solidAt(floor.solids, at)
      const drop = dropAt(floor.drops, at)
      if (solid && !solid.illusory) found.push({ id, name, kind: "solid", at, ...(solid.id ? { near: solid.id } : {}) })
      else if (drop && !drop.water && drop.feet > 0 && !flies) found.push({ id, name, kind: "drop", at, ...(drop.label ? { near: drop.label } : {}) })
      else if (inWater(floor.water, at) && !flies) {
        const went = (args.story ?? []).some((beat) => beat.kind === "move" && beat.character === id && between2D(beat.path.at(-1) as Point, at) <= SAME)
        const shoved = (args.story ?? []).some((beat) => beat.kind === "feature" && beat.name === "Shove" && beat.target === id)
        const was = args.before?.find((other) => other.id === id)?.position
        if (!went && !shoved && !(was && inWater(floor.water, was))) found.push({ id, name, kind: "water", at })
      }
    }
    const under = here.slice(index + 1).find((other) => between(other.position as Point, at) < ON_TOP && Math.abs(heightAt(other.position) - heightAt(at)) < BASE_REACH)
    if (under) found.push({ id, name, kind: "crowded", at, near: under.name })
  }
  return found
}

/** One in a line, for a log: "Lyra stands in crate at 17.1, -4.3". */
export const misplacedLine = (spot: Misplaced): string =>
  `${spot.name} ${spot.kind === "solid" ? `stands in ${spot.near ?? "something solid"}` : spot.kind === "drop" ? `stands over ${spot.near ?? "an open drop"}` : spot.kind === "water" ? "is in the water with nothing that put them there" : `stands on ${spot.near}`} at ${spot.at.x.toFixed(1)}, ${spot.at.y.toFixed(1)}`
