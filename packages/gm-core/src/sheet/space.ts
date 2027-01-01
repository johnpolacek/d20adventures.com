import type { Size } from "@d20/srd"
import type { Attack } from "./attack"
import { blockOf } from "./blocks"
import type { Roller } from "./check"
import { type Afflicted, cannotMove, exhaustionOf } from "./conditions"
import { deriveSheet } from "./derive"
import { speciesById } from "./house-species"
import { featureClimbSpeed, featureSpeed, featureSwimSpeed, spellClimbSpeed, spellFlySpeed, spellHover, spellJumpBonus, spellSizeDelta, spellSpeedBonus, spellSpeedMultiplier, spellSwimSpeed } from "./late-rules"
import { shapeOf } from "./shape"
import type { TraversalLink } from "./traversal-types"

/**
 * Space: distance, reach, range, movement, Opportunity Attacks and areas of effect, by the SRD 5.2.1, as plain maths.
 * There is no grid. A position is a point on a flat plane, measured in feet, with no elevation. A creature stands at
 * the centre of a round space as wide as its size's square.
 */

/** A position in feet: horizontal plane `(x, y)` plus optional elevation `z` above the floor (omitted when 0). */
export type Point = { x: number; y: number; z?: number }

/** Elevation of a point in feet above the floor (0 when `z` is omitted). */
export const heightAt = (point: Point | undefined): number => point?.z ?? 0

/** Something placed: where its centre is, and its size. No size reads as Medium. */
export type Placed = { at: Point; size?: Size }

/** How far past a distance still counts as within it: walking up to someone stops a little short or long of exactly 5 feet. */
export const TOLERANCE = 0.5

/** Feet in a metre, for a host that draws in metres. */
export const FEET_PER_METRE = 3.28084

/** Metres in feet: 3 metres is about 9.84 feet. */
export const feet = (inMetres: number): number => inMetres * FEET_PER_METRE

/** Feet in metres: 30 feet is about 9.14 metres. */
export const metres = (inFeet: number): number => inFeet / FEET_PER_METRE

const SPACE: Record<Size, number> = { Tiny: 2.5, Small: 5, Medium: 5, Large: 10, Huge: 15, Gargantuan: 20 }

/** The width of the space a creature of a size takes, in feet: Tiny 2½, Small and Medium 5, Large 10, Huge 15, Gargantuan 20. */
export const spaceOf = (size: Size = "Medium"): number => SPACE[size]

const SIZE_ORDER: readonly Size[] = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"]

/**
 * The size a character takes up. An NPC's is the first its stat block prints: a Guard's "Medium or Small" is Medium.
 * A hero's is the one their sheet names, or else their species' first. Lasting spells (Enlarge/Reduce) shift it by 1 category.
 */
export function sizeOf(character: Roller): Size {
  // A hero in a Beast's shape takes up the stat block's space (./shape).
  const shape = shapeOf(character)
  const base: Size = shape
    ? (shape.size[0] ?? "Medium")
    : character.sheet
      ? (character.sheet.size ?? speciesById.get(character.sheet.species)?.sizes[0]?.size ?? "Medium")
      : character.type !== "npc"
        ? "Medium"
        : (character.size ?? blockOf(character)?.size[0] ?? "Medium")
  const delta = spellSizeDelta(character)
  if (!delta) return base
  const idx = SIZE_ORDER.indexOf(base)
  if (idx === -1) return base
  return SIZE_ORDER[Math.max(0, Math.min(SIZE_ORDER.length - 1, idx + delta))]
}

// How far a creature's space reaches past a 5-foot square on each side: 2.5 feet for a Large one, none for a Tiny one.
const beyondSquare = (size: Size | undefined) => Math.max(0, spaceOf(size) - 5) / 2

/** The 2D horizontal distance between two points on the floor plane. */
export const between2D = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y)

/** The straight 3D distance between two points (identical to 2D when `z` is omitted on both). */
export const between = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0))

/**
 * The distance between two creatures, as a grid would read it: the gap between their spaces plus 5 feet, never below
 * 0. Two Medium creatures whose centres are 5 feet apart are 5 feet from each other. A Large creature whose centre is
 * 7.5 feet from a Medium one's is 7.5 − 2.5 − 0 = 5 feet away. A Tiny creature shares a square on a grid, and is
 * measured as if it filled one: a Tiny one 5 feet from a Medium one is 5 feet away.
 */
export function distance(a: Placed, b: Placed): number {
  return Math.max(0, between(a.at, b.at) - beyondSquare(a.size) - beyondSquare(b.size))
}

/** Whether two creatures are within some feet of each other, half a foot either way: Medium ones 5.4 feet apart are within 5 feet. */
export const within = (a: Placed, b: Placed, feet: number): boolean => distance(a, b) <= feet + TOLERANCE

/** A character who may stand somewhere on the floor. */
export type Standing = Roller & { position?: Point }

/** A character as the maths of space reads it: where it stands and its size. None for one with no position. */
export const placedOf = (character: Standing): Placed | undefined => (character.position ? { at: character.position, size: sizeOf(character) } : undefined)

/** How far two characters are from each other, in feet. Unknown when either has no position. */
export function feetBetween(a: Standing, b: Standing): number | undefined {
  const from = placedOf(a)
  const to = placedOf(b)
  return from && to ? distance(from, to) : undefined
}

/**
 * Whether an attacker is within 5 feet of its target, for the rules that turn on it: Prone, Paralyzed, Unconscious.
 * Where either has no position, a melee attack is read as made from within 5 feet and a ranged one from farther.
 */
export function isNear(attacker: Standing, target: Standing, kind: Attack["kind"]): boolean {
  const from = placedOf(attacker)
  const to = placedOf(target)
  return from && to ? within(from, to, 5) : kind !== "ranged"
}

/** A creature's reach unless a rule says otherwise. */
export const BASE_REACH = 5

/** How far an attack reaches: a melee attack's reach, and a ranged or thrown attack's normal and long range. A single range has no long range. */
export type AttackDistances = Pick<Attack, "reach" | "range">

/**
 * Where a target stands for an attack. "reach": within a melee attack's reach. "normal": within a ranged attack's
 * normal range. "long": beyond normal range and within long range, so the roll has Disadvantage. "out": beyond both,
 * so the attack cannot be made. A thrown weapon in reach is read as a melee attack.
 */
export type AttackBand = "reach" | "normal" | "long" | "out"

/**
 * Whether an attack can reach a target this many feet away. A Spear (reach 5, range 20/60) at 5 feet is in reach, at
 * 15 is in normal range, at 40 is at long range with Disadvantage, and at 70 is out of range.
 */
export function attackReach(args: { distance: number } & AttackDistances): AttackBand {
  const near = (feet: number) => args.distance <= feet + TOLERANCE
  if (args.reach !== undefined && near(args.reach)) return "reach"
  if (!args.range) return "out"
  if (near(args.range.normal)) return "normal"
  return args.range.long !== undefined && near(args.range.long) ? "long" : "out"
}

/** One who may spoil a ranged attack: whether they are the attacker's enemy, can see the attacker, and are Incapacitated. */
export type Bystander = Placed & { hostile: boolean; seesAttacker: boolean; incapacitated: boolean }

/**
 * A ranged attack roll has Disadvantage when the attacker is within 5 feet of an enemy who can see them and is not
 * Incapacitated. An archer with a Goblin beside them shoots with Disadvantage, and with a sleeping Goblin beside them does not.
 */
export const rangedInCloseCombat = (attacker: Placed, others: readonly Bystander[]): boolean =>
  others.some((other) => other.hostile && other.seesAttacker && !other.incapacitated && within(attacker, other, 5))

/**
 * Distinct SRD 5.2.1 movement speeds for a character (in feet): Walking, plus optional Climb, Swim, and Fly speeds
 * (and Hover flag). Used for SRD 5.2.1 Speed Switching (p. 188): when switching movement types mid-turn, subtract the
 * distance already moved from the new speed.
 */
export type CharacterSpeeds = {
  walk: number
  climb?: number
  swim?: number
  fly?: number
  hover?: boolean
}

export function speedsOf(character: Roller): CharacterSpeeds {
  const bonus = spellSpeedBonus(character)
  const mult = spellSpeedMultiplier(character)
  const scaled = (base: number) => Math.max(0, Math.floor((base + bonus) * mult))
  const shape = shapeOf(character)
  const spellFly = spellFlySpeed(character) ?? 0
  const featFly = featureSpeed(character) ?? 0
  const baseWalk = shape
    ? shape.speed.walk
    : character.sheet
      ? deriveSheet(character.sheet).speed
      : character.type === "npc"
        ? (blockOf(character)?.speed.walk ?? 0)
        : 0
  const walk = baseWalk > 0 ? scaled(baseWalk) : 0
  const rawClimb = shape
    ? shape.speed.climb
    : character.sheet
      ? deriveSheet(character.sheet).speeds.climb
      : character.type === "npc"
        ? blockOf(character)?.speed.climb
        : undefined
  const climb =
    rawClimb !== undefined
      ? scaled(rawClimb)
      : spellClimbSpeed(character) || featureClimbSpeed(character)
        ? walk
        : undefined
  const rawSwim = shape
    ? shape.speed.swim
    : character.sheet
      ? deriveSheet(character.sheet).speeds.swim
      : character.type === "npc"
        ? blockOf(character)?.speed.swim
        : undefined
  const swim =
    rawSwim !== undefined
      ? scaled(rawSwim)
      : spellSwimSpeed(character) || featureSwimSpeed(character)
        ? walk
        : undefined
  const rawFly = shape
    ? shape.speed.fly
    : character.sheet
      ? (deriveSheet(character.sheet).speeds as { fly?: number }).fly
      : character.type === "npc"
        ? blockOf(character)?.speed.fly
        : undefined
  const fly = Math.max(rawFly ? scaled(rawFly) : 0, featFly, spellFly) || undefined
  const hover = canHover(character) || undefined
  return {
    walk,
    ...(climb !== undefined && climb > 0 ? { climb } : {}),
    ...(swim !== undefined && swim > 0 ? { swim } : {}),
    ...(fly !== undefined && fly > 0 ? { fly } : {}),
    ...(hover ? { hover: true } : {}),
  }
}

