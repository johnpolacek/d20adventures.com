import { z } from "zod"
import { hasFled, isAway, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { DIFFICULTY_CLASSES, difficulties } from "./check"
import type { SurfaceRegion } from "./hazards-state"
import type { EncounterFloor } from "./placement"
import { sameSide, type Sided } from "./sides"
import {
  between,
  between2D,
  type Floor,
  heightAt,
  inSolid,
  inWater,
  type Point,
  sizeOf,
  solidAt,
  spanThrough,
  standingRoom,
  type Standing,
} from "./space"
import { castCost, spellsOf } from "./spells"
import { normalizeFloorLinks } from "./traversal"
import { solveTraversal, type TraversalCreature, type TraversalMover } from "./traversal-solver"
import {
  traversalCheckSkillSchema,
  type TraversalCostSpec,
  type TraversalLink,
  type TraversalMethod,
} from "./traversal-types"
import type { WorldObject } from "./world-objects"

/**
 * Structured AI GM adjudication for creative environmental movement that an adventure author did
 * not explicitly anticipate (e.g., fallen tree bridge, stacking crates, throwing a rope over a beam,
 * breaking floorboards, ally boost, swinging from a chandelier, Mage Hand unlatching a window,
 * freezing water into an ice crossing, transforming into a smaller creature to enter a gap).
 *
 * Division of responsibility:
 * - AI GM proposes *how* an established environmental feature could be used, optional check/stakes,
 *   and whether the action modifies the environment (`creativeTraversalProposalSchema`).
 * - The rules engine (`validateCreativeTraversal`) validates physical geometry, wall solidity,
 *   character inventory, known spells & slots, nearby conscious allies, legal landing spots,
 *   movement budget, and action economy — refusing unearned gear/spells or wall-clipping,
 *   reserving checks for genuinely uncertain outcomes, and persisting approved environmental changes
 *   into `WorldObjectsState` (`kind: "traversal"`) or `HazardRuntimeState` (`surfaces`).
 */

export const creativeTraversalProposalSchema = z.object({
  kind: z.enum(["improvised", "furniture", "ledge", "gap", "rope", "window", "barricade", "crawlspace", "water-edge"]),
  label: z.string().min(1).max(80).describe("Short concrete description of the improvised route or environmental use, e.g. 'rope thrown over roof beam', 'stacked crates beneath upper window'"),
  method: z.enum(["walk", "climb", "vault", "jump", "drop", "crawl", "squeeze", "swim", "open", "break", "fly"]),
  fromPlaceOrActor: z.string().max(80).optional().describe("Named place id or character id near where the improvised route starts (defaults to actor's position)"),
  toPlaceOrActor: z.string().max(80).optional().describe("Named place id or character id near where the improvised route ends"),
  usesItem: z.string().max(60).optional().describe("Item/gear from the character's pack or equipment required for this maneuver (e.g. 'rope', 'crowbar', 'grappling-hook')"),
  usesSpell: z.string().max(60).optional().describe("Spell id used to create/enable the crossing (e.g. 'mage-hand', 'ray-of-frost', 'passwall', 'shape-water')"),
  usesAllyId: z.string().max(80).optional().describe("Ally id within 5–10 ft helping boost or lower the character"),
  modifiesEnvironment: z
    .enum(["none", "create-link", "open-link", "break-obstacle", "freeze-water", "block-link"])
    .default("none")
    .describe("Whether this action leaves a persistent change to the scene for subsequent turns and NPCs"),
  targetLinkId: z.string().max(80).optional().describe("Existing traversal link id being opened, broken, or blocked"),
  checkSkill: z.union([z.literal("none"), traversalCheckSkillSchema]).optional().describe("Ability/skill check ONLY when outcome is genuinely uncertain with meaningful stakes; 'none' for reasonable routine actions"),
  checkDifficulty: z.enum(difficulties).optional().describe("SRD difficulty ladder name when checkSkill is not 'none'"),
  failureEffect: z.enum(["stop", "prone", "fall", "into-water"]).optional().describe("Mechanical consequence if the check fails"),
  costKind: z.enum(["distance", "climb", "difficult", "all-movement", "half-movement"]).optional().describe("Movement cost rule for crossing this route"),
  spendsAction: z.boolean().optional().describe("True if setting up/breaking/manipulating the obstacle consumes the character's Action"),
})
export type CreativeTraversalProposal = z.infer<typeof creativeTraversalProposalSchema>

export type CreativeTraversalValidation =
  | {
      ok: false
      revise: true
      reason: string
      alternatives?: string[]
    }
  | {
      ok: true
      link?: TraversalLink
      worldObject?: WorldObject
      surface?: SurfaceRegion
      check?: {
        skill: z.infer<typeof traversalCheckSkillSchema>
        dc: number
        failureEffect: "stop" | "prone" | "fall" | "into-water"
      }
      spendsAction: boolean
      fact: string
      destination: Point
    }

const WALL_OPENING_SPELLS = new Set(["passwall", "disintegrate", "stone-shape", "dimension-door", "misty-step", "etherealness", "gaseous-form"])
const WATER_FREEZING_SPELLS = new Set(["ray-of-frost", "cone-of-cold", "ice-storm", "sleet-storm", "freezing-sphere", "frostbite", "shape-water"])
const REMOTE_OPEN_SPELLS = new Set(["mage-hand", "knock", "telekinesis", "thaumaturgy", "unseen-servant"])

function carriesNamedItem(mover: TraversalMover, itemName: string): boolean {
  const needle = itemName.trim().toLowerCase()
  if (!needle) return true
  const sheet = mover.sheet
  if (!sheet) return false
  const norm = (s: string) => s.trim().toLowerCase()
  if (sheet.pack?.some((p) => norm(p.id).includes(needle) || (p.name && norm(p.name).includes(needle)))) return true
  if (sheet.items?.some((it) => norm(it.id).includes(needle))) return true
  if (sheet.weapons?.some((w) => norm(w).includes(needle))) return true
  if (sheet.shield && needle.includes("shield")) return true
  return false
}

function resolveAnchorPoint(
  floor: Floor | EncounterFloor,
  characters: readonly TraversalCreature[],
  ref: string | undefined,
  fallback: Point
): Point {
  if (!ref) return fallback
  const trimmed = ref.trim()
  if ("places" in floor) {
    const place = floor.places.find((p) => p.id === trimmed || p.label.toLowerCase() === trimmed.toLowerCase())
    if (place) return place.at
  }
  const actor = characters.find((c) => c.id === trimmed || c.name?.toLowerCase() === trimmed.toLowerCase())
  if (actor?.position) return actor.position
  const link = normalizeFloorLinks(floor).find((l) => l.id === trimmed)
  if (link) return link.to
  return fallback
}

function slugId(raw: string): string {
  let out = ""
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i].toLowerCase()
    const isAlnum = (ch >= "a" && ch <= "z") || (ch >= "0" && ch <= "9")
    if (isAlnum) out += ch
    else if (out.length && !out.endsWith("-")) out += "-"
  }
  return out.replace(/-+$/, "").slice(0, 48) || "route"
}

