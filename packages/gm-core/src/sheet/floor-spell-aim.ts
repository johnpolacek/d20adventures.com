import type { Spell } from "@d20/srd/schema/spells"
import { hasFled, isAway, isDead } from "../utils/turn-actors"
import { classSpellRange } from "./class-rules"
import type { ReplyTarget } from "./encounter-mode"
import { floorInPlay } from "./floor-areas"
import type { Place } from "./placement"
import { areEnemies, sameSide, type Sided, sideOf } from "./sides"
import {
  type AreaOfEffect,
  BASE_REACH,
  between,
  between2D,
  type Cover,
  coverBetween,
  type Floor,
  inArea,
  moveToward,
  type Point,
  placedOf,
  sizeOf,
  solidAt,
  spaceOf,
  type Standing,
  TOLERANCE,
  walkOver,
} from "./space"
import { areaOfSpell, spellRule } from "./spell-rules"
import { type Aimed, rangeFeet } from "./spell-space"
import { castableOnTurn, spellsOf } from "./spells"
import type { SpellEffect, TurnEffect } from "./turn-effect"

/**
 * Pure tactical spell-aiming previews for the top-down floor plan:
 * - `spellAimPreview`: computes the true-scale footprint for Sphere, Cube, Cone (oriented from caster edge toward
 *   `aimPoint`), Line (from caster edge), Cylinder, Emanation, Wall, or Point/Teleport spells; clamps ranged origins
 *   to max range; checks line-of-effect against solid walls; and returns caught `foes` and `allies` (with friendly-fire
 *   detection).
 */

export type SpellAimCreature = Standing &
  Sided & {
    id: string
    name?: string
    hitPoints?: number
    healthPercent?: number
    dead?: true
    fled?: true
    turnEffects?: readonly TurnEffect[]
    spellEffects?: readonly SpellEffect[]
  }

export type SpellFootprint =
  | { kind: "circle"; center: Point; radius: number }
  | { kind: "rect"; center: Point; halfWidth: number; halfDepth: number }
  | { kind: "polygon"; points: Point[] }
  | { kind: "point"; at: Point }

export type CaughtCreature = {
  id: string
  name: string
  at: Point
  relation: "foe" | "ally" | "bystander" | "self"
  cover: Cover
}

export type SpellAimPreview = {
  spellId: string
  spellName: string
  /** Effective shape category for HUD labels and rendering. */
  shape: AreaOfEffect["shape"] | "wall" | "point"
  /** True when the spell originates from the caster (`range.kind === "self"`). */
  selfOrigin: boolean
  /** Caster's position in feet. */
  casterAt: Point
  /** Raw pointer coordinate in feet. */
  aimPoint: Point
  /** Effective origin point of the spell's area (caster's position for Self spells, or range-clamped point for ranged spells). */
  origin: Point
  /** Direction target for directed Self areas (Cone, Line, Self-Cube) or Wall spells. */
  toward: Point
  /** Max range in feet (undefined for Self/Sight/Unlimited). */
  maxRange?: number
  /** Distance in feet from caster to effective origin (or aimPoint for Self spells). */
  distance: number
  /** True when `aimPoint` exceeded `maxRange` and `origin` was clamped to `maxRange`. */
  clampedToRange: boolean
  /** True when line-of-effect from caster to `origin` is blocked by a solid wall or `origin` lies inside a solid. */
  blocked: boolean
  /** Human-readable reason when `blocked` is true. */
  blockedReason?: string
  /** Exact impact point along the ray where a solid wall blocked line of effect, if any. */
  blockedAt?: Point
  /** True-scale geometric footprint in floor feet for SVG rendering. */
  footprint: SpellFootprint
  /** All living creatures caught inside the footprint (excluding those shielded by Total Cover from origin). */
  caught: CaughtCreature[]
  /** Caught enemies of the caster. */
  foes: CaughtCreature[]
  /** Caught allies of the caster (excluding the caster themself). */
  allies: CaughtCreature[]
  /** Caught neutral bystanders. */
  bystanders: CaughtCreature[]
  /** True if the caster themself is inside the spell's area. */
  includesCaster: boolean
  /** True when the spell is harmful/non-selective and catches at least one ally or the caster. */
  friendlyFire: boolean
  /** Summary label for the spell's area/range (e.g. `"20 ft Sphere"`, `"15 ft Cone"`). */
  areaLabel: string
}