/**
 * SRD 5.2.1 Using Different Speeds (p. 188):
 * Remaining movement available when switching to `mode` after already spending `spentFeet` this turn.
 * If the creature lacks a dedicated Climb or Swim Speed, falls back to its Walking Speed (at extra cost).
 */
export function remainingSpeedFor(
  character: Afflicted & Roller,
  mode: "walk" | "climb" | "swim" | "fly",
  spentFeet: number,
  options: { dash?: boolean; stands?: boolean; slowed?: boolean; halved?: boolean; reduced?: number } = {}
): number {
  const speeds = speedsOf(character)
  const raw =
    mode === "fly"
      ? (speeds.fly ?? 0)
      : mode === "climb"
        ? (speeds.climb ?? speeds.walk)
        : mode === "swim"
          ? (speeds.swim ?? speeds.walk)
          : speeds.walk
  if (raw <= 0) return 0
  const budget = movementBudget({
    speed: raw,
    cannotMove: cannotMove(character),
    exhaustion: exhaustionOf(character),
    jumpBonus: mode === "walk" ? spellJumpBonus(character) : 0,
    ...options,
  })
  return Math.max(0, budget - Math.max(0, spentFeet))
}

/** A character's Speed in feet: a hero's from its sheet, an NPC's walking Speed from its stat block. A hero with no sheet has none. */
export function speedOf(character: Roller): number | undefined {
  // A hero in a Beast's shape moves at the stat block's walking Speed, or its Fly Speed where that is more: the floor is
  // flat, so flying is moving, as with Dragon Wings (./shape). A Swim Speed is read for the water on the floor (`swimsFree`).
  const bonus = spellSpeedBonus(character)
  const mult = spellSpeedMultiplier(character)
  const scaled = (base: number) => Math.max(0, Math.floor((base + bonus) * mult))
  const fly = spellFlySpeed(character) ?? 0
  const shape = shapeOf(character)
  if (shape) return Math.max(0, scaled(shape.speed.walk), shape.speed.fly ?? 0, fly)
  // A feature may give a Speed beyond their own while it lasts (Dragon Wings' Fly Speed), by ./late-rules.
  if (character.sheet) return Math.max(0, scaled(deriveSheet(character.sheet).speed), featureSpeed(character) ?? 0, fly)
  if (character.type !== "npc") return undefined
  const walk = blockOf(character)?.speed.walk
  return walk === undefined ? (fly || undefined) : Math.max(0, scaled(walk), fly)
}

/**
 * How a character climbs: over what is no taller than they stand (`heightOf` their size), and free of climbing's extra
 * cost with a Climb Speed, from a Beast's shape, their sheet (Roving, an item), a spell (Spider Climb) or their stat block.
 */
export function climbOf(character: Roller & { size?: Size }): Climb {
  const shape = shapeOf(character)
  const speed = shape ? shape.speed.climb : character.sheet ? deriveSheet(character.sheet).speeds.climb : character.type === "npc" ? blockOf(character)?.speed.climb : undefined
  return { height: heightOf(sizeOf(character)), ...(speed || spellClimbSpeed(character) || featureClimbSpeed(character) ? { speed: true } : {}) }
}

/**
 * Whether a character crosses water with none of the extra cost swimming has (`SWIM_EXTRA`): they have a Swim Speed,
 * from a Beast's shape, their sheet (Roving, an item) or their stat block, or they fly, from a shape, a feature
 * (Dragon Wings), a spell (Fly) or their stat block, and so pass over it.
 */
/**
 * A creature's Fly Speed in feet (0 if it cannot fly): from Wild Shape, sheet, class features (Dragon Wings /
 * Celestial Revelation), lasting spells (Fly), or NPC stat block.
 */
export function flySpeedOf(character: Roller): number {
  const shape = shapeOf(character)
  const ownFly = shape
    ? (shape.speed.fly ?? 0)
    : character.sheet
      ? ((deriveSheet(character.sheet).speeds as { fly?: number }).fly ?? 0)
      : character.type === "npc"
        ? (blockOf(character)?.speed.fly ?? 0)
        : 0
  return Math.max(ownFly, featureSpeed(character) ?? 0, spellFlySpeed(character) ?? 0)
}

/** Whether a flying creature can Hover (stays aloft even if Prone, Incapacitated, or Speed 0). */
export function canHover(character: Roller): boolean {
  if (spellHover(character)) return true
  const shape = shapeOf(character)
  if (shape) return Boolean(shape.speed.hover)
  if (character.type === "npc") return Boolean(blockOf(character)?.speed.hover)
  return false
}

export function swimsFree(character: Roller): boolean {
  const shape = shapeOf(character)
  const speeds: { swim?: number; fly?: number } | undefined = shape ? shape.speed : character.sheet ? deriveSheet(character.sheet).speeds : character.type === "npc" ? blockOf(character)?.speed : undefined
  return !!speeds?.swim || !!(speeds as { fly?: number } | undefined)?.fly || !!featureSpeed(character) || !!spellFlySpeed(character) || spellSwimSpeed(character) || featureSwimSpeed(character)
}

/** What the Slow mastery takes from a creature's Speed until the start of the attacker's next turn. Hits from several weapons take no more. */
export const SLOW_FEET = 10

/**
 * The feet a character can move this turn. Speed loses 5 feet for each level of Exhaustion and 10 for the Slow
 * mastery, to no less than 0, and is 0 for one who cannot move. Dash adds that Speed again. Standing from Prone costs
 * half that Speed, rounded down, and one with a Speed of 0 cannot stand. A Speed of 30 with Dash, standing up, is
 * 30 + 30 − 15 = 45 feet. `reduced` is feet a class feature takes off the Speed besides (Hamstring Blow's 15).
 * `jumpBonus` adds once-per-turn extra distance when effective Speed is at least 10 feet (Jump's +20 ft).
 */
export function movementBudget(args: { speed: number; cannotMove?: boolean; dash?: boolean; stands?: boolean; slowed?: boolean; halved?: boolean; reduced?: number; exhaustion?: number; jumpBonus?: number }): number {
  if (args.cannotMove) return 0
  // A Speed halved (a Stunning Strike saved against) is halved first, rounded down: 30 becomes 15.
  const base = args.halved ? Math.floor(args.speed / 2) : args.speed
  const speed = Math.max(0, base - (args.slowed ? SLOW_FEET : 0) - (args.reduced ?? 0) - 5 * (args.exhaustion ?? 0))
  const total = Math.max(0, speed * (args.dash ? 2 : 1) - (args.stands ? Math.floor(speed / 2) : 0))
  return total >= 10 && args.jumpBonus ? total + args.jumpBonus : total
}

/** The feet a character can move this turn, read from the character: its Speed, whether it can move, and its Exhaustion. */
export function movementBudgetOf(character: Afflicted & Roller, options: { dash?: boolean; stands?: boolean; slowed?: boolean; halved?: boolean; reduced?: number } = {}): number {
  return movementBudget({ speed: speedOf(character) ?? 0, cannotMove: cannotMove(character), exhaustion: exhaustionOf(character), jumpBonus: spellJumpBonus(character), ...options })
}

/**
 * Walk straight toward a point, no farther than the feet given, and stop `stopShort` feet short of it. From (0, 0)
 * toward (20, 0) with 30 feet, stopping 5 short, ends at (15, 0) having used 15.
 */
export function moveToward(from: Point, to: Point, feet: number, stopShort = 0): { at: Point; used: number } {
  const gap = between(from, to)
  const used = Math.max(0, Math.min(feet, gap - stopShort))
  if (used === 0) return { at: { ...from }, used: 0 }
  const ratio = used / gap
  const z0 = from.z ?? 0
  const z1 = to.z ?? 0
  const z = z0 + (z1 - z0) * ratio
  return {
    at: { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio, ...(Math.abs(z) > 1e-6 ? { z } : {}) },
    used,
  }
}

/**
 * How far short of a creature's centre a mover stops to stand within some feet of it, as `distance` reads it. A
 * Medium creature closing to 5 feet of a Large one stops 5 + 0 + 2.5 = 7.5 feet from its centre.
 */
export const stopShortFor = (mover: Size | undefined, target: Size | undefined, feet = BASE_REACH): number => feet + beyondSquare(mover) + beyondSquare(target)

/**
 * Where the Push mastery leaves a creature: straight away from the one who pushed it, up to the feet given. A creature
 * at (5, 0) pushed 10 feet by one at (0, 0) ends at (15, 0). One standing on the pusher's very point has no away, and stays.
 */
export function pushed(from: Point, awayFrom: Point, feet: number): Point {
  const gap = between(awayFrom, from)
  if (gap === 0) return { ...from }
  return { x: from.x + ((from.x - awayFrom.x) * feet) / gap, y: from.y + ((from.y - awayFrom.y) * feet) / gap }
}

// The point of a segment nearest a point.
function nearestOnSegment(from: Point, to: Point, point: Point): Point {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = dx * dx + dy * dy
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / length))
  return { x: from.x + t * dx, y: from.y + t * dy }
}

/** A move along a straight path. A forced move (shoved, hurled) or a Teleport is not made with the mover's movement. */
export type Move = { from: Point; to: Point; size?: Size; disengaged?: boolean; forced?: boolean; teleport?: boolean }

/** One who might make an Opportunity Attack: where it stands, its melee reach, and whether it can and would. */
export type Watcher = Placed & { reach: number; hostile: boolean; canReact: boolean; seesMover: boolean }

/**
 * Who gets an Opportunity Attack on a move: each enemy who can see the mover and has its Reaction, whose reach the
 * mover leaves. No one does when the mover took the Disengage action, Teleports, or is moved without its own movement.
 * Stepping around inside someone's reach and staying there does not leave it.
 *
 * The SRD triggers on leaving reach, not on where the move starts. A mover who starts outside someone's reach, passes
 * through it and comes out the other side has left it too. So this reads the whole path: the creature's reach is a
 * circle, and a straight path is inside it for one stretch at most, so the mover left it exactly when the path's closest
 * approach is within reach and its end is not. One who ends inside reach has not left it, however it came in.
 */
