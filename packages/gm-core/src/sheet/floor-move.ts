import type { Size } from "@d20/srd"
import { hasFled, isAway, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { meleeReachOf } from "./attack"
import { turnEffectRule } from "./class-rules"
import { type Afflicted, cannotAttack, cannotMove } from "./conditions"
import type { ReplyTarget } from "./encounter-mode"
import { dreadGround } from "./dread"
import { floorAreas, floorInPlay, roughGround } from "./floor-areas"
import type { HazardRuntimeState } from "./hazards-state"
import { itemIgnoresDifficultTerrain } from "./item-effects"
import { spellIgnoresDifficultTerrain } from "./late-rules"
import type { Place } from "./placement"
import { canReact, opportunityWeapon } from "./reactions"
import { areEnemies, makesWay, type Sided } from "./sides"
import { canSee, type Lighting } from "./sight"
import { movesThroughLarger } from "./species-traits"
import {
  BASE_REACH,
  between2D,
  type Climb,
  climbOf,
  coverBetween,
  type Crowd,
  crowdGround,
  type Floor,
  heightAt,
  inSolid,
  inWater,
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
  type Standing,
  standingRoom,
  type Swim,
  swimsFree,
  TOLERANCE,
  type Watcher,
  walkOver,
  waterSpans,
} from "./space"
import { cannotOpportunityAttackBySpell } from "./spell-effects"
import { activeSurfaces, frozenWaterShapes, surfaceRoughGround } from "./surface-reactions"
import { linkGuardBlocker, linkUnavailableReason, normalizeFloorLinks, type GuardBlocker } from "./traversal"
import { solveTraversal, type TraversalCheckRequired, type TraversalCreature, type TraversalMover } from "./traversal-solver"
import type { MoveSegment, RouteConstraint } from "./traversal-types"
import type { SpellEffect, TurnEffect } from "./turn-effect"

/**
 * Pure tactical floor-movement queries for the top-down floor plan:
 * - `reachableArea`: wall-aware reachable cells & perimeter outline accounting for walls, doorways, difficult terrain,
 *   swimming cost, climbing, and creatures blocking or crowding spaces.
 * - `movementPreview`: shortest legal path around walls/doorways (and cheaper detours around rough ground or water),
 *   exact feet cost, reachable vs. clamped endpoint, terrain flags, and Opportunity Attack threats along the path.
 */

export type FloorMover = Afflicted &
  Standing &
  Sided & {
    id: string
    name?: string
    turnEffects?: readonly TurnEffect[]
    spellEffects?: readonly SpellEffect[]
    movementUsed?: number
    dead?: true
    fled?: true
    hitPoints?: number
    healthPercent?: number
  }

export type FloorCreature = FloorMover

export type FloorMoveOptions = {
  /** Grid resolution in feet for `reachableArea` (and detour fallback). Defaults to 2.5 ft (auto-scaled for huge speeds). */
  cellSize?: number
  /** Whether combat rules (Opportunity Attacks) apply. Defaults to true. */
  fight?: boolean
  /** Whether the mover has taken the Disengage action this turn. */
  disengaged?: boolean
  /** Ambient lighting for enemy line-of-sight Opportunity Attack checks. */
  lighting?: Lighting
  /** Dynamic runtime ground hazards/surfaces (rubble, ice, grease, oil, fire, etc.). */
  hazards?: Partial<HazardRuntimeState>
  /** Encounter id used to filter dynamic surfaces when `hazards` is passed. */
  encounterId?: string
  /** Optional explicit/conditional/flexible traversal route constraint. */
  constraint?: RouteConstraint
  /** Treat mover as crawling while Prone (+1 ft/ft). */
  crawling?: boolean
  /** Move via Fly Speed in 3D. */
  flying?: boolean
}

export type ReachableCell = {
  x: number
  y: number
  cost: number
  difficult: boolean
  water: boolean
  occupied: boolean
}

export type ReachableEdge = {
  x1: number
  y1: number
  x2: number
  y2: number
}

export type ReachableArea = {
  origin: Point
  remainingSpeed: number
  cellSize: number
  cells: ReachableCell[]
  /** Outer boundary segments separating reachable cells from unreachable space (walls or speed limit). */
  outline: ReachableEdge[]
  hasDifficultTerrain: boolean
  hasWater: boolean
}

export type OpportunityThreat = {
  id: string
  name: string
  at: Point
  reach: number
  size: Size
  /** Point along the previewed path where the mover leaves this enemy's reach. */
  leaveAt: Point
}

export type MovementPreview = {
  from: Point
  destination: Point
  /** Final reachable point (equals `destination` when reachable, or clamped along the path when past remaining Speed or blocked). */
  endpoint: Point
  /** Legal polyline starting at `from` and ending at `endpoint`. */
  path: Point[]
  /** Exact movement cost in feet along `path`, rounded to 0.1 ft. */
  cost: number
  /** Whole-foot rounded cost for HUD display (e.g. `15 / 30 ft`). */
  feet: number
  /** Geometric distance walked in feet along `path` (less than `cost` when crossing Difficult Terrain or Swimming). */
  straightFeet: number
  /** Full movement cost in feet to reach `destination` with unlimited Speed, or undefined if completely walled off. */
  fullCost?: number
  remainingSpeed: number
  feetRemaining: number
  /** True when the mover reaches `destination` within `remainingSpeed` and can legally end their move there. */
  reachable: boolean
  /** True when the path was clamped short of `destination` (out of Speed or stopped at a wall) yet still makes progress. */
  clamped: boolean
  /** True when `destination` is inside a solid, occupied by a creature, or sealed behind walls with no path. */
  blocked: boolean
  /** True when the previewed path crosses Difficult Terrain (spell areas, rubble, ice, or passable hostile spaces). */
  difficultTerrain: boolean
  /** True when the previewed path crosses open (non-frozen) water. */
  swimming: boolean
  /** True when crossing open water incurs Swimming's extra movement cost (mover lacks Swim Speed / Fly Speed). */
  swimmingExtraCost: boolean
  /** True when the previewed path climbs over a low solid obstacle. */
  climbing: boolean
  /** True when the previewed path crawls while Prone. */
  crawling?: boolean
  /** True when the previewed path squeezes through a narrower opening. */
  squeezing?: boolean
  /** True when the previewed path involves a jump. */
  jumping?: boolean
  /** True when the previewed path requires Dash to complete. */
  needsDash?: boolean
  /** Per-segment traversal metadata matching indices in `path`. */
  segments?: MoveSegment[]
  /** Traversal link IDs crossed along the previewed path. */
  usedLinkIds?: string[]
  /** Checks required to traverse links on the previewed path. */
  checksRequired?: TraversalCheckRequired[]
  /** Explanation when blocked or unaffordable. */
  reason?: string
  /** Enemies who would trigger an Opportunity Attack along the previewed path. */
  opportunityAttackers: OpportunityThreat[]
}

export type MoveDestination = {
  at: Point
  placeId?: string
  placeLabel?: string
  cost: number
  feet: number
  remainingSpeed: number
  difficultTerrain: boolean
  swimming: boolean
  swimmingExtraCost: boolean
  opportunityAttackers: OpportunityThreat[]
  /** Structured ReplyTarget compatible with Convex hosted tables and site turns. */
  target: ReplyTarget
  /** Natural player action text populated/dispatched into the active turn. */
  text: string
}

const DEFAULT_CELL_SIZE = 2.5
const MAX_GRID_RADIUS = 28
const MAX_LOCAL_GRID_CELLS = 2600
const SQRT2 = Math.SQRT2

const round2 = (value: number): number => Math.round(value * 100) / 100 + 0
const round1 = (value: number): number => Math.round(value * 10) / 10 + 0
const roundPoint = (point: Point): Point => ({ x: round2(point.x), y: round2(point.y), ...(point.z ? { z: round2(point.z) } : {}) })
const beyondSquare = (size: Size | undefined): number => Math.max(0, spaceOf(size) - 5) / 2

type BoxedSolid = { solid: Solid; x0: number; x1: number; y0: number; y1: number; climbable: boolean }
type BoxedRough = { rough: Rough; x0: number; x1: number; y0: number; y1: number }

function solidBounds(solid: Solid): { x0: number; x1: number; y0: number; y1: number } {
  const r = solid.kind === "circle" ? solid.radius : Math.hypot(solid.halfWidth, solid.halfDepth)
  return { x0: solid.x - r, x1: solid.x + r, y0: solid.y - r, y1: solid.y + r }
}

function ringBounds(ring: readonly Point[]): { x0: number; x1: number; y0: number; y1: number } {
  let x0 = Number.POSITIVE_INFINITY
  let x1 = Number.NEGATIVE_INFINITY
  let y0 = Number.POSITIVE_INFINITY
  let y1 = Number.NEGATIVE_INFINITY
  for (const p of ring) {
    if (p.x < x0) x0 = p.x
    if (p.x > x1) x1 = p.x
    if (p.y < y0) y0 = p.y
    if (p.y > y1) y1 = p.y
  }
  return { x0, x1, y0, y1 }
}

const boxesOverlap = (a: { x0: number; x1: number; y0: number; y1: number }, b: { x0: number; x1: number; y0: number; y1: number }) =>
  a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1

const isClimbable = (solid: Solid, climb: Climb): boolean => solid.top !== undefined && solid.top <= climb.height

type MoveContext = {
  from: Point
  mover: FloorMover
  others: FloorCreature[]
  everyone: FloorCreature[]
  playFloor: Floor
  combinedFloor: Floor
  allSolids: Solid[]
  allRough: Rough[]
  standing: Point[]
  climb: Climb
  swimSpeed: boolean
  water: Floor["water"]
  frozen: Solid[]
  swimOpt: Swim | undefined
  onIce: (point: Point) => boolean
  inOpenWater: (point: Point) => boolean
}

function buildMoveContext(floor: Floor, mover: FloorMover, creatures: readonly FloorCreature[], options?: FloorMoveOptions): MoveContext | undefined {
  const from = mover.position
  if (!from) return undefined
  const others = creatures.filter((c) => c.id !== mover.id && Boolean(c.position) && !isAway(c) && !isDead(c) && !hasFled(c))
  const everyone: FloorCreature[] = [mover, ...others]
  const playFloor = floorInPlay(floor, everyone)
  const surfaces =
    playFloor.hazards?.length || options?.hazards?.surfaces?.length
      ? activeSurfaces({
          floor: playFloor,
          characters: everyone as Parameters<typeof activeSurfaces>[0]["characters"],
          state: options?.hazards,
          encounterId: options?.encounterId,
        })
      : []
  const frozen = frozenWaterShapes(surfaces)
  const ignoresRough = itemIgnoresDifficultTerrain(mover.sheet) || spellIgnoresDifficultTerrain(mover) || heightAt(from) > 0
  const baseRough = ignoresRough ? [] : [...roughGround(floorAreas(everyone)), ...surfaceRoughGround(surfaces)]
  const climb = climbOf(mover)
  const swimSpeed = swimsFree(mover)
  const walker = { size: sizeOf(mover), nimble: movesThroughLarger(mover) }
  const crowd: Crowd[] = others.flatMap((other) =>
    other.position
      ? [{ at: other.position, size: sizeOf(other), ally: makesWay(other, mover), incapacitated: isIncapacitated(other) || isDown(other) }]
      : []
  )
  const ground = crowdGround(walker, crowd)
  const guardSolids: Solid[] = []
  for (const link of normalizeFloorLinks(playFloor)) {
    if (!linkGuardBlocker(link, mover, others as readonly GuardBlocker[])) continue
    const dx = link.to.x - link.from.x
    const dy = link.to.y - link.from.y
    guardSolids.push({
      id: `guard:${link.id}`,
      kind: "rect",
      x: (link.from.x + link.to.x) / 2,
      y: (link.from.y + link.to.y) / 2,
      halfWidth: 0.4,
      halfDepth: Math.max(2, (link.width ?? 4) / 2),
      turn: Math.atan2(-dy, dx),
      climbable: false,
    })
  }
  const barred = dreadGround(mover, others)
  const allSolids = [...playFloor.solids, ...ground.solids, ...guardSolids, ...barred]
  const allRough = ignoresRough ? [] : [...baseRough, ...ground.rough]
  const combinedFloor: Floor = ground.solids.length || barred.length ? { ...playFloor, solids: allSolids } : playFloor
  const standing = others.flatMap((other) => (other.position ? [other.position] : []))
  const water = playFloor.water?.length ? playFloor.water : undefined
  const onIce = (point: Point) => frozen.some((shape) => inSolid(shape, point))
  const inOpenWater = (point: Point) => Boolean(water && inWater(water, point) && !onIce(point))
  const swimOpt: Swim | undefined = water ? { water, shut: false, speed: swimSpeed, ...(frozen.length ? { frozen } : {}) } : undefined
  return { from, mover, others, everyone, playFloor, combinedFloor, allSolids, allRough, standing, climb, swimSpeed, water, frozen, swimOpt, onIce, inOpenWater }
}

// Lightweight binary min-heap keyed by numeric distance.
class MinHeap {
  private nodes: number[] = []
  private costs: number[] = []

  get size(): number {
    return this.nodes.length
  }

  push(node: number, cost: number): void {
    let i = this.nodes.length
    this.nodes.push(node)
    this.costs.push(cost)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (this.costs[p] <= cost) break
      this.nodes[i] = this.nodes[p]
      this.costs[i] = this.costs[p]
      i = p
    }
    this.nodes[i] = node
    this.costs[i] = cost
  }

  pop(): { node: number; cost: number } {
    const node = this.nodes[0]
    const cost = this.costs[0]
    const lastNode = this.nodes.pop() as number
    const lastCost = this.costs.pop() as number
    if (this.nodes.length > 0) {
      let i = 0
      const len = this.nodes.length
      while (true) {
        const l = i * 2 + 1
        const r = l + 1
        let smallest = i
        if (l < len && this.costs[l] < lastCost) smallest = l
        if (r < len && this.costs[r] < (smallest === i ? lastCost : this.costs[l])) smallest = r
        if (smallest === i) break
        this.nodes[i] = this.nodes[smallest]
        this.costs[i] = this.costs[smallest]
        i = smallest
      }
      this.nodes[i] = lastNode
      this.costs[i] = lastCost
    }
    return { node, cost }
  }
}