export type SpellAimDestination = {
  spellId: string
  spellName: string
  /** Confirmed aim coordinates in feet (`origin` for ranged/point spells, `toward` point for directed Self spells). */
  at: Point
  foes: CaughtCreature[]
  allies: CaughtCreature[]
  includesCaster: boolean
  friendlyFire: boolean
  distance: number
  /** Structured ReplyTarget compatible with Convex hosted tables and site turns. */
  target: ReplyTarget
  /** Clean player action text populated/dispatched into the active turn. */
  text: string
}

export type SpellAimOptions = {
  /** Override cast slot level (e.g. for upcast area scaling). */
  slot?: number
  /** True when repositioning/reusing an already-active floor spell (Moonbeam, Call Lightning). */
  again?: boolean
}

export type AimableSpell = {
  spell: Spell
  areaLabel: string
  rangeLabel: string
}

const EPSILON = 1e-9
const round2 = (n: number): number => Math.round(n * 100) / 100 + 0
const round1 = (n: number): number => Math.round(n * 10) / 10 + 0
const roundPoint = (p: Point): Point => ({ x: round2(p.x), y: round2(p.y), ...(p.z ? { z: round2(p.z) } : {}) })

function effectiveMaxRange(spell: Spell | Aimed, caster: SpellAimCreature, options?: SpellAimOptions): number | undefined {
  const rule = "level" in spell ? spellRule(spell.id) : undefined
  if (spell.range.kind === "self") {
    if (rule?.teleports?.feet !== undefined) return rule.teleports.feet
    return undefined
  }
  if (spell.range.kind === "touch") return BASE_REACH
  if (options?.again && rule?.again?.reach !== undefined) return rule.again.reach
  const classRange = "level" in spell ? classSpellRange(caster, spell) : undefined
  const ruleRange = rule?.range?.(caster)
  const teleportRange = rule?.teleports?.feet
  return classRange ?? ruleRange ?? teleportRange ?? rangeFeet(spell.range)
}

function shapeLabelOf(shape: SpellAimPreview["shape"], size?: number, width?: number): string {
  switch (shape) {
    case "sphere":
      return `${size ?? 0} ft Sphere`
    case "cylinder":
      return `${size ?? 0} ft Cylinder`
    case "cube":
      return `${size ?? 0} ft Cube`
    case "cone":
      return `${size ?? 0} ft Cone`
    case "line":
      return `${size ?? 0}×${width ?? 5} ft Line`
    case "emanation":
      return `${size ?? 0} ft Emanation`
    case "wall":
      return `${size ?? 0} ft Wall`
    case "point":
      return "Point"
  }
}

/** Whether a spell has an area, wall, floor placement, or teleport destination suitable for map aiming. */
export function isAimableSpell(spell: Spell): boolean {
  const rule = spellRule(spell.id)
  if (areaOfSpell(spell)) return true
  if (rule?.stays?.wall || rule?.stays?.beside || rule?.stays?.area) return true
  if (rule?.teleports) return true
  return false
}