export function opportunityAttackers<T extends Watcher>(move: Move, others: readonly T[]): T[] {
  if (move.disengaged || move.forced || move.teleport) return []
  return others.filter((other) => {
    if (!other.hostile || !other.canReact || !other.seesMover) return false
    const closest = nearestOnSegment(move.from, move.to, other.at)
    return within({ at: closest, size: move.size }, other, other.reach) && !within({ at: move.to, size: move.size }, other, other.reach)
  })
}

/** An area of effect, with the spell data's field names. `size` is a Sphere's, Cylinder's or Emanation's radius, a Cube's side, and a Cone's or Line's length. */
export type AreaOfEffect = { shape: "cone" | "cube" | "cylinder" | "emanation" | "line" | "sphere"; size: number; width?: number; height?: number }

// Where a point lies from a directed area's origin: how far along the direction, and how far to one side of it.
function local(origin: Point, toward: Point, point: Point): { along: number; aside: number } | undefined {
  const length = between(origin, toward)
  if (length === 0) return undefined
  const ux = (toward.x - origin.x) / length
  const uy = (toward.y - origin.y) / length
  const dx = point.x - origin.x
  const dy = point.y - origin.y
  return { along: dx * ux + dy * uy, aside: Math.abs(dx * uy - dy * ux) }
}

const EPSILON = 1e-9

/**
 * Whether a point is inside an area of effect whose point of origin is `origin`. A Sphere and a Cylinder reach their
 * radius from the origin, which is inside them. An Emanation reaches its distance from the edge of the space of the
 * creature it comes from (`originSpace`): a 10-foot Emanation from a Large creature reaches 10 + 5 = 15 feet from its
 * centre. A Cube's origin is the middle of one face, and it runs its side toward `toward`, half its side to each hand.
 * A Cone runs its length toward `toward`, as wide at each point as that point is far from the origin, so it opens
 * atan(½) to each side: 10 feet along, it covers 5 feet to either side. A Line runs its length toward `toward` and is
 * 5 feet wide unless it says otherwise. A Cube, Cone, Line or Emanation does not include its point of origin, nor
 * anything behind it: one cast from a creature's own point does not catch it. A directed area that comes from a creature
 * starts at the edge of its space (`originSpace`). The plane is flat, so a Cylinder's height is not read. A Cube, Cone
 * or Line with no direction (`toward` on the origin) covers nothing.
 */
export function inArea(area: AreaOfEffect, origin: Point, toward: Point, point: Point, originSpace = 0): boolean {
  const reach = area.size + originSpace / 2
  const gap = between(origin, point)
  if (area.shape === "sphere") return gap <= reach + EPSILON
  if (area.shape === "cylinder") {
    const horiz = between2D(origin, point)
    if (horiz > reach + EPSILON) return false
    const dz = (point.z ?? 0) - (origin.z ?? 0)
    const maxHeight = area.height ?? area.size * 2
    return dz >= -EPSILON && dz <= maxHeight + EPSILON
  }
  if (area.shape === "emanation") return gap > EPSILON && gap <= reach + EPSILON
  const at = local(origin, toward, point)
  if (!at) return false
  const along = at.along - originSpace / 2
  if (along <= EPSILON) return false
  if (area.shape === "cube") {
    const dz = Math.abs((point.z ?? 0) - (origin.z ?? 0))
    return along <= area.size + EPSILON && at.aside <= area.size / 2 + EPSILON && dz <= area.size + EPSILON
  }
  if (area.shape === "cone") {
    const dz = Math.abs((point.z ?? 0) - (origin.z ?? 0))
    return along <= area.size + EPSILON && Math.hypot(at.aside, dz) <= along / 2 + EPSILON
  }
  const dz = Math.abs((point.z ?? 0) - (origin.z ?? 0))
  return along <= area.size + EPSILON && at.aside <= (area.width ?? 5) / 2 + EPSILON && dz <= (area.width ?? 5) + EPSILON
}

/**
 * The creatures an area of effect catches: those whose centre is inside it. On a grid a creature partly inside would
 * be caught too: here a Large creature's edge in the area is not enough. The creature an Emanation comes from stands on
 * its origin, so it is not caught.
 */
export const caughtIn = <T extends { at: Point }>(area: AreaOfEffect, origin: Point, toward: Point, creatures: readonly T[], originSpace = 0): T[] =>
  creatures.filter((creature) => inArea(area, origin, toward, creature.at, originSpace))

/**
 * A solid thing on an encounter's floor, in feet: a wall, a crate, a table, a pillar. A rectangle is given by its
 * centre, half its width and depth, and how far it is turned. `top` is how high it stands. One with no top is a wall
 * to the ceiling. `illusory` marks an illusory wall creatures pass straight through; `climbable` overrides default
 * climbability; `id` allows dynamic encounter rules to reference or remove the solid.
 */
export type Solid =
  | { id?: string; kind: "rect"; x: number; y: number; halfWidth: number; halfDepth: number; turn: number; top?: number; illusory?: true; climbable?: boolean }
  | { id?: string; kind: "circle"; x: number; y: number; radius: number; top?: number; illusory?: true; climbable?: boolean }

/**
 * Water deep enough to swim in, as rings of points in feet read by the even-odd rule: a point is in water when it is
 * inside an odd number of rings, so a ring inside another is dry land in it, as a pier's boards over a river are.
 */
export type Water = readonly (readonly Point[])[]

/** A drop-off or ledge zone on the floor (cliff edge, balcony, pit, pier drop). Stepping or being shoved onto it triggers a fall. */
export type Drop = { shape: Solid; feet: number; water?: boolean; label?: string }

/** A static ground hazard extracted from a 3D set (fire, ice, rubble), in feet. */
export type SetHazardKind = "fire" | "ice" | "rubble"

export type SetHazard = { id: string; kind: SetHazardKind; label: string; shape: Solid }

/** An elevated walkable floor surface (balcony, gallery, loft, deck, roof) in feet. */
export type FloorLevel = {
  id: string
  label: string
  /** Elevation above ground in feet (> 0). */
  z: number
  /** Walkable polygon in feet. */
  polygon: readonly Point[]
  /** Stepping off the edge triggers a drop/fall. */
  dropEdge?: true
}

/** A vertical connector (stairs, ladder, ramp) between floor elevations, in feet. */
export type LevelConnector = {
  id: string
  kind: "stairs" | "ladder" | "ramp"
  from: Point
  to: Point
}

/**
 * An encounter's floor: its solid things, its doorways as a point just inside and one just outside, its water to swim
 * in, its drop-offs/ledges, its static set hazards (fire, ice, rubble), its elevated levels and vertical connectors,
 * its reusable traversal links (doors, windows, rails, ropes, ladders, crawlspaces, gaps, improvised routes),
 * and other points a way round may pass through, such as its named places.
 */
export type Floor = {
  solids: readonly Solid[]
  doors: readonly (readonly [Point, Point])[]
  water?: Water
  waterDepth?: number
  /** Scene rule: a creature in water must spend its turn swimming to shore or climbing back aboard, and cannot cast or attack while in water. */
  waterRecovery?: true
  /** Scene rule: a shove puts someone on the boat's open deck over its low rail and into the water, and these words tell it (./holds `shovedOut`). */
  shoveOver?: string
  drops?: readonly Drop[]
  hazards?: readonly SetHazard[]
  levels?: readonly FloorLevel[]
  connectors?: readonly LevelConnector[]
  links?: readonly TraversalLink[]
  waypoints?: readonly Point[]
}

/** Point-in-polygon check (2D ray-casting even-odd rule) for walkable floor levels. */
export function pointInPolygon(polygon: readonly Point[], point: Point): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x
    const yi = polygon[i].y
    const xj = polygon[j].x
    const yj = polygon[j].y
    const intersects = yi > point.y !== yj > point.y && point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + 1e-12) + xi
    if (intersects) inside = !inside
  }
  return inside
}

/** The elevated FloorLevel supporting `point` (matching its elevation within 2 ft, or highest level below it). */
export function levelAt(levels: readonly FloorLevel[] | undefined, point: Point): FloorLevel | undefined {
  if (!levels?.length) return undefined
  const z = heightAt(point)
  const matching = levels.filter((lvl) => pointInPolygon(lvl.polygon, point) && lvl.z <= z + 2)
  if (!matching.length) return undefined
  return matching.sort((a, b) => b.z - a.z)[0]
}

/** Walkable surface elevation (in feet) directly beneath `point` (0 for ground floor, or level.z if supported by a level). */
export function surfaceElevationAt(floor: Pick<Floor, "levels">, point: Point): number {
  return levelAt(floor.levels, point)?.z ?? 0
}

/** Movement cost (in feet) to traverse a vertical connector (stairs/ramp = 3D distance; ladder = 2x vertical climb unless Climb Speed). */
export function connectorMoveCost(connector: LevelConnector, hasClimbSpeed = false): number {
  const horiz = between2D(connector.from, connector.to)
  const vert = Math.abs(heightAt(connector.to) - heightAt(connector.from))
  if (connector.kind === "ladder") {
    return horiz + (hasClimbSpeed ? vert : vert * 2)
  }
  return Math.hypot(horiz, vert)
}

/**
 * Multi-level pathfinding between `from` and `to` across elevated floor levels and connectors (stairs/ladders/ramps).
 * - If flying, moves directly in 3D.
 * - If on different levels, routes through the shortest valid connector (checking climb cost for ladders).
 * - If stepping off a `dropEdge` level without a connector, reports `fellFeet` so falling damage triggers cleanly.
 */
