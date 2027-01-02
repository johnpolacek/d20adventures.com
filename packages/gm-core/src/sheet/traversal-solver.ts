import type { Size } from "@d20/srd"
import { hasFled, isAway, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { movementEffects } from "./actions"
import { meleeReachOf } from "./attack"
import { turnEffectRule } from "./class-rules"
import { type Afflicted, cannotAttack, cannotMove, exhaustionOf, hasCondition } from "./conditions"
import { dreadGround } from "./dread"
import { floorAreas, floorInPlay, roughGround } from "./floor-areas"
import type { HazardRuntimeState } from "./hazards-state"
import { itemIgnoresDifficultTerrain } from "./item-effects"
import { jumpDistances } from "./jump"
import { type Leap, leapTo, LONG_WAY, type NoLeap, STRETCH_DC, windowAt } from "./leap"
import { spellIgnoresDifficultTerrain } from "./late-rules"
import { canReact, opportunityWeapon } from "./reactions"
import { areEnemies, makesWay, type Sided } from "./sides"
import { canSee, type Lighting } from "./sight"
import { movesThroughLarger } from "./species-traits"
import {
  BASE_REACH,
  between,
  between2D,
  type Climb,
  climbOf,
  coverBetween,
  type Crowd,
  crowdGround,
  dropAt,
  type Floor,
  flySpeedOf,
  heightAt,
  inSolid,
  inWater,
  levelAt,
  movementBudgetOf,
  moveToward,
  opportunityAttackers,
  type Point,
  placedOf,
  type Rough,
  routeThrough,
  sizeOf,
  type Solid,
  solidAt,
  spaceOf,
  spanThrough,
  speedOf,
  speedsOf,
  type Standing,
  standingRoom,
  stopShortFor,
  surfaceElevationAt,
  type Swim,
  swimsFree,
  TOLERANCE,
  type Watcher,
  walkOver,
  waterSpans,
} from "./space"
import { cannotOpportunityAttackBySpell } from "./spell-effects"
import { activeSurfaces, frozenWaterShapes, surfaceRoughGround } from "./surface-reactions"
import {
  linkGuardBlocker,
  linkSizeFit,
  linkUnavailableReason,
  normalizeFloorLinks,
  type GuardBlocker,
} from "./traversal"
import type {
  MoveSegment,
  RouteConstraint,
  TraversalAnimation,
  TraversalCheckSpec,
  TraversalKind,
  TraversalLink,
  TraversalMethod,
} from "./traversal-types"
import type { SpellEffect, TurnEffect } from "./turn-effect"

/**
 * Unified 3D environmental traversal solver shared by:
 * - Natural-language move/attack/cast execution (`moves.ts`, `roll-requirement-service.ts`)
 * - Tactical floorplan previews & reachable queries (`floor-move.ts`)
 * - Reusable read-only movement previews & Ask-the-GM (`traversal-preview.ts`, `ask-gm.ts`)
 * - NPC & AI companion movement planning (`npc-turn-*.ts`, `ai-pc-turn-service.ts`)
 *
 * Enforces SRD 5.2.1 movement rules (walking/climbing/swimming/flying speeds, speed switching,
 * difficult terrain, crawling while Prone, squeezing through narrow spaces, jumping, falling,
 * Opportunity Attacks, occupied spaces, guard-barred passages) while strictly preserving explicit
 * player route constraints (`RouteConstraint`) — never silently substituting a different route.
 */

export type TraversalMover = Afflicted &
  Standing &
  Sided & {
    id: string
    name?: string
    turnEffects?: readonly TurnEffect[]
    spellEffects?: readonly SpellEffect[]
    movementUsed?: number
    actionUsed?: boolean
    bonusActionUsed?: boolean
    dead?: true
    fled?: true
    hitPoints?: number
    healthPercent?: number
  }

export type TraversalCreature = TraversalMover

export type TraversalThreat = {
  id: string
  name: string
  at: Point
  reach: number
  size: Size
  leaveAt: Point
}

export type TraversalCheckRequired = {
  linkId: string
  linkLabel: string
  check: TraversalCheckSpec
  onFail?: TraversalLink["onFail"]
  /** Where a jumper comes down when the check fails, short of the far side (./leap). */
  short?: Point
}

export type TraversalAlternative = {
  label: string
  viaLinkId?: string
  viaKind?: TraversalKind
  method: TraversalMethod
  costFeet: number
  reachableWithoutDash: boolean
  reachableWithDash: boolean
  swimming: boolean
  climbing: boolean
  squeezing: boolean
  checksRequired: TraversalCheckRequired[]
  note?: string
}

export type TraversalSolveOptions = {
  floor: Floor
  mover: TraversalMover
  others: readonly TraversalCreature[]
  /** Target point, or target creature's position (when closing to `stopShort` reach). */
  destination: Point
  /** Stop this many feet from `destination` (e.g. 5 ft melee reach + size offsets). */
  stopShort?: number
  /** `destination` is a spot already found clear to stand at (./stand-spot), and is gone to as it is. */
  settled?: boolean
  /** Target creature id being approached (excluded from blocking `crowd` so we can close to its reach). */
  targetId?: string
  /** Remaining movement budget before Dash. Defaults to mover's remaining Speed this turn. */
  budget?: number
  /** Extra movement available if Dash is taken (defaults to mover's base turn Speed). */
  dashExtra?: number
  /** Explicit/conditional/flexible route constraint. */
  constraint?: RouteConstraint
  /** Treat mover as crawling while Prone (+1 ft/ft). */
  crawling?: boolean
  /** Explicit flying movement (uses Fly Speed in 3D). */
  flying?: boolean
  /** A jump is made from standing, with no run-up. */
  standingJump?: boolean
  /** Up to a window on foot, and never by a leap in at it from across a gap. */
  afoot?: boolean
  /** Whether combat rules (Opportunity Attacks) apply. Defaults to true. */
  fight?: boolean
  /** Whether the mover has taken Disengage. */
  disengaged?: boolean
  /** Ambient lighting for enemy OA sightlines. */
  lighting?: Lighting
  /** Dynamic runtime ground surfaces/hazards. */
  hazards?: Partial<HazardRuntimeState>
  /** Encounter id for filtering dynamic surfaces. */
  encounterId?: string
  /** Optional item ownership check for `requiresItem` links. */
  hasItem?: (itemId: string) => boolean
  /** Skip computing alternatives (used internally when evaluating alternatives to avoid recursion). */
  skipAlternatives?: boolean
}

export type TraversalSolveResult = {
  /** True when the mover can legally complete the requested move within `budget` (or `budget + dashExtra` when `allowDash`). */
  ok: boolean
  /** True when the mover reached `destination` (within `stopShort` + TOLERANCE) inside the available budget. */
  reachable: boolean
  /** True when the path was clamped short of `destination` yet still made progress. */
  clamped: boolean
  /** True when the requested route is physically blocked, locked, barred, too narrow, or missing. */
  blocked: boolean
  /** True when the requested route cannot be completed with remaining movement, but Dash would reach it. */
  needsDash: boolean
  /** True when a constrained route could reach the link's entry side this turn even if it can't cross without Dash. */
  reachesEntry?: boolean
  /** Entry point of the constrained link if `reachesEntry` is true. */
  entryPoint?: Point
  /** Cost to reach the constrained link's entry side. */
  entryCost?: number
  /** Starting 3D point. */
  from: Point
  /** Landing 3D point achieved within budget (or `from` if blocked / unattempted). */
  endpoint: Point
  /** Full 3D polyline starting at `from` and ending at `endpoint`. */
  path: Point[]
  /** Per-segment traversal metadata matching indices into `path`. */
  segments: MoveSegment[]
  /** Movement cost spent along `path` (rounded to 0.1 ft). */
  cost: number
  /** Geometric distance along `path` (rounded to 0.1 ft). */
  straightFeet: number
  /** Full movement cost to complete the route with unlimited Speed, if a legal route exists. */
  fullCost?: number
  /** Remaining movement before this move. */
  remainingBefore: number
  /** Remaining movement after this move. */
  remainingAfter: number
  /** Whether the mover had to spend all remaining movement (e.g. an `all-movement` window link). */
  usedAllMovement: boolean
  /** Link IDs traversed along the path. */
  usedLinkIds: string[]
  /** Link IDs on the full path (even if clamped short of them). */
  plannedLinkIds: string[]
  /** Traversal flags. */
  difficultTerrain: boolean
  swimming: boolean
  swimmingExtraCost: boolean
  climbing: boolean
  crawling: boolean
  squeezing: boolean
  jumping: boolean
  /** The Jump spell's one leap of the turn is spent on it. */
  jumpSpell?: true
  flying: boolean
  /** Vertical fall distance triggered along the path (if stepping off a `dropEdge` or `drops` zone). */
  fellFeet: number
  /** Checks required to complete the traversed links. */
  checksRequired: TraversalCheckRequired[]
  /** Action cost imposed by any traversed link ("none" | "action" | "bonus" | "free-object"). */
  linkActionCost: "none" | "action" | "bonus" | "free-object"
  /** Opportunity Attacks triggered along `path`. */
  opportunityAttackers: TraversalThreat[]
  /** Clear explanation when blocked or unaffordable. */
  reason?: string
  /** Alternative legal routes when a constrained route is blocked or unaffordable. */
  alternatives: TraversalAlternative[]
}

const round2 = (v: number): number => Math.round(v * 100) / 100 + 0
const round1 = (v: number): number => Math.round(v * 10) / 10 + 0
const roundPoint = (p: Point): Point => ({
  x: round2(p.x),
  y: round2(p.y),
  ...(p.z !== undefined && Math.abs(p.z) > 0.01 ? { z: round2(p.z) } : {}),
})
const beyondSquare = (size: Size | undefined): number => Math.max(0, spaceOf(size) - 5) / 2
const SIZE_RANK: Record<Size, number> = { Tiny: 0, Small: 1, Medium: 2, Large: 3, Huge: 4, Gargantuan: 5 }

function isDraggingHeavy(mover: TraversalMover, others: readonly TraversalCreature[]): boolean {
  const moverRank = SIZE_RANK[sizeOf(mover)]
  return others.some((other) => {
    if (other.id === mover.id || isDead(other) || hasFled(other)) return false
    if (!(other.conditions ?? []).some((e) => e.id === "grappled" && e.source === mover.id)) return false
    const otherSize = sizeOf(other)
    return otherSize !== "Tiny" && moverRank - SIZE_RANK[otherSize] < 2
  })
}

function baseTurnSpeedOf(mover: TraversalMover, others: readonly TraversalCreature[]): number {
  const effects = movementEffects(mover, [...others, mover] as Parameters<typeof movementEffects>[1])
  const full = movementBudgetOf(mover, { ...effects, dash: false, halved: effects.halved || isDraggingHeavy(mover, others) })
  return Math.max(0, full)
}

function remainingTurnBudgetOf(mover: TraversalMover, others: readonly TraversalCreature[], dash = false): number {
  const effects = movementEffects(mover, [...others, mover] as Parameters<typeof movementEffects>[1])
  const full = movementBudgetOf(mover, { ...effects, dash: dash || effects.dashed, halved: effects.halved || isDraggingHeavy(mover, others) })
  if (full <= 0) return 0
  const bonus = effects.extraHalfSpeed ? Math.floor((speedOf(mover) ?? 0) / 2) : 0
  return Math.max(0, full + bonus - Math.max(0, mover.movementUsed ?? 0))
}

function moverHasItem(mover: TraversalMover, itemId: string, custom?: (id: string) => boolean): boolean {
  if (custom) return custom(itemId)
  const norm = itemId.toLowerCase()
  const sheet = mover.sheet
  if (!sheet) return false
  if (sheet.pack?.some((p) => p.id.toLowerCase() === norm || p.name?.toLowerCase().includes(norm))) return true
  if (sheet.items?.some((it) => it.id.toLowerCase() === norm)) return true
  return false
}

function checkApplies(
  check: TraversalCheckSpec | undefined,
  ctx: { hasClimbSpeed: boolean; hasSwimSpeed: boolean; squeezing: boolean; dash: boolean }
): boolean {
  if (!check) return false
  switch (check.onlyWhen) {
    case "no-climb-speed":
      return !ctx.hasClimbSpeed
    case "no-swim-speed":
      return !ctx.hasSwimSpeed
    case "squeezing":
      return ctx.squeezing
    case "hurried":
      return ctx.dash
    default:
      return true
  }
}

/**
 * Compute exact SRD 5.2.1 + authored movement cost for crossing a single `TraversalLink`.
 * Handles `all-movement` (requires at least half base Speed remaining when approaching from afar;
 * consumes remaining base movement while leaving Action unspent!), `half-movement`, `flat`,
 * `climb`, `swim`, `crawl`, `difficult`, `jump`, `distance`, plus SRD squeezing (+1 ft/ft)
 * and Speed Switching caps.
 */
export function evaluateLinkCrossing(args: {
  link: TraversalLink
  from: Point
  to: Point
  mover: TraversalMover
  baseSpeed: number
  budgetBeforeLink: number
  isDash: boolean
  crawling: boolean
  squeezing: boolean
  ignoresRough: boolean
}): {
  ok: boolean
  costFeet: number
  usesAllMovement: boolean
  method: TraversalMethod
  animation: TraversalAnimation
  peakZ?: number
  reason?: string
} {
  const { link, from, to, mover, baseSpeed, budgetBeforeLink, isDash, crawling, squeezing, ignoresRough } = args
  const speeds = speedsOf(mover)
  const hasClimbSpeed = Boolean(speeds.climb && speeds.climb > 0)
  const hasSwimSpeed = swimsFree(mover)
  const hasFlySpeed = flySpeedOf(mover) > 0
  const dist3d = Math.max(1, between(from, to))
  const horiz = between2D(from, to)
  const vert = Math.abs(heightAt(to) - heightAt(from))
  const obstacleH = link.height ?? 0
  const method = link.methods[0] ?? "walk"
  const animation = link.animation ?? (method === "walk" ? "walk" : method === "jump" ? "jump" : method === "drop" ? "drop" : method === "swim" ? "swim" : method === "crawl" ? "crawl" : method === "squeeze" ? "squeeze" : method === "vault" ? "vault" : method === "fly" ? "fly" : "climb")
  const peakZ =
    obstacleH > 0 && (link.kind === "window" || link.kind === "railing" || link.kind === "barricade" || link.kind === "furniture")
      ? Math.max(heightAt(from), heightAt(to)) + obstacleH
      : link.kind === "gap"
        ? Math.max(heightAt(from), heightAt(to)) + Math.min(4, Math.max(1.5, horiz * 0.25))
        : undefined

  // Extra multiplier additives (SRD 5.2.1: each extra-cost rule adds +1 ft per foot moved).
  const squeezeExtra = squeezing ? 1 : 0
  const crawlExtra = crawling && link.cost.kind !== "crawl" ? 1 : 0

  if (link.cost.kind === "all-movement") {
    const effBase = Math.max(5, baseSpeed)
    // Minimum threshold to get through an all-movement opening: half base Speed (e.g. 15 ft for 30 ft Speed).
    const minRequired = Math.min(effBase, Math.max(10, Math.floor(effBase / 2)))
    if (budgetBeforeLink + 1e-4 < minRequired) {
      return {
        ok: false,
        costFeet: effBase,
        usesAllMovement: true,
        method,
        animation,
        ...(peakZ !== undefined ? { peakZ } : {}),
        reason: `Crossing ${link.label} uses all of your movement (at least ${minRequired} ft remaining).`,
      }
    }
    const spent = isDash ? Math.min(budgetBeforeLink, effBase) : budgetBeforeLink
    return {
      ok: true,
      costFeet: round1(spent),
      usesAllMovement: !isDash || spent >= budgetBeforeLink - 0.1,
      method,
      animation,
      ...(peakZ !== undefined ? { peakZ } : {}),
    }
  }

  if (link.cost.kind === "half-movement") {
    const half = Math.max(5, Math.floor(Math.max(5, baseSpeed) / 2))
    const cost = half + (squeezeExtra > 0 ? dist3d : 0)
    return {
      ok: cost <= budgetBeforeLink + 1e-4,
      costFeet: round1(cost),
      usesAllMovement: false,
      method,
      animation,
      ...(peakZ !== undefined ? { peakZ } : {}),
    }
  }

  if (link.cost.kind === "flat") {
    const cost = link.cost.feet * (1 + squeezeExtra + crawlExtra)
    return {
      ok: cost <= budgetBeforeLink + 1e-4,
      costFeet: round1(cost),
      usesAllMovement: false,
      method,
      animation,
      ...(peakZ !== undefined ? { peakZ } : {}),
    }
  }

  if (link.cost.kind === "jump") {
    const caps = jumpDistances(mover)
    const maxJump = hasFlySpeed ? Math.max(caps.longRunning, speeds.fly ?? 0) : Math.max(caps.longRunning, caps.jumpSpellFeet)
    if (horiz > maxJump + TOLERANCE && !hasFlySpeed) {
      return {
        ok: false,
        costFeet: round1(horiz),
        usesAllMovement: false,
        method: "jump",
        animation: "jump",
        ...(peakZ !== undefined ? { peakZ } : {}),
        reason: `The ${Math.round(horiz)}-foot gap at ${link.label} exceeds ${mover.name ?? "your"} maximum Long Jump (${maxJump} ft).`,
      }
    }
    const useSpell = caps.jumpSpellFeet > 0 && horiz > caps.longRunning
    const cost = useSpell ? 10 : horiz
    return {
      ok: cost <= budgetBeforeLink + 1e-4,
      costFeet: round1(cost),
      usesAllMovement: false,
      method: hasFlySpeed && horiz > caps.longRunning ? "fly" : "jump",
      animation: hasFlySpeed && horiz > caps.longRunning ? "fly" : "jump",
      ...(peakZ !== undefined ? { peakZ } : {}),
    }
  }

  if (link.cost.kind === "climb") {
    // Up + across + down for low barriers (windows, rails, barricades) OR vertical climb + horiz for ladders/ropes/ledges.
    const rawClimbDist =
      vert > 1
        ? vert + horiz
        : obstacleH > 0
          ? obstacleH * 2 + Math.max(link.depth ?? 1, horiz)
          : dist3d
    const extra = (hasClimbSpeed ? 0 : 1) + squeezeExtra + crawlExtra
    const cost = rawClimbDist * (1 + extra)
    return {
      ok: cost <= budgetBeforeLink + 1e-4,
      costFeet: round1(cost),
      usesAllMovement: false,
      method,
      animation,
      ...(peakZ !== undefined ? { peakZ } : {}),
    }
  }

  if (link.cost.kind === "swim") {
    const extra = (hasSwimSpeed ? 0 : 1) + squeezeExtra + crawlExtra
    const cost = dist3d * (1 + extra)
    return {
      ok: cost <= budgetBeforeLink + 1e-4,
      costFeet: round1(cost),
      usesAllMovement: false,
      method: "swim",
      animation: "swim",
    }
  }

  if (link.cost.kind === "crawl") {
    const extra = 1 + squeezeExtra
    const cost = dist3d * (1 + extra)
    return {
      ok: cost <= budgetBeforeLink + 1e-4,
      costFeet: round1(cost),
      usesAllMovement: false,
      method: squeezing ? "squeeze" : "crawl",
      animation: squeezing ? "squeeze" : "crawl",
    }
  }

  if (link.cost.kind === "difficult") {
    const extra = (ignoresRough ? 0 : 1) + squeezeExtra + crawlExtra
    const cost = dist3d * (1 + extra)
    return {
      ok: cost <= budgetBeforeLink + 1e-4,
      costFeet: round1(cost),
      usesAllMovement: false,
      method,
      animation,
      ...(peakZ !== undefined ? { peakZ } : {}),
    }
  }

  // Default: "distance" (stairs, ramp, open door, drop)
  const extra = squeezeExtra + crawlExtra
  const cost = dist3d * (1 + extra)
  return {
    ok: cost <= budgetBeforeLink + 1e-4,
    costFeet: round1(cost),
    usesAllMovement: false,
    method,
    animation,
    ...(peakZ !== undefined ? { peakZ } : {}),
  }
}

type SolverEnv = {
  floor: Floor
  playFloor: Floor
  allLinks: TraversalLink[]
  allSolids: Solid[]
  allRough: Rough[]
  standing: Point[]
  climb: Climb
  swimSpeed: boolean
  hasClimbSpeed: boolean
  flySpeed: number
  moverSize: Size
  ignoresRough: boolean
  water: Floor["water"]
  frozen: Solid[]
  guardSolids: Solid[]
  guardBlockedIds: Set<string>
  onIce: (p: Point) => boolean
  inOpenWater: (p: Point) => boolean
}

function buildSolverEnv(args: TraversalSolveOptions): SolverEnv {
  const activeOthers = args.others.filter((c) => c.id !== args.mover.id && Boolean(c.position) && !isAway(c) && !isDead(c) && !hasFled(c))
  const everyone = [args.mover, ...activeOthers]
  const playFloor = floorInPlay(args.floor, everyone)
  const allLinks = normalizeFloorLinks(playFloor)
  const surfaces =
    playFloor.hazards?.length || args.hazards?.surfaces?.length
      ? activeSurfaces({
          floor: playFloor,
          characters: everyone as Parameters<typeof activeSurfaces>[0]["characters"],
          state: args.hazards,
          encounterId: args.encounterId,
        })
      : []
  const frozen = frozenWaterShapes(surfaces)
  const flying = Boolean(args.flying || (heightAt(args.mover.position) > 0 && flySpeedOf(args.mover) > 0 && !levelAt(playFloor.levels, args.mover.position ?? { x: 0, y: 0 })))
  const ignoresRough = itemIgnoresDifficultTerrain(args.mover.sheet) || spellIgnoresDifficultTerrain(args.mover) || flying
  const baseRough = ignoresRough ? [] : [...roughGround(floorAreas(everyone)), ...surfaceRoughGround(surfaces)]
  const climb = climbOf(args.mover)
  const speeds = speedsOf(args.mover)
  const swimSpeed = swimsFree(args.mover)
  const moverSize = sizeOf(args.mover)

  // Detect guard-barred openings (e.g. Silas barring the main cabin doorway on Battle on the Boat).
  const guardBlockedIds = new Set<string>()
  const guardSolids: Solid[] = []
  for (const link of allLinks) {
    const guard = linkGuardBlocker(link, args.mover, activeOthers as readonly GuardBlocker[])
    if (guard) {
      guardBlockedIds.add(link.id)
      const midX = (link.from.x + link.to.x) / 2
      const midY = (link.from.y + link.to.y) / 2
      const dx = link.to.x - link.from.x
      const dy = link.to.y - link.from.y
      guardSolids.push({
        id: `guard:${link.id}`,
        kind: "rect",
        x: midX,
        y: midY,
        halfWidth: 0.4,
        halfDepth: Math.max(2, (link.width ?? 4) / 2),
        turn: Math.atan2(-dy, dx),
        climbable: false,
      })
    }
  }

  const walker = { size: moverSize, nimble: movesThroughLarger(args.mover) }
  const crowd: Crowd[] = activeOthers.flatMap((other) =>
    other.position && other.id !== args.targetId
      ? [{ at: other.position, size: sizeOf(other), ally: makesWay(other, args.mover), incapacitated: isIncapacitated(other) || isDown(other) }]
      : []
  )
  const ground = crowdGround(walker, crowd)
  const allSolids = [...playFloor.solids, ...ground.solids, ...guardSolids, ...dreadGround(args.mover, activeOthers)]
  const allRough = ignoresRough ? [] : [...baseRough, ...ground.rough]
  const standing = activeOthers.flatMap((o) => (o.position ? [o.position] : []))
  const water = playFloor.water?.length ? playFloor.water : undefined
  const onIce = (p: Point) => frozen.some((shape) => inSolid(shape, p))
  const inOpenWater = (p: Point) => Boolean(water && inWater(water, p) && !onIce(p))

  return {
    floor: args.floor,
    playFloor,
    allLinks,
    allSolids,
    allRough,
    standing,
    climb,
    swimSpeed,
    hasClimbSpeed: Boolean(speeds.climb && speeds.climb > 0),
    flySpeed: flySpeedOf(args.mover),
    moverSize,
    ignoresRough,
    water,
    frozen,
    guardSolids,
    guardBlockedIds,
    onIce,
    inOpenWater,
  }
}

function nearestOnSegment2D(from: Point, to: Point, point: Point): Point {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const lenSq = dx * dx + dy * dy
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / lenSq))
  return { x: from.x + t * dx, y: from.y + t * dy }
}

