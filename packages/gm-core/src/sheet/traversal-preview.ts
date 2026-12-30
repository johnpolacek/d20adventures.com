import { hasFled, isAway, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { attacksOf, meleeReachOf } from "./attack"
import { isHidden } from "./conditions"
import { bonusActionsOf, bonusRuleFor, usable } from "./features"
import { type HazardRuntimeState } from "./hazards-state"
import { moveBudget } from "./moves"
import type { EncounterFloor } from "./placement"
import { areEnemies } from "./sides"
import { canSee, type Lighting } from "./sight"
import {
  attackReach,
  BASE_REACH,
  between,
  between2D,
  coverBetween,
  distance,
  type Floor,
  inSolid,
  inWater,
  placedOf,
  type Point,
  sizeOf,
  spanThrough,
  speedOf,
  stopShortFor,
} from "./space"
import { activeSurfaces } from "./surface-reactions"
import { effectiveFloor, type EffectiveFloorContext, isLinkVisibleToPlayer, visibleTraversalLinks } from "./traversal"
import {
  solveTraversal,
  type TraversalAlternative,
  type TraversalCheckRequired,
  type TraversalCreature,
  type TraversalMover,
  type TraversalSolveResult,
  type TraversalThreat,
} from "./traversal-solver"
import type { MoveSegment, RouteConstraint, TraversalKind, TraversalMethod } from "./traversal-types"

/**
 * Reusable read-only movement preview engine shared by:
 * - Natural-language action resolution & pre-attempt revision (`roll-requirement-service.ts`)
 * - Private Ask-the-GM tactical queries (`ask-gm.ts`)
 * - Tactical floor plans (`components/floorplan/`)
 * - Combat awareness UI (`app/dev/combat-awareness/`)
 * - NPC & AI companion movement planning (`npc-turn-*.ts`, `ai-pc-turn-service.ts`)
 *
 * Uses the exact same `solveTraversal()` math as execution and strictly strips hidden enemies,
 * undiscovered traps, secret passages (`state === "hidden"`), and unrevealed hazards so previews
 * never leak information unavailable to the player.
 */

export type MovementPreviewRequest = {
  floor: Floor | EncounterFloor
  effectiveContext?: EffectiveFloorContext
  mover: TraversalMover
  characters: readonly TraversalCreature[]
  /** Target point, named place id, or target character id. */
  destination?: Point
  targetId?: string
  placeId?: string
  /** Optional explicit/conditional/flexible route constraint. */
  constraint?: RouteConstraint
  /** Feet there are beyond the turn's own movement: outside a fight no one counts them. */
  extra?: number
  /** Whether the mover also wants to follow up with an attack, cast, or other Action. */
  followUp?: "attack" | "cast" | "action" | "none"
  /** Optional specific weapon id for melee/ranged reach checks. */
  weaponId?: string
  /** Combat & sight context. */
  fight?: boolean
  disengaged?: boolean
  lighting?: Lighting
  hazards?: Partial<HazardRuntimeState>
  encounterId?: string
  /** If true (default), strictly filter out hidden enemies, secret links, and undiscovered hazards. */
  respectVisibility?: boolean
  /** Optional item ownership check for `requiresItem` links. */
  hasItem?: (itemId: string) => boolean
  /** Leave `alternatives` empty: finding other ways round costs more than the way itself, and not every reader shows them. */
  skipAlternatives?: boolean
}

export type MovementActionPreview = {
  requested: {
    destinationLabel: string
    destination: Point
    targetId?: string
    placeId?: string
    viaLinkId?: string
    viaKind?: TraversalKind
    method?: TraversalMethod
    followUp: "attack" | "cast" | "action" | "none"
  }
  reachable: boolean
  blocked: boolean
  clamped: boolean
  path: Point[]
  segments: MoveSegment[]
  distanceFeet: number
  movementCostFeet: number
  fullCostFeet?: number
  remainingBeforeFeet: number
  remainingAfterFeet: number
  usedAllMovement: boolean
  actionCost: "none" | "action" | "bonus" | "free-object"
  requiresDash: boolean
  canDash: boolean
  bonusDashAvailable?: { id: string; name: string }
  actionRemains: boolean
  bonusActionRemains: boolean
  checksRequired: TraversalCheckRequired[]
  knownHazards: string[]
  opportunityAttackers: TraversalThreat[]
  landingPoint: Point
  usedLinkIds: string[]
  followUpPossible: boolean
  followUpCover?: "none" | "half" | "three-quarters" | "total"
  followUpNote?: string
  rangedAlternativeNote?: string
  unavailableReason?: string
  alternatives: TraversalAlternative[]
  /** Concise 1–2 sentence player-facing summary. */
  summary: string
}

/** Find an available Bonus Action Dash for `mover` (e.g., Rogue Cunning Action, Monk Step of the Wind, Orc Adrenaline Rush, Expeditious Retreat). */
export function bonusDashFor(mover: TraversalMover): { id: string; name: string } | undefined {
  if (mover.bonusActionUsed) return undefined
  const actions = bonusActionsOf(mover)
  for (const act of actions) {
    if (!usable(act)) continue
    const rule = bonusRuleFor(mover, act.id)
    if (rule?.dash) return { id: act.id, name: act.name }
  }
  return undefined
}

/** Filter floor & creatures to only what `mover` can publicly perceive (zero secret/hidden leaks). */
function playerVisibleView(
  floor: Floor,
  mover: TraversalMover,
  characters: readonly TraversalCreature[],
  lighting: Lighting | undefined,
  respectVisibility: boolean
): { safeFloor: Floor; visibleOthers: TraversalCreature[] } {
  const activeOthers = characters.filter((c) => c.id !== mover.id && Boolean(c.position) && !isAway(c) && !isDead(c) && !hasFled(c))
  if (!respectVisibility) {
    return { safeFloor: floor, visibleOthers: activeOthers }
  }
  const safeLinks = floor.links ? floor.links.filter(isLinkVisibleToPlayer) : undefined
  const safeFloor: Floor = safeLinks ? { ...floor, links: safeLinks } : floor
  const everyone = [mover, ...activeOthers]
  const visibleOthers = activeOthers.filter((other) => {
    if (!areEnemies(other, mover)) return true
    if (isHidden(other)) return false
    if (!canSee(mover, other, everyone, lighting)) return false
    return true
  })
  return { safeFloor, visibleOthers }
}

/** Collect names of known visible ground hazards crossed along `path`. */
function hazardsAlongPath(
  floor: Floor,
  mover: TraversalMover,
  others: readonly TraversalCreature[],
  path: readonly Point[],
  hazards?: Partial<HazardRuntimeState>,
  encounterId?: string
): string[] {
  if (path.length < 2) return []
  const surfaces =
    floor.hazards?.length || hazards?.surfaces?.length
      ? activeSurfaces({
          floor,
          characters: [mover, ...others] as Parameters<typeof activeSurfaces>[0]["characters"],
          state: hazards,
          encounterId,
        })
      : []
  const found = new Set<string>()
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i]
    const b = path[i + 1]
    for (const s of surfaces) {
      if (spanThrough(s.shape, a, b) || inSolid(s.shape, b)) found.add(`${s.label} (${s.kind})`)
    }
    if (floor.water?.length && (inWater(floor.water, b) || inWater(floor.water, a))) {
      found.add("deep water (swimming)")
    }
  }
  return [...found]
}