/** The castable area/wall/point/teleport spells a character knows, sorted by level then name. */
export function aimableSpellsOf(caster: SpellAimCreature): AimableSpell[] {
  if (!caster.sheet && !caster.statBlock) return []
  const seen = new Set<string>()
  const out: AimableSpell[] = []
  for (const known of spellsOf(caster)) {
    const { spell } = known
    if (seen.has(spell.id) || !castableOnTurn(spell) || !isAimableSpell(spell)) continue
    seen.add(spell.id)
    const area = areaOfSpell(spell)
    const rule = spellRule(spell.id)
    const wall = rule?.stays?.wall
    const shape: SpellAimPreview["shape"] = wall ? "wall" : area ? area.shape : "point"
    const areaLabel = wall ? shapeLabelOf("wall", wall.length) : area ? shapeLabelOf(area.shape, area.size, area.width) : rule?.teleports ? "Teleport" : "Point"
    const maxR = effectiveMaxRange(spell, caster)
    const rangeLabel = maxR !== undefined ? `${maxR} ft` : spell.range.kind === "self" ? "Self" : spell.range.kind === "touch" ? "Touch" : "Sight"
    out.push({ spell, areaLabel, rangeLabel })
  }
  return out.sort((a, b) => b.spell.level - a.spell.level || a.spell.name.localeCompare(b.spell.name))
}

function directedPolygon(origin: Point, toward: Point, area: AreaOfEffect, originSpace: number): Point[] {
  const dx = toward.x - origin.x
  const dy = toward.y - origin.y
  const len = Math.hypot(dx, dy)
  const ux = len > EPSILON ? dx / len : 1
  const uy = len > EPSILON ? dy / len : 0
  // Perpendicular unit vector
  const px = -uy
  const py = ux
  const edgeX = origin.x + ux * (originSpace / 2)
  const edgeY = origin.y + uy * (originSpace / 2)

  if (area.shape === "cone") {
    const farX = edgeX + ux * area.size
    const farY = edgeY + uy * area.size
    const halfSpread = area.size / 2
    return [
      roundPoint({ x: edgeX, y: edgeY }),
      roundPoint({ x: farX + px * halfSpread, y: farY + py * halfSpread }),
      roundPoint({ x: farX - px * halfSpread, y: farY - py * halfSpread }),
    ]
  }

  const halfSide = area.shape === "cube" ? area.size / 2 : (area.width ?? 5) / 2
  const farX = edgeX + ux * area.size
  const farY = edgeY + uy * area.size
  return [
    roundPoint({ x: edgeX + px * halfSide, y: edgeY + py * halfSide }),
    roundPoint({ x: farX + px * halfSide, y: farY + py * halfSide }),
    roundPoint({ x: farX - px * halfSide, y: farY - py * halfSide }),
    roundPoint({ x: edgeX - px * halfSide, y: edgeY - py * halfSide }),
  ]
}

function wallGeometry(from: Point, aim: Point, length: number, thickness: number): { at: Point; to: Point; polygon: Point[]; center: Point; across: Point } {
  const dx = aim.x - from.x
  const dy = aim.y - from.y
  const gap = Math.hypot(dx, dy)
  const ux = gap > EPSILON ? dx / gap : 1
  const uy = gap > EPSILON ? dy / gap : 0
  // Match castInSpace's `across` orientation: (dy/gap, -dx/gap)
  const across = { x: uy, y: -ux }
  const halfLen = length / 2
  const halfThick = Math.max(0.5, thickness / 2)
  const center = aim
  const at = { x: center.x - across.x * halfLen, y: center.y - across.y * halfLen }
  const to = { x: center.x + across.x * halfLen, y: center.y + across.y * halfLen }
  const polygon = [
    roundPoint({ x: at.x + ux * halfThick, y: at.y + uy * halfThick }),
    roundPoint({ x: to.x + ux * halfThick, y: to.y + uy * halfThick }),
    roundPoint({ x: to.x - ux * halfThick, y: to.y - uy * halfThick }),
    roundPoint({ x: at.x - ux * halfThick, y: at.y - uy * halfThick }),
  ]
  return { at: roundPoint(at), to: roundPoint(to), polygon, center, across }
}

/**
 * Preview aiming a spell at `aimPoint` on `floor`: computes the true-scale footprint (Sphere, Cube, Cone, Line,
 * Cylinder, Emanation, Wall, or Point), clamps to max range, checks line of effect against solid walls, and classifies
 * every caught creature into `foes`, `allies`, `bystanders`, and `includesCaster`.
 */
