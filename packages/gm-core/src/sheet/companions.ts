import type { StoryBeat } from "../story/beats"
import type { TurnCharacter } from "../types/adventure"
import { hasFled, isAway, isDead, isDown, isHumanPc, isIncapacitated } from "../utils/turn-actors"
import { cannotMove, isHidden } from "./conditions"
import { type EncounterMode, modeOf } from "./encounter-mode"
import type { HazardRuntimeState } from "./hazards-state"
import { type Moved, takeMove } from "./moves"
import { type EncounterFloor, stagedFor } from "./placement"
import type { Lighting } from "./sight"
import { BASE_REACH, between, heightAt, type Point, solidWallBetween } from "./space"
import { floorAround, levelSpot, levelUnder, sameSpace, standable, standSpot } from "./stand-spot"

/**
 * The party that comes along when its hero walks off outside a fight, as in Baldur's Gate 3. The engine moves them, so
 * where they stand is where the rules, the game master and every screen have them.
 */

// How far the hero goes before anyone comes along, how near one stands to be with them, and how near is near enough
// already, in feet.
const SETS_OFF = 8
const TOGETHER = 15
const NEAR = 8
// How close the party stands together, in feet.
const SPACING = 3.5
// Feet past their Speed one may go to catch up, there being no fight to spend it in.
const CATCH_UP = 60

// The places round the hero, in feet behind them and to their left, best first: a loose wedge, then wider, then
// closer for a narrow way, then beside them for a room just entered.
const WEDGE: readonly (readonly [back: number, left: number])[] = [
  [4.3, 3.1],
  [4.9, -3.1],
  [7.5, 0],
  [2.5, 6.4],
  [2.5, -6.4],
  [6.9, 3.3],
  [6.9, -3.3],
  [3.4, 2.9],
  [3.4, -2.9],
  [4.3, 1.3],
  [4.3, -1.3],
  [1, 4.9],
  [1, -4.9],
]

// A walk on one's own feet: not a climb, a jump, a swim or a crawl.
const onFoot = (move: Pick<Moved, "segments" | "teleport" | "fellFeet" | "checksRequired">): boolean =>
  !move.teleport && !move.fellFeet && !move.checksRequired?.length && (move.segments ?? []).every((segment) => ["walk", "open", "door"].includes(segment.animation ?? segment.method))

// Whether one is the hero's to bring: a companion the game plays, or another hero of the same player. No one else's hero
// is ever walked for them.
const comesWith = (hero: TurnCharacter, other: TurnCharacter): boolean =>
  other.type === "pc" && hero.type === "pc" && (other.controlledBy === "ai" || (!!hero.userId && other.userId === hero.userId))

// Whether one has gone somewhere of their own accord this round, and so stays there.
const wentTheirOwnWay = (story: readonly StoryBeat[], id: string): boolean => story.some((beat) => beat.kind === "move" && beat.character === id && beat.by.character === id)

/**
 * Who comes along behind a hero who has just walked `walked`, and the walk each makes, in turn: those free to go who
 * stood with them as they set off, in the same space. One in another room, across a wall, hidden, held, seated, down,
 * with a roll to make, or who went somewhere of their own this round stays where they are. None in a fight, for a few
 * steps, for one sneaking off alone, or for a way no one could walk after them.
 *
 * Covert Cargo: Thalbern walks up the bank and Poppen, beside him, comes too. Lyra is in the tug's cabin and stays.
 */
export function companionMoves(args: {
  characters: readonly TurnCharacter[]
  heroId: string
  walked: readonly Point[]
  move: Pick<Moved, "segments" | "teleport" | "fellFeet" | "checksRequired">
  turn: { mode?: EncounterMode; characters: readonly TurnCharacter[]; story: readonly StoryBeat[] }
  floor?: EncounterFloor
  lighting?: Lighting
  hazards?: Partial<HazardRuntimeState>
  encounterId?: string
}): { id: string; move: Moved }[] {
  const { floor, walked, characters } = args
  const hero = characters.find((character) => character.id === args.heroId)
  const from = walked[0]
  const to = walked.at(-1)
  if (!floor || !hero || !from || !to || !isHumanPc(hero) || isHidden(hero) || modeOf(args.turn) === "combat") return []
  if (between(from, to) <= SETS_OFF || !onFoot(args.move) || !standable(floor, to)) return []
  // Up a stair they gather at its head, and no one follows up onto a crate.
  const above = heightAt(to) > 0
  if (above && !levelUnder(floor, to)) return []
  const here = characters.filter((character) => character.position && !isDead(character) && !hasFled(character) && !isAway(character))
  const free = here.filter((other) => {
    const at = other.position as Point
    if (other.id === hero.id || !comesWith(hero, other) || between(at, from) > TOGETHER || between(at, to) <= NEAR) return false
    if (isDown(other) || isIncapacitated(other) || isHidden(other) || cannotMove(other) || other.rollRequired) return false
    if (other.conditions?.some((entry) => entry.id === "grappled" || entry.id === "restrained" || entry.id === "prone")) return false
    if (wentTheirOwnWay(args.turn.story, other.id)) return false
    const mark = stagedFor(floor.cast, other)
    if (mark?.seated && between(mark.at, at) < 1) return false
    return sameSpace(floor, from, at)
  })
  if (!free.length) return []

  // The way the hero was going as they stopped, over the last few feet of the walk.
  const last = [...walked].reverse().find((point) => between(point, to) >= 3) ?? from
  const heading = Math.atan2(to.x - last.x, to.y - last.y)
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)]
  const ground = floorAround(floor, to)
  const slots = WEDGE.map(([back, left]) => ({ x: to.x - sin * back + cos * left, y: to.y - cos * back - sin * left })).filter(
    (slot) => ground.holds(slot) && standable(floor, slot) && [0, 1, 2, 3, 4, 5, 6, 7].every((turn) => standable(floor, { x: slot.x + Math.sin((turn * Math.PI) / 4), y: slot.y + Math.cos((turn * Math.PI) / 4) }))
  )
  const moves: { id: string; move: Moved }[] = []
  const now = new Map(here.map((character) => [character.id, character]))
  for (const other of [...free].sort((a, b) => between(a.position as Point, from) - between(b.position as Point, from))) {
    const others = [...now.values()].filter((entry) => entry.id !== other.id)
    const taken = others.map((entry) => entry.position as Point)
    const clear = (slot: Point) => taken.every((at) => between(at, slot) >= SPACING || solidWallBetween(floor.solids, at, slot))
    const spot = above ? levelSpot(floor, to, taken) : slots.find(clear) ?? standSpot({ floor, to, walker: other.position as Point, others: taken, creature: true })
    if (!spot || between(spot, to) > TOGETHER || Math.abs(heightAt(other.position) - heightAt(from)) >= BASE_REACH) continue
    const move = takeMove({
      floor,
      mover: other as Parameters<typeof takeMove>[0]["mover"],
      others: others as Parameters<typeof takeMove>[0]["others"],
      ask: { at: spot },
      extra: CATCH_UP,
      lighting: args.lighting,
      hazards: args.hazards,
      encounterId: args.encounterId,
    })
    if (!move || !onFoot(move) || between(move.at, spot) > 1 || !standable(floor, move.at)) continue
    now.set(other.id, { ...other, position: move.at })
    moves.push({ id: other.id, move })
  }
  return moves
}