/**
 * Read-only tactical movement preview sharing exact mechanics with execution.
 */
export function previewMovementAction(args: MovementPreviewRequest): MovementActionPreview {
  const respectVisibility = args.respectVisibility !== false
  const projected = args.effectiveContext
    ? effectiveFloor(args.floor, {
        ...args.effectiveContext,
        characters: args.characters,
        hazards: args.hazards ?? args.effectiveContext.hazards,
        encounterId: args.encounterId ?? args.effectiveContext.encounterId,
      })
    : args.floor
  const { safeFloor, visibleOthers } = playerVisibleView(projected, args.mover, args.characters, args.lighting, respectVisibility)
  const from = args.mover.position ?? { x: 0, y: 0 }
  const followUp = args.followUp ?? "none"

  // Resolve destination point and label.
  const targetCreature = args.targetId ? visibleOthers.find((c) => c.id === args.targetId) : undefined
  const places = "places" in safeFloor ? (safeFloor as EncounterFloor).places : []
  const place = args.placeId ? places.find((p) => p.id === args.placeId) : undefined
  const destPoint: Point = args.destination ?? targetCreature?.position ?? place?.at ?? from
  const destLabel = targetCreature?.name ?? place?.label ?? `(${Math.round(destPoint.x)}, ${Math.round(destPoint.y)})`

  // Determine weapon melee reach if following up with an attack.
  const attacks = args.mover.sheet || args.mover.statBlock ? attacksOf(args.mover) : []
  const chosenAttack = args.weaponId ? attacks.find((a) => a.id === args.weaponId) : attacks.find((a) => a.reach !== undefined) ?? attacks[0]
  const meleeReach = chosenAttack?.reach ?? (args.mover.sheet || args.mover.statBlock ? meleeReachOf(args.mover) : BASE_REACH)
  const stopShort = targetCreature ? stopShortFor(sizeOf(args.mover), sizeOf(targetCreature), meleeReach) : 0

  const own = moveBudget(args.mover, visibleOthers, false)
  const remainingBefore = own > 0 ? own + (args.extra ?? 0) : 0
  const dashBudget = moveBudget(args.mover, visibleOthers, true) + (own > 0 ? (args.extra ?? 0) : 0)
  const dashExtra = Math.max(0, dashBudget - remainingBefore)
  const bonusDash = bonusDashFor(args.mover)
  const actionDashAvailable = !args.mover.actionUsed && dashExtra > 0
  const canDash = Boolean(bonusDash || actionDashAvailable)

  const solved: TraversalSolveResult = solveTraversal({
    floor: safeFloor,
    mover: args.mover,
    others: visibleOthers,
    destination: destPoint,
    stopShort,
    ...(targetCreature ? { targetId: targetCreature.id } : {}),
    budget: remainingBefore,
    dashExtra,
    ...(args.constraint ? { constraint: args.constraint } : {}),
    fight: args.fight,
    disengaged: args.disengaged,
    lighting: args.lighting,
    hazards: args.hazards,
    encounterId: args.encounterId,
    hasItem: args.hasItem,
    ...(args.skipAlternatives ? { skipAlternatives: true } : {}),
  })

  const linkNeedsAction = solved.linkActionCost === "action"
  const linkNeedsBonus = solved.linkActionCost === "bonus"
  const requiresDash = solved.needsDash
  const dashUsesAction = requiresDash && !bonusDash
  const actionRemains = !args.mover.actionUsed && !linkNeedsAction && !dashUsesAction
  const bonusActionRemains = !args.mover.bonusActionUsed && !linkNeedsBonus && !(requiresDash && Boolean(bonusDash))
  const actionCost: MovementActionPreview["actionCost"] = linkNeedsAction || dashUsesAction ? "action" : linkNeedsBonus || (requiresDash && bonusDash) ? "bonus" : solved.linkActionCost

  // Check if a follow-up attack/cast/action is possible from the landing point.
  let followUpPossible = true
  let followUpCover: MovementActionPreview["followUpCover"]
  let followUpNote: string | undefined
  if (followUp === "attack" && targetCreature?.position) {
    const landingPlaced = { at: solved.endpoint, size: sizeOf(args.mover) }
    const targetPlaced = placedOf(targetCreature)!
    const dAfter = distance(landingPlaced, targetPlaced)
    followUpCover = coverBetween(safeFloor.solids, landingPlaced, targetPlaced, [], "space", safeFloor.levels)
    const band = chosenAttack ? attackReach({ distance: dAfter, reach: chosenAttack.reach, range: chosenAttack.range }) : dAfter <= meleeReach + 0.5 ? "reach" : "out"
    if (!actionRemains) {
      followUpPossible = false
      followUpNote = args.mover.actionUsed
        ? "Your Action is already spent this turn."
        : requiresDash
          ? "Dashing to get there uses your Action, leaving no Action to attack."
          : "Crossing that obstacle uses your Action."
    } else if (followUpCover === "total") {
      followUpPossible = false
      followUpNote = `${targetCreature.name} has Total Cover from there.`
    } else if (band === "out") {
      followUpPossible = false
      followUpNote = `${targetCreature.name} is still ${Math.round(dAfter)} ft away from there (out of reach).`
    } else {
      followUpPossible = true
      const coverSuffix = followUpCover && followUpCover !== "none" ? ` (${followUpCover} cover)` : ""
      followUpNote = `You'll be within reach of ${targetCreature.name}${coverSuffix} and still have your Action.`
    }
  } else if (followUp === "action" || followUp === "cast") {
    followUpPossible = actionRemains
    if (!actionRemains) {
      followUpNote = args.mover.actionUsed ? "Your Action is already spent this turn." : "This move requires your Action."
    }
  }

  // Check if a ranged attack from the current spot or entry point is a useful alternative (e.g. shooting through an open window!).
  let rangedAlternativeNote: string | undefined
  if (targetCreature?.position && (!solved.reachable || !followUpPossible) && !args.mover.actionUsed) {
    const rangedWeapon = attacks.find((a) => Boolean(a.range))
    if (rangedWeapon) {
      const checkSpot = solved.reachesEntry && solved.entryPoint ? solved.entryPoint : from
      const d = distance({ at: checkSpot, size: sizeOf(args.mover) }, placedOf(targetCreature)!)
      const band = attackReach({ distance: d, range: rangedWeapon.range })
      const cov = coverBetween(safeFloor.solids, { at: checkSpot, size: sizeOf(args.mover) }, placedOf(targetCreature)!, [], "space", safeFloor.levels)
      if ((band === "normal" || band === "long") && cov !== "total") {
        const covWord = cov !== "none" ? ` (${cov} cover)` : ""
        rangedAlternativeNote = `You could attack ${targetCreature.name} with ${rangedWeapon.name} from ${solved.reachesEntry ? "the opening" : "here"} instead${covWord}.`
      }
    }
  }

  const knownHazards = hazardsAlongPath(safeFloor, args.mover, visibleOthers, solved.path, args.hazards, args.encounterId)

  // Build crisp player-facing summary.
  const viaLink = solved.usedLinkIds[0] ? visibleTraversalLinks(safeFloor).find((l) => l.id === solved.usedLinkIds[0]) : undefined
  let summary: string
  if (solved.blocked) {
    const altLine = solved.alternatives[0] ? ` Alternative: ${solved.alternatives[0].label} (${Math.round(solved.alternatives[0].costFeet)} ft).` : ""
    summary = `${solved.reason ?? "That route is blocked."}${altLine}`
  } else if (solved.reachable) {
    const movePhrase = solved.usedAllMovement
      ? viaLink
        ? `Crossing ${viaLink.label} will use your remaining movement (${Math.round(solved.cost)} ft).`
        : `This move will use your remaining movement (${Math.round(solved.cost)} ft).`
      : viaLink
        ? `Going via ${viaLink.label} costs ${Math.round(solved.cost)} ft (${Math.round(solved.remainingAfter)} ft left).`
        : `Reaching ${destLabel} costs ${Math.round(solved.cost)} ft (${Math.round(solved.remainingAfter)} ft left).`
    const checkPhrase = solved.checksRequired.length
      ? ` Requires ${solved.checksRequired.map((c) => `DC ${c.check.dc} ${c.check.skill}`).join(", ")}.`
      : ""
    const oaPhrase = solved.opportunityAttackers.length
      ? ` Provokes Opportunity Attack from ${solved.opportunityAttackers.map((t) => t.name).join(", ")}.`
      : ""
    const followPhrase = followUpNote ? ` ${followUpNote}` : actionRemains ? " Your Action remains available." : ""
    summary = `${movePhrase}${checkPhrase}${oaPhrase}${followPhrase}`.trim()
  } else if (solved.reachesEntry && requiresDash) {
    const dashWord = bonusDash ? `Dash (${bonusDash.name}, Bonus Action)` : "Dash (your Action)"
    const entryLink = solved.plannedLinkIds[0] ? visibleTraversalLinks(safeFloor).find((l) => l.id === solved.plannedLinkIds[0]) : undefined
    const altRanged = rangedAlternativeNote ? ` ${rangedAlternativeNote}` : ""
    summary = `You can reach ${entryLink?.label ?? "the opening"} this turn (${Math.round(solved.entryCost ?? 0)} ft), but getting through it would require ${dashWord}.${altRanged}`
  } else if (requiresDash) {
    const dashWord = bonusDash ? `Dash (${bonusDash.name}, Bonus Action — Action stays free)` : canDash ? "Dash (uses your Action)" : "Dash (unavailable — Action already used)"
    const altRanged = rangedAlternativeNote ? ` ${rangedAlternativeNote}` : ""
    summary = `${solved.reason ?? `Reaching ${destLabel} requires Dash.`} Needs ${dashWord}.${altRanged}`
  } else {
    const altRanged = rangedAlternativeNote ? ` ${rangedAlternativeNote}` : ""
    summary = `${solved.reason ?? `${destLabel} is out of reach this turn.`}${altRanged}`
  }

  return {
    requested: {
      destinationLabel: destLabel,
      destination: destPoint,
      ...(targetCreature ? { targetId: targetCreature.id } : {}),
      ...(place ? { placeId: place.id } : {}),
      ...(args.constraint?.viaLinkId ? { viaLinkId: args.constraint.viaLinkId } : {}),
      ...(args.constraint?.viaKind ? { viaKind: args.constraint.viaKind } : {}),
      ...(args.constraint?.method ? { method: args.constraint.method } : {}),
      followUp,
    },
    reachable: solved.reachable,
    blocked: solved.blocked,
    clamped: solved.clamped,
    path: solved.path,
    segments: solved.segments,
    distanceFeet: solved.straightFeet,
    movementCostFeet: solved.cost,
    ...(solved.fullCost !== undefined ? { fullCostFeet: solved.fullCost } : {}),
    remainingBeforeFeet: solved.remainingBefore,
    remainingAfterFeet: solved.remainingAfter,
    usedAllMovement: solved.usedAllMovement,
    actionCost,
    requiresDash,
    canDash,
    ...(bonusDash ? { bonusDashAvailable: bonusDash } : {}),
    actionRemains,
    bonusActionRemains,
    checksRequired: solved.checksRequired,
    knownHazards,
    opportunityAttackers: solved.opportunityAttackers,
    landingPoint: solved.endpoint,
    usedLinkIds: solved.usedLinkIds,
    followUpPossible,
    ...(followUpCover ? { followUpCover } : {}),
    ...(followUpNote ? { followUpNote } : {}),
    ...(rangedAlternativeNote ? { rangedAlternativeNote } : {}),
    ...(solved.reason ? { unavailableReason: solved.reason } : {}),
    alternatives: solved.alternatives,
    summary,
  }
}