function makeStepEvaluator(ctx: MoveContext, box: { x0: number; x1: number; y0: number; y1: number }) {
  const localSolids: BoxedSolid[] = []
  for (const solid of ctx.allSolids) {
    const b = solidBounds(solid)
    if (boxesOverlap(b, box)) localSolids.push({ solid, ...b, climbable: isClimbable(solid, ctx.climb) })
  }
  const localRough: BoxedRough[] = []
  for (const rough of ctx.allRough) {
    const b = solidBounds(rough.shape)
    if (boxesOverlap(b, box)) localRough.push({ rough, ...b })
  }
  const localWater = (ctx.water ?? []).filter((ring) => boxesOverlap(ringBounds(ring), box))
  const localFrozen = ctx.frozen.filter((shape) => boxesOverlap(solidBounds(shape), box))
  const localSwim: Swim | undefined = localWater.length
    ? { water: localWater, shut: false, speed: ctx.swimSpeed, ...(localFrozen.length ? { frozen: localFrozen } : {}) }
    : undefined

  const isBlockedPoint = (point: Point): boolean => {
    for (const entry of localSolids) {
      if (entry.climbable) continue
      if (point.x < entry.x0 || point.x > entry.x1 || point.y < entry.y0 || point.y > entry.y1) continue
      if (inSolid(entry.solid, point) && !inSolid(entry.solid, ctx.from)) return true
    }
    return false
  }

  const stepCost = (a: Point, b: Point, maxBudget: number): number | undefined => {
    const d = between2D(a, b)
    if (d > maxBudget + 1e-6) return undefined
    if (d < 1e-9) return 0
    const segBox = { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) }
    const hitSolids: Solid[] = []
    for (const entry of localSolids) {
      if (!boxesOverlap(entry, segBox)) continue
      hitSolids.push(entry.solid)
    }
    const hitRough: Rough[] = []
    for (const entry of localRough) {
      if (!boxesOverlap(entry, segBox)) continue
      hitRough.push(entry.rough)
    }
    const checkWater = Boolean(localSwim && !ctx.swimSpeed)
    if (!hitSolids.length && !hitRough.length && !checkWater) return d
    const leg = walkOver(hitSolids, a, b, maxBudget + 1e-4, hitRough, ctx.climb, checkWater ? localSwim : undefined)
    if (leg.blocked || between2D(leg.at, b) > 1e-2 || leg.used > maxBudget + 1e-5) return undefined
    return leg.used
  }

  return { localSolids, localRough, localWater, localFrozen, localSwim, isBlockedPoint, stepCost }
}

