import { BASE_REACH, between2D, edgeGap, type Floor, type FloorLevel, heightAt, inWater, levelAt, type Point, type Solid, solidAt, solidWallBetween, spanThrough, standingRoom } from "./space"

/**
 * Where someone comes to stand. The story says what they go to and how they stand to it. This finds the spot: on open
 * dry floor, with room for a body, on the right side of the wall, and on no one's feet. The game master never gives
 * a spot, and nothing else in the game should work one out for itself.
 */

/**
 * How one stands to what they go to: next to it, on its far side, in its doorway, in the way to it, between it and
 * another, or level with it on their own side of what lies between, as on the bank across from a boat's middle window.
 */
export const STANCES = ["beside", "behind", "doorway", "blocking", "between", "abreast"] as const
export type Stance = (typeof STANCES)[number]

// The grid the floor is read on, in feet, and how far from a target a spot may be.
const STEP = 1
const REACH = 14
// Half a body's width with a little air, in feet: how near anything solid one stands.
const BODY = 1
// How far from a thing's edge one may stand and still look into it or use it.
const ARM = 2
// How close two may stand where there is no room for a space each, as in a doorway.
const CLOSE = 3.5
/** How near two may be, in feet, before one stands on the other's feet. */
export const ON_TOP = 2
// Half the width a doorway is taken to be, and how far off a door still belongs to what is named.
const DOOR = 3
const DOOR_NEAR = 15

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const doorBoard = ([inside, outside]: readonly [Point, Point]): Solid => {
  const mid = middle(inside, outside)
  return { kind: "rect", x: mid.x, y: mid.y, halfWidth: DOOR, halfDepth: 0.1, turn: Math.atan2(outside.x - inside.x, outside.y - inside.y) }
}
const halfOf = (solid: Solid) => (solid.kind === "circle" ? solid.radius : Math.hypot(solid.halfWidth, solid.halfDepth))

type Ground = Pick<Floor, "solids" | "doors" | "water" | "drops" | "levels">

/** Whether one can stand at a point: on dry floor, on nothing solid, and in no open drop. One raised off the ground stands on what is under them. */
export const standable = (floor: Pick<Floor, "solids" | "water" | "drops">, at: Point): boolean =>
  heightAt(at) > 0 || (!solidAt(floor.solids, at) && !inWater(floor.water, at) && !floor.drops?.some((drop) => !drop.water && drop.feet > 0 && !!solidAt([drop.shape], at)))

/** The upper floor one stands on, as a gallery or the head of a stair. None on the ground, on a crate, or in the air. */
export const levelUnder = (floor: Pick<Floor, "levels">, at: Point): FloorLevel | undefined => {
  const level = heightAt(at) > 0 ? levelAt(floor.levels, at) : undefined
  return level && Math.abs(level.z - heightAt(at)) < 1 ? level : undefined
}

/**
 * The nearest clear spot to a point on an upper floor: on that same floor, a body's width in from its edge, and on no
 * one's feet. None where there is no room, or the point is on no upper floor.
 *
 * Three heroes climb the mansion's stair one after another. Each steps off its head to make way for the next.
 */
export function levelSpot(floor: Ground, to: Point, others: readonly Point[]): Point | undefined {
  const level = levelUnder(floor, to)
  if (!level) return undefined
  // What stands up past this floor. The stair that ends at it does not.
  const tall = floor.solids.filter((solid) => !solid.illusory && (solid.top === undefined || solid.top > level.z + 0.5))
  const on = (point: Point) => levelUnder(floor, point)?.id === level.id
  const span = Math.ceil(REACH / STEP)
  const spots: Point[] = []
  for (let i = -span; i <= span; i++) {
    for (let j = -span; j <= span; j++) {
      const point = { x: to.x + i * STEP, y: to.y + j * STEP, z: level.z }
      if (between2D(point, to) > REACH || tall.some((solid) => edgeGap(solid, point) < BODY || !!spanThrough(solid, to, point))) continue
      if ([[BODY, 0], [-BODY, 0], [0, BODY], [0, -BODY]].every(([x, y]) => on({ ...point, x: point.x + x, y: point.y + y }))) spots.push(point)
    }
  }
  spots.sort((a, b) => between2D(a, to) - between2D(b, to))
  for (const gap of [BASE_REACH, CLOSE]) {
    const spot = spots.find((point) => clearOf(others, tall, point, gap))
    if (spot) return { ...rounded(spot), z: to.z }
  }
  return undefined
}

/**
 * The open floor round a point that one there could walk without going through a door, over anything solid, or into
 * water, as far as `reach`. A point on something solid is read from the open floor all round that thing, on the sides
 * no wall cuts off from it. One in a doorway is read as on both sides of it.
 */