function exitPointOnSegment(from: Point, to: Point, watcherAt: Point, threshold: number): Point {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const lenSq = dx * dx + dy * dy
  if (lenSq < 1e-9) return to
  const tClosest = Math.max(0, Math.min(1, ((watcherAt.x - from.x) * dx + (watcherAt.y - from.y) * dy) / lenSq))
  let lo = tClosest
  let hi = 1
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2
    const pt = { x: from.x + mid * dx, y: from.y + mid * dy }
    if (between2D(pt, watcherAt) <= threshold) lo = mid
    else hi = mid
  }
  return { x: from.x + lo * dx, y: from.y + lo * dy }
}

/** Who may strike at a mover as they go along a path on a floor, and where they leave each one's reach. */
export const threatsAlong = (args: { floor: Floor; mover: TraversalMover; others: readonly TraversalCreature[]; path: readonly Point[]; disengaged?: boolean; lighting?: Lighting }): TraversalThreat[] =>
  detectOpportunityThreats({ moverSize: sizeOf(args.mover), playFloor: floorInPlay(args.floor, [args.mover, ...args.others]) }, args.mover, args.others, args.path, args)

function detectOpportunityThreats(
  env: Pick<SolverEnv, "moverSize" | "playFloor">,
  mover: TraversalMover,
  others: readonly TraversalCreature[],
  path: readonly Point[],
  opts: { fight?: boolean; disengaged?: boolean; lighting?: Lighting }
): TraversalThreat[] {
  if (path.length < 2 || opts.fight === false) return []
  const effectDisengaged = (mover.turnEffects ?? []).some((e) => Boolean(turnEffectRule(e.id)?.disengages))
  if (opts.disengaged || effectDisengaged) return []
  const everyone = [mover, ...others]
  const moverSize = env.moverSize
  type ThreatWatcher = Watcher & { other: TraversalCreature; size: Size }
  const initial: ThreatWatcher[] = others.flatMap((other): ThreatWatcher[] => {
    const placed = placedOf(other)
    if (!placed || isDead(other) || hasFled(other) || isAway(other)) return []
    if (!areEnemies(other, mover)) return []
    if ((other.conditions ?? []).some((e) => e.id === "grappled" && e.source === mover.id)) return []
    const hasRules = Boolean(other.statBlock || other.sheet)
    if (hasRules && !opportunityWeapon(other)) return []
    const reach = hasRules ? meleeReachOf(other) : BASE_REACH
    const reactive =
      canReact(other) &&
      !cannotAttack(other, mover) &&
      !cannotOpportunityAttackBySpell(other) &&
      !(other.turnEffects ?? []).some((e) => turnEffectRule(e.id)?.barsOpportunityAttacks)
    if (!reactive) return []
    if (!canSee(other, mover, everyone, opts.lighting)) return []
    return [{ ...placed, other, size: placed.size ?? "Medium", reach, hostile: true, canReact: true, seesMover: true }]
  })
  if (!initial.length) return []

  const remaining = new Map(initial.map((w) => [w.other.id, w]))
  const threats: TraversalThreat[] = []
  for (let i = 0; i < path.length - 1; i++) {
    if (!remaining.size) break
    const legFrom = path[i]
    const legTo = path[i + 1]
    const triggered = opportunityAttackers({ from: legFrom, to: legTo, size: moverSize }, [...remaining.values()])
    for (const watcher of triggered) {
      const closest = nearestOnSegment2D(legFrom, legTo, watcher.at)
      if (coverBetween(env.playFloor.solids, { at: watcher.at, size: watcher.size }, { at: closest, size: moverSize }, [], "space", env.playFloor.levels) === "total") {
        continue
      }
      const threshold = watcher.reach + beyondSquare(moverSize) + beyondSquare(watcher.size) + TOLERANCE
      threats.push({
        id: watcher.other.id,
        name: watcher.other.name ?? watcher.other.id,
        at: roundPoint(watcher.at),
        reach: watcher.reach,
        size: watcher.size,
        leaveAt: roundPoint(exitPointOnSegment(legFrom, legTo, watcher.at, threshold)),
      })
      remaining.delete(watcher.other.id)
    }
  }
  return threats
}

