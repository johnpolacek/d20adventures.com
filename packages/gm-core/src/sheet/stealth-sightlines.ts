import { type Hider, passivePerception } from "./hiding"
import {
  blindsightReaches,
  canSee,
  DEFAULT_LIGHTING,
  type Lighting,
  obscurementBetween,
  sensesOf,
  type SightCreature,
} from "./sight"
import { between2D, coverBetween, type Floor, type Point, placedOf, solidAt } from "./space"
import type { WorldObjectsState } from "./world-objects"

/**
 * HOUSE / BG3-INSPIRED EXPLORATION VISION & NON-COMBAT STEALTH LAYER
 * (Explicitly isolated from SRD 5.2.1 core combat rules; built atop SRD Hide, Passive Perception, Lighting & LOS.)
 *
 * Tracks NPC facing direction, vision cones, and alertness bands ("unaware" | "suspicious" | "alert")
 * outside combat, computes wall-clipped vision-cone polygons for floor-plan UI rendering, and evaluates
 * hero sneaking against Passive Perception + lighting + vision cones + cover/occlusion.
 */

export const HOUSE_RULE_TAG = "house:exploration-sightlines" as const

export type Alertness = "unaware" | "suspicious" | "alert"

export type NpcSightline = {
  npcId: string
  position: Point
  /** Facing direction in degrees (0 = +x east, 90 = +y south/north, -90 = -y). */
  facingDeg: number
  /** Half-angle of the vision cone in degrees (default 55° = 110° total FOV). */
  coneHalfAngleDeg: number
  /** Effective vision range in feet, accounting for ambient lighting and special senses. */
  rangeFt: number
  alertness: Alertness
}

export const DEFAULT_CONE_HALF_ANGLE_DEG = 55
export const DEFAULT_BRIGHT_SIGHT_RANGE_FT = 60
export const DEFAULT_DIM_SIGHT_RANGE_FT = 45

/** Derive an NPC's effective non-combat vision range in feet from senses and ambient lighting. */
export function sightRangeOf(npc: SightCreature, lighting: Lighting = DEFAULT_LIGHTING): number {
  const senses = sensesOf(npc)
  const blinded = npc.conditions?.some((c) => c.id === "blinded")
  if (blinded) return senses.blindsight
  if (lighting === "sunlight" || lighting === "bright") {
    return Math.max(DEFAULT_BRIGHT_SIGHT_RANGE_FT, senses.darkvision, senses.truesight, senses.devilsSight, senses.blindsight)
  }
  if (lighting === "dim") {
    return Math.max(DEFAULT_DIM_SIGHT_RANGE_FT, senses.darkvision, senses.truesight, senses.devilsSight, senses.blindsight)
  }
  // Darkness: only piercing senses see into unlit darkness (lit objects nearby are handled via `canSee` in stealth checks).
  return Math.max(senses.darkvision, senses.truesight, senses.devilsSight, senses.blindsight)
}

/** Build a tracked NPC sightline for exploration stealth and floor-plan rendering. */
export function buildNpcSightline(
  npc: SightCreature & { id: string },
  facingDeg: number,
  opts: { alertness?: Alertness; coneHalfAngleDeg?: number; rangeFt?: number; lighting?: Lighting } = {}
): NpcSightline | undefined {
  if (!npc.position) return undefined
  return {
    npcId: npc.id,
    position: npc.position,
    facingDeg,
    coneHalfAngleDeg: opts.coneHalfAngleDeg ?? DEFAULT_CONE_HALF_ANGLE_DEG,
    rangeFt: opts.rangeFt ?? sightRangeOf(npc, opts.lighting),
    alertness: opts.alertness ?? "unaware",
  }
}

/** Shortest signed angle difference in degrees within [-180, 180]. */
function angleDeltaDeg(a: number, b: number): number {
  let diff = ((a - b + 540) % 360) - 180
  if (diff < -180) diff += 360
  return diff
}