export function spellAimPreview(
  floor: Floor,
  caster: SpellAimCreature,
  spell: Spell | Aimed,
  aimPoint: Point,
  creatures: readonly SpellAimCreature[] = [],
  options?: SpellAimOptions
): SpellAimPreview {
  const spellId = "id" in spell ? spell.id : spell.name.toLowerCase()
  const spellName = spell.name
  const casterPos = caster.position ? roundPoint(caster.position) : { x: 0, y: 0 }
  const rawAim = roundPoint(aimPoint)
  const rule = "level" in spell ? spellRule(spell.id) : undefined
  const stays = rule?.stays
  const wall = stays?.wall
  const slot = options?.slot ?? ("level" in spell ? spell.level : 0)
  const area = "level" in spell ? areaOfSpell(spell, slot) : spell.range.area
  const shape: SpellAimPreview["shape"] = wall ? "wall" : area ? area.shape : "point"
  const areaLabel = wall ? shapeLabelOf("wall", wall.length) : area ? shapeLabelOf(area.shape, area.size, area.width) : rule?.teleports ? "Teleport" : "Point"
  const isTeleport = Boolean(rule?.teleports)
  const selfOrigin = spell.range.kind === "self" && !isTeleport && !wall
  const maxRange = effectiveMaxRange(spell, caster, options)

  const living = creatures.filter((c) => Boolean(c.position) && !isAway(c) && !isDead(c) && !hasFled(c))
  const everyone = living.some((c) => c.id === caster.id) ? living : caster.position ? [caster, ...living] : living
  const playFloor = floorInPlay(floor, everyone)
  const casterSize = sizeOf(caster)
  const originSpace = spaceOf(casterSize)
  const casterPlaced = { at: casterPos, size: casterSize }

  const isHarmful =
    !("level" in spell) ||
    Boolean(spell.damage?.length || spell.saves?.length || spell.conditions?.length)

  // Compute effective origin & toward point with range clamping.
  const rawDist = between2D(casterPos, rawAim)
  let clampedToRange = false
  let origin: Point = casterPos
  let toward: Point = rawAim

  if (selfOrigin) {
    origin = casterPos
    if (rawDist < 0.1) {
      toward = roundPoint({ x: casterPos.x + BASE_REACH, y: casterPos.y })
    }
  } else {
    if (maxRange !== undefined && rawDist > maxRange) {
      clampedToRange = true
      origin = roundPoint(moveToward(casterPos, rawAim, maxRange).at)
    } else {
      origin = rawAim
    }
    toward = origin
  }

  // Line-of-effect check for non-self origins (and teleports with `sees`).
  let blocked = false
  let blockedReason: string | undefined
  let blockedAt: Point | undefined
  if (!selfOrigin) {
    const insideWall = Boolean(solidAt(playFloor.solids, origin))
    const needsSight = !isTeleport || Boolean(rule?.teleports?.sees)
    const wallBlocks = needsSight && between2D(casterPos, origin) > 0.1 && coverBetween(playFloor.solids, casterPlaced, { at: origin, size: "Tiny" }) === "total"
    if (insideWall || wallBlocks) {
      blocked = true
      blockedReason = insideWall ? "Inside solid obstacle" : "Blocked by wall (Total Cover)"
      const tallSolids = playFloor.solids.filter((s) => s.top === undefined || s.top >= 6)
      const ray = walkOver(tallSolids.length ? tallSolids : playFloor.solids, casterPos, origin, Number.POSITIVE_INFINITY)
      blockedAt = roundPoint(ray.at)
    }
  }

  // Build true-scale footprint geometry.
  let footprint: SpellFootprint
  let wallData: ReturnType<typeof wallGeometry> | undefined
  if (wall) {
    wallData = wallGeometry(casterPos, origin, wall.length, wall.thickness)
    footprint = { kind: "polygon", points: wallData.polygon }
  } else if (area) {
    if (selfOrigin && (area.shape === "cone" || area.shape === "cube" || area.shape === "line")) {
      footprint = { kind: "polygon", points: directedPolygon(casterPos, toward, area, originSpace) }
    } else if (selfOrigin && area.shape === "emanation") {
      footprint = { kind: "circle", center: casterPos, radius: area.size + originSpace / 2 }
    } else if (area.shape === "cube") {
      footprint = { kind: "rect", center: origin, halfWidth: area.size / 2, halfDepth: area.size / 2 }
    } else {
      footprint = { kind: "circle", center: origin, radius: area.size }
    }
  } else if (stays?.beside) {
    footprint = { kind: "circle", center: origin, radius: 2.5 }
  } else {
    footprint = { kind: "point", at: origin }
  }

  // Determine caught creatures (skipping when line-of-effect to the origin itself is blocked).
  const caught: CaughtCreature[] = []
  if (!blocked && caster.position) {
    const spreadOrigin = { at: origin, size: "Tiny" as const }
    for (const creature of everyone) {
      const placed = placedOf(creature)
      if (!placed) continue
      const isSelf = creature.id === caster.id

      let inside = false
      if (wall && wallData) {
        const half = wall.length / 2
        const along = Math.max(-half, Math.min(half, (placed.at.x - wallData.center.x) * wallData.across.x + (placed.at.y - wallData.center.y) * wallData.across.y))
        const nearest = { x: wallData.center.x + wallData.across.x * along, y: wallData.center.y + wallData.across.y * along }
        inside = between(nearest, placed.at) < wall.thickness / 2 + spaceOf(placed.size) / 2
      } else if (area) {
        if (selfOrigin) {
          if (area.shape === "cone" || area.shape === "cube" || area.shape === "line" || area.shape === "emanation") {
            inside = !isSelf && inArea(area, casterPos, toward, placed.at, originSpace)
          } else {
            inside = between2D(casterPos, placed.at) <= area.size + EPSILON
          }
        } else if (area.shape === "cube") {
          inside = Math.abs(placed.at.x - origin.x) <= area.size / 2 + EPSILON && Math.abs(placed.at.y - origin.y) <= area.size / 2 + EPSILON
        } else {
          inside = between2D(origin, placed.at) <= area.size + EPSILON
        }
      } else if (stays?.beside) {
        inside = !isSelf && between2D(origin, placed.at) <= 2.5 + spaceOf(placed.size) / 2
      }

      if (!inside) continue

      // Check Total Cover from the spell's point of origin (caster cannot block themself at origin).
      const cov: Cover =
        isSelf && selfOrigin
          ? "none"
          : coverBetween(playFloor.solids, spreadOrigin, placed, [], "point")
      if (cov === "total") continue

      const relation: CaughtCreature["relation"] = isSelf
        ? "self"
        : areEnemies(creature, caster)
          ? "foe"
          : sameSide(creature, caster)
            ? "ally"
            : sideOf(creature) === "none"
              ? "bystander"
              : "ally"

      caught.push({
        id: creature.id,
        name: creature.name ?? creature.id,
        at: roundPoint(placed.at),
        relation,
        cover: cov,
      })
    }
  }

  const foes = caught.filter((c) => c.relation === "foe")
  const allies = caught.filter((c) => c.relation === "ally")
  const bystanders = caught.filter((c) => c.relation === "bystander")
  const includesCaster = caught.some((c) => c.relation === "self")
  const selective = Boolean(area?.selective)
  const friendlyFire = Boolean(!blocked && isHarmful && !selective && (allies.length > 0 || includesCaster))

  const effectiveDistance = selfOrigin ? round1(rawDist) : round1(between2D(casterPos, origin))

  return {
    spellId,
    spellName,
    shape,
    selfOrigin,
    casterAt: casterPos,
    aimPoint: rawAim,
    origin,
    toward,
    ...(maxRange !== undefined ? { maxRange } : {}),
    distance: effectiveDistance,
    clampedToRange,
    blocked,
    ...(blockedReason ? { blockedReason } : {}),
    ...(blockedAt ? { blockedAt } : {}),
    footprint,
    caught,
    foes,
    allies,
    bystanders,
    includesCaster,
    friendlyFire,
    areaLabel,
  }
}