/**
 * Walk a continuous same-level leg from `a` to `b`, honoring solids, difficult terrain, crawling (+1 ft/ft),
 * water policy (`allowSwim`), and climbing over low obstacles (unless `avoidLowClimb` is set).
 */
function measureSameLevelLeg(
  env: SolverEnv,
  a: Point,
  b: Point,
  opts: { allowSwim: boolean; crawling: boolean; allowLowClimb: boolean; maxCost?: number; maxExpansions?: number; excludeDoors?: boolean }
): { points: Point[]; cost: number; straight: number; swimming: boolean; climbing: boolean; difficult: boolean } | undefined {
  const zA = heightAt(a)
  const zB = heightAt(b)
  if (Math.abs(zA - zB) > 2.5) return undefined
  if (opts.maxCost !== undefined && between2D(a, b) > opts.maxCost + 1e-4) return undefined
  const swim: Swim | undefined = env.water
    ? {
        water: env.water,
        shut: !opts.allowSwim && !env.swimSpeed && !env.inOpenWater(a) && !env.inOpenWater(b),
        speed: env.swimSpeed,
        ...(env.frozen.length ? { frozen: env.frozen } : {}),
      }
    : undefined
  const floorForLeg: Floor = {
    ...env.playFloor,
    solids: env.allSolids,
    // Exclude guard-blocked doors from continuous door shortcuts (and exclude all doors when testing isolated link portals).
    doors: opts.excludeDoors
      ? []
      : env.allLinks
          .filter((l) => (l.kind === "door" || l.kind === "gate" || l.kind === "secret") && (l.state === "open" || l.state === "broken") && !env.guardBlockedIds.has(l.id))
          .map((l) => [l.from, l.to] as const),
  }
  const climbOpt = opts.allowLowClimb ? env.climb : undefined
  const routed = routeThrough(floorForLeg, a, b, climbOpt, swim, {
    maxExpansions: opts.maxExpansions ?? 160,
    ...(opts.maxCost !== undefined ? { maxCost: opts.maxCost } : {}),
  })
  if (!routed) return undefined

  let cur = a
  let cost = 0
  let straight = 0
  let swimming = false
  let climbing = false
  let difficult = false
  const pts: Point[] = []
  for (const wp of routed) {
    const leg = walkOver(env.allSolids, cur, wp, Number.POSITIVE_INFINITY, env.allRough, climbOpt, swim)
    if (leg.blocked || between2D(leg.at, wp) > 0.35) return undefined
    const d = between2D(cur, leg.at)
    straight += d
    // Crawling adds +1 ft per foot walked on top of normal/rough/swim costs (SRD 5.2.1).
    cost += leg.used + (opts.crawling ? d : 0)
    if (!difficult && env.allRough.some((r) => Boolean(spanThrough(r.shape, cur, leg.at)) || inSolid(r.shape, leg.at))) {
      difficult = true
    }
    if (!swimming && env.water) {
      const spans = waterSpans(env.water, cur, leg.at)
      if (
        spans.some(([s0, s1]) => {
          const mid = { x: cur.x + (leg.at.x - cur.x) * ((s0 + s1) / 2), y: cur.y + (leg.at.y - cur.y) * ((s0 + s1) / 2) }
          return !env.onIce(mid)
        }) ||
        env.inOpenWater(leg.at)
      ) {
        swimming = true
      }
    }
    if (!climbing && climbOpt && env.playFloor.solids.some((s) => s.top !== undefined && s.top <= Math.max(climbOpt.height, 4.5) && !s.illusory && s.climbable !== false && !inSolid(s, cur) && Boolean(spanThrough(s, cur, leg.at)))) {
      climbing = true
    }
    const targetZ = zA + (zB - zA) * (straight > 1e-6 ? Math.min(1, straight / Math.max(between2D(a, b), straight)) : 1)
    const stepped = roundPoint({ x: leg.at.x, y: leg.at.y, ...(Math.abs(targetZ) > 0.01 ? { z: targetZ } : {}) })
    pts.push(stepped)
    cur = stepped
  }
  return { points: pts, cost, straight, swimming, climbing, difficult }
}

type PlanStep =
  | {
      kind: "walk"
      points: Point[]
      cost: number
      straight: number
      swimming: boolean
      climbing: boolean
      difficult: boolean
      method: TraversalMethod
    }
  | {
      kind: "link"
      link: TraversalLink
      entry: Point
      exit: Point
      cost: number
      usesAllMovement: boolean
      method: TraversalMethod
      animation: TraversalAnimation
      peakZ?: number
      squeezing: boolean
      check?: TraversalCheckRequired
    }

type PlannedRoute = {
  steps: PlanStep[]
  fullCost: number
  goalPoint: Point
  fellFeet: number
}

function resolveApproachGoals(
  env: SolverEnv,
  from: Point,
  destination: Point,
  stopShort: number,
  allowSwim: boolean
): Point[] {
  const clearGoal = (p: Point) => {
    const blocking = env.allSolids.filter((s) => !s.illusory && (s.top === undefined || s.top > Math.max(env.climb.height, 4.5)))
    if (solidAt(blocking, p)) return false
    if (!allowSwim && !env.swimSpeed && env.inOpenWater(p) && !env.inOpenWater(destination)) return false
    return env.standing.every((o) => between2D(o, destination) < 1e-5 || between2D(o, p) >= BASE_REACH - 0.1)
  }
  if (stopShort <= 0) {
    const blocking = env.allSolids.filter((s) => !s.illusory && (s.top === undefined || s.top > Math.max(env.climb.height, 4.5)))
    const destClear = !solidAt(blocking, destination) && env.standing.every((o) => between2D(o, destination) >= BASE_REACH - 0.1)
    if (destClear) return [destination]
    return [standingRoom(blocking, env.standing, from, destination)]
  }
  const destZ = heightAt(destination)
  const direct = moveToward(destination, from, stopShort).at
  const horizR = Math.max(0.5, Math.hypot(direct.x - destination.x, direct.y - destination.y))
  const candidates: Point[] = [
    { x: direct.x, y: direct.y, ...(destZ > 0.01 ? { z: destZ } : {}) },
    ...Array.from({ length: 6 }, (_, idx) => ({
      x: destination.x + Math.sin((idx * Math.PI) / 3) * horizR,
      y: destination.y + Math.cos((idx * Math.PI) / 3) * horizR,
      ...(destZ > 0.01 ? { z: destZ } : {}),
    })),
  ].filter((pt) => {
    if (!clearGoal(pt)) return false
    // Must have clear melee sightline to target (no full wall or >3ft window sill blocking strike).
    const cover = coverBetween(env.playFloor.solids, { at: pt, size: env.moverSize }, { at: destination }, [], "space", env.playFloor.levels)
    if (cover === "total") return false
    return !env.playFloor.solids.some(
      (s) => !s.illusory && (s.top === undefined || s.top > 3) && !inSolid(s, pt) && !inSolid(s, destination) && Boolean(spanThrough(s, pt, destination))
    )
  })
  return candidates.length ? candidates : [{ x: direct.x, y: direct.y, ...(destZ > 0.01 ? { z: destZ } : {}) }]
}