/** Whether `targetPoint` lies within an NPC's directional vision cone and unblocked by walls. */
export function isInVisionCone(sightline: NpcSightline, targetPoint: Point, floor?: Floor): boolean {
  if (sightline.rangeFt <= 0) return false
  const dist = between2D(sightline.position, targetPoint)
  if (dist > sightline.rangeFt + 0.5) return false
  if (dist > 1e-6) {
    const angle = (Math.atan2(targetPoint.y - sightline.position.y, targetPoint.x - sightline.position.x) * 180) / Math.PI
    if (Math.abs(angleDeltaDeg(angle, sightline.facingDeg)) > sightline.coneHalfAngleDeg) return false
  }
  if (floor) {
    const cover = coverBetween(floor.solids, { at: sightline.position }, { at: targetPoint }, [], "point", floor.levels)
    if (cover === "total") return false
  }
  return true
}

/**
 * Compute a wall-clipped 2D vision-cone polygon for floor-plan UI rendering.
 * Casts `rays` evenly spaced rays across the vision cone, marching to `rangeFt` or the first blocking solid.
 */
export function visionConePolygon(sightline: NpcSightline, floor?: Floor, rays = 12): Point[] {
  if (sightline.rangeFt <= 0) return []
  const points: Point[] = [{ x: sightline.position.x, y: sightline.position.y }]
  const startDeg = sightline.facingDeg - sightline.coneHalfAngleDeg
  const totalDeg = sightline.coneHalfAngleDeg * 2
  const solids = floor?.solids.filter((s) => s.top === undefined || s.top >= 5) ?? []
  const stepFt = 1
  for (let i = 0; i <= rays; i++) {
    const rad = ((startDeg + (totalDeg * i) / rays) * Math.PI) / 180
    const dx = Math.cos(rad)
    const dy = Math.sin(rad)
    let reach = sightline.rangeFt
    if (solids.length) {
      for (let d = stepFt; d <= sightline.rangeFt; d += stepFt) {
        const probe: Point = { x: sightline.position.x + dx * d, y: sightline.position.y + dy * d, z: sightline.position.z }
        if (solidAt(solids, probe)) {
          reach = Math.max(0, d - stepFt)
          break
        }
      }
    }
    points.push({
      x: Math.round((sightline.position.x + dx * reach) * 100) / 100,
      y: Math.round((sightline.position.y + dy * reach) * 100) / 100,
    })
  }
  return points
}

export type ExplorationStealthResult = {
  hidden: boolean
  spottedBy: string[]
  suspiciousNpcs: string[]
  sightlines: NpcSightline[]
  facts: string[]
}

/**
 * Evaluate a hero sneaking outside combat against NPC sightlines, Passive Perception, lighting, and occlusion.
 *
 * Rules:
 * - Outside an NPC's vision cone (and outside Blindsight): NPC suffers -5 Passive Perception (unlooking), and
 *   cannot spot the hero visually — at worst hears movement if Stealth < passive - 5 (becomes `suspicious`).
 * - Inside an NPC's vision cone with clear LOS:
 *   - Heavily Obscured or behind Total Cover: NPC cannot see hero (remains `unaware`).
 *   - Stealth >= effective Passive Perception: remains hidden (`unaware`).
 *   - Effective Passive - 5 <= Stealth < effective Passive (or in Dim Light / Half-to-3/4 Cover): NPC turns `suspicious`.
 *   - Stealth < effective Passive - 5 (or caught in Bright Light without cover): NPC becomes `alert` and spots hero.
 */