// Merge collinear adjacent grid boundary edges so the SVG outline stays minimal and crisp.
function mergeOutlineEdges(edges: ReachableEdge[]): ReachableEdge[] {
  const horizontal = new Map<string, { y: number; a: number; b: number }[]>()
  const vertical = new Map<string, { x: number; a: number; b: number }[]>()
  for (const e of edges) {
    if (Math.abs(e.y1 - e.y2) < 1e-6) {
      const y = round2(e.y1)
      const key = String(y)
      const list = horizontal.get(key) ?? []
      list.push({ y, a: Math.min(e.x1, e.x2), b: Math.max(e.x1, e.x2) })
      horizontal.set(key, list)
    } else {
      const x = round2(e.x1)
      const key = String(x)
      const list = vertical.get(key) ?? []
      list.push({ x, a: Math.min(e.y1, e.y2), b: Math.max(e.y1, e.y2) })
      vertical.set(key, list)
    }
  }
  const merged: ReachableEdge[] = []
  for (const list of horizontal.values()) {
    list.sort((u, v) => u.a - v.a)
    let cur = list[0]
    for (let i = 1; i < list.length; i++) {
      const next = list[i]
      if (next.a <= cur.b + 1e-4) cur = { y: cur.y, a: cur.a, b: Math.max(cur.b, next.b) }
      else {
        merged.push({ x1: round2(cur.a), y1: cur.y, x2: round2(cur.b), y2: cur.y })
        cur = next
      }
    }
    merged.push({ x1: round2(cur.a), y1: cur.y, x2: round2(cur.b), y2: cur.y })
  }
  for (const list of vertical.values()) {
    list.sort((u, v) => u.a - v.a)
    let cur = list[0]
    for (let i = 1; i < list.length; i++) {
      const next = list[i]
      if (next.a <= cur.b + 1e-4) cur = { x: cur.x, a: cur.a, b: Math.max(cur.b, next.b) }
      else {
        merged.push({ x1: cur.x, y1: round2(cur.a), x2: cur.x, y2: round2(cur.b) })
        cur = next
      }
    }
    merged.push({ x1: cur.x, y1: round2(cur.a), x2: cur.x, y2: round2(cur.b) })
  }
  return merged
}

/**
 * Wall-aware reachable region/grid for a mover's remaining Speed, accounting for walls, doorways, difficult terrain
 * (spell areas, set hazards, passable hostile spaces), swimming cost, climbing, and blocking creatures.
 */
