import type { Size } from "@d20/srd"
import { isAway, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { movementEffects } from "./actions"
import type { Afflicted } from "./conditions"
import { dreadCrossed, dreadGround } from "./dread"
import { floorAreas, floorInPlay, fogBlocked, roughGround, sightBlocked } from "./floor-areas"
import type { HazardRuntimeState } from "./hazards-state"
import { itemIgnoresDifficultTerrain } from "./item-effects"
import { spellIgnoresDifficultTerrain } from "./late-rules"
import { type JumpKind, resolveJump } from "./jump"
import { LONG_WAY } from "./leap"
import type { EncounterFloor, Place } from "./placement"
import { type RoomSpot, roomSpot } from "./room"
import { areEnemies, makesWay } from "./sides"
import { blindsightReaches, type Lighting, lightAt, seesThrough, type SightCreature } from "./sight"
import { movesThroughLarger } from "./species-traits"
import {
  BASE_REACH,
  between,
  type Crowd,
  climbOf,
  edgeGap,
  flySpeedOf,
  heightAt,
  heightOf,
  inWater,
  movementBudgetOf,
  moveToward,
  type Point,
  pushed,
  type Rough,
  type Solid,
  type Standing,
  sizeOf,
  speedOf,
  solidAt,
  spaceOf,
  spanThrough,
  standingRoom,
  stopShortFor,
  swimsFree,
  walk,
  walkOver,
} from "./space"
import { activeSurfaces, frozenWaterShapes, pointInSurface, surfaceRoughGround } from "./surface-reactions"
import { bodyRoom, levelSpot, levelUnder, ON_TOP, type Stance, standable, standSpot } from "./stand-spot"
import { solveTraversal, type TraversalCheckRequired, type TraversalCreature, type TraversalMover, type TraversalSolveResult } from "./traversal-solver"
import { visibleTraversalLinks } from "./traversal"
import type { MoveSegment, RouteConstraint, TraversalLink } from "./traversal-types"
import type { TurnEffect } from "./turn-effect"

/**
 * Where a move is read as going: to a named place or to someone, by id, or straight away from someone, and no farther
 * than some feet. With `spot` it goes to that spot of a room (./room `RoomSpot`): the room `to` names, or the one the
 * mover stands in, and as far from `away` as that spot goes.
 */
export type MoveAsk = {
  to?: string
  away?: string
  feet?: number
  spot?: RoomSpot
  /** How they stand to what `to` names (./stand-spot `Stance`): behind the crate, in its doorway, between it and `other`. */
  stance?: Stance
  /** Who or what the stance is taken against, by id: the guard one hides behind a crate from, the hero kept from a door. */
  other?: string
  jump?: JumpKind
  running?: boolean
  at?: Point
  /** Explicit/conditional/flexible route & traversal method constraint. */
  constraint?: RouteConstraint
  /** Crawl while Prone (+1 ft/ft). */
  crawling?: boolean
  /** Move via Fly Speed in 3D. */
  flying?: boolean
  /** Target altitude in feet when flying. */
  altitude?: number
}

/**
 * The spot of a room a move asks for, as a place to go to: in the room of the place or the one `to` names, else the
 * mover's own, nearest the mover or farthest from the one `away` names. None when the move names no spot, or the
 * floor there is open ground with no room to read.
 */
function spotPlace(floor: EncounterFloor, ask: MoveAsk, mover: Standing, others: readonly Other[]): Place | undefined {
  if (!ask.spot || !mover.position) return undefined
  const named = ask.to ? (floor.places.find((entry) => entry.id === ask.to)?.at ?? others.find((other) => other.id === ask.to)?.position) : undefined
  const awayFrom = ask.away ? others.find((other) => other.id === ask.away)?.position : undefined
  const taken = others.flatMap((other) => (other.position && !isAway(other) && !isDead(other) ? [other.position] : []))
  const at = roomSpot({ floor, from: named ?? mover.position, spot: ask.spot, mover: mover.position, ...(awayFrom ? { awayFrom } : {}), size: sizeOf(mover), taken })
  return at ? { id: ask.spot, label: ask.spot, at } : undefined
}

/**
 * A move as the engine made it: where the character now stands, the feet it took, and the points it walked through,
 * the last of them where it stands. `teleport`: it walked nothing, and its one point is where it landed (`takeTeleport`).
 */
// `dash` marks a move made with the Dash action, which the stage plays as a run.
export type Moved = {
  at: Point
  feet: number
  path: Point[]
  teleport?: true
  dash?: true
  segments?: MoveSegment[]
  usedLinkIds?: string[]
  squeezing?: boolean
  crawling?: boolean
  fellFeet?: number
  checksRequired?: TraversalCheckRequired[]
  /** The Jump spell's one leap of the turn was spent on it. */
  jumpSpell?: true
  /** Who or what they turn to as they stop, by id. */
  faces?: string
}

type Mover = Afflicted & Standing & { id?: string; turnEffects?: readonly TurnEffect[]; movementUsed?: number }
type Other = Standing & { id: string; conditions?: readonly { id: string; source?: string }[]; dead?: true; fled?: true }

const SIZE_RANK: Record<Size, number> = { Tiny: 0, Small: 1, Medium: 2, Large: 3, Huge: 4, Gargantuan: 5 }

/** SRD 5.2.1 (p. 183): Moving a Grappled creature halves the grappler's Speed unless the creature is Tiny or two or more sizes smaller. */
function isDraggingHeavy(mover: Mover, others: readonly Other[]): boolean {
  if (!mover.id) return false
  const moverRank = SIZE_RANK[sizeOf(mover)]
  return others.some((other) => {
    if (other.id === mover.id || other.dead || other.fled) return false
    if (!(other.conditions ?? []).some((entry) => entry.id === "grappled" && entry.source === mover.id)) return false
    const otherSize = sizeOf(other)
    return otherSize !== "Tiny" && moverRank - SIZE_RANK[otherSize] < 2
  })
}

// To the hundredth of a foot, with no -0 from a point worked out by sine and cosine.
const rounded = (point: Point): Point => ({ x: Math.round(point.x * 100) / 100 + 0, y: Math.round(point.y * 100) / 100 + 0, ...(point.z ? { z: Math.round(point.z * 100) / 100 } : {}) })

// Static set fire fixtures (braziers, hearths) are skirted during voluntary walks so approaching a named
// landmark beside a brazier stands safely at its edge instead of stepping onto the coals. Forced moves,
// jumps, teleports, and dynamic combat fire patches still resolve normally.
const FIRE_MARGIN = 0.35

function padFireSolid(shape: Solid): Solid {
  return shape.kind === "circle"
    ? { kind: "circle", x: shape.x, y: shape.y, radius: shape.radius + FIRE_MARGIN }
    : { kind: "rect", x: shape.x, y: shape.y, halfWidth: shape.halfWidth + FIRE_MARGIN, halfDepth: shape.halfDepth + FIRE_MARGIN, turn: shape.turn }
}

function stepOutsideFire(target: Point, from: Point, fires: readonly Solid[]): Point {
  let out = target
  for (const fire of fires) {
    if (!pointInSurface(padFireSolid(fire), out)) continue
    if (fire.kind === "circle") {
      let dx = out.x - fire.x
      let dy = out.y - fire.y
      let dist = Math.hypot(dx, dy)
      if (dist < 1e-6) {
        dx = from.x - fire.x
        dy = from.y - fire.y
        dist = Math.hypot(dx, dy)
      }
      const ux = dist > 1e-6 ? dx / dist : 0
      const uy = dist > 1e-6 ? dy / dist : 1
      const clear = fire.radius + FIRE_MARGIN + 0.15
      out = { x: fire.x + ux * clear, y: fire.y + uy * clear }
    } else {
      const cos = Math.cos(fire.turn)
      const sin = Math.sin(fire.turn)
      const ref = Math.hypot(out.x - fire.x, out.y - fire.y) < 1e-6 ? from : out
      const dx = ref.x - fire.x
      const dy = ref.y - fire.y
      const lx = dx * cos - dy * sin
      const ly = dx * sin + dy * cos
      const clearW = fire.halfWidth + FIRE_MARGIN + 0.15
      const clearD = fire.halfDepth + FIRE_MARGIN + 0.15
      const gapX = clearW - Math.abs(lx)
      const gapY = clearD - Math.abs(ly)
      const nx = gapX <= gapY ? (lx >= 0 ? clearW : -clearW) : lx
      const ny = gapX <= gapY ? ly : ly >= 0 ? clearD : -clearD
      out = { x: fire.x + nx * cos + ny * sin, y: fire.y - nx * sin + ny * cos }
    }
  }
  return out
}

// The ways of crossing that go through an opening named, and do not stop at it.
const CROSSES: ReadonlySet<string> = new Set(["climb", "vault", "jump", "crawl", "squeeze", "drop"])

/**
 * The place a move names. An opening may be named like any place, a window by the id its route has: one goes up to it,
 * on their own side, or through it when that is the way they go. "I jump in at the middle window" names no more than
 * the window, and lands inside it.
 */
export function placeAsked(floor: EncounterFloor, ask: MoveAsk, from: Point | undefined): Place | undefined {
  const named = ask.to ? floor.places.find((entry) => entry.id === ask.to) : undefined
  const { viaLinkId, viaKind, method } = ask.constraint ?? {}
  if (named || !from || ask.at || (ask.to === undefined && (ask.away || ask.spot || (!viaLinkId && !viaKind)))) return named
  const far = (link: TraversalLink) => Math.min(between(from, link.from), between(from, link.to))
  const link = visibleTraversalLinks(floor)
    .filter((entry) => (ask.to !== undefined ? entry.id === ask.to : viaLinkId ? entry.id === viaLinkId : entry.kind === viaKind))
    .sort((a, b) => far(a) - far(b))[0]
  if (!link) return undefined
  const through = ask.to === undefined || viaLinkId === link.id || viaKind === link.kind || (method !== undefined && CROSSES.has(method)) || ask.jump === "long"
  const [near, beyond] = between(from, link.from) <= between(from, link.to) ? [link.from, link.to] : [link.to, link.from]
  return { id: link.id, label: link.label, at: through ? beyond : near }
}

/**
 * The spot a move to a place, or to stand some way to someone, ends at (./stand-spot `standSpot`). None for a plain
 * walk up to someone, which ends within reach of them, for one who means to get on top of a thing, or where there is
 * no room: the walk then goes for the mark itself.
 */
export function destinationOf(args: { floor: EncounterFloor; mover: Mover; others: readonly Other[]; ask: MoveAsk; place?: Place }): Point | undefined {
  const { floor, mover, ask, place } = args
  const from = mover.position
  const method = ask.constraint?.method
  if (!from || ask.at || ask.jump || ask.flying || ask.altitude !== undefined || method === "climb" || method === "vault" || method === "jump" || method === "drop" || method === "fly") return undefined
  const here = args.others.filter((other) => other.id !== mover.id && other.position && !isAway(other))
  const at = (id: string | undefined) => (id ? (here.find((other) => other.id === id)?.position ?? floor.places.find((entry) => entry.id === id)?.at) : undefined)
  const someone = !place && ask.stance && ask.stance !== "beside" ? here.find((other) => other.id === ask.to)?.position : undefined
  const to = place?.at ?? someone
  // A goal in the water is swum to.
  if (!to || inWater(floor.water, to)) return undefined
  // Behind a thing or a friend, with no one named to be behind it from, is out of the way of the nearest enemy.
  const enemy =
    ask.stance === "behind" && !ask.other
      ? here
          .filter((other) => areEnemies(mover, other) && !isDown(other) && !isDead(other) && other.position !== someone)
          .sort((a, b) => between(a.position as Point, to) - between(b.position as Point, to))[0]?.position
      : undefined
  const other = at(ask.other) ?? enemy
  return standSpot({
    floor,
    to,
    walker: from,
    others: here.filter((entry) => !isDead(entry) && entry.position !== someone).map((entry) => entry.position as Point),
    ...(ask.stance ? { stance: ask.stance } : {}),
    ...(other ? { other } : {}),
    ...(someone ? { creature: true } : {}),
  })
}

/**
 * The feet a character can still move this turn: their Speed, less 10 when Slowed and half when they stood from Prone
 * as the turn began or are dragging a Grappled creature, twice with Dash, less any feet already spent this turn (`movementUsed`), and none for one who
 * cannot move.
 */
export const moveBudget = (mover: Mover, others: readonly Other[] = [], dash = false): number => {
  const effects = movementEffects(mover, [...others, mover] as Parameters<typeof movementEffects>[1])
  const full = movementBudgetOf(mover, { ...effects, dash: dash || effects.dashed, halved: effects.halved || isDraggingHeavy(mover, others) })
  if (full <= 0) return 0
  const bonus = effects.extraHalfSpeed ? Math.floor((speedOf(mover) ?? 0) / 2) : 0
  return Math.max(0, full + bonus - Math.max(0, mover.movementUsed ?? 0))
}

/**
 * A character's move on their turn, before they act. They walk toward the place or the creature named, or straight
 * away from one, by the floor's ways, as far as their movement goes: their Speed, twice it with Dash, none for one who
 * cannot move, Difficult Terrain costing double. Walking to a creature stops within 5 feet of them, and never on anyone.
 * Water is not walked into, and a move stops at its edge: unless it is bound for a place or a creature in water, and
 * then it swims, each foot costing 1 extra, and 2 extra in Difficult Terrain, but for one with a Swim Speed or wings
 * (SRD 5.2.1, Swimming). With no move named, `close`
 * walks them to within reach of the one they attack in melee, when that one is out of reach. None when they stay where
 * they are, or have no position.
 *
 * Thalbern, Speed 30, 45 feet from Reinhard: asked to close, he walks 30 feet and stands 15 from him. With Dash he
 * walks 40 and stands within 5. Backing up the bank from the Mordava, he stops at the water's edge, and to reach Reinhard
 * 10 feet out in the river he swims, the 10 feet costing 20. `extra` is feet a Bonus Action adds to a move that can be made at all (Instinctive
 * Pounce).
 *
 * `hide` is the Hide action, taken out of sight of the enemies it names by id. A hider goes to the place named when the
 * move reaches it and one may hide there (`hidingCover`), and else into the nearest cover their move reaches
 * (`coverToHide`). None when no cover is in reach, or they are in cover already: `mayHide` tells which.
 */
export function takeMove(args: MoveArgs): Moved | undefined {
  const from = args.mover.position
  if (!from) return undefined
  // One who stands on a crate steps down off it as they go.
  const perched = heightAt(from) > 0 && !levelUnder(args.floor, from) && perch(args.floor.solids, from) !== undefined
  const mover = perched ? { ...args.mover, position: { x: from.x, y: from.y } } : args.mover
  const walked = footing({ ...args, mover }, moveTaken({ ...args, mover }))
  const taken = (args.leaps && walked && shortCut({ ...args, mover }, walked)) || walked
  // No one goes nearer to what they are Frightened of of their own will (./dread).
  const moved = taken && dreadCrossed(mover, args.others, taken.path) ? undefined : taken
  const { to, other } = args.ask ?? {}
  // Beside a thing one looks at it, and in someone's way one looks at them.
  const thing = args.floor.places.find((place) => place.id === to && !!solidAt(args.floor.solids, place.at))
  const faces = other ?? thing?.id
  return moved && faces ? { ...moved, faces } : moved
}

// The leap that gets one in a hurry where they walked to, when the way round is far longer and they clear it with no roll.
// The elven spearman at the tug's stern, told to vault the rail at Thalbern on the bank below, went 111 feet round by the
// gangway to him.
function shortCut(args: MoveArgs, walked: Moved): Moved | undefined {
  const { ask } = args
  if (!ask?.to || ask.constraint || ask.jump || ask.away || ask.spot || ask.stance || ask.feet || ask.flying || ask.crawling || args.hide || walked.feet < LONG_WAY) return undefined
  const jump: MoveArgs = { ...args, ask: { to: ask.to, jump: "long", constraint: { method: "jump", routeIntent: "flexible" } } }
  const leapt = footing(jump, moveTaken(jump))
  if (!leapt || leapt.checksRequired?.length || leapt.fellFeet || leapt.jumpSpell || walked.feet - leapt.feet < LONG_WAY) return undefined
  // It must leave them where the walk would have: by the one or the thing they were going to, and not across a wall from it.
  return between(leapt.at, walked.at) <= 2 * BASE_REACH && !inWater(args.floor.water, leapt.at) ? leapt : undefined
}

// The top of the low thing under a point, for one who stands on it or would: a crate, a table, a rail.
const perch = (solids: readonly Solid[], at: Point): number | undefined => {
  const top = solidAt(solids, { x: at.x, y: at.y })?.top
  return top !== undefined && (!heightAt(at) || Math.abs(heightAt(at) - top) < 0.5) ? top : undefined
}

// A move that ends in something solid is put right: one who meant to climb or jump up stands on top of it, and anyone
// else, as one whose feet ran out half way over a rail, stops at its edge. One whose feet ran out on someone's toes
// stops a step before them (SRD 5.2.1, Moving around Other Creatures: no one ends a move in another's space).
function footing(args: MoveArgs, moved: Moved | undefined): Moved | undefined {
  const start = args.mover.position
  if (!moved || !start || moved.teleport) return moved
  if (heightAt(moved.at) > 0) return upstairs(args, moved)
  const others = args.others.flatMap((other) => (other.position && !isAway(other) && !isDead(other) && heightAt(other.position) < BASE_REACH ? [other.position] : []))
  const taken = (at: Point) => !!solidAt(args.floor.solids, at) || others.some((other) => between(other, at) < ON_TOP)
  if (!taken(moved.at)) return moved
  const method = args.ask?.constraint?.method
  const top = perch(args.floor.solids, moved.at)
  if (top !== undefined && (method === "climb" || method === "jump" || method === "vault" || args.ask?.jump)) {
    const at = rounded({ ...moved.at, z: top })
    return { ...moved, at, path: [...moved.path.slice(0, -1), at] }
  }
  const way = [start, ...moved.path]
  for (let leg = way.length - 1; leg > 0; leg--) {
    const [a, b] = [way[leg - 1], way[leg]]
    // No one stops half way down a stair. Where its foot is taken they go on a step from it.
    if (heightAt(a) > 0) return leg === way.length - 1 ? stepAside(args, moved, standSpot({ floor: args.floor, to: moved.at, walker: moved.at, others })) : undefined
    const steps = Math.max(1, Math.ceil(between(a, b) * 2))
    for (let step = steps - 1; step >= 0; step--) {
      const at = rounded({ x: a.x + ((b.x - a.x) * step) / steps, y: a.y + ((b.y - a.y) * step) / steps })
      if (taken(at)) continue
      const path = [...way.slice(1, leg), at]
      const feet = Math.round(path.reduce((sum, point, index) => sum + between(index ? path[index - 1] : start, point), 0))
      if (feet < 1) return undefined
      const { segments, usedLinkIds: _links, ...rest } = moved
      const kept = (segments ?? []).filter((segment) => segment.fromIndex < leg).map((segment) => (segment.toIndex < leg ? segment : { fromIndex: segment.fromIndex, toIndex: leg, method: "walk" as const }))
      return { ...rest, at, feet, path, ...(kept.length ? { segments: kept } : {}) }
    }
  }
  return undefined
}

// A move with one more step at its end, to a clear spot. None without a spot, or the feet for it.
function stepAside(args: MoveArgs, moved: Moved, at: Point | undefined): Moved | undefined {
  const feet = at ? Math.round(moved.feet + between(moved.at, at)) : 0
  const most = Math.min(moveBudget(args.mover, args.others, args.dash) + (args.extra ?? 0), args.ask?.feet || Number.POSITIVE_INFINITY)
  if (!at || feet > most) return undefined
  const last = moved.path.length
  const segments = moved.segments && [...moved.segments, { fromIndex: last, toIndex: last + 1, method: "walk" as const, animation: "walk" as const }]
  return { ...moved, at, feet, path: [...moved.path, at], ...(segments ? { segments } : {}) }
}

// One who comes to an upper floor where someone stands already goes on a step to a clear spot of their own. Without the
// feet for that, they wait at the foot of the last leg, as below a stair.
function upstairs(args: MoveArgs, moved: Moved): Moved | undefined {
  const others = args.others.flatMap((other) => (other.position && !isAway(other) && !isDead(other) ? [other.position] : []))
  if (!levelUnder(args.floor, moved.at) || !others.some((other) => between(other, moved.at) < ON_TOP)) return moved
  const aside = stepAside(args, moved, levelSpot(args.floor, moved.at, others))
  if (aside) return aside
  const path = moved.path.slice(0, -1)
  const before = path.at(-1)
  if (!before) return undefined
  const { segments, usedLinkIds: _links, ...rest } = moved
  const kept = (segments ?? []).filter((segment) => segment.toIndex <= path.length)
  const walked = path.reduce((sum, point, index) => sum + between(index ? path[index - 1] : (args.mover.position as Point), point), 0)
  return footing(args, { ...rest, at: before, feet: Math.round(walked), path, ...(kept.length ? { segments: kept } : {}) })
}

type MoveArgs = {
  floor: EncounterFloor
  mover: Mover
  others: readonly Other[]
  ask?: MoveAsk
  dash?: boolean
  close?: { target: string; reach: number }
  extra?: number
  hide?: { from: readonly string[] }
  /** One in a hurry leaps a gap in the way when going round it is far longer (`shortCut`). */
  leaps?: boolean
  lighting?: Lighting
  hazards?: Partial<HazardRuntimeState>
  encounterId?: string
  /** Told what the solver made of the way, a refusal's reason included. */
  solved?: (result: TraversalSolveResult) => void
}

function moveTaken(args: MoveArgs): Moved | undefined {
  const from = args.mover.position
  if (!from) return undefined
  const ask = args.ask ?? {}
  const own = moveBudget(args.mover, args.others, args.dash)
  const budget = Math.min(own > 0 ? own + (args.extra ?? 0) : 0, ask.feet !== undefined && ask.feet > 0 ? ask.feet : Number.POSITIVE_INFINITY)
  if (budget <= 0) return undefined
  // One away for now is in no one's way (../utils/turn-actors `isAway`).
  const standing = args.others.flatMap((other) => (other.position && !isAway(other) ? [other.position] : []))
  // The walls that stand in play, and the ground that costs more to cross (./floor-areas: Wall of Force, Web; set hazards & surfaces: rubble, ice).
  const everyone = [args.mover, ...args.others]
  const floor = floorInPlay(args.floor, everyone)
  const surfaces =
    floor.hazards?.length || args.hazards?.surfaces?.length
      ? activeSurfaces({ floor, characters: everyone as Parameters<typeof activeSurfaces>[0]["characters"], state: args.hazards, encounterId: args.encounterId })
      : []
  const frozen = frozenWaterShapes(surfaces)
  const staticFires =
    heightAt(from) > 0
      ? []
      : surfaces.filter((s) => s.source === "set" && s.kind === "fire" && !pointInSurface(s.shape, from)).map((s) => s.shape)
  // Voluntary walks to a named place inside an open floor drop (e.g. a burst ship cargo hatch) stop safely
  // at its rim unless the hero explicitly asks to jump, drop, or fly into it.
  const avoidDrops = !ask.flying && ask.constraint?.method !== "drop" && !ask.jump
  const staticDrops = avoidDrops
    ? (floor.drops ?? []).filter((d) => !d.water && d.feet > 0 && !pointInSurface(d.shape, from)).map((d) => d.shape)
    : []
  const skirtShapes = [...staticFires, ...staticDrops]
  const walkFloor = staticFires.length ? { ...floor, solids: [...floor.solids, ...staticFires.map(padFireSolid)] } : floor
  const rough =
    itemIgnoresDifficultTerrain(args.mover.sheet) || spellIgnoresDifficultTerrain(args.mover) || heightAt(from) > 0
      ? []
      : [...roughGround(floorAreas(everyone)), ...surfaceRoughGround(surfaces)]
  // Over a rail, a sill or a crate no taller than they stand, at climbing's cost.
  const climb = climbOf(args.mover)
  // Across water at swimming's cost, unless they have a Swim Speed. They go into it only to reach a place or someone in it.
  const speed = swimsFree(args.mover)
  // Ground nearer to what they are Frightened of, which they go round or not at all (./dread).
  const barred = dreadGround(args.mover, args.others)
  // The rest who stand in the way (SRD 5.2.1, Moving around Other Creatures): the one closed with is not, and the dead or one away
  // is in no one's way. One down and alive is Unconscious, so Incapacitated: passed through, at Difficult Terrain's cost. A foe of near size bars the way, and other creatures' spaces are Difficult Terrain.
  const crowd = (except?: string): Crowd[] =>
    args.others.flatMap((other) =>
      other.position && !isAway(other) && !isDead(other) && other.id !== except
        ? [{ at: other.position, size: sizeOf(other), ally: makesWay(other, args.mover), incapacitated: isIncapacitated(other) || isDown(other) }]
        : []
    )
  const walker = { size: sizeOf(args.mover), nimble: movesThroughLarger(args.mover) }
  const someone = (id: string | undefined) => (id ? args.others.find((other) => other.id === id && other.position) : undefined)
  const named = spotPlace(floor, ask, args.mover, args.others) ?? (ask.to !== undefined || !args.close ? placeAsked(floor, ask, from) : undefined)
  // Where they come to stand by it (./stand-spot): beside a crate and not in it, and in a doorway someone else is near.
  // One who means to climb, jump or fly there goes to the mark itself.
  const stood = destinationOf({ floor: walkFloor, mover: args.mover, others: args.others, ask: args.hide && named && !standable(floor, named.at) ? { stance: "behind", ...ask } : ask, ...(named ? { place: named } : {}) })
  const place = stood ? { id: named?.id ?? ask.to ?? "", label: named?.label ?? "", at: stood } : named
  // Those near the spot found were already left room, so the walk does not look for another beside it.
  const crowding = stood ? standing.filter((other) => between(other, stood) >= BASE_REACH) : standing
  if (args.hide) {
    const size = sizeOf(args.mover)
    const watchers = args.others.filter((other) => args.hide?.from.includes(other.id) && other.position && !isAway(other))
    const enemies = watchers.map((other) => other.position as Point)
    const areas = floorAreas(everyone)
    // The place or map coordinate named, when the move gets them all the way there and it hides them: the story said they hide there.
    const hideDest = ask.at ? stepOutsideFire(ask.at, from, skirtShapes) : place ? stepOutsideFire(place.at, from, skirtShapes) : undefined
    const there = hideDest ? walk(walkFloor, from, hideDest, budget, { others: crowding, rough, climb, swim: { speed, into: inWater(floor.water, hideDest), frozen }, walker, crowd: crowd(), barred }) : undefined
    const reached =
      there &&
      there.used >= 0.5 &&
      between(there.at, hideDest ?? from) <= BASE_REACH / 2 &&
      hidingCover({ floor, at: rounded(there.at), size, enemies, watchers, everyone, lighting: args.lighting, areas })
        ? there
        : undefined
    const hid = reached ?? coverToHide({ floor, from, size, budget, standing, rough, enemies, watchers, everyone, lighting: args.lighting, areas, barred, ...(speed ? { swims: true } : {}) })
    return hid ? { at: rounded(hid.at), feet: Math.round(hid.used), path: hid.path.map(rounded), ...(args.dash ? { dash: true as const } : {}) } : undefined
  }
  const toward = someone(ask.to) ?? (!place && !ask.away ? someone(args.close?.target) : undefined)
  const fleeing = !place && !toward ? someone(ask.away) : undefined
  // A leap to somewhere is worked out by ./leap, from the best take-off in reach. One that only says how far goes straight on.
  const bound = ask.at ?? place?.at ?? toward?.position
  const leaping = ask.constraint?.method === "jump" || (ask.jump === "long" && !!bound && ask.feet === undefined)
  if (ask.jump && !leaping) {
    const dest = bound ?? (fleeing?.position ? pushed(from, fleeing.position, budget) : undefined)
    const moverId = args.mover.id ?? "mover"
    const jumped = resolveJump({
      characters: [
        { ...args.mover, id: moverId, name: (args.mover as { name?: string }).name ?? "Mover" },
        ...args.others.map((other) => ({ ...other, name: (other as { name?: string }).name ?? other.id })),
      ],
      moverId,
      kind: ask.jump,
      ...(dest ? { to: dest } : {}),
      ...(ask.feet !== undefined ? { distance: ask.feet } : {}),
      running: ask.running ?? true,
      budget,
      floor: barred.length ? { ...floor, solids: [...floor.solids, ...barred] } : floor,
    })
    if (!jumped.jumped || !jumped.at) return undefined
    return {
      at: rounded(jumped.at),
      feet: jumped.movementCost,
      path: [rounded(jumped.at)],
      ...(args.dash ? { dash: true as const } : {}),
    }
  }
  const useTraversalSolver = Boolean(
    leaping ||
      ask.constraint?.viaLinkId ||
      ask.constraint?.viaKind ||
      ask.constraint?.method ||
      ask.constraint?.allowSwim !== undefined ||
      ask.crawling ||
      ask.flying ||
      ask.altitude !== undefined ||
      floor.links?.length ||
      floor.levels?.length ||
      floor.connectors?.length
  )
  if (useTraversalSolver) {
    let dest: Point | undefined
    let stopShort = 0
    let targetId: string | undefined
    if (ask.at) {
      dest = stepOutsideFire(ask.at, from, skirtShapes)
    } else if (place) {
      dest = stepOutsideFire(place.at, from, skirtShapes)
    } else if (toward?.position) {
      const reach = args.close && args.close.target === toward.id ? args.close.reach : 5
      stopShort = stopShortFor(sizeOf(args.mover), sizeOf(toward), reach)
      targetId = toward.id
      dest = toward.position
    } else if (fleeing?.position) {
      dest = pushed(from, fleeing.position, budget)
    } else if (ask.altitude !== undefined && flySpeedOf(args.mover) > 0) {
      dest = { x: from.x, y: from.y, z: Math.max(0, ask.altitude) }
    }
    if (dest) {
      if (ask.altitude !== undefined && flySpeedOf(args.mover) > 0) {
        dest = { ...dest, z: Math.max(0, ask.altitude) }
      }
      const targetInFire = toward?.position ? staticFires.some((fire) => pointInSurface(padFireSolid(fire), toward.position!)) : false
      // "I vault in at the middle window" names the window as where they go, and it is also the way.
      const crosses = ask.constraint?.method === "climb" || ask.constraint?.method === "vault"
      const through = crosses && !ask.constraint?.viaLinkId && !ask.constraint?.viaKind && named?.id === ask.to ? floor.links?.find((link) => link.id === ask.to && link.kind === "window")?.id : undefined
      const solverMover: TraversalMover = { ...(args.mover as TraversalMover), id: args.mover.id ?? "mover" }
      const solved = solveTraversal({
        floor: targetInFire ? floor : walkFloor,
        mover: solverMover,
        others: args.others as readonly TraversalCreature[],
        destination: dest,
        stopShort,
        ...(stood && place && !ask.at ? { settled: true } : {}),
        ...(targetId ? { targetId } : {}),
        budget,
        ...(leaping && ask.running === false ? { standingJump: true } : {}),
        constraint: leaping
          ? { routeIntent: "explicit", ...(named && !args.floor.places.includes(named) && !ask.constraint?.viaKind && ask.to === named.id ? { viaLinkId: named.id } : {}), ...ask.constraint, method: "jump", ...(args.dash ? { allowDash: true } : {}) }
          : ask.constraint
          ? {
              ...(through ? { viaLinkId: through } : {}),
              ...ask.constraint,
              ...(args.dash ? { allowDash: true } : {}),
              ...(fleeing && ask.constraint.allowSwim === undefined && ask.constraint.method !== "swim" ? { allowSwim: false } : {}),
              ...(ask.at ? { allowSwim: ask.constraint.allowSwim ?? true } : {}),
            }
          : {
              routeIntent: "flexible",
              ...(args.dash ? { allowDash: true } : {}),
              ...(fleeing ? { allowSwim: false } : {}),
              ...(ask.at ? { allowSwim: true } : {}),
            },
        ...(ask.crawling ? { crawling: true } : {}),
        ...(ask.flying || ask.altitude !== undefined ? { flying: true } : {}),
        lighting: args.lighting,
        hazards: args.hazards,
        encounterId: args.encounterId,
      })
      args.solved?.(solved)
      // Preserve explicit/conditional route constraints: never silently take a partial/different move when rejected.
      if (ask.constraint && (ask.constraint.routeIntent === "explicit" || ask.constraint.routeIntent === "conditional") && !solved.ok) {
        return undefined
      }
      if (leaping && solved.path.length <= 1) return undefined
      // Never auto-walk a creature off a damaging drop/balcony edge (>= 10 ft, SRD 5.2.1) when closing implicitly for a Touch spell or melee attack.
      if (solved.fellFeet >= 10 && args.close && !ask.to && !ask.at) {
        return undefined
      }
      if (solved.cost < 0.5 && solved.path.length <= 1) return undefined
      return {
        at: rounded(solved.endpoint),
        feet: Math.round(solved.cost),
        path: solved.path.slice(1).map(rounded),
        ...(args.dash ? { dash: true as const } : {}),
        ...(solved.segments.length ? { segments: solved.segments } : {}),
        ...(solved.usedLinkIds.length ? { usedLinkIds: solved.usedLinkIds } : {}),
        ...(solved.squeezing ? { squeezing: true } : {}),
        ...(solved.crawling ? { crawling: true } : {}),
        ...(solved.fellFeet > 0 ? { fellFeet: solved.fellFeet } : {}),
        ...(solved.checksRequired.length ? { checksRequired: solved.checksRequired } : {}),
        ...(solved.jumpSpell ? { jumpSpell: true as const } : {}),
      }
    }
  }
  let walked: ReturnType<typeof walk> | undefined
  if (ask.at) {
    const dest = stepOutsideFire(ask.at, from, skirtShapes)
    walked = walk(walkFloor, from, dest, budget, { others: standing, rough, climb, swim: { speed, into: true, frozen }, walker, crowd: crowd(), barred })
  } else if (place) {
    const dest = stepOutsideFire(place.at, from, skirtShapes)
    walked = walk(walkFloor, from, dest, budget, { others: crowding, rough, climb, swim: { speed, into: inWater(floor.water, dest), frozen }, walker, crowd: crowd(), barred })
  } else if (toward?.position) {
    const reach = args.close && args.close.target === toward.id ? args.close.reach : 5
    const targetInFire = staticFires.some((fire) => pointInSurface(padFireSolid(fire), toward.position))
    walked = walk(targetInFire ? floor : walkFloor, from, toward.position, budget, {
      stopShort: stopShortFor(sizeOf(args.mover), sizeOf(toward), reach),
      others: standing,
      rough,
      climb,
      swim: { speed, into: inWater(floor.water, toward.position), frozen },
      walker,
      crowd: crowd(toward.id),
      barred,
    })
  } else if (fleeing?.position) walked = walk(walkFloor, from, pushed(from, fleeing.position, budget), budget, { others: standing, rough, climb, swim: { speed, frozen }, walker, crowd: crowd(), barred })
  if (!walked || walked.used < 0.5) return undefined
  return { at: rounded(walked.at), feet: Math.round(walked.used), path: walked.path.map(rounded), ...(args.dash ? { dash: true as const } : {}) }
}

// What hides one who crouches behind it: a solid thing at least half as tall as they stand, or a wall to the ceiling.
const hidesCrouched = (solid: Solid, size: Size): boolean => solid.top === undefined || solid.top >= heightOf(size) / 2

// Whether a solid thing blocks line of sight between a viewer and a crouched hider at `spot`.
const solidBlocks = (solids: readonly Solid[], viewer: Point, spot: Point, size: Size): boolean =>
  solids.some((solid) => {
    if (edgeGap(solid, viewer) === 0 || !hidesCrouched(solid, size)) return false
    const span = spanThrough(solid, viewer, spot)
    return !!span && (solid.top === undefined || solid.top >= heightOf(size) || span[0] >= 0.5)
  })

// Whether one at a spot is out of sight of a viewer: an area that hides is between them, or a solid thing is. A thing as
// tall as they stand hides them wherever it is on the line. A lower one that hides them crouched does so only on their
// half of it, as cover is read (./space `coverBetween`).
const outOfSight = (solids: readonly Solid[], areas: ReturnType<typeof floorAreas>, viewer: Point, spot: Point, size: Size): boolean =>
  sightBlocked(areas, viewer, spot) || solidBlocks(solids, viewer, spot, size)

// Thick growth or the like that hides whoever stands in it: a place the set marks `obscured`, within 5 feet of it.
const inGrowth = (floor: EncounterFloor, spot: Point): boolean => floor.places.some((place) => place.obscured && between(place.at, spot) <= BASE_REACH)

/**
 * Whether one may take the Hide action at a spot, as the rules demand of it (SRD 5.2.1): Heavily Obscured there, or
 * behind cover and out of every enemy's line of sight. Heavily Obscured is thick growth the set marks (`obscured`),
 * heavy fog/obscuring spell areas (Fog Cloud), or Darkness (ambient "dark" or magical Darkness) that no enemy can see
 * through with Darkvision, Devil's Sight, Blindsight, or Truesight. Cover is a solid thing within 5 feet that hides
 * them crouched, half their height or taller, with each enemy unable to see them past it or another.
 *
 * Thalbern on the forest trail: in the thick ferns he may hide whoever looks on (save Blindsight). In midnight
 * darkness he may hide in the open from a human with no Darkvision, but not from an Owlbear whose Darkvision reaches
 * him. In the open sunlit clearing he may not.
 */
export function hidingCover(args: {
  floor: EncounterFloor
  at: Point
  size: Size
  enemies: readonly Point[]
  areas: ReturnType<typeof floorAreas>
  watchers?: readonly SightCreature[]
  everyone?: readonly SightCreature[]
  lighting?: Lighting
}): boolean {
  const { floor, at, size, areas, watchers, lighting } = args
  const everyone = args.everyone ?? watchers ?? []
  if (inGrowth(floor, at)) return !watchers || watchers.every((enemy) => !blindsightReaches(enemy, at))
  if (watchers) {
    const spot = lightAt(at, everyone, lighting)
    const heavySpot = spot === "dark" || spot === "magical-dark" || fogBlocked(areas, at, at)
    const unseenByAll = watchers.every((enemy) => {
      if (enemy.position && solidBlocks(floor.solids, enemy.position, at, size)) return true
      return !seesThrough(enemy, at, everyone, lighting)
    })
    if (heavySpot && unseenByAll) return true
    return floor.solids.some((solid) => hidesCrouched(solid, size) && edgeGap(solid, at) <= BASE_REACH) && unseenByAll
  }
  if (sightBlocked(areas, at, at)) return true
  if (lighting === "dark" && args.enemies.length === 0) return true
  return floor.solids.some((solid) => hidesCrouched(solid, size) && edgeGap(solid, at) <= BASE_REACH) && args.enemies.every((enemy) => outOfSight(floor.solids, areas, enemy, at, size))
}

/** The enemies one hides from, by id: those who can look for them. */
export const hidesFrom = (mover: Mover, others: readonly Other[]): string[] =>
  others.filter((other) => areEnemies(other, mover) && !isDown(other) && !isIncapacitated(other)).map((other) => other.id)

/**
 * Whether a mover may take the Hide action where they stand, or at `at` where a move has taken them, from the enemies
 * named by id (`hidingCover`). One with no position stands on no floor, and may (unless in bright/dim with no floor?
 * Floorless scenes keep allowing Hide unless lighting is checked by the GM).
 */
export function mayHide(args: { floor: EncounterFloor; mover: Mover; others: readonly Other[]; from: readonly string[]; at?: Point; lighting?: Lighting }): boolean {
  const at = args.at ?? args.mover.position
  if (!at) return true
  const everyone = [args.mover, ...args.others]
  const watchers = args.others.filter((other) => args.from.includes(other.id) && other.position && !isAway(other))
  return hidingCover({
    floor: floorInPlay(args.floor, everyone),
    at,
    size: sizeOf(args.mover),
    enemies: watchers.map((other) => other.position as Point),
    watchers,
    everyone,
    lighting: args.lighting,
    areas: floorAreas(everyone),
  })
}

/**
 * Which of those looking on, by id, would see a mover at a spot: no wall or low thing hides them crouched, and the
 * light, or the looker's own eyes, let them. One sneaks where no one named does, whatever hides them and however far off.
 */
export function onlookers(args: { floor: EncounterFloor; mover: Mover; others: readonly Other[]; from: readonly string[]; at?: Point; lighting?: Lighting }): string[] {
  const at = args.at ?? args.mover.position
  if (!at) return []
  const everyone = [args.mover, ...args.others]
  const floor = floorInPlay(args.floor, everyone)
  const areas = floorAreas(everyone)
  const size = sizeOf(args.mover)
  return args.others.flatMap((other) => {
    if (!args.from.includes(other.id) || !other.position || isAway(other)) return []
    if (inGrowth(floor, at)) return blindsightReaches(other, at) ? [other.id] : []
    const hides = solidBlocks(floor.solids, other.position, at, size) || sightBlocked(areas, other.position, at) || !seesThrough(other, at, everyone, args.lighting)
    return hides ? [] : [other.id]
  })
}

const ROUND = 16
const FAR = 1000

/**
 * Where one taking the Hide action goes to hide, when no place they reach is named: somewhere they may hide
 * (`hidingCover`), in thick growth or behind a solid thing that hides them crouched, half their height or taller, out
 * of sight of every enemy at `enemies`. A named place that hides them comes first, nearest first, since the set means
 * people to stand there. Then a spot hugging such a thing, the nearest first, a space clear of anyone. Each must be
 * one the move reaches in full. None when they stand in such cover already, or none is in reach.
 *
 * Thalbern at (-3.9, 41) on the forest trail, Speed 30, no enemy placed: the mossy boulders, 3½ feet tall and 11 feet
 * off, are cover, and he walks to them.
 */
export function coverToHide(args: {
  floor: EncounterFloor
  from: Point
  size: Size
  budget: number
  standing: readonly Point[]
  rough: readonly Rough[]
  enemies: readonly Point[]
  areas: ReturnType<typeof floorAreas>
  watchers?: readonly SightCreature[]
  everyone?: readonly SightCreature[]
  lighting?: Lighting
  /** They swim at no extra cost (`swimsFree`). */
  swims?: boolean
  /** Ground they may not go through to get there (./dread). */
  barred?: readonly Solid[]
}): { at: Point; used: number; path: Point[] } | undefined {
  const { floor, from, size, budget } = args
  const hiding = floor.solids.filter((solid) => hidesCrouched(solid, size) && edgeGap(solid, from) <= budget)
  const covered = (spot: Point) =>
    hidingCover({ floor, at: spot, size, enemies: args.enemies, watchers: args.watchers, everyone: args.everyone, lighting: args.lighting, areas: args.areas })
  if (covered(from)) return undefined
  const clear = (spot: Point) => !solidAt(floor.solids, spot) && args.standing.every((other) => between(other, spot) >= BASE_REACH - 1e-6) && covered(spot)
  const near = (spots: Point[]) => spots.filter((spot) => between(from, spot) <= budget && clear(spot)).sort((a, b) => between(from, a) - between(from, b))
  const places = near(floor.places.map((place) => place.at))
  // Round each thing, a half space off its edge.
  const hug = spaceOf(size) / 2
  const hugging = near(
    hiding.flatMap((solid) =>
      Array.from({ length: ROUND }, (_, index) => {
        const way = { x: Math.sin((index * 2 * Math.PI) / ROUND), y: Math.cos((index * 2 * Math.PI) / ROUND) }
        const edge = solid.kind === "circle" ? solid.radius : (spanThrough(solid, solid, { x: solid.x + way.x * FAR, y: solid.y + way.y * FAR })?.[1] ?? 0) * FAR
        return { x: solid.x + way.x * (edge + hug), y: solid.y + way.y * (edge + hug) }
      })
    )
  )
  for (const spot of [...places, ...hugging]) {
    const walked = walk(floor, from, spot, budget, { others: args.standing, rough: args.rough, swim: { speed: args.swims }, barred: args.barred })
    // Where the walk ends is what must hide them: a step short of the spot may be in an enemy's sight.
    if (walked.used >= 0.5 && between(walked.at, spot) <= 1 && covered(rounded(walked.at))) return walked
  }
  return undefined
}

/**
 * A teleport of the mover's own, made by a spell in place of their move (./spell-rules `teleports`): to the place or the
 * creature the move names, or straight away from one, with no walk, as far as `feet`. It lands on a clear spot, beside
 * one named and on no one, nor on anything solid. With `sees` it goes only as far as they can see on the way: up to the
 * first solid thing, and never into or through an area that hides what is in it. Away from one with no feet named, no
 * farther than the floor's farthest named place or staged spot. None when it goes nowhere.
 *
 * Lyra at (0, 0) with Misty Step's 30 feet, named to a Bandit at 50 feet: she lands 30 feet toward him. A wall at 20
 * feet stops her before it, since she cannot see past it. With Dimension Door's 500 she lands beside him through it.
 */
export function takeTeleport(args: { floor: EncounterFloor; mover: Standing; others: readonly Other[]; ask: MoveAsk; feet: number; sees?: boolean; lighting?: Lighting }): Moved | undefined {
  const from = args.mover.position
  if (!from) return undefined
  const everyone = [args.mover, ...args.others]
  const solids = floorInPlay(args.floor, everyone).solids
  const someone = (id: string | undefined) => (id ? args.others.find((other) => other.id === id && other.position && !isAway(other)) : undefined)
  const place = spotPlace({ ...args.floor, solids }, args.ask, args.mover, args.others) ?? (args.ask.to ? args.floor.places.find((entry) => entry.id === args.ask.to) : undefined)
  const toward = place ? undefined : someone(args.ask.to)
  const fleeing = place || toward ? undefined : someone(args.ask.away)
  // Straight away from one with no feet named goes no farther than the floor reaches: its farthest named place or staged spot.
  const spots = [...args.floor.places.map((entry) => entry.at), ...args.floor.cast.map((entry) => entry.at), ...args.floor.party.map((entry) => entry.at), ...args.floor.spare]
  const reach = fleeing && args.ask.feet === undefined && spots.length ? Math.max(...spots.map((spot) => between(from, spot))) : Number.POSITIVE_INFINITY
  const most = Math.min(args.feet, reach, args.ask.feet !== undefined && args.ask.feet > 0 ? args.ask.feet : Number.POSITIVE_INFINITY)
  // Beside one named, on the mover's side of them.
  const goal =
    args.ask.at ??
    place?.at ??
    (toward?.position ? moveToward(toward.position, from, Math.min(stopShortFor(sizeOf(args.mover), sizeOf(toward)), between(from, toward.position))).at : undefined) ??
    (fleeing?.position ? pushed(from, fleeing.position, most) : undefined)
  if (!goal) return undefined
  let at = between(from, goal) > most ? moveToward(from, goal, most).at : goal
  // What they can see: up to the first solid thing, and short of an area or darkness they cannot see into.
  if (args.sees) {
    at = walkOver(solids, from, at, Number.POSITIVE_INFINITY).at
    while (between(from, at) > 0.5 && !seesThrough(args.mover, at, everyone, args.lighting)) at = moveToward(from, at, Math.max(0, between(from, at) - 5)).at
  }
  // A clear spot: on no one, and on nothing solid.
  const standing = args.others.flatMap((other) => (other.position && !isAway(other) ? [other.position] : []))
  let spot = standingRoom(solids, standing, from, at)
  while (solidAt(solids, spot) && between(from, spot) > 0.5) spot = moveToward(from, spot, Math.max(0, between(from, spot) - 1)).at
  spot = bodyRoom(solids, spot, (point) => between(from, point) <= args.feet && standing.every((other) => between(other, point) >= BASE_REACH - 1e-6))
  const feet = between(from, spot)
  if (feet < 0.5 || feet > args.feet + 5) return undefined
  return { at: rounded(spot), feet: Math.round(feet), path: [rounded(spot)], teleport: true }
}

/** The mover where a move left them. */
export const withMove = <T extends Standing>(character: T, moved: Moved | undefined): T => (moved ? { ...character, position: moved.at } : character)