export function evaluateExplorationStealth(args: {
  sneaker: Hider & SightCreature
  stealthTotal: number
  sightlines: readonly NpcSightline[]
  npcs: readonly (Hider & SightCreature)[]
  floor?: Floor
  lighting?: Lighting
  worldObjects?: WorldObjectsState
}): ExplorationStealthResult {
  const lighting = args.lighting ?? DEFAULT_LIGHTING
  const present = [args.sneaker, ...args.npcs]
  const spottedBy: string[] = []
  const suspiciousNpcs: string[] = []
  const facts: string[] = []
  const updatedSightlines: NpcSightline[] = []

  for (const sl of args.sightlines) {
    const npc = args.npcs.find((c) => c.id === sl.npcId)
    if (!npc || !args.sneaker.position) {
      updatedSightlines.push(sl)
      continue
    }
    const basePassive = passivePerception(npc, present, lighting, args.sneaker)
    const inCone = isInVisionCone(sl, args.sneaker.position, args.floor)
    const viaBlindsight = blindsightReaches(npc, args.sneaker)
    const obs = obscurementBetween(npc, args.sneaker, present, lighting, args.worldObjects)
    const cover =
      args.floor && placedOf(npc) && placedOf(args.sneaker)
        ? coverBetween(args.floor.solids, placedOf(npc)!, placedOf(args.sneaker)!, [], "space", args.floor.levels)
        : "none"

    if (!viaBlindsight && (!inCone || obs === "heavily" || cover === "total")) {
      // Out of sight cone or occluded: only faint sound check if sneaker is very close (<= 15 ft) and noisy.
      const dist = between2D(sl.position, args.sneaker.position)
      if (dist <= 15 && args.stealthTotal < basePassive - 5) {
        const towardDeg = Math.round((Math.atan2(args.sneaker.position.y - sl.position.y, args.sneaker.position.x - sl.position.x) * 180) / Math.PI)
        suspiciousNpcs.push(npc.id)
        updatedSightlines.push({ ...sl, alertness: "suspicious", facingDeg: towardDeg })
        facts.push(`${npc.name} hears movement nearby and turns suspicious (Stealth ${args.stealthTotal} vs hearing ${basePassive - 5}).`)
      } else {
        updatedSightlines.push(sl)
      }
      continue
    }

    // Inside vision cone (or Blindsight) and not heavily obscured / totally covered:
    const visible = viaBlindsight || canSee(npc, args.sneaker, present, lighting, args.worldObjects)
    if (!visible) {
      updatedSightlines.push(sl)
      continue
    }
    const coverBonus = cover === "three-quarters" ? 5 : cover === "half" ? 2 : 0
    const effectiveStealth = args.stealthTotal + coverBonus
    if (effectiveStealth >= basePassive) {
      updatedSightlines.push(sl)
      continue
    }
    if (effectiveStealth >= basePassive - 5 && (obs === "lightly" || cover !== "none" || sl.alertness === "unaware")) {
      suspiciousNpcs.push(npc.id)
      updatedSightlines.push({ ...sl, alertness: "suspicious" })
      facts.push(`${npc.name} catches a glimpse of ${args.sneaker.name} and becomes suspicious (Stealth ${effectiveStealth} vs Passive Perception ${basePassive}).`)
    } else {
      spottedBy.push(npc.id)
      updatedSightlines.push({ ...sl, alertness: "alert" })
      facts.push(`${npc.name} spots ${args.sneaker.name} (Stealth ${effectiveStealth} vs Passive Perception ${basePassive})!`)
    }
  }

  return {
    hidden: spottedBy.length === 0,
    spottedBy,
    suspiciousNpcs,
    sightlines: updatedSightlines,
    facts,
  }
}

/** Concise GM-prompt summary of non-combat NPC sightlines and alertness bands. */
export function sightlinesPromptLines(sightlines: readonly NpcSightline[], names: ReadonlyMap<string, string>): string[] {
  const compass = (deg: number) => {
    const dirs = ["east", "southeast", "south", "southwest", "west", "northwest", "north", "northeast"]
    const norm = ((deg % 360) + 360) % 360
    return dirs[Math.round(norm / 45) % 8]
  }
  return sightlines.map((sl) => {
    const name = names.get(sl.npcId) ?? sl.npcId
    return `- ${name} faces ${compass(sl.facingDeg)} (${sl.rangeFt}-ft cone, ${sl.alertness}).`
  })
}