// A ledge dropped from at 10 feet or more, which is a fall that hurts.
const hurtsToDrop = (link: TraversalLink): boolean => link.kind === "ledge" && link.methods.includes("drop") && heightAt(link.from) - heightAt(link.to) >= 10

/**
 * Graph Dijkstra across `start`, usable `TraversalLink` endpoints, and `goals` (handles multi-level stairs/ladders/ropes,
 * windows, doors, crawlspaces, gaps, water crossings, and continuous obstacle routing between portals).
 */
function findShortestGraphRoute(args: {
  env: SolverEnv
  mover: TraversalMover
  others: readonly TraversalCreature[]
  from: Point
  goals: readonly Point[]
  baseSpeed: number
  budgetForAllMovement: number
  isDash: boolean
  allowSwim: boolean
  crawling: boolean
  flying: boolean
  hasItem?: (itemId: string) => boolean
  /** When set, restricts link usage (or forbids specific link kinds). */
  forbiddenLinkIds?: ReadonlySet<string>
  /** When true, avoids climbing over low solids without an explicit TraversalLink (prevents skipping window links). */
  preferLinksOverRawClimb?: boolean
  /** Optional upper cost bound (feet) for pruning far graph edges and A* expansions. */
  maxCost?: number
  /** When true, skips damaging ledge drops (`kind: "ledge"` dropping >= 10 ft) so safe ropes/stairs/ladders are chosen first. */
  skipDamagingDrops?: boolean
  /** When true, skips non-essential links of kind "window" during intermediate approach/exit sub-routes. */
  skipWindowShortcuts?: boolean
}): PlannedRoute | undefined {
  const { env, mover, others, from, goals, baseSpeed, budgetForAllMovement, isDash, allowSwim, crawling, flying } = args
  if (!goals.length) return undefined

  // Flying creatures move directly in 3D when clear of ceiling/full walls.
  if (flying && env.flySpeed > 0) {
    let best: PlannedRoute | undefined
    for (const g of goals) {
      const d = between(from, g)
      const step: PlanStep = {
        kind: "walk",
        points: [roundPoint(g)],
        cost: d,
        straight: d,
        swimming: false,
        climbing: false,
        difficult: false,
        method: "fly",
      }
      if (!best || d < best.fullCost) best = { steps: [step], fullCost: d, goalPoint: g, fellFeet: 0 }
    }
    return best
  }

  // Fast path: evaluate direct same-level continuous routes to goals FIRST (establishing a tight upper bound
  // before expanding link portals). On large 700-solid maps with many windows this avoids 95%+ of A* calls.
  let bestDirect: PlannedRoute | undefined
  let bestUpper = args.maxCost ?? Number.POSITIVE_INFINITY
  const sortedGoals = [...goals].sort((a, b) => between2D(from, a) - between2D(from, b))
  for (const g of sortedGoals) {
    if (Math.abs(heightAt(from) - heightAt(g)) > 2.5) continue
    const lb = between2D(from, g)
    if (lb >= bestUpper - 1e-4) break
    const leg = measureSameLevelLeg(env, from, g, {
      allowSwim,
      crawling,
      allowLowClimb: !args.preferLinksOverRawClimb,
      maxCost: bestUpper,
      maxExpansions: 160,
    })
    if (leg && leg.cost < bestUpper - 1e-6) {
      bestUpper = leg.cost
      bestDirect = {
        steps: [
          {
            kind: "walk",
            points: leg.points,
            cost: leg.cost,
            straight: leg.straight,
            swimming: leg.swimming,
            climbing: leg.climbing,
            difficult: leg.difficult,
            method: leg.swimming ? "swim" : leg.climbing ? "climb" : crawling ? "crawl" : "walk",
          },
        ],
        fullCost: leg.cost,
        goalPoint: g,
        fellFeet: 0,
      }
    }
  }

  // Collect usable links on this floor, pruning links that cannot improve on `bestUpper`.
  const hasAbility = (ab: "climb-speed" | "swim-speed" | "fly" | "teleport") =>
    ab === "climb-speed" ? env.hasClimbSpeed : ab === "swim-speed" ? env.swimSpeed : ab === "fly" ? env.flySpeed > 0 : false
  const minGoalDist = (p: Point) => Math.min(...sortedGoals.map((g) => between2D(p, g)))
  const usableLinks = env.allLinks.filter((link) => {
    if (args.forbiddenLinkIds?.has(link.id)) return false
    if (args.skipWindowShortcuts && link.kind === "window") return false
    if (args.skipDamagingDrops && !args.flying && hurtsToDrop(link)) return false
    if (linkUnavailableReason(link, mover, others as readonly GuardBlocker[], {
      hasItem: (id) => moverHasItem(mover, id, args.hasItem),
      hasAbility,
    })) {
      return false
    }
    if (Number.isFinite(bestUpper)) {
      const lbFwd = between2D(from, link.from) + minGoalDist(link.to)
      const lbRev = link.bidirectional !== false ? between2D(from, link.to) + minGoalDist(link.from) : Number.POSITIVE_INFINITY
      if (Math.min(lbFwd, lbRev) >= bestUpper - 0.1) return false
    }
    return true
  })

  if (!usableLinks.length) return bestDirect

  // Build node list: 0 = from, 1..sortedGoals.length = goals, then each usable link's `from` and `to`.
  type NodeInfo = { point: Point; kind: "start" | "goal" | "link-from" | "link-to"; link?: TraversalLink }
  const nodes: NodeInfo[] = [
    { point: from, kind: "start" },
    ...sortedGoals.map((g): NodeInfo => ({ point: g, kind: "goal" })),
  ]
  const linkNodePairs: { link: TraversalLink; fromIdx: number; toIdx: number }[] = []
  for (const link of usableLinks) {
    const fromIdx = nodes.length
    nodes.push({ point: link.from, kind: "link-from", link })
    const toIdx = nodes.length
    nodes.push({ point: link.to, kind: "link-to", link })
    linkNodePairs.push({ link, fromIdx, toIdx })
  }

  const n = nodes.length
  const dist = new Float64Array(n)
  dist.fill(Number.POSITIVE_INFINITY)
  const prevNode = new Int32Array(n)
  prevNode.fill(-1)
  const prevStep: (PlanStep | undefined)[] = Array.from({ length: n }, () => undefined)
  const visited = new Uint8Array(n)
  dist[0] = 0
  if (bestDirect) {
    const gIdx = sortedGoals.indexOf(bestDirect.goalPoint)
    if (gIdx >= 0) {
      dist[1 + gIdx] = bestDirect.fullCost
      prevNode[1 + gIdx] = 0
      prevStep[1 + gIdx] = bestDirect.steps[0]
    }
  }

  const legCache = new Map<string, ReturnType<typeof measureSameLevelLeg> | null>()
  const getLeg = (u: number, v: number, cap: number) => {
    const key = `${u}:${v}`
    if (legCache.has(key)) return legCache.get(key) ?? undefined
    const res = measureSameLevelLeg(env, nodes[u].point, nodes[v].point, {
      allowSwim,
      crawling,
      allowLowClimb: !args.preferLinksOverRawClimb,
      maxCost: cap,
      maxExpansions: 120,
    })
    legCache.set(key, res ?? null)
    return res
  }

  const goalMinD = (idx: number) => (nodes[idx].kind === "goal" ? 0 : minGoalDist(nodes[idx].point))

  for (let iter = 0; iter < n; iter++) {
    let u = -1
    let bestF = Number.POSITIVE_INFINITY
    for (let i = 0; i < n; i++) {
      if (!visited[i] && dist[i] <= bestUpper + 1e-6) {
        const f = dist[i] + goalMinD(i)
        if (f < bestF) {
          bestF = f
          u = i
        }
      }
    }
    if (u < 0 || bestF > bestUpper + 1e-6) break
    visited[u] = 1
    if (nodes[u].kind === "goal") {
      // Reconstruct steps
      const steps: PlanStep[] = []
      for (let cur = u; cur !== 0 && cur >= 0; cur = prevNode[cur]) {
        const s = prevStep[cur]
        if (s) steps.unshift(s)
      }
      return { steps, fullCost: dist[u], goalPoint: nodes[u].point, fellFeet: 0 }
    }

    // 1. If u is a link endpoint, consider crossing that link to its paired endpoint.
    for (const pair of linkNodePairs) {
      let targetIdx = -1
      let entryPt: Point | undefined
      let exitPt: Point | undefined
      if (u === pair.fromIdx) {
        targetIdx = pair.toIdx
        entryPt = pair.link.from
        exitPt = pair.link.to
      } else if (u === pair.toIdx && pair.link.bidirectional !== false) {
        targetIdx = pair.fromIdx
        entryPt = pair.link.to
        exitPt = pair.link.from
      }
      if (targetIdx < 0 || visited[targetIdx] || !entryPt || !exitPt) continue
      const fit = linkSizeFit(env.moverSize, pair.link.maxSize)
      if (fit === "too-large") continue
      const squeezing = fit === "squeeze"
      const remainingBefore = Math.max(0, budgetForAllMovement - dist[u])
      const cross = evaluateLinkCrossing({
        link: pair.link,
        from: entryPt,
        to: exitPt,
        mover,
        baseSpeed,
        budgetBeforeLink: Number.isFinite(budgetForAllMovement) ? remainingBefore : baseSpeed,
        isDash,
        crawling,
        squeezing,
        ignoresRough: env.ignoresRough,
      })
      const edgeCost = cross.costFeet
      const nextCost = dist[u] + edgeCost
      if (nextCost < dist[targetIdx] - 1e-6 && nextCost + goalMinD(targetIdx) <= bestUpper + 1e-6) {
        const checkNeeded = checkApplies(pair.link.check, {
          hasClimbSpeed: env.hasClimbSpeed,
          hasSwimSpeed: env.swimSpeed,
          squeezing,
          dash: isDash,
        })
        dist[targetIdx] = nextCost
        prevNode[targetIdx] = u
        prevStep[targetIdx] = {
          kind: "link",
          link: pair.link,
          entry: entryPt,
          exit: exitPt,
          cost: edgeCost,
          usesAllMovement: cross.usesAllMovement,
          method: cross.method,
          animation: cross.animation,
          ...(cross.peakZ !== undefined ? { peakZ: cross.peakZ } : {}),
          squeezing,
          ...(checkNeeded && pair.link.check
            ? { check: { linkId: pair.link.id, linkLabel: pair.link.label, check: pair.link.check, ...(pair.link.onFail ? { onFail: pair.link.onFail } : {}) } }
            : {}),
        }
      }
    }

    // 2. Consider same-level continuous walk to any unvisited node on the same elevation.
    // Never walk directly from start to goals again (already checked in fast path), and sort candidates by distance.
    const neighborIndices: number[] = []
    for (let v = 1; v < n; v++) {
      if (visited[v] || v === u) continue
      if (u === 0 && nodes[v].kind === "goal") continue
      // Avoid pointless window-to-window hopping when seeking a goal.
      if (nodes[u].link?.kind === "window" && nodes[v].link?.kind === "window") continue
      if (Math.abs(heightAt(nodes[u].point) - heightAt(nodes[v].point)) > 2.5) continue
      const minD = between2D(nodes[u].point, nodes[v].point)
      if (dist[u] + minD >= dist[v] - 1e-6) continue
      if (dist[u] + minD + goalMinD(v) >= bestUpper - 1e-6) continue
      neighborIndices.push(v)
    }
    neighborIndices.sort((a, b) => between2D(nodes[u].point, nodes[a].point) - between2D(nodes[u].point, nodes[b].point))
    for (const v of neighborIndices) {
      const cap = Math.min(dist[v] - dist[u], bestUpper - dist[u] - goalMinD(v))
      if (cap <= 0 || between2D(nodes[u].point, nodes[v].point) >= cap) continue
      const leg = getLeg(u, v, cap)
      if (!leg) continue
      const nextCost = dist[u] + leg.cost
      if (nextCost < dist[v] - 1e-6) {
        dist[v] = nextCost
        prevNode[v] = u
        prevStep[v] = {
          kind: "walk",
          points: leg.points,
          cost: leg.cost,
          straight: leg.straight,
          swimming: leg.swimming,
          climbing: leg.climbing,
          difficult: leg.difficult,
          method: leg.swimming ? "swim" : leg.climbing ? "climb" : crawling ? "crawl" : "walk",
        }
        if (nodes[v].kind === "goal" && nextCost < bestUpper) {
          bestUpper = nextCost
        }
      }
    }
  }

  return bestDirect
}