export function multiLevelMove(
  floor: Floor,
  from: Point,
  to: Point,
  opts: { flying?: boolean; hasClimbSpeed?: boolean; budgetFeet: number }
): { path: Point[]; feet: number; fellFeet: number; usedConnector?: string } {
  const fromZ = heightAt(from)
  const toZ = heightAt(to)
  const diffZ = Math.abs(toZ - fromZ)

  if (opts.flying || diffZ <= 1) {
    const dist = between(from, to)
    const ratio = dist > opts.budgetFeet && dist > 1e-6 ? opts.budgetFeet / dist : 1
    const landed: Point = {
      x: from.x + (to.x - from.x) * ratio,
      y: from.y + (to.y - from.y) * ratio,
      ...(fromZ + (toZ - fromZ) * ratio > 0.01 ? { z: fromZ + (toZ - fromZ) * ratio } : {}),
    }
    // Check if a grounded creature walked off a dropEdge level onto unsupported lower ground.
    if (!opts.flying && fromZ > 0) {
      const startLevel = levelAt(floor.levels, from)
      const endElev = surfaceElevationAt(floor, landed)
      if (startLevel?.dropEdge && endElev < fromZ - 1) {
        const fellFeet = Math.round(fromZ - endElev)
        const dropped: Point = endElev > 0 ? { x: landed.x, y: landed.y, z: endElev } : { x: landed.x, y: landed.y }
        return { path: [from, dropped], feet: Math.min(dist, opts.budgetFeet), fellFeet }
      }
    }
    return { path: [from, landed], feet: Math.min(dist, opts.budgetFeet), fellFeet: 0 }
  }

  // Different elevations and not flying: find best connector linking fromZ and toZ.
  const connectors = floor.connectors ?? []
  let best: { conn: LevelConnector; entry: Point; exit: Point; totalCost: number } | undefined
  for (const conn of connectors) {
    const dFromStart = Math.abs(heightAt(conn.from) - fromZ)
    const dToEnd = Math.abs(heightAt(conn.to) - toZ)
    const dFromEnd = Math.abs(heightAt(conn.to) - fromZ)
    const dToStart = Math.abs(heightAt(conn.from) - toZ)
    let entry: Point | undefined
    let exit: Point | undefined
    if (dFromStart <= 2 && dToEnd <= 2) {
      entry = conn.from
      exit = conn.to
    } else if (dFromEnd <= 2 && dToStart <= 2) {
      entry = conn.to
      exit = conn.from
    }
    if (!entry || !exit) continue
    const totalCost = between(from, entry) + connectorMoveCost(conn, opts.hasClimbSpeed) + between(exit, to)
    if (!best || totalCost < best.totalCost) {
      best = { conn, entry, exit, totalCost }
    }
  }

  if (best) {
    const leg1 = between(from, best.entry)
    const leg2 = connectorMoveCost(best.conn, opts.hasClimbSpeed)
    const leg3 = between(best.exit, to)
    const path: Point[] = [from]
    let rem = opts.budgetFeet
    if (rem <= leg1) {
      const t = leg1 > 1e-6 ? rem / leg1 : 0
      path.push({ x: from.x + (best.entry.x - from.x) * t, y: from.y + (best.entry.y - from.y) * t, ...(fromZ > 0 ? { z: fromZ } : {}) })
      return { path, feet: rem, fellFeet: 0, usedConnector: best.conn.id }
    }
    path.push(best.entry)
    rem -= leg1
    if (rem <= leg2) {
      const t = leg2 > 1e-6 ? rem / leg2 : 0
      const z = heightAt(best.entry) + (heightAt(best.exit) - heightAt(best.entry)) * t
      path.push({ x: best.entry.x + (best.exit.x - best.entry.x) * t, y: best.entry.y + (best.exit.y - best.entry.y) * t, ...(z > 0.01 ? { z } : {}) })
      return { path, feet: opts.budgetFeet, fellFeet: 0, usedConnector: best.conn.id }
    }
    path.push(best.exit)
    rem -= leg2
    if (rem < leg3) {
      const t = leg3 > 1e-6 ? rem / leg3 : 0
      const z = heightAt(best.exit)
      path.push({ x: best.exit.x + (to.x - best.exit.x) * t, y: best.exit.y + (to.y - best.exit.y) * t, ...(z > 0.01 ? { z } : {}) })
      return { path, feet: opts.budgetFeet, fellFeet: 0, usedConnector: best.conn.id }
    }
    path.push(to)
    return { path, feet: leg1 + leg2 + leg3, fellFeet: 0, usedConnector: best.conn.id }
  }

  // No connector found: stepping down from a dropEdge triggers a fall; climbing up without connector cannot ascend.
  if (fromZ > toZ) {
    const startLevel = levelAt(floor.levels, from)
    if (startLevel?.dropEdge) {
      const horiz = between2D(from, to)
      const used = Math.min(horiz, opts.budgetFeet)
      return { path: [from, to], feet: used, fellFeet: Math.round(fromZ - toZ) }
    }
  }
  return { path: [from], feet: 0, fellFeet: 0 }
}

// As far as a solid thing can reach from its middle, and a hair: what is farther off needs no exact test. A floor has
// hundreds of solid things, and nearly all of them are far from any one step.
const farOf = (solid: Solid): number => (solid.kind === "circle" ? solid.radius : solid.halfWidth + solid.halfDepth) + 1e-6

/** Whether a point lies inside a 2D/3D solid shape (respects `top` elevation if set; illusory solids never physically block). */
export const inSolid = (solid: Solid, point: Point): boolean => {
  if (solid.illusory) return false
  if (solid.top !== undefined && (point.z ?? 0) >= solid.top) return false
  const dx = point.x - solid.x
  const dy = point.y - solid.y
  const far = farOf(solid)
  if (dx > far || dx < -far || dy > far || dy < -far) return false
  if (solid.kind === "circle") return between2D(solid, point) < solid.radius
  const cos = Math.cos(solid.turn)
  const sin = Math.sin(solid.turn)
  return Math.abs(dx * cos - dy * sin) < solid.halfWidth && Math.abs(dx * sin + dy * cos) < solid.halfDepth
}

const onSolid = inSolid

/** Feet from a point to a solid thing's edge, 0 on it. */
export function edgeGap(solid: Solid, point: Point): number {
  if (solid.kind === "circle") return Math.max(0, between(solid, point) - solid.radius)
  const dx = point.x - solid.x
  const dy = point.y - solid.y
  const cos = Math.cos(solid.turn)
  const sin = Math.sin(solid.turn)
  return Math.hypot(Math.max(0, Math.abs(dx * cos - dy * sin) - solid.halfWidth), Math.max(0, Math.abs(dx * sin + dy * cos) - solid.halfDepth))
}

/** The solid thing a point is on, if any: where no one can stand or walk. */
export const solidAt = (solids: readonly Solid[], point: Point): Solid | undefined => solids.find((solid) => onSolid(solid, point))

/** The drop-off zone a point falls into, if any. */
export const dropAt = (drops: readonly Drop[] | undefined, point: Point): Drop | undefined => drops?.find((drop) => onSolid(drop.shape, point))

/** The first static set hazard a grounded point lies inside, if any. */
export const setHazardAt = (hazards: readonly SetHazard[] | undefined, point: Point): SetHazard | undefined =>
  heightAt(point) > 0 ? undefined : hazards?.find((hazard) => inSolid(hazard.shape, point))

/** All static set hazards a grounded point lies inside. */
export const setHazardsAt = (hazards: readonly SetHazard[] | undefined, point: Point): SetHazard[] =>
  heightAt(point) > 0 || !hazards?.length ? [] : hazards.filter((hazard) => inSolid(hazard.shape, point))

/**
 * Where a straight path from one point to another first comes into a solid thing, as a share of the path from 0 to 1.
 * None when it misses, or only touches its edge. The geometry is exact: a wall thinner than a step is still a wall.
 */
const entersAt = (solid: Solid, from: Point, to: Point): number | undefined => spanThrough(solid, from, to)?.[0]

/**
 * The stretch of a straight path from one point to another that lies inside a shape, as shares of the path from 0 to
 * 1: where it comes in, and where it goes out. One that starts inside comes in at 0. None when it misses, or only
 * touches its edge. A path from (−10, 0) to (10, 0) through a circle of radius 5 at the origin is inside from 0.25 to 0.75.
 */
export function spanThrough(solid: Solid, from: Point, to: Point): readonly [number, number] | undefined {
  if (solid.illusory) return undefined
  const EDGE = 1e-9
  const far = farOf(solid)
  if ((from.x > solid.x + far && to.x > solid.x + far) || (from.x < solid.x - far && to.x < solid.x - far)) return undefined
  if ((from.y > solid.y + far && to.y > solid.y + far) || (from.y < solid.y - far && to.y < solid.y - far)) return undefined
  if (solid.kind === "circle") {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const fx = from.x - solid.x
    const fy = from.y - solid.y
    const a = dx * dx + dy * dy
    if (a === 0) return undefined
    const b = 2 * (fx * dx + fy * dy)
    const c = fx * fx + fy * fy - solid.radius * solid.radius
    const root = b * b - 4 * a * c
    if (root <= 0) return undefined
    const first = (-b - Math.sqrt(root)) / (2 * a)
    const last = (-b + Math.sqrt(root)) / (2 * a)
    const enter = Math.max(first, 0)
    const leave = Math.min(last, 1)
    return leave - enter > EDGE ? [enter, leave] : undefined
  }
  // In the rectangle's own frame it is a box about the origin, and the path is clipped to it side by side.
  const cos = Math.cos(solid.turn)
  const sin = Math.sin(solid.turn)
  // Written out side by side, with nothing allocated: a route asks this of every solid thing near every leg it tries.
  const ax = from.x - solid.x
  const ay = from.y - solid.y
  const bx = to.x - solid.x
  const by = to.y - solid.y
  const u = ax * cos - ay * sin
  const v = ax * sin + ay * cos
  const runU = bx * cos - by * sin - u
  const runV = bx * sin + by * cos - v
  let enter = 0
  let leave = 1
  if (runU === 0) {
    if (Math.abs(u) >= solid.halfWidth) return undefined
  } else {
    const one = (-solid.halfWidth - u) / runU
    const other = (solid.halfWidth - u) / runU
    enter = Math.max(enter, Math.min(one, other))
    leave = Math.min(leave, Math.max(one, other))
  }
  if (runV === 0) {
    if (Math.abs(v) >= solid.halfDepth) return undefined
  } else {
    const one = (-solid.halfDepth - v) / runV
    const other = (solid.halfDepth - v) / runV
    enter = Math.max(enter, Math.min(one, other))
    leave = Math.min(leave, Math.max(one, other))
  }
  return leave - enter > EDGE ? [enter, leave] : undefined
}

