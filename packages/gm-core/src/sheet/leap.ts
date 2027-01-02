import type { Size } from "@d20/srd"
import type { JumpDistances } from "./jump"
import { between2D, type Climb, edgeGap, type Floor, heightAt, inWater, type Point, type Rough, solidAt, type Solid, spanThrough, surfaceElevationAt, walk, waterSpans } from "./space"
import { ON_TOP, sameSpace, standable, standSpot } from "./stand-spot"
import type { TraversalLink } from "./traversal-types"

/**
 * A jump to a spot, as a player asks for one: "I jump onto the boat", "I leap in at the middle window". Someone who
 * jumps walks to where they take off, runs up when the gap needs it, and leaps. This finds the take-off that costs
 * least, and says what the whole of it costs, where it lands and what must be rolled.
 *
 * SRD 5.2.1, Jumping: a Long Jump clears as many feet as the jumper's Strength score after 10 feet on foot, half that
 * from standing, and each foot jumped costs a foot of movement. A High Jump rises 3 feet and the Strength modifier, half
 * that from standing, and the jumper reaches half their height again above their head. So:
 *
 * - The feet of a run-up not yet walked are paid for with a few steps back.
 * - A rail, a crate or a ledge higher than the High Jump, and within that reach, is caught hold of and climbed: the rest
 *   of its height at climbing's cost.
 * - Strength (Athletics) lets one "jump farther than normal": up to `STRETCH` feet more, at DC 10. Failing, they come
 *   down short, in the water when that is what they were crossing.
 * - An open window is a place to land. The gap is measured to its sill, and the jumper lands inside.
 *
 * Poppen on the bank of the Mordava, 9 feet from the sill of the tug's third port window: he runs up 10 feet, leaps the
 * river and the rail, and is in the cabin.
 */

/** How many feet past their own Long Jump a check lets one leap. */
export const STRETCH = 5
export const STRETCH_DC = 10
/** How many feet of walking round a leap must save before one who did not ask to jump makes it all the same. */
export const LONG_WAY = 30
const RUN_UP = 10
const SPELL_COST = 10
/** Feet of movement no turn has: outside a fight no one counts them, and a move is given this many. */
const UNCOUNTED = 250
// How square on to a window one must come to go through it: the cosine of 45 degrees.
const SQUARE_ON = 0.7
// How far from the edge of anything solid one takes off, in feet.
const TOE = 0.5
// How many ways to a take-off are walked out before the best so far is taken.
const TRIES = 24
// More feet than any walk to a take-off.
const FAR = 1e4

export type LeapGround = {
  floor: Floor
  /** Every solid thing, with the creatures and guards that bar the way. */
  solids: readonly Solid[]
  rough: readonly Rough[]
  climb: Climb
  /** Where the others stand. */
  standing: readonly Point[]
  swims?: boolean
  frozen?: readonly Solid[]
}

export type Leap = {
  /** Whether the feet there are, with a check where one is needed, are enough. */
  ok: boolean
  /** Whether it can be done with the feet of a Dash. */
  needsDash?: true
  from: Point
  /** The points walked through to the take-off, the take-off last. Empty for one who leaps from where they stand. */
  walked: Point[]
  takeoff: Point
  landing: Point
  /** The floor just inside the window, when they take a step on from it to `landing`. */
  inside?: Point
  /** All the movement it costs. */
  cost: number
  walkCost: number
  /** Feet from the take-off to the landing, or to the sill of the window. */
  across: number
  running: boolean
  /** Where they come down when the check for a farther jump fails. */
  short?: Point
  /** The Jump spell's one leap a turn is spent on it. */
  spell?: true
  /** The highest they rise, in feet, for the stage. */
  peak: number
  /** Feet they come down below where they took off, 10 or more. */
  falls?: number
  link?: TraversalLink
  /** A window that takes all the movement there is. */
  takesAll?: true
}

export type NoLeap = { ok: false; reason: string }