export function floorAround(floor: Ground, at: Point, reach = REACH): { cells: Point[]; holds: (point: Point) => boolean; near: Solid[] } {
  const near = floor.solids.filter((solid) => between2D(solid, at) - halfOf(solid) <= reach + BODY)
  const shut = floor.doors.filter(([inside, outside]) => {
    const mid = middle(inside, outside)
    return between2D(mid, at) > DOOR && between2D(mid, at) <= reach + DOOR
  })
  const walls = [...near, ...shut.map(doorBoard)]
  const local = { solids: walls, water: floor.water, drops: floor.drops }
  const open = (point: Point) => between2D(point, at) <= reach && standable(local, point)
  const on = near.filter((solid) => !!solidAt([solid], at))
  const cells = new Map<string, Point>()
  const key = (i: number, j: number) => `${i},${j}`
  const queue: [number, number][] = []
  const add = (i: number, j: number, point: Point) => {
    cells.set(key(i, j), point)
    queue.push([i, j])
  }
  const cell = (i: number, j: number): Point => ({ x: at.x + i * STEP, y: at.y + j * STEP })
  // One up on a crate is read as the crate is.
  const foot = { x: at.x, y: at.y }
  if (open(foot)) add(0, 0, foot)
  else {
    // The nearest open floor in each direction from the thing, where nothing tall stands between the two.
    const rest = walls.filter((solid) => !on.includes(solid))
    const span = Math.ceil(reach / STEP)
    const rays = Array.from({ length: 16 }, (_, index) => (index * Math.PI) / 8)
    for (const ray of rays) {
      for (let far = 1; far <= span; far++) {
        const [i, j] = [Math.round(Math.sin(ray) * far), Math.round(Math.cos(ray) * far)]
        const point = cell(i, j)
        if (!open(point)) continue
        if (!cells.has(key(i, j)) && !solidWallBetween(rest, at, point)) add(i, j, point)
        break
      }
    }
  }
  while (queue.length) {
    const [i, j] = queue.pop() as [number, number]
    const here = cells.get(key(i, j)) as Point
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (cells.has(key(i + di, j + dj))) continue
      const next = cell(i + di, j + dj)
      if (!open(next) || walls.some((solid) => !!spanThrough(solid, here, next))) continue
      add(i + di, j + dj, next)
    }
  }
  return { cells: [...cells.values()], holds: (point) => cells.has(key(Math.round((point.x - at.x) / STEP), Math.round((point.y - at.y) / STEP))), near }
}

/** Whether two stand in the same space: one could walk to the other through no door and round nothing far. */
export function sameSpace(floor: Ground, a: Point, b: Point, reach = 30): boolean {
  if (Math.abs(heightAt(a) - heightAt(b)) >= BASE_REACH) return false
  if (between2D(a, b) > reach) return false
  const level = levelUnder(floor, a)
  if (level) return levelUnder(floor, b)?.id === level.id
  return floorAround(floor, a, reach).holds(b)
}

/**
 * The nearest point to one that leaves a body's width clear of anything solid, a step or two off, for one who came there
 * by no walk. The point itself where it has the room, or where nothing near it does.
 *
 * Malakor teleports to a pillar's face and stands half inside it. He belongs a foot out from it.
 */
export function bodyRoom(solids: readonly Solid[], at: Point, fits: (point: Point) => boolean): Point {
  const real = solids.filter((solid) => !solid.illusory)
  const clear = (point: Point) => real.every((solid) => edgeGap(solid, point) >= BODY)
  if (heightAt(at) > 0 || clear(at)) return at
  for (let far = 0.5; far <= 3; far += 0.5) {
    for (let turn = 0; turn < 16; turn++) {
      const point = { x: at.x + Math.sin((turn * Math.PI) / 8) * far, y: at.y + Math.cos((turn * Math.PI) / 8) * far }
      if (clear(point) && fits(point) && !solidWallBetween(real, at, point)) return point
    }
  }
  return at
}

// Whether a spot is clear of everyone. One with a wall between needs no more room than the wall gives.
const clearOf = (others: readonly Point[], solids: readonly Solid[], point: Point, gap: number): boolean =>
  others.every((other) => {
    const far = between2D(other, point)
    return far >= gap - 1e-6 || Math.abs(heightAt(other) - heightAt(point)) >= BASE_REACH || (far >= ON_TOP && solidWallBetween(solids, other, point))
  })

/**
 * The spot one comes to stand at, going to `to`. With no stance it is the point itself where one can stand there and
 * no one does, and else the nearest spot to it. On something solid, as a crate's own mark is, it is beside that thing,
 * at arm's length, on the walker's side.
 *
 * `creature` says `to` is someone, and they are given their space. `other` is who the stance is taken against: one
 * stands `behind` a crate from the guard, and `between` the door and the guard. None when there is no room.
 *
 * Lyra in the tug's cabin, asked to the crate: a step short of it, on the open boards she came by.
 */