export function reachableArea(
  floor: Floor,
  mover: FloorMover,
  remainingSpeed: number,
  creatures: readonly FloorCreature[] = [],
  options?: FloorMoveOptions
): ReachableArea {
  const requestedCell = options?.cellSize !== undefined ? Math.max(1, Math.min(10, options.cellSize)) : DEFAULT_CELL_SIZE
  const origin = mover.position ? roundPoint(mover.position) : { x: 0, y: 0 }
  const budget = cannotMove(mover) ? 0 : Math.max(0, remainingSpeed)
  if (!mover.position || budget <= 0) {
    return { origin, remainingSpeed: 0, cellSize: requestedCell, cells: [], outline: [], hasDifficultTerrain: false, hasWater: false }
  }
  const ctx = buildMoveContext(floor, mover, creatures, options)
  if (!ctx) {
    return { origin, remainingSpeed: 0, cellSize: requestedCell, cells: [], outline: [], hasDifficultTerrain: false, hasWater: false }
  }

  let cellSize = requestedCell
  let radius = Math.ceil(budget / cellSize)
  if (options?.cellSize === undefined && radius > MAX_GRID_RADIUS) {
    cellSize = Math.ceil((budget / (MAX_GRID_RADIUS - 2)) * 2) / 2
    radius = Math.ceil(budget / cellSize)
  }
  const side = radius * 2 + 1
  const gridCount = side * side
  const margin = cellSize * 2
  const searchBox = { x0: ctx.from.x - budget - margin, x1: ctx.from.x + budget + margin, y0: ctx.from.y - budget - margin, y1: ctx.from.y + budget + margin }
  const { isBlockedPoint, stepCost } = makeStepEvaluator(ctx, searchBox)

  const gridIndex = (ix: number, iy: number) => iy * side + ix
  const gridPoint = (ix: number, iy: number): Point => ({ x: ctx.from.x + (ix - radius) * cellSize, y: ctx.from.y + (iy - radius) * cellSize })

  // Include doorway endpoints as portal nodes so narrow doorways between grid lines are always traversable.
  const extraPoints: Point[] = []
  const extraEdges: Map<number, number[]> = new Map()
  const addEdge = (a: number, b: number) => {
    const la = extraEdges.get(a)
    if (la) la.push(b)
    else extraEdges.set(a, [b])
    const lb = extraEdges.get(b)
    if (lb) lb.push(a)
    else extraEdges.set(b, [a])
  }
  const connectToNearbyGrid = (nodeIdx: number, pt: Point) => {
    const fx = (pt.x - ctx.from.x) / cellSize + radius
    const fy = (pt.y - ctx.from.y) / cellSize + radius
    const x0 = Math.max(0, Math.floor(fx))
    const x1 = Math.min(side - 1, Math.ceil(fx))
    const y0 = Math.max(0, Math.floor(fy))
    const y1 = Math.min(side - 1, Math.ceil(fy))
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) {
        addEdge(nodeIdx, gridIndex(ix, iy))
      }
    }
  }
  for (const [doorA, doorB] of ctx.playFloor.doors) {
    if (between2D(ctx.from, doorA) > budget + margin && between2D(ctx.from, doorB) > budget + margin) continue
    if (isBlockedPoint(doorA) || isBlockedPoint(doorB)) continue
    const idxA = gridCount + extraPoints.length
    extraPoints.push(doorA)
    const idxB = gridCount + extraPoints.length
    extraPoints.push(doorB)
    addEdge(idxA, idxB)
    connectToNearbyGrid(idxA, doorA)
    connectToNearbyGrid(idxB, doorB)
  }
  // Include usable TraversalLink portals (windows, gates, crawlspaces, ropes, stairs, etc.) on the same level.
  for (const link of normalizeFloorLinks(ctx.playFloor)) {
    if (link.kind === "door") continue
    if (Math.abs((link.from.z ?? 0) - heightAt(ctx.from)) > 2.5 || Math.abs((link.to.z ?? 0) - heightAt(ctx.from)) > 2.5) continue
    if (linkUnavailableReason(link, ctx.mover, ctx.others as readonly GuardBlocker[])) continue
    if (between2D(ctx.from, link.from) > budget + margin && between2D(ctx.from, link.to) > budget + margin) continue
    if (isBlockedPoint(link.from) || isBlockedPoint(link.to)) continue
    const idxA = gridCount + extraPoints.length
    extraPoints.push(link.from)
    const idxB = gridCount + extraPoints.length
    extraPoints.push(link.to)
    addEdge(idxA, idxB)
    connectToNearbyGrid(idxA, link.from)
    connectToNearbyGrid(idxB, link.to)
  }

  const totalNodes = gridCount + extraPoints.length
  const dist = new Float64Array(totalNodes)
  dist.fill(Number.POSITIVE_INFINITY)
  const blockedCache = new Int8Array(gridCount) // 0 = unknown, 1 = clear, -1 = blocked
  const gridBlocked = (ix: number, iy: number): boolean => {
    const idx = gridIndex(ix, iy)
    const cached = blockedCache[idx]
    if (cached !== 0) return cached < 0
    const blocked = isBlockedPoint(gridPoint(ix, iy))
    blockedCache[idx] = blocked ? -1 : 1
    return blocked
  }

  const pointOf = (idx: number): Point => (idx < gridCount ? gridPoint(idx % side, Math.floor(idx / side)) : extraPoints[idx - gridCount])

  const startIdx = gridIndex(radius, radius)
  dist[startIdx] = 0
  blockedCache[startIdx] = 1
  const heap = new MinHeap()
  heap.push(startIdx, 0)

  const DIRS: readonly (readonly [number, number, number])[] = [
    [1, 0, cellSize],
    [-1, 0, cellSize],
    [0, 1, cellSize],
    [0, -1, cellSize],
    [1, 1, cellSize * SQRT2],
    [1, -1, cellSize * SQRT2],
    [-1, 1, cellSize * SQRT2],
    [-1, -1, cellSize * SQRT2],
  ]

  while (heap.size > 0) {
    const { node: u, cost: d } = heap.pop()
    if (d > dist[u] + 1e-7) continue
    const ptU = pointOf(u)

    if (u < gridCount) {
      const ux = u % side
      const uy = Math.floor(u / side)
      for (const [dx, dy, minLen] of DIRS) {
        if (d + minLen > budget + 1e-5) continue
        const vx = ux + dx
        const vy = uy + dy
        if (vx < 0 || vx >= side || vy < 0 || vy >= side) continue
        if (gridBlocked(vx, vy)) continue
        // Avoid diagonal corner-cutting between two touching solid cells.
        if (dx !== 0 && dy !== 0 && gridBlocked(ux + dx, uy) && gridBlocked(ux, uy + dy)) continue
        const v = gridIndex(vx, vy)
        if (d + minLen >= dist[v] - 1e-6) continue
        const step = stepCost(ptU, gridPoint(vx, vy), budget - d)
        if (step === undefined) continue
        const nextCost = d + step
        if (nextCost < dist[v] - 1e-6) {
          dist[v] = nextCost
          heap.push(v, nextCost)
        }
      }
    }

    const portals = extraEdges.get(u)
    if (portals) {
      for (const v of portals) {
        if (v < gridCount && gridBlocked(v % side, Math.floor(v / side))) continue
        const ptV = pointOf(v)
        const minLen = between2D(ptU, ptV)
        if (d + minLen > budget + 1e-5 || d + minLen >= dist[v] - 1e-6) continue
        const step = stepCost(ptU, ptV, budget - d)
        if (step === undefined) continue
        const nextCost = d + step
        if (nextCost < dist[v] - 1e-6) {
          dist[v] = nextCost
          heap.push(v, nextCost)
        }
      }
    }
  }

  const cells: ReachableCell[] = []
  const rawEdges: ReachableEdge[] = []
  const reachableFlag = new Uint8Array(gridCount)
  const half = cellSize / 2
  let hasDifficultTerrain = false
  let hasWater = false

  for (let iy = 0; iy < side; iy++) {
    for (let ix = 0; ix < side; ix++) {
      const idx = gridIndex(ix, iy)
      const cost = dist[idx]
      if (cost > budget + 1e-4) continue
      reachableFlag[idx] = 1
      const pt = gridPoint(ix, iy)
      const difficult = ctx.allRough.some((r) => inSolid(r.shape, pt))
      const water = ctx.inOpenWater(pt)
      const occupied = ctx.standing.some((other) => between2D(other, pt) < BASE_REACH - 1e-6)
      if (difficult) hasDifficultTerrain = true
      if (water) hasWater = true
      cells.push({ x: round2(pt.x), y: round2(pt.y), cost: round1(cost), difficult, water, occupied })
    }
  }

  for (let iy = 0; iy < side; iy++) {
    for (let ix = 0; ix < side; ix++) {
      if (!reachableFlag[gridIndex(ix, iy)]) continue
      const pt = gridPoint(ix, iy)
      const x0 = pt.x - half
      const x1 = pt.x + half
      const y0 = pt.y - half
      const y1 = pt.y + half
      if (iy === 0 || !reachableFlag[gridIndex(ix, iy - 1)]) rawEdges.push({ x1: x0, y1: y0, x2: x1, y2: y0 })
      if (iy === side - 1 || !reachableFlag[gridIndex(ix, iy + 1)]) rawEdges.push({ x1: x0, y1: y1, x2: x1, y2: y1 })
      if (ix === 0 || !reachableFlag[gridIndex(ix - 1, iy)]) rawEdges.push({ x1: x0, y1: y0, x2: x0, y2: y1 })
      if (ix === side - 1 || !reachableFlag[gridIndex(ix + 1, iy)]) rawEdges.push({ x1: x1, y1: y0, x2: x1, y2: y1 })
    }
  }

  return {
    origin,
    remainingSpeed: round1(budget),
    cellSize,
    cells,
    outline: mergeOutlineEdges(rawEdges),
    hasDifficultTerrain,
    hasWater,
  }
}