// What is kept with each ring, so a river of hundreds of points is measured once and not for every leg: its bounds, and
// its edges sorted into rows by their height on the floor, so a point or a leg asks only those level with it. An edge is
// known by the point it runs to, and is in every row it touches.
type Ring = { x0: number; x1: number; y0: number; y1: number; rows: number[][]; tall: number }
const rings = new WeakMap<readonly Point[], Ring>()
const rowOf = ({ y0, rows, tall }: Ring, y: number): number => Math.max(0, Math.min(rows.length - 1, Math.floor((y - y0) / tall)))
const pointBefore = (ring: readonly Point[], index: number): Point => ring[index ? index - 1 : ring.length - 1]
const sortedRing = (ring: readonly Point[]): Ring => {
  let found = rings.get(ring)
  if (!found) {
    found = { x0: Number.POSITIVE_INFINITY, x1: Number.NEGATIVE_INFINITY, y0: Number.POSITIVE_INFINITY, y1: Number.NEGATIVE_INFINITY, rows: [], tall: 1 }
    for (const point of ring) {
      found.x0 = Math.min(found.x0, point.x)
      found.x1 = Math.max(found.x1, point.x)
      found.y0 = Math.min(found.y0, point.y)
      found.y1 = Math.max(found.y1, point.y)
    }
    found.rows = Array.from({ length: Math.max(1, Math.min(128, Math.ceil(ring.length / 4))) }, () => [])
    found.tall = (found.y1 - found.y0) / found.rows.length || 1
    for (let index = 0; index < ring.length; index++) {
      const [a, b] = [ring[index].y, pointBefore(ring, index).y]
      for (let row = rowOf(found, Math.min(a, b)); row <= rowOf(found, Math.max(a, b)); row++) found.rows[row].push(index)
    }
    rings.set(ring, found)
  }
  return found
}

