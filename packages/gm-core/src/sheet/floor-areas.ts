import type { Size } from "@d20/srd"
import { spellById } from "@d20/srd/spells"
import { hasFled, isDead } from "../utils/turn-actors"
import { type AreaOfEffect, BASE_REACH, between, dropAt, type Floor, heightAt, inWater, moveToward, type Point, pushed, type Rough, type Solid, solidAt, spaceOf, spanThrough, walkOver } from "./space"
import { type FloorArea, spellRule } from "./spell-rules"
import { ON_TOP } from "./stand-spot"
import type { SpellEffect, TurnEffect } from "./turn-effect"

/**
 * Areas that stay on the floor: a spell's area left where its caster put it, until the spell ends (./spell-rules
 * `stays`). Each is held on its caster's effect, its point as `at` and a wall's other end as `to`, so it ends as the
 * effect does: Concentration lost, its caster's turns run out, or the story moved on (./spell-effects). The encounter's
 * areas are read from everyone's effects, by `floorAreas`.
 *
 * What an area is on the plane: a Sphere or Cylinder is a circle as wide as its radius, a Cube a square about its point,
 * and a wall a long box from one end to the other, as thick as it is. A creature is in a Sphere or Cube when its centre
 * is, as ./space reads every area, and in a wall when the wall cuts its space.
 */

type Holder = { id?: string; position?: Point; spellEffects?: readonly SpellEffect[] }

/** One who may stand where another is pushed: the dead and those who are gone take no room. */
export type Shoved = Holder & { dead?: true; fled?: true }

/** The areas that stay on the floor, from the effects their casters hold, in the order the casters stand. */
export function floorAreas(characters: readonly Holder[]): FloorArea[] {
  return characters.flatMap((character) =>
    (character.spellEffects ?? []).flatMap((effect): FloorArea[] => {
      const spell = spellById.get(effect.spell)
      const rules = spellRule(effect.spell)?.stays
      const at = rules?.light?.follows ? (character.position ?? effect.at) : effect.at
      if (!spell || !rules || !at || effect.by !== character.id) return []
      const slot = effect.amount ?? spell.level
      const area: AreaOfEffect | undefined = rules.wall ? { shape: "line", size: rules.wall.length, width: rules.wall.thickness } : (rules.area?.(slot) ?? spell.range.area)
      if (!area) return []
      return [{ spell, by: effect.by, effect, slot, area, at, ...(effect.to ? { to: effect.to } : {}), rules }]
    })
  )
}

/**
 * The shape an area covers on the plane, widened by some feet all round: a wall's box widened by a creature's half-space
 * is where that creature's space is cut by it. A wall from (0, 0) to (20, 0), 1 foot thick, is a box 20 feet long and 1
 * deep about (10, 0).
 */
export function areaShape(area: FloorArea, widen = 0): Solid {
  if (area.to) {
    const length = between(area.at, area.to)
    const turn = length ? Math.atan2(-(area.to.y - area.at.y) / length, (area.to.x - area.at.x) / length) : 0
    return {
      kind: "rect",
      x: (area.at.x + area.to.x) / 2,
      y: (area.at.y + area.to.y) / 2,
      halfWidth: length / 2 + widen,
      halfDepth: (area.area.width ?? 1) / 2 + widen,
      turn,
    }
  }
  if (area.area.shape === "cube") return { kind: "rect", x: area.at.x, y: area.at.y, halfWidth: area.area.size / 2 + widen, halfDepth: area.area.size / 2 + widen, turn: 0 }
  return { kind: "circle", x: area.at.x, y: area.at.y, radius: area.area.size + widen }
}

// How far a creature's space reaches past its centre, for a wall that cuts it.
const widenFor = (area: FloorArea, size: Size | undefined) => (area.to ? spaceOf(size) / 2 : 0)

/**
 * Where a point stands from a wall: how far along it from its middle, and how far from its line, above 0 on the side
 * that faced away from its caster as it was cast (./spell-space). A wall from (0, 10) to (0, −10), cast from the west,
 * has (5, 0) 5 feet on that side.
 */
export function wallSide(area: FloorArea, point: Point): { along: number; aside: number } {
  const to = area.to ?? area.at
  const length = between(area.at, to) || 1
  const ux = (to.x - area.at.x) / length
  const uy = (to.y - area.at.y) / length
  const dx = point.x - (area.at.x + to.x) / 2
  const dy = point.y - (area.at.y + to.y) / 2
  return { along: dx * ux + dy * uy, aside: ux * dy - uy * dx }
}

/** Whether one standing at a point is in an area: its centre inside it, or its space cut by a wall. */
export const inFloorArea = (area: FloorArea, at: Point, size?: Size): boolean => !!solidAt([areaShape(area, widenFor(area, size))], at)

/** The feet of a straight walk from one point to another that lie in an area, for one of a size. */
export function feetIn(area: FloorArea, from: Point, to: Point, size?: Size): number {
  const span = spanThrough(areaShape(area, widenFor(area, size)), from, to)
  return span ? (span[1] - span[0]) * between(from, to) : 0
}

/** Whether a straight walk from one point to another comes into an area it did not start in, or passes through it. */
export const enters = (area: FloorArea, from: Point, to: Point, size?: Size): boolean => !inFloorArea(area, from, size) && feetIn(area, from, to, size) > 0

/** The ground that costs more to cross: each area that is Difficult Terrain or costs more still (Wall of Thorns' 4 feet a foot). */
export const roughGround = (areas: readonly FloorArea[]): Rough[] => areas.flatMap((area) => (area.rules.rough ? [{ shape: areaShape(area), cost: area.rules.rough }] : []))