// Local Dijkstra fallback for complex multi-turn mazes or cheaper detours around Difficult Terrain / Water.
function gridPathToGoal(ctx: MoveContext, goal: Point, maxSearchBudget: number, requestedCell?: number): { waypoints: Point[]; cost: number } | undefined {
  const straight = between2D(ctx.from, goal)
  const pad = Math.min(30, Math.max(15, Math.min(maxSearchBudget, straight) * 0.6))
  const minX = Math.min(ctx.from.x, goal.x) - pad
  const maxX = Math.max(ctx.from.x, goal.x) + pad
  const minY = Math.min(ctx.from.y, goal.y) - pad
  const maxY = Math.max(ctx.from.y, goal.y) + pad
  const spanX = maxX - minX
  const spanY = maxY - minY
  let cellSize = requestedCell ?? DEFAULT_CELL_SIZE
  const estCells = (spanX / cellSize + 1) * (spanY / cellSize + 1)
  if (estCells > MAX_LOCAL_GRID_CELLS) {
    cellSize = Math.ceil(Math.sqrt((spanX * spanY) / MAX_LOCAL_GRID_CELLS) * 2) / 2
  }
  const cols = Math.max(3, Math.ceil(spanX / cellSize) + 1)
  const rows = Math.max(3, Math.ceil(spanY / cellSize) + 1)
  const gridCount = cols * rows
  const { isBlockedPoint, stepCost } = makeStepEvaluator(ctx, { x0: minX - cellSize, x1: maxX + cellSize, y0: minY - cellSize, y1: maxY + cellSize })

  const gridIndex = (ix: number, iy: number) => iy * cols + ix
  const gridPoint = (ix: number, iy: number): Point => ({ x: minX + ix * cellSize, y: minY + iy * cellSize })

  const extraPoints: Point[] = [ctx.from, goal]
  const startNode = gridCount
  const goalNode = gridCount + 1
  const extraEdges = new Map<number, number[]>()
  const addEdge = (a: number, b: number) => {
    const la = extraEdges.get(a)
    if (la) la.push(b)
    else extraEdges.set(a, [b])
    const lb = extraEdges.get(b)
    if (lb) lb.push(a)
    else extraEdges.set(b, [a])
  }
  const connectPoint = (nodeIdx: number, pt: Point) => {
    const fx = (pt.x - minX) / cellSize
    const fy = (pt.y - minY) / cellSize
    const x0 = Math.max(0, Math.floor(fx))
    const x1 = Math.min(cols - 1, Math.ceil(fx))
    const y0 = Math.max(0, Math.floor(fy))
    const y1 = Math.min(rows - 1, Math.ceil(fy))
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) {
        addEdge(nodeIdx, gridIndex(ix, iy))
      }
    }
  }
  connectPoint(startNode, ctx.from)
  connectPoint(goalNode, goal)
  addEdge(startNode, goalNode)

  for (const [doorA, doorB] of ctx.playFloor.doors) {
    if (doorA.x < minX || doorA.x > maxX || doorA.y < minY || doorA.y > maxY) {
      if (doorB.x < minX || doorB.x > maxX || doorB.y < minY || doorB.y > maxY) continue
    }
    if (isBlockedPoint(doorA) || isBlockedPoint(doorB)) continue
    const idxA = gridCount + extraPoints.length
    extraPoints.push(doorA)
    const idxB = gridCount + extraPoints.length
    extraPoints.push(doorB)
    addEdge(idxA, idxB)
    connectPoint(idxA, doorA)
    connectPoint(idxB, doorB)
  }

  const totalNodes = gridCount + extraPoints.length
  const dist = new Float64Array(totalNodes)
  dist.fill(Number.POSITIVE_INFINITY)
  const prev = new Int32Array(totalNodes)
  prev.fill(-1)
  const blockedCache = new Int8Array(gridCount)
  const gridBlocked = (ix: number, iy: number): boolean => {
    const idx = gridIndex(ix, iy)
    const cached = blockedCache[idx]
    if (cached !== 0) return cached < 0
    const blocked = isBlockedPoint(gridPoint(ix, iy))
    blockedCache[idx] = blocked ? -1 : 1
    return blocked
  }
  const pointOf = (idx: number): Point => (idx < gridCount ? gridPoint(idx % cols, Math.floor(idx / cols)) : extraPoints[idx - gridCount])

  dist[startNode] = 0
  const heap = new MinHeap()
  heap.push(startNode, between2D(ctx.from, goal))
  const cap = Math.max(maxSearchBudget * 2, straight * 4, 120)

  const DIRS: readonly (readonly [number, number])[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]

  while (heap.size > 0) {
    const { node: u } = heap.pop()
    const d = dist[u]
    if (u === goalNode) break
    if (d > cap) continue
    const ptU = pointOf(u)

    if (u < gridCount) {
      const ux = u % cols
      const uy = Math.floor(u / cols)
      for (const [dx, dy] of DIRS) {
        const vx = ux + dx
        const vy = uy + dy
        if (vx < 0 || vx >= cols || vy < 0 || vy >= rows) continue
        if (gridBlocked(vx, vy)) continue
        if (dx !== 0 && dy !== 0 && gridBlocked(ux + dx, uy) && gridBlocked(ux, uy + dy)) continue
        const v = gridIndex(vx, vy)
        const ptV = gridPoint(vx, vy)
        const minLen = dx !== 0 && dy !== 0 ? cellSize * SQRT2 : cellSize
        if (d + minLen >= dist[v] - 1e-6 || d + minLen > cap) continue
        const step = stepCost(ptU, ptV, cap - d)
        if (step === undefined) continue
        const nextCost = d + step
        if (nextCost < dist[v] - 1e-6) {
          dist[v] = nextCost
          prev[v] = u
          heap.push(v, nextCost + between2D(ptV, goal))
        }
      }
    }

    const portals = extraEdges.get(u)
    if (portals) {
      for (const v of portals) {
        if (v < gridCount && gridBlocked(v % cols, Math.floor(v / cols))) continue
        const ptV = pointOf(v)
        const minLen = between2D(ptU, ptV)
        if (d + minLen >= dist[v] - 1e-6 || d + minLen > cap) continue
        const step = stepCost(ptU, ptV, cap - d)
        if (step === undefined) continue
        const nextCost = d + step
        if (nextCost < dist[v] - 1e-6) {
          dist[v] = nextCost
          prev[v] = u
          heap.push(v, nextCost + between2D(ptV, goal))
        }
      }
    }
  }

  if (!Number.isFinite(dist[goalNode])) return undefined

  const raw: Point[] = []
  for (let cur = goalNode; cur >= 0 && cur !== startNode; cur = prev[cur]) raw.unshift(pointOf(cur))
  // String-pull smoothing: drop intermediate grid points when skipping them is clear and no more expensive.
  const smooth: Point[] = []
  let anchor = ctx.from
  let i = 0
  while (i < raw.length) {
    let furthest = i
    let segChainCost = stepCost(anchor, raw[i], cap) ?? Number.POSITIVE_INFINITY
    for (let j = i + 1; j < raw.length; j++) {
      const nextStep = stepCost(raw[j - 1], raw[j], cap)
      if (nextStep === undefined) break
      segChainCost += nextStep
      const direct = stepCost(anchor, raw[j], segChainCost + 1e-4)
      if (direct !== undefined && direct <= segChainCost + 1e-4) {
        furthest = j
      }
    }
    smooth.push(raw[furthest])
    anchor = raw[furthest]
    i = furthest + 1
  }
  const walked = walkWaypoints(ctx, smooth, Number.POSITIVE_INFINITY)
  return { waypoints: smooth, cost: walked.used }
}