/**
 * Walk a `PlannedRoute` step by step up to `budget`, building the exact 3D `path`, `segments`,
 * spent cost, flags, checks, and optional clamping if `budget` runs out mid-route.
 */
function executePlannedRoute(
  env: SolverEnv,
  from: Point,
  route: PlannedRoute,
  budget: number,
  options: { allowPartialLink?: boolean; crawling: boolean; allowSwim: boolean; flying: boolean }
): {
  path: Point[]
  segments: MoveSegment[]
  cost: number
  straight: number
  reachedGoal: boolean
  usedAllMovement: boolean
  usedLinkIds: string[]
  plannedLinkIds: string[]
  difficultTerrain: boolean
  swimming: boolean
  climbing: boolean
  squeezing: boolean
  jumping: boolean
  checksRequired: TraversalCheckRequired[]
  linkActionCost: "none" | "action" | "bonus" | "free-object"
  fellFeet: number
} {
  const path: Point[] = [roundPoint(from)]
  const segments: MoveSegment[] = []
  let cost = 0
  let straight = 0
  let usedAllMovement = false
  const usedLinkIds: string[] = []
  const plannedLinkIds = route.steps.filter((s): s is Extract<PlanStep, { kind: "link" }> => s.kind === "link").map((s) => s.link.id)
  let difficultTerrain = false
  let swimming = false
  let climbing = false
  let squeezing = false
  let jumping = false
  const checksRequired: TraversalCheckRequired[] = []
  let linkActionCost: "none" | "action" | "bonus" | "free-object" = "none"
  let fellFeet = route.fellFeet
  let cur = roundPoint(from)
  let stoppedEarly = false

  const swimOpt: Swim | undefined = env.water
    ? { water: env.water, shut: !options.allowSwim && !env.swimSpeed && !env.inOpenWater(from), speed: env.swimSpeed, ...(env.frozen.length ? { frozen: env.frozen } : {}) }
    : undefined

  for (const step of route.steps) {
    const remaining = Math.max(0, budget - cost)
    if (step.kind === "walk") {
      if (step.cost <= remaining + 1e-4) {
        const startIdx = path.length - 1
        for (const p of step.points) {
          const rp = roundPoint(p)
          if (between(cur, rp) > 0.05) {
            path.push(rp)
            cur = rp
          }
        }
        if (path.length - 1 > startIdx) {
          segments.push({
            fromIndex: startIdx,
            toIndex: path.length - 1,
            method: step.method,
            animation: step.method === "swim" ? "swim" : step.method === "climb" ? "climb" : step.method === "crawl" ? "crawl" : step.method === "fly" ? "fly" : "walk",
          })
        }
        cost += step.cost
        straight += step.straight
        if (step.difficult) difficultTerrain = true
        if (step.swimming) swimming = true
        if (step.climbing) climbing = true
      } else {
        // Clamp along walk step to remaining budget.
        let left = remaining
        const startIdx = path.length - 1
        for (const target of step.points) {
          if (left <= 0.05) break
          const effLeft = options.crawling ? left / 2 : left
          const leg = options.flying
            ? { at: moveToward(cur, target, effLeft).at, used: Math.min(between(cur, target), effLeft), blocked: false }
            : walkOver(env.allSolids, cur, target, effLeft, env.allRough, env.climb, swimOpt)
          const spentHere = leg.used + (options.crawling ? between2D(cur, leg.at) : 0)
          const rp = roundPoint(leg.at)
          if (between(cur, rp) > 0.05) {
            straight += between(cur, rp)
            path.push(rp)
            cur = rp
          }
          cost += spentHere
          left = Math.max(0, budget - cost)
          if (leg.blocked || between(cur, target) > 0.2) break
        }
        if (path.length - 1 > startIdx) {
          segments.push({
            fromIndex: startIdx,
            toIndex: path.length - 1,
            method: step.method,
            animation: step.method === "swim" ? "swim" : step.method === "climb" ? "climb" : step.method === "crawl" ? "crawl" : step.method === "fly" ? "fly" : "walk",
          })
        }
        if (step.difficult) difficultTerrain = true
        if (step.swimming) swimming = true
        if (step.climbing) climbing = true
        stoppedEarly = true
        break
      }
    } else {
      // Link crossing: all-or-nothing (cannot stop halfway inside a window frame or mid-jump!).
      // Allow 0.15 ft rounding tolerance for `round1()` on `all-movement` crossings.
      const effectiveLinkCost = step.usesAllMovement && step.cost <= remaining + 0.15 ? remaining : step.cost
      if (effectiveLinkCost > remaining + 0.05) {
        stoppedEarly = true
        break
      }
      const entryRp = roundPoint(step.entry)
      const exitRp = roundPoint(step.exit)
      if (between(cur, entryRp) > 0.15) {
        path.push(entryRp)
        cur = entryRp
      }
      const segStart = path.length - 1
      path.push(exitRp)
      cur = exitRp
      segments.push({
        fromIndex: segStart,
        toIndex: path.length - 1,
        method: step.method,
        linkId: step.link.id,
        animation: step.animation,
        ...(step.peakZ !== undefined ? { peakZ: step.peakZ } : {}),
      })
      cost += effectiveLinkCost
      straight += between(entryRp, exitRp)
      if (step.usesAllMovement) usedAllMovement = true
      usedLinkIds.push(step.link.id)
      if (step.method === "climb" || step.method === "vault") climbing = true
      if (step.method === "swim") swimming = true
      if (step.method === "jump") jumping = true
      if (step.squeezing) squeezing = true
      if (step.check) checksRequired.push(step.check)
      if (step.link.actionCost === "action") linkActionCost = "action"
      else if (step.link.actionCost === "bonus" && linkActionCost !== "action") linkActionCost = "bonus"
      else if (step.link.actionCost === "free-object" && linkActionCost === "none") linkActionCost = "free-object"
      if (step.link.kind === "ledge" && heightAt(entryRp) > heightAt(exitRp) + 5 && step.method === "drop") {
        fellFeet = Math.max(fellFeet, Math.round(heightAt(entryRp) - heightAt(exitRp)))
      }
    }
  }

  // Check if landing on a drop-off edge or unsupported dropEdge level triggers a fall.
  const endpoint = path[path.length - 1] ?? roundPoint(from)
  if (!options.flying) {
    const startZ = heightAt(from)
    const endZ = heightAt(endpoint)
    const startLvl = startZ > 0 ? levelAt(env.playFloor.levels, from) : undefined
    const endSurf = surfaceElevationAt(env.playFloor, endpoint)
    if (startLvl?.dropEdge && endZ > 0 && endSurf < endZ - 1 && !usedLinkIds.length) {
      fellFeet = Math.max(fellFeet, Math.round(endZ - endSurf))
      const dropped: Point = endSurf > 0 ? { x: endpoint.x, y: endpoint.y, z: endSurf } : { x: endpoint.x, y: endpoint.y }
      path[path.length - 1] = roundPoint(dropped)
    }
    const drop = dropAt(env.playFloor.drops, endpoint)
    if (drop && drop.feet > 0) {
      fellFeet = Math.max(fellFeet, drop.feet)
    }
  }

  const reachedGoal = !stoppedEarly && between(path[path.length - 1], route.goalPoint) <= TOLERANCE + 0.25
  return {
    path,
    segments,
    cost: round1(cost),
    straight: round1(straight),
    reachedGoal,
    usedAllMovement,
    usedLinkIds,
    plannedLinkIds,
    difficultTerrain,
    swimming,
    climbing,
    squeezing,
    jumping,
    checksRequired,
    linkActionCost,
    fellFeet,
  }
}

/**
 * Solve a movement request against `effectiveFloor` using the unified SRD 5.2.1 + `TraversalLink` engine.
 */