/** Prefix used to encode aimed spell coordinates inside `ReplyTarget.id` (keeps Convex validator intact). */
export const SPELL_AIM_PREFIX = "spell:"

/** Encode a spell id and aimed point `(x, y)` in feet into a Convex- and host-compatible `ReplyTarget`. */
export function encodeSpellAimTarget(spellId: string, at: Point, label: string): ReplyTarget {
  const x = round1(at.x)
  const y = round1(at.y)
  return {
    id: `${SPELL_AIM_PREFIX}${spellId}@${x},${y}`,
    kind: "place",
    label: label.slice(0, 100),
  }
}

/** Decode a spell id and aimed point from `ReplyTarget.id`, or undefined if not an aimed-spell target. */
export function decodeSpellAimTarget(id: string | undefined): { spellId: string; at: Point } | undefined {
  if (!id || !id.startsWith(SPELL_AIM_PREFIX)) return undefined
  const body = id.slice(SPELL_AIM_PREFIX.length)
  const atIdx = body.lastIndexOf("@")
  if (atIdx <= 0 || atIdx >= body.length - 3) return undefined
  const spellId = body.slice(0, atIdx)
  const coords = body.slice(atIdx + 1)
  const comma = coords.indexOf(",")
  if (comma <= 0 || comma === coords.length - 1) return undefined
  const x = Number(coords.slice(0, comma))
  const y = Number(coords.slice(comma + 1))
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined
  return { spellId, at: { x, y } }
}