function walkWaypoints(
  ctx: MoveContext,
  waypoints: readonly Point[],
  budget: number
): { at: Point; used: number; path: Point[]; blocked: boolean } {
  let at: Point = { ...ctx.from }
  const limit = Math.max(0, budget)
  let spent = 0
  const path: Point[] = [roundPoint(ctx.from)]
  let blocked = false
  for (const target of waypoints) {
    const remaining = Number.isFinite(limit) ? Math.max(0, limit - spent) : Number.POSITIVE_INFINITY
    const leg = walkOver(ctx.allSolids, at, target, remaining, ctx.allRough, ctx.climb, ctx.swimOpt)
    if (leg.used > 1e-6 || between2D(at, leg.at) > 1e-6) {
      path.push(roundPoint(leg.at))
    }
    spent += leg.used
    at = leg.at
    if (leg.blocked || between2D(at, target) > 1e-3 || (Number.isFinite(limit) && limit - spent <= 1e-6)) {
      if (leg.blocked) blocked = true
      break
    }
  }
  return { at, used: spent, path, blocked }
}

// Compute the nearest point on a 2D segment (from -> to) to `point`.
function nearestOnSegment2D(from: Point, to: Point, point: Point): Point {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const lenSq = dx * dx + dy * dy
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / lenSq))
  return { x: from.x + t * dx, y: from.y + t * dy }
}

// Point along segment (from -> to) where the mover crosses out of the watcher's reach circle.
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

function findOpportunityThreats(ctx: MoveContext, path: readonly Point[], options?: FloorMoveOptions): OpportunityThreat[] {
  if (path.length < 2) return []
  if (options?.fight === false) return []
  const effectDisengaged = (ctx.mover.turnEffects ?? []).some((effect) => Boolean(turnEffectRule(effect.id)?.disengages))
  if (options?.disengaged || effectDisengaged) return []

  const moverSize = sizeOf(ctx.mover)
  type ThreatWatcher = Watcher & { other: FloorCreature; size: Size }
  const initialWatchers: ThreatWatcher[] = ctx.others.flatMap((other): ThreatWatcher[] => {
    const placed = placedOf(other)
    if (!placed) return []
    if (!areEnemies(other, ctx.mover)) return []
    // Dragged creatures cannot make Opportunity Attacks against the grappler moving them.
    if ((other.conditions ?? []).some((entry) => entry.id === "grappled" && entry.source === ctx.mover.id)) return []
    const hasRules = Boolean(other.statBlock || other.sheet)
    if (hasRules && !opportunityWeapon(other)) return []
    const reach = hasRules ? meleeReachOf(other) : BASE_REACH
    const reactive =
      canReact(other) &&
      !cannotAttack(other, ctx.mover) &&
      !cannotOpportunityAttackBySpell(other) &&
      !(other.turnEffects ?? []).some((effect) => turnEffectRule(effect.id)?.barsOpportunityAttacks)
    if (!reactive) return []
    if (!canSee(other, ctx.mover, ctx.everyone, options?.lighting)) return []
    return [{ ...placed, other, size: placed.size ?? "Medium", reach, hostile: true, canReact: true, seesMover: true }]
  })

  if (!initialWatchers.length) return []

  const remaining = new Map(initialWatchers.map((w) => [w.other.id, w]))
  const threats: OpportunityThreat[] = []

  for (let i = 0; i < path.length - 1; i++) {
    if (!remaining.size) break
    const legFrom = path[i]
    const legTo = path[i + 1]
    const triggered = opportunityAttackers({ from: legFrom, to: legTo, size: moverSize }, [...remaining.values()])
    for (const watcher of triggered) {
      const closest = nearestOnSegment2D(legFrom, legTo, watcher.at)
      // Solid wall between the enemy and the mover's approach blocks sight and melee reach.
      if (coverBetween(ctx.playFloor.solids, { at: watcher.at, size: watcher.size }, { at: closest, size: moverSize }) === "total") continue
      const threshold = watcher.reach + beyondSquare(moverSize) + beyondSquare(watcher.size) + TOLERANCE
      const leaveAt = roundPoint(exitPointOnSegment(legFrom, legTo, watcher.at, threshold))
      threats.push({
        id: watcher.other.id,
        name: watcher.other.name ?? watcher.other.id,
        at: roundPoint(watcher.at),
        reach: watcher.reach,
        size: watcher.size,
        leaveAt,
      })
      remaining.delete(watcher.other.id)
    }
  }

  return threats
}