/**
 * Compact, read-only tactical movement briefing for `mover` against all visible combatants and visible `TraversalLink`s.
 * Used by `askGM`, NPCs, and AI companions so every tactical question sees real routed distances and rules rather than
 * straight-line Euclidean guesses — while never leaking hidden enemies, traps, or secret passages.
 */
export function tacticalMovementSummary(args: {
  floor: Floor | EncounterFloor
  effectiveContext?: EffectiveFloorContext
  mover: TraversalMover
  characters: readonly TraversalCreature[]
  fight?: boolean
  lighting?: Lighting
  hazards?: Partial<HazardRuntimeState>
  encounterId?: string
  respectVisibility?: boolean
}): string {
  const respectVisibility = args.respectVisibility !== false
  const projected = args.effectiveContext
    ? effectiveFloor(args.floor, {
        ...args.effectiveContext,
        characters: args.characters,
        hazards: args.hazards ?? args.effectiveContext.hazards,
        encounterId: args.encounterId ?? args.effectiveContext.encounterId,
      })
    : args.floor
  const { safeFloor, visibleOthers } = playerVisibleView(projected, args.mover, args.characters, args.lighting, respectVisibility)
  const remaining = moveBudget(args.mover, visibleOthers, false)
  const dash = moveBudget(args.mover, visibleOthers, true)
  const bonusDash = bonusDashFor(args.mover)
  const lines: string[] = []

  const speedVal = speedOf(args.mover)
  if (speedVal !== undefined) {
    const dashNote = bonusDash
      ? `Bonus Action Dash (${bonusDash.name}) available -> ${dash} ft while keeping Action`
      : !args.mover.actionUsed && dash > remaining
        ? `Action Dash available -> ${dash} ft (spends Action)`
        : "Dash unavailable (Action already used)"
    lines.push(`Movement: ${remaining} ft left (Speed ${speedVal} ft; ${dashNote}).`)
  }

  const links = visibleTraversalLinks(safeFloor)
  if (links.length) {
    lines.push(
      `Visible openings/routes: ${links
        .map((l) => {
          const costStr =
            l.cost.kind === "all-movement"
              ? "uses all movement"
              : l.cost.kind === "flat"
                ? `${l.cost.feet} ft`
                : l.cost.kind
          const checkStr = l.check ? `, DC ${l.check.dc} ${l.check.skill}` : ", no check"
          return `${l.label} [${l.id}] (${l.kind}, ${l.state}, ${costStr}${checkStr})`
        })
        .join("; ")}.`
    )
  }

  const foes = visibleOthers.filter((c) => areEnemies(c, args.mover) && c.position)
  if (foes.length && args.mover.position) {
    const foeLines: string[] = []
    for (const foe of foes.slice(0, 6)) {
      const prev = previewMovementAction({
        floor: safeFloor,
        mover: args.mover,
        characters: [args.mover, ...visibleOthers],
        targetId: foe.id,
        followUp: "attack",
        fight: args.fight,
        lighting: args.lighting,
        hazards: args.hazards,
        encounterId: args.encounterId,
        respectVisibility: false, // already filtered
        skipAlternatives: true, // not told below
      })
      const straight = Math.round(between2D(args.mover.position, foe.position!))
      const routed = prev.fullCostFeet !== undefined ? `${Math.round(prev.fullCostFeet)} ft routed` : "blocked"
      const status = prev.reachable
        ? prev.followUpPossible
          ? "CAN reach & attack this turn"
          : `reachable (${prev.followUpNote ?? "no Action left"})`
        : prev.requiresDash
          ? bonusDash
            ? `needs ${bonusDash.name} (Bonus Action) — Action stays free`
            : "needs Dash (uses Action, no melee attack)"
          : prev.blocked
            ? `blocked (${prev.unavailableReason ?? "no route"})`
            : "out of reach this turn"
      const oa = prev.opportunityAttackers.length ? ` [OA: ${prev.opportunityAttackers.map((t) => t.name).join(", ")}]` : ""
      const ranged = prev.rangedAlternativeNote ? ` (${prev.rangedAlternativeNote})` : ""
      foeLines.push(`- ${foe.name}: ${straight} ft straight, ${routed} -> ${status}${oa}${ranged}`)
    }
    lines.push(`Reachable foes:\n${foeLines.join("\n")}`)
  }

  return lines.join("\n")
}