/**
 * Build a structured `SpellAimDestination` from a confirmed `SpellAimPreview`, producing a human-readable cast action
 * and a structured `ReplyTarget` carrying the exact spell id and aimed coordinates `(x, y)` into the active turn.
 */
export function buildSpellAimDestination(preview: SpellAimPreview, places: readonly Pick<Place, "id" | "label" | "at">[] = []): SpellAimDestination {
  const confirmedAt = preview.selfOrigin ? preview.toward : preview.origin
  const nearest = places
    .map((place) => ({ place, dist: between2D(confirmedAt, place.at) }))
    .sort((a, b) => a.dist - b.dist)[0]

  const where =
    nearest && nearest.dist <= BASE_REACH + TOLERANCE
      ? `at ${nearest.place.label}`
      : nearest && nearest.dist <= 40
        ? `${Math.round(nearest.dist)} feet from ${nearest.place.label}`
        : `at (${round1(confirmedAt.x)}, ${round1(confirmedAt.y)})`

  const caughtSummary =
    preview.foes.length > 0
      ? preview.foes.length === 1
        ? `catching ${preview.foes[0].name}`
        : `catching ${preview.foes.map((f) => f.name).join(" and ")}`
      : undefined

  const labelParts = [preview.spellName]
  if (preview.foes.length > 0) labelParts.push(`${preview.foes.length} ${preview.foes.length === 1 ? "foe" : "foes"}`)
  if (preview.friendlyFire) labelParts.push("friendly fire")
  const label = labelParts.join(" · ")

  const verb = preview.shape === "point" && preview.areaLabel === "Teleport" ? `I cast ${preview.spellName} to teleport ${where}.` : preview.selfOrigin ? `I cast ${preview.spellName} aimed ${where}${caughtSummary ? `, ${caughtSummary}` : ""}.` : `I cast ${preview.spellName} centered ${where}${caughtSummary ? `, ${caughtSummary}` : ""}.`

  return {
    spellId: preview.spellId,
    spellName: preview.spellName,
    at: confirmedAt,
    foes: preview.foes,
    allies: preview.allies,
    includesCaster: preview.includesCaster,
    friendlyFire: preview.friendlyFire,
    distance: preview.distance,
    target: encodeSpellAimTarget(preview.spellId, confirmedAt, label),
    text: verb,
  }
}