// If a clamped endpoint lands inside another living creature's space, back off along the path to the last clear spot.
function clearEndpoint(ctx: MoveContext, path: readonly Point[]): { path: Point[]; used: number } {
  const occupied = (pt: Point) => ctx.standing.some((other) => between2D(other, pt) < BASE_REACH - 1e-6)
  if (path.length < 2 || !occupied(path[path.length - 1])) {
    const rewalked = walkWaypoints(ctx, path.slice(1), Number.POSITIVE_INFINITY)
    return { path: [...path], used: rewalked.used }
  }
  const trimmed = [...path]
  while (trimmed.length >= 2) {
    const end = trimmed[trimmed.length - 1]
    const prev = trimmed[trimmed.length - 2]
    if (!occupied(end)) break
    const segLen = between2D(prev, end)
    if (segLen < 0.25) {
      trimmed.pop()
      continue
    }
    const steps = Math.max(4, Math.ceil(segLen / 0.5))
    let found: Point | undefined
    for (let s = steps - 1; s >= 1; s--) {
      const t = s / steps
      const cand = { x: prev.x + (end.x - prev.x) * t, y: prev.y + (end.y - prev.y) * t }
      if (!occupied(cand) && !solidAt(ctx.allSolids, cand)) {
        found = roundPoint(cand)
        break
      }
    }
    if (found) {
      trimmed[trimmed.length - 1] = found
      break
    }
    trimmed.pop()
  }
  const rewalked = walkWaypoints(ctx, trimmed.slice(1), Number.POSITIVE_INFINITY)
  return { path: trimmed, used: rewalked.used }
}

/**
 * Compute the shortest legal path from `mover` to `destination` around walls/doorways (and cheaper detours around
 * Difficult Terrain or Water), exact movement cost in feet, reachable vs. clamped endpoint, terrain flags, and which
 * enemies would trigger an Opportunity Attack along the path.
 */
export function movementPreview(
  floor: Floor,
  mover: FloorMover,
  destination: Point,
  remainingSpeed: number,
  creatures: readonly FloorCreature[] = [],
  options?: FloorMoveOptions
): MovementPreview {
  const from = mover.position ? roundPoint(mover.position) : { x: 0, y: 0 }
  const dest = roundPoint(destination)
  const budget = cannotMove(mover) ? 0 : Math.max(0, remainingSpeed)
  const empty = (blocked: boolean): MovementPreview => ({
    from,
    destination: dest,
    endpoint: from,
    path: [from],
    cost: 0,
    feet: 0,
    straightFeet: 0,
    remainingSpeed: round1(budget),
    feetRemaining: round1(budget),
    reachable: !blocked && between2D(from, dest) <= TOLERANCE,
    clamped: false,
    blocked,
    difficultTerrain: false,
    swimming: false,
    swimmingExtraCost: false,
    climbing: false,
    opportunityAttackers: [],
  })

  if (!mover.position) return empty(true)
  const hasExplicitLinksOrConstraint = Boolean(
    floor.links?.length ||
      floor.levels?.length ||
      floor.connectors?.length ||
      options?.constraint?.viaLinkId ||
      options?.constraint?.viaKind ||
      options?.constraint?.method ||
      options?.crawling ||
      options?.flying
  )
  if (hasExplicitLinksOrConstraint) {
    const solved = solveTraversal({
      floor,
      mover: mover as TraversalMover,
      others: creatures as readonly TraversalCreature[],
      destination: dest,
      budget,
      ...(options?.constraint ? { constraint: options.constraint } : {}),
      ...(options?.crawling ? { crawling: true } : {}),
      ...(options?.flying ? { flying: true } : {}),
      fight: options?.fight,
      disengaged: options?.disengaged,
      lighting: options?.lighting,
      hazards: options?.hazards,
      encounterId: options?.encounterId,
    })
    return {
      from: solved.from,
      destination: dest,
      endpoint: solved.endpoint,
      path: solved.path,
      cost: solved.cost,
      feet: Math.round(solved.cost),
      straightFeet: solved.straightFeet,
      ...(solved.fullCost !== undefined ? { fullCost: solved.fullCost } : {}),
      remainingSpeed: round1(budget),
      feetRemaining: solved.remainingAfter,
      reachable: solved.reachable,
      clamped: solved.clamped,
      blocked: solved.blocked,
      difficultTerrain: solved.difficultTerrain,
      swimming: solved.swimming,
      swimmingExtraCost: solved.swimmingExtraCost,
      climbing: solved.climbing,
      ...(solved.crawling ? { crawling: true } : {}),
      ...(solved.squeezing ? { squeezing: true } : {}),
      ...(solved.jumping ? { jumping: true } : {}),
      ...(solved.needsDash ? { needsDash: true } : {}),
      ...(solved.segments.length ? { segments: solved.segments } : {}),
      ...(solved.usedLinkIds.length ? { usedLinkIds: solved.usedLinkIds } : {}),
      ...(solved.checksRequired.length ? { checksRequired: solved.checksRequired } : {}),
      ...(solved.reason ? { reason: solved.reason } : {}),
      opportunityAttackers: solved.opportunityAttackers,
    }
  }
  const ctx = buildMoveContext(floor, mover, creatures, options)
  if (!ctx) return empty(true)
  if (between2D(ctx.from, dest) < 0.25) return empty(false)
  if (budget <= 0) {
    return { ...empty(true), clamped: false, reachable: false, blocked: true }
  }

  const blockingSolids = ctx.allSolids.filter((s) => !isClimbable(s, ctx.climb) && !inSolid(s, ctx.from))
  const destInSolid = Boolean(solidAt(blockingSolids, dest))
  const destOccupied = ctx.standing.some((other) => between2D(other, dest) < BASE_REACH - 1e-6)
  const goal = destInSolid || destOccupied ? standingRoom(blockingSolids, ctx.standing, ctx.from, dest) : dest
  const goalInSolid = Boolean(solidAt(blockingSolids, goal))

  // Candidate A: exact continuous visibility graph around walls, doorways, waypoints, and obstacle corners.
  let bestWaypoints: Point[] | undefined
  let bestFullCost: number | undefined
  if (!goalInSolid) {
    const routed = routeThrough(ctx.combinedFloor, ctx.from, goal, ctx.climb, ctx.swimOpt)
    if (routed) {
      const full = walkWaypoints(ctx, routed, Number.POSITIVE_INFINITY)
      if (!full.blocked && between2D(full.at, goal) <= TOLERANCE) {
        bestWaypoints = routed
        bestFullCost = full.used
      }
    }
  }

  // Candidate B: local grid Dijkstra when visibility graph didn't reach `goal` (deep maze) OR when Difficult Terrain /
  // Water added extra cost that a detour might beat.
  const straightDist = between2D(ctx.from, goal)
  const needsGridCheck =
    !goalInSolid &&
    (bestFullCost === undefined || ((ctx.allRough.length > 0 || (Boolean(ctx.water) && !ctx.swimSpeed)) && bestFullCost > straightDist + 0.5))
  if (needsGridCheck) {
    const gridFound = gridPathToGoal(ctx, goal, Math.max(budget, bestFullCost ?? straightDist * 2), options?.cellSize)
    if (gridFound && (bestFullCost === undefined || gridFound.cost < bestFullCost - 0.1)) {
      bestWaypoints = gridFound.waypoints
      bestFullCost = gridFound.cost
    }
  }

  // Walk the winning route (or straight toward `dest` if completely walled off) up to `budget`.
  const planned = bestWaypoints ?? [dest]
  const rawWalk = walkWaypoints(ctx, planned, budget)
  const cleaned = clearEndpoint(ctx, rawWalk.path)
  const path = cleaned.path
  const endpoint = path[path.length - 1] ?? from
  const used = Math.min(budget, cleaned.used)

  let straightFeet = 0
  let difficultTerrain = false
  let swimming = false
  let climbing = false
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i]
    const b = path[i + 1]
    straightFeet += between2D(a, b)
    if (!difficultTerrain && ctx.allRough.some((r) => Boolean(spanThrough(r.shape, a, b)) || inSolid(r.shape, b))) {
      difficultTerrain = true
    }
    if (!swimming && ctx.water) {
      const spans = waterSpans(ctx.water, a, b)
      const hasOpenSpan = spans.some(([s0, s1]) => {
        const mid = { x: a.x + (b.x - a.x) * ((s0 + s1) / 2), y: a.y + (b.y - a.y) * ((s0 + s1) / 2) }
        return !ctx.onIce(mid)
      })
      if (hasOpenSpan || ctx.inOpenWater(b)) swimming = true
    }
    if (!climbing && ctx.playFloor.solids.some((s) => isClimbable(s, ctx.climb) && !inSolid(s, a) && Boolean(spanThrough(s, a, b)))) {
      climbing = true
    }
  }

  const reachable = !destInSolid && !destOccupied && !rawWalk.blocked && bestFullCost !== undefined && between2D(endpoint, dest) <= TOLERANCE && used <= budget + 1e-3
  const blocked = destInSolid || destOccupied || bestFullCost === undefined || (rawWalk.blocked && between2D(endpoint, dest) > TOLERANCE)
  const clamped = !reachable && used > 0.25 && between2D(from, endpoint) > 0.25
  const threats = findOpportunityThreats(ctx, path, options)

  return {
    from,
    destination: dest,
    endpoint,
    path,
    cost: round1(used),
    feet: Math.round(used),
    straightFeet: round1(straightFeet),
    ...(bestFullCost !== undefined ? { fullCost: round1(bestFullCost) } : {}),
    remainingSpeed: round1(budget),
    feetRemaining: round1(Math.max(0, budget - used)),
    reachable,
    clamped,
    blocked,
    difficultTerrain,
    swimming,
    swimmingExtraCost: swimming && !ctx.swimSpeed,
    climbing,
    opportunityAttackers: threats,
  }
}

