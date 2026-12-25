import { isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { movementEffects } from "./actions"
import { cannotMove, exhaustionOf, hasCondition } from "./conditions"
import type { DeathRules } from "./death"
import { type Faller, type FallResult, resolveFall } from "./falling"
import type { Ask, ReactionTaken } from "./reactions"
import type { Lighting } from "./sight"
import { between, between2D, canHover, type Floor, flySpeedOf, heightAt, movementBudget, moveToward, type Point, solidAt, surfaceElevationAt } from "./space"

/**
 * SRD 5.2.1 Flying & Elevation rules (p. 182):
 * - A creature with a Fly Speed can ascend, hover/fly horizontally at elevation `z`, and descend in 3D space.
 * - Distance (`between`, `distance`, `feetBetween` in ./space) measures full 3D Euclidean distance so melee
 *   reach, ranged attacks, and spell radii automatically respect altitude.
 * - While flying (`z > 0`), a creature falls immediately if it has the Incapacitated or Prone condition,
 *   its Fly Speed is reduced to 0 (e.g. losing Concentration on Fly, Grappled, Restrained, Speed 0), or it
 *   drops to 0 HP — unless it can Hover (`canHover`).
 */

export type Flyer = Faller & {
  movementUsed?: number
}

/** Current elevation above the floor in feet (0 when grounded). */
export const altitudeOf = (character: { position?: Point }): number => Math.max(0, heightAt(character.position))

/** Whether the creature is currently aloft (`z > 0`). */
export const isAirborne = (character: { position?: Point }): boolean => altitudeOf(character) > 0

/** Whether the creature currently has a positive Fly Speed. */
export const canFly = (character: Flyer): boolean => flySpeedOf(character) > 0

const rounded3D = (point: Point): Point => {
  const x = Math.round(point.x * 100) / 100 + 0
  const y = Math.round(point.y * 100) / 100 + 0
  const z = Math.max(0, Math.round((point.z ?? 0) * 100) / 100 + 0)
  return z > 0 ? { x, y, z } : { x, y }
}

/**
 * Move a flying creature in 3D space (ascending, flying horizontally at height, or descending to land).
 * Uses the creature's Fly Speed (accounting for Dash, Slow, Exhaustion, and `movementUsed`).
 */
export function flyMove<T extends Flyer>(args: {
  characters: readonly T[]
  moverId: string
  /** Target 3D destination (if `z` omitted, keeps current altitude unless `altitude` or `deltaZ` is provided). */
  to?: Point
  /** Target altitude in feet (clamped >= 0). */
  altitude?: number
  /** Relative vertical change in feet (positive ascends, negative descends). */
  deltaZ?: number
  dash?: boolean
}): {
  characters: T[]
  moved: boolean
  feet: number
  at?: Point
  altitude: number
  problem?: string
  fact: string
} {
  const characters = [...args.characters]
  const mover = characters.find((character) => character.id === args.moverId)
  const fail = (problem: string) => ({
    characters,
    moved: false,
    feet: 0,
    altitude: mover ? altitudeOf(mover) : 0,
    problem,
    fact: problem,
  })
  if (!mover || !mover.position) return fail("The flying character has no position.")
  if (cannotMove(mover)) return fail(`${mover.name} cannot move and cannot fly.`)

  const flySpeed = flySpeedOf(mover)
  if (flySpeed <= 0) return fail(`${mover.name} has no Fly Speed.`)

  const effects = movementEffects(mover, characters as Parameters<typeof movementEffects>[1])
  const fullBudget = movementBudget({
    speed: flySpeed,
    cannotMove: cannotMove(mover),
    exhaustion: exhaustionOf(mover),
    ...effects,
    dash: Boolean(args.dash) || effects.dashed,
  })
  const remaining = Math.max(0, fullBudget - Math.max(0, mover.movementUsed ?? 0))
  if (remaining <= 0) return fail(`${mover.name} has no flying movement remaining this turn.`)

  const from = mover.position
  const currentZ = altitudeOf(mover)
  const targetZ = Math.max(
    0,
    args.altitude !== undefined
      ? args.altitude
      : args.deltaZ !== undefined
        ? currentZ + args.deltaZ
        : args.to?.z !== undefined
          ? args.to.z
          : currentZ
  )
  const goal: Point = {
    x: args.to?.x ?? from.x,
    y: args.to?.y ?? from.y,
    ...(targetZ > 0 ? { z: targetZ } : {}),
  }

  const dist = between(from, goal)
  if (dist < 0.5) return fail(`${mover.name} is already at that position and height.`)

  const step = moveToward(from, goal, remaining, 0)
  const landed = rounded3D(step.at)
  const spent = Math.round(step.used)
  const nextAlt = altitudeOf({ position: landed })

  const updated: T = {
    ...mover,
    position: landed,
    movementUsed: (mover.movementUsed ?? 0) + spent,
  }

  const verticalWord =
    nextAlt > currentZ
      ? `ascends to ${nextAlt} feet high`
      : nextAlt === 0 && currentZ > 0
        ? "descends and lands on the ground"
        : nextAlt < currentZ
          ? `descends to ${nextAlt} feet high`
          : `flies ${spent} feet at ${nextAlt} feet high`

  return {
    characters: characters.map((character) => (character.id === mover.id ? updated : character)),
    moved: true,
    feet: spent,
    at: landed,
    altitude: nextAlt,
    fact: `${mover.name} ${verticalWord} (spending ${spent} feet of Fly Speed).`,
  }
}

export type FloorWithPerches = Floor & {
  cast?: readonly { at: Point }[]
  party?: readonly { at: Point }[]
}

/**
 * Whether `point` at elevation `z > 0` rests on a physical elevated surface (a floor `level`,
 * the top of a solid obstacle like a roof/ledge, or a staged raised perch in `cast`/`party`)
 * rather than hanging unsupported in mid-air.
 */
export function isSupportedAtHeight(point: Point, floor?: FloorWithPerches): boolean {
  const z = Math.max(0, heightAt(point))
  if (z <= 0) return true
  if (!floor) return false
  if (floor.levels?.length && surfaceElevationAt(floor, point) >= z - 0.5) return true
  if (floor.solids.some((s) => s.top !== undefined && s.top >= z - 1.5 && solidAt([s], point))) return true
  const perches = [...(floor.cast ?? []), ...(floor.party ?? [])]
  return perches.some((spot) => {
    const sz = spot.at.z ?? 0
    return sz > 0 && Math.abs(sz - z) <= 1 && between2D(point, spot.at) <= 20
  })
}

/**
 * SRD 5.2.1 Flying (p. 182):
 * Whether an airborne creature (`z > 0`) must fall right now:
 * Incapacitated, Prone, Dead/Down, Speed 0 / cannotMove, or Fly Speed reduced to 0 (e.g. Fly spell ended),
 * unless the creature has Hover (`canHover`) or stands on a physical elevated surface (`isSupportedAtHeight`).
 */
export function shouldFallFromFlight(character: Flyer, floor?: FloorWithPerches): boolean {
  if (!isAirborne(character)) return false
  if (character.position && isSupportedAtHeight(character.position, floor)) return false
  if (isDead(character) || isDown(character)) return true
  if (canHover(character)) return false
  if (hasCondition(character, "prone") || hasCondition(character, "incapacitated") || isIncapacitated(character)) return true
  if (cannotMove(character)) return true
  if (flySpeedOf(character) <= 0) return true
  const effects = movementEffects(character, [character] as Parameters<typeof movementEffects>[1])
  const effectiveFly = movementBudget({
    speed: flySpeedOf(character),
    cannotMove: cannotMove(character),
    exhaustion: exhaustionOf(character),
    ...effects,
  })
  return effectiveFly <= 0
}

/**
 * Check airborne creatures (all or a specific `characterId`) and drop any that can no longer stay aloft
 * (`shouldFallFromFlight`) down to `z = 0`, resolving full SRD falling damage & reactions via `resolveFall`.
 */
export function settleFlight<T extends Flyer>(args: {
  characters: readonly T[]
  characterId?: string
  floor?: FloorWithPerches
  roll: (sides: number) => number
  d20?: () => number
  rules?: DeathRules
  ask?: Ask
  lighting?: Lighting
}): { characters: T[]; falls: { id: string; result: FallResult<T> }[]; reactions: ReactionTaken[]; facts: string[] } {
  let characters = [...args.characters]
  const falls: { id: string; result: FallResult<T> }[] = []
  const reactions: ReactionTaken[] = []
  const facts: string[] = []

  const candidates = args.characterId
    ? characters.filter((character) => character.id === args.characterId)
    : characters

  for (const candidate of candidates) {
    const live = characters.find((character) => character.id === candidate.id)
    if (!live || !live.position || !shouldFallFromFlight(live, args.floor)) continue
    const height = altitudeOf(live)
    const groundedPos: Point = { x: live.position.x, y: live.position.y }
    characters = characters.map((character) => (character.id === live.id ? { ...character, position: groundedPos } : character))
    const result = resolveFall({
      characters,
      fallingId: live.id,
      feet: height,
      floor: args.floor,
      roll: args.roll,
      d20: args.d20,
      rules: args.rules,
      ask: args.ask,
      lighting: args.lighting,
      label: "the air",
    })
    characters = result.characters
    falls.push({ id: live.id, result })
    reactions.push(...result.reactions)
    if (result.fact) facts.push(result.fact)
  }

  return { characters, falls, reactions, facts }
}