export function standSpot(args: {
  floor: Ground
  to: Point
  walker: Point
  others?: readonly Point[]
  stance?: Stance
  other?: Point
  creature?: boolean
}): Point | undefined {
  const { to, walker, stance } = args
  if (heightAt(to) > 0) {
    const taken = [...(args.others ?? []), ...(args.creature ? [to] : [])]
    return clearOf(taken, args.floor.solids, to, CLOSE) ? to : (levelSpot(args.floor, to, taken) ?? to)
  }
  // An open hatch or a pit is stood beside, as a low thing is.
  const pits = (args.floor.drops ?? []).filter((drop) => !drop.water && drop.feet > 0).map((drop): Solid => ({ ...drop.shape, top: 1 }))
  const floor: Ground = pits.length ? { ...args.floor, solids: [...args.floor.solids, ...pits] } : args.floor
  const others = [...(args.others ?? []), ...(args.creature ? [to] : [])]
  const ahead = stance === "doorway" || stance === "blocking" ? doorOf(floor, to, walker) : undefined
  if (ahead) {
    const spots = [ahead.mid, ...(between2D(ahead.inside, walker) <= between2D(ahead.outside, walker) ? [ahead.inside, ahead.outside] : [ahead.outside, ahead.inside])]
    const spot = spots.find((point) => standable(floor, point) && clearOf(others, floor.solids, point, CLOSE))
    if (spot) return rounded(spot)
  }
  if (stance === "abreast") {
    // The nearest they can get on foot to it, through no door and over nothing.
    const { cells, near } = floorAround(floor, walker, Math.min(60, between2D(to, walker) + BASE_REACH))
    const spots = cells
      .filter((point) => near.every((solid) => solid.illusory || edgeGap(solid, point) >= BODY))
      .map((point) => ({ point, cost: between2D(point, to) + between2D(point, walker) * 0.05 }))
      .sort((a, b) => a.cost - b.cost)
    const spot = spots.find(({ point }) => clearOf(others, near, point, CLOSE))
    return spot && rounded(spot.point)
  }
  const other = args.other
  if ((stance === "between" || stance === "blocking") && other) {
    const far = between2D(to, other)
    // In the way of one who comes for it, near what is kept from them, and else midway.
    const share = stance === "blocking" ? Math.min(0.5, BASE_REACH / Math.max(far, 1e-6)) : 0.5
    return nearest({ floor, to: { x: to.x + (other.x - to.x) * share, y: to.y + (other.y - to.y) * share }, walker, others, cost: () => 0 })
  }
  const things = floor.solids.filter((solid) => !!solidAt([solid], to))
  if (!stance && !args.creature && standable(floor, to) && clearOf(others, floor.solids, to, CLOSE)) return to
  const from = other ?? walker
  const away = { x: to.x - from.x, y: to.y - from.y }
  const line = Math.hypot(away.x, away.y)
  return nearest({
    floor,
    to,
    walker,
    others,
    ...(things.length ? { things } : {}),
    cost: (point) => {
      if (stance !== "behind" || line < 1e-6) return 0
      const off = Math.hypot(point.x - to.x, point.y - to.y)
      return off < 1e-6 ? 0 : (1 - ((point.x - to.x) * away.x + (point.y - to.y) * away.y) / (off * line)) * 12
    },
  })
}

/** A spot beside someone, off everyone else's: where a creature called to them comes, or a hero there is no spot for. */
export const besideOne = (floor: Ground, by: Point, taken: readonly Point[]): Point =>
  standSpot({ floor, to: by, walker: by, others: taken, creature: true }) ?? standingRoom(floor.solids, taken, by, by)

// The best of the open spots round a point: at arm's length from a thing, or as near the point as others leave room
// for, on the walker's side when two will do.
function nearest(args: {
  floor: Ground
  to: Point
  walker: Point
  others: readonly Point[]
  things?: readonly Solid[]
  cost: (point: Point) => number
}): Point | undefined {
  const { to, walker, others, things } = args
  const reach = REACH + (things ? Math.max(...things.map((thing) => between2D(thing, to) + halfOf(thing))) : 0)
  const { cells, near } = floorAround(args.floor, to, reach)
  const scored = cells
    .filter((point) => near.every((solid) => solid.illusory || edgeGap(solid, point) >= BODY))
    .map((point) => ({ point, cost: (things ? Math.max(0, Math.min(...things.map((thing) => edgeGap(thing, point))) - ARM) * 3 : between2D(point, to)) + between2D(point, walker) * 0.15 + args.cost(point) }))
    .sort((a, b) => a.cost - b.cost)
  for (const gap of [BASE_REACH, CLOSE]) {
    const spot = scored.find(({ point }) => clearOf(others, near, point, gap))
    if (spot) return rounded(spot.point)
  }
  return undefined
}

// The doorway a thing named is at, the nearest to it.
function doorOf(floor: Ground, to: Point, walker: Point): { mid: Point; inside: Point; outside: Point } | undefined {
  const doors = floor.doors
    .map(([inside, outside]) => ({ mid: middle(inside, outside), inside, outside }))
    .filter((door) => between2D(door.mid, to) <= DOOR_NEAR)
    .sort((a, b) => between2D(a.mid, to) + between2D(a.mid, walker) * 0.05 - between2D(b.mid, to) - between2D(b.mid, walker) * 0.05)
  return doors[0]
}

const rounded = (point: Point): Point => ({ x: Math.round(point.x * 100) / 100 + 0, y: Math.round(point.y * 100) / 100 + 0 })