/** Prefix used to encode exact floor coordinates inside `ReplyTarget.id` (keeps Convex validator intact). */
export const MOVE_TARGET_PREFIX = "at:"

/** Encode a floor coordinate `(x, y)` in feet into a Convex- and host-compatible `ReplyTarget`. */
export function encodeMoveTarget(at: Point, label: string): ReplyTarget {
  const x = round1(at.x)
  const y = round1(at.y)
  return {
    id: `${MOVE_TARGET_PREFIX}${x},${y}`,
    kind: "place",
    label: label.slice(0, 100),
  }
}

/** Decode a floor coordinate from `ReplyTarget.id`, or undefined if not a map coordinate target. */
export function decodeMoveTarget(id: string | undefined): Point | undefined {
  if (!id || !id.startsWith(MOVE_TARGET_PREFIX)) return undefined
  const body = id.slice(MOVE_TARGET_PREFIX.length)
  const comma = body.indexOf(",")
  if (comma <= 0 || comma === body.length - 1) return undefined
  const x = Number(body.slice(0, comma))
  const y = Number(body.slice(comma + 1))
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined
  return { x, y }
}

// Floor plan coordinates: north is -y, south is +y, east is +x, west is -x.
function compassDirection(from: Point, to: Point): string {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const angle = Math.atan2(dy, dx)
  const octant = Math.round((angle * 4) / Math.PI)
  switch (((octant % 8) + 8) % 8) {
    case 0:
      return "east"
    case 1:
      return "southeast"
    case 2:
      return "south"
    case 3:
      return "southwest"
    case 4:
      return "west"
    case 5:
      return "northwest"
    case 6:
      return "north"
    default:
      return "northeast"
  }
}

/**
 * Build a structured `MoveDestination` from a confirmed `MovementPreview`, with a clean human-readable description
 * and a structured `ReplyTarget` carrying the exact destination coordinates into the active turn.
 */
export function buildMoveDestination(preview: MovementPreview, places: readonly Pick<Place, "id" | "label" | "at">[] = []): MoveDestination {
  const feet = preview.feet
  const nearest = places
    .map((place) => ({ place, dist: between2D(preview.endpoint, place.at) }))
    .sort((a, b) => a.dist - b.dist)[0]
  const dir = compassDirection(preview.from, preview.endpoint)
  let placeId: string | undefined
  let placeLabel: string | undefined
  let label: string
  let text: string

  if (nearest && nearest.dist <= BASE_REACH) {
    placeId = nearest.place.id
    placeLabel = nearest.place.label
    label = `${nearest.place.label} · ${feet} ft`
    text = `I move ${feet} feet to ${nearest.place.label}.`
  } else if (nearest && nearest.dist <= 40) {
    const away = Math.round(nearest.dist)
    label = `${feet} ft ${dir} (${away} ft from ${nearest.place.label})`
    text = `I move ${feet} feet ${dir}, stopping ${away} feet from ${nearest.place.label}.`
  } else {
    label = `Move ${feet} ft ${dir}`
    text = `I move ${feet} feet ${dir}.`
  }

  return {
    at: preview.endpoint,
    ...(placeId ? { placeId, placeLabel } : {}),
    cost: preview.cost,
    feet,
    remainingSpeed: preview.remainingSpeed,
    difficultTerrain: preview.difficultTerrain,
    swimming: preview.swimming,
    swimmingExtraCost: preview.swimmingExtraCost,
    opportunityAttackers: preview.opportunityAttackers,
    target: encodeMoveTarget(preview.endpoint, label),
    text,
  }
}