/**
 * Validate a GM-proposed creative traversal against physical geometry, character capabilities,
 * inventory, known spells, nearby allies, and action economy.
 */
export function validateCreativeTraversal(args: {
  proposal: CreativeTraversalProposal
  encounterId: string
  floor: Floor | EncounterFloor
  mover: TraversalMover
  characters: readonly TraversalCreature[]
  fight?: boolean
  /** The DC the scene's notes print for this very deed, in place of the named difficulty. */
  dc?: number
}): CreativeTraversalValidation {
  const { proposal, encounterId, floor, mover, characters, fight } = args
  if (!mover.position) {
    return { ok: false, revise: true, reason: "Character has no floor position for creative traversal." }
  }

  // 1. Validate required gear (never grant unearned equipment!).
  if (proposal.usesItem && !carriesNamedItem(mover, proposal.usesItem)) {
    return {
      ok: false,
      revise: true,
      reason: `${mover.name ?? "You"} do not have "${proposal.usesItem}" in your pack or equipment.`,
    }
  }

  // 2. Validate required spell (must be known/prepared and castable!).
  const spellId = proposal.usesSpell?.trim().toLowerCase()
  if (spellId) {
    const known = spellsOf(mover).find((k) => k.spell.id === spellId || k.spell.name.toLowerCase() === spellId)
    if (!known) {
      return {
        ok: false,
        revise: true,
        reason: `${mover.name ?? "You"} do not have the spell "${proposal.usesSpell}" prepared or known.`,
      }
    }
    const cost = castCost(mover, known.spell.id)
    if ("problem" in cost) {
      return { ok: false, revise: true, reason: cost.problem }
    }
    if (proposal.modifiesEnvironment === "freeze-water" && !WATER_FREEZING_SPELLS.has(known.spell.id)) {
      return {
        ok: false,
        revise: true,
        reason: `${known.spell.name} cannot freeze water into a walkable crossing.`,
      }
    }
  }

  // 3. Validate assisting ally (must be conscious, same side, within 10 ft).
  if (proposal.usesAllyId) {
    const ally = characters.find((c) => c.id === proposal.usesAllyId)
    if (!ally || !ally.position || isDead(ally) || isDown(ally) || hasFled(ally) || isAway(ally) || isIncapacitated(ally)) {
      return { ok: false, revise: true, reason: "That ally is not able to assist right now." }
    }
    if (!sameSide(mover as Sided, ally as Sided)) {
      return { ok: false, revise: true, reason: `${ally.name ?? ally.id} will not help boost you.` }
    }
    if (between(mover.position, ally.position) > 10.5) {
      return { ok: false, revise: true, reason: `${ally.name ?? ally.id} is too far away (${Math.round(between(mover.position, ally.position))} ft) to give a boost.` }
    }
  }

  // 4. Validate Action availability if the maneuver requires an Action.
  const spendsAction = Boolean(proposal.spendsAction || proposal.modifiesEnvironment === "break-obstacle" || Boolean(spellId))
  if (fight !== false && spendsAction && mover.actionUsed) {
    return {
      ok: false,
      revise: true,
      reason: `${mover.name ?? "You"} already used your Action this turn and cannot spend another Action to ${proposal.label}.`,
    }
  }

  const allLinks = normalizeFloorLinks(floor)
  const targetLink = proposal.targetLinkId ? allLinks.find((l) => l.id === proposal.targetLinkId) : undefined

  // 5. Handle opening / blocking / breaking an existing link.
  if (proposal.modifiesEnvironment === "open-link" || proposal.modifiesEnvironment === "block-link") {
    if (!targetLink) {
      return { ok: false, revise: true, reason: `No matching opening "${proposal.targetLinkId ?? ""}" exists here.` }
    }
    if (proposal.modifiesEnvironment === "open-link") {
      if (targetLink.state === "locked" && !spellId && !proposal.usesItem) {
        return { ok: false, revise: true, reason: `${targetLink.label} is locked and cannot simply be unlatched without tools, a key, or magic.` }
      }
      if (spellId && !REMOTE_OPEN_SPELLS.has(spellId)) {
        return { ok: false, revise: true, reason: `${proposal.usesSpell} cannot unlatch or open ${targetLink.label}.` }
      }
      const opened: TraversalLink = { ...targetLink, state: "open", source: "adjudicated" }
      const worldObject: WorldObject = {
        id: `traversal:${opened.id}`,
        encounterId,
        kind: "traversal",
        name: opened.label,
        at: opened.from,
        by: mover.id,
        ...(spellId ? { sourceId: spellId } : {}),
        traversal: opened,
        note: `Opened via ${proposal.label}.`,
      }
      return {
        ok: true,
        link: opened,
        worldObject,
        spendsAction,
        destination: mover.position,
        fact: `${mover.name ?? "The hero"} opens ${opened.label} (${proposal.label}).`,
      }
    }
    // block-link (e.g. bracing a door, overturning crates across an alley)
    const blocked: TraversalLink = { ...targetLink, state: "barred", source: "adjudicated" }
    const worldObject: WorldObject = {
      id: `traversal:${blocked.id}`,
      encounterId,
      kind: "traversal",
      name: blocked.label,
      at: blocked.from,
      by: mover.id,
      traversal: blocked,
      note: `Barred via ${proposal.label}.`,
    }
    const needsCheck = proposal.checkSkill && proposal.checkSkill !== "none"
    return {
      ok: true,
      link: blocked,
      worldObject,
      ...(needsCheck
        ? {
            check: {
              skill: proposal.checkSkill as z.infer<typeof traversalCheckSkillSchema>,
              dc: args.dc ?? DIFFICULTY_CLASSES[proposal.checkDifficulty ?? "medium"],
              failureEffect: proposal.failureEffect ?? "stop",
            },
          }
        : {}),
      spendsAction,
      destination: mover.position,
      fact: `${mover.name ?? "The hero"} bars ${blocked.label} (${proposal.label}).`,
    }
  }

  // 6. Handle freezing water into a walkable ice bridge (`SurfaceRegion` kind "ice").
  if (proposal.modifiesEnvironment === "freeze-water") {
    if (!floor.water?.length) {
      return { ok: false, revise: true, reason: "There is no open water here to freeze into a crossing." }
    }
    const startPt = resolveAnchorPoint(floor, characters, proposal.fromPlaceOrActor, mover.position)
    const endPt = resolveAnchorPoint(floor, characters, proposal.toPlaceOrActor, startPt)
    const mid: Point = { x: (startPt.x + endPt.x) / 2, y: (startPt.y + endPt.y) / 2 }
    const span = Math.min(25, Math.max(5, between2D(startPt, endPt)))
    const angle = Math.atan2(-(endPt.y - startPt.y), endPt.x - startPt.x)
    const surface: SurfaceRegion = {
      id: `ice-bridge:${slugId(proposal.label)}`,
      encounterId,
      kind: "ice",
      shape: { kind: "rect", x: mid.x, y: mid.y, halfWidth: span / 2 + 2, halfDepth: 3, turn: angle },
      label: proposal.label,
      source: spellId ? "spell" : "reaction",
      roundsLeft: 10,
      by: mover.id,
      ...(spellId ? { spellId } : {}),
    }
    return {
      ok: true,
      surface,
      spendsAction,
      destination: mover.position,
      fact: `${mover.name ?? "The hero"} freezes a walkable ice bridge across the water (${proposal.label}).`,
    }
  }

  // 7. Resolve start & landing points for improvised route / break-obstacle / creative crossing.
  const fromPt = resolveAnchorPoint(floor, characters, proposal.fromPlaceOrActor, mover.position)
  const rawTo = resolveAnchorPoint(floor, characters, proposal.toPlaceOrActor, targetLink?.to ?? fromPt)
  const blockingWalls = floor.solids.filter((s) => !s.illusory && s.top === undefined)

  // Anti-wall-clipping gate: cannot invent an opening straight through an unbroken full-height solid wall
  // unless using a wall-opening spell (Passwall / Dimension Door) OR explicitly breaking an obstacle with a check!
  const hitsFullWall = blockingWalls.some((wall) => !inSolid(wall, fromPt) && !inSolid(wall, rawTo) && Boolean(spanThrough(wall, fromPt, rawTo)))
  if (hitsFullWall) {
    const canBypassWall = Boolean(spellId && WALL_OPENING_SPELLS.has(spellId)) || proposal.modifiesEnvironment === "break-obstacle"
    if (!canBypassWall) {
      return {
        ok: false,
        revise: true,
        reason: `A solid wall stands in the way — you cannot ${proposal.label} straight through solid masonry without breaking it or using magic.`,
      }
    }
  }

  // Validate legal standable landing spot (never inside a full-height solid or on another creature).
  const othersPos = characters
    .filter((c) => c.id !== mover.id && c.position && !isDead(c) && !hasFled(c) && !isAway(c))
    .map((c) => c.position as Point)
  const toPt = solidAt(blockingWalls, rawTo) ? standingRoom(blockingWalls, othersPos, fromPt, rawTo) : rawTo
  if (solidAt(blockingWalls, toPt)) {
    return {
      ok: false,
      revise: true,
      reason: `There is no clear space to land at the other end of ${proposal.label}.`,
    }
  }

  // Check distance plausibility (don't invent a 120-ft rope swing in one step).
  const linkSpan = between(fromPt, toPt)
  if (linkSpan > 60 && !spellId) {
    return {
      ok: false,
      revise: true,
      reason: `${proposal.label} spans ${Math.round(linkSpan)} ft — too far to bridge in a single maneuver.`,
    }
  }

  const costSpec: TraversalCostSpec =
    proposal.costKind === "all-movement"
      ? { kind: "all-movement" }
      : proposal.costKind === "half-movement"
        ? { kind: "half-movement" }
        : proposal.costKind === "climb"
          ? { kind: "climb" }
          : proposal.costKind === "difficult"
            ? { kind: "difficult" }
            : proposal.method === "climb" || proposal.method === "vault"
              ? { kind: "climb" }
              : proposal.method === "crawl" || proposal.method === "squeeze"
                ? { kind: "crawl" }
                : proposal.method === "swim"
                  ? { kind: "swim" }
                  : proposal.method === "jump"
                    ? { kind: "jump" }
                    : { kind: "distance" }

  const needsCheck =
    (proposal.checkSkill && proposal.checkSkill !== "none") ||
    (proposal.modifiesEnvironment === "break-obstacle" && !(spellId && WALL_OPENING_SPELLS.has(spellId)))
  const checkSkill =
    proposal.checkSkill && proposal.checkSkill !== "none"
      ? proposal.checkSkill
      : proposal.modifiesEnvironment === "break-obstacle"
        ? "athletics"
        : undefined
  const checkDc = checkSkill ? args.dc ?? DIFFICULTY_CLASSES[proposal.checkDifficulty ?? (proposal.modifiesEnvironment === "break-obstacle" ? "hard" : "medium")] : undefined

  const linkId = targetLink?.id ?? `adjudicated:${slugId(proposal.label)}`
  const link: TraversalLink = {
    id: linkId,
    label: proposal.label,
    kind: proposal.kind,
    from: fromPt,
    to: toPt,
    bidirectional: true,
    methods: [proposal.method as TraversalMethod],
    cost: costSpec,
    ...(spendsAction ? { actionCost: "action" as const } : { actionCost: "none" as const }),
    ...(checkSkill && checkDc ? { check: { skill: checkSkill, dc: checkDc } } : {}),
    ...(proposal.failureEffect && proposal.failureEffect !== "stop"
      ? {
          onFail: {
            stopBefore: proposal.failureEffect === "prone" ? false : true,
            ...(proposal.failureEffect === "prone" ? { prone: true } : {}),
            ...(proposal.failureEffect === "fall" ? { fallFeet: Math.max(10, Math.round(Math.abs(heightAt(fromPt) - heightAt(toPt)))) } : {}),
            ...(proposal.failureEffect === "into-water" ? { intoWater: true } : {}),
          },
        }
      : {}),
    state: proposal.modifiesEnvironment === "break-obstacle" ? "broken" : "open",
    source: "adjudicated",
    note: proposal.usesItem ? `Created using ${proposal.usesItem}.` : proposal.usesAllyId ? "Assisted by an ally." : undefined,
  }

  // Verify the mover can actually reach `fromPt` and afford the route (unless they are only setting up the link).
  if (between(mover.position, toPt) > 0.5) {
    const testFloor: Floor = { ...floor, links: [...allLinks.filter((l) => l.id !== link.id), link] }
    const solved = solveTraversal({
      floor: testFloor,
      mover,
      others: characters.filter((c) => c.id !== mover.id),
      destination: toPt,
      constraint: { viaLinkId: link.id, routeIntent: "explicit" },
      fight,
      skipAlternatives: true,
    })
    if (solved.blocked) {
      return { ok: false, revise: true, reason: solved.reason ?? `Cannot complete ${proposal.label} right now.` }
    }
  }

  const persist = proposal.modifiesEnvironment === "create-link" || proposal.modifiesEnvironment === "break-obstacle"
  const worldObject: WorldObject | undefined = persist
    ? {
        id: `traversal:${link.id}`,
        encounterId,
        kind: "traversal",
        name: link.label,
        at: fromPt,
        by: mover.id,
        ...(spellId ? { sourceId: spellId } : {}),
        traversal: link,
        note: `Created via ${proposal.label}.`,
      }
    : undefined

  return {
    ok: true,
    link,
    ...(worldObject ? { worldObject } : {}),
    ...(checkSkill && checkDc ? { check: { skill: checkSkill, dc: checkDc, failureEffect: proposal.failureEffect ?? "stop" } } : {}),
    spendsAction,
    destination: toPt,
    fact: `${mover.name ?? "The hero"} ${persist ? "creates" : "attempts"} ${proposal.label}.`,
  }
}