const ringHolds = (ring: readonly Point[], point: Point): boolean => {
  // Above or below the whole ring, no edge is level with the point.
  const sorted = sortedRing(ring)
  if (point.y < sorted.y0 || point.y > sorted.y1) return false
  let inside = false
  for (const index of sorted.rows[rowOf(sorted, point.y)]) {
    const a = ring[index]
    const b = pointBefore(ring, index)
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Whether a point is in water: inside an odd number of its rings. */
export const inWater = (water: Water | undefined, point: Point): boolean => !!water && water.filter((ring) => ringHolds(ring, point)).length % 2 === 1

/**
 * The stretches of a straight path from one point to another that lie in water, as shares of the path from 0 to 1.
 * Where it crosses a ring's edge the water starts or stops, and each stretch between two crossings is in or out as
 * its middle is. A path from (0, 0) to (30, 0) over a river from x = 10 to x = 20 is in water from a third to two thirds.
 */
export function waterSpans(water: Water, from: Point, to: Point): [number, number][] {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const marks = [0, 1]
  // Wider than the path by a hair, so rounding never leaves out an edge it just touches.
  const HAIR = 1e-6
  const left = Math.min(from.x, to.x) - HAIR
  const right = Math.max(from.x, to.x) + HAIR
  const low = Math.min(from.y, to.y) - HAIR
  const high = Math.max(from.y, to.y) + HAIR
  for (const ring of water) {
    // A ring wholly to one side of the path has no edge on it.
    const sorted = sortedRing(ring)
    if (sorted.x1 < left || sorted.x0 > right || sorted.y1 < low || sorted.y0 > high) continue
    const lowest = rowOf(sorted, low)
    for (let row = lowest; row <= rowOf(sorted, high); row++)
      for (const index of sorted.rows[row]) {
        const a = pointBefore(ring, index)
        const b = ring[index]
        // Nor does an edge to one side of it. One in several of these rows is read in the first.
        if ((a.x < left && b.x < left) || (a.x > right && b.x > right) || (row > lowest && rowOf(sorted, Math.min(a.y, b.y)) < row)) continue
        const ex = b.x - a.x
        const ey = b.y - a.y
        const run = dx * ey - dy * ex
        if (run === 0) continue
        const along = ((a.x - from.x) * ey - (a.y - from.y) * ex) / run
        const across = ((a.x - from.x) * dy - (a.y - from.y) * dx) / run
        if (along > 0 && along < 1 && across >= 0 && across <= 1) marks.push(along)
      }
  }
  marks.sort((x, y) => x - y)
  const spans: [number, number][] = []
  for (let index = 1; index < marks.length; index++) {
    const start = marks[index - 1]
    const end = marks[index]
    if (end - start < 1e-9 || !inWater(water, { x: from.x + (dx * (start + end)) / 2, y: from.y + (dy * (start + end)) / 2 })) continue
    const last = spans[spans.length - 1]
    if (last && start - last[1] < 1e-9) last[1] = end
    else spans.push([start, end])
  }
  return spans
}

/**
 * Swimming's extra cost: 1 extra foot of movement for each foot moved through water, 2 extra in Difficult Terrain,
 * unless one has a Swim Speed (SRD 5.2.1, Swimming). Ten feet across a river cost 20.
 */
export const SWIM_EXTRA = 1

/**
 * How a walker meets the water of a floor. `shut`: they do not enter it, and stop at its edge, as a move that does not
 * mean to go into water does (`walk`). Otherwise they swim, each foot costing `SWIM_EXTRA` more unless they have a
 * Swim Speed (`speed`). `frozen` shapes cover water with walkable ice so those stretches are crossed on foot rather
 * than swum.
 */
export type Swim = { water: Water; shut?: boolean; speed?: boolean; frozen?: readonly Solid[] }

// Subtract frozen-ice spans from open-water spans along a segment.
function openWaterSpans(swim: Swim, from: Point, to: Point): [number, number][] {
  const base = waterSpans(swim.water, from, to)
  if (!base.length || !swim.frozen?.length) return base
  const ice = swim.frozen.flatMap((shape) => {
    const span = spanThrough(shape, from, to)
    return span ? [span] : []
  })
  if (!ice.length) return base
  let spans: [number, number][] = base
  for (const [f0, f1] of ice) {
    const next: [number, number][] = []
    for (const [s0, s1] of spans) {
      if (f1 <= s0 + 1e-9 || f0 >= s1 - 1e-9) {
        next.push([s0, s1])
      } else {
        if (f0 > s0 + 1e-9) next.push([s0, f0])
        if (f1 < s1 - 1e-9) next.push([f1, s1])
      }
    }
    spans = next
  }
  return spans
}

/**
 * Whether water lies between two points whichever way one goes, as between a boat adrift and the bank: a ring holds one
 * and not the other, and there is no crossing its edge dry. Told at once, where a route would try every way first.
 */
const parted = (swim: Swim, from: Point, to: Point): boolean => !swim.frozen?.length && swim.water.some((ring) => ringHolds(ring, from) !== ringHolds(ring, to))

// How far short of water's edge a walker who may not enter it stops, so that they stand on dry ground.
const BANK = 0.1

/**
 * Ground that costs more than a foot of movement for each foot moved through it, as a shape on the floor and the feet
 * each foot costs: Difficult Terrain's 2, Wall of Thorns' 4.
 */
export type Rough = { shape: Solid; cost: number }

// How far along a straight path of `gap` feet a walker gets for `feet` of movement, where the rough ground it crosses
// costs more: the feet walked and the movement spent. Where rough shapes overlap the dearest counts. Water that is
// swum adds swimming's extra to the ground it covers: Difficult Terrain's 2 and swimming's 1 make 3.
function roughWalk(rough: readonly Rough[], from: Point, to: Point, gap: number, feet: number, swim?: Swim): { walked: number; spent: number } {
  const wet = swim && !swim.shut && !swim.speed && swim.water.length ? openWaterSpans(swim, from, to).map(([start, end]) => ({ from: start * gap, to: end * gap })) : []
  if ((!rough.length && !wet.length) || gap === 0) return { walked: Math.min(gap, feet), spent: Math.min(gap, feet) }
  const marks = new Set([0, gap])
  const spans = rough.flatMap((each) => {
    const span = spanThrough(each.shape, from, to)
    if (!span) return []
    marks.add(span[0] * gap)
    marks.add(span[1] * gap)
    return [{ from: span[0] * gap, to: span[1] * gap, cost: each.cost }]
  })
  for (const each of wet) {
    marks.add(each.from)
    marks.add(each.to)
  }
  const points = [...marks].sort((a, b) => a - b)
  let walked = 0
  let spent = 0
  for (let index = 1; index < points.length; index++) {
    const start = points[index - 1]
    const length = points[index] - start
    const middle = start + length / 2
    const cost = Math.max(1, ...spans.filter((span) => span.from <= middle && middle <= span.to).map((span) => span.cost)) + (wet.some((each) => each.from <= middle && middle <= each.to) ? SWIM_EXTRA : 0)
    if (spent + length * cost >= feet) return { walked: walked + (feet - spent) / cost, spent: feet }
    walked += length
    spent += length * cost
  }
  return { walked, spent }
}

/**
 * How a walker climbs: the tallest thing they will climb over, their own height, and whether they have a Climb Speed,
 * which spares them climbing's extra cost.
 */
export type Climb = { height: number; speed?: boolean }

/**
 * Whether a walker climbs over a low solid thing: one with a finite `top` no higher than the walker's climbable
 * threshold (`climb.height`, with Small humanoids able to scale waist-high barriers up to 4 ft while Tiny creatures
 * keep their 2 ft cap). Full-height walls (`top === undefined`) or solids marked `climbable: false` are never climbed
 * by default; `climbable: true` permits climbing any finite-top solid.
 */
const climbs = (solid: Solid, climb: Climb | undefined): boolean => {
  if (!climb || solid.illusory || solid.climbable === false) return false
  if (solid.climbable === true) return solid.top !== undefined
  const limit = climb.height >= 3.5 ? Math.max(climb.height, 4) : climb.height
  return solid.top !== undefined && solid.top <= limit
}

/**
 * The feet it costs to climb over a solid thing of a height, crossing so many feet of its top: up, across and down.
 * Climbing costs 1 extra foot for each foot moved, unless one has a Climb Speed. Over a 3-foot rail half a foot thick:
 * 3 + 0.5 + 3 = 6.5 feet moved, 13 spent.
 */
export const climbCost = (height: number, across: number, climb: Climb): number => (height * 2 + across) * (climb.speed ? 1 : 2)

/**
 * Walk straight toward a point over a floor: no farther than the feet given, and no farther than the first solid thing
 * in the way. With a crate 10 feet ahead, a walk of 30 feet toward a point 20 feet off stops at the crate, having used
 * 10. One who starts on something solid, as on a roof, walks off it freely. Rough ground on the way costs more of the
 * feet given for each foot walked (`rough`): 30 feet across 10 feet of Difficult Terrain walk 20, and `used` is the
 * movement spent. A walker who climbs (`climb`) goes over a thing no taller than they stand at climbing's cost
 * (`climbCost`), all of it or none: one without the feet to get over stops before it. Water (`swim`) that the walker
 * may not enter stops them at its edge, and water they swim costs more (`SWIM_EXTRA`): 30 feet across 10 feet of river
 * walk 20 and spend 30.
 */
export function walkOver(
  solids: readonly Solid[],
  from: Point,
  to: Point,
  feet: number,
  rough: readonly Rough[] = [],
  climb?: Climb,
  swim?: Swim
): { at: Point; used: number; blocked: boolean } {
  const gap = between(from, to)
  const along = (d: number): Point => moveToward(from, to, d).at
  let first = Number.POSITIVE_INFINITY
  const over: { from: number; to: number; height: number }[] = []
  for (const solid of solids) {
    const span = spanThrough(solid, from, to)
    if (!span || onSolid(solid, from)) continue
    if (climbs(solid, climb)) over.push({ from: span[0] * gap, to: span[1] * gap, height: solid.top ?? 0 })
    else first = Math.min(first, span[0] * gap)
  }
  // Water they may not enter is a wall at its edge.
  const wet = swim?.shut && swim.water.length ? openWaterSpans(swim, from, to)[0] : undefined
  if (wet) first = Math.min(first, Math.max(0, wet[0] * gap - BANK))
  const reach = Math.min(gap, first)
  const budget = Math.max(0, feet)
  // Over what stands in the way before the first thing that cannot be climbed, one after another; things that touch
  // or overlap are climbed as one, at the taller's height.
  const climbsOver = over
    .filter((each) => each.from < reach)
    .sort((x, y) => x.from - y.from)
    .reduce<{ from: number; to: number; height: number }[]>((joined, each) => {
      const last = joined[joined.length - 1]
      if (last && each.from <= last.to + 1e-9) {
        last.to = Math.max(last.to, each.to)
        last.height = Math.max(last.height, each.height)
      } else joined.push({ ...each })
      return joined
    }, [])
  let done = 0
  let spent = 0
  for (const each of climbsOver) {
    const went = roughWalk(rough, along(done), along(each.from), each.from - done, budget - spent, swim)
    spent += went.spent
    if (went.walked < each.from - done - 1e-9) return { at: along(done + went.walked), used: spent, blocked: false }
    const cost = climbCost(each.height, Math.min(each.to, gap) - each.from, climb as Climb)
    // Without the feet to get all the way over, they stop at its foot.
    if (spent + cost > budget + 1e-9) return { at: along(each.from), used: spent, blocked: true }
    spent += cost
    done = Math.min(each.to, gap)
  }
  const went = roughWalk(rough, along(done), along(reach), reach - done, budget - spent, swim)
  spent += went.spent
  const walked = done + went.walked
  return { at: along(walked), used: spent, blocked: first < gap && walked >= reach - 1e-9 && spent < feet - 1e-9 }
}

// How far off a solid thing's corner a way round it turns: a foot clear of each face.
const ROUND = 1

// How many deep a way goes round what blocks the way round.
const DEEP = 3

/** The points just off a solid thing's corners that a way round it turns at: four for a box, eight round a pillar. */
const cornersOf = (solid: Solid): Point[] => {
  if (solid.kind === "circle") {
    const r = (solid.radius + ROUND) / Math.cos(Math.PI / 8)
    return Array.from({ length: 8 }, (_, index) => ({ x: solid.x + Math.cos((index * Math.PI) / 4) * r, y: solid.y + Math.sin((index * Math.PI) / 4) * r }))
  }
  const cos = Math.cos(solid.turn)
  const sin = Math.sin(solid.turn)
  return [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ].map(([u, v]) => {
    const across = u * (solid.halfWidth + ROUND)
    const deep = v * (solid.halfDepth + ROUND)
    return { x: solid.x + across * cos + deep * sin, y: solid.y - across * sin + deep * cos }
  })
}

// The solid things of a floor sorted into squares of ground, so a route asks only those near a leg and not every one: the
// river pier has 700, and a way over it tries tens of thousands of legs. Its answers are those of asking them all, in order.
function solidGrid(solids: readonly Solid[]) {
  // Wider than the solid by a hair, so rounding never leaves out one that a leg just touches.
  const HAIR = 1e-6
  const reach = solids.map((solid) => (solid.kind === "circle" ? solid.radius : Math.hypot(solid.halfWidth, solid.halfDepth)) + HAIR)
  let x0 = Number.POSITIVE_INFINITY
  let y0 = Number.POSITIVE_INFINITY
  let x1 = Number.NEGATIVE_INFINITY
  let y1 = Number.NEGATIVE_INFINITY
  solids.forEach((solid, index) => {
    x0 = Math.min(x0, solid.x - reach[index])
    x1 = Math.max(x1, solid.x + reach[index])
    y0 = Math.min(y0, solid.y - reach[index])
    y1 = Math.max(y1, solid.y + reach[index])
  })
  // Squares five feet wide, or wider on a floor too big for 48 of them.
  const side = Math.max(5, (x1 - x0) / 48, (y1 - y0) / 48)
  const wide = solids.length ? Math.floor((x1 - x0) / side) + 1 : 0
  const deep = solids.length ? Math.floor((y1 - y0) / side) + 1 : 0
  const column = (x: number) => Math.max(0, Math.min(wide - 1, Math.floor((x - x0) / side)))
  const row = (y: number) => Math.max(0, Math.min(deep - 1, Math.floor((y - y0) / side)))
  const squares: number[][] = Array.from({ length: wide * deep }, () => [])
  solids.forEach((solid, index) => {
    const r = reach[index]
    for (let j = row(solid.y - r); j <= row(solid.y + r); j++) for (let i = column(solid.x - r); i <= column(solid.x + r); i++) squares[j * wide + i].push(index)
  })
  // The last leg each was asked about, so one that fills several squares is asked once.
  const asked = new Int32Array(solids.length)
  let leg = 0
  return {
    /** Whether a point is on any of them. */
    at: (point: Point): boolean =>
      point.x >= x0 && point.x <= x1 && point.y >= y0 && point.y <= y1 && squares[row(point.y) * wide + column(point.x)].some((index) => inSolid(solids[index], point)),
    /** Those a straight leg comes into, in the floor's order, of the ones `of` takes. One the leg starts on is left out. */
    crossed(a: Point, b: Point, of: (index: number) => boolean, any: boolean) {
      const found: { index: number; solid: Solid; span: readonly [number, number] }[] = []
      const left = Math.min(a.x, b.x)
      const right = Math.max(a.x, b.x)
      const low = Math.min(a.y, b.y)
      const high = Math.max(a.y, b.y)
      if (right < x0 || left > x1 || high < y0 || low > y1) return found
      leg++
      const dx = b.x - a.x
      const dy = b.y - a.y
      const length = Math.hypot(dx, dy)
      for (let i = column(left - HAIR); i <= column(right + HAIR); i++) {
        // The rows the leg passes through in this column of squares.
        let from = low
        let to = high
        if (right - left > HAIR) {
          const one = a.y + (dy * (Math.max(left, x0 + i * side - HAIR) - a.x)) / dx
          const other = a.y + (dy * (Math.min(right, x0 + (i + 1) * side + HAIR) - a.x)) / dx
          from = Math.max(low, Math.min(one, other))
          to = Math.min(high, Math.max(one, other))
        }
        for (let j = row(from - HAIR); j <= row(to + HAIR); j++)
          for (const index of squares[j * wide + i]) {
            if (asked[index] === leg) continue
            asked[index] = leg
            if (!of(index)) continue
            const solid = solids[index]
            const r = reach[index]
            if (solid.x + r < left || solid.x - r > right || solid.y + r < low || solid.y - r > high) continue
            // Farther to the side of the leg than it reaches.
            if (Math.abs(dx * (solid.y - a.y) - dy * (solid.x - a.x)) > r * length) continue
            const span = spanThrough(solid, a, b)
            if (!span || inSolid(solid, a)) continue
            found.push({ index, solid, span })
            if (any) return found
          }
      }
      return found.length > 1 ? found.sort((p, q) => p.index - q.index) : found
    },
  }
}

/**
 * The way from one point to another: straight when nothing solid is between them, else the shortest way round, each
 * leg of it clear. It turns at the floor's doorways and waypoints and just off the corners of its solid things, so a
 * walk goes round a deckhouse by the side deck and not the long way by the bank. The points to walk through, ending at
 * the goal. None when no way is clear. From the bank to the boat's saloon it goes by the gangway and the saloon door.
 */
export function routeThrough(
  floor: Floor,
  from: Point,
  to: Point,
  climb?: Climb,
  swim?: Swim,
  opts?: { maxExpansions?: number; maxCost?: number; everyLeg?: boolean }
): Point[] | undefined {
  // Water that costs nothing to cross is no obstacle. Water they may not enter is a wall, and no way leads through it.
  const water = swim?.water.length && (swim.shut || !swim.speed) ? swim.water : undefined
  const wet = (a: Point, b: Point) => (water && swim ? openWaterSpans(swim, a, b) : [])
  const shut = !!swim?.shut
  if (swim?.shut && parted(swim, from, to)) return undefined
  const barred = (a: Point, b: Point) => shut && wet(a, b).length > 0
  // Straight there when nothing at all stands between. Over something climbed, or through water they swim, the way
  // round may cost less.
  if (!walkOver(floor.solids, from, to, Number.POSITIVE_INFINITY, [], undefined, swim).blocked && !wet(from, to).length) return [to]
  // The shortest path over the points a way may pass through, the one likeliest to lead there first (its way so far and
  // the straight line on), reading a leg only when it is reached. Besides the doorways and waypoints, a way turns just
  // off the corners of a solid thing that stands in a leg it tries: the corners of what blocks the line on to the goal,
  // and of what blocks the way to one of those, a few deep. A corner inside another solid thing is no way through.
  const nodes: Point[] = [from, ...floor.doors.flat(), ...(floor.waypoints ?? []), to]
  const fixed = nodes.length
  const goal = fixed - 1
  const reached: number[] = nodes.map(() => Number.POSITIVE_INFINITY)
  const came: number[] = nodes.map(() => -1)
  const done: boolean[] = nodes.map(() => false)
  // The straight way on from each to the goal, read each time the next one is picked.
  const onto: number[] = nodes.map((node) => between(node, to))
  const cornersAt = new Map<Solid, number[]>()
  const near = solidGrid(floor.solids)
  const climbed = floor.solids.map((solid) => climbs(solid, climb))
  const turnsOf = (solid: Solid): number[] => {
    let found = cornersAt.get(solid)
    if (!found) {
      found = []
      for (const point of cornersOf(solid)) {
        if (near.at(point)) continue
        found.push(nodes.length)
        nodes.push(point)
        onto.push(between(point, to))
        reached.push(Number.POSITIVE_INFINITY)
        came.push(-1)
        done.push(false)
      }
      cornersAt.set(solid, found)
    }
    return found
  }
  // What a leg comes into that is climbed, or that is not, and the stretch of the leg inside each. What the leg starts
  // on does not count. `any` stops at the first, for a leg that only has to be clear.
  const crossed = (over: boolean, a: Point, b: Point, any = false) => near.crossed(a, b, (index) => climbed[index] === over, any)
  const blocking = (a: Point, b: Point) => crossed(false, a, b).map(({ solid }) => solid)
  // What a leg costs: its length, and climbing's extra over what it climbs.
  const costOf = (a: Point, b: Point) => {
    const gap = between(a, b)
    let cost = gap
    // Swimming costs more for each foot in the water, unless that is shut off, and then no leg may cross it.
    if (!shut) for (const [start, end] of wet(a, b)) cost += (end - start) * gap * SWIM_EXTRA
    for (const { solid, span } of crossed(true, a, b)) cost += climbCost(solid.top ?? 0, (span[1] - span[0]) * gap, climb as Climb) - (span[1] - span[0]) * gap
    return cost
  }
  const maxExpansions = opts?.maxExpansions ?? 400
  const maxCost = opts?.maxCost
  reached[0] = 0
  let expansions = 0
  let passedOver = false
  for (;;) {
    let at = -1
    for (let index = 0; index < nodes.length; index++)
      if (!done[index] && reached[index] < Number.POSITIVE_INFINITY && (at < 0 || reached[index] + onto[index] < reached[at] + onto[at])) at = index
    if (at < 0) return undefined
    // A goal dearer than the most to spend counts only when nothing passed over comes before it: that takes every leg.
    if (at === goal && passedOver && maxCost !== undefined && reached[at] > maxCost + 1e-4) return routeThrough(floor, from, to, climb, swim, { ...opts, everyLeg: true })
    if (at === goal) break
    if (maxCost !== undefined && reached[at] + onto[at] > maxCost + 1e-4) return undefined
    if (++expansions > maxExpansions) return undefined
    done[at] = true
    const tried = new Set<number>()
    // What stands on the line on to the goal is gone round: what blocks it, and what it would climb.
    const onward = [...blocking(nodes[at], to), ...crossed(true, nodes[at], to).map(({ solid }) => solid)]
    let next = [...Array.from({ length: fixed - 1 }, (_, index) => index + 1), ...onward.flatMap(turnsOf)]
    for (let depth = 0; depth < DEEP && next.length; depth++) {
      const deeper: number[] = []
      for (const index of next) {
        if (tried.has(index) || done[index]) continue
        tried.add(index)
        // No leg costs less than its length, so one already reached for less, or too far on to matter, needs no reading.
        const least = reached[at] + between(nodes[at], nodes[index])
        if (least >= reached[index]) continue
        // Only a corner has what blocks the way to it gone round in turn, and only a few deep.
        const deepens = index >= fixed && depth < DEEP - 1
        if (!deepens && !opts?.everyLeg && maxCost !== undefined && least + onto[index] > maxCost + 1e-4) {
          passedOver = true
          continue
        }
        const stood = crossed(false, nodes[at], nodes[index], !deepens)
        const far = stood.length ? Number.POSITIVE_INFINITY : reached[at] + costOf(nodes[at], nodes[index])
        if (stood.length) {
          // One reached for less by another way is not gone round to.
          if (deepens && (reached[index] === Number.POSITIVE_INFINITY || reached[at] + costOf(nodes[at], nodes[index]) < reached[index])) deeper.push(...stood.flatMap(({ solid }) => turnsOf(solid)))
        } else if (far < reached[index]) {
          if (barred(nodes[at], nodes[index])) continue
          reached[index] = far
          came[index] = at
        }
      }
      next = deeper
    }
  }
  const found: Point[] = []
  for (let at = goal; at > 0; at = came[at]) found.unshift(nodes[at])
  // Drawn tight: a turn the walk can cut straight past, nothing solid between, is left out.
  const way: Point[] = []
  let last = from
  for (let index = 0; index < found.length; index++) {
    const after = found[index + 1]
    if (after && !blocking(last, after).length && !barred(last, after) && costOf(last, after) <= costOf(last, found[index]) + costOf(found[index], after) + 1e-6) continue
    way.push(found[index])
    last = found[index]
  }
  return way
}

/**
 * Where one walking to a point comes to stand: the point itself while no one is on it, else the nearest clear spot
 * around it on the walker's side, a space away from everyone and on nothing solid.
 */
export function standingRoom(solids: readonly Solid[], others: readonly Point[], walker: Point, to: Point, gap = BASE_REACH): Point {
  const free = (point: Point) => others.every((other) => between(other, point) >= gap - 1e-6)
  if (free(to)) return to
  for (const radius of [gap, gap * 2, gap * 3]) {
    const ring = Array.from({ length: 12 }, (_, index) => ({ x: to.x + Math.sin((index * Math.PI) / 6) * radius, y: to.y + Math.cos((index * Math.PI) / 6) * radius })).filter(
      (point) => free(point) && !solidAt(solids, point) && !walkOver(solids, to, point, Number.POSITIVE_INFINITY).blocked
    )
    if (ring.length) return ring.reduce((a, b) => (between(a, walker) <= between(b, walker) ? a : b))
  }
  return to
}

/** Another creature in a walker's way: where it stands, its size, whether it is the walker's ally, and whether it is Incapacitated. */
export type Crowd = { at: Point; size?: Size; ally: boolean; incapacitated: boolean }

/** The walker, as moving around other creatures reads them: their size, and whether they have Halfling Nimbleness. */
export type Walker = { size?: Size; nimble?: boolean }

const SIZES: readonly Size[] = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"]

/**
 * Whether a walker may pass through another creature's space during a move (SRD 5.2.1, Moving around Other Creatures):
 * that of an ally, of a creature that is Incapacitated, of a Tiny one, or of one two sizes larger or smaller. A
 * Halfling's Nimbleness adds one a size larger. Any other creature bars the way: a Medium walker may not pass a Medium
 * or Large foe, nor a Small one, but may pass a Huge one.
 */
export function mayPassThrough(walker: Walker, other: Crowd): boolean {
  if (other.ally || other.incapacitated || other.size === "Tiny") return true
  const apart = SIZES.indexOf(other.size ?? "Medium") - SIZES.indexOf(walker.size ?? "Medium")
  return Math.abs(apart) >= 2 || (!!walker.nimble && apart === 1)
}

// A creature's space as a round solid thing on the floor, the whole of it.
const spaceSolid = (other: Crowd): Solid => ({ kind: "circle", x: other.at.x, y: other.at.y, radius: spaceOf(other.size) / 2 })

/**
 * The creatures that bar a walker's way, as solid things to route round, and the ground their spaces make of the rest
 * they may pass through: Difficult Terrain unless the creature is Tiny or an ally (SRD 5.2.1, Moving around Other
 * Creatures). A Medium walker with a Medium foe in a 5-foot doorway has no way through, and one with a Huge foe in it
 * walks through at double cost.
 */
export function crowdGround(walker: Walker, crowd: readonly Crowd[]): { solids: Solid[]; rough: Rough[] } {
  const solids: Solid[] = []
  const rough: Rough[] = []
  for (const other of crowd) {
    if (!mayPassThrough(walker, other)) solids.push(spaceSolid(other))
    else if (!other.ally && other.size !== "Tiny") rough.push({ shape: spaceSolid(other), cost: 2 })
  }
  return { solids, rough }
}

/**
 * A character's walk over a floor: toward a goal by the way `routeThrough` finds, as far as the feet given, stopping
 * at the first solid thing when no way is clear. `stopShort` halts that many feet short of the goal, for closing with
 * a creature, and `others` are the points where the rest stand, so the walker ends beside them and not on them. Ground
 * that costs more to cross (`rough`: Difficult Terrain) spends more of the feet given, and one who climbs (`climb`)
 * goes over low things at climbing's cost where that is the shorter way. Gives where they end, the feet
 * used, and the points walked through.
 *
 * The floor's water (`Floor.water`) is not walked into: a walk stops at its edge, and a way round goes by what is dry.
 * One that sets out in water, or is bound for a goal in water (`swim.into`), swims instead, each foot costing
 * `SWIM_EXTRA` more unless they have a Swim Speed (`swim.speed`). Backing straight away from a fight on the Mordava's
 * bank stops at the water, and a walk to someone in the river swims out to them.
 *
 * Other creatures (`crowd`, each but the one closed with) are met as the SRD has it (`crowdGround`): a foe of near size
 * bars the way and is gone round, or the walk stops short of it where no way round is clear, as at a doorway. A
 * creature the walker may pass through but is not an ally or Tiny is Difficult Terrain.
 */
export function walk(
  floor: Floor,
  from: Point,
  to: Point,
  feet: number,
  options: {
    stopShort?: number
    others?: readonly Point[]
    rough?: readonly Rough[]
    climb?: Climb
    swim?: { speed?: boolean; into?: boolean; frozen?: readonly Solid[] }
    walker?: Walker
    crowd?: readonly Crowd[]
    /** Ground this walker may not enter, and that hides nothing: what they fear to go near (./dread). */
    barred?: readonly Solid[]
  } = {}
): { at: Point; used: number; path: Point[] } {
  const ground = crowdGround(options.walker ?? {}, options.crowd ?? [])
  const rougher = [...(options.rough ?? []), ...ground.rough]
  // The floor as the walker meets it, with the creatures that bar the way as solid things. Where they stand clear of one is read on the plain floor.
  const plain = floor
  const barred = [...ground.solids, ...(options.barred ?? [])]
  if (barred.length) floor = { ...floor, solids: [...floor.solids, ...barred] }
  const short = options.stopShort ?? 0
  const gap = between(from, to)
  const others = options.others ?? []
  const climb = options.climb
  const water = floor.water?.length ? floor.water : undefined
  const frozen = options.swim?.frozen?.length ? options.swim.frozen : undefined
  const onIce = (point: Point) => Boolean(frozen?.some((shape) => inSolid(shape, point)))
  const wading: Swim | undefined = water
    ? { water, shut: !(options.swim?.into || (inWater(water, from) && !onIce(from))), speed: options.swim?.speed, ...(frozen ? { frozen } : {}) }
    : undefined
  const clear = (a: Point, b: Point) =>
    !walkOver(plain.solids, a, b, Number.POSITIVE_INFINITY, [], climb ? { ...climb, height: Math.min(climb.height, 3) } : undefined).blocked
  const length = (way: readonly Point[]) => way.reduce((sum, point, index) => sum + between(index ? way[index - 1] : from, point), 0)
  // Already within the distance asked, with nothing solid between: no step is taken.
  if (short && gap <= short && clear(from, to)) return { at: { ...from }, used: 0, path: [] }
  // Closing with a creature ends at a spot that far from them with a clear line to them, on nothing solid and on no
  // one: the straight approach where it will do, else the spot round them that is the shortest way to reach. One who
  // stands behind a wall is closed with from their own side of it.
  let goal = standingRoom(floor.solids, others, from, to)
  let way = routeThrough(floor, from, goal, climb, wading)
  if (short) {
    const free = (point: Point) => !solidAt(floor.solids, point) && !(wading?.shut && inWater(water, point) && !onIce(point)) && clear(point, to) && others.every((other) => between(other, to) < 1e-6 || between(other, point) >= BASE_REACH - 1e-6)
    // Rotate the direct approach at its elevation so every alternative is also in reach in 3D.
    const direct = moveToward(to, from, short).at
    const radius = Math.hypot(direct.x - to.x, direct.y - to.y)
    const spots = [
      direct,
      ...Array.from({ length: 12 }, (_, index) => ({ ...direct, x: to.x + Math.sin((index * Math.PI) / 6) * radius, y: to.y + Math.cos((index * Math.PI) / 6) * radius })),
    ].filter(free)
    const ways = spots.flatMap((spot) => {
      const found = routeThrough(floor, from, spot, climb, wading)
      return found ? [{ spot, found }] : []
    })
    const best = ways.sort((a, b) => length(a.found) - length(b.found))[0]
    goal = best?.spot ?? moveToward(to, from, short).at
    way = best?.found
  }
  let at = { ...from }
  let left = Math.max(0, feet)
  const path: Point[] = []
  for (const point of way ?? [goal]) {
    const leg = walkOver(floor.solids, at, point, left, rougher, climb, wading)
    if (leg.used > 0) path.push(leg.at)
    left -= leg.used
    at = leg.at
    if (leg.blocked || between(at, point) > 1e-6) break
  }
  return { at, used: Math.max(0, feet) - left, path }
}

// Where sight is read from, as shares of a space's width across it: the centre first, then its sides.
const SIGHT_FROM_ATTACKER = [0, -0.4, 0.4] as const
const SIGHT_ON_TARGET = [0, -0.4, -0.2, 0.2, 0.4] as const

/** How much of a target something hides: none, half, three-quarters, or all of it. */
export type Cover = "none" | "half" | "three-quarters" | "total"
const COVER_ORDER: readonly Cover[] = ["none", "half", "three-quarters", "total"]

/** The greater of two covers: cover does not stack, and only the most protective counts. */
export const greaterCover = (a: Cover, b: Cover): Cover => (COVER_ORDER.indexOf(a) >= COVER_ORDER.indexOf(b) ? a : b)

/** What cover adds to Armor Class and to Dexterity saving throws: 2 for half, 5 for three-quarters. Total cover is not a bonus: the target cannot be aimed at. */
export const coverBonus = (cover: Cover): number => (cover === "half" ? 2 : cover === "three-quarters" ? 5 : 0)

// How tall a creature of a size stands, in feet, for judging how much of it a solid thing hides. The SRD gives no table: these are ours.
const HEIGHT: Record<Size, number> = { Tiny: 2, Small: 3.5, Medium: 6, Large: 10, Huge: 16, Gargantuan: 24 }

/** How tall a creature of a size stands, in feet: a Medium one 6. */
export const heightOf = (size: Size = "Medium"): number => HEIGHT[size]

/**
 * Whether a solid wall or waist-high cabin sill (`top > 3` ft or full height) stands between `a` and `b`
 * where neither point rests on that solid. Used to keep melee Opportunity Attacks from striking through walls or window frames.
 */
export function solidWallBetween(solids: readonly Solid[], a: Point, b: Point): boolean {
  return solids.some((solid) => (solid.top === undefined || solid.top > 3) && !onSolid(solid, a) && !onSolid(solid, b) && entersAt(solid, a, b) !== undefined)
}

/**
 * The cover a target has from an attacker: how much of the target the solid things between them hide. Sight is read
 * along lines from across the attacker's space to across the target's, and the attacker takes the point that sees
 * the most. A thing as tall as the target, or to the ceiling, hides what lies behind it on a line: one that hides
 * every line is total cover, most of them three-quarters, some of them half. So one seen through an open window, or
 * round a post, has cover and not total cover. A lower thing covers by its height against the target's, read on the
 * line between their centres: three-quarters of it or more is three-quarters cover, half or more is half cover. A low
 * thing counts only when it is nearer the target than the attacker: one shoots over the crate one stands at, and not
 * over the crate the target crouches behind. Another creature on the line is half cover. A 4-foot crate in front of a
 * 6-foot target is 4 ÷ 6 of it: half cover. The solid things the two stand on themselves are not read. An area's
 * effect spreads from a point (`from: "point"`), so it is read from that point alone and does not see round a corner.
 */
export function coverBetween(
  solids: readonly Solid[],
  attacker: Placed,
  target: Placed,
  others: readonly Placed[] = [],
  from: "space" | "point" = "space",
  levels?: readonly FloorLevel[]
): Cover {
  const gap = between(attacker.at, target.at)
  if (gap === 0) return "none"
  const az = heightAt(attacker.at)
  const tz = heightAt(target.at)
  const attackerEyeZ = az + HEIGHT[attacker.size ?? "Medium"] * 0.85
  const targetMidZ = tz + HEIGHT[target.size ?? "Medium"] * 0.5
  // 3D floor-slab occlusion: if a solid FloorLevel lies vertically between attacker and target and intersects the 3D ray, it grants Total Cover.
  if (levels?.length && Math.abs(attackerEyeZ - targetMidZ) > 0.5) {
    for (const lvl of levels) {
      const minZ = Math.min(attackerEyeZ, targetMidZ)
      const maxZ = Math.max(attackerEyeZ, targetMidZ)
      if (lvl.z > minZ + 0.2 && lvl.z < maxZ - 0.2) {
        const t = (lvl.z - attackerEyeZ) / (targetMidZ - attackerEyeZ)
        const hit: Point = { x: attacker.at.x + (target.at.x - attacker.at.x) * t, y: attacker.at.y + (target.at.y - attacker.at.y) * t }
        if (pointInPolygon(lvl.polygon, hit)) return "total"
      }
    }
  }
  const height = HEIGHT[target.size ?? "Medium"]
  const standing = solids.filter((solid) => !onSolid(solid, attacker.at) && !onSolid(solid, target.at))
  // A solid with a finite `top` only blocks a 3D line of sight if its top exceeds the interpolated sightline height at entry.
  const lineZAt = (t: number) => attackerEyeZ + (targetMidZ - attackerEyeZ) * t
  const tall = (solid: Solid) => solid.top === undefined || solid.top >= tz + height
  const walls = standing.filter(tall)
  // Points across each space, square to the line between them. A point inside something solid is not one sight
  // passes through, so a target against a wall beside the line is not hidden by it.
  const gap2d = between2D(attacker.at, target.at)
  const side = gap2d > 1e-6 ? { x: -(target.at.y - attacker.at.y) / gap2d, y: (target.at.x - attacker.at.x) / gap2d } : { x: 1, y: 0 }
  const across = (one: Placed, shares: readonly number[]) =>
    shares.map((share) => ({ x: one.at.x + side.x * spaceOf(one.size) * share, y: one.at.y + side.y * spaceOf(one.size) * share, ...(one.at.z !== undefined ? { z: one.at.z } : {}) })).filter((point, index) => index === 0 || !solidAt(walls, point))
  const sights = across(target, SIGHT_ON_TARGET)
  const hidden = Math.min(
    ...(from === "point" ? [attacker.at] : across(attacker, SIGHT_FROM_ATTACKER)).map((eye) =>
      sights.filter((to) =>
        walls.some((wall) => {
          const t = entersAt(wall, eye, to)
          if (t === undefined) return false
          return wall.top === undefined || wall.top >= lineZAt(t)
        })
      ).length
    )
  )
  if (hidden === sights.length) return "total"
  let cover: Cover = hidden === 0 ? "none" : hidden / sights.length > 0.5 ? "three-quarters" : "half"
  for (const solid of standing) {
    if (tall(solid)) continue
    const enter = entersAt(solid, attacker.at, target.at)
    if (enter === undefined || enter * gap < gap / 2) continue
    if (solid.top !== undefined && lineZAt(enter) > solid.top + 0.5) continue
    const share = Math.max(0, (solid.top ?? 0) - tz) / height
    cover = greaterCover(cover, share >= 0.75 ? "three-quarters" : share >= 0.5 ? "half" : "none")
  }
  const blocking = others.some((other) => {
    const nearest = nearestOnSegment(attacker.at, target.at, other.at)
    return between(nearest, other.at) < spaceOf(other.size) / 2 && between(nearest, attacker.at) > 1e-6 && between(nearest, target.at) > 1e-6
  })
  return blocking ? greaterCover(cover, "half") : cover
}