/**
 * A floor with the walls that stand on it in play (./spell-rules `solid`: Wall of Force) among its solid things, so a
 * walk stops at them and they give Total Cover. With no such wall it is the floor as it was.
 */
export function floorInPlay<F extends Floor>(floor: F, characters: readonly Holder[]): F
export function floorInPlay<F extends Floor>(floor: F | undefined, characters: readonly Holder[]): F | undefined
export function floorInPlay<F extends Floor>(floor: F | undefined, characters: readonly Holder[]): F | undefined {
  if (!floor) return floor
  const walls = floorAreas(characters).filter((area) => area.rules.solid)
  return walls.length ? { ...floor, solids: [...floor.solids, ...walls.map((area) => areaShape(area))] } : floor
}

/**
 * Where one moved by force comes to stand, with no walk of their own: pushed straight away from a point (Thunderwave, a
 * weapon's Push, Repelling Blast), or sent back from one (a Rogue's Withdraw), as far as the feet, and stopped at the
 * first solid thing on the floor in play, a wall a spell raised among them. With no floor, what stands in the way is
 * unknown, and they go the whole way. What areas they come into on the way is ./spell-rounds `areasForced`.
 *
 * No one ends on another's feet: a Zealot shoved straight at the Undead behind him goes past its shoulder, as far and as
 * near to straight as is open, and never over an edge or into water the straight way would have missed. Where nothing is
 * open he stops short of it.
 */
export function shovedTo(floor: Floor | undefined, everyone: readonly Shoved[], at: Point, awayFrom: Point, feet: number): Point {
  const solids = floor ? floorInPlay(floor, everyone).solids : []
  const over = (to: Point) => (floor ? walkOver(solids, at, to, feet) : { at: to, blocked: false })
  const straight = over(pushed(at, awayFrom, feet)).at
  const others = everyone.flatMap((other) => (other.position && between(other.position, at) > 0 && !isDead(other) && !hasFled(other) ? [other.position] : []))
  const taken = (spot: Point) => others.some((other) => between(other, spot) < ON_TOP && Math.abs(heightAt(other) - heightAt(spot)) < BASE_REACH)
  if (!taken(straight)) return straight
  for (const lean of LEANS) {
    const turn = (lean * Math.PI) / 180
    const [x, y] = [straight.x - at.x, straight.y - at.y]
    const to = over({ ...straight, x: at.x + x * Math.cos(turn) - y * Math.sin(turn), y: at.y + x * Math.sin(turn) + y * Math.cos(turn) })
    if (!to.blocked && !taken(to.at) && !dropAt(floor?.drops, to.at) && !inWater(floor?.water, to.at)) return to.at
  }
  for (let short = Math.ceil(between(at, straight)) - 1; short > 0; short--) {
    const spot = moveToward(at, straight, short).at
    if (!taken(spot)) return spot
  }
  return at
}

// How far off straight one pushed at another may go past them, in degrees, the nearest to straight first.
const LEANS = [15, -15, 30, -30, 45, -45]

// Whether a floor area's obscurement matches the requested kind: "fog" (physical obscurement, including legacy `true`) or "magical-darkness".
const obscuresAs = (area: FloorArea, kind: "fog" | "magical-darkness"): boolean =>
  kind === "magical-darkness" ? area.rules.obscures === "magical-darkness" : area.rules.obscures === true || area.rules.obscures === "fog"

const lineTouchesArea = (area: FloorArea, from: Point, to: Point): boolean => inFloorArea(area, from) || inFloorArea(area, to) || feetIn(area, from, to) > 0

/** Whether a line of sight between two points is blocked by a physical Heavily Obscured area (fog, cloud, foliage, opaque wall). */
export const fogBlocked = (areas: readonly FloorArea[], from: Point, to: Point): boolean => areas.some((area) => obscuresAs(area, "fog") && lineTouchesArea(area, from, to))

/** Whether a line of sight between two points passes into, out of, or through magical Darkness. */
export const darknessBlocked = (areas: readonly FloorArea[], from: Point, to: Point): boolean => areas.some((area) => obscuresAs(area, "magical-darkness") && lineTouchesArea(area, from, to))

/**
 * Whether a line of sight between two points is blocked by any Heavily Obscured area (./spell-rules `obscures`):
 * Fog Cloud, Darkness, a wall of fire. It is blocked when either point is in such an area or the line passes through one.
 */
export const sightBlocked = (areas: readonly FloorArea[], from: Point, to: Point): boolean =>
  areas.some((area) => !!area.rules.obscures && area.rules.obscures !== "lightly" && lineTouchesArea(area, from, to))

/** Whether a line of sight passes through a Lightly Obscured spell area (Web, Insect Plague). */
export const lightlyObscuredByArea = (areas: readonly FloorArea[], from: Point, to: Point): boolean =>
  areas.some((area) => area.rules.obscures === "lightly" && lineTouchesArea(area, from, to))

// The mark an area leaves on one it touched this turn, for "the first time on a turn" and "only once per turn". It ends
// as the next round begins, as every turn effect does (./actions `turnEffectsAtRoundStart`).
const markOf = (area: FloorArea) => `area:${area.spell.id}:${area.by}`

/** Whether an area has touched a creature on this turn already. */
export const touchedThisTurn = (creature: { turnEffects?: readonly TurnEffect[] }, area: FloorArea): boolean => !!creature.turnEffects?.some((effect) => effect.id === markOf(area))

/** A creature an area has touched on this turn. */
export const withTouch = <T extends { turnEffects?: readonly TurnEffect[] }>(creature: T, area: FloorArea): T => ({
  ...creature,
  turnEffects: [...(creature.turnEffects ?? []).filter((effect) => effect.id !== markOf(area)), { id: markOf(area), by: area.by, turns: 1 }],
})