const ground = (point: Point): Point => ({ x: point.x, y: point.y })
const raised = (point: Point, z: number): Point => (z > 0 ? { x: point.x, y: point.y, z } : ground(point))
const feetOf = (value: number): string => `${Math.round(value)} ft`

/** The window a spot is at, when a jump at it means through it: the opening itself, or the floor just inside or outside. */
export function windowAt(links: readonly TraversalLink[], at: Point, near = 1.5): TraversalLink | undefined {
  return links
    .filter((link) => link.kind === "window" && link.methods.includes("jump") && (link.state === "open" || link.state === "broken"))
    .map((link) => ({ link, far: between2D(at, { x: (link.from.x + link.to.x) / 2, y: (link.from.y + link.to.y) / 2 }) }))
    .filter((entry) => entry.far <= near)
    .sort((a, b) => a.far - b.far)[0]?.link
}

/**
 * The leap from where one stands to a spot, or through a window, for the least movement. `budget` is the movement they
 * have, and `dash` what a Dash would add. `ranUp` is the feet already moved this turn, which are run-up enough.
 */
export function leapTo(args: {
  ground: LeapGround
  from: Point
  to: Point
  /** The window to go in at, or out by. */
  link?: TraversalLink
  jumps: JumpDistances
  size?: Size
  budget: number
  dash?: number
  ranUp?: number
  /** Said to be from standing: no run-up is taken. */
  standing?: boolean
}): Leap | NoLeap {
  const { from, jumps, link, budget } = args
  const { floor, solids, climb } = args.ground
  const wet = (point: Point) => heightAt(point) <= 0 && inWater(floor.water, point) && !args.ground.frozen?.some((ice) => !!solidAt([ice], point))
  const haul = climb.speed ? 1 : 2
  const most = Math.max(args.standing ? jumps.longStanding : jumps.longRunning, jumps.jumpSpellFeet)
  if (most <= 0) return { ok: false, reason: "They cannot jump." }

  // Which way they go through the window: to the side they are bound for, or, when only the window is named, out of it
  // for one who is in the room and in at it for anyone else. A window's `from` is outside.
  const side = link ? between2D(args.to, link.to) - between2D(args.to, link.from) : 0
  const out = link && (Math.abs(side) > 1 ? side > 0 : sameSpace(floor, from, link.to, between2D(from, link.to) + 5))
  const inward = link && (out ? [link.to, link.from] : [link.from, link.to])
  const [near, far] = inward ?? []
  const sill = near && far ? { x: (near.x + far.x) / 2, y: (near.y + far.y) / 2 } : undefined
  const aim = sill ?? args.to
  const top = sill ? undefined : solidAt(floor.solids, ground(args.to))?.top
  const perch = top !== undefined && heightAt(args.to) < top + 0.5
  const level = sill ? heightAt(far) : perch ? top : heightAt(args.to) || surfaceElevationAt(floor, args.to)
  const landing = landingAt()
  if (!landing) return { ok: false, reason: "There is no room to land there." }
  if (between2D(from, landing) < 1 && Math.abs(heightAt(from) - heightAt(landing)) < 1) return { ok: false, reason: "They stand there already." }

  const obstacles = solids.filter((solid) => !solid.illusory && between2D(solid, aim) <= most + STRETCH + reachOf(solid))
  // Everything between the take-off and the landing: how high they must get, or none where a wall stands.
  const over = (takeoff: Point): number | undefined => {
    const base = heightAt(takeoff)
    let height = 0
    const goal = near ?? args.to
    for (const solid of obstacles) {
      if (solidAt([solid], ground(takeoff)) && heightAt(takeoff) > 0) continue
      if (perch && solidAt([solid], ground(args.to))) continue
      if (!spanThrough(solid, ground(takeoff), ground(goal))) continue
      if (solid.top === undefined) return undefined
      height = Math.max(height, solid.top - base)
    }
    return height
  }
  const squareOn = (takeoff: Point): boolean => {
    if (!near || !far || !sill) return true
    const run = between2D(takeoff, sill)
    const straight = ((sill.x - takeoff.x) * (far.x - near.x) + (sill.y - takeoff.y) * (far.y - near.y)) / (run * between2D(near, far) || 1)
    return run < 1.5 ? straight > 0 : straight >= SQUARE_ON
  }

  type Take = { at: Point; walk: number; way: Point[] }
  // What a take-off comes to, given what it costs to get to it. `rank` puts what can be done first, then what needs no
  // roll, then what only a Dash could do.
  const weigh = ({ at, walk: walkCost, way }: Take): (Leap & { rank: number }) | undefined => {
    const across = between2D(at, aim)
    const rise = Math.max(over(at) ?? Number.POSITIVE_INFINITY, level - heightAt(at), sill ? (link?.height ?? 0) + level - heightAt(at) : 0)
    const ran = Math.min(RUN_UP, walkCost + Math.min(args.ranUp ?? 0, RUN_UP))
    const options = [
      { running: false, spell: false, far: jumps.longStanding, high: jumps.highStanding, pad: 0 },
      ...(args.standing ? [] : [{ running: true, spell: false, far: jumps.longRunning, high: jumps.highRunning, pad: RUN_UP - ran }]),
      ...(jumps.jumpSpellFeet ? [{ running: false, spell: true, far: jumps.jumpSpellFeet, high: Math.max(jumps.highStanding, jumps.jumpSpellFeet), pad: 0 }] : []),
    ]
    const body = jumps.highReachStanding - jumps.highStanding
    let best: (Leap & { rank: number }) | undefined
    for (const option of options) {
      const stretch = across > option.far + 0.25
      if (across > option.far + STRETCH || (option.spell && stretch)) continue
      if (rise > option.high + body) continue
      const caught = Math.max(0, rise - option.high) * haul
      const leapt = (option.spell ? SPELL_COST : across) + caught
      const cost = walkCost + option.pad + leapt
      const takesAll = link?.cost.kind === "all-movement" && budget < UNCOUNTED
      const ok = cost <= budget + 0.15
      const dashed = cost <= budget + (args.dash ?? 0) + 0.15
      const rank = (ok ? 0 : dashed ? 2 : 4) + (stretch ? 1 : 0)
      if (best && (best.rank < rank || (best.rank === rank && best.cost <= cost))) continue
      const fell = heightAt(at) - level
      best = {
        rank,
        ok,
        ...(!ok && dashed ? { needsDash: true as const } : {}),
        from,
        walked: way,
        takeoff: at,
        landing,
        ...(far && between2D(far, landing) > 0.5 ? { inside: far } : {}),
        cost: takesAll && ok ? Math.max(cost, budget) : cost,
        walkCost,
        across,
        running: option.running,
        ...(stretch ? { short: shortOf(at, option.far) } : {}),
        ...(option.spell ? { spell: true as const } : {}),
        peak: heightAt(at) + Math.max(rise, Math.min(4, Math.max(1.5, across * 0.25))),
        ...(fell >= RUN_UP ? { falls: fell } : {}),
        ...(link ? { link } : {}),
        ...(takesAll ? { takesAll: true as const } : {}),
      }
    }
    return best
  }

  let best: (Leap & { rank: number }) | undefined
  const keep = (found: (Leap & { rank: number }) | undefined) => {
    if (found && (!best || found.rank < best.rank || (found.rank === best.rank && found.cost < best.cost - 0.01))) best = found
  }
  const here = heightAt(from)
  if (!wet(from) && squareOn(from) && over(from) !== undefined) keep(weigh({ at: from, walk: 0, way: [] }))
  // Every spot round the landing one could leap it from, the cheapest by a straight walk first.
  const spots: { at: Point; least: Leap & { rank: number } }[] = []
  const reach = Math.floor(most + STRETCH)
  // Whether there is anything to jump between a spot and the landing: water, a pit, a rail, a rise. Where there is not,
  // whoever got that far would have walked, as from a spot already on the far bank.
  const gapFrom = (at: Point): boolean =>
    !!sill ||
    Math.abs(level - heightAt(at)) > 1 ||
    (over(at) ?? 0) > 0 ||
    !!(floor.water?.length && waterSpans(floor.water, ground(at), ground(args.to)).length) ||
    !!floor.drops?.some((drop) => !drop.water && !!spanThrough(drop.shape, ground(at), ground(args.to)))
  const consider = (point: Point, onTheWay = false) => {
    const at = raised(point, here > 0 ? surfaceElevationAt(floor, point) : 0)
    if (Math.abs(heightAt(at) - here) > 1 && here > 0) return
    if (wet(at) || !standable(floor, at) || !squareOn(at)) return
    if (obstacles.some((solid) => edgeGap(solid, ground(at)) < TOE)) return
    if (over(at) === undefined || (!onTheWay && !gapFrom(at))) return
    const least = weigh({ at, walk: between2D(from, at), way: [] })
    if (least) spots.push({ at, least })
  }
  if (near) consider(near)
  for (let ring = 1; ring <= reach; ring++) {
    const turns = Math.max(8, Math.min(48, Math.round(ring * 5)))
    for (let turn = 0; turn < turns; turn++) consider({ x: aim.x + Math.cos((turn * 2 * Math.PI) / turns) * ring, y: aim.y + Math.sin((turn * 2 * Math.PI) / turns) * ring })
  }
  const line = between2D(from, aim)
  for (let step = 0.5; step < line; step += 0.5) {
    const at = { x: from.x + ((aim.x - from.x) * step) / line, y: from.y + ((aim.y - from.y) * step) / line }
    if (between2D(at, aim) <= reach) consider(at, true)
  }
  spots.sort((a, b) => a.least.rank - b.least.rank || a.least.cost - b.least.cost)
  let tries = 0
  for (const { at, least } of spots) {
    if (best && (least.rank > best.rank || (least.rank === best.rank && least.cost >= best.cost - 0.01))) break
    if (tries++ >= TRIES) break
    const went = walk({ ...floor, solids }, from, at, FAR, { rough: args.ground.rough, climb, swim: { speed: args.ground.swims, ...(args.ground.frozen ? { frozen: args.ground.frozen } : {}) } })
    if (between2D(went.at, at) > 0.5) continue
    keep(weigh({ at, walk: went.used, way: went.path }))
  }
  if (!best) return { ok: false, reason: refusal() }
  const { rank: _rank, ...leap } = best
  return leap

  // Where the feet come down: inside the window, on top of the thing, or on the spot itself, off anyone's toes.
  function landingAt(): Point | undefined {
    const spot = far ?? args.to
    const crowded = args.ground.standing.some((other) => between2D(other, spot) < ON_TOP && Math.abs(heightAt(other) - level) < 5)
    if (perch) return crowded ? undefined : { ...ground(args.to), z: level }
    if (level > 0) return crowded ? undefined : raised(spot, level)
    if (!far && wet(spot)) return ground(spot)
    return standSpot({ floor, to: ground(spot), walker: near ?? from, others: args.ground.standing })
  }

  // Where one who falls short of the far side comes down: as far as their own legs would have taken them.
  function shortOf(takeoff: Point, legs: number): Point {
    const run = between2D(takeoff, aim)
    const go = (feet: number): Point => ({ x: takeoff.x + ((aim.x - takeoff.x) * feet) / run, y: takeoff.y + ((aim.y - takeoff.y) * feet) / run })
    for (let feet = Math.min(legs, run - 1); feet > 0; feet -= 0.5) if (!solidAt(solids, go(feet))) return go(feet)
    return takeoff
  }

  function refusal(): string {
    const gap = between2D(from, aim)
    const reachable = args.standing ? jumps.longStanding : jumps.longRunning
    const limit = `They can jump ${feetOf(jumps.longRunning)} with a run and ${feetOf(jumps.longStanding)} from standing`
    return gap > reachable + STRETCH ? `No spot they can get to is within ${feetOf(reachable + STRETCH)} of it. ${limit}.` : `Something stands in the way of that jump. ${limit}.`
  }
}

const reachOf = (solid: Solid): number => (solid.kind === "circle" ? solid.radius : Math.hypot(solid.halfWidth, solid.halfDepth))
