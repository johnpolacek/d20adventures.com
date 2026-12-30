import { inCombat, type ModeCharacter } from "../sheet/encounter-mode"
import { withStartingHitPoints } from "../sheet/hit-points"
import { rollInitiative } from "../sheet/initiative"
import { raisedTo } from "../sheet/milestone"
import type { EncounterFloor } from "../sheet/placement"
import { type Point, standingRoom } from "../sheet/space"
import { standSpot } from "../sheet/stand-spot"
import { slotFlags } from "../sheet/turn-slot"
import type { TurnCharacter } from "../types/adventure"
import type { PCTemplate } from "../types/character"
import { rollD20, rollDie } from "../utils/game-utils"
import { hasFled, isDead } from "../utils/turn-actors"

const MIN_SPOT_SPACING_FEET = 4

function isFreeSpot(candidate: Point, occupied: readonly Point[]): boolean {
  return occupied.every((p) => Math.hypot(p.x - candidate.x, p.y - candidate.y) >= MIN_SPOT_SPACING_FEET)
}

/**
 * Picks a safe entry-point position beside the party for a hero joining an active encounter.
 * Prefers unused party/spare floor spots; otherwise uses `standSpot` around the living party
 * anchored toward the encounter's entry point so the hero never overlaps a wall or another actor.
 */
export function safeMidGameEntryPosition(
  existingCharacters: readonly Pick<TurnCharacter, "type" | "position" | "dead" | "fled">[],
  floor?: EncounterFloor
): Point | undefined {
  const occupied: Point[] = []
  const livingParty: Point[] = []
  for (const c of existingCharacters) {
    if (isDead(c) || hasFled(c) || !c.position) continue
    const pt = { x: c.position.x, y: c.position.y }
    occupied.push(pt)
    if (c.type === "pc") livingParty.push(pt)
  }

  if (floor) {
    const candidates: Point[] = [...floor.party.map((slot) => slot.at), ...floor.spare]
    for (const spot of candidates) {
      if (isFreeSpot(spot, occupied)) return { x: spot.x, y: spot.y }
    }
    const entry = floor.party[0]?.at ?? floor.spare[0] ?? livingParty[0] ?? { x: 0, y: 0 }
    const anchor = livingParty[0] ?? entry
    const room = standSpot({ floor, to: entry, walker: anchor, others: occupied }) ?? standingRoom(floor.solids, occupied, anchor, entry)
    return { x: room.x, y: room.y }
  }

  const anchor = livingParty[0]
  if (!anchor) return undefined
  const offsets: readonly Point[] = [
    { x: 5, y: 0 },
    { x: -5, y: 0 },
    { x: 0, y: 5 },
    { x: 0, y: -5 },
    { x: 5, y: 5 },
    { x: -5, y: 5 },
  ]
  for (const off of offsets) {
    const pt = { x: anchor.x + off.x, y: anchor.y + off.y }
    if (isFreeSpot(pt, occupied)) return pt
  }
  return { x: anchor.x + 5, y: anchor.y }
}

/**
 * Builds a ready `TurnCharacter` for a guest joining an already-started (`active`) hosted game:
 * - Full starting hit points, leveled to the adventure level if below.
 * - Placed safely beside the party at the encounter's entry point.
 * - In active combat: joins initiative at the end of the current round (`minInitiative - 1`)
 *   so no active combatant's turn is preempted.
 * - In exploration: rolls normal initiative and enters `pending` immediately so they can act in Open Spotlight.
 */
export function buildMidGameJoinCharacter(args: {
  sheet: PCTemplate
  userId: string
  encounterLevel?: number
  turn: { mode?: "exploration" | "combat"; characters: readonly TurnCharacter[] }
  floor?: EncounterFloor
  rollD20Fn?: () => number
  rollDieFn?: (sides: number) => number
}): TurnCharacter {
  const d20 = args.rollD20Fn ?? rollD20
  const die = args.rollDieFn ?? rollDie
  const fighting = inCombat({
    mode: args.turn.mode,
    characters: args.turn.characters as unknown as ModeCharacter[],
  })

  const base = {
    ...args.sheet,
    id: args.sheet.id,
    type: "pc" as const,
    userId: args.userId,
    initiative: 0,
    ...slotFlags({ phase: "pending" }),
  }

  const standing = withStartingHitPoints(base)
  const leveled = raisedTo(standing, Math.max(args.encounterLevel ?? 1, 1))

  const initiative = fighting
    ? (args.turn.characters.length
        ? Math.min(...args.turn.characters.map((c) => c.initiative ?? 0)) - 1
        : 1)
    : rollInitiative(leveled, d20(), d20())

  const position = safeMidGameEntryPosition(args.turn.characters, args.floor)

  void die
  return {
    ...leveled,
    initiative,
    ...(position ? { position } : {}),
  } as TurnCharacter
}

import { insertMidGameCharacter } from "./seating"

export { insertMidGameCharacter }