export function solveTraversal(args: TraversalSolveOptions): TraversalSolveResult {
  const from = args.mover.position ? roundPoint(args.mover.position) : { x: 0, y: 0 }
  const constraint: RouteConstraint = args.constraint ?? { routeIntent: "flexible" }
  const crawling = Boolean(args.crawling || (hasCondition(args.mover, "prone") && !(args.mover.turnEffects ?? []).some((e) => e.id === "stood")))
  const baseSpeed = baseTurnSpeedOf(args.mover, args.others)
  const remainingBefore = args.budget !== undefined ? Math.max(0, args.budget) : remainingTurnBudgetOf(args.mover, args.others, false)
  const dashExtra = args.dashExtra !== undefined ? Math.max(0, args.dashExtra) : baseSpeed
  const effectiveBudget = constraint.allowDash ? remainingBefore + dashExtra : remainingBefore
  const dashTotalBudget = remainingBefore + dashExtra
  const stopShort = args.stopShort ?? 0
  const flying = Boolean(args.flying && flySpeedOf(args.mover) > 0)

  const failResult = (reason: string, extras: Partial<TraversalSolveResult> = {}): TraversalSolveResult => ({
    ok: false,
    reachable: false,
    clamped: false,
    blocked: true,
    needsDash: false,
    from,
    endpoint: from,
    path: [from],
    segments: [],
    cost: 0,
    straightFeet: 0,
    remainingBefore: round1(remainingBefore),
    remainingAfter: round1(remainingBefore),
    usedAllMovement: false,
    usedLinkIds: [],
    plannedLinkIds: [],
    difficultTerrain: false,
    swimming: false,
    swimmingExtraCost: false,
    climbing: false,
    crawling,
    squeezing: false,
    jumping: false,
    flying,
    fellFeet: 0,
    checksRequired: [],
    linkActionCost: "none",
    opportunityAttackers: [],
    reason,
    alternatives: [],
    ...extras,
  })

  if (!args.mover.position) return failResult("The moving character has no position on the floor.")
  if (cannotMove(args.mover)) return failResult(`${args.mover.name ?? "You"} cannot move right now (Speed 0).`)
  if (effectiveBudget <= 0) {
    return failResult(`${args.mover.name ?? "You"} have no movement remaining this turn.`, {
      blocked: false,
      needsDash: dashTotalBudget > 0,
    })
  }

  const env = buildSolverEnv(args)
  // A spot already found clear is gone to as it is. Any other goal is approached (`resolveApproachGoals`).
  const goalsFrom = (start: Point, allowSwim: boolean) => (args.settled ? [args.destination] : resolveApproachGoals(env, start, args.destination, stopShort, allowSwim))
  const allowSwimExplicit =
    constraint.allowSwim === false
      ? false
      : Boolean(constraint.allowSwim || constraint.method === "swim" || env.inOpenWater(args.destination) || env.inOpenWater(from))
  const hasAbility = (ab: "climb-speed" | "swim-speed" | "fly" | "teleport") =>
    ab === "climb-speed" ? env.hasClimbSpeed : ab === "swim-speed" ? env.swimSpeed : ab === "fly" ? env.flySpeed > 0 : false

  const stopSwimAtEdge = constraint.allowSwim === false && !env.swimSpeed && !env.inOpenWater(from)
  const swimOpt: Swim | undefined = env.water
    ? {
        water: env.water,
        shut: stopSwimAtEdge || (!allowSwimExplicit && !env.swimSpeed && !env.inOpenWater(from)),
        speed: env.swimSpeed,
        ...(env.frozen.length ? { frozen: env.frozen } : {}),
      }
    : undefined
  // Direct clamped fallback (e.g., backing away up a riverbank when destination falls in water or behind an obstacle).
  if (stopSwimAtEdge && env.inOpenWater(args.destination)) {
    const leg = walkOver(env.allSolids, from, args.destination, effectiveBudget, env.allRough, env.climb, swimOpt)
    const end = roundPoint(leg.at)
    const walked = between(from, end)
    const path = walked > 0.05 ? [roundPoint(from), end] : [roundPoint(from)]
    const segments: MoveSegment[] =
      path.length > 1 ? [{ fromIndex: 0, toIndex: 1, method: crawling ? "crawl" : "walk", animation: crawling ? "crawl" : "walk" }] : []
    const threats = detectOpportunityThreats(env, args.mover, args.others, path, args)
    return {
      ok: false,
      reachable: false,
      clamped: walked > 0.25,
      blocked: leg.blocked,
      needsDash: false,
      from,
      endpoint: end,
      path,
      segments,
      cost: round1(leg.used),
      straightFeet: round1(walked),
      fullCost: round1(between(from, args.destination)),
      remainingBefore: round1(effectiveBudget),
      remainingAfter: round1(Math.max(0, effectiveBudget - leg.used)),
      usedAllMovement: false,
      usedLinkIds: [],
      plannedLinkIds: [],
      difficultTerrain: false,
      swimming: false,
      swimmingExtraCost: false,
      climbing: false,
      crawling,
      squeezing: false,
      jumping: false,
      flying: false,
      fellFeet: 0,
      checksRequired: [],
      linkActionCost: "none",
      opportunityAttackers: threats,
      alternatives: [],
    }
  }
  const computeAlternatives = (excludeLinkId?: string, excludeKind?: TraversalKind): TraversalAlternative[] => {
    if (args.skipAlternatives) return []
    const alts: TraversalAlternative[] = []
    const seen = new Set<string>()
    const pushAlt = (alt: TraversalAlternative) => {
      const key = `${alt.viaLinkId ?? alt.viaKind ?? alt.method}`
      if (seen.has(key)) return
      seen.add(key)
      alts.push(alt)
    }

    // 1. Try unconstrained dry route.
    const dryGoals = goalsFrom(from, false)
    const dryRoute = findShortestGraphRoute({
      env,
      mover: args.mover,
      others: args.others,
      from,
      goals: dryGoals,
      baseSpeed,
      budgetForAllMovement: remainingBefore,
      isDash: false,
      allowSwim: false,
      crawling,
      flying,
      hasItem: args.hasItem,
      forbiddenLinkIds: excludeLinkId ? new Set([excludeLinkId]) : undefined,
      preferLinksOverRawClimb: true,
      skipWindowShortcuts: true,
      maxCost: Math.max(dashTotalBudget + 20, 80),
    })
    if (dryRoute) {
      const exec = executePlannedRoute(env, from, dryRoute, Number.POSITIVE_INFINITY, { crawling, allowSwim: false, flying })
      const firstLink = exec.usedLinkIds.map((id) => env.allLinks.find((l) => l.id === id)).find(Boolean)
      if (!excludeKind || firstLink?.kind !== excludeKind) {
        pushAlt({
          label: firstLink ? `Go via ${firstLink.label}` : "Walk directly",
          ...(firstLink ? { viaLinkId: firstLink.id, viaKind: firstLink.kind } : {}),
          method: firstLink?.methods[0] ?? "walk",
          costFeet: exec.cost,
          reachableWithoutDash: exec.cost <= remainingBefore + 0.1,
          reachableWithDash: exec.cost <= dashTotalBudget + 0.1,
          swimming: exec.swimming,
          climbing: exec.climbing,
          squeezing: exec.squeezing,
          checksRequired: exec.checksRequired,
        })
      }
    }

    // 2. Try other visible usable links by kind (e.g. door vs window vs rope).
    const otherKinds = new Set(env.allLinks.filter((l) => l.state !== "hidden" && l.state !== "removed" && l.id !== excludeLinkId && l.kind !== excludeKind).map((l) => l.kind))
    for (const kind of otherKinds) {
      const sub = solveTraversal({
        ...args,
        constraint: { viaKind: kind, routeIntent: "explicit", allowSwim: true },
        skipAlternatives: true,
        afoot: true,
      })
      if (!sub.blocked && sub.fullCost !== undefined) {
        const used = sub.plannedLinkIds[0] ? env.allLinks.find((l) => l.id === sub.plannedLinkIds[0]) : undefined
        pushAlt({
          label: used ? `Go via ${used.label}` : `Use ${kind}`,
          ...(used ? { viaLinkId: used.id } : {}),
          viaKind: kind,
          method: used?.methods[0] ?? "walk",
          costFeet: sub.fullCost,
          reachableWithoutDash: sub.fullCost <= remainingBefore + 0.1,
          reachableWithDash: sub.fullCost <= dashTotalBudget + 0.1,
          swimming: sub.swimming,
          climbing: sub.climbing,
          squeezing: sub.squeezing,
          checksRequired: sub.checksRequired,
        })
      }
    }
    return alts.slice(0, 3)
  }

  // --- A JUMP (./leap): to a spot, or in at a window. A gap with a way of its own is crossed as that way says. ---
  if (constraint.method === "jump" && !flying) {
    const jumped = solveJump()
    if (jumped) return jumped
  }

  // --- IN AT A WINDOW by any words but a jump: a vault or a climb from across a gap is the same leap, when they clear it
  // with no roll and the way round to the window is far longer. Thalbern on the bank, said to rush the boat and vault in
  // at a cabin window 15 feet off, walked 118 feet by the gangway to it.
  const climbsIn = constraint.method === undefined || constraint.method === "climb" || constraint.method === "vault"
  if (climbsIn && (constraint.viaLinkId || constraint.viaKind) && !args.afoot && !flying && !crawling) {
    const leapt = solveJump()
    if (leapt?.ok && !leapt.checksRequired.length && !leapt.fellFeet && !leapt.jumpSpell) {
      // The whole way round, however many turns of it there are.
      const round = solveTraversal({ ...args, budget: 1000, afoot: true, skipAlternatives: true })
      if (!round.ok || round.swimming || round.straightFeet - leapt.straightFeet >= LONG_WAY) return leapt
    }
  }

  // --- CONSTRAINED ROUTE SOLVER (viaLinkId or viaKind explicitly requested) ---
  if (constraint.viaLinkId || constraint.viaKind) {
    const matching = env.allLinks.filter((l) => {
      if (l.state === "hidden" || l.state === "removed") return false
      if (constraint.viaLinkId) return l.id === constraint.viaLinkId
      return l.kind === constraint.viaKind
    })
    if (!matching.length) {
      const featureName = constraint.viaLinkId ?? constraint.viaKind ?? "route"
      return failResult(`There is no passable ${featureName} available here.`, {
        alternatives: computeAlternatives(constraint.viaLinkId, constraint.viaKind),
      })
    }

    const usable: TraversalLink[] = []
    const blockedReasons: string[] = []
    for (const link of matching) {
      const why = linkUnavailableReason(link, args.mover, args.others as readonly GuardBlocker[], {
        hasItem: (id) => moverHasItem(args.mover, id, args.hasItem),
        hasAbility,
      })
      const descendingDrop =
        constraint.method === "drop" &&
        link.kind === "crawlspace" &&
        Math.abs((link.to.z ?? 0) - (link.from.z ?? 0)) > 0.5
      if (why) blockedReasons.push(why)
      else if (
        constraint.method &&
        !link.methods.includes(constraint.method) &&
        !(constraint.method === "squeeze" && linkSizeFit(env.moverSize, link.maxSize) === "squeeze") &&
        !descendingDrop
      ) {
        blockedReasons.push(`${link.label} cannot be crossed by ${constraint.method} (supports: ${link.methods.join(", ")}).`)
      } else {
        usable.push(link)
      }
    }

    if (!usable.length) {
      return failResult(blockedReasons[0] ?? "That route is currently blocked.", {
        alternatives: computeAlternatives(constraint.viaLinkId, constraint.viaKind),
      })
    }

    // Evaluate each matching usable link in both directions (for bidirectional links).
    // Allow swimming on approach ONLY if dry approach fails (so bank -> window evaluates dry gangway first, then swim).
    type Candidate = {
      link: TraversalLink
      entry: Point
      exit: Point
      route: PlannedRoute
      approachCost: number
      crossCost: number
      afterCost: number
      fullCost: number
      dashFullCost: number
      allMoveOkNow: boolean
      allMoveOkDash: boolean
      swimming: boolean
    }
    const candidates: Candidate[] = []
    // Sort directional link candidates by Euclidean lower bound so the best window/door is found immediately
    // and distant / wrong-side portals are pruned without invoking expensive A* searches.
    const directedPairs: { link: TraversalLink; entry: Point; exit: Point; squeezing: boolean; lowerBound: number }[] = []
    for (const link of usable) {
      const fit = linkSizeFit(env.moverSize, link.maxSize)
      if (fit === "too-large") continue
      const squeezing = fit === "squeeze"
      const dirs: (readonly [Point, Point])[] = link.bidirectional !== false ? [[link.from, link.to], [link.to, link.from]] : [[link.from, link.to]]
      for (const [entry, exit] of dirs) {
        const lb = between2D(from, entry) + Math.max(0, between2D(exit, args.destination) - stopShort)
        directedPairs.push({ link, entry, exit, squeezing, lowerBound: lb })
      }
    }
    directedPairs.sort((a, b) => a.lowerBound - b.lowerBound)
    let bestCompleteCost = Number.POSITIVE_INFINITY
    let evaluated = 0

    for (const { link, entry, exit, squeezing, lowerBound } of directedPairs) {
      if (bestCompleteCost < Number.POSITIVE_INFINITY && lowerBound >= bestCompleteCost - 0.1) break
      if (evaluated >= 8 && candidates.length > 0) break
      evaluated++
      {
        const maxApproachCost = Number.isFinite(bestCompleteCost) ? Math.max(5, bestCompleteCost - Math.max(0, between2D(exit, args.destination) - stopShort)) : undefined
        // Approach from mover -> entry (prefer dry, fallback to swimming if water lies between).
        let approachRoute = findShortestGraphRoute({
          env,
          mover: args.mover,
          others: args.others,
          from,
          goals: [entry],
          baseSpeed,
          budgetForAllMovement: Number.POSITIVE_INFINITY,
          isDash: false,
          allowSwim: allowSwimExplicit,
          crawling,
          flying,
          hasItem: args.hasItem,
          forbiddenLinkIds: new Set([link.id]),
          preferLinksOverRawClimb: true,
          skipWindowShortcuts: true,
          ...(maxApproachCost !== undefined ? { maxCost: maxApproachCost } : {}),
        })
        let usedSwimApproach = allowSwimExplicit
        if (!approachRoute && !allowSwimExplicit) {
          approachRoute = findShortestGraphRoute({
            env,
            mover: args.mover,
            others: args.others,
            from,
            goals: [entry],
            baseSpeed,
            budgetForAllMovement: Number.POSITIVE_INFINITY,
            isDash: false,
            allowSwim: true,
            crawling,
            flying,
            hasItem: args.hasItem,
            forbiddenLinkIds: new Set([link.id]),
            preferLinksOverRawClimb: true,
            skipWindowShortcuts: true,
            ...(maxApproachCost !== undefined ? { maxCost: maxApproachCost } : {}),
          })
          usedSwimApproach = Boolean(approachRoute)
        }
        if (!approachRoute) continue
        const approachCost = approachRoute.fullCost

        // Evaluate crossing link at both normal budget and Dash budget.
        const crossNormal = evaluateLinkCrossing({
          link,
          from: entry,
          to: exit,
          mover: args.mover,
          baseSpeed,
          budgetBeforeLink: Math.max(0, remainingBefore - approachCost),
          isDash: false,
          crawling,
          squeezing,
          ignoresRough: env.ignoresRough,
        })
        const crossDash = evaluateLinkCrossing({
          link,
          from: entry,
          to: exit,
          mover: args.mover,
          baseSpeed,
          budgetBeforeLink: Math.max(0, dashTotalBudget - approachCost),
          isDash: true,
          crawling,
          squeezing,
          ignoresRough: env.ignoresRough,
        })

        // After-leg from exit -> goal (or if destination is already within stopShort of exit with clear sight, cost 0!).
        // When a hero targets a portal hotspot whose place sits at the link's entry or midpoint (e.g. a floor drain grate
        // whose link drops into a sewer culvert), crossing from entry -> exit completes the traversal with no return leg.
        const goalDistFromExit = between(exit, args.destination)
        const alreadyInReachAtExit =
          stopShort > 0 &&
          goalDistFromExit <= stopShort + TOLERANCE &&
          coverBetween(env.playFloor.solids, { at: exit, size: env.moverSize }, { at: args.destination }, [], "space", env.playFloor.levels) !== "total"
        const segDx = exit.x - entry.x
        const segDy = exit.y - entry.y
        const segLenSq = segDx * segDx + segDy * segDy
        const tProj = segLenSq > 1e-6 ? Math.max(0, Math.min(1, ((args.destination.x - entry.x) * segDx + (args.destination.y - entry.y) * segDy) / segLenSq)) : 0
        const distToLinkSeg2D = Math.hypot(args.destination.x - (entry.x + tProj * segDx), args.destination.y - (entry.y + tProj * segDy))
        const destinationIsPortal =
          stopShort === 0 &&
          !args.targetId &&
          (between(entry, args.destination) <= 3.5 || (distToLinkSeg2D <= 2.5 && Math.sqrt(segLenSq) <= 18))
        let afterSteps: PlanStep[] = []
        let afterCost = 0
        let finalGoal = exit
        if (!alreadyInReachAtExit && !destinationIsPortal && between(exit, args.destination) > 0.5) {
          const exitGoals = goalsFrom(exit, usedSwimApproach)
          const maxAfterCost = Number.isFinite(bestCompleteCost) ? Math.max(5, bestCompleteCost - approachCost) : undefined
          let afterRoute = findShortestGraphRoute({
            env,
            mover: args.mover,
            others: args.others,
            from: exit,
            goals: exitGoals,
            baseSpeed,
            budgetForAllMovement: Number.POSITIVE_INFINITY,
            isDash: false,
            allowSwim: usedSwimApproach,
            crawling,
            flying,
            hasItem: args.hasItem,
            forbiddenLinkIds: new Set([link.id]),
            preferLinksOverRawClimb: true,
            skipWindowShortcuts: true,
            ...(maxAfterCost !== undefined ? { maxCost: maxAfterCost } : {}),
          })
          if (!afterRoute && !usedSwimApproach) {
            afterRoute = findShortestGraphRoute({
              env,
              mover: args.mover,
              others: args.others,
              from: exit,
              goals: goalsFrom(exit, true),
              baseSpeed,
              budgetForAllMovement: Number.POSITIVE_INFINITY,
              isDash: false,
              allowSwim: true,
              crawling,
              flying,
              hasItem: args.hasItem,
              forbiddenLinkIds: new Set([link.id]),
              preferLinksOverRawClimb: true,
              skipWindowShortcuts: true,
              ...(maxAfterCost !== undefined ? { maxCost: maxAfterCost } : {}),
            })
          }
          if (!afterRoute) continue
          afterSteps = afterRoute.steps
          afterCost = afterRoute.fullCost
          finalGoal = afterRoute.goalPoint
        }

        const chosenCross = constraint.allowDash ? crossDash : crossNormal
        const checkNeeded = checkApplies(link.check, {
          hasClimbSpeed: env.hasClimbSpeed,
          hasSwimSpeed: env.swimSpeed,
          squeezing,
          dash: Boolean(constraint.allowDash),
        })
        const linkStep: PlanStep = {
          kind: "link",
          link,
          entry,
          exit,
          cost: chosenCross.costFeet,
          usesAllMovement: chosenCross.usesAllMovement,
          method: constraint.method && link.methods.includes(constraint.method) ? constraint.method : chosenCross.method,
          animation: chosenCross.animation,
          ...(chosenCross.peakZ !== undefined ? { peakZ: chosenCross.peakZ } : {}),
          squeezing,
          ...(checkNeeded && link.check
            ? { check: { linkId: link.id, linkLabel: link.label, check: link.check, ...(link.onFail ? { onFail: link.onFail } : {}) } }
            : {}),
        }
        const fullCost = round1(approachCost + crossNormal.costFeet + afterCost)
        const dashFullCost = round1(approachCost + crossDash.costFeet + afterCost)
        const travelOnly = approachCost + afterCost
        if (travelOnly < bestCompleteCost) bestCompleteCost = travelOnly
        const steps = [...approachRoute.steps, linkStep, ...afterSteps]
        const swimUsed = usedSwimApproach || approachRoute.steps.some((s) => s.kind === "walk" && s.swimming) || afterSteps.some((s) => s.kind === "walk" && s.swimming)
        candidates.push({
          link,
          entry,
          exit,
          route: { steps, fullCost: constraint.allowDash ? dashFullCost : fullCost, goalPoint: finalGoal, fellFeet: 0 },
          approachCost: round1(approachCost),
          crossCost: chosenCross.costFeet,
          afterCost: round1(afterCost),
          fullCost,
          dashFullCost,
          allMoveOkNow: crossNormal.ok && approachCost + crossNormal.costFeet + afterCost <= remainingBefore + 0.15,
          allMoveOkDash: crossDash.ok && approachCost + crossDash.costFeet + afterCost <= dashTotalBudget + 0.15,
          swimming: swimUsed,
        })
      }
    }

    if (!candidates.length) {
      return failResult(`No clear path reaches ${matching[0].label} and continues to the destination.`, {
        alternatives: computeAlternatives(constraint.viaLinkId, constraint.viaKind),
      })
    }

    // Prefer candidates reachable within budget, then dry over wet, then lowest cost.
    candidates.sort((a, b) => {
      const aOk = constraint.allowDash ? a.allMoveOkDash : a.allMoveOkNow
      const bOk = constraint.allowDash ? b.allMoveOkDash : b.allMoveOkNow
      if (aOk !== bOk) return aOk ? -1 : 1
      if (a.swimming !== b.swimming) return a.swimming ? 1 : -1
      return a.route.fullCost - b.route.fullCost
    })
    const best = candidates[0]
    const exec = executePlannedRoute(env, from, best.route, effectiveBudget, {
      crawling,
      allowSwim: best.swimming,
      flying,
    })
    const endpoint = exec.path[exec.path.length - 1] ?? from
    const reached = (constraint.allowDash ? best.allMoveOkDash : best.allMoveOkNow) && exec.reachedGoal
    const needsDash = !reached && best.allMoveOkDash
    const reachesEntry = !reached && best.approachCost <= remainingBefore + 0.1
    const threats = detectOpportunityThreats(env, args.mover, args.others, exec.path, args)

    let reason: string | undefined
    if (!reached) {
      if (reachesEntry && needsDash) {
        reason = `You can reach ${best.link.label} (${Math.round(best.approachCost)} ft), but crossing through it and reaching your target requires Dash (${Math.round(best.dashFullCost)} ft total, vs ${Math.round(remainingBefore)} ft remaining).`
      } else if (needsDash) {
        reason = `Going through ${best.link.label} takes ${Math.round(best.dashFullCost)} ft (${Math.round(remainingBefore)} ft remaining), which requires Dash.`
      } else {
        reason = `Going through ${best.link.label} requires ${Math.round(best.fullCost)} ft — out of reach even with Dash (${Math.round(dashTotalBudget)} ft).`
      }
    }

    return {
      ok: reached,
      reachable: reached,
      clamped: !reached && exec.cost > 0.25 && between(from, endpoint) > 0.25,
      blocked: false,
      needsDash,
      ...(reachesEntry ? { reachesEntry: true, entryPoint: roundPoint(best.entry), entryCost: best.approachCost } : {}),
      from,
      endpoint,
      path: exec.path,
      segments: exec.segments,
      cost: exec.cost,
      straightFeet: exec.straight,
      fullCost: best.route.fullCost,
      remainingBefore: round1(effectiveBudget),
      remainingAfter: round1(Math.max(0, effectiveBudget - exec.cost)),
      usedAllMovement: exec.usedAllMovement,
      usedLinkIds: exec.usedLinkIds,
      plannedLinkIds: exec.plannedLinkIds,
      difficultTerrain: exec.difficultTerrain,
      swimming: exec.swimming,
      swimmingExtraCost: exec.swimming && !env.swimSpeed,
      climbing: exec.climbing,
      crawling,
      squeezing: exec.squeezing,
      jumping: exec.jumping,
      flying,
      fellFeet: exec.fellFeet,
      checksRequired: exec.checksRequired,
      linkActionCost: exec.linkActionCost,
      opportunityAttackers: threats,
      ...(reason ? { reason } : {}),
      alternatives: reached ? [] : computeAlternatives(best.link.id, best.link.kind),
    }
  }

  // --- FLEXIBLE ROUTE SOLVER (destination only, no explicit portal constraint) ---
  const goalsDry = goalsFrom(from, allowSwimExplicit)
  const avoidDrops = !flying && constraint.method !== "drop" && constraint.method !== "jump"
  let planned = findShortestGraphRoute({
    env,
    mover: args.mover,
    others: args.others,
    from,
    goals: goalsDry,
    baseSpeed,
    budgetForAllMovement: effectiveBudget,
    isDash: Boolean(constraint.allowDash),
    allowSwim: allowSwimExplicit,
    crawling,
    flying,
    hasItem: args.hasItem,
    preferLinksOverRawClimb: false,
    skipDamagingDrops: avoidDrops,
  })
  // If no safe non-dropping route exists, allow ledge drops as a fallback. With none here the answer would be the same.
  if (!planned && avoidDrops && env.allLinks.some(hurtsToDrop)) {
    planned = findShortestGraphRoute({
      env,
      mover: args.mover,
      others: args.others,
      from,
      goals: goalsDry,
      baseSpeed,
      budgetForAllMovement: effectiveBudget,
      isDash: Boolean(constraint.allowDash),
      allowSwim: allowSwimExplicit,
      crawling,
      flying,
      hasItem: args.hasItem,
      preferLinksOverRawClimb: false,
    })
  }
  let usedSwim = allowSwimExplicit

  // If no dry route exists (e.g. target is across a river with no bridge or gangway), fall back to swimming.
  if (!planned && !allowSwimExplicit && env.water) {
    const goalsWet = goalsFrom(from, true)
    planned = findShortestGraphRoute({
      env,
      mover: args.mover,
      others: args.others,
      from,
      goals: goalsWet,
      baseSpeed,
      budgetForAllMovement: effectiveBudget,
      isDash: Boolean(constraint.allowDash),
      allowSwim: true,
      crawling,
      flying,
      hasItem: args.hasItem,
      preferLinksOverRawClimb: false,
    })
    usedSwim = Boolean(planned)
  }

  if (!planned) {
    // Completely walled off: clamp straight toward destination up to first solid.
    const swim: Swim | undefined = env.water ? { water: env.water, shut: !allowSwimExplicit && !env.swimSpeed, speed: env.swimSpeed, ...(env.frozen.length ? { frozen: env.frozen } : {}) } : undefined
    const directGoal = stopShort > 0 ? moveToward(args.destination, from, stopShort).at : args.destination
    const leg = walkOver(env.allSolids, from, directGoal, effectiveBudget, env.allRough, env.climb, swim)
    const end = roundPoint(leg.at)
    const path = between(from, end) > 0.1 ? [from, end] : [from]
    const threats = detectOpportunityThreats(env, args.mover, args.others, path, args)
    return failResult("No clear path leads to that destination.", {
      endpoint: end,
      path,
      segments: path.length > 1 ? [{ fromIndex: 0, toIndex: 1, method: crawling ? "crawl" : "walk", animation: crawling ? "crawl" : "walk" }] : [],
      cost: round1(leg.used),
      straightFeet: round1(between(from, end)),
      remainingAfter: round1(Math.max(0, effectiveBudget - leg.used)),
      clamped: path.length > 1,
      opportunityAttackers: threats,
      alternatives: computeAlternatives(),
    })
  }

  const exec = executePlannedRoute(env, from, planned, effectiveBudget, {
    crawling,
    allowSwim: usedSwim,
    flying,
  })
  const endpoint = exec.path[exec.path.length - 1] ?? from
  const reached = exec.reachedGoal
  const needsDash = !reached && planned.fullCost <= dashTotalBudget + 0.15
  const threats = detectOpportunityThreats(env, args.mover, args.others, exec.path, args)

  return {
    ok: reached,
    reachable: reached,
    clamped: !reached && exec.cost > 0.25 && between(from, endpoint) > 0.25,
    blocked: false,
    needsDash,
    from,
    endpoint,
    path: exec.path,
    segments: exec.segments,
    cost: exec.cost,
    straightFeet: exec.straight,
    fullCost: round1(planned.fullCost),
    remainingBefore: round1(effectiveBudget),
    remainingAfter: round1(Math.max(0, effectiveBudget - exec.cost)),
    usedAllMovement: exec.usedAllMovement,
    usedLinkIds: exec.usedLinkIds,
    plannedLinkIds: exec.plannedLinkIds,
    difficultTerrain: exec.difficultTerrain,
    swimming: exec.swimming,
    swimmingExtraCost: exec.swimming && !env.swimSpeed,
    climbing: exec.climbing,
    crawling,
    squeezing: exec.squeezing,
    jumping: exec.jumping,
    flying,
    fellFeet: exec.fellFeet,
    checksRequired: exec.checksRequired,
    linkActionCost: exec.linkActionCost,
    opportunityAttackers: threats,
    ...(!reached
      ? {
          reason: needsDash
            ? `Reaching that destination takes ${Math.round(planned.fullCost)} ft (${Math.round(remainingBefore)} ft remaining), which requires Dash.`
            : `Reaching that destination takes ${Math.round(planned.fullCost)} ft — out of reach this turn.`,
        }
      : {}),
    alternatives: reached ? [] : computeAlternatives(),
  }

  function solveJump(): TraversalSolveResult | undefined {
    const named = constraint.viaLinkId || constraint.viaKind ? env.allLinks.filter((link) => (constraint.viaLinkId ? link.id === constraint.viaLinkId : link.kind === constraint.viaKind)) : []
    const windows = env.allLinks.filter((link) => link.kind === "window")
    if (constraint.viaLinkId || constraint.viaKind) {
      const seen = named.filter((link) => link.state !== "hidden" && link.state !== "removed")
      if (!seen.length || seen.some((link) => link.kind !== "window")) return undefined
    }
    const why = (link: TraversalLink) => linkUnavailableReason(link, args.mover, args.others as readonly GuardBlocker[], { hasItem: (id) => moverHasItem(args.mover, id, args.hasItem), hasAbility })
    const leap = (to: Point, link?: TraversalLink): Leap | NoLeap =>
      leapTo({
        ground: { floor: env.playFloor, solids: env.allSolids, rough: env.allRough, climb: env.climb, standing: env.standing, ...(env.swimSpeed ? { swims: true } : {}), ...(env.frozen.length ? { frozen: env.frozen } : {}) },
        from,
        to,
        ...(link ? { link } : {}),
        jumps: jumpDistances(args.mover),
        size: env.moverSize,
        budget: effectiveBudget,
        dash: constraint.allowDash ? 0 : dashExtra,
        ranUp: args.mover.movementUsed ?? 0,
        ...(args.standingJump ? { standing: true } : {}),
      })
    const through = (links: readonly TraversalLink[]): Leap | NoLeap | undefined => {
      const ways = links
        .map((link) => ({ link, far: between2D(from, link.from) + between2D(link.from, args.destination) }))
        .sort((a, b) => a.far - b.far)
        .slice(0, 6)
      let best: Leap | NoLeap | undefined
      for (const { link } of ways) {
        const shut = why(link)
        const found: Leap | NoLeap = shut ? { ok: false, reason: shut } : leap(args.destination, link)
        const value = (one: Leap | NoLeap) => ("takeoff" in one ? (one.ok ? 0 : one.needsDash ? 1000 : 2000) + (one.short ? 500 : 0) + one.cost : 9000)
        if (!best || value(found) < value(best)) best = found
      }
      return best
    }
    let found: Leap | NoLeap | undefined
    if (named.length) found = through(named)
    else {
      const at = windowAt(windows, args.destination)
      found = at ? through([at]) : leap(args.destination)
      if (!found?.ok && !at) {
        // Too far for one jump, or a wall is in the way: over the first thing to be leapt, or in at a window, and on from there.
        const direct = found
        const line = between2D(from, args.destination)
        const crossed: Leap[] = []
        for (let step = 2; step < line; step += 1) {
          const spot = { x: from.x + ((args.destination.x - from.x) * step) / line, y: from.y + ((args.destination.y - from.y) * step) / line }
          if (solidAt(env.allSolids, spot) || env.inOpenWater(spot)) continue
          const before = { x: from.x + ((args.destination.x - from.x) * (step - 1)) / line, y: from.y + ((args.destination.y - from.y) * (step - 1)) / line }
          if (!solidAt(env.allSolids, before) && !env.inOpenWater(before)) continue
          const over = leap(spot)
          if (over.ok) crossed.push(over)
          break
        }
        const other = crossed[0] ?? through(windows.filter((link) => between2D(link.from, args.destination) <= line))
        if (other?.ok) found = other
        else found = direct
      }
    }
    if (!found || !("takeoff" in found)) return failResult(found?.reason ?? "There is nowhere to jump to there.", { alternatives: computeAlternatives(constraint.viaLinkId, constraint.viaKind) })
    const made = found
    const label = made.link?.label ?? "the jump"
    if (!made.ok) {
      return failResult(
        made.needsDash
          ? `That jump takes ${Math.round(made.cost)} ft (${Math.round(effectiveBudget)} ft remaining), which requires Dash.`
          : `That jump takes ${Math.round(made.cost)} ft with the way to it, out of reach this turn (${Math.round(effectiveBudget)} ft remaining).`,
        { blocked: false, needsDash: Boolean(made.needsDash), fullCost: round1(made.cost), jumping: true, alternatives: computeAlternatives(constraint.viaLinkId, constraint.viaKind) }
      )
    }
    const path = [from, ...made.walked.map(roundPoint)]
    const segments: MoveSegment[] = []
    // One in the water swims to the side and hauls out before they leap.
    const first = env.inOpenWater(from) ? ("swim" as const) : ("walk" as const)
    if (path.length > 1) segments.push({ fromIndex: 0, toIndex: path.length - 1, method: first, animation: first })
    const landing = roundPoint(made.landing)
    path.push(made.inside ? roundPoint(made.inside) : landing)
    segments.push({ fromIndex: path.length - 2, toIndex: path.length - 1, method: "jump", animation: "jump", peakZ: round1(made.peak), ...(made.link ? { linkId: made.link.id } : {}) })
    if (made.inside) {
      path.push(landing)
      segments.push({ fromIndex: path.length - 2, toIndex: path.length - 1, method: "walk", animation: "walk" })
    }
    const checksRequired: TraversalCheckRequired[] = []
    if (made.short) {
      checksRequired.push({
        linkId: made.link?.id ?? "jump",
        linkLabel: made.link ? `the jump to ${made.link.label}` : "a jump past what they can clear",
        check: { skill: "athletics", dc: STRETCH_DC },
        onFail: { stopBefore: true },
        short: roundPoint(made.short),
      })
    }
    if (made.link?.check && checkApplies(made.link.check, { hasClimbSpeed: env.hasClimbSpeed, hasSwimSpeed: env.swimSpeed, squeezing: false, dash: Boolean(constraint.allowDash) }))
      checksRequired.push({ linkId: made.link.id, linkLabel: label, check: made.link.check, ...(made.link.onFail ? { onFail: made.link.onFail } : {}) })
    // SRD 5.2.1, Long Jump: one who lands in Difficult Terrain keeps their feet with Dexterity (Acrobatics), DC 10.
    if (env.allRough.some((rough) => inSolid(rough.shape, landing))) checksRequired.push({ linkId: made.link?.id ?? "jump", linkLabel: "a landing on bad ground", check: { skill: "acrobatics", dc: 10 }, onFail: { prone: true, stopBefore: false } })
    let cost = made.cost
    let fellFeet = made.falls ? Math.round(made.falls) : 0
    const drop = dropAt(env.playFloor.drops, landing)
    if (drop && drop.feet > 0 && !made.link) fellFeet = Math.max(fellFeet, drop.feet)
    // Down on the far side with feet to spare, they go on to where they were bound.
    let reached = made.link || made.takesAll ? !args.targetId || between(landing, args.destination) <= stopShort + TOLERANCE : between2D(landing, args.destination) <= Math.max(stopShort, BASE_REACH) + TOLERANCE
    const beyond = between2D(landing, args.destination) > Math.max(stopShort, BASE_REACH) + TOLERANCE
    if (beyond && !made.takesAll && !checksRequired.length && effectiveBudget - cost > 1) {
      const onward = solveTraversal({ ...args, mover: { ...args.mover, position: landing }, budget: effectiveBudget - cost, dashExtra: 0, constraint: { routeIntent: "flexible" }, skipAlternatives: true })
      if (onward.path.length > 1 && !onward.swimming) {
        const start = path.length - 1
        path.push(...onward.path.slice(1))
        segments.push(...onward.segments.map((segment) => ({ ...segment, fromIndex: segment.fromIndex + start, toIndex: segment.toIndex + start })))
        cost += onward.cost
        reached = onward.reachable
      }
    }
    const spent = made.takesAll ? effectiveBudget : Math.min(cost, effectiveBudget)
    return {
      ok: reached,
      reachable: reached,
      clamped: !reached,
      blocked: false,
      needsDash: false,
      from,
      endpoint: path[path.length - 1],
      path,
      segments,
      cost: round1(spent),
      straightFeet: round1(path.reduce((sum, point, index) => sum + (index ? between(path[index - 1], point) : 0), 0)),
      fullCost: round1(cost),
      remainingBefore: round1(effectiveBudget),
      remainingAfter: round1(Math.max(0, effectiveBudget - spent)),
      usedAllMovement: Boolean(made.takesAll),
      usedLinkIds: made.link ? [made.link.id] : [],
      plannedLinkIds: made.link ? [made.link.id] : [],
      difficultTerrain: false,
      swimming: false,
      swimmingExtraCost: false,
      climbing: false,
      crawling: false,
      squeezing: false,
      jumping: true,
      ...(made.spell ? { jumpSpell: true as const } : {}),
      flying: false,
      fellFeet,
      checksRequired,
      linkActionCost: "none",
      opportunityAttackers: detectOpportunityThreats(env, args.mover, args.others, path, args),
      ...(!reached ? { reason: `They land there, with ${Math.round(effectiveBudget - spent)} ft left and farther to go.` } : {}),
      alternatives: [],
    }
  }
}
